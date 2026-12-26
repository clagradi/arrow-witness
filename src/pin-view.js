import { compareImport, destination, pairReport, posts, referenceSheet } from './acadia.js';
import { auditPins, parsePinSheet } from './pin-audit.js';
import { photoData } from './photo-data.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, copy) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (copy !== undefined) node.textContent = copy;
  return node;
};
const svg = (tag, attrs) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};
const pressed = (button, value) => button.setAttribute('aria-pressed', String(value));
const dirs = {left:'Left', straight:'Ahead', right:'Right', back:'Back', unsure:'Unsure'};
const words = values => values.map(v => dirs[v]).join(' + ') || 'Open';
const plural = (n,word) => n + ' ' + word + (n === 1 ? '' : 's');
const focus = node => { node.focus({preventScroll:true}); node.scrollIntoView({block:'start'}); };
const arrow = dir => {
  const icon = svg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.3',
    'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});
  if (dir === 'unsure') {
    icon.append(svg('path',{d:'M6 8a6 5 0 1 1 9 4.3Q12 14 12 16M12 20v.2'}));
  } else {
    icon.append(svg('path',{d:'M12 21V3M4 11l8-8 8 8',transform:'rotate(' + {left:-90,straight:0,right:90,back:180}[dir] + ' 12 12)'}));
  }
  return icon;
};
function saveJSON(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2) + '\n'], {type:'application/json'}));
  const link = el('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),30_000);
}

const answers = [null,null];
const drafts = [null,null];
let locked = false;
let api;
let pending;
const cards = [];
function refreshCount() {
  const n = answers.filter(Boolean).length;
  $('count').textContent = n === 0 ? 'Choose one answer under each photo.' :
    n === 1 ? 'One more reading. Choose Unsure if the carving is unclear.' : 'Both recorded. You can still change either answer.';
  $('lock').disabled = n < 2;
}

function photoCard(photo,index) {
  const card = el('article','photo-card');
  const label = el('h2','caption');
  label.id = 'post-' + index;
  label.append(el('b','',photo.letter),photo.caption);
  card.setAttribute('aria-labelledby',label.id);
  const bar = el('div','photo-tools');
  const magnify = el('div','magnify');
  magnify.setAttribute('role','group');
  magnify.setAttribute('aria-label','View of post ' + photo.letter);
  bar.append(label,magnify);
  const frame = el('div','photo-wrap');
  const view = svg('svg',{class:'photo',role:'img','aria-label':photo.alt});
  const image = svg('image',{width:photo.width,height:photo.height});
  const [x,y,width,height] = photo.marker;
  const marker = svg('rect',{x,y,width,height,rx:4,class:'focus-mark',visibility:'hidden'});
  view.append(image,marker);
  frame.append(view);
  card.append(bar,frame);
  let mode = '';
  let highResFailed = false;
  function showPhoto(next) {
    mode = next;
    const full = next === 'full';
    const bounds = full ? [0,0,photo.width,photo.height] : photo[next];
    view.setAttribute('viewBox',bounds.join(' '));
    view.setAttribute('preserveAspectRatio','xMidYMid meet');
    marker.setAttribute('visibility',!full && locked && index < 2 ? 'visible':'hidden');
    const href = next === 'zoom' && photo.large && !highResFailed ? photo.large : photo.file;
    if (image.getAttribute('href') !== href) image.setAttribute('href',href);
    for (const b of magnify.children) pressed(b,b.dataset.mode === mode);
  }
  image.addEventListener('error',() => {
    if (photo.large && image.getAttribute('href') === photo.large && !highResFailed) {
      highResFailed = true;
      showPhoto(mode);
      $('image-error').textContent = 'The largest photo did not load. The medium image is still available.';
      return;
    }
    $('image-error').textContent = 'Photo ' + photo.letter + ' could not be loaded. Reload to try again or mark the reading unsure.';
  });
  for (const [id,text] of [['detail','Post'],['zoom','Closer'],['full','Full']]) {
    const b = el('button','zoom',text);
    b.dataset.mode = id;
    b.addEventListener('click',() => showPhoto(id));
    magnify.append(b);
  }
  showPhoto('detail');
  if (index === 2) return {card};
  const choices = el('div','choices');
  choices.setAttribute('role','group');
  choices.setAttribute('aria-label','Arrow for Ocean Path on post ' + photo.letter);
  for (const d of ['left','straight','right','unsure']) {
    const b = el('button','choice');
    b.dataset.dir = d;
    b.append(arrow(d),dirs[d]);
    pressed(b,false);
    b.addEventListener('click',() => {
      if (locked) return;
      answers[index] = d === 'unsure' ? [] : [d];
      for (const other of choices.children) pressed(other,other === b);
      refreshCount();
    });
    choices.append(b);
  }
  const answer = el('div','answer');
  answer.hidden = true;
  card.append(choices,answer);
  return {
    card,
    reveal() {
      choices.hidden = true;
      const line = el('div','answer-line');
      line.append(el('span','','You · ' + words(answers[index])), el('strong','','Editor · ' + words(photo.reference)));
      answer.replaceChildren(line,el('p','',photo.note));
      answer.hidden = false;
      showPhoto('zoom');
    },
    reset() {
      choices.hidden = false;
      for (const b of choices.children) pressed(b,false);
      answer.hidden = true;
      answer.replaceChildren();
      showPhoto('detail');
    },
  };
}

