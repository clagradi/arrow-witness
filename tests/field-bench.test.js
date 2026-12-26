import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { PHOTO_CASES, PHOTOS } from '../src/photos.js';
import { CASES, scoreCase } from '../benchmark/corpus.js';
import { parseOptions, loadFieldImages, summarizeField, main } from '../scripts/benchmark.mjs';

test('field mode selects all real cases separately without relaxing explicit request bounds', () => {
  const defaults = parseOptions([]);
  assert.deepEqual(defaults.ids, CASES.map(row => row.id));
  assert.equal(defaults.live, false);
  const field = parseOptions(['--field']);
  assert.equal(field.live, false);
  assert.equal(field.ids.length, 12);
  assert.deepEqual(field.ids, PHOTO_CASES.map(row => row.id));
  assert.notEqual(field.out, defaults.out);
  assert.equal(new Set(PHOTO_CASES.map(row => row.photo)).size, 4);
  assert.equal(PHOTO_CASES.filter(row => row.expected.length === 0).length, 2);
  assert.ok(PHOTO_CASES.some(row => row.expected.length > 1));
  for (const flags of [['--field', '--sheet'], ['--field', '--live'], ['--field', '--live', '--max-requests=11'], ['--field', '--max-requests=12'], ['--field', '--live', '--max-requests=25']]) {
    assert.throws(() => parseOptions(flags));
  }
  assert.deepEqual(parseOptions([`--only=${PHOTO_CASES[0].id}`, '--field', '--live', '--max-requests=1']).ids, [PHOTO_CASES[0].id]);
  assert.throws(() => parseOptions(['--field', '--only=primary-left']));
});

test('all field readings validate the checksum-matched unchanged original JPEGs', async () => {
  const { images, renderer } = await loadFieldImages(PHOTO_CASES);
  assert.equal(renderer, null);
  assert.equal(images.length, 12);
  for (const [i, image] of images.entries()) {
    assert.equal(image.sha256, PHOTOS[PHOTO_CASES[i].photo].sha256);
    assert.equal(image.data, `data:image/jpeg;base64,${image.bytes.toString('base64')}`);
    assert.equal(image.bytes.readUInt16BE(0), 0xffd8);
  }
  const root = await mkdtemp(join(tmpdir(), 'arrow-field-corrupt-'));
  try {
    const path = join(root, PHOTOS[PHOTO_CASES[0].photo].file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, 'corrupted JPEG');
    await assert.rejects(loadFieldImages([PHOTO_CASES[0]], { root }), /checksum mismatch/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('field reading metrics exclude artificial routes and keep errors distinct from abstention', () => {
  const score = scoreCase({ id: 'absent', expected: [] }, []);
  const { routes, ...reading } = score;
  const summary = summarizeField([{ score: reading, artificialRouteProbe: routes }, { error: { code: 'provider-timeout' } }]);
  assert.equal(summary.readingMetrics.completed, 1);
  assert.equal(summary.readingMetrics.providerErrors, 1);
  assert.equal(summary.readingMetrics.correctAbstentions, 1);
  assert.equal(summary.readingMetrics.exactAccuracy, 1);
  assert.equal('routeProbes' in summary.readingMetrics, false);
  assert.equal(summary.artificialRouteProbe.routeProbes, 2);
  assert.match(summary.artificialRouteProbe.note, /Artificial graph only/);
});

test('field dry run writes a separate provenance report with unmeasured model metrics', async () => {
  const out = await mkdtemp(join(tmpdir(), 'arrow-field-report-'));
  try {
    const report = await main(['--field', `--out=${out}`]);
    assert.equal(report.synthetic, false);
    assert.equal(report.mode, 'dry-run');
    assert.equal(report.attemptedRequests, 0);
    assert.equal(report.maximumRequests, 0);
    assert.equal(report.metrics, null);
    assert.equal(report.artificialRouteProbe, null);
    assert.deepEqual(report.results, []);
  } finally { await rm(out, { recursive: true, force: true }); }
});
