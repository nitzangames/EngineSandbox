import * as T from 'three';
import {yardX as X} from '../rivalYard.js';
import {batch,garden,palm,paving,randomSource,sign,weathered} from './art.js';
import {house,lighthouse} from './bay.js';

const iron=0x23364a, ivory=0xffe6bd, gold=0xffb91b;
const walls=[0xf99056,0x55afaf,0xf3b951,0xf6dfaa,0xe06b57,0x83b7d2,0xe99888];

export function obstacle(group,deck,i,cover,label) {
  const a=batch(group),{box,round}=a;
  const {x,w,front,back,frontY:h,finish}=deck,z=(front+back)/2,d=front-back;
  const cargo=finish==='cargo' || (cover && h>1.6);
  const tint=deck.defender?0xb44030:cargo?[0x168394,0xd55131,0x305ba5][i%3]:0xb66a36;
  box(iron,x,h/2-.03,z,w-.12,h-.11,d-.12);
  box(tint,x,h/2,z,w-.07,h-.17,d-.07);
  for(const s of [-1,1]){
    const u=x+s*(w/2-.052),v=z+s*(d/2-.052);
    box(iron,u,h*.5,z,w*.001+.094,h-.17,d-.02);
    box(iron,x,h*.5,v,w-.015,h-.17,.1);
    for(let j=0;j<2;j++){
      const wide=j===0?w:d,count=Math.ceil(wide/(cargo?.33:.24));
      const place=(col,off,high,depth,width,height,thick,roll=0)=>{
        if(!j)box(col,x+off,high,z+s*(d/2+depth),width,height,thick,0,0,roll);
        else box(col,x+s*(w/2+depth),high,z+off,width,height,thick,0,-Math.PI/2,roll);
      };
      for(let k=0;k<count;k++){
        const pw=(wide-.28)/count;
        place(k%2 ? tint : cargo?0x23778c:0xc68246,(k-(count-1)/2)*pw,h/2,.003,pw-.012,h-.26,.035);
        if(cargo)place(tint,(k-count/2)*pw,h/2,.022,.09,h-.27,.056);
      }
      if(cargo){
        for(let k=-1;k<=1;k+=2)place(ivory,k*(wide/2-.25),h*.5,.066,.052,h-.31,.042);
        for(let k=-1;k<=1;k+=2)place(iron,k*wide*.245,h-.22,.062,wide*.33,.069,.048);
      }else{
        const len=Math.hypot(wide-.31,h-.34);
        place(0x784121,0,h/2,.043,len,.15,.055,Math.atan2(h-.34,wide-.31));
        place(0xdda264,0,h/2,.066,len,.114,.052,Math.atan2(h-.34,wide-.31));
      }
      for(const k of [-1,1])place(cargo?ivory:0xf0b475,k*(wide/2-.072),h/2,.03,.105,h-.16,.068);
      place(deck.defender?0xf14c34:gold,0,h-.065,.015,wide-.03,.098,.065);
      place(iron,0,.08,.023,wide,.145,.06);
    }
  }
  box(cargo?0x426475:0xda9552,x,h-.04,z,w,.08,d);
  for(let k=0;k<8;k++)box(cargo?0x2b4a5d:0xa36a35,x,h+.003,z+(k-3.5)*(d-.24)/8,w-.16,.006,.016);
  for(const s of [-1,1])box(deck.defender?0xf14c34:gold,x,h+.005,z+s*(d/2-.064),w-.08,.01,.115);
  if(cargo || label){
    label ??= cover?'PORT  /  0'+(i+1):i===0?'↑  CLIMB':'QUAY  /  0'+(i+1);
    sign(group,label,x,h*.6,front+.11,Math.min(2.6,w*.78),.4);
  }
  return a.bake();
}

