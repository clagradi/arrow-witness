import {audit,solve} from './src/graph.js';
import {directions,words,reasons,scenarios,pier,unpack,fileLimit,asText,candidateLabel,eventReport} from './src/field.js';
import {atlas} from './src/atlas.js';
import {fieldPlans,CARDS} from './src/tabletop.js';
import {mountDesigner} from './src/designer.js';
import {rechecks,readingImpact} from './src/recheck.js';
import {compress,specimen} from './src/board.js';

const $=id=>document.getElementById(id);
const ui=(el,text)=>{$(el).textContent=text};
const attr=(el,val)=>$(el).setAttribute('aria-pressed',String(val));
const icon=name=>'<svg aria-hidden="true" focusable="false" class="i"><use href="./public/icons.svg#'+name+'"></use></svg>';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const node of document.querySelectorAll('[data-i]'))node.outerHTML=icon(node.dataset.i);
const dirIcon=d=>icon('arrow-'+({left:'left',right:'right',straight:'up',back:'down'}[d]));
const sign=(list,style='')=>'<span class="sign '+style+'">'+(list.length===1?dirIcon(list[0]):icon(list.length?'arrow-right-left':'circle-help'))+esc(candidateLabel(list))+'</span>';
const pill=r=>'<span class="status '+(r.ok?'good':'')+'">'+icon(r.ok?'circle-check':'circle-alert')+reasons[r.reason]+'</span>';
const link='https://github.com/clagradi/arrow-witness';
const local=['127.0.0.1','localhost'].includes(location.hostname);
let connected=false;
let studio=null;
const cardChoices=CARDS.filter(card=>card.id==='B');
const exerciseValue=()=>studio!==null?'studio-'+(studio+1):caseId===null?'imported':String(caseId);
let original,survey,caseId,source,solution,selected,routeIndex,preview,notes,events;
let animationId=0;
let cancelReading=null;
let closePanel=null;
let activeURL=0;
let priorities=[];
const labels=id=>survey.plan.nodes.find(n=>n.id===id).label;
const name=id=>id+' · '+labels(id);
const signNodes=()=>survey.plan.nodes.filter(n=>n.id!==survey.plan.goal);
const activeReport=()=>preview&&solution.after?solution.after:source;
const activeRoute=()=>activeReport().routes[routeIndex];
const waypoints=r=>r.reason==='blocked-stairs'?[...r.path.slice(0,-1),null]:r.path;
const proposed=()=>solution.optimal?solution.changes:[];
const changeAt=id=>proposed().find(ch=>ch.node===id);
const allSamples=()=>scenarios.map((label,i)=>new Option(label,String(i)));
const announce=text=>ui('status',text);
const getNote=id=>notes.get(id);
const explainLimit='Search stopped at its bound. No minimum has been proved.';
const fileDownload=(object,filename)=>{
  const blob=new Blob([JSON.stringify(object,null,2)+'\n'],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
function openPanel(heading,html,cleanup=null){
  closePanel?.();
  closePanel=cleanup;
  ui('dialog-title',heading);$('panel').innerHTML=html;
  if(!$('dialog').open)$('dialog').showModal();
  $('dialog').scrollTop=0;
}
$('close').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>{if(!$('dialog').open){closePanel?.();closePanel=null;$('panel').replaceChildren();}};
function openStudio(number) {
  const match=fieldPlans()[number];
  if(!match)return;
  boot(match.survey,null,number);
  inspect(true);
}
function boot(data,n,round=null){
  studio=round;
  original=structuredClone(data);survey=structuredClone(data);caseId=n;events=[];
  notes=new Map(signNodes().map(node=>[node.id,{kind:n===null?'Imported reading':'Illustrated sample',photo:n===null?null:specimen(node.id,survey.readings[node.id]),comment:'',reader:null}]));
  if(studio!==null){
    for(const node of signNodes()){
      const card=node.id==='B'?cardChoices[studio]:CARDS.find(c=>c.id===node.id);
      Object.assign(getNote(node.id),{kind:'Studio illustration',photo:specimen(node.id,[card.arrow],survey.target)});
    }
  }
  const drills=document.createElement('optgroup');
  drills.label='Read without hints';
  for(const [i,card] of cardChoices.entries())drills.append(new Option('Studio · card '+card.number,'studio-'+(i+1)));
  $('scenario').replaceChildren(...allSamples(),drills);
  if(n===null&&studio===null)$('scenario').append(new Option('Imported plan','imported'));
  $('scenario').value=exerciseValue();
  $('route').replaceChildren(...survey.plan.starts.map((r,i)=>new Option(r.label,String(i))));
  ui('venue-type',studio!==null?'Blind exercise / '+cardChoices[studio].number:n===null?'Imported venue':'Field exercise / 0'+(n+1));
  ui('venue',survey.title);ui('destination',survey.target);
  review(true);
}
function review(first=false){
  source=audit(survey.plan,survey.readings);
  priorities=rechecks(survey.plan,survey.readings);
  solution=solve(survey.plan,survey.readings,{budget:8000});
  preview=false;
  if(first){
    routeIndex=Math.max(0,source.routes.findIndex(r=>!r.ok));
    selected=studio!==null?'B':(priorities[0]?.node??proposed()[0]?.node??source.routes[routeIndex].at??signNodes()[0].id);
  }
  $('route').value=String(routeIndex);
  render();
}
function move(id,scroll=false){
  if(!signNodes().some(n=>n.id===id))return;
  selected=id;paintMap();paintSign();
  if(scroll&&matchMedia('(max-width:820px)').matches)$('station').scrollIntoView({block:'nearest'});
  announce('Inspecting '+name(id)+'. '+candidateLabel(survey.readings[id])+'.');
}
function compare(next){
  preview=next&&solution.optimal&&!!solution.changes.length;
  if(preview&&!changeAt(selected))selected=solution.changes[0].node;
  render();
  announce((preview?'Proposed. ':'Observed. ')+$('audit-title').textContent+'. '+$('witness').textContent);
}
function chooseRoute(i,focus){
  routeIndex=i;$('route').value=String(i);
  if(!activeRoute().path.includes(selected)){
    const candidate=proposed().find(c=>activeRoute().path.includes(c.node));
    selected=candidate?.node??activeRoute().at??activeRoute().path[0];
  }
  render();
  if(focus){$('route').focus({preventScroll:true});$('plate').scrollIntoView({block:'center'});}
  announce($('witness').textContent);
}
function stopTrace(){
  cancelAnimationFrame(animationId);animationId=0;
  if($('walker'))$('walker').setAttribute('visibility','hidden');
  $('walk').innerHTML=icon('play')+' Trace walk';
}
function trace(){
  if(animationId){stopTrace();return}
  const path=$('walkPath'),dot=$('walker');
  if(!path||!dot)return;
  const length=path.getTotalLength(),time=Math.min(7000,Math.max(2300,length*3.1)),start=performance.now();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('walk').innerHTML=icon('pause')+' Stop trace';
  dot.setAttribute('visibility','visible');
  function tick(now){
    const percent=Math.max(0,Math.min(1,(now-start)/time));
    const pos=path.getPointAtLength(length*(reduced?Math.floor(percent*8)/8:percent));
    dot.setAttribute('cx',pos.x);dot.setAttribute('cy',pos.y);
    if(now<start+time+400)animationId=requestAnimationFrame(tick);
    else{stopTrace();announce(asText(activeRoute(),survey.plan))}
  }
  animationId=requestAnimationFrame(tick);
}
function paintMap(){
  stopTrace();
  const r=activeRoute();
  $('map').innerHTML=atlas(survey.plan,caseId!==null,r,selected);
  $('plate').classList.toggle('arrives',r.ok);
  ui('scale',caseId===null?'Schematic only':'Illustrative plan');
  ui('legend-text',(preview?'Proposed':'Observed')+' walk');
  $('walk').disabled=!$('walkPath');
  $('reason').innerHTML=pill(r);
  ui('witness',asText(r,survey.plan));
  $('path').innerHTML=waypoints(r).map((v,i)=>v===null?'<span class="step blocked">Stairs</span>':v===survey.plan.goal?'<span class="step">'+esc(v)+'</span>':
    '<button data-select="'+esc(v)+'" aria-label="Inspect '+esc(name(v))+'" class="'+(r.path.indexOf(v)!==i?'repeat':'')+'" aria-pressed="'+(v===selected)+'">'+esc(v)+'</button>').join(icon('arrow-right'));
  attr('current',!preview);attr('test',preview);
  $('test').disabled=!solution.optimal||!solution.changes.length;
}
function paintSign(){
  const {kind,photo}=getNote(selected),observed=survey.readings[selected];
  const change=changeAt(selected);
  const show=preview&&change;
  const proposed=show?[change.arrow]:null;
  ui('node-id','Sign '+selected+' / '+(show?'Proposed':'Observed'));
  ui('node-name',labels(selected));
  const img=$('photo');
  img.hidden=!photo&&!show;
  $('empty-photo').hidden=!img.hidden;
  if(!img.hidden)img.src=show?specimen(selected,proposed,survey.target,true):photo;
  else img.removeAttribute('src');
  img.alt=(show?'Replacement diagram':kind)+'. '+survey.target+' — '+candidateLabel(proposed??observed);
  ui('origin',show?'Proposal · illustration':kind);
  $('delta').innerHTML=sign(observed,change?'old':'')+(change?icon('move-right')+sign([change.arrow],'new'):'');
  let action=inspect,button='Check a new reading',heading='Observed direction',copy;
  if(solution.status==='limit'){
    heading='No verified minimum';copy=explainLimit+' Try a smaller plan.';
  }else if(solution.status==='impossible'){
    heading='Rerouting needed';copy='Even replacing every arrow cannot serve all starts on this plan. Review the available paths with the venue.';
  }else if(source.ok){
    heading='Every walk arrives';copy='All listed approaches pass under the current readings. Check the physical route on site before opening.';
    button='Review field notes';action=brief;
  }else if(change){
    const total=source.routes.length,pass=solution.after.summary.passed;
    heading=preview?'Tested on the plan':observed.length!==1?'Verify this sign first':solution.changes.length===1?'One sign to change':'Change '+solution.changes.length+' signs';
    const where=labels(survey.plan.nodes.find(n=>n.id===selected).edges[change.arrow].to);
    copy=preview?'The proposal passes '+pass+' of '+total+' walks. A new reading is still needed at the actual sign.':
      (observed.length?'Point ':'No reading yet. Check for an arrow pointing ')+words[change.arrow].toLowerCase()+' toward '+where+'. '+(solution.changes.length===1?'This direction':'The full proposal')+' clears all '+total+' walks on this plan.';
    action=preview?inspect:()=>compare(true);
    button=preview?'Recheck this sign':'Test the fix';
    if(!preview&&observed.length!==1){
      copy=observed.length?'If both arrows really appear, keep both. If the photo is unclear, have a second person read it without seeing the proposed fix.':'No reading yet. Look at the actual sign before deciding whether to replace it.';
      action=()=>inspect(true);
      button='Read without hints';
    }
  } else {
    heading='Keep this reading';
    copy='The smallest correction starts at '+name(solution.changes[0].node)+'. This sign can stay as it is.';
    button='Find sign '+solution.changes[0].node;action=()=>move(solution.changes[0].node);
  }
  ui('repair-head',heading);ui('explain',copy);
  $('action').innerHTML=esc(button)+icon('arrow-right');$('action').onclick=action;
}
// This comparison is unavailable inside the blind reader. The saved observation
// stays authoritative even when another version would pass more of the walks.
function paintImpact(){
  const impact=events.at(-1)?.impact;
  const panel=$('impact');
  panel.hidden=preview||!impact;
  if(panel.hidden){panel.replaceChildren();return;}
  const labels={earlier:'Before',blind:'Blind read',selection:'At request',model:'Nebius draft',saved:'Saved'};
  const {node,variants,affected}=impact;
  const names=v=>v.sources.map(s=>labels[s]).join(' · ');
  const title=affected.length===0?'Different arrows, same arrivals':
    affected.length===1?'One walk depends on this reading':affected.length+' walks depend on this reading';
  const keepOpen=panel.querySelector('details')?.open && panel.dataset.revision===String(events.length);
  panel.dataset.revision=String(events.length);
  const rows=variants.map(v=>
    '<div class="impact-reading'+(v.sources.includes('saved')?' current-reading':'')+'">'+
    '<div class="meta">'+names(v)+'</div><div class="impact-facts">'+sign(v.arrows)+
    '<b>'+v.passed+'/'+v.walks.length+' arrive</b></div></div>').join('');
  const details=survey.plan.starts.map((start,i)=>'<section class="impact-walk"><h4>'+esc(start.label)+'</h4>'+
    variants.map(v=>{
      const walk=v.walks[i];
      const stops=waypoints(walk).map(id=>id===null?'Stairs':esc(id));
      return '<div><span>'+esc(candidateLabel(v.arrows))+'</span>'+pill(walk)+
        '<span class="mono">'+stops.join(' → ')+'</span></div>';
    }).join('')+'</section>').join('');
  panel.innerHTML='<div class="meta">Last review · '+esc(name(node))+'</div>'+
    '<h3 id="impact-title">'+title+'</h3>'+
    '<p>Only this sign varies. Verify what the photo shows, even when another reading would clear more walks.</p>'+
    '<div class="impact-options">'+rows+'</div>'+
    '<details'+(keepOpen?' open':'')+'><summary>Compare each walk</summary>'+details+'</details>';
}
function paintTable(){
  const sum=activeReport().summary;
  paintImpact();
  $('priority').hidden=preview||!priorities.length;
  $('priority').innerHTML=$('priority').hidden?'':'<div class="meta">Before replacing signs</div><h3 id="priority-title">Where a closer look matters</h3>'+
    '<p>Each row tests a single clearer reading and keeps every other sign as observed. If a sign really shows two arrows, keep them both.</p>'+
    priorities.map(p=>'<div class="compare-evidence"><div><strong>'+esc(name(p.node))+'</strong><p>'+
      esc(p.alternatives.map(t=>words[t.arrow]+' '+t.passed+'/'+sum.starts).join(' · '))+' walks arrive</p></div>'+
      '<button class="outline" data-blind="'+esc(p.node)+'">Reread '+esc(p.node)+' without hints</button></div>').join('');
  ui('audit-title',sum.passed+' of '+sum.starts+' walks reach the destination');
  $('results').innerHTML=source.routes.map((b,i)=>{
    const a=solution.optimal?solution.after.routes[i]:null;
    return '<tr '+(i===routeIndex?'data-on':'')+'><td><button data-route="'+i+'" aria-pressed="'+(i===routeIndex)+'">'+icon(b.stepFree?'accessibility':'footprints')+esc(b.label)+'</button></td><td data-label="As observed">'+pill(b)+'</td><td data-label="With proposal">'+(a?pill(a):'—')+'</td><td class="mono" data-label="Selected state">'+esc(waypoints(activeReport().routes[i]).map(id=>id??'Stairs').join(' → '))+'</td></tr>';
  }).join('');
  const n=solution.minimumChanges;
  ui('proof',solution.optimal?'Minimum '+n+' sign change'+(n===1?'':'s')+' · '+solution.explored+' candidate'+(solution.explored===1?'':'s')+' checked':solution.complete?'No sign-only solution':'Check incomplete');
  ui('verification',solution.optimal?'Every plausible arrow must work from every start. Among solutions with the fewest changes, shorter walks win. A proposal changes the simulation only.':solution.complete?'The available paths cannot serve all starts with a single direction per sign. The result applies to this plan only.':explainLimit);
  $('log').hidden=!events.length;
  $('entries').innerHTML=events.map(item=>{
    const before=candidateLabel(item.from),after=candidateLabel(item.to);
    const change=before===after?'Read again · '+after:before+' → '+after;
    return '<li>'+esc(item.node)+' · '+esc(change)+' · '+esc(item.by)+'</li>';
  }).join('');
}
function render(){paintMap();paintSign();paintTable()}
function choosePin(e){
  const node=e.target.closest('[data-select]');
  if(!node)return;
  const id=node.dataset.select;
  const container=node.closest('#path')?'path':'map';
  move(id,true);
  if(e.detail===0)Array.from($(container).querySelectorAll('[data-select]')).find(el=>el.dataset.select===id)?.focus({preventScroll:true});
}
$('map').onclick=choosePin;$('path').onclick=choosePin;
$('map').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&e.target.closest('[data-select]')){e.preventDefault();choosePin(e)}};
$('walk').onclick=trace;
$('current').onclick=()=>compare(false);
$('test').onclick=()=>compare(true);
$('route').onchange=e=>chooseRoute(Number(e.target.value));
$('results').onclick=e=>{const el=e.target.closest('[data-route]');if(el)chooseRoute(Number(el.dataset.route),true)};
$('priority').onclick=e=>{const el=e.target.closest('[data-blind]');if(el){move(el.dataset.blind);inspect(true)}};
for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>{const ns=signNodes();move(ns[(ns.findIndex(n=>n.id===selected)+ns.length+delta)%ns.length].id)};
$('receipt').onclick=()=>fileDownload({...eventReport(survey,source,solution,signNodes().map(n=>({id:n.id,reading:survey.readings[n.id],source:notes.get(n.id).kind,reader:notes.get(n.id).reader}))),hypotheticalRereadings:priorities,events},'arrow-witness-report.json');
$('brief').onclick=brief;
$('inspect').onclick=$('edit').onclick=()=>inspect();
$('guide').onclick=$('mode').onclick=guide;
$('plan').onclick=planPanel;
function replace(current,run){
  if(!events.length){run();return}
  openPanel('Replace this field session?','<p>New readings are kept in this tab only. Export the plan before switching if you need to keep them.</p><div class="row-buttons"><button id="keep" class="outline">Export plan</button><button id="replace" class="dark">'+esc(current)+'</button></div>');
  $('keep').onclick=()=>fileDownload(survey,'venue-plan.json');
  $('replace').onclick=()=>{$('dialog').close();run()};
}
$('scenario').onchange=e=>{
  const value=e.target.value,n=Number(value);
  e.target.value=exerciseValue();
  const next=cardChoices.findIndex((_,i)=>value==='studio-'+(i+1));
  if(next>=0)return replace('Change plan',()=>openStudio(next));
  if(Number.isInteger(n)&&n>=0&&n<scenarios.length)replace('Change plan',()=>boot(pier(n),n));
};
$('reset').onclick=()=>replace('Reset readings',()=>studio===null?boot(original,caseId):openStudio(studio));

