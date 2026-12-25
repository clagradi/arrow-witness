/** Offline, finite-model checks for oriented sign approaches. No dependencies. */
const ARROWS = ['left', 'right', 'straight', 'back'];
const MAX_NODES = 64;
const MAX_STARTS = 64;
const MAX_EDITABLE = 12;
const DEFAULT_BUDGET = 25_000;
const MAX_BUDGET = 100_000;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const id = value => typeof value === 'string' && value.length > 0 && value.length <= 128;

function readingErrors(readings, errors, knownNodes) {
  const issue = (code, path, message) => errors.push({ code, path, message });
  if (!record(readings)) {
    issue('readings', 'readings', 'Readings must be an object of arrow arrays.');
    return;
  }
  for (const [node, arrows] of Object.entries(readings)) {
    if (!id(node) || (knownNodes && !knownNodes.has(node))) {
      issue('unknown-node', `readings.${node}`, 'A reading must refer to a known node.');
    }
    if (!Array.isArray(arrows) || arrows.length > 4 || Array.from(arrows).some(arrow => !ARROWS.includes(arrow))) {
      issue('arrows', `readings.${node}`, 'Use an array of left, right, straight, or back.');
    } else if (new Set(arrows).size !== arrows.length) {
      issue('duplicate-arrow', `readings.${node}`, 'Possible arrows must be unique.');
    }
  }
}

/** Returns diagnostics; a missing/empty reading is valid but unresolved. */
export function validate(plan, readings) {
  const errors = [];
  const issue = (code, path, message) => errors.push({ code, path, message });
  if (!record(plan)) {
    issue('plan', 'plan', 'Plan must be an object.');
    readingErrors(readings, errors);
    return { ok: false, errors };
  }
  const nodes = new Map();
  if (!Array.isArray(plan.nodes) || !plan.nodes.length || plan.nodes.length > MAX_NODES) {
    issue('nodes', 'plan.nodes', `Provide between 1 and ${MAX_NODES} nodes.`);
  } else {
    for (const [index, node] of plan.nodes.entries()) {
      const path = `plan.nodes[${index}]`;
      if (!record(node) || !id(node.id)) {
        issue('node-id', path, 'Each node needs a nonempty string id, at most 128 characters.');
        continue;
      }
      if (nodes.has(node.id)) issue('duplicate-node', `${path}.id`, 'Node ids must be unique.');
      nodes.set(node.id, node);
      if (node.label !== undefined && typeof node.label !== 'string') {
        issue('label', `${path}.label`, 'A label must be a string.');
      }
      if (!record(node.edges)) {
        issue('edges', `${path}.edges`, 'Edges must be an object keyed by available physical arrows.');
        continue;
      }
      for (const [arrow, edge] of Object.entries(node.edges)) {
        const edgePath = `${path}.edges.${arrow}`;
        if (!ARROWS.includes(arrow)) issue('edge-arrow', edgePath, 'Unknown physical arrow.');
        if (!record(edge) || !id(edge.to) || !Number.isFinite(edge.meters)
          || edge.meters < 0 || edge.meters > 1e9 || typeof edge.stairs !== 'boolean') {
          issue('edge', edgePath, 'Each edge needs to, finite meters from 0 to 1e9, and boolean stairs.');
        }
      }
    }
  }
  for (const node of nodes.values()) {
    if (!record(node.edges)) continue;
    for (const [arrow, edge] of Object.entries(node.edges)) {
      if (record(edge) && id(edge.to) && !nodes.has(edge.to)) {
        issue('edge-target', `plan.nodes.${node.id}.edges.${arrow}.to`, 'Edge target does not exist.');
      }
    }
  }
  if (!id(plan.goal) || !nodes.has(plan.goal)) issue('goal', 'plan.goal', 'Goal must be a known node.');
  if (!Array.isArray(plan.starts) || !plan.starts.length || plan.starts.length > MAX_STARTS) {
    issue('starts', 'plan.starts', `Provide between 1 and ${MAX_STARTS} starts.`);
  } else {
    const starts = new Set();
    for (const [index, start] of plan.starts.entries()) {
      const path = `plan.starts[${index}]`;
      if (!record(start) || !id(start.id) || !nodes.has(start.node)
        || typeof start.stepFree !== 'boolean') {
        issue('start', path, 'Each start needs a unique id, known node, and boolean stepFree.');
        continue;
      }
      if (starts.has(start.id)) issue('duplicate-start', `${path}.id`, 'Start ids must be unique.');
      starts.add(start.id);
      if (start.label !== undefined && typeof start.label !== 'string') {
        issue('label', `${path}.label`, 'A label must be a string.');
      }
    }
  }
  readingErrors(readings, errors, nodes);
  return { ok: errors.length === 0, errors };
}

