import { RADIUS, STANDING_HEIGHT } from './course.js';
import { faceAt, faceCount } from './ground.js';
import { GRIP_MARGIN } from './vault.js';
import { rayBox } from '../rayBox.js';

export const LEDGE_JUMP = 7;
export const GRIP_DISTANCE = .39, GRIP_HEIGHT = 1.70, HANG_HEIGHT = GRIP_HEIGHT - .19;
export const LEDGE_LOAD = .16;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const gravity = 9.81;
// Push away from the stone slightly on a traverse. Ease the last part
// of the horizontal travel as the leading hand comes under load.
const travel = (t) => t * (.44 + .56 * t * (3 - 2*t));
const bow = (t, side) => side ? .15 * 4*t*(1-t) : 0;
const height = (t, from, to, duration) =>
  from + (to - from) * t + .5 * gravity * duration * duration * t * (1-t);

// Sweep the whole body along short chords of the same arc we play.
// Include both walls. A projecting corner can block the legs even
// with a clear view from one pair of handholds to the next.
function clearFlight(w, endX, endY, endZ, duration, side,
  parts, surfaces) {
  const startY = w.groundY + w.y;
  let x = w.x, z = w.z, y = startY;
  for (let j = 1; j <= 16; j++) {
    const t = j / 16, u = travel(t), offset = bow(t, side);
    const bx = w.x + (endX - w.x)*u - w.nx*offset, bz = w.z + (endZ - w.z)*u - w.nz*offset;
    const by = height(t, startY, endY, duration);
    if (by < 0) return false;
    for (const p of surfaces) {
      const top = Math.max(p.frontY, p.backY);
      if (top < Math.min(y,by)) continue;
      if (rayBox(x,y,z,bx-x,by-y,bz-z,p.x,-STANDING_HEIGHT,(p.front+p.back)/2,
          p.w+2*RADIUS,top+STANDING_HEIGHT,p.front-p.back+2*RADIUS) <= 1) return false;
    }
    for (const p of parts) {
      if (rayBox(x,y,z,bx-x,by-y,bz-z,p.x,p.y-STANDING_HEIGHT-.01,p.z,
          p.w+2*RADIUS,p.h+STANDING_HEIGHT+.01,p.d+2*RADIUS) <= 1) return false;
    }
    x=bx; z=bz; y=by;
  }
  return true;
}

// Search in the frame of the current face. Side jumps stay facing the
// wall. A back eject turns half a revolution onto an opposing face.
export function beginLedgeJump(w, side, parts, surfaces) {
  // The authored transfer arc needs two fixed endpoints. Moving lips
  // use the airborne reach test against the current edge instead.
  if (faceAt(surfaces,w.face)?.moving) return false;
  const alongX = !!w.nz, normal = alongX ? w.nz : w.nx;
  const dir = side * (alongX ? -w.nz : w.nx);
  const start = alongX ? w.x : w.z;
  const targetNormal = side ? normal : -normal;
  let best = Infinity;
  for (let i = 0; i < faceCount(surfaces); i++) {
    const p = faceAt(surfaces,i);
    if (p.runWall || p.moving || i === w.face || p.kind !== 'landing' || p.frontY < HANG_HEIGHT + .04) continue;
    const rise = p.frontY - w.vaultTop;
    if (rise > .85 || rise < -1.1) continue;
    const half = (alongX ? p.w : p.front-p.back) / 2;
    const depth = alongX ? p.front-p.back : p.w;
    if (half < GRIP_MARGIN || depth < 1.18) continue;
    const center = alongX ? p.x : (p.front+p.back)/2;
    const edge = alongX ? (targetNormal < 0 ? p.front : p.back) : p.x - targetNormal * depth/2;
    const outside = edge - targetNormal * GRIP_DISTANCE;
    const away = ((alongX ? w.z : w.x) - outside) * normal;
    if (side ? Math.abs(away) > .55 : away < 1 || away > 3.15) continue;
    const margin = Math.min(.62, half);
    const hand = clamp(start + dir * 2.3, center-half+margin, center+half-margin);
    const across = hand - start;
    if (side ? dir*across < .85 : Math.abs(across) > .64) continue;
    const distance = Math.hypot(across, away);
    const duration = clamp(.32 + distance * .122, .48, .72);
    const endY = p.frontY - HANG_HEIGHT;
    if (distance > (side ? 2.95 : 3.2) || (endY-w.groundY-w.y)/duration + .5*gravity*duration > 4.75) continue;
    const score = distance + .45 * Math.abs(side ? away : across);
    const x = alongX ? hand : outside, z = alongX ? outside : hand;
    if (score >= best || !clearFlight(w, x, endY, z, duration, side, parts, surfaces)) continue;
    best = score;
    w.jumpFace = i;
    w.gripX = x; w.gripZ = z; w.gripFlight = duration;
  }
  if (!Number.isFinite(best)) return false;
  w.action = LEDGE_JUMP;
  w.jumpSide = side;
  const faceYaw = Math.atan2(w.nx,w.nz);
  w.gripYaw = w.yaw + Math.atan2(Math.sin(faceYaw - w.yaw), Math.cos(faceYaw - w.yaw));
  w.attachX = w.x; w.attachZ = w.z; w.gripY = w.groundY + w.y;
  w.actionTime = w.jumpBuffer = w.wallRise = w.hangLift = w.holdGrip = 0;
  w.vx = w.vz = w.speed = 0;
  return true;
}

export function advanceLedgeJump(w, dt, top) {
  w.actionTime += dt;
  const t = clamp((w.actionTime - LEDGE_LOAD) / w.gripFlight, 0, 1);
  const u = travel(t), offset = bow(t, w.jumpSide);
  const x = w.attachX + (w.gripX - w.attachX)*u - w.nx*offset;
  const z = w.attachZ + (w.gripZ - w.attachZ)*u - w.nz*offset;
  const feet = height(t, w.gripY, top - HANG_HEIGHT, w.gripFlight);
  w.vx = (x-w.x)/dt; w.vz = (z-w.z)/dt;
  w.speed = Math.hypot(w.vx,w.vz);
  w.verticalVelocity = (feet-w.groundY-w.y)/dt;
  w.x = x; w.z = z;
  w.groundY = feet - .19; w.y = .19;
  w.shimmy *= Math.exp(-20 * dt);
  const turn = clamp(t / .84, 0, 1);
  w.yaw = w.gripYaw + (w.jumpSide ? -.29*w.jumpSide*Math.sin(t*Math.PI) : Math.PI*turn*turn*(3-2*turn));
  return t >= 1;
}
