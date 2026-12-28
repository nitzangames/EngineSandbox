import * as THREE from 'three';
import { TAKEOFF, barReady } from './bellTower.js';
import { smooth } from '../balance.js';

const dark=0x153847, teal=0x007874, mint=0x51eed0, gold=0xffb719;
const ivory=0xffe4ac, brick=0xb15a3b, red=0xbd4027, bronze=0xbb6a21;

export function bellTowerView(b,block,banner,arrows,cube,solid,stone) {
  const {approach,court,lane,rails,bars,walls,top,cable:p,finish}=b;
  function rod(x,y,z,width,r,color){
    const m=solid(new THREE.CylinderGeometry(r,r,width,14),stone(color));
    m.rotation.z=Math.PI/2;
    m.position.set(x,y,z);
    m.layers.enable(1);
    return m;
  }
  function stripe(s,x,width){
    const y=s.frontY,z=s.back+TAKEOFF;
    block(dark,x,y+.013,z,width,.014,.42);
    block(gold,x,y+.027,z,width,.014,.21);
    arrows(x,z+1.03,y);
  }
  for(const r of rails){
    block(gold,r.x,r.y+r.h/2,r.z,r.w,r.h,r.d);
    for(const side of [-1,1]){
      const x=r.x+side*(r.w/2-.27);
      block(dark,x,r.y+r.h/2,r.z,.37,r.h+.024,r.d+.028);
      block(ivory,x,r.y+r.h/2,r.z,.12,r.h+.042,r.d+.044);
    }
    arrows(r.x,r.z+2.22,approach.frontY);
  }
  for(const side of [-1,1]){
    const x=approach.x+side*2.58;
    for(const z of [approach.front-3,approach.back+.46]){
      block(brick,x,approach.frontY/2,z,.84,approach.frontY,.91);
      block(teal,x,approach.frontY+.83,z,.64,1.66,.74);
      block(ivory,x,approach.frontY+1.78,z,.92,.24,1.01);
      banner(x,approach.frontY+1.57,z+.39,.53,1.34,red);
    }
  }
  const edge=approach.back;
  block(red,approach.x,approach.frontY+.017,edge+.26,approach.w,.018,.44);
  for(let i=-3;i<=3;i++)block(ivory,approach.x+i*.49,approach.frontY+.036,edge+.26,.17,.013,.39,0,.48);
  // The painted lanes frame the clear roll distance.
  for(const side of [-1,1]){
    block(teal,court.x+side*1.3,court.frontY+.01,edge-5.5,.18,.015,7.5);
    for(let i=0;i<5;i++)block(mint,court.x+side*1.3,court.frontY+.024,edge-3-i*1.2,.19,.013,.42);
  }
  for(let i=0;i<3;i++)arrows(court.x,court.front-3.6-i*1.8,court.frontY);
  stripe(court,court.x,court.w-.32);
  const lights=[],grips=[];
  function fadeBehind(mesh){
    mesh.material.transparent=true;
    grips.push(mesh);
  }
  function cutaway(color,x,y,z,w,h,d,rz=0){
    const m=solid(cube,stone(color));
    m.scale.set(w,h,d);
    m.position.set(x,y,z);
    m.rotation.z=rz;
    fadeBehind(m);
  }
  for(const bar of bars){
    const y=bar.y+bar.h/2;
    const grip=rod(bar.x,y,bar.z,bar.w,bar.h/2,gold);
    fadeBehind(grip);
    for(const side of [-1,1]){
      const x=bar.x+side*(bar.w/2-.1);
      block(dark,x,bar.y-.54,bar.z,.25,1.08,.27);
      block(teal,x,(bar.y-1.08)/2,bar.z,.49,bar.y-1.08,.52);
      rod(x,y,bar.z,.26,.14,dark);
      const light=rod(x,y,bar.z,.16,.169,gold);
      lights.push({light,bar});
    }
  }
  for(const sign of [-1,1]){
    const face=walls[sign>0?0:1];
    const x=face.x-sign*face.w/2;
    const y=face.frontY;
    block(teal,face.x,y-.68,face.front+.022,face.w,1.32,.045);
    banner(face.x,y-.58,face.front+.075,.92,4.1,red);
    for(let j=0;j<5;j++)
      block(ivory,x-sign*.01,lane.frontY+j*1.73,(face.back+face.front)/2,.022,.064,face.front-face.back);
    for(let j=sign>0?0:1;j<3;j+=2){
      const z=lane.back-.62-4.06*j,h=lane.frontY+1.18+1.81*j;
      block(dark,x-sign*.028,h,z,.026,2.28,2.72);
      block(teal,x-sign*.048,h,z,.02,2.04,2.53);
      for(const d of [-1,1])for(const step of [-1,0,1])
        block(gold,x-sign*.07,h+step*.48,z+d*.25,.024,.14,.68,d*.57);
    }
    block(ivory,face.x,y+.21,face.front-.5,1.7,.38,1.28);
  }
  arrows(lane.x,lane.back+3,lane.frontY);
  for(const g of b.guards){
    block(teal,g.x,g.y+g.h+.055,g.z,g.w+.045,.11,g.d);
    block(mint,g.x,g.y+g.h+.12,g.z,g.w+.012,.02,g.d);
  }
  arrows(p.x,top.front-3,top.frontY);
  stripe(top,p.x,1.04);
  // Connect the sloped wire to its anchors and place the pulley axle on
  // that exact line. The hand target is the crossbar below the axle.
  const span=p.startZ-p.endZ, axle=p.suspension;
  const endY=p.startY-span*p.slope;
  const wire=solid(new THREE.CylinderGeometry(.027,.027,Math.hypot(span,span*p.slope),10),stone(dark));
  wire.position.set(p.x,(p.startY+endY)/2+axle,(p.startZ+p.endZ)/2);
  wire.rotation.x=Math.atan2(1,p.slope);
  wire.material.transparent=true;
  for(const z of [p.startZ,p.endZ]){
    const y=p.startY+axle+(z-p.startZ)*p.slope;
    cutaway(dark,p.x,y+.19,z,5.6,.37,.44);
    cutaway(ivory,p.x,y+.47,z,5.8,.19,.54);
    for(const side of [-1,1]){
      const x=p.x+side*2.53;
      block(brick,x,y/2,z,.52,y,.57);
      block(teal,x,y-.32,z,.71,.64,.76);
      block(gold,x,y-.73,z,.62,.18,.68);
    }
  }
  for(const side of [-1,1]){
    const x=p.x+side*1.98,z=p.releaseZ;
    cutaway(dark,x,endY/2+.86,z,.14,endY+1.72,.15);
    cutaway(teal,x-side*.36,endY+.75,z,.62,1.76,.06);
    for(const d of [-1,1])cutaway(mint,x-side*(.36+d*.119),endY+.87,z+.05,.37,.1,.032,-d*.57);
  }
  const handle=rod(p.x,0,0,p.w,p.h/2,gold);
  const wheel=rod(p.x,0,0,.14,.17,dark);
  fadeBehind(handle);
  fadeBehind(wheel);
  const spokes=[];
  for(const sign of [-1,1]){
    const arm=solid(cube,stone(bronze));
    arm.scale.set(.041,1,.063);
    arm.layers.enable(1);
    spokes.push(arm);
    fadeBehind(arm);
  }
  const y=finish.frontY,z=finish.back+1;
  for(const sign of [-1,1]){
    const x=finish.x+sign*2.22;
    block(brick,x,y+2.8,z,.81,5.6,1.36);
    block(ivory,x,y+.26,z,1.04,.52,1.64);
    block(teal,x,y+5.58,z,1.18,.61,1.62);
    banner(x,y+5.04,z+.71,.75,3.9,red);
  }
  block(dark,p.x,y+5.93,z,6.42,.46,2.42);
  block(gold,p.x,y+6.25,z,6.6,.18,2.62);
  for(let i=0;i<4;i++)block(teal,p.x,y+6.49+i*.3,z,6.2-i*1.24,.3,2.27-i*.31);
  const profile=[[0,-2.14],[1.18,-2.14],[1.23,-2.01],[1.02,-1.78],[.86,-1.44],[.74,-.57],[.57,-.36],[.26,-.24],[.24,0],[0,0]];
  const bell=solid(new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),28),stone(gold));
  bell.position.set(p.x,y+5.7,z);
  const clapper=solid(new THREE.SphereGeometry(.32,14,9),stone(bronze));
  clapper.position.set(0,-2.24,0);
  bell.add(clapper);
  for(const side of [-1,1])block(gold,finish.x+side*1.5,y+.015,z+2.6,.09,.016,4.7);
  return (w,alpha,elapsed,camera)=>{
    const grip=THREE.MathUtils.lerp(p.prevY,p.y,alpha)+p.h/2;
    handle.position.set(p.x,grip,THREE.MathUtils.lerp(p.prevZ,p.z,alpha));
    const z=handle.position.z;
    wheel.position.set(p.x,p.startY+(z-p.startZ)*p.slope+axle,z);
    const drop=wheel.position.y-grip;
    for(let i=0;i<2;i++){
      const side=i?1:-1,arm=spokes[i];
      arm.position.set(p.x+side*.236,grip+drop/2,z);
      arm.rotation.z=side*Math.atan2(.472,drop);
      arm.scale.y=Math.hypot(.472,drop);
    }
    for(const m of grips){
      const behind=m.position.z-w.z;
      m.material.opacity=1-smooth(1.1,2,behind)*smooth(-.6,.1,camera.z-m.position.z);
      m.visible=m.material.opacity>.001;
    }
    wire.material.opacity=1-smooth(.3,2,p.endZ-w.z)*smooth(-.6,.1,camera.z-p.endZ);
    wire.visible=wire.material.opacity>.001;
    for(const {light,bar} of lights){
      const go=w.poleZ===bar.z && barReady(w);
      light.material.color.setHex(go?mint:gold);
      light.material.emissive.setHex(go?0x0cc479:0);
    }
    bell.rotation.z=.63*Math.sin(elapsed*3.4)*Math.exp(-elapsed*.54);
  };
}

export function bellPitch(b,w) {
  const drop=smooth(-6,-1,b.approach.back-w.z)*(1-smooth(0,5,b.approach.back-w.z));
  const shaft=smooth(-6,1,b.lane.back-w.z)*(1-smooth(-3,3,b.top.front-w.z));
  const flight=smooth(0,5,b.top.back-w.z)*(1-smooth(-1,4,b.finish.front-w.z));
  return .16+.27*drop-.30*shaft+.06*flight-.24*smooth(-4,1,b.finish.front-w.z);
}
