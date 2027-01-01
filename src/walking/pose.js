import { createArmHinge } from './armHinge.js';
import { createArmNet } from './armNet.js';
import { driveSleeves } from './sleeve.js';
import { passageHands } from './passageHands.js';
import { createPassagePose } from './passagePose.js';
import { PASSAGE } from './passages.js';
import { CLIMB } from './explorer.js';
import { balancingAfterJump, SWING, UP, REACH, HANG, LEDGE_JUMP, PRECISION, SHOULDER, HARD, DEEP, ROLL } from './traversal.js';
import { createFallPose } from './combatPose.js';
import { SETTLED } from './reaction.js';
import { SHORT_HOP, createParkourPose, impactWeight, landingStride } from './parkourPose.js';
import { createLandingPose } from './landingPose.js';
import { createLandingGaze } from './gazePose.js';
import { faceAt, flatGround, groundAt, isBeam } from './ground.js';
import { easeReach } from './legReach.js';
import * as THREE from 'three';
import { JUMP_END, JUMP_LOAD, JUMP_LAND, JUMP_TAKES, LANDING_LOOKAHEAD, REBOUND_CONTACT, REBOUND_LOAD, RECEIVING_STEP, FROM_LANDING, jumpClipTime } from './jump.js';
import { createCoverPose } from './coverPose.js';
import { FIDGET_TIME, createBodyMotion, createIdle, createStance, resetBodyMotion, resetIdle, stepBodyMotion, stepIdle, footImpact,
  standingStance, caughtStance, settleStance, STANCE_X, STANCE_Z, STANCE_YAW, STANCE_LIFT, STANCE_STEP,
  PELVIS_PITCH, CHEST_PITCH, HEAD_PITCH, PELVIS_ROLL, CHEST_ROLL, HEAD_ROLL, PELVIS_YAW, CHEST_YAW, HEAD_YAW,
  SHOULDER as SWING_ON, ELBOW, CARRY, ARM_BOOST, OWNERSHIP,
  BRAKE, BRAKE_ARM, BRAKE_LEAN, BRAKE_BACK, BRAKE_FOLD,
  IDLE_SHIFT, IDLE_CHEST, IDLE_DIP, IDLE_BREATH, IDLE_FIDGET, IDLE_FIDGET_TIME, IDLE_FIDGET_WEIGHT, IDLE_FIDGET_SIDE,
  NECK_STRETCH, SHOULDER_ROLL, WRIST_CHECK, LOOK_BACK } from './bodyMotion.js';
import { createCarryLayer } from './carryPose.js';
import { CLIMB_PLANT, createVaultPose } from './vaultPose.js';
import { CLIMB_ONTO, CLIMB_OVER, climbPhase, HAND_VAULT, LAZY_VAULT, SPRINT_HURDLE, STEP_VAULT, WALL_PULL, VAULT_END, VAULT_TOE_OFF, VAULT_TOUCHDOWN } from './vault.js';
import { crouchBlend } from './course.js';
import { aimCut } from './footwork.js';
import { studioSoleSampler } from './shoes.js';
import { jogClearance, runClearance, mixGaits, landingPhase, JOG_CONTACT, RUN_CONTACT, WALK_CONTACT, STEP_CONTACT, SLIDE_GLIDE, STRIDE, CAPTURE_SPEED, RUN_STRIDE, runStride } from './controller.js';

const studioRig = {
  left: ['thigh_L', 'calf_L', 'foot_L', 'toe_L'], right: ['thigh_R', 'calf_R', 'foot_R', 'toe_R'],
  hips: 'hips', spine: 'spine1', chest: 'chest', neck: 'neck', head: 'head', elbows: ['forearm_L', 'forearm_R'],
  heel: .03 // how far a resting heel comes off the floor
};
const dummyRig = {
  left: ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToe'], right: ['RightUpLeg', 'RightLeg', 'RightFoot', 'RightToe'],
  hips: 'Hips', spine: 'Spine', chest: 'Chest', neck: 'Neck', head: 'Head', elbows: ['LeftForeArm', 'RightForeArm'],
  heel: 0 // its shoe is one rigid block, which would dig its front into the floor
};

export function footRig(model, names) {
  const [hip, knee, ankle, toe] = names.map(name => model.getObjectByName(name));
  const atKnee = knee.getWorldPosition(new THREE.Vector3());
  const thigh = hip.getWorldPosition(new THREE.Vector3()).distanceTo(atKnee);
  const shinUp = atKnee.clone().sub(ankle.getWorldPosition(new THREE.Vector3()));
  const shin = shinUp.length();
  shinUp.normalize();
  const q = new THREE.Quaternion();
  // Calibrate the sideways axis of the bind shin before sampling animation.
  const kneeSide = new THREE.Vector3(1, 0, 0).applyQuaternion(model.getWorldQuaternion(q));
  kneeSide.addScaledVector(shinUp, -kneeSide.dot(shinUp)).normalize();
  kneeSide.applyQuaternion(knee.getWorldQuaternion(q).invert());
  return {
    hip, knee, ankle, toe, thigh, shin, kneeSide,
    restAnkle: ankle.quaternion.clone(), restToe: toe.quaternion.clone(),
    anchor: new THREE.Vector3(), target: new THREE.Vector3(), shift: new THREE.Vector3(),
    swing: 0, contactYaw: 0, treadward: 0, inStance: false, planted: false, contactBlend: 0, influence: 0,
    slip: new THREE.Vector3(), slipAge: SLIP_TIME, slipLift: 0, stepOver: false
  };
}
// Combined width of the two posed cuffs and shoes, plus turning clearance.
const MIN_ANKLE_SPACING = 0.165;
const MAX_PLANTED_TURN = THREE.MathUtils.degToRad(20);
// The most a climbing shoe is raised to clear the surface it lands on.
const MAX_SOLE_LIFT = .45;
// How far behind the root, along its travel, a planted toe may be left.
const MAX_TRAIL = .42;
// How long an unarmed about-turn holds its braking shoe.
const TURN_PLANT = .54;
// When its other shoe lands the new way, and when the gait has both again.
const TURN_STEP = .3, TURN_END = .6, TURN_LET = .2, TURN_REACH = .13;
// Ankle to the ball of the foot, which a turning shoe pivots on.
const BALL = .13;
// The centre of a standing shoe keeps this far from a riser, and an arriving
// one crosses to it no faster than this.
const SIDE_INSET = .13, HEEL_INSET = .165, TOE_INSET = .175, TREAD_REACH = .9;
// How long a shoe takes to cross over when its contact is moved under it.
const SLIP_TIME = .16, STEP_OVER = .055;
// How far a flat shoe reaches behind and ahead of its ankle.
const SOLE_HEEL = .09, SOLE_TIP = .21;
const heelAngle = new Float64Array(2), heelAxes = [new THREE.Vector3(), new THREE.Vector3()];
const hip = new THREE.Vector3(), knee = new THREE.Vector3(), ankle = new THREE.Vector3(), toe = new THREE.Vector3();
const rightAxis = new THREE.Vector3(), strideAxis = new THREE.Vector3();
const axis = new THREE.Vector3(), bend = new THREE.Vector3(), kneeTarget = new THREE.Vector3();
const from = new THREE.Vector3(), to = new THREE.Vector3();
const rotation = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion(), sole = new THREE.Quaternion();

function aimBone(joint, child, goal) {
  joint.getWorldPosition(from);
  child.getWorldPosition(to).sub(from).normalize();
  from.subVectors(goal, from).normalize();
  rotation.setFromUnitVectors(to, from);
  joint.getWorldQuaternion(world).premultiply(rotation);
  joint.quaternion.copy(joint.parent.getWorldQuaternion(parent).invert().multiply(world));
}

// The stride fraction at which this foot lands in the blended gait.
function contactStartOf(side, jog, run, directional) {
  return mixGaits(WALK_CONTACT[side], JOG_CONTACT[side], RUN_CONTACT[side], jog, run) + (STEP_CONTACT[side] - WALK_CONTACT[side]) * directional;
}

function bell(t, a, b, c, d) {
  return THREE.MathUtils.smoothstep(t, a, b) * (1 - THREE.MathUtils.smoothstep(t, c, d));
}

// How far a shoe centred at `centre` has to move to stand on that tread with
// its toe short of the riser ahead and its heel clear of the one behind.
function treadShift(surfaces, x, centre, facing) {
  for (const p of surfaces) {
    if (p.kind !== 'tread' || Math.abs(x - p.x) > p.w/2 || centre > p.front || centre < p.back) continue;
    // The pointed toe reaches further from the centre than the heel. Across a
    // flight only the width of the shoe is near a riser.
    const depth = p.front - p.back, ahead = Math.cos(facing), along = Math.abs(ahead);
    const heel = SIDE_INSET + (HEEL_INSET - SIDE_INSET) * along, tip = SIDE_INSET + (TOE_INSET - SIDE_INSET) * along;
    const back = ahead > 0 ? heel : tip, front = ahead > 0 ? tip : heel;
    return back + front > depth ? p.back + depth / 2 - centre :
      THREE.MathUtils.clamp(centre, p.back + back, p.front - front) - centre;
  }
  return 0;
}

function planFoot(foot, phase, side, state, jog, run, directional, dt, supportOverride, surfaces) {
  const { weight, yaw } = state;
  const contactStart = contactStartOf(side, jog, run, directional);
  const duration = mixGaits(WALK_CONTACT.duration, JOG_CONTACT.duration, RUN_CONTACT.duration, jog, run) + (STEP_CONTACT.duration - WALK_CONTACT.duration) * directional;
  foot.toe.getWorldPosition(toe);
  foot.ankle.getWorldPosition(foot.target);
  if (state.guard) {
    // Stagger a ready stance. Move the shoe and its proposed contact
    // together so the standing offset is not applied twice at heel strike.
    const sign=side==='left' ? 1 : -1;
    const width=sign*state.guard*(.122-.087*weight);
    const depth=sign*state.guard*(.087-.060*weight);
    from.set(width*Math.cos(yaw)+depth*Math.sin(yaw),0,depth*Math.cos(yaw)-width*Math.sin(yaw));
    foot.target.add(from);
    toe.add(from);
  }
  // The standing stance stays under a shoe until that shoe next lifts.
  foot.target.add(foot.shift);
  toe.add(foot.shift);
  const contactPhase = (phase - contactStart + 1) % 1;
  // Add reach to the arriving shoe as the lateral jog lengthens its
  // contact. Once down, planFoot holds that position in world space.
  if (state.guard && directional && state.speed>1.5) {
    const lead=1-THREE.MathUtils.smoothstep(Math.min(contactPhase,1-contactPhase),0,.27);
    const stretch=.096*lead*state.guard*directional*THREE.MathUtils.smoothstep(state.speed,1.5,2.75)/state.speed;
    from.set(state.vx*stretch,0,state.vz*stretch);
    foot.target.add(from);
    toe.add(from);
  }
  // At sprint speed the leg reaches forward before the plant. Let the foot
  // leave the ground earlier so the longer step never yanks the pelvis down.
  const extra = state.traversalVersion >= 6 && !state.slide && state.jumpTime === JUMP_END
    ? run * (runStride(state.speed) - RUN_STRIDE) : 0;
  if (extra > 0) {
    strideAxis.set(Math.sin(yaw), 0, Math.cos(yaw));
    // Carry the longer stride through push-off. If the extra reach only
    // happens on arrival, the ankle springs forward when its anchor fades.
    const reach = extra * (.05 * THREE.MathUtils.smoothstep(contactPhase, .82, 1)
      + (.05 - .18 * THREE.MathUtils.smoothstep(contactPhase, 0, .23))
        * (1 - THREE.MathUtils.smoothstep(contactPhase, .23, .37)));
    toe.addScaledVector(strideAxis, reach);
    foot.target.addScaledVector(strideAxis, reach);
  }
  let stepOut = 0;
  if (state.launchFoot === (side === 'left' ? 1 : -1) && !state.rebound && state.jumpTime <= JUMP_LOAD) {
    // Bring the next shoe to the point it can push through without
    // overextending behind the hips during the final running step.
    strideAxis.set(Math.sin(yaw), 0, Math.cos(yaw));
    const offset = (toe.x - state.x) * strideAxis.x + (toe.z - state.z) * strideAxis.z;
    const goal = Math.min(.37, state.speed * (JUMP_LOAD - state.jumpTime) - .24);
    const reach = (goal - offset) * run * THREE.MathUtils.smoothstep(state.jumpTime, .045, .135);
    toe.addScaledVector(strideAxis, reach);
    foot.target.addScaledVector(strideAxis, reach);
    // It steps out to that mark over the floor instead of skating to it.
    stepOut = .09 * run * Math.sin(Math.PI * THREE.MathUtils.clamp((state.jumpTime - .02) / .125, 0, 1));
  }
  // On a hard stop the blended walking clip would lengthen the old
  // running contact, leaving a straight leg anchored behind the pelvis.
  const brake = THREE.MathUtils.smoothstep(-state.drive, .28, .95) * (1 - directional);
  const supportTime = (duration - .115 * brake) * RUN_STRIDE / (RUN_STRIDE + extra);
  // A widening contact window as the brakes ease must not replant a
  // trailing foot halfway through its swing.
  const arriving = foot.inStance || contactPhase < .12 || state.drive >= 0;
  const stance = supportOverride ?? (arriving && contactPhase < supportTime && weight > 0.04);
  foot.swing = stance ? 0 : Math.max(0, (contactPhase - supportTime) / (1 - supportTime));
  // A shoe replanted before its old contact let go: note where that one held it.
  const replant = stance && !foot.inStance && foot.influence > .002;
  if (replant) foot.slip.subVectors(foot.anchor, toe).setY(0).clampLength(0, foot.shin * 0.8).multiplyScalar(foot.influence);
  // Come down over the tread the shoe will stand on, not onto its nosing.
  if (!stance) {
    // As the gait fades out, the shoe it sets down has to be clear as well.
    const going = Math.min(1, weight * 2);
    const coming = THREE.MathUtils.smoothstep(foot.swing, .5, .85) * going + 1 - going;
    const wanted = coming && treadShift(surfaces, toe.x, (foot.target.z + toe.z) * .5, yaw) * coming;
    foot.treadward += THREE.MathUtils.clamp(wanted - foot.treadward, -TREAD_REACH * dt, TREAD_REACH * dt);
  }
  foot.target.z += foot.treadward;
  toe.z += foot.treadward;
  if (stance && !foot.inStance) {
    foot.anchor.copy(toe);
    foot.anchor.z += treadShift(surfaces, toe.x, (foot.target.z + toe.z) * .5, yaw);
    foot.contactYaw = yaw;
    foot.planted = true;
  }
  // End a turning contact before the pelvis winds past its supporting foot.
  const turnLimit = MAX_PLANTED_TURN + run * .22;
  if (!stance || Math.abs(yaw - foot.contactYaw) > turnLimit) foot.planted = foot.stepOver = false;
  // A stride clock carried over from a vault or a step can hold a shoe far
  // longer than the body's pace allows. Let go before the leg runs out.
  if (foot.planted && (state.x - foot.anchor.x) * state.vx + (state.z - foot.anchor.z) * state.vz > MAX_TRAIL * state.speed &&
      state.speed > 1.4 && !state.y && state.vaultOnto === STEP_VAULT) foot.planted = false;
  foot.inStance = stance;
  // Ease both ends of the contact. An exponential release gives the ankle
  // its largest velocity change on the very first frame of toe-off.
  const jumping = state.jumpTime < JUMP_END && state.leap > .5 && state.speed > CAPTURE_SPEED;
  const contactTime = foot.planted || foot.stepOver ? mixGaits(0.12, 0.055, jumping ? .066 : .04, jog, run)
    : -mixGaits(0.15, 0.07, jumping ? .09 : .05, jog, run);
  foot.contactBlend = THREE.MathUtils.clamp(foot.contactBlend + dt * (1 + extra / RUN_STRIDE + directional * Math.max(0, state.speed - 1)) / contactTime, 0, 1);
  foot.influence = THREE.MathUtils.smootherstep(foot.contactBlend, 0, 1);
  if (extra > 0 && supportOverride == null) {
    // Start rolling off the anchor by phase, so the first release frame
    // is continuous even when the support window ends between frames.
    const roll = THREE.MathUtils.smoothstep(contactPhase, supportTime - .015, supportTime + .05);
    foot.influence *= 1 - roll * THREE.MathUtils.smoothstep(extra, 0, .4);
  }
  // A plant made on a step up can be left most of a leg behind the gait. Step
  // it forward, lifted, rather than drag it along the tread. It is not planted
  // again until it has landed, and keeps its hold on the gait meanwhile.
  if (foot.planted && foot.influence > .5 && state.vaultOnto === STEP_VAULT && state.vaultTime > VAULT_END * .6 && !state.y &&
      Math.hypot(foot.anchor.x - toe.x, foot.anchor.z - toe.z) > foot.shin * 0.8) {
    foot.slip.subVectors(foot.anchor, toe).setY(0).multiplyScalar(foot.influence);
    foot.anchor.copy(toe);
    foot.anchor.z += treadShift(surfaces, toe.x, (foot.target.z + toe.z) * .5, yaw);
    foot.slip.x -= (foot.anchor.x - toe.x) * foot.influence;
    foot.slip.z -= (foot.anchor.z - toe.z) * foot.influence;
    foot.contactYaw = yaw;
    foot.slipAge = 0;
    foot.planted = false;
    foot.stepOver = true;
  }
  if (foot.influence > 0.002) {
    from.subVectors(foot.anchor, toe).setY(0).clampLength(0, foot.shin * 0.8);
    foot.target.addScaledVector(from, foot.influence);
    if (replant) foot.slip.addScaledVector(from, -foot.influence);
  }
  if (replant) { foot.slipAge = 0; foot.stepOver = false; }
  foot.slipLift = stepOut;
  if (foot.slipAge < SLIP_TIME) {
    // Carry it across with a little lift, so the shoe never drags or jumps.
    foot.slipAge = Math.min(SLIP_TIME, foot.slipAge + dt);
    if (foot.stepOver && foot.slipAge === SLIP_TIME) { foot.stepOver = false; foot.planted = true; }
    const u = foot.slipAge / SLIP_TIME;
    foot.target.addScaledVector(foot.slip, 1 - THREE.MathUtils.smoothstep(u, 0, 1));
    if (!foot.stepOver) foot.slipLift += Math.min(.05, .2 * foot.slip.length()) * Math.sin(Math.PI * u);
  }
}

// During turns the planted shoe stays in world space. Route the passing leg
// around that shoe using the character's current direction of travel.
function separateFeet(left, right, yaw, extra=0) {
  rightAxis.set(Math.cos(yaw), 0, -Math.sin(yaw));
  const width = from.subVectors(left.target, right.target).dot(rightAxis);
  const shortage = MIN_ANKLE_SPACING + extra - width;
  if (shortage <= 0) return;
  const freeLeft = (1 - left.influence) ** 2, freeRight = (1 - right.influence) ** 2;
  if (freeLeft + freeRight < 1e-8) return;
  const leftShift = shortage * freeLeft / (freeLeft + freeRight);
  left.target.addScaledVector(rightAxis, leftShift);
  right.target.addScaledVector(rightAxis, leftShift - shortage);
}

// A wide turning step or a blend back to standing can put the target just
// beyond full extension. Let the pelvis settle while the sole stays grounded.
function requiredDrop(foot, bend = 0.006) {
  foot.hip.getWorldPosition(hip);
  from.subVectors(hip, foot.target);
  // Leave a small bend when the load transfers. At full extension a tiny
  // change of ankle distance can produce a large change of knee angle.
  const reach = foot.thigh + foot.shin - bend;
  const excess = from.y - Math.sqrt(Math.max(0, reach * reach - from.x * from.x - from.z * from.z));
  const blendWidth = 0.005;
  const ease = Math.max(0, blendWidth - Math.abs(excess));
  return Math.max(0, excess) + ease * ease / (4 * blendWidth);
}

// The hips drop no faster than this after a trailing shoe, and no sooner than
// a leg is this much too short for it: a runner's heel comes up first.
const RISER_RETURN = 12, RISER_CLIMB = 2.6, STEP_RISE = .45, STEP_WAIT = .2;
const SETTLE_DROP = .004, DROP_RATE = .72, HEEL_SLACK = .012, HEEL_ROLL = .78, HEEL_RATE = 4, HEEL_PITCH = 1.3, GRADE_BEND = .03, PUSH_BEND = .03;

// A planted shoe the hips have run on past rolls onto its ball. Moves the
// ankle target round the ball; turnHeel then pitches the shoe to match. The
// angle is eased, so a contact letting go never flicks the shoe flat.
function rollHeel(foot, i, weight, roll, k, yaw, dt, bend, toeLift = .02) {
  const share = weight * THREE.MathUtils.smoothstep(foot.influence, 0, .5);
  const needed = share > 0 && requiredDrop(foot, bend) > HEEL_SLACK;
  heelAngle[i] = 0;
  if (!needed && !roll[k]) return;
  foot.toe.getWorldPosition(toe);
  from.subVectors(foot.ankle.getWorldPosition(ankle), toe);
  // About the body's own side: the shoe may already stand near upright.
  heelAxes[i].set(Math.cos(yaw), 0, -Math.sin(yaw));
  const behindBall = -from.x * Math.sin(yaw) - from.z * Math.cos(yaw);
  const most = Math.max(0, HEEL_PITCH - Math.atan2(from.y, behindBall));
  toe.subVectors(foot.target, from);
  let wanted = 0;
  if (needed) {
    foot.hip.getWorldPosition(hip);
    const reach = foot.thigh + foot.shin - bend + HEEL_SLACK;
    let low = 0, high = Math.min(HEEL_ROLL, most);
    for (let n = 0; n < 12; n++) {
      const mid = (low + high) / 2;
      if (ankle.copy(from).applyAxisAngle(heelAxes[i], mid).add(toe).distanceTo(hip) > reach) low = mid;
      else high = mid;
    }
    wanted = high * share;
  }
  // Up as fast as the leg needs it, down more gently.
  roll[k] += THREE.MathUtils.clamp(wanted - roll[k], -HEEL_RATE * .5 * dt, HEEL_RATE * dt);
  if (roll[k] < 1e-4) { roll[k] = 0; return; }
  heelAngle[i] = roll[k];
  foot.target.copy(from).applyAxisAngle(heelAxes[i], roll[k]).add(toe);
  // The toes stay flat, a little below the joint the shoe turns about.
  foot.target.y += toeLift * Math.sin(roll[k]);
}

// The toes stay flat on the floor as the heel peels away.
function turnHeel(foot, i) {
  if (!heelAngle[i]) return;
  tipAround(foot.ankle, heelAxes[i], heelAngle[i]);
  tipAround(foot.toe, heelAxes[i], -heelAngle[i]);
}

function tipAround(joint, worldAxis, angle) {
  joint.rotateOnAxis(from.copy(worldAxis).applyQuaternion(joint.getWorldQuaternion(world).invert()), angle);
}

// The root stays over the same patch of ground during an idle turn.
// Rotate each shoe and its ankle target together. The support foot then
// keeps its world heading, while the lifted foot steps around it.
function pivotFoot(foot, w, angle, lift, side) {
  if (!angle && !lift) return;
  const x = foot.target.x - w.x, z = foot.target.z - w.z;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const reach = .046 * side * lift;
  foot.target.x = w.x + cos*x + sin*z + Math.cos(w.yaw + angle)*reach;
  foot.target.z = w.z - sin*x + cos*z - Math.sin(w.yaw + angle)*reach;
  foot.target.y += .078 * lift;
  tipAround(foot.ankle, axis.set(0, 1, 0), angle);
}

export function placeFoot(foot, crouch = 0, facing = 0, kneeLift = 0) {
  const target = foot.target;
  foot.ankle.getWorldPosition(ankle);
  // The knee guide changes with the grade even when the sole is already in place.
  if (!kneeLift && ankle.distanceToSquared(target) < 1e-12) return;
  foot.hip.getWorldPosition(hip);
  foot.knee.getWorldPosition(knee);
  foot.ankle.getWorldQuaternion(sole);
  const { thigh, shin } = foot;
  axis.subVectors(target, hip);
  const reach = THREE.MathUtils.clamp(axis.length(), Math.abs(thigh - shin) + 0.0001, thigh + shin - 0.0001);
  axis.normalize();
  // Carry the animated knee bend with the redirected leg, including near extension.
  strideAxis.subVectors(ankle, hip).normalize();
  bend.subVectors(knee, hip);
  bend.addScaledVector(strideAxis, -bend.dot(strideAxis)).normalize();
  bend.applyQuaternion(rotation.setFromUnitVectors(strideAxis, axis));
  if (crouch > 0 || kneeLift > 0) {
    // A barely bent animated leg gives an uncertain hinge. In a deep squat,
    // track the knee over the forefoot even at the straightest walk frame.
    // As the leg extends along the ground its knee now points upward.
    to.set(Math.sin(facing), kneeLift * 2, Math.cos(facing));
    to.addScaledVector(axis, -to.dot(axis)).normalize();
    bend.lerp(to, Math.min(1, (crouch + kneeLift) * 1.5)).normalize();
  }
  const along = (thigh * thigh - shin * shin + reach * reach) / (2 * reach);
  kneeTarget.copy(hip).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0, thigh * thigh - along * along)));
  aimBone(foot.hip, foot.knee, kneeTarget);
  aimBone(foot.knee, foot.ankle, target);
  foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parent).invert().multiply(sole));
}

export function createWalkerPose(model, clips, motions) {
  driveSleeves(model);
  return makeActor(model, [...clips, ...motions], studioRig);
}

export function createDummyPose(model, clips) {
  return makeActor(model, clips, dummyRig);
}

function makeActor(model, clips, rig) {
  // Both rounded soles need the actual contact point as the heel lifts.
  const sole = studioSoleSampler(model);
  const mixer = new THREE.AnimationMixer(model);
  const legs = [footRig(model, rig.left), footRig(model, rig.right)];
  const play = clip => clip && mixer.clipAction(clip).play();
  const action = name => play(THREE.AnimationClip.findByName(clips, name));
  const idle = action('idle');
  mixer.update(0);
  return createGroundedPose(model, mixer, {
    idle, walk: action('walk'), jog: action('jog'), run: action('run'),
    leftStep: action('strafe-left'), rightStep: action('strafe-right'), backStep: action('backpedal'),
    ...jumpActions(mixer, clips)
  }, rig, legs, sole);
}

// The fitted run needs only a penetration guard. Crossfades also need to
// bridge the sole heights of the poses being blended.
function floorOffset(lowest, clearance, runWeight) {
  return Math.max(-lowest, (clearance - lowest) * (1 - runWeight));
}

