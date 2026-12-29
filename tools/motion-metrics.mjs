// Joint metrics for the captures written by `DENSE=1` or `JOINTS=1 node tools/animation-review.mjs`.
//   node tools/motion-metrics.mjs <captureDir>              writes metrics.md/json there
//   node tools/motion-metrics.mjs <captureDirA> <captureDirB>   before/after deltas, written in B
//   node tools/motion-metrics.mjs --changed <before> <after>    prints only what moved and what
//                                  got worse, writes nothing, exits 1 if a root path differs
// Every number is a measurement to look at on the sheets, not a verdict.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const HZ = 60, DEG = 180 / Math.PI;
const UPPER = /^(spine|spine1|chest|neck|head|shoulder|upperarm|forearm|hand|thumb|index|middle|ring|pinky)/;

// --- small vector and quaternion helpers ---
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => mul(a, 1 / (length(a) || 1));
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) * DEG;
const conj = q => [-q[0], -q[1], -q[2], q[3]];
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const rotate = (q, v) => qmul(qmul(q, [v[0], v[1], v[2], 0]), conj(q)).slice(0, 3);
// Rotation vector in degrees that takes a to b.
function turn(a, b) {
  let d = qmul(conj(a), b);
  if (d[3] < 0) d = d.map(n => -n);
  const s = Math.hypot(d[0], d[1], d[2]);
  if (s < 1e-7) return [0, 0, 0];
  return mul([d[0], d[1], d[2]], 2 * Math.atan2(s, d[3]) * DEG / s);
}
const median = list => {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0;
};
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

// Runs of consecutive indices for which test is true.
function spans(n, test) {
  const out = [];
  for (let i = 0, start = -1; i <= n; i++) {
    const on = i < n && test(i);
    if (on && start < 0) start = i;
    if (!on && start >= 0) { out.push([start, i - 1]); start = -1; }
  }
  return out;
}

function load(dir, name) {
  const data = JSON.parse(readFileSync(dir + '/' + name + '.joints.json'));
  const at = Object.fromEntries(data.bones.map((bone, i) => [bone, i]));
  data.p = (t, bone) => data.pos[t].slice(at[bone] * 3, at[bone] * 3 + 3);
  data.q = (t, bone) => data.quat[t].slice(at[bone] * 4, at[bone] * 4 + 4);
  data.w = (t, bone) => data.wquat[t].slice(at[bone] * 4, at[bone] * 4 + 4);
  data.n = data.ticks.length;
  return data;
}

const HINGES = [
  ['elbow_L', 'upperarm_L', 'forearm_L', 'hand_L'], ['elbow_R', 'upperarm_R', 'forearm_R', 'hand_R'],
  ['knee_L', 'thigh_L', 'calf_L', 'foot_L'], ['knee_R', 'thigh_R', 'calf_R', 'foot_R']];

// Flex of a hinge (0 is straight) and its bend axis in the upper bone's frame.
function hinge(d, t, [, a, b, c]) {
  const upper = sub(d.p(t, b), d.p(t, a)), lower = sub(d.p(t, c), d.p(t, b));
  const flex = angle(upper, lower);
  const axis = rotate(conj(d.w(t, a)), unit(cross(upper, lower)));
  return { flex, axis };
}

// The usual hinge axis of each joint, taken from every clearly bent frame.
function hingeAxes(dirs, names) {
  const sum = HINGES.map(() => [0, 0, 0]);
  for (const dir of dirs) for (const name of names[dir]) {
    const d = load(dir, name);
    for (let t = 0; t < d.n; t += 3) HINGES.forEach((joint, k) => {
      const h = hinge(d, t, joint);
      if (h.flex > 40 && h.flex < 150) sum[k] = add(sum[k], h.axis);
    });
  }
  return sum.map(unit);
}

// A weapon is in the hands, not stowed.
const held = s => s.draw > .05 && s.item > 0;

// What the runner is doing on a tick, for reports.
function label(s) {
  const out = [];
  if (s.vaultTime < .96) out.push('vault' + (s.vaultStyle || s.vaultOnto || '') + ' ' + s.vaultTime.toFixed(2));
  if (s.action) out.push(['', 'reach', 'hang', 'lower', 'wall', 'up', 'swing', 'ledgejump', 'climb', 'passage'][s.action]);
  if (s.impact) out.push(['', 'soft', 'deep', 'roll', 'shoulder', 'hard', 'precision', 'stumble'][s.impact]);
  if (s.y > .02 && !s.action && !(s.vaultTime < .96)) out.push('air');
  if (s.slide > .5) out.push('slide'); else if (s.crouch > .5) out.push('crouch');
  if (held(s)) out.push('item' + s.item + (s.reload ? ' reload' : s.focus > .5 ? ' aim' : ''));
  if (s.fall) out.push('hit');
  if (!out.length) out.push(s.run > .5 ? 'run' : s.jog > .5 ? 'jog' : s.speed > .2 ? 'walk' : 'stand');
  return out.join(' ');
}

