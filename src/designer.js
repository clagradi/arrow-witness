import { unpack, directions, words } from './field.js';
import { validate } from './graph.js';

const MAX_APPROACHES = 12;
const MAX_STARTS = 12;
const copy = value => JSON.parse(JSON.stringify(value));
const idOrder = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const signs = survey => survey.plan.nodes.filter(node => node.id !== survey.plan.goal);

export function createBlankSurvey() {
  return {
    version: 1, title: 'My event', target: 'Main Hall',
    plan: {
      goal: 'DEST',
      nodes: [
        { id: 'A', label: 'Entrance', edges: { straight: { to: 'DEST', meters: 10, stairs: false } } },
        { id: 'DEST', label: 'Main Hall', edges: {} },
      ],
      starts: [
        { id: 'walk-1', node: 'A', label: 'Entrance · Standard', stepFree: false },
        { id: 'walk-2', node: 'A', label: 'Entrance · Step-free', stepFree: true },
      ],
    },
    readings: { A: [] },
  };
}

export function cloneDesignerSurvey(initial) {
  return unpack(JSON.stringify(initial));
}

function planIdentity(plan) {
  return JSON.stringify({
    goal: plan.goal,
    nodes: plan.nodes.map(node => ({
      id: node.id, label: node.label,
      edges: directions.filter(arrow => Object.hasOwn(node.edges, arrow)).map(arrow => ({ arrow, ...node.edges[arrow] })),
    })).sort(idOrder),
    starts: plan.starts.map(({ id, node, label, stepFree }) => ({ id, node, label, stepFree })).sort(idOrder),
  });
}

export function finalizeDesignerSurvey(draft, initial) {
  const baseline = cloneDesignerSurvey(initial);
  const candidate = copy(draft);
  const cleanLabel = value => typeof value === 'string' ? value.trim() : value;
  candidate.title = cleanLabel(candidate.title);
  candidate.target = cleanLabel(candidate.target);
  for (const node of candidate.plan.nodes) {
    node.label = cleanLabel(node.label);
    for (const edge of Object.values(node.edges)) {
      if (typeof edge.meters === 'string') {
        if (!edge.meters.trim()) throw new Error('Enter a distance for every path. Zero metres is allowed.');
        edge.meters = Number(edge.meters);
      }
    }
  }
  for (const start of candidate.plan.starts) start.label = cleanLabel(start.label);
  const count = signs(candidate).length;
  if (count < 1 || count > MAX_APPROACHES) throw new Error('Use between 1 and 12 sign approaches.');
  if (candidate.plan.starts.length < 1 || candidate.plan.starts.length > MAX_STARTS) throw new Error('Add between 1 and 12 starting walks.');
  const unchanged = candidate.target === baseline.target && planIdentity(candidate.plan) === planIdentity(baseline.plan);
  // Readings come only from the canonical initial survey, never editable form state.
  candidate.readings = Object.fromEntries(signs(candidate).map(node => [node.id, unchanged ? [...(baseline.readings[node.id] || [])] : []]));
  const checked = validate(candidate.plan, candidate.readings);
  if (!checked.ok) throw new Error(checked.errors[0].message);
  return cloneDesignerSurvey(candidate);
}

export function nextApproachId(survey) {
  const used = new Set(survey.plan.nodes.map(node => node.id));
  for (const id of 'ABCDEFGHIJKL') if (!used.has(id)) return id;
  for (let n = 1; n <= 24; n += 1) if (!used.has(`P${n}`)) return `P${n}`;
  throw new Error('There is no available approach ID.');
}

export function addDesignerApproach(draft) {
  if (signs(draft).length >= MAX_APPROACHES) throw new Error('This plan already has 12 sign approaches.');
  const id = nextApproachId(draft);
  draft.plan.nodes.splice(draft.plan.nodes.length - 1, 0, { id, label: `Approach ${id}`, edges: {} });
  draft.readings[id] = [];
  return id;
}

