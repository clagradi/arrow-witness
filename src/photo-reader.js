import { PHOTOS, PHOTO_CASES } from './photos.js';
import { RECORDED_OCR } from './ocr.js';
import { canonical, routeProbe } from './probe.js';

const byId = id => document.getElementById(id);
const show = (id, visible) => { byId(id).hidden = !visible; };
const text = (id, value) => { byId(id).textContent = value; };
const element = (tag, value, name) => {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (name) node.className = name;
  return node;
};
for (const node of document.querySelectorAll('[data-i]')) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', './public/icons.svg#' + node.dataset.i);
  svg.append(use);
  node.replaceWith(svg);
}
const directions = { left: '← Left', right: '→ Right', straight: '↑ Up', back: '↓ Down' };
const outcomes = { goal: 'arrive', unresolved: 'unknown', loop: 'loop', 'blocked-stairs': 'stairs', 'missing-path': 'no path' };
const choices = [...document.querySelectorAll('[data-dir]')];
const count = PHOTO_CASES.length;
const pad = number => String(number).padStart(2, '0');
const label = arrows => canonical(arrows).map(a => directions[a]).join(' + ') || 'No clear arrow';
const same = (a, b) => canonical(a).join() === canonical(b).join();
const line = (left, right) => {
  const node = element('div', null, 'line');
  node.append(element('span', left), element('strong', right));
  return node;
};

const records = [];
const entry = () => PHOTO_CASES[records.length];
const score = () => records.filter(row => row.exact).length;
const frame = byId('frame');
const image = byId('image');
let picture;
let full = false;
let selected = null;
let locked = false;
let busy = false;
let connected = false;
let visible = false;

function positionPhoto() {
  if (!picture || !frame.clientWidth || !frame.clientHeight) return;
  const { width, height, focus } = picture;
  const [x, y, w, h] = full ? [.5,.5,1,1] : focus;
  const boxW = frame.clientWidth, boxH = frame.clientHeight;
  const scale = Math.min(boxW / (w * width), boxH / (h * height));
  const offset = (box, pixels, centre) => pixels < box ? (box - pixels) / 2
    : Math.max(box - pixels, Math.min(0, box / 2 - centre * pixels));
  const W = width * scale, H = height * scale;
  Object.assign(image.style, { width: W + 'px', height: H + 'px',
    left: offset(boxW, W, x) + 'px', top: offset(boxH, H, y) + 'px' });
}
new ResizeObserver(positionPhoto).observe(frame);
function setZoom(next) {
  full = next;
  text('toggle-copy', full ? 'Zoom to signs' : 'Full photo');
  positionPhoto();
}
byId('toggle').onclick = () => setZoom(!full);

function loadPhoto() {
  visible = false;
  frame.setAttribute('aria-busy', 'true');
  show('unavailable', false);
  image.hidden = true;
  byId('toggle').disabled = true;
  image.alt = picture.alt;
  image.onload = () => {
    visible = true;
    image.hidden = false;
    setZoom(false);
    byId('toggle').disabled = false;
    frame.setAttribute('aria-busy', 'false');
    highlight();
  };
  image.onerror = () => {
    frame.setAttribute('aria-busy', 'false');
    show('unavailable', true);
  };
  image.src = picture.file;
  byId('zoom').href = picture.file;
  byId('source').href = picture.source;
  byId('source').title = picture.title;
  byId('license').href = picture.licenseUrl;
  text('source', picture.author);
  text('license', picture.license);
  text('place', picture.place);
  highlight();
}
byId('reload').onclick = loadPhoto;

function progress() {
  const current = Math.min(records.length + Number(!locked), count);
  text('counter', pad(current) + ' / ' + count);
  text('marks', score() + ' matched');
  const steps = PHOTO_CASES.map((_, i) => {
    const row = records[i];
    const state = row ? (row.exact ? 'Matched' : 'Review') : 'Unread';
    const node = element('li', '', row && (row.exact ? 'exact' : 'miss'));
    node.setAttribute('aria-label', (i + 1) + '. ' + state);
    if (!locked && i === records.length) node.setAttribute('aria-current', 'step');
    return node;
  });
  byId('progress').replaceChildren(...steps);
}
function highlight() {
  for (const button of choices) {
    const dir = button.dataset.dir;
    const active = selected !== null && (dir === 'none' ? !selected.length : selected.includes(dir));
    button.setAttribute('aria-pressed', String(active));
    button.disabled = !visible || locked;
  }
  byId('check').disabled = locked || !visible || selected === null;
}
for (const button of choices) button.onclick = () => {
  if (locked || !visible) return;
  const d = button.dataset.dir;
  if (d === 'none') selected = selected?.length === 0 ? null : [];
  else if (selected?.includes(d)) {
    selected = selected.length === 1 ? null : selected.filter(item => item !== d);
  } else selected = canonical([...(selected || []), d]);
  highlight();
};

