// Make a portable replay that cannot send requests or start a new inference.
import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { posts } from '../src/acadia.js';
import { checkInput,inspectEvidence,evidenceFile,inputFile } from '../src/acadia-evidence.js';
import { postFrame } from './acadia-trial.mjs';

const root=new URL('../',import.meta.url);
const bytes=p=>readFile(new URL(p,root));
const source=async p=>(await bytes(p)).toString().replaceAll('\r\n','\n');
const digest=data=>createHash('sha256').update(data).digest('base64');
const dataURL=async(p,type)=>'data:'+type+';base64,'+(await bytes(p)).toString('base64');
const proof=await bytes(evidenceFile);
const {data}=await inspectEvidence(proof);
const archive={[evidenceFile]:proof.toString('base64')};
for(const [i,p] of posts.entries()){
  for(const run of data.runs){
    const path=inputFile(p,run.view);
    const img=await bytes(path);
    await checkInput(img,run.readings[i]);
    archive[path]=img.toString('base64');
    if(run.view==='post' && process.argv.includes('--regenerate')) {
      const expected=postFrame(await bytes(p.file),p);
      if(!img.equals(expected)) throw Error('JPEG encoder results differ for '+p.id);
    }
  }
}
const js=(await build({absWorkingDir:fileURLToPath(root),entryPoints:['src/recorded-view.js'],
  write:false,bundle:true,format:'iife',platform:'browser',charset:'utf8',minify:true})).outputFiles[0].text;
let css=await source('readings.css');
let notices='';
for(const font of ['archivo','plex']){
  const path='public/fonts/'+font+'.woff2';
  css=css.replace('./'+path,await dataURL(path,'font/woff2'));
  notices+='\n'+await source('public/fonts/'+font+'-license.txt');
}
notices+='\n'+await source('LICENSE');
const policy=["default-src 'none'", "script-src 'sha256-"+digest(js)+"'", "style-src 'sha256-"+digest(css)+"'",
  "img-src data: blob:", "font-src data:", "connect-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
let html=await source('readings.html');
html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">')
  .replace('<link rel="stylesheet" href="./readings.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="./src/recorded-view.js"></script>','')
  .replaceAll('./public/mark.svg',await dataURL('public/mark.svg','image/svg+xml'))
  .replace('class="brand" href="./"','class="brand" href="#work"')
  .replace('href="./pin.html"','href="https://clagradi.github.io/arrow-witness/pin.html" target="_blank" rel="noopener"')
  .replace('Read the signs yourself','Read the signs online')
  .replace('</footer>',()=>'<details><summary>Licenses</summary>'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('\n','<br>')+'</details></footer>')
  .replace('</body>',()=>'<script id="offline-data" type="application/json">'+JSON.stringify(archive)+'</script><script>'+js+'</script></body>');
if(/NEBIUS_API_KEY|api\.tokenfactory\.nebius\.com|\/Users\/|\/Volumes\/|(?:href|src)="\.\//.test(html)) throw Error('Unexpected dependency');
await mkdir(new URL('field-copy/',root),{recursive:true});
await writeFile(new URL('field-copy/Arrow-Witness-evidence.html',root),html);
console.log('Verified 6 JPEGs. Portable recording prepared.',Buffer.byteLength(html),'bytes.');