export function removeDesignerApproach(draft, id) {
  if (!signs(draft).some(node => node.id === id)) throw new Error('Choose a sign approach to remove.');
  if (signs(draft).length <= 1) throw new Error('Keep at least one sign approach.');
  let paths = 0;
  for (const node of draft.plan.nodes) {
    for (const [arrow, edge] of Object.entries(node.edges)) {
      if (edge.to === id) { delete node.edges[arrow]; paths += 1; }
    }
  }
  const starts = draft.plan.starts.filter(start => start.node === id).length;
  draft.plan.nodes = draft.plan.nodes.filter(node => node.id !== id);
  draft.plan.starts = draft.plan.starts.filter(start => start.node !== id);
  delete draft.readings[id];
  return { paths, starts };
}

export function addDesignerStart(draft) {
  if (draft.plan.starts.length >= MAX_STARTS) throw new Error('This plan already has 12 starting walks.');
  const used = new Set(draft.plan.starts.map(start => start.id));
  let n = 1;
  while (used.has(`walk-${n}`)) n += 1;
  const node = signs(draft)[0];
  const id = `walk-${n}`;
  draft.plan.starts.push({ id, node: node.id, label: `${node.label} · Standard`.slice(0, 80), stepFree: false });
  return id;
}

let instance = 0;

