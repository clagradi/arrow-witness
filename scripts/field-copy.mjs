// Make a single Acadia exercise that opens from disk. No HTTP server or install for readers.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { posts, pairReport } from '../src/acadia.js';
import { readFragment } from '../src/acadia-partner.js';

const root = new URL('../', import.meta.url);
const out = new URL('field-copy/', root);
const bytes = name => readFile(new URL(name,root));
const text = async name => (await bytes(name)).toString().replaceAll('\r\n','\n');
const digest = (data, format='base64') => createHash('sha256').update(data).digest(format);
const dataUrl = async (path, type, expected) => {
  const data = await bytes(path);
  if (expected && digest(data,'hex') !== expected) throw Error('Image changed: ' + path);
  return 'data:' + type + ';base64,' + data.toString('base64');
};
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

// Keep data out of the survey model and check both resolutions before packaging.
const images = {};
for (const p of posts) {
  images[p.file] = await dataUrl(p.file,'image/jpeg',p.sha256);
  if (p.large) images[p.large] = await dataUrl(p.large,'image/jpeg',p.largeHash);
}
const catalogue = `
  import {posts as originals} from './src/acadia.js';
  export { compareImport, destination, pairReport, referenceSheet } from './src/acadia.js';
  const images = JSON.parse(document.getElementById('jpeg-data').textContent);
  export const posts=Object.freeze(originals.map(p=>Object.freeze({
    ...p, file:images[p.file], ...(p.large ? {large:images[p.large]} : {}),
  })));
  document.getElementById('jpeg-data').remove();
`;
const dir = fileURLToPath(root);
const result = await build({
  absWorkingDir:dir, entryPoints:['src/pin-view.js'], write:false, bundle:true,
  platform:'browser',format:'iife',target:'es2022',metafile:true,
  plugins:[{
    name:'acadia-images',
    setup(api) {
      // The view gets data URLs. The ordinary catalog still supplies the reference
      // readings, public source URLs and dimensions for both builds.
      api.onResolve({filter:/^\.\/acadia\.js$/}, () => ({path:'photos',namespace:'field'}));
      api.onLoad({filter:/.*/,namespace:'field'}, () => ({contents:catalogue,resolveDir:dir}));
    },
  }],
});
if (Object.keys(result.metafile.inputs).some(path=>path.includes('nebius.js') || path.startsWith('node_modules/')))
  throw Error('Unexpected runtime dependency');
const js = result.outputFiles[0].text.replaceAll('\r\n','\n');
if (/<\/script/i.test(js)) throw Error('Script must be safe to embed');
const icon = await dataUrl('public/mark.svg','image/svg+xml');
let css = await text('pin.css');
for (const font of ['archivo','plex']) {
  const path = 'public/fonts/' + font + '.woff2';
  css = css.replace('./'+path,await dataUrl(path,'font/woff2'));
}
css += `
.field-label{color:var(--green);font:500 .78rem/1.4 Plex,monospace;text-align:right}
#notices pre{padding:10px 0;font:500 .78rem/1.52 Plex,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
#notices h3{margin:18px 0 0}
@media (max-width:400px){.field-label{font-size:.7rem}}
`;
const rights = [['Arrow Witness','LICENSE'],['Archivo','public/fonts/archivo-license.txt'],
  ['IBM Plex Mono','public/fonts/plex-license.txt'],['Lucide','public/lucide-license.txt']];
const licenses = (await Promise.all(rights.map(async ([title,path]) =>
  '<h3>'+title+'</h3><pre>'+escape(await text(path))+'</pre>'))).join('');
const csp = [
  "default-src 'none'", "script-src 'sha256-"+digest(js)+"'", "style-src 'sha256-"+digest(css)+"'",
  'img-src data:', 'font-src data:', 'connect-src data:', "base-uri 'none'", "form-action 'none'",
].join('; ');
let html = await text('pin.html');
function replace(needle, replacement) {
  const tokens = html.split(needle);
  if (tokens.length !== 2) throw Error('Expected exactly one match: ' + String(needle).slice(0,90));
  html = tokens[0]+replacement+tokens[1];
}
replace('<html lang="en">','<html lang="en" data-field-copy>');
replace('<meta charset="utf-8">',`<meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="referrer" content="no-referrer">`);
replace('./public/mark.svg" type="image/svg+xml"', icon+'" type="image/svg+xml"');
replace('<link rel="stylesheet" href="./pin.css">','<style>'+css+'</style>');
replace('<script type="module" src="./src/pin-view.js"></script>','');
replace('<a class="brand" href="./">','<a class="brand" href="#work">');
replace('src="./public/mark.svg"','src="'+icon+'"');
replace(/<div class="navlinks">.*?<\/div>/,'<span class="field-label">Offline copy</span>');
replace('Compare with Nemotron','Read on another device');
replace(/<p id="save-info"[^>]*>.*?<\/p>/,'<p id="save-info" class="fine">Save a small JSON file. Your colleague can open it with a fresh copy of this page, then read the same two photographs.</p>');
replace(/<p id="manual">.*?<\/p>/,'<p id="manual">This copy works by eye, offline. The invitation link and the original source records require an internet connection.</p>');
replace('Copy link</button>','Copy web link</button>');
replace(/<a id="take-offline"[^>]+>.*?<\/a>/,'');
replace('</main>',`  <details id="notices"><summary>Code, icons and font licenses</summary>${licenses}</details>
</main>`);
replace('</body>',`<script type="application/json" id="jpeg-data">${JSON.stringify(images)}</script>
<script>${js}</script>
</body>`);
if (/NEBIUS_API_KEY|api\.tokenfactory\.nebius\.com|\/Users\/|\/Volumes\/|(?:href|src)="\.\//.test(html))
  throw Error('Check for a private path, dependent file or provider configuration');
await mkdir(out,{recursive:true});
const practice = readFragment('#second=practice');
const example = {
  example: 'Practice choices written for this exercise. No volunteer or model recorded them.',
  ...pairReport(practice.answers,practice.drafts),
};
const files = [
  ['Arrow-Witness.html',html],
  ['Practice-Reader.json',JSON.stringify(example,null,2)+'\n'],
];
for (const [file,body] of files) await writeFile(new URL(file,out),body);
const manifest = files.map(([file,body])=>digest(body,'hex')+'  '+file+'\n').join('');
await writeFile(new URL('SHA256SUMS',out),manifest);
console.log('field-copy/ · '+Object.keys(images).length+' embedded JPEGs · '+Buffer.byteLength(html)+' bytes\n'+manifest.trim());
