import * as T from 'three';
import {WALL_STEP} from '../highClimb.js';
import {paintWall} from '../../parkour/wallPaint.js';
import {canyonWalls,lazyLine} from '../../parkour/layout.js';
import {cornerPaint,turnSign} from '../ascentPaint.js';
import {batch,sign,paving,palm,garden,randomSource,weathered} from './art.js';
import {lighthouse,house} from './bay.js';
import {harbor,obstacle,structure} from './harbor.js';

const teal=0x08737e,ink=0x17354b,gold=0xffbd24,sand=0xffdfa8,brick=0xb75639;
const paint=[0xf99056,0x55afaf,0xf3b951,0xf6dfaa,0xe06b57,0x83b7d2,0xe99888];

function stripe(a,x,y,s,width=2.6){
  a.box(ink,x,y+.009,-s,width,.012,.29);
  a.box(gold,x,y+.017,-s,width-.13,.009,.144);
}
function arrows(a,x,y,s,angle=0){
  for(const side of [-1,1])for(let j=0;j<2;j++){
    const dx=side*.218,dz=j*.38;
    a.box(gold,x+dx*Math.cos(angle)+dz*Math.sin(angle),y+.015,-s+dz*Math.cos(angle)-dx*Math.sin(angle),
      .44,.013,.129,0,angle-side*.57);
  }
}
function finish(scene,a,x,y,s,w){
  for(let i=0;i<20;i++)for(let j=0;j<2;j++)
    a.box((i+j)%2?ink:sand,x+(i-9.5)*w/20,y+.016,-s+j*.23,w/20,.023,.23);
  for(const side of [-1,1]){
    const u=x+side*w*.5;
    a.box(teal,u,y+1.96,-s,.16,3.92,.16);
    a.box(gold,u,y+3.5,-s,.195,.86,.19);
    a.box(ink,u,y+.25,-s,.34,.5,.34);
  }
  a.box(ink,x,y+3.4,-s,w,.89,.16);
  sign(scene,'F I N I S H',x,y+3.4,-s+.086,w*.77,.75,'#18354e','#ffda55');
}

// Leave stretches of open water between islands. The town rises with the
// pier so there is still a skyline above the long ladder and the last dive.
function islands(scene,r){
  const a=batch(scene,false),rand=randomSource(3258);
  const {box,beam,spike,cylinder}=a;
  const pier=!!r.range;
  for(const side of [-1,1]){
    for(let j=0;j<Math.ceil((r.end+18)/11);j++){
      const s=j*11-10;
      if(!pier && side<0 && s>135)continue;
      const gap=(j+side*3)%5===0;
      const u=r.x+side*((pier?14:10)+(gap?14:0)+rand()*5);
      const floor=(pier && s>55?2:0)+rand()*3;
      box(0xa05136,u+side*3,floor/2-3,-s,15,6+floor,13,0,rand(),0,cylinder);
      box(0xe9ab70,u+side*3,floor-.55,-s,14,1.06,12,0,rand(),0,cylinder);
      box(0x719548,u+side*3,floor-.12,-s,13.6,.31,11,0,0,0,cylinder);
      const levels=1+Math.floor(rand()*3)+(pier && s>55?2:0);
      house(a,u,floor,-s,-side*Math.PI/2,9.12,levels,paint[(j+3+side*2)%7],j+1);
      palm(a,u-side*2,floor,-s+3,4.3+rand()*6,j+3);
      garden(a,u-side*2.5,floor,-s,2.2,j);
    }
  }
  lighthouse(a,r.x-17,0,-r.end-8,1.8);
  lighthouse(a,r.x+18,0,-40,1.26);
  // Pennants hang outside jumping and swinging clearance.
  for(const s of pier?[0,20,49]:[23,47,79,108,136]){
    const y=pier?7:13;
    for(let k=0;k<24;k++){
      const height=n=>y+2.8*((n-12)/12)**2;
      const u=r.x+k-12,v=height(k);
      beam(ink,u,v,-s,u+1,height(k+1),-s,.036);
      box([sand,teal,0xee5628,gold][k%4],u+.5,(v+height(k+1))/2-.4,-s,.77,.85,.075,.21,.14,Math.PI,spike);
    }
  }
  a.bake();
}

