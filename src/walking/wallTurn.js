import { RADIUS, STANDING_HEIGHT } from './course.js';
import { faceAt, faceCount } from './ground.js';
import { rayBox } from '../rayBox.js';

export const WALL_OFFSET = .44, WALL_PEAK = .57;
// The push leaves the first wall before the intersection. Cross the
// open space on a diagonal, then absorb the old forward speed on wall 2.
export const TURN_STEP = .96;
export const TURN_END = TURN_STEP * Math.SQRT2;
export const TURN_PLANT = WALL_OFFSET + TURN_STEP;
function clear(w, x, z, dx, dz,
  parts, surfaces) {
  const feet = w.groundY + w.y;
  for (const p of surfaces) {
    if (Math.max(p.frontY,p.backY) <= feet) continue;
    if (rayBox(x,0,z,dx,0,dz,p.x,-1,(p.front+p.back)/2,
        p.w+2*RADIUS,2,p.front-p.back+2*RADIUS)<=1) return false;
  }
  for (const p of parts) {
    if (p.y+p.h < feet || p.y > feet+STANDING_HEIGHT+WALL_PEAK) continue;
    if (rayBox(x,0,z,dx,0,dz,p.x,-1,p.z,p.w+2*RADIUS,2,p.d+2*RADIUS)<=1) return false;
  }
  return true;
}

// Find an actual perpendicular wall across the runner's path. The end
// of an isolated block provides no surface to receive the second plant.
export function planWallTurn(w, distance, parts, surfaces) {
  const wall=faceAt(surfaces,w.face), nx=w.nx, nz=w.nz;
  const tx=-nz*w.moveSign, tz=nx*w.moveSign;
  const height=w.groundY+w.y+STANDING_HEIGHT+WALL_PEAK;
  if (wall.frontY<height) return distance;
  const faceX=nx ? wall.x-nx*wall.w/2 : w.x;
  const faceZ=nz ? (nz<0 ? wall.front : wall.back) : w.z;
  let best=distance+.01, face=-1, exit=0;
  for (let i=0;i<faceCount(surfaces);i++) {
    const p=faceAt(surfaces,i);
    if (p.runWall || p.platform || i===w.face || p.kind!=='landing' || p.frontY<height) continue;
    const dx=p.x-faceX, dz=(p.front+p.back)/2-faceZ;
    const reach=dx*tx+dz*tz-(tx ? p.w : p.front-p.back)/2;
    if (reach<0 || reach>best) continue;
    const centre=dx*nx+dz*nz, half=(nx ? p.w : p.front-p.back)/2;
    if (centre+half<-.01 || half-centre<TURN_PLANT+1.95) continue;
    face=i; best=reach; exit=half-centre-TURN_PLANT;
  }
  const approach=best-TURN_PLANT;
  // Leave a full step on both walls within the remaining run budget.
  const budget=1.85*w.wallSpeed-.2*1.85**2;
  if (face<0 || approach<1.35 || approach+TURN_END+1.4>budget) return distance;
  const cx=faceX+tx*best, cz=faceZ+tz*best;
  const ax=cx-nx*WALL_OFFSET-tx*TURN_PLANT, az=cz-nz*WALL_OFFSET-tz*TURN_PLANT;
  const bx=cx-nx*TURN_PLANT-tx*WALL_OFFSET, bz=cz-nz*TURN_PLANT-tz*WALL_OFFSET;
  if (!clear(w,ax,az,bx-ax,bz-az,parts,surfaces) ||
      !clear(w,bx,bz,-nx*1.95,-nz*1.95,parts,surfaces)) return distance;
  w.wallTurn=1; w.turnFace=face; w.turnTravel=-approach;
  w.turnX=cx; w.turnZ=cz; w.turnNX=nx; w.turnNZ=nz;
  w.turnSpeed=Math.sqrt(w.wallSpeed*w.wallSpeed-.8*approach);
  w.turnOff=2*approach/(w.wallSpeed+w.turnSpeed);
  w.turnOn=w.turnOff+TURN_END/w.turnSpeed;
  return approach+TURN_END+exit;
}

// Each stance meets the airborne arc at the same height. Evaluate its
// slope directly so a release carries the velocity on that side of impact.
export function turnLift(w, time, velocity=false) {
  const half=(w.turnOn-w.turnOff)*.5;
  if (time>=w.turnOff && time<w.turnOn) {
    const t=time-w.turnOff-half;
    return velocity ? -9.81*t : WALL_PEAK-.5*9.81*t*t;
  }
  const height=WALL_PEAK-.5*9.81*half*half;
  const before=time<w.turnOff;
  const duration=before ? w.turnOff : w.wallArc-w.turnOn;
  const u=(time-(before ? w.turnOff : w.turnOn))/duration;
  return velocity ? -2*height*u/duration : height*(1-u*u);
}

export function turnFrame(w, travel) {
  if (w.actionTime<w.turnOff || w.turnTravel>=TURN_END) {
    w.turnTravel+=travel;
    return false;
  }
  const s=w.turnTravel=(w.actionTime-w.turnOff)*w.turnSpeed;
  const nx=w.turnNX, nz=w.turnNZ;
  const tx=-nz*w.moveSign, tz=nx*w.moveSign;
  const u=Math.min(1,Math.max(0,s/TURN_END));
  // Heading and controls rotate during flight. Momentum changes only
  // at a plant, never because the player turned in mid-air.
  w.turnAngle=u*Math.PI/2;
  const cross=TURN_STEP*u;
  w.x=w.turnX-nx*(WALL_OFFSET+cross)-tx*(TURN_PLANT-cross);
  w.z=w.turnZ-nz*(WALL_OFFSET+cross)-tz*(TURN_PLANT-cross);
  w.wallSpeed=w.turnSpeed;
  if (s>=TURN_END) {
    w.face=w.turnFace;
    w.nx=tx; w.nz=tz;
    w.x-=nx*(s-TURN_END); w.z-=nz*(s-TURN_END);
  } else {
    const a=Math.cos(w.turnAngle), b=Math.sin(w.turnAngle);
    w.nx=nx*a+tx*b; w.nz=nz*a+tz*b;
  }
  return true;
}

export function wallSteering(previous, current) {
  return current.wallTurn && previous.wallTurn && previous.turnFace===current.turnFace
    ? -current.moveSign*(current.turnAngle-previous.turnAngle) : 0;
}

// Let the camera trail the change of heading until its boom fits
// between the runner and the approach wall.
export function wallLook(w, distance) {
  if (!w.wallTurn || !w.turnAngle) return 0;
  const room=(w.turnX-w.x)*w.turnNX+(w.turnZ-w.z)*w.turnNZ;
  const pan=Math.asin(Math.max(0,Math.min(1,(room-.15)/distance)));
  return w.moveSign*Math.max(0,w.turnAngle-pan);
}
