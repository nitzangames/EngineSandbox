// Body dynamics and the standing performance, as plain numbers. The pose turns
// them into bone rotations; nothing here feeds back into the simulation.
// Angles are radians. Positive pitch leans forward. Positive roll, yaw and
// stance x go toward the character's left.
import { CAPTURE_SPEED, RUN_SPEED } from './gait.js';

const DEG = Math.PI / 180, G = 9.81;
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const smooth = (x, low, high) => {
  const t = clamp((x - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};
// The share of a speed change that falls below the fade from low to high. It is
// taken over the whole change, so one long frame counts as much as several.
const below = (from, to, low, high) => {
  if (Math.abs(to - from) < 1e-6) return 1 - smooth(to, low, high);
  const area = v => {
    const t = clamp((v - low) / (high - low), 0, 1);
    return Math.min(v, high) - (high - low) * t * t * t * (1 - t / 2);
  };
  return (area(to) - area(from)) / (to - from);
};
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
// Deterministic irregularity: the same clock always gives the same performance.
const hash = x => {
  const n = Math.sin(x * 12.9898 + 4.137) * 43758.5453;
  return n - Math.floor(n);
};

// Spring channels, each with its natural frequency in Hz and damping ratio.
export const PELVIS_PITCH = 0, CHEST_PITCH = 1, HEAD_PITCH = 2, PELVIS_ROLL = 3, CHEST_ROLL = 4,
  HEAD_ROLL = 5, PELVIS_YAW = 6, CHEST_YAW = 7, HEAD_YAW = 8, SHOULDER = 9, ELBOW = 10, CARRY = 11,
  BRAKE = 12, BRAKE_ARM = 13, BRAKE_BACK = 14, BRAKE_FOLD = 15;
// How far the weight is thrown back by the hardest stop, from a sprint.
export const BRAKE_LEAN = 21 * Math.PI / 180;
const SPRINGS = [
  [3.2, .8], [2.6, .65], [4, 1],
  [3.2, .8], [2.6, .65], [4, 1],
  [3.2, .8], [2.6, .65], [4, 1],
  // The elbow chases the shoulder about 0.07 s behind it.
  [2.2, .55], [3.4, .7],
  // Loose enough for the ribs to carry on past upright and rock back once.
  [2.4, .36],
  // The braking brace rocks forward once as it lets go. The arms arrive late.
  [2.8, .5], [2.1, .55], [2.8, .5], [2.8, .5]
];
// Extra outputs after the spring channels.
export const ARM_BOOST = SPRINGS.length, OWNERSHIP = ARM_BOOST + 1;
const OUTPUTS = OWNERSHIP + 1;
// Filtered inputs and history.
const VX = 0, VZ = 1, YAW = 2, SPEED = 3, ACCEL = 4, RATE = 5, ENVELOPE = 6, BOOST = 7, OWN = 8, SEEN = 9,
  ENTRY = 10, BRACE = 11, SHED = 12;
const SHED_RATE = 3;

export function createBodyMotion() {
  return {
    spring: new Float64Array(SPRINGS.length * 2),
    history: new Float64Array(13),
    out: new Float64Array(OUTPUTS)
  };
}

export function resetBodyMotion(m) {
  m.spring.fill(0);
  m.history.fill(0);
  m.out.fill(0);
}

// Exact damped oscillator step toward a target held for h seconds.
function spring(s, i, target, h) {
  const w = 2 * Math.PI * SPRINGS[i][0], z = SPRINGS[i][1];
  const x = s[i*2] - target, v = s[i*2+1], decay = Math.exp(-z * w * h);
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z*z), c = Math.cos(wd * h), n = Math.sin(wd * h);
    s[i*2] = target + decay * (x*c + (v + z*w*x) / wd * n);
    s[i*2+1] = decay * (v*c - (w*w*x + z*w*v) / wd * n);
  } else {
    const b = v + w*x;
    s[i*2] = target + decay * (x + b*h);
    s[i*2+1] = decay * (v - w*b*h);
  }
}