function guide(){
  openPanel('Read the sign, then walk the plan',
  '<p>A clear-looking sign can send people back to the same junction. A route can also work for one visitor while sending another toward stairs.</p>'+
  '<ol><li>Pick an approach. Trace the highlighted walk or select a letter to see its sign.</li>'+
  '<li>Test the smallest proposed change across all walks. A corrected diagram is never saved as an observation.</li>'+
  '<li>Inspect a sign, check the arrow in person and save its reading. A second audit runs immediately.</li></ol>'+
  '<h3>Try a blind reading</h3><p>Choose a Studio card under <strong>Try a field case</strong>. Read its arrow before you see the map. Compare with the earlier observation and decide what to keep.</p>'+
  '<h3>Where the reading comes from</h3><p>The four examples use illustrated signs with known answers. Imported plans can start with empty readings.</p>'+
  '<div class="note"><strong>'+(connected?'Nebius configured on this server':'Manual reading active')+'</strong><p>In the local server edition, NVIDIA Nemotron 3.5 Super VL on Nebius Token Factory reads one image and a destination label. It cannot see your map or proposed change. Approve or correct its draft before the route changes.</p></div>'+
  '<p><a target="_blank" rel="noopener" href="'+link+'#photo-reader">Run the photo reader locally</a>. Never paste a provider key into a public webpage.</p>'+
  '<p class="fine">This tool tests a simplified model. It cannot validate real accessibility, gradients, door widths, local codes, or emergency routes.</p>');
}
function planPanel(){
  openPanel('Bring your own plan','<p>Describe a small event as a list of signs and paths. A sign ID is one approach, facing one direction. Use separate IDs when viewing a junction from different sides.</p>'+
    '<button id="design" class="accent">Create or edit a plan</button><p class="fine">Start from the current plan or a blank venue. Give each direction a destination, distance and any steps. Add up to 12 approaches and 12 starting walks.</p>'+
    '<h3>Import or export JSON</h3><p>Use an empty array for unreadable signs and include all plausible directions for ambiguous ones.</p>'+
    '<div class="row-buttons"><button id="template" class="outline">'+icon('download')+' Example</button><button id="save-file" class="outline">'+icon('download')+' Current plan</button></div>'+
    '<input id="plan-file" type="file" accept=".json,application/json" hidden><button class="dark" id="load-plan">'+icon('upload')+' Import plan</button><p class="fine">Only plan data and arrow readings are exported. Photos stay in memory. Your own venue uses a schematic layout.</p><div id="error" role="alert"></div>'+
    '<h3>Practice on a table</h3><p><a target="_blank" rel="noopener" href="'+link+'/releases/download/v0.2.0/Arrow-Witness-Tabletop.zip">Download the Studio kit (ZIP)</a> for a board, five cut-out signs, three example plans and a guide. Or choose a Studio card in the field case menu.</p>');
  $('design').onclick=()=>{
    let dispose;
    openPanel('Design a venue','<div id="designer"></div>',()=>dispose?.());
    dispose=mountDesigner($('designer'),survey,data=>{
      replace('Open new plan',()=>{$('dialog').close();boot(data,null);announce('Plan opened. '+$('audit-title').textContent);});
    },planPanel);
  };
  $('template').onclick=()=>fileDownload(pier(0),'pier-09.json');
  $('save-file').onclick=()=>fileDownload(survey,'venue-plan.json');
  $('load-plan').onclick=()=>$('plan-file').click();
  const panel=$('plan-file');
  panel.onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      if(f.size>fileLimit)throw Error('Use a plan smaller than 256 KB.');
      const data=unpack(await f.text());
      if($('plan-file')!==panel)return;
      replace('Open new plan',()=>{$('dialog').close();boot(data,null);announce('Plan loaded. '+$('audit-title').textContent);});
    }catch(error){if($('plan-file')===panel)ui('error',error.message);}
    panel.value='';
  };
}