function readerStatus() {
  show('offline', !connected);
  show('service', connected);
  show('ask', connected && locked && !records.at(-1)?.model);
  byId('ask').disabled = busy;
  byId('next').disabled = busy;
  text('explain-call', (locked ? '' : 'Check your answer first. ') +
    'Each optional request sends this full photo and its destination label to Nemotron 3.5 Super VL through Nebius Token Factory. It may incur a charge.');
}
function newCard(focus) {
  locked = false;
  selected = null;
  show('exercise', true);
  show('finish', false);
  show('fork', false);
  show('answer', false);
  byId('ocr').open = false;
  byId('ocr-words').replaceChildren();
  show('entry', true);
  text('model', '');
  const item = entry();
  picture = PHOTOS[item.photo];
  text('target', item.target);
  byId('target').classList.toggle('long', item.target.length > 16);
  progress();
  loadPhoto();
  readerStatus();
  if (focus) {
    byId('target').focus({ preventScroll: true });
    window.scrollTo(0,0);
  }
}

// A fixed toy graph, shared with the benchmark. No coordinates of the real site.
function illustrate(both) {
  const routes = routeProbe(both ? ['left', 'right'] : ['left']);
  byId('fork-svg').classList.toggle('solo', !both);
  byId('solo').setAttribute('aria-pressed', String(!both));
  byId('both').setAttribute('aria-pressed', String(both));
  const arrivals = routes.filter(walk => walk.arrives).length;
  text('fork-result', arrivals + '/2 walks pass. ' + (both
    ? 'Left reaches the hall. Taking the right arrow can bring you back to the same sign.'
    : 'The sign looks safe in the simulation because we left out a possible turn.'));
}
// Preserve reading order when the photo and answer stack on a phone.
const narrow = matchMedia('(max-width:860px)');
function placeFork() {
  if (narrow.matches) byId('why').after(byId('fork'));
  else document.querySelector('figcaption').after(byId('fork'));
}
narrow.addEventListener('change', placeFork);
placeFork();
byId('solo').onclick = () => illustrate(false);
byId('both').onclick = () => illustrate(true);

function showTranscription(row) {
  const { count, matches } = RECORDED_OCR[row.id];
  text('ocr-stats', 'Saved Apple Vision reading of the full photo. ' + count + ' lines returned. ' +
    (matches.length ? (matches.length === 1 ? 'One contained the label.' : 'Two contained the label.') :
      'No line contained this label.'));
  byId('ocr-words').replaceChildren(...matches.map(([number, words]) => {
    const item = element('li');
    item.append(element('span', 'Line ' + pad(number)), element('strong', words));
    return item;
  }));
  text('ocr-limit', row.id === 'field-01' ? 'Same name twice. Neither text line says which way to turn. Compare the arrows on the two boards.' :
    matches.length ? 'The name came through. The line has no arrow character. Check the shape and its position in the photo.' :
    'A text reader can miss a visible label. Check the image before deciding.');
}

function replay(row) {
  const reference = routeProbe(row.expected);
  const mine = routeProbe(row.mine);
  const compare = byId('compare');
  const format = pair => pair.map(walk => outcomes[walk.reason]).join(' / ');
  compare.replaceChildren(line('Walk', 'Standard / Step-free'),
    line('Yours', format(mine)), line('Reference', format(reference)));
  if (row.model) compare.append(line('Nebius', format(routeProbe(row.model.arrows))));
  if (row.id === 'field-01') {
    compare.append(line('Left alone', format(routeProbe(['left']))));
    text('consequence', 'Dropping the right arrow would report two successful walks and hide a loop.');
  } else {
    const overclaim = mine.some((walk, i) => walk.arrives && !reference[i].arrives);
    text('consequence', overclaim ? 'That reading would report an arrival the reference cannot support.'
      : same(row.mine, row.expected) ? 'Your reading and the reference give the same result here.'
      : 'Check the sign again. Even different arrow sets can give the same outcome here.');
  }
}
byId('check').onclick = () => {
  if (!visible || locked || selected === null) return;
  const item = entry();
  const row = { ...item, mine: selected, exact: same(selected, item.expected) };
  locked = true;
  records.push(row);
  highlight();
  progress();
  show('entry', false);
  show('answer', true);
  text('verdict', row.exact ? 'Exact match' : row.expected.length > 1 && row.mine.length === 1 &&
    row.expected.includes(row.mine[0]) ? 'There’s another arrow' : 'Look again');
  byId('verdict').classList.toggle('exact', row.exact);
  byId('pair').replaceChildren(line('You', label(row.mine)), line('Reference', label(row.expected)));
  text('why', row.note);
  showTranscription(row);
  text('next-copy', records.length === count ? 'Review all 12' : 'Next sign');
  const first = row.id === 'field-01';
  show('fork', first);
  if (first) illustrate(true);
  byId('replay').open = false;
  replay(row);
  readerStatus();
  byId('verdict').focus({ preventScroll: true });
  byId('verdict').scrollIntoView({ block: narrow.matches ? 'start' : 'nearest' });
};
byId('next').onclick = () => {
  if (!locked || busy) return;
  if (records.length === count) finish();
  else newCard(true);
};

