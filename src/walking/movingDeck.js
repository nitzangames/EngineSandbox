import { HANG, LOWER, REACH } from './traversal.js';
import { CLIMB_ONTO } from './vault.js';
import { VAULT_END } from './walkerData.js';

export function usingGrip(w) {
  return w.action===LOWER || w.action===HANG || w.action===REACH ||
    (!w.action && w.vaultTime<VAULT_END && w.vaultOnto===CLIMB_ONTO);
}

export function attachedTo(w,p,face) {
  return w.face===face && usingGrip(w) && Math.abs(w.vaultTop-p.frontY)<.001 &&
    w.vaultHandZ>=p.back && w.vaultHandZ<=p.front;
}

export function standingOn(w,p) {
  return !w.y && !w.action && w.vaultTime===VAULT_END && Math.abs(w.groundY-p.frontY)<.001 &&
    Math.abs(w.x-p.x)<=p.w/2 && w.z<=p.front && w.z>=p.back;
}

// Move the contact path with its supporting surface. Only a grounded
// runner gets a launch velocity, sampled once on the last supported tick.
export function carryDeck(w,riding,attached,dz,dy,top,dt) {
  if(riding){
    w.z+=dz;
    w.groundY=top;
    w.supportVZ=dz/dt;
    w.supportVY=dy/dt;
  }else if(attached){
    w.z+=dz; w.groundY+=dy;
    w.vaultHandZ+=dz; w.vaultTop+=dy;
    w.vaultStartZ+=dz; w.vaultStartY+=dy;
    w.vaultEndZ+=dz; w.vaultEndY+=dy;
    if(w.action===LOWER)w.attachZ+=dz;
    if(w.cornerDir)w.cornerZ+=dz;
  }
}
