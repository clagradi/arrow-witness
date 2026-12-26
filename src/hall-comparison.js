import {exerciseReport, sample} from './field-envelope.js';
import {readReport} from './handoff.js';
import {audit, solve} from './graph.js';

function outcome(plan, readings) {
  const result = audit(plan, readings);
  const solution = solve(plan, readings);
  return {
    passed: result.summary.passed,
    starts: result.summary.starts,
    reasons: result.routes.map(route => route.reason),
    minimum: solution.minimumChanges ?? null
  };
}

/** Fictional halls: the same photograph reading, three different B passages. */
export function hallComparison({locked, draft = null}) {
  const {survey} = readReport(JSON.stringify(exerciseReport()));
  return ['loop', 'level', 'stairs'].map(id => {
    const plan = structuredClone(survey.plan);
    if (id !== 'loop') {
      plan.nodes.find(node => node.id === 'B').edges.straight = {
        to: 'EXIT', meters: 16, stairs: id === 'stairs'
      };
    }
    const readings = structuredClone(survey.readings);
    readings.A = [...sample.expected];
    const evaluate = arrows => outcome(plan, {...readings, A: arrows});
    return {
      id, plan, readings,
      reference: outcome(plan, readings),
      locked: evaluate(locked),
      draft: draft === null ? null : evaluate(draft)
    };
  });
}

// Preserve walk identity. A score alone cannot say who would be affected.
// This compares the same two starts on three related layouts, never six photos.
export function changedChecks(layouts,reader) {
  if(!['locked','draft'].includes(reader))throw TypeError('Expected locked or draft');
  if(layouts.some(item=>item[reader]===null))return null;
  const checks=layouts.flatMap(item=>item.plan.starts.map((start,index)=>({
    layout:item.id, walk:start.id, expected:item.reference.reasons[index],
    actual:item[reader].reasons[index]
  })));
  const falsePasses=checks.filter(check=>check.expected!=='goal'&&check.actual==='goal');
  const missedPasses=checks.filter(check=>check.expected==='goal'&&check.actual!=='goal');
  return {total:checks.length,falsePasses,missedPasses};
}
