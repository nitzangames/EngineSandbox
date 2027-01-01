// What the body does with a touchdown, laid over the finished pose: the shoes
// keep the spot they came down on, a running arrival absorbs without stopping
// its stride, and a stumble pitches after its own feet.
import * as THREE from 'three';
import { DEEP, HARD, PRECISION, ROLL, SHOULDER, SOFT, STUMBLE } from './traversal.js';
import { VAULT_END } from './vault.js';
import { JUMP_LOAD } from './walkerData.js';
import { impactWeight } from './parkourPose.js';

// Above this a touchdown keeps the stride instead of stopping on both feet.
export const RUNNING_TOUCH = 2.5;
// Falls slower than this are an ordinary jump, which its take already lands.
const HEAVY_TOUCH = 3;
// How far ahead of the lead foot's strike a running touchdown joins the cycle.
const TOUCH_LEAD = .05;
// Seconds a new jump takes to ease the landing away.
const LET_GO = .1;
const STAND = 1, RUN = 2;
const smooth = THREE.MathUtils.smoothstep, ease = THREE.MathUtils.smootherstep;
const bell = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));

export function createLandingPose({ legs, pelvis, spine, chest, neck, head, arms, tip, place, soles }) {
  const spots = legs.map(() => new THREE.Vector3()), wanted = legs.map(() => new THREE.Vector3());
  const shoes = legs.map(() => new THREE.Quaternion()), parent = new THREE.Quaternion();
  const point = new THREE.Vector3(), hip = new THREE.Vector3();
  const right = new THREE.Vector3(), forward = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let mode = 0, at = 0, fall = 0, span = .45, lead = 0, taken = false, kind = 0, latched = false;
  // How much of the landing still shows. A new jump eases it away.
  let shown = 1;
  // Part of a cycle the gait clock is turned by, so a stride can land on the
  // leading shoe. It eases away again while he runs on.
  let turn = 0;
  // How far each leg already reaches, so a held shoe never asks for more.
  const stretch = [0, 0], held = [0, 0];

  function end() { mode = 0; kind = 0; shown = 1; }

  // The shoes have just come down, `speedDown` m/s. The last shown pose is
  // still on the model.
  function touch(w, now, speedDown, model, contactOf) {
    end();
    if (w.impact === PRECISION) return 0;
    // Without an impact only a running release needs this. A jump with a take
    // of its own lands itself.
    if (!w.impact && (w.launchFoot || w.speed <= RUNNING_TOUCH || speedDown < HEAVY_TOUCH)) return 0;
    // A rolling body cannot wait for its shoes, so nothing holds them.
    if (w.impact === ROLL || w.impact === SHOULDER) return 0;
    kind = w.impact;
    mode = kind === HARD || kind === DEEP || w.speed <= RUNNING_TOUCH ? STAND : RUN;
    at = now; fall = speedDown; latched = false;
    span = w.impactDuration && w.impact ? w.impactDuration : .45;
    // A running jump's take already owns the legs and set the gait clock.
    taken = !!w.launchFoot;
    if (mode === RUN && !taken) {
      forward.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
      // The shoe about to touch: the lower one, else the one further ahead.
      let best = -Infinity;
      for (let i = 0; i < 2; i++) {
        const low = Math.max(0, (soles[i]?.() ?? w.groundY) - w.groundY);
        const along = legs[i].toe.getWorldPosition(point).sub(model.position).dot(forward);
        if (along - 6 * low > best) { best = along - 6 * low; lead = i; }
      }
      // Just short of the gait's own strike, so the shoe rolls on through it.
      turn = THREE.MathUtils.euclideanModulo(contactOf(lead) - TOUCH_LEAD - w.phase, 1);
    }
    return mode;
  }

  // The gait clock's offset for this tick.
  function clock(w, dt) {
    if (mode && kind === STUMBLE) {
      // Quick short catching steps under a body that has got ahead of them.
      const since = Math.min(1, w.impactTime / .5);
      turn = THREE.MathUtils.euclideanModulo(turn + 1.3 * dt * bell(since, 0, .15, .6, 1), 1);
    } else if (turn && !mode && !w.impact && dt > 0) {
      // Running jumps set the clock themselves, so they get it back at once.
      if (w.launchFoot && w.y > 0) turn = 0;
      else {
        const left = turn > .5 ? turn - 1 : turn;
        const rate = (w.launchFoot ? 1.5 : w.speed > .1 ? .25 : 2) * dt;
        turn = THREE.MathUtils.euclideanModulo(left - THREE.MathUtils.clamp(left, -rate, rate), 1);
        if (turn > 1 - 1e-9 || turn < 1e-9) turn = 0;
      }
    }
    return turn;
  }

  function apply(w, now, dt) {
    if (!mode) return;
    const s = now - at;
    if (w.y > .02 || w.action || w.vaultTime < VAULT_END || w.slide > 0 || w.narrow || s > Math.max(1.3 * span, .55)
      || (kind && w.impact && w.impact !== kind)) return end();
    // The next jump is loading. Its take plays, and this landing lets go.
    if (shown < 1 || (w.jumpTime <= JUMP_LOAD && s > .02)) {
      shown -= dt / LET_GO;
      if (shown <= 0) return end();
    }
    forward.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    right.set(forward.z, 0, -forward.x);
    if (!latched) {
      latched = true;
      for (let i = 0; i < 2; i++) legs[i].toe.getWorldPosition(spots[i]);
      if (mode === RUN && !taken) {
        // Hand the gait the spot, so it carries the stance on from there.
        const foot = legs[lead];
        foot.anchor.copy(spots[lead]);
        foot.contactYaw = w.yaw;
        foot.planted = foot.inStance = true;
        foot.contactBlend = foot.influence = 1;
        const other = legs[1 - lead];
        other.planted = other.inStance = false;
        other.contactBlend = other.influence = 0;
      }
    }
    const phase = s / span;
    for (let i = 0; i < 2; i++) {
      const leg = legs[i];
      let hold = 0, lift = 0;
      leg.toe.getWorldPosition(point);
      const dx = spots[i].x - point.x, dz = spots[i].z - point.z;
      if (mode === STAND) {
        // Stay down through the crouch and the rise, then step to the stance
        // one at a time once it has settled. Setting off takes the step at once.
        const start = i ? 1.06 : .9;
        const step = Math.max(smooth(phase, start, start + .22), smooth(w.speed, .15, 1.2));
        hold = 1 - step;
        lift = .06 * Math.sin(Math.PI * step) * Math.min(1, Math.hypot(dx, dz) / .06) * shown;
      }
      hold *= shown;
      const sole = (soles[i]?.() ?? w.groundY) - w.groundY;
      const want = wanted[i];
      leg.ankle.getWorldPosition(want);
      leg.ankle.getWorldQuaternion(shoes[i]);
      leg.hip.getWorldPosition(hip);
      stretch[i] = Math.max(.985 * (leg.thigh + leg.shin), hip.distanceTo(want));
      want.x += dx * hold;
      want.z += dz * hold;
      // A held shoe is on the floor, and no shoe goes through it.
      want.y -= Math.min(Math.max(sole, 0), .12) * hold * smooth(s, 0, .07);
      want.y += Math.max(-sole, 0) + lift;
      held[i] = hold;
    }
    const stumbling = kind === STUMBLE;
    let dip = 0, pitch = 0;
    if (mode === RUN && !stumbling) {
      const give = bell(s, -.02, .09, .1, .44) * shown;
      // The soft landing's own crouch already gives part of the depth.
      const own = kind === SOFT && w.impact ? .09 * impactWeight(w) : 0;
      dip = Math.max(0, (.03 + .13 * smooth(fall, 2.5, 6.5)) * give - own * shown);
      pitch = dip;
      for (let i = 0; i < 2; i++) tip(arms[i], right, -(i ? 1.4 : 2.4) * dip);
    }
    if (stumbling) {
      // The chest goes over the feet first, the head follows it and the eyes
      // come back up. He rises in two goes, one off each catching foot.
      const over = (.72 * bell(s, -.04, .15, .19, .42) + .28 * bell(s, 0, .16, .33, .66)) * shown;
      const late = bell(s, .02, .2, .24, .56) * shown;
      dip = .1 * over;
      pelvis.position.z += .06 * over;
      tip(pelvis, right, .32 * over);
      tip(spine, right, .39 * over);
      tip(chest, right, .27 * over);
      tip(neck, right, -.56 * over + .08 * late);
      tip(head, right, -.22 * over + .16 * late);
      // One arm throws down and ahead, the other flings out and back.
      const throwing = bell(s, -.02, .14, .2, .48) * shown, flung = bell(s, .05, .21, .29, .58) * shown;
      tip(arms[0], right, -1.25 * throwing);
      tip(arms[0], forward, .25 * throwing);
      tip(arms[1], forward, -1.15 * flung);
      tip(arms[1], right, .55 * flung);
      tip(chest, up, .16 * throwing - .1 * flung);
    } else if (pitch) {
      tip(spine, right, 1.5 * pitch);
      tip(chest, right, .7 * pitch);
      tip(neck, right, -1.1 * pitch);
      tip(head, right, -.5 * pitch);
    }
    // A held stance wider than the legs can stand in keeps the hips a little
    // lower until the shoes are collected.
    if (mode === STAND) for (let i = 0; i < 2; i++) {
      const leg = legs[i], want = wanted[i];
      leg.hip.getWorldPosition(hip);
      const long = .99 * (leg.thigh + leg.shin), across = Math.hypot(want.x - hip.x, want.z - hip.z);
      dip = Math.max(dip, (hip.y - want.y - Math.sqrt(Math.max(0, long * long - across * across))) * held[i]);
    }
    pelvis.position.y -= dip;
    for (let i = 0; i < 2; i++) {
      const leg = legs[i], want = wanted[i];
      // Never ask for more leg than there is.
      leg.hip.getWorldPosition(hip);
      const across = Math.hypot(want.x - hip.x, want.z - hip.z);
      const most = Math.sqrt(Math.max(0, stretch[i] ** 2 - (want.y - hip.y) ** 2));
      if (across > most && across > 0) {
        want.x = hip.x + (want.x - hip.x) * most / across;
        want.z = hip.z + (want.z - hip.z) * most / across;
      }
      leg.target.copy(want);
      place(leg, 0, w.yaw);
      // The hips may have tipped. The shoe stays as it was.
      leg.ankle.quaternion.copy(leg.ankle.parent.getWorldQuaternion(parent).invert().multiply(shoes[i]));
    }
  }

  return {
    touch, apply, clock,
    // A landing that keeps the stride plays the run, not the standing take.
    striding: w => mode === RUN && !taken && shown === 1 && w.y < .02,
    reset() { end(); turn = 0; latched = false; }
  };
}
