import { tideworks } from './tideData.js';
import { resetTide, stepTide } from './tideworks.js';
import { tideHint } from './tideHint.js';
import { passageCourse, passageStart, passageHint } from './passages.js';
import { climbingWall } from './climbingWall.js';
import { CLIMB } from './explorer.js';
import { HANG, SWING, onUpswing } from './traversal.js';
import { JUMP_LOAD, VAULT_END } from './walkerData.js';
import { deck } from '../parkour/layout.js';
import { ruinsCrossing, resetCrossing, stepCrossing, crossingHint } from './ruinsCrossing.js';
import { aqueductData } from './aqueductData.js';
import { resetAqueduct, stepAqueduct, aqueductHint } from './aqueduct.js';
import { standingOn } from './movingDeck.js';
import { bellTower, resetLine, stepLine, bellHint } from './bellTower.js';

const base=6;
export const ruinsStart={...passageStart,name:'Cliffside Ruins',y:base+passageStart.y};

// The upper galleries end in a chute. Its runout, the broken viaduct
// and the tower all share one collision list and one world-space scale.
export function cliffsideRuins(start,finish) {
  const path=passageCourse({base,layout:'ruins'});
  const runway=deck(0,4.4,-path.slide.back,52,base);
  const bridge=deck(0,4.6,57.85,68,base);
  const surfaces=path.surfaces;
  surfaces.push(runway,bridge);
  const parts=[...path.parts];
  const crossing=ruinsCrossing(surfaces,parts,base);
  const {court,inlet,balcony,basin,dock,fork}=crossing;
  const tower=climbingWall({base,z:court.back+4,layout:'ruins'});
  surfaces.explorer=tower.surfaces.explorer;
  const ropeLength=1.55, pivotZ=runway.back-1.75, pivotY=base+2.23+ropeLength;
  const rope={kind:'pole',moving:true,x:0,w:3.38,h:.08,d:.08,ropeLength,pivotY,pivotZ};
  const beam={kind:'wall',x:0,z:pivotZ,y:pivotY,w:12.48,d:.66,h:.5};
  parts.push(...tower.parts,rope,beam);
  for(const side of [-1,1]) {
    parts.push({kind:'wall',x:side*(beam.w/2-.52),z:pivotZ,y:0,w:.82,d:1.06,h:pivotY});
  }
  const aqueduct=aqueductData(surfaces,tower.cap);
  const bell=bellTower(surfaces,parts,aqueduct.end);
  const tide=surfaces.tide=tideworks(surfaces,bell.finish);
  const exit=tide.exit;
  const crown={kind:'wall',x:exit.x,z:exit.back+.18,y:exit.frontY,w:exit.w,h:.65,d:.48};
  parts.push(crown,{kind:'wall',x:-2.47,z:tower.wall.z,y:aqueduct.entry.frontY,w:.4,h:.65,d:3.2});
  const checkpoints=[
    {id:'gate',label:'Sun gate',z:ruinsStart.z,y:path.y},
    {id:'tunnel',label:'Galleries',z:path.cliff.back-1.3,y:path.y},
    {id:'rope',label:'Rope swing',z:runway.back+5.6,y:base},
    {id:'gap',label:'Broken bridge',z:bridge.front-1.42,y:base},
    {id:'bend',label:'Sea bend',z:inlet.front-2,y:base,deck:inlet},
    {id:'transfer',label:'Twin ledges',x:balcony.x,z:balcony.back+2.65,y:base,deck:balcony},
    {id:'basin',label:'Lower terrace',x:basin.x,z:basin.front-2,y:basin.frontY,deck:basin},
    {id:'ferry',label:'Suspended crossing',z:dock.back+3.8,y:base,deck:dock},
    {id:'fork',label:'Split viaduct',z:fork.front-2.9,y:base,deck:fork},
    {id:'tower',label:'Summit climb',z:court.back+9.55,y:base,deck:court},
    ...aqueduct.stages,...bell.stages,...tide.stages
  ];
  const first=Math.max(0,checkpoints.findIndex(s=>s.id===start));
  const toBell=finish==='bell' && first<checkpoints.length-tide.stages.length;
  const course={path,tower,aqueduct,bell,tide,toBell,bellComplete:false,parts,surfaces,runway,bridge,court,crossing,rope,beam,crown,checkpoints,first,
    checkpoint:first,route:0,summit:false,aqueductComplete:false,bellTime:0,finished:false,fell:false};
  resetRuins(course);
  return course;
}