function measure(d, axes, rest) {
  const n = d.n, T = d.ticks, result = {};
  // Every tick's value, for --changed. Not written out with the results.
  const raw = { change: [], slid: {}, depth: {}, flex: {}, wrist: {} };
  Object.defineProperty(result, 'raw', { value: raw });
  const name = t => label(d.state[t]);
  const rootMoves = t => t > 0 && length(sub(d.root[t].slice(0, 3), d.root[t - 1].slice(0, 3))) * HZ > .2;

  // POPS
  const omega = d.bones.map(bone => T.map((_, t) => t ? mul(turn(d.q(t - 1, bone), d.q(t, bone)), HZ) : [0, 0, 0]));
  const speed = omega.map(list => list.map(length));
  // How far the furthest joint below a bone travels against the root in that tick.
  const jump = (t, j) => {
    let most = 0;
    d.bones.forEach((bone, k) => {
      let up = k;
      while (up >= 0 && up !== j) up = d.parents[up];
      if (up === j) most = Math.max(most, length(sub(sub(d.p(t, bone), d.p(t - 1, bone)),
        sub(d.root[t].slice(0, 3), d.root[t - 1].slice(0, 3)))));
    });
    return Math.round(most * 100);
  };
  const pops = [];
  d.bones.forEach((bone, j) => {
    const change = omega[j].map((w, t) => t > 1 ? length(sub(w, omega[j][t - 1])) : 0);
    raw.change[j] = change;
    for (let t = 2; t < n; t++) {
      if (change[t] < 250) continue;
      const near = [];
      for (let k = Math.max(2, t - 6); k <= Math.min(n - 1, t + 6); k++) if (k !== t) near.push(change[k]);
      if (change[t] > 3 * median(near)) pops.push({ bone, tick: T[t], change: Math.round(change[t]), cm: jump(t, j), state: name(t) });
    }
  });
  pops.sort((a, b) => b.change - a.change);
  raw.pops = pops;
  result.popCount = pops.length;
  result.pops = pops.slice(0, 8);

  // HIPS and HEAD acceleration, relative to the root and in the world.
  for (const bone of ['hips', 'head']) {
    const rel = t => sub(d.p(t, bone), d.root[t].slice(0, 3));
    const list = [];
    for (let t = 1; t < n - 1; t++) {
      const a = mul(add(sub(rel(t + 1), mul(rel(t), 2)), rel(t - 1)), HZ * HZ);
      const w = mul(add(sub(d.p(t + 1, bone), mul(d.p(t, bone), 2)), d.p(t - 1, bone)), HZ * HZ);
      list.push({ tick: T[t], accel: round(length(a)), vertical: round(a[1]), horizontal: round(Math.hypot(a[0], a[2])),
        world: round(length(w)), state: name(t) });
    }
    list.sort((a, b) => b.accel - a.accel);
    result[bone] = list.slice(0, 5);
  }

  // FOOT SLIDE on grounded ticks. Slides and crawls move the feet on purpose.
  const grounded = t => Math.abs(d.state[t].y) < .03 && (d.state[t].action === 0 || d.state[t].action === 9)
    && d.state[t].vaultTime >= .96 && d.state[t].slide < .1 && d.state[t].passage !== 3 && d.state[t].passage !== 5;
  const slides = [];
  let slid = 0, contactTicks = 0;
  for (const side of ['L', 'R']) {
    const low = T.map((_, t) => Math.min(d.p(t, 'foot_' + side)[1], d.p(t, 'toe_' + side)[1]) - d.state[t].groundY);
    const floor = low.map((_, t) => {
      let m = Infinity;
      for (let k = Math.max(0, t - 30); k <= Math.min(n - 1, t + 30); k++) if (grounded(k)) m = Math.min(m, low[k]);
      return m;
    });
    const contact = t => t > 0 && grounded(t) && grounded(t - 1) && low[t] <= floor[t] + .025
      && Math.abs(low[t] - low[t - 1]) * HZ < .15;
    const pace = t => {
      const step = sub(d.p(t, 'toe_' + side), d.p(t - 1, 'toe_' + side));
      return Math.hypot(step[0], step[2]) * HZ;
    };
    raw.slid[side] = T.map(() => 0);
    for (const [a, b] of spans(n, contact)) {
      let dist = 0, peak = 0;
      for (let t = a; t <= b; t++) { raw.slid[side][t] = pace(t) / HZ; dist += pace(t) / HZ; peak = Math.max(peak, pace(t)); }
      slid += dist;
      contactTicks += b - a + 1;
      if (dist > .02) slides.push({ foot: side, from: T[a], to: T[b], metres: round(dist, 3), peak: round(peak, 2), state: name(a) });
    }
  }
  slides.sort((a, b) => b.metres - a.metres);
  raw.slides = slides;
  result.slide = { metres: round(slid, 3), contactTicks, worst: slides.slice(0, 5) };

  // LIMITS
  result.limits = {};
  HINGES.forEach((joint, k) => {
    const flex = T.map((_, t) => {
      const h = hinge(d, t, joint);
      return h.flex > 5 && dot(h.axis, axes[k]) < -.5 ? -h.flex : h.flex;
    });
    raw.flex[joint[0]] = flex;
    let min = 0, max = 0;
    flex.forEach((f, t) => { if (f < flex[min]) min = t; if (f > flex[max]) max = t; });
    const locked = spans(n, t => Math.abs(flex[t]) < 4).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
    const backTicks = flex.filter(f => f < -5).length;
    result.limits[joint[0]] = { min: round(flex[min]), minTick: T[min], max: round(flex[max]), maxTick: T[max],
      locked: locked ? locked[1] - locked[0] + 1 : 0, lockedFrom: locked ? T[locked[0]] : null, backTicks };
  });
  const extreme = (value, baseline = 0) => {
    let lo = Infinity, hi = -Infinity, loT = 0, hiT = 0;
    for (let t = 0; t < n; t++) {
      const v = value(t) - baseline;
      if (v < lo) { lo = v; loT = t; }
      if (v > hi) { hi = v; hiT = t; }
    }
    return { min: round(lo), minTick: T[loT], minState: name(loT), max: round(hi), maxTick: T[hiT], maxState: name(hiT) };
  };
  for (const side of ['L', 'R']) {
    const wrist = raw.wrist[side] = T.map((_, t) => angle(sub(d.p(t, 'hand_' + side), d.p(t, 'forearm_' + side)),
      sub(d.p(t, 'middle_01_' + side), d.p(t, 'hand_' + side))));
    result.limits['wrist_' + side] = extreme(t => wrist[t]);
    result.limits['ankle_' + side] = extreme(t => angle(sub(d.p(t, 'foot_' + side), d.p(t, 'calf_' + side)),
      sub(d.p(t, 'toe_' + side), d.p(t, 'foot_' + side))), rest.ankle[side]);
  }
  for (const bone of ['neck', 'head', 'chest', 'spine']) {
    result.limits[bone] = extreme(t => length(turn(rest.quat[bone], d.q(t, bone))));
  }

  // DEAD upper body while travelling or airborne.
  const upper = d.bones.map((bone, j) => UPPER.test(bone) ? j : -1).filter(j => j >= 0);
  const dead = t => t > 0 && (rootMoves(t) || d.state[t].y > .05) && upper.every(j => speed[j][t] < 4);
  result.dead = spans(n, dead).filter(([a, b]) => b - a + 1 >= 18)
    .map(([a, b]) => ({ from: T[a], to: T[b], ticks: b - a + 1, state: name(a) })).sort((a, b) => b.ticks - a.ticks);
  result.still = d.bones.filter((bone, j) => Math.max(...speed[j].slice(1)) < 1);

  // TWINNING of the two arms in the body frame.
  const arms = T.map((_, t) => {
    const up = unit(sub(d.p(t, 'neck'), d.p(t, 'spine')));
    let lat = sub(d.p(t, 'upperarm_L'), d.p(t, 'upperarm_R'));
    lat = unit(sub(lat, mul(up, dot(lat, up))));
    const front = cross(lat, up);
    return ['L', 'R'].map((side, k) => {
      const arm = unit(sub(d.p(t, 'forearm_' + side), d.p(t, 'upperarm_' + side)));
      return { swing: Math.atan2(dot(arm, front), -dot(arm, up)) * DEG,
        out: Math.asin(Math.max(-1, Math.min(1, dot(arm, lat) * (k ? -1 : 1)))) * DEG,
        flex: hinge(d, t, HINGES[k]).flex };
    });
  });
  const wrap = a => Math.abs(((a % 360) + 540) % 360 - 180);
  const gap = t => Math.max(wrap(arms[t][0].swing - arms[t][1].swing), Math.abs(arms[t][0].out - arms[t][1].out),
    Math.abs(arms[t][0].flex - arms[t][1].flex));
  const free = t => {
    const s = d.state[t];
    return !s.action && s.vaultTime >= .96 && !held(s) && !s.tideGrip;
  };
  const twins = spans(n, t => free(t) && gap(t) < 6).filter(([a, b]) => b - a + 1 >= 12)
    .map(([a, b]) => ({ from: T[a], to: T[b], ticks: b - a + 1, state: name(a),
      moving: rootMoves(a + 1 < n ? a + 1 : a) || d.state[a].y > .05 }));
  twins.sort((a, b) => b.moving - a.moving || b.ticks - a.ticks);
  const corr = (x, y) => {
    const mx = x.reduce((s, v) => s + v, 0) / x.length, my = y.reduce((s, v) => s + v, 0) / y.length;
    let xy = 0, xx = 0, yy = 0;
    x.forEach((v, i) => { xy += (v - mx) * (y[i] - my); xx += (v - mx) ** 2; yy += (y[i] - my) ** 2; });
    return xx > 1 && yy > 1 ? round(xy / Math.sqrt(xx * yy), 2) : null;
  };
  result.twin = { swingCorrelation: corr(arms.map(a => a[0].swing), arms.map(a => a[1].swing)),
    ticks: twins.reduce((s, v) => s + v.ticks, 0),
    movingTicks: twins.filter(v => v.moving).reduce((s, v) => s + v.ticks, 0), spans: twins.slice(0, 5) };

  // SELF-CONTACT between forearm or hand capsules and the body.
  const between = (p1, q1, p2, q2) => {
    // Closest distance of two segments.
    const u = sub(q1, p1), v = sub(q2, p2), w = sub(p1, p2);
    const a = dot(u, u), b = dot(u, v), c = dot(v, v), e = dot(u, w), f = dot(v, w);
    const clamp = x => Math.max(0, Math.min(1, x));
    const den = a * c - b * b;
    let s = den > 1e-9 ? clamp((b * f - c * e) / den) : 0;
    let k = c > 1e-9 ? (b * s + f) / c : 0;
    if (k < 0 || k > 1) { k = clamp(k); s = a > 1e-9 ? clamp((b * k - e) / a) : 0; }
    return length(sub(add(p1, mul(u, s)), add(p2, mul(v, k))));
  };
  const contacts = {};
  for (let t = 0; t < n; t++) {
    const P = bone => d.p(t, bone);
    const crown = add(P('head'), rotate(d.w(t, 'head'), [0, .1, 0]));
    const body = [['torso', P('spine1'), P('chest'), .115], ['chest', P('chest'), P('neck'), .10],
      ['pelvis', P('thigh_L'), P('thigh_R'), .085], ['head', P('head'), crown, .085],
      ['thigh_L', P('thigh_L'), P('calf_L'), .07], ['thigh_R', P('thigh_R'), P('calf_R'), .07]];
    for (const side of ['L', 'R']) {
      const elbow = P('forearm_' + side), wrist = P('hand_' + side);
      const tip = add(wrist, mul(sub(P('middle_01_' + side), wrist), 1.5));
      // The first third of the forearm sits against the upper arm at the elbow.
      const limbs = [['forearm', add(elbow, mul(sub(wrist, elbow), .33)), wrist, .035], ['hand', wrist, tip, .03]];
      for (const [limb, a, b, r] of limbs) for (const [part, c, e, radius] of body) {
        const depth = r + radius - between(a, b, c, e);
        const key = limb + '_' + side + ' in ' + part;
        if (depth > 0) (raw.depth[key] ??= T.map(() => 0))[t] = depth;
        if (depth <= .02) continue;
        const hit = contacts[key] ??= { pair: key, depth: 0, tick: 0, ticks: 0, state: '' };
        hit.ticks++;
        if (depth > hit.depth) Object.assign(hit, { depth: round(depth, 3), tick: T[t], state: name(t) });
      }
    }
  }
  result.contacts = Object.values(contacts).sort((a, b) => b.depth - a.depth).slice(0, 6);

  // TIMING: peak angular speed down each chain within each action.
  const world = bone => T.map((_, t) => t ? length(turn(d.w(t - 1, bone), d.w(t, bone))) * HZ : 0);
  const chains = { trunk: ['hips', 'chest', 'head'], armL: ['upperarm_L', 'forearm_L', 'hand_L'], armR: ['upperarm_R', 'forearm_R', 'hand_R'] };
  const track = {};
  for (const bone of chains.trunk) track[bone] = world(bone);
  for (const bone of [...chains.armL, ...chains.armR]) track[bone] = speed[d.bones.indexOf(bone)];
  const phase = t => {
    const s = d.state[t];
    return [s.action, s.vaultTime < .96 ? 'v' : '', s.impact, s.y > .02 ? 'air' : '', s.slide > .5 ? 'slide' : ''].join();
  };
  const timing = [];
  for (let a = 0, b = 1; b <= n; b++) {
    if (b < n && phase(b) === phase(a)) continue;
    if (b - a >= 10 && phase(a) !== '0,,0,,') {
      const row = { from: T[a], to: T[b - 1], state: name(a) };
      for (const [chain, bones] of Object.entries(chains)) {
        row[chain] = bones.map(bone => {
          let best = a;
          for (let t = a; t < b; t++) if (track[bone][t] > track[bone][best]) best = t;
          return T[best];
        });
      }
      timing.push(row);
    }
    a = b;
  }
  const peaks = timing.flatMap(row => [row.trunk, row.armL, row.armR]);
  result.timing = { actions: timing,
    together: peaks.length ? round(peaks.filter(p => Math.max(...p) - Math.min(...p) <= 1).length / peaks.length, 2) : null };
  result.ticks = n;
  return result;
}

