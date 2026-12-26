import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from '../src/graph.js';
import { secondLook } from '../src/second-look.js';

const edge = (to, stairs = false, meters = 1) => ({ to, stairs, meters });
const node = (id, edges = {}) => ({ id, edges });
const start = (id, at, stepFree = false) => ({ id, node: at, stepFree });
const freeze = object => {
  Object.freeze(object);
  for (const value of Object.values(object)) if (value && typeof value === 'object') freeze(value);
  return object;
};

function oneSign() {
  return {
    goal: 'g',
    nodes: [node('a', { left: edge('g'), right: edge('a'), straight: edge('g', true, 4) }), node('g')],
    starts: [start('walk', 'a'), start('step-free', 'a', true)],
  };
}

function tradeOff() {
  return {
    plan: {
      goal: 'g',
      nodes: [
        ...['a', 'b', 'c'].map(id => node(id, { left: edge('g'), right: edge(id) })),
        node('ab', { left: edge('a'), right: edge('b') }),
        node('ac', { left: edge('a'), right: edge('c') }), node('g'),
      ],
      starts: [start('1', 'ab'), start('2', 'ab'), start('3', 'ac'), start('4', 'ac'), start('5', 'b'), start('6', 'c')],
    },
    readings: { a: ['left'], b: ['left'], c: ['left'], ab: ['left', 'right'], ac: ['left', 'right'] },
  };
}

test('enumerates other mapped exits only, with separate stairs and loop witnesses', () => {
  const result = secondLook(oneSign(), { a: ['left'] }, { budget: 1 });
  assert.deepEqual(result.passedWalkIds, ['step-free', 'walk']);
  assert.deepEqual(result.signs, [{
    node: 'a', recorded: 'left', affectedWalkIds: ['step-free', 'walk'],
    alternatives: [
      { arrow: 'right', failures: [
        { id: 'step-free', reason: 'loop', witness: { path: ['a', 'a'], arrows: ['right'], meters: 1, at: 'a' } },
        { id: 'walk', reason: 'loop', witness: { path: ['a', 'a'], arrows: ['right'], meters: 1, at: 'a' } },
      ] },
      { arrow: 'straight', failures: [
        { id: 'step-free', reason: 'blocked-stairs', witness: { path: ['a', 'g'], arrows: ['straight'], meters: 4, at: 'a', arrow: 'straight' } },
      ] },
    ],
  }]);
  assert.deepEqual(result.selection, { budget: 1, nodes: ['a'], coveredWalkIds: ['step-free', 'walk'], coveredCount: 2 });
});

test('exact coverage beats greedy overlap and leaves an unnecessary third reread unused', () => {
  const { plan, readings } = tradeOff();
  const single = secondLook(plan, readings, { budget: 1 });
  assert.deepEqual(single.signs.map(sign => [sign.node, sign.affectedWalkIds]), [
    ['a', ['1', '2', '3', '4']], ['b', ['1', '2', '5']], ['c', ['3', '4', '6']],
  ]);
  assert.deepEqual(single.selection.nodes, ['a']);
  for (const budget of [2, 3]) {
    const { selection } = secondLook(plan, readings, { budget });
    assert.deepEqual(selection.nodes, ['b', 'c']);
    assert.deepEqual(selection.coveredWalkIds, ['1', '2', '3', '4', '5', '6']);
    assert.equal(selection.coveredCount, 6);
  }
});

test('each alternate changes only one sign and retains other ambiguous readings', () => {
  const plan = {
    goal: 'g',
    nodes: [node('a', { left: edge('b'), right: edge('g') }), node('b', { left: edge('g'), right: edge('a') }), node('g')],
    starts: [start('s', 'a')],
  };
  const readings = { a: ['right'], b: ['left', 'right'] };
  const result = secondLook(plan, readings);
  assert.deepEqual(result.signs.map(sign => sign.node), ['a']);
  const [failure] = result.signs[0].alternatives[0].failures;
  assert.equal(failure.reason, 'loop');
  assert.deepEqual(failure.witness.path, ['a', 'b', 'a']);
  assert.deepEqual(readings.b, ['left', 'right']);
});

test('skips missing, unreadable, multi-arrow, goal and physically unchangeable signs', () => {
  const plan = {
    goal: 'g',
    nodes: [
      node('missing', { left: edge('g'), right: edge('missing') }),
      node('unknown', { left: edge('g'), right: edge('unknown') }),
      node('multi', { left: edge('g'), right: edge('g') }),
      node('fixed', { left: edge('g') }), node('g', { left: edge('g'), right: edge('g') }),
    ],
    starts: [start('s', 'fixed')],
  };
  const result = secondLook(plan, { unknown: [], multi: ['left', 'right'], fixed: ['left'], g: ['left'] });
  assert.deepEqual(result.signs, []);
  assert.deepEqual(result.selection.nodes, []);
});