function assertValid(plan, readings) {
  const result = validate(plan, readings);
  if (!result.ok) {
    const error = new TypeError(result.errors.map(issue => `${issue.path}: ${issue.message}`).join(' '));
    error.issues = result.errors;
    throw error;
  }
}

function auditValid(plan, readings) {
  const nodes = new Map(plan.nodes.map(node => [node.id, node]));
  // Only successful, acyclic suffixes are shared. Failure witnesses depend on the active path.
  const goodSuffixes = [new Map(), new Map()];
  const routes = plan.starts.map(start => {
    const active = new Set();
    const memo = goodSuffixes[Number(start.stepFree)];
    function walk(nodeId) {
      if (nodeId === plan.goal) return { ok: true, reason: 'goal', path: [nodeId], arrows: [], meters: 0 };
      if (active.has(nodeId)) {
        return { ok: false, reason: 'loop', path: [nodeId], arrows: [], meters: 0, at: nodeId };
      }
      if (memo.has(nodeId)) return memo.get(nodeId);
      const possible = own(readings, nodeId) ? readings[nodeId] : [];
      if (!possible.length) {
        return { ok: false, reason: 'unresolved', path: [nodeId], arrows: [], meters: 0, at: nodeId };
      }
      active.add(nodeId);
      let longest;
      for (const arrow of ARROWS.filter(value => possible.includes(value))) {
        const edges = nodes.get(nodeId).edges;
        if (!own(edges, arrow)) {
          active.delete(nodeId);
          return { ok: false, reason: 'missing-path', path: [nodeId], arrows: [arrow], meters: 0, at: nodeId, arrow };
        }
        const edge = edges[arrow];
        if (start.stepFree && edge.stairs) {
          active.delete(nodeId);
          return { ok: false, reason: 'blocked-stairs', path: [nodeId, edge.to], arrows: [arrow], meters: edge.meters, at: nodeId, arrow };
        }
        const suffix = walk(edge.to);
        const result = { ...suffix, path: [nodeId, ...suffix.path], arrows: [arrow, ...suffix.arrows], meters: edge.meters + suffix.meters };
        if (!result.ok) {
          active.delete(nodeId);
          return result;
        }
        if (!longest || result.meters > longest.meters) longest = result;
      }
      active.delete(nodeId);
      memo.set(nodeId, longest);
      return longest;
    }
    return { id: start.id, label: start.label ?? start.id, node: start.node, stepFree: start.stepFree, ...walk(start.node) };
  });
  const successful = routes.filter(route => route.ok);
  return {
    ok: successful.length === routes.length,
    routes,
    summary: {
      starts: routes.length,
      passed: successful.length,
      failed: routes.length - successful.length,
      // Failed witness distances are not route estimates and do not enter these totals.
      worstMeters: successful.length ? Math.max(...successful.map(route => route.meters)) : 0,
      totalMeters: successful.reduce((total, route) => total + route.meters, 0),
    },
  };
}

/** Checks every plausible branch. A successful path is the longest possible route. */
export function audit(plan, readings) {
  assertValid(plan, readings);
  return auditValid(plan, readings);
}