const flags = process.argv.slice(2).filter(a => a.startsWith('--'));
const dirs = process.argv.slice(2).filter(a => !a.startsWith('--')).map(d => d.replace(/\/$/, ''));
const changedOnly = flags.includes('--changed');
if (!dirs.length || dirs.length > 2 || flags.length > Number(changedOnly) || (changedOnly && dirs.length !== 2))
  throw Error('Usage: motion-metrics.mjs <captureDir> [<captureDirB>] | --changed <before> <after>');
const names = Object.fromEntries(dirs.map(dir => [dir, readdirSync(dir).filter(f => f.endsWith('.joints.json'))
  .map(f => f.slice(0, -'.joints.json'.length)).sort()]));
for (const dir of dirs) if (!names[dir].length) throw Error('No joints.json in ' + dir);

// Rest pose: the standing first tick of the idle route (or of the first route).
function restPose(dir) {
  const route = load(dir, names[dir].includes('idle') ? 'idle' : names[dir][0]);
  const rest = { quat: {}, ankle: {} };
  for (const bone of ['neck', 'head', 'chest', 'spine']) rest.quat[bone] = route.q(0, bone);
  for (const side of ['L', 'R']) rest.ankle[side] = angle(sub(route.p(0, 'foot_' + side), route.p(0, 'calf_' + side)),
    sub(route.p(0, 'toe_' + side), route.p(0, 'foot_' + side)));
  return rest;
}

