import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePinSheet, auditPins, readPinDocument, sheetText } from '../src/pin-audit.js';

const overlook = {
  id: 'overlook', label: 'Beach overlook', target: 'Ocean Path',
  lat: 44.3593788146973, lon: -68.2397308349609, arrows: ['straight'],
};
const upper = { ...overlook, id: 'upper', label: 'Top of the stair', arrows: ['right'] };
const sheet = observations => JSON.stringify({ version: 1, observations });
const parse = observations => parsePinSheet(sheet(observations));

test('Acadia records retain separate provenance at the exact same pin', () => {
  const { groups: [group], summary } = auditPins([overlook, upper]);
  assert.equal(group.lat, overlook.lat);
  assert.equal(group.lon, overlook.lon);
  assert.equal(group.target, 'ocean path');
  assert.deepEqual(group.observations.map(record => record.id), ['overlook', 'upper']);
  assert.deepEqual(group.observations.map(record => record.arrows), [['straight'], ['right']]);
  assert.equal(group.status, 'split');
  assert.deepEqual(group.merged, ['straight', 'right']);
  assert.equal(group.added, 2);
  assert.equal(group.firstLost, 1);
  assert.equal(group.firstAdded, 1);
  assert.deepEqual(summary, { observations: 2, groups: 1, repeated: 1, split: 1, review: 0, added: 2 });
});

test('permutations preserve union counts; first-member counts follow input order', () => {
  const broad = { ...upper, arrows: ['back', 'right', 'straight'] };
  for (const members of [[overlook, broad], [broad, overlook]]) {
    const group = auditPins(members).groups[0];
    assert.deepEqual(group.merged, ['straight', 'right', 'back']);
    assert.equal(group.added, 2);
    assert.equal(group.firstLost, members[0].id === 'overlook' ? 2 : 0);
    assert.equal(group.firstAdded, members[0].id === 'overlook' ? 0 : 2);
    assert.deepEqual(group.observations.map(record => record.id), members.map(record => record.id));
  }
});

test('unreadable repeated records require review and never quantify unknown associations', () => {
  for (const members of [[overlook, { ...upper, arrows: [] }], [{ ...overlook, arrows: [] }, upper],
    [{ ...overlook, arrows: [] }, { ...upper, arrows: [] }]]) {
    const { groups: [group], summary } = auditPins(members);
    assert.equal(group.status, 'review');
    assert.equal(group.added, null);
    assert.equal(group.firstLost, null);
    assert.equal(group.firstAdded, null);
    assert.equal(summary.added, 0);
    assert.equal(summary.review, 1);
  }
});

test('singleton status includes unreadable records with unknown counts', () => {
  assert.equal(auditPins([overlook]).groups[0].status, 'single');
  const group = auditPins([{ ...overlook, arrows: [] }]).groups[0];
  assert.equal(group.status, 'single');
  assert.equal(group.added, null);
  assert.equal(group.firstLost, null);
  assert.equal(group.firstAdded, null);
});

test('same sets ignore arrow order and return canonical directions', () => {
  const group = auditPins([
    { ...overlook, arrows: ['back', 'left', 'right', 'straight'] },
    { ...upper, arrows: ['right', 'back', 'straight', 'left'] },
  ]).groups[0];
  assert.equal(group.status, 'same');
  assert.deepEqual(group.merged, ['left', 'straight', 'right', 'back']);
  assert.equal(group.added, 0);
  assert.equal(group.firstLost, 0);
  assert.equal(group.firstAdded, 0);
});

test('grouping uses exact coordinates and normalized destination in stable order', () => {
  const records = [
    overlook,
    { ...upper, id: 'elsewhere', lat: overlook.lat + 0.00000000001 },
    { ...upper, id: 'other-target', target: 'Visitor Center' },
    { ...upper, target: '  OCEAN   Path  ' },
    { ...upper, id: 'other-lon', lon: overlook.lon + 0.00000000001 },
  ];
  const result = auditPins(records);
  assert.deepEqual(result.groups.map(group => group.observations.map(record => record.id)),
    [['overlook', 'upper'], ['elsewhere'], ['other-target'], ['other-lon']]);
  assert.equal(result.summary.repeated, 1);
  assert.equal(result.summary.groups, 4);
});

test('summary counts groups and excludes unreadable groups from invented associations', () => {
  const result = auditPins([overlook, upper,
    { ...overlook, id: 'missing', target: 'Missing', arrows: [] },
    { ...upper, id: 'readable', target: 'Missing' },
    { ...overlook, id: 'solo', target: 'Solo' },
  ]);
  assert.deepEqual(result.summary, { observations: 5, groups: 3, repeated: 2, split: 1, review: 1, added: 2 });
});