// Bake the opposite take once at rig setup. Both rigs have symmetric
// local axes. Reflect positions across X, and axial rotations about Y/Z.
function oppositeLeap(clip) {
  const opposite = clip.clone();
  opposite.name += '-right';
  for (const track of opposite.tracks) {
    track.name = track.name.replace(/^Left|^Right|_L(?=\.)|_R(?=\.)/, side =>
      side === 'Left' ? 'Right' : side === 'Right' ? 'Left' : side === '_L' ? '_R' : '_L');
    const values = track.values;
    if (track.name.endsWith('.position')) {
      for (let i = 0; i < values.length; i += 3) values[i] *= -1;
    } else if (track.name.endsWith('.quaternion')) {
      for (let i = 0; i < values.length; i += 4) {
        values[i + 1] *= -1;
        values[i + 2] *= -1;
      }
    }
  }
  return opposite;
}

function jumpActions(mixer, clips) {
  function oneShot(name, mirror = false) {
    const clip = THREE.AnimationClip.findByName(clips, name);
    if (!clip) return null;
    const motion = mirror ? oppositeLeap(clip) : clip;
    const action = mixer.clipAction(motion).setLoop(THREE.LoopOnce, 1).play();
    action.clampWhenFinished = true;
    action.setEffectiveWeight(0);
    return action;
  }
  return { jump: oneShot('jump'), leap: oneShot('leap'), rightLeap: oneShot('leap', true) };
}

// The arm tracks of a take, so the arms can be blended apart from the legs.
function armTracks(action, joints) {
  if (!action) return [];
  return joints.flatMap(joint => {
    const track = action.getClip().tracks.find(t => t.name === joint.name + '.quaternion');
    return track ? [{ joint, sample: track.createInterpolant(new Float32Array(4)) }] : [];
  });
}

function playStep(action, direction, phase, weight) {
  if (!action) return;
  action.time = phase * action.getClip().duration;
  action.setEffectiveWeight(direction * weight);
}