// --changed: how far the pose moved on each route and which faults are new or worse.
// Below these the captures are the same: rounding in the files is far smaller.
const SAME_CM = .05, SAME_DEG = .5, MOVED_CM = .5, ROOT_MM = 1;

// Spans of indices as ticks, joining gaps of a tick or two.
function tickSpans(ticks, list, most = 8) {
  const out = [];
  for (const i of [...list].sort((a, b) => a - b)) {
    const last = out.at(-1);
    if (last && i - last[1] <= 3) last[1] = i;
    else out.push([i, i]);
  }
  const text = out.slice(0, most).map(([a, b]) => 't' + ticks[a] + (b > a ? '-' + ticks[b] : ''));
  if (out.length > most) text.push('+' + (out.length - most) + ' more');
  return text.join(' ');
}

function pose(a, b) {
  const n = Math.min(a.n, b.n), out = { cm: 0, bone: '', tick: 0, deg: 0, degBone: '', degTick: 0, rootMm: 0, rootTick: 0, yaw: 0, moved: [] };
  if (a.bones.join() !== b.bones.join()) throw Error('The captures have different bones');
  out.ticksDiffer = a.ticks.join() !== b.ticks.join();
  for (let t = 0; t < n; t++) {
    const from = a.root[t], to = b.root[t], shift = sub(to, from);
    const off = length(shift) * 1000;
    if (off > out.rootMm) Object.assign(out, { rootMm: off, rootTick: a.ticks[t] });
    out.yaw = Math.max(out.yaw, Math.abs(Math.atan2(Math.sin(to[3] - from[3]), Math.cos(to[3] - from[3]))) * DEG);
    let moved = false;
    a.bones.forEach((bone, j) => {
      const p = a.pos[t], q = b.pos[t];
      const cm = 100 * Math.hypot(q[j * 3] - p[j * 3] - shift[0], q[j * 3 + 1] - p[j * 3 + 1] - shift[1],
        q[j * 3 + 2] - p[j * 3 + 2] - shift[2]);
      if (cm > MOVED_CM) moved = true;
      if (cm > out.cm) Object.assign(out, { cm, bone, tick: a.ticks[t] });
      let along = 0, aa = 0, bb = 0;
      for (let k = j * 4; k < j * 4 + 4; k++) {
        along += a.quat[t][k] * b.quat[t][k];
        aa += a.quat[t][k] ** 2;
        bb += b.quat[t][k] ** 2;
      }
      const deg = 2 * Math.acos(Math.min(1, Math.abs(along) / Math.sqrt(aa * bb))) * DEG;
      if (deg > out.deg) Object.assign(out, { deg, degBone: bone, degTick: a.ticks[t] });
    });
    if (moved) out.moved.push(t);
  }
  return out;
}

