import test from 'node:test';
import assert from 'node:assert/strict';
import {hallComparison,changedChecks} from '../src/hall-comparison.js';
import {exerciseReport, sample} from '../src/field-envelope.js';
import {readReport} from '../src/handoff.js';
import {audit, solve} from '../src/graph.js';

const reference = ['left', 'right'];

test('one complete sign reading produces three engine-derived hall outcomes', () => {
  const halls = hallComparison({locked: reference, draft: reference});
  assert.deepEqual(halls.map(hall => hall.id), ['loop', 'level', 'stairs']);
  assert.deepEqual(halls.map(hall => hall.reference.passed), [0, 2, 1]);
  assert.deepEqual(halls.map(hall => hall.reference.minimum), [1, 0, 1]);
  assert.deepEqual(halls.map(hall => hall.reference.reasons), [
    ['loop', 'loop'], ['goal', 'goal'], ['goal', 'blocked-stairs']
  ]);
  for (const hall of halls) {
    assert.deepEqual(hall.readings.A, sample.expected);
    assert.deepEqual(hall.readings.B, ['straight']);
    assert.deepEqual(hall.reference, hall.locked);
    assert.deepEqual(hall.reference, hall.draft);
    const result = audit(hall.plan, hall.readings);
    assert.deepEqual(hall.reference, {
      passed: result.summary.passed,
      starts: result.summary.starts,
      reasons: result.routes.map(route => route.reason),
      minimum: solve(hall.plan, hall.readings).minimumChanges
    });
  }
});

test('the base hall is preserved and only B.straight changes across hall plans', () => {
  const {survey} = readReport(JSON.stringify(exerciseReport()));
  const [loop, level, stairs] = hallComparison({locked: reference});
  assert.deepEqual(loop.plan, survey.plan);
  const b = plan => plan.nodes.find(node => node.id === 'B').edges;
  assert.deepEqual(b(loop.plan).straight, {to: 'A', meters: 8, stairs: false});
  assert.deepEqual(b(level.plan).straight, {to: 'EXIT', meters: 16, stairs: false});
  assert.deepEqual(b(stairs.plan).straight, {to: 'EXIT', meters: 16, stairs: true});
  const expectedLevel = structuredClone(loop.plan);
  b(expectedLevel).straight = {to: 'EXIT', meters: 16, stairs: false};
  assert.deepEqual(level.plan, expectedLevel);
  const expectedStairs = structuredClone(level.plan);
  b(expectedStairs).straight.stairs = true;
  assert.deepEqual(stairs.plan, expectedStairs);
});

test('missed arrows can match arrivals without matching the complete reference', () => {
  const halls = hallComparison({locked: ['left'], draft: ['right']});
  assert.deepEqual(halls.map(hall => hall.locked.passed), [2, 2, 2]);
  assert.deepEqual(halls.map(hall => hall.locked.minimum), [0, 0, 0]);
  assert.deepEqual(halls.map(hall => hall.draft.passed), [0, 2, 1]);
  for (const hall of halls) assert.deepEqual(hall.readings.A, reference);
});

test('absent draft stays null while empty arrays are valid unresolved readings', () => {
  for (const options of [{locked: []}, {locked: [], draft: null}, {locked: [], draft: undefined}]) {
    for (const hall of hallComparison(options)) {
      assert.equal(hall.draft, null);
      assert.deepEqual(hall.locked, {
        passed: 0, starts: 2, reasons: ['unresolved', 'unresolved'], minimum: 1
      });
    }
  }
  for (const hall of hallComparison({locked: reference, draft: []})) {
    assert.deepEqual(hall.draft, {
      passed: 0, starts: 2, reasons: ['unresolved', 'unresolved'], minimum: 1
    });
  }
});

test('wrong physical arrows use missing-path and malformed readings retain graph validation', () => {
  for (const arrow of ['straight', 'back']) {
    for (const hall of hallComparison({locked: [arrow], draft: [...reference, arrow]})) {
      assert.deepEqual(hall.locked.reasons, ['missing-path', 'missing-path']);
      // The graph returns the first failing branch in its canonical order:
      // an earlier loop or staircase may precede the extra physical arrow.
      assert.deepEqual(hall.draft.reasons,
        audit(hall.plan, {...hall.readings, A: [...reference, arrow]}).routes.map(route => route.reason));
      assert.equal(hall.locked.minimum, 1);
    }
  }
  for (const invalid of [undefined, null, 'left', ['up'], ['left', 'left'], {}]) {
    assert.throws(() => hallComparison({locked: invalid}), TypeError);
    if (invalid !== undefined && invalid !== null) {
      assert.throws(() => hallComparison({locked: reference, draft: invalid}), TypeError);
    }
  }
});

test('inputs, base package, profiles and subsequent calls remain independent', () => {
  const base = exerciseReport();
  const expected = structuredClone(base);
  const locked = Object.freeze(['left']);
  const draft = Object.freeze(['right']);
  const halls = hallComparison({locked, draft});
  const clean = structuredClone(halls);
  halls[0].plan.nodes[0].edges.left.meters = 999;
  halls[0].plan.starts[0].stepFree = true;
  halls[0].readings.A.push('back');
  halls[0].readings.B.push('left');
  halls[0].locked.reasons.push('changed');
  assert.deepEqual(halls.slice(1), clean.slice(1));
  assert.deepEqual(hallComparison({locked, draft}), clean);
  assert.deepEqual(locked, ['left']);
  assert.deepEqual(draft, ['right']);
  assert.deepEqual(base, expected);
  assert.deepEqual(exerciseReport(), expected);
  assert.deepEqual(sample.expected, reference);
});

test('a missed board hides three failures or leaves all six arrival decisions unchanged',()=>{
  const halls=hallComparison({locked:['left'],draft:['right']});
  const first=changedChecks(halls,'locked');
  assert.equal(first.total,6);
  assert.deepEqual(first.falsePasses.map(c=>[c.layout,c.walk,c.expected,c.actual]),[
    ['loop','walk','loop','goal'],['loop','ramp','loop','goal'],['stairs','ramp','blocked-stairs','goal']
  ]);
  assert.deepEqual(first.missedPasses,[]);
  assert.deepEqual(changedChecks(halls,'draft'),{total:6,falsePasses:[],missedPasses:[]});
});

test('missing evidence, an abstention and an exact match stay distinct',()=>{
  assert.equal(changedChecks(hallComparison({locked:[]}), 'draft'),null);
  const versions=hallComparison({locked:reference,draft:[]});
  assert.deepEqual(changedChecks(versions,'locked'),{total:6,falsePasses:[],missedPasses:[]});
  assert.deepEqual(changedChecks(versions,'draft').missedPasses.map(c=>[c.layout,c.walk,c.actual]),[
    ['level','walk','unresolved'],['level','ramp','unresolved'],['stairs','walk','unresolved']
  ]);
  assert.throws(()=>changedChecks(versions,'reference'), TypeError);
});
