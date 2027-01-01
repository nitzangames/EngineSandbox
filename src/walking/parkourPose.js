import { HOIST, BEAM, WHEEL, RUNG, ROPE_STROKE } from './tideData.js';
import { contactSamples } from './shoes.js';
import * as THREE from 'three';
import { turnLift, TURN_END } from './wallTurn.js';
import { softReach } from './legReach.js';
import { CLIMB_GRIP_INSET, GRIP_MARGIN, MAX_CLIMB_RISE, VAULT_END } from './vault.js';
import { RADIUS } from './course.js';
import { isBeam } from './ground.js';
import { JUMP_END, JUMP_FLIGHT, JUMP_LOAD, JUMP_LAND, LANDING_LOOKAHEAD } from './jump.js';
import { balancingAfterJump, ROLL, SHOULDER, HARD, DEEP, SOFT, PRECISION, STUMBLE, WALL, UP, SWING, WALL_STRIDE, wallLift } from './traversal.js';

const ease = THREE.MathUtils.smootherstep;
// Seconds from a kick off a wall until the support shoe has let go.
const KICK_PUSH = .23;
// A step on a wall fits the leg, not the running stride: one cycle of the wall
// shoe in metres along the face, where its first plant is centred, and the
// share of the cycle, either side of the centre, that the toe stays down.
const STEP_SPAN = 1.15, FIRST_PLANT = .85, STANCE = .2;
// The wall shoe, `cycle` in strides with plants at half values. Planted, it
// drops back exactly as fast as the body goes on. In swing it leaves and lands
// at that speed, follows through behind, then reaches. `out` receives the plant
// it left or holds, the share of the way to the next, and how planted it is.
function wallStride(cycle, out, span = STEP_SPAN) {
  const from = Math.floor(cycle - .5 + STANCE), c = cycle - from - .5;
  const u = THREE.MathUtils.clamp((c - STANCE) / (1 - 2 * STANCE), 0, 1);
  const half = STANCE * span, run = -(1 - 2 * STANCE) * span;
  out.plant = from + .5;
  out.swing = u;
  out.forward = u ? -half * (1 - 3 * u * u + 2 * u * u * u) + half * u * u * (3 - 2 * u)
    + run * (u * (1 - u) * (1 - u) + u * u * (u - 1)) : -c * span;
  out.stance = 1 - ease(Math.min(c - STANCE, 1 - STANCE - c), 0, .2);
  return out;
}

// Toe-off follows the animated clip. The knees trade places on the
// ballistic clock, which can run much longer over a drop.
// A running flight planned shorter than this keeps its own arms and legs.
export const SHORT_HOP = .6;
export function jumpArmWeight(w) {
  if (!w.y || (!w.launchFoot && w.airSpeed < 0) || w.action || w.vaultTime < VAULT_END) return 0;
  return ease(w.jumpTime, JUMP_LOAD, JUMP_LOAD + (w.edgeLeap ? .115 : .185)) * ease(w.touchIn, .01, .21);
}

// The legs keep cycling under a running recovery. Fade back to a
// two-foot brace only when the impact actually brings us to a stop.
export function landingStride(w) {
  return w.impact === SOFT || w.impact === STUMBLE ? ease(w.speed, .12, 1.35) : 0;
}

// A heavy landing is taken in layers. The hips give from the contact tick,
// sink a little further while he breathes and drive up first. The chest
// (layer 1) folds and rises a beat behind them, and the head (layer 2) after
// the chest. A hard one is at full depth sooner: both palms take the floor.
const HEAVY = {
  [HARD]: { give: .18, lag: .03, base: 1, sink: .02, from: .25, rise: .55 },
  [DEEP]: { give: .22, lag: .055, base: .9, sink: .1, from: .12, rise: .46 }
};
function heavyWeight(w, layer = 0) {
  const { give, lag, base, sink, from, rise } = HEAVY[w.impact];
  const x = THREE.MathUtils.clamp((w.impactTime - lag * layer) / give, 0, 1);
  const start = layer ? 0 : .2;
  const down = start + (1 - start) * (1 - (1 - x) ** 2);
  const deeper = base + sink * THREE.MathUtils.smoothstep(w.impactTime, from, .55);
  return down * deeper * (1 - ease(w.impactTime / w.impactDuration, rise + .05 * layer, .9 + .05 * layer));
}

export function impactWeight(w) {
  if (!w.impact) return 0;
  const t = w.impactTime / w.impactDuration;
  // Start flexing at contact and spend the remainder rising out of it.
  if (w.impact === PRECISION && w.traversalVersion >= 11) {
    const flex = 1 - Math.max(0, 1 - t / .37) ** 2;
    return flex * (1 - ease(t, .32, 1));
  }
  // The running clip already compresses the receiving knee. Add only
  // a short flex at contact, then let the next leg come through upright.
  if (w.impact === SOFT && w.run) {
    const flex = ease(t,0,.18) * (1-ease(t,.18,.45));
    const settle = ease(t,0,.24) * (1-ease(t,.72,1));
    return settle * (1-w.run) + .22 * flex * w.run;
  }
  if (w.impact === SHOULDER && w.combatMoves) {
    // The contact flag can arrive one render fraction before the feet.
    if (w.y > 0) return 0;
    // The runner is already leaning in. Compress through the first quarter
    // of the roll and open the hips as the leading heel comes back down.
    return THREE.MathUtils.smoothstep(t, -.12, .32) * (1 - THREE.MathUtils.smoothstep(t, .66, 1));
  }
  // The contact flag can arrive one render fraction before the feet, and the
  // body is still in its flight pose then.
  if (w.y > 0 && (w.impact === HARD || w.impact === DEEP || w.impact === STUMBLE)) return 0;
  if (w.impact === HARD || w.impact === DEEP) return heavyWeight(w);
  // A trip is already on its way down as the shoes arrive.
  if (w.impact === STUMBLE) return THREE.MathUtils.smoothstep(t, -.1, .18) * (1 - ease(t, .72, 1));
  return ease(t, 0, .24) * (1 - ease(t, .72, 1));
}

