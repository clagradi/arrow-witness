import { posts, referenceSheet, compareImport } from './acadia.js';

const MAX_FILE_BYTES = 65_536;
// Keep server-only nebius.js out of the browser dependency graph.
const MODEL = 'nvidia/Nemotron-3.5-Super-VL';
const PROVIDER = 'Nebius Token Factory';
const HUMAN_ARROWS = ['left', 'right', 'straight'];
const MODEL_ARROWS = [...HUMAN_ARROWS, 'back'];
const CODES = ['0', 'l', 'r', 's'];
const CATALOG = posts.slice(0, 2);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const invalid = message => { throw new TypeError(message); };

function arrowSet(value, human = true) {
  const allowed = human ? HUMAN_ARROWS : MODEL_ARROWS;
  if (!Array.isArray(value) || value.length > (human ? 1 : 4)
    || new Set(value).size !== value.length || Array.from(value).some(a => !allowed.includes(a))) {
    invalid(human ? 'Each human reading must be unsure or one of left, right, straight.'
      : 'Model arrows must be unique supported directions.');
  }
  return allowed.filter(a => value.includes(a));
}

function humanPair(value) {
  if (!Array.isArray(value) || value.length !== 2) invalid('Exactly two human readings are required.');
  return Array.from(value, arrows => arrowSet(arrows));
}

function orderedPair(value, context, nullable = false) {
  if (!Array.isArray(value) || value.length !== 2) invalid(`${context} must contain exactly two ordered readings.`);
  return Array.from(value, (row, index) => {
    if (nullable && row === null) return null;
    if (!object(row) || row.id !== CATALOG[index].id) invalid(`${context} must use the ordered catalog IDs.`);
    return row;
  });
}

/** Recover only catalog-bound answers and allowlisted model fields; never fetch URLs. */
export function parsePartner(text) {
  if (typeof text !== 'string' || text.length > MAX_FILE_BYTES
    || new TextEncoder().encode(text).byteLength > MAX_FILE_BYTES) {
    invalid('Partner file must be text of at most 65536 UTF-8 bytes.');
  }
  let document;
  try { document = JSON.parse(text); }
  catch { invalid('Partner file must contain valid JSON.'); }
  if (!object(document) || document.version !== 1 || document.exercise !== 'Acadia · Ocean Path') {
    invalid('Use a version-1 Acadia · Ocean Path report.');
  }
  orderedPair(document.sources, 'Sources').forEach((source, index) => {
    if (source.source !== CATALOG[index].source || source.sha256 !== CATALOG[index].sha256) {
      invalid('Partner sources and SHA-256 values must match the photograph catalog.');
    }
  });
  if (!object(document.yours)) invalid('Partner human readings are missing.');
  const answers = orderedPair(document.yours.readings, 'Human readings').map(row => arrowSet(row.arrows));
  let drafts = [null, null];
  if (Object.hasOwn(document, 'model')) {
    if (!object(document.model)) invalid('Partner model readings must be an object.');
    drafts = orderedPair(document.model.readings, 'Model readings', true).map(row => {
      if (row === null) return null;
      if (row.model !== MODEL || row.provider !== PROVIDER) invalid('Partner model or provider is unsupported.');
      return { arrows: arrowSet(row.arrows, false), model: MODEL, provider: PROVIDER };
    });
  }
  return { kind: 'file', answers, drafts };
}

// Version 1 is tied to these two catalog photos. This checksum catches simple
// transcription mistakes; it is not authentication or proof of a human reading.
function checksum(codes) {
  const identity = CATALOG.map(p => `${p.id}:${p.source}:${p.sha256}`).join('|');
  let sum = 1;
  for (const character of `acadia-partner:1:${identity}`) sum = (sum * 31 + character.charCodeAt(0)) % 65_521;
  for (let index = 0; index < codes.length; index += 1) sum = (sum + (index + 1) * codes.charCodeAt(index)) % 65_521;
  return sum.toString(16).padStart(4, '0');
}

/** A fragment contains two choices only: no names, provider drafts or free text. */
export function partnerFragment(answers) {
  const codes = humanPair(answers).map(row => CODES[row.length ? HUMAN_ARROWS.indexOf(row[0]) + 1 : 0]).join('');
  return `#second=1.${codes}.${checksum(codes)}`;
}

export function readFragment(hash) {
  if (typeof hash !== 'string' || !/^#second(?:=|$|[&#])/u.test(hash)) return null;
  if (hash === '#second=practice') {
    return { kind: 'practice', answers: [['straight'], ['left']], drafts: [null, null] };
  }
  const match = /^#second=1\.([0lrs]{2})\.([0-9a-f]{4})$/u.exec(hash);
  if (!match || match[2] !== checksum(match[1])) invalid('Invalid second-reading link. Ask for the complete original link.');
  return {
    kind: 'link',
    answers: [...match[1]].map(code => code === '0' ? [] : [HUMAN_ARROWS[CODES.indexOf(code) - 1]]),
    drafts: [null, null],
  };
}

/** First is the shared partner; second is the person reopening the exercise. */
export function comparePartner(partner, answers) {
  const first = humanPair(partner?.answers);
  const second = humanPair(answers);
  const { observations } = referenceSheet();
  const added = readings => compareImport(observations.map((row, i) => ({ ...row, arrows: readings[i] })), 'union').invented;
  const rows = observations.map((row, index) => {
    const a = first[index];
    const b = second[index];
    const editor = [...row.arrows];
    const status = !a.length || !b.length ? 'open' : a[0] !== b[0] ? 'different'
      : a[0] !== editor[0] ? 'disputed' : 'match';
    return { id: row.id, first: [...a], second: [...b], editor, status };
  });
  return {
    rows, firstAdded: added(first), secondAdded: added(second),
    editorAdded: compareImport(observations, 'union').invented,
    review: rows.filter(row => row.status !== 'match').map(row => row.id),
  };
}
