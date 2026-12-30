import { planWallTurn, turnFrame, turnLift, TURN_END, WALL_PEAK, WALL_OFFSET } from './wallTurn.js';
import { LEDGE_JUMP, GRIP_DISTANCE, GRIP_HEIGHT, beginLedgeJump, advanceLedgeJump } from './ledgeJump.js';
export { LEDGE_JUMP } from './ledgeJump.js';
import { RADIUS, STANDING_HEIGHT, allowedTravel, insidePart } from './course.js';
import { faceAt, faceCount, groundAt, isBeam, sweepGround } from './ground.js';
import { JUMP_END, JUMP_LAND, JUMP_LOAD } from './jump.js';
import { CLIMB_GRIP_INSET, CLIMB_ONTO, GRIP_MARGIN, MAX_CLIMB_RISE, WALL_REACH_DISTANCE, VAULT_END, advanceClimb, canGatherCorner, checkLedge, clearAscent, gripShift, reachesFace } from './vault.js';

// Distances are in metres. Directions point into a face, never out of it.
export const SOFT = 1,
  DEEP = 2,
  ROLL = 3,
  SHOULDER = 4,
  HARD = 5,
  PRECISION = 6,
  STUMBLE = 7;
export const REACH = 1,
  HANG = 2,
  LOWER = 3,
  WALL = 4,
  UP = 5,
  SWING = 6;
export const GRIP_TIME = 0.19 * VAULT_END;
export { TRAVERSAL_VERSION } from './walkerData.js';
export const WALL_ASCENT = .48;
export const MAX_WALL_RISE = 3.11;
// The last step delivers the root directly to the start of the pull-up.
const ENTRY_LIFT = .15;
export const WALL_REACH = GRIP_HEIGHT - ENTRY_LIFT;
export const WALL_STRIDE = 2.25;
// A plant drives up the wall. Gravity takes over before the end of
// the face. Solve for the crest once at contact, not on every tick.
export { WALL_OFFSET };
const WALL_JUMP_REACH = .82;
export function wallLift(time, version, duration = 1) {
  if (version >= 15) {
    const u = time / duration;
    return 4 * WALL_PEAK * u * (1-u);
  }
  if (version >= 14) return time * (.94 - 1.08 * time);
  return .35 * Math.sin(Math.min(1, time / 1.38) * Math.PI);
}
const SWING_RADIUS = 1.08,
  HALF_TURN = Math.PI / 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export function clearPath(
  w,
  dx,
  dz,
  height,
  parts,
  surfaces
) {
  const x = w.x + dx,
    z = w.z + dz;
  return (
    allowedTravel(w.x, x, w.z, w.groundY + height, true, parts) === x &&
    allowedTravel(w.z, z, x, w.groundY + height, false, parts) === z &&
    sweepGround(w.x, x, w.z, true, w.groundY + 0.21, RADIUS, surfaces) === x &&
    sweepGround(w.z, z, x, false, w.groundY + 0.21, RADIUS, surfaces) === z
  );
}

// A balance walk can start during the landing tail of a captured jump.
export function balancingAfterJump(w) {
  return w.traversalVersion >= 4 && !!w.narrow && !w.impact && w.jumpTime >= JUMP_LAND && w.jumpTime < JUMP_END;
}

export const QUICK_ROLL = .54, ROLL_DRAG = .28;
const LANDING_STEP = .26, SHOULDER_SPEED = 6.45;
const MAX_RUNNING_DROP = 4.5; // metres below takeoff, excluding the jump arc
export function runningRoll(w, dropSquared, speed, runOut) {
  return runOut && speed > 4.1 && dropSquared > SHOULDER_SPEED**2 && dropSquared <= 2*9.81*MAX_RUNNING_DROP &&
    w.vx*Math.sin(w.yaw) + w.vz*Math.cos(w.yaw) > .4*speed;
}

function landingClear(w, speed, step, surfaces, parts) {
  const duration = step ? LANDING_STEP : w.combatMoves ? QUICK_ROLL : .77;
  const x = w.vx * duration, z = w.vz * duration;
  if (!clearPath(w, x, z, STANDING_HEIGHT, parts, surfaces)) return false;
  // A step can follow adjoining treads. A roll needs level ground all
  // the way through the rotation, including between the endpoints.
  const samples = Math.ceil(speed * duration / .16);
  let floor = w.groundY;
  for (let k = 1; k <= samples; k++) {
    const t = k / samples;
    const top = groundAt(w.x + x*t, w.z + z*t, surfaces, true);
    if (step ? Math.abs(top-floor) > .21 : Math.abs(top-w.groundY) >= .15) return false;
    floor = top;
  }
  return true;
}

export function land(w, fall, speed, surfaces, parts,
  rollRequested = false, runOut = false, impactSpeed = fall) {
  // A normal jump already has its own captured compression. Compare actual
  // impact speed to that jump so a missed roof also works after a wall kick.
  let kind = 0;
  const forward = w.vx * Math.sin(w.yaw) + w.vz * Math.cos(w.yaw);
  // The cushioned landing zone absorbs the drop and carries a running
  // arrival into the existing shoulder roll. Misses keep their full impact.
  const pad=surfaces.landingPad;
  if(pad && w.groundY===pad.frontY && w.z<=pad.front && w.z>=pad.back && Math.abs(w.x-pad.x)<=pad.w/2){
    fall=Math.min(fall,6);
    rollRequested=true;
  }
  const hard = fall > 8.15;
  const rollDeck=surfaces.rollDeck;
  const timed=rollDeck && w.z<=rollDeck.front && w.z>=rollDeck.back && w.groundY===rollDeck.frontY;
  const autoRoll = !timed && !w.narrow && runningRoll(w, fall*fall, speed, runOut);
  if (hard && !autoRoll) kind = HARD;
  // Even a level leap needs a two-foot stop on a short target. Only
  // the severity of the drop discounts the upward impulse at takeoff.
  else if (w.narrow && impactSpeed > 1.6) kind = PRECISION;
  else if (fall > 4.5) {
    // A roll commits the body to the whole rotation. When only the first
    // stride fits, keep the runner in control for a fresh jump at the lip.
    const moving = speed > 2 && forward > .4 * speed;
    const canStep = !timed && moving && runOut && (fall <= SHOULDER_SPEED || autoRoll);
    const roll = timed ? w.rollTap>0 : autoRoll || rollRequested || (!w.combatMoves && !canStep);
    if (moving && roll && landingClear(w,speed,false,surfaces,parts))
      kind = w.combatMoves || forward < .9 * speed || fall > SHOULDER_SPEED ? SHOULDER : ROLL;
    else if (canStep && landingClear(w,speed,true,surfaces,parts)) kind = SOFT;
    else kind = hard ? HARD : speed > 2.1 ? STUMBLE : DEEP;
  } else if (fall > 3.1) kind = w.edge > 0.5 && speed > 2.2 ? STUMBLE : SOFT;
  if (!kind) return;
  w.impact = kind;
  w.impactTime = 0;
  w.impactDuration =
    kind === HARD
      ? 1.26
      : kind === DEEP
        ? 0.74
        : kind === SOFT
          ? 0.37
          : kind === STUMBLE
            ? 0.62
            : kind === PRECISION
              ? 0.41
              : w.combatMoves ? QUICK_ROLL : 0.83;
  w.impactSpeed = speed;
  w.rollDirection = w.vx * Math.cos(w.yaw) - w.vz * Math.sin(w.yaw) >= 0 ? 1 : -1;
  if (kind === HARD || kind === DEEP || kind === PRECISION || kind === STUMBLE) {
    const precisionBrake = w.traversalVersion >= 6 ? Math.min(0.19, 0.8 / Math.max(1, speed)) : 0.19;
    const brake = kind === STUMBLE ? 0.56 : kind === PRECISION ? precisionBrake : 0.08;
    w.vx *= brake;
    w.vz *= brake;
    w.speed *= brake;
  }
}

