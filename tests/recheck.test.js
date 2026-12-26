import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from '../src/graph.js';
import { pier } from '../src/field.js';
import { rechecks, readingImpact } from '../src/recheck.js';

const edge = (to, stairs = false) => ({ to, meters: 10, stairs });
const node = (id, edges = {}) => ({ id, label: id, edges });
const start = (id, at, stepFree = false) => ({ id, label: id, node: at, stepFree });
const freeze = object => {
  Object.freeze(object);
  for (const value of Object.values(object)) if (value && typeof value === 'object') freeze(value);
  return object;
};

function oneSign() {
  return {
    goal: 'g', nodes: [node('a', { left: edge('g'), right: edge('a'), straight: edge('g', true) }), node('g')],
    starts: [start('walk', 'a'), start('step-free', 'a', true)],
  };
}

test('ambiguous reading returns independent alternatives and newly arriving starts', () => {
  const result = rechecks(oneSign(), { a: ['right', 'left'] });
  assert.deepEqual(result, [{
    node: 'a', kind: 'ambiguous', swing: 2, gain: 2,
    alternatives: [
      { arrow: 'left', passed: 2, affected: ['walk', 'step-free'] },
      { arrow: 'right', passed: 0, affected: [] },
    ],
  }]);
});

test('an unreadable or absent reading considers all four directions, including a nonexistent path', () => {
  for (const readings of [{}, { a: [] }]) {
    const [result] = rechecks(oneSign(), readings);
    assert.equal(result.kind, 'unreadable');
    assert.equal(result.swing, 2);
    assert.equal(result.gain, 2);
    assert.deepEqual(result.alternatives, [
      { arrow: 'left', passed: 2, affected: ['walk', 'step-free'] },
      { arrow: 'right', passed: 0, affected: [] },
      { arrow: 'straight', passed: 1, affected: ['walk'] },
      { arrow: 'back', passed: 0, affected: [] },
    ]);
  }
});

test('a re-observation is useful even when all possible arrows pass and swing is zero', () => {
  const plan = {
    goal: 'g', nodes: [node('a', Object.fromEntries(['left', 'right', 'straight', 'back'].map(arrow => [arrow, edge('g')]))), node('g')],
    starts: [start('walk', 'a'), start('step-free', 'a', true)],
  };
  const [result] = rechecks(plan, {});
  assert.equal(result.swing, 0);
  assert.equal(result.gain, 2);
  assert.ok(result.alternatives.every(result => result.passed === 2));
});

test('known single arrows, already-passing ambiguity and unreachable signs produce no recommendation', () => {
  assert.deepEqual(rechecks(oneSign(), { a: ['right'] }), []);
  assert.deepEqual(rechecks(oneSign(), { a: ['left', 'straight'] }).map(result => result.node), ['a']);
  const plan = {
    goal: 'g',
    nodes: [node('a', { left: edge('g'), right: edge('g') }), node('unused', { left: edge('g'), right: edge('unused') }), node('g')],
    starts: [start('walk', 'a')],
  };
  assert.deepEqual(rechecks(plan, { a: ['left', 'right'], unused: ['left', 'right'] }), []);
});

test('changing one reading keeps every other ambiguity intact', () => {
  const plan = {
    goal: 'g',
    nodes: [node('a', { left: edge('b'), right: edge('g') }), node('b', { left: edge('g'), right: edge('b') }), node('g')],
    starts: [start('from-a', 'a'), start('from-b', 'b')],
  };
  const result = rechecks(plan, { a: ['left', 'right'], b: ['left', 'right'] });
  assert.deepEqual(result.map(row => [row.node, row.swing, row.gain]), [['b', 2, 2], ['a', 1, 1]]);
  assert.deepEqual(result[1].alternatives, [
    { arrow: 'left', passed: 0, affected: [] },
    { arrow: 'right', passed: 1, affected: ['from-a'] },
  ]);
  assert.deepEqual(result[0].alternatives[0].affected, ['from-a', 'from-b']);
});

test('two unreadable signs are not silently clarified together', () => {
  const plan = {
    goal: 'g', nodes: [node('a', { left: edge('b') }), node('b', { left: edge('g') }), node('g')],
    starts: [start('walk', 'a')],
  };
  assert.deepEqual(rechecks(plan, { a: [], b: [] }), []);
  assert.equal(audit(plan, { a: ['left'], b: ['left'] }).ok, true);
});