export function createParkourPose(
  model,
  pelvis,
  spine,
  chest,
  neck,
  head,
  shoulders,
  elbows,
  legs,
  tip,
  place,
  { arms, palms, reachFree: reach, brace, gripBar, climbWrist, orientShoe, orientPalm, rollArm, rollPalm }
) {
  const across = new THREE.Vector3(),
    forward = new THREE.Vector3(),
    vertical = new THREE.Vector3(0, 1, 0),
    target = new THREE.Vector3(),
    anchor = new THREE.Vector3();
  const center = new THREE.Vector3(),
    saved = new THREE.Vector3(),
    vertex = new THREE.Vector3();
  const mesh = (model.getObjectByName('studio-runner') ?? model.getObjectByName('humanoid'));
  const collars = shoulders.map(shoulder => shoulder.parent);
  // The pendulum angle a moment ahead of (or behind) now.
  const swingShape = (w, lead) => THREE.MathUtils.clamp(w.swingAngle + w.swingRate * lead, -1.2, 1.2);
  const soles = legs.map(() => new THREE.Quaternion());
  const parent = new THREE.Quaternion(), turning = new THREE.Quaternion(), pivot = new THREE.Vector3();
  model.updateMatrixWorld(true);
  contactSamples(mesh);
  // Each shoe as it stands, against the body, to plant it flat on a wall.
  const flat = legs.map(leg => model.getWorldQuaternion(new THREE.Quaternion()).invert()
    .multiply(leg.ankle.getWorldQuaternion(new THREE.Quaternion())));
  const planted = new THREE.Quaternion(), planting = new THREE.Quaternion(), aligned = new THREE.Quaternion();
  const stride = { plant: 0, swing: 0, forward: 0, stance: 0 };

  function rollPose(w, weight) {
    const t = w.impactTime / w.impactDuration;
    const side = w.rollDirection < 0 ? -1 : 1;
    const tuck = ease(t, .14, .36) * (1 - ease(t, .57, .82));
    // Straighten the diagonal entry as contact travels across the back.
    const transfer = ease(t, .34, .62);
    const turn = weight * side * (1 - .62 * transfer);
    const plant = 1 - ease(t, .17, .29);
    const recover = ease(t, .48, .78);
    const unfold = ease(t, .41, .63) * (1 - ease(t, .70, .86));

    // Round the back and offer one shoulder, turning the chin away from it.
    pelvis.position.y -= .48 * weight;
    pelvis.position.z -= .09 * weight;
    tip(pelvis, forward, .18 * turn);
    tip(pelvis, across, .53 * weight);
    tip(spine, across, (.72 - .12 * transfer) * weight);
    tip(chest, across, .65 * weight);
    tip(chest, vertical, -.36 * turn);
    // The chin comes off the chest as soon as the back has cleared the floor.
    const look = ease(t, .56, .76);
    tip(neck, across, (.76 - .22 * recover - .5 * look) * weight);
    tip(neck, vertical, -.32 * turn);
    tip(head, across, (.4 - .1 * recover - .34 * look) * weight);
    // He drives out of it bent low, and only straightens over the first step.
    const drive = ease(t, .68, .84) * (1 - ease(t, .82, 1));
    tip(spine, across, .3 * drive);
    tip(chest, across, .22 * drive);
    tip(neck, across, -.34 * drive);
    pelvis.getWorldPosition(center);
    for (let i = 0; i < 2; i++) {
      const f = legs[i], sign = i ? -1 : 1;
      const lead = sign === side;
      // Keep each heel behind its own knee through inversion. Extend
      // the leg opposite the rolling shoulder for the first step out.
      const stride = (lead ? .11 : -.08) * recover - (lead ? .085 : .19) * tuck;
      // The knees stay inside the hands as the tuck opens.
      const narrow = ease(t, .26, .37) * (1 - ease(t, .44, .56));
      target.copy(center).addScaledVector(across, sign * (.15 - .042 * narrow)).addScaledVector(forward, stride);
      const length = f.thigh + f.shin;
      // Heels stay close to the hips through the inversion; no leg swings
      // out overhead. The rear foot reaches down first to drive up.
      target.y = THREE.MathUtils.lerp(w.groundY + .10, center.y - length * (lead ? .36 : .29), tuck);
      target.y += length * (lead ? .03 : -.2) * unfold;
      f.target.lerp(target, weight);
      place(f, weight, w.yaw + sign * (.19 - .33 * narrow) * weight);
      orientShoe(f, soles[i], .08, weight * tuck);
    }
    // Everything turns about the tucked mass once the limbs are set.
    pivot.copy(center).addScaledVector(forward, .115);
    // The entry keeps its pace. The way out comes over a little sooner, so the
    // chest is down over the feet as they take the weight.
    const u = Math.min(1, THREE.MathUtils.clamp((t - .11) / .78, 0, 1) + .07 * ease(t, .32, .84));
    const arc = u < .2 ? 2.5 * u * u : u > .8 ? .8 - 2.5 * (1 - u) ** 2 : u - .1;
    const angle = 2 * Math.PI * arc / .8;
    anchor.copy(across).addScaledVector(forward, -(.31 - .21 * transfer) * side).normalize();
    turning.setFromAxisAngle(anchor, -angle);
    const low = ease(t, .42, .70);
    for (let i = 0; i < 2; i++) {
      const sign = i ? -1 : 1, lead = sign === side;
      const gather = lead ? ease(t, .21, .51) : ease(t, .22, .46);
      // Plant, bend the supporting elbow and sweep the hand beside
      // the knee. The opposite hand balances outside the turn.
      target.copy(center).addScaledVector(across, sign * (.24 + .05 * gather))
        .addScaledVector(forward, (lead ? .48 : .44) - .32 * gather + .20 * recover);
      target.y -= .26;
      target.y += (w.groundY + .045 - target.y) * plant;
      // Coming off the back both hands go out ahead, close to the floor, and
      // stay there until he drives up. The point is set in the world, then
      // turned back by what the body has yet to turn.
      // On the way out the hands part, so the one that swings back passes
      // outside its own thigh.
      saved.copy(pivot).addScaledVector(across, sign * (.27 + (lead ? .65 : .18) * ease(t, .56, .82)))
        .addScaledVector(forward, .36 + (lead ? .2 : 0) * ease(t, .66, .8));
      saved.y = w.groundY + (lead ? .13 : .2);
      saved.sub(pivot).applyQuaternion(turning).add(pivot);
      target.lerp(saved, low);
      // Ease the hand in before the arm runs out, so the elbow never locks.
      shoulders[i].getWorldPosition(vertex);
      const far = target.distanceTo(vertex), from = .46;
      if (far > from) target.lerp(vertex, ease(t, .3, .5) * (1 - (from + .07 * (1 - Math.exp((from - far) / .07))) / far));
      rollArm(i, w, target, weight, .1 - .065 * ease(t,.22,.34));
    }
    // Rotate around the tucked mass. Floor fitting follows the changing
    // contact from the forearm to the shoulder, back, hip and heel.
    center.copy(pivot);
    saved.copy(center).sub(model.position);
    model.rotateOnWorldAxis(anchor, angle);
    model.position.copy(center).sub(saved.applyAxisAngle(anchor, angle));
    for (let i = 0; i < 2; i++) rollPalm(i, w, t, weight);
  }

  function landPose(w, weight) {
    const kind = w.impact;
    for (let i = 0; i < 2; i++) {
      legs[i].ankle.getWorldPosition(legs[i].target);
      legs[i].ankle.getWorldQuaternion(soles[i]);
    }
    if (kind === ROLL || kind === SHOULDER) {
      rollPose(w, weight);
      return;
    }
    // Absorb the impact over the supporting shoe without folding the
    // trailing knee into the ground during its passing step.
    weight *= 1 - landingStride(w) * (kind === STUMBLE ? .48 : .23);
    // Straight legs take the first of a heavy load before the knees go.
    if (kind === HARD || kind === DEEP) weight *= 1 - .6 * (1 - THREE.MathUtils.smoothstep(w.impactTime, 0, .07));
    // Fold through the hips so the hands can carry the load.
    // Keep both shoes on the ground and let the chest settle between the arms.
    const phase = w.impactTime / w.impactDuration;
    const heavy = kind === HARD || kind === DEEP;
    const trunk = heavy ? heavyWeight(w, 1) : weight, crown = heavy ? heavyWeight(w, 2) : weight;
    const brace = heavy ? weight : 0, fold = heavy ? trunk : 0, nod = heavy ? crown : 0;
    // Let the chin follow the ribs down, then look ahead while the
    // elbows are still taking weight. Release the palms after this lift.
    const look = brace * (.19 * ease(phase,.23,.58) - .115 * ease(phase,.07,.19) * (1 - ease(phase,.19,.38)));
    const depth = kind === SOFT ? .119 : kind === STUMBLE ? .26 : kind === PRECISION ? .37 : .48;
    // After a hard one the hips ease up first, ahead of the chest's rise.
    const squash = kind === HARD ? .06 * brace * (1 - ease(phase, .34, .58)) : 0;
    const dip = depth * weight + .045 * brace + squash;
    const chestDip = depth * trunk + .045 * fold, headDip = depth * crown + .045 * nod;
    // Held at the bottom, he breathes before he drives up.
    const held = heavy ? THREE.MathUtils.smoothstep(w.impactTime, .3, .46)
      * (1 - THREE.MathUtils.smoothstep(phase, HEAVY[kind].rise, HEAVY[kind].rise + .16)) : 0;
    const breath = held * Math.sin(2 * Math.PI * 1.5 * (w.impactTime - .3));
    pelvis.position.y += .012 * breath;
    tip(chest, across, -.045 * breath);
    pelvis.position.y -= dip;
    pelvis.position.z -= dip * 0.19;
    // A block stop sits the hips back to keep the weight over both shoes.
    if (kind === PRECISION) pelvis.position.z -= .12 * weight;
    const twist = kind === STUMBLE ? -0.26 : 0.08;
    tip(pelvis, forward, twist * weight * 0.56);
    tip(pelvis, across, chestDip * .84 + .39 * fold);
    tip(spine, across, chestDip * 1.05 + .15 * fold);
    tip(chest, across, chestDip * 0.41);
    tip(neck, across, headDip * -.68 - .25 * nod - .58 * look);
    tip(head, across, headDip * -0.44 - .42 * look);
    // The head is the last mass to arrive: it whips down after the hips
    // have stopped, then the eyes come back up.
    const whip = Math.sin(Math.PI * THREE.MathUtils.clamp((phase - .04) / .3, 0, 1)) ** 2
      * (heavy ? crown : kind === PRECISION ? 0 : .5 * weight)
      * (1 - landingStride(w));
    tip(neck, across, .24 * whip);
    tip(head, across, .2 * whip);
    // A heavy drop lands staggered. The right shoe takes the front and the
    // left knee sinks behind it, then the hips drive up through the front leg.
    const stagger = kind === HARD ? weight : kind === DEEP ? .5 * brace : 0;
    if (kind === HARD) pelvis.position.z += .05 * Math.sin(Math.PI * ease(phase, .6, .99));
    for (let i = 0; i < 2; i++) {
      const f = legs[i], side = i ? -1 : 1;
      // The shoes are already apart where they came down. The rear heel
      // stays up under its sinking knee.
      if (!i) f.target.y += .09 * stagger;
      place(f, weight, w.yaw + side * 0.22 * weight);
      f.ankle.quaternion.copy(f.ankle.parent.getWorldQuaternion(parent).invert().multiply(soles[i]));
      if (!i && stagger) tip(f.ankle, across, .5 * stagger);
      // A trip's arms are thrown by the landing layer.
      if (kind === STUMBLE) continue;
      if (kind === SOFT || kind === PRECISION) {
        // A standing drop lets the arms swing down and behind a beat late,
        // one a little further than the other.
        const swing = kind === SOFT ? (i ? .34 : .46) * (1 - landingStride(w))
          * ease(phase, .06 + .03 * i, .3) * (1 - ease(phase, .5, .92)) : 0;
        tip(shoulders[i], forward, side * (kind === SOFT ? .2 : .34) * weight);
        tip(shoulders[i], across, weight * -0.18 + swing);
      } else {
        const plant = i === 0 || kind === HARD;
        // For the one-handed catch, sweep the other arm outside the
        // knee to counterbalance the forward pitch of the chest.
        // fitLanding lifts the whole pose off the floor. Allow for its
        // clearance here so the flattened fingers stay down as the chest rises.
        const articulated = palms[i].fingers.length > 0;
        const pad = palms[i].thickness - (articulated ? .004 : 0);
        // Keep a little bend in the leading elbow through the push up.
        const reachZ = i ? .48 : articulated ? .495 : .525;
        // The free arm trails back and low, and settles after the hips stop.
        const settle = THREE.MathUtils.smoothstep(phase, .14, .46);
        target.set(w.x, w.groundY + (plant ? pad : .34 - .06 * settle), w.z)
          .addScaledVector(across, side * (plant ? .315 : .43))
          .addScaledVector(forward, plant ? reachZ : -.1);
        // The hands find the floor a beat after the shoes, the left first.
        // Start them where the falling arms left off, out ahead.
        let arrive = plant ? weight : trunk, down = 1;
        if (plant) {
          down = kind === HARD ? ease(phase, i ? .025 : 0, i ? .21 : .165) : ease(phase, 0, .3);
          arrive = 1 - THREE.MathUtils.smoothstep(phase, .57, 1);
          shoulders[i].getWorldPosition(anchor);
          anchor.addScaledVector(across, side * .31).addScaledVector(forward, .25);
          anchor.y -= .1 * i;
          target.lerp(anchor, 1 - down);
        }
        reach(i, w.yaw, target, arrive, plant ? -.1 - .6 * (1 - down) : -.45, plant && down === 1 ? w : undefined);
        if (plant && down < 1) orientPalm(w, i, down);
      }
    }
  }

  function fitLanding(w, settle=false) {
    if (!mesh?.isSkinnedMesh) return;
    model.updateMatrixWorld(true);
    let low = Infinity;
    for (const i of contactSamples(mesh).hull) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      low = Math.min(low, vertex.y);
    }
    const correction = w.groundY - low + 0.004;
    const roll = w.impact === ROLL || w.impact === SHOULDER;
    model.position.y += (settle || roll) ? correction : Math.max(correction, 0);
  }

  // A reach lines the elbow up with its hinge, which drops the forearm's own
  // roll in one tick however faint it is. Let the roll go with the reach.
  const ownUpper = new THREE.Quaternion(), ownFore = new THREE.Quaternion();
  function throwArm(i, yaw, point, blend, guide) {
    if (!blend) return;
    ownUpper.copy(shoulders[i].quaternion);
    ownFore.copy(elbows[i].quaternion);
    reach(i, yaw, point, blend, guide);
    const own = 1 - THREE.MathUtils.smoothstep(blend, 0, .35);
    shoulders[i].quaternion.slerp(ownUpper, own);
    elbows[i].quaternion.slerp(ownFore, own);
  }

  // Anticipate a catch with the upper body only. The traversal controller
  // still selects the face and owns the actual contacts. Fade at corners,
  // above a clear landing and below a lip that's still out of reach.
  function jumpReach(w, surfaces, t) {
    const weight = jumpArmWeight(w);
    if (!weight) return;
    const lateral = THREE.MathUtils.clamp((w.vx * across.x + w.vz * across.z) / 4, -1, 1);
    let gather = 0, nx = 0, nz = 0, gap = 0, press = 0, close = 0;
    for (const p of surfaces) {
      if (p.kind !== 'landing' || Math.min(p.w, p.front - p.back) < 2 * GRIP_MARGIN) continue;
      const rise = p.frontY - w.groundY - w.y;
      if (rise <= -1 || rise >= MAX_CLIMB_RISE + .15) continue;
      const dx = THREE.MathUtils.clamp(w.x, p.x - p.w / 2, p.x + p.w / 2) - w.x;
      const dz = THREE.MathUtils.clamp(w.z, p.back, p.front) - w.z;
      const distance = Math.hypot(dx, dz);
      if (distance < .05 || distance > 2.5) continue;
      const ahead = (dx * forward.x + dz * forward.z) / distance;
      const closing = (w.vx * dx + w.vz * dz) / distance;
      if (closing > 1) {
        // A deck still below the hands, that the fall will bring up to them.
        const wait = Math.max(0, distance - RADIUS) / closing;
        const meet = rise - w.verticalVelocity * wait + .5 * w.gravity * wait * wait;
        const amount = ease(ahead, .6, .9) * (1 - THREE.MathUtils.smoothstep(distance, 1.5, 2.5))
          * ease(meet, .4, .5) * (1 - ease(meet, .9, 1.1));
        if (amount > press) { press = amount; close = 1 - THREE.MathUtils.smoothstep(distance, .35, 1.2); }
      }
      if (rise <= .48 || distance > 2) continue;
      const amount = ease(ahead, .08, .57) * (1 - THREE.MathUtils.smoothstep(distance, .48, 2))
        * ease(rise, .48, .95) * (1 - ease(rise, MAX_CLIMB_RISE, MAX_CLIMB_RISE + .15));
      if (amount <= gather) continue;
      gather = amount;
      gap = distance;
      nx = dx / gap;
      nz = dz / gap;
      center.set(w.x + dx + nx * CLIMB_GRIP_INSET, p.frontY, w.z + dz + nz * CLIMB_GRIP_INSET);
    }
    lip = gather;
    // Short jumps keep the drive and float of the authored take. A ledge,
    // a long launch or a fast fall takes the wrists over from it.
    // Still aloft once the take has run out, or dropping fast, means a fall.
    const falling = Math.max(ease(w.airDuration, 1, 1.7), ease(w.fall, 2.4, 3.6),
      ease(w.jumpTime, JUMP_LOAD + JUMP_FLIGHT, JUMP_LOAD + JUMP_FLIGHT + .14));
    // A weapon drill stretches the running take, so trade its arms on the
    // arc itself and keep them opposite the legs on a long edge leap. A hop
    // is down again before a trade could finish, and would only undo it.
    const trade = w.launchFoot && w.airDuration > SHORT_HOP ? 1 : 0;
    const exchange = ease(-w.verticalVelocity, -1.2, 1.1);
    // Any other running jump throws the leading hand up over the head, then
    // opens the trailing arm out level on the way down.
    const fling = w.launchFoot && !trade ? 1 : 0;
    // The take runs faster in a hop. The hand should not.
    const pace = Math.max(1, JUMP_FLIGHT / (w.airDuration || JUMP_FLIGHT));
    const thrown = THREE.MathUtils.smoothstep(w.jumpTime, JUMP_LOAD, JUMP_LOAD + .25 * pace);
    const lower = ease(-w.verticalVelocity, -.6, 1.9);
    press *= weight * (1 - gather);
    const reachWeight = weight * Math.max(trade, fling, gather, falling);
    // The ribs give away from the raised hand and come back under the other.
    const give = fling * weight * (1 - gather) * (1 - press) * w.launchFoot * (1 - 1.25 * lower);
    tip(spine, forward, -.16 * weight * lateral + .14 * give);
    tip(chest, forward, .13 * give);
    tip(neck, forward, -.17 * give);
    aside = fling * (1 - gather) * (1 - press) * (1 - falling) * THREE.MathUtils.smoothstep(-w.verticalVelocity, -.2, 1.9);
    tip(spine, across, .09 * gather * weight);
    // The high knee and toe can arrive before the wrists. Unfold the
    // leading leg under the hips, leaving the trailing heel free.
    const tuck = weight * gather * (1 - ease(gap, .39, .95));
    if (tuck) for (const foot of legs) {
      foot.ankle.getWorldPosition(foot.target);
      const lead = (foot.target.x - w.x) * nx + (foot.target.z - w.z) * nz;
      if (lead <= -.14) continue;
      const fold = tuck * ease(lead, -.14, .08);
      foot.target.x -= nx * (lead + .14) * fold;
      foot.target.z -= nz * (lead + .14) * fold;
      foot.target.y -= Math.max(0, foot.target.y - model.position.y - .20) * fold;
      place(foot, 0, w.yaw);
    }
    if (!reachWeight) return;
    // Slow uneven circles, one hand a quarter turn behind the other. A
    // faster fall swings them wider; both gather in before contact.
    const speed = ease(w.fall, 2.4, 7.5);
    const brace = 1 - THREE.MathUtils.smoothstep(w.touchIn, .03, .25);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      if (trade) {
        // Forward to the chin with the elbow bent, down past the ribs,
        // then back and low behind the hip.
        const swing = side * w.launchFoot * (1 - 2 * exchange);
        shoulders[i].getWorldPosition(target);
        target.addScaledVector(across, side * (.15 - .05 * swing))
          .addScaledVector(forward, .355 * swing);
        target.y += -.1 + .3 * swing - .25 * (1 - swing * swing);
      } else if (fling && side === w.launchFoot) {
        shoulders[i].getWorldPosition(target);
        target.addScaledVector(across, side * (.03 + .14 * thrown - .12 * lower))
          .addScaledVector(forward, .40 - .17 * thrown + .15 * Math.sin(Math.PI * thrown) + .15 * lower);
        target.y += -.12 + .61 * thrown - .5 * lower;
      }
      if (!trade && !fling || falling) {
        anchor.copy(target);
        airCircle(i, t, speed, brace, side);
        if (trade || fling) target.lerp(anchor, 1 - falling);
      }
      if (gather) {
        // Lead with the high hand, then bring both wrists above the lip
        // before the fixed palm targets take over.
        shoulders[i].getWorldPosition(vertex);
        climbWrist(anchor, i, center.x, center.y, center.z, nx, nz);
        anchor.y += .11;
        anchor.sub(vertex).clampLength(0, .51).add(vertex);
        target.lerp(anchor, gather);
        target.y += .29 * gather * (1 - gather);
      }
      // The trailing arm keeps the take's own back swing until it opens.
      const trailing = fling && side !== w.launchFoot;
      throwArm(i, w.yaw, target, trailing ? weight * Math.max(gather, falling) : reachWeight, -1.25 + .65 * gather);
      // Both hands stay out ahead of the chest and come down on the deck from
      // above, the raised one last.
      if (!press) continue;
      shoulders[i].getWorldPosition(target);
      target.addScaledVector(across, side * .13).addScaledVector(forward, .43);
      target.y += (trailing ? -.1 : .1) - (trailing ? .17 : .32) * close;
      throwArm(i, w.yaw, target, press, -1.1);
    }
  }

  // The trailing arm swings out level as the body comes down, and settles
  // into the stride over the first steps on the floor.
  let aside = 0;
  function openArm(w) {
    if (!aside) return;
    const i = w.launchFoot > 0 ? 1 : 0, side = i ? -1 : 1;
    const until = w.y > 0 ? w.touchIn : JUMP_LAND - w.jumpTime;
    const amount = aside * ease(until, -.1, .17);
    if (!amount) return;
    shoulders[i].getWorldPosition(target);
    target.addScaledVector(across, side * .53).addScaledVector(forward, .03);
    target.y += .02;
    throwArm(i, w.yaw, target, amount, -.6);
  }

  // Coming down on a beam both arms are out before the shoe is there. They
  // catch the first wobble and hand over to the balance.
  function beamArms(w, surfaces) {
    const air = w.y > 0, top = surfaces[(air ? w.touchSurface : w.narrow) - 1];
    if (!top || !isBeam(top) || (!air && !balancingAfterJump(w))) return;
    const until = air ? w.touchIn : JUMP_LAND - w.jumpTime;
    const amount = (1 - ease(until, 0, .24)) * (1 - ease(-until, .1, .32));
    if (!amount) return;
    const wobble = .1 * Math.sin(13 * (.03 - until)) * (1 - ease(until, 0, .1));
    for (let i = 0; i < 2; i++) {
      shoulders[i].getWorldPosition(target);
      target.addScaledVector(across, i ? -.45 : .5).addScaledVector(forward, i ? .04 : .12);
      target.y += -.12 + (i ? -1 : 1) * wobble;
      reach(i, w.yaw, target, amount, -.6);
    }
  }

  // Wrist target for a balancing arm, left in the shared target vector.
  function airCircle(i, t, speed, brace, side) {
    const turn = 7.2 * t + (i ? 3.6 : 0) + (i ? .5 * Math.sin(2.1 * t) : 0);
    const radius = (.11 + .1 * speed) * (i ? .8 : 1) * (1 - brace);
    shoulders[i].getWorldPosition(target);
    // Stay inside arm's length so the circle shows and the elbow stays soft.
    // One arm circles ahead and higher, the other out to the side and low.
    target.addScaledVector(across, side * ((i ? .37 : .27) + .09 * speed - (i ? .19 : .1) * brace + .5 * radius * Math.sin(turn)))
      .addScaledVector(forward, (i ? -.1 : .06) + radius * Math.cos(turn) + (i ? .34 : .28) * brace);
    // Both hands work beside the ribs, never up at the face.
    target.y += (i ? -.27 : -.3) + .1 * speed * (i ? .5 : 1) - (i ? .17 : .04) * brace + (i ? 1.05 : .9) * radius * Math.sin(turn);
  }

  // Seconds until the shoes meet the ground under the body.
  function fallTime(w) {
    const rise = w.verticalVelocity;
    return (rise + Math.sqrt(rise*rise + 2*w.gravity*w.y)) / w.gravity;
  }

  // A flight with no take left to play: a slow uneven pedal, arms circling
  // for balance, legs gathered over the top of the arc and reaching for the
  // ground as it comes. `t` counts from the release.
  function fallPose(w, t, weight, contact) {
    const brace = 1 - THREE.MathUtils.smoothstep(contact, .03, .25);
    const prepare = 1 - ease(contact, .1, .45);
    const speed = ease(Math.max(0, sink), 2, 7.5), loose = 1 - brace;
    const gather = (1 - ease(Math.abs(sink), 1, 6)) * (1 - prepare);
    // A run carried over an edge keeps one knee ahead for a moment.
    const stride = ease(w.speed, 1.5, 5) * (1 - ease(t, .2, .8));
    // The chest answers the arm circles and the eyes hold the landing.
    tip(chest,forward,.12*Math.sin(7.2*t)*weight*loose);
    tip(chest,vertical,.13*Math.sin(4.4*t)*weight*loose);
    tip(neck,forward,-.08*Math.sin(7.2*t)*weight*loose);
    tip(head,across,.17*weight*(1-prepare));
    tip(spine,across,.1*weight*prepare);
    // The hips stay high and the legs reach down until the shoes arrive, so
    // the knees have something to give.
    // A runner set to roll keeps them bent and comes in tucked.
    const open = 1 - (w.rollPrep || 0);
    const long = .965*(legs[0].thigh + legs[0].shin), hang = legs[0].hip.getWorldPosition(target).y - model.position.y - .13;
    // The last moment gives a little again, so the knees are already bending
    // when the floor comes.
    // Off a pad he may only be passing a roof, so he reaches less for it.
    const giving = (w.launchPad ? .3 : 1) * (1 - .15*(1 - THREE.MathUtils.smoothstep(contact, -.01, .055)));
    pelvis.position.y += THREE.MathUtils.clamp(long - hang, 0, .08)*weight*prepare*open*giving;
    for (let i=0;i<2;i++) {
      const side = i ? -1 : 1, foot = legs[i];
      airCircle(i, t, speed, brace, side);
      // Solve at full weight and ease the joints back. A faint reach would
      // still drop the forearm's roll in one frame.
      upperWas.copy(shoulders[i].quaternion); lowerWas.copy(elbows[i].quaternion);
      reach(i,w.yaw,target,1,-.75);
      shoulders[i].quaternion.slerp(upperWas, 1-weight);
      elbows[i].quaternion.slerp(lowerWas, 1-weight);
      // The second leg makes a shorter stroke and trails the first, then
      // the feet settle one ahead of the other to meet the floor.
      const fold = Math.sin(4.4*t + (i ? 3.7 : 0)) * (i ? .65 : 1) * loose * (1-prepare);
      const down = (i ? .1 : .15) + (i ? .03 : -.025) * open, fore = (i ? .02 : .18) + (i ? .08 : -.24) * open;
      target.set(w.x,model.position.y+.25-.05*open*(1-prepare)+.14*gather+.12*fold-down*prepare,w.z)
        .addScaledVector(across,side*(.155+.035*prepare*open))
        .addScaledVector(forward,-.06-.22*fold+fore*prepare+(i ? -.26 : .2)*stride*(1-prepare));
      foot.ankle.getWorldPosition(foot.target).lerp(target,weight);
      foot.ankle.getWorldQuaternion(soles[i]);
      place(foot,weight,w.yaw);
      orientShoe(foot,soles[i],-.23-.18*prepare,weight);
    }
  }

  // Laid over whatever a flight is holding: the arms draw slow circles out of
  // step with each other, the legs keep a small uneven pedal and the chest
  // turns against the hips. No pose stays still in the air.
  function drift(w, t, weight, pedal) {
    if (!pedal) return;
    const lead = w.launchFoot || 1, grow = .65 + .35 * ease(t, .35, .9), size = weight * grow, stroke = pedal * grow;
    // A take's drive reads first, and the arm circles come in behind it.
    const late = w.launchFoot || w.airSpeed >= 0 ? ease(t, .34, .7) : 1;
    const beat = 6.1*t;
    tip(chest, vertical, -.11*lead*Math.sin(.8*beat)*size);
    tip(spine, across, .05*Math.sin(1.1*beat + 1)*size);
    tip(neck, vertical, .07*lead*Math.sin(.8*beat)*size);
    for (let i=0;i<2;i++) {
      const side = i ? -1 : 1, first = side === lead;
      const turn = first ? beat : .76*beat + 2.3, share = (first ? 1 : .7) * size * late;
      tip(shoulders[i], across, .10*Math.sin(turn)*share);
      tip(shoulders[i], forward, side*(.04 + .18*Math.cos(turn))*share);
      // No align() here, which would drop the forearm's roll in one frame.
      elbows[i].quaternion.premultiply(parent.setFromAxisAngle(arms[i].hinge, .12*(1 + Math.sin(turn - 1.3))*share));
      const step = .72*beat + (first ? .4 : 1.6);
      // A small circle at the hip too, so the thigh never stops at a turn.
      tip(legs[i].hip, across, -.24*Math.sin(step)*stroke);
      tip(legs[i].hip, forward, side*(.02 + .12*Math.cos(step))*stroke);
      tip(legs[i].knee, across, (.17 + .14*Math.sin(step - 1.2))*stroke);
    }
  }

  // Off a pad the body goes up long, legs hanging straight. They only gather
  // round the top, and reach down again for the landing.
  function padLegs(w, t, weight, contact) {
    const hold = weight * THREE.MathUtils.smoothstep(t, 0, .14) * ease(contact, .04, .3);
    if (!hold) return;
    const rising = 1 - ease(t, .36, .74);
    for (let i = 0; i < 2; i++) {
      const foot = legs[i];
      foot.hip.getWorldPosition(center);
      foot.ankle.getWorldPosition(foot.target).sub(center);
      const now = foot.target.length();
      target.copy(forward).multiplyScalar(i ? .05 : -.14).setY(-1);
      foot.target.normalize().lerp(target, .8 * rising * hold);
      const long = (foot.thigh + foot.shin) * THREE.MathUtils.lerp(.84 + .05 * Math.sin(4.2 * t + 2.4 * i), i ? .985 : .97, rising);
      foot.target.setLength(THREE.MathUtils.lerp(now, Math.max(now, long), hold)).add(center);
      place(foot, hold, w.yaw);
      tip(foot.ankle, across, .35 * rising * hold);
    }
  }

  // The one airborne layer, over jumps, drops, pads, releases and wall exits.
  function airborne(w, t, dt) {
    const predicted = w.launchFoot || w.airSpeed >= 0;
    // A deck coming under a high flight shortens the fall in one tick, so the
    // body takes a few ticks to believe it.
    const contact = near = Math.max(near - 2.5*dt,
      Math.min(.5, predicted && w.touchIn < LANDING_LOOKAHEAD ? w.touchIn : fallTime(w)));
    // The next bar, a lip in reach, the wall and the landing reach take over.
    // A wall lets go in a tick or two, so the layer comes back more slowly.
    const free = (1 - ease(w.barReach, 0, .5)) * (1 - lip) * (1 - ease(w.wallBlend, 0, .6)) *
      (predicted ? ease(contact, .02, .22) : 1);
    const open = opened = Math.min(free, opened + 5*dt);
    if (!open) return;
    // A walk off an edge starts falling at once. Off a wall, bar or pad the
    // release pose reads first, and a jump plays its take before it loosens.
    // A step-down barely shows. A fast drop keeps the pose into contact,
    // where the stride frozen at the lip must not come back.
    // The contact tick is drawn a hair off the ground with the fall already
    // over. It keeps the pose it flew in, for the landing blend to start from.
    if (!(w.impact && w.impactTime < 1/30)) {
      sink = -w.verticalVelocity;
      loosened = w.jumpTime === JUMP_END ? Math.max(ease(t, .03, .42) * ease(w.y, 0, .12), ease(w.fall, 2.25, 4.65))
        : w.launchPad || w.barFlight || w.wallKick ? ease(t, .16, .62)
        : predicted ? ease(t, .6, 1) : ease(t, .02, .36);
    }
    // Off one wall and dropping on to the next, the hands come back to the take
    // and the climb reach, or the fall pose carries them into the face.
    const onward = w.wallKick ? 1 - ease(sink, 0, 2.5) : 1;
    if (loosened*onward) fallPose(w, t, loosened*onward*open, contact);
    // The arms settle for the landing before the legs stop.
    const rising = ease(t, .03, .3) * open;
    drift(w, t, rising * ease(contact, .03, .22), rising * ease(contact, 0, .14));
    if (w.launchPad) padLegs(w, t, open, contact);
  }

  // Beam balance. `standing` is time at rest, which brings the arms down on a
  // wide top. A resting runner on a rail holds its shoes heel to toe.
  let standing = 0, wideness = 0, shownSpeed = 0, clock = 0, step = 0, floor;
  const rest = { on: false, at: 0, weight: [0, 0], delay: [0, 0], air: [0, 0], release: [0, 0], root: new THREE.Vector3(),
    from: [new THREE.Vector3(), new THREE.Vector3()], to: [new THREE.Vector3(), new THREE.Vector3()],
    shown: [new THREE.Vector3(), new THREE.Vector3()] };
  function beamRest(w, resting) {
    const p = floor?.[w.narrow - 1];
    if (resting && p && !rest.on) {
      const alongZ = p.w < p.front - p.back;
      const facing = alongZ ? Math.cos(w.yaw) : Math.sin(w.yaw);
      if (Math.min(p.w, p.front - p.back) < .34 && Math.abs(facing) > .8) {
        const axis = target.set(0, 0, 0).setComponent(alongZ ? 2 : 0, Math.sign(facing));
        // The root coasts a little further before it stops.
        rest.root.copy(model.position).addScaledVector(axis, w.speed * w.speed / 10);
        for (let i = 0; i < 2; i++) {
          if (rest.weight[i] > 0) rest.from[i].copy(rest.shown[i]);
          else legs[i].ankle.getWorldPosition(rest.from[i]);
        }
        const along = i => center.copy(rest.from[i]).sub(rest.root).dot(axis);
        const lead = along(0) >= along(1) ? 0 : 1;
        const ground = Math.min(rest.from[0].y, rest.from[1].y);
        for (let i = 0; i < 2; i++) {
          const spot = i === lead ? .12 : -.13, now = along(i);
          const to = rest.to[i].copy(rest.root).addScaledVector(axis, Math.abs(spot - now) < .07 ? now : spot);
          if (alongZ) to.x = p.x; else to.z = (p.front + p.back) / 2;
          to.addScaledVector(across, i ? -.012 : .012).y = ground;
          rest.air[i] = Number(rest.from[i].y - ground > .02 && !rest.weight[i]);
          rest.shown[i].copy(rest.from[i]);
          rest.release[i] = 0;
        }
        // The shoe already in the air sets down first.
        const first = rest.from[0].y >= rest.from[1].y ? 0 : 1;
        rest.delay[first] = 0; rest.delay[1 - first] = rest.air[first] ? .2 : 0;
        rest.on = true; rest.at = clock;
      }
    }
    if (!resting) rest.on = false;
    for (let i = 0; i < 2; i++) {
      if (!rest.on && !rest.weight[i]) continue;
      const foot = legs[i], age = clock - rest.at - rest.delay[i];
      foot.ankle.getWorldPosition(foot.target);
      if (rest.on) {
        const u = ease(age, 0, .28), travel = Math.min(1, rest.from[i].distanceTo(rest.to[i]) / .1);
        if (rest.air[i]) {
          // A swinging shoe carries on and comes down on its spot.
          rest.weight[i] = u;
          saved.copy(rest.to[i]);
        } else {
          rest.weight[i] = Math.max(rest.weight[i], ease(clock - rest.at, 0, .1));
          saved.lerpVectors(rest.from[i], rest.to[i], u);
          saved.y += .05 * Math.sin(Math.PI * u) * travel;
        }
        foot.target.lerp(saved, rest.weight[i]);
        rest.shown[i].copy(foot.target);
        continue;
      }
      // Back to the gait once it moves that shoe, in a lifted step.
      const leaving = w.y || w.jumpTime < JUMP_END && !balancingAfterJump(w);
      if (rest.release[i] || leaving || foot.swing > .12 || model.position.distanceToSquared(rest.root) > .14)
        rest.release[i] += step / (leaving ? .1 : .22);
      const keep = 1 - ease(rest.release[i], 0, 1);
      if (keep <= 0) { rest.weight[i] = 0; continue; }
      const held = rest.shown[i];
      const gap = Math.hypot(foot.target.x - held.x, foot.target.z - held.z);
      foot.target.lerp(held, rest.weight[i] * keep);
      foot.target.y += .045 * Math.sin(Math.PI * keep) * Math.min(1, gap / .12);
    }
  }

  // What a moving grip does to the body hung from it. The two legs trail on
  // their own springs, so they separate and never quite repeat.
  const ride = { at: NaN, y: 0, z: 0, vy: 0, vz: 0, az: 0, lag: [0, 0], rate: [0, 0] };
  function followGrip(w) {
    if (!(clock - ride.at >= 0 && clock - ride.at < .1)) {
      ride.vy = ride.vz = ride.az = 0;
      ride.lag.fill(0); ride.rate.fill(0);
    } else if (step > 0) {
      const sign = w.moveSign || 1, k = 1 - Math.exp(-20 * step), was = ride.vz;
      ride.vz += (sign * (w.poleZ - ride.z) / step - ride.vz) * k;
      ride.vy += ((w.poleY - ride.y) / step - ride.vy) * k;
      ride.az += ((ride.vz - was) / step - ride.az) * (1 - Math.exp(-9 * step));
      const push = THREE.MathUtils.clamp(ride.az * .12, -.45, .45);
      for (let i = 0; i < 2; i++) {
        const omega = i ? 5.3 : 6.9;
        ride.rate[i] += (omega * omega * (push - ride.lag[i]) - .6 * omega * ride.rate[i]) * step;
        ride.lag[i] += ride.rate[i] * step;
      }
    }
    ride.at = clock; ride.y = w.poleY; ride.z = w.poleZ;
  }

  // One leg push for every .74 m of rope, about two reaches of the hands.
  const ROPE_SPAN = .74;
  // Both shoes hold the rope, one under it and one over. They stay put while
  // the body rises past them, then the knees draw up for the next push.
  function clampRope(w, blend) {
    const span = ROPE_SPAN, u = (w.gripTravel / span % 1 + 1) % 1, held = .6;
    const drawn = u < held ? u : held * (1 - ease(u, held, 1));
    // Sliding, the clamp stays part way down and runs along the rope.
    const drop = THREE.MathUtils.lerp(.3 + span * drawn, .56, w.gripSlide);
    // Arriving at a run, the knees come up hard and settle.
    const caught = .14 * Math.sin(Math.PI * ease(w.actionTime, 0, .45));
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], side = i ? -1 : 1;
      foot.hip.getWorldPosition(center);
      target.set(w.poleX, center.y - drop + caught - (i ? .02 : .1), w.poleZ)
        .addScaledVector(across, side * .055).addScaledVector(forward, i ? .03 : -.09);
      foot.ankle.getWorldPosition(foot.target).lerp(target, blend);
      softReach(foot, blend);
      // Knees out to the sides of the rope.
      const facing = w.yaw + side * .42;
      foot.ankle.getWorldQuaternion(soles[i]);
      place(foot, blend, facing);
      planted.setFromAxisAngle(vertical, facing).multiply(flat[i]);
      soles[i].slerp(planted, blend);
      foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parent).invert().multiply(soles[i]));
      tip(foot.ankle, forward, side * (i ? .2 : .35) * blend);
    }
  }

  // Arms out low and uneven, the hips and ribs answering them and the eyes on
  // the beam. Standing still keeps small corrections.
  function edgeBalance(w, beamStance, impact) {
    tip(spine, across, .105 * w.edge);
    tip(neck, across, 0.21 * w.edge);
    const beam = THREE.MathUtils.smoothstep(w.balance, 0, 1) * (1 - impact), lean = w.edge * .44 * (1 - impact);
    const balance = Math.max(beam, lean);
    const resting = w.narrow && !w.y && !impact && (w.jumpTime >= JUMP_END || balancingAfterJump(w)) &&
      w.balance > .5 && (w.speed < .12 || w.speed < .95 && w.speed < shownSpeed - 1.5 * step);
    shownSpeed = w.speed;
    if (balance <= 0 && !rest.weight[0] && !rest.weight[1]) return;
    const sway = Math.sin(w.phase * Math.PI * 2);
    const gait = Math.min(1, w.speed / 1.2);
    // Two slow beats that never quite line up, on top of the step.
    const fix = late => .09 * gait * Math.sin((w.phase - late) * Math.PI * 2) +
      .1 * Math.sin(2.1 * (clock - late)) + .055 * Math.sin(3.7 * (clock - late) + 1.1);
    const tipping = fix(0) * beam;
    const lower = wideness * ease(standing, .9, 1.8);
    const counter = w.beamLean * balance;
    const planted = w.balance && !w.y;
    if (planted) {
      beamRest(w, resting);
      for (let i = 0; i < 2; i++) {
        const f = legs[i];
        if (!rest.weight[i]) f.ankle.getWorldPosition(f.target);
        if (!beamStance && !rest.weight[i]) {
          const lateral = anchor.copy(f.target).sub(model.position).dot(across);
          f.target.addScaledVector(across, ((i ? -1 : 1) * .066 - lateral) * balance);
        }
      }
    }
    // The hips give against the arms. The shoes are solved again under them.
    pelvis.getWorldPosition(center).addScaledVector(across, .11 * tipping * (1 - lower));
    pelvis.position.copy(pelvis.parent.worldToLocal(center));
    const share = balance ? beam / balance : 0;
    tip(spine, forward, -.3 * tipping + THREE.MathUtils.lerp(.075, .03, share) * balance * sway - .16 * counter);
    tip(neck, forward, .15 * tipping + .09 * counter);
    const eyes = beam * (1 - .9 * lower);
    tip(spine, across, .05 * eyes);
    tip(neck, across, .17 * eyes);
    tip(head, across, .15 * eyes);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const open = (i ? .77 - .95 * fix(0) : .67 + .65 * fix(0)) * (1 - .82 * lower);
      const lift = Math.max(lean * (1.11 + side * .12 * sway), beam * open);
      tip(shoulders[i], forward, side * lift + .26 * counter);
      tip(shoulders[i], across, -(.16 + .07 * Math.sin(2.6 * clock + 2.2 * i)) * beam * (1 - lower));
      // The hinge follows the upper arm as the shoulders open.
      if (balance) {
        elbows[i].getWorldQuaternion(planting);
        arms[i].align();
        elbows[i].getWorldQuaternion(aligned);
        aligned.slerp(planting, share * (1 - THREE.MathUtils.smoothstep(balance, 0, .6)));
        elbows[i].quaternion.copy(elbows[i].parent.getWorldQuaternion(parent).invert().multiply(aligned));
      }
      const bent = THREE.MathUtils.lerp(i ? .24 : .15, .2, lower) + side * .45 * (fix(.1) - .02) * (1 - lower);
      const flex = THREE.MathUtils.lerp(.15 + side * .06 * Math.sin(w.phase * Math.PI * 2 - .55), bent, share);
      elbows[i].quaternion.premultiply(parent.setFromAxisAngle(arms[i].hinge, flex * balance));
    }
    if (planted) for (let i = 0; i < 2; i++)
      place(legs[i], balance, w.yaw);
  }

  // Carry the shape of the arc through release. Lead with one knee,
  // then open the arms to absorb the drop or gather for the next grip.
  function leaveBar(w, weight) {
    const spread = 1 - ease(w.gripLock, .05, .49);
    // On the contact frame the velocity is already spent while the drawn
    // height is not quite down. The fall it arrived with keeps the legs out.
    const vertical = w.impact ? -w.fall : w.verticalVelocity;
    const land = ease(-vertical,1.1,3) * (1 - ease(w.y,.10,1.45));
    const tuck = (1 - land) * weight;
    const turn = (1 - spread) * w.swingAngle * weight;
    // The chest follows the flight path: open while rising, over while falling.
    const path = THREE.MathUtils.clamp(-vertical / 9, -.26, .26) * weight;
    tip(pelvis,across,-.38*turn);
    tip(spine,across,.20*turn+.14*weight+path);
    tip(neck,across,.18*turn+.08*weight-path*.6);
    for (let i=0;i<2;i++) {
      const side=i ? -1 : 1, leg=legs[i];
      tip(leg.hip,across,-(.47+side*.33)*tuck-.22*land*weight);
      tip(leg.knee,across,(.65-side*.12)*tuck+.28*land*weight);
      tip(leg.ankle,across,.14*tuck);
      // One hand drives on ahead while the other trails out and low.
      shoulders[i].getWorldPosition(target);
      target.addScaledVector(across,side*(.19+(i ? .2 : .06)*spread))
        .addScaledVector(forward,(i ? .12-.24*spread : .24+.14*spread)-.16*turn);
      target.y += i ? .3-.64*spread : .38-.34*spread;
      reach(i,w.yaw,target,weight,-.85);
    }
  }

  // When the shoes left the ground, on the pose clock, and how far a lip in
  // reach has taken the arms this frame.
  let releasedAt = NaN, lip = 0;
  // Time to the ground as the pose believes it, and when it was last read.
  let near = .5, readAt = 0;
  const upperWas = new THREE.Quaternion(), lowerWas = new THREE.Quaternion();
  // How far the airborne layer is let in, and the fall pose's share and speed.
  let opened = 0, loosened = 0, sink = 0;

  function pose(w, beamStance, surfaces, time, own = 0) {
    // The contact tick can be drawn with the shoes not quite down.
    const flying = w.y > 0 && !w.action && w.vaultTime >= VAULT_END && !w.slide;
    const dt = Math.max(0, time - readAt);
    readAt = time;
    clock = time; floor = surfaces; step = Math.min(.1, dt);
    const top = w.narrow ? surfaces[w.narrow - 1] : undefined;
    if (top) wideness = THREE.MathUtils.smoothstep(Math.min(top.w, top.front - top.back), .34, .46);
    else if (!w.balance) wideness = 0;
    standing = w.balance && !w.y && w.speed < .15 ? standing + step : Math.max(0, standing - 4 * step);
    if (!flying || !(time >= releasedAt)) {
      releasedAt = flying ? time : NaN;
      near = .5; opened = loosened = 0;
    }
    lip = 0;
    if (!flying && (w.action || w.vaultTime < VAULT_END || w.jumpTime < JUMP_LAND)) aside = 0;
    shapePose(w, beamStance, surfaces, time, own);
    // Aircraft poses in pose.js are laid over this one and want it as it was.
    if (flying && !w.diving) airborne(w, time - releasedAt, dt);
  }

  // `own` is how much of the ground lean the motion layer has taken over.
  function shapePose(w, beamStance, surfaces, time, own) {
    if (w.vaultTime < VAULT_END || w.slide > 0) return;
    forward.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    across.set(forward.z, 0, -forward.x);
    const impact = impactWeight(w);
    if (impact) {
      landPose(w, impact);
      if (w.impact !== PRECISION) {
        fitLanding(w);
        return;
      }
    }
    if (w.dropTarget && !w.action) {
      // Let go with both hands, then lead the descending body into the
      // second lip. The regular ledge solve takes the weight on contact.
      const gap=w.groundY+w.y+1.51-w.reachBarY;
      const catchWeight=1-ease(gap,.04,1.44);
      for(let i=0;i<2;i++){
        tip(collars[i],forward,(i?-1:1)*.18*catchWeight);
        target.set(w.x+(i?-.245:.245),w.reachBarY+.03,w.reachBarZ-.086);
        reach(i,0,target,catchWeight,-.9);
      }
      return;
    }
    if (w.barFlight && !w.action && w.y > 0) {
      leaveBar(w, 1 - ease(w.barReach,0,.90));
      if (!w.barReach) return;
    }
    if (w.barReach > 0 && !w.action && w.y > 0) {
      // Look and reach into a real target before the wrists take the load.
      const amount = ease(w.barReach, 0, 1);
      const gap = Math.abs(w.reachBarZ - w.z);
      const transfer = w.barFlight ? amount * ease(gap, .65, 2.15) : 0;
      tip(spine, across, .38 * transfer);
      tip(neck, across, -.23 * amount - .24 * transfer);
      for (let i = 0; i < 2; i++) {
        // The shoulders go up with the reaching hands. One hand leads and the
        // other swings up from low behind it.
        tip(collars[i], forward, (i ? -1 : 1) * .2 * amount);
        target.set(w.x, w.reachBarY + transfer * (i ? -.85 : .6), w.reachBarZ)
          .addScaledVector(across, i ? -.26 : .26);
        reach(i, w.yaw, target, .96 * amount, -.65);
        if (w.barFlight) {
          // Both legs trail off the last bar and swing through under the hips,
          // the second a little behind, to meet this one.
          const trail = THREE.MathUtils.clamp((gap + (i ? .25 : 0) - .3) / 2.4, 0, 1), foot = legs[i];
          foot.hip.getWorldPosition(target);
          target.addScaledVector(forward, .26 - .5 * trail - (i ? .06 : 0));
          target.y -= (i ? .69 : .76) - .07 * Math.sin(Math.PI * trail);
          foot.ankle.getWorldQuaternion(soles[i]);
          foot.ankle.getWorldPosition(foot.target).lerp(target, amount);
          place(foot, amount, w.yaw);
          orientShoe(foot, soles[i], -.2 - .2 * trail, amount);
        }
      }
      return;
    }
    if (w.action === SWING && w.swingBlend > 0) {
      const blend = w.swingBlend;
      const effort = Math.min(1, Math.hypot(w.swingAngle, w.swingRate / 3));
      const climb=w.tideGrip===HOIST, traverse=w.tideGrip===BEAM, hands = climb || traverse;
      // The body shape runs as a wave from chest to feet, read from where
      // the pendulum is about to be, so it needs no state of its own. The
      // legs hang behind it.
      const chestWave = swingShape(w, .09), hipWave = swingShape(w, -.07), kneeWave = swingShape(w, -.12);
      // Hanging weight drags the shoulders up toward the ears at the bottom.
      const stretch = Math.cos(w.swingAngle) ** 2 * (.45 + .55 * effort);
      for (let i = 0; i < 2; i++) tip(collars[i], forward, (i ? -1 : 1) * (.14 + .16 * stretch) * blend);
      tip(pelvis, across, -w.swingAngle * 0.78 * blend);
      // When the pendulum settles, let the ribcage and hanging legs
      // continue to move underneath the locked hands.
      const rest = 1 - ease(effort, .05, .42);
      const breath = .022 * Math.sin(w.actionTime * 2.85) * rest;
      // Hollow on the way forward, arched on the way back.
      tip(spine, across, (chestWave * .34 + breath) * blend);
      tip(neck, across, (w.swingAngle * .56 - chestWave * .14 - breath) * blend);
      // A zip or the wheel carries the grip along; a rope or a bar only swings.
      followGrip(w);
      const carried = hands || w.ropeLength ? 0 : THREE.MathUtils.smoothstep(Math.hypot(ride.vz, ride.vy), .3, 1.2);
      const fast = carried * THREE.MathUtils.smoothstep(Math.abs(ride.vz), 1.5, 7);
      const rise = carried * THREE.MathUtils.clamp(ride.vy / 1.4, -1, 1) * (w.tideGrip === WHEEL ? 1 : 0);
      const held = hands ? 0 : ease(w.actionTime, .15, .7) * blend;
      const alive = held * Math.max(carried, .6 * rest);
      // Two beats that never line up, rolled and twisted under the hands.
      const roll = late => Math.sin(2.3 * (clock - late)) + .6 * Math.sin(3.7 * (clock - late) + 1.3);
      const twist = .13 * Math.sin(1.7 * clock) + .07 * Math.sin(2.9 * clock + .4);
      // Every couple of seconds the loaded shoulder takes a fresh set.
      const settle = Math.max(0, Math.sin(2.9 * clock)) ** 8;
      tip(pelvis, vertical, twist * alive);
      tip(spine, forward, .05 * roll(0) * alive);
      tip(chest, forward, (.05 - .06 * settle) * alive);
      tip(collars[0], forward, (.1 - .14 * settle) * alive);
      tip(collars[1], forward, -(.02 + .08 * settle) * alive);
      // The eyes go where the ride goes: up with the wheel, then out to land.
      tip(neck, across, (.1 * fast - .22 * rise) * held);
      tip(head, across, (.06 * fast - .2 * rise) * held);
      tip(head, vertical, (.45 * Math.sin(1.3 * clock) * Math.sin(.47 * clock + 1) - .6 * twist) * alive);
      if (climb) {
        const up = ease(w.actionTime, .15, .7) * blend;
        tip(neck, across, -.14 * up); tip(head, across, -.12 * up);
      }
      const stroke=Math.PI*w.gripTravel/(climb?ROPE_STROKE:RUNG);
      const motion=Math.min(1,Math.abs(w.gripSpeed))*(climb?1-w.gripSlide:1);
      if(hands){
        const reach=blend*motion*Math.cos(stroke);
        tip(spine,forward,.074*reach);
        tip(pelvis,forward,-.088*reach);
        for(let i=0;i<2;i++)tip(collars[i],forward,.086*reach);
      }
      gripBar(w, blend);
      // Catching a moving grip swings the legs through once and back.
      const swung = late => {
        const t = Math.max(0, w.actionTime - late);
        return carried * .8 * Math.exp(-3.5 * t) * Math.sin(2 * Math.PI * t / .55);
      };
      // Taps under the bar, and opens toward the release on the way up.
      const tap = hands ? 0 : .22 * (1 - ease(Math.abs(w.swingAngle), 0, .3)) * ease(w.swingRate, .5, 2);
      // Coming back the hips open out of the pike at once, so the body falls
      // through the bottom in one long line.
      const back0 = hands ? 0 : (1 - carried) * ease(-w.swingRate, .15, 1.5) * ease(w.swingAngle, -.35, .15);
      const lengthen = back0 * (.3 + .62 * Math.max(0, w.swingAngle));
      const open = hands ? 0 : .35 * ease(w.swingAngle, .45, .8) * ease(w.swingRate, 0, 1);
      for (let i = 0; i < 2; i++) {
        // Long through the bottom, piked in front, heels trailing behind,
        // and both knees relaxed at rest.
        const back = Math.max(0, -kneeWave);
        let hip = .12 + .16 * effort + .55 * hipWave + .12 * w.swingPump + (hands ? .03 + .09 * effort : .16) * i - tap - open - lengthen;
        let knee = .24 + .10 * effort + .62 * back - .12 * Math.max(0, kneeWave) - .08 * w.swingPump + (hands ? .14 : .22) * i - .2 * back0;
        const trail = .035 * Math.sin(w.actionTime * 3.2 - i*1.6) * rest;
        const stride=motion*(i?1:-1)*Math.sin(stroke-.68);
        const lift=climb?.6:traverse?.16+.35*stride:0;
        const tuck=climb?1:traverse?.24-.16*stride:0;
        const lag = ride.lag[i] * held;
        // Knees ride up and uneven at speed and over the top of the wheel,
        // then reach out in front on the way down.
        hip += ((i ? .62 : .92) * fast - .3 * Math.max(0, rise) + (i ? .3 : .45) * Math.max(0, -rise)) * held -
          lag + swung(.02 * i) * held + .13 * Math.sin(3.3 * clock + 2.1 * i) * alive;
        knee += ((i ? .6 : .92) * fast + (i ? .75 : .45) * Math.max(0, rise)) * held +
          .7 * Math.abs(lag) + .5 * Math.max(0, swung(.07 + .02 * i)) * held +
          .19 * Math.sin(2.6 * clock + 1.4 * i + .8) * alive;
        tip(legs[i].hip, across, -(hip + trail + lift) * blend);
        tip(legs[i].hip, forward, -.05 * roll(.25) * alive);
        tip(legs[i].knee, across, (knee + tuck) * blend);
        // Toes pointed, leading the front swing.
        tip(legs[i].ankle, across, (.22 + .18 * Math.max(0, swingShape(w, -.1))) * blend);
      }
      if (climb) clampRope(w, blend);
      return;
    }
    // The kick pose rises from the moment of the push, and the wall pose
    // hands over to it while the support leg is still driving.
    const kicked = !w.action && w.y > 0 && w.wallKick && w.wallLean && w.traversalVersion >= 7;
    if (kicked) kickPose(w);
    // After a kick the wall stays behind. Count back the flight so far, so
    // the support shoe stays on it and the leg extends off the face.
    const age = kicked ? Math.max(0, .8 - w.wallKick) : 0;
    if (w.wallBlend > 0 || kicked && age < KICK_PUSH) {
      const pinX = w.x - w.vx * age, pinZ = w.z - w.vz * age;
      const pinY = w.y - (w.verticalVelocity + .5 * w.gravity * age) * age;
      const blend = w.wallBlend,
        up = !w.wallLean;
      const cycle = w.phase * Math.PI * 2;
      // Lead with the eyes. Draw the wall-side hand and foot in during
      // the free step, then extend again to catch the second wall.
      const s = w.turnTravel;
      const u = w.wallTurn ? THREE.MathUtils.clamp(s / TURN_END, 0, 1) : 0;
      const free = Math.sin(Math.PI * u);
      // Steps are counted from the distance covered on this face, so a shoe
      // holds its spot. Round a corner the two contacts are stance centres.
      const along = w.actionTime * (w.wallSpeed + .2 * w.actionTime);
      // Plant centres sit at half strides; round a corner, at the turn's two ends.
      const gone = w.wallTurn ? s - u * TURN_END : along - FIRST_PLANT;
      // A corner is taken in longer steps, one into it and one away.
      const span = w.wallTurn ? 1.5 : STEP_SPAN;
      const strideAt = gone / span + .5;
      const stepPhase = gone * 2 * Math.PI / span;
      const pivot = w.wallTurn ? ease(s, -.47, -.23) * (1 - ease(s, TURN_END + .23, TURN_END + .47)) : 0;
      if (w.wallTurn) {
        const look = -w.moveSign * ease(s, -1.55, -.05) * (1 - ease(s, .15, TURN_END)) * blend;
        tip(neck, vertical, .42 * look);
        tip(chest, vertical, .23 * look);
        tip(pelvis, forward, w.wallLean * .1 * free * blend);
      }
      // The body banks off the face and the eyes stay level. Each arrival
      // takes a little weight: the hips give and the chest follows them in.
      const give = up ? 0 : w.wallTurn ? ease(s, TURN_END - .25, TURN_END + .05) * (1 - ease(s, TURN_END + .05, TURN_END + .75))
        : ease(w.actionTime, .02, .11) * (1 - ease(w.actionTime, .11, .27));
      const step = up ? 0 : .025 * Math.max(0, Math.cos(stepPhase)) * blend;
      pelvis.position.y -= (.06 * give + step) * blend;
      tip(pelvis, forward, w.wallLean * .21 * blend);
      tip(spine, forward, w.wallLean * (0.24 + .06 * free) * blend);
      tip(chest, forward, -w.wallLean * .09 * give * blend);
      tip(neck, forward, -w.wallLean * 0.16 * blend);
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1,
          wave = up ? side * Math.sin(cycle) : Math.cos(stepPhase),
          sweep = up ? Math.cos(cycle) * side : -Math.sin(stepPhase);
        if (up || w.wallLean === side) {
          target.set(w.x, w.groundY + w.y + (up ? 1.52 + wave * 0.2 : 1.31), w.z);
          // The fingertips lead the wrist until the palm turns onto the wall.
          const braceDistance = 0.389 - .07 * free - (up ? .095 : .083) * (1 - ease(blend, .64, 1));
          target.x += w.nx * braceDistance;
          target.z += w.nz * braceDistance;
          if (up) {
            target.addScaledVector(across, 0.26 * side);
            tip(collars[i], forward, side * .2 * Math.max(0, wave) * blend);
          } else {
            // The inside hand brushes back as its foot plants, and reaches on.
            target.addScaledVector(forward, .16 + sweep * .11 * ease(w.actionTime, .1, .25) + .14 * free + .20 * (1-ease(blend,.35,1)));
            target.y += .02 + .11 * free - .05 * wave;
          }
          // Running along the face, the fingers trail up toward the travel.
          const cant = up ? 0 : .34 * Math.sign(w.nx * forward.z - w.nz * forward.x);
          if (blend > 0) brace(i, w.yaw, w.nx, w.nz, target, blend * (1 - .6 * free), 0, undefined, cant);
          const f = legs[i];
          let stance = 0, off = Math.max(0, -wave);
          target.set(pinX, w.groundY + pinY + 0.42 - wave * 0.21, pinZ);
          if (!up) off = Math.sin(Math.PI * wallStride(strideAt, stride, span).swing) ** 2;
          const plant = up ? 0.192 : 0.258;
          target.x += w.nx * plant;
          target.z += w.nz * plant;
          if (up) target.addScaledVector(across, 0.15 * side);
          else {
            // Time to the centre of this stance. Counter the runner's travel
            // in both axes so the planted shoe stays on one spot of the wall.
            wallStride(strideAt, stride, span);
            stance = stride.stance;
            const plantOffset = s < 0 ? -s : s > TURN_END ? TURN_END - s : -.17 * Math.sin(Math.PI * 2 * u);
            target.addScaledVector(forward, THREE.MathUtils.lerp(stride.forward, plantOffset, pivot));
            // Each plant keeps the height the body had at its stance centre,
            // from the same decelerating travel as the fixed step.
            const v = Math.max(1, w.wallSpeed);
            let height = 0;
            for (let k = 0; k < 2; k++) {
              const ahead = (stride.plant + k - strideAt) * span;
              const at = Math.max(0, w.actionTime + (w.traversalVersion >= 14
                ? 2 * ahead / (v + Math.sqrt(Math.max(0, v*v - .8*ahead))) : ahead / v));
              const rise = w.wallTurn ? turnLift(w, at) : wallLift(at, w.traversalVersion, w.wallArc);
              height += rise * (k ? ease(stride.swing, 0, 1) : 1 - ease(stride.swing, 0, 1));
            }
            const lift = Math.sin(Math.PI * stride.swing) ** 2;
            target.y = w.attachY + height + .26 + .2 * lift + .16 * free * (1 - stance);
            target.y = THREE.MathUtils.lerp(target.y, w.groundY + w.y + .33 + .16 * free, pivot);
          }
          // A push keeps its grip on the face, then peels off heel first.
          const hold = kicked ? 1 - ease(age, .06, KICK_PUSH) : ease(blend, 0, .7);
          f.ankle.getWorldPosition(f.target);
          if (kicked) {
            // Swing off the wall on an arc about the hip, so the leg never
            // folds on the way. Stop short of a locked knee, which would
            // snap as it lets go.
            f.hip.getWorldPosition(center);
            f.target.sub(center);
            target.sub(center);
            const length = THREE.MathUtils.lerp(f.target.length(),
              Math.min(target.length(), .975 * (f.thigh + f.shin)), hold);
            f.target.lerp(target, hold).setLength(length).add(center);
            target.add(center);
          } else f.target.lerp(target, hold);
          const facing = w.yaw + (up ? 0.96 : 0.12) * side;
          f.ankle.getWorldQuaternion(soles[i]);
          softReach(f, hold);
          place(f, hold, facing);
          // The shoe holds one attitude on the face, so a planted toe stays
          // put, and the running clip's ankle cannot flick it between steps.
          if (!up) {
            planted.setFromAxisAngle(vertical, facing).multiply(flat[i]);
            soles[i].slerp(planted, hold);
            f.ankle.quaternion.copy(f.ankle.parent.getWorldQuaternion(parent).invert().multiply(soles[i]));
          }
          tip(f.ankle, up ? across : forward, (up ? -1.19 : side * 0.75) * blend);
          // Heel first off the face, then level again to set the toe down.
          if (!up) tip(f.ankle, across, .6 * off * blend);
          if (kicked) tip(f.ankle, across, .5 * ease(age, .02, .08) * hold);
          // Match the sole to the wall during stance. Both characters have
          // different shoe lengths and different local ankle axes.
          const { shoes } = contactSamples(mesh);
          if (shoes[i].length && hold > 0.55) {
            model.updateMatrixWorld(true);
            let extent = -Infinity;
            for (const v of shoes[i]) {
              mesh.getVertexPosition(v, vertex).applyMatrix4(mesh.matrixWorld);
              extent = Math.max(extent, (vertex.x - pinX) * w.nx + (vertex.z - pinZ) * w.nz);
            }
            const contact = 0.435 - .12 * free - (up ? 0.066 : 0.06) * off * (1 - pivot);
            const delta = (contact - extent) * ease(hold, 0.55, 1);
            f.ankle.getWorldPosition(f.target);
            f.target.x += delta * w.nx;
            f.target.z += delta * w.nz;
            if (kicked) {
              f.hip.getWorldPosition(center);
              const most = .975 * (f.thigh + f.shin);
              if (f.target.distanceTo(center) > most) f.target.sub(center).setLength(most).add(center);
            } else softReach(f, hold);
            place(f, hold, facing);
          }
        } else {
          // The outside arm swings wide, forward as the wall foot reaches.
          tip(shoulders[i], forward, side * (.72 + .14 * wave) * blend);
          tip(shoulders[i], across, -.42 * sweep * blend);
          // Its leg answers the wall foot: the knee drives through high while
          // that one is planted, then trails long while that one swings.
          const f = legs[i], drive = up ? 0 : blend * (1 - ease(age, 0, .14));
          if (drive) {
            f.hip.getWorldPosition(target);
            target.addScaledVector(forward, .04 - .3 * sweep).addScaledVector(across, side * .05);
            target.y -= (f.thigh + f.shin) * (.8 - .14 * wave);
            f.ankle.getWorldPosition(f.target).lerp(target, drive);
            softReach(f, drive);
            place(f, drive, w.yaw);
          }
        }
      }
      return;
    }
    if (w.action === WALL || w.action === UP || w.action === SWING) return;
    if (w.y > 0) {
      if (kicked) return;
      if (w.launchFoot || w.airSpeed >= 0) {
        jumpReach(w, surfaces, time);
        openArm(w);
        beamArms(w, surfaces);
        return;
      }
      // Reach before the landing. The airborne layer carries the arms.
      const prepare = ease(w.fall, 1.6, 4.7) * (1 - ease(w.y, 0.26, 1.6));
      // The edge lean is still easing out for a few ticks past the lip.
      if (w.jumpTime === JUMP_END && (w.edge || w.balance)) edgeBalance(w, beamStance, impact);
      tip(spine, across, 0.25 * prepare);
      for (let i = 0; i < 2; i++) {
        // The skydive blends from open arms.
        if (w.diving) tip(shoulders[i], forward, (i ? -1 : 1) * ease(w.fall, 2.2, 4.6) * .64);
        tip(legs[i].hip, across, -0.27 * prepare);
        tip(legs[i].knee, across, 0.5 * prepare);
      }
      return;
    }
    if (w.jumpTime < JUMP_END && w.launchFoot && !impact && !w.crouch) openArm(w);
    if ((w.jumpTime < JUMP_END && !balancingAfterJump(w)) || w.crouch > 0) {
      // A two-foot catch is balancing from contact, so nothing starts late.
      if (w.impact === PRECISION) edgeBalance(w, beamStance, impact);
      return;
    }
    const shift = w.rightLift - w.leftLift, rest = 1 - own;
    const bank = .155 * w.bank * rest + .10 * w.lateral + .054 * shift;
    const load = w.load * rest, drive = w.drive * rest;
    tip(spine, forward, -bank);
    tip(neck, forward, .53 * bank);
    tip(spine, across, .105 * w.pitch * rest + .115 * load);
    if (w.load || shift) {
      // The chest follows the push, the eyes stay closer to level. Open
      // the arms to counter lateral acceleration and soften the elbows.
      tip(chest, across, .045 * drive + .04 * load);
      tip(neck, across, -.10 * drive - .09 * load);
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1;
        tip(shoulders[i], forward, side * (.09 * load + .075 * Math.abs(shift)) + .095 * w.lateral);
        tip(shoulders[i], across, .12 * drive);
        tip(elbows[i], across, -.14 * load);
      }
    }
    edgeBalance(w, beamStance, impact);
    if (!impact) beamArms(w, surfaces);
    if (impact) fitLanding(w);
    if (w.touchWeight > 0) {
      target
        .set(w.touchX, w.groundY + 1.15, w.touchZ)
        .addScaledVector(forward, 0.14)
        .addScaledVector(across, -0.064 * w.touchSide);
      const x = w.touchX - w.x,
        z = w.touchZ - w.z,
        n = Math.max(0.01, Math.hypot(x, z));
      brace(w.touchSide > 0 ? 0 : 1, w.yaw, x / n, z / n, target, w.touchWeight);
    }
  }
  // Turn into the crossing. Lift the receiving knee and let the push-off leg
  // trail, mirrored when leaving the opposite wall. The chest leads the hips.
  function kickPose(w) {
    // On the contact tick the velocity reads zero; the fall it came with still counts.
    const age = Math.max(0, .8 - w.wallKick), fade = ease(w.impact ? -w.fall : w.verticalVelocity, -3.6, -1.5);
    const lift = ease(age, 0, .22) * fade, lead = ease(age + .06, 0, .22) * fade;
    // The arms follow the hips off the wall.
    const reach = ease(age, .06, .30) * fade, opening = ease(age, .15, .42);
    const turn = -w.wallLean * lift, chestTurn = -w.wallLean * lead;
    tip(pelvis, vertical, .23 * turn);
    tip(spine, forward, -.18 * chestTurn);
    tip(chest, vertical, .13 * chestTurn);
    tip(neck, vertical, .19 * chestTurn);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const receiving = side !== w.wallLean;
      tip(shoulders[i], forward, side * (receiving ? .16 : .22) * reach);
      tip(shoulders[i], across, (receiving ? -.32 : .34) * reach);
      const foot = legs[i];
      // Then it opens out toward whatever comes next, while the push leg
      // stays long behind.
      target.set(w.x, w.groundY + w.y + (receiving ? .51 - .34 * opening : .21 + .05 * opening), w.z)
        .addScaledVector(across, side * (receiving ? .26 + .1 * opening : .34))
        .addScaledVector(forward, receiving ? .12 + .18 * opening : -.34 - .14 * opening);
      // The knee drives first. The push leg is still on the wall.
      const weight = receiving ? lead : lift;
      foot.ankle.getWorldPosition(foot.target).lerp(target, .88 * weight);
      place(foot, weight, w.yaw + .54 * turn);
    }
  }

  function seat(w,t) {
    fitLanding(w,true);
    // Once the hips support the body, settle the heels independently.
    // Rotate the shin with the ankle's world orientation held fixed.
    const weight=ease(t,.66,1.03);
    if(!weight)return;
    model.updateMatrixWorld(true);
    for(let i=0;i<2;i++){
      const leg=legs[i];
      let low=Infinity;
      for(const v of contactSamples(mesh).shoes[i]){
        mesh.getVertexPosition(v,vertex).applyMatrix4(mesh.matrixWorld);
        low=Math.min(low,vertex.y);
      }
      if(!Number.isFinite(low))continue;
      leg.knee.getWorldPosition(center);
      leg.ankle.getWorldPosition(saved).sub(center);
      const length=saved.length();
      const dy=Math.max(-length+.001,saved.y+weight*(w.groundY+.004-low));
      target.copy(saved).setY(0).setLength(Math.sqrt(Math.max(0,length**2-dy**2))).setY(dy);
      leg.ankle.getWorldQuaternion(soles[i]);
      parent.setFromUnitVectors(saved.normalize(),target.normalize());
      leg.knee.getWorldQuaternion(soles[1-i]).premultiply(parent);
      leg.knee.quaternion.copy(leg.hip.getWorldQuaternion(parent).invert().multiply(soles[1-i]));
      leg.ankle.quaternion.copy(leg.knee.getWorldQuaternion(parent).invert().multiply(soles[i]));
    }
  }
  // How much of the fall pose the last flying frame wore.
  const fallShare=()=>opened*loosened;
  return Object.assign(pose,{seat,fallShare,reset(){releasedAt=NaN;near=.5;readAt=0;opened=0;loosened=0;sink=0;
    standing=wideness=shownSpeed=0;rest.on=false;rest.weight.fill(0);
    ride.at=NaN;}});
}
