import {audit,solve} from './src/graph.js';
import {directions,words,reasons,scenarios,pier,unpack,fileLimit,asText,candidateLabel} from './src/field.js';
import {makeReport,readReport,MAX_HISTORY,sourceNames,sourceCode} from './src/handoff.js';
import {makePhotoPackage,readPhotoPackage,sanitizePhoto,storedPhoto,PACKAGE_LIMIT,MAX_PHOTOS} from './src/photo-package.js';
import {exampleHandoff,photoFinding} from './src/field-envelope.js';
import {hallView,mountHallView} from './src/hall-view.js';
import {atlas} from './src/atlas.js';
import {fieldPlans,CARDS} from './src/tabletop.js';
import {mountDesigner} from './src/designer.js';
import {secondLook} from './src/second-look.js';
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
let initialReadings,openedReport=null,photoVersions=[];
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
function boot(data,n,round=null,restored=null){
  studio=round;
  photoVersions=structuredClone(restored?.photos??[]);
  openedReport=restored?structuredClone(restored):null;
  original=structuredClone(data);survey=structuredClone(data);caseId=n;events=[];
  initialReadings=structuredClone(restored?.initialReadings??data.readings);
  notes=new Map(signNodes().map(node=>[node.id,{kind:n===null?'Imported reading':'Illustrated sample',photo:n===null?null:specimen(node.id,survey.readings[node.id]),comment:'',reader:null,imported:n===null}]));
  if(studio!==null){
    for(const node of signNodes()){
      const card=node.id==='B'?cardChoices[studio]:CARDS.find(c=>c.id===node.id);
      Object.assign(getNote(node.id),{kind:'Studio illustration',photo:specimen(node.id,[card.arrow],survey.target),imported:false});
    }
  }
  if(restored){
    events=structuredClone(restored.events);
    for(const record of restored.evidence)notes.set(record.id,{kind:'Imported · unverified · '+sourceNames[record.source],sourceCode:record.source,imported:true,photo:null,comment:'Imported evidence has not been checked here. Attach a new photo to make a new observation.',reader:null,claimedDraft:record.draft??null});
  }
  for(const image of photoVersions){const note=getNote(image.node);Object.assign(note,{photo:image.data,packagePhoto:true})}
  $('session-notice').hidden=!restored;
  ui('session-notice',restored?'Imported report · evidence not verified here. Walks and proposals have been recalculated from the supplied plan and reading history. '+(photoVersions.length?'Included photos can be read independently.':'Photos are not included.')+' Check the signs and paths before using these results.':'');
  const drills=document.createElement('optgroup');
  drills.label='Read without hints';
  drills.append(new Option('Longmire · photograph','second-look'));
  drills.append(new Option('Acadia · two posts','acadia'));
  for(const [i,card] of cardChoices.entries())drills.append(new Option('Studio · card '+card.number,'studio-'+(i+1)));
  $('scenario').replaceChildren(...allSamples(),drills);
  if(n===null&&studio===null)$('scenario').append(new Option('Imported plan','imported'));
  $('scenario').value=exerciseValue();
  $('route').replaceChildren(...survey.plan.starts.map((r,i)=>new Option(r.label,String(i))));
  ui('venue-type',studio!==null?'Blind exercise / '+cardChoices[studio].number:n===null?'Imported venue':'Field exercise / 0'+(n+1));
  ui('venue',survey.title);ui('destination',survey.target);
  review(true);
  announce((restored?'Imported evidence unverified. ':'')+survey.title+'. '+$('audit-title').textContent);
}
function review(first=false){
  source=audit(survey.plan,survey.readings);
  priorities=rechecks(survey.plan,survey.readings);
  reviewPlan=secondLook(survey.plan,survey.readings,{budget:lookBudget});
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
  $('inspect').setAttribute('aria-label',img.hidden?'Attach a sign photo and inspect reading':'Open sign evidence');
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
  const labels={earlier:'Before',blind:'Blind read',selection:'At request',model:events.at(-1)?.imported?'Imported model claim':'Nebius draft',saved:'Saved'};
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
  panel.innerHTML='<div class="meta">'+(events.at(-1)?.imported?'Imported review · unverified':'Last review')+' · '+esc(name(node))+'</div>'+
    '<h3 id="impact-title">'+title+'</h3>'+
    '<p>Only this sign varies. Verify what the photo shows, even when another reading would clear more walks.</p>'+
    '<div class="impact-options">'+rows+'</div>'+
    '<details'+(keepOpen?' open':'')+'><summary>Compare each walk</summary>'+details+'</details>';
}
let lookBudget=1, reviewPlan;
function lookSummary(plan){
  const n=plan.selection.coveredCount,total=plan.passedWalkIds.length;
  return n+' of '+total+' passing walk'+(total===1?'':'s')+' could fail under another reading';
}
function paintSecondLook(){
  const section=$('risk');
  section.hidden=preview||!reviewPlan.selection.coveredCount;
  if(section.hidden){section.open=false;$('risk-choices').replaceChildren();return}
  ui('risk-title',lookSummary(reviewPlan));
  const plan=reviewPlan.selection;
  $('risk-limit').value=String(lookBudget);
  ui('risk-summary',plan.nodes.length+' sign'+(plan.nodes.length===1?'':'s')+' to reread · '+
    plan.coveredCount+' distinct walk'+(plan.coveredCount===1?'':'s')+' to check');
  $('risk-choices').innerHTML=plan.nodes.map(node=>{
    const choice=reviewPlan.signs.find(sign=>sign.node===node);
    const cases=choice.alternatives.flatMap(alt=>alt.failures.map(failure=>{
      const start=survey.plan.starts.find(s=>s.id===failure.id);
      const path=waypoints({...failure.witness,reason:failure.reason}).map(id=>id===null?'Stairs':esc(id)).join(' → ');
      return '<li>If '+esc(words[alt.arrow])+', '+esc(start.label)+' · '+esc(reasons[failure.reason])+
        '<span class="mono">'+path+'</span></li>';
    })).join('');
    return '<div class="compare-evidence"><div><strong>'+esc(name(node))+'</strong>'+
      '<details><summary>Test another direction</summary><ul>'+cases+'</ul></details></div>'+
      '<button class="outline" data-blind="'+esc(node)+'">Reread '+esc(node)+' without hints</button></div>';
  }).join('');
}
$('risk-limit').onchange=e=>{
  lookBudget=Number(e.target.value);
  reviewPlan=secondLook(survey.plan,survey.readings,{budget:lookBudget});
  paintSecondLook();
};
function paintTable(){
  const sum=activeReport().summary;
  paintImpact();
  paintSecondLook();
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
$('risk').onclick=$('priority').onclick=e=>{
  const el=e.target.closest('[data-blind]');
  if(!el)return;
  selected=el.dataset.blind;paintMap();paintSign();
  announce('');inspect(true);
};
for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>{const ns=signNodes();move(ns[(ns.findIndex(n=>n.id===selected)+ns.length+delta)%ns.length].id)};
function currentReport(){return makeReport(survey,initialReadings,signNodes().map(n=>({id:n.id,source:getNote(n.id).kind,...getNote(n.id)})),events)}
function exportReport(){
  try{
    fileDownload(currentReport(),'arrow-witness-report.json');
  }catch(error){openPanel('Report could not be exported','<p role="alert">'+esc(error.message)+'</p>')}
}
$('receipt').onclick=()=>{
  if(!photoVersions.length)return exportReport();
  openPanel('Choose a handoff file','<p>The ordinary report contains no images. A photo package includes the saved photo versions for independent review.</p><button id="export-json" class="outline">Report only · no photos</button><h3>Photo package · contains images</h3><p>Share only photos you have permission to share. Check for faces, names and private details. Canvas removes original metadata, not visible personal information.</p><button id="export-photos" class="accent">Download photo package</button>');
  $('export-json').onclick=exportReport;
  $('export-photos').onclick=async()=>{
    const button=$('export-photos');button.disabled=true;
    try{const packet=await makePhotoPackage(currentReport(),photoVersions);if(button.isConnected)fileDownload(packet,'arrow-witness-photos.json')}
    catch(error){if(button.isConnected)openPanel('Package could not be exported','<p role="alert">'+esc(error.message)+'</p>')}
    finally{if(button.isConnected)button.disabled=false}
  };
};
$('brief').onclick=brief;
$('inspect').onclick=$('edit').onclick=()=>inspect();
$('guide').onclick=$('mode').onclick=guide;
$('plan').onclick=planPanel;
function replace(current,run){
  if(!events.length){run();return}
  openPanel('Replace this field session?','<p>Export a report to keep this plan, reading evidence and review history before switching. Photos stay in this tab.</p><div class="row-buttons"><button id="keep" class="outline">Export report</button><button id="replace" class="dark">'+esc(current)+'</button></div>');
  $('keep').onclick=exportReport;
  $('replace').onclick=()=>{$('dialog').close();run()};
}
$('scenario').onchange=e=>{
  const value=e.target.value,n=Number(value);
  e.target.value=exerciseValue();
  const next=cardChoices.findIndex((_,i)=>value==='studio-'+(i+1));
  if(value==='second-look')return startSecondLook();
  if(value==='acadia')return openPanel('One pin. Two signs.',
    '<div class="acadia-preview"><img src="./public/signs/acadia-path.jpg" alt="Beach overlook post"><img src="./public/signs/acadia-upper.jpg" alt="Post at the top of the stairs"></div>'+
    '<p>The catalog puts both of these photos in exactly the same place. Would you put their arrows on one sign?</p>'+
    '<p>Read the posts alone or see how your choices compare with a practice partner. Your current walk stays open in this tab.</p>'+
    '<div class="acadia-links"><a href="./pin.html#second=practice" target="_blank" rel="noopener">Try a practice partner ↗</a><a href="./pin.html" target="_blank" rel="noopener">Read on my own ↗</a></div>'+
    '<p><a href="./readings.html" target="_blank" rel="noopener">Inspect six recorded Nemotron readings</a> on the same photographs.</p>'+
    '<p class="fine">Sand Beach, Acadia National Park. Photographs by Aislinn Gara Grady, National Park Service.</p>');
  if(next>=0)return replace('Change plan',()=>openStudio(next));
  if(Number.isInteger(n)&&n>=0&&n<scenarios.length)replace('Change plan',()=>boot(pier(n),n));
};
$('reset').onclick=()=>replace(openedReport?'Reset to opened report':'Reset readings',()=>studio===null?boot(original,caseId,null,openedReport):openStudio(studio));

function guide(){
  openPanel('Read the sign, then walk the plan',
  '<p>A clear-looking sign can send people back to the same junction. A route can also work for one visitor while sending another toward stairs.</p>'+
  '<ol><li>Pick an approach. Trace the highlighted walk or select a letter to see its sign.</li>'+
  '<li>Test the smallest proposed change across all walks. A corrected diagram is never saved as an observation.</li>'+
  '<li>Inspect a sign, check the arrow in person and save its reading. A second audit runs immediately.</li></ol>'+
  '<h3>Two signs at one pin</h3><p><a target="_blank" rel="noopener" href="./pin.html">Read two photographs from Acadia</a> and see what happens if a survey combines signs at the same coordinates.</p>'+
  '<h3>Try a blind reading</h3><p>Choose a Studio card under <strong>Try a field case</strong>. Read its arrow before you see the map. Compare with the earlier observation and decide what to keep.</p>'+
  '<h3>Where the reading comes from</h3><p>The four examples use illustrated signs with known answers. Imported plans can start with empty readings.</p>'+
  '<div class="note"><strong>'+(connected?'Nebius configured on this server':'Manual reading active')+'</strong><p>In the local server edition, NVIDIA Nemotron 3.5 Super VL on Nebius Token Factory reads one image and a destination label. It cannot see your map or proposed change. Approve or correct its draft before the route changes.</p></div>'+
  '<p><a target="_blank" rel="noopener" href="'+link+'#photo-reader">Run the photo reader locally</a>. Never paste a provider key into a public webpage.</p>'+
  '<p class="fine">This tool tests a simplified model. It cannot validate real accessibility, gradients, door widths, local codes, or emergency routes.</p>');
}
function planPanel(){
  openPanel('Plans & reports','<h3 class="first-heading">Continue another operator’s review</h3><p>Open one report to restore the plan, reading evidence and history. Walks and proposals are recalculated. Imported evidence remains unverified; the ordinary report excludes photos and provider text. Photo packages include explicitly shared images.</p>'+
    '<input id="report-file" type="file" accept=".json,application/json" hidden><button id="load-report" class="dark">'+icon('upload')+' Open a report</button><div id="report-error" role="alert"></div>'+
    '<h3>Bring your own plan</h3><p>Describe a small event as a list of signs and paths. A sign ID is one approach, facing one direction. Use separate IDs when viewing a junction from different sides.</p>'+
    '<button id="design" class="accent">Create or edit a plan</button><p class="fine">Start from the current plan or a blank venue. Give each direction a destination, distance and any steps. Add up to 12 approaches and 12 starting walks.</p>'+
    '<h3>Import or export JSON</h3><p>Use an empty array for unreadable signs and include all plausible directions for ambiguous ones.</p>'+
    '<div class="row-buttons"><button id="template" class="outline">'+icon('download')+' Example</button><button id="save-file" class="outline">'+icon('download')+' Current plan</button></div>'+
    '<input id="plan-file" type="file" accept=".json,application/json" hidden><button class="dark" id="load-plan">'+icon('upload')+' Import plan</button><p class="fine">Current plan exports only paths and arrow readings, without review history or photos. Use Export report to hand over a review. Your own venue uses a schematic layout.</p><div id="error" role="alert"></div>'+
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
  $('load-report').onclick=()=>$('report-file').click();
  const reportInput=$('report-file');
  reportInput.onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>PACKAGE_LIMIT)throw Error('Use a photo package smaller than 8 MB or a report smaller than 256 KB.');
      const content=await file.text();
      const packet=JSON.parse(content)?.format==='arrow-witness-photo-package';
      const restored=packet?await readPhotoPackage(content):readReport(content);
      if($('report-file')!==reportInput)return;
      if(packet){openIndependentPackage(restored);return}
      const {survey:data,source:checked,solution:repair}=restored;
      const proposal=repair.optimal?'Minimum '+repair.minimumChanges+' sign change'+(repair.minimumChanges===1?'':'s'):repair.complete?'No sign-only solution':'Search incomplete; no verified minimum';
      openPanel('Review imported report','<p class="meta">Recalculated here · evidence unverified</p><h3>'+esc(data.title)+' → '+esc(data.target)+'</h3>'+
        '<p>Destination '+esc(data.plan.goal)+' · '+esc(data.plan.nodes.find(n=>n.id===data.plan.goal).label)+'.</p><div class="note"><strong>'+checked.summary.passed+' of '+checked.summary.starts+' current walks pass</strong><p>'+restored.initialSource.summary.passed+' of '+checked.summary.starts+' passed at the first recorded readings. '+esc(proposal)+'. '+restored.events.length+' reading review'+(restored.events.length===1?'':'s')+' preserved.</p></div>'+
        '<p>No imported verdict was used. The history is consistent with the supplied readings, but its source claims have not been verified. No photos or authenticated Nebius results are restored.</p><button id="open-report" class="accent">Continue with unverified evidence</button>');
      $('open-report').onclick=()=>replace('Open report',()=>{$('dialog').close();boot(data,null,null,restored);announce('Report opened. Evidence unverified. '+$('audit-title').textContent)});
    }catch(error){if($('report-file')===reportInput)ui('report-error',error.message)}
    reportInput.value='';
  };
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

