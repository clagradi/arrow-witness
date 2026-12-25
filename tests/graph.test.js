import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, audit, solve, validate } from '../src/graph.js';

const edge = (to, meters = 1, stairs = false) => ({ to, meters, stairs });
const sign = (id, edges = {}) => ({ id, label: id, edges });
const start = (id, node, stepFree = false) => ({ id, label: id, node, stepFree });
const loopPlan = () => ({
  goal: 'hall',
  nodes: [sign('a', { left: edge('b', 20), right: edge('hall', 40) }), sign('b', { straight: edge('hall', 10), back: edge('a', 2) }), sign('hall')],
  starts: [start('visitor', 'a'), start('step-free', 'a', true)],
});

test('a loop returns an actual closed walk, and the shortest one-edit repair wins', () => {
  const plan = loopPlan();
  const readings = { a: ['left'], b: ['back'] };
  const before = audit(plan, readings);
  assert.equal(before.ok, false);
  assert.equal(before.routes[0].reason, 'loop');
  assert.deepEqual(before.routes[0].path, ['a', 'b', 'a']);
  assert.deepEqual(before.routes[0].arrows, ['left', 'back']);
  assert.equal(before.routes[0].meters, 22);
  const result = solve(plan, readings);
  assert.equal(result.status, 'solved');
  assert.equal(result.optimal, true);
  assert.equal(result.complete, true);
  assert.equal(result.minimumChanges, 1);
  assert.deepEqual(result.changes, [{ node: 'b', arrow: 'straight' }]);
  assert.deepEqual(result.after.routes[0].path, ['a', 'b', 'hall']);
  assert.equal(result.after.summary.totalMeters, 60);
});

test('one successful interpretation cannot hide a looping interpretation', () => {
  const plan = loopPlan();
  const readings = { a: ['right', 'left'], b: ['back'] };
  const result = audit(plan, readings);
  assert.equal(result.ok, false);
  assert.equal(result.routes[0].reason, 'loop');
  assert.deepEqual(result.routes[0].path, ['a', 'b', 'a']);
  assert.equal(solve(plan, readings).after.ok, true);
});

test('successful ambiguous readings report the longest branch, regardless of input order', () => {
  const plan = loopPlan();
  const readings = { a: ['right', 'left'], b: ['straight'] };
  const result = audit(plan, readings);
  assert.equal(result.ok, true);
  assert.deepEqual(result.routes[0].path, ['a', 'hall']);
  assert.equal(result.routes[0].meters, 40);
  assert.equal(result.summary.worstMeters, 40);
  assert.equal(result.summary.totalMeters, 80);
  assert.deepEqual(result, audit(plan, { a: ['left', 'right'], b: ['straight'] }));
  assert.equal(solve(plan, readings).minimumChanges, 0);
});

test('a goal is terminal even with unreadable signs and outgoing edges', () => {
  const plan = { goal: 'g', nodes: [sign('g', { left: edge('g') })], starts: [start('at-goal', 'g', true)] };
  assert.deepEqual(audit(plan, {}).routes[0].path, ['g']);
  assert.equal(solve(plan, {}).reason, 'already-valid');
});

test('stairs fail only the step-free start; a shared change must fix both starts', () => {
  const plan = {
    goal: 'g',
    nodes: [sign('a', { left: edge('g', 5, true), right: edge('b', 10) }), sign('b', { straight: edge('g', 10) }), sign('g')],
    starts: [start('visitor', 'a'), start('wheelchair', 'a', true)],
  };
  const readings = { a: ['left'], b: ['straight'] };
  const before = audit(plan, readings);
  assert.equal(before.routes[0].ok, true);
  assert.equal(before.routes[1].reason, 'blocked-stairs');
  assert.equal(before.routes[1].at, 'a');
  assert.equal(before.routes[1].arrow, 'left');
  assert.deepEqual(before.routes[1].path, ['a', 'g']);
  assert.equal(before.summary.totalMeters, 5);
  assert.deepEqual(solve(plan, readings).changes, [{ node: 'a', arrow: 'right' }]);
  const ambiguous = audit(plan, { ...readings, a: ['right', 'left'] });
  assert.equal(ambiguous.routes[1].reason, 'blocked-stairs');
});

test('missing and empty readings are unresolved, not silently selected exits', () => {
  const plan = loopPlan();
  for (const readings of [{}, { a: [] }]) {
    const result = audit(plan, readings);
    assert.equal(validate(plan, readings).ok, true);
    assert.equal(result.routes[0].reason, 'unresolved');
    assert.deepEqual(result.routes[0].path, ['a']);
    assert.equal(solve(plan, readings).status, 'solved');
  }
});

