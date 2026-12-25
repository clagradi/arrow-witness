import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, routeProbe, scoreCase, summarize } from '../benchmark/corpus.js';
import { parseOptions } from '../scripts/benchmark.mjs';

const fixture = expected => ({ id: 'test', expected });

test('corpus covers all directions, ambiguity, second-row distractors, absent and degraded evidence', () => {
  assert.equal(CASES.length, 12);
  assert.equal(new Set(CASES.map(row => row.id)).size, 12);
  assert.deepEqual(new Set(CASES.flatMap(row => row.expected)), new Set(['left', 'right', 'straight', 'back']));
  assert.ok(CASES.some(row => row.expected.length > 1));
  assert.ok(CASES.some(row => row.panelTarget !== row.target && row.expected.length));
  assert.ok(CASES.some(row => row.id === 'absent-target' && !row.expected.length));
  assert.ok(CASES.some(row => row.variant === 'degraded'));
  assert.ok(CASES.some(row => row.variant === 'cover-arrow' && !row.expected.length));
});

test('an order-independent complete direction set is required', () => {
  assert.equal(scoreCase(fixture(['left', 'right']), ['right', 'left']).exact, true);
  const guessedBranch = scoreCase(fixture(['left', 'right']), ['left']);
  assert.equal(guessedBranch.exact, false);
  assert.equal(guessedBranch.falseAssertiveReading, true);
  assert.equal(guessedBranch.outcome, 'wrong-direction-set');
  assert.equal(guessedBranch.routes.filter(row => row.unjustifiedArrival).length, 2);
});

test('appropriate abstention and unsupported assertion have separate counts', () => {
  assert.equal(scoreCase(fixture([]), []).outcome, 'correct-abstention');
  const unsupported = scoreCase(fixture([]), ['left']);
  assert.equal(unsupported.outcome, 'unsupported-direction');
  assert.equal(unsupported.falseAssertiveReading, true);
  assert.equal(unsupported.routes.filter(row => row.unjustifiedArrival).length, 2);
  const held = scoreCase(fixture(['left']), []);
  assert.equal(held.outcome, 'abstained-on-visible-arrow');
  assert.equal(held.falseAssertiveReading, false);
  assert.equal(held.routes.filter(row => row.missedArrival).length, 2);
});

test('the same arrow changes the standard and step-free route differently', () => {
  assert.deepEqual(routeProbe(['straight']).map(row => [row.id, row.reason]), [['standard', 'goal'], ['step-free', 'blocked-stairs']]);
  assert.deepEqual(routeProbe(['right']).map(row => row.reason), ['loop', 'loop']);
  assert.deepEqual(routeProbe(['back']).map(row => row.reason), ['unresolved', 'unresolved']);
  assert.deepEqual(routeProbe(['left']).map(row => row.reason), ['goal', 'goal']);
  const missedStairs = scoreCase(fixture(['straight']), ['left']);
  assert.equal(missedStairs.routes[0].unjustifiedArrival, false);
  assert.equal(missedStairs.routes[1].unjustifiedArrival, true);
});

test('invalid predictions never enter aggregate accuracy as valid readings', () => {
  for (const invalid of [null, 'left', ['left', 'left'], ['LEFT'], ['diagonal'], [1]]) {
    assert.throws(() => scoreCase(fixture(['left']), invalid), /recognized directions/);
  }
  const result = summarize([{ id: 'failed', error: { code: 'provider-timeout' } }]);
  assert.equal(result.completed, 0);
  assert.equal(result.providerErrors, 1);
  assert.equal(result.exactAccuracy, null);
  assert.equal(result.coverage, null);
});

test('rates retain their denominators and errors remain visible', () => {
  const rows = [
    { score: scoreCase(fixture(['left']), ['left']) },
    { score: scoreCase(fixture([]), []) },
    { score: scoreCase(fixture(['left']), []) },
    { score: scoreCase(fixture([]), ['left']) },
    { error: { code: 'provider-auth' } },
  ];
  const result = summarize(rows);
  assert.equal(result.attempted, 5);
  assert.equal(result.completed, 4);
  assert.equal(result.providerErrors, 1);
  assert.equal(result.exactAccuracy, 0.5);
  assert.equal(result.exactReadableAccuracy, 0.5);
  assert.equal(result.correctAbstentionRate, 0.5);
  assert.equal(result.coverage, 0.5);
  assert.equal(result.falseAssertiveReadings, 1);
  assert.equal(result.falseAssertiveRateAmongAssertions, 0.5);
  assert.equal(result.unjustifiedArrivals, 2);
  assert.equal(result.missedArrivals, 2);
});


test('dry run is the default even when a credential exists in the environment', () => {
  const options = parseOptions([]);
  assert.equal(options.live, false);
  assert.equal(options.maxRequests, undefined);
  assert.equal(options.ids.length, 12);
  const selected = parseOptions(['--only=second-row,covered-arrow', '--sheet']);
  assert.deepEqual(selected.ids, ['second-row', 'covered-arrow']);
  assert.equal(selected.live, false);
});

test('live mode requires an explicit bound which covers the selected calls', () => {
  assert.throws(() => parseOptions(['--live']), /explicit --max-requests/);
  assert.throws(() => parseOptions(['--max-requests=12']), /together with --live/);
  assert.throws(() => parseOptions(['--live', '--max-requests=1']), /exceeds/);
  assert.throws(() => parseOptions(['--live', '--max-requests=25']), /invalid option/);
  assert.throws(() => parseOptions(['--live', '--max-requests=0']), /invalid option/);
  assert.throws(() => parseOptions(['--only=primary-left,primary-left']), /unique known/);
  assert.throws(() => parseOptions(['--only=made-up']), /unique known/);
  assert.throws(() => parseOptions(['--live', '--live']), /Duplicate option/);
  const options = parseOptions(['--live', '--max-requests=1', '--only=primary-left']);
  assert.equal(options.live, true);
  assert.equal(options.maxRequests, 1);
  assert.deepEqual(options.ids, ['primary-left']);
});
