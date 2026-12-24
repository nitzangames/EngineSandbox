import { deckHit, groundAt } from './ground.js';
import { BAR_TOE_MARGIN, barSupport, insidePart, onBarTop, partHit, RADIUS, STANDING_HEIGHT, supportsFeet } from './course.js';
import { JUMP_LOAD, JUMP_FLIGHT, JUMP_LAND, JUMP_END, LANDING_LOOKAHEAD } from './walkerData.js';
export { JUMP_LOAD, JUMP_FLIGHT, JUMP_LAND, JUMP_END, LANDING_LOOKAHEAD } from './walkerData.js';

// Keep the captured poses on their source clock. Only the time between
// physical contacts changes in weapon drills, including when holstered.
export const COMBAT_LOAD = .095, COMBAT_FLIGHT = .80, EDGE_FLIGHT = .94;
export const HIGH_JUMP_RISE = 2.24, JUMP_GRIP_HEIGHT = 2.16;
const HIGH_JUMP_RANGE = 3.85;
export const SLIDE_LOAD = .16;
export const ROLL_BUFFER = .20;
// Time since the last supported step, independent of stick deflection.
export const EDGE_GRACE = .15;
// A runner can drive out of the landing bend on the receiving foot.
export const REBOUND_CONTACT = .05;
export const REBOUND_LOAD = .16;
// One press at the apex covers the descent and the first planted frames.
export const LANDING_BUFFER = .35;
export const RECEIVING_STEP = .09;
export const FROM_LANDING = 1, FROM_STRIDE = 2;

// Probe the open column above the runner and the first broad suspended
// edge along the intended jump. This only selects an impulse. The hands
// still have to meet a live, clear ledge during flight.
export function overheadReach(w, dx, dz, parts) {
  const head = w.groundY + STANDING_HEIGHT;
  const normalReach = w.gravity * COMBAT_FLIGHT ** 2 / 8 + JUMP_GRIP_HEIGHT;
  let closest = Infinity, obstacle = Infinity;
  for (const p of parts) {
    if (p.y + p.h <= w.groundY + .39 || !insidePart(p,w.x,w.z,HIGH_JUMP_RANGE)) continue;
    // A sill or rail before the slab takes priority, including on an
    // early tap while the runner is still approaching a window.
    if (p.y < head) {
      obstacle = Math.min(obstacle,partHit(p,w.x,p.y,w.z,dx,0,dz));
      continue;
    }
    if (p.y < head + HIGH_JUMP_RISE && insidePart(p,w.x,w.z,RADIUS)) return 0;
    const rise = p.y + p.h - w.groundY;
    if (rise <= normalReach || rise > HIGH_JUMP_RISE + JUMP_GRIP_HEIGHT ||
        p.w < .96 || p.d < .96 || !supportsFeet(p)) continue;
    const distance = partHit(p,w.x,p.y,w.z,dx,0,dz);
    if (distance >= RADIUS-.001 && distance < closest) closest = distance;
  }
  return closest <= HIGH_JUMP_RANGE && obstacle >= closest-.001 ? closest : 0;
}

// Check support along travel, not the camera. A low stair or a seam
// between adjacent decks is not a launch edge.
export function sprintEdge(w, surfaces, parts) {
  if (w.speed < 4.1 || w.narrow || w.slideJump || w.stepJumpTop) return false;
  if (w.y > 0) return w.edgeGrace > 0;
  if (w.groundY < .48) return false;
  const t = .46 / w.speed, x = w.x + w.vx*t, z = w.z + w.vz*t;
  if (surfaces.faces) for (const p of surfaces.faces) {
    if (p.platform && Math.abs(p.frontY-w.groundY) <= .45 &&
        Math.abs(x-p.x) <= p.w/2 && z >= p.back && z <= p.front) return false;
  }
  return dropAhead(x, z, w.groundY, surfaces, parts);
}

// Suspended roofs and unmarked solids stay out of groundAt so a runner
// can walk underneath. Check their tops before treating a stride as a gap.
function dropAhead(x, z, feet, surfaces, parts) {
  return groundAt(x, z, surfaces, true) < feet - .45 &&
    (!parts || barSupport(x,z,0,0,feet+.45,feet-.45,parts) < feet-.45);
}