test('already failing walks never count, including when there are zero passes', () => {
  const plan = oneSign();
  plan.starts.push(start('unreadable', 'g'));
  // Reassign this walk to its own unresolved approach; leave the goal terminal.
  plan.nodes.push(node('u'));
  plan.starts.at(-1).node = 'u';
  const mixed = secondLook(plan, { a: ['left'] });
  assert.deepEqual(mixed.passedWalkIds, ['step-free', 'walk']);
  assert.ok(mixed.signs.every(sign => !sign.affectedWalkIds.includes('unreadable')));
  const zero = secondLook(plan, { a: ['right'] });
  assert.deepEqual(zero.passedWalkIds, []);
  assert.deepEqual(zero.selection, { budget: 2, nodes: [], coveredWalkIds: [], coveredCount: 0 });
  assert.ok(zero.signs[0].alternatives.every(alternate => alternate.failures.length === 0));
});

test('frozen inputs stay unchanged and returned witnesses do not alias their arrays', () => {
  const sample = freeze({ plan: oneSign(), readings: { a: ['left'] } });
  const before = JSON.stringify(sample);
  const result = secondLook(sample.plan, sample.readings);
  result.signs[0].alternatives[0].failures[0].witness.path.push('edited');
  result.signs[0].alternatives[0].failures[0].witness.arrows.push('back');
  assert.equal(JSON.stringify(sample), before);
  assert.deepEqual(result.signs[0].alternatives[0].failures[1].witness.path, ['a', 'a']);
});

test('special user IDs and null-prototype readings stay safe; ties use raw stable ID order', () => {
  const ids = ['z', '__proto__', 'constructor', 'A'];
  const plan = {
    goal: 'g', nodes: [...ids.map(id => node(id, { left: edge('g'), right: edge(id) })), node('g')],
    starts: ids.map(id => start(id, id)),
  };
  const readings = Object.assign(Object.create(null), Object.fromEntries(ids.map(id => [id, ['left']])));
  const result = secondLook(freeze(plan), freeze(readings), { budget: 2 });
  assert.deepEqual(result.signs.map(sign => sign.node), ['A', '__proto__', 'constructor', 'z']);
  assert.deepEqual(result.selection.nodes, ['A', '__proto__']);
  assert.deepEqual(result.selection.coveredWalkIds, ['A', '__proto__']);
  assert.equal(Object.getPrototypeOf(readings), null);
  assert.deepEqual(readings.__proto__, ['left']);
  assert.deepEqual(result, secondLook({ ...plan, nodes: [...plan.nodes].reverse(), starts: [...plan.starts].reverse() }, readings, { budget: 2 }));
});

test('a smaller subset wins equal coverage even when visited after a larger subset', () => {
  const plan = {
    goal: 'g',
    nodes: [node('a', { left: edge('z'), right: edge('a') }), node('z', { left: edge('g'), right: edge('z') }), node('g')],
    starts: [start('1', 'a'), start('2', 'z')],
  };
  assert.deepEqual(secondLook(plan, { a: ['left'], z: ['left'] }, { budget: 2 }).selection.nodes, ['z']);
});

test('independent enumeration agrees with every mapped one-sign audit in a branching plan', () => {
  const { plan, readings } = tradeOff();
  const result = secondLook(plan, readings);
  for (const sign of result.signs) for (const alternate of sign.alternatives) {
    const hypothetical = structuredClone(readings);
    hypothetical[sign.node] = [alternate.arrow];
    const failed = audit(plan, hypothetical).routes.filter(route => !route.ok);
    assert.deepEqual(alternate.failures.map(failure => failure.id), failed.map(route => route.id).sort());
    for (const failure of alternate.failures) {
      const route = failed.find(route => route.id === failure.id);
      assert.equal(failure.reason, route.reason);
      assert.deepEqual(failure.witness.path, route.path);
      assert.deepEqual(failure.witness.arrows, route.arrows);
      assert.equal(failure.witness.meters, route.meters);
    }
  }
});

test('rejects invalid budgets, malformed inputs and more than 12 eligible signs', () => {
  for (const budget of [0, 4, 1.5, '2', NaN]) {
    assert.throws(() => secondLook(oneSign(), { a: ['left'] }, { budget }), /budget must be 1, 2, or 3/);
  }
  assert.throws(() => secondLook(oneSign(), { a: ['diagonal'] }), /Use an array/);
  assert.throws(() => secondLook({ ...oneSign(), goal: 'absent' }, {}), /Goal must be a known node/);
  const ids = Array.from({ length: 13 }, (_, index) => `n${index}`);
  const plan = { goal: 'g', nodes: [...ids.map(id => node(id, { left: edge('g'), right: edge(id) })), node('g')], starts: [start('s', 'n0')] };
  const readings = Object.fromEntries(ids.map(id => [id, ['left']]));
  assert.throws(() => secondLook(plan, readings), /at most 12 single-arrow signs/);
  const twelve = { ...plan, nodes: plan.nodes.filter(node => node.id !== 'n12') };
  delete readings.n12;
  assert.equal(secondLook(twelve, readings, { budget: 3 }).signs.length, 12);
});
