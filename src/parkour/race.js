import { stepWalker, STEP } from '../walking/controller.js';
import { forwardAxis } from '../walking/jump.js';
import { VAULT_END } from '../walking/vault.js';
import { HANG, REACH, HARD, STUMBLE } from '../walking/traversal.js';
import { FINISH, DROP, RISE, POLE, WALL, BEAM } from './layout.js';
import { READY, LIVE, FINISHED, CAUGHT, LIMIT } from './raceData.js';
export { READY, LIVE, FINISHED, CAUGHT, LIMIT, tape, startTrial } from './raceData.js';

export const FORWARD = 1,
  BACK = 2,
  LEFT = 4,
  RIGHT = 8,
  FAST = 16,
  SLOW = 32,
  JUMP = 64,
  CROUCH = 128,
  // The former grip bit (256) stays unused so saved controls retain their meaning.
  LOWER = 512,
  RETRY = 1024,
  JUMP_HELD = 2048,
  VAULT = 4096,
  // Old tapes have this bit clear and retain camera-facing locomotion.
  ADVENTURE = 8192,
  // Older tapes ignore jump presses made while standing up.
  CROUCH_JUMP = 16384,
  // Playback only. Older runs could explicitly crouch at slide speed.
  CROUCH_ONLY = 32768;
const DIRECTIONS = FORWARD | BACK | LEFT | RIGHT;
// Quantize before stepping the live run. Each signed byte in the upper
// half of the input word then produces exactly the same motion on replay.
export function stickBits(strafe, forward) {
  return (Math.round(127 * strafe) & 255) << 16 | Math.round(127 * forward) << 24;
}
function award(a, points, event) {
  a.combo = Math.min(8, a.combo + 1);
  a.score += points * a.combo;
  a.lastAward = a.time;
  a.event = event;
  a.eventAt = a.time;
}

function respawn(a, route) {
  const leg = route.legs[a.checkpoint];
  Object.assign(a.walker, a.start);
  a.walker.z = -(leg.start + 0.9);
  a.walker.groundY = leg.h;
  a.resets++;
  a.combo = a.idle = a.lastSkill = 0;
  a.penalty += 120;
  a.eventAt = a.time;
  a.event = -1;
}

// A replay stores only fixed-step controls. The second runner uses the same
// collision, action selection and recovery including checkpoint restarts.
export function stepTrial(a, route, keys, heading, recording) {
  if (a.status === FINISHED || a.status === CAUGHT) return;
  if (a.status === READY && !(keys & (DIRECTIONS | JUMP | CROUCH | 0xffff0000))) return;
  a.status = LIVE;
  heading = Math.fround(heading);
  if (recording && a.time < LIMIT) {
    recording.keys[a.time] = keys;
    recording.heading[a.time] = heading;
    recording.length = a.time + 1;
  }
  a.time++;
  if (a.chase) {
    a.drone = -16 + (a.time + a.penalty) * STEP * 3.08;
    if (-a.walker.z < a.drone + 0.7) {
      a.status = CAUGHT;
      return;
    }
  }
  if (keys & RETRY) {
    respawn(a, route);
    return;
  }
  const w = a.walker;
  const dx = keys & DIRECTIONS ? Number(!!(keys & RIGHT)) - Number(!!(keys & LEFT)) : (keys << 8 >> 24) / 127;
  const dz = keys & DIRECTIONS ? forwardAxis(w, Number(!!(keys & FORWARD)), Number(!!(keys & BACK))) : (keys >> 24) / 127;
  const c = Math.cos(heading),
    s = Math.sin(heading);
  stepWalker(
    w,
    dx * c - dz * s,
    -dx * s - dz * c,
    STEP,
    keys & SLOW ? 'walk' : keys & FAST ? 'run' : 'jog',
    !!(keys & JUMP),
    heading + Math.PI,
    keys & CROUCH_ONLY && keys & CROUCH ? 'crouchOnly' : !!(keys & CROUCH),
    route.parts,
    route.surfaces,
    !!(keys & VAULT),
    !!(keys & LOWER),
    !!(keys & JUMP_HELD),
    keys & ADVENTURE ? 'adventure' : 'strafe',
    !!(keys & CROUCH_JUMP)
  );
  const leg = route.legs[a.checkpoint];
  const progress = -w.z,
    feet = w.groundY + w.y;
  if (feet < Math.min(leg.h, route.legs[a.checkpoint + 1]?.h ?? leg.h) - 2.35 || Math.abs(w.x) > 6.3 || progress < -6) {
    respawn(a, route);
    return;
  }
  const skill = w.action || (w.vaultTime < VAULT_END ? 10 : w.slide ? 11 : w.narrow ? 12 : w.impact ? 12 + w.impact : 0);
  if ((!skill || w.action === HANG) && w.speed < 0.42) a.idle++;
  else a.idle = 0;
  if (a.idle > 68 || a.time - a.lastAward > 330 || w.impact === HARD || w.impact === STUMBLE) a.combo = 0;
  if (skill && skill !== a.previousAction && !a.lastSkill && skill !== HANG && w.impact !== HARD && w.impact !== STUMBLE) {
    award(a, 35, 2);
    a.lastSkill = skill;
  }
  a.previousAction = skill;
  if (
    leg.type !== FINISH &&
    !(a.tokenMask & (1 << a.checkpoint)) &&
    (w.x - leg.tokenX) ** 2 + (progress - leg.token) ** 2 + (feet + 0.94 - w.crouch * 0.42 - leg.tokenY) ** 2 < 0.84 ** 2
  ) {
    a.tokenMask |= 1 << a.checkpoint;
    a.tokens++;
    award(a, 100, 1);
  }
  if (leg.type === FINISH) {
    if (progress >= leg.lip && Math.abs(w.x) < 4.8 && feet >= leg.h - 0.05) {
      a.status = FINISHED;
      a.split[a.checkpoint] = a.time + a.penalty;
      a.score += Math.max(0, 4000 - Math.floor((a.time + a.penalty) * 1.35));
    }
    return;
  }
  // Require actual landing on the far roof. A fall past a gate never
  // advances a checkpoint or grants a respawn on the other side.
  const next = route.legs[a.checkpoint + 1];
  if (
    progress >= leg.next - 0.001 &&
    w.groundY === next.h &&
    w.y === 0 &&
    w.vaultTime === VAULT_END &&
    !w.action &&
    Math.abs(w.x) < 4.8
  ) {
    a.split[a.checkpoint] = a.time + a.penalty;
    a.checkpoint++;
    a.lastSkill = 0;
    award(
      a,
      leg.type === BEAM || leg.type === POLE || leg.type === WALL || leg.type === RISE || leg.type === DROP ? 60 : 40,
      3
    );
  }
}

export function playFrame(a, route, recording) {
  if (a.time >= recording.length) return;
  a.walker.traversalVersion = recording.version;
  // Older runs held forward at the lip until the recorded jump press.
  if (recording.version === 1 && (a.walker.action === REACH || a.walker.action === HANG)) a.walker.holdGrip = 1;
  stepTrial(a, route, recording.keys[a.time], recording.heading[a.time]);
}
export function formatTime(ticks) {
  const centis = Math.floor((ticks * 100) / 60);
  return (
    Math.floor(centis / 6000) +
    ':' +
    String(Math.floor(centis / 100) % 60).padStart(2, '0') +
    '.' +
    String(centis % 100).padStart(2, '0')
  );
}
