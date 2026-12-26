import { once } from 'node:events';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { createAppServer } from '../server.js';
import { posts } from '../src/acadia.js';
import { MODEL, PROVIDER } from '../src/nebius.js';
import { partnerFragment } from '../src/acadia-partner.js';

const published = process.argv.includes('--published');
const base = 'https://clagradi.github.io/arrow-witness/';
const out = resolve('test-results/partners',published ? 'live' : 'local');
await mkdir(out,{recursive:true});
let server;
let root = base;
if (!published) {
  server = createAppServer({rootDir:resolve('dist'),apiKey:''});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  root = 'http://127.0.0.1:' + server.address().port + '/';
}
const pageUrl = root + 'pin.html';
const browsers = [];
const errors = [];
async function visitor(engine,width) {
  const b = await engine.launch();
  browsers.push(b);
  const c = await b.newContext({viewport:{width,height:width < 700 ? 844 : 960},acceptDownloads:true});
  const p = await c.newPage();
  p.setDefaultTimeout(published ? 13000 : 6000);
  p.on('pageerror',e => errors.push(e.message));
  await p.route('**/*',route => {
    const req = route.request();
    if (req.method() !== 'GET' || !req.url().startsWith(root) || req.url().includes('second=') || req.url().includes('PRIVATE_')) {
      errors.push(req.method() + ' ' + req.url().slice(0,120));
      return route.abort();
    }
    return route.continue();
  });
  return p;
}
async function check(p,name) {
  await p.evaluate(() => document.fonts.ready);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),'No horizontal overflow ' + name);
  await p.screenshot({path:join(out,name+'.png'),fullPage:true});
  const report = await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  assert.deepEqual(report.violations.map(v => [v.id,v.nodes.map(n => n.target)]),[],name);
}
async function download(p,id) {
  const [d] = await Promise.all([p.waitForEvent('download'),p.locator(id).click()]);
  return readFile(await d.path(),'utf8');
}
async function lock(p,a,b) {
  const choose = (i,key) => p.locator('#pair .choices').nth(i).locator('[data-dir='+key+']').click();
  await choose(0,a);
  await choose(1,b);
  await p.locator('#lock').click();
  await p.locator('#reveal').waitFor();
}
const waitPartner = p => p.locator('#partner-status').filter({hasText:'hidden until'}).waitFor();
const sendFile = (p,text) => p.locator('#partner-file').setInputFiles({
  name:'acadia-comparison.json',mimeType:'application/json',buffer:Buffer.from(text),
});
const status = p => p.locator('.face-row').evaluateAll(rows => rows.map(row => row.dataset.status));
const read = (p,selector) => p.locator(selector).innerText();