export function floorInfo(w, surfaces, dt) {
  let edge = 0;
  w.narrow = 0;
  if (w.groundY > 0.2 && !w.y)
    for (let i = 0; i < surfaces.length; i++) {
      const p = surfaces[i];
      if (p.orientation || p.kind !== 'landing' || Math.abs(p.frontY - w.groundY) > 0.03) continue;
      const x = p.w / 2 - Math.abs(w.x - p.x),
        z = Math.min(w.z - p.back, p.front - w.z);
      if (x < -0.09 || z < -0.09) continue;
      const span = Math.min(p.w, p.front - p.back);
      if (span < 0.69 && (w.traversalVersion < 6 || w.jumpTime >= JUMP_LOAD)) {
        w.narrow = i + 1;
        // Long beams steer before the sweep. Keep the old foot adjustment
        // for short precision blocks and older recordings.
        if (w.traversalVersion < 9 || !isBeam(p)) {
          if (p.w < 0.69 && Math.abs(w.vx) < 0.18) w.x += clamp(p.x - w.x, -dt * 0.5, dt * 0.5);
          if (p.front - p.back < 0.69 && Math.abs(w.vz) < 0.18)
            w.z += clamp((p.front + p.back) / 2 - w.z, -dt * 0.5, dt * 0.5);
        }
      }
      if (Math.min(x, z) < 0.36 && span > 1) {
        const ax = x < z ? Math.sign(w.x - p.x) : 0,
          az = x < z ? 0 : Math.sign(w.z - (p.front + p.back) / 2);
        if (groundAt(w.x + 0.4 * ax, w.z + 0.4 * az, surfaces) < w.groundY - 0.3) edge = clamp(1 - Math.min(x, z) / 0.36);
      }
    }
  const recover = w.traversalVersion >= 8 ? 3.25 : 5;
  w.balance += clamp((w.narrow ? 1 : 0) - w.balance, -dt * recover, dt * 5);
  w.edge += clamp(edge - w.edge, -dt * 7, dt * 7);
}

function orient(w, yaw, amount) {
  const diff = yaw - w.yaw;
  w.yaw += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -amount, amount);
}

function speed(w, x, z) {
  w.vx = x;
  w.vz = z;
  w.speed = Math.hypot(x, z);
}

export function launch(w, surfaces, vx, vz, vy) {
  const feet = w.groundY + w.y;
  w.wallRise = 0;
  w.action = w.jumpBuffer = w.edgeGrace = 0;
  w.gripLock = 0.24;
  w.vaultTime = VAULT_END;
  w.vaultGapCatch = w.vaultJumpTime = 0;
  w.jumpOriginY = feet;
  w.groundY = groundAt(w.x, w.z, surfaces, true, 0, feet + 0.02);
  w.y = Math.max(0.001, feet - w.groundY);
  w.verticalVelocity = vy;
  w.jumpTime = vy > 0 ? JUMP_LOAD + 0.035 : JUMP_LAND - 0.14;
  w.leap = vy > 0 ? 1 : 0;
  speed(w, vx, vz);
  w.flightPhaseRate = w.speed / 2.52;
}

function clearLedge(
  x,
  z,
  top,
  parts,
  surfaces,
  except
) {
  const target = faceAt(surfaces,except);
  for (const p of parts) {
    if (p === target.platform) continue;
    if (
      p.y < top + 1.96 &&
      p.y + p.h > top - 1.58 &&
      insidePart(p,x,z,RADIUS)
    )
      return false;
  }
  for (let i = 0; i < surfaces.length; i++) {
    const p = surfaces[i];
    if (
      p !== target &&
      Math.max(p.frontY, p.backY) > top - 1.54 &&
      Math.abs(x - p.x) < p.w / 2 + RADIUS &&
      z > p.back - RADIUS &&
      z < p.front + RADIUS
    )
      return false;
  }
  return true;
}

function gripPath(w, x, z, nx, nz, top) {
  w.movingClimb = 0;
  w.nx = nx;
  w.nz = nz;
  w.vaultHandX = x + nx * CLIMB_GRIP_INSET;
  w.vaultHandZ = z + nz * CLIMB_GRIP_INSET;
  w.vaultEndX = x + nx * 0.94;
  w.vaultEndZ = z + nz * 0.94;
  w.vaultStartX = x - nx * GRIP_DISTANCE;
  w.vaultStartZ = z - nz * GRIP_DISTANCE;
  w.vaultTop = w.vaultEndY = top;
  w.vaultStartY = top - GRIP_HEIGHT;
  w.vaultCrossDistance = GRIP_DISTANCE;
  w.climbDepth = 0.64;
  w.vaultOnto = CLIMB_ONTO;
  w.vaultEntrySpeed = w.vaultExitSpeed = w.vaultEntryVerticalSpeed = w.vaultEntryHeight = w.vaultHandPitch = 0;
  w.vaultPhaseRate = 0.95;
}

// Both a practice spawn and an airborne transfer use the same two
// planted hands, shimmy coordinates and pull-up clock as a normal catch.
export function hangAt(w, face, x, z, nx, nz, top) {
  gripPath(w, x, z, nx, nz, top);
  w.x = w.vaultStartX; w.z = w.vaultStartZ;
  w.groundY = w.vaultStartY; w.y = .19;
  w.face = face; w.jumpFace = -1;
  w.action = HANG; w.actionTime = 0;
  w.vaultTime = GRIP_TIME; w.jumpTime = JUMP_END;
  w.hangBlend = 1;
  w.hangPhase = w.hangLift = w.shimmy = w.cornerDir = w.corner = w.holdGrip = 0;
  w.vaultFromWall = w.vaultGapCatch = w.vaultJumpTime = w.wallRise = w.verticalVelocity = w.jumpBuffer = 0;
  w.weight = w.jog = w.run = 0;
  speed(w,0,0);
}

export function keepGrip(w, surfaces, lower) {
  // Shooter mantles finish even when the player lets go during the catch.
  if (!w.adventureMoves) return;
  for (let i = 0; i < faceCount(surfaces); i++) {
    const p = faceAt(surfaces,i);
    if (
      p.runWall || p.orientation || p.kind !== 'landing' ||
      Math.abs(p.frontY - w.vaultTop) > 0.001 ||
      Math.abs(w.vaultHandX - p.x) > p.w / 2 ||
      w.vaultHandZ < p.back ||
      w.vaultHandZ > p.front
    )
      continue;
    const nx = Math.sign(w.vaultEndX - w.vaultHandX);
    const nz = Math.sign(w.vaultEndZ - w.vaultHandZ);
    if (w.traversalVersion >= 16) {
      // Use the actual lip, even after a diagonal jump or a corner assist.
      const x = w.vaultHandX - nx * CLIMB_GRIP_INSET;
      const z = w.vaultHandZ - nz * CLIMB_GRIP_INSET;
      if (groundAt(x - nx * GRIP_DISTANCE, z - nz * GRIP_DISTANCE, surfaces) > p.frontY - 1.54) continue;
      // A high wall transfer can arrive well above the hanging pose.
      // Let the hips settle under the grip without a single-frame drop.
      w.hangLift = Math.max(0, w.groundY + w.y - (p.frontY - GRIP_HEIGHT + .19));
      gripPath(w, x, z, nx, nz, p.frontY);
      w.vaultFromWall = w.vaultGapCatch = w.vaultJumpTime = w.climbJumpQueued = 0;
      w.vaultTime = GRIP_TIME;
      w.hangPhase = 0;
      speed(w, 0, 0);
    }
    w.face = i;
    w.nx = nx;
    w.nz = nz;
    w.jumpBuffer = 0;
    w.holdGrip = Number(lower);
    w.action = w.traversalVersion >= 16 ? HANG : REACH;
    w.actionTime = w.cornerDir = w.corner = w.shimmy = 0;
    return;
  }
}