export function resetRuins(course,checkpoint=course.first) {
  course.checkpoint=checkpoint;
  course.route=0;
  course.bellTime=0;
  resetTide(course.tide);
  course.summit=course.bellComplete=course.aqueductComplete=course.finished=course.fell=false;
  resetLine(course.bell.cable);
  resetAqueduct(course.aqueduct);
  resetCrossing(course.crossing);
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
  if ((w.action===SWING && w.ropeLength) || p.attached) {
    p.attached=w.action===SWING && !!w.ropeLength;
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
  const {tower,path,runway,bridge,crossing,checkpoints,aqueduct}=course;
  // A last-stride jump may finish loading just beyond the rim. Keep
  // the last support velocity until the controller consumes that push.
  if(w.jumpTime!==JUMP_LOAD)w.supportVZ=w.supportVY=0;
  stepCrossing(crossing,w,dt);
  stepAqueduct(aqueduct,w,dt,course.surfaces);
  stepLine(course.bell.cable,w,dt);
  stepTide(course.tide,w,dt);
  if(w.action===CLIMB) course.route=tower.holds[w.holdId].route;
  if(!w.y && !w.action && w.vaultTime===VAULT_END) {
    if(standingOn(w,course.tide.exit))course.finished=true;
    else if(standingOn(w,course.bell.finish)){
      course.bellComplete=true;
      if(course.toBell)course.finished=true;
    }
    else if(standingOn(w,aqueduct.end))course.aqueductComplete=true;
    else if(w.groundY===tower.cap.y+tower.cap.h && w.z>=aqueduct.entry.front) course.summit=true;
    else if(standingOn(w,bridge)) course.checkpoint=Math.max(3,course.checkpoint);
    else if(standingOn(w,runway)) course.checkpoint=Math.max(2,course.checkpoint);
    else if(w.z<=path.cliff.back && w.groundY===path.y) course.checkpoint=Math.max(1,course.checkpoint);
    for(let i=Math.max(4,course.checkpoint+1);i<checkpoints.length;i++){
      const s=checkpoints[i];
      if(standingOn(w,s.deck) && w.z<=(s.trigger??s.deck.front))course.checkpoint=i;
    }
  }
  // The early galleries descend to sea level. Only raise the recovery
  // plane once the player has passed through the summit arch.
  if(course.bellComplete)course.bellTime+=dt;
  const floor=w.z<course.tide.dock.back?course.tide.dock.frontY-3.5:
    w.z<course.tide.entry.back+.5?course.tide.foot.frontY-1.7:
    w.z<aqueduct.end.back?course.bell.court.frontY:w.z<aqueduct.entry.front?aqueduct.entry.frontY:base;
  course.fell=w.groundY+w.y<floor-2.6;
  return course.fell;
}

// A return trip uses live cues without reopening the completed trial.
export function showingFinish(course,w){
  return course.finished && (course.toBell ||
    w.z<=course.tide.exit.front && w.vz<=0 && Math.cos(w.yaw)<=0);
}

export function ruinsHint(course,w,touch) {
  const {path,runway,bridge,court}=course;
  if(showingFinish(course,w))return (course.toBell?'Bell Tower':'Tideworks')+' complete · '+(touch?'Tap to retry':'R to retry');
  if(w.z<=course.tide.entry.front)return tideHint(course.tide,w,touch);
  if(course.bellComplete && w.z<=course.bell.finish.front)return 'Bell Tower complete · Continue under the bell to the Tideworks';
  if(w.z<=course.bell.approach.front)return bellHint(course.bell,w,touch);
  if(course.aqueductComplete && w.z<=course.aqueduct.end.front)return 'Aqueduct complete · Continue through the arch to the Bell Tower';
  if(w.action===CLIMB) {
    const h=course.tower.holds[w.holdId];
    if(!h.route)return touch?'At the fork · Up for gold · Right for teal · Hold Climb':
      'At the fork · W for gold · D for teal · Hold Space';
    return; // Continue with the shared climbing instructions.
  }
  if(w.z<course.aqueduct.entry.front)return aqueductHint(course.aqueduct,w,touch);
  if(course.summit)return (course.route===2?'Teal':'Gold')+' summit · '+(touch?'Up to the aqueduct':'W to the Hanging Aqueduct');
  if(w.action===SWING) {
    if(onUpswing(w)) return touch?'Jump now to release':'Space now · Release the rope';
    return touch?'Swing up and down · Jump to release':'W / S to swing · Space on the upswing';
  }
  if(w.z<=course.crossing.inlet.front+.1 && (w.z>court.front || w.x<-court.w/2))
    return crossingHint(course.crossing,w,touch);
  if(w.action===HANG)return touch?'Up + Climb to pull up':'W + Space to pull up';
  if(w.z>path.slide.back || w.passage) return passageHint(w,path,touch);
  if(w.vaultTime<VAULT_END && w.vaultTop===course.tower.cap.y+course.tower.cap.h)return;
  if(w.y || w.vaultTime<VAULT_END) {
    if(w.barFlight)return 'Hold forward for the bridge';
    return w.z>bridge.front ? 'Reach for the rope' : 'Land on the far side';
  }
  if(w.z<=bridge.front+.5 && w.z>course.crossing.inlet.front+.1) {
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