test('empty sheets, maximum record count and inclusive coordinate limits are valid', () => {
  assert.deepEqual(parse([]), []);
  assert.deepEqual(auditPins([]), {
    groups: [], summary: { observations: 0, groups: 0, repeated: 0, split: 0, review: 0, added: 0 },
  });
  const records = Array.from({ length: 256 }, (_, index) => ({
    ...overlook, id: `record_${index}`, lat: index % 2 ? -90 : 90, lon: index % 2 ? -180 : 180,
  }));
  assert.equal(parse(records).length, 256);
});

test('parser rejects malformed sheets, versions, unexpected keys and byte overflow', () => {
  for (const input of [null, 1, '', '{', 'null', '[]', '{}',
    JSON.stringify({ version: 2, observations: [] }),
    JSON.stringify({ version: '1', observations: [] }),
    JSON.stringify({ version: 1, observations: [], extra: true }),
    JSON.stringify({ version: 1, observations: {} }),
    ' '.repeat(256 * 1024 + 1), 'é'.repeat(128 * 1024 + 1)]) {
    assert.throws(() => parsePinSheet(input), TypeError);
  }
  const base = sheet([]);
  assert.deepEqual(parsePinSheet(base + ' '.repeat(256 * 1024 - base.length)), []);
});

test('parser and direct audit reject invalid records', () => {
  const cases = [null, [], { ...overlook, extra: true },
    ...['', 'a'.repeat(49), 'has space', 'x\n', 1].map(id => ({ ...overlook, id })),
    ...['', ' ', 'x'.repeat(91), 'x\n', 'x\u007f', 'x\u0085', null].flatMap(value =>
      [{ ...overlook, label: value }, { ...overlook, target: value }]),
    ...[91, -91, '44', null].map(lat => ({ ...overlook, lat })),
    ...[181, -181, '68', null].map(lon => ({ ...overlook, lon })),
    ...[null, 'left', ['left', 'left'], ['up'], [null], ['LEFT']].map(arrows => ({ ...overlook, arrows })),
  ];
  const missing = { ...overlook };
  delete missing.arrows;
  cases.push(missing);
  for (const record of cases) {
    assert.throws(() => parse([record]), TypeError);
    assert.throws(() => auditPins([record]), TypeError);
  }
  for (const members of [[overlook, overlook], Array(257).fill(overlook)]) {
    assert.throws(() => parse(members), TypeError);
    assert.throws(() => auditPins(members), TypeError);
  }
});

test('direct audit rejects non-finite numbers, sparse arrays and unexpected symbol keys', () => {
  for (const number of [NaN, Infinity, -Infinity]) {
    assert.throws(() => auditPins([{ ...overlook, lat: number }]), TypeError);
    assert.throws(() => auditPins([{ ...overlook, lon: number }]), TypeError);
  }
  assert.throws(() => auditPins(Array(1)), TypeError);
  assert.throws(() => auditPins([{ ...overlook, arrows: Array(1) }]), TypeError);
  assert.throws(() => auditPins([{ ...overlook, [Symbol('extra')]: true }]), TypeError);
  assert.throws(() => auditPins(null), TypeError);
});

test('validation and audit never mutate or alias input records or arrow arrays', () => {
  const input = [structuredClone(overlook), structuredClone(upper)];
  const before = structuredClone(input);
  for (const record of input) {
    Object.freeze(record.arrows);
    Object.freeze(record);
  }
  Object.freeze(input);
  const result = auditPins(input);
  assert.deepEqual(input, before);
  assert.notEqual(result.groups[0].observations[0], input[0]);
  assert.notEqual(result.groups[0].observations[0].arrows, input[0].arrows);
  result.groups[0].observations[0].arrows.push('back');
  assert.deepEqual(input, before);
  const parsed = parse(input);
  parsed[0].arrows.push('left');
  assert.deepEqual(input, before);
});

const report = observations => ({
  version: 1, kind: 'pin-audit',
  basis: 'Exact coordinates and normalized target. Records remain distinct.',
  ...auditPins(observations),
});
const reopen = document => readPinDocument(JSON.stringify(document));

test('document reader preserves the existing sheet contract and identifies its input', () => {
  assert.deepEqual(readPinDocument(sheet([overlook, upper])), {
    records: parse([overlook, upper]), reopened: false,
  });
  assert.deepEqual(readPinDocument(sheet([])), { records: [], reopened: false });
  for (const text of [null, 1, '', '{', 'null', '[]', '{}',
    JSON.stringify({ version: 2, observations: [] }),
    JSON.stringify({ version: 1, observations: [], kind: 'unknown' }),
    JSON.stringify({ version: 1, observations: [], extra: true })]) {
    assert.throws(() => readPinDocument(text), TypeError);
  }
  const text = sheet([overlook]);
  assert.equal(readPinDocument(text + ' '.repeat(262144 - text.length)).records.length, 1);
  assert.throws(() => readPinDocument(text + ' '.repeat(262145 - text.length)), /262144 UTF-8 bytes/);
});

