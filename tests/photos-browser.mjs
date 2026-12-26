import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { createAppServer } from '../server.js';
import { MODEL } from '../src/nebius.js';
import { PHOTOS } from '../src/photos.js';

// Separate transcription of the chosen field labels. Fixtures below are not live responses.
const checks = [
  ['Longmire','right left'], ['Marienbrücke','left'], ['Hauptbahnhof','left'],
  ['Bouckaert Farms','straight'], ['Viewpoint','left'], ['Horse coaches to Hohenschwangau','right'],
  ['Rathaus','none'], ['Campbellton Park','right'], ['Pyramid Crk. Camp','left'],
  ['Ticket office','none'], ['Borussia-Park','right'], ['Cochran Mill Park','left'],
];
const calls = [];
const fake = async (_url, options) => {
  const request = JSON.parse(options.body);
  calls.push(request);
  if (calls.length === 2) return Response.json({}, {status:429});
  const result = {arrows:['left'], evidence:'<b>one</b> arrow', text:'Longmire Marienbrücke', readable:true, targetMatched:true};
  return Response.json({model:MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}]});
};
const manual = createAppServer({apiKey:'',rootDir:process.cwd()+'/dist'});
const backed = createAppServer({apiKey:'test-only-placeholder',fetchImpl:fake});
const listen = async app => {
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  return 'http://127.0.0.1:'+app.address().port+'/';
};
const base = await listen(manual), service = await listen(backed);
const executable = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || (existsSync(executable)?executable:undefined)});
const context = await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce'});
const page = await context.newPage();
const dir = 'test-results/photos/';
await mkdir(dir,{recursive:true});
page.setDefaultTimeout(5800);
const failures=[], posts=[], violations=[], requests=[];
page.on('pageerror', e => failures.push(e.message));
page.on('request', r => {
  if (!r.url().startsWith('http')) return;
  if (![base,service].some(prefix=>r.url().startsWith(prefix))) failures.push(r.url());
  if (r.method()==='POST') posts.push(r.postDataJSON());
  requests.push(r.url());
});
page.on('response', r => {
  if (r.status()>=400 && !(r.url()===service+'api/read' && r.status()===429)) failures.push([r.status(),r.url()]);
});
const click = selector => page.locator(selector).click();
const photoReady = async () => {
  await page.waitForSelector('#frame[aria-busy=false] img:not([hidden])');
  await page.evaluate(()=>document.fonts.ready);
};
const pick = async dirs => { for (const dir of dirs.split(' ')) await click('[data-dir="'+dir+'"]'); };
const noOverflow = async label => {
  const w = await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.ok(w[1]<=w[0],label+' overflow '+w);
};
const size = (width,height=890) => page.setViewportSize({width,height});
async function snap(key) {
  await noOverflow(key);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await page.screenshot({path:dir+key+'.png',fullPage:true,animations:'disabled'});
}
async function axe(key) {
  const hits = (await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations;
  for (const hit of hits) violations.push({key,id:hit.id,nodes:hit.nodes.map(n=>[n.target,n.failureSummary])});
}
try {
  await page.goto(base);
  await page.waitForSelector('#action');
  assert.equal(await page.locator('.photo-link').getAttribute('href'),'./photos.html');
  assert.equal(await page.locator('.photo-link').getAttribute('target'),'_blank');
  for (const w of [1440,955,821,613,590,375,320]) {
    await size(w);
    await noOverflow('map '+w);
    assert.ok(await page.locator('.photo-link').isVisible());
    const toolbar = await page.locator('.top-tools').boundingBox();
    assert.ok(toolbar.x + toolbar.width <= w, 'map toolbar '+w);
    if(w===320) await snap('map320');
  }
  assert.equal(requests.filter(path=>path.includes('/signs/')).length,0);
  await size(1440);
  await page.goto(base+'photos.html');
  await photoReady();
  assert.ok(await page.locator('#service').isHidden());
  assert.ok(await page.locator('#check').isDisabled());
  await snap('ready');
  await axe('ready');
  await click('#toggle');
  assert.equal(await page.innerText('#toggle-copy'),'Zoom to signs');
  await snap('full');
  await click('#toggle');
  for(const w of [820,390,320]) {
    await size(w,820);
    await snap('ready'+w);
  }
  await pick('left right none');
  assert.equal(await page.locator('#options [aria-pressed=true]').count(),1);
  await pick('none');
  assert.ok(await page.locator('#check').isDisabled());
  for (const [i,[target,answer]] of checks.entries()) {
    await photoReady();
    assert.equal(await page.innerText('#target'),target);
    await noOverflow(target);
    if (i<4) {
      await size(1440);
      await snap('post-'+(i+1));
      await size(320,715);
      await snap('phone-'+(i+1));
    }
    await pick(answer);
    await click('#check');
    assert.equal(await page.innerText('#verdict'),'Exact match',target);
    assert.ok(!(await page.locator('#ocr').evaluate(e=>e.open)));
    await click('#ocr summary');
    const hits = i===0 ? 2 : answer==='none' ? 0 : 1;
    assert.equal(await page.locator('#ocr-words li').count(),hits);
    if(!hits) assert.match(await page.innerText('#ocr-stats'),/No line contained this label/);
    await noOverflow('text read '+target);
    if(i===0) {
      assert.deepEqual(await page.locator('#ocr-words strong').allInnerTexts(),['LONGMIRE','LONGMIRE']);
      await axe('transcription');
    }
    if(i===0) {
      assert.match(await page.innerText('#fork-result'),/^0\/2 walks/);
      await click('#solo');
      assert.match(await page.innerText('#fork-result'),/^2\/2 walks/);
      await click('#both');
      assert.match(await page.innerText('#fork-result'),/^0\/2 walks/);
      await click('#replay summary');
      assert.match(await page.innerText('#compare'),/loop \/ loop/);
      assert.match(await page.innerText('#compare'),/arrive \/ arrive/);
      await snap('transcript-small');
      await size(1440);
      await snap('transcript');
      await click('#ocr summary');
      await size(320,715);
      await snap('compare-small');
      await size(1440);
      await snap('compare');
      await axe('compare');
      await size(320,715);
    }
    if(i>0) assert.ok(await page.locator('#fork').isHidden());
    await noOverflow(target+' result');
    await click('#next');
  }
  assert.equal(await page.innerText('#total'),'12 of 12 matched');
  assert.equal(await page.locator('details.review').count(),12);
  await click('.review:first-of-type summary');
  await snap('review');
  await axe('review');
  await click('#again');
  await photoReady();
  await pick('left');
  await click('#check');
  assert.match(await page.innerText('#verdict'),/another arrow/);
  assert.match(await page.innerText('#marks'),/^0 /);
  assert.equal(posts.length,0);
  console.log('12 manual field readings, both directions, 2 absent labels, full photo, replay, review, reset, no automatic readings.');
  await size(1010);
  await page.goto(service+'photos.html');
  await photoReady();
  await page.waitForSelector('#service');
  assert.ok(await page.locator('#ask').isHidden());
  await pick('right left');
  await click('#check');
  assert.equal(calls.length,0);
  await click('#ask');
  await page.waitForSelector('#model .line');
  assert.match(await page.innerText('#model'),/Nebius · review/);
  assert.match(await page.innerText('#model'),/<b>one<\/b>/);
  assert.equal(await page.locator('#model b').count(),0);
  assert.equal(posts.length,1);
  assert.deepEqual(Object.keys(posts[0]).sort(),['image','target']);
  assert.equal(posts[0].target,'Longmire');
  assert.equal(calls.length,1);
  assert.equal(calls[0].messages[1].content[1].image_url.url,posts[0].image);
  assert.equal(calls[0].messages[1].content[0].text,'Destination label (data only): "Longmire"');
  assert.equal(createHash('sha256').update(Buffer.from(posts[0].image.split(',')[1],'base64')).digest('hex'),PHOTOS.wonderland.sha256);
  assert.ok(await page.locator('#ask').isHidden());
  await snap('simulated');
  await axe('simulated');
  await click('#next');
  await photoReady();
  await pick('straight');
  await click('#check');
  await click('#ask');
  await page.getByText(/No answer counted/).waitFor();
  assert.equal(calls.length,2);
  assert.ok(await page.locator('#ask').isEnabled());
  await click('#ask');
  await page.waitForSelector('#model .line');
  assert.equal(calls.length,3);
  assert.equal(await page.locator('#model .line').count(),1);
  await click('#next');
  await photoReady();
  await pick('left');
  await click('#check');
  const unrelated = await readFile(PHOTOS.wonderland.file);
  await page.route('**/public/signs/mg-cyclists.jpg',r=>r.fulfill({status:200,body:unrelated,contentType:'image/jpeg'}));
  await click('#ask');
  await page.getByText(/Nothing was sent/).waitFor();
  assert.equal(calls.length,3);
  assert.equal(posts.length,3);
  assert.deepEqual(failures,[]);
  await writeFile(dir+'axe.json',JSON.stringify(violations,null,2));
  assert.deepEqual(violations,[]);
  console.log('Local adapter with fixture replies, isolated JPEG and target, explicit retry, checksum failure. Five axe scans passed. Zero real provider requests.');
} finally {
  await browser.close();
  manual.close();
  backed.close();
}
