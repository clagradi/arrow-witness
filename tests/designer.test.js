import test from 'node:test';
import assert from 'node:assert/strict';
import { pier, unpack } from '../src/field.js';
import { validate } from '../src/graph.js';
import {
  createBlankSurvey, cloneDesignerSurvey, finalizeDesignerSurvey,
  nextApproachId, addDesignerApproach, removeDesignerApproach, addDesignerStart,
} from '../src/designer.js';

const freeze = object => {
  Object.freeze(object);
  for (const value of Object.values(object)) if (value && typeof value === 'object') freeze(value);
  return object;
};
const hasReadings = survey => Object.values(survey.readings).some(arrows => arrows.length);

test('a blank plan is valid, small, and carries no invented observations', () => {
  const blank = createBlankSurvey();
  assert.equal(blank.plan.nodes.length, 2);
  assert.equal(blank.plan.starts.length, 2);
  assert.equal(blank.plan.starts[0].stepFree, false);
  assert.equal(blank.plan.starts[1].stepFree, true);
  assert.equal(validate(blank.plan, blank.readings).ok, true);
  assert.equal(hasReadings(blank), false);
  assert.deepEqual(unpack(JSON.stringify(blank)), blank);
});

test('the editing draft never mutates the initial survey or preserves photo metadata', () => {
  const initial = pier();
  initial.photos = { D: 'private photo' };
  initial.plan.nodes[0].privateNote = 'not part of the schema';
  freeze(initial);
  const draft = cloneDesignerSurvey(initial);
  assert.equal(Object.hasOwn(draft, 'photos'), false);
  assert.equal(Object.hasOwn(draft.plan.nodes[0], 'privateNote'), false);
  draft.plan.nodes[0].label = 'Changed locally';
  draft.readings.D.push('left');
  assert.equal(initial.plan.nodes[0].label, 'West gate');
  assert.deepEqual(initial.readings.D, ['right']);
});

test('unchanged topology and target preserve only the original canonical arrow readings', () => {
  const initial = pier();
  const draft = cloneDesignerSurvey(initial);
  draft.title = 'Renamed venue';
  draft.readings.D = ['left'];
  const saved = finalizeDesignerSurvey(draft, initial);
  assert.equal(saved.title, 'Renamed venue');
  assert.deepEqual(saved.readings, initial.readings);
  saved.readings.D.push('straight');
  assert.deepEqual(initial.readings.D, ['right']);
});

test('changing destination, approach identity, path data or starting walks clears all readings', () => {
  const initial = pier();
  const modifications = [
    draft => { draft.target = 'Workshop'; draft.plan.nodes.find(node=>node.id===draft.plan.goal).label='Workshop'; },
    draft => { draft.plan.nodes[0].label = 'Other entrance'; },
    draft => { draft.plan.nodes[0].edges.straight.meters = 30; },
    draft => { draft.plan.nodes[0].edges.straight.stairs = true; },
    draft => { draft.plan.nodes[0].edges.straight.to = 'G'; },
    draft => { draft.plan.starts[0].node = 'B'; },
    draft => { draft.plan.starts[0].stepFree = true; },
    draft => { draft.plan.starts[0].label = 'Other visitor'; },
  ];
  for (const modify of modifications) {
    const draft = cloneDesignerSurvey(initial);
    modify(draft);
    const saved = finalizeDesignerSurvey(draft, initial);
    assert.equal(hasReadings(saved), false);
    assert.equal(validate(saved.plan, saved.readings).ok, true);
  }
});

test('irrelevant node and start ordering does not discard observations', () => {
  const initial = pier();
  const draft = cloneDesignerSurvey(initial);
  draft.plan.nodes.reverse();
  draft.plan.starts.reverse();
  const saved = finalizeDesignerSurvey(draft, initial);
  assert.deepEqual(saved.readings, initial.readings);
});

test('valid decimal distances normalize, while missing and nonfinite distances are rejected', () => {
  const initial = createBlankSurvey();
  const draft = cloneDesignerSurvey(initial);
  draft.plan.nodes[0].edges.straight.meters = '10.5';
  assert.equal(finalizeDesignerSurvey(draft, initial).plan.nodes[0].edges.straight.meters, 10.5);
  for (const value of ['', ' ', 'Infinity', '-1', 'not-a-number', '1000000001']) {
    draft.plan.nodes[0].edges.straight.meters = value;
    assert.throws(() => finalizeDesignerSurvey(draft, initial));
  }
  draft.plan.nodes[0].edges.straight.meters = '0';
  assert.equal(finalizeDesignerSurvey(draft, initial).plan.nodes[0].edges.straight.meters, 0);
});

