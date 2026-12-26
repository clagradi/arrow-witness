import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {once} from 'node:events';
import {createAppServer} from '../server.js';
import {pier} from '../src/field.js';
import {makeReport} from '../src/handoff.js';

const out=(process.env.AW_HANDOFF_OUT??'test-results/handoff').replace(/\/?$/u,'/');
await mkdir(out,{recursive:true});
const server=createAppServer({apiKey:'',rootDir:process.cwd()+'/dist'});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch();
const contexts=[],errors=[],checks=[];
async function fresh(){
  const context=await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce'});contexts.push(context);
  await context.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  const page=await context.newPage();page.setDefaultTimeout(4500);page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(request.method()==='POST')errors.push('Unexpected request: '+request.url())});
  await page.goto(base);await page.locator('#action').waitFor();return page;
}
const text=(page,id)=>page.locator(id).innerText();
const click=(page,id)=>page.locator(id).click();
const file=(page,id,value)=>page.setInputFiles(id,{name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
async function download(page,id){const pending=page.waitForEvent('download');await click(page,id);return JSON.parse(await readFile(await(await pending).path(),'utf8'))}
async function importReport(page,report){await click(page,'#plan');await file(page,'#report-file',report);await page.locator('#open-report').waitFor();}
async function openReport(page){await click(page,'#open-report');await page.locator('#dialog').waitFor({state:'hidden'});}
async function accessibility(page,label){const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],label)}
try{
  const first=await fresh(),mismatch=pier();
  mismatch.plan.nodes.find(node=>node.id==='G').label='Catering storage';
  await click(first,'#plan');await file(first,'#plan-file',mismatch);
  await first.locator('#error').filter({hasText:/Destination mismatch/}).waitFor();
  assert.match(await text(first,'#error'),/Destination mismatch/);assert.match(await text(first,'#audit-title'),/2 of 4/);
  await first.screenshot({path:out+'destination-rejected.png',fullPage:true});
  await accessibility(first,'invalid destination dialog');await click(first,'#close');
  await click(first,'#action');await click(first,'#edit');await click(first,'#load-test');await click(first,'[data-dir=left]');await click(first,'#record');
  const report=await download(first,'#receipt');assert.equal(report.events.length,1);assert.equal(report.minimum,0);
  assert.equal(report.session.evidence.find(e=>e.id==='D').source,'corrected-sample');
  assert.doesNotMatch(JSON.stringify(report),/data:image|apiKey|provider prose/);
  await writeFile(out+'operator-one-report.json',JSON.stringify(report,null,2));
  await contexts[0].close();

  const second=await fresh();assert.equal(await second.evaluate(()=>localStorage.length),0);
  report.minimum=999;report.predicted={passed:999};report.events=[];
  await importReport(second,report);assert.match(await text(second,'#panel'),/4 of 4 current walks pass/);assert.match(await text(second,'#panel'),/Minimum 0/);
  assert.match(await text(second,'#panel'),/1 reading review preserved/);await accessibility(second,'import review');
  await second.screenshot({path:out+'import-recalculated.png',fullPage:true});await openReport(second);
  assert.match(await text(second,'#session-notice'),/evidence not verified here/);
  assert.match(await text(second,'#entries'),/Imported · unverified · Manual · Corrected sample/);
  await second.locator('#map [data-select=D]').click();assert.match(await text(second,'#origin'),/Imported · unverified · Corrected sample/);
  assert.equal(await second.locator('#photo').isHidden(),true);
  const restored=await download(second,'#receipt');assert.equal(restored.minimum,0);assert.equal(restored.events.length,1);assert.ok(restored.session.evidence.every(e=>e.unverified));
  await click(second,'#edit');await click(second,'[data-dir=left]');await click(second,'[data-dir=right]');await click(second,'#record');
  assert.match(await text(second,'#audit-title'),/2 of 4/);
  const changed=await download(second,'#receipt');assert.equal(changed.events.length,2);assert.ok(changed.events.every(e=>e.unverified));
  await click(second,'#reset');assert.match(await text(second,'#panel'),/Export a report/);await click(second,'#replace');
  assert.match(await text(second,'#audit-title'),/4 of 4/);assert.match(await text(second,'#session-notice'),/not verified/);
  assert.equal((await download(second,'#receipt')).events.length,1);
  for(const width of [320,390,820,1440]){
    await second.setViewportSize({width,height:960});
    assert.ok(await second.evaluate(()=>document.body.scrollWidth<=innerWidth),'restored page '+width);
    await second.screenshot({path:out+'restored-'+width+'.png',fullPage:true});
    await click(second,'#plan');assert.ok(await second.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),'dialog '+width);
    if(width===320)await accessibility(second,'mobile handoff dialog');
    await click(second,'#close');
  }
  await accessibility(second,'restored desktop');
  checks.push('Destination mismatch rejected without changing active audit; clean-browser report import recalculates forged summary, preserves sample provenance and review, edits stay unverified, reset restores opened report at 320/390/820/1440px');

  const third=await fresh();await importReport(third,restored);await openReport(third);
  const again=await download(third,'#receipt');assert.equal(again.events.length,1);assert.deepEqual(again.session.history,restored.session.history);
  await click(third,'#plan');await file(third,'#report-file',{venue:'Old report',minimum:0});
  await third.locator('#report-error').filter({hasText:/older reports/}).waitFor();assert.match(await text(third,'#report-error'),/older reports/);
  await file(third,'#report-file',pier());await third.locator('#report-error').filter({hasText:/legacy plans/}).waitFor();assert.match(await text(third,'#report-error'),/legacy plans/);
  const tampered=structuredClone(restored);tampered.session.history[0].from=['straight'];await file(third,'#report-file',tampered);await third.locator('#report-error').filter({hasText:/history/}).waitFor();assert.match(await text(third,'#report-error'),/history/);
  await file(third,'#plan-file',pier());await third.locator('#replace').waitFor();await click(third,'#replace');
  assert.match(await text(third,'#audit-title'),/2 of 4/);assert.equal(await third.locator('#session-notice').isHidden(),true);
  assert.equal((await download(third,'#receipt')).events.length,0);
  const initial=pier(),current=pier();current.readings.D=['left'];
  const draft={arrows:['right'],reviewed:true,corrected:true};
  const claims=makeReport(current,initial.readings,Object.keys(current.readings).map(id=>({id,source:'Illustrated sample',reader:id==='D'?draft:null})),[
    {node:'D',from:['right'],to:['left'],by:'Nebius + review · Illustrated sample',beforeRequest:['left'],draft}]);
  await importReport(third,claims);await openReport(third);
  assert.match(await text(third,'#impact'),/Imported model claim/i);assert.match(await text(third,'#entries'),/Model review claim/);
  const claimed=await download(third,'#receipt');const record=claimed.readings.find(r=>r.id==='D');assert.equal(record.reader,null);assert.deepEqual(record.claimedDraft.arrows,['right']);
  assert.equal(await third.locator('#model').count(),0);assert.equal(await third.locator('#photo').isHidden(),true);
  await third.screenshot({path:out+'model-claim-unverified.png',fullPage:true});
  checks.push('Second clean browser round-trip; corrupt history and legacy report diagnostics; bare legacy plan starts a separate survey; imported model claim never becomes an authenticated model reading');
  assert.deepEqual(errors,[]);console.log(checks.join('\n'));
}finally{
  await writeFile(out+'checks.json',JSON.stringify({checks,errors},null,2));
  for(const context of contexts)await context.close();await browser.close();await new Promise(resolve=>server.close(resolve));
}