function photoViewer(description){
  return '<div id="photo-review"><div class="photo-layout"><div id="pan-photo" role="region" aria-label="Photograph of the sign" aria-describedby="pan-tip">'+
    '<img id="panel-photo" alt="'+description+'"></div>'+
    '<div id="photo-navigation" hidden><button id="photo-overview" aria-label="Full photograph. Click an area to inspect it."><img id="overview-image" alt=""><span id="photo-window" aria-hidden="true"></span></button><span class="fine">Full photo · tap an area to move the enlarged view.</span></div></div>'+
    '<div class="magnify"><div role="group" aria-label="Photo zoom">'+
    '<button data-scale-button="fit" aria-pressed="true">Fit</button>'+
    '<button data-scale-button="full" aria-pressed="false">100%</button>'+
    '<button data-scale-button="twice" aria-pressed="false">200%</button></div>'+
    '<span class="fine" id="pan-tip">Check the whole photo, then zoom to read each part.</span></div></div>';
}
function enableZoom(){
  const view=$('pan-photo'), img=$('panel-photo'),overview=$('photo-overview');
  function showWindow(){
    if(!view.isConnected||view.dataset.scale==='fit'||!img.clientWidth||!img.clientHeight)return;
    Object.assign($('photo-window').style,{
      left:(view.scrollLeft/img.clientWidth*100)+'%',top:(view.scrollTop/img.clientHeight*100)+'%',
      width:(Math.min(1,view.clientWidth/img.clientWidth)*100)+'%',height:(Math.min(1,view.clientHeight/img.clientHeight)*100)+'%'
    });
  }
  function setZoom(scale){
    const focus={x:img.clientWidth?(view.scrollLeft+view.clientWidth/2)/img.clientWidth:.5,
      y:img.clientHeight?(view.scrollTop+view.clientHeight/2)/img.clientHeight:.5};
    const fit=scale==='fit';
    view.dataset.scale=scale;
    $('photo-review').classList.toggle('enlarged',!fit);
    $('photo-navigation').hidden=fit;
    // Keep the inspected area when changing scale; the full-photo navigator exposes what is outside the viewport.
    if(fit){img.removeAttribute('width');view.removeAttribute('tabindex')}
    else{img.width=img.naturalWidth*(scale==='twice'?2:1);view.tabIndex=0}
    view.scrollLeft=focus.x*img.clientWidth-view.clientWidth/2;
    view.scrollTop=focus.y*img.clientHeight-view.clientHeight/2;
    for(const b of document.querySelectorAll('#photo-review [data-scale-button]'))
      b.setAttribute('aria-pressed',String(b.dataset.scaleButton===scale));
    ui('pan-tip',fit?'Check the whole photo, then zoom to read each part.':'Part of the photo · scroll to inspect every area.');
    showWindow();
  }
  function loadOverview(){
    if(!view.isConnected||!img.naturalWidth||!img.naturalHeight)return;
    $('overview-image').src=img.src;
    overview.style.width=Math.min(110,190*img.naturalWidth/img.naturalHeight)+'px';
    setZoom('fit');
  }
  img.addEventListener('load',loadOverview);
  if(img.complete&&img.naturalWidth)loadOverview();
  view.addEventListener('scroll',showWindow);
  overview.onclick=e=>{
    const box=overview.getBoundingClientRect();
    const x=e.detail?(e.clientX-box.left)/box.width:.5,y=e.detail?(e.clientY-box.top)/box.height:.5;
    view.scrollLeft=x*img.clientWidth-view.clientWidth/2;
    view.scrollTop=y*img.clientHeight-view.clientHeight/2;
    showWindow();
  };
  const observer=new ResizeObserver(showWindow);
  observer.observe(view);
  const cleanup=closePanel;
  closePanel=()=>{
    observer.disconnect();
    img.removeEventListener('load',loadOverview);
    view.removeEventListener('scroll',showWindow);
    cleanup?.();
  };
  for(const b of document.querySelectorAll('.magnify button')){
    b.onclick=()=>{if(img.naturalWidth)setZoom(b.dataset.scaleButton)};
  }
  return ()=>{
    $('overview-image').removeAttribute('src');
    setZoom('fit');
    if(img.complete&&img.naturalWidth)loadOverview();
  };
}
const differs=(left,right)=>left.length!==right.length||left.some(a=>!right.includes(a));
async function requestPhotoReading(image,target,signal){
  const res=await fetch('./api/read',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({image,target}),signal});
  const result=await res.json();
  if(!res.ok)throw Error(result?.error?.message||'No draft returned. Read this sign manually.');
  if(!Array.isArray(result?.arrows)||new Set(result.arrows).size!==result.arrows.length||
    result.arrows.some(d=>!directions.includes(d))||!['model','provider','evidence','text'].every(k=>typeof result[k]==='string'))
    throw Error('Unusable reading. Check the arrows manually.');
  return result;
}

