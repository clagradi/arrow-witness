import {readReport,makeReport} from './handoff.js';

export const PACKAGE_LIMIT=8*1024*1024,MAX_PHOTOS=12,PHOTO_LIMIT=700*1024,MAX_EDGE=1440;
const fail=message=>{throw Error(message)};
const size=text=>new TextEncoder().encode(text).length;
const exact=(value,fields)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!fields.includes(k)))fail('Unsupported photo package fields.');};
const equal=(a,b)=>a.length===b.length&&a.every(v=>b.includes(v));
export async function checksum(text){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');}
function jpegBytes(data){
  if(typeof data!=='string'||data.length>PHOTO_LIMIT*1.4||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/u.test(data))fail('Use an embedded JPEG, not an external image URL.');
  const binary=atob(data.split(',')[1]);if(binary.length>PHOTO_LIMIT)fail('Each package photo must be smaller than 700 KB.');
  return Uint8Array.from(binary,c=>c.charCodeAt(0));
}
// Check the compressed header before asking an image decoder to allocate pixels.
function dimensions(bytes){
  if(bytes[0]!==255||bytes[1]!==216)fail('The embedded image is not a JPEG.');
  let at=2;
  while(at+4<bytes.length){
    if(bytes[at++]!==255)fail('Invalid JPEG structure.');
    while(bytes[at]===255)at++;
    const marker=bytes[at++];if(marker===217||marker===218)break;
    const length=(bytes[at]<<8)|bytes[at+1];if(length<2||at+length>bytes.length)fail('Invalid JPEG segment.');
    if([192,193,194].includes(marker))return {width:(bytes[at+5]<<8)|bytes[at+6],height:(bytes[at+3]<<8)|bytes[at+4]};
    at+=length;
  }
  fail('JPEG dimensions are missing.');
}
// A marker allowlist strips metadata without changing quantized image data.
// No "sanitized" flag is trusted. Unsupported JPEG structures are rejected.
function withoutMetadata(bytes){
  const chunks=[bytes.slice(0,2)];let at=2,ended=false;
  while(at<bytes.length){
    const start=at;if(bytes[at++]!==255)fail('Invalid JPEG marker.');while(bytes[at]===255)at++;
    const marker=bytes[at++];
    if(marker===217){chunks.push(bytes.slice(start,at));if(at!==bytes.length)fail('Trailing JPEG data is not allowed.');ended=true;break}
    if(![192,194,196,219,221,218,254,...Array.from({length:16},(_,i)=>224+i)].includes(marker))fail('Unsupported JPEG marker.');
    const length=(bytes[at]<<8)|bytes[at+1];if(length<2||at+length>bytes.length)fail('Invalid JPEG segment.');
    const end=at+length;
    if(marker===192||marker===194){if(length!==17&&length!==11)fail('Unsupported JPEG frame.');const components=bytes[at+7];if(![1,3].includes(components)||bytes[at+2]!==8)fail('Only 8-bit grayscale or three-component JPEG is supported.');}
    const jfif=marker===224&&length===16&&bytes[at+2]===74&&bytes[at+3]===70&&bytes[at+4]===73&&bytes[at+5]===70&&bytes[at+6]===0&&bytes[at+7]===1&&bytes[at+8]===1&&bytes[at+9]===0&&bytes[at+10]===0&&bytes[at+11]===1&&bytes[at+12]===0&&bytes[at+13]===1&&bytes[at+14]===0&&bytes[at+15]===0;
    if(marker===238)fail('JPEG color-transform metadata is unsupported. Reacquire this photo through New photo.');
    if(marker<224||jfif)chunks.push(bytes.slice(start,end));
    at=end;
    if(marker===218){
      const scan=at;let found=false;
      while(at<bytes.length){if(bytes[at]!==255){at++;continue}const next=bytes[at+1];if(next===0||(next>=208&&next<=215)){at+=2;continue}found=true;break}
      if(!found)fail('JPEG scan is truncated.');chunks.push(bytes.slice(scan,at));
    }
  }
  if(!ended)fail('JPEG end marker is missing.');
  const result=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}return result;
}
function embedded(bytes){let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);return 'data:image/jpeg;base64,'+btoa(binary)}
/** Validate/decode every source; remove metadata losslessly, without recompression. */
export async function storedPhoto(data){
  const original=jpegBytes(data),header=dimensions(original);
  if(!header.width||!header.height||header.width>MAX_EDGE||header.height>MAX_EDGE)fail('Package images must be at most 1440 × 1440 pixels.');
  const bytes=withoutMetadata(original),bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
  try{if(bitmap.width!==header.width||bitmap.height!==header.height)fail('Image dimensions do not match its header.')}finally{bitmap.close()}
  const clean=embedded(bytes);return {data:clean,width:header.width,height:header.height,digest:await checksum(clean)};
}
/** New acquisitions are rasterized once, then stored without further JPEG generations. */
export async function sanitizePhoto(data){
  const bytes=jpegBytes(data),header=dimensions(bytes);
  if(!header.width||!header.height||header.width>MAX_EDGE||header.height>MAX_EDGE)fail('Package images must be at most 1440 × 1440 pixels.');
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
  try{
    if(bitmap.width!==header.width||bitmap.height!==header.height)fail('Image dimensions do not match its header.');
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
    const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0);
    const clean=canvas.toDataURL('image/jpeg',.84);jpegBytes(clean);
    return storedPhoto(clean);
  }finally{bitmap.close()}
}
function readingAt(restored,node,index){
  if(!Object.hasOwn(restored.initialReadings,node)||!Number.isInteger(index)||index<0||index>restored.events.length)fail('Photo version refers to an unknown sign or review.');
  let reading=restored.initialReadings[node];for(const event of restored.events.slice(0,index))if(event.node===node)reading=event.to;
  return reading;
}
async function validatePhotos(report,photos,{legacy=false}={}){
  const restored=readReport(JSON.stringify(report));
  if(!Array.isArray(photos)||!photos.length||photos.length>MAX_PHOTOS)fail('Include between 1 and 12 photo versions.');
  const result=[];
  for(const item of photos){
    exact(item,['node','target','eventIndex','reading','data','width','height','digest','links']);
    const expected=readingAt(restored,item.node,item.eventIndex);
    if(item.target!==restored.survey.target||!Array.isArray(item.reading)||!equal(expected,item.reading))fail('Photo and recorded reading/version do not match.');
    if(await checksum(item.data)!==item.digest)fail('Photo checksum mismatch. The image bytes changed.');
    const clean=await storedPhoto(item.data);
    if(clean.width!==item.width||clean.height!==item.height)fail('Photo pixel dimensions do not match.');
    const links=item.links??(legacy?[{eventIndex:item.eventIndex,reading:item.reading}]:null);
    if(!Array.isArray(links)||!links.length||links.length>65)fail('Each photo needs bounded reading links.');
    const checked=[];for(const link of links){exact(link,['eventIndex','reading']);const value=readingAt(restored,item.node,link.eventIndex);if(!Array.isArray(link.reading)||!equal(value,link.reading))fail('Photo reading link does not match the history.');if(checked.some(x=>x.eventIndex===link.eventIndex))fail('Duplicate photo reading link.');checked.push({eventIndex:link.eventIndex,reading:[...value]});}
    if(!checked.some(l=>l.eventIndex===item.eventIndex))fail('Photo acquisition must have a reading link.');
    const sameImage=result.find(p=>p.node===item.node&&p.target===item.target&&p.digest===clean.digest);
    if(sameImage){for(const link of checked)if(!sameImage.links.some(l=>l.eventIndex===link.eventIndex))sameImage.links.push(link)}
    else result.push({node:item.node,target:item.target,eventIndex:item.eventIndex,reading:[...expected],links:checked,...clean});
  }
  if(size(JSON.stringify(result))>7*1024*1024)fail('Decoded photo collection exceeds the 7 MB image allowance.');
  return {restored,photos:result};
}
export async function makePhotoPackage(report,photos){
  const checked=await validatePhotos(report,photos,{legacy:true});
  const restored=checked.restored;
  const canonical=makeReport(restored.survey,restored.initialReadings,restored.evidence.map(e=>({id:e.id,sourceCode:e.source,imported:true,claimedDraft:e.draft})),restored.events);
  const output={format:'arrow-witness-photo-package',version:2,report:canonical,photos:checked.photos};
  if(size(JSON.stringify(output,null,2))>PACKAGE_LIMIT)fail('The photo package exceeds 8 MB. Use fewer or smaller photos.');
  return output;
}
export async function readPhotoPackage(text){
  if(typeof text!=='string'||size(text)>PACKAGE_LIMIT)fail('Choose a photo package smaller than 8 MB.');
  let input;try{input=JSON.parse(text)}catch{fail('The photo package needs valid JSON.')}
  exact(input,['format','version','report','photos']);
  if(input.format!=='arrow-witness-photo-package'||![1,2].includes(input.version))fail('Unsupported photo package version.');
  const checked=await validatePhotos(input.report,input.photos,{legacy:input.version===1});
  return {...checked.restored,photos:checked.photos};
}