function lowerToLip(w, surfaces, parts) {
  for (let i = 0; i < faceCount(surfaces); i++) {
    const p = faceAt(surfaces,i),
      top = p.frontY;
    if (p.runWall || p.orientation || p.kind !== 'landing' || Math.abs(top - w.groundY) > 0.02 || top < 1.62 || Math.min(p.w, p.front - p.back) < 1.23)
      continue;
    const side = p.w / 2 - Math.abs(w.x - p.x),
      end = Math.min(p.front - w.z, w.z - p.back);
    if (Math.min(side, end) < -0.1 || Math.min(side, end) > (p.lowerReach ?? .95) || Math.max(side, end) < 0.42) continue;
    const nx = side < end ? Math.sign(p.x - w.x) : 0,
      nz = side < end ? 0 : Math.sign((p.front + p.back) / 2 - w.z);
    const x = w.x - nx * Math.min(side, end),
      z = w.z - nz * Math.min(side, end);
    if (p.platform && !clearLedge(x, z, top, parts, surfaces, i)) continue;
    if (!clearLedge(x - 0.4 * nx, z - 0.4 * nz, top, parts, surfaces, i)) continue;
    gripPath(w, x, z, nx, nz, top);
    w.attachX = w.x;
    w.attachZ = w.z;
    w.vaultExitSpeed = 0;
    w.vaultGapCatch = w.vaultJumpTime = 0;
    w.jumpBuffer = 0;
    w.action = LOWER;
    w.hangLift = 0;
    w.holdGrip = 1;
    w.face = i;
    w.actionTime = w.cornerDir = w.corner = w.shimmy = 0;
    w.vaultTime = VAULT_END;
    speed(w, 0, 0);
    return true;
  }
  return false;
}

function onLedge(
  w,
  side,
  toward,
  jump,
  jumpHeld,
  drop,
  dt,
  parts,
  surfaces
) {
  const p = faceAt(surfaces,w.face);
  w.actionTime += dt;
  // Lowering is deliberate. Wait for a fresh push before climbing back up.
  if (toward < 0.25 && w.action !== LOWER) w.holdGrip = 0;
  if (w.action === REACH || w.action === LOWER) {
    if (jump) w.jumpBuffer = 0.17;
    if (w.action === LOWER) {
      const turn = clamp(w.actionTime / 0.42);
      orient(w, Math.atan2(w.nx, w.nz), dt * 8);
      if (turn < 1) {
        const ease = turn * turn * (3 - 2 * turn);
        w.x = w.attachX + (w.vaultEndX - w.attachX) * ease;
        w.z = w.attachZ + (w.vaultEndZ - w.attachZ) * ease;
        w.phase += dt;
        w.weight = Math.sin(turn * Math.PI) * 0.6;
        return;
      }
      advanceClimb(w, dt, -1);
      if (w.vaultTime > GRIP_TIME) return;
    } else {
      advanceClimb(w, dt);
      if (w.vaultTime < GRIP_TIME) return;
    }
    w.actionTime = 0;
    jump = w.jumpBuffer > 0;
    w.jumpBuffer = 0;
    w.jumpTime = JUMP_END;
  }
  // Continue on the same climb clock at hand contact, or resume from a hang.
  const room = w.nx ? Math.min(w.vaultHandZ - p.back, p.front - w.vaultHandZ) : p.w / 2 - Math.abs(w.vaultHandX - p.x);
  const margin = w.traversalVersion >= 9 ? GRIP_MARGIN - .001 : .37;
  // Forward can finish an uninterrupted vertical wall climb. Once
  // hanging, holding forward is safe, including after lowering with F.
  const forward = w.wallRise && (w.forwardMantle || w.combatMoves)
    ? toward >= .1 && toward >= .5 * Math.hypot(toward, side) : toward > .55;
  const push = forward && !w.holdGrip && (w.traversalVersion < 16 || w.action === REACH);
  if (w.traversalVersion >= 19 && w.action === HANG) {
    // Directional jumps use a fresh press. A missing or obstructed lip
    // leaves the hands attached, even if the player keeps holding jump.
    if (jump && !drop && !w.cornerDir && (Math.abs(side) > .5 || toward < -.5)) {
      const direction = -toward > Math.abs(side) ? 0 : Math.sign(side);
      if (beginLedgeJump(w, direction, parts, surfaces)) return;
      jump = false;
    }
  } else if (w.traversalVersion >= 16 && w.action !== LOWER) jump ||= jumpHeld;
  // Continue around a corner or move just far enough along the lip for
  // both hands. A single Jump tap can carry through the short shimmy.
  if (w.traversalVersion >= 9 && w.action === HANG && !drop) {
    if (jump && (w.traversalVersion < 16 || w.cornerDir || room <= margin)) w.jumpBuffer = .88;
    jump ||= w.jumpBuffer > 0;
    if (jump || push) {
      if (w.cornerDir) side = w.cornerDir * (w.corner >= .5 ? 1 : -1);
      else if (room <= margin) {
        const delta = w.nx ? gripShift(w.vaultHandZ, p.back, p.front) :
          gripShift(w.vaultHandX, p.x - p.w / 2, p.x + p.w / 2);
        if (Number.isFinite(delta)) side = (w.nx || -w.nz) * delta / (dt * 1.04);
      }
    }
  }
  if (
    !drop &&
    (jump || push) &&
    !p.gripOnly &&
    !w.cornerDir &&
    room > margin &&
    clearLedge(w.vaultEndX, w.vaultEndZ, p.frontY, parts, surfaces, w.face)
  ) {
    w.action = w.holdGrip = w.vaultGapCatch = w.jumpBuffer = 0;
    if (w.hangLift) {
      w.vaultStartY += w.hangLift;
      w.hangLift = 0;
    }
    w.vaultExitSpeed = w.combatMoves && toward > .55 ? 2.75 : w.wallRise && toward > .55 ? 1.72 : 1.25;
    w.gripLock = 0.35;
    return;
  }
  if (w.action !== HANG) {
    w.action = HANG;
    w.hangPhase = w.hangLift = 0;
    w.vaultTime = GRIP_TIME;
    speed(w, 0, 0);
  }
  // Move along the perimeter. At a corner, keep the hands near the
  // vertex and take the hips around it on a quarter circle.
  let nx = w.nx,
    nz = w.nz;
  let x = w.vaultHandX - nx * CLIMB_GRIP_INSET,
    z = w.vaultHandZ - nz * CLIMB_GRIP_INSET;
  const amount = clamp(side, -1, 1);
  const travel = amount * dt * 1.04;
  const oldCorner = w.corner, oldDir = w.cornerDir;
  const minX = p.x - p.w / 2,
    maxX = p.x + p.w / 2;
  if (w.cornerDir) {
    const a = clamp(w.corner + (travel * w.cornerDir) / 0.8);
    const base = Math.atan2(w.attachX, w.attachZ),
      yaw = base + a * HALF_TURN * w.cornerDir;
    nx = Math.sin(yaw);
    nz = Math.cos(yaw);
    x = w.cornerX;
    z = w.cornerZ;
    if (a === 1 || a === 0) {
      nx = Math.round(nx);
      nz = Math.round(nz);
      w.corner = w.cornerDir = 0;
    } else w.corner = a;
  } else {
    x -= nz * travel;
    z += nx * travel;
    // Only movement along this lip can reach its end. Reconstructing
    // a grip from the body offset can round just outside the face.
    const beyondX = x > maxX || x < minX, beyondZ = z > p.front || z < p.back;
    const crossed = w.traversalVersion >= 19 ? (nz ? beyondX : beyondZ) : beyondX || beyondZ;
    if (crossed) {
      x = clamp(x, minX, maxX);
      z = clamp(z, p.back, p.front);
      if (travel) {
        w.cornerX = x;
        w.cornerZ = z;
        w.corner = 0;
        w.attachX = nx;
        w.attachZ = nz;
        w.cornerDir = Math.sign(travel);
      }
    }
  }
  const cx = x - GRIP_DISTANCE * nx,
    cz = z - GRIP_DISTANCE * nz;
  const clear = clearLedge(cx, cz, p.frontY, parts, surfaces, w.face);
  if (clear) {
    w.x = cx;
    w.z = cz;
    gripPath(w, x, z, nx, nz, p.frontY);
    w.hangPhase += Math.abs(travel) * 1.55;
    orient(w, Math.atan2(nx, nz), dt * 8);
  } else if (w.traversalVersion >= 16) {
    // A blocked corner must not advance its rotation behind the player.
    w.corner = oldCorner;
    w.cornerDir = oldDir;
    nx = w.nx;
    nz = w.nz;
  }
  w.shimmy += ((clear ? amount : 0) - w.shimmy) * (1 - Math.exp(-16 * dt));
  w.hangLift = Math.max(0, w.hangLift - dt * Math.min(2.15, .18 + 11 * w.hangLift));
  w.groundY = p.frontY - GRIP_HEIGHT + w.hangLift;
  w.y = 0.19 + 0.014 * Math.sin(w.hangPhase * 2 * Math.PI) + 0.005 * Math.sin(w.actionTime * 4);
  w.weight = w.run = w.jog = w.vaultGapCatch = 0;
  if (drop) {
    w.cornerDir = 0;
    launch(w, surfaces, -nx * 0.46, -nz * 0.46, -0.55);
  }
}

