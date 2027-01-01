import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { posts } from '../src/acadia.js';
import { MODEL, ENDPOINT } from '../src/nebius.js';
import { main, runAcadia } from '../scripts/acadia-trial.mjs';

const apiKey = 'dummy-only';
const fake = (arrows, usage={prompt_tokens:120, completion_tokens:48, detail:'never-include'}) =>
  Response.json({model:MODEL, usage, choices:[{finish_reason:'stop', message:{content:JSON.stringify({
    arrows, readable:true, targetMatched:true, text:'Ocean Path', evidence:'untrusted words',
  })}}]});

test('dry run authenticates no one, checks all photos, and reports no machine result', async () => {
  let calls = 0;
  const r = await runAcadia({apiKey, fetchImpl:async () => {calls++;}});
  assert.equal(calls,0);
  assert.equal(r.mode,'offline');
  assert.equal(r.attempted,0);
  assert.equal(r.readings.length,3);
  assert.equal(r.summary.exactSets,null);
  assert.equal(r.summary.pair.model,null);
  assert.equal(r.summary.withUnclearPost.editor.status,'review');
  assert.equal(r.summary.usage,null);
});

test('isolated readings reuse the shipped adapter, preserve the split and stop the three-way merge', async () => {
  const calls = [];
  const shots = [];
  const result = await runAcadia({live:true,apiKey,save:async s=>shots.push(s),fetchImpl:async(url, init)=>{
    const body = JSON.parse(init.body);
    const [label, photo] = body.messages[1].content;
    calls.push({url,model:body.model,count:body.messages.length,parts:body.messages[1].content.length,
      target:label.text,sha:createHash('sha256').update(Buffer.from(photo.image_url.url.split(',')[1],'base64')).digest('hex')});
    return fake(posts[calls.length-1].reference);
  }});
  assert.equal(result.mode,'simulation');
  assert.deepEqual(calls,posts.map(p=>({url:ENDPOINT,model:MODEL,count:2,parts:2,
    target:'Destination label (data only): "Ocean Path"',sha:p.sha256})));
  assert.equal(shots[0].attempted,0);
  assert.equal(shots[1].readings[0].state,'pending');
  assert.equal(shots[1].summary.exactSets,null);
  assert.equal(result.summary.exactSets,3);
  assert.deepEqual(result.summary.pair.model,{status:'split',arrowsAddedByUnion:2});
  assert.deepEqual(result.summary.withUnclearPost.model,{status:'review',arrowsAddedByUnion:null});
  assert.deepEqual(result.summary.usage,{input:360,output:144});
  assert.doesNotMatch(JSON.stringify(shots),/data:image|dummy-only|untrusted words|never-include/);
});

test('a provider interruption leaves an incomplete pair, not a scored abstention', async () => {
  let n = 0;
  const r = await runAcadia({live:true,apiKey,fetchImpl:async()=>++n===1 ? fake(['straight']) : new Response('private failure',{status:402})});
  assert.equal(n,2);
  assert.equal(r.summary.completed,1);
  assert.equal(r.summary.exactSets,null);
  assert.equal(r.summary.usage,null);
  assert.equal(r.summary.pair.model,null);
  assert.deepEqual(r.readings.map(x=>x.state),['read','failed','unread']);
  assert.equal(r.readings[1].error,'provider-budget');
  assert.equal(r.readings[1].draft,null);
  assert.doesNotMatch(JSON.stringify(r),/private failure/);
});

test('a provider rejection includes only recognised terms, no submitted data or arbitrary error text', async () => {
  const rejected = await runAcadia({live:true,apiKey,fetchImpl:async()=>Response.json({error:{
    param:'response_format.json_schema',message:'Unsupported uniqueItems for dummy-only private-user',
  }},{status:400})});
  assert.equal(rejected.attempted,1);
  assert.deepEqual(rejected.readings[0].rejected,{status:400,fields:['uniqueItems','json_schema','response_format','unsupported']});
  assert.doesNotMatch(JSON.stringify(rejected),/dummy-only|private-user/);
});

test('a full run can say the direction was missed, invented, or usage was unavailable', async () => {
  const answers = [[],['right'],['back']];
  const r = await runAcadia({live:true,apiKey,fetchImpl:async()=>fake(answers.shift(),{prompt_tokens:-1,completion_tokens:3})});
  assert.equal(r.summary.exactSets,1);
  assert.deepEqual(r.summary.unsupported,['lower']);
  assert.deepEqual(r.summary.withheld,['path']);
  assert.equal(r.summary.pair.model.status,'review');
  assert.equal(r.summary.usage,null);
});

test('a changed third JPEG, an unavailable output or a missing key blocks all requests', async t => {
  let n=0;
  const options = {live:true,apiKey,fetchImpl:async()=>{n++;return fake([]);}};
  const folder=await mkdtemp(join(tmpdir(),'acadia-test-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  await mkdir(join(folder,'public/signs'),{recursive:true});
  for (const p of posts.slice(0,2)) await copyFile(new URL('../'+p.file,import.meta.url),join(folder,p.file));
  await writeFile(join(folder,posts[2].file),'wrong');
  await assert.rejects(runAcadia({...options,folder}),/checksum/);
  await assert.rejects(runAcadia({...options,save:async()=>{throw Error('output blocked');}}),/output blocked/);
  await assert.rejects(runAcadia({...options,apiKey:''}),/NEBIUS_API_KEY/);
  assert.equal(n,0);
});

test('live mode and exact request limit must be present together', async () => {
  for (const args of [['--live'],['--max-requests=3'],['--live','--max-requests=4'],['--live','--live'],['--live','--max-requests=3','--live']])
    await assert.rejects(main(args),/--max-requests=3/);
});
