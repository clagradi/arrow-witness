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

// Audit only after an observer commits. A shorter or more successful walk is
// never evidence that a reader actually saw a particular arrow.
export function readingImpact(plan, readings, event) {
  const { node, from, withoutHints, beforeRequest, draft, to } = event;
  if (node === plan.goal || !plan.nodes.some(n => n.id === node)) throw new TypeError('Expected a sign approach.');
  const variants = [];
  function include(source, arrows) {
    const observation = Object.fromEntries([...Object.entries(readings), [node, arrows]]);
    const { routes, summary } = audit(plan, observation);
    const ordered = ARROWS.filter(a => arrows.includes(a));
    const known = variants.find(v => v.arrows.join() === ordered.join());
    if (known) {
      if (source !== 'selection') known.sources.push(source);
      return;
    }
    variants.push({
      sources: [source], arrows: ordered, passed: summary.passed,
      walks: routes.map(({id, ok, reason, path, arrows, at}) =>
        ({id, ok, reason, path, arrows, ...(at !== undefined ? {at} : {})})),
    });
  }
  include('earlier', from);
  if (withoutHints !== undefined) include('blind', withoutHints);
  // An untouched new upload has no choices. It is not a recorded abstention.
  if (beforeRequest?.length) include('selection', beforeRequest);
  if (draft) include('model', draft.arrows);
  include('saved', to);
  if (variants.length < 2) return null;
  const affected = plan.starts.filter((_, i) =>
    variants.some(v => v.walks[i].ok !== variants[0].walks[i].ok)
  ).map(start => start.id);
  return { node, affected, variants };
}
