import test from 'node:test';
import assert from 'node:assert/strict';
import {exerciseReport, photoFinding, sample} from '../src/field-envelope.js';
import {readReport} from '../src/handoff.js';
import {audit} from '../src/graph.js';

// Ground the copy in the same graph as the training UI. A matching arrival
// score by itself does not mean the observer read both boards.
const {survey}=readReport(JSON.stringify(exerciseReport()));
function check(arrows){
  const report=audit(survey.plan,{...survey.readings,A:arrows});
  return report.routes.map(route=>route.reason);
}

test('the reference keeps two possible ways through the hall, including the loop',()=>{
  assert.deepEqual([...sample.expected].sort(),['left','right']);
  assert.deepEqual(check(sample.expected),['loop','loop']);
  assert.match(photoFinding(['right','left']),/Both boards/);
});

test('a missed right arrow hides the loop while a missed left arrow hides the exit',()=>{
  assert.deepEqual(check(['left']),['goal','goal']);
  assert.match(photoFinding(['left']),/Missed the upper board/);
  assert.deepEqual(check(['right']),check(sample.expected));
  assert.match(photoFinding(['right']),/Missed the lower board/);
});

test('an abstention makes the walk unresolved, and unrelated arrows do not match the key',()=>{
  assert.deepEqual(check([]),['unresolved','unresolved']);
  assert.match(photoFinding([]),/unresolved/);
  for(const arrow of ['straight','back']){
    assert.deepEqual(check([arrow]),['missing-path','missing-path']);
    assert.match(photoFinding([...sample.expected,arrow]),/extra direction/);
  }
});