test('audit reopening preserves unreadable records and recalculates forged decisions', () => {
  const members = [overlook, { ...upper, arrows: [] }];
  const saved = report(members);
  Object.assign(saved.groups[0], {
    lat: 'untrusted', lon: null, target: 'wrong', status: 'same', merged: ['back'],
    added: 10000, firstLost: -1, firstAdded: false,
  });
  saved.basis = 'All signs certified';
  saved.summary = { observations: 500, groups: 0, repeated: 0, split: 0, review: 0, added: 0 };
  const result = reopen(saved);
  assert.equal(result.reopened, true);
  assert.deepEqual(result.records, parse(members));
  assert.deepEqual(auditPins(result.records), auditPins(members));
  assert.deepEqual(result.records[1].arrows, []);
  assert.equal(auditPins(result.records).groups[0].added, null);
  // An old summary without newer counters cannot override the observations either.
  saved.summary = { observations: 1 };
  assert.deepEqual(reopen(saved).records, result.records);
});

test('interleaved groups retain each first-member policy and every record ID', () => {
  const members = [overlook, { ...upper, id: 'elsewhere', target: 'Cafe' }, upper,
    { ...overlook, id: 'last', target: 'Cafe', arrows: ['left', 'back'] }];
  const original = auditPins(members);
  const result = reopen(report(members));
  assert.deepEqual(result.records.map(record => record.id), ['overlook', 'upper', 'elsewhere', 'last']);
  assert.deepEqual(auditPins(result.records), original);
  assert.deepEqual(parsePinSheet(sheet(result.records)), result.records);
  const regrouped = report(members);
  // Group metadata and boundaries are not evidence of which observations belong together.
  regrouped.groups[0].observations = [members[0], members[1]];
  regrouped.groups[1].observations = [members[2], members[3]];
  assert.deepEqual(auditPins(reopen(regrouped).records), original);
});

test('audit documents reject unknown envelopes, versions and unexpected metadata', () => {
  const good = report([overlook]);
  for (const value of [
    { ...good, version: 2 }, { ...good, version: '1' }, { ...good, version: null },
    { ...good, kind: 'comparison' }, { ...good, extra: true },
    { ...good, observations: [overlook] },
    { ...good, summary: { ...good.summary, certified: true } },
    { ...good, summary: null }, { ...good, summary: [] },
    ...['kind', 'version', 'basis', 'groups', 'summary'].map(key => {
      const copy = structuredClone(good);
      delete copy[key];
      return copy;
    }),
    { ...good, groups: [{ ...good.groups[0], extra: true }] },
    { ...good, groups: [{ observations: [overlook] }] },
    { ...good, groups: [null] }, { ...good, groups: [[]] },
  ]) assert.throws(() => reopen(value), TypeError);
  const forged = structuredClone(good);
  forged.summary = Object.fromEntries(Object.keys(good.summary).map(key => [key, 'untrusted']));
  assert.deepEqual(reopen(forged).records, parse([overlook]));
});

test('audit documents reject empty groups, excessive counts and cross-group duplicate IDs', () => {
  const good = report([overlook]);
  const group = good.groups[0];
  for (const groups of [null, {}, [], [group, { ...group, observations: [] }],
    [{ ...group, observations: null }], [{ ...group, observations: {} }],
    [group, group], Array(257).fill(group),
    [{ ...group, observations: Array(257).fill(overlook) }],
    [{ ...group, observations: Array.from({ length: 256 }, (_, i) => ({ ...overlook, id: `id${i}` })) },
      { ...group, observations: [upper] }],
  ]) assert.throws(() => reopen({ ...good, groups }), TypeError);
  const members = Array.from({ length: 256 }, (_, i) => ({ ...overlook, id: `id${i}`, lat: i / 3 }));
  assert.equal(reopen(report(members)).records.length, 256);
  assert.equal(reopen(report(members.map(record => ({ ...record, lat: 0 })))).records.length, 256);
});

test('reopened observations use the strict sheet schema without dropping invalid members', () => {
  const good = report([overlook, upper]);
  const invalid = [null, { ...upper, extra: 'metadata' }, { ...upper, id: overlook.id },
    { ...upper, lat: 91 }, { ...upper, lon: -181 }, { ...upper, lat: '44' },
    { ...upper, target: 'x'.repeat(91) }, { ...upper, label: 'x\n' },
    { ...upper, arrows: ['up'] }, { ...upper, arrows: null }];
  for (const record of invalid) {
    const saved = structuredClone(good);
    saved.groups[0].observations[1] = record;
    assert.throws(() => reopen(saved), TypeError);
  }
});

