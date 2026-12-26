import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createAppServer} from '../server.js';
import {createBlankSurvey} from '../src/designer.js';
import {makeReport} from '../src/handoff.js';
const out=process.env.AW_READERS_OUT??'test-results/photo-readers';await mkdir(out,{recursive:true});
const server=createAppServer({apiKey:'',rootDir:process.cwd()+'/dist'});server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch();const rounds=[],errors=[];
async function fresh(){const context=await browser.newContext({viewport:{width:390,height:900}});await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());const page=await context.newPage();page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST')errors.push('Unexpected POST')});await page.goto(base);await page.locator('#action').waitFor();await page.evaluate(()=>document.fonts.ready);return {page,context}}
async function download(page,id){const pending=page.waitForEvent('download');await page.locator(id).click();return JSON.parse(await readFile(await(await pending).path(),'utf8'))}
let packet,original,originalPixels;
try{
 const initial=await fresh();
 if(process.env.AW_LEGACY_PHOTO)packet=JSON.parse(await readFile(process.env.AW_LEGACY_PHOTO,'utf8'));
 else{
  const survey=createBlankSurvey();survey.target='Sala Aurora';survey.plan.nodes[1].label=survey.target;survey.plan.nodes[0].edges={left:{to:'A',meters:2,stairs:false},right:{to:'DEST',meters:18,stairs:false}};const initialReadings=structuredClone(survey.readings);survey.readings.A=['left'];
  const report=makeReport(survey,initialReadings,[{id:'A',source:'New photo'}],[{node:'A',from:[],to:['left'],by:'Manual · New photo'}]);
  const photo=await initial.page.evaluate(async()=>{const {sanitizePhoto}=await import('./src/photo-package.js');const c=document.createElement('canvas');c.width=600;c.height=240;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,240);x.fillStyle='#000';x.font='bold 56px sans-serif';x.fillText('Sala Aurora →',20,130);return sanitizePhoto(c.toDataURL('image/jpeg',.84))});
  packet={format:'arrow-witness-photo-package',version:1,report,photos:[{node:'A',target:survey.target,eventIndex:1,reading:['left'],...photo}]};
 }
 original=structuredClone(packet);
 originalPixels=await initial.page.evaluate(async data=>{const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0));const b=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const x=c.getContext('2d');x.drawImage(b,0,0);b.close();const hash=await crypto.subtle.digest('SHA-256',x.getImageData(0,0,c.width,c.height).data);return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')},original.photos[0].data);
 await initial.context.close();let digest=null,pixels=null;
 for(let round=0;round<3;round++){
  const {page,context}=await fresh();await context.setOffline(true);await page.locator('#plan').click();await page.setInputFiles('#report-file',{name:'handoff.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});await page.locator('#lock-reading').waitFor();
  assert.equal(await page.locator('#blind-photo option').count(),1);assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).visibility),'hidden');
  const pixelHash=await page.locator('#panel-photo').evaluate(async image=>{await image.decode();const bitmap=await createImageBitmap(image);const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;const x=c.getContext('2d');x.drawImage(bitmap,0,0);bitmap.close();const hash=await crypto.subtle.digest('SHA-256',x.getImageData(0,0,c.width,c.height).data);return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('')});
  assert.equal(pixelHash,originalPixels);if(pixels)assert.equal(pixelHash,pixels);else pixels=pixelHash;
  await page.screenshot({path:out+'/reader-'+(round+1)+'-blind.png',fullPage:true});await page.locator('[data-dir=right]').click();await page.locator('#lock-reading').click();assert.match(await page.locator('#panel').innerText(),/reader identity is not verified/);await page.locator('#save-independent').click();await page.locator('#dialog').waitFor({state:'hidden'});
  await page.locator('#receipt').click();packet=await download(page,'#export-photos');assert.equal(packet.version,2);assert.equal(packet.photos.length,1);assert.equal(packet.photos[0].links.length,round+2);if(round>0)assert.equal(packet.photos[0].data,JSON.parse(await readFile(out+'/handoff-1.json','utf8')).photos[0].data);
  if(digest)assert.equal(packet.photos[0].digest,digest);else digest=packet.photos[0].digest;
  assert.ok(packet.report.events.every(e=>e.unverified));await writeFile(out+'/handoff-'+(round+1)+'.json',JSON.stringify(packet,null,2));rounds.push({reader:round+1,photos:packet.photos.length,readingLinks:packet.photos[0].links.length,digest,pixelHash});
  await context.close();
 }
 const {page,context}=await fresh();const legacyActual=process.env.AW_LEGACY_MULTI?JSON.parse(await readFile(process.env.AW_LEGACY_MULTI,'utf8')):null;const validation=await page.evaluate(async ({packet,legacyActual})=>{
  const {readPhotoPackage,storedPhoto,checksum}=await import('./src/photo-package.js');
  const image=packet.photos[0],raw=atob(image.data.split(',')[1]),note='Exif\0\0PRIVATE_NOTE';const len=note.length+2;
  const comment='PRIVATE_COMMENT',commentLength=comment.length+2;const injected=raw.slice(0,2)+String.fromCharCode(255,225,len>>8,len&255)+note+String.fromCharCode(255,254,commentLength>>8,commentLength&255)+comment+raw.slice(2);const clean=await storedPhoto('data:image/jpeg;base64,'+btoa(injected));
  const repeat=await storedPhoto(clean.data);
  const legacy=structuredClone(packet);legacy.version=1;legacy.photos=image.links.slice(0,2).map(link=>({node:image.node,target:image.target,...link,data:image.data,width:image.width,height:image.height,digest:image.digest}));
  const merged=await readPhotoPackage(JSON.stringify(legacy));
  const bad=structuredClone(packet);bad.photos[0].links[1].reading=['back'];let rejects=false;try{await readPhotoPackage(JSON.stringify(bad))}catch{rejects=true}
  const securityRejects=[];for(const invalid of [raw+'PRIVATE_TAIL',raw.slice(0,2)+String.fromCharCode(255,238,0,4,0,0)+raw.slice(2),raw.slice(0,-2)]){try{await storedPhoto('data:image/jpeg;base64,'+btoa(invalid));securityRejects.push(false)}catch{securityRejects.push(true)}}
  const actual=legacyActual?await readPhotoPackage(JSON.stringify(legacyActual)):null;
  return {legacyActualPhotos:actual?.photos.length,legacyActualLinks:actual?.photos[0].links.length,securityRejects,metadataRemoved:!atob(clean.data.split(',')[1]).includes('PRIVATE_NOTE')&&!atob(clean.data.split(',')[1]).includes('PRIVATE_COMMENT'),sameImageBytes:clean.data===image.data,stable:repeat.digest===clean.digest,mergedPhotos:merged.photos.length,mergedLinks:merged.photos[0].links.length,rejects};
 },{packet,legacyActual});if(legacyActual){assert.equal(validation.legacyActualPhotos,1);assert.equal(validation.legacyActualLinks,3)}assert.ok(validation.securityRejects.every(Boolean));assert.ok(validation.metadataRemoved&&validation.sameImageBytes&&validation.stable&&validation.rejects);assert.equal(validation.mergedPhotos,1);assert.equal(validation.mergedLinks,2);await context.close();
 assert.deepEqual(errors,[]);await writeFile(out+'/results.json',JSON.stringify({originalDigest:original.photos[0].digest,originalPixels,rounds,validation,errors},null,2));console.log('Three clean offline readers: one acquisition, four reading links, stable JPEG bytes/digest/pixels; metadata stripping, legacy merge and invalid links passed.');
}finally{await browser.close();await new Promise(r=>server.close(r))}