export function structure(group,p,i,cover) {
  const a=batch(group),{box,round}=a;
  const {x,y,z,w,h,d,kind}=p;
  if(kind==='rail'){
    const high=y+h;
    box(iron,x,high-.116,z,w,.217,d,0,0,0,round);
    box(gold,x,high-.044,z,w+.01,.072,d+.012);
    for(const s of [-1,1]){
      box(iron,x+s*(w/2-.17),high/2,z,.16,high,d);
      box(iron,x+s*(w/2-.17),.06,z,.35,.12,d+.14);
      box(ivory,x+s*(w/2-.17),high*.48,z,.17,.15,d+.015);
    }
    if(d>.4){
      box(0xde6329,x,h*.4,z,w-.25,h*.69,d-.08);
      for(let k=-3;k<=3;k++)box(iron,x+k*.44,.295,z+d*.5-.03,.16,.51,.02,0,0,-.47);
    }
  }else if(kind==='wall'){
    box(0xd89a62,x,h/2,z,w,h,d);
    box(ivory,x,h-.13,z,w+.14,.25,d+.14);
    box(0x753f32,x,.24,z,w+.06,.48,d+.06);
    const side=w<d,len=side?d:w;
    for(let j=0;j<len-.2;j+=3.9) {
      const u=j-len/2+.25;
      box(0xffdb9e,x+(side?0:u),h*.5,z+(side?u:0),.8,h,.8);
      box(ivory,x+(side?0:u),h,z+(side?u:0),.93,.25,.93);
    }
    const color=cover?0x2d8080:0x276b83;
    box(color,x,1,z,w+.04,1.18,d+.04);
    box(ivory,x,1.6,z,w+.055,.09,d+.055);
  }else{
    box(iron,x,y+h/2,z,w,h,d,0,0,0,round);
    box(0x126674,x,y+h/2,z,w-.065,h-.2,d+.04);
    if(kind==='shutter'){
      for(let j=0;j<5;j++)box(0x184054,x,y+.073+.16*j,z+d/2+.026,w-.06,.044,.045);
      box(gold,x,y+.046,z,w,.094,d+.084);
      sign(group,'↓  SLIDE',x,y+.56,z+d/2+.062,2.25,.45);
    }else{
      for(let j=0;j<4;j++)box(gold,x,y+.18+j*.23,z,w+.015,.075,d+.053);
      box(ivory,x,y+h-.18,z,w+.025,.15,d+.06);
    }
  }
  return a.bake();
}

