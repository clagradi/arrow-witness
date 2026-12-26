import { auditPins } from './pin-audit.js';

// Catalog locations, not surveyed positions. Each photo has its own approach ID.
const location = Object.freeze({lat: 44.3593788146973, lon: -68.2397308349609});
export const destination = 'Ocean Path';
const makePhoto = ({id, caption, asset, width, height, detail, zoom, marker, reference, ...rest}) => Object.freeze({
  id, caption, width, height, file: 'public/signs/acadia-' + id + '.jpg',
  source: 'https://npgallery.nps.gov/AssetDetail/' + asset,
  detail: Object.freeze(detail), zoom: Object.freeze(zoom),
  marker: Object.freeze(marker), reference: Object.freeze(reference), ...rest,
});
export const posts = Object.freeze([
  makePhoto({
    id: 'path', letter: 'A', caption: 'Beach overlook', width: 1512, height: 1006,
    asset: '18204392-26dc-45d4-bf4d-20ccdf145a67',
    large: 'public/signs/acadia-path-full.jpg',
    largeHash: 'b1689272ff4c3c0f03ede8bb9c18dc8fc57ed34fba9e239d85b33c74e285f792',
    sha256: '7e922412c8c144edc83f7682b7e2ee27398f71fa885a6e3527ad75d43e7b50d6',
    alt: 'A weathered post beside a paved path. The destination is carved in two lines.',
    detail: [604, 311, 310, 294], zoom: [660, 402, 197, 174], marker: [726, 468, 65, 94],
    reference: ['straight'],
    note: 'Below the lettering, the two edges of the shaft meet an upward arrowhead. The grain makes this one hard to read.',
  }),
  makePhoto({
    id: 'upper', letter: 'B', caption: 'Top of the stairs', width: 1512, height: 1006,
    asset: '12825a99-8fd6-4eed-8d53-2a2ee6ba7cd3',
    large: 'public/signs/acadia-upper-full.jpg',
    largeHash: '4f0a637340fa723945597c36b7851e240c112c480f75b5dbe9d98548d6425fbd',
    sha256: 'd419bb1304b7df7f609afc0520e50f401c673baecf72648e12278d050fe9efd0',
    alt: 'Three names appear on a tall wooden post, with Ocean Path at the bottom.',
    detail: [454, 433, 284, 271], zoom: [522, 565, 146, 101], marker: [555, 595, 80, 52],
    reference: ['right'],
    note: 'Look below Ocean Path on the last row. The left arrow one row up belongs to Beehive.',
  }),
  makePhoto({
    id: 'lower', letter: 'C', caption: 'Foot of the stairs', width: 1006, height: 1512,
    asset: 'fa6ca475-a235-48bc-9359-fb5f64c44e1b',
    sha256: '4cace717c011f72d67a239c4279c91699fe6c0ed1b16092ef31f6a1ed973b034',
    alt: 'A dark split runs along a post marked To the Ocean Path at the foot of a stairway.',
    detail: [441, 670, 280, 300], zoom: [502, 778, 152, 143], marker: [537, 830, 84, 82],
    reference: [],
    note: 'We could read the name but could not separate a full arrowhead and shaft from the split in the timber. Request a clearer view.',
  }),
]);
export function referenceSheet(includeThird = false) {
  const observations = posts.slice(0, includeThird ? 3 : 2).map(p => ({
    ...location, id: p.id, label: p.caption, target: destination, arrows: [...p.reference],
  }));
  return {version: 1, observations};
}

/** Run an explicitly hypothetical import, keeping every input observation intact. */
export function compareImport(observations, policy) {
  if (!['separate','union','first'].includes(policy)) throw new TypeError('Unknown import policy.');
  const {groups} = auditPins(observations);
  if (groups.length !== 1 || groups[0].observations.length < 2) throw new TypeError('Compare one repeated location and destination.');
  const group = groups[0];
  const blocked = group.status === 'review';
  const rows = group.observations.map((observation) => {
    const original = observation.arrows;
    const assigned = blocked || policy === 'separate' ? original :
      policy === 'union' ? group.merged : group.observations[0].arrows;
    return {
      id: observation.id, label: observation.label, original: [...original], assigned: [...assigned],
      invented: assigned.filter(a => !original.includes(a)), lost: original.filter(a => !assigned.includes(a)),
    };
  });
  const count = key => blocked ? null : rows.reduce((total,row) => total + row[key].length,0);
  return {policy, blocked, rows, invented: count('invented'), lost: count('lost')};
}

// Answers, the independent readings and the catalog references remain separate.
// Keep private free text, URLs supplied by a model, and image bytes out of reports.
export function pairReport(readings, drafts) {
  const {observations} = referenceSheet();
  const answers = observations.map((ref,index) => ({...ref, arrows: readings[index]}));
  const checked = auditPins(answers).groups[0];
  const machine = observations.map((ref,i) => {
    const draft = drafts[i];
    if (!draft) return null;
    const arrows = auditPins([{...ref, arrows:draft.arrows}]).groups[0].observations[0].arrows;
    return {id:ref.id, arrows, model:draft.model, provider:draft.provider};
  });
  const status = machine.every(Boolean)
    ? auditPins(observations.map((r,i) => ({...r, arrows:machine[i].arrows}))).groups[0].status : null;
  return {
    version: 1, exercise: 'Acadia · Ocean Path', basis: 'Editor readings of public photographs. No route or survey claim.',
    sources: posts.slice(0,2).map(({id,source,sha256}) => ({id,source,sha256})), references: observations,
    yours: {status:checked.status, readings:checked.observations.map(({id,arrows}) => ({id,arrows}))},
    model: {status, readings:machine},
    alternatives: ['separate','union','first'].map(policy => compareImport(observations, policy)),
  };
}
