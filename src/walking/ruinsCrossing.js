import { deck } from '../parkour/layout.js';
import { SIDLE } from './passages.js';
import { bendRecipe, bendHint } from './sidlePath.js';
import { GRIP_TIME, HANG, LEDGE_JUMP, LOWER } from './traversal.js';
import { CLIMB_ONTO } from './vault.js';
import { VAULT_END } from './walkerData.js';
import { attachedTo, carryDeck, standingOn, usingGrip } from './movingDeck.js';

export const BREAK_TIME=1.12;
const arm=8;
const transit=Math.PI*Math.sqrt(arm/9.81), dwell=1.45, halfPeriod=transit+dwell;
const tileCount=4;
// At half a metre the difference in height is still within the
// controller's 21 cm step. Beyond this the gold plate must retract.
const stepGap=.5;

export function ruinsCrossing(surfaces,parts,y) {
  const inlet=deck(0,5.6,70.45,78,y);
  surfaces.push(inlet);
  const bend=bendRecipe(0,inlet.back,y,parts,surfaces);
  bend.type=SIDLE;
  surfaces.passages=[...surfaces.passages,bend];
  const balcony=deck(bend.endX,2.6,-bend.back,92,y);
  const lip=deck(.3,2.8,89,92,y+.16);
  const basin=deck(0,3,92,100,y-1.78);
  basin.kind='shelf';
  basin.sideSupport=0;
  const dock=deck(0,4.8,100,107,y);
  // A projecting lintel leaves room for a lateral catch underneath
  // but neither a standing jump across the roofs nor a pull-up here.
  const lintel={kind:'wall',x:.3,z:-93.5,w:3.4,d:9,y:y+1.22,h:3.7,cut:true};
  // The lower soffit starts beyond the arc of the hanging leap.
  // This keeps a diagonal sprint off the balcony out of the terrace.
  const soffit={kind:'wall',x:lintel.x,z:-95.5,w:lintel.w,d:5,
    y:basin.frontY+2.03,h:lintel.y-basin.frontY-2.03,cut:true};
  const block={kind:'wall',x:lip.x,z:(lip.front+lip.back)/2,w:lip.w,d:lip.front-lip.back,
    y:lip.frontY,h:lintel.y-lip.frontY};
  parts.push(lintel,soffit,block);
  const ferry=deck(0,3.4,107,110.4,y);
  ferry.moving=true;
  ferry.oneWay=true;
  const fork=deck(0,5.6,117,123,y);
  const plates=[deck(ferry.x,ferry.w,-dock.back-.002,-dock.back,y),
    deck(ferry.x,ferry.w,-fork.front,-fork.front+.002,y)];
  for(const p of plates) {
    p.kind='ramp';
    p.moving=true;
    p.oneWay=true;
  }
  const halfDeck=(ferry.front-ferry.back)/2;
  const amplitude=Math.asin(((dock.back-fork.front)/2-halfDeck)/arm);
  const court=deck(0,5.6,137,149,y);
  const detour=[deck(-4.95,4.3,119,122,y),deck(-6,2.2,122,138,y),deck(-4.95,4.3,138,141,y)];
  const slabs=[];
  for(let i=0;i<tileCount;i++) {
    const start=123+i*3+(i<2?0:2);
    const p=deck(0,2.8,start,start+3,y);
    p.kind='slab';
    p.oneWay=true;
    slabs.push(p);
  }
  surfaces.push(balcony,lip,basin,dock,ferry,fork,...plates,...detour,...slabs,court);
  return {inlet,bend,balcony,lip,basin,dock,ferry,fork,detour,slabs,court,lintel,soffit,block,
    arm,amplitude,halfDeck,
    pivotZ:(dock.back+fork.front)/2,pivotY:y+arm*Math.cos(amplitude),clock:0,prevZ:0,prevY:0,
    age:new Float64Array(tileCount),previousDrop:new Float64Array(tileCount),drop:new Float64Array(tileCount),
    plates,face:surfaces.indexOf(ferry),branch:0,riding:false,docked:0,open:0};
}