// Only what the second capture does worse than the first, tick by tick.
function worse(a, b, before, after) {
  const A = before.raw, B = after.raw, T = b.ticks, lines = [];
  const at = tick => T.indexOf(tick);
  const list = (kind, items) => {
    items.sort((x, y) => y.score - x.score);
    if (items.length) lines.push(kind + ': ' + items.slice(0, 4).map(i => i.text).join('; ') +
      (items.length > 4 ? '; +' + (items.length - 4) + ' more' : ''));
  };

  // Several bones or ticks of one event make one item.
  const pops = [];
  for (const p of B.pops) {
    const t = at(p.tick), j = b.bones.indexOf(p.bone);
    const was = Math.max(0, ...(A.change[j]?.slice(Math.max(0, t - 2), t + 3) ?? []));
    if (p.change <= Math.max(was * 1.2, was + 60)) continue;
    const same = pops.find(k => Math.abs(k.tick - p.tick) <= 6);
    if (same) { same.bones.add(p.bone); continue; }
    pops.push({ tick: p.tick, score: p.change, bones: new Set([p.bone]),
      head: 't' + p.tick + ' ' + p.bone + ' ' + p.change + ' deg/s ' + p.cm + ' cm (was ' + Math.round(was) + ')' });
  }
  list('pop', pops.map(p => ({ score: p.score, text: p.head + (p.bones.size > 1 ? ' and ' + (p.bones.size - 1) + ' more bone' + (p.bones.size > 2 ? 's' : '') : '') })));

  list('foot slide', B.slides.flatMap(s => {
    const was = A.slid[s.foot].slice(at(s.from), at(s.to) + 1).reduce((sum, v) => sum + v, 0);
    return s.metres > was + .02 ? [{ score: s.metres - was,
      text: s.foot + ' t' + s.from + '-' + s.to + ' ' + s.metres + ' m (was ' + round(was, 3) + ')' }] : [];
  }));

  // Ticks where test holds, the worst value there and what the first capture had.
  const where = (values, test, rank) => {
    const hit = [];
    let top = -1;
    values.forEach((v, t) => {
      if (!test(v, t)) return;
      hit.push(t);
      if (top < 0 || rank(v) > rank(values[top])) top = t;
    });
    return top < 0 ? null : { hit, top };
  };
  list('self-contact', Object.entries(B.depth).flatMap(([pair, depth]) => {
    const old = t => A.depth[pair]?.[t] ?? 0;
    const found = where(depth, (v, t) => v > .02 && v > old(t) + .01, v => v);
    return found ? [{ score: depth[found.top], text: pair + ' ' + round(depth[found.top] * 100) + ' cm (was ' +
      round(old(found.top) * 100) + ') ' + tickSpans(T, found.hit, 3) }] : [];
  }));
  list('backwards', Object.entries(B.flex).flatMap(([joint, flex]) => {
    const found = where(flex, (v, t) => v < -5 && v < (A.flex[joint][t] ?? 0) - 3, v => -v);
    return found ? [{ score: -flex[found.top], text: joint + ' ' + round(flex[found.top]) + ' deg (was ' +
      round(A.flex[joint][found.top] ?? 0) + ') ' + tickSpans(T, found.hit, 3) }] : [];
  }));
  list('wrist > 65', Object.entries(B.wrist).flatMap(([side, bend]) => {
    const found = where(bend, (v, t) => v > 65 && v > (A.wrist[side][t] ?? 0) + 2, v => v);
    return found ? [{ score: bend[found.top], text: side + ' ' + round(bend[found.top]) + ' deg (was ' +
      round(A.wrist[side][found.top] ?? 0) + ') ' + tickSpans(T, found.hit, 3) }] : [];
  }));
  return lines;
}

