import { deck } from '../parkour/layout.js';

export const HOIST=1, BEAM=2, WHEEL=3;
export const STRIPE=1.12, RUNG=.32, STROKE=.20;
// The rope sways to STROKE. The hands reach further than that at a time.
export const ROPE_STROKE=.36;
export const WHEEL_STOP=.48;
export const WHEEL_RATE=.69, PADDLES=8, ARC=2*Math.PI/PADDLES;

// Distances along the channel increase in -Z. Two lanes share a landing
// on each side of the mill machinery. The gold lane runs to the right.
export function tideworks(surfaces,bell) {
  const x=bell.x,h=bell.frontY,edge=-bell.back+7.6;
  const entry=deck(x,4.8,-bell.back,edge,h);
  const rim=deck(x,4.8,edge,edge+.16,h-2.18);
  rim.gripOnly=true;
  const foot=deck(x,4.8,edge+.16,edge+10,h-5.28);
  const rope={x,z:foot.back-2.18,min:foot.frontY+.26,max:foot.frontY+4.94};
  const level=foot.frontY+2.4,split=-rope.z+2.55;
  const right=x+4.7, middle=(x+right)/2;
  const fork=deck(middle,8.6,split,split+10,level);
  const beam={x,z:fork.back-2.23,y:level+2.21,length:RUNG*26};
  const bank=-beam.z+beam.length+2.55;
  const quay=deck(middle,8.6,bank,bank+11,level);
  const pistons=[deck(right,2.48,-fork.back+2.42,-fork.back+5.39,level),
    deck(right,2.48,bank-5.39,bank-2.42,level)];
  const planks=[];
  const span=6.2,gap=1.95;
  let at=-quay.back+gap;
  for(let i=0;i<2;i++){
    const p=deck(x,3.12,at,at+span,level);
    p.kind='ramp';
    p.pivotY=level-i*.55;
    p.centerZ=(p.front+p.back)/2;
    planks.push(p);
    at+=span+gap;
  }
  const dock=deck(x,4.8,at,at+10,level-1.1);
  const wheel={x,z:dock.back-5.6,y:dock.frontY+2.15,r:3.4};
  const landing=-wheel.z+wheel.r+1.94;
  const exit=deck(x,5.5,landing,landing+12,dock.frontY+2.3);
  dock.edgeTakeoff=exit.edgeTakeoff=true;
  const entryFace=surfaces.length;
  surfaces.push(entry,rim,foot,fork,quay,dock,exit);
  const first=surfaces.length;
  surfaces.push(...pistons,...planks);
  for(const p of pistons)p.oneWay=p.moving=true;
  for(const p of planks)p.moving=true;
  const stages=[
    ['tide','Tideworks · Drop catch',entry],
    ['hoist','Rope climb',foot],
    ['beam','Overhead crossing',fork],
    ['tilt','Tilting platforms',quay],
    ['wheel','Waterwheel',dock]
  ].map(([id,label,deck])=>({id,label,deck,x,y:deck.frontY,z:deck.front-(deck===foot?4:1.65)}));
  const pair=()=>new Float64Array(2);
  return {x,right,level,span,entryFace,first,entry,rim,foot,rope,fork,beam,quay,planks,pistons,dock,wheel,exit,stages,
    angle:pair(),previous:pair(),rate:pair(),height:pair(),oldHeight:pair(),
    time:0,prevTime:0,route:0,rider:-1};
}