test('new IDs are short, unique and capped at twelve approaches', () => {
  const draft = createBlankSurvey();
  const ids = ['A'];
  for (let i = 0; i < 11; i += 1) ids.push(addDesignerApproach(draft));
  assert.deepEqual(ids, [...'ABCDEFGHIJKL']);
  assert.equal(new Set(draft.plan.nodes.map(node => node.id)).size, 13);
  assert.throws(() => addDesignerApproach(draft), /already has 12/);
  assert.equal(validate(draft.plan, draft.readings).ok, true);
  assert.deepEqual(finalizeDesignerSurvey(draft, createBlankSurvey()).readings.L, []);
  const imported = pier();
  while (imported.plan.nodes.length < 13) addDesignerApproach(imported);
  assert.equal(new Set(imported.plan.nodes.map(node => node.id)).size, 13);
  assert.ok(imported.plan.nodes.some(node => node.id === 'P1'));
  assert.equal(nextApproachId(createBlankSurvey()), 'B');
});

test('removing an approach clears incoming paths, readings and affected starts while preserving the goal', () => {
  const initial = pier();
  const draft = cloneDesignerSurvey(initial);
  const result = removeDesignerApproach(draft, 'B');
  assert.equal(result.paths, 2);
  assert.equal(result.starts, 0);
  assert.equal(draft.plan.nodes.some(node => node.id === 'B'), false);
  assert.equal(Object.hasOwn(draft.readings, 'B'), false);
  assert.equal(Object.hasOwn(draft.plan.nodes.find(node => node.id === 'A').edges, 'straight'), false);
  assert.equal(Object.hasOwn(draft.plan.nodes.find(node => node.id === 'E').edges, 'straight'), false);
  assert.throws(() => removeDesignerApproach(draft, draft.plan.goal), /Choose a sign/);
  const saved = finalizeDesignerSurvey(draft, initial);
  assert.equal(validate(saved.plan, saved.readings).ok, true);
  assert.equal(initial.plan.nodes.some(node => node.id === 'B'), true);
  assert.throws(() => removeDesignerApproach(createBlankSurvey(), 'A'), /at least one/);
});

test('removing an entry may leave an incomplete draft, which cannot be saved until a start is added', () => {
  const initial = createBlankSurvey();
  const draft = cloneDesignerSurvey(initial);
  const id = addDesignerApproach(draft);
  const result = removeDesignerApproach(draft, 'A');
  assert.equal(result.starts, 2);
  assert.equal(draft.plan.starts.length, 0);
  assert.throws(() => finalizeDesignerSurvey(draft, initial), /starting walks/);
  addDesignerStart(draft);
  assert.equal(draft.plan.starts[0].node, id);
  assert.equal(validate(finalizeDesignerSurvey(draft, initial).plan, {}).ok, true);
});

test('starting walks have unique IDs and respect the twelve-walk limit', () => {
  const draft = createBlankSurvey();
  for (let i = 0; i < 10; i += 1) addDesignerStart(draft);
  assert.equal(draft.plan.starts.length, 12);
  assert.equal(new Set(draft.plan.starts.map(start => start.id)).size, 12);
  assert.ok(draft.plan.starts.every(start => start.node === 'A' && start.id.length <= 16));
  assert.throws(() => addDesignerStart(draft), /already has 12/);
});

test('blank labels, unknown path destinations and goal starts cannot leave the editor as valid plans', () => {
  const initial = createBlankSurvey();
  for (const modify of [
    draft => { draft.title = '  '; },
    draft => { draft.target = ''; },
    draft => { draft.plan.nodes[0].label = ''; },
    draft => { draft.plan.nodes[0].edges.straight.to = 'missing'; },
    draft => { draft.plan.starts[0].node = draft.plan.goal; },
  ]) {
    const draft = cloneDesignerSurvey(initial);
    modify(draft);
    assert.throws(() => finalizeDesignerSurvey(draft, initial));
  }
});