test('an observed arrow without a physical path has a missing-path witness', () => {
  const plan = loopPlan();
  const result = audit(plan, { a: ['straight'] });
  assert.equal(result.routes[0].reason, 'missing-path');
  assert.equal(result.routes[0].at, 'a');
  assert.equal(result.routes[0].arrow, 'straight');
  assert.deepEqual(result.routes[0].path, ['a']);
  assert.deepEqual(result.routes[0].arrows, ['straight']);
  assert.equal(solve(plan, { a: ['straight'] }).status, 'solved');
});

test('dead ends and stairs-only approaches can be proved impossible in the supplied model', () => {
  const deadEnd = { goal: 'g', nodes: [sign('a'), sign('g')], starts: [start('s', 'a')] };
  const stairsOnly = { goal: 'g', nodes: [sign('a', { left: edge('g', 1, true) }), sign('g')], starts: [start('s', 'a', true)] };
  for (const plan of [deadEnd, stairsOnly]) {
    const result = solve(plan, {});
    assert.equal(result.status, 'impossible');
    assert.equal(result.complete, true);
    assert.equal(result.optimal, false);
    assert.equal(result.after.ok, false);
    assert.deepEqual(result.changes, []);
  }
});

test('zero-meter cycles still fail and zero-meter successful paths remain finite', () => {
  const plan = { goal: 'g', nodes: [sign('a', { left: edge('a', 0), right: edge('g', 0) }), sign('g')], starts: [start('s', 'a')] };
  assert.equal(audit(plan, { a: ['left', 'right'] }).routes[0].reason, 'loop');
  assert.equal(solve(plan, { a: ['left', 'right'] }).after.summary.totalMeters, 0);
});

test('converging branches are not loops, and each failing start gets a closed witness', () => {
  const plan = {
    goal: 'g',
    nodes: [sign('a', { left: edge('b', 1), right: edge('c', 5) }), sign('b', { straight: edge('c', 2) }), sign('c', { straight: edge('g', 3), back: edge('a', 1) }), sign('g')],
    starts: [start('from-a', 'a'), start('from-c', 'c')],
  };
  const good = audit(plan, { a: ['left', 'right'], b: ['straight'], c: ['straight'] });
  assert.equal(good.ok, true);
  assert.deepEqual(good.routes[0].path, ['a', 'c', 'g']);
  assert.equal(good.routes[0].meters, 8);
  const bad = audit(plan, { a: ['left', 'right'], b: ['straight'], c: ['back'] });
  assert.deepEqual(bad.routes[0].path, ['a', 'b', 'c', 'a']);
  assert.deepEqual(bad.routes[1].path, ['c', 'a', 'b', 'c']);
  assert.equal(bad.routes[1].reason, 'loop');
});

test('budget exhaustion exposes a feasible incumbent without claiming an optimum', () => {
  const result = solve(loopPlan(), { a: ['left'], b: ['back'] }, { budget: 2 });
  assert.equal(result.status, 'limit');
  assert.equal(result.reason, 'budget-exhausted');
  assert.equal(result.explored, 2);
  assert.equal(result.complete, false);
  assert.equal(result.optimal, false);
  assert.equal(result.after.ok, true);
  assert.deepEqual(result.changes, [{ node: 'a', arrow: 'right' }]);
  assert.equal('minimumChanges' in result, false);
  const noCandidate = solve(loopPlan(), { a: ['left'], b: ['back'] }, { budget: 1 });
  assert.equal(noCandidate.status, 'limit');
  assert.deepEqual(noCandidate.changes, []);
  assert.equal(noCandidate.after.ok, false);
  assert.equal(noCandidate.explored, 1);
});

test('the last available budget slot can complete an exact proof', () => {
  const plan = { goal: 'g', nodes: [sign('a', { right: edge('g') }), sign('g')], starts: [start('s', 'a')] };
  assert.equal(solve(plan, {}, { budget: 2 }).status, 'solved');
  const impossible = { ...plan, starts: [start('s', 'a', true)], nodes: [sign('a', { right: edge('g', 1, true) }), sign('g')] };
  assert.equal(solve(impossible, {}, { budget: 2 }).status, 'impossible');
});

