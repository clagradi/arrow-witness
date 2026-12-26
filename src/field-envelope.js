import { makeReport } from './handoff.js';
import { storedPhoto, makePhotoPackage, readPhotoPackage } from './photo-package.js';
import { PHOTOS, PHOTO_CASES } from './photos.js';

// The trail photograph is real. This graph, the miss and all walk lengths are
// deliberately staged. No model output or trail condition is asserted here.
export const sample = PHOTO_CASES.find(task => task.id === 'field-01');
export const credit = PHOTOS[sample.photo];

export function exerciseReport() {
  const edge = (to, meters) => ({to, meters, stairs:false});
  const survey = {
    version: 1, title: 'Training hall · fictional walk', target: sample.target,
    plan: {
      goal: 'EXIT',
      nodes: [
        {id:'A',label:'Entrance',edges:{left:edge('EXIT',24),right:edge('B',8)}},
        {id:'B',label:'Return passage',edges:{straight:edge('A',8)}},
        {id:'EXIT',label:sample.target,edges:{}}
      ],
      starts: [
        {id:'walk',label:'Standard walk',node:'A',stepFree:false},
        {id:'ramp',label:'Step-free walk',node:'A',stepFree:true}
      ]
    },
    readings:{A:['left'],B:['straight']}
  };
  return makeReport(survey,survey.readings,[
    {id:'A',sourceCode:'photo',imported:true},{id:'B',sourceCode:'plan',imported:true}
  ],[]);
}

// Build the exact exchange that two browsers use. Neither the previous walk
// totals nor a recommended answer is supplied to the blind view.
export async function exampleHandoff(signal) {
  const response = await fetch('./'+credit.file,{signal});
  if (!response.ok) throw Error('Could not load the exercise photograph.');
  const raw = await response.arrayBuffer();
  const sha = await crypto.subtle.digest('SHA-256',raw);
  const bytes = a => Array.from(new Uint8Array(a));
  if (bytes(sha).map(n=>n.toString(16).padStart(2,'0')).join('') !== credit.sha256)
    throw Error('The saved photograph does not match the exercise. Reload to try again.');
  const encoded = await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('Could not open this exercise photo.'));
    reader.readAsDataURL(new Blob([raw],{type:'image/jpeg'}));
  });
  const clean = await storedPhoto(encoded);
  const report = exerciseReport();
  const packet = await makePhotoPackage(report,[{
    node:'A',target:sample.target,eventIndex:0,reading:['left'],...clean
  }]);
  return readPhotoPackage(JSON.stringify(packet));
}
