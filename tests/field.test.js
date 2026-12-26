import test from 'node:test';
import assert from 'node:assert/strict';
import {solve,audit} from '../src/graph.js';
import {unpack,pier,eventReport,asText,scenarios,candidateLabel,fileLimit} from '../src/field.js';
import {atlas} from '../src/atlas.js';
const parse = x => unpack(JSON.stringify(x));
test('budget cutoff never exports a provisional repair as a proven correction',()=>{
  const v=pier();
  const before=audit(v.plan,v.readings);
  const provisional=solve(v.plan,v.readings,{budget:2});
  assert.equal(provisional.status,'limit');
  assert.equal(provisional.changes.length,1);
  const out=eventReport(v,before,provisional,[]);
  assert.equal(out.minimum,undefined);
  assert.equal(out.predicted,null);
  assert.deepEqual(out.proposals,[]);
});
test('the map marks the obstruction on the blocked leg only',()=>{
  const venue=pier(1);
  const {routes}=audit(venue.plan,venue.readings);
  for(const sample of [false,true]){
    assert.match(atlas(venue.plan,sample,routes[1],'D'),/id="stairStop"/);
    assert.doesNotMatch(atlas(venue.plan,sample,routes[0],'D'),/id="stairStop"/);
  }
});

test('four exercises demonstrate a loop, stair flag, two readings and an impossible sign-only repair',()=>{
  const counts=[2,3,0,3];
  assert.equal(scenarios.length,4);
  for(let i=0;i<4;i++){
    const venue=parse(pier(i));
    assert.deepEqual(venue,pier(i));
    const {plan,readings}=venue;
    const before=audit(plan,readings);
    const result=solve(plan,readings);
    assert.equal(before.summary.passed,counts[i]);
    if(i===3){assert.equal(result.status,'impossible');assert.equal(result.changes.length,0);continue;}
    assert.deepEqual(result.changes,[{node:'D',arrow:'left'}]);
    assert.equal(result.minimumChanges,1);
    assert.equal(result.after.summary.passed,4);
    assert.match(asText(result.after.routes[1],plan),/Main Hall/);
    assert.deepEqual(venue,pier(i));
  }
});
test('reading evidence and proposals remain distinct, including in an export',()=>{
  const raw=pier(2);
  raw.photo='photo payload'; raw.readings.G=[];
  raw.plan.starts[0].author='Personal data';
  raw.plan.nodes[0].edges.straight.gps='Location';
  const venue=parse(raw);
  assert.deepEqual(venue,pier(2));
  const {plan,readings}=venue;
  const result=eventReport(venue,audit(plan,readings),solve(plan,readings),[]);
  assert.deepEqual(result.proposals[0].before,['left','right']);
  assert.equal(result.minimum,1);
  assert.equal(result.predicted.passed,4);
  assert.equal(result.baseline[0].reason,'loop');
  assert.equal(candidateLabel([]),'Unreadable');
  assert.equal(candidateLabel(readings.D),'Left or Right');
});
test('unknowns remain unknown including node IDs shared with object methods',()=>{
  let venue=pier(0);
  delete venue.readings;
  venue.plan.nodes[0].id='constructor';
  venue.plan.starts.slice(0,2).forEach(s=>s.node='constructor');
  const {plan,readings}=parse(venue);
  assert.deepEqual(readings.constructor,[]);
  assert.equal(audit(plan,readings).routes[0].reason,'unresolved');
  assert.match(asText(audit(plan,readings).routes[0],plan),/No direction/);
});
test('a document must be small, describe a venue, and contain a nontrivial walk',()=>{
  assert.throws(()=>unpack(' '.repeat(fileLimit+1)),/256 KB/);
  assert.throws(()=>unpack('['),/JSON/);
  for(const mutate of [
    x=>x.version=2,x=>x.target=' '.repeat(2),x=>x.title='x'.repeat(81),
    x=>x.plan.starts[0].node=x.plan.goal,x=>x.plan.starts[0].label='\u0000',
    x=>x.readings.D=['down'],x=>x.plan.nodes[1].edges.straight.to='Lost',
    x=>x.plan.nodes[0].label=undefined,x=>x.plan.nodes[2].id='???',
    x=>x.plan.starts=[],x=>x.plan.nodes[2].edges.right.stairs=0,
  ]){const x=pier(1);mutate(x);assert.throws(()=>parse(x));}
});
test('a different physical destination cannot pass under the requested sign target',()=>{
  const venue=pier();
  venue.plan.nodes.find(node=>node.id===venue.plan.goal).label='Catering storage';
  assert.throws(()=>parse(venue),/Destination mismatch/);
  venue.plan.nodes.find(node=>node.id===venue.plan.goal).label='  MAIN   HALL  ';
  assert.equal(parse(venue).target,'Main Hall');
});
test('the imported schematic treats venue labels as text and uses the actual witness',()=>{
  const v=pier(0);
  v.plan.nodes[3].label='D & "E" <hall>';
  const {plan,readings}=parse(v);
  const a=audit(plan,readings);
  assert.deepEqual(a.routes[0].path,['A','B','C','D','E','B']);
  const map=atlas(plan,false,a.routes[0],'D');
  assert.match(map,/D &amp; &quot;E&quot; &lt;hall&gt;/);
  assert.doesNotMatch(map,/<hall>/);
  assert.match(map,/id="walkPath"/);
});
