import {readFile,writeFile} from 'node:fs/promises';
const names='arrow-left arrow-right arrow-up arrow-down arrow-up-right arrow-down-to-line arrow-left-right chevron-down chevron-right circle-alert map-pin corner-up-right accessibility circle-check circle-help check x printer scan-line play pause rotate-ccw route camera image-plus upload download file-json shield-check refresh-cw info maximize-2 binoculars footprints signpost move-right map arrow-right-left clipboard-check eye list-checks focus book-open'.split(' ');
const symbols=await Promise.all(names.map(async name=>{
  const svg=await readFile('node_modules/lucide-static/icons/'+name+'.svg','utf8');
  return '<symbol id="'+name+'" viewBox="0 0 24 24">'+svg.split(/<svg[^>]*>/)[1].split('</svg>')[0]+'</symbol>';
}));
await writeFile('public/icons.svg','<!-- Lucide, ISC license. See lucide-license.txt. -->\n<svg xmlns="http://www.w3.org/2000/svg">'+symbols.join('\n')+'</svg>\n');
