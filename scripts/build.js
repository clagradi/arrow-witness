import {cp,mkdir,readFile,writeFile,readdir,stat} from 'node:fs/promises';
const files=[
  'index.html','styles.css','designer.css','app.js','LICENSE','src/designer.js',
  'src/graph.js','src/field.js','src/field-envelope.js','src/hall-comparison.js','src/hall-view.js','src/second-look.js','src/handoff.js','src/photo-package.js','src/atlas.js','src/board.js','src/recheck.js','src/tabletop.js',
  'pin.html','pin.css','src/pin-audit.js','src/pin-view.js','src/acadia.js','src/photo-data.js',
  'readings.html','readings.css','src/acadia-evidence.js','src/recorded-view.js','public/acadia-trial.json',
  'public/signs/acadia-path-post.jpg','public/signs/acadia-upper-post.jpg','public/signs/acadia-lower-post.jpg',
  'src/acadia-partner.js','src/partner-view.js',
  'public/signs/acadia-path.jpg','public/signs/acadia-path-full.jpg','public/signs/acadia-upper.jpg','public/signs/acadia-upper-full.jpg','public/signs/acadia-lower.jpg',
  'photos.html','photos.css','src/photo-reader.js','src/photos.js','src/ocr.js','src/probe.js',
  'public/signs/wonderland.jpg','public/signs/neuschwanstein.jpg',
  'public/signs/cedar-grove.jpg','public/signs/mg-cyclists.jpg',
  'public/mark.svg','public/icons.svg','public/lucide-license.txt',
  'public/fonts/archivo.woff2','public/fonts/plex.woff2',
  'public/fonts/archivo-license.txt','public/fonts/plex-license.txt'
];
await mkdir('dist',{recursive:true});
for (const path of files) await cp(path,'dist/'+path);
await writeFile('dist/.nojekyll','');
const actual=(await readdir('dist',{recursive:true})).sort();
for(const path of actual) {
  if ((await stat('dist/'+path)).isDirectory()||path==='.nojekyll') continue;
  if (!files.includes(path)) throw Error('Unexpected artifact: '+path);
  if (!path.endsWith('.js')) continue;
  const js=await readFile('dist/'+path,'utf8');
  if (js.includes('NEBIUS_API_KEY')||js.includes('api.tokenfactory.nebius.com')) throw Error('Server configuration reached the browser.');
}
console.log('Prepared a static site in dist/ with '+files.length+' public assets and .nojekyll.');