function changed(beforeDir, afterDir) {
  const file = (dir, name) => readFileSync(dir + '/' + name + '.joints.json');
  const shared = names[afterDir].filter(name => names[beforeDir].includes(name));
  if (!shared.length) throw Error('No route is in both captures');
  let axes, rest, same = 0, rootBad = 0, faulty = 0;
  const rows = [];
  for (const name of shared) {
    if (file(beforeDir, name).equals(file(afterDir, name))) { same++; continue; }
    const a = load(beforeDir, name), b = load(afterDir, name), m = pose(a, b);
    if (!m.ticksDiffer && m.cm <= SAME_CM && m.deg <= SAME_DEG && m.rootMm <= SAME_CM * 10 && m.yaw <= SAME_DEG) { same++; continue; }
    axes ??= hingeAxes([beforeDir], names);
    rest ??= restPose(beforeDir);
    const lines = worse(a, b, measure(a, axes, rest), measure(b, axes, rest));
    const bad = m.ticksDiffer || m.rootMm > ROOT_MM;
    if (bad) rootBad++;
    if (lines.length) faulty++;
    rows.push([name, m.cm > SAME_CM ? round(m.cm) + ' cm ' + m.bone + ' t' + m.tick : '-',
      m.deg > SAME_DEG ? round(m.deg) + ' deg ' + m.degBone + ' t' + m.degTick : '-',
      (bad ? 'ROOT DIFFERS ' : '') + round(m.rootMm) + ' mm' + (bad ? ' t' + m.rootTick : '') +
        (m.yaw > SAME_DEG ? ', yaw ' + round(m.yaw) + ' deg' : '') +
        (m.ticksDiffer ? ', TICKS ' + a.n + ' -> ' + b.n : ''),
      tickSpans(a.ticks, m.moved) || '-', lines]);
  }
  if (rows.length) {
    const head = ['route', 'max move', 'max joint turn', 'root', 'ticks moved > ' + MOVED_CM + ' cm'];
    const width = head.slice(0, -1).map((h, k) => Math.max(h.length, ...rows.map(r => r[k].length)));
    const line = cells => cells.map((c, k) => k < width.length ? c.padEnd(width[k]) : c).join('  ');
    console.log(line(head));
    for (const row of rows) {
      console.log(line(row.slice(0, -1)));
      for (const text of row.at(-1)) console.log('    new/worse ' + text);
    }
  }
  console.log(same + ' routes unchanged');
  console.log(rows.length + ' changed, ' + faulty + ' with new or worse faults, ' + rootBad + ' with a different root path');
  for (const [dir, other, text] of [[beforeDir, afterDir, 'not captured'], [afterDir, beforeDir, 'without a baseline']]) {
    const only = names[dir].filter(name => !names[other].includes(name));
    if (only.length) console.log(only.length + ' routes ' + text + (only.length > 10 ? '' : ': ' + only.join(' ')));
  }
  return rootBad ? 1 : 0;
}