async function photoData(photo) {
  const res = await fetch(photo.file, { redirect: 'error', credentials: 'omit' });
  if (!res.ok) throw Error();
  const bytes = await res.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== photo.sha256) throw Error();
  return new Promise((resolve, reject) => {
    const file = new FileReader();
    file.onload = () => resolve(file.result);
    file.onerror = reject;
    file.readAsDataURL(new Blob([bytes], {type:'image/jpeg'}));
  });
}
byId('ask').onclick = async () => {
  const row = records.at(-1);
  if (!connected || !locked || busy || row?.model) return;
  busy = true;
  readerStatus();
  const status = byId('model');
  status.textContent = 'Checking the file and requesting one independent reading…';
  let sent = false;
  try {
    const data = await photoData(PHOTOS[row.photo]);
    sent = true;
    const response = await fetch('./api/read', {
      method:'POST', headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ image: data, target: row.target }),
      signal: AbortSignal.timeout(26000), redirect: 'error',
    });
    const output = await response.json();
    if (!response.ok) {
      status.textContent = (output?.error?.message || 'Reader failed.') + ' No answer counted. No automatic retry.';
      return;
    }
    const arrows = canonical(output.arrows);
    if (typeof output.evidence !== 'string' || !output.evidence.length || !output.model || !output.provider) throw Error();
    row.model = { arrows, exact: same(arrows, row.expected), evidence: output.evidence };
    status.replaceChildren(line(row.model.exact ? 'Nebius · match' : 'Nebius · review', label(arrows)),
      element('p', row.model.evidence, 'fine'));
    replay(row);
  } catch {
    status.textContent = sent ? 'No valid reading received. No answer counted. No automatic retry.'
      : 'Could not verify this JPEG. Nothing was sent to the reader.';
  } finally {
    busy = false;
    readerStatus();
  }
};

function finish() {
  const matches = score();
  const answers = records.filter(r => r.model);
  const absent = records.filter(r => !r.expected.length);
  const extra = answers.length ? ' Nebius matched ' + answers.filter(r => r.model.exact).length +
    ' of ' + answers.length + ' completed readings.' : ' No completed model readings.';
  text('total', matches + ' of ' + count + ' matched');
  text('breakdown', (records[0].exact ? 'You caught both directions for Longmire.' : 'Review both panels for Longmire.') +
    ' Missing labels spotted: ' + absent.filter(r => r.exact).length + ' of ' + absent.length + '.' + extra);
  const rows = records.map((row, i) => {
    const details = element('details', '', 'review');
    const summary = element('summary', pad(i + 1) + '  ' + row.target);
    summary.append(element('span', row.exact ? 'Match' : 'Review', row.exact ? 'exact' : ''));
    const photo = element('a', 'View photograph');
    photo.href = PHOTOS[row.photo].file;
    photo.target = '_blank';
    photo.rel = 'noopener';
    details.append(summary, element('p', row.note), element('p', 'You: ' + label(row.mine) +
      ' · Reference: ' + label(row.expected) + (row.model ? ' · Nebius: ' + label(row.model.arrows) : ''), 'fine'));
    if (row.model) details.append(element('p', row.model.evidence, 'fine'));
    details.append(photo);
    return details;
  });
  byId('summary').replaceChildren(...rows);
  show('exercise', false);
  show('finish', true);
  byId('total').focus({preventScroll:true});
  window.scrollTo(0,0);
}
byId('again').onclick = () => {
  records.length = 0;
  byId('summary').replaceChildren();
  newCard(true);
};

newCard(false);
if (['127.0.0.1','localhost'].includes(location.hostname) && location.pathname === '/photos.html') {
  try {
    const res = await fetch('./api/status', {signal:AbortSignal.timeout(2000), redirect:'error'});
    connected = res.ok && (await res.json()).ready === true;
  } catch { connected = false; }
  readerStatus();
}
