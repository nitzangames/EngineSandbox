import { angle, approach, clamp, smooth } from '../balance.js';
import { roomToStand } from './course.js';
import { GRIP_DISTANCE, GRIP_HEIGHT } from './ledgeJump.js';
import { launch, WALL_REACH } from './traversal.js';
import { CLIMB_GRIP_INSET, CLIMB_ONTO, WALL_PULL, clearAscent, commitAscent } from './vault.js';
import { JUMP_END, JUMP_LOAD, VAULT_END } from './walkerData.js';

export const CLIMB = 8;
export const MAX_GRIP_JUMP = 1.08;
export const MAX_GRIP_ACROSS = .84;
// Subtracting translated grip coordinates can add a few ulps at full reach.
const tolerance = 1e-9;
const offset = h => h.part.roof ? GRIP_DISTANCE : .465;
const height = h => h.y - (h.part.roof ? WALL_REACH : h.bare ? 1.81 : 1.695);
const mix = (a,b,t) => a+(b-a)*t;
const arc = t => 4*t*(1-t);

function release(w,surfaces) {
  w.holdId = w.nextHold = w.aimHold = -1;
  w.reachHand = w.reachX = w.reachY = w.transfer = w.longReach = 0;
  launch(w,surfaces,-w.nx*1.5,-w.nz*1.5,-.45);
}

// A common trajectory for clearance and travel. Bow around an outside
// corner, and load the legs before a long push to a higher grip.
function position(from,to,na,nb,da,db,t) {
  const bow = na!==nb ? -.335*(na+nb)*arc(t) : 0;
  return mix(from-na*da,to-nb*db,t)+bow;
}
const alongX=(a,b,t)=>position(a.x,b.x,a.nx,b.nx,offset(a),offset(b),t);
const alongZ=(a,b,t)=>position(a.z,b.z,a.nz,b.nz,offset(a),offset(b),t);
function lift(a,b,t,leap) {
  if (!leap) {
    // Rise over the supporting shoe until both hands can share the load.
    const rise=a.side!==b.side ? .19 : a.bare || b.bare ? .153 : .128;
    return mix(height(a),height(b),smooth(.09,.92,t))+rise*Math.sin(Math.PI*t)**2;
  }
  const flight = smooth(.16,.74,t);
  return mix(height(a),height(b),flight) - .095*arc(Math.min(1,t/.24)) +
    .17*arc(flight) - .08*arc(clamp((t-.69)/.31,0,1));
}
const push = (t,leap) => leap ? smooth(.14,.75,t) : smooth(.09,.92,t);
export const longMove = (a,b) => a.side===b.side && Math.abs(b.y-a.y)>.63;

function clearTransfer(a,b,parts) {
  const leap=longMove(a,b);
  for (let step=1;step<=16;step++) {
    const t=step/16, u=push(t,leap);
    if (!roomToStand(alongX(a,b,u),alongZ(a,b,u),parts,lift(a,b,t,leap))) return false;
  }
  return true;
}

// Search in the current wall frame. A short transfer takes priority
// over a leap along the same line. Reversing input can retrace the route.
function chooseHold(a,holds,right,up,parts) {
  let best=-1, cost=Infinity;
  const amount=Math.hypot(right,up);
  if (amount<.18) return -1;
  for (let i=0;i<holds.length;i++) {
    const b=holds[i];
    if (b===a || b.part.w<=0) continue;
    const corner=a.side!==b.side, rise=b.y-a.y;
    const across=corner ? (a.side?-1:1)*Math.hypot(a.x-b.x,a.z-b.z) : b.u-a.u;
    const distance=Math.hypot(rise,across);
    if (corner ? distance>.69 || Math.abs(rise)>.2 :
      distance>(longMove(a,b) ? MAX_GRIP_JUMP : .87)+tolerance || Math.abs(across)>MAX_GRIP_ACROSS+tolerance) continue;
    const alignment=(right*across+up*rise)/(amount*distance);
    if (alignment<.39 || (longMove(a,b) && alignment<.71)) continue;
    const score=distance+.68*(1-alignment)+(longMove(a,b) ? .48 : 0);
    if (score<cost && clearTransfer(a,b,parts)) { best=i; cost=score; }
  }
  return best;
}

export function atFirstGrip(w,h,ix,iz,parts) {
  const dx=h.x-w.x, dz=h.z-w.z;
  const gap=dx*h.nx+dz*h.nz;
  if (gap<.36 || gap>.86 || Math.abs(dx*h.nz-dz*h.nx)>h.span*.5 ||
      Math.abs(w.groundY+w.y-height(h))>.36 || Math.sin(w.yaw)*h.nx+Math.cos(w.yaw)*h.nz<.45 ||
      ix*h.nx+iz*h.nz<-.2 || h.part.w<=0) return false;
  const x=h.x-h.nx*offset(h), z=h.z-h.nz*offset(h);
  for (let i=1;i<=6;i++) {
    const t=i/6;
    if (!roomToStand(mix(w.x,x,t),mix(w.z,z,t),parts,mix(w.groundY+w.y,height(h),t))) return false;
  }
  return true;
}