function directions(set,extras=[]) {
  const group = el('div','arrow-group');
  for (const d of set) {
    const added = extras.includes(d);
    const token = el('span',added ? 'token invented' : 'token');
    token.append(arrow(d),dirs[d]);
    if (added) token.append(el('em','','added'));
    group.append(token);
  }
  return group;
}
function compare(policy) {
  const result = compareImport(referenceSheet().observations,policy);
  for (const b of $('policies').children) pressed(b, b.dataset.policy === policy);
  const head = el('div','assign-head');
  head.append(...['Approach','On the post','After import'].map(t => el('span','',t)));
  $('assignment').replaceChildren(head);
  for (const row of result.rows) {
    const item = el('div','assign-row');
    const label = el('h3');
    label.append(el('b','',posts.find(p => p.id === row.id).letter),row.label);
    item.append(label,directions(row.original),directions(row.assigned,row.invented));
    $('assignment').append(item);
  }
  $('effect').textContent = result.invented + ' added · ' + result.lost + ' lost';
  $('explain').textContent = {
    union:'The overlook gains a right turn. The upper post gains an arrow pointing ahead. Neither extra arrow belongs on that face.',
    first:'The upper post loses its right arrow. A visitor there would instead see the arrow from the overlook.',
    separate:'Both records keep the direction on their own post. Give each approach its own ID, even when coordinates match.',
  }[policy];
}
for (const b of $('policies').children) b.addEventListener('click',() => compare(b.dataset.policy));
posts.forEach((p,i) => {
  if (i < 2) {
    const card = photoCard(p,i);
    cards.push(card);
    $('pair').append(card.card);
  }
  const item = el('li');
  const link = el('a','',p.letter + ' · ' + p.caption);
  link.href = p.source;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  item.append(link);
  $('photo-links').append(item);
});
$('third').addEventListener('toggle',() => {
  if (!$('third').open || $('third-photo').childElementCount) return;
  $('third-photo').append(photoCard(posts[2],2).card);
  const audit = auditPins(referenceSheet(true).observations);
  $('hold-copy').textContent = audit.summary.review === 1 ?
    'Three photos, one group on hold. We leave the third reading blank and skip the merge count for the whole group.' : '';
});
$('sample').onclick = () => saveJSON('acadia-observations.json',referenceSheet(true));
$('lock').onclick = () => {
  if (locked || answers.some(a => !a)) return;
  locked = true;
  cards.forEach(c => c.reveal());
  $('choice-bar').hidden = true;
  const match = answers.filter((a,i) => a.length && a[0] === posts[i].reference[0]).length;
  const open = answers.filter(a => a.length === 0).length;
  $('outcome').textContent = open ? plural(open,'reading') + ' left open' :
    match === 2 ? 'Two different arrows. Both match.' : 'Compare the highlighted carvings';
  $('compare-copy').textContent = open ?
    'An unclear arrow deserves another look. The editor sees Ahead at the overlook and Right at the upper post. Use Closer to inspect the marks.' :
    match === 2 ? 'Your readings agree with the editor. Even two correct observations can give a misleading result when combined.' :
    'The editor reads Ahead on A and Right on B. You can inspect each carving above. The simulation below keeps your observations separate.';
  $('reveal').hidden = false;
  readerControls();
  compare('union');
  // Keep the two marked photographs visible on wide screens when the result fits below them.
  const heading = $('outcome');
  heading.focus({preventScroll:true});
  if (window.innerWidth > 740) $('pair').scrollIntoView({block:'start'});
  else heading.scrollIntoView({block:'center'});
};
$('save').onclick = () => {
  if (locked) saveJSON('acadia-comparison.json',pairReport(answers,drafts));
};
$('restart').onclick = () => {
  pending?.abort();
  pending = null;
  locked = false;
  answers.fill(null);
  drafts.fill(null);
  $('third').open = false;
  $('reveal').hidden = true;
  $('choice-bar').hidden = false;
  for (const key of ['reply-0','reply-1','model-effect']) $(key).textContent = '';
  cards.forEach(c => c.reset());
  readerControls();
  refreshCount();
  window.scrollTo(0,0);
  $('pair').querySelector('.choice').focus({preventScroll:true});
};
refreshCount();