/** Pure replacement: every change sets one reading to one arrow. */
export function apply(readings, changes) {
  const errors = [];
  readingErrors(readings, errors);
  if (!Array.isArray(changes)) throw new TypeError('Changes must be an array.');
  const seen = new Set();
  for (const change of changes) {
    if (!record(change) || !id(change.node) || !ARROWS.includes(change.arrow) || seen.has(change.node)) {
      throw new TypeError('Each change needs a distinct node and one valid arrow.');
    }
    seen.add(change.node);
  }
  if (errors.length) {
    const error = new TypeError('Invalid readings.');
    error.issues = errors;
    throw error;
  }
  const result = Object.fromEntries(Object.entries(readings).map(([node, arrows]) => [node, [...arrows]]));
  for (const change of changes) Object.defineProperty(result, change.node, { value: [change.arrow], writable: true, enumerable: true, configurable: true });
  return result;
}

function candidatesFor(plan, readings) {
  const nodes = new Map(plan.nodes.map(node => [node.id, node]));
  const reachable = new Set();
  const queue = plan.starts.map(start => start.node);
  while (queue.length) {
    const nodeId = queue.pop();
    if (reachable.has(nodeId) || nodeId === plan.goal) continue;
    reachable.add(nodeId);
    for (const edge of Object.values(nodes.get(nodeId).edges)) queue.push(edge.to);
  }
  return [...reachable].sort().map(node => ({
    node,
    arrows: ARROWS.filter(arrow => own(nodes.get(node).edges, arrow)
      && !(own(readings, node) && readings[node].length === 1 && readings[node][0] === arrow)),
  })).filter(candidate => candidate.arrows.length);
}

function prefer(a, b) {
  if (!b) return true;
  const totalDifference = a.after.summary.totalMeters - b.after.summary.totalMeters;
  if (totalDifference) return totalDifference < 0;
  const worstDifference = a.after.summary.worstMeters - b.after.summary.worstMeters;
  if (worstDifference) return worstDifference < 0;
  // Enumeration is canonical; keeping its first exact tie avoids locale-dependent ordering.
  return false;
}

/** Exact by edit count; a budget limit never claims a completed proof. */
export function solve(plan, readings, { budget = DEFAULT_BUDGET } = {}) {
  assertValid(plan, readings);
  if (!Number.isSafeInteger(budget) || budget < 1 || budget > MAX_BUDGET) {
    throw new RangeError(`Budget must be an integer from 1 to ${MAX_BUDGET}.`);
  }
  const before = auditValid(plan, readings);
  let explored = 1;
  const base = { changes: [], after: before, explored, optimal: false, complete: false };
  if (before.ok) return { ...base, status: 'solved', reason: 'already-valid', optimal: true, complete: true, minimumChanges: 0 };
  const candidates = candidatesFor(plan, readings);
  if (candidates.length > MAX_EDITABLE) return { ...base, status: 'limit', reason: 'graph-limit' };
  let best;
  let exhausted = false;
  const changes = [];
  for (let count = 1; count <= candidates.length; count += 1) {
    function enumerate(index, remaining) {
      if (remaining === 0) {
        if (explored >= budget) { exhausted = true; return; }
        explored += 1;
        const candidateChanges = changes.map(change => ({ ...change }));
        const after = auditValid(plan, apply(readings, candidateChanges));
        if (after.ok) {
          const candidate = { changes: candidateChanges, after };
          if (prefer(candidate, best)) best = candidate;
        }
        return;
      }
      for (let next = index; next <= candidates.length - remaining; next += 1) {
        const candidate = candidates[next];
        for (const arrow of candidate.arrows) {
          changes.push({ node: candidate.node, arrow });
          enumerate(next + 1, remaining - 1);
          changes.pop();
          if (exhausted) return;
        }
      }
    }
    enumerate(0, count);
    if (exhausted) {
      return { ...base, ...(best ?? {}), explored, status: 'limit', reason: 'budget-exhausted' };
    }
    if (best) {
      return { ...base, ...best, explored, status: 'solved', reason: 'minimum-changes', optimal: true, complete: true, minimumChanges: count };
    }
  }
  return { ...base, explored, status: 'impossible', reason: 'no-feasible-assignment', complete: true };
}
