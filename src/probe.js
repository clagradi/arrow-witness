import { audit } from './graph.js';

export const ARROWS = Object.freeze(['left', 'right', 'straight', 'back']);
export function canonical(arrows) {
  if (!Array.isArray(arrows) || arrows.length > 4 || new Set(arrows).size !== arrows.length || arrows.some(a => !ARROWS.includes(a))) {
    throw new TypeError('A prediction must be a set of zero to four recognized directions.');
  }
  return ARROWS.filter(a => arrows.includes(a));
}

// The graph is evaluation context only. It never enters an image-reading request.
export function routeProbe(arrows) {
  const readings = { sign: canonical(arrows), turn: ['straight'], dead: [] };
  const edge = (to, meters = 10, stairs = false) => ({ to, meters, stairs });
  const plan = {
    goal: 'hall',
    nodes: [
      { id: 'sign', label: 'Observed sign', edges: { left: edge('hall'), right: edge('turn'), straight: edge('hall', 5, true), back: edge('dead') } },
      { id: 'turn', label: 'Return junction', edges: { straight: edge('sign') } },
      { id: 'dead', label: 'Unmarked end', edges: {} },
      { id: 'hall', label: 'Requested destination', edges: {} },
    ],
    starts: [
      { id: 'standard', label: 'Standard walk', node: 'sign', stepFree: false },
      { id: 'step-free', label: 'Step-free walk', node: 'sign', stepFree: true },
    ],
  };
  return audit(plan, readings).routes.map(({ id, ok, reason }) => ({ id, arrives: ok, reason }));
}
