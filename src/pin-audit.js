const DIRECTIONS = ['left', 'straight', 'right', 'back'];
const MAX_RECORDS = 256;
const MAX_BYTES = 256 * 1024;
const RECORD_KEYS = ['id', 'label', 'target', 'lat', 'lon', 'arrows'];
const CONTROLS = /[\u0000-\u001f\u007f-\u009f]/u;

function exactObject(value, keys, context) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new TypeError(`${context} must be an object.`);
  }
  const actual = Reflect.ownKeys(value);
  if (actual.length !== keys.length || actual.some(key => !keys.includes(key))) {
    throw new TypeError(`${context} has missing or unexpected keys.`);
  }
}

function humanText(value, field) {
  if (typeof value !== 'string' || CONTROLS.test(value)
    || !value.trim() || value.length > 90) {
    throw new TypeError(`${field} must contain 1–90 characters without control characters.`);
  }
  return value.trim();
}

function validatedObservations(observations) {
  if (!Array.isArray(observations) || observations.length > MAX_RECORDS) {
    throw new TypeError(`observations must be an array of at most ${MAX_RECORDS} records.`);
  }
  const ids = new Set();
  // Array.from visits empty slots, which must fail validation like any missing record.
  return Array.from(observations, (record, index) => {
    const context = `Observation ${index + 1}`;
    exactObject(record, RECORD_KEYS, context);
    if (typeof record.id !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(record.id)
      || ids.has(record.id)) {
      throw new TypeError(`${context} has an invalid or duplicate id.`);
    }
    ids.add(record.id);
    const label = humanText(record.label, `${context} label`);
    const target = humanText(record.target, `${context} target`).replace(/\s+/gu, ' ').toLowerCase();
    for (const [field, limit] of [['lat', 90], ['lon', 180]]) {
      if (typeof record[field] !== 'number' || !Number.isFinite(record[field])
        || Math.abs(record[field]) > limit) {
        throw new TypeError(`${context} ${field} must be a finite number within ±${limit}.`);
      }
    }
    if (!Array.isArray(record.arrows) || record.arrows.length > DIRECTIONS.length
      || new Set(record.arrows).size !== record.arrows.length
      || Array.from(record.arrows).some(arrow => !DIRECTIONS.includes(arrow))) {
      throw new TypeError(`${context} arrows must be unique supported directions.`);
    }
    return {
      id: record.id, label, target, lat: record.lat, lon: record.lon,
      arrows: DIRECTIONS.filter(arrow => record.arrows.includes(arrow)),
    };
  });
}

/** Parse a bounded version-1 JSON pin sheet into independent, validated records. */
export function parsePinSheet(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).byteLength > MAX_BYTES) {
    throw new TypeError(`Pin sheet must be text of at most ${MAX_BYTES} UTF-8 bytes.`);
  }
  let sheet;
  try {
    sheet = JSON.parse(text);
  } catch {
    throw new TypeError('Pin sheet must contain valid JSON.');
  }
  exactObject(sheet, ['version', 'observations'], 'Pin sheet');
  if (sheet.version !== 1) throw new TypeError('Unsupported pin sheet version.');
  return validatedObservations(sheet.observations);
}

/** Compare recorded arrow sets without inferring routes or merging observations. */
export function auditPins(observations) {
  const records = validatedObservations(observations);
  const byLocationAndTarget = new Map();
  for (const record of records) {
    const key = JSON.stringify([record.lat, record.lon, record.target]);
    if (!byLocationAndTarget.has(key)) {
      byLocationAndTarget.set(key, {
        lat: record.lat, lon: record.lon, target: record.target, observations: [],
      });
    }
    byLocationAndTarget.get(key).observations.push(record);
  }
  const groups = Array.from(byLocationAndTarget.values(), group => {
    const { observations: members } = group;
    const readable = members.every(member => member.arrows.length > 0);
    const first = members[0].arrows;
    const merged = DIRECTIONS.filter(arrow => members.some(member => member.arrows.includes(arrow)));
    const same = members.every(member => member.arrows.length === first.length
      && member.arrows.every(arrow => first.includes(arrow)));
    const status = members.length === 1 ? 'single' : !readable ? 'review' : same ? 'same' : 'split';
    return {
      ...group, status, merged,
      added: readable ? members.reduce((sum, member) => sum + merged.length - member.arrows.length, 0) : null,
      firstLost: readable ? members.reduce((sum, member) => sum
        + member.arrows.filter(arrow => !first.includes(arrow)).length, 0) : null,
      firstAdded: readable ? members.reduce((sum, member) => sum
        + first.filter(arrow => !member.arrows.includes(arrow)).length, 0) : null,
    };
  });
  return {
    groups,
    summary: {
      observations: records.length,
      groups: groups.length,
      repeated: groups.filter(group => group.observations.length > 1).length,
      split: groups.filter(group => group.status === 'split').length,
      review: groups.filter(group => group.status === 'review').length,
      added: groups.reduce((sum, group) => sum + (group.added ?? 0), 0),
    },
  };
}
