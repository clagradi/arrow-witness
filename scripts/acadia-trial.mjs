// Compare this app's actual seeing and grouping decisions on a fixed public triplet.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { posts, destination, referenceSheet } from '../src/acadia.js';
import { inspectEvidence, evidenceFile, inputFile, checkInput } from '../src/acadia-evidence.js';
import { auditPins } from '../src/pin-audit.js';
import { createNebiusReader, MODEL, PROVIDER, ReadError, validateReadInput } from '../src/nebius.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const help = 'npm run acadia                  Validate all three photographs offline.\n' +
  'npm run acadia -- --live --max-requests=3    Use your server key for up to three billable readings. No retries.\n' +
  'Append --post to use the verified Post view of each sign instead of the full photo.';
const same = (left, right) => left.length === right.length && left.every(d => right.includes(d));

// Fixed in the shipped viewer before this experiment. Use the same medium
// source in both conditions. No markers, editor labels or reference arrows.
export function postFrame(bytes, photo) {
  const [x,y,w,h] = photo.detail;
  const vf = 'crop=' + w + ':' + h + ':' + x + ':' + y + ':exact=1,scale=iw*3:ih*3:flags=lanczos';
  const result = spawnSync('ffmpeg',['-nostdin','-v','error','-f','image2pipe','-c:v','mjpeg','-i','pipe:0',
    '-vf',vf,'-frames:v','1','-pix_fmt','yuvj444p','-q:v','2','-f','image2pipe','-c:v','mjpeg','pipe:1'],
    {input:bytes,maxBuffer:2_097_152,timeout:10_000});
  if (result.status !== 0 || !result.stdout?.length) throw Error('Cannot prepare Post view. Check FFmpeg.');
  return result.stdout;
}

async function checkedPhotos(folder, frame) {
  const record = frame==='post' ? (await inspectEvidence(await readFile(join(folder,evidenceFile)))).data : null;
  return Promise.all(posts.map(async (photo,index) => {
    const source = await readFile(join(folder, photo.file));
    if (sha(source) !== photo.sha256) throw Error('Photo checksum mismatch for ' + photo.id);
    const bytes = record ? await readFile(join(folder,inputFile(photo,frame))) : source;
    if(record) await checkInput(bytes,record.runs[1].readings[index]);
    const input = validateReadInput({ target: destination, image: 'data:image/jpeg;base64,' + bytes.toString('base64') });
    return { input, record: { id: photo.id, source: photo.source, sha256: sha(bytes), bytes: bytes.length,
      ...(frame==='post' ? {sourceSha256:photo.sha256, rectangle:photo.detail, scale:3} : {}),
      editor: [...photo.reference], state: 'unread', draft: null, agrees: null } };
  }));
}

function group(readings) {
  const observations = referenceSheet(true).observations.slice(0, readings.length);
  const items = observations.map((o, i) => ({ ...o, arrows: readings[i] }));
  const { status, added } = auditPins(items).groups[0];
  return { status, arrowsAddedByUnion: added };
}

// Score the same two posts before and after the ambiguous third photograph.
// A missing provider response must never appear as an intentional abstention.
function summarize(rows) {
  const done = rows.filter(r => r.state === 'read');
  const complete = done.length === rows.length;
  const firstTwo = rows.slice(0, 2);
  const compare = items => ({
    editor: group(items.map(r => r.editor)),
    model: items.every(r => r.state === 'read') ? group(items.map(r => r.draft)) : null,
  });
  const usage = complete && done.every(r => r.usage)
    ? done.reduce((u, r) => ({input:u.input+r.usage.input, output:u.output+r.usage.output}), {input:0,output:0})
    : null;
  return {
    completed: done.length, exactSets: complete ? done.filter(r => r.agrees).length : null,
    unsupported: complete ? done.filter(r => r.draft.some(d => !r.editor.includes(d))).map(r => r.id) : null,
    withheld: complete ? done.filter(r => !r.draft.length && r.editor.length).map(r => r.id) : null,
    pair: compare(firstTwo), withUnclearPost: compare(rows), usage,
  };
}

export async function runAcadia({live=false, apiKey, fetchImpl, folder=root, frame='full', save=async () => {}} = {}) {
  if (!['full','post'].includes(frame)) throw Error('Unknown image frame.');
  const mode = !live ? 'offline' : fetchImpl ? 'simulation' : 'live';
  const reader = live ? createNebiusReader({apiKey, fetchImpl, timeoutMs:30_000}) : null;
  if (live && !reader.ready) throw Error('Missing NEBIUS_API_KEY. No request sent.');
  const images = await checkedPhotos(folder, frame);
  const readings = images.map(p => p.record);
  const report = {
    version: 1, mode, frame, startedUTC: new Date().toISOString(), provider: PROVIDER, model: MODEL,
    target: destination, plan: 'Acadia A, B and C in order. Separate prompts. No retries.',
    limits: 'Editor interpretations of three public photos. No navigation or general accuracy claim.',
    attempted: 0, readings,
  };
  async function snapshot() {
    report.summary = summarize(readings);
    await save(structuredClone(report));
  }
  await snapshot(); // Confirm local storage works before spending any credit.
  if (!live) return report;
  for (const { record, input } of images) {
    if (mode === 'live' && report.attempted) await pause(11_000);
    report.attempted++;
    record.state = 'pending';
    await snapshot();
    const start = performance.now();
    try {
      const reading = await reader.read(input, {includeUsage:true});
      record.state = 'read';
      record.draft = reading.arrows;
      record.agrees = same(record.editor, record.draft);
      record.usage = reading.usage;
    } catch (error) {
      record.state = 'failed';
      record.error = error instanceof ReadError ? error.code : 'read-failed';
      if (error instanceof ReadError && error.rejected) record.rejected = error.rejected;
    }
    record.elapsedMs = Math.round(performance.now()-start);
    await snapshot();
    if (record.state === 'failed') break;
  }
  return report;
}

export async function main(args) {
  if (args.length === 1 && args[0] === '--help') {console.log(help); return;}
  const frame = args.includes('--post') ? 'post' : 'full';
  if (frame==='post') {
    args = args.slice();
    args.splice(args.indexOf('--post'),1);
  }
  const live = args.length === 2 && args.includes('--live') && args.includes('--max-requests=3');
  if (args.length && !live) throw Error(help);
  const output = join(root, 'test-results');
  await mkdir(output, {recursive:true});
  const dir = await mkdtemp(join(output,'acadia-' + (live ? 'live-' : 'offline-')));
  const path = join(dir,'readings.json');
  const report = await runAcadia({live, frame, save: report => writeFile(path, JSON.stringify(report,null,2)+'\n')});
  console.log(path);
  console.log(report.mode, report.attempted, 'attempts,', report.summary.completed, 'readings.');
  if (live && report.summary.completed !== posts.length) {
    throw Error('Stopped after ' + report.readings.find(r => r.state === 'failed')?.error + '. Inspect receipt before retrying.');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
