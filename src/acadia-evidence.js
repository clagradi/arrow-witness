// This digest pins the local record for the replay. It is not a provider signature.
import { posts, destination, referenceSheet, compareImport } from './acadia.js';
import { auditPins } from './pin-audit.js';

export const evidenceDigest='3097db480080c2eb7034a4a242451b3ebffe2e664322836d3eab71285bd1874d';
export const evidenceFile='public/acadia-trial.json';
export const inputFile=(post, view)=>view==='full'?post.file:'public/signs/acadia-'+post.id+'-post.jpg';
const bytesHash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
  n=>n.toString(16).padStart(2,'0')).join('');

export async function inspectEvidence(bytes) {
  if(await bytesHash(bytes)!==evidenceDigest) throw Error('Unexpected recording');
  const data=JSON.parse(new TextDecoder().decode(bytes));
  if(data.target!==destination || data.runs.length!==2) throw Error('Unexpected exercise');
  const stats=data.runs.map((run,i)=>{
    if(run.view!==['full','post'][i] || run.readings.length!==posts.length) throw Error('Missing trial');
    let input=0, output=0, matches=0, directions=0;
    run.readings.forEach((row,index)=>{
      const p=posts[index];
      if(row.id!==p.id || (i===0?row.sha256:row.sourceSha256)!==p.sha256 ||
        (i===1 && (row.rectangle.join(',')!==p.detail.join(',') || row.scale!==3))) throw Error('Photo identity changed');
      input+=row.usage.input;
      output+=row.usage.output;
      if(row.draft.length===p.reference.length && p.reference.every(d=>row.draft.includes(d))) matches++;
      if(row.draft.length) directions++;
    });
    return {input,output,matches,directions};
  });
  return {data,stats};
}

export async function checkInput(bytes,row) {
  if(bytes.byteLength!==row.bytes || await bytesHash(bytes)!==row.sha256) throw Error('Input changed');
}

// A reviewer may resolve the unanswered A from the disclosed editor reading.
// Keep B as returned by the reader. Including C puts the group back on hold.
export function reviewPair(record,{checkA=false,includeC=false}={}) {
  const observations=referenceSheet(includeC).observations.map((p,i)=>({
    ...p,arrows:[...(i===0 && checkA ? p.arrows : record.runs[1].readings[i].draft)],
  }));
  const {status}=auditPins(observations).groups[0];
  const union=compareImport(observations,'union');
  return {observations,status,added:union.invented};
}