function height(p,h) {
  p.frontY=p.backY=p.travelFront=p.travelBack=h;
}

function placeDeck(c,z,y) {
  const p=c.ferry;
  p.front=z+c.halfDeck;
  p.back=z-c.halfDeck;
  height(p,y);
  const [near,far]=c.plates;
  near.back=c.open===1?p.front:c.dock.back;
  near.backY=near.travelBack=c.open===1?y:c.dock.frontY;
  far.front=c.open===-1?p.back:c.fork.front;
  far.frontY=far.travelFront=c.open===-1?y:c.fork.frontY;
}

// Pose contacts and the mesh must sample the same rim between ticks.
export function crossingSample(c,surfaces,contacts) {
  const sample={...c,ferry:{...c.ferry},plates:c.plates.map(p=>({...p}))};
  contacts[c.face]=sample.ferry;
  for(let i=0;i<c.plates.length;i++)contacts[surfaces.indexOf(c.plates[i])]=sample.plates[i];
  return alpha=>{
    const z=(c.ferry.front+c.ferry.back)/2;
    sample.open=c.open;
    placeDeck(sample,c.prevZ+(z-c.prevZ)*alpha,c.prevY+(c.ferry.frontY-c.prevY)*alpha);
    return sample.ferry;
  };
}

function pendulum(c) {
  // The dock catches the platform at the turning point, while its
  // velocity is zero, then releases it for the next half swing.
  const phase=c.clock%halfPeriod;
  const angle=(c.clock<halfPeriod?1:-1)*c.amplitude*Math.cos(Math.PI*Math.max(0,phase-dwell)/transit);
  const z=c.pivotZ+arm*Math.sin(angle);
  c.docked=phase<dwell ? (c.clock<halfPeriod?1:-1) : 0;
  // Keep the hinge inside the dock even when the plate is stowed.
  // Both feet and body sweeps see the same slope across the seam.
  c.open=c.dock.back-z-c.halfDeck<=stepGap ? 1 : z-c.halfDeck-c.fork.front<=stepGap ? -1 : 0;
  placeDeck(c,z,c.pivotY-arm*Math.cos(angle));
}

export function resetCrossing(c) {
  c.clock=0;
  c.branch=0;
  c.riding=false;
  pendulum(c);
  c.prevZ=(c.ferry.front+c.ferry.back)/2;
  c.prevY=c.ferry.frontY;
  c.age.fill(0);c.previousDrop.fill(0);c.drop.fill(0);
  for(const p of c.slabs)height(p,c.fork.frontY);
}

// Resolve the step on the old contact before changing the pendulum.
export function stepCrossing(c,w,dt) {
  const p=c.ferry;
  c.prevZ=(p.front+p.back)/2;
  c.prevY=p.frontY;
  const holding=usingGrip(w),attached=attachedTo(w,p,c.face);
  const supported=!w.y && !w.action && w.vaultTime===VAULT_END && Math.abs(w.groundY-p.frontY)<=.21 &&
    Math.abs(w.x-p.x)<=p.w/2;
  c.riding=supported && w.z<p.front && w.z>p.back;
  // Leave body clearance when approaching an occupied end of the
  // crossing. Resume the swing as soon as the climber clears the rim.
  const near=c.clock>=halfPeriod;
  const gap=near?c.dock.back-p.front:p.back-c.fork.front;
  const z=w.action===LOWER?w.vaultHandZ:w.z;
  const inGap=near?z>p.front-.32 && z<c.dock.back+.32:
    z<p.back+.32 && z>c.fork.front-.32;
  // A late passenger can finish a step on the extended plate. Only
  // inhibit departure, so the platform can still close the last gap.
  const onPlate=supported && (near ? c.open===-1 && w.z>c.fork.front && w.z<=p.back :
    c.open===1 && w.z<c.dock.back && w.z>=p.front);
  const rate=onPlate ? 0 : holding && inGap && Math.abs(w.x-p.x)<p.w/2+.38 ?
    Math.min(1,Math.max(0,(gap-.96)/.65)):1;
  c.clock=(c.clock+dt*rate)%(2*halfPeriod);
  pendulum(c);
  carryDeck(w,c.riding,attached,(p.front+p.back)/2-c.prevZ,p.frontY-c.prevY,p.frontY,dt);
  if(standingOn(w,c.detour[1]))c.branch=1;
  for(let i=0;i<c.slabs.length;i++) {
    const slab=c.slabs[i];
    c.previousDrop[i]=c.drop[i];
    const loaded=standingOn(w,slab);
    if(!c.age[i] && !loaded)continue;
    if(loaded)c.branch=2;
    c.age[i]=Math.min(BREAK_TIME+1.2,c.age[i]+dt);
    const t=Math.max(0,c.age[i]-BREAK_TIME);
    c.drop[i]=Math.min(c.fork.frontY,4.905*t*t);
    height(slab,c.fork.frontY-c.drop[i]);
  }
}

