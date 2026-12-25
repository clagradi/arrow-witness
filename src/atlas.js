import {fieldPlans} from './tabletop.js';

// The venue plan is drawn in local pier coordinates, then projected into the field sheet.
const xy=([u,v,z=0])=>[+(401+43*(u-v)).toFixed(2),+(48+23.5*(u+v)-z).toFixed(2)];
const mark=(a,c)=>'<polygon points="'+a.map(t=>xy(t).join(',')).join(' ')+'" fill="'+c+'"/>';
const contour=(p,stroke,width=1,extra='')=>'<path d="M'+p.map(v=>xy(v).join(' ')).join('L')+'" fill="none" stroke="'+stroke+'" stroke-width="'+width+'" '+extra+'/>';
const rect=(a,b,u,v,z=0)=>[[a,b,z],[a+u,b,z],[a+u,b+v,z],[a,b+v,z]];
function block(a,b,u,v,h=16,roof='#f9f8f2',x='#c1c6be',y='#d8dcd0',base=0){
  const k=rect(a,b,u,v,base),r=rect(a,b,u,v,h+base);
  return mark([k[1],k[2],r[2],r[1]],x)+mark([k[2],k[3],r[3],r[2]],y)+mark(r,roof);
}
function shadow(a,b,u,v,h){return mark(rect(a+h*.007,b+h*.003,u,v),'#3a493922');}
function pavilion(a,b,u,v,h,col='#f9faf5'){
  let s=shadow(a,b,u,v,h)+block(a,b,u,v,h,col,'#b4bdb9','#d7dcd4');
  for(let i=.17;i<u-.24;i+=.43)s+=mark([[a+i,b+v,3],[a+i+.23,b+v,3],[a+i+.23,b+v,h-5],[a+i,b+v,h-5]],'#809496');
  s+=block(a-.06,b-.06,u+.12,v+.12,3,col,'#9baca8','#c0cac5',h);
  s+=contour([...rect(a+.13,b+.13,u-.26,v-.26,h+3),[a+.13,b+.13,h+3]],'#bec9c5',1);
  if(u>1.3)s+=block(a+.27,b+.2,u*.3,.26,4,'#edf1ef','#a9b5b4','#b9c9c4',h+3);
  return s;
}
function tree(a,b,k=1) {
  const [x,y]=xy([a,b]);
  return '<g transform="translate('+x+' '+y+') scale('+k+')"><ellipse cx="6" cy="0" rx="9" ry="3.5" fill="#435b4826"/><path d="M0 0v-12" stroke="#698073" stroke-width="2.2"/><ellipse cy="-15" rx="7.5" ry="11" fill="#608c7b"/><ellipse cx="-2.6" cy="-17.4" rx="5.8" ry="8.7" fill="#95b49a"/></g>';
}
function tent(a,b,color){
  let s=shadow(a,b,.8,.82,13)+block(a,b,.8,.82,10,'#f8f8ec','#a8b7b7','#d6dbcd');
  for(let i=0;i<5;i++)s+=mark(rect(a-.05+.18*i,b-.04,.18,.9,11),i%2===0?color:'#fffdf8');
  return s;
}
const anchors={A:[0,7],B:[3,6],C:[3,3],D:[7,3],E:[5,7],F:[10,6],G:[7,0]};
const edges={
  'Astraight':[[3,7]],Bstraight:[],Cright:[],Dright:[[7,7]],Estraight:[[3,7]],
  Dleft:[],Dstraight:[[8.5,3],[8.5,0]],Fstraight:[[10,0]],Fleft:[[8.5,6],[8.5,7]],
};
function ribbon(from,arrow,to){
  return [anchors[from],...(edges[from+arrow]??[]),anchors[to]];
}
function pierLayer(plan) {
  let s='<defs><pattern id="tide" width="79" height="52" patternUnits="userSpaceOnUse"><path d="M4 13l8 3 12-4m28 25 6 2 7-2" stroke="#fff" stroke-width="1.1" fill="none" opacity=".52"/></pattern></defs>';
  s+='<rect width="920" height="536" fill="#cfe2e2"/><rect width="920" height="536" fill="url(#tide)"/>';
  // Floating treads and mooring piles.
  for(const [a,b,u,v] of [[-2.6,6.6,3,.8],[9.55,7.5,1,3],[1.3,8.1,.5,2.4],[2.65,8.1,.5,2.4],[.65,10.4,6.8,.5],[11,1.3,1.8,.8]]){
    s+=block(a,b,u,v,6,'#e1dcd1','#a5aea6','#b1bab3',-6);
  }
  s+=block(-.75,-.78,11.65,9.1,13,'#edede5','#a7b6b3','#bbc8c3',-13);
  for(let k=0;k<11;k++)s+=contour([[k,8.32,-1],[k,8.32,-12]],'#96aaa5',1);
  for(let i=0;i<6;i++)s+=contour([[-.65,1.1*i],[10.78,1.1*i]],'#e3e3da',1);
  for(let i=0;i<9;i++)s+=contour([[1.25*i,-.62],[1.25*i,8.12]],'#e3e3da',1);
  s+=mark(rect(.2,2.6,1.7,3.8),'#d0ddc8')+mark(rect(3.8,3.8,2.42,2.35),'#ccd9c4')+mark(rect(3.9,.05,2.1,1.86),'#cddcc7');
  for(const [a,b,u,v] of [[2.28,2.26,5.46,5.48],[-.65,6.43,4,1.18],[6.38,-.55,4.14,1.13],[9.52,-.4,.99,7]]){
    s+=contour([...rect(a,b,u,v),[a,b]],'#d4d7cc',1.3);
  }
  const lines=plan.nodes.flatMap(n=>Object.entries(n.edges).map(([arrow,e])=>ribbon(n.id,arrow,e.to)));
  for(const [width,color] of [[29,'#dddfd7'],[26,'#fffef9']])for(const line of lines)s+=contour(line,color,width,'stroke-linecap="round" stroke-linejoin="round"');
  for(const line of lines)s+=contour(line,'#a8b2ae',2.4,'stroke-linecap="round" stroke-dasharray="2 7"');
  // The short stair flight is a distinct physical link even where its endpoint is shared.
  for(let y=.8;y<2.1;y+=.17)s+=contour([[8.26,y],[8.74,y]],'#a1a99e',1.7);
  for(const [a,b,u,v,h] of [[.06,-.05,2.81,1.45,17],[.06,1.56,1.19,.46,13],[4.04,4.1,1.46,1.03,13],[7.78,3.64,1.53,1.47,23],[.21,4.22,1.67,1.47,17]])s+=pavilion(a,b,u,v,h);
  for(let j=0;j<3;j++)s+=tent(3.65+j*1.04,1.35,['#e59865','#d8b15d','#718e95'][j]);
  for(let j=0;j<3;j++)s+=tent(.4+j*.006,2.29+j*.55,'#789592');
  for(const [a,b,k] of [[.35,1.9,.65],[1.9,1.98,.8],[2.16,.65,.6],[2.33,4.6,.7],[1.64,6,.83],[.4,5.93,.7],[.73,6.15,.85],[5.78,4.1,.85],[5.76,4.55,.65],[4.38,5.66,.92],[4.82,5.73,.69],[5.37,5.61,.87],[3.91,.56,.73],[4.25,.4,.94],[5.86,.51,.73],[8.04,5.42,.64],[8.6,5.39,.93],[9.13,5.46,.65],[9.36,2.24,.84],[9.37,1.76,.73],[6.32,7.83,.77],[6.83,7.84,.77],[7.33,7.85,.64]])s+=tree(a,b,k);
  s+=pavilion(5.5,-1.62,2.92,1.02,36,'#fffdf4')+block(6.25,-.6,1.5,.35,4,'#347664','#30574b','#1f5545',16);
  s+='<g transform="translate(145 389) rotate(28)"><ellipse rx="68" ry="18" fill="#87b9bd" opacity=".5"/><path d="M-65 -12H34Q55 -12 70 0Q49 15 34 15H-65Z" fill="#708e93"/><path d="M-65 -17H34Q55 -17 70 -5Q49 9 34 9H-65Z" fill="#fffdf7"/><rect x="-46" y="-13" width="65" height="18" rx="4" fill="#638e94"/><rect x="-45" y="-18" width="64" height="16" rx="4" fill="#faf6ea"/><path d="M-26 -14v9M-21 -14v9M-16 -14v9" stroke="#de7251" stroke-width="2"/></g>';
  return s;
}

