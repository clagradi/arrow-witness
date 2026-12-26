import { once } from 'node:events';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { createAppServer } from '../server.js';
const published = process.argv.includes('--published');
let server;
let base = 'https://clagradi.github.io/arrow-witness/';
if (!published) {
  server = createAppServer({rootDir:resolve('dist'),apiKey:''});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/';
}
const errors = [], external = [], cases = [], engines = [];
let rejectPhoto = false, pausePhoto;
const choose = (page,index,key) => page.locator('#pair .choices').nth(index).locator('[data-dir="'+key+'"]').click();
const prepared = async (page, first='straight', second='left') => {
  await page.goto(base + 'pin.html');
  await page.locator('#pass-device').waitFor();
  assert(await page.locator('#pass-device').isDisabled());
  await choose(page,0,first);assert(await page.locator('#pass-device').isDisabled());
  await choose(page,1,second);assert(await page.locator('#pass-device').isEnabled());
};
const begin = async page => {
  await page.locator('#pass-device').click();
  await page.locator('#hide-device').click();
  await page.locator('#device-ready').waitFor();
};
const downloaded = async(page,selector) => {
  const [file] = await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  return JSON.parse(await readFile(await file.path(), 'utf8'));
};
async function a11y(page,label) {
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), label+' overflow');
  const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  assert.deepEqual(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[],label);
}
try {
  for(const [engine,width] of [[chromium,1440],[webkit,390],[webkit,320]]) {
    const browser = await engine.launch();engines.push(browser);
    const context = await browser.newContext({viewport:{width,height:width>740?960:844},acceptDownloads:true});
    const page = await context.newPage();page.setDefaultTimeout(published?14000:6000);
    page.on('pageerror',err=>errors.push(err.message));
    const name=engine.name()+'-'+width;
    await context.route('**/*',async route=>{
      const request=route.request(),url=request.url();
      if(!url.startsWith(base) && !url.startsWith('blob:') && !url.startsWith('data:')) {
        external.push(url);return route.abort();
      }
      if(request.method()!=='GET') { errors.push(request.method());return route.abort(); }
      if(url===base+'public/signs/acadia-upper.jpg') {
        if(rejectPhoto && request.resourceType()==='fetch')return route.abort();
        if(pausePhoto && request.resourceType()==='fetch') {
          await pausePhoto.promise;
        }
      }
      return route.continue();
    });
    await prepared(page);
    await page.locator('#pass-device').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'device-title');
    await a11y(page,name+'-confirm');
    await page.locator('#cancel-device').click();
    assert(await page.locator('#device-handoff').isHidden());
    assert.equal(await page.locator('.choice[aria-pressed=true]').count(),2);
    assert(await page.locator('#reveal').isHidden());
    await page.locator('#pass-device').click();await page.keyboard.press('Escape');
    assert(await page.locator('#device-handoff').isHidden());
    assert.equal(await page.locator('.choice[aria-pressed=true]').count(),2);
    await page.locator('#pair .magnify').nth(0).locator('[data-mode="zoom"]').click();
    await begin(page);
    assert.equal(new URL(page.url()).hash,'');
    assert.equal(await page.locator('.choice[aria-pressed=true]').count(),0);
    assert.equal(await page.locator('.zoom[aria-pressed=true][data-mode="detail"]').count(),2);
    assert.equal(await page.locator('.answer').allTextContents().then(xs=>xs.join('')),'');
    assert.equal(await page.locator('#reading-table').textContent(),'');
    assert(await page.locator('#reveal').isHidden());
    assert.equal(await page.evaluate(()=>document.activeElement.id),'device-title');
    assert.equal(await page.evaluate(()=>window.scrollY),0);
    await page.keyboard.press('Escape');assert(await page.locator('#device-ready').isVisible());
    await a11y(page,name+'-ready');
    await page.locator('#begin-device').click();
    assert(await page.locator('#device-handoff').isHidden());
    assert(await page.locator('#pass-device').isHidden());
    assert(await page.locator('#lock').isDisabled());
    assert.equal(await page.locator('.choice[aria-pressed=true]').count(),0);
    assert.equal(await page.locator('#partner-status').textContent(),'Your turn. The first reading stays hidden until you compare.');
    await choose(page,0,'straight');await choose(page,1,'right');
    await page.locator('#lock').click();
    const file=await downloaded(page,'#save-both');
    assert.equal(file.firstSource,'device');
    assert.deepEqual(file.rows.map(r=>r.first),[['straight'],['left']]);
    assert.deepEqual(file.rows.map(r=>r.second),[['straight'],['right']]);
    assert.deepEqual(file.review,['upper']);
    assert.match(await page.locator('#reader-totals').textContent(),/Both add 2/);
    await page.getByRole('button',{name:'Inspect B',exact:true}).click();
    await page.locator('#face-editor').getByRole('button',{name:'Right',exact:true}).click();
    const edited=await downloaded(page,'#save-both');
    assert.deepEqual(edited.rows,file.rows);
    assert.deepEqual(edited.followUp,{rechecks:[{id:'upper',arrows:['right'],agreesWithEditor:true}],stillOpen:[]});
    await a11y(page,name+'-compared');
    await page.locator('#restart').click();
    assert(await page.locator('#pass-device').isVisible());assert(await page.locator('#pass-device').isDisabled());
    assert.equal(await page.locator('#reading-table').textContent(),'');
    await choose(page,0,'unsure');await choose(page,1,'right');
    await begin(page);await page.locator('#begin-device').click();
    await choose(page,0,'straight');await choose(page,1,'unsure');await page.locator('#lock').click();
    const open=await downloaded(page,'#save-both');
    assert.equal(open.firstSource,'device');
    assert.deepEqual(open.rows.map(r=>r.first),[[],['right']]);
    assert.deepEqual(open.rows.map(r=>r.second),[['straight'],[]]);
    assert.equal(open.firstAdded,null);assert.equal(open.secondAdded,null);
    assert.match(await page.locator('#reader-totals').textContent(),/Count on hold/);
    await page.locator('#restart').click();await choose(page,0,'straight');await choose(page,1,'left');
    await begin(page);await page.locator('#finish-device').click();
    assert(await page.locator('#device-handoff').isHidden());assert(await page.locator('#pass-device').isVisible());
    await choose(page,0,'straight');await choose(page,1,'right');await page.locator('#lock').click();
    assert(await page.locator('#crosscheck').isHidden());
    assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
    cases.push({engine:engine.name(),width,checks:'cancel, hidden reset, recheck, export, unsure, discard, keyboard, WCAG 2.1'});
    if(engine===chromium && !published) {
      await prepared(page);rejectPhoto=true;
      await page.locator('#pass-device').click();await page.locator('#hide-device').click();
      await page.locator('#device-error').filter({hasText:'Your choices are unchanged'}).waitFor();
      assert.equal(await page.locator('.choice[aria-pressed=true]').count(),2);
      assert(await page.locator('#hide-device').isEnabled());
      await page.locator('#cancel-device').click();rejectPhoto=false;
      pausePhoto=Promise.withResolvers();
      const seen=page.waitForRequest(r=>r.url()===base+'public/signs/acadia-upper.jpg' && r.resourceType()==='fetch');
      await page.locator('#pass-device').click();await page.locator('#hide-device').click();await seen;
      await page.locator('#cancel-device').click();pausePhoto.resolve();pausePhoto=null;
      await page.locator('#pass-device').click();await page.locator('#hide-device').click();
      await page.locator('#device-ready').waitFor();await page.locator('#begin-device').click();
      assert.equal(await page.locator('.choice[aria-pressed=true]').count(),0);
      cases.push({engine:engine.name(),checks:'photo verification failure preserves original; aborted handoff retries cleanly'});
    }
    await context.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(JSON.stringify({result:'pass',cases,external,errors}));
} finally {
  for(const browser of engines)await browser.close();
  if(server) await new Promise(resolve=>server.close(resolve));
}
