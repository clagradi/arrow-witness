import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
import { CASES, CORPUS_VERSION, scoreCase, summarize } from '../benchmark/corpus.js';
import { PHOTO_CASES, PHOTOS } from '../src/photos.js';
import { createNebiusReader, validateReadInput, MODEL, PROVIDER } from '../src/nebius.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
class UsageError extends Error {}
const HELP = `Arrow Witness sign-reading benchmarks

node scripts/benchmark.mjs [--sheet] [--out=PATH]
  Render and validate all 12 original fixtures locally. No provider requests.

node scripts/benchmark.mjs --live --max-requests=12 [--only=ID,ID] [--sheet]
  Make at most the explicitly supplied number of billable Nebius attempts.
  Requires NEBIUS_API_KEY in this process environment. Never supply it as a flag.
  Sequential requests, 11 seconds apart, no retries, at most 512 completion
  tokens per attempt. The provider may also bill image/input tokens.
  A request limit does not guarantee a monetary ceiling. Configure the provider
  account's budget before live use. Error or timed-out requests may be billable.

node scripts/benchmark.mjs --field [--out=PATH]
  Validate the four field JPEGs and checksums locally. No provider requests.
  Uses a separate public-development field corpus; never combines synthetic scores.
  Add --live and an explicit --max-requests bound to measure model readings.

Options
  --field           Use real photographs; incompatible with --sheet.
  --only=ID,ID       Select corpus IDs in the listed order, without duplicates.
  --out=PATH         Artifact directory. Default test-results/benchmark or test-results/field-benchmark.
  --sheet           Also save a labelled contact-sheet.png for human review.
  --executable=PATH  Chromium executable, e.g. your existing Chrome binary.
  --help            Print this usage without rendering or contacting a provider.
`;

export function parseOptions(args) {
  const options = { live: false, field: false, sheet: false, out: join(ROOT, 'test-results/benchmark') };
  const seen = new Set();
  for (const arg of args) {
    const [flag, ...parts] = arg.split('=');
    const value = parts.join('=');
    if (seen.has(flag)) throw new UsageError(`Duplicate option ${flag}.`);
    seen.add(flag);
    if (flag === '--live' && !parts.length) options.live = true;
    else if (flag === '--field' && !parts.length) options.field = true;
    else if (flag === '--sheet' && !parts.length) options.sheet = true;
    else if (flag === '--help' && !parts.length) options.help = true;
    else if (flag === '--out' && value) options.out = resolve(value);
    else if (flag === '--executable' && value) options.executable = value;
    else if (flag === '--only' && value) {
      options.ids = value.split(',');
    } else if (flag === '--max-requests' && /^[1-9][0-9]*$/u.test(value) && Number(value) <= 24) options.maxRequests = Number(value);
    else throw new UsageError(`Unknown or invalid option ${flag}. Use --help.`);
  }
  const corpus = options.field ? PHOTO_CASES : CASES;
  options.ids ??= corpus.map(row => row.id);
  if (new Set(options.ids).size !== options.ids.length || options.ids.some(id => !corpus.some(row => row.id === id))) {
    throw new UsageError('--only must list unique known corpus IDs.');
  }
  if (options.field && !seen.has('--out')) options.out = join(ROOT, 'test-results/field-benchmark');
  if (options.help) return options;
  if (options.field && options.sheet) throw new UsageError('--field cannot be combined with --sheet.');
  if (options.live && !options.maxRequests) throw new UsageError('Live use requires an explicit --max-requests=1..24.');
  if (!options.live && options.maxRequests) throw new UsageError('--max-requests applies only together with --live.');
  if (options.live && options.ids.length > options.maxRequests) {
    throw new UsageError('The selected corpus exceeds --max-requests. Increase the bound or select fewer IDs with --only.');
  }
  return options;
}