test('only starts newly arriving relative to the original survey appear as affected', () => {
  const plan = oneSign();
  plan.starts.unshift(start('already-there', 'g'));
  const [result] = rechecks(plan, { a: ['left', 'right'] });
  assert.equal(result.gain, 2);
  assert.equal(result.alternatives[0].passed, 3);
  assert.deepEqual(result.alternatives[0].affected, ['walk', 'step-free']);
});

test('Pier demo 02 has known stairs, while demo 03 has one useful four-start recheck', () => {
  const second = pier(1);
  assert.deepEqual(rechecks(second.plan, second.readings), []);
  const third = pier(2);
  assert.deepEqual(rechecks(third.plan, third.readings), [{
    node: 'D', kind: 'ambiguous', swing: 4, gain: 4,
    alternatives: [
      { arrow: 'left', passed: 4, affected: ['West-walk', 'West-step-free', 'South-walk', 'South-step-free'] },
      { arrow: 'right', passed: 0, affected: [] },
    ],
  }]);
  const fourth = pier(3);
  assert.deepEqual(rechecks(fourth.plan, fourth.readings), []);
});

test('rank first by swing, then gain, then deterministic raw ID order', () => {
  const everyDirection = () => Object.fromEntries(['left', 'right', 'straight', 'back'].map(arrow => [arrow, edge('g')]));
  const plan = {
    goal: 'g',
    nodes: [node('z', { left: edge('g'), right: edge('z') }), node('Z', everyDirection()), node('A', everyDirection()), node('g')],
    starts: [start('z-one', 'z'), start('Z-one', 'Z'), start('Z-two', 'Z'), start('A-one', 'A')],
  };
  const result = rechecks(plan, { z: ['left', 'right'] });
  assert.deepEqual(result.map(row => [row.node, row.swing, row.gain]), [['z', 1, 1], ['Z', 0, 2], ['A', 0, 1]]);
  plan.starts = [start('Z-one', 'Z'), start('A-one', 'A')];
  assert.deepEqual(rechecks(plan, {}).map(row => row.node), ['A', 'Z']);
});

test('input ordering cannot change alternatives or ranking, and inputs stay immutable', () => {
  const sample = pier(2);
  const before = JSON.stringify(sample);
  freeze(sample);
  const result = rechecks(sample.plan, sample.readings);
  assert.equal(JSON.stringify(sample), before);
  const shuffled = JSON.parse(before);
  shuffled.plan.nodes.reverse();
  shuffled.readings.D.reverse();
  assert.deepEqual(rechecks(shuffled.plan, shuffled.readings), result);
});

test('special IDs become own data properties rather than changing the temporary object prototype', () => {
  const plan = {
    goal: 'g', nodes: [node('__proto__', { left: edge('g'), right: edge('__proto__') }), node('g')],
    starts: [start('walk', '__proto__')],
  };
  const readings = Object.fromEntries([['__proto__', ['left', 'right']]]);
  const [result] = rechecks(plan, readings);
  assert.equal(result.node, '__proto__');
  assert.equal(result.swing, 1);
  assert.equal(result.gain, 1);
  assert.deepEqual(readings.__proto__, ['left', 'right']);
});

test('malformed plans and readings fail through the existing audit validation', () => {
  assert.throws(() => rechecks(oneSign(), { a: ['diagonal'] }), /Invalid readings|Unknown|Use an array/);
  assert.throws(() => rechecks({ ...oneSign(), goal: 'unknown' }, {}), /Goal must be a known node/);
});