test('large searches stop before expansion; unreachable signs do not use the search bound', () => {
  const nodes = Array.from({ length: 13 }, (_, index) => sign(`n${index}`, { straight: edge(index === 12 ? 'g' : `n${index + 1}`) }));
  const plan = { goal: 'g', nodes: [...nodes, sign('g')], starts: [start('s', 'n0')] };
  assert.equal(solve(plan, {}).reason, 'graph-limit');
  const smallerReachable = { ...plan, starts: [start('s', 'n12')] };
  assert.equal(solve(smallerReachable, {}).status, 'solved');
});

test('apply and solve preserve inputs, including nested arrow arrays', () => {
  const plan = loopPlan();
  const readings = { a: ['left'], b: ['back'] };
  const snapshot = JSON.stringify({ plan, readings });
  const changed = apply(readings, [{ node: 'b', arrow: 'straight' }]);
  changed.a.push('right');
  assert.deepEqual(readings.a, ['left']);
  solve(plan, readings);
  assert.equal(JSON.stringify({ plan, readings }), snapshot);
  const special = JSON.parse('{"__proto__":["left"]}');
  const copy = apply(special, [{ node: '__proto__', arrow: 'right' }]);
  assert.deepEqual(copy.__proto__, ['right']);
  assert.equal(Object.getPrototypeOf(copy), Object.prototype);
  assert.deepEqual(special.__proto__, ['left']);
});

test('validation rejects malformed inputs instead of producing successful or impossible proofs', () => {
  const invalidCases = [
    [null, {}],
    [{ ...loopPlan(), goal: 'unknown' }, {}],
    [{ ...loopPlan(), nodes: [] }, {}],
    [{ ...loopPlan(), nodes: Array.from({ length: 65 }, (_, index) => sign(String(index))) }, {}],
    [{ ...loopPlan(), starts: Array.from({ length: 65 }, (_, index) => start(String(index), 'a')) }, {}],
    [{ ...loopPlan(), nodes: [sign('a'), sign('a'), sign('hall')] }, {}],
    [{ ...loopPlan(), starts: [start('same', 'a'), start('same', 'b')] }, {}],
    [{ ...loopPlan(), starts: [{ id: 's', node: 'a' }] }, {}],
    [{ ...loopPlan(), nodes: [sign('a', { left: edge('nowhere') }), sign('hall')] }, {}],
    [{ ...loopPlan(), nodes: [sign('a', { left: edge('hall', -1) }), sign('hall')] }, {}],
    [{ ...loopPlan(), nodes: [sign('a', { left: edge('hall', Infinity) }), sign('hall')] }, {}],
    [{ ...loopPlan(), nodes: [sign('a', { left: { to: 'hall', meters: 1 } }), sign('hall')] }, {}],
    [{ ...loopPlan(), nodes: [sign('a', { north: edge('hall') }), sign('hall')] }, {}],
    [loopPlan(), { unknown: ['left'] }],
    [loopPlan(), { a: ['north'] }],
    [loopPlan(), { a: ['left', 'left'] }],
    [loopPlan(), { a: 'left' }],
    [loopPlan(), { a: Array(1) }],
    [loopPlan(), null],
  ];
  for (const [plan, readings] of invalidCases) {
    const diagnostics = validate(plan, readings);
    assert.equal(diagnostics.ok, false);
    assert.ok(diagnostics.errors.length);
    assert.throws(() => audit(plan, readings), error => error instanceof TypeError && error.issues.length > 0);
    assert.throws(() => solve(plan, readings), TypeError);
  }
  for (const budget of [0, -1, 1.5, NaN, Infinity, 100_001, '10']) {
    assert.throws(() => solve(loopPlan(), {}, { budget }), RangeError);
  }
  assert.throws(() => apply({}, [{ node: 'a', arrow: 'up' }]), TypeError);
  assert.throws(() => apply({}, [{ node: 'a', arrow: 'left' }, { node: 'a', arrow: 'right' }]), TypeError);
});

// Independent oracle: expand every possible walk to |V| edges. Any unfinished
// walk then repeats a node, so universal arrival fails. No DFS/memoized solver is used.
function oracleAudit(plan, readings) {
  const byId = Object.fromEntries(plan.nodes.map(node => [node.id, node]));
  const distances = [];
  for (const entry of plan.starts) {
    const queue = [{ node: entry.node, depth: 0, meters: 0 }];
    let longest = 0;
    while (queue.length) {
      const current = queue.pop();
      if (current.node === plan.goal) { longest = Math.max(longest, current.meters); continue; }
      if (current.depth >= plan.nodes.length) return { ok: false };
      const arrows = readings[current.node] ?? [];
      if (!arrows.length) return { ok: false };
      for (const arrow of arrows) {
        const physical = byId[current.node].edges[arrow];
        if (!physical || (entry.stepFree && physical.stairs)) return { ok: false };
        queue.push({ node: physical.to, depth: current.depth + 1, meters: current.meters + physical.meters });
      }
    }
    distances.push(longest);
  }
  return { ok: true, total: distances.reduce((sum, distance) => sum + distance, 0), worst: Math.max(...distances) };
}

