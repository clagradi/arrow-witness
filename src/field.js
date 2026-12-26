import {validate} from './graph.js';

export const directions=['left','straight','right','back'];
export const words={left:'Left',right:'Right',straight:'Ahead',back:'Back'};
export const reasons={loop:'Loop',unresolved:'Unreadable','blocked-stairs':'Stairs','missing-path':'No path',goal:'Arrives'};
export const scenarios=['A loop at the pier','A shortcut with stairs','Two arrows, one sign','No step-free exit'];
const leg=(to,meters,stairs=false)=>({to,meters,stairs});
export function pier(n=0) {
  const starts=['West','South'].flatMap((gate,i)=>[false,true].map(stepFree=>({
    id:gate+(stepFree?'-step-free':'-walk'),node:i?'F':'A',
    label:gate+' gate · '+(stepFree?'Step-free':'Standard'),stepFree,
  })));
  const plan={goal:'G',starts,nodes:[
    {id:'A',label:'West gate',edges:{straight:leg('B',26)}},
    {id:'B',label:'Ticket desk',edges:{straight:leg('C',18)}},
    {id:'C',label:'Arcade',edges:{right:leg('D',24)}},
    {id:'D',label:'East junction',edges:{...(n===3?{}:{left:leg('G',28)}),straight:leg('G',21,true),right:leg('E',36)}},
    {id:'E',label:'Courtyard',edges:{straight:leg('B',18)}},
    {id:'F',label:'South gate',edges:{straight:leg('G',58),left:leg('E',42)}},
    {id:'G',label:'Main Hall',edges:{}},
  ]};
  const readings={A:['straight'], B:['straight'], C:['right'], D:[['right'],['straight'],['left','right'],['straight']][n], E:['straight'], F:n===2?['left']:['straight']};
  return {version:1,title:'Pier 09',target:'Main Hall',plan,readings};
}

export const fileLimit=256*1024;
const label=s=>typeof s==='string' && s.trim() && s.length<=80 && !/[\x00-\x1f\x7f]/.test(s);
export function unpack(input){
  if(typeof input!=='string'||input.length>fileLimit)throw Error('Choose a JSON file smaller than 256 KB.');
  let obj;
  try {obj=JSON.parse(input);} catch {throw Error('The plan needs to be a JSON document.');}
  const {version,title,target,plan,readings={}}=obj??{};
  if(version!==1||!label(title)||!label(target))throw Error('A version 1 file needs a venue title and destination target, each up to 80 characters.');
  const result=validate(plan,readings);
  if(!result.ok)throw Error(result.errors[0].path+' — '+result.errors[0].message);
  if(plan.nodes.length<2||plan.nodes.length>13||plan.starts.length>12)throw Error('Use 2–13 locations (including the destination) and at most 12 starts.');
  if([...plan.nodes,...plan.starts].some(r=>!label(r.label)||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,15}$/.test(r.id)))throw Error('Every location and start needs a label and a short alphanumeric ID, up to 16 characters.');
  if(plan.starts.some(s=>s.node===plan.goal))throw Error('Choose a start other than the destination.');
  const destination=plan.nodes.find(n=>n.id===plan.goal);
  // The text sent to a reader and the physical endpoint must name the same
  // destination. An imported file cannot silently assert that two rooms match.
  const identity=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
  if(identity(target)!==identity(destination.label))throw Error('Destination mismatch: the sign target and destination location must have the same name. Correct the plan before opening it.');
  // Rebuild a canonical file. Imported application state, photos and metadata never pass through.
  return {version:1,title,target,plan:{
    goal:plan.goal,
    nodes:plan.nodes.map(({id,label,edges})=>({id,label,edges:Object.fromEntries(Object.entries(edges).map(([arrow,{to,meters,stairs}])=>[arrow,{to,meters,stairs}]))})),
    starts:plan.starts.map(({node,id,label,stepFree})=>({id,node,label,stepFree}))},
    readings:Object.fromEntries(plan.nodes.filter(n=>n.id!==plan.goal).map(n=>[n.id,Object.hasOwn(readings,n.id)?readings[n.id]:[]]))};
}

export function asText(route,plan) {
  const name=id=>plan.nodes.find(n=>n.id===id).label;
  const last=route.at&&name(route.at);
  switch(route.reason) {
    case 'loop':return 'A walk returns to '+last+' before reaching the destination.';
    case 'unresolved':return 'Read the destination again at '+last+'. No direction is on record.';
    case 'blocked-stairs':return 'The arrow at '+last+' leads to steps on this step-free walk.';
    case 'missing-path':return 'At '+last+', the arrow points to a path absent from this plan.';
    default:return 'Every possible reading reaches '+name(plan.goal)+'. Longest walk '+route.meters+' m.';
  }
}

// A suspect reading is a request for evidence. It is never a measured sign replacement.
export function candidateLabel(arrows){
  return arrows?.length ? arrows.map(a=>words[a]).join(' or ') : 'Unreadable';
}
export function eventReport(survey,source,solution,checkpoints){
  const nodeLabel=id=>survey.plan.nodes.find(n=>n.id===id).label;
  return {venue:survey.title,target:survey.target,destination:{id:survey.plan.goal,label:nodeLabel(survey.plan.goal)},scope:'Simulation of the supplied approaches and stair markings only. Verify in person.',
    baseline:source.routes.map(({id,label,reason,path,arrows})=>({id,label,reason,path,arrows})),
    status:solution.status, ...(solution.optimal?{minimum:solution.minimumChanges}:{}),
    scenariosChecked:solution.explored,
    proposals:(solution.optimal?solution.changes:[]).map(({node,arrow})=>({node,label:nodeLabel(node),before:survey.readings[node]||[],proposed:arrow})),
    predicted:solution.optimal?solution.after.summary:null,readings:checkpoints};
}