export function crossingHint(c,w,touch) {
  const {bend,balcony,lip,basin,dock,fork,court,detour}=c;
  if(w.z>bend.front+bend.lead)return touch?'Sea bend · Follow the stripe':'Sea bend · W to sidle';
  if(w.passage)return bendHint(w.passageTravel,touch);
  if(w.action===LOWER)return 'Lowering to the gold lip';
  if(w.action===LEDGE_JUMP)return 'Catch the next lip';
  if(w.action===HANG) {
    if(w.face===c.face)return touch?'Tap Climb to pull onto the swing':'Space · Pull up onto the swing  ·  S or C to drop';
    if(w.vaultTop===lip.frontY)return touch?'Stick fully down to drop':'S or C to drop onto the shelf below';
    if(w.z<balcony.back && w.x>2) {
      if(w.x>3.96)return touch?'Shimmy right toward the second lip':'D to shimmy toward the next lip';
      return touch?'Right + Jump to cross':'D + Space · Leap right to the second lip';
    }
    return touch?'Jump to pull up':'Space to pull up';
  }
  if(w.face===c.face && w.vaultTime<VAULT_END && w.vaultOnto===CLIMB_ONTO)
    return w.vaultTime<GRIP_TIME?'Catching the gold edge':'Pulling up onto the swing';
  if(w.z>balcony.back-.1 && w.z<bend.back+1.5) {
    if(w.z<=balcony.back+.95)return touch?'Tap Lower on the gold edge':'F · Lower to the gold lip';
    return touch?'Stop on the gold edge · Tap Lower':'Stop on the gold edge · F to lower';
  }
  if(w.z>basin.back && w.z<=balcony.back)return touch?'Move up · Jump to pull up':'W + Space · Pull up to the dock';
  if(w.z>fork.front-.3) {
    if(c.riding || (w.z<dock.back && w.z>fork.front)) {
      if(c.open===-1)
        return touch?'Move up onto the far dock':'W · Step off onto the far dock now';
      return touch?'Ride to the green lights · Lower at the edge':'Ride to green · F to hang from an open edge';
    }
    if(w.z>dock.back+2)return touch?'Approach the gold dock edge':'Suspended crossing · Approach the gold edge';
    if(c.open===1)
      return touch?'Move up onto the platform':'W · Board the swing now';
    return touch?'Wait for green or jump to catch the edge':'Wait for green or jump · Release W and Space to hang';
  }
  if(w.x<-court.w/2) {
    if(w.z<detour[2].front-.45)return touch?'Right to the tower':'D → Rejoin the summit path';
    if(w.x>detour[1].x+.65 && w.z>fork.back)return touch?'Left to the teal path':'A ← Take the long path';
    return touch?'Follow the teal path':'W · Follow the teal path';
  }
  if(w.z>fork.back+.15)return touch?'Left · Safe path    Up · Crumbling shortcut':'A ← Teal detour     Shift + W ↑ Crumbling shortcut';
  if(w.z>c.slabs[1].back)return touch?'Keep moving · Jump on the stripe':'Keep sprinting · Space on the stripe';
  return touch?'Keep moving to solid ground':'Keep sprinting to solid ground';
}