// A short approach still has a planted takeoff. Give a standing jump
// towards a lip a jogging push. Only a real drop gets the longer arc.
// The player can steer or miss after takeoff.
export function pushFromDeck(w, x, z, ground, parts) {
  const strength = Math.hypot(x,z), feet = w.groundY + w.y;
  if (strength < .65 || w.slideJump || w.stepJumpTop ||
      feet < .45 || x*w.vx + z*w.vz < -.1) return false;
  const dx=x/strength, dz=z/strength;
  const aheadX=w.x+dx*2.5, aheadZ=w.z+dz*2.5;
  let onDeck = false, reachesDeck = false, higherDeck = false;
  if (ground.faces) for (const p of ground.faces) {
    if (!p.platform) continue;
    const ahead = Math.abs(aheadX-p.x)<=p.w/2 && aheadZ>=p.back && aheadZ<=p.front;
    const rise = p.frontY-feet;
    if (ahead && rise>.03 && rise<=2.61) higherDeck=true;
    if (Math.abs(rise)>.13) continue;
    if (ahead) reachesDeck=true;
    if (Math.abs(w.x-p.x)<=p.w/2+.15 && w.z>=p.back-.15 && w.z<=p.front+.15) onDeck=true;
  }
  // A parked roof has little room for a run-up. Probe its live footprint
  // at toe-off, including the same last few centimetres as foot support.
  if (!onDeck) for (const p of ground) {
    if (p.edgeTakeoff && Math.abs(p.frontY-feet)<.001 && deckHit(p,w.x,w.z,dx,dz,BAR_TOE_MARGIN)===0) {
      onDeck=true;
      break;
    }
  }
  if (!onDeck && parts) onDeck = barSupport(w.x,w.z,0,0,feet,feet,parts) === feet;
  const edge = onDeck && !reachesDeck && dropAhead(aheadX,aheadZ,feet,ground,parts);
  if (!edge && !higherDeck) return false;
  const drive = (edge ? 4.8 : 2.75)*Math.min(1,strength);
  if (w.speed<drive) {
    w.vx=dx*drive; w.vz=dz*drive; w.speed=drive;
    w.leap=1;
  }
  return edge;
}

// Capture the actual push, including a diagonal approach. Holding a side
// key may bend this path but cannot keep turning it around in a circle.
export function beginFlight(w) {
  w.takeoffZ = w.z;
  const speed = Math.hypot(w.vx, w.vz);
  if (w.traversalVersion < 13 || (w.slideJump && !w.combatMoves) || w.stepJumpTop) return;
  w.airSpeed = speed;
  w.airX = speed < .35 ? 0 : w.vx / speed;
  w.airZ = speed < .35 ? 0 : w.vz / speed;
  w.airYaw = w.yaw;
}

// S can brake a forward jump without lifting W. Keep the usual opposing
// key cancellation on the ground, bars and walls and in older recordings.
export function forwardAxis(w, forward, back) {
  if (back && !w.action && w.traversalVersion >= 13) {
    if (w.airSpeed >= 0 && w.y) return -back;
    if (forward && w.jumpTime < JUMP_LOAD && !w.slideJump) return forward;
  }
  return forward - back;
}