// Cartesian product of keep/replace assignments, independent of production's
// increasing-cardinality enumeration and physical-reachability pruning.
function oracleSolve(plan, readings) {
  const editable = plan.nodes.filter(node => node.id !== plan.goal);
  let best;
  function product(index, candidate, cost) {
    if (index === editable.length) {
      const outcome = oracleAudit(plan, candidate);
      if (outcome.ok && (!best || cost < best.cost
        || (cost === best.cost && outcome.total < best.total)
        || (cost === best.cost && outcome.total === best.total && outcome.worst < best.worst))) {
        best = { cost, ...outcome };
      }
      return;
    }
    const node = editable[index];
    product(index + 1, candidate, cost);
    for (const arrow of Object.keys(node.edges)) {
      if (candidate[node.id]?.length === 1 && candidate[node.id][0] === arrow) continue;
      product(index + 1, { ...candidate, [node.id]: [arrow] }, cost + 1);
    }
  }
  product(0, readings, 0);
  return best;
}

test('independent exhaustive oracle: 2,592 two-sign graph/reading/access combinations', () => {
  const targets = ['a', 'b', 'g'];
  const possibilities = [[], ['left'], ['right'], ['left', 'right']];
  let checked = 0;
  for (let topology = 0; topology < 81; topology += 1) {
    const destination = position => targets[Math.floor(topology / (3 ** position)) % 3];
    for (const stairCase of [false, true]) {
      const plan = {
        goal: 'g',
        nodes: [
          sign('a', { left: edge(destination(0), 2, stairCase), right: edge(destination(1), 7) }),
          sign('b', { left: edge(destination(2), 3), right: edge(destination(3), 5, stairCase) }),
          sign('g'),
        ],
        starts: [start('visitor', 'a'), start('accessible-a', 'a', true), start('accessible-b', 'b', true)],
      };
      for (const a of possibilities) for (const b of possibilities) {
        const readings = { a, b };
        const context = JSON.stringify({ topology, stairCase, readings });
        assert.equal(audit(plan, readings).ok, oracleAudit(plan, readings).ok, context);
        const expected = oracleSolve(plan, readings);
        const actual = solve(plan, readings);
        assert.equal(actual.status, expected ? 'solved' : 'impossible', context);
        assert.equal(actual.complete, true, context);
        if (expected) {
          assert.equal(actual.minimumChanges, expected.cost, context);
          assert.equal(actual.changes.length, expected.cost, context);
          assert.equal(actual.after.summary.totalMeters, expected.total, context);
          assert.equal(actual.after.summary.worstMeters, expected.worst, context);
          assert.equal(oracleAudit(plan, apply(readings, actual.changes)).ok, true, context);
        }
        checked += 1;
      }
    }
  }
  assert.equal(checked, 2_592);
});

test('three-sign exhaustive reading sets include physically unavailable observations', () => {
  const plan = {
    goal: 'g',
    nodes: [sign('a', { left: edge('b', 2), right: edge('c', 5) }), sign('b', { left: edge('a', 1), right: edge('g', 4) }), sign('c', { left: edge('g', 3, true), right: edge('b', 2) }), sign('g')],
    starts: [start('a-visitor', 'a'), start('c-step-free', 'c', true)],
  };
  const possibilities = [[], ['left'], ['right'], ['left', 'right'], ['straight']];
  let checked = 0;
  for (const a of possibilities) for (const b of possibilities) for (const c of possibilities) {
    const readings = { a, b, c };
    const expected = oracleSolve(plan, readings);
    const actual = solve(plan, readings);
    assert.equal(actual.status, expected ? 'solved' : 'impossible');
    if (expected) {
      assert.equal(actual.minimumChanges, expected.cost);
      assert.equal(actual.after.summary.totalMeters, expected.total);
      assert.equal(actual.after.summary.worstMeters, expected.worst);
    }
    checked += 1;
  }
  assert.equal(checked, 125);
});
