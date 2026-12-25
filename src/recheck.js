import { audit } from './graph.js';

// Match the audit module's stable direction order. No likelihood is assigned.
const ARROWS = ['left', 'right', 'straight', 'back'];
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/**
 * Rank single-sign observations which could change route outcomes.
 * These are independent hypotheses, never proposed replacements or proofs.
 */
export function rechecks(plan, readings) {
  // audit() validates the supplied graph and every reading before any hypotheses.
  const baseline = audit(plan, readings);
  const originallyPassed = new Map(baseline.routes.map(route => [route.id, route.ok]));
  const suggestions = [];
  for (const node of plan.nodes) {
    if (node.id === plan.goal) continue;
    const observed = own(readings, node.id) ? readings[node.id] : [];
    if (observed.length === 1) continue;
    const possible = observed.length ? ARROWS.filter(arrow => observed.includes(arrow)) : ARROWS;
    const routeOutcomes = [];
    const alternatives = possible.map(arrow => {
      // A new own data property also handles special IDs such as "__proto__".
      // Other readings, including all their ambiguity, remain unchanged.
      const hypothetical = Object.fromEntries([...Object.entries(readings), [node.id, [arrow]]]);
      const result = audit(plan, hypothetical);
      routeOutcomes.push(result.routes.map(route => route.ok));
      return {
        arrow,
        passed: result.summary.passed,
        affected: result.routes.filter(route => route.ok && !originallyPassed.get(route.id)).map(route => route.id),
      };
    });
    const swing = plan.starts.filter((_, index) => {
      const outcomes = routeOutcomes.map(result => result[index]);
      return outcomes.some(Boolean) && outcomes.some(value => !value);
    }).length;
    const gain = Math.max(0, ...alternatives.map(result => result.passed - baseline.summary.passed));
    if (swing || gain) suggestions.push({
      node: node.id, kind: observed.length ? 'ambiguous' : 'unreadable', swing, gain, alternatives,
    });
  }
  return suggestions.sort((a, b) => b.swing - a.swing || b.gain - a.gain || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0));
}