try {
  const sender = await visitor(chromium,1440);
  await sender.goto(root);
  await sender.locator('#scenario option[value="acadia"]').waitFor({state:'attached'});
  const selected = await sender.locator('#scenario').inputValue();
  await sender.selectOption('#scenario','acadia');
  const start = sender.getByRole('link',{name:/Try a practice partner/});
  await start.waitFor();
  assert.equal(await start.getAttribute('href'),'./pin.html#second=practice');
  assert.equal(await start.getAttribute('target'),'_blank');
  await check(sender,'entrance');
  await sender.locator('#close').click();
  assert.equal(await sender.locator('#scenario').inputValue(),selected);
  await sender.goto(pageUrl);
  await check(sender,'solo');
  await lock(sender,'straight','left');
  const file = await download(sender,'#save');
  await sender.locator('#invite').click();
  const link = await sender.locator('#partner-link').inputValue();
  const hash = new URL(link).hash;
  assert.equal(link,base+'pin.html'+partnerFragment([['straight'],['left']]));
  assert(!link.includes('PRIVATE_'));
  const other = await visitor(webkit,390);
  await other.goto(pageUrl+hash);
  await waitPartner(other);
  assert.equal(await other.locator('#reading-table').textContent(),'');
  assert.equal(await other.locator('.answer').allTextContents().then(xs=>xs.join('')),'');
  assert.equal(await other.locator('.choice[aria-pressed=true]').count(),0);
  assert(await other.locator('#reveal').isHidden());
  await check(other,'link-before');
  await lock(other,'straight','right');
  assert.deepEqual(await status(other),['match','different']);
  assert.match(await read(other,'#total-note'),/opposite turns/);
  assert.match(await read(other,'#reader-totals'),/Both add 2/);
  const joint = JSON.parse(await download(other,'#save-both'));
  assert.equal(joint.firstSource,'link');
  assert.deepEqual(joint.review,['upper']);
  assert.equal(joint.rows[1].first[0],'left');
  assert.equal(joint.rows[1].second[0],'right');
  assert.equal(joint.rows[1].editor[0],'right');
  await other.getByRole('button',{name:'Inspect B'}).click();
  assert.equal(await other.evaluate(() => document.activeElement.id),'post-1');
  await check(other,'inspect');
  const recheck = name => other.locator('#face-editor').getByRole('button',{name,exact:true}).click();
  const inspectB = () => other.getByRole('button',{name:'Inspect B'}).click();
  await recheck('Unsure');
  assert.deepEqual(JSON.parse(await download(other,'#save-both')).followUp,
    {rechecks:[{id:'upper',arrows:[],agreesWithEditor:null}],stillOpen:['upper']});
  await inspectB();
  await recheck('Left');
  assert.match(await read(other,'#note-1'),/Still differs/);
  await other.getByRole('button',{name:'Remove note for B'}).click();
  assert.deepEqual(JSON.parse(await download(other,'#save-both')).followUp,{rechecks:[],stillOpen:['upper']});
  await inspectB();
  await recheck('Right');
  const corrected = JSON.parse(await download(other,'#save-both'));
  assert.deepEqual(corrected.followUp,{rechecks:[{id:'upper',arrows:['right'],agreesWithEditor:true}],stillOpen:[]});
  assert.deepEqual(corrected.rows,joint.rows);
  await other.locator('#invite').click();
  assert.equal(await other.locator('#partner-link').inputValue(),base+'pin.html'+partnerFragment([['straight'],['right']]));
  await check(other,'link-after');
  await other.locator('#restart').click();
  assert.equal(new URL(other.url()).hash,'');
  assert.equal(await other.locator('#reading-table').textContent(),'');
  assert.equal(await other.locator('#partner-link').inputValue(),'');
  await other.setViewportSize({width:320,height:710});
  const edited = JSON.parse(file);
  edited.references = ['PRIVATE_LOCATION'];
  edited.model.readings[1] = {id:'upper',arrows:['left'],provider:PROVIDER,model:MODEL,evidence:'PRIVATE_QUOTE'};
  edited.alternatives = [{invented:999}];
  await sendFile(other,JSON.stringify(edited));
  await waitPartner(other);
  assert.equal(await other.locator('#previous-model').textContent(),'');
  await lock(other,'straight','left');
  assert.deepEqual(await status(other),['match','disputed']);
  assert.match(await read(other,'#previous-model'),/Unverified.*B · Left/);
  const jointFile = await download(other,'#save-both');
  assert(!jointFile.includes('PRIVATE_') && !jointFile.includes('999') && !jointFile.includes('Nemotron'));
  assert.equal(JSON.parse(jointFile).firstSource,'file');
  assert.equal(JSON.parse(jointFile).firstAdded,2);
  await inspectB();
  await check(other,'file-disputed');
  await recheck('Right');
  const correctedFile = JSON.parse(await download(other,'#save-both'));
  assert.deepEqual(correctedFile.followUp.stillOpen,[]);
  assert.deepEqual(correctedFile.rows[1].second,['left']);
  assert.deepEqual(JSON.parse(await download(other,'#save')).yours.readings[1].arrows,['left']);
  await check(other,'file-follow-up');
  await other.locator('#restart').click();
  await sendFile(other,file);
  await waitPartner(other);
  await lock(other,'unsure','left');
  const open = JSON.parse(await download(other,'#save-both'));
  assert.equal(open.secondAdded,null);
  assert.deepEqual(open.review,['path','upper']);
  assert.equal(await read(other,'#reader-totals'),'Count on hold');
  await other.locator('#restart').click();
  await other.locator('.choices').first().locator('[data-dir=right]').click();
  await sendFile(other,'X'.repeat(65_537));
  await other.locator('#partner-error').filter({hasText:'64 KiB'}).waitFor();
  await sendFile(other,file.replace(posts[1].sha256,'0'.repeat(64)));
  await other.locator('#partner-error').filter({hasText:'Acadia'}).waitFor();
  assert.equal(await other.locator('.choice[aria-pressed=true]').count(),1);
  await other.locator('#practice').click();
  await waitPartner(other);
  await other.locator('#partner-exit').click();
  assert.equal(await other.locator('.choice[aria-pressed=true]').count(),1);
  assert(await other.locator('#partner-entry').isVisible());
  await lock(other,'straight','right');
  assert(await other.locator('#crosscheck').isHidden());

  await sender.locator('#restart').click();
  await sender.goto(pageUrl+'#second=practice');
  await waitPartner(sender);
  await lock(sender,'straight','right');
  await check(sender,'practice');
  assert.match(await read(sender,'#reading-source'),/practice partner/i);
  assert.equal(JSON.parse(await download(sender,'#save-both')).firstSource,'practice');
  await sender.locator('#restart').click();
  const inflight = Promise.withResolvers(), resume = Promise.withResolvers();
  await sender.route(root+posts[0].file,async route => {
    inflight.resolve();await resume.promise;
    await route.abort().catch(()=>{});
  },{times:1});
  await sender.locator('#practice').click();
  await inflight.promise;
  await sender.locator('#partner-exit').click();
  resume.resolve();
  await lock(sender,'straight','right');
  assert(await sender.locator('#crosscheck').isHidden());
  await sender.locator('#restart').click();
  await sender.goto(pageUrl+'#second=invalid');
  await sender.locator('#partner-error').filter({hasText:'incomplete'}).waitFor();
  assert(await sender.locator('#partner-entry').isVisible());
  await sender.route(root+posts[0].file,route=>route.fulfill({body:'changed',contentType:'image/jpeg'}));
  await sender.locator('#practice').click();
  await sender.locator('#partner-error').filter({hasText:'verify both'}).waitFor();
  assert(await sender.locator('#partner-active').isHidden());
  assert.deepEqual(errors,[]);
  console.log('PASS',root,'Chromium → WebKit, link, file, practice, same count and opposite turn, editor dispute, unsure hold, fresh solo, file limits, modified image, cancel pending comparison, recheck, undo, export, original readings intact, no outbound uploads. Axe on eight screens, widths 320 / 390 / 1440.');
} finally {
  for (const b of browsers) await b.close();
  if (server) await new Promise(done=>server.close(done));
}
