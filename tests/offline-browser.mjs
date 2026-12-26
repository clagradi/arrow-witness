import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';
import { posts, referenceSheet } from '../src/acadia.js';
import { parsePartner, partnerFragment } from '../src/acadia-partner.js';

const dir = resolve(process.argv[2] || 'field-copy');
const out = resolve('test-results/field');
await mkdir(out,{recursive:true});
const hash = data => createHash('sha256').update(data).digest('hex');
const manifest = await readFile(join(dir,'SHA256SUMS'),'utf8');
for (const name of ['Arrow-Witness.html','Practice-Reader.json']) {
  const blob = await readFile(join(dir,name));
  assert(manifest.split('\n').includes(hash(blob)+'  '+name));
}
const sample = await readFile(join(dir,'Practice-Reader.json'),'utf8');
assert.deepEqual(parsePartner(sample).answers,[['straight'],['left']]);
const copy = join(out,'Field copy with spaces.html');
await copyFile(join(dir,'Arrow-Witness.html'),copy);
const url = pathToFileURL(copy).href;
const error = [], requests = [];
async function visitor(engine,width,fn) {
  const b = await engine.launch();
  try {
    const ctx = await b.newContext({offline:true, acceptDownloads:true,
      viewport:{width,height:width>600?945:810},serviceWorkers:'block'});
    const p = await ctx.newPage();
    p.setDefaultTimeout(7000);
    p.on('pageerror',e=>error.push(e.message.slice(0,200)));
    p.on('console',m=>{ if(m.type()==='error') error.push(m.text().slice(0,160)); });
    p.on('request',r=>{
      if(!['file:','data:','blob:'].includes(new URL(r.url()).protocol)||r.method()!=='GET') requests.push(r.url().slice(0,140));
    });
    await p.goto(url);
    assert.deepEqual(error,[]);
    await p.locator('#pair .choices').nth(1).waitFor();
    assert(await p.locator('.field-label').isVisible());
    await p.evaluate(()=>document.fonts.ready.then(()=>true));
    const fits = async label=>{
      assert(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),label);
      assert.equal((await p.locator('#image-error').textContent()).trim(),'');
      assert(await p.evaluate(()=>getComputedStyle(document.body).fontFamily.includes('Archivo')));
      // WebKit's Playwright screenshot hook appends an untrusted inline stylesheet.
      // Keep the CSP enforced in both engines and capture only Chromium here.
      if(engine===chromium) await p.screenshot({path:join(out,engine.name()+'-'+width+'-'+label+'.png')});
    };
    const download = async id=>{
      const [d] = await Promise.all([p.waitForEvent('download'),p.locator(id).click()]);
      const data = await readFile(await d.path(),'utf8');
      assert(!/file:|data:image|\/Users\/|\/Volumes\//.test(data));
      return data;
    };
    const choose = (index,name)=>p.locator('#pair .choices').nth(index).locator('[data-dir="'+name+'"]').click();
    const compare = async(a,b)=>{
      await choose(0,a);
      await choose(1,b);
      await p.locator('#lock').click();
      await p.locator('#reveal').waitFor();
      assert(await p.locator('#connected').isHidden());
    };
    const load = async data=>{
      await p.locator('#partner-file').setInputFiles({name:'Reader.json',mimeType:'application/json',buffer:Buffer.from(data)});
      await p.locator('#partner-status').filter({hasText:'hidden until'}).waitFor();
      assert.equal(await p.locator('.choice[aria-pressed=true]').count(),0);
      assert.equal(await p.locator('#reading-table').textContent(),'');
    };
    const bytesVerified = async(index,expected)=>{
      const actual = await p.locator('svg.photo image').nth(index).evaluate(async el=>{
        const src = el.getAttribute('href');
        const i = new Image();
        i.src = src;
        await i.decode();
        const raw = Uint8Array.from(atob(src.split(',')[1]),s=>s.charCodeAt(0));
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(n=>n.toString(16).padStart(2,'0')).join('');
      });
      assert.equal(actual,expected);
    };
    await fits('start');
    await fn({p,fits,download,choose,compare,load,bytesVerified});
    assert.deepEqual(error,[]);assert.deepEqual(requests,[]);
    console.log(engine.name(),width,'passed');
  } finally {await b.close()}
}

