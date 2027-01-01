import { posts, destination } from './acadia.js';
import { inspectEvidence, evidenceFile, inputFile, checkInput, reviewPair } from './acadia-evidence.js';

const $=id=>document.getElementById(id);
const text=(id,t)=>{$(id).textContent=t;};
const embedded=$('offline-data');
const archive=embedded ? JSON.parse(embedded.textContent) : null;
embedded?.remove();
const label={right:'Right',straight:'Ahead',back:'Back',left:'Left'};
const word=arrows=>arrows.map(a=>label[a]).join(' / ')||'Open';
const numbers=n=>n.toLocaleString('en-US');
const frames=['full','post'];
const notes=[
  ['A still needs a reader.','The editor sees an upward arrow below “Ocean Path”. Neither draft gave a direction. A reviewer needs to inspect the carving.'],
  ['The closer view found the turn.','The left arrow belongs to Beehive. Look one line lower for Ocean Path. Only the detail draft returned Right, matching the editor.'],
  ['Leave the direction open.','A split in the timber makes the arrow hard to distinguish. Both drafts and the editor left C open. Ask for a new photograph of this face.'],
];
const images=new Map();
async function load(path) {
  if(archive) {
    if(!Object.hasOwn(archive,path)) throw Error('Missing archived image');
    return Uint8Array.from(atob(archive[path]),c=>c.charCodeAt(0));
  }
  const res=await fetch('./'+path,{redirect:'error', credentials:'omit'});
  if(!res.ok) throw Error('Missing trial data');
  return new Uint8Array(await res.arrayBuffer());
}
async function verifiedInputs() {
  const report=await load(evidenceFile);
  const proof=await inspectEvidence(report);
  await Promise.all(posts.flatMap((p,i)=>frames.map(async (view,idx)=>{
    const path=inputFile(p,view);
    const bytes=await load(path);
    await checkInput(bytes,proof.data.runs[idx].readings[i]);
    const src=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
    const probe=new Image(); probe.src=src; await probe.decode();
    const [width,height]=idx?[p.detail[2]*3,p.detail[3]*3]:[p.width,p.height];
    if(probe.naturalWidth!==width||probe.naturalHeight!==height) throw Error('Unexpected shape');
    images.set(path,{src,bytes});
  })));
  $('receipt').href=URL.createObjectURL(new Blob([report],{type:'application/json'}));
  return proof;
}

function showChoice(data,index) {
  const post=posts[index];
  for(const [i,button] of Array.from($('selector').children).entries())
    button.setAttribute('aria-pressed',String(i===index));
  text('frame-alt',post.alt+' The yellow outline locates the detail.');
  $('original').setAttribute('viewBox','0 0 '+post.width+' '+post.height);
  $('wide').setAttribute('width',post.width);
  $('wide').setAttribute('height',post.height);
  $('wide').setAttribute('href',images.get(post.file).src);
  ['x','y','width','height'].forEach((a,i)=>$('crop-box').setAttribute(a,post.detail[i]));
  $('detail').src=images.get(inputFile(post,'post')).src;
  $('detail').alt=post.caption+'. Detail of the wooden sign at Ocean Path.';
  for(const [i,id] of ['wide-answer','detail-answer'].entries()) {
    const arrows=data.runs[i].readings[index].draft;
    text(id,arrows.length?word(arrows)+(arrows[0]==='right'?' →':''):'No direction');
    $(id).dataset.direction=arrows.length?'yes':'no';
  }
  text('finding-title',notes[index][0]);
  text('finding-copy',notes[index][1]);
  $('nps').href=post.source;
  text('now-full','Read full photo '+post.letter);
  text('now-post','Read detail '+post.letter);
}
function showReview(data) {
  const review=reviewPair(data,{checkA:$('human').checked,includeC:$('third').checked});
  text('approaches',review.observations.map((p,i)=>posts[i].letter+' · '+word(p.arrows)).join('    /    '));
  const open=review.observations.flatMap((p,i)=>p.arrows.length?[]:[posts[i].letter]);
  text('outcome',review.status==='review'?'Recheck '+open.join(' and '):'Keep two records');
  text('consequence',review.status==='review'?
    'A missing direction puts the entire group on hold. The audit cannot count added turns yet.':
    'Combining the arrows would add '+review.added+' unsupported turns. A would gain Right and B would gain Ahead.');
}
function table(data,stats) {
  for(const [i,p] of posts.entries()) {
    const row=document.createElement('tr');
    const head=document.createElement('th');head.scope='row'; head.textContent=p.letter;row.append(head);
    for(const entry of [...data.runs.map(r=>r.readings[i].draft),p.reference]) {
      const col=document.createElement('td');col.textContent=word(entry);row.append(col);
    }
    $('results').append(row);
  }
  text('tokens','The full images used '+numbers(stats[0].input)+' input and '+numbers(stats[0].output)+
    ' output tokens. The details used '+numbers(stats[1].input)+' input and '+numbers(stats[1].output)+
    ' output tokens. All six responses passed the adapter’s checks.');
}