// `free` is how much of the body this layer may own: 0 while the hands or
// feet belong to a contact, a weapon or the air.
export function stepBodyMotion(m, w, dt, free) {
  if (!(dt > 0)) return;
  const s = m.spring, h0 = m.history;
  let accel = 0, rate = 0, change = 0;
  if (h0[SEEN]) {
    const turn = Math.atan2(Math.sin(w.yaw - h0[YAW]), Math.cos(w.yaw - h0[YAW]));
    const facing = h0[YAW] + turn * .5;
    if (free > 0) {
      change = (w.vx - h0[VX]) * Math.sin(facing) + (w.vz - h0[VZ]) * Math.cos(facing);
      accel = clamp(change / dt, -25, 25);
      rate = clamp(turn / dt, -14, 14);
    }
  } else {
    h0[SPEED] = h0[ENTRY] = w.speed;
    h0[OWN] = free;
  }
  const speed0 = h0[SPEED];
  const forward = w.speed > .05 ? clamp((w.vx * Math.sin(w.yaw) + w.vz * Math.cos(w.yaw)) / w.speed, -1, 1) : 1;
  h0[SEEN] = 1;
  h0[VX] = w.vx; h0[VZ] = w.vz; h0[YAW] = w.yaw; h0[SPEED] = w.speed;

  const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / steps;
  // Speed gained or lost near a standstill, shared out over the substeps.
  const pickedUp = Math.max(0, change) * below(speed0, w.speed, .3, 1.8) / steps;
  const shed = Math.max(0, -change) * below(speed0, w.speed, .2, 1.8) / steps;
  for (let k = 0; k < steps; k++) {
    const speed = speed0 + (w.speed - speed0) * (k + .5) / steps;
    // Hand the body over quickly when a contact needs it, take it back gently.
    h0[OWN] += (free - h0[OWN]) * (1 - Math.exp(-(free > h0[OWN] ? 7 : 18) * h));
    h0[ACCEL] += (accel - h0[ACCEL]) * (1 - Math.exp(-18 * h));
    h0[RATE] += (rate - h0[RATE]) * (1 - Math.exp(-14 * h));
    h0[ENVELOPE] = Math.max(speed, h0[ENVELOPE] * Math.exp(-h));
    const a = h0[ACCEL], stride = smooth(h0[ENVELOPE], 1.3, 4.5);

    // Whole-body lean into the acceleration. A walking stop only sits back a little.
    // The run clip is already pitched forward, so it needs less on top, and
    // stepping off into a walk asks for only half.
    let lean = .6 * Math.atan(a / G);
    // A sprint start falls forward well past what a jog asks for.
    lean = a > 0 ? Math.min((10 + 8 * smooth(a, 7, 10)) * DEG, lean) * (.5 + .5 * smooth(a, 3.5, 7)) * (1 - .35 * smooth(speed, 2, RUN_SPEED))
      // A straight stop braces instead, further down.
      : Math.max(-12 * DEG, lean) * (.3 + .7 * stride) * (1 - h0[BRACE]);
    const sprint = 5 * DEG * smooth(speed, CAPTURE_SPEED, RUN_SPEED) * Math.max(0, forward);
    const hips = lean < 0 ? lean + sprint : Math.max(lean, sprint);
    spring(s, PELVIS_PITCH, hips, h);
    // The ribs do not sit back as far as the hips when braking.
    spring(s, CHEST_PITCH, hips > 0 ? hips : .25 * hips, h);
    // Weight thrown forward before the first shoe lands, and the momentum
    // that carries on as the last one stops. Measured by the speed gained or
    // lost near a standstill, so every frame rate gives the same push.
    const gained = pickedUp;
    // A dead stop sheds a whole stop's push in one tick. Hand it over no
    // faster than a hard stop would, so a wall does not fling the arms.
    h0[SHED] += shed * (.35 + .65 * stride);
    const lost = Math.min(h0[SHED], SHED_RATE * h);
    h0[SHED] -= lost;
    s[CHEST_PITCH*2+1] += 35 * DEG * gained * smooth(accel, 2, 9);
    s[CARRY*2+1] += 260 * DEG * lost;
    s[SHOULDER*2+1] += 620 * DEG * lost;
    h0[BOOST] = Math.min(1, h0[BOOST] * Math.exp(-2.4 * h) + gained * .9);
    spring(s, SHOULDER, 0, h);
    spring(s, ELBOW, s[SHOULDER*2], h);
    spring(s, CARRY, 0, h);
    spring(s, HEAD_PITCH, s[CHEST_PITCH*2], h);

    // Weight thrown back against a hard stop, sized by the speed it began
    // at: a sprint in full, a jog half, a walk a fifth. A gentle slow-down
    // shows nothing, and cuts and reversals have a lean of their own.
    const braking = smooth(-a, 2, 6.5);
    h0[ENTRY] = braking ? Math.max(speed, h0[ENTRY]) : h0[ENTRY] + (speed - h0[ENTRY]) * (1 - Math.exp(-6 * h));
    const e = h0[ENTRY];
    const size = .3 * smooth(e, .4, 1.2) + .36 * smooth(e, 1.6, 2.7) + .34 * smooth(e, 3, 5.4);
    const straight = w.cutFoot ? 0 : smooth(forward, .2, .8) * (1 - smooth(Math.abs(w.lateral ?? 0), .2, .5))
      * (1 - smooth(Math.abs(h0[RATE]), .6, 2.4));
    // Take the onset quickly, on the first braking step, but let go at once
    // so the ribs can rock forward.
    const brace = size * braking * straight;
    h0[BRACE] += (brace - h0[BRACE]) * (1 - Math.exp(-(brace > h0[BRACE] ? 7 : 24) * h));
    // Out of a run the weight comes forward again while the feet are still
    // finishing: furthest back at speed, over the shoes by the time they stop.
    const arriving = smooth(e, 1.6, 3) * (1 - smooth(speed / Math.max(e, .1), .08, .55));
    spring(s, BRAKE, BRAKE_LEAN * h0[BRACE] * (1 - arriving), h);
    spring(s, BRAKE_ARM, s[BRAKE*2], h);
    // The trunk sits back with the hips out of a walk or a jog. Out of a sprint
    // it folds forward over them, and comes up only as the hips do.
    const over = smooth(e, 3, 5.4), down = smooth(speed / Math.max(e, .1), 0, .15);
    spring(s, BRAKE_BACK, BRAKE_LEAN * h0[BRACE] * (1 - arriving) * (1 - over), h);
    spring(s, BRAKE_FOLD, BRAKE_LEAN * h0[BRACE] * over * down, h);

    // Bank with the centripetal pull. A planted reversal has its own lean.
    // A walker is turned far faster than a person walks a corner, so the
    // full lean waits for running speed.
    const bank = w.cutFoot ? 0 : clamp(.7 * Math.atan(speed * forward * h0[RATE] / G), -14 * DEG, 14 * DEG)
      * (.35 + .65 * smooth(speed, 1.3, 3.5));
    spring(s, PELVIS_ROLL, bank, h);
    spring(s, CHEST_ROLL, s[PELVIS_ROLL*2], h);
    spring(s, HEAD_ROLL, s[CHEST_ROLL*2], h);
    // The eyes go first; ribs and then hips trail the turn.
    spring(s, HEAD_YAW, clamp(h0[RATE] * .075, -16 * DEG, 16 * DEG), h);
    spring(s, CHEST_YAW, -clamp(h0[RATE] * .025, -5 * DEG, 5 * DEG), h);
    spring(s, PELVIS_YAW, -clamp(h0[RATE] * .055, -9 * DEG, 9 * DEG), h);
  }
  if (h0[OWN] < 1e-4 && !free) h0[OWN] = 0;
  const own = h0[OWN];
  for (let i = 0; i < SPRINGS.length; i++) m.out[i] = s[i*2] * own;
  m.out[ARM_BOOST] = h0[BOOST] * own;
  m.out[OWNERSHIP] = own;
}

