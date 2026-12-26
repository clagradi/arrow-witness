import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePinSheet, auditPins } from '../src/pin-audit.js';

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
