import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldPlans,CARDS} from '../src/tabletop.js';
import {atlas} from '../src/atlas.js';
import {unpack} from '../src/field.js';
import {audit,solve} from '../src/graph.js';
import {rechecks} from '../src/recheck.js';

test('all three original tabletop plans survive the real canonical importer',()=>{
 const plans=fieldPlans();assert.equal(plans.length,3);
 for(const row of plans){assert.deepEqual(unpack(JSON.stringify(row.survey)),row.survey);assert.equal(row.survey.plan.starts.length,4);assert.equal(audit(row.survey.plan,row.survey.readings).summary.passed,row.expectedPassed);}
});
test('the ambiguous first reading keeps a concrete loop despite a successful branch',()=>{
 const {survey}=fieldPlans()[0];const before=audit(survey.plan,survey.readings);
 assert.equal(before.summary.passed,0);assert.deepEqual(before.routes[0].path,['A','B','C','A']);
 const recheck=rechecks(survey.plan,survey.readings);assert.equal(recheck.length,1);assert.equal(recheck[0].node,'B');assert.equal(recheck[0].swing,4);assert.deepEqual(recheck[0].alternatives.map(row=>[row.arrow,row.passed]),[['right',4],['back',0]]);
});
test('the independently confirmed printed down arrow remains a failure after calculating the correction',()=>{
 const {survey}=fieldPlans()[0];survey.readings.B=['back'];const snapshot=JSON.stringify(survey);
 assert.equal(audit(survey.plan,survey.readings).summary.passed,0);
 const result=solve(survey.plan,survey.readings);assert.equal(result.minimumChanges,1);assert.deepEqual(result.changes,[{node:'B',arrow:'right'}]);assert.equal(result.after.summary.passed,4);assert.equal(JSON.stringify(survey),snapshot);assert.deepEqual(rechecks(survey.plan,survey.readings),[]);
});
test('the stair observation passes both standard starts and blocks both step-free starts',()=>{
 const {survey}=fieldPlans()[1];const result=audit(survey.plan,survey.readings);
 assert.equal(result.summary.passed,2);assert.deepEqual(result.routes.map(row=>[row.stepFree,row.reason]),[[false,'goal'],[true,'blocked-stairs'],[false,'goal'],[true,'blocked-stairs']]);
 assert.deepEqual(solve(survey.plan,survey.readings).changes,[{node:'B',arrow:'right'}]);
});
test('a confirmed right card serves all four starts without further correction',()=>{
 const {survey}=fieldPlans()[2];const result=solve(survey.plan,survey.readings);
 assert.equal(result.minimumChanges,0);assert.deepEqual(result.changes,[]);assert.equal(result.after.summary.passed,4);assert.equal(result.after.summary.totalMeters,120);
});
test('printed cards correspond to the readings promised for each round',()=>{
 assert.equal(CARDS.length,5);assert.equal(new Set(CARDS.map(card=>card.file)).size,5);
 assert.deepEqual(CARDS.filter(card=>card.id==='B').map(card=>card.arrow),['back','straight','right']);
 const plans=fieldPlans();for(const {survey} of plans){assert.deepEqual(survey.readings.A,[CARDS.find(card=>card.id==='A').arrow]);assert.deepEqual(survey.readings.C,[CARDS.find(card=>card.id==='C').arrow]);}
});
test('building fixture data returns isolated objects for each round and each invocation',()=>{
 const first=fieldPlans(),second=fieldPlans();first[0].survey.plan.nodes[0].label='Locally changed';first[0].survey.readings.B.push('left');assert.equal(first[1].survey.plan.nodes[0].label,'West entry');assert.deepEqual(second[0].survey.readings.B,['back','right']);assert.equal(second[0].survey.plan.nodes[0].label,'West entry');
});

test('Studio board uses distinct traces to the same destination and places the stop before the stair flight',()=>{
  const {survey}=fieldPlans()[1];
  const {plan,readings}=survey;
  const [standard,stepFree]=audit(plan,readings).routes;
  const level=audit(plan,{...readings,B:['right']}).routes[0];
  const svg=r=>atlas(plan,false,r,'B');
  const path=r=>svg(r).match(/id="walkPath"[^>]+d="([^"]+)"/)[1];
  assert.match(svg(standard),/id="studioBoard"/);
  assert.notEqual(path(standard),path(level));
  assert.match(path(standard),/402 94L759 94L759 243/);
  assert.match(path(level),/402 243L759 243/);
  assert.match(svg(stepFree),/id="stairStop"/);
  assert.doesNotMatch(path(stepFree),/759 243/);
  assert.doesNotMatch(svg(level),/id="stairStop"/);
});
test('editing the physical plan switches to a generic schematic with distinct stair and level paths',()=>{
  const {survey}=fieldPlans()[2];
  const {plan,readings}=survey;
  plan.nodes[1].edges.right.meters+=1;
  const draw=B=>atlas(plan,false,audit(plan,{...readings,B}).routes[0],'B');
  assert.doesNotMatch(draw(['right']),/id="studioBoard"/);
  assert.match(draw(['right']),/stroke-dasharray="5 6"/);
  const path=B=>draw([B]).match(/id="walkPath"[^>]+d="([^"]+)"/)[1];
  assert.notEqual(path('straight'),path('right'));
});