// A reviewer commits to a reading before the model can see the photo. The
// reviewer can still select either human answer. A model cannot cast that vote.
function opinionControl(target){
  if(!connected)return '';
  return '<section class="opinion" aria-labelledby="opinion-title">'+
    '<h3 id="opinion-title">Would the model send visitors the same way?</h3>'+
    '<p class="fine" id="opinion-terms">Send this photo and “'+esc(target)+'” to NVIDIA Nemotron 3.5 Super VL on Nebius Token Factory. Your map and answers stay here. Check for private details first. One request may cost credits.</p>'+
    '<button id="compare-nebius" class="outline" aria-describedby="opinion-terms">Ask Nebius to read this photo</button>'+
    '<div id="opinion-result" role="status" aria-atomic="true"></div></section>';
}

function opinionResult(result,survey,image,locked,after,exercise){
  const readings={...survey.readings,[image.node]:result.arrows};
  const proposed=audit(survey.plan,readings);
  const same=!differs(result.arrows,locked);
  const heading=!result.arrows.length?'The model could not read an arrow.':
    same?'The model agrees with your arrows.':'The model read different arrows.';
  const score=(label,reading,report)=>'<div><dt>'+label+'</dt><dd>'+esc(candidateLabel(reading))+
    ' · <strong>'+report.summary.passed+'/'+report.summary.starts+' arrive</strong></dd></div>';
  const changed=proposed.routes.flatMap((route,i)=>{
    const from=after.routes[i];
    if(from.reason===route.reason)return [];
    return ['<li>'+esc(route.label)+' · '+esc(reasons[from.reason])+' → <strong>'+esc(reasons[route.reason])+'</strong></li>'];
  }).join('');
  return '<p><strong>'+heading+'</strong></p><dl>'+
    score('Your reading',locked,after)+score('Nebius draft',result.arrows,proposed)+'</dl>'+
    (changed?'<ul class="outcome-delta">'+changed+'</ul>':'<p>The arrival outcomes are unchanged.</p>')+
    (exercise?'<p class="training-finding"><strong>Photo key · draft</strong> '+esc(photoFinding(result.arrows))+'</p>':'')+
    '<p class="fine">'+esc(result.evidence)+'</p><p class="fine">'+esc(result.model)+' · Draft only. Choose which human reading to keep.</p>';
}