export function steerJump(w, x, z, yaw, pace, dt) {
  const length = Math.hypot(x, z);
  const strength = Math.min(1, length);
  if (w.launchPad) {
    // Long, high arcs need control even after a vertical bounce or a
    // wall contact. Coast on release and accelerate toward the stick.
    if (!length) return;
    // Give a vertical or jogging takeoff enough drive to cross the gap.
    const speed = Math.max(pace,3.6*strength) / length;
    const dx = x * speed - w.vx, dz = z * speed - w.vz;
    const change = Math.min(1, 9 * dt / Math.max(.001, Math.hypot(dx,dz)));
    w.vx += dx * change;
    w.vz += dz * change;
    return;
  }
  // A rapid inspection turn shouldn't fling a strafing runner sideways.
  const control = Math.min(1, Math.max(0, Math.cos(yaw - w.airYaw) * 2));
  if (!strength || !control) return;
  if (w.airSpeed < .35) {
    // A standing jump has no travel axis. Allow a small placement step.
    const speed = Math.min(1.25, pace) / length;
    const dx = x * speed - w.vx, dz = z * speed - w.vz;
    const amount = Math.min(1, 5.2 * dt * control / Math.max(.001, Math.hypot(dx, dz)));
    w.vx += dx * amount;
    w.vz += dz * amount;
    return;
  }
  const along = x * w.airX + z * w.airZ;
  const across = x * w.airZ - z * w.airX;
  const pull = Math.min(1, Math.max(0, -along));
  let speed = w.speed;
  if (pull) {
    speed -= Math.min(Math.max(0, speed - .22 * w.airSpeed), 8 * dt * pull * control);
  } else if (along > 0 && pace > speed) {
    // Keep the small existing forward drive from a short approach.
    speed += Math.min(pace - speed, .65 * dt * Math.min(1, along) * control);
  }
  // Resolve a bounded *speed* across the takeoff line. Turning spends
  // forward speed, so tapping left and right cannot build extra range.
  const limit = Math.min(2.35, speed * .8);
  const goal = Math.max(-1, Math.min(1, across * 1.4)) * limit;
  const old = w.vx * w.airZ - w.vz * w.airX;
  const change = dt * (Math.abs(goal) < .01 ? 17 : 13) * strength * control;
  const side = Math.max(-limit, Math.min(limit, old + Math.max(-change, Math.min(change, goal - old))));
  const forward = Math.sqrt(Math.max(0, speed * speed - side * side));
  w.vx = forward * w.airX + side * w.airZ;
  w.vz = forward * w.airZ - side * w.airX;
}

// Intersect the descending arc with each reachable top, including slopes.
// This only aims the incoming step. The swept controller owns collision.
export function anticipateLanding(w, surfaces, parts) {
  const y = w.y + w.groundY, v = w.verticalVelocity;
  const floor = surfaces.terrain?.(w.x,w.z) ?? 0;
  let time = Math.min(LANDING_LOOKAHEAD, (v + Math.sqrt(v * v + 2 * w.gravity * Math.max(0,y-floor))) / w.gravity);
  let surface = 0;
  for (let i = 0; i < surfaces.length; i++) {
    const p = surfaces[i];
    const slope = p.kind === 'ramp' ? (p.frontY - p.backY) / (p.front - p.back) : 0;
    const vy = v - slope * w.vz;
    const discriminant = vy * vy + 2 * w.gravity * (y - p.frontY - slope * (w.z - p.front));
    if (discriminant < 0) continue;
    const t = (vy + Math.sqrt(discriminant)) / w.gravity;
    if (t < 0 || t > time) continue;
    const margin = p.kind === 'landing' ? .09 : 0;
    const x = w.x + w.vx * t, z = w.z + w.vz * t;
    if (Math.abs(x - p.x) > p.w / 2 + (p.sideSupport ?? margin) ||
        z < p.back - margin || z > p.front + margin) continue;
    time = t;
    surface = i + 1;
  }
  if (parts) for (const p of parts) {
    if (!supportsFeet(p) || y < p.y + p.h) continue;
    const t = (v + Math.sqrt(v * v + 2 * w.gravity * (y - (p.y + p.h)))) / w.gravity;
    if (t > time || !onBarTop(p, w.x + w.vx*t, w.z + w.vz*t, w.vx, w.vz)) continue;
    time = t;
    surface = 0;
  }
  w.touchIn = time;
  w.touchSurface = surface;
}

// Zero-based frames of the 120 Hz source takes, measured from the soles.
export const JUMP_TAKES = {
  jump: { first: 120, launch: 181, land: 251, last: 292 },
  leap: { first: 40, launch: 64, land: 132, last: 162 }
};

export function jumpHeight(time) {
  const flight = Math.max(0, Math.min(JUMP_FLIGHT, time - JUMP_LOAD));
  return 0.5 * 9.81 * flight * (JUMP_FLIGHT - flight);
}

export function jumpClipTime(time, take) {
  let frame;
  if (time < JUMP_LOAD) frame = take.first + (take.launch - take.first) * time / JUMP_LOAD;
  else if (time < JUMP_LAND) frame = take.launch + (take.land - take.launch) * (time - JUMP_LOAD) / JUMP_FLIGHT;
  else frame = take.land + (take.last - take.land) * (time - JUMP_LAND) / (JUMP_END - JUMP_LAND);
  return (frame - take.first) / 120;
}