async function render(fixtures, options) {
  const assets = {
    '/board.js': ['text/javascript', await readFile(join(ROOT, 'src/board.js'))],
    '/archivo.woff2': ['font/woff2', await readFile(join(ROOT, 'public/fonts/archivo.woff2'))],
    '/': ['text/html', Buffer.from(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Arrow Witness benchmark</title>
<style>@font-face{font-family:Archivo;src:url('/archivo.woff2') format('woff2');font-weight:100 900}body{margin:0;padding:24px;background:#eff3ee;color:#153237;font-family:Archivo,sans-serif}h1{font-size:30px;margin:0 0 8px}p{margin:0 0 22px;font-size:15px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}article{background:white;border:1px solid #becbc6;padding:10px;border-radius:8px}img{width:100%;height:auto;display:block}h2{font-size:16px;margin:8px 0 4px}small{font-size:12px;line-height:1.5;display:block}</style>
<h1>Arrow Witness · synthetic development corpus</h1><p>Original illustrated signs. Labels below each image never enter a provider request.</p><div class="grid"></div></html>`)],
  };
  const server = createServer((request, response) => {
    const asset = request.method === 'GET' && Object.hasOwn(assets, request.url) && assets[request.url];
    if (!asset) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'content-type': asset[0], 'cache-control': 'no-store' }).end(asset[1]);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ ...(options.executable ? { executablePath: options.executable } : {}), headless: true });
    const context = await browser.newContext({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1, locale: 'en-GB', timezoneId: 'UTC', colorScheme: 'light', reducedMotion: 'reduce' });
    const page = await context.newPage();
    const external = [];
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push('blocked');
      return route.abort();
    });
    await page.goto(origin);
    await page.evaluate(async () => { await document.fonts.load('780 92px Archivo'); await document.fonts.ready; });
    const rendered = await page.evaluate(async fixtures => {
      const { specimen } = await import('/board.js');
      const rows = [];
      for (const fixture of fixtures) {
        // Same backdrop for every case. The filename and ground truth are outside the pixels.
        const source = specimen('K', fixture.drawn, fixture.panelTarget);
        const image = new Image();
        image.src = source;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 1000; canvas.height = 556;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        if (fixture.variant === 'cover-arrow' || fixture.variant === 'cover-label') {
          context.save();
          context.transform(1, -.042, -.011, 1, 0, 22);
          context.fillStyle = '#26363a';
          if (fixture.variant === 'cover-arrow') context.fillRect(684, 133, 201, 163);
          else context.fillRect(129, 153, 525, 127);
          context.restore();
        } else if (fixture.variant === 'degraded') {
          const small = document.createElement('canvas');
          small.width = 250; small.height = 139;
          small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = 'high';
          context.drawImage(small, 0, 0, canvas.width, canvas.height);
          context.fillStyle = '#f3f0e52b';
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        const data = canvas.toDataURL('image/jpeg', fixture.variant === 'degraded' ? .68 : .89);
        const tile = document.createElement('article');
        const picture = document.createElement('img'); picture.src = data; picture.alt = 'Generated sign fixture';
        const title = document.createElement('h2'); title.textContent = fixture.id;
        const label = document.createElement('small');
        label.textContent = `Request: ${fixture.target} · Expected: ${fixture.expected.length ? fixture.expected.join(' + ') : 'abstain'}`;
        const note = document.createElement('small'); note.textContent = fixture.description;
        tile.append(picture, title, label, note); document.querySelector('.grid').append(tile);
        rows.push({ id: fixture.id, data });
      }
      await Promise.all([...document.images].map(image => image.decode()));
      return rows;
    }, fixtures);
    if (external.length) throw new Error('The renderer attempted an unexpected external request.');
    await mkdir(options.out, { recursive: true });
    for (const row of rendered) {
      const fixture = fixtures.find(f => f.id === row.id);
      validateReadInput({ image: row.data, target: fixture.target });
      row.bytes = Buffer.from(row.data.split(',')[1], 'base64');
      row.sha256 = sha256(row.bytes);
      await writeFile(join(options.out, `${row.id}.jpg`), row.bytes);
    }
    if (options.sheet) await page.screenshot({ path: join(options.out, 'contact-sheet.png'), fullPage: true });
    return {
      images: rendered,
      renderer: {
        browser: browser.version(), viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1,
        locale: 'en-GB', timezone: 'UTC', dimensions: [1000, 556], format: 'jpeg',
        sourceSha256: sha256(assets['/board.js'][1]), fontSha256: sha256(assets['/archivo.woff2'][1]),
        externalRequests: 0,
      },
    };
  } finally {
    await browser?.close();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

export async function loadFieldImages(fixtures, { root = ROOT } = {}) {
  const loaded = new Map();
  const images = [];
  for (const fixture of fixtures) {
    const photo = PHOTOS[fixture.photo];
    if (!photo || !/^public\/signs\/[a-z0-9-]+\.jpg$/u.test(photo.file)) {
      throw new UsageError('Field photo must reference a local public/signs JPEG.');
    }
    let original = loaded.get(fixture.photo);
    if (!original) {
      const bytes = await readFile(join(root, photo.file));
      const digest = sha256(bytes);
      if (digest !== photo.sha256) throw new UsageError(`Field photo checksum mismatch: ${fixture.photo}.`);
      original = { bytes, sha256: digest, data: `data:image/jpeg;base64,${bytes.toString('base64')}` };
      loaded.set(fixture.photo, original);
    }
    // Validate the unaltered Commons JPEG bytes and the destination.
    validateReadInput({ image: original.data, target: fixture.target });
    images.push({ id: fixture.id, ...original });
  }
  return { images, renderer: null };
}

export function summarizeField(results) {
  const aggregate = summarize(results.map(row => row.score ? {
    ...row, score: { ...row.score, routes: row.artificialRouteProbe },
  } : row));
  const { routeProbes, unjustifiedArrivals, missedArrivals, ...readingMetrics } = aggregate;
  return {
    readingMetrics,
    artificialRouteProbe: {
      note: 'Artificial graph only; not a route, accessibility or navigation validation at photographed locations.',
      routeProbes, unjustifiedArrivals, missedArrivals,
    },
  };
}

export async function main(args = process.argv.slice(2)) {
  const options = parseOptions(args);
  if (options.help) { console.log(HELP); return; }
  const corpus = options.field ? PHOTO_CASES : CASES;
  const fixtures = options.ids.map(id => corpus.find(row => row.id === id));
  // Check credential readiness before launching Chromium. Never print the key.
  const reader = options.live ? createNebiusReader() : null;
  if (options.live && !reader.ready) throw new UsageError('NEBIUS_API_KEY is missing or unusable. No provider request was made.');
  if (options.live) console.log(`LIVE: at most ${fixtures.length} billable attempts, one at a time; no retries; at most 512 completion tokens each. Input/image tokens and failed attempts may also be billed.`);
  const { images, renderer } = options.field ? await loadFieldImages(fixtures) : await render(fixtures, options);
  await mkdir(options.out, { recursive: true });
  const manifest = {
    corpusVersion: options.field ? 'field-1' : CORPUS_VERSION, synthetic: !options.field, split: 'public-development',
    note: options.field ? 'Original real-world photographs; public development cases, not an unseen or independent model test. Multiple targets share images.' : 'Generated illustrations from src/board.js; no real-camera validation or unseen test split.',
    renderer,
    fixtures: fixtures.map(fixture => {
      const image = images.find(row => row.id === fixture.id);
      return { ...fixture, ...(options.field ? { provenance: PHOTOS[fixture.photo] } : {}), file: options.field ? PHOTOS[fixture.photo].file : `${fixture.id}.jpg`, imageSha256: image.sha256, bytes: image.bytes.length };
    }),
  };
  await writeFile(join(options.out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const results = [];
  const report = {
    mode: options.live ? 'live' : 'dry-run', corpusVersion: options.field ? 'field-1' : CORPUS_VERSION, synthetic: !options.field,
    model: MODEL, provider: PROVIDER, createdAt: new Date().toISOString(),
    manifestSha256: sha256(JSON.stringify(manifest)),
    attemptedRequests: 0, maximumRequests: options.live ? options.maxRequests : 0,
    inputAndOutputCost: 'Not measured. Provider account billing is authoritative.',
    results,
  };
  const persist = async () => {
    // Dry runs leave metrics null. Renderer success is never advertised as model accuracy.
    if (options.field) {
      const summary = options.live ? summarizeField(results) : null;
      report.metrics = summary?.readingMetrics ?? null;
      report.artificialRouteProbe = summary?.artificialRouteProbe ?? null;
    } else report.metrics = options.live ? summarize(results) : null;
    await writeFile(join(options.out, options.live ? 'live-results.json' : 'dry-run.json'), JSON.stringify(report, null, 2) + '\n');
  };
  if (!options.live) {
    await persist();
    console.log(`DRY RUN: ${images.length} JPEG readings ${options.field ? 'checksum-verified and validated from original photographs' : 'rendered and validated'}; 0 provider requests; model accuracy unmeasured.`);
    console.log(`Artifacts: ${options.out}`);
    return report;
  }
  for (const fixture of fixtures) {
    if (report.attemptedRequests >= options.maxRequests) break;
    if (report.attemptedRequests) await sleep(11_000);
    const image = images.find(row => row.id === fixture.id);
    const started = performance.now();
    report.attemptedRequests += 1;
    try {
      // Deliberately pass only the destination label and isolated image.
      const reading = await reader.read({ target: fixture.target, image: image.data });
      const score = scoreCase(fixture, reading.arrows);
      const row = { id: fixture.id, imageSha256: image.sha256, elapsedMs: Math.round(performance.now() - started), score };
      if (options.field) { row.artificialRouteProbe = score.routes; delete score.routes; }
      results.push(row);
      console.log(`${fixture.id}: ${results.at(-1).score.outcome}`);
    } catch (error) {
      // Restrict logs to adapter-controlled codes. Never serialize arbitrary exception bodies.
      const known = typeof error.code === 'string' && /^[a-z-]{1,48}$/u.test(error.code);
      const code = known ? error.code : 'benchmark-error';
      results.push({ id: fixture.id, imageSha256: image.sha256, elapsedMs: Math.round(performance.now() - started), error: { code } });
      console.log(`${fixture.id}: ${code}`);
    }
    await persist();
    // Authentication, budget or provider incompatibility requires investigation, not more billable attempts.
    if (results.at(-1).error) break;
  }
  console.log(JSON.stringify(report.metrics));
  console.log(`Artifacts: ${options.out}`);
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    // Includes no provider request/response, credential, local stack or environment values.
    console.error(error instanceof UsageError ? error.message : 'Benchmark stopped. Check local Chromium installation, output permissions and provider configuration.');
    process.exitCode = 1;
  });
}
