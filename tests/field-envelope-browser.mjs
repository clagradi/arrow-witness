import { chromium, webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createAppServer } from '../server.js';

const out=process.env.AW_ENVELOPE_DIR??'test-results/envelope';
await mkdir(out,{recursive:true});
const server=process.env.AW_PUBLIC ? null : createAppServer({apiKey:'',rootDir:process.cwd()+'/dist'});
if(server){server.listen(0,'127.0.0.1');await once(server,'listening')}
const base=server?'http://127.0.0.1:'+server.address().port+'/':'https://clagradi.github.io/arrow-witness/';
const results=[];
async function download(page){
  await page.locator('#receipt').click();
  const event=page.waitForEvent('download');
  await page.locator('#export-photos').click();
  return JSON.parse(await readFile(await (await event).path(),'utf8'));
}
try{
  for(const name of (process.env.AW_CHROMIUM_ONLY?['chromium']:['chromium','webkit'])){
    const kind=name==='chromium'?chromium:webkit;
    const browser=await kind.launch();
    const errors=[];
    try{
      async function fresh(width,hash=''){
        const context=await browser.newContext({viewport:{width,height:860},acceptDownloads:true});
        await context.route('**/*',r=>r.request().url().startsWith(base)&&r.request().method()==='GET'?r.continue():r.abort());
        const page=await context.newPage();page.setDefaultTimeout(7500);
        page.on('pageerror',err=>errors.push(err.message));
        page.on('request',req=>{if(req.method()!=='GET'||(!req.url().startsWith(base)&&req.url().startsWith('http')))errors.push(req.method()+' '+req.url())});
        await page.goto(base+hash,{waitUntil:'domcontentloaded'});
        await page.locator(hash?'#lock-reading':'#action').waitFor({state:'attached'});
        await context.setOffline(true);
        return page;
      }
      const page=await fresh(390,'#second-look');
      const panel=page.locator('#panel'), photo=page.locator('#panel-photo');
      await photo.evaluate(i=>i.decode());
      assert.equal(await photo.evaluate(i=>i.naturalWidth),960);
      assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).visibility),'hidden');
      assert.match(await panel.innerText(),/Longmire/);
      assert.doesNotMatch(await panel.innerText(),/reference|hall|both|passage|loop|2 of 2|acquisition reading/i);
      const zoom=s=>page.locator('[data-scale-button='+s+']').click();
      const direction=s=>page.locator('[data-dir='+s+']').click();
      const lock=page.locator('#lock-reading');
      await direction('left');await direction('left');assert.equal(await lock.isDisabled(),true);
      await page.locator('#unclear').click();assert.equal(await lock.isEnabled(),true);
      await direction('left');await direction('right');
      assert.equal(await page.locator('#unclear').getAttribute('aria-pressed'),'false');
      for(const width of [320,390,1280]){
        await page.setViewportSize({width,height:860});
        await zoom('full');assert.equal(await photo.evaluate(i=>i.clientWidth),960);
        await zoom('twice');assert.equal(await photo.evaluate(i=>i.clientWidth),1920);
        assert.ok(await page.locator('#pan-photo').evaluate(e=>e.scrollWidth>e.clientWidth&&e.scrollHeight>e.clientHeight));
        assert.ok(await page.locator('#dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
        await zoom('fit');
        assert.equal(await page.locator('#directions [aria-pressed=true]').count(),2);
        await page.screenshot({path:out+'/'+name+'-blind-'+width+'.png'});
      }
      if(name==='chromium'){
        const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        assert.deepEqual(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
      }
      assert.equal(await panel.locator('#hall-view').count(),0,'no answer before locking');
      await lock.click();
      assert.match(await panel.locator('.training-finding').innerText(),/Both boards/);
      assert.match(await panel.locator('.review-venue').innerText(),/Training hall/i);
      assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).visibility),'hidden');
      if(name==='chromium'){
        const lockedReport=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        assert.deepEqual(lockedReport.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
      }
      assert.match(await panel.innerText(),/2\/2 current walks pass → 0\/2/);
      assert.equal(await panel.locator('.outcome-delta li').count(),2);
      await page.screenshot({path:out+'/'+name+'-locked.png'});
      await panel.locator('.trail-photo img').evaluate(image=>image.decode());
      assert.equal(await panel.locator('#trail-sources a').count(),3);
      assert.equal(await panel.locator('#hall-proof .hall-readings li').count(),1);
      const original=await panel.locator('#hall-choice').innerText();
      for(const [layout,passed,stepFree] of [['loop',0,'Loop'],['level',2,'Arrives'],['stairs',1,'Stairs']]){
        const toggle=panel.locator('[data-hall='+layout+']');
        if(layout!=='loop'){await toggle.focus();await toggle.press('Enter')}
        assert.equal(await toggle.getAttribute('aria-pressed'),'true');
        assert.equal(await panel.locator('[data-hall][aria-pressed=true]').count(),1);
        assert.equal(await panel.locator('.hall-score strong').innerText(),passed+'/2 pass');
        assert.match(await panel.locator('.hall-outcomes').innerText(),new RegExp('Step-free · '+stepFree));
        assert.equal(await panel.locator('#hall-choice').innerText(),original,'hypothesis cannot change a decision');
        const widths=layout==='level'?[320,390,760,768,1280]:[1280];
        for(const width of widths){
          await page.setViewportSize({width,height:width<400?720:960});
          await page.locator('#dialog').evaluate(el=>el.scrollTop=0);
          assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'width '+width);
          await page.screenshot({path:out+'/'+name+'-hall-'+layout+'-'+width+'.png'});
        }
      }
      await panel.locator('#hall-changes summary').click();
      assert.match(await panel.locator('#hall-change-list').innerText(),/You · 0\/6 results changed/);
      assert.doesNotMatch(await panel.locator('#hall-change-list').innerText(),/Nebius/);
      await panel.locator('#trail-sources summary').click();
      assert.match(await panel.locator('#trail-sources').innerText(),/no proof of an error/);
      await page.screenshot({path:out+'/'+name+'-hall-sources.png'});
      await panel.locator('#trail-sources summary').click();
      // Saving from the stairs preview still records the original loop.

      await page.locator('#save-independent').click();
      assert.match(await page.locator('#audit-title').innerText(),/0 of 2/);
      const first=await download(page);
      assert.equal(first.photos.length,1);assert.equal(first.photos[0].links.length,2);
      await writeFile(out+'/'+name+'-1.json',JSON.stringify(first,null,2));
      await page.context().close();
      const other=await fresh(320);
      await other.locator('#plan').click();
      await other.locator('#report-file').setInputFiles(out+'/'+name+'-1.json');
      await other.locator('#lock-reading').waitFor();
      assert.doesNotMatch(await other.locator('#panel').innerText(),/reference|hall|both|passage|loop|0 of 2|acquisition reading/i);
      await other.locator('[data-dir=left]').click();await other.locator('#lock-reading').click();
      assert.match(await other.locator('#panel').innerText(),/0\/2 current walks pass → 2\/2/);
      assert.equal(await other.locator('main').evaluate(el=>getComputedStyle(el).visibility),'hidden');
      assert.equal(await other.locator('#hall-view').count(),0,'trim the exercise even for an identical imported image');
      assert.equal(await other.locator('.training-finding').count(),0,'a re-imported packet has no trusted photo key');
      await other.locator('#retain-independent').click();
      assert.match(await other.locator('#audit-title').innerText(),/0 of 2/);
      const second=await download(other);
      assert.equal(second.photos.length,1);
      assert.equal(second.photos[0].links.length,3);
      assert.equal(first.photos[0].data,second.photos[0].data);
      assert.deepEqual(second.report.events.at(-1).withoutHints,['left']);
      assert.deepEqual(second.report.events.at(-1).to,['left','right']);
      await other.context().close();

      const desk=await fresh(390);
      await desk.locator('#scenario').selectOption('1');
      await desk.locator('#risk > summary').click();
      assert.match(await desk.locator('#risk-title').innerText(),/1 of 3 passing walks/);
      await desk.locator('#risk-limit').selectOption('2');
      assert.match(await desk.locator('#risk-title').innerText(),/2 of 3 passing walks/);
      assert.deepEqual(await desk.locator('#risk [data-blind]').evaluateAll(list=>list.map(b=>b.dataset.blind)),['D','F']);
      await desk.locator('#risk-choices summary').first().click();
      assert.ok(await desk.locator('#risk-choices li').first().isVisible());
      for(const width of [320,390,1280]){
        await desk.setViewportSize({width,height:860});
        assert.ok(await desk.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
      await desk.locator('#risk').screenshot({path:out+'/'+name+'-choices.png'});
      if(name==='chromium'){
        const report=await new AxeBuilder({page:desk}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        assert.deepEqual(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[]);
      }
      await desk.locator('#risk [data-blind=D]').click();
      assert.equal(await desk.locator('#directions [aria-pressed=true]').count(),0);
      assert.equal(await desk.locator('#dialog').evaluate(e=>e.classList.contains('solo')),true);
      assert.doesNotMatch(await desk.locator('#status').textContent(),/Left|Right|Ahead|Back/);
      await desk.locator('#close').click();
      await desk.locator('#test').click();
      assert.equal(await desk.locator('#risk').isVisible(),false);
      await desk.locator('#current').click();
      assert.match(await desk.locator('#risk-title').innerText(),/2 of 3/);
      await desk.locator('#scenario').selectOption('2');
      assert.equal(await desk.locator('#risk').isVisible(),false);
      await desk.context().close();
      assert.deepEqual(errors,[]);
      results.push({name,base,first:2,after:0,afterReopening:0,reviewCoverage:[1,2],reviewSigns:['D','F'],photos:second.photos.length,links:second.photos[0].links.length,digest:second.photos[0].digest,errors});
      await writeFile(out+'/results.json',JSON.stringify(results,null,2));
      console.log(name,'2/2 → 0/2, one photo, three links, two isolated readers, 320/390/1280, 1→2 distinct walks, zero POST.');
    }finally{await browser.close()}
  }
}finally{if(server) await new Promise(resolve=>server.close(resolve))}