const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function coords(plan,pier){
  if(pier)return Object.fromEntries(Object.entries(anchors).map(([k,p])=>[k,xy(p)]));
  // Imported plans are schematics. Distances are taken from the file, never from layout.
  const sorted=plan.nodes.filter(n=>n.id!==plan.goal);
  const pts=sorted.map(({id},i)=>{const a=i/Math.max(1,sorted.length)*Math.PI*2-Math.PI;return [id,[460+349*Math.cos(a),268+188*Math.sin(a)]]});
  return Object.fromEntries([...pts,[plan.goal,[460,268]]]);
}
// Keep the printed board and its onscreen trace aligned. A custom survey
// can use the same labels, but only the exact physical plan uses this layout.
const studioKey=JSON.stringify(fieldPlans()[0].survey.plan);
const studioPins={A:[161,243],B:[402,243],C:[402,409],G:[759,243]};
const studioBends={Bstraight:[[402,94],[759,94]],Cleft:[[161,409]]};
function studioLayer(){
  const labels=[
    [280,284,'12 m'],[580,215,'24 m · level'],[456,339,'6 m'],[280,388,'10 m'],
    [580,66,'8 m · stairs']
  ];
  return '<g id="studioBoard" aria-hidden="true">'+
    '<defs><pattern id="grid" width="23" height="23" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#bed0c9"/></pattern></defs>'+
    '<rect width="920" height="536" fill="#e6efeb"/><rect width="920" height="536" fill="url(#grid)"/>'+
    '<path d="M161 243H759 M402 243V409H161V243 M402 243V94H759V243" fill="none" stroke="#bfd3cc" stroke-width="31" stroke-linejoin="round"/>'+
    '<path d="M161 243H759 M402 243V409H161V243 M402 243V94H759V243" fill="none" stroke="#fcfdf8" stroke-width="26" stroke-linejoin="round"/>'+
    '<path d="M161 243H759 M402 243V409H161V243" fill="none" stroke="#a1b3ac" stroke-width="3"/>'+
    '<path d="M402 243V94H759V243" fill="none" stroke="#987558" stroke-width="3" stroke-dasharray="6 6"/>'+
    Array.from({length:11},(_,i)=>'<path d="M'+(540+i*8)+' 82v24" stroke="#ac8b65" stroke-width="3"/>').join('')+
    labels.map(([x,y,label])=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="#385450" font-weight="570" font-size="18">'+label+'</text>').join('')+
    '</g>';
}

// Parallel approaches to the same destination must remain distinguishable.
// The stop symbol is drawn on the exact branch selected by the observation.
function linkBetween(plan,loc,from,dir,to){
  const [x,y]=loc[from],[u,v]=loc[to];
  if(from===to)return [[x-26,y+42],[x+26,y+42],[x,y]];
  const edges=plan.nodes.find(n=>n.id===from).edges;
  const parallel=Object.keys(edges).filter(d=>edges[d].to===to).sort();
  if(parallel.length<=1)return [loc[to]];
  const scale=46*(parallel.indexOf(dir)-(parallel.length-1)/2)/Math.hypot(u-x,v-y);
  return [[(x+u)/2-(v-y)*scale,(y+v)/2+(u-x)*scale],[u,v]];
}
export function atlas(plan,pier,route,selected) {
  const studio=!pier&&JSON.stringify(plan)===studioKey;
  const loc=studio?studioPins:coords(plan,pier);
  let s=pier?pierLayer(plan):studio?studioLayer():'<rect width="920" height="536" fill="#e2ece9"/>';
  if(!pier&&!studio){
    for(const n of plan.nodes)for(const [dir,e] of Object.entries(n.edges)){
      const points=[loc[n.id],...linkBetween(plan,loc,n.id,dir,e.to)];
      s+='<path d="M'+points.map(pt=>pt.join(' ')).join('L')+'" fill="none" stroke-width="3" '+
        (e.stairs?'stroke="#9e7555" stroke-dasharray="5 6"':'stroke="#adc5be"')+'/>';
    }
  }
  const line=route.path.flatMap((id,i)=>{
    if(!i)return [loc[id]];
    const last=route.path[i-1],dir=route.arrows[i-1];
    if(studio)return [...(studioBends[last+dir]??[]),loc[id]];
    return pier?ribbon(last,dir,id).slice(1).map(xy):linkBetween(plan,loc,last,dir,id);
  });
  const ink=route.ok?'#14715b':'#d13d1d';
  // The graph retains the blocked edge for diagnosis. A visitor stops before its treads.
  let stairMark='';
  if(route.reason==='blocked-stairs'&&line.length>1){
    const tail=pier||studio?line.splice(-2):[line.pop()];
    const [sx,sy]=line.at(-1),[ex,ey]=tail[0];
    const cut=pier ? .29 : studio ? .303 : .52;
    const stop=[sx+cut*(ex-sx),sy+cut*(ey-sy)];
    line.push(stop);
    const onward='M'+[stop,...tail].map(pt=>pt.join(' ')).join('L');
    s+='<path d="'+onward+'" fill="none" stroke="#975340" stroke-width="4" stroke-dasharray="4 7" opacity=".8"/>';
    stairMark='<g id="stairStop" transform="translate('+stop.join(' ')+')"><title>Walk stops at stairs</title><circle r="16" stroke="#fffefb" stroke-width="3" fill="#aa361c"/><path d="M-8 0h16" stroke="white" stroke-width="4" stroke-linecap="round"/></g>';
  }
  if(line.length>1){
    const d='M'+line.map(p=>p.join(' ')).join('L');
    s+='<g stroke-linejoin="round" stroke-linecap="round" fill="none"><path stroke="#fffefb" stroke-width="14" d="'+d+'"/><path id="walkPath" stroke="'+ink+'" stroke-width="8" d="'+d+'"/></g>';
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i-1],[u,v]=line[i];
      if(Math.hypot(u-x,v-y)<43)continue;
      s+='<path d="M-6 -5L1 0L-6 5" transform="translate('+((x+u)/2)+' '+((y+v)/2)+') rotate('+(Math.atan2(v-y,u-x)*180/Math.PI)+')" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>';
    }
  }
  const last=route.path.at(-1),repeat=route.reason==='loop'&&last;
  for(const n of plan.nodes){
    const [x,y]=loc[n.id],active=selected===n.id,goal=n.id===plan.goal;
    const visited=(route.reason==='blocked-stairs'?route.path.slice(0,-1):route.path).includes(n.id),code=String(n.id);
    const color=goal?'#166849':active?'#172d33':visited?ink:'#5d706f';
    const width=Math.max(37,Math.min(126,16+code.length*11));
    const label=studio?n.label:goal?'Main Hall':n.id==='F'?'South gate':n.id==='A'?'West gate':active?n.label:'';
    const reveal=(pier||studio)&&label;
    const tagW=label.length*8.15+24;
    s+='<g '+(goal?'':'class="pin" data-select="'+escape(n.id)+'" role="button" tabindex="0" aria-label="'+escape(n.id)+' '+escape(n.label)+' — inspect sign" aria-pressed="'+active+'"')+' transform="translate('+x+' '+y+')">';
    if(active||n.id===repeat)s+='<circle r="26" fill="'+(active?'#fadc5e':'#fdb49b')+'" opacity=".65"/>';
    s+='<rect class="target" x="'+(-width/2)+'" y="-18.5" width="'+width+'" height="37" rx="18.5" fill="'+color+'" stroke="'+(active?'#ffdc45':'white')+'" stroke-width="'+(active?5:3)+'"/>';
    s+='<text x="0" y="6.4" text-anchor="middle" fill="#fff" font-size="18" font-weight="760"'+(code.length>7?' textLength="'+(width-16)+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+escape(code)+' </text>';
    if(reveal){
      const offset=studio?(n.id==='A'?-66:n.id==='B'?-65:32):n.id==='D'?-62:goal?-98:31;
      const shift=studio&&n.id==='B'?-100:0;
      s+='<g transform="translate('+shift+' 0)">';
      s+='<rect x="'+(-tagW/2)+'" y="'+offset+'" width="'+tagW+'" height="28" rx="4" fill="'+(goal?'#166849':'#fffef8')+'"/><text y="'+(offset+19)+'" text-anchor="middle" fill="'+(goal?'#fff':'#203437')+'" font-size="16" font-weight="660">'+escape(label)+'</text>';
      s+='</g>';
      if(goal&&!studio)s+='<path d="M0 -70v48" stroke="#166849" stroke-width="2"/>';
    }
    s+='</g>';
  }
  if(line.length>1)s+='<circle id="walker" r="10" stroke="#162b30" stroke-width="3" fill="#ffdb4d" visibility="hidden"/>';
  return s+stairMark;
}
