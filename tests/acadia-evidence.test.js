import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectEvidence, evidenceFile, inputFile, checkInput, reviewPair } from '../src/acadia-evidence.js';
import { posts } from '../src/acadia.js';
import { MODEL, PROVIDER } from '../src/nebius.js';
import { runAcadia, main } from '../scripts/acadia-trial.mjs';
import { createHash } from 'node:crypto';

const bytes=path=>readFile(new URL('../'+path,import.meta.url));
const raw=await bytes(evidenceFile);
const {data,stats}=await inspectEvidence(raw);

test('the six recorded inputs match the submitted medium photos or the fixed Post rectangles',async()=>{
  assert.equal(data.model,MODEL);
  assert.equal(data.provider,PROVIDER);
  assert.deepEqual(stats,[
    {input:5481,output:204,matches:1,directions:0},
    {input:3198,output:221,matches:2,directions:1},
  ]);
  assert.doesNotMatch(raw.toString(),/data:image|authorization|apikey|api_key|bearer|\/Users\/|\/Volumes\//i);
  for (const [i,post] of posts.entries()) for (const run of data.runs) {
    const row=run.readings[i];
    const input=await bytes(inputFile(post,run.view));
    await checkInput(input,row);
    const changed=Buffer.from(input); changed[10]^=1;
    await assert.rejects(checkInput(changed,row),/Input changed/);
  }
  await assert.rejects(inspectEvidence(Buffer.concat([raw,Buffer.from(' ')])),/Unexpected recording/);
});
test('a human reading unlocks a two-post split, but cannot resolve a third missing direction',()=>{
  const before=JSON.stringify(data);
  const a=reviewPair(data);
  assert.equal(a.status,'review');
  assert.equal(a.added,null);
  assert.deepEqual(a.observations.map(p=>p.arrows),[[],['right']]);
  const b=reviewPair(data,{checkA:true});
  assert.equal(b.status,'split');
  assert.equal(b.added,2);
  assert.deepEqual(b.observations.map(p=>p.arrows),[['straight'],['right']]);
  const c=reviewPair(data,{checkA:true,includeC:true});
  assert.equal(c.status,'review');
  assert.equal(c.added,null);
  assert.deepEqual(c.observations.map(p=>p.arrows),[['straight'],['right'],[]]);
  assert.equal(JSON.stringify(data),before);
});
test('the command uses exactly the recorded second inputs without relying on an installed encoder',async()=>{
  const requested=[];
  const report=await runAcadia({live:true,apiKey:'sample',frame:'post',fetchImpl:async(url,init)=>{
    const {messages}=JSON.parse(init.body);
    const jpeg=Buffer.from(messages[1].content[1].image_url.url.split(',')[1],'base64');
    requested.push(createHash('sha256').update(jpeg).digest('hex'));
    assert.equal(messages[1].content[0].text,'Destination label (data only): "Ocean Path"');
    return Response.json({model:MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify({
      arrows:[],evidence:'unreadable',text:'',readable:false,targetMatched:false,
    })}}]});
  }});
  assert.equal(report.mode,'simulation');
  assert.equal(report.frame,'post');
  assert.deepEqual(requested,data.runs[1].readings.map(p=>p.sha256));
  await assert.rejects(runAcadia({frame:'marker'}),/Unknown image frame/);
  await assert.rejects(main(['--post','--post']),/--max-requests=3/);
});
