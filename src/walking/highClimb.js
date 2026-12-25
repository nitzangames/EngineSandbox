// Continuous wall and ladder ascent adapted from ThePit/src/climb.js.
// Only registered faces support a sustained climb. Regular vaults, ledge
// catches and Adventure's short wall steps retain first choice.
import { angle, clamp, smooth } from '../balance.js';
import { insidePart, RADIUS, STANDING_HEIGHT, supportsFeet } from './course.js';
import { GRIP_DISTANCE, GRIP_HEIGHT } from './ledgeJump.js';
import { UP, WALL_REACH, launch } from './traversal.js';
import { CLIMB_GRIP_INSET, CLIMB_ONTO, WALL_PULL, GRIP_MARGIN, clearAscent, commitAscent } from './vault.js';
import { JUMP_END, JUMP_LOAD, VAULT_END } from './walkerData.js';

// Count from the top so the last loaded hand always reaches the lip.
// Both the fixed step and the pose sample this distance through pace changes.
export const WALL_STEP = .50;
export function wallStroke(feet, lip) {
  return (feet - lip + WALL_REACH) / WALL_STEP + .50;
}

// Complete the traverse below the soffit. Sample the same curve at each
// contact's support height so planted limbs don't follow the moving hips.
const TRAVERSE_RISE = 2.9, MAX_SHIFT = 2.4;
function traverse(w, feet) {
  return smooth(0, TRAVERSE_RISE, feet - w.attachY);
}
export function wallOffset(w, stroke) {
  if (!w.wallShift) return 0;
  const feet = w.gripY - WALL_REACH + stroke * WALL_STEP;
  return w.wallShift * (w.nx - w.nz) * (1 - traverse(w, feet));
}

function landingDepth(w, face, nx, nz, x, z, feet, parts, surfaces, rise = 0) {
  const p = face.platform, depth = Math.min(.84, (nx ? p.w : p.d)/2);
  if (clearAscent(w,face,nx,nz,x,z,depth,feet,parts,surfaces,rise)) return depth;
  return depth > .33 && clearAscent(w,face,nx,nz,x,z,.33,feet,parts,surfaces,rise) ? .33 : 0;
}

export function checkHighClimb(w, dx, dz, parts, surfaces, start) {
  const intent = Math.hypot(dx, dz);
  if (intent < .1) { dx = Math.sin(w.yaw); dz = Math.cos(w.yaw); }
  else { dx /= intent; dz /= intent; }
  const feet = w.groundY + w.y;
  for (let i = 0; i < surfaces.climbs.length; i++) {
    const face = surfaces.climbs[i], p = face.platform;
    if (p.y > feet + 1.84 || face.frontY < feet + GRIP_HEIGHT || p.orientation || !supportsFeet(p)) continue;
    for (let axis = 0; axis < 2; axis++) {
      const alongX = axis === 0, component = alongX ? dx : dz;
      const depth = alongX ? p.w : p.d, width = alongX ? p.d : p.w;
      if (Math.abs(component) < .5 || (p.rungs && depth >= width)) continue;
      const nx = alongX ? Math.sign(dx) : 0, nz = alongX ? 0 : Math.sign(dz);
      if (Math.sin(w.yaw)*nx + Math.cos(w.yaw)*nz < -.05) continue;
      const gap = (p.x-w.x)*nx + (p.z-w.z)*nz - depth/2;
      if (gap < RADIUS-.001 || gap > .81) continue;
      // Gather onto the rungs without pulling a runner around a missed corner.
      const tangent = alongX ? w.z-p.z : w.x-p.x;
      const room = width/2 - (p.rungs ? .49 : GRIP_MARGIN);
      if (room < 0 || Math.abs(tangent) > room + .39) continue;
      const shift = clamp(tangent, -room, room) - tangent;
      let x = w.x + nx*gap + (alongX ? 0 : shift);
      let z = w.z + nz*gap + (alongX ? shift : 0);
      // Test the whole column, both palms and the landing. Shorten the
      // exit stride if another storey leaves only enough room to stand.
      let plant = landingDepth(w,face,nx,nz,x,z,feet,parts,surfaces);
      let across = 0;
      if (!plant && !p.rungs && !shift && face.frontY-feet >= TRAVERSE_RISE+WALL_REACH) {
        // A blocked landing alone never authorizes a sideways catch. Look
        // for a real overhang in the approach column on this same wall.
        for (const b of parts) {
          if (b.moving || b.orientation || b.y < feet+TRAVERSE_RISE+STANDING_HEIGHT+.12 ||
              b.y > face.frontY || !insidePart(b,x-nx*GRIP_DISTANCE,z-nz*GRIP_DISTANCE,RADIUS)) continue;
          const center = alongX ? b.z-z : b.x-x;
          const half = (alongX ? b.d : b.w)/2 + RADIUS + .10;
          for (let side=-1; side<=1; side+=2) {
            const offset = center + side*half;
            if (Math.abs(offset) > MAX_SHIFT || Math.abs(tangent+offset) > room ||
                (plant && Math.abs(offset) >= Math.abs(across))) continue;
            const depth = landingDepth(w,face,nx,nz,x+(alongX?0:offset),z+(alongX?offset:0),
              feet,parts,surfaces,TRAVERSE_RISE);
            if (depth) { plant = depth; across = offset; }
          }
        }
        if (alongX) z += across;
        else x += across;
      }
      if (!plant) continue;
      if (!start) return true;
      w.action = UP; w.climbFace = i;
      w.actionTime = w.wallRise = w.wallBlend = w.wallLean = w.wallTurn = 0;
      w.nx = nx; w.nz = nz;
      w.attachX = x; w.attachZ = z; w.attachY = feet;
      w.wallShift = across;
      w.gripX = w.x; w.gripZ = w.z; w.gripY = face.frontY;
      w.climbDepth = plant;
      w.vx = w.vz = w.speed = w.weight = w.run = w.jog = w.verticalVelocity = 0;
      w.jumpTime = JUMP_END; w.airSpeed = -1;
      w.launchFoot = w.jumpBuffer = w.airDuration = w.highJump = w.edgeGrace = w.fall = 0;
      w.vaultOnto = w.vaultStyle = w.vaultFromWall = w.vaultGapCatch = w.vaultHandPitch = 0;
      w.climbReady = w.stepVaultReady = w.vaultReady = 0;
      return true;
    }
  }
  return false;
}

