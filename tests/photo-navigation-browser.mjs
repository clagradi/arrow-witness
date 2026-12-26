import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createAppServer} from '../server.js';

// Exercise a local or published build. The browser only reads static assets.
const out=process.env.AW_PHOTO_NAV_DIR??'test-results/photo-navigation';
await mkdir(out,{recursive:true});
const server=process.env.AW_PUBLIC?null:createAppServer({apiKey:'',rootDir:process.cwd()+'/dist'});
if(server){server.listen(0,'127.0.0.1');await once(server,'listening')}
const base=server?'http://127.0.0.1:'+server.address().port+'/':'https://clagradi.github.io/arrow-witness/';
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
const errors=[],requests=[],results=[];
let packet;
async function fresh(width,hash=''){
  const context=await browser.newContext({viewport:{width,height:860},acceptDownloads:true});
  await context.route('**/*',route=>{
    const request=route.request();requests.push({method:request.method(),url:request.url()});
    return request.method()==='GET'&&request.url().startsWith(base)?route.continue():route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(server?5000:17000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+hash,{waitUntil:'domcontentloaded'});
  return page;
}
try{
  for(const width of [1280,390]){
    const page=await fresh(width,width===1280?'#second-look':'');
    if(packet){
      await page.locator('#plan').click();
      await page.locator('#report-file').setInputFiles(packet);
    }
    await page.locator('#lock-reading').waitFor();
    const photo=page.locator('#panel-photo');await photo.evaluate(image=>image.decode());
    assert.equal(await page.locator('#directions [aria-pressed=true]').count(),0);
    assert.equal(await page.locator('#lock-reading').isDisabled(),true);
    assert.match(await page.locator('#direction-help').innerText(),/more than one/);
    assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).visibility),'hidden');
    await page.locator('[data-scale-button=twice]').click();
    assert.equal(await page.locator('#photo-navigation').isVisible(),true);
    assert.equal(await page.locator('#overview-image').getAttribute('src'),await photo.getAttribute('src'));
    const before=await page.locator('#pan-photo').evaluate(el=>el.scrollTop);
    const overview=await page.locator('#photo-overview').boundingBox();
    await page.locator('#photo-overview').click({position:{x:overview.width/2,y:overview.height*.2}});
    assert.ok(await page.locator('#pan-photo').evaluate(el=>el.scrollTop)<before,'overview can reach the previously hidden upper photo');
    assert.ok(await page.locator('#photo-window').evaluate(el=>el.getBoundingClientRect().height>0));
    const center=()=>page.locator('#pan-photo').evaluate(el=>(el.scrollTop+el.clientHeight/2)/document.querySelector('#panel-photo').clientHeight);
    const focus=await center();await page.locator('[data-scale-button=full]').click();
    assert.ok(Math.abs((await center())-focus)<.03,'zoom retains the inspected region');
    assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.screenshot({path:out+'/navigation-'+width+'.png'});
    await page.locator('[data-dir=left]').click();await page.locator('[data-dir=right]').click();
    assert.match(await page.locator('#selection-count').innerText(),/^2 arrows selected/);
    await page.locator('#unclear').click();assert.equal(await page.locator('#directions [aria-pressed=true]').count(),0);
    await page.locator('[data-dir=left]').click();await page.locator('[data-dir=right]').click();
    await page.locator('#lock-reading').click();
    assert.match(await page.locator('#panel').innerText(),width===1280?/2\/2 current walks pass → 0\/2/:/0\/2 current walks pass → 0\/2/);
    await page.locator('#save-independent').click();
    assert.match(await page.locator('#audit-title').innerText(),/0 of 2/);
    await page.locator('#test').click();assert.match(await page.locator('#audit-title').innerText(),/2 of 2/);
    await page.locator('#current').click();assert.match(await page.locator('#audit-title').innerText(),/0 of 2/);
    if(!packet){
      await page.locator('#receipt').click();const pending=page.waitForEvent('download');
      await page.locator('#export-photos').click();const download=await pending;
      packet=out+'/handoff.json';await download.saveAs(packet);
      assert.equal(JSON.parse(await readFile(packet,'utf8')).photos.length,1);
    }
    results.push({width,blind:true,overview:true,multipleSelection:true,observedPassing:0,proposedPassing:2});
    await page.context().close();
  }
  // Record a new, explicitly illustrated corrected observation; a proposal alone must not alter the observed audit.
  const page=await fresh(390);await page.locator('#action').waitFor();
  await page.locator('#action').click();
  assert.match(await page.locator('#audit-title').innerText(),/4 of 4/);
  await page.locator('#action').click();await page.locator('#load-test').click();
  await page.locator('#panel-photo').evaluate(image=>image.decode());
  assert.equal(await page.locator('#directions [aria-pressed=true]').count(),0);
  await page.locator('[data-scale-button=full]').click();
  assert.equal(await page.locator('#photo-navigation').isVisible(),true);
  await page.locator('[data-dir=left]').click();await page.locator('#record').click();
  await page.locator('#current').click();
  assert.match(await page.locator('#audit-title').innerText(),/4 of 4/);
  assert.equal(await page.locator('#test').isDisabled(),true);
  assert.match(await page.locator('#mode-copy').innerText(),/Manual reading/);
  await page.screenshot({path:out+'/recorded-correction.png'});
  await page.context().close();
  assert.deepEqual(errors,[]);
  assert.equal(requests.filter(request=>request.method!=='GET'||!request.url.startsWith(base)).length,0);
  await writeFile(out+'/results.json',JSON.stringify({results,recordedCorrection:{observedPassing:4,total:4,source:'Corrected sample illustration'},errors,providerCalls:0},null,2));
  console.log('PASS: desktop 1280 + phone 390; full-photo navigation; blank blind choices; multi-select; local handoff; 0/2 observed vs 2/2 proposed; illustrated correction recorded as 4/4 observed; zero POST/provider calls. Evidence: '+out);
}finally{
  await browser.close();if(server)await new Promise(resolve=>server.close(resolve));
}
