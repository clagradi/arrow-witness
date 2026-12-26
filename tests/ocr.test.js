import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PHOTOS, PHOTO_CASES} from '../src/photos.js';
import {RECORDED_OCR} from '../src/ocr.js';

const read = file=>readFile(new URL('../'+file,import.meta.url));
const json = async stem=>JSON.parse(await read('docs/ocr/'+stem+'.json'));
const words = s=>' '+s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';

test('every line displayed after a photo decision is from the matching full photo and archived OCR pass',async()=>{
  const results=await json('scores');
  const data={};
  let lines=0;
  for (const [id,photo] of Object.entries(PHOTOS)) {
    const run=await json(id);
    assert.equal(run.sha256,createHash('sha256').update(await read(photo.file)).digest('hex'));
    assert.equal(run.sha256,photo.sha256);
    assert.equal(run.requestCount,1);
    assert.equal(run.file,photo.file);
    assert.equal(run.photo,id);
    data[id]=run.lines.map(line=>line.text);
    lines+=run.lines.length;
  }
  assert.equal(lines,54);
  assert.equal(results.recognizedLineCount,lines);
  assert.deepEqual(Object.keys(RECORDED_OCR),PHOTO_CASES.map(row=>row.id));
  for (const row of PHOTO_CASES) {
    const record = results.cases.find(item=>item.case===row.id);
    const all=data[row.photo];
    const matches=all.flatMap((line,index)=>words(line).includes(words(row.target))?[[index+1,line]]:[]);
    assert.deepEqual(RECORDED_OCR[row.id],{count:all.length,matches});
    assert.deepEqual(matches.map(([n])=>n-1),record.matchingLineIndicesZeroBased);
    assert.equal(record.labelPresent,Boolean(row.expected.length));
    assert.equal(record.singleLineMatch,Boolean(matches.length));
    assert.equal(record.concatenatedLinesMatch,words(all.join(' ')).includes(words(row.target)));
    assert.equal(record.target,row.target);
  }
  assert.deepEqual(RECORDED_OCR['field-01'].matches,[[7,'LONGMIRE'],[11,'LONGMIRE']]);
});
