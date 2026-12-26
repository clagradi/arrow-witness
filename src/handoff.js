import {unpack,fileLimit,eventReport,directions} from './field.js';
import {audit,solve} from './graph.js';
import {rechecks,readingImpact} from './recheck.js';

export const MAX_HISTORY=64;
export const sourceNames={illustration:'Illustrated sample',studio:'Studio illustration','corrected-sample':'Corrected sample',photo:'New photo',manual:'Manual reading',plan:'Imported reading'};
const methods=['manual','second-reader','model-review','second-reader-model'];
const copy=value=>structuredClone(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const fail=message=>{throw Error(message)};
function keys(value,allowed){
  if(!object(value)||Object.keys(value).some(key=>!allowed.includes(key)))fail('The report contains unsupported fields. Use an Arrow Witness report without photos or extra metadata.');
}
function arrows(value){
  if(!Array.isArray(value)||value.length>4||new Set(value).size!==value.length||value.some(a=>!directions.includes(a)))fail('A report reading must contain unique supported arrows.');
  return directions.filter(a=>value.includes(a));
}
const same=(a,b)=>a.length===b.length&&a.every(v=>b.includes(v));
const byteLength=text=>new TextEncoder().encode(text).length;
function readings(value,survey){
  keys(value,survey.plan.nodes.filter(n=>n.id!==survey.plan.goal).map(n=>n.id));
  return Object.fromEntries(survey.plan.nodes.filter(n=>n.id!==survey.plan.goal).map(n=>{
    if(!Object.hasOwn(value,n.id))fail('The report is missing an initial reading.');
    return [n.id,arrows(value[n.id])];
  }));
}
function draft(value,chosen,strict=false){
  if(value===null||value===undefined)return null;
  if(strict)keys(value,['arrows','reviewed','corrected']);
  const selected=arrows(value.arrows);
  if(value.reviewed!==true||typeof value.corrected!=='boolean'||value.corrected===same(selected,chosen))fail('The report draft review is inconsistent with its saved arrows.');
  return {arrows:selected,reviewed:true,corrected:!same(selected,chosen)};
}
export function sourceCode(kind){
  return Object.entries(sourceNames).find(([,name])=>name===kind)?.[0]??'manual';
}
function normalizeHistory(value,survey,initial,{imported=false,strict=false}={}){
  if(!Array.isArray(value)||value.length>MAX_HISTORY)fail('Use a report with at most '+MAX_HISTORY+' reading reviews.');
  const state=copy(initial),events=[],history=[];
  for(const item of value){
    if(strict)keys(item,['node','from','to','method','source','unverified','withoutHints','beforeRequest','draft']);
    if(!object(item)||!Object.hasOwn(state,item.node))fail('A report review refers to an unknown sign.');
    const from=arrows(item.from),to=arrows(item.to);
    if(!same(state[item.node],from))fail('The report history does not continue from its initial readings.');
    const method=item.method??(item.by?.startsWith('Second reading')?(item.draft?'second-reader-model':'second-reader'):(item.draft?'model-review':'manual'));
    const source=item.source??item.evidenceSource??sourceCode(item.by?.split(' · ').at(-1));
    if(strict&&(!methods.includes(item.method)||!Object.hasOwn(sourceNames,item.source)))fail('The report review must identify its method and evidence source.');
    if(!methods.includes(method)||!Object.hasOwn(sourceNames,source))fail('The report review has an unsupported evidence source.');
    if(strict&&typeof item.unverified!=='boolean')fail('The report must identify imported evidence.');
    const reviewed=draft(item.draft,to,strict);
    if(method.includes('model')!==!!reviewed)fail('The report review method does not match its draft evidence.');
    const blind=item.withoutHints===undefined?undefined:arrows(item.withoutHints);
    const request=item.beforeRequest===undefined?undefined:arrows(item.beforeRequest);
    if(method.startsWith('second-reader')!==(blind!==undefined)||!!reviewed!==(request!==undefined))fail('The report is missing the independent or at-request reading.');
    const unverified=imported||item.unverified===true||item.imported===true;
    const clean={node:item.node,from,to,method,source,unverified,
      ...(blind!==undefined?{withoutHints:blind}:{}),...(request!==undefined?{beforeRequest:request}:{}),...(reviewed?{draft:reviewed}:{})};
    history.push(clean);
    const by=(unverified?'Imported · unverified · ':'')+(method.startsWith('second-reader')?'Second reading · ':'')+(reviewed?(unverified?'Model review claim':'Nebius + review'):'Manual')+' · '+sourceNames[source];
    const event={node:item.node,from,to,by,...(blind!==undefined?{withoutHints:blind}:{}),...(request!==undefined?{beforeRequest:request}:{}),...(reviewed?{draft:reviewed}:{}),
      method,evidenceSource:source,imported:unverified};
    if(imported||blind!==undefined||reviewed)event.impact=readingImpact(survey.plan,state,event);
    state[item.node]=to;events.push(event);
  }
  for(const [id,value] of Object.entries(state))if(!same(value,survey.readings[id]))fail('The final readings do not match the report history.');
  return {events,history};
}
function evidence(value,survey,{imported=false,strict=false}={}){
  if(!Array.isArray(value)||value.length!==Object.keys(survey.readings).length)fail('The report needs one evidence record per sign.');
  const seen=new Set();
  return value.map(item=>{
    if(strict)keys(item,['id','source','unverified','draft']);
    if(!object(item)||!Object.hasOwn(survey.readings,item.id)||seen.has(item.id))fail('Report evidence must identify every sign exactly once.');
    seen.add(item.id);
    const source=item.sourceCode??(strict?item.source:sourceCode(item.source));
    if(!Object.hasOwn(sourceNames,source)||(strict&&typeof item.unverified!=='boolean'))fail('The report has an unsupported evidence source.');
    const reviewed=draft(strict?item.draft:item.reader??item.claimedDraft,survey.readings[item.id],strict);
    return {id:item.id,source,unverified:imported||item.unverified===true||item.imported===true||source==='plan',...(reviewed?{draft:reviewed}:{})};
  });
}
function strictSurvey(survey){
  keys(survey,['version','title','target','plan','readings']);keys(survey.plan,['goal','nodes','starts']);
  if(!Array.isArray(survey.plan.nodes)||!Array.isArray(survey.plan.starts))fail('The report needs a venue plan.');
  for(const node of survey.plan.nodes){keys(node,['id','label','edges']);keys(node.edges,directions);for(const edge of Object.values(node.edges))keys(edge,['to','meters','stairs']);}
  for(const start of survey.plan.starts)keys(start,['id','node','label','stepFree']);
  return unpack(JSON.stringify(survey));
}
function compactEvent(event){
  const {node,from,to,by,withoutHints,beforeRequest,draft,impact,imported}=event;
  return {node,from,to,by,...(withoutHints!==undefined?{withoutHints}:{}),...(beforeRequest!==undefined?{beforeRequest}:{}),...(draft?{draft}:{}),...(imported?{unverified:true}:{}),
    ...(impact!==undefined?{impact:impact?{node:impact.node,affected:impact.affected,variants:impact.variants.map(({sources,arrows,passed})=>({sources,arrows,passed}))}:null}:{})};
}

/** A report carries inputs and compact evidence; all route claims are recalculated. */
export function makeReport(survey,initialReadings,checkpoints,events){
  const clean=unpack(JSON.stringify(survey));
  const initial=readings(initialReadings,clean);
  const normalized=normalizeHistory(events,clean,initial);
  const records=evidence(checkpoints,clean);
  const source=audit(clean.plan,clean.readings),solution=solve(clean.plan,clean.readings,{budget:8000});
  const output={format:'arrow-witness-report',reportVersion:1,
    ...eventReport(clean,source,solution,records.map(record=>({id:record.id,reading:clean.readings[record.id],source:(record.unverified?'Imported · unverified · ':'')+sourceNames[record.source],reader:record.unverified?null:record.draft??null,...(record.unverified&&record.draft?{claimedDraft:record.draft}:{})}))),
    hypotheticalRereadings:rechecks(clean.plan,clean.readings),events:normalized.events.map(compactEvent),
    session:{survey:clean,initialReadings:initial,evidence:records,history:normalized.history}};
  if(byteLength(JSON.stringify(output,null,2)+'\n')>fileLimit)fail('The report exceeds 256 KB. Start a smaller survey.');
  return output;
}

/** Verdicts, impacts and provider identities in the input are never trusted. */
export function readReport(text){
  if(typeof text!=='string'||byteLength(text)>fileLimit)fail('Choose a report smaller than 256 KB.');
  let input;try{input=JSON.parse(text)}catch{fail('The report needs to be a JSON document.')}
  if(!object(input)||input.format!=='arrow-witness-report'||input.reportVersion!==1||!input.session)fail('This file cannot restore a session. Open legacy plans with Import plan; older reports do not contain the plan and evidence needed to restore a review.');
  keys(input,['format','reportVersion','venue','target','destination','scope','baseline','status','minimum','scenariosChecked','proposals','predicted','readings','hypotheticalRereadings','events','session']);
  keys(input.session,['survey','initialReadings','evidence','history']);
  const survey=strictSurvey(input.session.survey);
  const initialReadings=readings(input.session.initialReadings,survey);
  const normalized=normalizeHistory(input.session.history,survey,initialReadings,{imported:true,strict:true});
  const records=evidence(input.session.evidence,survey,{imported:true,strict:true});
  return {survey,initialReadings,evidence:records,events:normalized.events,
    initialSource:audit(survey.plan,initialReadings),
    source:audit(survey.plan,survey.readings),solution:solve(survey.plan,survey.readings,{budget:8000})};
}