// This exercise never invokes the reader on a public host, or during a file audit.
function readerControls() {
  $('manual').hidden = !!api;
  $('connected').hidden = !api;
  for (let i=0;i<2;i++) $('ask-'+i).disabled = !!pending || !!drafts[i] || !api || !locked;
}
async function requestPhoto(index) {
  if (!api || !locked || drafts[index] || pending) return;
  const controller = new AbortController();
  pending = controller;
  readerControls();
  const reply = $('reply-'+index);
  reply.textContent = 'Checking the original JPEG…';
  let sent = false;
  try {
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(26_000)]);
    const image = await photoData(posts[index],signal);
    if (pending !== controller) return;
    signal.throwIfAborted();
    reply.textContent = 'Waiting for one independent reading…';
    sent = true;
    const response = await fetch('./api/read', {
      method:'POST', headers:{'Content-Type':'application/json'}, signal, redirect:'error',
      body:JSON.stringify({image,target:destination}),
    });
    if (!response.ok) throw Error();
    const draft = await response.json();
    if (pending !== controller) return;
    if (draft.model !== api.model || draft.provider !== api.provider ||
        typeof draft.evidence !== 'string' || !draft.evidence.trim() || draft.evidence.length>240) throw Error();
    const record = referenceSheet().observations[index];
    const arrows = auditPins([{...record,arrows:draft.arrows}]).groups[0].observations[0].arrows;
    drafts[index] = {arrows,model:api.model,provider:api.provider};
    reply.textContent = 'Nebius · ' + words(arrows) + '. ' + draft.evidence;
    const report = pairReport(answers,drafts);
    if (report.model.status) {
      const both = report.model.readings.every((m,i) => words(m.arrows) === words(report.references[i].arrows));
      $('model-effect').textContent = {
        review:'At least one reading is open. Keep both photos for another look.',
        same:'These drafts agree with each other. The editor found different directions. Check both faces before using either draft.',
        split:both ? 'Both drafts match the editor. Combining them would still add two unsupported arrows.' :
          'The drafts differ. At least one disagrees with the editor. Review each face before importing.',
      }[report.model.status];
    }
  } catch {
    if (pending === controller) reply.textContent = sent ?
      'No valid reading received. No automatic retry. Your observations are unchanged.' :
      'Could not verify the JPEG. Nothing was sent.';
  } finally {
    if (pending === controller) {
      pending = null;
      readerControls();
    }
  }
}
for (const index of [0,1]) $('ask-'+index).onclick = () => requestPhoto(index);
async function checkEndpoint() {
  if (!['127.0.0.1','localhost'].includes(location.hostname) || location.pathname !== '/pin.html') return;
  try {
    const res = await fetch('./api/status',{redirect:'error',signal:AbortSignal.timeout(2000)});
    if (!res.ok) return;
    const data = await res.json();
    if (data.ready === true && data.provider === 'Nebius Token Factory' && data.model === 'nvidia/Nemotron-3.5-Super-VL') {
      api = {provider:data.provider,model:data.model};
      readerControls();
    }
  } catch { /* Offline exercises have no /api/status. */ }
}
readerControls();
checkEndpoint();