// The jolt of one plant, by the fraction of a stride since contact.
export function footImpact(since) {
  const t = since / .07;
  return t * Math.exp(1 - t);
}

// Standing clock: which leg carries the weight, breathing, and fidgets.
export const IDLE_SHIFT = 0, IDLE_CHEST = 1, IDLE_DIP = 2, IDLE_BREATH = 3, IDLE_FIDGET = 4,
  IDLE_FIDGET_TIME = 5, IDLE_FIDGET_WEIGHT = 6, IDLE_FIDGET_SIDE = 7;
const PHASE = 8, EFFORT = 9, HOLD = 10, SWITCH = 11, CALM = 12, NEXT = 13, COUNT = 14, START = 15;
export const NECK_STRETCH = 0, SHOULDER_ROLL = 1, WRIST_CHECK = 2, LOOK_BACK = 3, SHAKE_HAND = 4;
export const FIDGET_TIME = [2.8, 1.8, 2.8, 2.6, 1.8];
const ROUND = [NECK_STRETCH, WRIST_CHECK, LOOK_BACK, SHOULDER_ROLL, SHAKE_HAND];

export function createIdle() {
  const s = new Float64Array(16);
  resetIdle(s);
  return s;
}

export function resetIdle(s) {
  s.fill(0);
  s[IDLE_FIDGET] = -1;
}