export function advanceHighClimb(w, dx, dz, dt, sprint, hold, drop, parts, surfaces) {
  const nx = w.nx, nz = w.nz, drive = nx*dx + nz*dz;
  const face = surfaces.climbs[w.climbFace], p = face.platform;
  const feet = w.groundY + w.y, remaining = w.gripY - feet - WALL_REACH;
  // Load the new foothold before extending the leg. Ease off just as
  // the free palm takes weight, keeping progress continuous at each handoff.
  const stroke = wallStroke(feet, w.gripY);
  const speed = p.rungs ? (sprint ? 1.95 : 1.52) :
    (sprint ? 2.02 : 1.42) * (1 - .31*Math.cos(2*Math.PI*(stroke-.05))) *
      (1 - .54*smooth(-.35,.42,stroke));
  if (drop || drive < -.25 || (!hold && drive < .1 && w.actionTime > .18) ||
      (remaining <= dt*speed && !clearAscent(w, face, nx, nz, w.attachX, w.attachZ, w.climbDepth, feet, parts, surfaces))) {
    w.climbFace = -1; w.wallBlend = w.wallShift = 0;
    launch(w, surfaces, -nx*2.3, -nz*2.3, drive < -.25 ? 2.6 : -.65);
    return;
  }
  w.actionTime += dt;
  const blend = Math.min(1, w.actionTime/.14);
  w.wallBlend = blend;
  w.yaw += clamp(angle(Math.atan2(nx,nz)-w.yaw), -dt*12, dt*12);
  w.lookYaw *= Math.exp(-14*dt);
  const lift = Math.min(remaining, dt*speed*(.65+.35*blend));
  w.y += lift; w.phase += lift/1.46;
  w.verticalVelocity = lift/dt;
  const align = w.wallShift ? traverse(w,feet+lift) :
    smooth(0, Math.min(.55, w.gripY-w.attachY-WALL_REACH), feet+lift-w.attachY);
  const gather = lift === remaining ? 1 : blend;
  w.x = w.gripX + (w.attachX-nx*GRIP_DISTANCE-w.gripX)*(nx ? gather : align);
  w.z = w.gripZ + (w.attachZ-nz*GRIP_DISTANCE-w.gripZ)*(nz ? gather : align);
  if (lift < remaining) return;

  // Hand off at the same lip and absolute foot height. The regular
  // two-handed pull-up now owns root travel, support and the exit stride.
  const depth = w.climbDepth;
  w.climbFace = -1; w.action = w.wallBlend = w.wallShift = 0;
  commitAscent(w, CLIMB_ONTO, nx, nz, GRIP_DISTANCE+depth, GRIP_DISTANCE,
    w.attachX+nx*CLIMB_GRIP_INSET, w.attachZ+nz*CLIMB_GRIP_INSET, drive, surfaces);
  w.vaultTop = w.vaultEndY = w.gripY;
  w.vaultStartY = w.groundY = w.gripY-GRIP_HEIGHT;
  w.vaultEntryHeight = w.y = GRIP_HEIGHT-WALL_REACH;
  w.vaultEntryVerticalSpeed = 1; w.verticalVelocity = 0;
  w.movingClimb = 1; w.climbDepth = Math.min(.64, depth*1.4);
  w.vaultJumpTime = JUMP_LOAD+.1; w.vaultPhaseRate = 1;
  if (!p.rungs) w.vaultStyle = WALL_PULL;
  w.vaultTime = .10*VAULT_END;
}