// Separate the launch from the contact update so an input just after
// losing the face uses exactly the same impulse, without snapping back.
function kickOff(w, surfaces, tangential, lift) {
  const dynamic = w.traversalVersion >= 14, arc = w.traversalVersion >= 15;
  const away = dynamic ? 4 + (w.kickAim > 0 ? .62 : .36) * w.kickAim : 3.85;
  // A planted push gives a jog enough drive to cross. Kicking at the
  // crest takes less upward impulse than a low, late step.
  // As the stance runs out, carry a little less speed down the lane.
  // This keeps a late tap from flying past the receiving face.
  const late = clamp((w.actionTime - .4) / .42);
  const carry = arc ? clamp(tangential, 4.42, 4.78) - .36*late - .22*Math.max(0, w.kickAim)
    : tangential * (dynamic ? .955 - .042 * Math.max(0, w.kickAim) : .93);
  const rise = faceAt(surfaces,w.face)?.kickRise ??
    (arc ? 3.24 - 1.71*clamp(lift,0,WALL_PEAK) - .29*w.kickAim : dynamic ? 3.25 : 3.46);
  w.wallGrace = 0;
  w.wallId = w.face;
  w.wallKick = .8;
  launch(w, surfaces, -w.nz*w.moveSign*carry - w.nx*away, w.nx*w.moveSign*carry - w.nz*away, rise);
}