// `clock` is the pose clock including the actor's own offset. `calm` is true
// only while standing unarmed with no input of any kind.
export function stepIdle(s, clock, dt, calm, sprinting, offset = 0) {
  if (!s[SWITCH]) {
    s[START] = clock;
    s[SWITCH] = clock + 3.8 + 1.4 * hash(offset);
    s[NEXT] = 8 + hash(offset + 1);
  }
  // Change the supporting leg every five to seven seconds, never to a beat.
  while (clock >= s[SWITCH] + 2.5) {
    s[HOLD]++;
    s[SWITCH] += 5 + 1.6 * hash(s[HOLD] + offset * 3);
  }
  const from = s[HOLD] % 2 ? -1 : 1, t = clock - s[SWITCH];
  const u = clamp(t / 1.15, 0, 1);
  // A fresh actor stands square, then sinks onto one leg.
  const settle = clock - s[START] - .2;
  // A flatter curve than the ribs', so a wide shift never hurries the arms.
  s[IDLE_SHIFT] = (from - 2 * from * u * u * (3 - 2 * u)) * smoother(clamp(settle / 1.4, 0, 1));
  s[IDLE_DIP] = Math.sin(Math.PI * u) ** 2;
  // The ribs follow the hips late and more slowly.
  s[IDLE_CHEST] = (from - 2 * from * smoother(clamp((t - .1) / 2.3, 0, 1)))
    * smoother(clamp((settle - .2) / 2, 0, 1));

  // Breathe faster and a little deeper after a sprint, settling over the next
  // seven seconds.
  s[EFFORT] = sprinting ? Math.min(1, s[EFFORT] + dt / 1.5) : Math.max(0, s[EFFORT] - dt / 7);
  s[PHASE] += dt * 2 * Math.PI * (14 + 18 * s[EFFORT]) / 60;
  s[IDLE_BREATH] = Math.sin(s[PHASE] + .24 * Math.sin(s[PHASE] * .6)) * (1 + .4 * s[EFFORT]);

  if (!calm) {
    s[CALM] = 0;
    s[NEXT] = 7.5 + 2 * hash(s[COUNT] + offset);
  }
  if (s[IDLE_FIDGET] >= 0) {
    s[IDLE_FIDGET_TIME] += dt;
    // Any input takes the body back within 0.15 s.
    if (!calm || s[IDLE_FIDGET_WEIGHT] < 1) s[IDLE_FIDGET_WEIGHT] = Math.max(0, s[IDLE_FIDGET_WEIGHT] - dt / .15);
    if (!s[IDLE_FIDGET_WEIGHT] || s[IDLE_FIDGET_TIME] >= FIDGET_TIME[s[IDLE_FIDGET]]) {
      s[IDLE_FIDGET] = -1;
      s[IDLE_FIDGET_WEIGHT] = 0;
    }
    return;
  }
  if (!calm) return;
  s[CALM] += dt;
  if (s[CALM] < s[NEXT]) return;
  const count = s[COUNT];
  // A fixed round, so none repeats. Each actor enters it at its own point.
  const id = ROUND[(count + Math.floor(offset)) % ROUND.length];
  s[IDLE_FIDGET] = id;
  s[IDLE_FIDGET_TIME] = 0;
  s[IDLE_FIDGET_WEIGHT] = 1;
  s[IDLE_FIDGET_SIDE] = count % 2 ? -1 : 1;
  s[COUNT] = count + 1;
  s[NEXT] = s[CALM] + FIDGET_TIME[id] + 6 + 4 * hash(count + offset + 2);
}