// Live mode belongs only to a configured local server. No recorded draft or
// catalog coordinates are part of a request. Fresh results never alter the replay.
async function enableLocal(data,getIndex) {
  if(archive || !['127.0.0.1','localhost'].includes(location.hostname) || location.pathname!=='/readings.html') return;
  try {
    const status=await fetch('./api/status',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(2200)});
    if(!status.ok) return;
    const cfg=await status.json();
    if(cfg.ready!==true || cfg.model!==data.model || cfg.provider!==data.provider) return;
  } catch {return;}
  let busy=false;
  async function ask(view) {
    if(busy) return;
    const p=posts[getIndex()];
    const context=p.letter+(view==='post'?' detail':' full photo');
    busy=true;
    const buttons=Array.from(document.querySelectorAll('#live button,#selector button'));
    buttons.forEach(btn=>{btn.disabled=true;});
    text('fresh','Waiting for '+context+'…');
    try {
      const input=images.get(inputFile(p,view)).bytes;
      const image=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;
        reader.readAsDataURL(new Blob([input],{type:'image/jpeg'}));
      });
      const res=await fetch('./api/read',{method:'POST',redirect:'error',credentials:'omit',
        headers:{'content-type':'application/json'},body:JSON.stringify({target:destination,image}),
        signal:AbortSignal.timeout(26_000)});
      if(!res.ok) throw Error();
      const draft=await res.json();
      if(draft.model!==data.model || draft.provider!==data.provider || !Array.isArray(draft.arrows)
        || draft.arrows.some(a=>typeof a!=='string'||!Object.hasOwn(label,a))
        || new Set(draft.arrows).size!==draft.arrows.length) throw Error();
      text('fresh','Fresh draft for '+context+' · '+word(draft.arrows)+'. Check against the photograph.');
    } catch {text('fresh','No fresh reading received for '+context+'. No automatic retry.');}
    finally {busy=false;buttons.forEach(btn=>{btn.disabled=false;});}
  }
  for(const view of frames) $('now-'+view).onclick=()=>ask(view);
  $('live').hidden=false;
}
async function start() {
  const {data,stats}=await verifiedInputs();
  let active=1;
  for(const [i,p] of posts.entries()) {
    const button=document.createElement('button');button.type='button';
    const badge=document.createElement('b');badge.textContent=p.letter;button.append(badge);
    for(const [style,copy] of [['short',['Overlook','Top','Foot'][i]],['long',p.caption]]){
      const span=document.createElement('span');span.className=style;span.textContent=copy;button.append(span);
    }
    button.onclick=()=>{active=i;showChoice(data,i);text('fresh','');};
    $('selector').append(button);
  }
  showChoice(data,active);
  showReview(data);
  table(data,stats);
  for(const id of ['human','third']) $(id).onchange=()=>showReview(data);
  $('bench').hidden=false;
  $('load-status').hidden=true;
  await enableLocal(data,()=>active);
}
start().catch(()=>{
  $('bench').hidden=true;
  $('load-status').hidden=false;
  text('load-status','The six inputs could not be verified. Reload the hosted page or open a fresh offline copy.');
});