if (changedOnly) process.exit(changed(...dirs));

const rest = restPose(dirs[0]);
// Both captures are judged against the hinge axes of the first.
const axes = hingeAxes([dirs[0]], names);
const results = dirs.map(dir => Object.fromEntries(names[dir].map(name => [name, measure(load(dir, name), axes, rest)])));

// The numbers compared between two captures; lower is better for all but the last.
function summary(r) {
  const L = r.limits;
  return {
    pops: r.popCount,
    worstPop: r.pops[0]?.change ?? 0,
    hipsAccel: r.hips[0]?.accel ?? 0,
    headAccel: r.head[0]?.accel ?? 0,
    slideM: r.slide.metres,
    wristMax: Math.max(L.wrist_L.max, L.wrist_R.max),
    backTicks: HINGES.reduce((s, [k]) => s + L[k].backTicks, 0),
    locked: Math.max(...HINGES.map(([k]) => L[k].locked)),
    deadTicks: r.dead.reduce((s, v) => s + v.ticks, 0),
    twinTicks: r.twin.movingTicks,
    penetration: r.contacts[0]?.depth ?? 0,
    together: r.timing.together
  };
}
const columns = Object.keys(summary(Object.values(results[0])[0]));
const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|',
  ...rows.map(row => '| ' + row.join(' | ') + ' |')].join('\n');

// The 25 worst items overall, with a fixed share for each kind of fault.
// Several joints or ticks of one event count once.
function worst(set) {
  const all = Object.entries(set);
  const pick = (count, list) => {
    const kept = [];
    for (const item of list.sort((a, b) => b.score - a.score)) {
      const same = kept.find(k => k.route === item.route && Math.abs(k.tick - item.tick) <= 6);
      if (same) { same.also?.add(item.bone); continue; }
      kept.push(item);
    }
    return kept.slice(0, count);
  };
  return [
    ...pick(9, all.flatMap(([route, r]) => r.pops.map(p => ({ score: p.change * (1 + p.cm / 20), kind: 'pop', route,
      tick: p.tick, bone: p.bone, also: new Set(), pop: p })))).map(w => ({ ...w,
      text: w.bone + ' angular velocity changes ' + w.pop.change + ' deg/s in one tick, moving ' + w.pop.cm + ' cm' +
        ([...w.also].filter(b => b !== w.bone).length ? ', with ' + [...w.also].filter(b => b !== w.bone).join(' ') : '') +
        ' (' + w.pop.state + ')' })),
    ...pick(4, all.flatMap(([route, r]) => r.slide.worst.map(s => ({ score: s.metres, kind: 'slide', route, tick: s.from,
      text: s.foot + ' toe slides ' + s.metres + ' m over t' + s.from + '-' + s.to + ', peak ' + s.peak + ' m/s (' + s.state + ')' })))),
    ...pick(4, all.flatMap(([route, r]) => r.contacts.map(c => ({ score: c.depth, kind: 'contact', route, tick: c.tick,
      text: c.pair + ' ' + round(c.depth * 100) + ' cm deep, ' + c.ticks + ' ticks (' + c.state + ')' })))),
    ...pick(3, all.flatMap(([route, r]) => ['hips', 'head'].flatMap(bone => r[bone].slice(0, 1).map(a => ({
      score: a.accel, kind: 'accel', route, tick: a.tick,
      text: bone + ' accelerates ' + a.accel + ' m/s2 against the root (' + a.state + ')' }))))),
    ...pick(3, all.flatMap(([route, r]) => ['wrist_L', 'wrist_R'].map(k => ({ score: r.limits[k].max, kind: 'wrist', route,
      tick: r.limits[k].maxTick, text: k + ' bent ' + r.limits[k].max + ' deg (' + r.limits[k].maxState + ')' })))),
    ...pick(1, all.flatMap(([route, r]) => HINGES.filter(([k]) => r.limits[k].backTicks).map(([k]) => ({
      score: r.limits[k].backTicks, kind: 'backwards', route, tick: r.limits[k].minTick,
      text: k + ' bends backwards for ' + r.limits[k].backTicks + ' ticks, to ' + r.limits[k].min + ' deg' })))),
    ...pick(1, all.flatMap(([route, r]) => r.dead.map(v => ({ score: v.ticks, kind: 'dead', route, tick: v.from,
      text: 'upper body frozen t' + v.from + '-' + v.to + ' (' + v.state + ')' })))),
    ...pick(1, all.flatMap(([route, r]) => r.twin.spans.filter(v => v.moving).map(v => ({ score: v.ticks, kind: 'twin', route,
      tick: v.from, text: 'arms mirror each other t' + v.from + '-' + v.to + ' (' + v.state + ')' }))))
  ];
}