function createGroundedPose(model, mixer,
  { idle, walk, jog, run, jump, leap, rightLeap, leftStep, rightStep, backStep }, rig, legs, soleHeight = null) {
  const [left, right] = legs;
  const hasBootSoles = Boolean(left.ankle.userData.sole && right.ankle.userData.sole);
  const spine = model.getObjectByName(rig.spine), neck = model.getObjectByName(rig.neck), head = model.getObjectByName(rig.head);
  const chest = model.getObjectByName(rig.chest);
  const elbows = rig.elbows.map(name => model.getObjectByName(name));
  const upperArms = elbows.map(elbow => elbow.parent);
  const pelvis = model.getObjectByName(rig.hips);
  const hands = elbows.map(elbow => elbow.children[0]);
  const vault = createVaultPose(model, pelvis, spine, neck, upperArms, elbows, hands, legs, aimBone, tipAround,
    (i, yaw, weight, kneeLift) => placeFoot(legs[i], weight, yaw, kneeLift));
  const arms=hands.map(createArmHinge);
  const contacts=passageHands(hands,vault,aimBone);
  const armNet=createArmNet(model,arms,hands);
  // Bend for gestures, bend at rest, and the sideways angle at the
  // knuckle. The last column brings the outer fingers closer together.
  const digitPose={
    thumb:  [.31,.26,-.083],
    index:  [.69,.79,0],
    middle: [.85,1,0],
    ring:   [1,1.12,.045],
    pinky:  [1,1.21,.102]
  };
  const palmNormals=[new THREE.Vector3(1,1,0).normalize(),new THREE.Vector3(-1,1,0).normalize()];
  const fingers=vault.palms.map((p,i)=>p.fingers.map(joint=>{
    const [amount,relaxed,gather]=digitPose[joint.name.split('_')[0]];
    const base=joint.parent===hands[i];
    const bend=(i ? 1 : -1)*(base ? .75 : 1.19);
    return {joint,curl:bend*amount,relaxed:bend*relaxed,gather:base ? gather : 0};
  }));
  function curlFingers(i,amount) {
    for(const f of fingers[i])f.joint.rotateZ(f.curl*amount);
  }
  function flexElbow(i,amount) {
    elbows[i].quaternion.premultiply(rotation.setFromAxisAngle(arms[i].hinge,amount));
  }
  const carry = createCarryLayer(pelvis,spine,chest,neck,upperArms,hands,vault,tipAround,aimBone,
    model.getObjectByName('studio-runner') ?? model.getObjectByName('humanoid'));
  const traversalPose = createParkourPose(model,pelvis,spine,chest,neck,head,upperArms,elbows,legs,tipAround,placeFoot,vault);
  const joints = [];
  pelvis.traverse(joint => joints.push(joint));
  const sampled = joints.map(bone => bone.quaternion.clone());
  const sampledPelvis = pelvis.position.clone();
  // Ease the arm swings across changes of speed and direction.
  // Filter the arm swing only. Contact IK still owns the final wrist positions.
  const upperBody = [...upperArms, ...elbows, ...hands];
  const takeJoints = [...upperArms.map(joint => joint.parent).filter(joint => joint !== chest), ...upperArms, ...elbows];
  const jumpArms = armTracks(jump, takeJoints), leapArms = armTracks(leap, takeJoints),
    rightLeapArms = armTracks(rightLeap, takeJoints);
  const takeArm = new THREE.Quaternion();
  function blendArms(tracks, time, amount) {
    if (amount <= 0) return;
    for (const { joint, sample } of tracks) joint.quaternion.slerp(takeArm.fromArray(sample.evaluate(time)), amount);
  }
  const carried = upperBody.map(joint => joint.quaternion.clone());
  let haveMotion = false;
  const face = model.getObjectByName('studio-runner');
  const blink = face?.morphTargetDictionary?.blink;
  let poseTime = 0, pelvisDrop = 0;
  // A top-out off the rungs, and when it let go of him.
  let offRungs = false, arrivedAt = -Infinity;
  // Heel rise of each shoe, for the flat pass and then the course pass.
  const heelRoll = new Float64Array(4);
  // When the canopy opened, and the spring that drags the legs through turns.
  let openedAt = -1, fallAt = NaN, trail = 0, trailRate = 0;
  let hipHeight = NaN, hipVelocity = 0;
  // Keep the fitted toe-off pose continuous when the last world-space contact
  // releases. These offsets decay in flight and never anchor a foot in the air.
  const takeoffOffsets = legs.map(() => new THREE.Vector3());
  const airSoles = [studioSoleSampler(model, 'L'), studioSoleSampler(model, 'R')];
  let takeoffLift = 0;
  const landing = createLandingPose({ legs, pelvis, spine, chest, neck, head, arms: upperArms,
    tip: tipAround, place: placeFoot, soles: airSoles });
  const gaze = createLandingGaze(spine, chest, neck, head, upperArms.map(joint => joint.parent), tipAround);
  // How fast the body was coming down when it was last in the air.
  let touchFall = 0;
  const slideForward = new THREE.Vector3(), slideAnkle = new THREE.Vector3();
  const vertical = new THREE.Vector3(0,1,0);
  const slideRotation = new THREE.Quaternion();
  const flatShoes = legs.map(foot => model.getWorldQuaternion(parent).invert().multiply(foot.ankle.getWorldQuaternion(world)).clone());
  const passagePose=createPassagePose(model,pelvis,spine,chest,neck,head,hands,legs,flatShoes,vault,aimBone,tipAround,placeFoot,contacts);
  const motion = createBodyMotion(), idling = createIdle();
  const stances = legs.map(createStance);
  // The idle clip's shoes in the root frame, the base of every standing stance.
  const idleAnkle = legs.map(f => model.worldToLocal(f.ankle.getWorldPosition(new THREE.Vector3())));
  const idleHeading = legs.map((f, i) => {
    model.worldToLocal(f.toe.getWorldPosition(toe));
    return Math.atan2(toe.x - idleAnkle[i].x, toe.z - idleAnkle[i].z);
  });
  const lastAnkles = legs.map(() => new THREE.Vector3()), lastToes = legs.map(() => new THREE.Vector3());
  const lastHeights = new Float64Array(2);
  // How far the course raised each shoe off the flat pose, this tick.
  const courseRise = new Float64Array(2);
  const shoeFacing = legs.map(() => new THREE.Quaternion());
  let seenFeet = false, caughtFeet = false, frontFoot = 1, poise = 0, onLeg = 0, rested = 0, atDoor = false, armed = 0, still = 0, pump = 0, pumpAim = 0, owned = 0;
  const heelAxis = new THREE.Vector3();
  // The dummy's blockier toe box reaches further below a raised heel.
  const coverPose = createCoverPose(pelvis,spine,chest,neck,head,legs,flatShoes,tipAround,
    rig === dummyRig ? .047 : .01);
  // Standing hip height, the reference a crouch and its walk are held to.
  const standHip = pelvis.position.y;
  let crouchLast = 0, crouchRise = 0, overshoot = 0, overshootRate = 0, heelIn = 0;
  // Refreshed by crouchBody each tick: ownership of the trunk and legs, the
  // eased hip and trunk amounts, the walk weight and the left shoe's cycle.
  // Aimed weapons take the trunk only, so they never change the footwork.
  let lowBody = 0, lowLegs = 0, lowDown = 0, lowPitch = 0, lowWalk = 0, lowStride = 0;
  // The lifted step that opens the split stance.
  let lowStepping = -1, lowStepTime = 0, lowStanding = true;
  const lowFrom = new Float64Array(4), lowTo = new Float64Array(3);
  const flatToe = new THREE.Quaternion(), toeBefore = new THREE.Vector3();
  const restArms = upperArms.map(joint => joint.quaternion.clone());
  // Jumping again or cutting a landing short drops the pose on show in one
  // tick. The difference is faded out of the hips, trunk, arms and loose shoes.
  // The head and arms have the furthest to go, and trail the body a little.
  const CHAIN_TIME = .14, CHAIN_ARMS = .22, CHAIN_STRIDE = .28;
  const chainJoints = [pelvis, spine, chest, neck, head, ...upperArms, ...elbows, ...hands,
    ...upperArms.map(joint => joint.parent).filter(joint => joint !== chest)];
  const chainTrunk = 3;
  const shownJoints = chainJoints.map(joint => joint.quaternion.clone());
  const chainJoint = chainJoints.map(() => new THREE.Quaternion());
  const chainStep = new THREE.Quaternion();
  const shownFeet = legs.map(() => new THREE.Vector3()), chainFeet = legs.map(() => new THREE.Vector3());
  const chainOwn = new Float64Array(2);
  // Hips in the root's own frame, with their height counted from the ground.
  const shownHips = new THREE.Vector3(), chainHips = new THREE.Vector3(), hipsNow = new THREE.Vector3();
  let chainAge = CHAIN_STRIDE, lastJumpTime = JUMP_END, shownPose = false, braced = false;
  const coverKnee = new Float64Array(2);
  // How far onto the wall the last pose was, and whether it was coming off.
  let lastBrace = 0, unbracing = false, chainLoose = false;

  // The trunk hinges at the hips and rounds above them while the head stays
  // level. Cover, passages and aimed weapons keep the plain tuck.
  function crouchBody(w, crouch, dt, equipment, directional, phase) {
    const smooth = THREE.MathUtils.smoothstep;
    const held = equipment ? Math.min(1, Math.max(equipment.focus, equipment.hip)) : 0;
    lowLegs = w.action ? 0 : (1 - smooth(equipment?.brace ?? 0, 0, .3)) * (1 - smooth(equipment?.dash ?? 0, 0, .3));
    lowBody = lowLegs * (1 - held);
    // Which way we are going, eased so a change of mind never pops.
    if (crouch !== crouchLast) crouchRise += (Number(crouch < crouchLast) - crouchRise) * (1 - Math.exp(-10 * dt));
    // Carry a degree or so past upright, then settle.
    if (crouchLast > 0 && !crouch && crouchRise > .5 && !w.slide && !w.action) overshootRate = -1.2;
    crouchLast = crouch;
    if (overshoot || overshootRate) {
      const omega = 15, damping = .5, ring = omega * Math.sqrt(1 - damping * damping);
      const decay = Math.exp(-damping * omega * dt), cos = Math.cos(ring * dt), sin = Math.sin(ring * dt);
      const rate = decay * (overshootRate * cos - (omega * omega * overshoot + damping * omega * overshootRate) / ring * sin);
      overshoot = decay * (overshoot * cos + (overshootRate + damping * omega * overshoot) / ring * sin);
      overshootRate = rate;
      if (Math.abs(overshoot) < 1e-5 && Math.abs(overshootRate) < 1e-3) overshoot = overshootRate = 0;
    }
    // Sinking, the hips go back and the chest dips ahead of them, so the head
    // travels an arc. Rising, the chest leads while the legs still drive.
    const arc = Math.sin(Math.PI * crouch);
    lowDown = crouch + arc * (.06 * crouchRise - .08 * (1 - crouchRise));
    lowPitch = crouch + arc * (.18 * (1 - crouchRise) - .16 * crouchRise);
    lowStride = (phase - contactStartOf('left', 0, 0, directional) + 1) % 1;
    lowWalk = crouch * lowLegs * smooth(w.weight, 0, .7) * (1 - Math.min(1, w.balance));
    if (!crouch && !overshoot) return;

    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    const own = lowBody, plain = 1 - own, t = poseTime + (w.idleOffset ?? 0);
    const breath = Math.sin(1.5 * t) * crouch * (1 - smooth(w.weight, 0, .4));
    const swing = Math.cos(2 * Math.PI * lowStride) * lowWalk * own;
    const load = Math.cos(2 * Math.PI * (lowStride - .2)) * lowWalk;
    // The plain tuck gives back whatever the hips already pitched.
    tipAround(spine, rightAxis, plain * (.53 * crouch - .14 * lowPitch * lowLegs)
      + own * .49 * lowPitch + .6 * overshoot);
    tipAround(chest, rightAxis, plain * .205 * crouch + own * (.41 * lowPitch + .017 * breath) + .4 * overshoot);
    tipAround(neck, rightAxis, plain * -.37 * crouch + own * (-.53 * lowPitch - .009 * breath) - .5 * overshoot);
    tipAround(head, rightAxis, plain * -.2 * crouch - own * .45 * lowPitch - .5 * overshoot);
    // Ribs turn against the hips and tip back over them. The head holds still.
    tipAround(spine, vertical, .03 * swing);
    tipAround(chest, vertical, .03 * swing);
    tipAround(neck, vertical, -.02 * swing);
    tipAround(head, vertical, -.015 * swing);
    // The list carries the ribs back over the sway. Keep the head upright, and
    // an armed trunk level.
    tipAround(spine, strideAxis, -.055 * load * plain);
    tipAround(neck, strideAxis, -.07 * load * own);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, gather = Math.sin(2.18 * poseTime + i * 1.93);
      // Loose forearms over the thighs, one hand lower than the other. In a
      // walk each bent arm makes a short swing against its leg.
      upperArms[i].quaternion.slerp(restArms[i], .75 * own * crouch);
      tipAround(upperArms[i], rightAxis, plain * -.42 * crouch
        + own * (-(.88 + (i ? .2 : .04)) * lowPitch + .16 * lowWalk + .4 * side * swing - .02 * breath));
      tipAround(upperArms[i], strideAxis, side * (plain * .217 * crouch + own * (.13 * crouch + .3 * lowWalk)));
      flexElbow(i, plain * (1.37 + .055 * gather) * crouch
        + own * (((i ? 1.02 : .72) + .045 * gather) * crouch - (i ? .56 : .27) * lowWalk - .16 * side * swing));
      // As the walking clip fades out, keep a relaxed curve at rest.
      const hold = (.245+.04*gather)*(1-w.weight);
      curlFingers(i,(.11+.035*gather+hold)*crouch);
    }
  }

  // Hips tilt into the hinge and drop the free side over each step.
  function crouchPelvis(w) {
    if (!lowLegs || !lowPitch) return;
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    tipAround(pelvis, rightAxis, .14 * lowPitch * lowLegs);
    tipAround(pelvis, strideAxis, .055 * Math.cos(2 * Math.PI * (lowStride - .2)) * lowWalk);
  }

  // Set the hips low. A crouch walk holds them level: the walk's own bob goes
  // and the weight moves over each supporting shoe instead.
  function crouchHips(w, crouch) {
    if (!crouch) return;
    const own = lowLegs, arc = Math.sin(Math.PI * crouch);
    const level = (standHip - pelvis.position.y) * crouch - .42 * lowDown
      + .005 * Math.cos(4 * Math.PI * (lowStride - .2)) * lowWalk;
    pelvis.position.y += (1 - own) * -.49 * crouch + own * level;
    pelvis.position.z += -.09 * crouch + own * arc * (.05 * crouchRise - .035 * (1 - crouchRise));
    pelvis.position.x += .022 * Math.cos(2 * Math.PI * (lowStride - .2)) * lowWalk;
    // Rock a little between the feet while waiting.
    const rest = crouch * own * (1 - THREE.MathUtils.smoothstep(w.weight, 0, .4));
    const t = poseTime + (w.idleOffset ?? 0);
    pelvis.position.x += .012 * Math.sin(1.07 * t) * rest;
    pelvis.position.z += .018 * Math.sin(1.41 * t + .6) * rest;
  }

  // Longer, reaching steps. Offsetting the shoe before its contact is taken
  // keeps the planted one still.
  function crouchReach(w, directional) {
    if (!lowWalk) return;
    const right = contactStartOf('right', 0, 0, directional);
    const phase = lowStride + contactStartOf('left', 0, 0, directional);
    for (let i = 0; i < 2; i++) {
      const t = i ? (phase - right + 2) % 1 : lowStride;
      const near = t > .5 ? THREE.MathUtils.smoothstep(t, .7, 1) : 1 - THREE.MathUtils.smoothstep(t, 0, .25);
      const reach = .075 * near * lowWalk;
      legs[i].shift.x += Math.sin(w.yaw) * reach;
      legs[i].shift.z += Math.cos(w.yaw) * reach;
    }
  }

  // Roll the rear shoe up onto its ball with the toes left flat, and land a
  // crouched step on the outside of the heel.
  function crouchFeet(w, crouch, dt) {
    heelIn += (Number(crouch > 0 && caughtFeet) - heelIn) * (1 - Math.exp(-9 * dt));
    if (!crouch || !lowLegs) return;
    const smooth = THREE.MathUtils.smoothstep;
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    const depth = (legs[1].target.x - legs[0].target.x) * strideAxis.x + (legs[1].target.z - legs[0].target.z) * strideAxis.z;
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], side = i ? -1 : 1;
      const heel = .62 * smooth(depth * side, .07, .21) * heelIn * crouch * lowLegs;
      if (heel > 0) {
        const rise = .06 * (Math.cos(heel) - 1) + .13 * Math.sin(heel);
        const roll = .06 * Math.sin(heel) + .13 * (1 - Math.cos(heel));
        foot.target.x += strideAxis.x * roll;
        foot.target.z += strideAxis.z * roll;
        foot.target.y += rise;
        foot.toe.getWorldQuaternion(flatToe);
        tipAround(foot.ankle, rightAxis, heel);
        foot.toe.quaternion.copy(foot.ankle.getWorldQuaternion(world).invert().multiply(flatToe));
      }
      if (!lowWalk) continue;
      foot.target.y += .045 * Math.sin(Math.PI * foot.swing) * lowWalk;
      const phase = lowStride + contactStartOf('left', 0, 0, 0);
      const t = i ? (phase - contactStartOf('right', 0, 0, 0) + 2) % 1 : lowStride;
      const touch = (t > .5 ? smooth(t, .76, .98) : 1 - smooth(t, .02, .15)) * lowWalk;
      if (!touch) continue;
      // Tip about the toe, so the roll never drags a planted shoe.
      foot.toe.getWorldPosition(toeBefore);
      tipAround(foot.ankle, rightAxis, -.2 * touch);
      tipAround(foot.ankle, strideAxis, -.13 * side * touch);
      foot.toe.getWorldPosition(toe);
      foot.target.x += toeBefore.x - toe.x;
      foot.target.z += toeBefore.z - toe.z;
    }
  }

  // Seat the low shoes one by one, so neither lifts the hips off their line.
  function crouchGround(crouch, guide, leftKnee, rightKnee, slide, weight) {
    const own = crouch * lowLegs;
    if (!own) return;
    const rest = 1 - THREE.MathUtils.smoothstep(weight, 0, .5);
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], gap = airSoles[i]?.() ?? 0;
      const hold = Math.max(foot.inStance ? foot.influence : 0, rest)
        * (1 - THREE.MathUtils.smoothstep(stances[i][STANCE_LIFT], 0, .012));
      const lift = (gap < 0 ? -gap : -gap * hold) * own;
      if (Math.abs(lift) < 4e-4) continue;
      foot.ankle.getWorldPosition(foot.target).y += lift;
      // Same knee guide as the first solve, so the correction cannot swing it.
      placeFoot(foot, guide, i ? rightKnee : leftKnee, slide);
    }
  }

  // Front shoe flat under the lead knee, the other a stride behind. Only a
  // lifted shoe moves, one at a time.
  // A shoe under or ahead of the hips is being landed on, so the hips go to it
  // at once. One left behind pulls them down gently, and not at all once it
  // has let go of the ground.
  function hipDrop(w, drop, release, limit, dt, bend = .006) {
    let landing = 0, trailing = 0;
    for (const foot of legs) {
      const back = behind(w, foot);
      // A few millimetres is no lunge, wherever the shoe is. A steady walk
      // settles by that much in the middle of its stance.
      const need = Math.min(limit, requiredDrop(foot, bend));
      landing = Math.max(landing, need * (1 - back), Math.min(need, SETTLE_DROP));
      trailing = Math.max(trailing, Math.min(limit, requiredDrop(foot, bend === GRADE_BEND ? bend : .006)) * back);
    }
    return Math.max(landing, Math.min(trailing, drop + DROP_RATE * dt), drop * Math.exp(-release * dt));
  }

  // How far behind the hips, along the way the body faces, a shoe has fallen.
  function behind(w, foot) {
    foot.hip.getWorldPosition(hip);
    const along = (foot.target.x - hip.x) * Math.sin(w.yaw) + (foot.target.z - hip.z) * Math.cos(w.yaw);
    return THREE.MathUtils.smoothstep(-along, 0, .14);
  }

  // A shoe standing below a riser with its toe or heel over it would be seated
  // on the tread above, and float. Returns how far to draw it back.
  function riserShift(w, x, z, surfaces) {
    const sin = Math.sin(w.yaw), cos = Math.cos(w.yaw);
    const wx = w.x + cos*x + sin*z, wz = w.z + cos*z - sin*x;
    const reach = wz + Math.min(-SOLE_HEEL * cos, SOLE_TIP * cos);
    for (const p of surfaces) {
      if (p.kind === 'tread' && Math.abs(wx - p.x) <= p.w/2 && wz > p.front && reach < p.front)
        return p.front + .07 - reach;
    }
    return 0;
  }
  // The middle of a settling step, when a shoe can be carried over a riser.
  function stepArc(i) {
    if (!caughtFeet) return 0;
    if (lowStanding) return Math.sin(Math.PI * stances[i][STANCE_STEP]);
    return lowStepping === i ? Math.sin(Math.PI * lowStepTime) : 0;
  }

  function settleCrouch(w, dt, surfaces) {
    if (lowStanding) {
      // Take over from a standing step part way through.
      for (const s of stances) caughtStance(s, s[STANCE_X], s[STANCE_Z], s[STANCE_YAW], s[STANCE_LIFT]);
      lowStanding = false;
      lowStepping = -1;
    }
    if (lowStepping >= 0) {
      const s = stances[lowStepping];
      lowStepTime = Math.min(1, lowStepTime + dt / .22);
      const e = THREE.MathUtils.smootherstep(lowStepTime, 0, 1);
      for (let k = 0; k < 3; k++) s[STANCE_X + k] = lowFrom[k] + (lowTo[k] - lowFrom[k]) * e;
      s[STANCE_LIFT] = lowFrom[3] * (1 - e) + .045 * Math.sin(Math.PI * lowStepTime) ** 2;
      if (lowStepTime === 1) { s[STANCE_LIFT] = 0; lowStepping = -1; }
      return;
    }
    let worst = -1, error = 1;
    for (let i = 0; i < 2; i++) {
      const s = stances[i];
      if (s[STANCE_LIFT] > 0) s[STANCE_LIFT] = s[STANCE_LIFT] < .002 ? 0 : s[STANCE_LIFT] * Math.exp(-18 * dt);
      const side = i ? -1 : 1, front = i === frontFoot;
      const goalX = side * (front ? .128 : .142), goalZ = front ? .05 : -.2;
      const back = riserShift(w, goalX, goalZ, surfaces);
      const x = goalX - idleAnkle[i].x - Math.sin(w.yaw) * back, z = goalZ - idleAnkle[i].z + Math.cos(w.yaw) * back;
      const yaw = side * (front ? .03 : .13);
      let off = Math.max(Math.hypot(s[STANCE_X] - x, s[STANCE_Z] - z) / .045, Math.abs(s[STANCE_YAW] - yaw) / .25);
      // Near enough is not good enough for a shoe still caught across a riser.
      if (riserShift(w, idleAnkle[i].x + s[STANCE_X], idleAnkle[i].z + s[STANCE_Z], surfaces)) off = Math.max(off, 1.1);
      if (off > error) {
        worst = i;
        error = off;
        lowTo[0] = x; lowTo[1] = z; lowTo[2] = yaw;
      }
    }
    if (worst < 0) return;
    for (let k = 0; k < 4; k++) lowFrom[k] = stances[worst][STANCE_X + k];
    lowStepping = worst;
    lowStepTime = 0;
  }

  // An unarmed about-turn has no plant in the sim, so the pose keeps its own:
  // the outside shoe brakes ahead, the body turns over it, then it lets go.
  const turnCut = { cutFoot: 0, cutSprint: 1, cutTime: 0, cutYaw: 0, cutX: 0, cutZ: 0, stepX: 0, stepZ: 0,
    gate: 0, left: 0 };
  // Which way the braking knee points, away from the body's own heading.
  const cutKnee = new Float64Array(2);
  let turnBegan = false;
  // A jump or a slide takes the legs off the plant over TURN_LET, not at once.
  function turnPlant(w, dt, free, clear) {
    turnBegan = false;
    if (turnCut.cutFoot) {
      turnCut.cutTime += dt;
      if (clear) { turnCut.gate = cutGate; turnCut.left = 1; }
      else {
        // The marks come along as they fade, or the legs stretch after them.
        turnCut.left -= dt / TURN_LET;
        const along = dt * Math.min(1, 1 - turnCut.left);
        turnCut.cutX += w.vx*along; turnCut.cutZ += w.vz*along;
        turnCut.stepX += w.vx*along; turnCut.stepZ += w.vz*along;
      }
      if (turnCut.cutTime >= TURN_END || w.cutFoot || turnCut.left <= 0) turnCut.cutFoot = 0;
    } else if (free && !w.cutFoot && w.speed > 2.5 && Math.abs(w.turnAsk) > 1.8 &&
        // A real reversal: the stick asks for a heading against the travel.
        w.vx * Math.sin(w.yaw + w.turnAsk) + w.vz * Math.cos(w.yaw + w.turnAsk) < -.68 * w.speed) {
      aimCut(turnCut, w, Math.atan2(w.vx, w.vz), -Math.sign(w.turnAsk), true);
      // It lands well out in front, so the hips can sink behind it.
      turnCut.cutX += w.vx / w.speed * TURN_REACH;
      turnCut.cutZ += w.vz / w.speed * TURN_REACH;
      turnCut.cutTime = dt;
      turnCut.gate = cutGate; turnCut.left = 1;
      turnBegan = true;
    }
  }

  function plantCut(state, cut) {
    const i=cut.cutFoot>0 ? 0 : 1, support=legs[i], free=legs[1-i];
    const time=cut.cutTime, sprint=cut.cutSprint, about=cut===turnCut;
    // Letting go caps the plant; it never hurries a release already under way.
    const kept=about ? THREE.MathUtils.smoothstep(cut.left,0,1) : 1;
    const press=about ? THREE.MathUtils.smootherstep(time,0,.1)*
        Math.min(1-THREE.MathUtils.smootherstep(time,.25,TURN_PLANT),kept)*cut.gate :
      THREE.MathUtils.smootherstep(time,0,sprint ? .155 : .102)*
        (1-THREE.MathUtils.smootherstep(time,sprint ? .235 : .19,sprint ? .36 : .30));
    const sin=Math.sin(state.yaw),cos=Math.cos(state.yaw);
    // Turn the shoe partway into the corner before loading it. Hold its
    // heading through the push so the heel does not swivel with the root.
    // Unarmed, it turns a little further on its ball as the body passes over.
    const heading=cut.cutYaw-(about ? cut.cutFoot*1.65*THREE.MathUtils.smoothstep(time,.1,.34) : 0);
    slideRotation.setFromAxisAngle(axis.set(0,1,0),heading).multiply(flatShoes[i]);
    support.ankle.getWorldQuaternion(sole).slerp(slideRotation,press);
    support.ankle.quaternion.copy(support.ankle.parent.getWorldQuaternion(parent).invert().multiply(sole));
    support.toe.quaternion.slerp(support.restToe,press);
    const height=support.ankle.getWorldPosition(ankle).y-(airSoles[i]?.() ?? 0);
    to.set(cut.cutX,height,cut.cutZ);
    if (about) {
      // The ball stays where it landed; the heel swings round it.
      to.x+=(Math.sin(cut.cutYaw)-Math.sin(heading))*BALL;
      to.z+=(Math.cos(cut.cutYaw)-Math.cos(heading))*BALL;
    }
    // It leaves the floor to go: an about-turn's shoe is never dragged off.
    const leave=about ? THREE.MathUtils.smoothstep(Math.hypot(support.target.x-to.x,support.target.z-to.z),.02,.12)*
      Math.sin(Math.PI*THREE.MathUtils.smoothstep(time,.27,TURN_END)) : 0;
    support.target.lerp(to,press);
    support.target.y+=.09*leave;
    cutKnee[i]=about ? Math.atan2(Math.sin(heading-state.yaw),Math.cos(heading-state.yaw))*press : 0;
    // Let the knee on the inside pass clear of the supporting leg.
    const across=-cut.cutFoot*(sprint ? .21 : .245);
    const forward=about ? -.17+.45*THREE.MathUtils.smoothstep(time,.08,TURN_STEP) :
      sprint ? -.17+.39*THREE.MathUtils.smoothstep(time,.14,.32) : .04;
    const lift=(sprint ? .094 : .057)*Math.sin(Math.PI*Math.min(1,time/(about ? TURN_STEP : sprint ? .37 : .28)));
    const soleY=free.ankle.getWorldPosition(ankle).y-(airSoles[1-i]?.() ?? 0);
    to.set(state.x+cos*across+sin*forward,soleY+lift,state.z-sin*across+cos*forward);
    if (!about) free.target.lerp(to,press*.86);
    else {
      // It swings through and lands as the first step the new way, holds
      // that mark while the body passes over, then rejoins the run.
      if (time < TURN_STEP) { cut.stepX=to.x; cut.stepZ=to.z; }
      else { to.x=cut.stepX; to.z=cut.stepZ; }
      const off=THREE.MathUtils.smoothstep(time,.44,TURN_END);
      const held=THREE.MathUtils.smootherstep(time,0,.1)*Math.min(1-off,kept)*cut.gate;
      free.target.lerp(to,held);
      free.target.y+=.04*Math.sin(Math.PI*off);
      free.hip.getWorldPosition(hip);
      const reach=(free.thigh+free.shin)*.99, flat=Math.hypot(free.target.x-hip.x,free.target.z-hip.z);
      const up=hip.y-Math.sqrt(Math.max(0,reach*reach-flat*flat))-free.target.y;
      if (up>0) free.target.y+=up*held;
    }

    return press;
  }

  // A pad throws the body high and hands it back with no landing of its own.
  // Take that fall in the knees and trunk while the shoes stay where they are.
  const PAD_CUSHION = .26;
  let padFall = 0, padAge = PAD_CUSHION, padDepth = 0, padShare = 1;
  const padFeet = legs.map(() => new THREE.Vector3()), padAxis = new THREE.Vector3();
  function cushionPad(w, dt) {
    // Legs hanging from a grip, on a wall or carried over a vault take no
    // landing; one already under way is let go quickly.
    const borne = w.action || w.wallBlend > 0 || w.vaultTime < VAULT_END;
    if (borne) padFall = 0;
    else if (w.y > 0 && w.launchPad) { padFall = Math.max(padFall, -w.verticalVelocity); return; }
    else if (padFall > 4 && !w.impact) {
      padAge = 0;
      padShare = 1;
      padDepth = Math.min(.15, .02 * padFall);
    }
    padFall = 0;
    if (borne) padShare = Math.max(0, padShare - dt / .08);
    if (padAge >= PAD_CUSHION || !padShare) return;
    padAge += Math.min(dt, .1);
    // Down in eight ticks, easing into the knees, then a slower rise.
    const t = Math.min(1, padAge / PAD_CUSHION), bottom = 8 / 60 / PAD_CUSHION;
    const amount = padShare * (t < bottom ? THREE.MathUtils.smoothstep(t, 0, bottom)
      : 1 - THREE.MathUtils.smoothstep(t, bottom, 1));
    for (let i = 0; i < legs.length; i++) legs[i].ankle.getWorldPosition(padFeet[i]);
    pelvis.position.y -= padDepth * amount;
    padAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    tipAround(spine, padAxis, .18 * padDepth / .15 * amount);
    tipAround(neck, padAxis, -.1 * padDepth / .15 * amount);
    for (let i = 0; i < legs.length; i++) {
      legs[i].target.copy(padFeet[i]);
      placeFoot(legs[i], 1, w.yaw);
    }
  }

  // The cut being posed: its clock runs on past the plant, and the travel it
  // is fighting is taken when it starts.
  let cutAge = -1, cutSide = 0, cutRun = 0, cutSink = 0, cutGate = 1, cutChest = 0, travelX = 0, travelZ = 1;
  let cutYaw = 0, cutPast = 0;
  const cutLine = new THREE.Vector3(), cutRoot = new THREE.Vector3(), cutAxis = new THREE.Vector3();

  // Tip the trunk toward a world direction until hips to neck reach the angle.
  // Only ever adds lean, so a deeper gait pose is left alone.
  function leanCut(x, z, angle, amount) {
    neck.updateWorldMatrix(true, false);
    cutLine.setFromMatrixPosition(neck.matrixWorld).sub(cutRoot.setFromMatrixPosition(pelvis.matrixWorld));
    const turn = Math.max(0, angle - Math.atan2(cutLine.x * x + cutLine.z * z, cutLine.y)) * amount;
    if (!turn) return;
    cutAxis.set(z, 0, -x);
    tipAround(pelvis, cutAxis, .35 * turn);
    tipAround(spine, cutAxis, .5 * turn);
    tipAround(chest, cutAxis, .45 * turn);
    tipAround(neck, cutAxis, -.7 * turn);
    tipAround(head, cutAxis, -.25 * turn);
  }

  // A cut fights the old momentum: the trunk leans back against it and away
  // from the planted shoe, the arms spread, and the head leads the turn.
  function cutBody(w, dt, equipment, free) {
    const smooth = THREE.MathUtils.smoothstep;
    // Unarmed reversals have no plant in the sim. A sprint about-turn shows as
    // hard braking through a hard turn, a sidestep reversal as the sideways
    // travel changing sign under a hard push. A stop never crosses over.
    const idle = !w.cutFoot && cutAge < 0 && free;
    const sideways = w.vx * Math.cos(w.yaw) - w.vz * Math.sin(w.yaw);
    const about = turnBegan && free && !w.cutFoot;
    const shuffle = idle && sideways * cutPast < 0 && Math.abs(w.lateral) > .5 &&
      Math.abs(w.drive) < .3 && Math.abs(w.yaw - cutYaw) < dt;
    cutYaw = w.yaw;
    if (sideways) cutPast = sideways;
    if (about || shuffle || (w.cutFoot && (cutAge < 0 || w.cutTime < cutAge))) {
      cutAge = w.cutFoot ? w.cutTime : 0;
      cutSide = w.cutFoot || (shuffle ? -Math.sign(sideways) : turnCut.cutFoot);
      cutRun = w.cutFoot ? w.cutSprint : Number(about);
      // A plant already sits its hips down; the about-turn goes deeper still.
      cutSink = about ? .13 : shuffle ? .045 : .03 * cutRun;
      // A sidestep is caught as it sets off again, so its old travel is behind.
      const speed = Math.hypot(w.vx, w.vz) * (shuffle ? -1 : 1);
      travelX = speed ? w.vx / speed : Math.sin(w.yaw);
      travelZ = speed ? w.vz / speed : Math.cos(w.yaw);
    } else if (w.cutFoot) cutAge = w.cutTime;
    else if (cutAge >= 0) cutAge += dt;
    if (cutAge > (cutRun ? .56 : .46)) cutAge = -1;
    cutGate += (Number(free) - cutGate) * (1 - Math.exp(-14 * dt));
    if (cutAge < 0) { cutChest = 0; return; }
    const size = (cutRun ? 1 : .5) * cutGate;
    const load = smooth(cutAge, 0, cutRun ? .13 : .14) * (1 - smooth(cutAge, cutRun ? .36 : .28, cutRun ? .56 : .46));
    const held = equipment ? Math.min(1, Math.max(equipment.focus, equipment.hip, equipment.brace)) : 0;
    pelvis.position.y -= cutSink * load * cutGate;
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    // The arms are heavier: they open and close a beat behind the trunk.
    const spread = smooth(cutAge, 0, .2) * (1 - smooth(cutAge, cutRun ? .24 : .2, cutRun ? .56 : .46)) * size * (1 - held);
    // Out of a sprint cut the arms trade places with the push.
    const pump = cutRun ? smooth(cutAge, .17, .34) : 0;
    for (let i = 0; i < 2 && spread; i++) {
      const side = i ? -1 : 1, high = side !== cutSide;
      upperArms[i].quaternion.slerp(restArms[i], .7 * spread);
      tipAround(upperArms[i], rightAxis, THREE.MathUtils.lerp(high ? .3 : -.65, high ? -.55 : .45, pump) * spread);
      tipAround(upperArms[i], strideAxis, side * (high ? cutRun ? .95 : .88 : cutRun ? .6 : .45) * spread);
      flexElbow(i, (high ? .55 : .7) * spread);
    }
    // Head first, then ribs, while the hips are still coming round.
    let remain = THREE.MathUtils.euclideanModulo(Math.atan2(-travelX, -travelZ) - w.yaw + Math.PI, 2 * Math.PI) - Math.PI;
    if (cutRun && Math.abs(remain) > 2.4) remain = -cutSide * Math.abs(remain);
    const look = smooth(cutAge, .02, .14) * (1 - smooth(cutAge, cutRun ? .3 : .22, cutRun ? .5 : .4));
    const turn = THREE.MathUtils.clamp(remain, -1, 1) * (cutRun ? .38 : .2) * look * cutGate * (1 - held);
    cutChest += (turn * .55 - cutChest) * (1 - Math.exp(-14 * dt));
    tipAround(spine, vertical, cutChest * .45);
    tipAround(chest, vertical, cutChest * .55);
    tipAround(neck, vertical, (turn - cutChest) * .5);
    tipAround(head, vertical, (turn - cutChest) * .5);
    // Lean after the twist, so the angles hold: back against the travel, then
    // over to the side away from the braking shoe.
    leanCut(-travelX, -travelZ, cutRun ? .56 : .17, load * cutGate);
    if (cutRun) leanCut(-cutSide * travelZ, cutSide * travelX, .24, load * cutGate);
  }

  const trailWrist=new THREE.Vector3(), trailFingers=new THREE.Vector3(), catchPoint=new THREE.Vector3();
  // How much a ground slide is dropping in or rising out, and whether the
  // rising shoe has picked its spot.
  let slideIn = 0, slideOut = 0, slideLift = 0, slideGrab = 0, sliding = false, catching = false;
  // Seconds the controller takes to stand back up from a slide.
  const SLIDE_STAND = .36;
  // A part's own clock while dropping in or climbing out, else the slide's.
  const staged = (slide, drop, rise) => slide + slideIn * (drop - slide) + slideOut * (rise - slide);

  function slidePose(state, slide, surfaces, dt) {
    const { yaw } = state;
    const smooth = THREE.MathUtils.smoothstep;
    const settle = 1 - state.slideRemaining / SLIDE_GLIDE;
    // Gather the leading heel and bring the chest over the loaded leg
    // before extending the knee. The launch clip takes over at toe-off.
    const push = state.combatMoves && state.slideJump ? 4*slide*(1-slide) : 0;
    slideForward.set(Math.sin(yaw), 0, Math.cos(yaw));
    rightAxis.set(Math.cos(yaw), 0, -Math.sin(yaw));
    // Each part drops in and climbs out on its own clock. All of them meet the
    // plain blend when flat on the floor and at the ends.
    const ground = state.action !== PASSAGE, s = state.slide, u = 1 - s;
    const ease = sliding ? 1 - Math.exp(-20 * dt) : 1;
    slideIn += (Number(ground && state.slideRemaining > 0) - slideIn) * ease;
    slideOut += (Number(ground && !state.slideRemaining && !state.slideJump && state.jumpTime === JUMP_END) - slideOut) * ease;
    sliding = true;
    // Staying low under a beam, there is no run to come back to.
    const run = 1 - smooth(state.crouch - s, 0, .1);
    const hips = staged(slide, smooth(s, 0, .95), slide), sit = staged(slide, smooth(s, 0, .8), slide);
    const lean = staged(slide, smooth(s, .3, 1), slide);
    const lead = staged(slide, smooth(s, .15, .8), smooth(s, .3, 1)), plant = staged(slide, smooth(s, 0, .55), slide);
    const free = staged(slide, smooth(s, .05, .6), slide);
    // The palm leaves the floor before the hips rise.
    const palm = staged(slide, smooth(s, .1, 1), smooth(s, .55, 1));
    // Let the palm go at a nearly even rate on the way out, so the arm never whips.
    const lay = staged(slide, smooth(s, .1, 1), Math.pow(s, .9));
    // Entry: the chest stays over the plant leg, the lead shoe whips out and
    // the outside arm flies up.
    const forward = slideIn * bell(s, 0, .3, .4, .8), kick = slideIn * bell(s, .2, .45, .55, .9);
    const fly = slideIn * bell(s, .2, .5, .6, 1);
    // Exit: the tucked shoe catches, the hips roll over it and the chest drives.
    const drive = slideOut * run * bell(u, .1, .5, .7, 1), roll = slideOut * run * bell(u, .1, .45, .6, 1);
    const grab = slideOut * run * bell(u, 0, .22, .45, .7) * smooth(state.speed, 1, 3);
    // Flat out: the floor chatters through the body and fades with the speed.
    const held = ground ? smooth(s, .9, 1) : 0, t = poseTime + (state.idleOffset ?? 0);
    const chatter = .0032 * held * smooth(state.speed, 1.5, 5)
      * (.5 + .34 * Math.sin(44.6 * t) + .16 * Math.sin(54.7 * t + 1.3));
    const back = ground ? .1 * lean : 0;
    // Sit back behind the extended heel. The free hand trails the hips and
    // the opposite arm comes forward to balance the bent leg.
    // The block rig's seated hip is closer to its lower surface.
    const seat = hasBootSoles ? 0.10 : 0.209;
    pelvis.position.y += (seat - pelvis.position.y) * hips + chatter;
    pelvis.position.z += (-0.12 - pelvis.position.z) * hips + .1 * roll;
    tipAround(pelvis, rightAxis, -0.55 * sit);
    tipAround(spine, rightAxis, (0.04 + 0.30 * settle) * lean - back + .28 * forward + .34 * drive + .32*push);
    tipAround(chest, rightAxis, .2 * forward + .26 * drive);
    tipAround(chest, slideForward, -0.15 * lean);
    // Chin down, looking along the lead leg.
    tipAround(neck, rightAxis, 0.34 * lean + 1.6 * back - .24 * forward - .32 * drive - .16*push);
    tipAround(head, rightAxis, 0.14 * lean + .6 * back - .12 * forward - .2 * drive);
    tipAround(upperArms[0], slideForward, 0.46 * slide);
    // The near arm stays back as the chest drives, or the hand is flung with it.
    tipAround(upperArms[0], rightAxis, -drive);
    tipAround(upperArms[0], rightAxis, ((hasBootSoles ? 1.76 : 1.16) - 0.30 * settle) * slide);
    tipAround(hands[0], rightAxis, 0.53 * slide);
    tipAround(upperArms[1], slideForward, -0.42 * free - .16 * fly + .04 * held * Math.sin(3.1 * t));
    tipAround(upperArms[1], rightAxis, -0.87 * free + .34 * fly + .055 * held * Math.sin(5.3 * t));
    flexElbow(1,.74*free - .3*fly);
    if(ground){
      // Lower the near shoulder into the skid. The trailing palm takes
      // weight under the shoulder, then peels away before the hips rise.
      const settled=smooth(settle,0,1);
      tipAround(spine,slideForward,-.18*lean);
      tipAround(head,slideForward,.13*lean);
      tipAround(upperArms[1],rightAxis,(.37*settled-.04)*free);
      flexElbow(1,(.14-.28*settled)*free);
      curlFingers(1,(.24-.12*settled)*slide);
      // The fingertips ride a touch high while the hips are still coming down.
      trailWrist.set(state.x,.072+.51*(1-palm)+.014*slideIn*bell(s,.5,.75,.9,1),state.z).addScaledVector(rightAxis,.4)
        .addScaledVector(slideForward,-.5+.103*settled);
      trailFingers.copy(rightAxis).addScaledVector(slideForward,-.745);
      contacts.place(0,state,trailWrist,lay,vertical,trailFingers,.345,.04,.9,-.7,.45,.3);
    }
    // The floor fit below must leave the kicking shoe in the air.
    slideLift = .14 * kick * lead;
    slideGrab = grab;
    if (!grab) catching = false;
    else if (!catching) {
      // Set the spot once, a little ahead of where the hips will arrive.
      catching = true;
      catchPoint.set(state.x, .09, state.z).addScaledVector(rightAxis, -.12)
        .addScaledVector(slideForward, .3 + state.speed * SLIDE_STAND * Math.max(0, .22 - u));
    }
    for (let i = 0; i < legs.length; i++) {
      const foot = legs[i], front = i === 0, weight = front ? lead : plant;
      const reach = front ? (foot.thigh + foot.shin) * 0.95 - 0.12 - .25*push : 0.18 - .2*push;
      slideAnkle.set(state.x, 0.09 + (front ? .14 * kick : 0), state.z).addScaledVector(slideForward, reach)
        .addScaledVector(rightAxis, front ? 0.17 : -0.30);
      if (!ground) {
        // Let the bent leg open into the carve and the lead heel dig
        // in under braking. The regular grade solve fits both soles.
        const turn=state.passageTurn, brake=state.passageBrake;
        const flex=Math.sin(state.actionTime*5.3+state.z*.33);
        slideAnkle.x+=(front ? .08 : .065)*turn + (front ? -.035 : .046)*brake;
        slideAnkle.z+=front ? .048*brake : .035*turn+.03*flex-.075*brake;
        // Gather the outside leg as the boot approaches the lip. Crossing
        // the lateral edge for even one tick levels a loaded shoe in mid-carve.
        const ramp=surfaces.passages[state.passage-1].floor;
        const lateral=slideAnkle.x-ramp.x, start=ramp.w*.5-.31;
        const over=Math.abs(lateral)-start;
        if(over>0)slideAnkle.x=ramp.x+Math.sign(lateral)*(start+.135*Math.tanh(over/.135));
      }
      foot.target.lerp(slideAnkle, weight);
      if (!front) foot.target.lerp(catchPoint, grab);
      // Rotate the sole in world space before solving the knee so the
      // ankle keeps the toe-up angle as the heel makes contact.
      slideRotation.setFromAxisAngle(axis.set(0, 1, 0), yaw + (front ? 0.14 : -0.55)).multiply(flatShoes[i]);
      if (front) slideRotation.premultiply(rotation.setFromAxisAngle(rightAxis, -1.02));
      foot.ankle.getWorldQuaternion(sole).slerp(slideRotation, weight);
      if (!front && grab) sole.slerp(slideRotation.setFromAxisAngle(axis, yaw).multiply(flatShoes[i]), grab);
      foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parent).invert().multiply(sole));
      foot.toe.quaternion.slerp(foot.restToe, weight);
    }
  }

  // Drive the receiving knee over the bar, then unfold the shoe into
  // its running contact. The trailing heel stays up until it has passed.
  function hurdleStride(w, t, lead) {
    const smooth = THREE.MathUtils.smoothstep;
    const drive = smooth(t, .1, .38) * (1 - smooth(t, .55, .85));
    const tuck = smooth(t, .14, .48) * (1 - smooth(t, .63, .88));
    // The arms trade through while the legs are still passing the bar.
    const trade = 1 - 1.4 * smooth(t, .35, .75);
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    tipAround(spine, rightAxis, .32 * drive);
    tipAround(neck, rightAxis, -.20 * drive);
    for (let i = 0; i < legs.length; i++) {
      const front = i === lead, foot = legs[i];
      tipAround(upperArms[i], rightAxis, (front ? .30 : -.30) * drive * trade);
      foot.ankle.getWorldPosition(foot.target);
      // placeFoot borrows this vector, so set it again for each leg.
      strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
      // The lead shin keeps reaching and the trail knee opens out to the
      // side and comes through, rather than both legs holding one lunge.
      const through = smooth(t, .35, .85);
      to.set(w.x, model.position.y + (front ? .30 : .46 + .05 * through), w.z)
        .addScaledVector(rightAxis, (i ? -1 : 1) * (front ? .13 : .13 + .11 * through))
        .addScaledVector(strideAxis, front ? .16 + .36 * smooth(t, .15, .75) : -.54 + .40 * through);
      foot.target.lerp(to, front ? drive : tuck);
      placeFoot(foot, front ? drive : tuck, w.yaw);
    }
  }

  function ownership(w, equipment) {
    if (atDoor || w.y > 0 || w.vaultTime < VAULT_END || w.action || w.jumpTime < JUMP_END || w.impact || w.narrow) return 0;
    const held = equipment ? Math.max(equipment.focus, equipment.hip, equipment.brace) : 0;
    if (w.slide > 0) return 0;
    return (1 - crouchBlend(w.crouch)) * (1 - Math.min(1, w.balance)) * (1 - Math.min(1, held));
  }

  // Shoes keep their place through a stop, then take small lifted steps into
  // the standing stance. Offsets only move under a shoe that is off the floor.
  function placeStance(w, dt, surfaces) {
    const air = w.y > 0 || w.vaultTime < VAULT_END || w.action || w.slide > 0;
    const moving = w.weight > .04 || w.speed > .12;
    const low = w.crouch > 0 && lowLegs > .5;
    // A step already under way lands first, or the shoe would stop dead. No
    // longer than one step takes, so the stance is always caught.
    restFor = air || moving ? 0 : restFor + dt;
    const still = !air && !moving && (stepper < 0 || restFor > STEP_WAIT) && w.jumpTime >= JUMP_END &&
      (!w.crouch || low) && !w.narrow && !w.balance &&
      !w.edge && !w.impact && !w.touchWeight && !w.cutFoot && !w.guard;
    if (still) {
      if (!caughtFeet) { catchFeet(); lowStepping = -1; }
      else if (!w.pivotFoot && !w.leftYaw && !w.rightYaw) {
        // Rising, the feet stay split while the front leg drives, then gather.
        if (low && !(crouchRise > .5 && w.crouch < .45)) settleCrouch(w, dt, surfaces);
        else { lowStanding = true; settleStance(stances, frontFoot, dt); }
      }
      caughtFeet = true;
    } else if (air || moving || w.guard) caughtFeet = false;
    const sin = Math.sin(w.yaw), cos = Math.cos(w.yaw), hold = 1 - Math.min(1, w.guard);
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], s = stances[i];
      // A wide crouched stance only closes under a swinging shoe.
      if (air || (moving && ((!w.crouch && !foot.inStance) || foot.swing > 0))) {
        const fade = Math.exp(-(air ? 16 : 11) * dt);
        for (let k = STANCE_X; k <= STANCE_LIFT; k++) s[k] *= fade;
      } else if (moving) s[STANCE_LIFT] *= Math.exp(-11 * dt); // Setting off mid-step, it still comes down.
      const x = s[STANCE_X] * hold, z = s[STANCE_Z] * hold;
      foot.shift.set(x * cos + z * sin, s[STANCE_LIFT] * hold, z * cos - x * sin);
    }
  }

  function catchFeet() {
    let fresh = !seenFeet;
    for (let i = 0; i < 2 && !fresh; i++) {
      model.worldToLocal(to.copy(lastAnkles[i]));
      model.worldToLocal(from.copy(lastToes[i]));
      const x = to.x - idleAnkle[i].x, z = to.z - idleAnkle[i].z;
      const turn = Math.atan2(from.x - to.x, from.z - to.z) - idleHeading[i];
      // A respawn or a long teleport has nothing to step from.
      fresh = Math.hypot(x, z) > .6;
      caughtStance(stances[i], x, z, Math.atan2(Math.sin(turn), Math.cos(turn)),
        Math.max(0, lastHeights[i] - idleAnkle[i].y - .006));
      const foot = legs[i];
      foot.planted = foot.inStance = false;
      foot.contactBlend = foot.influence = 0;
      foot.slipAge = SLIP_TIME;
      foot.treadward = 0;
      foot.stepOver = false;
    }
    frontFoot = fresh || stances[1][STANCE_Z] > stances[0][STANCE_Z] ? 1 : 0;
    if (fresh) for (let i = 0; i < 2; i++) standingStance(stances[i], i ? -1 : 1, i === frontFoot);
  }

  // A tight sprint elbow or a low landing can take a hand or forearm into
  // the hip. Carry that arm just outside, by as much as it is in.
  const hipA = new THREE.Vector3(), hipB = new THREE.Vector3(), kneeAt = new THREE.Vector3();
  const limbFrom = new THREE.Vector3(), limbTo = new THREE.Vector3(), limbAt = new THREE.Vector3();
  const segment = new THREE.Line3(), nearest = new THREE.Vector3();
  const knuckles = hands.map(h => h.children.find(j => j.name.startsWith('middle_01')));
  function intrusion(from, to, radius) {
    segment.set(from, to);
    segment.closestPointToPoint(limbAt, true, nearest);
    return radius - nearest.distanceTo(limbAt);
  }
  function clearHips(w, weight = 1) {
    model.updateMatrixWorld(true);
    legs[0].hip.getWorldPosition(hipA);
    legs[1].hip.getWorldPosition(hipB);
    for (let i = 0; i < 2; i++) {
      elbows[i].getWorldPosition(limbFrom);
      hands[i].getWorldPosition(limbTo);
      // Past the wrist: to the knuckles, or on along the forearm.
      if (knuckles[i]) knuckles[i].getWorldPosition(to).sub(limbTo).multiplyScalar(1.5);
      else to.subVectors(limbTo, limbFrom).multiplyScalar(.35);
      to.add(limbTo);
      let depth = 0;
      for (let k = 0; k <= 6; k++) {
        // Three samples down the forearm, then the hand.
        if (k < 3) limbAt.lerpVectors(limbFrom, limbTo, .33 + .22 * k);
        else limbAt.lerpVectors(limbTo, to, (k - 3) / 3);
        depth = Math.max(depth, intrusion(hipA, hipB, k < 3 ? .12 : .115));
        legs[i].knee.getWorldPosition(kneeAt);
        depth = Math.max(depth, intrusion(i ? hipB : hipA, kneeAt, k < 3 ? .105 : .1));
      }
      // A light brush is only the jacket.
      if (depth <= .014) continue;
      strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
      tipAround(upperArms[i], strideAxis, (i ? -1 : 1) * weight * Math.min(.14, (depth - .014) * 2.6));
    }
  }

  // Going into a roll the balls tap once, then ride through just off the
  // floor and leave with the tuck, so the shoes are not dragged along at the
  // running speed. This moves them after the floor fit, or the body would
  // only follow them down.
  function rollFeet(w) {
    if (w.impact !== ROLL && w.impact !== SHOULDER || w.y > .02 || w.action || w.vaultTime < VAULT_END) return;
    const t = w.impactTime;
    // The reach is at its lowest here by itself.
    const tap = 1 - THREE.MathUtils.smoothstep(Math.abs(t - .1), 0, .085);
    const clear = .055 * (1 - THREE.MathUtils.smoothstep(t, .19, .27));
    if (clear <= 0) return;
    for (let i = 0; i < 2; i++) {
      const foot = legs[i];
      const height = foot.toe.getWorldPosition(to).y - w.groundY;
      // A shoe already tucked up is left alone.
      let lift = THREE.MathUtils.lerp(Math.max(0, clear - height), .023 - height,
        tap * (1 - THREE.MathUtils.smoothstep(height, .045, .085)));
      // The tap never sinks a deep sole into the floor.
      if (lift < 0) lift = Math.max(lift, Math.min(0, w.groundY - .022 - (airSoles[i]?.() ?? w.groundY)));
      if (!lift) continue;
      foot.ankle.getWorldPosition(foot.target).y += lift;
      placeFoot(foot, 1, w.yaw);
    }
  }

  // Coming out of it the tuck still carries the shoes along with the body. The
  // one that takes the weight stays where it came down and peels off its heel.
  // The one that steps through is picked up by how fast it travels.
  const rollSteps = legs.map(() => ({ held: false, x: 0, z: 0, atX: 0, atZ: 0, offX: 0, offZ: 0, lift: 0, time: -1 }));
  const ballAt = new THREE.Vector3(), ankleAt = new THREE.Vector3();
  function rollSteady(w, dt) {
    if (w.impact !== ROLL && w.impact !== SHOULDER || w.y > .02 || w.action || w.vaultTime < VAULT_END) return;
    const t = w.impactTime / w.impactDuration;
    if (t < .42 || dt < .001) return;
    const fade = THREE.MathUtils.smoothstep(t, .42, .5) * (1 - THREE.MathUtils.smoothstep(t, .95, 1));
    const pace = Math.max(1.5, w.speed);
    strideAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], step = rollSteps[i];
      foot.toe.getWorldPosition(ballAt);
      foot.ankle.getWorldPosition(ankleAt);
      const height = ballAt.y - w.groundY;
      const fresh = !(w.impactTime > step.time && w.impactTime - step.time < .1);
      step.time = w.impactTime;
      if (fresh) { step.held = false; step.offX = step.offZ = step.lift = 0; step.x = ballAt.x; step.z = ballAt.z; continue; }
      const moved = Math.hypot(ballAt.x - step.x, ballAt.z - step.z) / dt;
      step.x = ballAt.x; step.z = ballAt.z;
      // Loaded: low, and slower than the body that is passing over it. With the
      // other shoe still up this one has to carry him.
      const other = legs[1 - i].toe.getWorldPosition(to).y - w.groundY, alone = other > .1;
      const low = height < .075, slow = moved < (alone ? 1.5 : 1.05) * pace;
      const seenX = ballAt.x + step.offX, seenZ = ballAt.z + step.offZ;
      if (!step.held && low && slow && t < .9) { step.held = true; step.atX = seenX; step.atZ = seenZ; }
      if (step.held) {
        foot.hip.getWorldPosition(to);
        const span = Math.hypot(to.x - step.atX, to.y - w.groundY - .09, to.z - step.atZ);
        if (!low || !slow || t >= .9 || span > .97 * (foot.thigh + foot.shin)) step.held = false;
      }
      const wasX = step.offX, wasZ = step.offZ;
      if (step.held) { step.offX = step.atX - ballAt.x; step.offZ = step.atZ - ballAt.z; }
      else { const k = Math.exp(-dt / .05); step.offX *= k; step.offZ *= k; }
      const offX = step.offX * fade, offZ = step.offZ * fade;
      const travel = step.held ? 0 : moved + Math.hypot(step.offX - wasX, step.offZ - wasZ) / dt;
      // It stays close to the floor while the other is up, or he floats.
      const clear = step.held ? 0 : .035 + THREE.MathUtils.lerp(.1, .008, THREE.MathUtils.smoothstep(other, .055, .1))
        * THREE.MathUtils.smoothstep(travel / pace, .3, 1.45);
      const want = Math.max(0, clear - height);
      step.lift += (want - step.lift) * (1 - Math.exp(-dt * (want > step.lift ? 32 : 70)));
      const lift = step.lift * fade;
      const behind = -(offX * Math.sin(w.yaw) + offZ * Math.cos(w.yaw));
      const heel = .85 * THREE.MathUtils.smoothstep(behind, .06, .36);
      if (lift < 1e-5 && Math.abs(offX) + Math.abs(offZ) < 1e-5) continue;
      // Roll the shoe about its ball, so the heel rises as he goes over it.
      ankleAt.sub(ballAt).applyAxisAngle(strideAxis, heel).add(ballAt);
      foot.target.set(ankleAt.x + offX, ankleAt.y + lift, ankleAt.z + offZ);
      placeFoot(foot, 0, w.yaw);
      // placeFoot reuses the shared axis.
      strideAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
      if (heel) { tipAround(foot.ankle, strideAxis, heel); tipAround(foot.toe, strideAxis, -heel); }
    }
    // The hands were swung past where the thighs used to be.
    clearHips(w, fade);
  }

  function rememberFeet() {
    for (let i = 0; i < 2; i++) {
      legs[i].ankle.getWorldPosition(lastAnkles[i]);
      legs[i].toe.getWorldPosition(lastToes[i]);
      // A caught stance is set on the flat pose, and the course lifts it again.
      lastHeights[i] = model.worldToLocal(to.copy(lastAnkles[i])).y - courseRise[i];
    }
    seenFeet = true;
  }

  // Lean, bank, follow-through and foot impact above the hips.
  // How hard the arms are driving a run that is just setting off.
  let pushArm = 0;
  function moveTrunk(w, phase, jog, run, directional, gaitWeight, dt) {
    const m = motion.out, own = m[OWNERSHIP];
    // Pushing off to run, they drive from the first step, before the blended
    // gait has bent them itself.
    const push = THREE.MathUtils.smoothstep(w.drive, .3, .7) * (1 - directional)
      * (1 - THREE.MathUtils.smoothstep(jog + run, .2, 1));
    pushArm += (push - pushArm) * (1 - Math.exp(-11 * dt));
    if (pushArm < .001) pushArm = 0;
    // Sprinting free, the elbow folds as the arm comes through and the hand
    // drives up toward the chin. It leaves as soon as anything claims the
    // arms, through two filters so the elbow never changes speed in one tick.
    const free = w.passage ? 0 : run * Math.min(owned, own) * (1 - armed)
      * (1 - THREE.MathUtils.smoothstep(m[BRAKE] / BRAKE_LEAN, 0, .25));
    const catchUp = 1 - Math.exp(-(free > pump ? 5 : 14) * dt);
    pumpAim += (free - pumpAim) * catchUp;
    pump += (pumpAim - pump) * catchUp;
    if (!own) return;
    const drive = own * pushArm;
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    const leftStart = contactStartOf('left', jog, run, directional), rightStart = contactStartOf('right', jog, run, directional);
    const leftSince = (phase - leftStart + 1) % 1, rightSince = (phase - rightStart + 1) % 1;
    const amp = own * gaitWeight * w.weight * (1 - .5 * directional)
      * (.35 + .65 * THREE.MathUtils.smoothstep(w.speed, 1.3, 5.7));
    const left = amp * footImpact(leftSince), right = amp * footImpact(rightSince);
    const jolt = .044 * (left + right), tip = .028 * (left - right);
    const pitch = m[CHEST_PITCH] + m[CARRY] - .45 * m[PELVIS_PITCH];
    const roll = m[CHEST_ROLL] - .45 * m[PELVIS_ROLL];
    const twist = m[CHEST_YAW] - m[PELVIS_YAW];
    // The gaze already leads a commanded look. Only fill in what it leaves.
    const eyes = .5 * (m[HEAD_YAW] * (1 - THREE.MathUtils.smoothstep(Math.abs(w.lookYaw), 0, .3)) - m[CHEST_YAW]);
    tipAround(spine, rightAxis, .65 * pitch);
    tipAround(spine, strideAxis, -.65 * roll);
    tipAround(spine, vertical, .6 * twist);
    tipAround(chest, rightAxis, .35 * pitch + jolt);
    tipAround(chest, strideAxis, -.35 * roll - tip);
    tipAround(chest, vertical, .4 * twist);
    // Give half of the lean back so the eyes stay on the horizon.
    tipAround(neck, rightAxis, -.5 * m[HEAD_PITCH] - .7 * m[CARRY] - .6 * jolt);
    tipAround(neck, strideAxis, .5 * m[HEAD_ROLL] + .6 * tip);
    tipAround(neck, vertical, eyes);
    tipAround(head, vertical, eyes);
    // Braking: the trunk goes back over the hips and the chin stays down. Out
    // of a sprint it folds forward instead and the eyes stay up.
    const back = m[BRAKE_BACK], fold = m[BRAKE_FOLD];
    tipAround(spine, rightAxis, .45 * fold - .2 * back);
    tipAround(chest, rightAxis, .25 * fold - .1 * back);
    tipAround(neck, rightAxis, .3 * back - .45 * fold);
    tipAround(head, rightAxis, .2 * back - .3 * fold);
    // Seen from behind, a jogger's elbow swings out and up as it goes back and
    // comes in again on the way forward. A sprinter's is furthest out in front
    // as the hand drives up, and behind the hand hangs under it. Walking arms
    // only swing a little wider.
    const wide = own * gaitWeight * w.weight * (1 - directional) * (1 - armed), flare = .75 * jog * wide, sprinting = pump * (1 - directional);
    const stroll = own * gaitWeight * w.weight * (1 - directional) * Math.max(0, 1 - jog - run) * (1 - armed);
    // Turning on the spot the ribs go round ahead of the hips, and the hanging
    // arms drift out and trail the turn.
    const whirl = -m[PELVIS_YAW] / (9 * Math.PI / 180) * (1 - w.weight) * (1 - armed) * (1 - Math.min(1, w.crouch));
    tipAround(spine, vertical, .07 * whirl);
    tipAround(chest, vertical, .08 * whirl);
    tipAround(neck, vertical, -.06 * whirl);
    // Stepping sideways the arms are held ready; stepping back they just hang.
    const sidle = own * gaitWeight * w.weight * THREE.MathUtils.clamp(directional - w.backStep, 0, 1) * (1 - armed) * (1 - Math.min(1, w.crouch));
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      // Each arm is furthest forward as the opposite shoe lands.
      const stride = Math.cos(2 * Math.PI * (i ? leftSince : rightSince));
      // A weapon in hand, or just put away, keeps these arms to itself.
      const loose = 1 - armed;
      const swing = (m[SWING_ON] * (i ? .5 : .62) + (.24 * m[ARM_BOOST] + .42 * drive) * stride) * loose + (.12 + .12 * stride) * pump;
      // The arms hang toward gravity while the ribs tip under them.
      tipAround(upperArms[i], rightAxis, (-.4 * m[CHEST_PITCH] - 1.6 * fold) * loose - swing);
      // Bent arms come forward to check the weight, a little off the ribs.
      // The right one leads and settles first; the left trails it.
      const reach = m[i ? BRAKE : BRAKE_ARM] / BRAKE_LEAN * loose;
      tipAround(upperArms[i], rightAxis, (i ? .06 : -.1) * reach - .11 * stride * stroll);
      const behindBack = .5 - .5 * stride;
      tipAround(upperArms[i], strideAxis, side * ((i ? .4 : .32) * reach
        + (.19 + .33 * behindBack * behindBack) * flare + (.42 - .24 * behindBack) * sprinting + .13 * sidle + .2 * whirl * whirl));
      tipAround(upperArms[i], vertical, side * .2 * stride * sprinting);
      tipAround(upperArms[i], rightAxis, -side * .24 * whirl);
      flexElbow(i, (Math.max(-.03, m[ELBOW] * (i ? 1.7 : 1.45)) + .12 * m[ARM_BOOST] + .85 * drive) * loose + (i ? .75 : .95) * Math.max(0, reach)
        + .38 * sidle + .22 * whirl * whirl
        + .65 * (.5 + .5 * stride) ** 2 * pump);
      const collar = upperArms[i].parent;
      if (collar !== chest) tipAround(collar, strideAxis, -side * .075 * loose * (i ? right : left));
    }
  }

  // Tilt from the ankles and shift the weight. The legs are solved again
  // afterwards, so the shoes stay where the gait put them.
  function moveHips(w) {
    const m = motion.out;
    if (!m[OWNERSHIP]) return;
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    pelvis.position.x += .2 * m[PELVIS_ROLL];
    pelvis.position.z += .06 * Math.max(0, m[PELVIS_PITCH]);
    // Sit down and back against a stop, behind the leading shoe.
    const sit = Math.max(0, m[BRAKE] / BRAKE_LEAN);
    pelvis.position.y -= .125 * sit;
    pelvis.position.z -= .1 * sit;
    tipAround(pelvis, rightAxis, .75 * m[BRAKE_FOLD] - .15 * m[BRAKE_BACK]);
    // Load the standing leg before the other shoe leaves the floor.
    if (w.pivotFoot) pelvis.position.x -= .018 * w.pivotFoot * bell(w.pivotClock, 0, .045, .13, .18) * m[OWNERSHIP];
    tipAround(pelvis, rightAxis, .45 * m[PELVIS_PITCH]);
    tipAround(pelvis, strideAxis, -.45 * m[PELVIS_ROLL]);
    tipAround(pelvis, vertical, m[PELVIS_YAW]);
  }

  // Occasional business while waiting. Head, shoulders and forearms only:
  // the wrists stay in line with their cuffs.
  function fidget(weight) {
    const id = idling[IDLE_FIDGET];
    if (id < 0) return;
    const t = idling[IDLE_FIDGET_TIME], amount = idling[IDLE_FIDGET_WEIGHT] * weight, way = idling[IDLE_FIDGET_SIDE];
    if (id === NECK_STRETCH) {
      const one = bell(t, .15, .85, 1.1, 1.65), two = bell(t, 1.35, 1.95, 2.15, 2.75);
      const roll = (.38 * one - .32 * two) * way * amount;
      tipAround(neck, strideAxis, .55 * roll);
      tipAround(head, strideAxis, .45 * roll);
      tipAround(head, rightAxis, .12 * (one + two) * amount);
      tipAround(chest, rightAxis, -.012 * (one + two) * amount);
    } else if (id === SHOULDER_ROLL) {
      const i = way > 0 ? 1 : 0, side = i ? -1 : 1, collar = upperArms[i].parent;
      const u = THREE.MathUtils.smoothstep(t, .1, 1.65), turn = 2 * Math.PI * u;
      const up = .18 * (1 - Math.cos(turn)) * amount, back = .24 * Math.sin(turn) * amount;
      const press = Math.sin(Math.PI * u) ** 2 * amount;
      if (collar !== chest) {
        tipAround(collar, strideAxis, side * up);
        tipAround(collar, vertical, side * back);
      }
      tipAround(upperArms[i], strideAxis, -side * up * .75);
      tipAround(upperArms[i], vertical, -side * back * .6);
      tipAround(neck, strideAxis, -side * .2 * press);
      tipAround(chest, strideAxis, side * .05 * press);
      tipAround(chest, vertical, side * .06 * Math.sin(turn) * amount);
    } else if (id === WRIST_CHECK) {
      const up = bell(t, .1, .75, 2.05, 2.7) * amount, turn = bell(t, 1, 1.35, 1.55, 1.95) * amount;
      tipAround(upperArms[0], rightAxis, -.5 * up);
      tipAround(upperArms[0], vertical, -.55 * up);
      flexElbow(0, 1.4 * up);
      elbows[0].quaternion.multiply(rotation.setFromAxisAngle(arms[0].shaft, -.8 * up + .55 * turn));
      // The wrist is held out ahead of the chin: the eyes drop straight to it.
      tipAround(neck, rightAxis, .3 * up);
      tipAround(head, rightAxis, .27 * up);
      tipAround(chest, rightAxis, .04 * up);
    } else if (id === LOOK_BACK) {
      const look = bell(t, .05, .75, 1.7, 2.55) * way * amount;
      tipAround(spine, vertical, .09 * look);
      tipAround(chest, vertical, .2 * look);
      tipAround(neck, vertical, .5 * look);
      tipAround(head, vertical, .46 * look);
    } else {
      const loose = bell(t, .05, .35, 1.3, 1.75) * amount, shake = Math.sin(2 * Math.PI * 4.2 * t) * loose;
      tipAround(upperArms[1], strideAxis, -.15 * loose);
      tipAround(upperArms[1], rightAxis, -.15 * loose);
      flexElbow(1, .5 * loose + .09 * shake);
      elbows[1].quaternion.multiply(rotation.setFromAxisAngle(arms[1].shaft, .45 * shake));
      tipAround(neck, rightAxis, .1 * loose);
      tipAround(head, vertical, -.18 * loose);
    }
  }

  // Contrapposto, breathing and a glance over planted shoes. The hips move
  // across first, the ribs follow and the head stays level.
  function stand(w, weight, draw) {
    const t = poseTime + (w.idleOffset ?? 0), ease = THREE.MathUtils.smootherstep;
    const breath = idling[IDLE_BREATH], calmBreath = THREE.MathUtils.clamp(breath, -1, 1);
    // Breathing that reads from behind: shoulders up and ribs back with the
    // arms riding along, over hips that drift a few millimetres on their feet.
    // The hips only leave their old line once both shoes are down to stay.
    const air = breath * still, turn = 2 * Math.PI * t, planted = Math.min(still, onLeg);
    // Behind a drawn weapon the trunk squares up and only the hips shift.
    const square = 1 - Math.min(1, 2*draw), hips = idling[IDLE_SHIFT] * onLeg, ribs = idling[IDLE_CHEST] * onLeg * square;
    // The glance makes way for a fidget and returns after it, never in one frame.
    const id = idling[IDLE_FIDGET], at = idling[IDLE_FIDGET_TIME];
    const fidgeting = id < 0 ? 0 : idling[IDLE_FIDGET_WEIGHT]
      * ease(at,0,.4) * (1-ease(at,FIDGET_TIME[id]-.4,FIDGET_TIME[id]));
    const cycle = t % 13.7;
    // A glance has a quick turn, a short hold and a slower return. Leave
    // room for the player's look direction to take over during a pivot.
    const glance = (.39*ease(cycle,1.8,2.48)*(1-ease(cycle,3.2,4.35))
      - .31*ease(cycle,8.1,8.68)*(1-ease(cycle,9.05,9.97))) * weight
      * (1-ease(Math.abs(w.lookYaw),0,.22)) * (1-fidgeting);
    pelvis.position.x += .043*hips + (.004*Math.sin(turn/6.7) + .0018*Math.sin(turn/3.8))*planted;
    pelvis.position.z += .003*Math.sin(turn/8.3)*planted;
    // The breath belongs to the chest: the hips hardly ride it.
    pelvis.position.y -= (.012 + .008*idling[IDLE_DIP])*weight - (.003*weight - .002*planted)*calmBreath;
    rightAxis.set(Math.cos(w.yaw),0,-Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    // The loaded hip rides high and the shoulders tip the other way.
    const list = .104*hips*square, tilt = .052*ribs, bend = .035*(hips - ribs)*square;
    tipAround(pelvis,strideAxis,list);
    tipAround(spine,strideAxis,-.65*(list+tilt)+bend);
    tipAround(chest,strideAxis,-.35*(list+tilt));
    tipAround(neck,strideAxis,tilt-bend);
    tipAround(chest,rightAxis,-.024*breath*weight*square - .006*air);
    tipAround(chest,vertical,.09*glance);
    tipAround(neck,vertical,.46*glance);
    tipAround(head,vertical,.45*glance);
    tipAround(neck,rightAxis,.01*breath*weight + .012*air);
    tipAround(head,rightAxis,.014*breath*weight - .006*air - .18*glance);
    const lift = .022*breath*weight + .026*air;
    for (let i=0;i<2;i++) {
      const collar = upperArms[i].parent, side = i ? -1 : 1;
      if (collar === chest) continue;
      tipAround(collar,strideAxis,side*lift);
      // The arm rises with its shoulder instead of swinging with the trunk.
      tipAround(upperArms[i],strideAxis,-side*lift*still);
      tipAround(upperArms[i],rightAxis,.03*air);
    }
    // Leave both wrists to the carry solve as the grip takes weight.
    weight *= 1 - draw;
    for (let i=0;i<2;i++) {
      const side = i ? -1 : 1;
      const swing = ribs*side;
      // The arms never match: one elbow stays softer, that hand a little ahead.
      // The approved finger curl is the same on both hands.
      const slack = i*poise;
      // Let the arms hang just forward of the side pockets. Turn the
      // thumbs toward the legs by rolling along the forearm after flexion.
      tipAround(upperArms[i],strideAxis,(-.012*ribs + side*(.07+.004*calmBreath))*weight);
      tipAround(upperArms[i],rightAxis,(-.004-.007*swing+.072*slack)*weight);
      flexElbow(i,(.042-.016*swing+.175*slack)*weight + (.018*weight-.012*still)*calmBreath);
      elbows[i].quaternion.multiply(rotation.setFromAxisAngle(arms[i].shaft,side*(.77+.04*swing+.026*side)*weight));
      hands[i].rotateX((.127+.012*calmBreath)*weight);
      hands[i].rotateZ(-side*(.064+.01*swing)*weight);
      const curl=(.197+.04*swing+.03*calmBreath)*weight;
      for(const f of fingers[i]){
        if(f.gather)f.joint.quaternion.premultiply(rotation.setFromAxisAngle(palmNormals[i],-side*f.gather*weight));
        f.joint.rotateZ(f.relaxed*curl);
      }
    }
    fidget(weight);
  }

  function sampleMotion(state, dt, surfaces, equipment) {
    model.position.set(state.x, 0, state.z);
    model.rotation.set(0, state.yaw, 0);
    poseTime += dt;
    const idleTime = poseTime + (state.idleOffset ?? 0);
    armed = Math.max(equipment?.draw ?? 0, armed * Math.exp(-2 * dt));
    owned = ownership(state, equipment);
    stepBodyMotion(motion, state, dt, owned);
    const calm = !atDoor && state.speed < .02 && !state.weight && !state.lookYaw && !state.pivotFoot && !state.leftYaw && !state.rightYaw &&
      state.jumpTime >= JUMP_END && !state.y && !state.action && !state.impact && !state.crouch && !state.guard &&
      !state.balance && !state.touchWeight && !(equipment && Math.max(equipment.draw, equipment.focus, equipment.hip, equipment.brace));
    stepIdle(idling, idleTime, dt, calm, state.run > .5 && state.speed > 4, state.idleOffset ?? 0);
    if (blink !== undefined && face?.morphTargetInfluences) {
      // Short close, slower opening. Advance on the pose clock, including slow motion.
      const time = idleTime % 11.3;
      const t = time - (time < 4 ? 2.15 : time < 8 ? 5.31 : 9.82);
      face.morphTargetInfluences[blink] = THREE.MathUtils.smoothstep(t, 0, .073)
        * (1 - THREE.MathUtils.smoothstep(t, .092, .205));
    }
    idle.time = idleTime % idle.getClip().duration;
    let phase = (state.phase + landing.clock(state, dt)) % 1;
    const bound = state.vaultStyle === SPRINT_HURDLE && state.vaultOnto === STEP_VAULT && state.y > 0;
    const progress = state.vaultTime / VAULT_END;
    let lead = 0;
    if (bound) {
      const contact = state.phase + (VAULT_TOUCHDOWN - progress) * VAULT_END * state.vaultPhaseRate;
      lead = contact % 1 < .5 ? 0 : 1;
      const pose = contact - .4 * (VAULT_TOUCHDOWN - progress);
      phase = THREE.MathUtils.lerp(state.phase, pose, THREE.MathUtils.smoothstep(progress, .1, .44)) % 1;
    }
    const directional = (leftStep ? state.leftStep : 0) + (rightStep ? state.rightStep : 0) + (backStep ? state.backStep : 0);
    const forward = Math.max(0, 1 - directional);
    // Ease sprint arm pump and shoe pitch into the shared contact pose.
    const vaultT = state.vaultOnto === STEP_VAULT ? 1 : climbPhase(state);
    const carryGait = 1 - THREE.MathUtils.smootherstep(vaultT, 0.02, 0.28) * (1 - THREE.MathUtils.smootherstep(vaultT, 0.70, 0.98));
    const runBlend = run ? state.run * forward * carryGait : 0;
    const jogBlend = jog ? (state.jog + (run ? 0 : state.run)) * forward * carryGait : 0;
    const jumping = jump && leap && state.jumpTime < JUMP_END;
    const settle = Math.max(impactWeight(state) * (1 - landingStride(state)), state.swingBlend);
    const beamStep = balancingAfterJump(state) ? state.balance : 0;
    const sprintLeap = jumping && state.speed > CAPTURE_SPEED && state.leap > .5;
    const runningJump = jumping && state.launchFoot && vaultT === 1 && !state.action;
    const loadingAgain = runningJump && state.rebound && state.jumpTime < JUMP_LOAD;
    const prepare = runningJump && state.jumpTime > JUMP_LOAD ?
      1 - THREE.MathUtils.smoothstep(state.touchIn, 0, LANDING_LOOKAHEAD) : 0;
    // Unfold the free leg into its next stride, keeping it in front while
    // aloft. The ground clock takes over on the exact same contact frame.
    if (prepare && state.y > 0) {
      phase = (1 + landingPhase(state) - .14 * THREE.MathUtils.smoothstep(state.touchIn, 0, .2)) % 1;
    }
    // An armed takeoff loads in under half the time. At full depth that is a
    // one frame squat: dip part way, and let the legs finish extending once
    // they have left the floor.
    const armedTakeoff = state.combatMoves && !state.launchFoot && !state.rebound &&
      !state.launchPad && !state.slideJump && !state.crouch;
    const clipTime = !armedTakeoff ? state.jumpTime : state.jumpTime - .07 *
      THREE.MathUtils.smootherstep(state.jumpTime, .13, .22) *
      (1 - THREE.MathUtils.smootherstep(state.jumpTime, .22, .40));
    // A pad's short load starts partway through the clip, so ease a walking
    // body into it. A bounce out of a fall already holds that weight.
    const loadWeight = state.launchPad && state.jumpTime < JUMP_LOAD ?
      Math.max(heldJump, THREE.MathUtils.smoothstep(state.jumpTime, REBOUND_LOAD - .03, JUMP_LOAD)) :
      loadingAgain ? THREE.MathUtils.smoothstep(state.jumpTime, REBOUND_LOAD, JUMP_LOAD) :
      armedTakeoff ? .7 * THREE.MathUtils.smootherstep(state.jumpTime, 0, .14) +
        .3 * THREE.MathUtils.smootherstep(state.jumpTime, JUMP_LOAD, JUMP_LOAD + .14) :
      THREE.MathUtils.smootherstep(state.jumpTime, 0, .15);
    const exit = runningJump ? THREE.MathUtils.smoothstep(state.jumpTime, JUMP_LAND, JUMP_LAND + .16) :
      THREE.MathUtils.smootherstep(state.jumpTime, JUMP_LAND + (sprintLeap ? .025 : .14), JUMP_END);
    const takeWeight = jumping && !landing.striding(state) ?
      (1 - crouchBlend(beamStep)) * (1-settle) * loadWeight * (1 - exit) : 0;
    // The legs hand over to the stride ahead of contact. The arms keep the take
    // until they are down, or both hands arrive side by side.
    const handover = .82 * prepare * state.leap;
    const jumpWeight = takeWeight * (1 - handover);
    const armRestore = takeWeight && handover ?
      takeWeight * handover / (1 - takeWeight + takeWeight * handover) : 0;
    // A step up is the same drive, scaled to the small rise.
    const stepUp = jumping && state.vaultOnto === STEP_VAULT && state.vaultStyle !== SPRINT_HURDLE &&
      state.vaultTime < VAULT_END;
    heldJump = jumpWeight;
    if (jump && leap && rightLeap) {
      jump.time = jumpClipTime(clipTime, JUMP_TAKES.jump);
      leap.time = jumpClipTime(clipTime, JUMP_TAKES.leap);
      jump.setEffectiveWeight(jumpWeight * (1 - state.leap));
      rightLeap.time = leap.time;
      const mirrored = runningJump && state.launchFoot < 0;
      leap.setEffectiveWeight(mirrored ? 0 : jumpWeight * state.leap);
      rightLeap.setEffectiveWeight(mirrored ? jumpWeight * state.leap : 0);
    }
    const slide = crouchBlend(state.slide);
    const gaitWeight = (1 - jumpWeight - settle) * (1 - slide);
    playStep(leftStep, state.leftStep, phase, state.weight * gaitWeight);
    playStep(rightStep, state.rightStep, phase, state.weight * gaitWeight);
    playStep(backStep, state.backStep, phase, state.weight * gaitWeight);
    const jogWeight = jogBlend * state.weight, runWeight = runBlend * state.weight;
    const fastWeight = jogWeight + runWeight;
    // The run clip carries its own flight and individually grounded feet.
    // Fade out the shared floor correction as the run takes over.
    const clearance = jogWeight * jogClearance(phase) + runWeight * runClearance(phase);
    walk.time = phase * walk.getClip().duration;
    if (jog) {
      jog.time = phase * jog.getClip().duration;
      jog.setEffectiveWeight(jogWeight * gaitWeight);
    }
    if (run) {
      run.time = phase * run.getClip().duration;
      run.setEffectiveWeight(runWeight * gaitWeight);
    }
    idle.setEffectiveWeight((1 - state.weight) * gaitWeight + slide + settle * (1-slide));
    walk.setEffectiveWeight(Math.max(0, state.weight * forward - fastWeight) * gaitWeight);
    // Restore any procedurally adjusted bones before sampling the next pose.
    for (let i = 0; i < joints.length; i++) joints[i].quaternion.copy(sampled[i]);
    pelvis.position.copy(sampledPelvis);
    mixer.update(0);
    sampledPelvis.copy(pelvis.position);
    for (let i = 0; i < joints.length; i++) sampled[i].copy(joints[i].quaternion);
    if (armRestore) {
      const mirrored = runningJump && state.launchFoot < 0;
      blendArms(mirrored ? rightLeapArms : leapArms, leap.time, armRestore);
    }
    if (stepUp) {
      blendArms(jumpArms, 0, .75 * jumpWeight);
      // The arm across from the leading knee drives up with it, then the two
      // trade as the other leg comes through.
      const u = state.vaultTime / VAULT_END, smooth = THREE.MathUtils.smoothstep;
      const drive = smooth(u, .04, .26) * (1 - smooth(u, .84, 1)) * jumpWeight * (1 - (equipment?.draw ?? 0));
      const lead = 1 - 2 * smooth(u, .52, .86);
      rightAxis.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
      strideAxis.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
      for (let i = 0; i < 2; i++) {
        const ahead = i ? -lead : lead;
        tipAround(upperArms[i], rightAxis, (ahead > 0 ? -.34 : -.5) * ahead * drive);
        tipAround(upperArms[i], strideAxis, (i ? -1 : 1) * .14 * drive);
        flexElbow(i, (ahead > 0 ? .62 + .1 * ahead : .62 + .42 * ahead) * drive);
      }
    }
    const follow = haveMotion && state.vaultTime === VAULT_END ? 1 - Math.exp(-dt * 30) : 1;
    for (let i = 0; i < upperBody.length; i++) {
      const rotation = upperBody[i].quaternion;
      rotation.copy(carried[i].slerp(rotation, follow));
    }
    haveMotion = true;
    if (runningJump && !state.y && state.jumpTime > JUMP_LAND && !state.impact) {
      // The clip has handed back to the run by now. Give the trunk one
      // beat over the receiving knee, with the eyes held level.
      const give = Math.sin(Math.PI * Math.min(1, (state.jumpTime - JUMP_LAND) / (JUMP_END - JUMP_LAND))) ** 2
        * state.leap;
      rightAxis.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
      tipAround(spine, rightAxis, .09 * give);
      tipAround(chest, rightAxis, .05 * give);
      tipAround(neck, rightAxis, -.09 * give);
    }
    const crouch = Math.max(0, crouchBlend(state.crouch) - slide);
    crouchBody(state, crouch, dt, equipment, directional, phase);
    if (state.lookYaw !== 0) {
      spine.rotateOnAxis(axis.set(0,1,0).applyQuaternion(spine.getWorldQuaternion(world).invert()), state.lookYaw * 0.18);
      neck.rotateOnAxis(axis.set(0,1,0).applyQuaternion(neck.getWorldQuaternion(world).invert()), state.lookYaw * 0.33);
      head.rotateOnAxis(axis.set(0,1,0).applyQuaternion(head.getWorldQuaternion(world).invert()), state.lookYaw * 0.49);
    }
    moveTrunk(state, phase, jogBlend, runBlend, directional, gaitWeight, dt);
    if (jumping && !state.launchFoot && !state.action && state.vaultTime === VAULT_END) swingArms(state, jumpWeight * (1 - state.leap));
    if (state.y > 0 && vaultT >= 1 && !slide) {
      caughtFeet = false;
      for (const s of stances) s.fill(0);
      releasePlants();
      pelvisDrop = 0;
      hipHeight = NaN;
      turnCut.cutFoot = 0;
      const carry = 1 - THREE.MathUtils.smootherstep(state.jumpTime - JUMP_LOAD, 0, 0.18);
      model.position.y = state.y + takeoffLift * carry;
      if (carry > 0) {
        for (let i = 0; i < legs.length; i++) {
          const foot = legs[i];
          foot.ankle.getWorldPosition(foot.target).addScaledVector(takeoffOffsets[i], carry);
          placeFoot(foot);
        }
      }
      // Crossfading the push-off and the airborne pose must not fold
      // the ankles across one another during a sideways jump.
      if (directional > .05) {
        for (const foot of legs) foot.ankle.getWorldPosition(foot.target);
        separateFeet(left, right, state.yaw, .025);
        for (const foot of legs) placeFoot(foot, 0, state.yaw);
      }
      if (bound) hurdleStride(state, progress, lead);
      if (runningJump) {
        // Keep the pushing leg folded behind the hips as the lead knee
        // drives through. Let the last part of the descent unfold into
        // the actual running pose, including its ankle rotation.
        const trail = legs[state.launchFoot > 0 ? 0 : 1];
        const tuck = state.leap * THREE.MathUtils.smoothstep(state.jumpTime, JUMP_LOAD + .025, JUMP_LOAD + .28)
          * THREE.MathUtils.smoothstep(state.touchIn, 0, .15);
        rightAxis.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
        strideAxis.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
        trail.ankle.getWorldPosition(trail.target);
        const through = THREE.MathUtils.smoothstep(state.jumpTime, .44, .74);
        to.set(state.x, model.position.y + .45 - .1 * through - .14 * prepare, state.z)
          .addScaledVector(rightAxis, state.launchFoot * .145)
          .addScaledVector(strideAxis, -.43 + .22 * through);
        trail.target.lerp(to, tuck);
        tipAround(trail.ankle, rightAxis, .64 * tuck);
        placeFoot(trail, tuck, state.yaw);
      }
      if (jumping && state.airSpeed >= 0 && !state.action) {
        shapeFlight(state);
      } else if (!runningJump && jumping && state.traversalVersion >= 11 && state.leap < .5 && !state.action &&
          !state.gripLock && !state.barFlight && !state.wallKick && state.vaultTime === VAULT_END) {
        // Vertical and sideways jumps keep both legs available to land.
        // Soften the straight knees around the apex and counterbalance
        // lateral motion without rotating away from the camera heading.
        const flex = THREE.MathUtils.smoothstep(state.jumpTime, JUMP_LOAD, .49)
          * (1 - THREE.MathUtils.smoothstep(state.jumpTime, .5, JUMP_LAND))
          * THREE.MathUtils.smoothstep(state.y, 0, .18);
        const side = state.leftStep - state.rightStep;
        rightAxis.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
        strideAxis.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
        tipAround(spine, rightAxis, .115 * flex);
        tipAround(spine, strideAxis, -.12 * side * flex);
        tipAround(neck, rightAxis, -.09 * flex);
        for (let i = 0; i < 2; i++) {
          const sign = i ? -1 : 1, foot = legs[i];
          tipAround(upperArms[i], strideAxis, (.25 * sign + .18 * side) * flex);
          tipAround(upperArms[i], rightAxis, -.22 * flex);
          flexElbow(i,.32*flex);
          foot.ankle.getWorldPosition(foot.target)
            .addScaledVector(strideAxis, (-.08 + sign * .06) * flex)
            .addScaledVector(rightAxis, (.025 * sign - .046 * side) * flex);
          foot.target.y += (.09 + sign * .025 - .04 * sign * side) * flex;
          placeFoot(foot, flex, state.yaw);
        }
      }
      if (!runningJump && jumping && state.y > 0 && !state.action) stretchLegs(state, (1 - state.leap) * (1 - directional));
      // Shoe roll can put the tip of a sneaker below the physical floor just
      // before touchdown. Correct that ankle while the pelvis stays ballistic.
      if (state.y < 0.14) {
        for (let i = 0; i < legs.length; i++) {
          const sole = airSoles[i];
          if (!sole) continue;
          const lift = state.y * 0.10 - sole();
          if (lift <= 0) continue;
          const foot = legs[i];
          foot.ankle.getWorldPosition(foot.target);
          foot.target.y += lift;
          placeFoot(foot);
        }
      }
      return;
    }
    // A queued jump can begin loading under the final climb pose. Sample
    // the takeoff offsets once the jump owns the feet in ground-relative space.
    const takingOff = jumping && state.jumpTime <= JUMP_LOAD && vaultT >= 1;
    if (takingOff) {
      for (let i = 0; i < legs.length; i++) legs[i].ankle.getWorldPosition(takeoffOffsets[i]);
    }
    const offGround = vaultT >= VAULT_TOE_OFF || (state.vaultJumpTime > 0 && state.vaultEntryHeight > 0);
    const gaitSupport = (offGround && vaultT < VAULT_TOUCHDOWN) || slide > 0.15 || settle > .1 ? false : null;
    // A sprint covers a full stance in less time than the landing clip.
    // Release the toe by distance so the heel never yanks the hips back.
    const supportWindow = (runningJump ? .68 : .62) / Math.max(1, state.speed);
    const jumpStance = jumpWeight > .5 && (!sprintLeap ||
      (state.jumpTime > JUMP_LOAD - supportWindow && state.jumpTime < JUMP_LAND + supportWindow));
    const release = sprintLeap && state.jumpTime < JUMP_LOAD ? false : gaitSupport;
    const stance = jumpStance || loadingAgain;
    const pushRight = runningJump && state.launchFoot < 0;
    placeStance(state, dt, surfaces);
    crouchReach(state, directional);
    planFoot(left, phase, 'left', state, jogBlend, runBlend, directional, dt, stance ? !pushRight : release, surfaces);
    planFoot(right, phase, 'right', state, jogBlend, runBlend, directional, dt, stance ? pushRight || state.leap < 0.5 : release, surfaces);
    // Start passing the free leg while the landing knee is compressing,
    // before the buffered jump takes over the clock.
    if ((loadingAgain && state.rebound === FROM_LANDING) || (runningJump && state.jumpBuffer && !state.impact && !state.narrow &&
        state.jumpTime >= JUMP_LAND && state.jumpTime < JUMP_LAND + RECEIVING_STEP)) {
      const side = loadingAgain ? -state.launchFoot : state.launchFoot;
      const free = side > 0 ? left : right;
      const elapsed = loadingAgain ? state.jumpTime - REBOUND_LOAD + REBOUND_CONTACT : state.jumpTime - JUMP_LAND;
      const t = THREE.MathUtils.smoothstep(elapsed, 0, JUMP_LOAD - REBOUND_LOAD + REBOUND_CONTACT);
      strideAxis.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
      const offset = (free.target.x - state.x) * strideAxis.x + (free.target.z - state.z) * strideAxis.z;
      free.target.addScaledVector(strideAxis, (-.41 + .71 * t - offset) * state.run);
    }
    const turning = state.leftYaw || state.rightYaw || state.leftLift || state.rightLift;
    if (turning) {
      pivotFoot(left, state, state.leftYaw, state.leftLift, 1);
      pivotFoot(right, state, state.rightYaw, state.rightLift, -1);
    } else separateFeet(left, right, state.yaw,.091*state.guard);
    const clear = !jumping && vaultT === 1 && !slide;
    turnPlant(state, dt, clear && !state.crouch && !state.action && !state.impact && !state.y, clear);
    const planting = state.cutFoot ? state : turnCut;
    cutKnee[0] = cutKnee[1] = 0;
    const plant=planting.cutFoot && (clear || planting===turnCut) ? plantCut(state, planting) : 0;
    // Toes turn out with the stance, only ever under a lifted shoe.
    for (let i = 0; i < 2; i++) {
      const turn = stances[i][STANCE_YAW] * (1 - Math.min(1, state.guard));
      if (!turn) continue;
      // A planted crouch step turns about its toe, not out from under it.
      const foot = legs[i], held = crouch ? foot.influence : 0;
      if (held) foot.toe.getWorldPosition(toeBefore);
      tipAround(foot.ankle, vertical, turn);
      if (!held) continue;
      foot.toe.getWorldPosition(toe);
      foot.target.x += (toeBefore.x - toe.x) * held;
      foot.target.z += (toeBefore.z - toe.z) * held;
    }
    crouchFeet(state, crouch, dt);
    // Gather the trailing shoe on the last half-step. A direct blend to
    // idle can drag a flat sole all the way back under the hips.
    if (state.drive < 0 && state.weight < 1 && state.weight > 0 && !jumping && !crouch && !slide && !turning) {
      const span = from.subVectors(left.target, right.target).dot(strideAxis.set(Math.sin(state.yaw), 0, Math.cos(state.yaw)));
      const back = span < 0 ? 0 : 1;
      const gather = Math.sin(Math.PI * state.weight) ** 2 * forward * forward * (1 - legs[back].influence)
        * THREE.MathUtils.smoothstep(-state.drive, 0, .48) * THREE.MathUtils.smoothstep(Math.abs(span), .025, .16);
      const height = airSoles[back]?.() ?? 0;
      const gap = airSoles[1 - back]?.() ?? 0;
      legs[back].target.y += gather * Math.max(0, .085 - height);
      legs[1 - back].target.y -= Math.min(1, gather * 2) * THREE.MathUtils.clamp(gap, 0, .055);
    }
    // Set the ankle targets before sitting the hips back and down. The same
    // world-space support can then carry an upright or deeply flexed leg.
    crouchHips(state, crouch);
    // Transfer weight after measuring the animated feet, before solving the
    // knees. Keep the brake foot out in front while the hips sit back.
    const shift = state.rightLift - state.leftLift;
    // The run takes the feet back almost as soon as a leap lands, so give the
    // receiving knee its own dip under the trunk.
    const receiving = runningJump && !state.y && !state.impact ?
      Math.sin(Math.PI * THREE.MathUtils.clamp((state.jumpTime - JUMP_LAND) / .22, 0, 1)) ** 2 * state.leap : 0;
    // The ready stance sits low while standing. Stepping out rises to full height;
    // the long strides of a jog stay lower, or a reaching knee locks and drops the hips.
    const rise = THREE.MathUtils.smoothstep(state.weight,0,1) * (1 - .4*THREE.MathUtils.smoothstep(state.speed,1.4,2.4));
    // A crouch already sits under the load, and its hips stay level.
    // Setting off is a lean, not a squat: only braking and cutting load deeply.
    const compress = .063 * state.load * (1 - .8 * crouch * lowLegs) *
      (1 - .45 * THREE.MathUtils.smoothstep(state.drive, .15, .55) * (1 - plant)) + .032 * Math.abs(shift) +
      .016*state.guard*(1 - rise) + .069*plant + .026*receiving;
    pelvis.position.x += .033 * state.lateral + .038 * shift + .036*plant*planting.cutFoot;
    pelvis.position.y -= compress;
    pelvis.position.z += .047 * state.drive;
    // A smaller transfer at low ready settles into a steady firing stance.
    const draw = equipment?.draw ?? 0;
    const busy = equipment ? Math.max(equipment.focus, equipment.hip, equipment.loading, equipment.brace) : 0;
    const rest = gaitWeight * carryGait * (1 - THREE.MathUtils.smoothstep(
      Math.max(state.weight, state.guard * .4, state.balance, state.touchWeight, crouch, draw * .4, busy), 0, 1));
    // A hand on a door squares the body up again.
    const settled = atDoor ? 0 : rest;
    // Let the arms loosen a moment after stopping, and ready them at once.
    poise = seenFeet ? poise + (settled - poise) * (1 - Math.exp(-(settled > poise ? 4 : 16) * dt)) : settled;
    // The hips stand square for the first second before the weight goes onto one leg.
    rested = state.speed < .02 && settled > 0 ? rested + dt : 0;
    const relaxed = settled * THREE.MathUtils.smootherstep(rested, .9, 1.9);
    onLeg += (relaxed - onLeg) * (1 - Math.exp(-(relaxed > onLeg ? 4 : 16) * dt));
    // Tilting the hips must not tip the shoes.
    for (let i = 0; i < 2; i++) legs[i].ankle.getWorldQuaternion(shoeFacing[i]);
    moveHips(state);
    crouchPelvis(state);
    // A climb ends standing: take the stance in as the feet arrive, or it
    // switches on in one tick when the height reaches zero.
    // A vault leaves the ground while the stance is still fading out of it.
    const arriving = state.vaultOnto && vaultT > .5 && vaultT < 1 ?
      THREE.MathUtils.smoothstep(vaultT, .84, .93) :
      Number(!state.y || !state.vaultOnto && state.vaultTime < VAULT_END && vaultT < .3);
    // The visible breath and sway stop for anything that holds the chest or
    // hands: a weapon, a door, a hit, a move. They come back gently.
    const unheld = atDoor || state.action || state.impact ? 0 : rest * arriving * Math.max(0, 1 - 2 * draw);
    still = unheld > still ? Math.min(unheld, still + 1.5 * dt) : Math.max(unheld, still - 30 * dt);
    if (rest * arriving > 0 && !state.action && !state.impact) stand(state, rest * arriving, draw);
    if (state.guard || plant || state.curveLean) {
      rightAxis.set(Math.cos(state.yaw),0,-Math.sin(state.yaw));
      const lean=.075*state.guard;
      tipAround(spine,rightAxis,lean*.64);
      tipAround(chest,rightAxis,lean*.36);
      tipAround(neck,rightAxis,-lean*.76);
      strideAxis.set(Math.sin(state.yaw),0,Math.cos(state.yaw));
      // The motion layer banks from the turn itself wherever it owns the body.
      const bank=-.115*state.lateral*Math.max(state.guard,plant) - .205*state.curveLean*(1-motion.out[OWNERSHIP]);
      tipAround(spine,strideAxis,bank);
      tipAround(neck,strideAxis,-bank*.7);
    }
    cutBody(state, dt, equipment, !jumping && vaultT === 1 && !slide && !state.crouch && !state.action && !state.impact && !state.y);
    for (let i = 0; i < 2; i++) restoreShoe(i);
    if (slide > 0) slidePose(state, slide, surfaces, dt);
    else { sliding = catching = false; slideLift = slideGrab = 0; }
    const groundedCarry = equipment && !slide && !jumping && vaultT === 1 && !state.action ? equipment : null;
    if (groundedCarry?.dash) coverPose.rush(state, groundedCarry, crouch);
    const cover = groundedCarry?.brace ? groundedCarry : null;
    if (!cover) coverPose.reset();
    braced = !!cover;
    const open = cover ? coverPose.brace(state, cover, crouch) : 0;
    const spread = cover ? .31 * cover.brace * (1 - .9 * coverPose.split) : 0;
    const roll = !slide && !crouch && !cover && !state.y && !state.impact && !state.action && vaultT === 1 &&
      (state.jumpTime <= JUMP_LOAD || state.jumpTime >= JUMP_END) ?
      THREE.MathUtils.smoothstep(state.speed, .3, 1.4) : 0;
    // Driving off, the heel comes up before the leg straightens behind.
    const bend = .006 + PUSH_BEND * THREE.MathUtils.smoothstep(state.drive, .2, .8);
    for (let i = 0; i < 2; i++) rollHeel(legs[i], i, roll * behind(state, legs[i]), heelRoll, i, state.yaw, dt, bend);
    pelvisDrop = hipDrop(state, pelvisDrop, 16, 0.065, dt);
    pelvis.position.y -= pelvisDrop;
    const guideKnee = Math.max(crouch, .36 * state.load, (.2+.32*rise)*state.guard,plant, turning ? .55 : 0, cover?.brace ?? 0, groundedCarry?.dash ?? 0);
    const splay = .11 * crouch * lowLegs + (cover ? coverPose.splay : 0);
    const leftKnee = state.yaw + open + spread + splay + state.leftYaw * .6 + cutKnee[0];
    // The shoe catching a slide exit steps like any other: knee forward.
    const tucked = slide * (1 - slideGrab);
    const rightKnee = state.yaw + open - spread - splay + state.rightYaw * .6 - .6 * tucked + cutKnee[1];
    coverKnee[0] = leftKnee; coverKnee[1] = rightKnee;
    placeFoot(left, guideKnee, leftKnee, slide);
    placeFoot(right, Math.max(guideKnee, slideGrab), rightKnee, tucked);
    for (let i = 0; i < 2; i++) turnHeel(legs[i], i);
    crouchGround(crouch, guideKnee, leftKnee, rightKnee, slide, state.weight);
    // The free knee softens forward and rolls out a little, and its heel comes
    // light: the shoe rocks up about the ball, so the toe stays where it was.
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, free = Math.max(0, -idling[IDLE_SHIFT] * side) * onLeg * (1 - Math.min(1, state.guard));
      if (!free) continue;
      const foot = legs[i];
      foot.ankle.getWorldQuaternion(shoeFacing[i]);
      foot.hip.getWorldPosition(hip);
      tipAround(foot.hip, axis.subVectors(hip, foot.ankle.getWorldPosition(ankle)).normalize(), .19 * free * side);
      restoreShoe(i);
      const rise = rig.heel * free * (1 - draw);
      if (!rise) continue;
      foot.toe.getWorldPosition(toe);
      foot.ankle.getWorldPosition(foot.target).sub(toe);
      const light = rise / Math.hypot(foot.target.x, foot.target.z);
      heelAxis.set(-foot.target.z, 0, foot.target.x).normalize();
      foot.target.applyAxisAngle(heelAxis, light).add(toe);
      placeFoot(foot);
      tipAround(foot.ankle, heelAxis, light);
      tipAround(foot.toe, heelAxis, -light);
    }
    // The toe of the trailing sneaker can dip by a few millimetres at
    // toe-off. Correct that ankle without lifting the hips and head.
    if (slide > 0 || (runWeight > .99 && state.speed > CAPTURE_SPEED && vaultT === 1 && !jumping)) {
      for (let i = 0; i < legs.length; i++) {
        const foot = legs[i];
        const gap = (airSoles[i]?.() ?? 0) - (slide && !i ? slideLift : 0);
        if (!slide && gap >= 0) continue;
        foot.ankle.getWorldPosition(foot.target).y -= Math.min(gap * slide, gap);
        const bend = i ? tucked : slide;
        placeFoot(foot, i ? Math.max(crouch, slideGrab) : crouch, state.yaw - i * 0.6 * bend, bend);
      }
    }
    const fittedWeight = state.weight + crouch + slide + state.load + Math.abs(shift);
    if (soleHeight && (fittedWeight > 0.00001 || jumpWeight > 0)) {
      // Heel contact and toe-off use different parts of the sole even at
      // walking speed. Fade in the correction as the first step takes weight.
      const correction = floorOffset(soleHeight(), clearance * gaitWeight, runWeight * gaitWeight);
      model.position.y += correction * (jumping ? 1 : Math.min(1, 3 * fittedWeight));
    }
    // Lift a crossing shoe only now, so the floor fit never drops the body
    // to reach a sole that is off the ground on purpose.
    for (const foot of legs) if (foot.slipLift) {
      foot.ankle.getWorldPosition(foot.target).y += foot.slipLift;
      placeFoot(foot);
    }
    stepFeet(state, dt);
    // Crossfading gaits changes which sole sets the floor height. Absorb
    // that change at the hips while the legs are loaded. Keep the natural
    // bounce at steady speed and solve both legs against the original feet.
    const raw = pelvis.position.y + model.position.y;
    const load = runningJump && takingOff ? .28 : 0;
    const cushion = Math.max(load, state.load, jumping || crouch ? 0 : directional * state.weight * .45);
    let compression = 0;
    if (cushion && !slide && vaultT === 1 && Number.isFinite(hipHeight)) {
      const error = hipHeight - raw;
      const rate = load ? 43 : 30, decay = Math.exp(-rate * dt);
      const push = (hipVelocity + rate * error) * dt;
      hipVelocity = (hipVelocity - rate * push) * decay;
      let delta = THREE.MathUtils.clamp((error + push) * decay, -.065, .065)
        * THREE.MathUtils.smoothstep(cushion, 0, .28);
      for (const foot of legs) {
        foot.ankle.getWorldPosition(foot.target);
        const slack = foot.thigh + foot.shin - .003 - foot.hip.getWorldPosition(hip).distanceTo(foot.target);
        delta = Math.min(delta, Math.max(0, slack));
      }
      pelvis.position.y += delta;
      compression = delta;
      for (const foot of legs) placeFoot(foot);
    } else hipVelocity = dt && Number.isFinite(hipHeight) ? THREE.MathUtils.clamp((raw - hipHeight) / dt, -1.5, 1.5) : 0;
    hipHeight = pelvis.position.y + model.position.y;
    if (slide > 0) model.position.y += state.y;
    if (vaultT === 1 && offRungs) { offRungs = false; arrivedAt = poseTime; }
    arrive(state, poseTime - arrivedAt);
    if (vaultT < 1) {
      vault.pose(state, surfaces, dt);
      offRungs = vault.fromRungs();
      // The lip is the highest surface a climbing shoe can land on.
      // Ignore roof tops even when a leading toe passes under them first.
      const ceiling = state.vaultOnto === CLIMB_ONTO ? state.vaultTop : Infinity;
      // The margin ahead of a face is for a shoe the climb has taken off
      // the floor. A planted toe beside it would be lifted to the lip.
      const skin = state.vaultOnto ? .04 * THREE.MathUtils.smootherstep(vaultT, .12, .18) : 0;
      for (let i = 0; i < legs.length; i++) {
        // A shoe braced on the vertical face is below the deck by design.
        // The top-surface solver must wait until it lifts away from the wall.
        if ((state.wallRise || state.vaultStyle === WALL_PULL) && state.vaultTime < VAULT_END * .34) continue;
        if (vault.onFace[i]) continue;
        // A shoe hanging well below the lip, its toe on the face, does not
        // stand on it either.
        const near = skin && THREE.MathUtils.smoothstep(legs[i].ankle.getWorldPosition(ankle).y,
          state.vaultTop - .7, state.vaultTop - .45);
        const lowest = airSoles[i]?.(state.vaultOnto ? surfaces : undefined, 0, ceiling, skin * near) ?? 0;
        if (state.safety && !state.vaultOnto && !i && vaultT > .3 && vaultT < .73) {
          const contact = THREE.MathUtils.smootherstep(vaultT,.30,.425)*(1-THREE.MathUtils.smootherstep(vaultT,.61,.73));
          const foot = legs[i];
          foot.ankle.getWorldPosition(foot.target).y += (state.vaultTop+.004-lowest)*contact;
          placeFoot(foot,1,state.yaw+.61);
          continue;
        }
        const margin = .004 * Math.sin(Math.PI * vaultT);
        // No landing lifts a shoe this far: a late climb has put its toe
        // inside the face, and the lip is nowhere the shoe can go.
        if (lowest >= margin || margin - lowest > MAX_SOLE_LIFT) continue;
        const foot = legs[i];
        foot.ankle.getWorldPosition(foot.target).y += margin - lowest;
        placeFoot(foot);
      }
    }
    if (takingOff) {
      takeoffLift = model.position.y - pelvisDrop + compression;
      for (let i = 0; i < legs.length; i++) {
        takeoffOffsets[i].negate().add(legs[i].ankle.getWorldPosition(to));
        takeoffOffsets[i].y -= takeoffLift;
      }
    }
  }
  // While the body sets off, brakes or stands, a shoe that is down stays where
  // it is and gets to its mark in a small lifted step, one shoe at a time.
  const toeShown = new Float64Array(4), toeHeld = new Float64Array(4), stepFrom = new Float64Array(2);
  const toeMark = new Float64Array(4);
  let stepper = -1, stepTime = 0, stepRise = 0, risen = 0, restFor = 0, toesSeen = false, stepWeight = 0;
  function stepFeet(w, dt) {
    const smooth = THREE.MathUtils.smoothstep;
    // A cut lifts its own shoes, and its braking one must land where it is aimed.
    const grounded = !w.y && !w.action && w.vaultTime === VAULT_END && w.jumpTime >= JUMP_END &&
      !w.slide && !w.impact && !w.balance && !w.narrow && !atDoor && !braced && !w.cutFoot && !turnCut.cutFoot;
    // Coming to rest, until the stance catches the shoes and steps them itself.
    // Moving gaits keep their feet.
    // The stick is let go once the gait starts to fade out. A reversal or a
    // strafe passes through low speeds too, with the gait still running.
    const fading = dt > 0 && stepWeight - w.weight > dt / 2;
    stepWeight = w.weight;
    const holding = grounded && toesSeen && !caughtFeet && !w.guard && !w.groundY && (fading || stepper >= 0 && w.speed < .12) && w.speed < .7;
    // A caught stance was taken from where the shoes are shown.
    if (caughtFeet) { toeHeld.fill(0); stepper = -1; }
    // A step needs the other shoe to stand on. Without it, stay put.
    if (stepper >= 0 && (airSoles[1 - stepper]?.() ?? 0) > .008) stepper = -1;
    let far = -1, most = .03;
    for (let i = 0; i < 2; i++) {
      legs[i].toe.getWorldPosition(toe);
      const x = i * 2, z = x + 1;
      // A shoe the gait has in the air is free to travel. One left far behind
      // stays put until it can step, even once the gait has picked up again.
      // An anchored shoe is already held where the gait put it.
      // The sole is read last: it costs far more than the rest.
      const pin = grounded && toesSeen && !caughtFeet && i !== stepper && !(legs[i].planted && legs[i].influence > .5) &&
        (holding || Math.hypot(toeHeld[x], toeHeld[z]) > .03) && (airSoles[i]?.() ?? 0) < .015;
      let offX = pin ? toeShown[x] - toe.x : toeHeld[x], offZ = pin ? toeShown[z] - toe.z : toeHeld[z];
      const off = Math.hypot(offX, offZ);
      // Faster than any step is a respawn, with nothing to step from.
      // Nor held any further behind than a settling stride.
      // A move that starts part way through a step takes the shoe over smoothly.
      const keep = off > .5 ? 0 : (pin && off > .03 ? 1 : Math.exp(-(pin ? 8 : 18) * dt)) * Math.min(1, .26 / off);
      offX *= keep; offZ *= keep;
      if (pin && keep && off > most && stepper < 0 && (airSoles[1 - i]?.() ?? 0) < .002) { most = off; far = i; }
      toeHeld[x] = offX; toeHeld[z] = offZ;
    }
    if (!grounded) stepper = -1;
    if (far >= 0) {
      stepper = far; stepTime = 0; stepRise = 0;
      legs[far].toe.getWorldPosition(toe);
      stepFrom[0] = toe.x + toeHeld[far * 2]; stepFrom[1] = toe.z + toeHeld[far * 2 + 1];
    }
    if (stepper >= 0) {
      // Stay up while the mark is still on the move, then set down on it.
      legs[stepper].toe.getWorldPosition(toe);
      const x = stepper * 2, travelling = holding &&
        Math.hypot(toe.x - toeMark[x], toe.z - toeMark[x + 1]) > .15 * dt;
      stepTime = Math.min(travelling && stepTime < .6 + dt / .2 ? .6 : 1, stepTime + dt / .2);
    }
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], x = i * 2, z = x + 1;
      foot.toe.getWorldPosition(toe);
      let rise = 0;
      if (i === stepper) {
        // Up before it travels, and down again before it arrives.
        const left = 1 - THREE.MathUtils.smootherstep(stepTime, .15, .9);
        toeHeld[x] = (stepFrom[0] - toe.x) * left; toeHeld[z] = (stepFrom[1] - toe.z) * left;
        const down = 1 - THREE.MathUtils.smoothstep(airSoles[1 - i]?.() ?? 0, .001, .007);
        rise = down * Math.max(0, .03 * Math.sin(Math.PI * stepTime) - Math.max(0, airSoles[i]?.() ?? 0));
        // The other shoe can take the load part way through: ease the lift anyway.
        rise = stepRise = THREE.MathUtils.clamp(rise, stepRise - STEP_RISE * dt, stepRise + STEP_RISE * dt);
        risen = i;
      } else if (i === risen && stepRise > 0)
        // A step given up sets its shoe down, rather than dropping it.
        rise = stepRise = Math.max(0, stepRise - STEP_RISE * dt);
      if (Math.hypot(toeHeld[x], toeHeld[z]) < .001) toeHeld[x] = toeHeld[z] = 0;
      // The gait's own anchor takes over as it takes the weight.
      const share = foot.planted && i !== stepper ? 1 - foot.influence : 1;
      let offX = toeHeld[x] * share, offZ = toeHeld[z] * share;
      toeMark[x] = toe.x; toeMark[z] = toe.z;
      if (offX || offZ || rise) {
        foot.ankle.getWorldPosition(foot.target);
        // A straight leg cannot hold a shoe further off without lifting it.
        const reach = foot.thigh + foot.shin - .004;
        foot.hip.getWorldPosition(hip);
        const dy = foot.target.y + rise - hip.y, room = Math.sqrt(Math.max(0, reach * reach - dy * dy));
        const away = Math.hypot(foot.target.x + offX - hip.x, foot.target.z + offZ - hip.z);
        const own = Math.hypot(foot.target.x - hip.x, foot.target.z - hip.z);
        if (away > room && away > own) {
          const fit = Math.max(0, (room - own) / (away - own));
          offX *= fit; offZ *= fit;
        }
        foot.target.x += offX; foot.target.y += rise; foot.target.z += offZ;
      }
      toeShown[x] = toe.x + offX; toeShown[z] = toe.z + offZ;
      if (!offX && !offZ && !rise) continue;
      placeFoot(foot);
    }
    if (stepTime === 1) stepper = -1;
    toesSeen = true;
  }
  function restoreShoe(i) {
    const foot = legs[i].ankle;
    foot.quaternion.copy(foot.parent.getWorldQuaternion(parent).invert().multiply(shoeFacing[i]));
  }
  const clearance = new Float64Array(2);
  const lastAnkleY = new Float64Array([NaN, NaN]);
  const across = new THREE.Vector3(1, 0, 0);
  let gradeDrop = 0;
  // How far each passing shoe is held short of a riser.
  const riserHeld = new Float64Array(2);
  // Align the incoming stride before querying support. Otherwise both shoes
  // can sample the drop beside the beam and drag the pelvis down with them.
  function beamStride(w, surfaces) {
    if (w.vaultTime < VAULT_END || w.action || w.slide || w.verticalVelocity > 0 ||
        (w.jumpTime < JUMP_LOAD && !w.balance)) return false;
    for (const p of surfaces) {
      const length = p.front - p.back, alongZ = p.w < length;
      if (p.kind !== 'landing' || Math.min(p.w, length) > .32 || Math.max(p.w, length) < STRIDE) continue;
      const across = alongZ ? w.x - p.x : w.z - (p.front + p.back) / 2;
      const end = alongZ ? Math.min(p.front - w.z, w.z - p.back) : p.w / 2 - Math.abs(w.x - p.x);
      const height = w.groundY + w.y - p.frontY;
      if (Math.abs(across) > .36 || end < -.66 || height < -.01 || height > .28) continue;
      const forward = alongZ ? Math.cos(w.yaw) : -Math.sin(w.yaw);
      const blend = THREE.MathUtils.smoothstep(end, -.66, -.04)
        * (1 - THREE.MathUtils.smoothstep(Math.abs(across), .08, .36))
        * (1 - THREE.MathUtils.smoothstep(height, .02, .28))
        * THREE.MathUtils.smoothstep(Math.abs(forward), .55, .92);
      if (!blend) continue;
      const spacing = Math.max(.025, Math.min(p.w, length) / 2 - .079);
      for (let i = 0; i < 2; i++) {
        const f = legs[i];
        f.ankle.getWorldPosition(f.target);
        f.toe.getWorldPosition(toe);
        const mid = alongZ ? (f.target.x + toe.x) * .5 - p.x : (f.target.z + toe.z - p.front - p.back) * .5;
        const lateral = ((i ? -1 : 1) * Math.sign(forward) * spacing - mid) * blend;
        if (alongZ) f.target.x += lateral;
        else f.target.z += lateral;
        placeFoot(f, blend, w.yaw);
      }
      return true;
    }
    return false;
  }
  let beamStance = false;
  function fitSlideGrade(state, slide, surfaces) {
    // Fit the whole seated pose between the trailing palm and leading heel.
    // Bridge the tread noses so the hips don't fall into each individual step.
    const { x, z } = state;
    const span = 0.64;
    const back = groundAt(x, z - span, surfaces, true), front = groundAt(x, z + span, surfaces, true);
    const slope = (back - front) / (2 * span);
    let lift = 0, onGrade = false;
    for (const p of surfaces) {
      if (p.kind === 'landing' || Math.abs(x - p.x) > p.w / 2 || z < p.back - span || z > p.front + span) continue;
      onGrade = true;
      if (p.kind !== 'tread') continue;
      const inset = z - p.front;
      const weight = 1 - THREE.MathUtils.smoothstep(Math.abs(inset), span * 0.75, span);
      lift = Math.max(lift, (p.frontY - state.groundY - slope * inset) * weight);
    }
    if (!onGrade) return 0;
    // A seated rider spans both the ramp and the landing at a concave
    // change of grade. Support the seat on the chord between heel and palm.
    if (state.action===PASSAGE) {
      lift=Math.max(lift,(front+back)*.5-state.groundY);
      // The rear edge of the block pelvis still bears weight as the
      // heels tip over the crest. Sample that edge before lowering it.
      if (hasBootSoles) {
        const rear=.166;
        lift=Math.max(lift,groundAt(x,z+rear,surfaces)-state.groundY+slope*rear);
      }
    }
    const pitch = Math.atan(slope) * slide;
    model.rotateOnWorldAxis(across, pitch);
    model.position.y += lift * slide;
    return pitch;
  }
  function poseOnCourse(state, dt, surfaces, equipment) {
    courseRise.fill(0);
    sampleMotion(state, dt, surfaces, equipment);
    beamStance = beamStride(state, surfaces);
    if (state.vaultOnto !== STEP_VAULT && state.vaultTime < VAULT_END) { gradeDrop = 0; lastAnkleY.fill(NaN); riserHeld.fill(0); return; }
    let nearby = 'terrain' in surfaces;
    for (const p of surfaces) {
      if (Math.abs(state.x - p.x) <= p.w/2 + 0.8 && state.z >= p.back - 0.8 && state.z <= p.front + 0.8) { nearby = true; break; }
    }
    if (!nearby) { gradeDrop = 0; lastAnkleY.fill(NaN); riserHeld.fill(0); return; }
    for (let i = 0; i < legs.length; i++) clearance[i] = Math.max(0, airSoles[i]?.() ?? 0);
    model.position.y += state.groundY;
    const airborne = state.y > 0;
    const slide = crouchBlend(state.slide);
    const pitch = slide && !airborne ? fitSlideGrade(state, slide, surfaces) : 0;
    const bound = state.vaultTime < VAULT_END && state.vaultOnto === STEP_VAULT;
    const ceiling = state.groundY + state.y + 0.32;
    let gradeBend = .006;
    for (let i = 0; i < legs.length; i++) {
      const foot = legs[i];
      foot.ankle.getWorldPosition(foot.target);
      const { x, y } = foot.target;
      let { z } = foot.target;
      if (!airborne) {
        // A heel can already be over level ground while the hips are still
        // on the slope. Remove the body's pitch even beyond the ramp.
        let incline = 0;
        for (const p of surfaces) {
          if (p.kind !== 'ramp' || Math.abs(x - p.x) > p.w/2 || z < p.back || z > p.front) continue;
          const weight = THREE.MathUtils.smoothstep(Math.min(z - p.back, p.front - z), 0, .16 + .32*slide);
          const angle = Math.atan2(p.backY - p.frontY, p.front - p.back);
          incline = angle * weight;
        }
        if (incline !== pitch) tipAround(foot.ankle, across, incline - pitch);
      }
      let stairWeight = 0, swing = 0;
      if (!airborne && !bound && state.weight > 0) {
        foot.toe.getWorldPosition(toe);
        const middle = (foot.target.z + toe.z) / 2;
        for (const p of surfaces) {
          if (p.kind !== 'tread' || Math.abs(x - p.x) > p.w/2) continue;
          const distance = Math.max(0, p.back - middle, middle - p.front);
          stairWeight = Math.max(stairWeight, 1 - THREE.MathUtils.smoothstep(distance, 0, 0.45));
        }
        if (stairWeight) {
          gradeBend = GRADE_BEND;
          // The passing shoe follows the pitch of the flight, then comes
          // down to the tread it is about to stand on.
          // Look a little ahead for it, so the next step up is not met all at once.
          let tread = 0;
          for (let n = 0; n < 3; n++) tread += groundAt(x, middle + Math.cos(state.yaw) * .07 * n, surfaces) / 3;
          const grade = THREE.MathUtils.lerp(groundAt(x, middle, surfaces, true), tread,
            foot.planted ? 1 : THREE.MathUtils.smoothstep(foot.swing, .5, .85));
          swing = grade - state.groundY + 0.15 * Math.sin(Math.PI * foot.swing) * state.weight;
        }
      }
      // On a flight the passing shoe stays short of the next face until it
      // has risen over the nosing: the heel comes up, the knee folds, then
      // the toe goes through.
      // A shoe coming up to a riser may rise faster than one that only climbs.
      const climb = Math.max(riserHeld[i] ? RISER_CLIMB : 1.6, state.speed * .9) * dt;
      const rise = Math.min(Number.isFinite(lastAnkleY[i]) ? lastAnkleY[i] + climb - y : Infinity,
        swing + (groundAt(x, z, surfaces) - state.groundY - swing) * foot.influence);
      // A gait that is fading out hands the shoe back over a few ticks.
      const need = stairWeight && !slide && !foot.planted && !caughtFeet ?
        (airSoles[i]?.clearRiser(surfaces, z, rise) ?? 0) * Math.min(1, state.weight * 2) : 0;
      const kept = riserHeld[i] * Math.exp(-RISER_RETURN * dt);
      riserHeld[i] = airborne || bound ? 0 : Math.abs(need) > Math.abs(kept) ? need : kept;
      const held = riserHeld[i] * (foot.planted ? 1 - foot.influence : 1);
      if (Math.abs(held) > .001) {
        foot.target.z += held;
        // Held back past what the leg reaches, the heel comes up instead.
        foot.hip.getWorldPosition(hip);
        const reach = foot.thigh + foot.shin - .004, flat = Math.hypot(foot.target.x - hip.x, foot.target.z - hip.z);
        foot.target.y = Math.max(foot.target.y, hip.y - Math.sqrt(Math.max(0, reach * reach - flat * flat)));
        placeFoot(foot);
        foot.ankle.getWorldPosition(foot.target);
        z = foot.target.z;
      }
      // A stepping shoe starts to rise before it reaches a riser, not on it.
      // A shoe coming in to land has stopped short of the next riser, and is
      // not lifted for it.
      const landing = !stairWeight ? 0 : foot.planted ? 1 : THREE.MathUtils.smoothstep(foot.swing, .5, .85);
      const feather = Math.max(0.10 * (1 - foot.influence) * Math.min(1, state.weight * 2) * (1 - landing), .12 * stepArc(i));
      // A shoe that has come down stands on what is under it, not clear of the
      // face beside it.
      const stood = state.vaultTime > VAULT_END * .6 ? foot.influence : 0;
      const gap = airSoles[i]?.(surfaces, feather, bound ? Infinity : ceiling, bound ? 0.32 * (1 - stood) : 0) ?? 0;
      // A shoe beyond the lip must not drag the hips down to a lower
      // floor and spring back up as soon as the other foot leaves.
      const unsupported = gap - clearance[i] > .39;
      let correction = airborne || bound || unsupported ? Math.max(0, -gap) : clearance[i] * (1 - foot.influence) - gap;
      if (stairWeight) {
        correction += (swing - correction) * (1 - foot.influence) * Math.min(1, state.weight * 2) * stairWeight;
        // The extended heel skims the stair edges with the hips. Reaching
        // down to each tread would drive the shin through the next edge.
        correction = Math.max(-gap, correction * (1 - slide));
      }
      const onStairs = stairWeight > 0;
      // A leg hanging over an open side can extend only as far as its hip permits.
      foot.target.y += Math.max(-0.20, correction);
      // A plant stepped forward stays clear of the tread it was grounded to.
      if (foot.stepOver && foot.slipAge < SLIP_TIME) foot.target.y += STEP_OVER * Math.sin(Math.PI * foot.slipAge / SLIP_TIME);
      // When a swinging toe just clears the higher lip, lower the heel into
      // contact over the remaining landing frames, at the pace of the gait.
      if (!airborne && Number.isFinite(lastAnkleY[i])) {
        foot.target.y = Math.max(foot.target.y, lastAnkleY[i] - Math.max(2.1, state.speed * 1.6) * dt);
        // A shoe settling on the spot climbs onto a tread, never jumps to it.
        if (caughtFeet) foot.target.y = Math.min(foot.target.y, lastAnkleY[i] + 5 * dt);
        // Nor does one leaving a tread for the one above.
        else if (onStairs) foot.target.y = Math.min(foot.target.y, lastAnkleY[i] + climb);
      }
      lastAnkleY[i] = airborne ? NaN : foot.target.y;
      if (!airborne) courseRise[i] = foot.target.y - y;
    }
    const roll = airborne || slide || bound || state.action || state.impact || state.crouch || state.jumpTime < JUMP_END ? 0 :
      THREE.MathUtils.smoothstep(state.speed, .3, 1.4);
    // On a flat tread a jointed shoe needs less of the floor's allowance, and
    // a rigid block boot more, or its front edge dips into the step.
    for (let i = 0; i < 2; i++) rollHeel(legs[i], i, roll * behind(state, legs[i]), heelRoll, i + 2, state.yaw, dt, gradeBend,
      gradeBend !== GRADE_BEND ? .02 : rig.heel ? .008 : .034);
    // On stairs a landing knee keeps some give instead of locking to reach.
    gradeDrop = airborne ? 0 : hipDrop(state, gradeDrop, 12, 0.19, dt, gradeBend);
    // Avoid pulling the seated hips below the crest for a dangling heel.
    pelvis.position.y -= state.action===PASSAGE ? gradeDrop*(1-slide) : gradeDrop;
    for (let i = 0; i < legs.length; i++) {
      // In cover the knees keep the way they were opened.
      placeFoot(legs[i], Math.max(0, crouchBlend(state.crouch) - slide), braced ? coverKnee[i] : state.yaw - i * 0.6 * slide, slide);
      turnHeel(legs[i], i);
    }
  }
  // A world point in the root's own frame, with height counted from the ground.
  function rooted(w, point) {
    model.worldToLocal(point);
    point.y += model.position.y - w.groundY - w.y;
    return point;
  }
  function chainBlend(w, dt, cut) {
    rooted(w, pelvis.getWorldPosition(hipsNow));
    for (let i = 0; i < legs.length; i++) legs[i].ankle.getWorldPosition(legs[i].target);
    if (cut) {
      chainAge = 0;
      chainHips.subVectors(shownHips, hipsNow);
      for (let i = 0; i < legs.length; i++) chainFeet[i].subVectors(shownFeet[i], rooted(w, to.copy(legs[i].target)));
      for (let i = 0; i < chainJoints.length; i++)
        chainJoint[i].copy(chainJoints[i].quaternion).invert().premultiply(shownJoints[i]);
    }
    if (chainAge < CHAIN_STRIDE) {
      chainAge = Math.min(CHAIN_STRIDE, chainAge + dt);
      const left = 1 - THREE.MathUtils.smoothstep(chainAge / CHAIN_TIME, 0, 1);
      const arms = 1 - THREE.MathUtils.smoothstep(chainAge / CHAIN_ARMS, 0, 1);
      for (let i = 0; i < legs.length; i++) legs[i].ankle.getWorldQuaternion(shoeFacing[i]);
      for (let i = 0; i < chainJoints.length; i++)
        chainJoints[i].quaternion.premultiply(chainStep.identity().slerp(chainJoint[i], i < chainTrunk ? left : arms));
      pelvis.position.addScaledVector(chainHips, left);
      // A shoe that has taken its contact stays on it. Off the wall there is
      // further to go, so the shoes take a whole stride about it.
      const stride = chainLoose ? CHAIN_STRIDE : CHAIN_TIME;
      const feet = 1 - THREE.MathUtils.smoothstep(chainAge / stride, 0, 1);
      let excess = 0;
      for (let i = 0; i < legs.length; i++) {
        const foot = legs[i], loose = chainLoose ? 1 : 1 - foot.influence;
        chainOwn[i] = foot.target.y;
        to.copy(chainFeet[i]).applyAxisAngle(vertical, w.yaw);
        foot.target.addScaledVector(to, feet * loose);
        // A shoe crossing a long way steps over the floor.
        foot.target.y += Math.min(.05, .2 * to.length()) * loose
          * Math.sin(Math.PI * Math.min(1, chainAge / stride));
        excess = Math.max(excess, requiredDrop(foot));
      }
      // Raised hips must not pull a shoe off its mark.
      pelvis.position.y -= Math.min(excess, Math.max(0, chainHips.y * left));
      for (let i = 0; i < legs.length; i++) {
        const foot = legs[i];
        placeFoot(foot);
        restoreShoe(i);
        // The new pose's tipped shoe at the old height can reach under the floor.
        const sunk = w.y || !airSoles[i] ? 0 : Math.min(chainOwn[i] - foot.target.y, w.groundY - airSoles[i]());
        if (sunk > 0) {
          foot.target.y += sunk;
          placeFoot(foot);
          restoreShoe(i);
        }
      }
    }
    rooted(w, pelvis.getWorldPosition(shownHips));
    for (let i = 0; i < legs.length; i++) rooted(w, legs[i].ankle.getWorldPosition(shownFeet[i]));
    for (let i = 0; i < chainJoints.length; i++) shownJoints[i].copy(chainJoints[i].quaternion);
    shownPose = true;
  }

  function releasePlants() {
    for (const foot of legs) {
      foot.inStance = foot.planted = false;
      foot.contactBlend = foot.influence = 0;
      foot.slipAge = SLIP_TIME;
      foot.treadward = 0;
      foot.stepOver = false;
    }
  }

  // Add balance and reach to the sampled take. The push decides which
  // movement we start with. The eventual landing follows the steered path.
  // A standing jump throws both arms from well behind the hips up past the
  // head, the right a little ahead of the left. The take alone barely swings
  // them, and lifts them after the shoes have left.
  function swingArms(w, weight) {
    if (!weight || w.launchPad || w.rebound || w.slideJump) return;
    const smooth = THREE.MathUtils.smoothstep, t = w.jumpTime;
    // Less of it out of a crouch or on the move, where the arms are busy.
    weight *= (1 - smooth(w.crouch, 0, .5)) * (1 - .6 * smooth(w.speed, .3, 1.3));
    // Straight out of a landing the arms are still low and have less time.
    weight *= 1 - .5 * (1 - smooth(poseTime - t - blockContact, .1, .5));
    // An armed load is too short for a full swing.
    const wind = (w.combatMoves ? .35 : 1) * smooth(t, 0, .11) * (1 - smooth(t, .05, .22)) * weight;
    // The left arm sets off a moment after the right and comes down with it.
    const lift = i => smooth(t, i ? .04 : .05, i ? .40 : .48) * (1 - THREE.MathUtils.smootherstep(t, .34, .6)) * weight;
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    tipAround(spine, rightAxis, .13 * wind);
    tipAround(chest, rightAxis, .08 * wind);
    tipAround(neck, rightAxis, -.15 * wind);
    for (let i = 0; i < 2; i++) tipAround(upperArms[i], rightAxis, (i ? .39 : .5) * wind - (i ? .82 : .88) * lift(i));
  }
  // The legs push out long before they fold, and only fold part way: a hop on
  // the spot has nothing to clear.
  function stretchLegs(w, weight) {
    if (!weight || w.launchPad || w.rebound || w.slideJump || w.barFlight || w.wallKick || w.gripLock) return;
    const smooth = THREE.MathUtils.smoothstep, t = w.jumpTime;
    const hold = weight * smooth(t, JUMP_LOAD, JUMP_LOAD + .06) * (1 - smooth(t, .62, JUMP_LAND))
      * (1 - smooth(w.speed, .4, 1.4)) * (1 - smooth(w.crouch, 0, .5));
    if (!hold) return;
    const fold = smooth(t, .32, .48), push = hold * (1 - smooth(t, .28, .42));
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], length = foot.thigh + foot.shin;
      foot.hip.getWorldPosition(to);
      foot.ankle.getWorldPosition(foot.target).sub(to);
      const now = foot.target.length();
      foot.target.setLength(THREE.MathUtils.lerp(now, Math.max(now, length * (.985 - (i ? .09 : .11) * fold)), hold)).add(to);
      placeFoot(foot, hold, w.yaw);
      tipAround(foot.ankle, rightAxis, .4 * push);
    }
  }

  function shapeFlight(w) {
    const smooth = THREE.MathUtils.smoothstep;
    const sin = Math.sin(w.yaw), cos = Math.cos(w.yaw);
    const lateral = w.airX * Math.cos(w.airYaw) - w.airZ * Math.sin(w.airYaw);
    const back = Math.max(0, -w.airX * Math.sin(w.airYaw) - w.airZ * Math.cos(w.airYaw));
    const drift = THREE.MathUtils.clamp((w.vx * cos - w.vz * sin) / 2.35, -1, 1);
    const brake = w.airSpeed > 1 ? Math.max(0, 1 - w.speed / w.airSpeed) : 0;
    const flight = smooth(w.jumpTime, JUMP_LOAD, JUMP_LOAD + .18) * smooth(w.touchIn, .005, .16);
    const reach = (1 - smooth(w.touchIn, .04, .24)) * smooth(w.touchIn, 0, .075);
    const tuck = w.launchFoot ? 0 : flight;
    // A sprint jump has a leading knee and a trailing heel. Change legs
    // as the arc descends, then let the actual landing prediction guide
    // the foot onto the deck. A long drop can outlast the source clip.
    const drive = w.airDuration > SHORT_HOP && w.launchFoot ? flight * w.leap : 0;
    const exchange = smooth(-w.verticalVelocity, -.5, 2.4);
    const lean = drift * (.15 * flight + .065 * reach);
    const collect = (back + brake) * flight;
    rightAxis.set(cos, 0, -sin);
    strideAxis.set(sin, 0, cos);
    tipAround(spine, strideAxis, -lean);
    tipAround(chest, strideAxis, -.38 * lean);
    tipAround(neck, strideAxis, .84 * lean);
    tipAround(spine, rightAxis, .12 * collect);
    tipAround(neck, rightAxis, .09 * reach);
    for (let i = 0; i < 2; i++) {
      const sign = i ? -1 : 1, foot = legs[i];
      const lead = Math.max(0, sign * lateral);
      // The take carries the drive and the float. Only answer the steering:
      // open the arms against the lean and reach toward the sideways landing.
      tipAround(upperArms[i], strideAxis, sign * (.3 * Math.abs(lean) + .23 * collect + .12 * lead * tuck) + lean);
      tipAround(upperArms[i], rightAxis, -.4 * collect + sign * lateral * tuck * .31);
      flexElbow(i,.2*collect);
      const receive = w.launchFoot ? Number(sign !== w.launchFoot) : 1;
      foot.ankle.getWorldPosition(foot.target)
        .addScaledVector(rightAxis, sign * (.015 + .16 * lead) * tuck + .135 * drift * reach * receive)
        .addScaledVector(strideAxis, .11 * lead * tuck - .18 * back * (tuck + reach) + .09 * brake * reach);
      foot.target.y += (.095 * lead + .065 * back) * tuck;
      if (tuck && w.airDuration) {
        const knee = sign === (lateral < 0 ? -1 : 1) ? 1-exchange : exchange;
        foot.target.y += (.045 + .14*knee) * tuck;
        foot.target.addScaledVector(strideAxis, (.29*knee-.11)*tuck);
      }
      if (drive) {
        const knee = sign === w.launchFoot ? exchange : 1-exchange;
        to.set(w.x, model.position.y + .23 + .26*knee, w.z)
          .addScaledVector(rightAxis, sign * (.155 + .055*w.edgeLeap))
          .addScaledVector(strideAxis, -.37 + .57*knee);
        foot.target.lerp(to, drive * (.68 + .21*w.edgeLeap));
      }
      // Solve after both targets are built. The leg solver reuses strideAxis.
    }
    placeFoot(left, tuck, w.yaw);
    placeFoot(right, tuck, w.yaw);
  }

  // Open the arms before contact. If a queued jump interrupts the
  // landing, finish the sweep while the next takeoff loads.
  let blockContact = -Infinity;
  let heldJump = 0;
  // Reach ahead for the block, then settle the arms once to catch the
  // balance over the shoes. A linked jump takes them back at once.
  function precisionArms(w, time) {
    // A new jump fades the reach on its own clock, from wherever it was.
    const linked = w.impact !== PRECISION && time >= 0 && w.jumpTime < JUMP_LOAD;
    const smooth = THREE.MathUtils.smoothstep;
    const brace = smooth(time, -LANDING_LOOKAHEAD, 0) * (1 - smooth(time, .3, .74))
      * (linked ? 1 - smooth(w.jumpTime, 0, .3) : 1);
    if (brace) {
      rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
      strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
      for (let i = 0; i < 2; i++) {
        // Both arms sweep down past the hips just before the shoes arrive, and
        // swing through ahead of the chest as he sinks. The second runs a
        // touch lower. A linked jump keeps them back for its load.
        const swing = smooth(time, -.11, .2) * (linked ? 1 - .5 * smooth(w.jumpTime, 0, .12) : 1);
        // They sink again as he straightens up.
        const sink = smooth(time, .2 + .02 * i, .46 + .02 * i);
        upperArms[i].getWorldPosition(to);
        to.addScaledVector(rightAxis, (i ? -1 : 1) * (.345 - .13 * smooth(time, .01, .24)))
          .addScaledVector(strideAxis, -.04 + (i ? .5 : .52) * swing - .16 * sink);
        to.y += -.42 + (i ? .32 : .38) * swing - .07 * Math.sin(Math.PI * swing) - .3 * sink;
        vault.reach(i, w.yaw, to, brace, -.4);
        arms[i].align();
      }
    }
  }

  // He arrives feet first, both legs out ahead of hips that hang back. The
  // body then travels over the shoes while they take the weight.
  function feetFirst(w, time, approaching) {
    const smooth = THREE.MathUtils.smoothstep;
    // The blend out of the flight still holds part of the lean at contact.
    const back = smooth(time, -LANDING_LOOKAHEAD, -.03) * (1 - smooth(time, 0, .2)) * (1 - crouchBlend(transition));
    if (!back) return;
    rightAxis.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    pelvis.position.z -= .21 * back;
    tipAround(pelvis, rightAxis, -.14 * back);
    tipAround(spine, rightAxis, -.16 * back);
    tipAround(chest, rightAxis, -.1 * back);
    tipAround(neck, rightAxis, .24 * back);
    if (!approaching) return;
    const gather = smooth(time, -LANDING_LOOKAHEAD, -.08);
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], length = .94 * (foot.thigh + foot.shin);
      // Placing a foot reuses the stride axis.
      strideAxis.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
      foot.hip.getWorldPosition(to).addScaledVector(strideAxis, .48 * length);
      to.y -= .877 * length;
      foot.ankle.getWorldPosition(foot.target).lerp(to, gather);
      // Soles level, not trailing off the toes.
      const flat = rotation.setFromAxisAngle(axis.set(0, 1, 0), w.yaw).multiply(flatShoes[i]);
      foot.ankle.getWorldQuaternion(sole).slerp(flat, gather);
      foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parent).invert().multiply(sole));
      tipAround(foot.ankle, rightAxis, -.2 * gather);
      placeFoot(foot, gather, w.yaw);
    }
  }
  // A short block calls for a two-foot catch. Bring the shoes inside
  // the top before contact, then keep them level through compression.
  // Long balance beams instead keep their moving single-file stride.
  let blockX = 0, blockZ = 0, blockYaw = 0;
  function precisionLanding(w, surfaces) {
    const approaching = w.y > 0 && (w.launchFoot || w.airSpeed >= 0) && w.verticalVelocity < 0;
    if (!approaching && w.impact !== PRECISION) return;
    const p = surfaces[(approaching ? w.touchSurface : w.narrow) - 1];
    if (!p || p.kind !== 'landing' || isBeam(p) || Math.min(p.w, p.front - p.back) >= .69) return;
    // At 30 fps the entire contact tick can pass between two draws.
    const time = approaching ? -w.touchIn : w.impactTime;
    if (time >= -.08) blockContact = poseTime - time;
    feetFirst(w, time, approaching);
    precisionArms(w, time);
    const blend = approaching ? 1 - THREE.MathUtils.smoothstep(w.touchIn, .005, .11)
      : 1 - THREE.MathUtils.smoothstep(w.impactTime / w.impactDuration, .72, 1);
    if (!blend) return;
    const lead = approaching ? Math.min(w.touchIn, .05) : 0;
    const insetX = Math.min(.22, p.w * .5), insetZ = Math.min(.22, (p.front - p.back) * .5);
    if (approaching || !blockPlanted) {
      blockX = THREE.MathUtils.clamp(w.x + w.vx * lead, p.x - p.w / 2 + insetX, p.x + p.w / 2 - insetX);
      blockZ = THREE.MathUtils.clamp(w.z + w.vz * lead, p.back + insetZ, p.front - insetZ);
      blockYaw = w.yaw;
      blockPlanted = !approaching;
    }
    const height = Math.max(p.frontY, w.y + w.groundY);
    rightAxis.set(Math.cos(blockYaw), 0, -Math.sin(blockYaw));
    strideAxis.set(Math.sin(blockYaw), 0, Math.cos(blockYaw));
    for (let i = 0; i < 2; i++) {
      const foot = legs[i], sign = i ? -1 : 1;
      const flat = rotation.setFromAxisAngle(axis.set(0, 1, 0), blockYaw).multiply(flatShoes[i]);
      foot.ankle.getWorldQuaternion(sole).slerp(flat, blend);
      foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parent).invert().multiply(sole));
      foot.ankle.getWorldPosition(foot.target);
      const rise = height + .003 - (airSoles[i]?.() ?? height);
      to.set(blockX, foot.target.y + rise, blockZ).addScaledVector(rightAxis, .12 * sign)
        .addScaledVector(strideAxis, -.058 + sign * .025);
      foot.target.lerp(to, blend);
      // On the way in the leg may still be short of the block.
      if (approaching) easeReach(foot, .997 * (foot.thigh + foot.shin), .045);
    }
    pelvis.position.y -= Math.min(.09, Math.max(requiredDrop(left), requiredDrop(right))) * blend;
    placeFoot(left, blend, w.yaw);
    placeFoot(right, blend, w.yaw);
  }
  // Use the last displayed pose as the start of the reach on either rig.
  // Keep the outgoing pose relative to the moving root, including its shoe fit.
  const catchRotations = joints.map(() => new THREE.Quaternion());
  const catchPelvis = new THREE.Vector3();
  const catchHands = hands.map(() => new THREE.Vector3());
  const outgoingPose = joints.map(j=>j.quaternion.clone()), outgoingHip = pelvis.position.clone();
  let transitionZ = 0, previousZ = 0, transitionDuration = .14;
  let transition = 0, lastAction = 0, wasFlying = false, oldGround = 0, transitionY = 0, blockPlanted = false;
  let slideFlight = false, leftGround = 0;
  let lastVaultTime = VAULT_END, lastFeet = NaN, catchRoot = 0, blendingCatch = false;
  const fallPose=face?.isSkinnedMesh ? createFallPose(model,face,pelvis,spine,chest,neck,head,upperArms,legs,traversalPose.seat,placeFoot,vault) : null;
  // Take a beam landing in the knees and trunk while the shoes stay put.
  let beamAt = -Infinity, beamGive = 0, airFall = 0, beamFooted = false;
  const beamFeet = legs.map(() => new THREE.Vector3()), beamSpot = new THREE.Vector3();
  let beamSupport = -1;
  function beamReceive(state) {
    const t = poseTime - beamAt;
    if (t >= .43 || !state.narrow || state.action || state.y > .02 || state.impact || state.vaultTime < VAULT_END) return;
    const give = beamGive * THREE.MathUtils.smootherstep(t, -.02, .085) *
      (1 - THREE.MathUtils.smootherstep(t, .13, .43)) *
      (state.jumpTime < JUMP_LOAD ? 1 - state.jumpTime / JUMP_LOAD : 1);
    rightAxis.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    for (let i = 0; i < legs.length; i++) {
      // The outgoing leap still has a shoe below the beam part way through its fade.
      const lift = Math.max(0, state.groundY - (airSoles[i]?.() ?? state.groundY));
      legs[i].ankle.getWorldPosition(beamFeet[i]).y += lift;
    }
    // The fade carries both shoes along with the body. The one that took the
    // beam stays on its spot until the walk picks it up.
    if (beamSupport < 0) {
      beamSupport = Number(beamFeet[1].y < beamFeet[0].y);
      beamSpot.copy(beamFeet[beamSupport]);
    }
    const held = 1 - THREE.MathUtils.smootherstep(t, .26, .40), planted = beamFeet[beamSupport];
    planted.x += (beamSpot.x - planted.x) * held;
    planted.z += (beamSpot.z - planted.z) * held;
    pelvis.position.y -= .10 * give;
    tipAround(spine, rightAxis, .18 * give);
    tipAround(chest, rightAxis, .12 * give);
    tipAround(neck, rightAxis, -.1 * give);
    // A leap's arms are already out; anything else throws them forward.
    const thrown = state.jumpTime < JUMP_END ? 0 : give;
    for (let i = 0; i < upperArms.length; i++) tipAround(upperArms[i], rightAxis, -(i ? .35 : .55) * thrown);
    for (let i = 0; i < legs.length; i++) {
      legs[i].target.copy(beamFeet[i]);
      placeFoot(legs[i], give, state.yaw);
    }
  }
  // A hit runs through the body. The chest snaps away from the shot, the
  // pelvis follows, the knee on the struck side gives as its heel comes light,
  // and the head is left behind before it whips through. Shoes hold their spots.
  // A vault or a landing owns the body; a reaction still running eases in after.
  let hitOpen = 1;
  const hitFeet = legs.map(() => new THREE.Vector3()), hitSpot = new THREE.Vector3();
  const hitRight = new THREE.Vector3(), hitAhead = new THREE.Vector3(), hitHeel = new THREE.Vector3();
  // Nearly straight knees have to fold a long way for a small drop, so they take
  // a few ticks to give.
  const gave = [0, 0];
  function hitReact(w, hit, k, dt) {
    const follow = 1 - Math.exp(-dt * 26);
    gave[0] += (hit.giveL - gave[0]) * follow;
    gave[1] += (hit.giveR - gave[1]) * follow;
    hitRight.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    hitAhead.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    const give = k * Math.min(1.2, gave[0] + gave[1]);
    if (!w.y && give + k * (Math.abs(hit.hipBack) + Math.abs(hit.hipSide)) > 1e-3) {
      for (let i = 0; i < 2; i++) legs[i].ankle.getWorldPosition(hitFeet[i]);
      pelvis.getWorldPosition(hitSpot);
      hitSpot.y -= .055 * give;
      hitSpot.addScaledVector(hitRight, .2 * k * hit.hipSide).addScaledVector(hitAhead, -.14 * k * hit.hipBack);
      pelvis.position.copy(pelvis.parent.worldToLocal(hitSpot));
      const still = 1 - THREE.MathUtils.smoothstep(w.speed, .1, .6);
      for (let i = 0; i < 2; i++) {
        const foot = legs[i], bend = k * Math.min(1, gave[i]);
        foot.target.copy(hitFeet[i]);
        const rise = .06 * bend * still;
        if (rise > 1e-4) {
          foot.toe.getWorldPosition(toe);
          foot.target.sub(toe);
          const light = rise / Math.max(.05, Math.hypot(foot.target.x, foot.target.z));
          hitHeel.set(-foot.target.z, 0, foot.target.x).normalize();
          foot.target.applyAxisAngle(hitHeel, light).add(toe);
          placeFoot(foot, .5 * bend, w.yaw);
          tipAround(foot.ankle, hitHeel, light);
          tipAround(foot.toe, hitHeel, -light);
        } else placeFoot(foot);
      }
    }
    tipAround(spine, hitRight, -.6 * k * hit.back);
    tipAround(chest, hitRight, -.4 * k * hit.back);
    tipAround(chest, hitAhead, -.7 * k * hit.side);
    tipAround(spine, vertical, .4 * k * hit.swing);
    tipAround(chest, vertical, .75 * k * (hit.turn - .4 * hit.swing));
    const nod = .9 * k * (hit.back - hit.nod), look = k * (.5 * hit.swing - hit.turn);
    tipAround(neck, hitRight, .55 * nod);
    tipAround(head, hitRight, .45 * nod);
    tipAround(neck, hitAhead, .5 * k * hit.side);
    tipAround(neck, vertical, .6 * look);
    tipAround(head, vertical, .4 * look);
  }
  let resting=false;
  function pose(state, dt, surfaces = flatGround, equipment, hit) {
    if(resting && hit?.fall===SETTLED && !armNet.fading())return;
    resting=hit?.fall===SETTLED;
    gaze.lift();
    const ascending = state.action === UP && state.wallRise > 0;
    const climb = state.climbFace >= 0 && surfaces.climbs[state.climbFace].platform;
    const wallPull = state.vaultStyle === WALL_PULL;
    if (ascending && lastAction !== UP) vault.beginAscent();
    // A contact can switch from a animated leap to a constrained wall,
    // grip or landing between rendered frames. Carry the last seen pose.
    // The contact tick can be drawn a hair off the ground with the gait already
    // stopped. It is a landing, or the body stands up for that frame. The combat
    // shoulder roll blends so fast that it waits for the tick to land.
    const flying = state.y > 0 && state.vaultTime === VAULT_END &&
      !(state.impact && state.impact !== SHOULDER && state.y < .02);
    // A grip and its pull-up already share one set of locked contacts.
    // Crossfading twice drags the wrists off the lip as the pelvis rises.
    // Passage poses already release by distance into the live stride.
    // Holding their final pose again freezes the first running contact.
    const linked = lastAction === PASSAGE || ((lastAction === UP || lastAction === CLIMB) && wallPull) || state.action === LEDGE_JUMP || lastAction === LEDGE_JUMP ||
      (lastAction === UP && state.wallRise && state.action === REACH) ||
      ((lastAction === REACH || lastAction === HANG) && state.vaultTime < VAULT_END);
    // A jump onto a beam has no landing: the walk takes over on contact.
    // The feet settle a fraction of a tick before the drawn height reaches zero.
    const settled = !!state.narrow && state.y < .02;
    const onBeam = settled && !beamFooted && wasFlying && !state.action && !state.impact;
    beamFooted = settled;
    if (onBeam) { beamAt = poseTime; beamSupport = -1; beamGive = THREE.MathUtils.clamp(airFall / 2.6, .4, 1); }
    if (flying) airFall = Math.max(0, -state.verticalVelocity);
    if (flying) slideFlight = !!state.slideJump;
    else leftGround = wasFlying ? leftGround : state.groundY;
    // A jump's take lands itself on the floor it left. Out of a slide, or onto
    // another level, the fall pose is still worn with nothing to take it.
    const untaken = slideFlight || Math.abs(state.groundY - leftGround) > .05;
    // The contact tick can read no speed at all. Keep the fall it arrived with.
    if (flying && Math.abs(state.verticalVelocity) > .1) touchFall = Math.max(0, -state.verticalVelocity);
    const landed = wasFlying && !flying && !state.action && state.vaultTime === VAULT_END && !state.narrow &&
      !state.slide && Number.isFinite(lastFeet) && landing.touch(state, poseTime, touchFall, model,
        i => contactStartOf(i ? 'right' : 'left', state.jog, state.run, 0));
    if (Number.isFinite(lastFeet) && !linked && (lastAction !== state.action || onBeam || landed ||
        (wasFlying && !flying && (state.impact > 0 ||
          // A catch or a vault is no touchdown, and blends for itself.
          untaken && state.vaultTime === VAULT_END && traversalPose.fallShare() > .1)))) {
      for (let i=0;i<joints.length;i++) outgoingPose[i].copy(joints[i].quaternion);
      outgoingHip.copy(pelvis.position);
      armNet.adopt();
      transitionY = model.position.y - oldGround;
      transitionZ = lastAction===SWING ? model.position.z-previousZ : 0;
      transitionDuration = lastAction===SWING ? .216 : state.action === UP && state.wallRise ? .17 : .14;
      if (state.impact === PRECISION && state.traversalVersion >= 11) transitionDuration = .055;
      // Release the outgoing leap before the shoulder takes weight.
      if (state.impact === SHOULDER && state.combatMoves) transitionDuration = .06;
      if (landingStride(state)) transitionDuration = Math.min(transitionDuration, .24 / state.speed);
      // The free leg has a whole swing to catch up on. Give it time.
      if (landed && landing.striding(state)) transitionDuration = .14;
      if (onBeam) transitionDuration = .2;
      transition = 1;
    }
    wasFlying = flying;
    lastAction = state.action;
    previousZ = state.z;
    oldGround = state.y + state.groundY;
    const climbing = state.vaultOnto === CLIMB_OVER || state.vaultOnto === CLIMB_ONTO;
    // A close plant needs the lead foot up early. A running leap already
    // has height, so give the hips time to turn into the diagonal plant.
    const blendEnd = state.vaultFromWall ? .162 : state.movingClimb ? .158 : climbing ? .08 :
      state.vaultOnto === HAND_VAULT ? .185 : state.vaultStyle === LAZY_VAULT ?
        .154 + .126 * THREE.MathUtils.smoothstep(state.vaultJumpTime, .15, .30) : .24;
    if (state.vaultTime < lastVaultTime) {
      blendingCatch = !wallPull && !state.wallRise && state.vaultJumpTime > 0 && Number.isFinite(lastFeet);
      if (blendingCatch) {
        for (let i = 0; i < joints.length; i++) catchRotations[i].copy(joints[i].quaternion);
        for (let i = 0; i < hands.length; i++) hands[i].getWorldPosition(catchHands[i]);
        catchPelvis.copy(pelvis.position);
        armNet.adopt();
        catchRoot = model.position.y - lastFeet;
      }
    }
    lastVaultTime = state.vaultTime;
    lastFeet = state.groundY + state.y;
    // A jump clip started over or entered past its load, a jump out of a slide
    // or off low cover, or a landing dropped early. Hands and shoes on a ledge or
    // a roll keep their solve.
    const free = !state.action && state.vaultTime === VAULT_END && !state.impact && !climb;
    const again = state.jumpTime < lastJumpTime - .05 && (lastJumpTime < JUMP_END || state.slide > 0);
    // The clip leaping ahead faster than it ever plays: a load skipped at a
    // ledge, or a landing dropped. A rate, so every frame rate sees it.
    const skipped = state.jumpTime - lastJumpTime > 3 * dt;
    // Running off a ledge, or jumping just past it, has no crouch to ease in.
    const late = state.jumpTime < JUMP_END && (lastJumpTime === JUMP_END ? state.jumpTime >= JUMP_LOAD - 1e-6
      : skipped && lastJumpTime < JUMP_LOAD - .03);
    // Leaving the wall by any way out drops the stance's shoes and trunk.
    const bracing = equipment?.brace ?? 0;
    const left = braced && bracing < lastBrace && !unbracing;
    unbracing = bracing < lastBrace || unbracing && bracing === lastBrace && bracing < 1;
    lastBrace = bracing;
    const offWall = left || braced && state.jumpTime < JUMP_END;
    const cut = shownPose && free && (offWall || again || late ||
      (skipped && state.jumpTime > JUMP_END - .1 && lastJumpTime <= JUMP_END - .1));
    // Off the wall the new pose plants at once, far from where the shoes are.
    if (cut) chainLoose = offWall;
    lastJumpTime = state.jumpTime;
    // Only a tick that reaches the cover stance sets this again.
    braced = false;
    if (!free) chainAge = CHAIN_STRIDE;
    // The fade below carries the arms, so their own easing must not run too.
    if (cut) haveMotion = false;
    poseOnCourse(state, dt, surfaces, equipment);
    if (!ascending && !climb && state.action !== CLIMB && state.action !== PASSAGE) traversalPose(state, beamStance, surfaces, poseTime, motion.out[OWNERSHIP]);
    // Narrowing the stance after a leap can roll the edge of a shoe below
    // the beam. Check the final soles after the balance pose sets the ankles.
    if (state.narrow && !state.action && !state.impact && state.y === 0 && state.vaultTime === VAULT_END) {
      // Absorb the first step on the beam without moving the planted foot.
      const sink = .018 * THREE.MathUtils.smoothstep(state.balance, 0, .16) *
        (1 - THREE.MathUtils.smoothstep(state.balance, .16, .6));
      if (sink > 0) {
        for (const foot of legs) foot.ankle.getWorldPosition(foot.target);
        pelvis.position.y -= sink;
        for (const foot of legs) placeFoot(foot, state.balance, state.yaw);
      }
      // Seat the supporting sole even while the stance is narrowing.
      const gap = Math.min(airSoles[0]?.() ?? 0, airSoles[1]?.() ?? 0) - state.groundY;
      model.position.y -= THREE.MathUtils.clamp(gap, -.006, .006);
    }
    cushionPad(state, dt);
    if (balancingAfterJump(state)) {
      for (let i = 0; i < legs.length; i++) {
        const foot = legs[i];
        const lift = state.groundY - (airSoles[i]?.() ?? state.groundY);
        if (lift <= 0) continue;
        foot.ankle.getWorldPosition(foot.target).y += lift;
        placeFoot(foot, state.balance, state.yaw);
      }
    }
    // End the jump blend before the palms take weight on a quick crossing.
    const catchTime = state.movingClimb && state.vaultOnto === CLIMB_OVER ? climbPhase(state) * VAULT_END : state.vaultTime;
    if (blendingCatch && catchTime < blendEnd) {
      const outgoing = 1 - THREE.MathUtils.smoothstep(catchTime, 0, blendEnd);
      model.position.y += (lastFeet + catchRoot - model.position.y) * outgoing;
      pelvis.position.lerp(catchPelvis, outgoing);
      for (let i = 0; i < joints.length; i++) joints[i].quaternion.slerp(catchRotations[i], outgoing);
      // Two valid poses can interpolate through the floor when the
      // launch leg and the rail vault use different supporting feet.
      if (!state.vaultOnto) for (let i = 0; i < legs.length; i++) {
        const gap = (airSoles[i]?.() ?? state.vaultStartY) - state.vaultStartY;
        if (gap >= 0) continue;
        const foot = legs[i];
        foot.ankle.getWorldPosition(foot.target).y -= gap;
        placeFoot(foot);
      }
    } else if (!climbing || catchTime >= CLIMB_PLANT * VAULT_END) blendingCatch = false;
    if (blendingCatch && climbing) vault.catchHands(state, catchHands);
    // The outgoing airborne pose already contains the preparatory lean.
    // Apply it to the incoming pose before blending to avoid a second dip.
    if (state.rollPrep && !state.action && state.vaultTime===VAULT_END) {
      const tuck=crouchBlend(state.rollPrep);
      rightAxis.set(Math.cos(state.yaw),0,-Math.sin(state.yaw));
      tipAround(spine,rightAxis,.22*tuck);
      tipAround(chest,rightAxis,.13*tuck);
      tipAround(neck,rightAxis,-.14*tuck);
    }
    if (transition > 0) {
      // On a hard drop the legs are already moving down at touchdown.
      // Preserve that speed into the fold and seat the incoming soles.
      const bracing = state.impact === HARD || state.impact === DEEP;
      transition = bracing ? Math.max(0, 1 - state.impactTime/transitionDuration)
        : Math.max(0,transition - dt/transitionDuration);
      const blend = bracing ? transition ** 3 : crouchBlend(transition);
      model.position.z += transitionZ*blend;
      model.position.y += (oldGround+transitionY-model.position.y)*blend;
      pelvis.position.lerp(outgoingHip,blend);
      // The legs give at once. The chest and head keep their line a little longer.
      for (let i=0;i<joints.length;i++) joints[i].quaternion.slerp(outgoingPose[i],
        bracing && (joints[i] === spine || joints[i] === chest || joints[i] === neck || joints[i] === head)
          ? transition : blend);
      if (bracing) {
        if (airSoles[0] && airSoles[1]) {
          model.position.y += state.groundY + state.y + .004 - Math.min(airSoles[0](), airSoles[1]());
        }
        // Joint interpolation can skew a bent hinge while the forearm
        // turns over. Keep the displayed palm as the target of the roll.
        for (let i = 0; i < 2; i++) {
          hands[i].getWorldQuaternion(world);
          arms[i].align();
          arms[i].turn(world,1);
        }
      }
    }
    if (state.action === PASSAGE) passagePose(state,surfaces.passages[state.passage-1]);
    else if (state.action === CLIMB) vault.explorer(state, surfaces.explorer.holds);
    else if (climb) {
      if (climb.rungs) vault.ladder(state, climb);
      else vault.highWall(state);
    } else if (ascending) vault.ascend(state, faceAt(surfaces,state.face));
    if (state.impact !== PRECISION || state.y > 0) blockPlanted = false;
    if (!state.action && state.vaultTime === VAULT_END && state.traversalVersion >= 11) {
      if (state.touchSurface || state.impact === PRECISION) precisionLanding(state, surfaces);
      else if ((state.jumpTime < JUMP_LOAD || state.narrow && !state.y) && poseTime - blockContact < .74)
        precisionArms(state, poseTime - blockContact);
    }
    // Disturb the body before the arm solve, so the weapon's common wrist
    // frame follows the chest.
    hitOpen = !state.action && state.vaultTime===VAULT_END && !state.slide && !state.impact
      ? Math.min(1, hitOpen + dt / .16) : 0;
    if(hit && hitOpen) hitReact(state, hit, THREE.MathUtils.smoothstep(hitOpen, 0, 1), dt);
    chainBlend(state, dt, cut);
    landing.apply(state, poseTime, dt);
    beamReceive(state);
    if (equipment) carry.solve(state,equipment,hit?.fall);
    if(hit?.fall && fallPose){
      fallPose(state,hit);
      carry.frame.tokenSize=0;
    } else fallPose?.reset();
    // A hand on a ledge, rail, floor or gun keeps its own solve. Only its elbow fades.
    armNet(dt, equipment?.draw, equipment && carry.onGun, !!state.action || state.vaultTime < VAULT_END || !!state.touchSurface
      || state.impact === ROLL || state.impact === SHOULDER || state.impact === HARD);
    // Free arms only: a hand on a wall, floor or gun stays where it was put.
    if (!state.action && state.vaultTime === VAULT_END && !state.slide && !state.touchSurface
      && state.impact !== ROLL && state.impact !== SHOULDER && !(equipment && carry.onGun)) clearHips(state);
    rollFeet(state);
    rollSteady(state, dt);
    rememberFeet();
    // Last, so the legs and arms are solved as they were. A head behind a
    // sight stays there, and a shot body has its own to carry.
    gaze.apply(state, surfaces, dt, hit?.fall ? 1 : equipment ?
      Math.max(equipment.focus, equipment.hip, equipment.ready * (1 - equipment.sprint)) : 0, !!equipment?.item);
  }
  // The normal gait owns the legs through the approach and retreat. At the
  // door, one foot steps in or back and the hips carry the weight over it.
  // Match the hands to the same interpolated leaves seen by the camera.
  const wrist=new THREE.Vector3(),doorNormal=new THREE.Vector3(),alongDoor=new THREE.Vector3();
  const doorWrist=hands.map(h=>h.quaternion.clone());
  const doorUpper=new THREE.Quaternion(),doorFore=new THREE.Quaternion();
  // placeFoot reuses the shared stride axis, so the door keeps its own.
  const doorShift=new THREE.Vector3(),doorForward=new THREE.Vector3();
  const doorAnkles=legs.map(()=>new THREE.Vector3()),doorSoles=legs.map(()=>new THREE.Quaternion());
  function poseDoor(w,a,doors,panels,alpha) {
    const weight=a.previous+(a.weight-a.previous)*alpha;
    if(!weight)return;
    const e=doors.entries[a.index],single=e.kind==='single';
    const travel=doors.previous[a.index]+(doors.travel[a.index]-doors.previous[a.index])*alpha;
    const stroke=a.opening?travel:1-travel;
    const lead=single && a.opening?1:-1;
    rightAxis.set(Math.cos(w.yaw),0,-Math.sin(w.yaw));
    doorForward.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    // A single leaf leaves one arm free. Push off the opposite foot, or
    // step back with the pulling side.
    const near=single ? (lead===-a.side?0:1) : -1;
    const stepper=single ? (a.opening?1-near:near) : (a.opening?0:1);
    const turn=(single ? (near?1:-1)*.26 : .11)*(a.opening?1:-.85)*weight;
    const drive=THREE.MathUtils.smoothstep(stroke,0,.45);
    // Pulling a pair shut: lean in to take both leaves, then step back with them.
    const gather=!single && !a.opening && !a.nearTips && e.kind==='swing';
    const carry=weight*(a.opening ? .05+.075*drive : gather ? .06-.17*drive : -(.035+.075*drive));
    for(let i=0;i<2;i++){
      legs[i].ankle.getWorldPosition(doorAnkles[i]);
      legs[i].ankle.getWorldQuaternion(doorSoles[i]);
    }
    pelvis.getWorldPosition(doorShift).addScaledVector(doorForward,carry);
    doorShift.y-=.032*weight;
    pelvis.position.copy(pelvis.parent.worldToLocal(doorShift));
    tipAround(pelvis,vertical,turn);
    // Elbows start bent with the chest close, then the arms extend as the
    // weight follows through. A pull opens the chest and sits back.
    const lean=single || a.nearTips ? .2 : .4;
    tipAround(spine,rightAxis,weight*(a.opening ? .17+.2*drive : gather ? .46-.36*drive : lean*(1-stroke)-.13*drive));
    // Bending to a pull, the face stays up on the doors.
    tipAround(neck,rightAxis,weight*(a.opening ? .03 : -.6*lean*(1-(gather ? drive : stroke))));
    if(single)tipAround(chest,vertical,lead*a.side*.24*weight);
    // One side of a pair leads the pull.
    else if(gather)tipAround(chest,vertical,a.side*.1*weight*(1-.5*drive));
    // Keep watching the door while the hips and shoulders turn into it.
    tipAround(neck,vertical,-.45*turn);
    tipAround(head,vertical,-.45*turn-(single ? .1*lead*a.side*weight : 0));
    for(let i=0;i<2;i++){
      const foot=legs[i],stepping=i===stepper;
      foot.target.copy(doorAnkles[i]);
      if(stepping){
        // Stride from wherever the gait left the other shoe.
        const gap=doorShift.subVectors(doorAnkles[1-i],doorAnkles[i]).dot(doorForward);
        foot.target.addScaledVector(doorForward,(gap+(a.opening ? .3 : -.3))*weight);
        foot.target.y+=.028*Math.sin(Math.PI*weight);
      }
      foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parent).invert().multiply(doorSoles[i]));
      placeFoot(foot,0,w.yaw);
    }
    if(single){
      // The spare arm trails low and close for balance.
      const free=1-near,side=free?-1:1;
      tipAround(upperArms[free],rightAxis,weight*(a.opening ? .26+.2*drive : -.1));
      tipAround(upperArms[free],doorForward,side*.13*weight);
      flexElbow(free,.22*weight);
    }
    // Follow the normal as the panel rotates. Extend the fingers toward
    // the push bar as the last few centimetres of reach leave the palm.
    const push=THREE.MathUtils.smoothstep(stroke,0,.22);
    // Hold a single leaf's palm off the panel until the hand has swung
    // flat, so the fingertips do not dip through it on the way in.
    const depth=(single ? .206+.07*(1-weight) : .185)+.022*push;
    const y=e.y+(a.opening ? 1.08 : 1.03);
    for(let j=0;j<e.count;j++){
      const p=panels[e.first+j],side=j?1:-1;
      const hand=(single?lead:side)===-a.side?0:1;
      // One hand stays on a moment longer, so the pair never lets go as one.
      // Pulling, it also arrives first.
      const hold=single || hand ? Math.pow(weight,.78) :
        gather ? THREE.MathUtils.smoothstep(weight,.12,1) : weight;
      const jamb=e.x+side*e.opening/2;
      const collar=upperArms[hand].parent;
      if(collar!==chest)collar.rotateY((hand ? 1 : -1)*hold*(a.opening ? .28+.13*push : .2));
      doorNormal.set(p.orientation?.s ?? 0,0,p.orientation?.c ?? 1).multiplyScalar(a.side);
      if(!p.orientation){
        // Pull the sliding handles apart or gather them from their pockets.
        const grip=a.opening ? Math.max(.055,p.w-.16) : .12+.65*p.w;
        const pull=.128+.098*THREE.MathUtils.smoothstep(stroke,0,.45);
        wrist.set(jamb-side*grip,y,p.z+a.side*(a.opening ? depth : pull));
      }else if(a.opening){
        const inset=single ? .2 : .235;
        wrist.set(jamb-side*(p.w-inset)*p.orientation.c,y,
          e.z+2*(p.z-e.z)*(1-inset/p.w)).addScaledVector(doorNormal,depth);
      }else if(a.nearTips){
        // Nudge the inside edges together and let the leaves swing free.
        wrist.set(jamb-side*(p.w*p.orientation.c+(single ? .087 : .121)),y+.04,
          e.z+2*(p.z-e.z)+a.side*(single ? .112+.145*(1-weight) : .093+.19*stroke));
      }else if(single){
        // From the far side only the pivot end is within reach. Hook
        // the near face and draw it in until momentum takes over.
        wrist.set(jamb-side*(.055+.36*stroke),y+.05,e.z+a.side*(.135+.19*stroke));
      }else{
        // Both pivot ends are wider than bent arms. Take each bar as far
        // out as the elbows allow and draw the hands in as the leaves come.
        wrist.set(jamb-side*(.27+.24*drive),y+(hand ? .085 : .055),e.z+a.side*(.06+.28*drive));
      }
      // Ease into a straight arm. A hard stop snaps the elbow as the leaf
      // swings out of reach.
      upperArms[hand].getWorldPosition(doorShift);
      const far=wrist.distanceTo(doorShift)/vault.armReach[hand];
      if(far>.9)wrist.sub(doorShift).multiplyScalar((.9+.08*(1-Math.exp((.9-far)/.08)))/far).add(doorShift);
      if(a.opening){
        alongDoor.set(-side*(p.orientation?.c ?? 1),single ? 1.15 : .46,side*(p.orientation?.s ?? 0));
        // The elbows push from under the hands, close off the ribs.
        contacts.place(hand,w,wrist,hold,doorNormal,alongDoor,(single ? .938 : .73)+.17*push,.046,.65,1,1.2,-.4);
      }else{
        // Elbows hang under the grip, not out to the sides. Solve the whole
        // reach and ease both joints in, so the forearm roll never snaps.
        doorUpper.copy(upperArms[hand].quaternion);doorFore.copy(elbows[hand].quaternion);
        vault.guideArm(hand,w.yaw,wrist,1,.42,1.45,-.73,.004);
        arms[hand].align();
        upperArms[hand].quaternion.slerp(doorUpper,1-hold);
        elbows[hand].quaternion.slerp(doorFore,1-hold);
        // Release the resting wrist angle before curling around the edge.
        hands[hand].quaternion.slerp(doorWrist[hand],hold);
        curlFingers(hand,hold*.74);
      }
    }
  }
  // Standing up off a ladder, the knees give once and the chest rocks over
  // them, the arms a little behind.
  function arrive(state, age) {
    const down = 8 / 60, up = 14 / 60, late = 4 / 60;
    if (!(age < down + up + late) || state.action || state.y) return;
    const curve = a => THREE.MathUtils.smoothstep(a, 0, down) * (1 - THREE.MathUtils.smoothstep(a, down, down + up));
    const still = 1 - THREE.MathUtils.smoothstep(state.speed, .2, .8);
    const weight = curve(age) * still, swing = curve(age - late) * still;
    rightAxis.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    for (const foot of legs) foot.ankle.getWorldPosition(foot.target);
    pelvis.position.y -= .05 * weight;
    tipAround(spine, rightAxis, .08 * weight);
    tipAround(neck, rightAxis, -.05 * weight);
    for (const arm of upperArms) tipAround(arm, rightAxis, -.11 * swing);
    for (const foot of legs) placeFoot(foot);
  }
  function releaseContacts() {
    offRungs = false;
    arrivedAt = -Infinity;
    resting=false;
    poseTime=0;
    beamAt=-Infinity;beamGive=airFall=0;beamFooted=false;
    openedAt=-1;fallAt=NaN;trail=trailRate=0;
    carry.reset();
    coverPose.reset();
    fallPose?.reset();
    hitOpen = 1;
    armNet.reset();
    haveMotion = false;
    hipHeight = NaN;
    pelvisDrop = 0;
    gradeDrop = 0;
    riserHeld.fill(0);
    heelRoll.fill(0);
    transition = lastAction = leftGround = 0; wasFlying = slideFlight = false;
    blockPlanted = false;
    blockContact = -Infinity;
    heldJump = 0;
    touchFall = 0;
    landing.reset();
    traversalPose.reset();
    gaze.reset();
    shownPose = false; chainAge = CHAIN_STRIDE; lastJumpTime = JUMP_END; braced = false;
    lastBrace = 0; unbracing = chainLoose = false;
    lastFeet = NaN; lastVaultTime = VAULT_END; blendingCatch = false;
    releasePlants();
    lastAnkleY.fill(NaN);
    resetBodyMotion(motion);
    atDoor = false;
    armed = 0;
    resetIdle(idling);
    for (const s of stances) s.fill(0);
    for (const foot of legs) foot.shift.set(0, 0, 0);
    seenFeet = caughtFeet = false;
    poise = onLeg = rested = still = pump = pumpAim = 0;
    crouchLast = crouchRise = overshoot = overshootRate = heelIn = 0;
    lowBody = lowLegs = lowDown = lowPitch = lowWalk = lowStride = 0;
    slideIn = slideOut = slideLift = slideGrab = 0; sliding = catching = false;
    cutAge = -1; cutChest = 0; cutGate = 1; cutYaw = cutPast = 0;
    padFall = 0; padAge = PAD_CUSHION;
    turnCut.cutFoot = turnCut.cutTime = 0;
    pushArm = 0;
    toeHeld.fill(0);
    stepper = -1;
    stepRise = restFor = 0;
    toesSeen = false;
    stepWeight = 0;
    lowStepping = -1;
    lowStepTime = 0;
    lowStanding = true;
    takeoffLift = 0;
    for (const offset of takeoffOffsets) offset.set(0, 0, 0);
  }
  const toggleAim=new THREE.Vector3(),restArm=new THREE.Quaternion();
  function steerLimb(joint,child,lateral,lift,forward,amount){
    joint.getWorldPosition(toggleAim);
    toggleAim.addScaledVector(rightAxis,lateral).addScaledVector(strideAxis,forward);
    toggleAim.y+=lift;
    restArm.copy(joint.quaternion);
    aimBone(joint,child,toggleAim);
    joint.quaternion.slerp(restArm,1-amount);
  }
  // Spread out in free fall, then sit into the harness as the lines take load.
  // Use elapsed pose time for corrections so changes in descent rate and
  // support height don't speed up the limbs or skip part of their arc.
  // Slow, unmatched trims start at each hand. The shoulders, hips and heels
  // read the same signal later, so the correction travels down the body.
  const drift=(u,side)=>.68*Math.sin(1.45*u+side*2.1)+.32*Math.sin(2.55*u+.7+side*1.3);
  function poseFreeFall(w,fill,bank,weight=1){
    const harness=THREE.MathUtils.smoothstep(fill,.05,.9);
    const spread=weight*THREE.MathUtils.smoothstep(w.fall,1,10)*THREE.MathUtils.smoothstep(w.y,1,13)*(1-harness);
    if(fill<=.05)openedAt=-1;
    if(!spread&&!harness){fallAt=NaN;return;}
    const seat=harness*THREE.MathUtils.smoothstep(w.y,.1,4);
    const t=poseTime;
    if(fill>.05 && openedAt<0)openedAt=t;
    // The legs swing through under the opening canopy and settle in about
    // 1.2 seconds. The hips take the same swing with less of it.
    const since=openedAt<0?9:t-openedAt,after=Math.max(0,since-.08);
    const jolt=Math.exp(-since/.45)*Math.sin(6.6*since);
    const pendulum=Math.exp(-after/.45)*Math.sin(6.6*after);
    // Exact damped step, so the trailing legs match at any frame rate.
    const dt=Number.isFinite(fallAt)?Math.min(.1,Math.max(0,t-fallAt)):0;
    fallAt=t;
    const omega=4.4,damping=.32,ring=omega*Math.sqrt(1-damping*damping);
    const decay=Math.exp(-damping*omega*dt),cos=Math.cos(ring*dt),sin=Math.sin(ring*dt);
    const off=trail-bank;
    const rate=decay*(trailRate*cos-(omega*omega*off+damping*omega*trailRate)/ring*sin);
    trail=bank+decay*(off*cos+(trailRate+damping*omega*off)/ring*sin);
    trailRate=rate;
    const roll=.085*drift(t-.28,.5)+.018*Math.sin(5.7*t+.4);
    const arch=drift(t-.2,1.7);
    const pitch=(1.31+.055*arch)*spread-(.17+.15*jolt)*seat;
    const swing=Math.sin(2.35*t);
    rightAxis.set(Math.cos(w.yaw),0,-Math.sin(w.yaw));
    strideAxis.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    tipAround(pelvis,rightAxis,pitch);
    tipAround(pelvis,strideAxis,roll*spread+(.055*swing+.11*trail)*seat);
    tipAround(spine,rightAxis,(-.15+.035*arch)*spread);
    tipAround(spine,strideAxis,.13*bank*harness);
    // The chin dips as the harness snatches the shoulders.
    tipAround(neck,rightAxis,-.51*spread+(.15+.24*Math.exp(-since/.22)*Math.min(1,since*8))*seat);
    tipAround(head,vertical,.17*drift(t*.8,.3)*spread-.17*bank*seat);
    // Splay the thighs in the plane of the pitched body. The heels trail
    // the correction at the shoulders, then swing freely below the canopy.
    axis.copy(strideAxis).multiplyScalar(Math.cos(pitch));
    axis.y=-Math.sin(pitch);
    for(let i=0;i<2;i++){
      const sign=i?-1:1, foot=legs[i];
      const lift=.19*drift(t-.42,i)+.028*Math.sin(5.2*t+sign);
      if(spread){
        // Elbows out, forearms forward. Each hand makes its own trim, and
        // the wind buffets the forearm a little.
        const hand=drift(t,i),shoulder=drift(t-.14,i),flutter=.01*Math.sin(11.3*t+i*2.4);
        steerLimb(upperArms[i],elbows[i],sign*(.29+.025*shoulder),.025+sign*.34*roll+.055*shoulder,
          -.045+.045*shoulder,spread);
        steerLimb(elbows[i],hands[i],sign*(.12+.08*hand),.08+.08*hand-sign*.23*roll+flutter,.24-.045*hand,spread);
        tipAround(hands[i],rightAxis,(-.2+.04*hand)*spread);
        tipAround(foot.hip,axis,sign*(.31+.06*arch+.2*lift)*spread);
        tipAround(foot.hip,rightAxis,(.075+lift*.55)*spread);
        tipAround(foot.knee,rightAxis,(.86+lift*1.35)*spread);
        tipAround(foot.ankle,rightAxis,(.27-.36*lift)*spread);
      }
      if(harness){
        const brake=Math.max(0,-sign*bank);
        tipAround(foot.hip,rightAxis,(-.53+.05*swing+sign*.13*Math.sin(2.9*t)-(.85-.12*i)*pendulum)*seat);
        tipAround(foot.knee,rightAxis,(.85+lift*.55+.7*Math.max(0,pendulum))*seat);
        // Lagging hips swing the feet out to the far side of each turn.
        tipAround(foot.hip,strideAxis,(sign*.075+.2*trail)*seat);
        steerLimb(upperArms[i],elbows[i],sign*.22,.075-.27*brake,.17,harness);
        steerLimb(elbows[i],hands[i],sign*.015,.3-.12*brake,.08,harness);
      }
      // Keep both end points on their solved arcs. Roll the forearm into
      // the airstream, then close the fingers around the steering toggle.
      const arm=arms[i];
      arm.align();
      arm.elbow.quaternion.multiply(rotation.setFromAxisAngle(arm.shaft,sign*(.92*spread+.32*harness)));
      curlFingers(i,.82*harness-.13*spread);
    }
  }
  // The door hands are applied after pose(), so note them for the next frame.
  function useDoorHands(w, a, doors, panels, alpha) {
    atDoor = a.stage !== 'idle';
    poseDoor(w, a, doors, panels, alpha);
  }
  return { model, pose, poseDoor: useDoorHands, poseFreeFall, feet: legs, releaseContacts, grip: carry.frame,
    motion: motion.out, idle: idling, armNet, gaze: gaze.weights };
}