function offerOpinion(survey,image,locked,after,exercise,compareDraft){
  const ask=$('compare-nebius'),output=$('opinion-result');
  const decisions=[$('retain-independent'),$('save-independent')];
  let draft=null;
  const controller=new AbortController();
  const current=()=>output.isConnected&&$('dialog').open&&!controller.signal.aborted;
  ask.onclick=async()=>{
    if(ask.disabled||!current())return;
    ask.disabled=true;
    for(const button of decisions)button.disabled=true;
    output.textContent='Reading the photograph in isolation…';
    try{
      const answer=await requestPhotoReading(image.data,survey.target,controller.signal);
      if(!current())return;
      output.innerHTML=opinionResult(answer,survey,image,locked,after,exercise);
      // Persist only the arrows. Image text and free-form evidence stay here.
      draft=[...answer.arrows];
      compareDraft?.(draft);
      ask.hidden=true;
      $('opinion-terms').hidden=true;
    }catch(error){
      if(!current())return;
      output.textContent=error.message+' No model reading was saved. You can continue with your answer.';
      ask.disabled=false;
    }finally{
      if(current()){
        for(const button of decisions)button.disabled=false;
        output.scrollIntoView({block:'nearest'});
      }
    }
  };
  return {cancel:()=>controller.abort(),draft:()=>draft};
}

