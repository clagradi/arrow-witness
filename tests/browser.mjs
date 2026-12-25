import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {createAppServer} from '../server.js';
import {MODEL} from '../src/nebius.js';
import {pier} from '../src/field.js';

const out='test-results/';
await mkdir(out,{recursive:true});
const calls=[];
const fake=async(url,opts)=>{
  calls.push(JSON.parse(opts.body));
  const result={arrows:['left'],text:'Main Hall',evidence:'The text is beside the arrow.',readable:true,targetMatched:true};
  return Response.json({model:MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}]});
};
const manual=createAppServer({apiKey:'',rootDir:process.cwd()+'/dist'});
const backed=createAppServer({apiKey:'local-test-placeholder',fetchImpl:fake});
const listen=async s=>{s.listen(0,'127.0.0.1');await once(s,'listening');return 'http://127.0.0.1:'+s.address().port+'/'};
const base=await listen(manual), service=await listen(backed);
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || (existsSync(mac)?mac:undefined)});
const context=await browser.newContext({viewport:{width:1440,height:975},reducedMotion:'reduce'});
const p=await context.newPage();
p.setDefaultTimeout(4500);
const checks=[], errors=[], violations=[], requests=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('request',req=>{
  if (/^https?:/.test(req.url())&&![base,service].some(prefix=>req.url().startsWith(prefix))) errors.push(req.url());
  if(req.method()==='POST')requests.push([req.url(),Object.keys(req.postDataJSON()).sort()]);
});
p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
const click=s=>p.locator(s).click();
const text=s=>p.locator(s).innerText();
const wait=async s=>p.locator(s).waitFor({state:'visible'});
async function axe(name){
  const res=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  for(const item of res.violations) violations.push({name,id:item.id,nodes:item.nodes.map(n=>[n.target,n.failureSummary])});
}
async function download(id){
  const [file]=await Promise.all([p.waitForEvent('download'),click(id)]);
  return JSON.parse(await readFile(await file.path(),'utf8'));
}
async function snap(key){
  await p.screenshot({path:out+key+'.png',fullPage:true});
}
async function go(url){
  await p.goto(url);await wait('#action');await p.evaluate(()=>document.fonts.ready);
}
const width=async n=>{await p.setViewportSize({width:n,height:860});assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),'overflow '+n)};
try {
  await go(base);
  assert.match(await text('#witness'),/returns to Ticket desk/);
  assert.match(await text('#mode-copy'),/Manual/);
  assert.match(await text('#audit-title'),/2 of 4/);
  await axe('observed');await snap('desktop-loop');
  await click('#walk');await wait('#walker[visibility=visible]');await click('#walk');
  await p.locator('#map [data-select=B]').press('Enter');
  assert.match(await text('#node-name'),/Ticket desk/);
  await click('#action');await click('#action');
  assert.match(await text('#witness'),/96 m/);
  assert.match(await text('#audit-title'),/4 of 4/);
  assert.equal((await download('#receipt')).baseline[0].reason,'loop');
  await snap('desktop-proposed');
  await click('#action');
  assert.equal(await text('#photo-status'),'Illustrated sample · session only');
  await click('#load-test');
  await click('[data-dir=left]');await click('#record');
  await p.locator('#dialog').waitFor({state:'hidden'});
  assert.equal(await p.locator('#test').isDisabled(),true);
  assert.match(await text('#proof'),/Minimum 0/);
  const report=await download('#receipt');
  assert.equal(report.minimum,0);
  assert.deepEqual(report.events[0],{node:'D',from:['right'],to:['left'],by:'Manual · Corrected sample'});
  assert.doesNotMatch(JSON.stringify(report),/data:image/);
  checks.push('Loop, trace stop, keyboard selection, independent proposal and recheck with a recorded change');
  await click('#reset');await click('#close');
  assert.match(await text('#audit-title'),/4 of 4/);
  await click('#reset');await click('#replace');
  await p.selectOption('#scenario','1');
  assert.match(await text('#witness'),/steps/);
  assert.equal(await p.locator('#stairStop').count(),1);
  assert.equal(await text('#path .blocked'),'Stairs');
  assert.equal(await p.locator('#map').evaluate(el=>{
    const path=el.querySelector('#walkPath'),stop=el.querySelector('#stairStop').transform.baseVal.consolidate().matrix;
    const end=path.getPointAtLength(path.getTotalLength());
    return Math.hypot(end.x-stop.e,end.y-stop.f)<0.1;
  }),true);
  await snap('desktop-stairs');
  await click('#brief');await wait('#print');await axe('field sheet');
  await p.pdf({path:out+'stairs.pdf',format:'A4',printBackground:true});
  await click('#close');
  await p.selectOption('#scenario','2');
  assert.match(await text('#audit-title'),/0 of 4/);
  assert.match(await text('#priority'),/Left 4\/4 · Right 0\/4/);
  await click('[data-blind=D]');
  assert.ok(await p.isHidden('#reader-tools'));
  assert.equal(await p.locator('#directions [aria-pressed=true]').count(),0);
  assert.ok(await p.evaluate(()=>getComputedStyle(document.querySelector('dialog'),'::backdrop').backgroundColor==='rgb(20, 45, 48)'));
  await axe('independent reading');
  await click('[data-dir=right]');await click('#record');
  assert.match(await text('#read-result'),/Earlier reading: Left or Right. New reading: Right/);
  assert.match(await text('#audit-title'),/0 of 4/);
  await click('#close');
  assert.equal((await download('#receipt')).events.length,0);
  await click('#test');assert.match(await text('#audit-title'),/4 of 4/);
  assert.ok(await p.isHidden('#priority'));
  await click('#current');await click('#action');await click('[data-dir=left]');await click('#record');
  await click('[data-dir=right]');await click('#record');
  const secondReport=await download('#receipt');
  assert.deepEqual(secondReport.events[0].withoutHints,['left']);
  assert.deepEqual(secondReport.events[0].to,['left','right']);
  assert.equal(secondReport.hypotheticalRereadings[0].swing,4);
  assert.match(await text('#audit-title'),/0 of 4/);
  await click('#reset');await click('#replace');
  checks.push('Rereading priorities, fully masked review, explicit comparison, cancellation and retention of genuine ambiguity');
  await p.selectOption('#scenario','3');
  assert.match(await text('#proof'),/No sign-only/);
  assert.ok(await p.isDisabled('#test'));
  await p.pdf({path:out+'impossible.pdf',format:'A4'});
  assert.match(await p.locator('#paper').textContent(),/No sign-only/);
  checks.push('Step-free walk, ambiguous arrows, impossible venue, fresh print sheet with and without a dialog');
  await click('#guide');await axe('guide');await click('#close');
  await click('#plan');
  const template=await download('#template');assert.deepEqual(template,pier());
  const sendPlan=async data=>p.setInputFiles('#plan-file',{name:'plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await sendPlan({version:1});await wait('#error:not(:empty)');
  template.title='North & <West>';template.plan.nodes[3].label='Lower tunnel';template.readings.D=[];
  await sendPlan(template);
  await p.locator('#dialog').waitFor({state:'hidden'});
  assert.equal(await text('#venue'),'North & <West>');
  assert.equal(await text('#node-name'),'Lower tunnel');
  assert.equal(await text('#reason'),'Unreadable');
  await click('#edit');
  assert.equal(await p.locator('#model').count(),0);
  await p.setInputFiles('#photo-input',{name:'empty.png',mimeType:'image/png',buffer:Buffer.from('bad file')});
  await wait('#read-result:not(:empty)');assert.ok(await p.isDisabled('#record'));
  await p.setInputFiles('#photo-input',out+'desktop-loop.png');
  await p.waitForFunction(()=>document.querySelector('#photo-status').textContent.startsWith('New photo'));
  await click('[data-dir=left]');await click('#record');await click('#plan');
  const changed=await download('#save-file');
  assert.deepEqual(changed.readings.D,['left']);
  assert.doesNotMatch(JSON.stringify(changed),/data:image|\\.png/);
  assert.deepEqual(requests,[]);
  await click('#close');
  checks.push('Template, invalid and valid import, failed photo cleared, valid photo and export without images or network writes');
  await go(base);await width(820);await width(390);
  await axe('mobile');await snap('mobile');
  await click('#inspect');await axe('photo review');
  await width(320);
  assert.ok(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth));
  await click('#close');
  const pressButton=name=>p.getByRole('button',{name,exact:true}).click();
  await click('#plan');await click('#design');
  await pressButton('New blank plan');
  await pressButton('Undo last removal or reset');
  assert.equal(await p.locator('.aw-approach').count(),6);
  await pressButton('Cancel');await click('#close');
  assert.equal(await text('#venue'),'Pier 09');
  await click('#plan');await click('#design');await pressButton('New blank plan');
  await p.getByLabel('Venue name').fill('Book fair');
  await p.getByLabel('Destination on the signs').fill('Reading room');
  await p.getByLabel('Distance in metres, Ahead from approach A').fill('34');
  await pressButton('Add sign approach');
  await p.getByRole('button',{name:/Remove this approach, B,/}).click();
  assert.equal(await p.locator('.aw-approach').count(),1);
  assert.ok(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth),'320px plan builder');
  await axe('mobile plan editor');
  await width(1280);await snap('new-plan');await axe('desktop plan editor');
  await pressButton('Open plan');
  await p.locator('#dialog').waitFor({state:'hidden'});
  assert.equal(await text('#venue'),'Book fair');
  assert.equal(await text('#destination'),'Reading room');
  assert.equal(await text('#reason'),'Unreadable');
  assert.equal(await text('#repair-head'),'Verify this sign first');
  await click('#edit');await click('[data-dir=straight]');await click('#record');
  assert.match(await text('#audit-title'),/2 of 2/);
  assert.match(await text('#witness'),/34 m/);
  await click('#plan');await click('#design');await pressButton('New blank plan');
  await pressButton('Open plan');await wait('#replace');await click('#close');
  assert.equal(await text('#venue'),'Book fair');
  assert.match(await text('#audit-title'),/2 of 2/);
  checks.push('Venue editor on mobile and desktop, undo, removal, cancellation, custom plan, recording a real direction and dirty-session guard');
  // A new participant sees the sign before either the map or the earlier answer.
  await p.goto('about:blank');
  await p.setViewportSize({width:390,height:820});
  await go(base+'#studio-1');
  for(const [i,direction] of ['back','straight','right'].entries()){
    if(i>0){
      await p.selectOption('#scenario','studio-'+(i+1));
      await wait('#replace');
      if(i===1){
        await click('#close');
        assert.equal(await p.locator('#scenario').inputValue(),'studio-1');
        await p.selectOption('#scenario','studio-2');
      }
      await click('#replace');
    }
    await wait('#directions');
    assert.equal(await text('#dialog-title'),'Read sign B');
    assert.ok(await p.locator('#dialog').evaluate(n=>n.classList.contains('solo')));
    assert.equal(await p.locator('#directions [aria-pressed=true]').count(),0);
    assert.ok(await p.locator('#reader-tools').isHidden());
    assert.ok(await p.locator('#panel-photo').evaluate(e=>e.naturalWidth===1000));
    assert.doesNotMatch(await text('#read-result'),/Earlier reading:/);
    if(!i){await axe('blind tabletop');await snap('studio-blind')}
    await click('[data-dir='+direction+']');await click('#record');
    assert.match(await text('#read-result'),/Earlier reading:/);
    await click('#record');await p.locator('#dialog').waitFor({state:'hidden'});
    assert.match(await text('#audit-title'),new RegExp((i*2)+' of 4'));
    const record=await download('#receipt');
    assert.deepEqual(record.events.at(-1).withoutHints,[direction]);
    assert.deepEqual(record.readings.find(r=>r.id==='B').reading,[direction]);
    if(i===0){await width(1200);await snap('studio-result');await axe('studio desk')}
    if(i===1){assert.ok(await p.locator('#stairStop').isVisible());await snap('studio-steps')}
    if(i===2){assert.match(await text('#entries'),/Read again · Right/);await snap('studio-direct')}
  }
  await click('#plan');
  assert.match(await p.getByRole('link',{name:/Download the Studio kit/}).getAttribute('href'),/Arrow-Witness-Tabletop[.]zip$/);
  await click('#close');
  await p.selectOption('#scenario','0');await click('#replace');
  assert.equal(await text('#venue'),'Pier 09');
  assert.equal(requests.length,0);
  checks.push('Blind Studio deep link, no cues from plan or prior answer, three physical kit outcomes, saved evidence and dirty-session guard');
  await width(1200);await go(service);
  assert.match(await text('#mode-copy'),/Nebius configured/);
  await click('#edit');await click('#model');
  await wait('#directions [data-dir=left][aria-pressed=true]');
  assert.match(await text('#audit-title'),/2 of 4/);
  assert.equal(calls.length,1);
  assert.deepEqual(requests,[[service+'api/read',['image','target']]]);
  await click('[data-dir=left]');await click('[data-dir=right]');await click('#record');
  const final=await download('#receipt');
  const signed=final.readings.find(r=>r.id==='D');
  assert.deepEqual(signed.reading,['right']);assert.deepEqual(signed.reader.arrows,['left']);
  assert.ok(signed.reader.corrected&&signed.reader.reviewed);
  assert.match(await text('#audit-title'),/2 of 4/);
  checks.push('Responsive layouts, one simulated provider draft, manual override and restored loop');
  assert.deepEqual(errors,[]);
  console.log(checks.join('\n'));
  assert.equal(violations.length,0,'Review test-results/browser.json for axe diagnostics');
}finally{
  await writeFile(out+'browser.json',JSON.stringify({checks,violations,errors,requests},null,2));
  await browser.close();manual.close();backed.close();
}
