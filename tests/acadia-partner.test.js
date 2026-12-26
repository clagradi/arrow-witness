import test from 'node:test';
import assert from 'node:assert/strict';
import { pairReport, referenceSheet } from '../src/acadia.js';
import { MODEL, PROVIDER } from '../src/nebius.js';
import { parsePartner, partnerFragment, readFragment, comparePartner } from '../src/acadia-partner.js';

const correct = () => referenceSheet().observations.map(row => [...row.arrows]);
const report = () => pairReport(correct(), [null, null]);
const parse = value => parsePartner(JSON.stringify(value));
const draft = arrows => ({ arrows, model: MODEL, provider: PROVIDER });

test('original reports reopen with optional, partial and complete current model readings', () => {
  for (const drafts of [[null, null], [null, draft([])], [draft(['back', 'left']), draft(['right'])]]) {
    const result = parse(pairReport(correct(), drafts));
    assert.deepEqual(result, { kind: 'file', answers: correct(), drafts: drafts.map(row => row
      ? draft(['left', 'right', 'straight', 'back'].filter(a => row.arrows.includes(a))) : null) });
  }
  const withoutModel = report();
  delete withoutModel.model;
  assert.deepEqual(parse(withoutModel).drafts, [null, null]);
});

test('untrusted metadata, references, summaries, model prose and prototype keys disappear', () => {
  const value = pairReport([[], ['left']], [draft(['right']), null]);
  value.references = [{ id: 'upper', arrows: ['left'], lat: 0 }];
  value.alternatives = { invented: 999, url: 'https://untrusted.invalid/' };
  value.yours.status = '<script>unsafe</script>';
  value.yours.readings[0].text = 'private words';
  value.model.readings[0].evidence = 'private evidence';
  value.model.status = 'fake';
  value.extra = 'private words';
  const text = JSON.stringify(value).replace('"version":1', '"__proto__":{"polluted":true},"version":1');
  assert.deepEqual(parsePartner(text), { kind: 'file', answers: [[], ['left']], drafts: [draft(['right']), null] });
  assert.equal({}.polluted, undefined);
});

test('files require the correct version, exercise, ordered photo identities and exact catalog sources', () => {
  const mutations = [
    r => { r.version = '1'; }, r => { r.exercise = 'Ocean Path'; },
    r => { r.sources.reverse(); }, r => { r.sources.pop(); },
    r => { r.sources[0].source += '?tracking=1'; }, r => { r.sources[1].sha256 = '0'.repeat(64); },
    r => { r.sources[0].id = 'upper'; }, r => { r.yours.readings.reverse(); },
    r => { r.yours.readings[0].id = 'upper'; }, r => { r.yours.readings.push(r.yours.readings[0]); },
    r => { r.yours = null; }, r => { r.sources = {}; },
  ];
  for (const mutate of mutations) { const value = report(); mutate(value); assert.throws(() => parse(value), TypeError); }
  for (const value of ['null', '[]', '{}', '{', '', 1, null]) assert.throws(() => parsePartner(value), TypeError);
});

test('human answers reject missing, duplicate, multiple, back and unsupported choices', () => {
  for (const arrows of [null, 'left', ['back'], ['LEFT'], ['left', 'right'], ['left', 'left'], [{}]]) {
    const value = report(); value.yours.readings[0].arrows = arrows;
    assert.throws(() => parse(value), TypeError);
    assert.throws(() => partnerFragment([arrows, ['right']]), TypeError);
  }
  assert.deepEqual(parse(pairReport([[], []], [null, null])).answers, [[], []]);
  for (const answers of [[], [null, []], [[], [], []], new Array(2)]) {
    assert.throws(() => partnerFragment(answers), TypeError);
  }
});

test('model readings require ordered IDs, current provider/model and unique supported arrow sets', () => {
  const mutations = [
    r => { r.model = null; }, r => { r.model.readings = []; },
    r => { r.model.readings.reverse(); }, r => { r.model.readings[0].id = 'unknown'; },
    r => { r.model.readings[0].model = 'fixture'; }, r => { r.model.readings[0].provider = 'fixture'; },
    r => { r.model.readings[0].arrows = ['left', 'left']; },
    r => { r.model.readings[0].arrows = ['up']; }, r => { delete r.model.readings[0].arrows; },
  ];
  for (const mutate of mutations) {
    const value = pairReport(correct(), [draft(['straight']), draft(['right'])]);
    mutate(value); assert.throws(() => parse(value), TypeError);
  }
});