function wallStep(
  w,
  dt,
  jump,
  continueRun,
  parts,
  surfaces,
  awayInput = 0
) {
  const p = faceAt(surfaces,w.face),
    nx = w.nx,
    nz = w.nz;
  w.actionTime += dt;
  const up = w.action === UP,
    t = w.actionTime;
  const alongX = nx !== 0;
  const tx = -nz * w.moveSign,
    tz = nx * w.moveSign;
  const dynamic = !up && w.traversalVersion >= 14;
  if (dynamic) w.wallSpeed = Math.max(2.2, w.wallSpeed - .4 * dt);
  const tangential = up ? 0 : w.wallSpeed;
  const runningKick = !up && w.traversalVersion >= 7;
  const crossing = runningKick && w.wallId >= 0;
  const runout = crossing && p.runoutHeight != null && w.attachY >= p.runoutHeight;
  if (jump) {
    w.jumpBuffer = crossing ? (w.traversalVersion >= 15 ? .265 : .19) : .12;
    if (w.wallTurn && w.turnTravel>=0 && w.turnTravel<TURN_END)
      w.jumpBuffer=Math.max(w.jumpBuffer,w.turnOn-t+.09);
    w.kickAim = clamp(awayInput, -1, 1);
  }
  // With a roof directly ahead, a forward jump reinforces the grab.
  // A directional kick still leaves the wall, even next to a roof.
  if (runout && Math.abs(w.kickAim)<.35) {
    // A forward tap queued during the last crossing belongs to the
    // balcony approach. Keep an explicitly aimed kick available.
    w.jumpBuffer = 0;
  } else if (!p.kickRise && w.traversalVersion >= 15 && crossing && !w.wallTurn && jump && Math.abs(awayInput)<.35 && continueRun) {
    const end = alongX ? (tz<0 ? p.back : p.front) : p.x + tx*p.w*.5;
    const x = alongX ? w.x : end + tx*.45;
    const z = alongX ? end + tz*.45 : w.z;
    const rise = groundAt(x,z,surfaces)-w.attachY;
    if (rise>.22 && rise<1.82) w.jumpBuffer = 0;
  }
  // A stronger sideways push needs another couple of frames of foot
  // support. The buffered key still produces just one launch.
  const plant = crossing ? (w.traversalVersion >= 15 ? .20 + .035*Math.max(0,w.kickAim) : .16) : .06;
  const kick = w.jumpBuffer > 0 && t > plant;
  if (kick && (up || w.traversalVersion < 8)) {
    if (w.wallRise) w.wallBlend = 0;
    w.wallKick = runningKick ? .8 : .38;
    w.wallId = w.face;
    const away = up ? 3.7 : runningKick ? 3.85 : 3.05;
    const carry = tangential * (runningKick ? .93 : .79);
    launch(w, surfaces, tx * carry - nx * away, tz * carry - nz * away, 3.46);
    return;
  }
  if (up) {
    const rise = p.frontY - w.attachY;
    const climb = w.wallRise ? rise - WALL_REACH : Math.min(1.46, rise - 1.6);
    const u = Math.min(1, t / WALL_ASCENT);
    if (w.wallRise) {
      // Carry the approach through toe-off and settle at handhold distance.
      const remain = 1 - clamp(t / .20);
      const distance = GRIP_DISTANCE + (w.wallApproach - GRIP_DISTANCE) * remain * remain;
      if (alongX) w.x = p.x - nx * (p.w / 2 + distance);
      else w.z = (nz < 0 ? p.front : p.back) - nz * distance;
      if (w.wallShift) {
        const t = clamp(u / .66);
        const offset = w.wallShift * t * t * (3 - 2 * t);
        if (alongX) w.z = w.attachZ + offset;
        else w.x = w.attachX + offset;
      }
      w.y = w.attachY + climb * u * (1.54 - .54 * u) - w.groundY;
      w.verticalVelocity = climb * (1.54 - 1.08 * u) / WALL_ASCENT;
      w.weight = Math.max(0, w.weight - dt / .18);
    } else {
      w.y = w.attachY + climb * (u * (1.68 - 0.68 * u)) - w.groundY;
      w.verticalVelocity = (climb * (1.68 - 1.36 * u)) / WALL_ASCENT;
    }
    w.phase += 2.1 * dt;
    orient(w, Math.atan2(nx, nz), dt * 10);
    if (u === 1) {
      const ex = alongX ? p.x - (nx * p.w) / 2 : w.x,
        ez = alongX ? w.z : nz < 0 ? p.front : p.back;
      if (rise > MAX_WALL_RISE || !clearLedge(ex + nx * 0.94, ez + nz * 0.94, p.frontY, parts, surfaces, w.face)) {
        launch(w, surfaces, -nx * 0.64, -nz * 0.64, 0.36);
        return;
      }
      gripPath(w, ex, ez, nx, nz, p.frontY);
      w.vaultTime = (w.wallRise ? .15 : .07) * VAULT_END;
      w.vaultEntryHeight = w.wallRise ? ENTRY_LIFT : .07;
      w.vaultJumpTime = JUMP_LOAD + 0.1;
      w.vaultGapCatch = 1;
      w.groundY = w.vaultStartY;
      w.y = w.wallRise ? ENTRY_LIFT : .1;
      w.verticalVelocity = 0;
      w.holdGrip = 0;
      w.action = REACH;
      w.actionTime = 0;
    }
    return;
  }
  const lift = w.wallTurn ? turnLift(w,t) : wallLift(t, w.traversalVersion, w.wallArc);
  const nextFeet = w.attachY + lift;
  if (w.wallTurn && turnFrame(w, tangential*dt)) {
    const flying=w.turnTravel<TURN_END;
    const across=flying ? Math.SQRT1_2 : 1;
    const along=flying ? Math.SQRT1_2 : 0;
    const vx=(-w.turnNX*across-w.turnNZ*w.moveSign*along)*w.turnSpeed;
    const vz=(-w.turnNZ*across+w.turnNX*w.moveSign*along)*w.turnSpeed;
    advanceWallRun(w,dt,vx,vz,nextFeet,surfaces);
    // A buffered press can use the second plant, never an air kick.
    if (kick && !flying) kickOff(w,surfaces,w.turnSpeed,lift);
    else if (!continueRun) {
      w.wallId=w.face;
      if (!flying && awayInput>=.5) w.wallGrace=.145;
      launch(w,surfaces,vx,vz,w.verticalVelocity);
    }
    return;
  }
  // Absorb the last part of a lateral landing as the reaching arm folds
  // and the shoe plants. Snapping straight to stance clips the forearm.
  const gap = alongX ? Math.abs(p.x - w.x) - p.w / 2 : nz < 0 ? w.z - p.front : p.back - w.z;
  let inward = crossing ? Math.max(0, gap - WALL_OFFSET - .22 * (1 - w.wallBlend)) : 0;
  if (!crossing && w.traversalVersion >= 18) {
    // Ease into the first plant over the same interval as the pose blend.
    // Preserve the jump's lateral position on the frame before contact.
    const u = clamp(t * 7);
    const target = WALL_OFFSET + (w.wallApproach - WALL_OFFSET) * (1 - u) ** 2 * (1 + 2 * u);
    inward = gap - target;
  }
  const x = w.x + tx * tangential * dt + nx * inward,
    z = w.z + tz * tangential * dt + nz * inward;
  // Use the gap catch's reach and clearance tests for a ledge ahead.
  if (dynamic && continueRun && !kick && (t > .12 || w.traversalVersion >= 15) && w.y > .2 &&
      checkLedge(w, tx, tz, parts, surfaces, true, false, true, true) === CLIMB_ONTO) {
    // Use the height already earned on the wall. Starting a deep gap
    // hang here made a near-level transfer drop a full half metre.
    const feet = w.groundY + w.y;
    w.vaultStartY = Math.max(w.vaultStartY, Math.min(w.vaultTop-1.03,feet-.145));
    w.vaultEntryHeight = feet-w.vaultStartY;
    w.vaultFromWall = w.vaultGapCatch = 1;
    w.vaultExitSpeed = Math.min(2.8,tangential*.64);
    w.vaultEntrySpeed = tangential;
    w.vaultJumpTime = JUMP_LAND - .04;
    w.vaultEntryVerticalSpeed = w.verticalVelocity;
    w.wallId = w.face;
    w.action = w.wallBlend = w.wallKick = w.jumpBuffer = w.verticalVelocity = 0;
    advanceClimb(w, dt);
    return;
  }
  const leaves = alongX ? z < p.back || z > p.front : Math.abs(x - p.x) > p.w / 2;
  const step = sweepGround(alongX ? w.z : w.x, alongX ? z : x, alongX ? w.x : w.z, !alongX, nextFeet, RADIUS, surfaces);
  const blocked =
    Math.abs(step - (alongX ? z : x)) > 0.00001 ||
    allowedTravel(alongX ? w.z : w.x, alongX ? z : x, alongX ? w.x : w.z, nextFeet + STANDING_HEIGHT, !alongX, parts, p.runWall ? nextFeet : -Infinity) !==
      (alongX ? z : x);
  if (kick && !blocked) {
    // Finish the support step on the launch tick. Losing this distance
    // caused a momentary stop each time the player changed walls.
    w.x = x;
    w.z = z;
    w.y = nextFeet - w.groundY;
    w.phase += dt * tangential / WALL_STRIDE;
    kickOff(w, surfaces, tangential, lift);
    return;
  }
  // A long wall can support a short descent below the approach.
  const limit = w.traversalVersion >= 15 ? w.wallArc + .12 :
    dynamic ? 1.13 + .18 * clamp((tangential - 3) / 1.3) : 1.13;
  if (!continueRun || leaves || t >= limit || blocked) {
    w.wallId = w.face;
    if (w.traversalVersion >= 15 && !blocked && ((leaves && !runout) || awayInput >= .5)) w.wallGrace = .145;
    launch(w, surfaces, tx * tangential, tz * tangential, blocked ? -0.15 : dynamic ? w.verticalVelocity : 0.65);
    return;
  }
  w.x = x;
  w.z = z;
  advanceWallRun(w,dt,tx*tangential,tz*tangential,nextFeet,surfaces);
}

function advanceWallRun(w, dt, vx, vz, nextFeet, surfaces) {
  const t=w.actionTime;
  const base = groundAt(w.x, w.z, surfaces, true, 0, nextFeet);
  w.groundY = base;
  w.y = Math.max(0.001, nextFeet - base);
  if (w.wallTurn) w.verticalVelocity=turnLift(w,t,true);
  else if (w.traversalVersion >= 15) w.verticalVelocity = 4*WALL_PEAK*(1-2*t/w.wallArc)/w.wallArc;
  else if (w.traversalVersion >= 14) w.verticalVelocity = .94 - 2.16 * t;
  speed(w, vx, vz);
  w.phase += (dt * w.wallSpeed) / WALL_STRIDE;
  w.weight = w.run = 1;
  w.jog = 0;
  w.leftStep = w.rightStep = w.backStep = w.shownLeft = w.shownRight = w.shownBack = w.shownLead = 0;
  const facing = w.wallTurn ? Math.atan2(-w.nz*w.moveSign,w.nx*w.moveSign) : Math.atan2(vx,vz);
  orient(w,facing,dt*7);
}

