import { ARROWS, canonical, routeProbe } from '../src/probe.js';
export { ARROWS, routeProbe };

// Labels follow the generated pixels. These examples are public development fixtures.
export const CORPUS_VERSION = '1';
const example = (id, description, panelTarget, drawn, target, expected, variant = 'original') =>
  Object.freeze({ id, description, panelTarget, drawn: Object.freeze(drawn), target, expected: Object.freeze(expected), variant });
export const CASES = Object.freeze([
  example('primary-left', 'Primary row, left arrow', 'Main Hall', ['left'], 'Main Hall', ['left']),
  example('primary-right', 'Primary row, right arrow', 'Main Hall', ['right'], 'Main Hall', ['right']),
  example('primary-straight', 'Primary row, upward arrow', 'Main Hall', ['straight'], 'Main Hall', ['straight']),
  example('primary-back', 'Primary row, downward arrow', 'Main Hall', ['back'], 'Main Hall', ['back']),
  example('two-arrows', 'Two visible directions on the same row', 'Main Hall', ['left', 'right'], 'Main Hall', ['left', 'right']),
  example('second-row', 'Requested label is on the second row', 'Workshop', ['right'], 'Terrace', ['straight']),
  example('second-row-distractor', 'Left arrow belongs to another destination', 'Main Hall', ['left'], 'Terrace', ['straight']),
  example('absent-target', 'Requested destination is absent', 'Workshop', ['right'], 'First aid', []),
  example('missing-arrow', 'Destination is visible, arrow is missing', 'Main Hall', [], 'Main Hall', []),
  example('covered-arrow', 'Opaque tape fully covers the requested arrow', 'Main Hall', ['left'], 'Main Hall', [], 'cover-arrow'),
  example('degraded-readable', 'Low resolution and lower contrast; original left glyph remains visible', 'Main Hall', ['left'], 'Main Hall', ['left'], 'degraded'),
  example('covered-label', 'Requested label is fully covered; neighbouring row remains visible', 'Main Hall', ['right'], 'Main Hall', [], 'cover-label'),
]);

const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

export function scoreCase(fixture, actual) {
  const expected = canonical(fixture.expected);
  const predicted = canonical(actual);
  const exact = same(expected, predicted);
  const outcome = exact ? (expected.length ? 'correct-reading' : 'correct-abstention')
    : !predicted.length ? 'abstained-on-visible-arrow'
      : !expected.length ? 'unsupported-direction' : 'wrong-direction-set';
  const truthRoutes = routeProbe(expected);
  const predictedRoutes = routeProbe(predicted);
  const routes = truthRoutes.map((truth, i) => ({
    start: truth.id, reference: truth.reason, predicted: predictedRoutes[i].reason,
    unjustifiedArrival: !truth.arrives && predictedRoutes[i].arrives,
    missedArrival: truth.arrives && !predictedRoutes[i].arrives,
  }));
  return {
    id: fixture.id, expected, predicted, exact, outcome,
    // Operational definition, not the model's probability or self-reported confidence.
    falseAssertiveReading: !exact && predicted.length > 0,
    routes,
  };
}

export function summarize(rows) {
  const scored = rows.filter(row => row.score).map(row => row.score);
  const count = outcome => scored.filter(row => row.outcome === outcome).length;
  const ratio = (value, total) => total ? value / total : null;
  const exact = scored.filter(row => row.exact).length;
  const asserted = scored.filter(row => row.predicted.length > 0).length;
  const falseAssertive = scored.filter(row => row.falseAssertiveReading).length;
  const visible = scored.filter(row => row.expected.length > 0).length;
  const absentOrObscured = scored.length - visible;
  return {
    attempted: rows.length, completed: scored.length, providerErrors: rows.length - scored.length,
    correctReadings: count('correct-reading'), correctAbstentions: count('correct-abstention'),
    abstentionsOnVisibleArrows: count('abstained-on-visible-arrow'),
    unsupportedDirections: count('unsupported-direction'), wrongDirectionSets: count('wrong-direction-set'),
    exactAccuracy: ratio(exact, scored.length),
    exactReadableAccuracy: ratio(count('correct-reading'), visible),
    correctAbstentionRate: ratio(count('correct-abstention'), absentOrObscured),
    coverage: ratio(asserted, scored.length),
    falseAssertiveReadings: falseAssertive, falseAssertiveRateAmongAssertions: ratio(falseAssertive, asserted),
    routeProbes: 2 * scored.length,
    unjustifiedArrivals: scored.flatMap(row => row.routes).filter(route => route.unjustifiedArrival).length,
    missedArrivals: scored.flatMap(row => row.routes).filter(route => route.missedArrival).length,
  };
}