/** Mount inside an already-open dialog. The returned function disposes this editor. */
export function mountDesigner(host, initial, onSave, onCancel) {
  if (!host?.ownerDocument || typeof onSave !== 'function' || typeof onCancel !== 'function') {
    throw new TypeError('Provide a host element, initial survey, onSave and onCancel callbacks.');
  }
  const doc = host.ownerDocument;
  const baseline = cloneDesignerSurvey(initial);
  let draft = copy(baseline);
  let undo = null;
  let disposed = false;
  let openId = signs(draft)[0].id;
  let status = '';
  const prefix = `aw-designer-${++instance}`;
  const make = (tag, properties = {}, children = []) => {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(properties)) {
      if (key === 'text') node.textContent = value;
      else if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'checked' || key === 'disabled' || key === 'open' || key === 'required') node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
  };
  const button = (text, action, attrs = {}) => make('button', { type: 'button', text, onclick: action, ...attrs });
  const field = (label, input, hint = '') => {
    const box = make('div', { class: 'aw-field' });
    box.append(make('label', { for: input.id, text: label }), input);
    if (hint) {
      const id = `${input.id}-hint`;
      input.setAttribute('aria-describedby', id);
      box.append(make('small', { id, text: hint, class: 'aw-hint' }));
    }
    return box;
  };
  const message = (text, focus = false) => {
    status = text;
    const output = host.querySelector('.aw-status');
    if (output) { output.textContent = text; if (focus) output.focus(); }
  };
  const checkpoint = () => { undo = copy(draft); };
  const reset = (survey, text) => {
    checkpoint(); draft = copy(survey); openId = signs(draft)[0].id;
    status = text; draw(`${prefix}-venue`);
  };
  const syncNames = () => {
    for (const label of host.querySelectorAll('[data-aw-name]')) {
      const id = label.getAttribute('data-aw-name');
      const node = draft.plan.nodes.find(node => node.id === id);
      if (node) label.textContent = node.id === draft.plan.goal ? `Destination · ${node.label || 'Unnamed'}` : `${id} · ${node.label || 'Unnamed approach'}`;
    }
  };
  const pick = (id, value, nodes, onchange, empty = false) => {
    const select = make('select', { id, onchange: event => onchange(event.target.value) });
    if (empty) select.append(make('option', { value: '', text: 'No path in this direction' }));
    for (const node of nodes) select.append(make('option', {
      value: node.id, 'data-aw-name': node.id,
      text: node.id === draft.plan.goal ? `Destination · ${node.label}` : `${node.id} · ${node.label}`,
    }));
    select.value = value;
    return select;
  };
  const textInput = (id, value, onchange, attrs = {}) => make('input', {
    id, type: 'text', value, maxlength: 80, required: true,
    oninput: event => { onchange(event.target.value); syncNames(); }, ...attrs,
  });
  const draw = focusId => {
    if (disposed) return;
    const active = doc.activeElement;
    const previousFocus = focusId || (host.contains(active) ? active.id : null);
    host.replaceChildren();
    const form = make('form', { class: 'aw-designer', 'aria-label': 'Venue plan editor', novalidate: '' });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (disposed) return;
      message('');
      const invalid = form.querySelector('input:invalid, select:invalid');
      if (invalid) invalid.closest('details')?.setAttribute('open', '');
      if (!form.reportValidity()) return;
      try {
        const result = finalizeDesignerSurvey(draft, baseline);
        onSave(result);
      } catch (error) {
        message(error.message || 'Check the plan and try again.', true);
      }
    });
    form.append(make('p', { class: 'aw-intro', text: 'Build a small event plan. Each approach is one position facing one sign. Give opposite views of a junction separate approaches.' }));
    const toolbar = make('div', { class: 'aw-toolbar' }, [
      button('New blank plan', () => reset(createBlankSurvey(), 'Blank plan ready. Add the approaches and paths from your site survey.'), { id: `${prefix}-blank`, class: 'aw-secondary' }),
      button('Restore current plan', () => reset(baseline, 'The current plan is restored in the editor.'), { id: `${prefix}-restore`, class: 'aw-secondary' }),
    ]);
    if (undo) toolbar.append(button('Undo last removal or reset', () => {
      const previous = undo; undo = copy(draft); draft = previous;
      openId = signs(draft)[0].id; status = 'Previous draft restored.'; draw(`${prefix}-venue`);
    }, { id: `${prefix}-undo`, class: 'aw-secondary' }));
    form.append(toolbar);
    form.append(make('div', { class: 'aw-identity' }, [
      field('Venue name', textInput(`${prefix}-venue`, draft.title, value => { draft.title = value; })),
      field('Destination on the signs', textInput(`${prefix}-target`, draft.target, value => {
        draft.target = value;
        draft.plan.nodes.find(node => node.id === draft.plan.goal).label = value;
      }), 'Copy the destination wording that a visitor should follow.'),
    ]));

    const approachHead = make('div', { class: 'aw-section-head' }, [
      make('h3', { text: 'Sign approaches' }), make('span', { class: 'aw-count', text: `${signs(draft).length} / 12` }),
    ]);
    form.append(approachHead, make('p', { class: 'aw-hint', text: 'Record physical paths as seen while facing this sign. Distances and stair markings must come from your survey. A path is one-way in this plan unless you add its return direction.' }));
    for (const node of signs(draft)) {
      const details = make('details', { class: 'aw-approach', open: node.id === openId });
      const summary = make('summary', {}, [make('span', { 'data-aw-name': node.id, text: `${node.id} · ${node.label}` })]);
      details.append(summary);
      details.addEventListener('toggle', () => { if (details.open) openId = node.id; });
      const contents = make('div', { class: 'aw-approach-content' });
      contents.append(field('Approach name', textInput(`${prefix}-name-${node.id}`, node.label, value => { node.label = value; }), 'For example, “East junction, facing the hall”.'));
      const paths = make('fieldset', { class: 'aw-paths' }, [make('legend', { text: `Paths leaving approach ${node.id}` })]);
      for (const arrow of directions) {
        const edge = node.edges[arrow];
        const key = `${prefix}-${node.id}-${arrow}`;
        const exit = make('div', { class: 'aw-exit' });
        const options = pick(`${key}-to`, edge?.to || '', draft.plan.nodes, value => {
          if (!value) delete node.edges[arrow];
          else node.edges[arrow] = { to: value, meters: edge?.meters ?? 10, stairs: edge?.stairs ?? false };
          openId = node.id; draw(`${key}-to`);
        }, true);
        const direction = { left: '← Left', straight: '↑ Ahead', right: '→ Right', back: '↓ Back' }[arrow];
        exit.append(field(direction, options));
        if (edge) {
          const distance = make('input', {
            id: `${key}-metres`, type: 'number', value: edge.meters, min: 0, max: 1e9, step: 'any', inputmode: 'decimal', required: true,
            'aria-label': `Distance in metres, ${words[arrow]} from approach ${node.id}`,
            oninput: event => { edge.meters = event.target.value; },
          });
          const steps = make('input', { id: `${key}-stairs`, type: 'checkbox', checked: edge.stairs,
            onchange: event => { edge.stairs = event.target.checked; } });
          const stairsLabel = make('label', { class: 'aw-checkbox', for: steps.id }, [steps, make('span', { text: 'Uses steps' })]);
          steps.setAttribute('aria-label', `${words[arrow]} path from approach ${node.id} uses steps`);
          exit.append(make('div', { class: 'aw-path-measures' }, [field('Metres', distance), stairsLabel]));
        }
        paths.append(exit);
      }
      contents.append(paths);
      contents.append(button('Remove this approach', () => {
        checkpoint();
        const removed = removeDesignerApproach(draft, node.id);
        openId = signs(draft)[0].id;
        status = `Approach ${node.id} removed, with ${removed.paths} incoming path${removed.paths === 1 ? '' : 's'} and ${removed.starts} starting walk${removed.starts === 1 ? '' : 's'}. You can undo this.`;
        draw(`${prefix}-add-approach`);
      }, { class: 'aw-remove', disabled: signs(draft).length <= 1, 'aria-label': `Remove this approach, ${node.id}, ${node.label}` }));
      if (signs(draft).length > 1) contents.append(make('small', { class: 'aw-hint', text: 'Removing an approach also removes paths to it and starting walks at it. Your open survey is unchanged until you open this plan.' }));
      details.append(contents); form.append(details);
    }
    form.append(button('Add sign approach', () => {
      openId = addDesignerApproach(draft); status = `Approach ${openId} added. Give it a name and record its paths.`;
      draw(`${prefix}-name-${openId}`);
    }, { id: `${prefix}-add-approach`, class: 'aw-secondary aw-add', disabled: signs(draft).length >= MAX_APPROACHES }));

    form.append(make('div', { class: 'aw-section-head' }, [make('h3', { text: 'Starting walks' }), make('span', { class: 'aw-count', text: `${draft.plan.starts.length} / 12` })]));
    form.append(make('p', { class: 'aw-hint', text: 'Choose where each visitor starts. A step-free walk must reach the destination without any path marked as using steps. Add both types to compare them.' }));
    for (const [index, start] of draft.plan.starts.entries()) {
      const key = `${prefix}-start-${start.id}`;
      const group = make('fieldset', { class: 'aw-start' }, [make('legend', { text: `Starting walk ${index + 1}` })]);
      group.append(field('Walk name', textInput(`${key}-label`, start.label, value => { start.label = value; })));
      group.append(field('Starts at approach', pick(`${key}-node`, start.node, signs(draft), value => { start.node = value; })));
      const stepFree = make('input', { id: `${key}-step-free`, type: 'checkbox', checked: start.stepFree,
        onchange: event => { start.stepFree = event.target.checked; } });
      group.append(make('label', { for: stepFree.id, class: 'aw-checkbox' }, [stepFree, make('span', { text: 'Requires a step-free route' })]));
      group.append(button('Remove walk', () => {
        checkpoint(); draft.plan.starts = draft.plan.starts.filter(row => row.id !== start.id);
        status = 'Starting walk removed. You can undo this.'; draw(`${prefix}-add-walk`);
      }, { class: 'aw-remove', disabled: draft.plan.starts.length <= 1, 'aria-label': `Remove walk ${index + 1}, ${start.label}` }));
      form.append(group);
    }
    form.append(button('Add starting walk', () => {
      const id = addDesignerStart(draft); status = 'Starting walk added.'; draw(`${prefix}-start-${id}-label`);
    }, { id: `${prefix}-add-walk`, class: 'aw-secondary aw-add', disabled: draft.plan.starts.length >= MAX_STARTS }));
    form.append(make('p', { class: 'aw-session-note', text: 'Opening this plan starts a new field survey without photos. Existing arrow readings are kept only when the destination, approaches, paths and starting walks are unchanged. Export the current survey first if you need to keep it.' }));
    form.append(make('div', { class: 'aw-status', role: 'status', 'aria-live': 'polite', tabindex: '-1', text: status }));
    form.append(make('div', { class: 'aw-actions' }, [
      button('Cancel', () => { if (!disposed) onCancel(); }, { id: `${prefix}-cancel`, class: 'aw-secondary' }),
      make('button', { id: `${prefix}-save`, type: 'submit', class: 'aw-primary', text: 'Open plan' }),
    ]));
    host.append(form);
    const toFocus = previousFocus && doc.getElementById(previousFocus);
    if (toFocus && host.contains(toFocus)) toFocus.focus();
  };
  draw();
  host.querySelector('input')?.focus();
  return () => { disposed = true; host.replaceChildren(); };
}