function skyline(scene,r){
  const a=batch(scene),{box,cylinder}=a;
  const x=r.x,H=r.decks[0].frontY;
  const channel=new T.Group();
  channel.position.set(r.lane.x,0,r.lane.z);
  channel.rotation.y=r.lane.yaw;scene.add(channel);
  const line=batch(channel);
  finish(channel,line,0,r.summit.frontY,r.finish,3.8);
  line.bake();
  for(const p of r.decks){
    const {x:u,frontY:h,w,front,back}=p,z=(front+back)/2,d=front-back;
    const panel=p.panel;
    if(p.sideSupport){
      box(ink,u,h-.268,z,w,.384,d-.006);
      box(gold,u,h-.038,z,w+.005,.076,d-.004);
      for(let j=0;j<8;j++)box(teal,u,h-.218,front-.4-j*.88,w+.022,.26,.093);
      continue;
    }
    const bend=p===r.corner || p===r.exit;
    if(bend){
      const face=p===r.corner;
      const stone=new T.MeshStandardMaterial({color:brick});
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),
        [stone,face?cornerPaint(false):stone,stone,stone,face?turnSign():cornerPaint(true),stone]);
      mesh.position.set(u,h/2,z);mesh.receiveShadow=mesh.castShadow=true;
      scene.add(mesh);continue;
    }
    box(panel>=0?0xd48755:0xab5c42,u,(h-4.54)/2,z,w-.002,h+3.46,d-.002);
    box(ink,u,h-.415,z,w,.23,d);
    box(teal,u,h-.21,z,w,.192,d);
    box(sand,u,h-.06,z,w,.12,d);
    if(panel>=0){
      const source=canyonWalls[panel];
      paintWall(channel,{...source,x:source.x-x,frontY:h,panel},h-r.lane.y);
      continue;
    }
    for(const side of [-1,1]){
      box(teal,u+side*(w/2-.092),h+.005,z,.094,.009,d-.022);
      box(gold,u+side*(w/2-.21),h+.005,z,.037,.008,d-.022);
    }
    for(let t=front-1.7;t>back;t-=1.7)box(0xce9466,u,h+.003,t,w-.53,.005,.019);
    if(p===r.runway || p===r.ledge){
      const edge=u+w/2;
      box(gold,edge,h-.063,z,.024,.127,d);
      sign(scene,p===r.runway?'↑  WALL RUN':'←  LEAP',edge+.016,h-.78,z,d*.85,.39,'#123648','#ffd456',false,Math.PI/2);
      if(p===r.runway){
        sign(scene,'WALL RUN',u,h+.023,z,3.1,.74,'#143649','#ffcb31',true,Math.PI/2);
        for(const t of [1,-3])arrows(a,r.lane.x+t,h,-r.lane.z,r.lane.yaw);
      }
    }
  }
  for(const p of r.parts){
    const {x,y,z,w,h,d,kind}=p;
    box(kind==='post'?ink:teal,x,y+h/2,z,w,h,d,0,0,0,kind==='pole'?a.round:undefined);
    if(kind!=='post'){
      box(gold,x,y+h*.75,z,w+.012,h*.51,d+.013);
      if(kind==='bar')sign(scene,'↓  SLIDE',x,y+h*.5,z+d/2+.012,1.7,.19);
    }else{
      box(gold,x,y+h-.11,z,w+.03,.14,d+.03);
    }
  }
  const start=r.approachX;
  stripe(a,start,H,25.5);
  sign(scene,'SPEED',start,H+.02,-24.31,2.46,.69,'#134158','#fff4cc',true);
  stripe(a,start-.25,H,lazyLine.stripe,2.06);
  sign(scene,'↖  LAZY',start-1.65,H+.02,-lazyLine.stripe+.87,2.18,.72,'#134158','#fff4cc',true);
  arrows(a,start-.92,H,lazyLine.stripe+.92,Math.PI/4);
  arrows(a,x,H,45.7);
  for(const [s,text] of [[r.slideStripe,'SLIDE'],[69.85,'SWING'],[82.85,'PRECISION'],[95.85,'REBOUND']]){
    stripe(a,x,H,s);
    sign(scene,text,x,H+.02,-s+1.19,2.46,.69,'#134158','#fff4cc',true);
  }
  for(const s of [18,33,38])arrows(a,start,H,s);
  for(const s of [56.4,65.7,80.2,92,109])arrows(a,x,H,s);
  for(const c of r.stages.filter(c=>['roll','shoulder','corner'].includes(c.id))){
    arrows(a,x,c.y,-c.z+4);
    sign(scene,c.name.toUpperCase(),x,c.y+.017,c.z-2,2.65,.64,'#15455b','#fff6d3',true);
  }
  for(const side of [-1,1]){
    const u=start+side*3.65;
    box(brick,u,-.8,-17,1.6,5,1.6,0,0,0,cylinder);
    garden(a,u,1.69,-17,1.25,3);
    palm(a,u,1.69,-17,5.2,3);
  }
  weathered(a.bake(),true);
}