const target = dirs.at(-1);
const md = ['# Motion metrics', ''];
if (dirs.length === 2) {
  const [a, b] = results, shared = Object.keys(a).filter(k => b[k]);
  const totals = Object.fromEntries(columns.map(c => [c, [0, 0]]));
  const rows = shared.map(route => {
    const before = summary(a[route]), after = summary(b[route]);
    return [route, ...columns.map(c => {
      totals[c][0] += before[c] ?? 0;
      totals[c][1] += after[c] ?? 0;
      if (before[c] === after[c]) return String(after[c]);
      return before[c] + ' -> ' + after[c];
    })];
  });
  md.push('Before: ' + dirs[0], 'After: ' + dirs[1], '', '## Totals', '',
    table(['metric', 'before', 'after', 'delta'], columns.map(c => [c, round(totals[c][0], 3), round(totals[c][1], 3),
      round(totals[c][1] - totals[c][0], 3)])), '', '## Per route', '', table(['route', ...columns], rows), '');
  const only = [...Object.keys(a).filter(k => !b[k]), ...Object.keys(b).filter(k => !a[k])];
  if (only.length) md.push('Routes in only one capture: ' + only.join(', '), '');
}

const set = results.at(-1);
md.push('## 25 worst items', '', table(['#', 'kind', 'route', 'tick', 'what'],
  worst(set).map((w, i) => [i + 1, w.kind, w.route, w.tick, w.text])), '');
md.push('## Route summary', '', table(['route', 'ticks', ...columns],
  Object.entries(set).map(([route, r]) => [route, r.ticks, ...columns.map(c => summary(r)[c])])), '');

for (const [route, r] of Object.entries(set)) {
  const L = r.limits;
  md.push('## ' + route, '');
  md.push('Pops (' + r.popCount + '): ' + (r.pops.map(p => p.bone + ' t' + p.tick + ' ' + p.change + ' deg/s ' + p.cm +
    ' cm [' + p.state + ']').join('; ') || 'none'));
  for (const bone of ['hips', 'head']) md.push('', bone + ' accel m/s2 (vert/horiz, world): ' +
    r[bone].map(a => 't' + a.tick + ' ' + a.accel + ' (' + a.vertical + '/' + a.horizontal + ', ' + a.world + ') [' + a.state + ']').join('; '));
  md.push('', 'Foot slide: ' + r.slide.metres + ' m over ' + r.slide.contactTicks + ' contact ticks. ' +
    r.slide.worst.map(s => s.foot + ' t' + s.from + '-' + s.to + ' ' + s.metres + ' m [' + s.state + ']').join('; '));
  md.push('', 'Flex (min..max, longest locked, backwards ticks): ' + HINGES.map(([k]) => k + ' ' + L[k].min + '..' + L[k].max +
    ', ' + L[k].locked + (L[k].lockedFrom === null ? '' : '@t' + L[k].lockedFrom) + ', ' + L[k].backTicks).join('; '));
  md.push('', 'Wrist max: L ' + L.wrist_L.max + ' t' + L.wrist_L.maxTick + (L.wrist_L.max > 65 ? ' FLAG' : '') +
    ', R ' + L.wrist_R.max + ' t' + L.wrist_R.maxTick + (L.wrist_R.max > 65 ? ' FLAG' : '') +
    '. Ankle from rest: L ' + L.ankle_L.min + '..' + L.ankle_L.max + ', R ' + L.ankle_R.min + '..' + L.ankle_R.max +
    '. From rest: neck ' + L.neck.max + ', head ' + L.head.max + ', chest ' + L.chest.max + ', spine ' + L.spine.max);
  md.push('', 'Dead upper body: ' + (r.dead.slice(0, 4).map(v => 't' + v.from + '-' + v.to + ' [' + v.state + ']').join('; ') || 'none') +
    '. Joints that never move: ' + (r.still.join(', ') || 'none'));
  md.push('', 'Arms: swing correlation ' + r.twin.swingCorrelation + ', mirrored ' + r.twin.ticks + ' ticks (' + r.twin.movingTicks +
    ' while moving). ' + r.twin.spans.map(v => 't' + v.from + '-' + v.to + ' [' + v.state + ']').join('; '));
  md.push('', 'Self-contact: ' + (r.contacts.map(c => c.pair + ' ' + round(c.depth * 100) + ' cm t' + c.tick + ' (' + c.ticks +
    ' ticks) [' + c.state + ']').join('; ') || 'none'));
  md.push('', 'Timing, peak ticks (hips/chest/head | L shoulder/elbow/wrist | R), together ' + r.timing.together + ': ' +
    (r.timing.actions.slice(0, 8).map(a => 't' + a.from + '-' + a.to + ' ' + a.state + ': ' + a.trunk.join('/') + ' | ' +
      a.armL.join('/') + ' | ' + a.armR.join('/')).join('; ') || 'no actions'), '');
}

writeFileSync(target + '/metrics.md', md.join('\n'));
writeFileSync(target + '/metrics.json', JSON.stringify(dirs.length === 2 ? { before: results[0], after: results[1] } : results[0]));
// The console gets the overview; per-route detail stays in the file.
console.log(md.slice(0, md.findIndex(line => line === '## Route summary')).join('\n'));
console.log('Wrote ' + target + '/metrics.md for ' + Object.keys(set).length + ' routes');