test('all 256 pairs of direction sets agree with independently enumerated single-observation outcomes', () => {
  const arrows = ['left', 'right', 'straight', 'back'];
  const sets = Array.from({ length: 16 }, (_, bits) => arrows.filter((_, index) => bits & (1 << index)));
  const plan = {
    goal: 'g',
    nodes: [
      node('a', { left: edge('b'), right: edge('g'), straight: edge('a'), back: edge('b', true) }),
      node('b', { left: edge('g'), right: edge('b'), straight: edge('a'), back: edge('g', true) }),
      node('g'),
    ],
    starts: [start('a-standard', 'a'), start('a-step-free', 'a', true), start('b-standard', 'b')],
  };
  for (const a of sets) for (const b of sets) {
    const readings = { a, b };
    const before = audit(plan, readings);
    const already = new Set(before.routes.filter(route => route.ok).map(route => route.id));
    const expected = [];
    for (const id of ['a', 'b']) {
      if (readings[id].length === 1) continue;
      const possibilities = readings[id].length ? readings[id] : arrows;
      const observations = possibilities.map(arrow => {
        const inspected = audit(plan, { a: id === 'a' ? [arrow] : a, b: id === 'b' ? [arrow] : b });
        const passing = inspected.routes.filter(route => route.ok).map(route => route.id);
        return { arrow, passed: passing.length, affected: passing.filter(startId => !already.has(startId)), passing: new Set(passing) };
      });
      const union = new Set(observations.flatMap(observation => [...observation.passing]));
      const stable = new Set([...union].filter(startId => observations.every(observation => observation.passing.has(startId))));
      const swing = union.size - stable.size;
      const gain = Math.max(...observations.map(observation => observation.affected.length));
      if (swing || gain) expected.push({
        node: id, kind: readings[id].length ? 'ambiguous' : 'unreadable', swing, gain,
        alternatives: observations.map(({ passing, ...row }) => row),
      });
    }
    expected.sort((x, y) => y.swing - x.swing || y.gain - x.gain || (x.node < y.node ? -1 : 1));
    assert.deepEqual(rechecks(plan, readings), expected, `a=${a.join(',')} b=${b.join(',')}`);
  }
});

test('a provider-only shortcut changes the step-free outcome even if the reviewer rejects it', () => {
  const plan = freeze(oneSign());
  const readings = freeze({a:['straight']});
  const reviewed = freeze({node:'a', from:['straight'], withoutHints:['straight'],
    draft:{arrows:['left'], evidence:'omit this text'}, to:['straight']});
  const impact = readingImpact(plan, readings, reviewed);
  assert.deepEqual(impact.affected, ['step-free']);
  assert.deepEqual(impact.variants.map(v => [v.sources,v.passed]), [
    [['earlier','blind','saved'], 1], [['model'], 2],
  ]);
  assert.equal(impact.variants[0].walks[1].reason, 'blocked-stairs');
  assert.equal(impact.variants[1].walks[1].reason, 'goal');
  assert.ok(!JSON.stringify(impact).includes('omit this text'));
});

test('missing a direction can hide in an unchanged result', () => {
  const incident = {node:'a', from:['left','right'], withoutHints:['right','left'], draft:{arrows:['right']}, to:['left','right']};
  const impact = readingImpact(oneSign(), {}, incident);
  assert.deepEqual(impact.affected, []);
  assert.equal(impact.variants.length, 2);
  assert.deepEqual(impact.variants.map(v => v.passed), [0,0]);
  assert.deepEqual(impact.variants[0].walks[1].path, ['a','a']);
  assert.deepEqual(impact.variants[1].walks[0].arrows, ['right']);
  assert.equal(readingImpact(oneSign(), {}, {...incident, draft:null}), null);
});

test('selection at send time, abstention and final decision remain distinct', () => {
  const incident = {node:'a', from:['right'], beforeRequest:['left'], draft:{arrows:[]}, to:['straight']};
  const impact = readingImpact(oneSign(), {}, incident);
  assert.deepEqual(impact.affected, ['walk','step-free']);
  assert.deepEqual(impact.variants.map(v=>v.passed), [0,2,0,1]);
  assert.equal(impact.variants[2].walks[0].reason, 'unresolved');
  assert.throws(()=>readingImpact(oneSign(), {}, {...incident, draft:{arrows:['up']}}));
  assert.throws(()=>readingImpact(oneSign(), {}, {...incident, node:'g'}));
});

test('changing one reading keeps side entrances and all other ambiguity fixed', () => {
  const {plan, readings}=freeze(pier(0));
  const impact = readingImpact(plan, readings, {node:'D',from:readings.D,to:['left']});
  assert.deepEqual(impact.affected, ['West-walk','West-step-free']);
  const before=JSON.stringify(impact);
  const later=readingImpact(plan, {...readings, F:[]}, {node:'D',from:['left'],to:['right']});
  assert.deepEqual(later.variants.map(v=>v.passed),[2,0]);
  assert.equal(JSON.stringify(impact),before);
});
