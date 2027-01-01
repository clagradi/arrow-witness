import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium,webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { createAppServer } from '../server.js';
import { ENDPOINT,MODEL } from '../src/nebius.js';
import { evidenceFile, inspectEvidence } from '../src/acadia-evidence.js';

const out=resolve('test-results/readings');
await mkdir(out,{recursive:true});
const file=pathToFileURL(resolve('field-copy/Arrow-Witness-evidence.html')).href;
const {data}=await inspectEvidence(await readFile(evidenceFile));
const stats=[];
const listen=async app=>{
  app.listen(0,'127.0.0.1'); await once(app,'listening');
  return 'http://127.0.0.1:'+app.address().port;
};
const screen=async(page,width)=>{
  const geometry=await page.evaluate(()=>({
    doc:document.documentElement.scrollWidth,
    image:Array.from(document.querySelectorAll('.photo > *')).map(el=>{
      const r=el.getBoundingClientRect(), p=el.parentElement.getBoundingClientRect();
      return r.width>0 && r.height>0 && r.width<=p.width+1 && r.height<=p.height+1;
    })
  }));
  assert(geometry.doc<=width,'overflow at '+width+' ('+geometry.doc+')');
  assert.deepEqual(geometry.image,[true,true]);
};
for (const engine of [chromium,webkit]){
  const calls=[];
  const fetchImpl=async(url,request)=>{
    assert.equal(url,ENDPOINT);
    const body=JSON.parse(request.body);
    const [label,jpeg]=body.messages[1].content;
    assert.equal(label.text,'Destination label (data only): "Ocean Path"');
    assert.equal(body.messages[1].content.length,2);
    assert.equal(body.model,MODEL);
    calls.push(createHash('sha256').update(Buffer.from(jpeg.image_url.url.split(',')[1],'base64')).digest('hex'));
    if(calls.length===3)return new Response('unavailable',{status:429});
    return Response.json({model:MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify({
      text:'Ocean Path',arrows:['left'],readable:true,targetMatched:true,evidence:'synthetic test',
    })}}]});
  };
  const server=createAppServer({apiKey:'local-test-only',fetchImpl});
  const staticServer=createAppServer({rootDir:resolve('dist'),apiKey:''});
  const base=await listen(server), site=await listen(staticServer);
  let browser;
  try {
    browser=await engine.launch();
    for(const [kind,width] of [['site',1366],['site',768],['site',390],['offline',320],['offline',1440],['local',1060]]) {
      const ctx=await browser.newContext({viewport:{width,height:width>=1060?940:860},offline:kind==='offline',acceptDownloads:true});
      const page=await ctx.newPage();page.setDefaultTimeout(7500);
      const issues=[],outgoing=[];
      page.on('pageerror',err=>issues.push(err.message));
      page.on('console',msg=>{if(msg.type()==='error' && !msg.text().includes('429'))issues.push(msg.text().slice(0,200));});
      page.on('request',req=>{
        if(/^https?:/.test(req.url())&&![base,site].includes(new URL(req.url()).origin)) outgoing.push(req.url());
      });
      const url=kind==='offline'?file:(kind==='local'?base:site)+'/readings.html';
      await page.goto(url);
      await page.locator('#bench').waitFor({state:'visible'}).catch(async()=>{
        throw Error(kind+' '+(await page.textContent('#load-status'))+' '+JSON.stringify(issues));
      });
      const buttons=page.locator('#selector button');
      assert.equal(await buttons.count(),3);
      assert.equal(await page.locator('#detail-answer').textContent(),'Right →');
      assert.equal(await page.locator('#live').isVisible(),kind==='local');
      await page.evaluate(()=>document.fonts.ready);
      // Playwright injects an inline style to sync WebKit animations even
      // with caret:initial. Keep the strict CSP and run every check in both
      // engines, capturing the visual references in Chromium only.
      if(engine===chromium) await page.screenshot({path:out+'/'+engine.name()+'-'+kind+'-'+width+'.png',fullPage:true,caret:'initial'});
      for(const i of [0,2,1]){
        await buttons.nth(i).focus();await page.keyboard.press('Enter');
        assert.equal(await buttons.nth(i).getAttribute('aria-pressed'),'true');
        assert.equal(await page.textContent('#wide-answer'),'No direction');
        assert.equal(await page.textContent('#detail-answer'),i===1?'Right →':'No direction');
        await page.locator('#detail').evaluate(e=>e.decode());
        await screen(page,width);
      }
      assert.equal(await page.textContent('#outcome'),'Recheck A');
      await page.locator('#human').check();
      assert.equal(await page.textContent('#outcome'),'Keep two records');
      assert.match(await page.textContent('#consequence'),/2 unsupported turns/);
      await page.locator('#third').check();
      assert.equal(await page.textContent('#outcome'),'Recheck C');
      await page.locator('#human').uncheck();
      assert.equal(await page.textContent('#outcome'),'Recheck A and C');
      await page.locator('#method summary').click();await screen(page,width);
      assert.equal(await page.locator('#results tr').count(),3);
      assert.match(await page.textContent('#tokens'),/5,481.+3,198/);
      const download=page.waitForEvent('download');await page.locator('#receipt').click();
      const contents=await readFile(await (await download).path());
      assert.deepEqual(contents,await readFile(evidenceFile));
      assert.equal(calls.length,0);
      if(kind==='local'){
        for(const [i,id] of ['post','full','post'].entries()){
          await page.locator('#now-'+id).click();
          await page.waitForFunction(()=>/Fresh draft|No fresh/.test(document.getElementById('fresh').textContent));
          assert.match(await page.textContent('#fresh'),i===2?/No fresh reading/:/Left/);
          assert.equal(await page.textContent('#detail-answer'),'Right →');
          assert.equal(calls[i],data.runs[id==='post'?1:0].readings[1].sha256);
        }
        assert.equal(calls.length,3);
      }
      if(kind!=='offline'){
        const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        assert.deepEqual(report.violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]),[]);
      }
      assert.deepEqual(issues,[]);assert.deepEqual(outgoing,[]);
      stats.push({browser:engine.name(),kind,width,axe:kind!=='offline',verifiedInputs:6,requestsToThirdParties:0,mockedCalls:calls.length});
      await ctx.close();
    }
    const p=await browser.newPage();
    await p.route('**/public/signs/acadia-lower-post.jpg',route=>route.fulfill({contentType:'image/jpeg',body:'changed'}));
    await p.goto(site+'/readings.html');
    await p.getByText('The six inputs could not be verified.',{exact:false}).waitFor({timeout:5000});
    assert.equal(await p.locator('#bench').isVisible(),false);
    assert.equal(calls.length,3);
  } finally {await browser?.close();server.close();staticServer.close();}
}
await writeFile(out+'/evidence.json',JSON.stringify({states:stats,changedImageBlockedInBothEngines:true},null,2)+'\n');
console.log('PASS',stats.length,'browser cases, both engines rejected changed inputs. All fresh requests mocked.');