function buildSheet(){
  const changes=solution.optimal?solution.changes:[];
  let sheet='<p class="meta">Arrow Witness / '+(caseId===null?'Imported plan':'Field exercise')+'</p>'+
    '<h3>'+esc(survey.title)+' → '+esc(survey.target)+'</h3>'+
    '<p>'+esc($('proof').textContent)+'. '+source.summary.passed+' of '+source.summary.starts+' current walks pass.</p>';
  if(priorities.length){
    sheet+='<h3>Recheck before printing new signs</h3><p>Ask a second reader to look without hints. Keep all directions that really appear for the destination.</p>'+
      priorities.map(p=>'<p>□ '+esc(name(p.node))+' · '+esc(candidateLabel(survey.readings[p.node]))+'</p>').join('');
  }
  if(changes.length){
    sheet+='<div class="note warn">Proposal only. Check the real approach and verify the replacement before changing the record.</div>';
    for(const c of changes){
      const edge=survey.plan.nodes.find(k=>k.id===c.node).edges[c.arrow];
      sheet+='<div class="event">'+icon('map-pin')+'<section><h3>'+esc(name(c.node))+'</h3>'+
        '<p>'+sign(survey.readings[c.node],'old')+' '+icon('move-right')+' '+sign([c.arrow],'new')+'</p>'+
        '<p>Face the sign from this approach. Check the '+edge.meters+' m leg toward '+esc(labels(edge.to))+'.</p>'+
        '<p>□ Arrow installed &nbsp; □ Photo checked &nbsp; □ Walk repeated</p></section></div>';
    }
  }else sheet+='<p>'+esc($('verification').textContent)+'</p>';
  sheet+='<h3>Walk checklist</h3>';
  sheet+=source.routes.map((r,i)=>{
    const after=solution.optimal?solution.after.routes[i]:null;
    return '<p>□ '+esc(r.label)+' · '+esc(reasons[r.reason])+(after?' → '+esc(after.path.join(' / '))+' · '+after.meters+' m':'')+'</p>';
  }).join('');
  sheet+='<p class="fine">Simulation of the supplied paths and stair flags only. Check all physical conditions with venue staff. Never use for emergency wayfinding.</p>';
  return sheet;
}
window.addEventListener('beforeprint',()=>{$('paper').innerHTML=buildSheet()});
function brief(){
  const sheet=buildSheet();
  openPanel('Field sheet',sheet+'<button id="print" class="accent">'+icon('printer')+' Print or save PDF</button>');
  $('print').onclick=()=>window.print();
}
function inspect(blind=false){
  const independent=blind===true;
  const id=selected,note=getNote(id),change=changeAt(id);
  let photo=note.photo,kind=note.kind,chosen=[...survey.readings[id]],reader=note.reader;
  let blurb=note.comment,reading=false,draft=null,photoError=false;
  let revealed=false,firstReading=null,atRequest=null,needsChoice=false;
  const differs=(left,right)=>left.length!==right.length||left.some(a=>!right.includes(a));
  function resetDraft(){
    reader=draft=atRequest=null;
    needsChoice=false;
  }
  if(independent){chosen=[];reader=null;blurb=studio!==null?'Read only the Studio row. Up means Ahead and down means Back. Compare to see the earlier observation before saving.':'Pass the screen to a second reader. Record every visible arrow for the destination. The earlier reading and plan are hidden.'}
  const token=++activeURL;
  const stillOpen=()=>activeURL===token&&$('dialog').open&&$('directions');
  const extra=!independent&&caseId!==null&&change&&preview?'<button class="outline" id="load-test">Try corrected sample</button>':'';
  openPanel(independent?'Read sign '+id:name(id),
    '<p>Which direction is shown for <strong>'+esc(survey.target)+'</strong>? Check the image before saving.</p>'+
    '<img id="panel-photo" alt="Current sign observation"><p class="fine" id="photo-status"></p>'+
    '<input id="photo-input" type="file" accept="image/png,image/jpeg,image/webp" hidden>'+
    '<div class="row-buttons"><button id="load-photo" class="outline">'+icon('camera')+' New photo</button>'+extra+'</div>'+
    '<div class="note" id="reader-tools"><strong>'+(connected?'Nebius Token Factory':'Manual reading')+'</strong>'+
    (connected?'<p class="fine">Read one image and destination with Nemotron 3.5 Super VL. The map stays here. Each request uses your provider account and may cost money. Avoid faces and personal data.</p><button id="model" class="dark">'+icon('scan-line')+' Send to Nebius</button>':
    '<p class="fine">No image leaves this tab. The <a target="_blank" rel="noopener" href="'+link+'#photo-reader">local server edition</a> can ask Nemotron on Nebius for a second reading.</p>')+
    '</div><div role="status" id="read-result"></div>'+
    '<div id="draft-review" hidden><div class="evidence-pair">'+
    '<div><span class="meta">At request</span><strong id="sent-arrows"></strong></div>'+
    '<div><span class="meta">Nebius draft</span><strong id="model-arrows"></strong></div></div>'+
    '<p id="choice-help" class="fine"></p><div id="draft-actions">'+
    '<button class="outline" id="retain">Keep selection</button>'+
    '<button class="outline" id="adopt">Use draft</button></div></div>'+
    '<fieldset><legend>Visible arrows for '+esc(survey.target)+'</legend><div id="directions">'+
    directions.map(d=>'<button data-dir="'+d+'">'+dirIcon(d)+words[d]+'</button>').join('')+
    '</div><p class="fine">Select all plausible arrows. Clear every selection for unreadable evidence.</p></fieldset>'+
    '<button id="record" class="accent"></button>',()=>{activeURL++;cancelReading?.abort();cancelReading=null;$('dialog').classList.remove('solo')});
  $('dialog').classList.toggle('solo',independent);
  function refresh(){
    if(!stillOpen())return;
    if(photo)$('panel-photo').src=photo;else $('panel-photo').removeAttribute('src');
    $('panel-photo').hidden=!photo;
    ui('photo-status',(independent&&!revealed?(photo?'Sign image':'Field reading'):kind)+(photo?' · session only':' · no photo'));
    $('reader-tools').hidden=independent&&!revealed;
    $('load-photo').hidden=independent&&revealed;
    for(const b of $('directions').children){b.setAttribute('aria-pressed',String(chosen.includes(b.dataset.dir)));b.disabled=reading}
    if($('model'))$('model').disabled=reading||!photo||photoError||needsChoice;
    if($('load-test'))$('load-test').disabled=reading;
    $('load-photo').disabled=reading;
    $('draft-review').hidden=!draft||reading||photoError;
    if(draft){
      ui('sent-arrows',atRequest.length?candidateLabel(atRequest):'None selected');
      ui('model-arrows',candidateLabel(draft.arrows));
      $('draft-actions').hidden=!needsChoice;
      ui('choice-help', needsChoice?'Check the image. Choose a reading or adjust the arrows below. If both appear, mark both.':
        'Selected for review · '+candidateLabel(chosen)+'. Check against the image before recording.');
    }
    $('record').disabled=reading||photoError||needsChoice;
    ui('record',independent&&!revealed?'Compare my reading':needsChoice?'Choose arrows first':'Record '+candidateLabel(chosen).toLowerCase()+' & recheck');
    ui('read-result',blurb);
    $('read-result').className=blurb?'note warn':'';
  }
  function setChoice(arrows){
    chosen=directions.filter(d=>arrows.includes(d));
    needsChoice=false;
    if(reader)reader={...reader,reviewed:true,corrected:differs(reader.arrows,chosen)};
    refresh();
  }
  function chooseDraft(useDraft){
    if(!needsChoice||reading||photoError||!draft)return;
    setChoice(useDraft?draft.arrows:atRequest);
    $('record').focus();
  }
  $('retain').onclick=()=>chooseDraft(false);
  $('adopt').onclick=()=>chooseDraft(true);
  $('directions').onclick=e=>{
    const d=e.target.closest('button')?.dataset.dir;if(!d||reading)return;
    setChoice(chosen.includes(d)?chosen.filter(x=>x!==d):[...chosen,d]);
  };
  if($('load-test'))$('load-test').onclick=()=>{
    photoError=false;photo=specimen(id,[change.arrow],survey.target,true);kind='Corrected sample';chosen=[];resetDraft();
    blurb='This is an illustrated retake. Select the new arrow yourself or let the configured model read it.';refresh();
  };
  $('load-photo').onclick=()=>$('photo-input').click();
  $('photo-input').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    e.target.value='';reading=true;refresh();
    try{
      const data=await compress(f);if(!stillOpen())return;
      photoError=false;photo=data;kind='New photo';resetDraft();chosen=[];
      blurb='Previous reading cleared. Check the new image before recording.';
    }catch{photoError=true;blurb='Image not loaded. The previous reading is unchanged. Choose another JPEG, PNG or WebP under 12 MB or close this panel.'}
    finally{reading=false;refresh()}
  };
  if(connected)$('model').onclick=async()=>{
    if(reading||needsChoice||!photo||photoError||(independent&&!revealed))return;
    reading=true;blurb='Reading this sign in isolation…';
    const requestSelection=[...chosen];
    refresh();
    cancelReading=new AbortController();
    try{
      const res=await fetch('./api/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:photo,target:survey.target}),signal:cancelReading.signal});
      const result=await res.json();
      if(!stillOpen())return;
      if(!res.ok)throw Error(result.error?.message||'No draft returned. Read this sign manually.');
      if(!Array.isArray(result.arrows)||result.arrows.some(d=>!directions.includes(d)))throw Error('Unusable reading. Check the arrows manually.');
      draft=result;atRequest=requestSelection;
      needsChoice=differs(atRequest,result.arrows);
      reader={model:result.model,provider:result.provider,arrows:[...result.arrows],reviewed:false,corrected:false};
      blurb=(needsChoice?'Your selection is unchanged. Review the draft below. ':'The draft matches your selection. ')+result.evidence+
        (result.text?' Visible text: '+result.text:'');
    }catch(error){blurb=error.message+(draft?' Previous draft retained.':' Selection unchanged.')}
    finally{if(stillOpen()){reading=false;cancelReading=null;refresh()}}
  };
  $('record').onclick=()=>{
    if(reading||photoError||needsChoice)return;
    const before=[...survey.readings[id]];
    if(independent&&!revealed){
      firstReading=[...chosen];
      revealed=true;
      blurb='Earlier reading: '+candidateLabel(before)+'. New reading: '+candidateLabel(firstReading)+'. Verify the evidence below before you change the record. Keep all arrows that apply.';
      refresh();
      $('read-result').scrollIntoView({block:'center'});
      return;
    }
    if(reader)reader={...reader,reviewed:true,corrected:differs(reader.arrows,chosen)};
    const by=(independent?'Second reading · ':'')+(draft?'Nebius + review':'Manual');
    const event={node:id,from:before,to:[...chosen],by:by+' · '+kind,...(independent?{withoutHints:firstReading}:{}),
      ...(draft?{draft:reader,beforeRequest:atRequest}:{})};
    if(independent||draft)event.impact=readingImpact(survey.plan,survey.readings,event);
    events.push(event);
    survey.readings[id]=chosen;
    notes.set(id,{photo,kind,reader,comment:draft?'Last model draft: '+candidateLabel(reader.arrows)+'. '+draft.evidence:''});
    $('dialog').close();review();
    announce('Reading recorded. '+$('audit-title').textContent);
  };
  refresh();
}
async function start(){
  if(local && ['/','/index.html'].includes(location.pathname)){
    try{
      const res=await fetch('./api/status',{signal:AbortSignal.timeout(1500)});
      if(res.ok)connected=(await res.json()).ready===true;
    } catch {connected=false}
  }
  $('mode').classList.toggle('live',connected);
  ui('mode-copy',connected?'Nebius configured':'Manual reading');
  await document.fonts.ready;
  const drill=cardChoices.findIndex((_,i)=>location.hash==='#studio-'+(i+1));
  if(drill>=0)openStudio(drill);
  else boot(pier(0),0);
}
await start();
