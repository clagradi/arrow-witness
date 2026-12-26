import test from 'node:test';
import assert from 'node:assert/strict';
import {pier,unpack,fileLimit} from '../src/field.js';
import {makeReport,readReport,MAX_HISTORY} from '../src/handoff.js';
import {audit} from '../src/graph.js';

const parse=value=>readReport(JSON.stringify(value));
const checkpoints=(survey,source='Illustrated sample')=>Object.keys(survey.readings).map(id=>({id,source,reader:null}));
function reviewed(){
  const initial=pier(2),current=structuredClone(initial);
  current.readings.D=['left'];
  const event={node:'D',from:['left','right'],to:['left'],by:'Second reading · Nebius + review · New photo',withoutHints:['right'],beforeRequest:['right'],
    draft:{arrows:['left'],reviewed:true,corrected:false,model:'not-exported',provider:'not-exported',evidence:'private provider prose',text:'private provider prose'}};
  const records=checkpoints(current);records.find(r=>r.id==='D').source='New photo';records.find(r=>r.id==='D').reader=event.draft;
  return makeReport(current,initial.readings,records,[event]);
}
test('one report restores source readings, blind/model review and recomputed per-walk consequences',()=>{
  const report=reviewed();
  assert.equal(report.baseline[0].reason,'goal');assert.equal(report.minimum,0);
  assert.equal(report.destination.label,'Main Hall');
  assert.doesNotMatch(JSON.stringify(report),/private provider prose|not-exported|data:image/);
  const restored=parse(report);
  assert.equal(restored.initialSource.summary.passed,0);
  assert.deepEqual(restored.initialReadings.D,['left','right']);
  assert.deepEqual(restored.survey.readings.D,['left']);
  assert.equal(restored.events[0].imported,true);
  assert.match(restored.events[0].by,/Imported · unverified/);
  assert.deepEqual(restored.events[0].withoutHints,['right']);
  assert.deepEqual(restored.events[0].beforeRequest,['right']);
  assert.deepEqual(restored.events[0].draft.arrows,['left']);
  assert.deepEqual(restored.events[0].impact.affected,['West-walk','West-step-free','South-walk','South-step-free']);
  assert.ok(restored.evidence.every(e=>e.unverified));
  const exported=makeReport(restored.survey,restored.initialReadings,restored.evidence.map(e=>({id:e.id,sourceCode:e.source,imported:true,claimedDraft:e.draft})),restored.events);
  assert.equal(exported.readings.find(r=>r.id==='D').reader,null);
  assert.deepEqual(exported.readings.find(r=>r.id==='D').claimedDraft.arrows,['left']);
  assert.ok(parse(exported).events.every(e=>e.imported));
});
test('claimed verdicts and consequences are ignored, including a forged successful repair',()=>{
  const initial=pier(),report=makeReport(initial,initial.readings,checkpoints(initial),[]);
  report.minimum=0;report.status='solved';report.baseline=[];report.proposals=[];report.predicted={passed:999};report.events=[{impact:{affected:[]}}];
  const restored=parse(report);
  assert.equal(restored.source.summary.passed,2);
  assert.equal(restored.solution.minimumChanges,1);
  assert.deepEqual(restored.solution.changes,[{node:'D',arrow:'left'}]);
  assert.deepEqual(restored.events,[]);
});
test('history and final readings must agree; unsupported fields never enter restored evidence',()=>{
  for(const mutate of [
    r=>r.session.survey.plan.nodes.find(n=>n.id==='G').label='Catering storage',
    r=>r.session.history[0].from=['straight'],
    r=>r.session.history[0].node='G',
    r=>r.session.survey.readings.D=['right'],
    r=>r.session.initialReadings.D=['left','left'],
    r=>r.session.evidence[0].photo='data:image/png;base64,private',
    r=>r.session.evidence[0].apiKey='private',
    r=>r.session.history[0].draft.evidence='private provider prose',
    r=>r.session.history[0].draft.provider='Nebius Token Factory',
    r=>r.session.history[0].draft.corrected=true,
    r=>r.session.history[0].method='manual',
    r=>delete r.session.history[0].method,
    r=>delete r.session.history[0].source,
    r=>delete r.session.history[0].beforeRequest,
    r=>r.session.evidence.push(r.session.evidence[0]),
    r=>r.session.survey.plan.nodes[0].photo='private',
    r=>r.session.initialReadings.G=[],
    r=>r.session.history=Array(MAX_HISTORY+1).fill(r.session.history[0]),
    r=>r.extra='private',
  ]){const report=reviewed();mutate(report);assert.throws(()=>parse(report));}
  assert.throws(()=>readReport('['),/JSON/);
  assert.throws(()=>readReport(' '.repeat(fileLimit+1)),/256 KB/);
});
test('legacy plans remain separate, while old reports cannot falsely claim to restore missing inputs',()=>{
  assert.deepEqual(unpack(JSON.stringify(pier())),pier());
  assert.throws(()=>parse(pier()),/legacy plans/);
  assert.throws(()=>parse({venue:'Pier 09',target:'Main Hall',status:'solved'}),/older reports/);
});
test('a real two-correction conference case reproduces the same proposal after transfer',()=>{
  const edge=(to,meters,stairs=false)=>({to,meters,stairs});
  const venue={version:1,title:'Conference survey',target:'Main Hall',plan:{goal:'H',nodes:[
    {id:'W',label:'West, facing east',edges:{left:edge('W',5),right:edge('H',20)}},
    {id:'S',label:'South, facing north',edges:{left:edge('S',5),right:edge('H',10,true),straight:edge('H',35)}},
    {id:'H',label:'Main Hall',edges:{}}],starts:[
    {id:'Wwalk',label:'West standard',node:'W',stepFree:false},{id:'Wstep',label:'West step-free',node:'W',stepFree:true},
    {id:'Swalk',label:'South standard',node:'S',stepFree:false},{id:'Sstep',label:'South step-free',node:'S',stepFree:true}]},readings:{W:['left','right'],S:['right']}};
  const restored=parse(makeReport(venue,venue.readings,checkpoints(venue,'Imported reading'),[]));
  assert.equal(restored.source.summary.passed,1);assert.equal(restored.solution.minimumChanges,2);assert.equal(restored.solution.explored,9);
  assert.equal(restored.solution.after.summary.passed,4);
  assert.deepEqual(audit(restored.survey.plan,restored.survey.readings),restored.source);
});