function pierPiece(group,p,i){
  const {x,y,z,w,h,d,kind}=p;
  if(['rail','post','shutter'].includes(kind)){structure(group,p,i,false);return;}
  const a=batch(group),{box}=a;
  if(kind==='quay'){
    box(0xc87346,x,y+(h-.24)/2,z,w,h-.24,d);
    box(teal,x,y+h*.28,z,w+.024,h*.48,d+.024);
    box(ink,x,y+.13,z,w+.035,.26,d+.035);
    box(sand,x,y+h*.54,z,w+.055,.11,d+.055);
    box(sand,x,y+h-.12,z,w+.088,.24,d+.088);
    for(let j=0;j<d;j+=4.2){
      const v=z+d/2-j-.54;
      box(brick,x,y+(h-.29)/2,v,w+.065,h-.29,.41);
      box(ink,x,y+h-.19,v,w+.117,.4,.48);
      box(gold,x,y+h-.195,v,w+.131,.18,.5);
      if(d>2)garden(a,x,y+h,v-1,.62,j);
    }
    if(w>6 && h>3)sign(group,'MANTLE   →',x+1.48,h*.63,z+d/2+.06,2.97,.61);
  }else if(p.rungs){
    for(const dir of [-1,1]){
      box(ink,x+dir*(w-p.railWidth)/2,y+h/2,z,p.railWidth,h,d);
      box(gold,x+dir*(w-p.railWidth)/2,y+h/2,z+d/2,.08,h-.04,.034);
      for(let j=1;j<=p.rungs;j++)box(j%3? sand:gold,x,y+p.rungStep*j,z+dir*(d/2-.036),w-.17,p.rungHeight,.072);
    }
  }else if(kind==='guard'){
    box(gold,x,y+h-.06,z,w,.12,d);
    box(ink,x,y+.42,z,w-.04,.07,d);
    for(let t=-2;t<=2;t++)box(teal,x,y+.44,z+t*(d-.14)/4,w-.02,.88,.11);
  }else if(p.takeoff){
    box(ink,x,y+h/2,z,w,h,d);
    box(gold,x,y+h-.08,z,w+.02,.105,d+.025);
  }else{
    const walk=kind==='walkway',cap=walk?.08:.12;
    const core=walk?ink:p.highClimb?0x316687:teal;
    box(core,x,y+(h-cap)/2,z,w,h-cap,d);
    box(walk?teal:gold,x,y+h-cap/2,z,w,cap,d);
    if(p.highClimb){
      // vaultPose plants alternating hands at fixed intervals below the
      // lip. Continuous seams accept the whole range of lateral approaches.
      const face=z+d/2;
      for(let k=1;k*WALL_STEP<h;k++){
        const grip=y+h-k*WALL_STEP;
        box(k%3?teal:ink,x,grip-.24,face,w-.44,.42,.034);
        box(ink,x,grip-.092,face+.024,w-.48,.108,.063);
        box(k%4?sand:gold,x,grip-.034,face+.036,w-.42,.068,.104);
      }
      for(const side of [-1,1])box(gold,x+side*(w/2-.1),y+(h-cap)/2,face,.14,h-cap,.062);
    }else if(kind==='wall' && y>0){
      sign(group,'↑  WINDOW',x,y+h*.5,z+d/2+.025,w*.87,.46);
    }else if(walk){
      for(const side of [-1,1])box(gold,x+side*(w/2-.08),y+h+.006,z,.12,.012,d-.02);
    }
  }
  a.bake();
}
function landingPad(scene,p){
  const d=p.front-p.back,canvas=document.createElement('canvas');
  canvas.width=800;canvas.height=1520;
  const g=canvas.getContext('2d');
  g.fillStyle='#132e48';g.fillRect(0,0,800,1520);
  g.fillStyle='#047780';g.fillRect(24,24,752,1472);
  g.strokeStyle='#16445a';g.lineWidth=5;
  for(let y=80;y<1520;y+=80){
    g.beginPath();g.moveTo(24,y);g.lineTo(776,y);g.stroke();
    for(const x of [34,714]){
      g.fillStyle='#ffc530';g.fillRect(x,y-30,52,58);
    }
  }
  for(const [radius,color] of [[302,'#132e48'],[282,'#ffbc21'],[209,'#14384b'],[183,'#ffe6ae'],[102,'#ffae12']]){
    g.beginPath();g.arc(400,732,radius,0,Math.PI*2);g.fillStyle=color;g.fill();
  }
  for(const y of [197,311,1196,1310]){
    g.lineWidth=42;g.strokeStyle='#ffd448';
    g.beginPath();g.moveTo(265,y+46);g.lineTo(400,y-36);g.lineTo(535,y+46);g.stroke();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const mesh=new T.Mesh(new T.PlaneGeometry(p.w,d),new T.MeshStandardMaterial({map,roughness:.82}));
  mesh.rotation.x=-Math.PI/2;mesh.position.set(p.x,p.frontY+.012,(p.front+p.back)/2);
  mesh.receiveShadow=true;scene.add(mesh);
}
function pier(scene,r,opacity){
  const {x,upper,end,range}=r;
  const a=batch(scene),{box}=a;
  const center=(18-end)/2;
  box(brick,x,-2.6,center,19,5,18+end);
  paving(scene,x,0,center,19,18+end,0xe9ecf1);
  for(const side of [-1,1]){
    box(ink,x+side*2.78,.005,-15,.087,.009,64);
    for(let i=0;i<14;i++){
      const u=x+side*(i>=12?10.42:8.14),z=15-i*8;
      box(teal,u,.22,z,1.8,.44,6.42);
      garden(a,u,.44,z,1.56,i);
      if(i%2)palm(a,u,.44,z,5.4+i*.21,i);
    }
  }
  for(const [s,text,y] of [[-10,'VAULT',0],[4,'SLIDE',0],[13.85,'WINDOW',0],[22.75,'CLIMB',0],[29.85,'JUMP',1.94],[37.7,'ROLL',2.17]]){
    stripe(a,x,y,s);
    sign(scene,text,x,y+.022,-s+1.15,2.23,.64,'#15455b','#fff6d3',true);
  }
  for(const s of [-12.7,-5.1,1,10,18,20,26.4,46])arrows(a,x,s===26.4?1.94:0,s);
  arrows(a,x,0,51.15,-Math.PI/2);
  arrows(a,upper,2.52,56);arrows(a,upper,9.12,64);
  arrows(a,upper,0,46.8);
  arrows(a,x+1.45,0,44.5,-Math.PI/2);
  arrows(a,upper,r.top,74);stripe(a,upper,r.top,76.4);
  sign(scene,'JUMP',upper,r.top+.024,-75.38,2.48,.7,'#153549','#ffdb56',true);
  landingPad(scene,r.decks.landingPad);
  finish(scene,a,upper,0,r.finish,5.65);
  weathered(a.bake());
  const groups=range.solids.map((_,i)=>{
    const g=new T.Group();scene.add(g);
    const p=r.decks[i];
    if(!p)pierPiece(g,r.parts[i-r.decks.length],i);
    else if(p.finish)obstacle(g,p,i,false);
    else{
      const b=batch(g),d=p.front-p.back,z=(p.front+p.back)/2;
      b.box(ink,p.x,(p.frontY-.095)/2,z,p.w,p.frontY-.095,d);
      b.box(sand,p.x,p.frontY-.0475,z,p.w,.095,d);
      b.box(gold,p.x-p.w/2,p.frontY-.097,z,.03,.168,d-.009);
      b.bake();
    }
    return g;
  });
  return ()=>{for(let i=0;i<groups.length;i++)groups[i].visible=opacity[i]>.45;};
}
export function routeView({scene,route:r,opacity}){
  if(r.range?.cover){
    const draw=harbor(scene,r.range,opacity,true);
    const a=batch(scene);
    const [low,high,far]=r.decks;
    for(const [from,to] of [[low,high],[high,far]]){
      const dx=to.x-from.x,dz=to.front-from.back;
      for(let j=1;j<=3;j++)arrows(a,from.x+j*dx/4,0,-from.back-j*dz/4,Math.atan2(-dx,-dz));
    }
    finish(scene,a,far.x,0,r.finish,5.35);a.bake();
    return draw;
  }
  islands(scene,r);
  return r.summit?skyline(scene,r):pier(scene,r,opacity);
}
