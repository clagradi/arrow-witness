// Original illustrated fixtures. These are rendered test panels, never camera evidence.
function noise(seed) {
  let n=seed;
  return ()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296};
}
function rawArrow(c,x,y,side,dir) {
  c.save();
  c.translate(x,y);
  c.rotate({right:0,left:Math.PI,straight:-Math.PI/2,back:Math.PI/2}[dir]);
  c.scale(side/100,side/100);
  c.fill(new Path2D('M-46 -8H14L-9 -32L3 -44L47 0L3 44L-9 32L14 8H-46Z'));
  c.restore();
}
const cache=new Map();
export function specimen(id,arrows,target='Main Hall',change=false){
  const key=JSON.stringify([id,arrows,target,change]);
  if(cache.has(key))return cache.get(key);
  const el=document.createElement('canvas');
  el.width=1000;el.height=556;
  const c=el.getContext('2d',{willReadFrequently:true});
  const random=noise(302+id.charCodeAt(0));
  const rect=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h)};
  const grad=(x,y,a,b,values)=>{let g=c.createLinearGradient(x,y,a,b);values.forEach((v,i)=>g.addColorStop(i/(values.length-1),v));return g};
  rect(0,0,1000,556,grad(0,0,900,520,['#426167','#97acb0','#cbc6b5']));
  c.save();
  c.filter='blur(8px)';
  c.translate(0,-16);
  c.transform(1,-.077,.028,1,0,34);
  for(let i=0;i<8;i++){
    rect(-134+183*i,15,160,543,grad(0,0,0,566,['#6e9397','#e8f4ec','#bed4d3']));
    rect(-134+183*i,73,170,11,'#627776');
    rect(-134+183*i,239,170,14,'#536c70');
    rect(-134+183*i,383,170,22,'#70817f');
    rect(-134+183*i,470,140,165,random()<.58?'#6a8775':'#3e5b57');
    rect(-106+183*i,-60,54,670,grad(-106+183*i,0,-52+183*i,0,['#e2ddcd','#92a29e','#667974']));
  }
  rect(-26,-55,1190,101,'#384b4b');
  rect(-26,38,1190,12,'#273b3b');
  rect(-26,87,1190,24,'#66726f');
  for(let i=0;i<5;i++){
    c.beginPath();c.arc(34+233*i,499+25*random(),33+39*random(),0,Math.PI*2);c.fillStyle=i%2?'#44664b':'#849269';c.fill();
  }
  rect(-24,496,1200,12,'#dedbba');
  c.restore();
  c.save();
  c.transform(1,-.042,-.011,1,0,22);
  for(const x of [256,734]){
    rect(x,-100,24,724,grad(x,0,x+24,0,['#293638','#7a8984','#36403e','#1f2e31']));
    rect(x-6,445,36,13,'#445050');
  }
  c.save();
  c.shadowColor='#172b2ed9'; c.shadowBlur=27; c.shadowOffsetY=16; c.shadowOffsetX=4;
  rect(83,100,834,331,'#16242b');
  c.restore();
  rect(81,94,834,331,'#17282d');
  rect(81,94,834,9,'#46585a');
  rect(90,103,816,310,grad(90,103,886,410,['#263a3e','#1a2e33','#12272d']));
  rect(108,124,778,176,grad(120,105,884,332,change?['#d8ffdf','#8af1bc']:['#fff1a0','#fadc55','#f6c94a']));
  c.fillStyle='#19282b';
  c.textBaseline='middle';
  c.font='780 92px Archivo, sans-serif';
  c.fillText(target,145,219,arrows.length>1?432:550);
  if(arrows.length===1)rawArrow(c,787,212,137,arrows[0]);
  else if(arrows.length)arrows.slice(0,4).forEach((a,i)=>rawArrow(c,610+(i+.5)*(256/arrows.length),212,Math.min(96,236/arrows.length),a));
  else rect(698,148,165,128,'#637274');
  c.fillStyle='#f0f2e8';
  c.font='560 42px Archivo, sans-serif';
  c.fillText('Terrace',147,358);
  rawArrow(c,791,356,64,'straight');
  for(const x of [99,896])for(const y of [113,401]){
    c.fillStyle='#849391';c.beginPath();c.arc(x,y,3,0,2*Math.PI);c.fill();
  }
  rect(92,106,811,307,grad(84,123,740,273,['#eaf6ff10','#f5fbff14','#eefffe00','#34424405']));
  c.restore();
  const data=c.getImageData(0,0,1000,556);
  for(let i=0;i<data.data.length;i+=4){
    const val=(random()+random()-1)*8;
    for(let k=0;k<3;k++)data.data[i+k]+=val;
  }
  c.putImageData(data,0,0);
  const url=el.toDataURL('image/jpeg',.89);
  if(cache.size>24)cache.clear();
  cache.set(key,url);
  return url;
}

export async function compress(file){
  if(!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>12*1024*1024)throw Error('Use a JPG, PNG or WebP up to 12 MB.');
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  try {
    let edge=Math.min(Math.max(bitmap.width,bitmap.height),1440);
    for(let i=0;i<3;i++){
      const c=document.createElement('canvas');
      const ratio=edge/Math.max(bitmap.width,bitmap.height);
      c.width=Math.max(1,Math.round(bitmap.width*ratio));c.height=Math.max(1,Math.round(bitmap.height*ratio));
      const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0,c.width,c.height);
      const url=c.toDataURL('image/jpeg',.86);
      if(url.length<1_370_000)return url;
      edge*=.73;
    }
  }finally{bitmap.close()}
  throw Error('This image is still too large. Try a tighter crop.');
}
