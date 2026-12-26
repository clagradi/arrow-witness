import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { posts, destination, referenceSheet, compareImport, pairReport } from '../src/acadia.js';
import { auditPins, parsePinSheet } from '../src/pin-audit.js';
import { validateReadInput } from '../src/nebius.js';

const digest = data => createHash('sha256').update(data).digest('hex');
test('the three public files keep their identity and fit the reader unchanged',async()=>{
  assert.equal(destination,'Ocean Path');
  assert.equal(new Set(posts.map(p => p.source)).size,3);
  assert.deepEqual(posts.map(p => p.id),['path','upper','lower']);
  for (const p of posts) {
    const bytes=await readFile(p.file);
    assert.equal(digest(bytes),p.sha256);
    assert.ok(p.source.startsWith('https://npgallery.nps.gov/AssetDetail/'));
    const image='data:image/jpeg;base64,'+bytes.toString('base64');
    assert.equal(validateReadInput({image,target:destination}).image,image);
    if(p.large) {
      const highest=await readFile(p.large);
      assert.equal(digest(highest),p.largeHash);
      assert.ok(highest.length > 1048576);
    }
    const [x,y,w,h]=p.marker;
    for(const [x0,y0,width,height] of [p.detail,p.zoom]) {
      assert.ok(x0<=x && y0<=y && x+w<=x0+width && y+h<=y0+height, p.id);
      assert.ok(0<=x0 && x0+width<=p.width && 0<=y0 && y0+height<=p.height);
    }
  }
});

test('the photos share a catalog pin, not a directional reading',()=>{
  const sheet = referenceSheet(true);
  for (const row of sheet.observations) {
    assert.equal(row.lat,44.3593788146973);
    assert.equal(row.lon,-68.2397308349609);
    assert.equal(row.target,'Ocean Path');
  }
  assert.deepEqual(sheet.observations.map(r=>r.arrows),[['straight'],['right'],[]]);
  assert.equal(auditPins(parsePinSheet(JSON.stringify(sheet))).groups[0].status,'review');
  sheet.observations[0].arrows.push('left');
  assert.deepEqual(referenceSheet().observations[0].arrows,['straight']);
});

test('hypothetical import records both what appeared and what disappeared',()=>{
  const pair=referenceSheet().observations;
  const joined=compareImport(pair,'union');
  assert.equal(joined.invented,2);
  assert.deepEqual(joined.rows.map(r=>r.invented),[['right'],['straight']]);
  assert.equal(joined.lost,0);
  const first=compareImport(pair,'first');
  assert.deepEqual(first.rows.map(r=>r.lost),[[],['right']]);
  assert.equal(first.invented,1);
  assert.equal(first.lost,1);
  assert.deepEqual(first.rows[1].assigned,['straight']);
  const kept=compareImport(pair,'separate');
  assert.equal(kept.invented+kept.lost,0);
  assert.deepEqual(kept.rows.map(r=>r.assigned),[['straight'],['right']]);
  kept.rows[0].assigned.pop();
  assert.deepEqual(pair,referenceSheet().observations);
});

test('256 direction pairs agree with an independent edge-by-edge count across three policies',()=>{
  const dirs=['straight','left','right','back'];
  const arrows=mask=>dirs.filter((_,k)=>mask&(1<<k));
  for(let a=0;a<16;a++) for(let b=0;b<16;b++){
    const pair = referenceSheet().observations;
    pair[0].arrows=arrows(a); pair[1].arrows=arrows(b);
    const group=auditPins(pair).groups[0];
    for(const [policy,assigned] of [['separate',[a,b]],['union',[a|b,a|b]],['first',[a,a]]]){
      const result=compareImport(pair,policy);
      if(!a||!b) {
        assert.ok(result.blocked);
        assert.equal(result.invented,null);
        assert.equal(result.lost,null);
        assert.ok(result.rows.every(r=>r.original.join()===r.assigned.join()));
      } else {
        const original=[a,b];
        const assignedCount=(flip)=>assigned.reduce((sum,n,i)=>sum+arrows(flip?(original[i]&~n):(n&~original[i])).length,0);
        assert.equal(result.invented,assignedCount(false));
        assert.equal(result.lost,assignedCount(true));
        if(policy==='union') assert.equal(group.added,result.invented);
        if(policy==='first'){
          assert.equal(group.firstAdded,result.invented); assert.equal(group.firstLost,result.lost);
        }
      }
    }
  }
});

test('never convert an unreadable third post into a known direction',()=>{
  for (const policy of ['separate','union','first']) {
    const result = compareImport(referenceSheet(true).observations,policy);
    assert.equal(result.blocked,true);
    assert.equal(result.invented,null);
    assert.equal(result.lost,null);
    assert.deepEqual(result.rows[2].assigned,[]);
  }
});

test('different locations, destinations and unsupported policies cannot be compared',()=>{
  const pair=referenceSheet().observations;
  assert.throws(()=>compareImport([pair[0]],'union'));
  assert.throws(()=>compareImport(pair,'last'));
  for (const change of [{target:'Beehive'},{lon:pair[0].lon+1e-10}]) {
    assert.throws(()=>compareImport([pair[0],{...pair[1],...change}],'first'));
  }
});

test('the take-home comparison keeps an open reading distinct from no answer or a missing provider',()=>{
  const record={arrows:['left'],text:'private words',evidence:'do not export',model:'fixture',provider:'fixture'};
  const a=pairReport([[],['right']],[null,record]);
  assert.equal(a.yours.status,'review');
  assert.equal(a.model.status,null);
  assert.equal(a.model.readings[0],null);
  assert.deepEqual(a.model.readings[1].arrows,['left']);
  assert.doesNotMatch(JSON.stringify(a),/private words|do not export/);
  const b=pairReport([['left'],['right']],[record,{...record,arrows:[]}]);
  assert.equal(b.yours.status,'split');
  assert.equal(b.model.status,'review');
  assert.deepEqual(a.references,b.references);
  assert.deepEqual(a.alternatives,b.alternatives);
});