const fixture = {version:1,observations:[
  {id:'foyer',label:'Foyer',lat:0,lon:0,target:'Hall 2',arrows:['left']},
  {id:'lift',label:'Facing the lift',lat:0,lon:0,target:'Hall 2',arrows:['straight']},
  {id:'desk',label:'Help desk',lat:0,lon:0,target:'Cafe',arrows:['right']},
]};
let fileVersion = 0;
let savedAudit;
function clearAudit() {
  fileVersion++;
  savedAudit = null;
  $('checked').hidden = true;
  $('clusters').replaceChildren();
  $('problem').textContent = '';
}
function populate() {
  clearAudit();
  $('sheet').value = JSON.stringify(fixture,null,2);
}
populate();
$('sheet').addEventListener('input',clearAudit);
$('example').onclick = () => {
  if ($('sheet').value.trim() && $('sheet').value !== JSON.stringify(fixture,null,2) &&
    !window.confirm('Replace the current sheet with the example?')) return;
  populate();
  $('sheet').focus();
};
$('file-open').onclick = () => $('sheet-file').click();
$('sheet-file').onchange = async () => {
  const file = $('sheet-file').files[0];
  $('sheet-file').value = '';
  if (!file) return;
  clearAudit();
  const current = fileVersion;
  try {
    if (file.size > 262144) throw new TypeError('Choose a JSON file of 256 KiB or less.');
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (current !== fileVersion) return;
    parsePinSheet(text);
    $('sheet').value = text;
    runAudit();
  } catch (error) {
    if (current === fileVersion) $('problem').textContent = 'File not loaded. ' + error.message;
  }
};
function runAudit() {
  clearAudit();
  try {
    const records = parsePinSheet($('sheet').value);
    if (!records.length) throw new TypeError('Add at least one observation to check.');
    const audit = auditPins(records);
    const s = audit.summary;
    $('sheet-result').textContent = plural(s.observations,'observation') + ' · ' + s.repeated + ' repeated ' + (s.repeated===1?'group':'groups');
    $('totals').textContent = s.split + ' with different arrows, ' + s.review + ' awaiting a reading. Combining only fully read groups would add ' +
      plural(s.added,'unsupported arrow') + '. Coordinates are matched exactly, by destination.';
    const repeated = audit.groups.filter(g => g.observations.length > 1);
    for (const group of repeated) {
      const block = el('article','cluster');
      const status = {same:'Matching arrows',split:'Keep separate',review:'Needs another look'}[group.status];
      const title = el('h4','',status+' · '+group.target+' · '+group.lat+', '+group.lon);
      const note = el('p','',group.status === 'review' ? 'Unreadable observation. Leave the merge unresolved.' :
        group.status === 'same' ? 'The arrows agree. The location alone cannot establish one approach.' :
        'Combining adds ' + group.added + '. Copying the first adds ' + group.firstAdded + ' and loses ' + group.firstLost + '.');
      const list = el('ul');
      for (const row of group.observations) {
        list.append(el('li','',row.label + ' (' + row.id + ') · ' + words(row.arrows)));
      }
      block.append(title,note,list);
      $('clusters').append(block);
    }
    savedAudit = {version:1,kind:'pin-audit',basis:'Exact coordinates and normalized target. Records remain distinct.',...audit};
    $('checked').hidden = false;
    focus($('sheet-result'));
  } catch (error) {
    $('problem').textContent = error.message;
  }
}
$('audit').onclick = runAudit;
$('save-sheet').onclick = () => {
  if (savedAudit) saveJSON('observation-audit.json',savedAudit);
};