let original;
await visitor(chromium,1366,async({p,compare,download,fits,bytesVerified})=>{
  for (const [i,photo] of posts.slice(0,2).entries()) {
    await bytesVerified(i,photo.sha256);
    await p.locator('#pair [data-mode=zoom]').nth(i).click();
    await bytesVerified(i,photo.largeHash);
  }
  await compare('straight','left');
  original=await download('#save');
  assert.deepEqual(JSON.parse(original).yours,JSON.parse(sample).yours);
  await p.locator('#invite').click();
  assert.equal(await p.locator('#partner-link').inputValue(),
    'https://clagradi.github.io/arrow-witness/pin.html'+partnerFragment([['straight'],['left']]));
  await p.locator('#third summary').click();
  await p.locator('#third-photo svg.photo').waitFor();
  await bytesVerified(2,posts[2].sha256);
  assert.deepEqual(JSON.parse(await download('#sample')),referenceSheet(true));
  await p.locator('#survey summary').click();
  await p.locator('#audit').click();
  assert.match(await p.locator('#totals').textContent(),/2 unsupported/);
  await p.locator('#reading input[value=left]').check();
  await p.locator('#apply-reading').click();
  assert.match(await p.locator('#totals').textContent(),/4 unsupported/);
  await p.locator('#undo-reading').click();
  await p.locator('#notices summary').click();
  await fits('expanded');
});

await visitor(webkit,390,async({p,load,compare,download,fits})=>{
  await load(original);
  await compare('straight','right');
  assert.match(await p.locator('#total-note').innerText(),/opposite turns/);
  const review = JSON.parse(await download('#save-both'));
  assert.equal(review.firstSource,'file');
  assert.deepEqual(review.review,['upper']);
  await p.getByRole('button',{name:'Inspect B'}).click();
  await p.locator('#face-editor').getByRole('button',{name:'Right',exact:true}).click();
  const after = JSON.parse(await download('#save-both'));
  assert.deepEqual(after.rows,review.rows);
  assert.deepEqual(after.followUp.stillOpen,[]);
  await fits('recheck');
  await p.locator('#restart').click();
  await load(sample);
  await compare('unsure','left');
  assert.equal(JSON.parse(await download('#save-both')).secondAdded,null);
});

await visitor(chromium,320,async({p,choose,compare,download,fits})=>{
  await choose(0,'straight');await choose(1,'left');
  await p.locator('#pass-device').click();await p.locator('#hide-device').click();
  await p.locator('#device-ready').waitFor();
  await fits('ready');
  await p.locator('#begin-device').click();
  assert.equal(p.url(),url);
  assert.equal(await p.locator('.choice[aria-pressed=true]').count(),0);
  await compare('straight','right');
  const pair=JSON.parse(await download('#save-both'));
  assert.equal(pair.firstSource,'device');
  assert.deepEqual(pair.review,['upper']);
  assert.deepEqual(pair.rows[1].first,['left']);
  assert.deepEqual(pair.rows[1].second,['right']);
  await fits('together');
  await p.locator('#restart').click();
  await p.locator('#practice').click();
  await p.locator('#partner-status').filter({hasText:'hidden until'}).waitFor();
  await compare('straight','right');
  assert.equal(JSON.parse(await download('#save-both')).firstSource,'practice');
});
await writeFile(join(out,'checks.json'),JSON.stringify({error,requests,photos:5,sha256:hash(await readFile(copy))},null,2)+'\n');
console.log('PASS offline, 5 photo checks, local survey, device pass, practice and Chromium to WebKit transfer. No outgoing requests.');