test('the 64 KiB cap counts UTF-8 bytes and accepts the exact boundary', () => {
  const text = JSON.stringify(report());
  const size = new TextEncoder().encode(text).byteLength;
  assert.deepEqual(parsePartner(text + ' '.repeat(65_536 - size)).answers, correct());
  assert.throws(() => parsePartner(text + ' '.repeat(65_537 - size)), /65536/);
  assert.throws(() => parsePartner(text + 'é'.repeat(33_000)), /65536/);
});

test('all 16 anonymous links round-trip; each single-character substitution fails', () => {
  const choices = [[], ['left'], ['right'], ['straight']];
  const links = new Set();
  for (const a of choices) for (const b of choices) {
    const answers = [a, b];
    const hash = partnerFragment(answers);
    links.add(hash);
    assert.ok(hash.length < 24);
    assert.deepEqual(readFragment(hash), { kind: 'link', answers, drafts: [null, null] });
    for (let index = '#second='.length; index < hash.length; index += 1) {
      for (const character of '0123456789abcdeflrs.') {
        if (hash[index] === character) continue;
        const typo = hash.slice(0, index) + character + hash.slice(index + 1);
        assert.throws(() => readFragment(typo), TypeError);
      }
    }
  }
  assert.equal(links.size, 16);
});

test('unrelated fragments are ignored; malformed second links never silently open', () => {
  for (const hash of ['', '#photos', '#secondhand=1', null, 2]) assert.equal(readFragment(hash), null);
  for (const hash of ['#second', '#second=', '#second=1', '#second=practice&name=x', '#second=practice#x',
    '#second=1.rr.0000', '#second=2.rr.0000', '#second=%70ractice', '#second=' + 'x'.repeat(100_000)]) {
    assert.throws(() => readFragment(hash), TypeError);
  }
  const first = readFragment('#second=practice');
  assert.deepEqual(first, { kind: 'practice', answers: [['straight'], ['left']], drafts: [null, null] });
  first.answers[0].pop();
  assert.deepEqual(readFragment('#second=practice').answers, [['straight'], ['left']]);
});

test('comparison distinguishes match, open, different and disputed without trusting imported summaries', () => {
  const partner = parse(pairReport(correct(), [null, null]));
  assert.deepEqual(comparePartner(partner, correct()), {
    rows: [
      { id: 'path', first: ['straight'], second: ['straight'], editor: ['straight'], status: 'match' },
      { id: 'upper', first: ['right'], second: ['right'], editor: ['right'], status: 'match' },
    ], firstAdded: 2, secondAdded: 2, editorAdded: 2, review: [],
  });
  const practice = readFragment('#second=practice');
  assert.deepEqual(comparePartner(practice, correct()).review, ['upper']);
  assert.equal(comparePartner(practice, correct()).rows[1].status, 'different');
  assert.equal(comparePartner(practice, [['straight'], ['left']]).rows[1].status, 'disputed');
  assert.equal(comparePartner(practice, [[], ['left']]).rows[0].status, 'open');
});

test('counts use each actual human pair, preserve unsure blocking, and do not mutate inputs', () => {
  const partner = { answers: [['left'], ['left']], firstAdded: 99, review: ['fake'] };
  const answers = [[], ['right']];
  const original = JSON.stringify({ partner, answers });
  const result = comparePartner(partner, answers);
  assert.equal(result.firstAdded, 0);
  assert.equal(result.secondAdded, null);
  assert.deepEqual(result.review, ['path', 'upper']);
  assert.equal(JSON.stringify({ partner, answers }), original);
  result.rows[0].first.push('right');
  result.rows[0].editor.pop();
  assert.equal(JSON.stringify({ partner, answers }), original);
  assert.deepEqual(correct(), [['straight'], ['right']]);
  assert.equal(comparePartner({ answers: [[], ['right']] }, [['left'], ['right']]).firstAdded, null);
  assert.throws(() => comparePartner(null, correct()), TypeError);
});