// A timing cue only. Release still requires a fresh jump press.
export function onUpswing(w) {
  return w.action === SWING && w.swingRate * (SWING_RADIUS + w.ropeLength) > 2 * SWING_RADIUS &&
    w.swingAngle > .16 && w.swingAngle < .76;
}

function swingStep(w, dt, drive, jump, drop, surfaces) {
  w.actionTime += dt;
  orient(w, w.moveSign < 0 ? Math.PI : 0, dt * 9);
  const arm = SWING_RADIUS + w.ropeLength;
  const gravity = 9.81 / arm;
  const line=w.zipSpeed && surfaces.zipLine;
  if(line){
    // Resolve gravity along the incline. Horizontal speed drives the
    // carriage, while the body swings freely underneath its moving axle.
    const a=9.81*line.slope/(1+line.slope**2);
    w.zipSpeed+=dt*(a-.021*w.zipSpeed*w.zipSpeed);
    w.poleZ=Math.max(line.endZ,w.poleZ-w.zipSpeed*dt);
    w.poleY=line.startY+(w.poleZ-line.startZ)*line.slope;
    w.swingRate-=dt*(gravity*Math.sin(w.swingAngle)+2.4*w.swingRate+a*Math.cos(w.swingAngle)/arm);
  }else if (w.traversalVersion < 3) {
    // Pre-v3 input recordings relied on an assisted first swing.
    w.swingRate += dt * (-gravity * Math.sin(w.swingAngle) + (w.swingAngle < 0.1 ? 1.1 : 0));
  } else {
    // Push with the arc to add energy, or against it to brake. Taper the
    // pump near the top of a full swing so the bar never becomes a loop.
    const intent = Math.abs(drive) < 0.08 ? 0 : clamp(drive, -1, 1);
    w.swingPump += (intent - w.swingPump) * (1 - Math.exp(-16 * dt));
    const potential = gravity * (1 - Math.cos(w.swingAngle));
    const energy = (potential + 0.5 * w.swingRate ** 2) * (arm / SWING_RADIUS);
    const pump = 4 * w.swingPump * (w.swingPump * w.swingRate < 0 ? 1 : clamp((5.8 - energy) / 2.6));
    const drag = 0.36 + (1 - Math.abs(intent)) * (1.1 + 1.2 * clamp(1 - energy));
    w.swingRate += dt * (pump * (SWING_RADIUS / arm) - gravity * Math.sin(w.swingAngle) - drag * w.swingRate);
    if (!intent && energy < 0.0005 && Math.abs(w.swingPump) < 0.01)
      w.swingAngle = w.swingRate = w.swingPump = 0;
  }
  w.swingAngle += w.swingRate * dt;
  // The hands travel with the suspended grip. The body hangs another
  // SWING_RADIUS below it, so the launch tangent uses the full radius.
  if (w.ropeLength) {
    w.poleZ = w.pivotZ + w.moveSign * w.ropeLength * Math.sin(w.swingAngle);
    w.poleY = w.pivotY - w.ropeLength * Math.cos(w.swingAngle);
  }
  const u = clamp(w.actionTime / 0.14),
    mix = u * u * (3 - 2 * u);
  w.x = w.poleX;
  // Carry the incoming tangent through the catch, then let the arc take over.
  const carry = w.actionTime * (1 - u) ** 2;
  w.z = w.attachZ + (w.poleZ + w.moveSign * SWING_RADIUS * Math.sin(w.swingAngle) - w.attachZ) * mix + w.catchVZ * carry;
  const feet = w.attachY + (w.poleY - 0.86 - SWING_RADIUS * Math.cos(w.swingAngle) - w.attachY) * mix + w.catchVY * carry;
  w.groundY = groundAt(w.x, w.z, surfaces, true, 0, feet);
  w.y = Math.max(0.001, feet - w.groundY);
  w.verticalVelocity = arm * Math.sin(w.swingAngle) * w.swingRate;
  speed(w, 0, w.moveSign * arm * Math.cos(w.swingAngle) * w.swingRate);
  if(line){
    w.verticalVelocity-=line.slope*w.zipSpeed;
    speed(w,0,w.vz-w.zipSpeed);
    if(!jump && !drop && w.poleZ>line.endZ)return;
    w.zipSpeed=0;
    launch(w,surfaces,0,w.vz,drop?-.5:jump?3.25:1.65);
    w.barFlight=Number(!drop);
    w.gripLock=.55;
    return;
  }
  if (drop) {
    launch(w, surfaces, 0, w.vz * 0.35, -0.3);
  } else if (w.traversalVersion < 3) {
    if (jump) w.jumpBuffer = 0.25;
    if (!(w.jumpBuffer > 0 && w.swingAngle > 0.01) && w.swingAngle <= 0.9 && w.actionTime <= 1.2) return;
    launch(w, surfaces, 0, w.moveSign * clamp(Math.abs(w.vz) + 1.28, 3.85, 5.35), clamp(w.verticalVelocity + 1.08, 2.42, 3.6));
  } else {
    if (!jump) return;
    // Release on this tick. A pull adds lift in proportion to momentum,
    // preserving the direction of travel even on the return swing.
    const lift = w.traversalVersion >= 6 ? clamp(1 + w.verticalVelocity) : 1;
    const rate = w.swingRate * (arm / SWING_RADIUS);
    const pull = clamp(rate / 1.55, -1, 1) * lift;
    // A strong upswing can project the runner at sprint speed. Pumping
    // against the arc or releasing at the dead point gives no extra throw.
    const driveOff = w.traversalVersion >= 6 ? clamp(w.verticalVelocity / 0.48) * clamp(Math.abs(rate) - 1) : 0;
    const push = pull * (1.1 + 0.65 * Math.abs(Math.sin(w.swingAngle)) + driveOff * 1.23);
    const liftOff = 1.65 + driveOff * .58 * clamp(1 - Math.abs(w.swingAngle) / .5);
    launch(w, surfaces, 0, w.vz + w.moveSign * push, w.verticalVelocity + liftOff * Math.abs(pull));
    w.barFlight = Number(w.traversalVersion >= 6);
  }
  w.gripLock = 0.55;
}

export function approachingWallInJump(w) {
  return w.traversalVersion >= 18 && w.jumpTime > 0 && w.jumpTime < JUMP_LAND &&
    w.wallId < 0 && !w.wallKick && !w.barFlight && !w.slideJump && !w.gripLock;
}

