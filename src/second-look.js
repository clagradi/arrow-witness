import { apply, audit } from './graph.js';

const ARROWS = ['left', 'right', 'straight', 'back'];
const MAX_SIGNS = 12;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const sorted = values => [...values].sort(compare);

function witness({ path, arrows, meters, at, arrow }) {
  return {
    path: [...path], arrows: [...arrows], meters,
    ...(at !== undefined ? { at } : {}),
    ...(arrow !== undefined ? { arrow } : {}),
  };
}

/**
 * Independently replace each recorded single arrow with each other mapped exit.
 * Choose up to budget signs covering the most distinct currently passing walks.
 * This is a request to collect new evidence, not a proposed reading or repair.
 */
export function secondLook(plan, readings, { budget = 2 } = {}) {
  const baseline = audit(plan, readings);
  if (!Number.isInteger(budget) || budget < 1 || budget > 3) {
    throw new RangeError('Second-look budget must be 1, 2, or 3 signs.');
  }
  const passedWalkIds = sorted(baseline.routes.filter(route => route.ok).map(route => route.id));
  const passed = new Set(passedWalkIds);
  const candidates = plan.nodes.filter(node => node.id !== plan.goal
    && own(readings, node.id) && readings[node.id].length === 1)
    .map(node => ({
      node: node.id,
      recorded: readings[node.id][0],
      arrows: ARROWS.filter(arrow => own(node.edges, arrow) && arrow !== readings[node.id][0]),
    }))
    .filter(candidate => candidate.arrows.length)
    .sort((a, b) => compare(a.node, b.node));
  if (candidates.length > MAX_SIGNS) {
    throw new RangeError(`Second look supports at most ${MAX_SIGNS} single-arrow signs with alternate mapped exits.`);
  }
  const signs = candidates.map(({ node, recorded, arrows }) => {
    const alternatives = arrows.map(arrow => {
      // apply() copies every reading and safely handles user IDs such as __proto__.
      // Each audit starts from the original readings, never a previous alternate.
      const result = audit(plan, apply(readings, [{ node, arrow }]));
      const failures = result.routes.filter(route => passed.has(route.id) && !route.ok)
        .sort((a, b) => compare(a.id, b.id))
        .map(route => ({ id: route.id, reason: route.reason, witness: witness(route) }));
      return { arrow, failures };
    });
    return {
      node, recorded,
      affectedWalkIds: sorted(new Set(alternatives.flatMap(alternate => alternate.failures.map(route => route.id)))),
      alternatives,
    };
  });

  let best = { nodes: [], coveredWalkIds: [] };
  // Sorted traversal fixes exact ties to raw string ID order. Including the empty
  // subset and preferring fewer signs avoids spending a reread without coverage.
  function enumerate(index, nodes, covered) {
    if (covered.size > best.coveredWalkIds.length
      || (covered.size === best.coveredWalkIds.length && nodes.length < best.nodes.length)) {
      best = { nodes: [...nodes], coveredWalkIds: sorted(covered) };
    }
    if (nodes.length === budget) return;
    for (let next = index; next < signs.length; next += 1) {
      const sign = signs[next];
      enumerate(next + 1, [...nodes, sign.node], new Set([...covered, ...sign.affectedWalkIds]));
    }
  }
  enumerate(0, [], new Set());
  return {
    passedWalkIds,
    signs,
    selection: { budget, ...best, coveredCount: best.coveredWalkIds.length },
  };
}
