import { forwardGait, mixGaits, STRIDE, JOG_STRIDE, runStride } from './gait.js';
import { angle, approach, clamp, smooth } from '../balance.js';
import { groundAt } from './ground.js';
import { enterBend, advanceBend } from './sidlePath.js';
import { JUMP_END, VAULT_END } from './walkerData.js';

// Each lane runs along Z. Front is the +Z edge. Sections reference
// the same walls, openings and decks used to render the course.
export const PASSAGE=9;
export const SQUEEZE=1, SIDLE=2, CRAWL=3, DUCK=4, DESCENT=5;
export const passageStart={name:'Passages',x:0,y:5.4,z:4.5,hint:'Move toward the gold arrows'};

export function passageCourse({x=0,z=0,base=0,layout='studio'}={}) {
  const parts=[], surfaces=[], stages=[];
  const y=base+passageStart.y;
  function deck(front,back,w,height=y,end=height) {
    const p={kind:height===end?'landing':'ramp',x,w,front:front+z,back:back+z,
      frontY:height,backY:end,travelFront:height,travelBack:end};
    surfaces.push(p);
    return p;
  }
  function block(cx,base,front,back,w,h,cut=false) {
    const p={kind:'wall',x:x+cx,y:base,z:z+(front+back)/2,w,h,d:front-back,cut};
    parts.push(p);
    return p;
  }
  function stage(type,id,label,front,back,lead,span,floor,wall,other) {
    const s={type,id,label,x,front:z+front,back:z+back,lead,span,floor,wall,other};
    stages.push(s);
    return s;
  }
  const start=deck(7,-8,5.2);
  // In the ruins the piers rise from the water and project beyond both
  // deck edges. Only the practice drill has freestanding low obstacles.
  const ruins=layout==='ruins', outer=start.w/2+1.4, crown=4.8;
  function pier(dir,inner,front,back) {
    return block(dir*(inner+outer)/2,0,front,back,outer-inner,y+crown,dir>0);
  }
  const slot=stage(SQUEEZE,'squeeze','Squeeze',0,-3.8,1.48,.86,start,
    ruins ? pier(-1,.32,0,-3.8) : block(-1.44,y,0,-3.8,2.24,3.12),
    ruins ? pier(1,.32,0,-3.8) : block(1.44,y,0,-3.8,2.24,3.12,true));
  const shelf=deck(-8,-12.5,.56);
  const cliff=stage(SIDLE,'ledge','Cliff ledge',-8,-12.5,1.38,.80,shelf,
    block(-1.44,0,-8,-12.5,2.38,y+3.12));
  // Close the run-up to the far lip while leaving the shelf exposed.
  if(ruins) cliff.near=pier(1,.44,-8,-8.9);
  const middle=deck(-12.5,-32,5.2);
  function opening(type,id,label,front,back,height,lead) {
    const wall=ruins ? pier(-1,.8,front,back) : block(-1.12,y,front,back,.64,height);
    const top=ruins ? block(0,y+height,front,back,1.6,crown-height,true) :
      block(0,y+height,front,back,2.88,.38,true);
    const s=stage(type,id,label,front,back,lead,1.02,middle,wall,top);
    s.near=ruins ? pier(1,.8,front,back) : block(1.12,y,front,back,.64,height,true);
    return s;
  }
  const tunnel=opening(CRAWL,'crawl','Crawl',-17,-20.6,.96,1.86);
  const low=opening(DUCK,'duck','Duck',-25,-27.9,1.46,1.42);
  const slope=deck(-32,-42,4.4,y,base);
  const slide=stage(DESCENT,'slide','Downhill',-32,-42,1.55,1.82,slope);
  const finish=z-46;
  surfaces.passages=stages;
  return {parts,surfaces,stages,x,z,y,slot,cliff,tunnel,low,slide,finish};
}

const toward=(n,target,change)=>n+clamp(target-n,-change,change);
const sideOn=s=>s.type===SQUEEZE || s.type===SIDLE;
function clear(s,x,z,y,parts) {
  const sideways=sideOn(s);
  const rx=sideways ? .21 : .36, rz=s.type===CRAWL ? 1 : sideways ? .5 : .38;
  const height=s.type===CRAWL ? .91 : s.type===DUCK ? 1.42 : s.type===DESCENT ? 1.05 : 1.88;
  for (const p of parts) {
    if (p.w<=0 || p.y>=y+height || p.y+p.h<=y) continue;
    if (Math.abs(x-p.x)<p.w/2+rx && Math.abs(z-p.z)<p.d/2+rz) return false;
  }
  return true;
}