function grab(w,h) {
  w.action=CLIMB;
  w.holdId=0;
  w.nextHold=w.aimHold=-1;
  w.actionTime=w.transfer=w.longReach=w.reachHand=w.reachX=w.reachY=0;
  w.nx=h.nx; w.nz=h.nz;
  w.attachX=w.x; w.attachZ=w.z; w.attachY=w.groundY+w.y;
  w.gripYaw=w.yaw;
  w.groundY=0; w.y=w.attachY;
  w.jumpTime=JUMP_END;
  w.airSpeed=-1;
  w.vx=w.vz=w.speed=w.weight=w.run=w.jog=w.verticalVelocity=0;
  w.climbReady=w.stepVaultReady=w.vaultReady=w.jumpBuffer=w.lookYaw=0;
  w.vaultOnto=w.vaultStyle=w.vaultHandPitch=w.vaultJumpTime=w.wallRise=0;
  w.fall=w.edgeGrace=w.launchFoot=w.highJump=w.airDuration=0;
  w.leadHand=1;
}

function topOut(w,h,parts,surfaces) {
  const {nx,nz,x,z,y}=h;
  if (!clearAscent(w,surfaces.explorer.top,nx,nz,x,z,.84,w.y,parts,surfaces)) return;
  w.action=0;
  w.holdId=w.nextHold=w.aimHold=-1;
  w.reachHand=w.reachX=w.reachY=0;
  commitAscent(w,CLIMB_ONTO,nx,nz,GRIP_DISTANCE+.84,GRIP_DISTANCE,
    x+nx*CLIMB_GRIP_INSET,z+nz*CLIMB_GRIP_INSET,0,surfaces);
  w.vaultTop=w.vaultEndY=y;
  w.vaultStartY=w.groundY=y-GRIP_HEIGHT;
  w.vaultEntryHeight=w.y=GRIP_HEIGHT-WALL_REACH;
  w.vaultEntryVerticalSpeed=1;
  w.movingClimb=1; w.climbDepth=.64;
  w.vaultJumpTime=JUMP_LOAD+.1; w.vaultPhaseRate=1;
  w.vaultStyle=WALL_PULL; w.vaultTime=.10*VAULT_END;
}

// Return true only while this controller owns the tick. Releases go back
// through normal gravity, impact recovery and floor support.
export function stepExplorer(w,ix,iz,dt,press,held,drop,parts,surfaces) {
  const holds=surfaces.explorer.holds;
  if (w.action!==CLIMB) {
    if (w.action || w.vaultTime<VAULT_END || w.gripLock || w.crouch || drop ||
        w.slide || w.impact || w.verticalVelocity < -5) return false;
    if ((!press && !held) || !atFirstGrip(w,holds[0],ix,iz,parts)) return false;
    grab(w,holds[0]);
  }
  const a=holds[w.holdId];
  if (drop || a.part.w<=0) { release(w,surfaces); return true; }
  w.actionTime+=dt;
  if (w.actionTime<.32+dt) {
    const t=smooth(0,.32,w.actionTime);
    w.x=mix(w.attachX,a.x-a.nx*offset(a),t);
    w.z=mix(w.attachZ,a.z-a.nz*offset(a),t);
    w.y=mix(w.attachY,height(a),t);
    w.yaw=w.gripYaw+angle(Math.atan2(a.nx,a.nz)-w.gripYaw)*t;
    return true;
  }
  const right=iz*a.nx-ix*a.nz, up=ix*a.nx+iz*a.nz;
  if (w.nextHold<0) {
    const commit=press || held || w.jumpBuffer>0;
    if (a.part.roof && up>.35 && commit) {
      topOut(w,a,parts,surfaces);
      return true;
    }
    w.aimHold=chooseHold(a,holds,right,up,parts);
    const n=Math.max(1,Math.hypot(right,up));
    w.reachX=approach(w.reachX,right/n,16,dt);
    w.reachY=approach(w.reachY,up/n,16,dt);
    const target=holds[w.aimHold];
    const side=!target ? right : a.side!==target.side ? (a.side?-1:1) : target.u-a.u;
    const lead=Math.abs(side)>.18 ? Math.sign(side) : -w.leadHand;
    // Pass through a two-hand hold before testing the opposite reach.
    if (!commit || !target) {
      w.reachHand=approach(w.reachHand,n>1 ? lead : lead*Math.hypot(right,up),18,dt);
      return true;
    }
    w.nextHold=w.aimHold;
    w.longReach=Number(longMove(a,target));
    w.leadHand=lead;
    w.transfer=w.jumpBuffer=0;
    w.gripYaw=w.yaw;
  }
  const b=holds[w.nextHold];
  if (b.part.w<=0) { release(w,surfaces); return true; }
  const duration=w.longReach ? .89 : a.side!==b.side ? 1.24 : .67;
  const t=Math.min(1,w.transfer+dt/duration), u=push(t,w.longReach);
  const x=alongX(a,b,u), z=alongZ(a,b,u), y=lift(a,b,t,w.longReach);
  if (!roomToStand(x,z,parts,y)) { release(w,surfaces); return true; }
  if (press && w.transfer>.8) w.jumpBuffer=.2;
  w.transfer=t;
  w.reachHand=approach(w.reachHand,0,w.longReach ? 7 : 15,dt);
  w.reachX=approach(w.reachX,0,15,dt);
  w.reachY=approach(w.reachY,0,15,dt);
  w.x=x; w.z=z; w.y=y;
  w.yaw=w.gripYaw+angle(Math.atan2(b.nx,b.nz)-w.gripYaw)*u;
  w.nx=Math.sin(w.yaw); w.nz=Math.cos(w.yaw);
  if (t===1) {
    w.holdId=w.nextHold;
    w.nextHold=w.aimHold=-1;
    w.longReach=w.transfer=0;
    w.nx=b.nx; w.nz=b.nz;
  }
  return true;
}
