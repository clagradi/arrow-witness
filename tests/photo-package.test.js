import test from 'node:test';
import assert from 'node:assert/strict';
import {pier} from '../src/field.js';
import {makeReport} from '../src/handoff.js';
import {readPhotoPackage,checksum,PACKAGE_LIMIT} from '../src/photo-package.js';
const venue=pier();
const report=()=>makeReport(venue,venue.readings,Object.keys(venue.readings).map(id=>({id,source:'Illustrated sample'})),[]);
test('photo envelope limits, unsupported fields and missing pictures fail before decoding or state changes',async()=>{
  const packet={format:'arrow-witness-photo-package',version:1,report:report(),photos:[]};
  await assert.rejects(readPhotoPackage(JSON.stringify(packet)),/between 1 and 12/);
  for(const change of [p=>p.version=2,p=>p.secret='not allowed',p=>p.photos=Array(13).fill({}),p=>p.report.session.survey.target='Other room']){
    const p=structuredClone(packet);change(p);await assert.rejects(readPhotoPackage(JSON.stringify(p)));
  }
  await assert.rejects(readPhotoPackage(' '.repeat(PACKAGE_LIMIT+1)),/8 MB/);
});
test('external URLs, wrong checksum and inconsistent photo-reading positions are rejected',async()=>{
  const data='https://invalid.example/photo.jpg';
  const photo={node:'D',target:'Main Hall',eventIndex:0,reading:['right'],data,width:10,height:10,digest:await checksum(data)};
  const packet={format:'arrow-witness-photo-package',version:1,report:report(),photos:[photo]};
  await assert.rejects(readPhotoPackage(JSON.stringify(packet)),/embedded JPEG/);
  for(const change of [p=>p.digest='bad',p=>p.reading=['left'],p=>p.eventIndex=1,p=>p.target='Other',p=>p.node='G',p=>p.modelText='private prose']){
    const next=structuredClone(packet);change(next.photos[0]);await assert.rejects(readPhotoPackage(JSON.stringify(next)));
  }
});
test('oversized compressed pixel header is rejected before image allocation',async()=>{
  const bytes=Uint8Array.from([255,216,255,192,0,17,8,7,208,7,208,3,1,17,0,2,17,0,3,17,0,255,217]);
  const data='data:image/jpeg;base64,'+Buffer.from(bytes).toString('base64');
  const packet={format:'arrow-witness-photo-package',version:1,report:report(),photos:[{node:'D',target:'Main Hall',eventIndex:0,reading:['right'],data,width:2000,height:2000,digest:await checksum(data)}]};
  await assert.rejects(readPhotoPackage(JSON.stringify(packet)),/1440/);
});