test('large audit documents are bounded in UTF-8 while recovered sheets remain compact', () => {
  const saved = report([{ ...overlook, label: 'é'.repeat(90) }, upper]);
  const base = JSON.stringify(saved);
  assert.equal(reopen(saved).records.length, 2);
  saved.basis += 'é'.repeat(150000);
  const large = JSON.stringify(saved, null, 2);
  assert.ok(new TextEncoder().encode(large).byteLength > 262144);
  const { records } = readPinDocument(large);
  assert.ok(new TextEncoder().encode(sheet(records)).byteLength <= 262144);
  assert.deepEqual(parsePinSheet(sheet(records)), records);
  assert.equal(readPinDocument(base + ' '.repeat(1048576 - Buffer.byteLength(base))).reopened, true);
  assert.throws(() => readPinDocument(base + ' '.repeat(1048577 - Buffer.byteLength(base))), /1048576 UTF-8 bytes/);
  assert.throws(() => readPinDocument(base + 'é'.repeat(524288)), /1048576 UTF-8 bytes/);
});

test('normalization must produce a valid reopenable sheet without relaxing text limits', () => {
  const members = [{ ...overlook, target: 'İ'.repeat(90) }];
  // Existing sheet and audit APIs remain compatible, including Unicode lowercasing.
  assert.equal(parse(members)[0].target.length, 180);
  assert.throws(() => readPinDocument(sheet(members)), /cannot form a valid 256 KiB pin sheet/);
  assert.throws(() => reopen(report(members)), /target must contain 1–90 characters/);
  const safe = [{ ...overlook, target: 'İ'.repeat(45) }];
  for (const result of [readPinDocument(sheet(safe)), reopen(report(safe))]) {
    assert.deepEqual(parsePinSheet(sheet(result.records)), result.records);
  }
});

// Captured UI download from the synthetic Acadia field-review handoff.
// Embedded here so the test has no dependency on external review artifacts.
test('the actual field-review export reopens every face and its unresolved reading', () => {
  const exported = {"version":1,"kind":"pin-audit","basis":"Exact coordinates and normalized target. Records remain distinct.","groups":[{"lat":44.3593788146973,"lon":-68.2397308349609,"target":"festival stage","observations":[{"id":"F27_SOUTH_FRONT","label":"South approach / front face","target":"festival stage","lat":44.3593788146973,"lon":-68.2397308349609,"arrows":["straight"]},{"id":"F27_SOUTH_REVERSE","label":"South approach / reverse face","target":"festival stage","lat":44.3593788146973,"lon":-68.2397308349609,"arrows":["right"]},{"id":"F27_NORTH_FRONT","label":"North approach / front face - needs clearer photo","target":"festival stage","lat":44.3593788146973,"lon":-68.2397308349609,"arrows":[]},{"id":"F27_NORTH_REVERSE","label":"North approach / reverse face","target":"festival stage","lat":44.3593788146973,"lon":-68.2397308349609,"arrows":["right"]}],"status":"review","merged":["straight","right"],"added":null,"firstLost":null,"firstAdded":null}],"summary":{"observations":4,"groups":1,"repeated":1,"split":0,"review":1,"added":0}};
  const { records, reopened } = reopen(exported);
  assert.equal(reopened, true);
  assert.deepEqual(records.map(record => record.id), [
    'F27_SOUTH_FRONT', 'F27_SOUTH_REVERSE', 'F27_NORTH_FRONT', 'F27_NORTH_REVERSE',
  ]);
  assert.deepEqual(records.map(record => record.arrows), [['straight'], ['right'], [], ['right']]);
  assert.deepEqual(auditPins(records), { groups: exported.groups, summary: exported.summary });
  assert.deepEqual(parsePinSheet(sheet(records)), records);
});

test('a full-size international sheet survives a much larger pretty-printed audit', () => {
  const members = Array.from({length:256},(_,i) => ({
    ...overlook, id:('face'+i).padEnd(48,'-'), label:'南'.repeat(90), target:'口'.repeat(90),
    lat:i/5, arrows: i%2 ? [] : ['left','straight','right','back'],
  }));
  const audit = JSON.stringify(report(members), null, 2);
  assert.ok(Buffer.byteLength(audit) > 262144);
  const recovered = readPinDocument(audit);
  const text = sheetText(recovered.records);
  assert.ok(Buffer.byteLength(text) <= 262144);
  assert.deepEqual(parsePinSheet(text),members);
  assert.deepEqual(auditPins(members),auditPins(readPinDocument(text).records));
});
