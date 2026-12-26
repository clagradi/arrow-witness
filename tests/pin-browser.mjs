import {chromium,webkit} from 'playwright';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';
import {posts,referenceSheet} from '../src/acadia.js';
import {createAppServer} from '../server.js';
import {MODEL,ENDPOINT} from '../src/nebius.js';

// Real browser to loopback server. Only the server's outbound transport is a fixture.
async function listen(app) {
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  return 'http://127.0.0.1:'+app.address().port+'/';
}
async function download(page,id) {
  const started=page.waitForEvent('download');
  await page.locator('#'+id).click();
  return JSON.parse(await readFile(await (await started).path(),'utf8'));
}
const response=arrows=>Response.json({model:MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify({
  text:'Ocean Path. PRIVATE_TRANSCRIPT',evidence:'PRIVATE_OBSERVATION',readable:!!arrows.length,targetMatched:true,arrows,
})}}]});
const hash=b=>createHash('sha256').update(b).digest('hex');
const close=server=>new Promise(resolve=>server.close(resolve));

for(const [engine,width] of [[chromium,1280],[webkit,320]]) {
  const calls=[],writes=[],errors=[];
  const started=Promise.withResolvers(), cancelled=Promise.withResolvers();
  async function fake(url,options) {
    const data=JSON.parse(options.body);
    const [label,jpeg]=data.messages[1].content;
    const bytes=Buffer.from(jpeg.image_url.url.split(',')[1],'base64');
    calls.push({url,model:data.model,store:data.store,n:data.messages[1].content.length,label,digest:hash(bytes)});
    if(calls.length===1)return response(['straight']);
    if(calls.length===2)return response(['right']);
    if(calls.length===3)return new Response('unavailable',{status:429});
    if(calls.length===4)return response([]);
    if(calls.length===5){
      started.resolve();
      if(!options.signal.aborted)await once(options.signal,'abort');
      cancelled.resolve();
      return response(['left']);
    }
    throw Error('Unexpected request');
  }
  const offline=createAppServer({apiKey:'',rootDir:resolve('dist')});
  const connected=createAppServer({apiKey:'fake-test-key',fetchImpl:fake});
  const base=await listen(connected), local=await listen(offline);
  let browser;
  try {
    browser=await engine.launch();
    const ctx=await browser.newContext({viewport:{width,height:800},acceptDownloads:true});
    const page=await ctx.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>errors.push(String(e)));
    await page.route('**/*',route=>{
      const req=route.request();
      if(![base,local].some(root=>req.url().startsWith(root))){
        errors.push('Unexpected request '+req.url().slice(0,100));
        return route.abort();
      }
      if(req.method()!=='GET'){
        const data=req.postDataJSON();
        writes.push({url:req.url(),method:req.method(),keys:Object.keys(data).sort(),target:data.target});
      }
      return route.continue();
    });
    const l=sel=>page.locator(sel);
    const click=sel=>l(sel).click();
    const read=sel=>l(sel).innerText();
    const waitFor=async(selector,part)=>page.waitForFunction(([selector,part])=>document.querySelector(selector)?.textContent.includes(part),[selector,part]);
    const assertFrame=async()=>{
      const checks=await page.locator('#pair .focus-mark').evaluateAll(nodes=>nodes.map(node=>{
        const area=node.ownerSVGElement.getBoundingClientRect(), r=node.getBoundingClientRect();
        return r.left>=area.left && r.right<=area.right && r.top>=area.top && r.bottom<=area.bottom && r.height>=25;
      }));
      assert.deepEqual(checks,[true,true],'the complete carvings stay in view');
    };
    async function lock(a='straight',b='right') {
      assert(await l('#lock').isDisabled());
      assert(await l('#connected').isHidden());
      await click('article:first-child [data-dir='+a+']');
      assert(await l('#lock').isDisabled());
      await click('article:nth-child(2) [data-dir='+b+']');
      await click('#lock');
      assert(await l('#reveal').isVisible());
      await assertFrame();
    }
    await page.goto(local+'pin.html');
    await assertFrame();
    await click('article:first-child [data-mode=full]');
    await click('article:nth-child(2) [data-mode=zoom]');
    await lock('unsure','left');
    assert.match(await read('#outcome'),/1 reading left open/);
    assert(await l('#connected').isHidden());
    const report=await download(page,'save');
    assert.equal(report.yours.status,'review');
    assert.equal(report.model.status,null);
    assert.deepEqual(report.model.readings,[null,null]);
    await click('[data-policy=first]');
    assert.equal(await read('#effect'),'1 added · 1 lost');
    await click('[data-policy=separate]');
    assert.equal(await read('#effect'),'0 added · 0 lost');
    await click('#third summary');
    const sheet=await download(page,'sample');
    assert.deepEqual(sheet,referenceSheet(true));
    await click('#survey summary');
    await click('#audit');
    assert.match(await read('#totals'),/2 unsupported/);
    assert.match(await read('#face-detail'),/Terrace entrance/);
    assert(await l('#open-face').isHidden());
    await l('#reading input[value=left]').check();
    await click('#apply-reading');
    assert.match(await read('#totals'),/4 unsupported/);
    await click('#undo-reading');
    assert.match(await read('#totals'),/2 unsupported/);
    const label='Panel <south> & exit';
    sheet.observations[0].label=label;
    const file=content=>l('#sheet-file').setInputFiles({name:'survey.json',mimeType:'application/json',buffer:Buffer.from(content)});
    await file(JSON.stringify(sheet));
    await waitFor('#clusters',label);
    assert.match(await read('#clusters'),/Needs another look/);
    assert((await read('#clusters')).includes(label));
    assert.equal(await l('#clusters south').count(),0);
    const saved=await download(page,'save-sheet');
    assert.equal(saved.summary.review,1);
    assert.equal(saved.groups[0].added,null);
    // Hand a saved report to the next reader, including deliberately stale outcomes.
    const stale=structuredClone(saved);
    stale.groups[0].status='same';
    stale.groups[0].added=500;
    stale.summary.review=0;
    stale.summary.added=500;
    await file(JSON.stringify(stale));
    await waitFor('#provenance','Reopened an audit');
    assert.match(await read('#totals'),/1 awaiting a reading/);
    assert.doesNotMatch(await read('#totals'),/500/);
    assert.deepEqual(await download(page,'save-sheet'),saved);
    assert.deepEqual(await download(page,'save-records'),JSON.parse(await l('#sheet').inputValue()));
    assert.equal(await l('#clusters south').count(),0);
    // A clean visit with synthetic data keeps the original sign unresolved.
    await page.goto(local+'pin.html');
    await click('#survey summary');
    const practice={version:1,observations:['gate','north','south'].map((id,i)=>({
      id, label:i===1?label:'Stage '+i, lat:0,lon:0,target:'Stage',arrows:i?[]:['straight'],
    }))};
    await l('#sheet').fill(JSON.stringify(practice));
    await click('#audit');
    assert.equal(await l('#open-face option').count(),2);
    const mark=d=>l('#reading input[value="'+d+'"]').check();
    await mark('back');
    await l('#open-face').selectOption('south');
    assert(await l('#apply-reading').isDisabled());
    await mark('right');await mark('left');
    await click('#apply-reading');
    assert.match(await read('#visit-note'),/south · Left \+ Right/);
    assert.equal(await l('#open-face').inputValue(),'north');
    assert.equal((await download(page,'save-sheet')).groups[0].added,null);
    await mark('straight');await click('#apply-reading');
    assert(await l('#return-visit').isHidden());
    const changed=await download(page,'save-records');
    assert.deepEqual(changed.observations.map(r=>r.arrows),[['straight'],['straight'],['left','right']]);
    assert.deepEqual(changed.observations.map(r=>r.id),['gate','north','south']);
    const checked=await download(page,'save-sheet');
    assert.equal(checked.summary.added,5);
    assert.equal(checked.summary.review,0);
    await click('#undo-reading');await click('#undo-reading');
    assert.deepEqual(JSON.parse(await l('#sheet').inputValue()),practice);
    assert(await l('#last-visit').isHidden());
    await l('#sheet').fill(JSON.stringify(checked));
    await click('#audit');
    assert.deepEqual(JSON.parse(await l('#sheet').inputValue()),changed);
    assert.match(await read('#totals'),/5 unsupported/);
    const broken=structuredClone(checked);
    broken.groups[0].observations[1].id='south';
    await file(JSON.stringify(broken));
    await waitFor('#problem','duplicate id');
    assert.deepEqual(await download(page,'save-sheet'),checked);
    await l('#sheet').fill('[');
    assert(await l('#checked').isHidden());
    await click('#audit');
    assert.match(await read('#problem'),/valid JSON/);
    await file(' '.repeat(262145));
    await waitFor('#problem','256 KiB');
    assert.equal(await l('#sheet').inputValue(),'[');
    await file(JSON.stringify(referenceSheet()));
    await waitFor('#totals','2 unsupported');
    assert.equal(writes.length,0);
    assert.equal(calls.length,0);
    await page.goto(base+'pin.html');
    await lock();
    await l('#ask-0').waitFor();
    assert.equal(calls.length,0);
    const issues=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations;
    assert.deepEqual(issues.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
    await l('#ask-0').evaluate(b=>{b.click();b.click()});
    await waitFor('#reply-0','Ahead');
    assert(await l('#ask-0').isDisabled());
    await click('#ask-1');
    await waitFor('#model-effect','Both drafts match');
    const completed=await download(page,'save');
    assert.equal(completed.model.status,'split');
    assert.deepEqual(completed.model.readings.map(r=>r.arrows),[['straight'],['right']]);
    assert.doesNotMatch(JSON.stringify(completed),/PRIVATE_|data:image/);
    await click('[data-policy=first]');await click('[data-policy=union]');
    assert.equal(calls.length,2);
    await click('#restart');await lock('left','left');
    await click('#ask-1');
    await waitFor('#reply-1','No automatic retry');
    assert.equal(calls.length,3);
    await click('#ask-1');await waitFor('#reply-1','Open');
    assert.deepEqual((await download(page,'save')).model.readings[1].arrows,[]);
    await click('#ask-0');
    await started.promise;
    await click('#restart');
    await Promise.race([cancelled.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('reader was not cancelled')),5000).unref())]);
    await lock('unsure','unsure');
    assert.equal(await read('#reply-0'),'');
    assert.deepEqual((await download(page,'save')).model.readings,[null,null]);
    // A changed file is never supplied to an external transport.
    await page.route(base+posts[0].file,route=>route.fulfill({status:200,body:'changed',contentType:'image/jpeg'}));
    await click('#ask-0');
    await waitFor('#reply-0','Nothing was sent');
    assert.equal(calls.length,5);
    assert.equal(writes.length,5);
    for(const [i,index] of [0,1,1,1,0].entries()) {
      assert.deepEqual(writes[i],{url:base+'api/read',method:'POST',keys:['image','target'],target:'Ocean Path'});
      assert.deepEqual(calls[i],{url:ENDPOINT,model:MODEL,store:false,n:2,
        label:{type:'text',text:'Destination label (data only): "Ocean Path"'},digest:posts[index].sha256});
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': Acadia pair, import, survey, exports, 5 simulated reads, cancellation and hash check passed');
  } finally {
    await browser?.close();
    await close(offline); await close(connected);
  }
}