function begin(w,s,index,dir) {
  w.action=PASSAGE;
  w.passage=index+1;
  w.passageDir=dir;
  w.actionTime=w.passageMix=w.passageTurn=w.passageBrake=0;
  w.passageMotion=smooth(0,.55,Math.abs(w.vz));
  w.vaultReady=w.stepVaultReady=w.climbReady=w.jumpBuffer=w.lookYaw=0;
  w.jumpTime=JUMP_END;
  w.leftStep=w.rightStep=w.backStep=w.shownLeft=w.shownRight=w.shownBack=w.shownLead=w.narrow=w.balance=0;
  w.vx=0;
}

function leave(w) {
  w.passage=w.action=w.actionTime=w.passageMix=w.slide=w.slideRemaining=w.crouch=0;
  w.passageSpeed=w.passageTravel=0;
  w.passageTurn=w.passageBrake=w.passageMotion=w.lookYaw=0;
  w.speed=Math.hypot(w.vx,w.vz);
}

// Constrain travel only on the approach and inside a marked section.
// Backing out reduces the posture by distance. Stopping keeps the pose.
export function stepPassage(w,ix,iz,dt,pace,parts,surfaces) {
  const stages=surfaces.passages;
  if (w.action!==PASSAGE) {
    if (w.action || w.impact || w.y || w.jumpTime<JUMP_END || w.vaultTime<VAULT_END ||
        w.slide || w.climbFace>=0 || Math.abs(iz)<.08) return false;
    for (let i=0;i<stages.length;i++) {
      const s=stages[i];
      if(s.curve) {
        if(!enterBend(w,s,iz))continue;
        begin(w,s,i,w.z<=s.back ? -1 : 1);
        w.passageSpeed=-w.vz;
        break;
      }
      if (Math.abs(w.x-s.x)>s.span || w.z>s.front+s.lead || w.z<s.back-s.lead) continue;
      if (Math.abs(w.groundY-groundAt(s.x,w.z,surfaces))>.08) continue;
      if ((w.z>s.front && iz>0) || (w.z<s.back && iz<0)) continue;
      if (s.type===DESCENT && w.z<=s.back) continue;
      if (!clear(s,w.x,w.z,w.groundY,parts)) continue;
      begin(w,s,i,w.z<s.back ? -1 : 1);
      break;
    }
    if (w.action!==PASSAGE) return false;
  }
  const s=stages[w.passage-1], side=sideOn(s), slope=s.type===DESCENT;
  if(s.curve) {
    if(advanceBend(w,s,ix,iz,pace,dt,surfaces))leave(w);
    return true;
  }
  const crawl=s.type===CRAWL;
  const drive=clamp(-iz,-1,1);
  const onGrade=slope && w.z<=s.front;
  const limit=side ? 1.32 : crawl ? 1.25 : slope ? 3.05 : 1.26;
  const paceFactor=pace==='walk' ? .72 : pace==='run' ? 1.23 : 1;
  let speed=toward(-w.vz,drive*limit*paceFactor,dt*14);
  if (onGrade) {
    const grade=(s.floor.frontY-s.floor.backY)/(s.front-s.back);
    const acceleration=9.81*grade/(1+grade*grade)-.6+Math.min(0,drive)*6.2+Math.max(0,drive)*.95;
    speed=w.z>s.back ? clamp(-w.vz+dt*acceleration,1.6,9.2) :
      toward(-w.vz,Math.max(0,drive)*2.75,dt*9.2);
  }
  const z=w.z-speed*dt;
  const distance=Math.max(z-s.front,s.back-z);
  const inside=smooth(0,s.lead-(crawl?1.05:side?.58:.55),s.lead-distance);
  const runout=onGrade && z<=s.back;
  // Let go of the slide even if the player brakes to a stop on the flat.
  // The seated gait already eases the slide clock. Spread the drop over
  // the whole lead-in and stand up over a fixed time even when coasting.
  const slide=runout ? Math.max(0,w.slide-dt/.43) : clamp(1-(z-s.front)/s.lead,0,1);
  const blend=slope ? smooth(0,1,slide) : inside;
  let x=w.x;
  if (slope || !side) {
    const width=slope ? s.span : (s.near.x-s.near.w*.5-s.x)-.38;
    const target=clamp(x+clamp(ix,-1,1)*dt*(slope?2.6:1.05),s.x-width,s.x+width);
    x=toward(x,target,dt*3.6);
  } else x=toward(x,s.x,dt*4.2);
  w.actionTime+=dt;
  const y=groundAt(x,z,surfaces);
  if (Math.abs(y-w.groundY)>.16 || !clear(s,x,z,y,parts)) {
    // A fast diagonal approach can meet the jamb before the shoulders
    // have centered. Allow a clear lateral correction without advancing.
    w.vz=w.vx=0;
    if (x!==w.x && clear(s,x,w.z,w.groundY,parts) && groundAt(x,w.z,surfaces)===w.groundY) {
      w.vx=(x-w.x)/dt;
      w.x=x;
    }
    w.speed=Math.abs(w.vx);
    w.passageMotion=toward(w.passageMotion,0,dt*5);
    return true;
  }
  w.passageMix=blend;
  w.vx=(x-w.x)/dt; w.vz=-speed; w.speed=Math.hypot(w.vx,w.vz);
  // Resolve changes in load on the same clock as the movement. A held
  // pose can settle without advancing the distance of a planted limb.
  w.passageMotion=toward(w.passageMotion,smooth(.02,.55,Math.abs(speed)),dt*5.5);
  if(slope) {
    w.passageTurn=approach(w.passageTurn,clamp(w.vx/2.6,-1,1),7.5,dt);
    w.passageBrake=approach(w.passageBrake,onGrade ? Math.max(0,-drive) : 0,8,dt);
  }
  w.x=x;w.z=z;w.groundY=y;
  const heading=w.passageDir>0 ? Math.PI : 0;
  const face=side ? Math.PI/2 : heading;
  const desired=heading+angle(face-heading)*blend;
  w.yaw+=clamp(angle(desired-w.yaw),-dt*6.4,dt*6.4);
  w.lookYaw=side ? .90*blend*w.passageDir : 0;
  w.slide=slope ? slide : 0;
  w.slideRemaining=w.slide*.41;
  w.crouch=slope ? slide : crawl || s.type===DUCK ? blend : 0;
  // Set up the first running contact while the seated pose still owns
  // the feet. Hand off the same stride and weights to the open floor.
  if(runout)forwardGait(w,w.speed);
  else {
    w.jog=toward(w.jog,0,dt*5);
    w.run=toward(w.run,0,dt*5);
  }
  const walking=clamp(Math.abs(speed)/.52,0,1)*(side || crawl ? 1-blend : 1);
  w.weight=toward(w.weight,walking,dt*7);
  w.phase+=dt*Math.abs(speed)/mixGaits(STRIDE,JOG_STRIDE,runStride(w.speed),w.jog,w.run);
  if ((runout && !blend) || (distance>=s.lead && !onGrade)) leave(w);
  return true;
}

export function passageHint(w,course,touch) {
  if(w.z<=course.finish) return touch?'Finished · Tap to retry':'Finished · R to retry';
  if(!w.passage && w.groundY+w.y<.1 && w.z>course.slide.back+.3) return touch?'Off course · Tap to retry':'Off course · R to retry';
  if(w.z<course.slide.back && !w.passage) return touch?'Cross the finish line':'Cross the finish line · W forward';
  if(w.z<=course.slide.front+course.slide.lead) return touch?'05  Downhill · Steer and pull back to brake':'05  Downhill · A / D steer · S brakes';
  if(!w.passage) return touch?'Follow the arrows · Move up to enter':'Follow the arrows · W to enter';
  const s=course.stages[w.passage-1];
  if(s.type===SQUEEZE)return touch?'01  Squeeze · Slide the stick up or down':'01  Squeeze · W forward · S back';
  if(s.type===SIDLE)return '02  Cliff ledge · Keep your back to the wall';
  if(s.type===CRAWL)return touch?'03  Crawl · Move up or down':'03  Crawl · W forward · S back';
  return '04  Duck · Stay low until clear';
}
