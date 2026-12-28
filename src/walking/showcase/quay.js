// The promenade is a movement course first. All dimensions (including the
// gap under the shutter) are also used by the renderer and both shot tests.
import { yardX as x } from '../rivalYard.js';
import { STEP } from '../walkerData.js';
import { MACHINE_GUN } from '../equipmentData.js';

const landing=(dx,z,w,d,h,finish)=>({
  kind:'landing',x:x+dx,w,front:z+d/2,back:z-d/2,frontY:h,backY:h,travelFront:h,travelBack:h,finish
});
const solid=(dx,z,w,d,h,kind='wall',y=0)=>({kind,x:x+dx,y,z,w,d,h});
const decks=[
  // Port side climb, running gap, raised firing position.
  landing(-6,6.3,4.2,5.6,1.94,'cargo'),landing(-6,-1.25,4.2,4.9,2.17,'cargo'),
  landing(-6,-8,4.2,4,1.57,'timber'),
  // The centre boulevard has an uninterrupted firing lane above waist height.
  landing(3.25,.15,2.3,2.4,1.36,'timber'),
  landing(-1.65,-6.6,2.35,1.7,1.12,'timber'),
  landing(8.6,-5,4.6,4,1.84,'cargo'),landing(8.6,-12,4.6,4,1.84,'cargo'),
  landing(-10,-13,4,2.4,1.22,'timber'),landing(12,4.2,2.5,2.6,1.6,'timber'),
  landing(-12,1.9,2.7,3.4,1.36,'timber'),landing(0,-15.7,6,3.4,2.1,'cargo')
];
const obstacles=[
  solid(0,8.4,4.6,.24,.79,'rail'),solid(0,1.1,3.6,.56,.76,'rail'),
  solid(6,7.9,4.45,1.04,.94,'shutter',1.49),
  solid(3.65,7.9,.38,1.04,2.43,'post'),solid(8.35,7.9,.38,1.04,2.43,'post'),
  solid(-11,-4.7,4,.24,.8,'rail'),solid(11,10,3.2,.26,.78,'rail'),
  solid(3.35,-10,2.2,.3,.78,'rail'),
];
const perimeter=[
  solid(0,-18.8,32.8,.6,4.35),solid(0,19,32.8,.6,3.8),
  solid(-16.1,.1,.6,37.2,3.9),solid(16.1,.1,.6,37.2,3.9)
];
const parts=[...obstacles,...perimeter];
export const quay={
  decks,surfaces:decks,parts,obstacles,perimeter,
  solids:[...decks,...parts.map(p=>landing(p.x-x,p.z,p.w,p.d,p.h+p.y))],
  patrolX:[x+.3,x+5.25,x+2,x-3,x-9.4,x+4],
  patrolZ:[-2,-6,-4,-10,-6,-13],
  spawns:[[.25,-1.5],[5.3,-7],[-3.8,-12]]
};
export const quaySpawn={x,z:14.6,y:0,name:'Harbour drop',hint:''};
export const lines={
  vault:[0,14.6], climb:[-6,14.6], slide:[6,14.6], gap:[-6,8.45,decks[0].frontY]
};
const altitude=36;
export function createDrop(line) {
  return {line:Object.hasOwn(lines,line)?line:null,bailed:false,started:false,
    parachute:{fill:0,previousFill:0,bank:0,previousBank:0},velocity:0};
}
export function resetDrop(d,w,k) {
  d.bailed=!d.line;
  d.started=false;
  d.velocity=0;
  const c=d.parachute;
  c.bank=c.previousBank=0;
  c.fill=c.previousFill=Number(d.bailed);
  const [lane,z,h=0]=lines[d.line] ?? lines.vault;
  w.x=x+lane;w.groundY=h;w.z=z+(d.bailed?19:0);w.y=d.bailed?altitude:0;
  k.selected=k.carry.item=k.previous.item=MACHINE_GUN;
  k.carry.draw=k.previous.draw=Number(!d.bailed);
}
// Steer across the three approaches. The wind carries a neutral stick to
// the rail. The last 4 m are a clear apron, so a held sprint carries on.
export function descend(d,w,side,forward,fast) {
  const c=d.parachute;
  c.previousFill=c.fill;c.previousBank=c.bank;
  if(!d.started && !side && !forward && !fast)return;
  d.started=true;
  const fall=fast ? 17 : 6.4+2.8*forward;
  w.y=Math.max(0,w.y-STEP*fall);
  const progress=w.y/altitude;
  w.z=quaySpawn.z+19*progress;
  d.velocity+=(side*6.6-d.velocity)*.12;
  const limit=d.limit ?? 12;
  w.x=Math.max(x-limit,Math.min(x+limit,w.x+d.velocity*STEP));
  w.yaw=Math.PI-.07*d.velocity;
  c.bank+=(side-c.bank)*.09;
  c.fill=Math.min(1,w.y/2.2);
  if(!w.y){
    d.bailed=false;
    w.yaw=Math.PI;
    w.weight=1;
  }
}