// Where one shoe stands relative to the idle clip, and the small step that
// takes it there. A loaded shoe never slides.
export const STANCE_X = 0, STANCE_Z = 1, STANCE_YAW = 2, STANCE_LIFT = 3, STANCE_STEP = 4;
const STEP = STANCE_STEP, FROM = 5, TO = 9;
export function createStance() {
  return new Float64Array(12);
}

// Hip width plus a little, one shoe ahead, toes out.
function stanceGoal(s, side, front) {
  s[TO + STANCE_X] = .009 * side;
  s[TO + STANCE_Z] = front ? .033 : -.027;
  s[TO + STANCE_YAW] = side * (front ? .035 : .015);
}

export function standingStance(s, side, front) {
  stanceGoal(s, side, front);
  s[STANCE_X] = s[TO + STANCE_X];
  s[STANCE_Z] = s[TO + STANCE_Z];
  s[STANCE_YAW] = s[TO + STANCE_YAW];
  s[STANCE_LIFT] = s[STEP] = 0;
}

export function caughtStance(s, x, z, yaw, lift) {
  s[STANCE_X] = x;
  s[STANCE_Z] = z;
  s[STANCE_YAW] = yaw;
  s[STANCE_LIFT] = lift;
  s[STEP] = 0;
}

// Keep a shoe that is close enough. Otherwise lift it over, one at a time.
export function settleStance(feet, front, dt) {
  let stepping = false;
  for (let i = 0; i < 2; i++) {
    const s = feet[i];
    if (!s[STEP]) continue;
    stepping = true;
    s[STEP] = Math.min(1, s[STEP] + dt / .24);
    const u = s[STEP], e = smoother(u);
    for (let k = STANCE_X; k <= STANCE_YAW; k++) s[k] = s[FROM + k] + (s[TO + k] - s[FROM + k]) * e;
    const travel = Math.hypot(s[TO] - s[FROM], s[TO+1] - s[FROM+1]);
    s[STANCE_LIFT] = s[FROM + STANCE_LIFT] * (1 - e)
      + .032 * Math.sin(Math.PI * u) ** 2 * Math.min(1, travel / .05 + .4);
    if (u === 1) s[STEP] = s[STANCE_LIFT] = 0;
  }
  // A shoe caught in the air comes straight down while it waits its turn.
  for (let i = 0; i < 2; i++) {
    const s = feet[i];
    if (!s[STEP] && s[STANCE_LIFT] > 0) {
      s[STANCE_LIFT] = s[STANCE_LIFT] < .002 ? 0 : s[STANCE_LIFT] * Math.exp(-18 * dt);
    }
  }
  if (stepping || feet[0][STANCE_LIFT] || feet[1][STANCE_LIFT]) return;
  let worst = -1, error = 1;
  for (let i = 0; i < 2; i++) {
    const s = feet[i];
    stanceGoal(s, i ? -1 : 1, i === front);
    const off = Math.max(Math.hypot(s[STANCE_X] - s[TO], s[STANCE_Z] - s[TO+1]) / .032,
      Math.abs(s[STANCE_YAW] - s[TO+2]) / .2);
    if (off > error) { worst = i; error = off; }
  }
  if (worst < 0) return;
  const s = feet[worst];
  for (let k = STANCE_X; k <= STANCE_LIFT; k++) s[FROM + k] = s[k];
  s[STEP] = 1e-6;
}
