import { passageCourse, passageStart, passageHint } from './passages.js';
import { climbingWall } from './climbingWall.js';
import { CLIMB } from './explorer.js';
import { HANG, SWING, onUpswing } from './traversal.js';
import { VAULT_END } from './walkerData.js';
import { deck } from '../parkour/layout.js';

const base=6;
export const ruinsStart={...passageStart,name:'Cliffside Ruins',y:base+passageStart.y};

// The upper galleries end in a chute. Its runout, the broken viaduct
// and the tower all share one collision list and one world-space scale.
export function cliffsideRuins(start) {
  const path=passageCourse({base});
  const runway=deck(0,4.4,-path.slide.back,52,base);
  const bridge=deck(0,4.6,57.85,68,base);
  const court=deck(0,5.6,70.45,82,base);
  const tower=climbingWall({base,z:court.back+4,layout:'ruins'});
  const surfaces=path.surfaces;
  surfaces.push(runway,bridge,court);
  surfaces.explorer=tower.surfaces.explorer;
  const ropeLength=1.55, pivotZ=runway.back-1.75, pivotY=base+2.23+ropeLength;
  const rope={kind:'pole',moving:true,x:0,w:3.38,h:.08,d:.08,ropeLength,pivotY,pivotZ};
  const beam={kind:'wall',x:0,z:pivotZ,y:pivotY,w:12.48,d:.66,h:.5};
  const parts=[...path.parts,...tower.parts,rope,beam];
  for(const side of [-1,1]) {
    parts.push({kind:'wall',x:side*(beam.w/2-.52),z:pivotZ,y:0,w:.82,d:1.06,h:pivotY});
  }
  const roof=tower.cap.y+tower.cap.h;
  const crown={kind:'wall',x:0,z:court.back+.18,y:roof,w:5.4,h:.65,d:.48};
  parts.push(crown,{kind:'wall',x:-2.47,z:tower.wall.z,y:roof,w:.4,h:.65,d:3.2});
  const checkpoints=[
    {id:'gate',label:'Sun gate',z:ruinsStart.z,y:path.y},
    {id:'tunnel',label:'Galleries',z:path.cliff.back-1.3,y:path.y},
    {id:'rope',label:'Rope swing',z:runway.back+5.6,y:base},
    {id:'gap',label:'Broken bridge',z:bridge.front-1.42,y:base},
    {id:'tower',label:'Summit climb',z:court.front-2,y:base}
  ];
  const first=Math.max(0,checkpoints.findIndex(s=>s.id===start));
  const course={path,tower,parts,surfaces,runway,bridge,court,rope,beam,crown,checkpoints,first,
    checkpoint:first,route:0,finished:false,fell:false};
  resetRuins(course);
  return course;
}

export function resetRuins(course,checkpoint=course.first) {
  course.checkpoint=checkpoint;
  course.route=0;
  course.finished=course.fell=false;
  const p=course.rope;
  p.angle=p.rate=0;
  p.attached=false;
  p.prevY=p.y=p.pivotY-p.ropeLength-p.h/2;
  p.prevZ=p.z=p.pivotZ;
  return course.checkpoints[checkpoint];
}

// Use the same moving grip for the next catch and the visible ropes.
// After release the empty grip carries on with a shorter pendulum.
function swing(p,w,dt) {
  p.prevY=p.y; p.prevZ=p.z;
  if (w.action===SWING || p.attached) {
    p.attached=w.action===SWING;
    p.angle=w.swingAngle*w.moveSign;
    p.rate=w.swingRate*w.moveSign;
    p.y=w.poleY-p.h/2;
    p.z=w.poleZ;
  } else if (p.angle || p.rate) {
    p.rate-=dt*(9.81/p.ropeLength*Math.sin(p.angle)+1.45*p.rate);
    p.angle+=dt*p.rate;
    if (Math.abs(p.angle)+Math.abs(p.rate)<.001) p.angle=p.rate=0;
    p.y=p.pivotY-p.ropeLength*Math.cos(p.angle)-p.h/2;
    p.z=p.pivotZ+p.ropeLength*Math.sin(p.angle);
  }
}

export function stepRuins(course,w,dt) {
  swing(course.rope,w,dt);
  const {tower,path,runway,bridge,court}=course;
  if(w.action===CLIMB) course.route=tower.holds[w.holdId].route;
  if(!w.y && !w.action && w.vaultTime===VAULT_END) {
    if(w.groundY===tower.cap.y+tower.cap.h) course.finished=true;
    else if(w.z<=court.front && w.groundY===court.frontY) course.checkpoint=4;
    else if(w.z<=bridge.front && w.groundY===bridge.frontY) course.checkpoint=Math.max(3,course.checkpoint);
    else if(w.z<=runway.front && w.groundY===runway.frontY) course.checkpoint=Math.max(2,course.checkpoint);
    else if(w.z<=path.cliff.back && w.groundY===path.y) course.checkpoint=Math.max(1,course.checkpoint);
  }
  course.fell=w.groundY+w.y<base-2.6;
  return course.fell;
}

export function ruinsHint(course,w,touch) {
  const {path,runway,bridge,court}=course;
  if(course.finished) return (course.route===2?'Teal':'Gold')+' summit · '+(touch?'Tap to retry':w.combatMoves?'Backspace to retry':'R to retry');
  if(w.action===CLIMB) {
    const h=course.tower.holds[w.holdId];
    if(!h.route)return touch?'At the fork · Up for gold · Right for teal · Hold Climb':
      'At the fork · W for gold · D for teal · Hold Space';
    return; // Continue with the shared climbing instructions.
  }
  if(w.action===SWING) {
    if(onUpswing(w)) return touch?'Jump now to release':'Space now · Release the rope';
    return touch?'Swing up and down · Jump to release':'W / S to swing · Space on the upswing';
  }
  if(w.action===HANG)return touch?'Up + Climb to pull up':'W + Space to pull up';
  if(w.z>path.slide.back || w.passage) return passageHint(w,path,touch);
  if(w.vaultTime<VAULT_END && w.vaultTop===course.crown.y)return;
  if(w.y || w.vaultTime<VAULT_END) {
    if(w.barFlight)return 'Hold forward for the bridge';
    return w.z>bridge.front ? 'Reach for the rope' : 'Land on the far side';
  }
  if(w.z<=bridge.front+.5 && w.z>court.front+.5) {
    if(w.z<bridge.back+2.2) return touch?'Jump now':'Space now · Clear the gap';
    return touch?'Run and jump at the stripe':'Broken bridge · Shift + W · Space at the stripe';
  }
  if(w.z<=court.front+.5) {
    if(w.climbReady)return touch?'Tap Climb to grab':'Space to grab the orange hold';
    return touch?'Line up with the orange holds':'Line up with the orange holds · Space to grab';
  }
  if(w.z<runway.back+2.2)return touch?'Jump now':'Space now · Catch the rope';
  return touch?'Run and jump at the stripe':'Rope swing · Shift + W · Space at the stripe';
}