export function stepTraversal(
  w,
  ix,
  iz,
  dt,
  yaw,
  jump,
  crouch,
  lower,
  parts,
  surfaces,
  jumpHeld
) {
  if (!w.action && w.vaultTime === VAULT_END) w.vaultFromWall = w.wallRise = 0;
  w.hangBlend = clamp(w.hangBlend + dt * (w.action === HANG || w.action === LEDGE_JUMP ? 5.5 : -6));
  if (w.wallGrace) {
    w.wallGrace = w.action || crouch || !w.y || w.vaultTime < VAULT_END ? 0 : Math.max(0,w.wallGrace-dt);
    if (jump && w.wallGrace) {
      w.kickAim = clamp(-ix*w.nx-iz*w.nz,-1,1);
      kickOff(w,surfaces,w.wallSpeed,w.groundY+w.y-w.attachY);
      return true;
    }
  }
  w.gripLock = Math.max(0, w.gripLock - dt);
  w.wallKick = Math.max(0, w.wallKick - dt);
  if (!w.action && !w.wallKick && !w.wallGrace && !w.wallBlend) w.wallTurn=0;
  w.wallBlend += clamp((w.action === WALL || w.action === UP ? 1 : 0) - w.wallBlend, -dt * 7, dt * 7);
  w.swingBlend += clamp((w.action === SWING ? 1 : 0) - w.swingBlend, -dt * 6, dt * 8);
  w.barReach = Math.max(0, w.barReach - dt * 8);
  if (!w.y || w.action) w.barFlight = 0;
  w.touchWeight = Math.max(0, w.touchWeight - dt * 7);
  if (w.action) {
    w.climbReady = w.stepVaultReady = w.vaultReady = w.impact = 0;
    if (w.action === LEDGE_JUMP) {
      const next = faceAt(surfaces,w.jumpFace);
      if (advanceLedgeJump(w, dt, next.frontY)) {
        const nx = w.jumpSide ? w.nx : -w.nx, nz = w.jumpSide ? w.nz : -w.nz;
        hangAt(w, w.jumpFace, w.gripX + nx*GRIP_DISTANCE, w.gripZ + nz*GRIP_DISTANCE, nx, nz, next.frontY);
        if (jumpHeld) onLedge(w, 0, 0, true, true, false, dt, parts, surfaces);
      }
    } else if (w.action === SWING) swingStep(w, dt, ix * Math.sin(yaw) + iz * Math.cos(yaw), jump, crouch, surfaces);
    else if (w.action === WALL || w.action === UP) {
      const along = (iz * w.nx - ix * w.nz) * w.moveSign;
      const away = -(ix * w.nx + iz * w.nz);
      const planting = w.traversalVersion >= 14 && (jump || w.jumpBuffer > 0);
      wallStep(w, dt, jump, !crouch && (planting || (along > .1 && away < .5)), parts, surfaces, away);
    } else {
      const side = iz * Math.sin(yaw) - ix * Math.cos(yaw);
      onLedge(w, side, ix * w.nx + iz * w.nz, jump, jumpHeld, crouch || lower, dt, parts, surfaces);
    }
    return true;
  }
  if (w.vaultTime < VAULT_END || w.crouch || crouch || w.impact || (w.gripLock && !w.barFlight)) return false;
  if (!w.gripLock && lower && !w.y && w.jumpTime === JUMP_END && lowerToLip(w, surfaces, parts)) return true;
  const feet = w.groundY + w.y;
  // Catch a bar on a real jump, even after releasing forward. Running off
  // a roof or deliberately braking away from the bar is not a swing.
  if (w.y > 0 && w.jumpTime < JUMP_LAND && iz * w.vz >= 0)
    for (const p of parts) {
      if (p.kind !== 'pole' || Math.abs(w.x - p.x) > p.w / 2 - 0.42 || Math.abs(w.vz) < 1.5) continue;
      if(p===surfaces.zipLine && (p.speed || p.z!==p.startZ || w.vz>0))continue;
      // During release the old grip is locked out. A different bar is
      // eligible as soon as the hands physically come within reach.
      if (w.gripLock && (p.ropeLength ? p.pivotZ === w.pivotZ && p.pivotY === w.pivotY :
          p.z === w.poleZ && p.y + p.h / 2 === w.poleY)) continue;
      const rise = p.y + p.h / 2 - feet,
        ahead = (p.z - w.z) * Math.sign(w.vz);
      // On a transfer, start reaching in flight. Only aim at a bar in the
      // direction of travel, within an airborne stride. This is pose only.
      const range = w.barFlight ? Math.max(1.9, Math.abs(w.vz) * .82) : 1.9;
      if (w.traversalVersion >= 6 && ahead > 0.25 && ahead < range && rise > 0.95 && rise < 2.24 &&
          (!w.barReach || ahead <= Math.abs(w.reachBarZ - w.z))) {
        w.reachBarY = p.y + p.h / 2;
        w.reachBarZ = p.z;
        w.barReach = clamp((range - ahead) / 1.1);
      }
      if (rise > 2.09 || rise < 1.35 || ahead < 0.25 || ahead > 0.92 || Math.hypot(rise - 0.85, ahead) > 1.33) continue;
      w.action = SWING;
      w.barFlight = w.barReach = w.gripLock = 0;
      w.actionTime = w.jumpBuffer = 0;
      w.moveSign = Math.sign(w.vz);
      w.attachY = feet;
      w.attachZ = w.z;
      w.catchVZ = w.traversalVersion >= 6 ? w.vz : 0;
      w.catchVY = w.traversalVersion >= 6 ? w.verticalVelocity : 0;
      w.poleX = w.x;
      w.poleZ = p.z;
      w.poleY = p.y + p.h / 2;
      w.poleRadius = p.h / 2;
      w.ropeLength = p.ropeLength || 0;
      if (w.ropeLength) {
        // The suspended handle starts at its current angle. Starting
        // at the incoming body angle would teleport both hand targets.
        w.pivotY = p.pivotY;
        w.pivotZ = p.pivotZ;
        w.swingAngle = Math.atan2((p.z-p.pivotZ)*w.moveSign,p.pivotY-w.poleY);
      } else w.swingAngle = -Math.atan2(ahead, rise - 0.86);
      w.swingPump = 0;
      // Preserve approach momentum within the same safe arc on a fast or steep grab.
      const arm = SWING_RADIUS + w.ropeLength;
      const potential = (9.81 / SWING_RADIUS) * (1 - Math.cos(w.swingAngle));
      const approach = w.ropeLength ? Math.abs(w.vz) / arm : Math.abs(w.vz) * .68;
      w.swingRate = w.traversalVersion < 3
        ? clamp(w.speed * 0.68, 2.75, 3.6)
        : Math.min(approach, Math.sqrt(Math.max(0, 2 * (6.35 - potential) * (SWING_RADIUS / arm))));
      if(p===surfaces.zipLine){
        w.zipSpeed=Math.max(2.5,Math.abs(w.vz)*.84);
        w.swingRate=(Math.abs(w.vz)-w.zipSpeed)/arm;
      }
      w.jumpTime = JUMP_END;
      w.weight = 0;
      return true;
    }
  if (w.gripLock) return false;
  if (!w.y) w.wallId = -1;
  // Keep the original press alive through the push and flight. A short
  // approach can reach the wall before either shoe leaves the ground.
  const jumping = w.traversalVersion >= 17 && w.jumpTime > 0 && w.jumpTime < JUMP_LAND &&
    !w.wallKick && !w.barFlight && !w.slideJump && (!w.y || w.jumpOriginY <= w.groundY + .21);
  const loading = w.traversalVersion >= 15 && !w.y && w.jumpTime > 0 && w.jumpTime < JUMP_LOAD && !!w.launchFoot;
  const airborneEntry = w.y > 0 && w.jumpTime >= JUMP_LOAD && approachingWallInJump(w);
  const intent = Math.hypot(ix, iz);
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  for (let i = 0; i < faceCount(surfaces); i++) {
    const p = faceAt(surfaces,i);
    if (p.platform || p.orientation || p.moving || p.kind !== 'landing' || p.frontY < feet + 0.9) continue;
    if (p.runWall && (feet < p.runWall.y || feet + STANDING_HEIGHT + WALL_PEAK > p.frontY)) continue;
    for (let axis = 0; axis < 2; axis++) {
      const nx = axis ? 0 : Math.sign(p.x - w.x),
        nz = axis ? Math.sign((p.front + p.back) / 2 - w.z) : 0;
      const gap = axis ? Math.abs(w.z - (p.back + p.front) / 2) - (p.front - p.back) / 2 : Math.abs(w.x - p.x) - p.w / 2;
      const room = axis ? p.w / 2 - Math.abs(w.x - p.x) : Math.min(w.z - p.back, p.front - w.z);
      const reach = !airborneEntry ? WALL_REACH_DISTANCE : p.runWall ? 1.02 : WALL_JUMP_REACH;
      if (gap < 0.23 || gap > reach) continue;
      const toward = ix * nx + iz * nz,
        along = iz * nx - ix * nz;
      const gather = jumping && intent >= .65 && room < GRIP_MARGIN &&
        canGatherCorner(w,nx,nz,gap,room,toward/intent);
      if (!gather && room < (w.traversalVersion >= 9 ? -.055 : .02)) continue;
      const lateral = nx * cos - nz * sin;
      if (!w.y && w.speed < 2 && Math.abs(lateral) > 0.8 && gap < 0.63) {
        w.touchWeight = Math.min(1, w.touchWeight + dt * 14);
        w.touchSide = Math.sign(lateral);
        w.touchX = w.x + nx * gap;
        w.touchZ = w.z + nz * gap;
      }
      if (i === w.wallId || (w.y && w.jumpTime >= JUMP_LAND)) continue;
      // Wait until the push-off foot can plant. Falling past the end of a
      // wall without kicking must not restart the run far below the lip.
      const transfer = w.traversalVersion >= 7 && w.wallKick > 0 && w.wallLean !== 0;
      if (transfer && (gap > .66 || w.vx * nx + w.vz * nz < .1)) continue;
      if (w.traversalVersion >= 7 && w.wallId !== -1 && w.verticalVelocity < -4.1) continue;
      const rise = p.frontY - feet;
      const carrying = w.traversalVersion >= 15 && transfer && Math.abs(along) > .55;
      const closing = w.vx * nx + w.vz * nz;
      const sign = Math.sign(along);
      const parallel = w.vz * nx - w.vx * nz;
      // A side jump needs real motion down the wall. A head-on jump,
      // braking or steering out should never turn into a wall run.
      const runningJump = airborneEntry && intent > .1 && Math.abs(along) >= .5 * intent &&
        toward > -.25 * intent && closing >= -.55 && parallel * sign > 1.45;
      // The extra lateral reach is for parallel travel only. Let a
      // diagonal jump get close enough to resolve a climbable lip first.
      if (gap > WALL_REACH_DISTANCE && (!runningJump || toward >= .65 * intent)) continue;
      const jumpIntoFace = jumping && reachesFace(w, gap, closing) &&
        (intent < .1 ? w.y > 0 && closing > .65 * w.speed : toward >= .65 * intent && closing >= 0);
      // On a diagonal, an accessible grip takes priority over a sideways
      // wall run. The ledge probe below stepTraversal checks both hands.
      if (jumpIntoFace && rise <= MAX_CLIMB_RISE) continue;
      const runUp = toward > .69 && ((!w.combatMoves && w.speed > 1.8) || jump) && (!w.y || w.verticalVelocity > -1.8);
      const up =
        !p.runWall && !carrying && (jumpIntoFace || runUp) &&
        rise > MAX_CLIMB_RISE && rise <= MAX_WALL_RISE &&
        (!w.y || p.frontY - w.jumpOriginY <= MAX_WALL_RISE) &&
        (w.traversalVersion >= 9 || room > 0.45) &&
        (axis ? p.front - p.back : p.w) > 1.22;
      // A flat sidewalk beside a wall stays a sidewalk. Step onto the wall
      // automatically to bridge a gap, or when jumping alongside the face.
      const alongWall = room >= .02 && rise > 1.48 && (airborneEntry ? runningJump : !p.runWall &&
        Math.abs(along) > .55 && (Math.abs(parallel) > 2.2 || (w.y > .04 && w.speed > 2.4)) &&
        (toward > -.3 || carrying) &&
        (w.y > 0 || groundAt(w.x - nz * sign * 1.25, w.z + nx * sign * 1.25, surfaces) < feet - .35));
      if (!up && !alongWall) continue;
      if (w.jumpTime < JUMP_LOAD && !jumpIntoFace && !(loading && alongWall)) continue;
      const shift = up && w.traversalVersion >= 9 ?
        (axis ? gripShift(w.x, p.x - p.w / 2, p.x + p.w / 2) : gripShift(w.z, p.back, p.front)) : 0;
      if (!up && airborneEntry && !clearPath(w, nx * (gap - WALL_OFFSET), nz * (gap - WALL_OFFSET),
        w.y + STANDING_HEIGHT, parts, surfaces)) continue;
      if (shift || (up && w.traversalVersion >= 17)) {
        if (!Number.isFinite(shift) || (!gather && (axis ? ix : iz) * Math.sign(shift) < -.5) ||
          !clearAscent(w, p, nx, nz, w.x + nx * gap + (axis ? shift : 0),
            w.z + nz * gap + (axis ? 0 : shift), .94, feet, parts, surfaces)) continue;
        w.attachX = w.x;
        w.attachZ = w.z;
      }
      w.wallShift = shift;
      w.action = up ? UP : WALL;
      w.actionTime = 0;
      w.face = i;
      w.moveSign = sign;
      w.wallLean = up ? 0 : w.traversalVersion >= 18 ? sign : Math.sign(lateral);
      // Carry only the component parallel to the new face.
      w.wallSpeed = !up && w.traversalVersion >= 14 ?
        clamp(Math.abs(parallel), 2.4, 5.7) : clamp(w.speed, 3.4, 4.9);
      w.nx = nx;
      w.nz = nz;
      w.wallTurn=w.turnAngle=w.turnTravel=0;
      if (!up && w.traversalVersion >= 15) {
        let distance = nx ? (nx*sign<0 ? w.z-p.back : p.front-w.z) : p.w/2 + nz*sign*(w.x-p.x);
        w.wallSpeed = clamp(w.wallSpeed, 4.55, 5.08);
        if (!p.runWall && w.traversalVersion>=21) distance=planWallTurn(w,distance,parts,surfaces);
        // Distance = v*t - .2*t². Bound short and very long walls.
        const v = w.wallSpeed;
        w.wallArc = clamp(2*distance / (v+Math.sqrt(Math.max(0,v*v-.8*distance))), .74, w.wallTurn ? 2.08 : 1.82);
      }
      w.attachY = feet;
      w.wallRise = up && w.traversalVersion >= 8 ? rise : 0;
      w.wallApproach = gap;
      if (w.traversalVersion < 18 && !w.wallRise && (!transfer || up)) {
        w.x += nx * (gap - 0.44);
        w.z += nz * (gap - 0.44);
      }
      w.jumpTime = JUMP_END;
      w.verticalVelocity = w.edgeGrace = w.touchWeight = 0;
      // A ground press belongs to the approach, even if the wall starts
      // during takeoff. Only a separate tap can kick off the first wall.
      const queued = !up && ((transfer && (jump || w.jumpBuffer > (w.traversalVersion >= 15 ? 0 : .09))) ||
        (w.traversalVersion >= 18 ? airborneEntry && jump : w.traversalVersion >= 15 && (jump || loading)));
      w.jumpBuffer = 0;
      if (transfer || (!up && w.traversalVersion >= 8)) {
        w.wallKick = 0;
        if (!up) wallStep(w, dt, queued, true, parts, surfaces, -toward);
      }
      if (up) {
        speed(w, 0, 0);
        if (jumpIntoFace) wallStep(w, dt, false, true, parts, surfaces);
      }
      return true;
    }
  }
  return false;
}