export function harbor(scene,arena,opacity,cover) {
  const a=batch(scene),{box,beam,crown,spike,cylinder}=a;
  const W=cover?12.2:16.1,D=cover?15.5:18.8;
  const shore=batch(scene,false);
  // Foundation and quay, then an outer ring of houses with sight lines to the water.
  box(0xa86644,X,-2.8,0,W*2+10,5.48,D*2+12);
  box(0xdcb177,X,-.28,0,W*2+10.2,.48,D*2+12.2);
  paving(scene,X,0,0,W*2+2,D*2+2,cover?0xffecdc:0xe1e5e3);
  const r=randomSource(31);
  for(let i=0;i<28;i++){
    const t=i*2.4;
    shore.box(0xce8755,X+Math.cos(t)*(W+4),-4.2,(D+6)*Math.sin(t),8,5.6,8,0,t,0,crown);
  }
  for(const side of [-1,1]){
    for(let j=0;j<5;j++){
      const z=(j-2)*8.4;
      if((j===2 && side===1) || (j===4 && !cover))continue;
      house(shore,X+side*(W+2.9),-.12,z,-side*Math.PI/2,8.26,1+Math.floor(r()*3),walls[(j+(side>0?1:3))%7],j+1);
    }
    for(let j=0;j<2;j++){
      const x=X+side*(4.52+j*9.02);
      house(shore,x,0,-D-2.45,0,8.96,2+Math.floor(r()*2),walls[(3+j+side*2)%7],j+2);
    }
    for(let j=0;j<4;j++) {
      const z=-D+3+j*9.9;
      palm(a,X+side*(W+.92),0,z,6.6+r()*4,j+side*8);
      garden(a,X+side*(W+.17),3.41,z,1.85,j);
    }
    for(let j=0;j<4;j++) {
      const x=X+side*(2.3+j*4.32);
      garden(a,x,cover?3.3:4.28,-D-.36,4,j+side*23);
      if(j%2)palm(a,x,0,-D-1,6.6+r()*4,j+side*3);
    }
    // Clear gold paint marks approach and takeoff on actual grip surfaces.
    for(const s of [-1,1])box(0xffe5ba,X+side*2.74,.006,s*D*.5,.066,.009,D-.63);
  }
  lighthouse(shore,X+(cover?-7:4.5),2,-D-11,1.42);
  // Arch and clock overlooking the square.
  const tx=X+(cover?4:-9.45),tz=-D-5;
  box(0xbe5636,tx,7,tz,4.3,14,4.2);
  for(const h of [5,9,13.65])box(ivory,tx,h,tz,4.64,.32,4.54);
  box(0x145563,tx,15.56,tz,5.12,3.6,5.12,0,0,0,new T.CylinderGeometry(.025,.72,1,4,1,false,Math.PI/4));
  box(iron,tx,17.79,tz,.13,1.4,.13);
  box(0xffb122,tx+.74,18.18,tz,1.48,.72,.07);
  box(iron,tx,11.35,tz+2.1,2.96,.2,2.96,Math.PI/2,0,0,cylinder);
  box(ivory,tx,11.35,tz+2.22,2.65,.1,2.65,Math.PI/2,0,0,cylinder);
  for(let j=0;j<12;j++)box(iron,tx+1.1*Math.sin(j*Math.PI/6),11.35+1.1*Math.cos(j*Math.PI/6),tz+2.29,.069,.22,.04,0,0,-j*Math.PI/6);
  box(iron,tx-.22,11.62,tz+2.32,.13,.85,.06,0,0,.68);
  box(iron,tx+.41,11.56,tz+2.32,.13,1.08,.06,0,0,-1.1);
  for(let i=0;i<3;i++){
    const z=-D+2.6+i*4.25,sz=i===1?-1:1;
    for(let j=0;j<=26;j++){
      const u=j/26,h=8+sz*u*1.7-Math.sin(Math.PI*u)*2.26;
      const x=X+(u-.5)*(W*2+3);
      if(j!==26){
        beam(iron,x,h,z,x+(W*2+3)/26,8+sz*(u+1/26)*1.7-Math.sin(Math.PI*(u+1/26))*2.26,z,.037);
        box([0xf04b30,0xffc128,0x018993,ivory][(i+j)%4],x,h-.35,z,.8,.76,.058,.24,.12,Math.PI,spike);
      }
    }
  }
  if(!cover){
    sign(scene,'↑  VAULT',X,.012,11.25,3.64,.92,'#15455b','#fff6d3',true);
    sign(scene,'↑  CLIMB',X-6,.012,11.25,3.64,.92,'#15455b','#fff6d3',true);
    sign(scene,'↓  SLIDE',X+6,.012,11.25,3.64,.92,'#15455b','#fff6d3',true);
    sign(scene,'↑  JUMP',X-6,1.955,5.05,2.97,.71,'#142f43','#ffcd50',true);
    for(const off of [0,-6,6]) {
      box(gold,X+off,.005,10,3.75,.009,.135);
      for(let i=0;i<3;i++)for(const s of [-1,1])
        box(ivory,X+off+s*.176,.007,12.6+.54*i,.42,.008,.116,0,-s*.49);
    }
  }
  weathered(a.bake());shore.bake();
  // Each solid owns its ornaments and can fade as one when the camera
  // crosses the back of a wall. No invisible slab at the shutter opening.
  const groups=arena.solids.map((_,i)=>{
    const g=new T.Group();
    scene.add(g);
    if(i<arena.decks.length)obstacle(g,arena.decks[i],i,cover,arena.cover?['01  /  COVER','02  /  TURN','03  /  OVER'][i]:null);
    else {
      const p=arena.parts[i-arena.decks.length];
      const mat=structure(g,p,i,cover);
      if(p.kind==='wall')weathered(mat,true);
    }
    return g;
  });
  return ()=>{
    for(let i=0;i<groups.length;i++)groups[i].visible=opacity[i]>.45;
  };
}