async function startSecondLook(){
  const controller=new AbortController();
  openPanel('Read the sign','<p id="envelope-progress" role="status">Opening the training photograph…</p>',
    ()=>{controller.abort();$('dialog').classList.remove('solo')});
  $('dialog').classList.add('solo');
  const progress=$('envelope-progress');
  try{
    const restored=await exampleHandoff(controller.signal);
    if(progress.isConnected&&$('dialog').open)openIndependentPackage(restored,true);
  }catch{
    if(progress.isConnected&&$('dialog').open){
      progress.textContent='Could not open this photograph. Your current walk is unchanged.';
      const retry=document.createElement('button');
      retry.className='outline';retry.textContent='Try again';retry.onclick=startSecondLook;
      $('panel').append(retry);
    }
  }
}

function openIndependentPackage(restored,exercise=false){
  let index=restored.photos.length-1,chosen=[],decided=false;
  function show(){
    const image=restored.photos[index];
    openPanel('Read the photo independently','<p>Which arrows belong to <strong>'+esc(restored.survey.target)+'</strong>? The plan and earlier readings stay hidden until you lock your answer.</p><div'+(restored.photos.length===1?' hidden':'')+'><label for="blind-photo">Photograph</label><select id="blind-photo">'+restored.photos.map((_,i)=>'<option value="'+i+'">Photo '+(i+1)+'</option>').join('')+'</select></div>'+photoViewer('Sign to read independently')+'<fieldset aria-describedby="direction-help"><legend>Visible arrows</legend><p class="fine" id="direction-help">Select every plausible arrow for the destination. You can choose more than one. Tap a selected arrow to remove it.</p><div id="directions">'+directions.map(d=>'<button data-dir="'+d+'" aria-pressed="false">'+dirIcon(d)+words[d]+'</button>').join('')+'</div><button id="unclear" class="outline" aria-pressed="false">No clear arrow</button><p class="fine" id="selection-count" role="status">No arrows selected.</p></fieldset><button id="lock-reading" class="accent" disabled>Lock my reading</button>');
    $('dialog').classList.add('solo');closePanel=()=>{$('dialog').classList.remove('solo')};
    $('blind-photo').value=String(index);$('panel-photo').src=image.data;enableZoom();
    $('blind-photo').onchange=e=>{index=Number(e.target.value);chosen=[];decided=false;show()};
    $('directions').onclick=e=>{const d=e.target.closest('button')?.dataset.dir;if(!d)return;chosen=chosen.includes(d)?chosen.filter(x=>x!==d):[...chosen,d];decided=chosen.length>0;for(const b of $('directions').children)b.setAttribute('aria-pressed',String(chosen.includes(b.dataset.dir)));$('unclear').setAttribute('aria-pressed','false');$('lock-reading').disabled=!decided;ui('selection-count',chosen.length?chosen.length+' arrow'+(chosen.length===1?'':'s')+' selected.':'No arrows selected.')};
    $('unclear').onclick=()=>{chosen=[];decided=true;for(const b of $('directions').children)b.setAttribute('aria-pressed','false');$('unclear').setAttribute('aria-pressed','true');$('lock-reading').disabled=false;ui('selection-count','No clear arrow selected.')};
    $('lock-reading').onclick=()=>{
      if(!decided)return;
      const locked=[...chosen],previous=[...restored.survey.readings[image.node]],next=structuredClone(restored.survey.readings);next[image.node]=locked;
      const before=audit(restored.survey.plan,restored.survey.readings),after=audit(restored.survey.plan,next);
      const repair=solve(restored.survey.plan,next,{budget:8000});
      const minimum=result=>result.optimal?result.minimumChanges+' sign change'+(result.minimumChanges===1?'':'s'):result.complete?'No sign-only solution':'Search incomplete';
      const older=image.eventIndex<Math.max(...restored.photos.filter(p=>p.node===image.node).map(p=>p.eventIndex));
      const changed=before.routes.map((route,i)=>({route,now:after.routes[i]}))
        .filter(({route,now})=>route.ok!==now.ok)
        .map(({route,now})=>'<li>'+esc(route.label)+' · '+esc(reasons[route.reason])+' → <strong>'+esc(reasons[now.reason])+'</strong></li>').join('');
      const details=changed?'<ul class="outcome-delta">'+changed+'</ul>':'';
      const decision = '<p>Saved: '+esc(candidateLabel(previous))+'. Your locked reading: <strong>'+
        esc(candidateLabel(locked))+'</strong>.</p><div class="note"><p>'+before.summary.passed+'/'+
        before.summary.starts+' current walks pass → '+after.summary.passed+'/'+after.summary.starts+
        ' with your reading.</p>'+details+'<p>Minimum correction: '+esc(minimum(restored.solution))+
        ' → '+esc(minimum(repair))+'.</p></div>';
      const ask=opinionControl(restored.survey.target);
      const actions='<div class="row-buttons"><button id="retain-independent" class="outline">Keep earlier reading</button>'+
        '<button id="save-independent" class="accent">Record locked reading & open walks</button></div>';
      // Only a bundled, checksum-verified photo gets the optional classroom comparison.
      const content=exercise?hallView(locked,decision,ask+actions):
        '<div class="meta review-venue">'+esc(restored.survey.title)+'</div><p>Photo '+(index+1)+
        ' · sign '+esc(image.node)+' · review '+image.eventIndex+'. Acquisition reading: '+
        esc(candidateLabel(image.reading))+'. Checksum '+esc(image.digest.slice(0,12))+
        '. Separate reading '+(image.links.length+1)+' · reader identity is not verified.</p>'+
        (older?'<p class="note warn">Earlier photo version. It is not the latest image for this sign and is not a new site observation.</p>':'')+
        decision+ask+'<p class="fine">Only this sign varies. The included image checksum and reading/version link were checked locally; neither proves authenticity or a physical route. Import remains unverified.</p>'+actions;
      let opinion;
      // Keep the previous venue hidden until a human confirms this reading.
      openPanel(exercise?'Reading locked · Longmire':'Reading locked · compare consequences',content,()=>{
        opinion?.cancel();$('dialog').classList.remove('solo','hall');
      });
      $('dialog').classList.add('solo');
      $('dialog').classList.toggle('hall',exercise);
      const compareDraft=exercise?mountHallView($('hall-view'),locked,image.data):null;
      if(connected)opinion=offerOpinion(restored.survey,image,locked,after,exercise,compareDraft);
      const finish=keep=>replace('Open photo review',()=>{
        const saved=keep?previous:locked;
        if(restored.events.length>=MAX_HISTORY){openPanel('Review limit reached','<p>Use a smaller report before adding another review.</p>');return}
        const evidence=restored.evidence.find(e=>e.id===image.node);
        const reading=opinion?.draft();
        const event={node:image.node,from:previous,to:saved,withoutHints:locked,
          by:'Imported · unverified · Second reading · '+(reading?'Nebius + review · ':'')+sourceNames[evidence.source],
          method:reading?'second-reader-model':'second-reader',evidenceSource:evidence.source,imported:true};
        if(reading){
          event.beforeRequest=[...locked];
          event.draft={arrows:reading,reviewed:true,corrected:differs(reading,saved)};
          evidence.draft=event.draft;
        }else if(evidence.draft)evidence.draft.corrected=differs(evidence.draft.arrows,saved);
        event.impact=readingImpact(restored.survey.plan,restored.survey.readings,event);
        restored.events.push(event);restored.survey.readings[image.node]=saved;
        image.links.push({eventIndex:restored.events.length,reading:[...saved]});
        $('dialog').close();boot(restored.survey,null,null,restored);move(image.node);announce('Independent reading recorded. Imported evidence remains unverified. '+$('audit-title').textContent);
      });
      $('save-independent').onclick=()=>finish(false);$('retain-independent').onclick=()=>finish(true);
    };
  }
  show();
}

