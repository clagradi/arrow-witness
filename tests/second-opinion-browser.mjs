import {chromium,webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {once,EventEmitter} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createAppServer} from '../server.js';
import {MODEL,ENDPOINT} from '../src/nebius.js';

// No live provider, credentials, user browser, or external browser requests.
const out=process.env.AW_SECOND_OPINION_OUT??'test-results/second-opinion';
await mkdir(out,{recursive:true});
const results=[],errors=[];
const listen=async server=>{server.listen(0,'127.0.0.1');await once(server,'listening');return 'http://127.0.0.1:'+server.address().port+'/'};
const close=server=>new Promise(resolve=>server.close(resolve));
const submitted=events=>once(events,'request',{signal:AbortSignal.timeout(7000)});
const response=arrows=>Response.json({model:MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify({arrows,text:'Longmire PRIVATE_TRANSCRIPTION',evidence:'PRIVATE_VISUAL_EVIDENCE',readable:arrows.length>0,targetMatched:true})}}]});
async function download(page,id){const event=page.waitForEvent('download');await page.locator(id).click();return JSON.parse(await readFile(await(await event).path(),'utf8'))}
async function lock(page){
  await page.locator('#lock-reading').waitFor();
  assert.equal(await page.locator('#compare-nebius').count(),0,'no model cue before locking');
  assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).visibility),'hidden');
  await page.locator('[data-dir=left]').click();await page.locator('[data-dir=right]').click();
  await page.locator('#lock-reading').click();
  assert.match(await page.locator('#panel').innerText(),/0\/2/);
}
function checkHistory(report,arrows=['left']){
  const history=report.session.history.at(-1);
  assert.equal(history.method,'second-reader-model');
  assert.deepEqual(history.withoutHints,['left','right']);
  assert.deepEqual(history.beforeRequest,['left','right']);
  assert.deepEqual(history.to,['left','right']);
  assert.deepEqual(history.draft,{arrows,reviewed:true,corrected:true});
  assert.equal(history.unverified,true);
  assert.deepEqual(Object.keys(history).sort(),['beforeRequest','draft','from','method','node','source','to','unverified','withoutHints'].sort());
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_TRANSCRIPTION|PRIVATE_VISUAL_EVIDENCE|data:image/);
}
for(const type of [chromium,webkit]){
  if(type===webkit&&!existsSync(type.executablePath())){results.push({browser:'webkit',skipped:'Executable not installed'});continue}
  let mode='left',release=null;
  const calls=[],posts=[],contexts=[],providerEvents=new EventEmitter();
  const fake=async(url,options)=>{
    assert.equal(url,ENDPOINT);
    const body=JSON.parse(options.body);calls.push(body);providerEvents.emit('request');
    assert.equal(body.model,MODEL);
    const content=body.messages.find(message=>message.role==='user').content;
    assert.deepEqual(content.map(part=>part.type),['text','image_url']);
    assert.equal(content[0].text,'Destination label (data only): "Longmire"');
    assert.match(content[1].image_url.url,/^data:image\/jpeg;base64,/);
    if(mode==='error')return Response.json({error:'test budget unavailable'},{status:402});
    if(mode==='pending')return new Promise(resolve=>{release=()=>resolve(response(['left']))});
    return response(mode==='none'?[]:['left']);
  };
  const manual=createAppServer({apiKey:''}),backed=createAppServer({apiKey:'local-test-placeholder',fetchImpl:fake});
  const manualBase=await listen(manual),base=await listen(backed);
  let browser;
  try{
    browser=await type.launch({headless:true});
    async function fresh(width,url=base,hash='#second-look'){
      const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});contexts.push(context);
      await context.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
      const page=await context.newPage();page.setDefaultTimeout(5000);
      page.on('pageerror',error=>errors.push({browser:type.name(),message:error.message}));
      page.on('request',request=>{if(request.method()==='POST')posts.push({url:request.url(),body:request.postDataJSON()})});
      await page.goto(url+hash);await page.locator('#action').waitFor({state:'attached'});
      await page.waitForFunction(expected=>document.querySelector('#mode-copy')?.textContent===expected,url===base?'Nebius configured':'Manual reading');
      return page;
    }
    const noKey=await fresh(320,manualBase);await lock(noKey);
    assert.equal(await noKey.locator('#compare-nebius').count(),0,'no button without configured key, including after lock');
    await noKey.locator('#save-independent').click();await noKey.locator('#dialog').waitFor({state:'hidden'});
    assert.equal(await noKey.locator('#compare-nebius').count(),0);assert.equal(calls.length,0);assert.equal(posts.length,0);
    await noKey.context().close();

    let packet;
    for(const width of [320,1440]){
      mode='pending';const page=await fresh(width);const before=calls.length;
      await lock(page);await page.locator('#compare-nebius').waitFor();
      assert.equal(calls.length,before,'locking never sends automatically');
      assert.equal(posts.length,before,'only explicit comparison may POST');
      assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'dialog fits '+width);
      const requested=submitted(providerEvents);await page.locator('#compare-nebius').click();await requested;
      await page.waitForFunction(()=>document.querySelector('#compare-nebius')?.disabled);
      assert.equal(await page.locator('#retain-independent').isDisabled(),true);
      assert.equal(await page.locator('#save-independent').isDisabled(),true);
      // Dispatching a blocked control must not record a pending reading either.
      await page.locator('#save-independent').evaluate(button=>button.click());
      assert.equal(await page.locator('#dialog').isVisible(),true);
      assert.equal(calls.length,before+1);
      const received=page.waitForResponse(r=>r.url()===base+'api/read');release();await received;
      await page.locator('#save-independent:enabled').waitFor();
      assert.match(await page.locator('#opinion-result').innerText(),new RegExp(MODEL.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
      assert.match(await page.locator('#opinion-result').innerText(),/2\/2/);
      assert.match(await page.locator('#opinion-result .training-finding').innerText(),/Missed the upper board/);
      assert.match(await page.locator('.review-reference .training-finding').innerText(),/Both boards/);
      const scores = page.locator('#hall-proof .hall-readings strong');
      assert.deepEqual(await scores.allTextContents(),['0/2 pass','2/2 pass']);
      await page.locator('[data-hall=level]').click();
      assert.deepEqual(await scores.allTextContents(),['2/2 pass','2/2 pass']);
      await page.locator('[data-hall=stairs]').click();
      assert.deepEqual(await scores.allTextContents(),['1/2 pass','2/2 pass']);
      await page.locator('#compare-all-halls').click();
      assert.match(await page.locator('#hall-change-list').innerText(),/Nebius · 3\/6 results changed/);
      assert.match(await page.locator('#hall-change-list').innerText(),/False passes: Loop · standard, Loop · step-free, Stairs · step-free/);
      assert.equal(calls.length,before+1,'changing a passage does not ask the model again');
      assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'result fits '+width);
      assert.match(await page.locator('#panel').innerText(),/0\/2/);
      assert.ok(await page.locator('#compare-nebius').count()===0||await page.locator('#compare-nebius').isDisabled(),'successful comparison cannot send twice');
      if(await page.locator('#compare-nebius').count())await page.locator('#compare-nebius').evaluate(button=>button.click());
      assert.equal(calls.length,before+1);
      if(type===chromium&&width===320){
        const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        assert.deepEqual(scan.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
      }
      await page.locator('#opinion-result').scrollIntoViewIfNeeded();
      await page.locator('#dialog').screenshot({path:out+'/'+type.name()+'-'+width+'.png'});
      await page.locator('#save-independent').click();await page.locator('#dialog').waitFor({state:'hidden'});
      await page.locator('#receipt').click();const report=await download(page,'#export-json');checkHistory(report);
      assert.equal(calls.length,before+1);packet=await download(page,'#export-photos');
      assert.equal(packet.photos.length,1);checkHistory(packet.report);
      await page.context().close();
      results.push({browser:type.name(),width,case:'locked reading retained against model; compact report and photo package'});
    }
    // Reopening retains the unverified compact model claim and matching photo link.
    const reopen=await fresh(320,manualBase,'');await reopen.locator('#plan').click();
    await reopen.setInputFiles('#report-file',{name:'model-review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});
    await reopen.locator('#lock-reading').waitFor();await reopen.locator('[data-dir=left]').click();await reopen.locator('#lock-reading').click();
    await reopen.locator('#retain-independent').click();await reopen.locator('#dialog').waitFor({state:'hidden'});
    await reopen.locator('#receipt').click();const reopened=await download(reopen,'#export-json');
    assert.deepEqual(reopened.session.history.at(-2),packet.report.session.history.at(-1));await reopen.context().close();

    mode='error';const failure=await fresh(320);await lock(failure);const beforeError=calls.length;
    const failed=failure.waitForResponse(r=>r.url()===base+'api/read');await failure.locator('#compare-nebius').click();assert.equal((await failed).status(),503);
    await failure.locator('#save-independent:enabled').waitFor();
    assert.match(await failure.locator('#opinion-result').innerText(),/credit|budget|unavailable/i);
    await failure.waitForTimeout(150);assert.equal(calls.length,beforeError+1,'no automatic retry after provider error');
    await failure.locator('#save-independent').click();await failure.locator('#dialog').waitFor({state:'hidden'});
    await failure.locator('#receipt').click();const failedReport=await download(failure,'#export-json');
    assert.equal(failedReport.session.history.at(-1).method,'second-reader');assert.equal(failedReport.session.history.at(-1).draft,undefined);
    assert.deepEqual(failedReport.session.history.at(-1).to,['left','right']);await failure.context().close();

    mode='none';const abstention=await fresh(1440);await lock(abstention);const beforeNone=calls.length;
    await abstention.locator('#compare-nebius').click();await abstention.locator('#save-independent:enabled').waitFor();
    assert.match(await abstention.locator('#opinion-result').innerText(),/unreadable|no clear arrow|no arrows/i);
    assert.match(await abstention.locator('.hall-readings li').last().innerText(),/Nebius · Unreadable/);
    await abstention.locator('#save-independent').click();await abstention.locator('#dialog').waitFor({state:'hidden'});
    await abstention.locator('#receipt').click();checkHistory(await download(abstention,'#export-json'),[]);
    assert.equal(calls.length,beforeNone+1);await abstention.context().close();

    mode='pending';const cancelled=await fresh(320,base,'');const baseline=await download(cancelled,'#receipt');
    await cancelled.goto('about:blank');await cancelled.goto(base+'#second-look');await lock(cancelled);const beforeClose=calls.length;
    const started=submitted(providerEvents);await cancelled.locator('#compare-nebius').click();await started;
    await cancelled.locator('#close').click();await cancelled.locator('#dialog').waitFor({state:'hidden'});release();
    await cancelled.waitForTimeout(150);
    assert.deepEqual(await download(cancelled,'#receipt'),baseline,'closing pending comparison leaves active session unchanged');
    assert.equal(calls.length,beforeClose+1,'closing does not retry');
    assert.equal(await cancelled.locator('#opinion-result').count(),0);
    assert.equal(calls.length,5,'two success widths, error, abstention and cancellation');
    assert.equal(posts.length,calls.length);
    for(const {url,body} of posts){assert.equal(url,base+'api/read');assert.deepEqual(Object.keys(body).sort(),['image','target']);assert.equal(body.target,'Longmire')}
    results.push({browser:type.name(),case:'missing key, package reopening, 402 error, abstention, close pending, no automatic retry',requests:calls.length});
  }finally{
    release?.();for(const context of contexts)await context.close();await browser?.close();await close(manual);await close(backed);
  }
}
assert.deepEqual(errors,[]);
await writeFile(out+'/results.json',JSON.stringify({results,errors},null,2));
console.log('Second opinion browser: '+JSON.stringify(results));