function buildSheet(){
  const changes=solution.optimal?solution.changes:[];
  let sheet='<p class="meta">Arrow Witness / '+(caseId===null?'Imported plan':'Field exercise')+'</p>'+
    '<h3>'+esc(survey.title)+' → '+esc(survey.target)+'</h3>'+
    '<p>Destination '+esc(survey.plan.goal)+' · '+esc(labels(survey.plan.goal))+'.</p>'+
    '<p>'+esc($('proof').textContent)+'. '+source.summary.passed+' of '+source.summary.starts+' current walks pass.</p>';
  if(openedReport)sheet+='<div class="note warn">Imported report. Evidence and source claims are unverified here. Outcomes were recalculated. Use the optional photo package to transfer saved images.</div>';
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
  if(reviewPlan.selection.coveredCount){
    const nodes=reviewPlan.selection.nodes;
    sheet+='<h3>Check another reading</h3><p>'+esc(lookSummary(reviewPlan))+'. Verify signs separately.</p>'+nodes.map(id=>'<p>□ '+esc(name(id))+' · inspect on site</p>').join('');
  }
  sheet+='<h3>Walk checklist</h3>';
  sheet+=source.routes.map((r,i)=>{
    const after=solution.optimal?solution.after.routes[i]:null;
    return '<p>□ '+esc(r.label)+' · '+esc(reasons[r.reason])+(after?' → '+esc(after.path.join(' / '))+' · '+after.meters+' m':'')+'</p>';
  }).join('');
  if(events.length)sheet+='<h3>Reading history</h3>'+events.map(event=>'<p>'+esc(name(event.node))+' · '+esc(candidateLabel(event.from))+' → '+esc(candidateLabel(event.to))+' · '+esc(event.by)+'</p>').join('');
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
  let revealed=false,firstReading=null,atRequest=null,needsChoice=false,sharePhoto=note.packagePhoto===true||kind==='New photo';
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
    photoViewer('Current sign observation')+'<p class="fine" id="photo-status"></p>'+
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
    '<fieldset aria-describedby="direction-help"><legend>Visible arrows for '+esc(survey.target)+'</legend><p class="fine" id="direction-help">Select every plausible arrow for the destination. You can choose more than one. Tap a selected arrow to remove it.</p><div id="directions">'+
    directions.map(d=>'<button data-dir="'+d+'">'+dirIcon(d)+words[d]+'</button>').join('')+
    '</div><p class="fine">Leave all arrows unselected if the sign is unreadable.</p></fieldset>'+
    '<button id="record" class="accent"></button>',()=>{activeURL++;cancelReading?.abort();cancelReading=null;$('dialog').classList.remove('solo')});
  $('dialog').classList.toggle('solo',independent);
  const resetZoom=enableZoom();
  function refresh(){
    if(!stillOpen())return;
    if(photo!==$('panel-photo').getAttribute('src')){
      if(photo)$('panel-photo').src=photo;else $('panel-photo').removeAttribute('src');
      resetZoom();
    }
    $('photo-review').hidden=!photo;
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
    $('record').disabled=reading||photoError||needsChoice||events.length>=MAX_HISTORY;
    ui('record',events.length>=MAX_HISTORY?'Review limit reached · export report':independent&&!revealed?'Compare my reading':needsChoice?'Choose arrows first':'Record '+candidateLabel(chosen).toLowerCase()+' & recheck');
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
    sharePhoto=false;photoError=false;photo=specimen(id,[change.arrow],survey.target,true);kind='Corrected sample';chosen=[];resetDraft();
    blurb='This is an illustrated retake. Select the new arrow yourself or let the configured model read it.';refresh();
  };
  $('load-photo').onclick=()=>$('photo-input').click();
  $('photo-input').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    e.target.value='';reading=true;refresh();
    try{
      const data=await compress(f);if(!stillOpen())return;
      const clean=await sanitizePhoto(data);if(!stillOpen())return;sharePhoto=true;
      photoError=false;photo=clean.data;kind='New photo';resetDraft();chosen=[];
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
      const result=await requestPhotoReading(photo,survey.target,cancelReading.signal);
      if(!stillOpen())return;
      draft=result;atRequest=requestSelection;
      needsChoice=differs(atRequest,result.arrows);
      reader={model:result.model,provider:result.provider,arrows:[...result.arrows],reviewed:false,corrected:false};
      blurb=(needsChoice?'Your selection is unchanged. Review the draft below. ':'The draft matches your selection. ')+result.evidence+
        (result.text?' Visible text: '+result.text:'');
    }catch(error){blurb=error.message+(draft?' Previous draft retained.':' Selection unchanged.')}
    finally{if(stillOpen()){reading=false;cancelReading=null;refresh()}}
  };
  $('record').onclick=async()=>{
    if(reading||photoError||needsChoice||events.length>=MAX_HISTORY)return;
    const before=[...survey.readings[id]];
    if(independent&&!revealed){
      firstReading=[...chosen];
      revealed=true;
      blurb='Earlier reading: '+candidateLabel(before)+'. New reading: '+candidateLabel(firstReading)+'. Verify the evidence below before you change the record. Keep all arrows that apply.';
      refresh();
      $('read-result').scrollIntoView({block:'center'});
      return;
    }
    let savedImage=null;
    if(sharePhoto&&photo){
      reading=true;refresh();try{savedImage=await storedPhoto(photo)}catch(error){blurb=error.message;reading=false;refresh();return}
      reading=false;if(!stillOpen())return;
      const existing=photoVersions.find(p=>p.node===id&&p.digest===savedImage.digest);
      if(!existing&&photoVersions.length>=MAX_PHOTOS){blurb='Photo acquisition limit reached (12). Export before starting a new survey.';refresh();return}
      if(!existing&&new TextEncoder().encode(JSON.stringify([...photoVersions,savedImage])).length>7*1024*1024){blurb='Photo storage limit reached. Export before starting a new survey.';refresh();return}
    }
    if(reader)reader={...reader,reviewed:true,corrected:differs(reader.arrows,chosen)};
    const by=(independent?'Second reading · ':'')+(draft?'Nebius + review':'Manual');
    const inherited=note.imported===true&&kind===note.kind&&!draft;
    const evidenceSource=inherited?(note.sourceCode??'plan'):sourceCode(kind);
    const method=independent?(draft?'second-reader-model':'second-reader'):(draft?'model-review':'manual');
    const event={node:id,from:before,to:[...chosen],by:(inherited?'Imported · unverified · ':'')+by+' · '+(inherited?sourceNames[evidenceSource]:kind),method,evidenceSource,imported:inherited,...(independent?{withoutHints:firstReading}:{}),
      ...(draft?{draft:reader,beforeRequest:atRequest}:{})};
    if(independent||draft)event.impact=readingImpact(survey.plan,survey.readings,event);
    events.push(event);
    if(savedImage){
      const image=photoVersions.find(p=>p.node===id&&p.digest===savedImage.digest);
      const link={eventIndex:events.length,reading:[...chosen]};
      if(image)image.links.push(link);else photoVersions.push({node:id,target:survey.target,...link,links:[link],...savedImage});
      photo=savedImage.data;
    }
    survey.readings[id]=chosen;
    notes.set(id,{photo,kind,reader,packagePhoto:sharePhoto,sourceCode:evidenceSource,imported:inherited,...(inherited&&note.claimedDraft?{claimedDraft:{...note.claimedDraft,corrected:differs(note.claimedDraft.arrows,chosen)}}:{}),comment:draft?'Last model draft: '+candidateLabel(reader.arrows)+'. '+draft.evidence:''});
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
  else {boot(pier(0),0);if(location.hash==='#second-look')await startSecondLook()}
}
await start();
