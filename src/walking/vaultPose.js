import { HOIST, BEAM, WHEEL, RUNG, ROPE_STROKE } from './tideData.js';
import { LEDGE_JUMP, LEDGE_LOAD, GRIP_DISTANCE } from './ledgeJump.js';
import { longMove } from './explorer.js';
import { HANG, WALL_ASCENT, WALL_REACH } from './traversal.js';
import { createArmHinge } from './armHinge.js';
import { easeReach, softReach } from './legReach.js';
import { WALL_STEP, wallOffset, wallStroke } from './highClimb.js';
import * as THREE from 'three';
import { faceAt, groundAt } from './ground.js';
import { CLIMB_GRIP_INSET, CLIMB_ONTO, CLIMB_OVER, climbPhase, KONG_VAULT, WINDOW_VAULT, STAIR_MANTLE, LAZY_VAULT, SPRINT_HURDLE, HAND_VAULT, WALL_PULL, VAULT_END } from './vault.js';

const ease = THREE.MathUtils.smootherstep;
const RUNG_SETBACK = .048;
const HOLD_SINK = .003;
export const CLIMB_PLANT = .185;

// Work in metres in the character's facing frame. Only the supporting hand
// stays in obstacle space as the shoulders and hips pass it.
export function createVaultPose(model, pelvis, spine, neck, upperArms, elbows,
  hands, feet, aim, tip,
  placeFoot) {
  const hips = new THREE.Vector3(), goal = new THREE.Vector3(), axis = new THREE.Vector3(), pole = new THREE.Vector3();
  const sideways = new THREE.Vector3(), sampledPole = new THREE.Vector3(), gripPoint = new THREE.Vector3();
  const sampledAxis = new THREE.Vector3(), redirect = new THREE.Quaternion();
  const sampledUpper = new THREE.Quaternion(), sampledForearm = new THREE.Quaternion();
  const across = new THREE.Vector3(), forward = new THREE.Vector3(), palm = new THREE.Vector3(), elbowGoal = new THREE.Vector3();
  const localQ = new THREE.Quaternion(), worldQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion();
  const armLength = upperArms.map((a,i) => a.getWorldPosition(hips).distanceTo(elbows[i].getWorldPosition(goal)));
  const foreLength = elbows.map((e,i) => e.getWorldPosition(hips).distanceTo(hands[i].getWorldPosition(goal)));
  const armReach = armLength.map((length,i)=>length+foreLength[i]);
  const collars = upperArms.map(a => a.parent);
  const head = neck.children.find(j => /head/i.test(j.name));
  const vertical = new THREE.Vector3(0, 1, 0);
  const grips = hands.map(() => new THREE.Vector3()), plants = new Float32Array(2), holds = new Float32Array(2);
  // The catch and the weight shift only run while hanging. Keep their last
  // values so a pull-up or a leap leaves from the same pose.
  let hung = 0, hangFold = 0, hungX = NaN, hungZ = NaN, hangShift = 0, hangTrail = 0, hangBounce = 0, hangBreath = 0, hangLag = 0, hangDrag = 0;
  const footStart = feet.map(() => new THREE.Vector3());
  // The legs as they reach the climb, and as the pull poses them.
  const legBones = feet.map(f => [f.hip, f.knee, f.ankle, f.toe]);
  const clipLegs = legBones.map(bones => bones.map(() => new THREE.Quaternion()));
  const pullLegs = legBones.map(bones => bones.map(() => new THREE.Quaternion()));
  const shinUp = new THREE.Vector3(), hinge = new THREE.Vector3(), calfSide = new THREE.Vector3();
  const shoeQ = feet.map(() => new THREE.Quaternion()), shoeSole = new THREE.Quaternion();
  const palms = hands.map((hand, i) => {
    const side = i === 0 ? 'L' : 'R';
    const knuckle = hand.getObjectByName('middle_01_' + side);
    const fingers = knuckle ? knuckle.position.clone().normalize() : hand.position.clone().normalize();
    const thumb = knuckle ? hand.getObjectByName('index_01_' + side).position.clone().sub(hand.getObjectByName('pinky_01_' + side).position)
      : new THREE.Vector3(0, 0, 1);
    if (i === 0) thumb.negate();
    thumb.addScaledVector(fingers, -thumb.dot(fingers)).normalize();
    return {
      fingersAlong: fingers,
      frame: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
        thumb, new THREE.Vector3().crossVectors(fingers, thumb), fingers)).invert(),
      thickness: knuckle ? 0.0305 : 0.054,
      fingers: hand.children.flatMap(base => base.children.length ? [base, ...base.children.filter(j => j.children.length)] : [])
    };
  });
  const fingerGoal = new THREE.Vector3(), fingerDirection = new THREE.Vector3();

  // Both the incoming leap and the pull use the same palm spacing and
  // setback. The fingers sit over the lip while the cuffs stay outside it.
  function climbWrist(out, i, x, y, z, nx, nz, stair = false) {
    const spread = stair ? (i ? -.105 : .12) : (i ? -.24 : .35);
    return out.set(x + spread * nz - .115 * nx, y + palms[i].thickness, z - spread * nx - .115 * nz);
  }

  // A caught leap brings the elbow off the pose on screen while the hand passes
  // right over the shoulder. The climbing guide can change sides there, so the
  // elbow follows it at a limited speed and never takes a shortcut across.
  const catchFrom = new THREE.Vector3();
  let catching = false, fresh = true, catchClock = NaN, catchYaw = 0, catchStep = 0, catchTurn = 0;
  const held = hands.map(() => new THREE.Vector3()), heldAxis = hands.map(() => new THREE.Vector3());
  const owed = new Float64Array(2);
  function followElbow(i) {
    if (fresh) {
      elbows[i].getWorldPosition(held[i]).sub(hips);
      hands[i].getWorldPosition(heldAxis[i]).sub(hips).normalize();
    } else {
      // The body turns under the elbow while the hand travels.
      held[i].applyAxisAngle(vertical, catchTurn);
      heldAxis[i].applyAxisAngle(vertical, catchTurn);
    }
    held[i].applyQuaternion(redirect.setFromUnitVectors(heldAxis[i], axis));
    heldAxis[i].copy(axis);
    held[i].addScaledVector(axis, -held[i].dot(axis)).normalize();
    let left = Math.atan2(sideways.crossVectors(held[i], pole).dot(axis), held[i].dot(pole));
    // Keep going the same way round while the guide is nearly opposite.
    if (!fresh) left += Math.PI * 2 * Math.round((owed[i] - left) / (Math.PI * 2));
    if (Math.abs(left) > Math.PI * 1.25) left -= Math.sign(left) * Math.PI * 2;
    const step = THREE.MathUtils.clamp(left, -catchStep, catchStep);
    owed[i] = left - step;
    pole.copy(held[i].applyAxisAngle(axis, step));
  }
  let rolling = false;
  function positionArm(i, target, blend, lift = 0, elbowY = 0.84, elbowGuide, elbowForward = -1, slack = .035) {
    if (blend === 0) return;
    hands[i].getWorldPosition(goal).lerp(target, blend);
    goal.y += 4 * blend * (1 - blend) * lift;
    upperArms[i].getWorldPosition(hips);
    axis.subVectors(goal, hips);
    const a = armLength[i], b = foreLength[i];
    // Keep a little flex in the loaded climbing arm even at maximum reach.
    const extension = armReach[i] * (1 - slack * (elbowGuide ?? 0)) - 0.001;
    const reach = THREE.MathUtils.clamp(axis.length(), Math.abs(a-b) + 0.001, extension);
    axis.normalize();
    // Elbows point outward and a little behind the trunk during the push.
    pole.copy(across).multiplyScalar(i === 0 ? 0.8 : -0.8).addScaledVector(forward, elbowForward);
    pole.y = elbowY;
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    if (elbowGuide !== undefined && elbowGuide < 1) {
      // Carry the gait's elbow bend into the new shoulder-to-wrist direction.
      elbows[i].getWorldPosition(sampledPole).sub(hips);
      hands[i].getWorldPosition(sampledAxis).sub(hips).normalize();
      sampledPole.addScaledVector(sampledAxis, -sampledPole.dot(sampledAxis)).normalize();
      sampledPole.applyQuaternion(redirect.setFromUnitVectors(sampledAxis, axis));
      pole.lerp(sampledPole, 1 - elbowGuide);
      // Opposite elbows would cancel half way. Turn round the arm instead.
      if (catching || rolling) pole.addScaledVector(sideways.crossVectors(axis, sampledPole),
        (i ? -1.2 : 1.2) * Math.sin(Math.PI * elbowGuide));
      pole.normalize();
    }
    if (catching) followElbow(i);
    sampledUpper.copy(upperArms[i].quaternion);
    sampledForearm.copy(elbows[i].quaternion);
    const along = (a*a - b*b + reach*reach) / (2*reach);
    elbowGoal.copy(hips).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(Math.max(0, a*a - along*along)));
    aim(upperArms[i], elbows[i], elbowGoal);
    aim(elbows[i], hands[i], goal);
    // The elbow has another degree of freedom even when the wrist is at its
    // sampled position. Fade both joint corrections back to the gait.
    const gaitInfluence = (1 - blend) ** 2;
    upperArms[i].quaternion.slerp(sampledUpper, gaitInfluence);
    elbows[i].quaternion.slerp(sampledForearm, gaitInfluence);
  }

  const arms = hands.map(createArmHinge);
  const relaxedHands = hands.map(h => h.quaternion.clone());
  function solveArm(i,target,blend,lift,elbowY,guide,ahead,slack) {
    if (!blend) return;
    positionArm(i,target,blend,lift,elbowY,guide,ahead,slack);
    arms[i].align();
  }

  // Like solveArm, but the forearm keeps the roll it came in with. The hinge
  // alignment drops that roll, which shows as a flip in a single tick.
  const freeUpper = new THREE.Quaternion(), freeFore = new THREE.Quaternion();
  const rollWas = new THREE.Quaternion(), rollNow = new THREE.Quaternion();
  function rollOf(out, q, shaft) {
    const d = q.x * shaft.x + q.y * shaft.y + q.z * shaft.z;
    return out.set(shaft.x * d, shaft.y * d, shaft.z * d, q.w).normalize();
  }
  function balance(i, point, blend, elbowY, ahead, guide, slack, lift = 0, settle = .5) {
    if (!blend) return;
    positionArm(i, point, blend, lift, elbowY, guide, ahead, slack);
    freeUpper.copy(upperArms[i].quaternion);
    freeFore.copy(elbows[i].quaternion);
    arms[i].align();
    rollOf(rollWas, freeFore, arms[i].shaft);
    rollOf(rollNow, elbows[i].quaternion, arms[i].shaft);
    elbows[i].quaternion.multiply(rollNow.invert()).multiply(rollWas);
    const loose = 1 - THREE.MathUtils.smoothstep(blend, 0, settle);
    upperArms[i].quaternion.slerp(freeUpper, loose);
    elbows[i].quaternion.slerp(freeFore, loose);
  }

  // A hand letting go follows its forearm rather than folding back under it.
  function limitWrist(i, most) {
    const hand = hands[i];
    elbows[i].getWorldPosition(hips);
    hand.getWorldPosition(goal);
    axis.subVectors(goal, hips).normalize();
    fingerDirection.copy(palms[i].fingersAlong).applyQuaternion(hand.getWorldQuaternion(worldQ));
    // Ease into the stop, so the hand does not catch on it.
    const angle = axis.angleTo(fingerDirection), give = .22;
    const over = angle - most + give * Math.exp((most - give - angle) / give);
    if (angle > most - give) tip(hand, pole.crossVectors(fingerDirection, axis).normalize(), over);
  }

  function orientShoe(foot, gaitRotation, flex, weight) {
    // IK places the ankle but leaves calf twist free. Align the calf's bind
    // axis with the bent knee's hinge before pointing the toes for flight.
    foot.knee.getWorldPosition(hips);
    shinUp.subVectors(hips, foot.ankle.getWorldPosition(goal)).normalize();
    foot.hip.getWorldPosition(hinge).sub(hips).cross(shinUp).normalize();
    foot.knee.getWorldQuaternion(parentQ);
    calfSide.copy(foot.kneeSide).applyQuaternion(parentQ);
    const twist = Math.atan2(shinUp.dot(axis.crossVectors(calfSide, hinge)), calfSide.dot(hinge));
    tip(foot.knee, shinUp, twist * weight);
    foot.knee.getWorldQuaternion(parentQ).invert();
    localQ.setFromAxisAngle(axis.copy(hinge).applyQuaternion(parentQ), flex).multiply(foot.restAnkle);
    foot.ankle.quaternion.copy(parentQ.multiply(gaitRotation)).slerp(localQ, weight);
    foot.toe.quaternion.slerp(foot.restToe, weight);
  }

  // A vault's palm: the side its forearm turns, and what it held on leaving.
  const gripMemory = (i, way) => ({ way, angle: 0, wrist: new THREE.Quaternion(), at: -1,
    fingers: palms[i].fingers.flatMap(() => [new THREE.Quaternion(), new THREE.Quaternion()]) });
  const railGrip = gripMemory(1, -1);
  railGrip.level = true;
  // The lazy vault swings its palm about half a turn to the rail. Without a
  // side to keep to, the hand skips to the other way round on the way there.
  const lazyGrip = gripMemory(1, -1);
  lazyGrip.level = lazyGrip.early = true;
  const trailAt = new THREE.Vector3();
  function plantHand(w, plant, elbowY = 0.84, leave = 0) {
    palm.set(w.vaultHandX, w.vaultTop + palms[1].thickness, w.vaultHandZ).addScaledVector(forward, -0.005);
    // Lift a full hand length on release before the fingers turn down.
    const t = w.vaultTime / VAULT_END;
    const lift = w.vaultOnto ? .25 : .20 + (hasKnuckles ? .112 : .08) * ease(t,.50,.60);
    const peel = !w.vaultOnto;
    if (peel && w.vaultStyle !== SPRINT_HURDLE)
      palm.addScaledVector(across, -.15 * Math.sin(Math.PI * ease(t,.62,.86)));
    if (leave) {
      // One path from the rail to where the hand trails, and one solve. The
      // elbow guide stays clear of the arm's own line, and the arm eases out
      // toward its full length, so nothing whips round on the way.
      const past = Math.hypot(palm.x - trailAt.x, palm.z - trailAt.z);
      goal.copy(palm);
      palm.lerp(trailAt, leave);
      // Up a hand's length first. It only sinks once the fingers are past the rail.
      const away = Math.hypot(palm.x - goal.x, palm.z - goal.z);
      palm.y = THREE.MathUtils.lerp(palm.y, Math.max(palm.y, goal.y + .14 * ease(t, .585, .675)), 1 - ease(away, .075, .48));
      upperArms[1].getWorldPosition(goal);
      const most = armReach[1] * .97, soft = .07, far = palm.distanceTo(goal);
      if (far > most - soft) palm.lerp(sideways.copy(palm).sub(goal)
        .setLength(most - soft * Math.exp((most - soft - far) / soft)).add(goal), Math.min(1, leave * 5));
      positionArm(1, palm, plant, 0, THREE.MathUtils.lerp(elbowY, .50, leave), undefined, -1 - .4 * leave);
      freeUpper.copy(upperArms[1].quaternion);
      freeFore.copy(elbows[1].quaternion);
      arms[1].align();
      // Hand the forearm's roll back to the run before the solve stops.
      const loose = ease(t, .75, .945);
      upperArms[1].quaternion.slerp(freeUpper, loose);
      elbows[1].quaternion.slerp(freeFore, loose);
    } else if (w.vaultStyle === LAZY_VAULT && !w.safety) {
      // He may arrive with the elbow out wide. Bring it in over the whole
      // reach, or it crosses the arm's line in a tick.
      solveArm(1, palm, plant, lift, elbowY, ease(t, 0, .45), -1, 0);
    } else solveArm(1, palm, plant, lift, elbowY);
    // As the hips pass the rail, the palm lets go and leaves with its forearm.
    const press = w.vaultOnto ? plant : plant * (1 - ease(t, .657, .84));
    if (w.vaultStyle !== SPRINT_HURDLE) {
      orientPalm(w, 1, press, 'ledge', w.yaw + (w.vaultOnto ? 0 : .34), 0, 0, w.poleZ,
        w.vaultStyle === LAZY_VAULT && !w.safety ? lazyGrip : undefined);
      // The palm stays flat until .59. Past it the shoulder has gone by.
      // The stop then closes, spreading the let-go over several frames.
      if (peel) limitWrist(1, THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(2.3, 1.27, ease(t,.565,.615)), .54, THREE.MathUtils.smoothstep(t,.606,.675)));
      return;
    }
    // A hurdle is over in a few frames. Stop chasing the rail there, or the
    // forearm winds up and unwinds in two of them.
    const held = t > .42 ? railGrip : undefined;
    const keep = t > .59 && railGrip.at >= 0 && railGrip.at <= t && t - railGrip.at < .2;
    if (held) railGrip.at = t;
    orientPalm(w, 1, keep ? 1 - ease(t, .59, .92) : plant, 'ledge', w.yaw + .34, 0, 0, w.poleZ, held, keep);
    limitWrist(1, THREE.MathUtils.lerp(1.28, .40, THREE.MathUtils.smoothstep(t,.55,.71)));
  }

  // A bar needs an overhand grip, with the knuckles above the cylinder.
  function orientPalm(w, i, plant, grip = 'ledge', yaw = w.yaw, rungDepth = 0, open = 0, barZ = w.poleZ, held, keep) {
    if (!plant) return;
    const hand = hands[i], contact = palms[i];
    worldQ.setFromAxisAngle(axis.set(0, 1, 0), yaw).multiply(contact.frame);
    const hold = grip === 'hold', rung = grip === 'rung';
    const seam = grip === 'seam', swing = grip === 'swing';
    if (rung || hold) hand.getWorldPosition(gripPoint);
    const rope=grip==='rope';
    if(rope)worldQ.premultiply(parentQ.setFromAxisAngle(axis.set(0,0,1),(i?-1:1)*Math.PI/2));
    const hook = swing ? -.98 : -.46;
    // A corner can put the two palms on perpendicular faces. Use the
    // contact's frame for the knuckles and fingertips until each releases.
    const pitch = rope ? Math.PI/2-.98 : seam ? -1.05 : swing || rung ? hook : hold && hasKnuckles ? .080 : .19;
    const pitchAxis = rope?axis.set(0,i?1:-1,0):hold ? axis.set(Math.cos(yaw),0,-Math.sin(yaw)) : across;
    parentQ.setFromAxisAngle(pitchAxis, pitch);
    worldQ.premultiply(parentQ);
    if (grip === 'ledge' && w.vaultHandPitch) worldQ.premultiply(parentQ.setFromAxisAngle(axis.set(1, 0, 0), w.vaultHandPitch));
    arms[i].turn(worldQ, held && !held.early ? plant : 1 - (1 - plant) ** 2, held, keep);
    // A hand letting go opens ahead of its forearm, from the shape it held
    // rather than toward a surface the palm no longer follows.
    if (keep) {
      const share = plant * plant * plant;
      contact.fingers.forEach((joint, k) => {
        joint.quaternion.slerp(held.fingers[2 * k], share);
        joint.children[0].quaternion.slerp(held.fingers[2 * k + 1], share);
      });
      return;
    }
    for (const joint of contact.fingers) {
      const child = joint.children[0];
      joint.getWorldPosition(hips);
      child.getWorldPosition(fingerGoal);
      fingerDirection.subVectors(fingerGoal, hips).normalize();
      if (hold) goal.set(Math.sin(yaw),0,Math.cos(yaw));
      else goal.copy(forward);
      const thumb = joint.name.startsWith('thumb');
      if (thumb && !swing && !rung) {
        goal.addScaledVector(hold ? pitchAxis : across, (i ? 1 : -1) * (hold ? .34 : .8));
      }
      if (seam) {
        // Only the fingertips fit into a panel joint. Keep the wrist
        // below the knuckles and close the last joint under load.
        goal.y = thumb ? .65 : joint.parent === hand ? .30 : -.58;
      } else if(rope){
        // Turn the overhand grip upright. Oppose the thumb on the
        // outside of the line and wrap the pads around its far face.
        const side=i?1:-1,base=joint.parent===hand;
        const depth=thumb?-w.poleRadius-.011:base?.006:.031;
        const height=thumb?(base?.024:-.002):base?.051:.044;
        goal.set(w.poleX-side*depth-hips.x,thumb?.011:0,w.poleZ-height-hips.z);
      } else if (swing) {
        // Curl over the cylinder. Start from each knuckle, so the little
        // finger can close earlier. Hold the thumb against the near face.
        const along = (hips.z - barZ) * w.moveSign;
        const base = joint.parent === hand;
        const depth = thumb ? -w.poleRadius - .011 : base ? .006 : .031;
        goal.multiplyScalar(depth - along);
        goal.y = w.poleY + (thumb ? (base ? .024 : -.002) : base ? .051 : .044) - hips.y;
        if (thumb) goal.addScaledVector(across,(i ? 1 : -1)*.011);
      } else if (rung) {
        // Reach across a flat rung before curling down its far side.
        // The shorter fingers stay on the top. Oppose with the thumb.
        const along = (hips.x-gripPoint.x)*forward.x + (hips.z-gripPoint.z)*forward.z - RUNG_SETBACK;
        const base = joint.parent === hand;
        const depth = thumb ? -.013 : rungDepth + .012;
        const curl = ease(along, rungDepth - .003, rungDepth + .007);
        const height = thumb ? -.025 : base ? .013 : .003 - .028 * curl;
        goal.multiplyScalar(depth - along);
        goal.y = gripPoint.y + height + (thumb ? 0 : .057 * open) - hips.y;
        if (thumb) goal.addScaledVector(across,(i ? 1 : -1)*.008);
      } else if (hold) {
        // Rest each finger pad on the shelf. Allow for the different
        // heights of the knuckles and lengths of the phalanges.
        const base = joint.parent === hand;
        const height = gripPoint.y - contact.thickness + HOLD_SINK + (base ? .013 : .011);
        goal.y = thumb ? -.21 : (height - hips.y) / (base ? .033 : .041);
      } else {
        // Lay the pads along the ledge. Uncurl the last joint before
        // contact so the running grip cannot drive a tip into the lip.
        goal.y = joint.parent === hand ? -.01 : -.045;
        if (joint.parent !== hand) child.quaternion.slerp(localQ.identity(), 1-(1-plant)**2);
      }
      fingerDirection.lerp(goal.normalize(), (swing || rope) ? plant*(1-open) : plant).normalize();
      aim(joint, child, fingerGoal.copy(hips).add(fingerDirection));
    }
    if (held) contact.fingers.forEach((joint, k) => {
      held.fingers[2 * k].copy(joint.quaternion);
      held.fingers[2 * k + 1].copy(joint.children[0].quaternion);
    });
  }

  const neutralShoes = feet.map(f => model.getWorldQuaternion(parentQ).invert().multiply(f.ankle.getWorldQuaternion(worldQ)).clone());
  const ankleHeight = feet.map(f => f.ankle.getWorldPosition(goal).y);

  function balanceArm(weight, sweep, drive = 0) {
    if (weight === 0) return;
    // The free hand follows the rising shoulder. Swing the upper arm back as
    // the lead knee rises, keeping the forearm flexed on its animated hinge.
    const shoulder = upperArms[0], elbow = elbows[0];
    shoulder.getWorldPosition(hips);
    goal.copy(hips).addScaledVector(across, 0.57 - .30 * drive)
      .addScaledVector(forward, -0.96 - 0.12 * sweep + .95 * drive);
    goal.y += 0.05 - 0.15 * sweep - .85 * drive;
    sampledUpper.copy(shoulder.quaternion);
    aim(shoulder, elbow, goal);
    shoulder.quaternion.slerp(sampledUpper, 1 - weight);
    elbow.getWorldPosition(goal);
    axis.subVectors(goal, hips).normalize();
    hands[0].getWorldPosition(palm).sub(goal).normalize();
    const flex = axis.angleTo(palm);
    hinge.crossVectors(axis, palm);
    // A nearly straight animated arm has no reliable bend plane.
    const bendWeight = weight * ease(hinge.lengthSq(), 0, 0.025);
    // It closes further to drive through with the landing.
    tip(elbow, hinge.normalize(), (1.20 - 0.15 * sweep + .30 * drive - flex) * bendWeight);
  }

  // The stick can be let go, or pushed again, half way up. The shoes have left
  // by then, so a take-off keeps the form it began in: 1 off a run, 0 if not.
  let ranIn = 0, ran = 0, ranFrom = 0, ranSeen = NaN, ranStep = 0;
  function takeoffRun(w) {
    const t = w.vaultTime, fresh = !(t >= ranSeen && t - ranSeen < .1);
    ranSeen = t;
    // A hang ends the run, and the pull-up out of it takes off afresh.
    if (w.action) { ranIn = 0; ranFrom = Infinity; }
    else {
      if (fresh || ranFrom > t) ranFrom = t;
      // The exit pace can settle a tick or two into the climb.
      if (t - ranFrom < .05) ranIn = Number(w.movingClimb && w.vaultExitSpeed > 2);
    }
    // A lost run leaves the legs gradually.
    ran = fresh ? ranIn : Math.max(ranIn, ran - ranStep);
    return ran;
  }

  function mantle(w, t, surfaces) {
    const lower = Math.max(0, 0.90 - (w.vaultTop - w.vaultStartY));
    const running = takeoffRun(w) > 0;
    // A high incoming knee can take the step without reaching down for
    // a palm plant. Blend by the rise still left at the moment of contact.
    const remaining = w.vaultTop - w.vaultStartY - (w.vaultJumpTime ? w.vaultEntryHeight : 0);
    const support = w.movingClimb ? ease(remaining, .46, .86) : 1;
    const length = Math.hypot(w.vaultEndX - w.vaultStartX, w.vaultEndZ - w.vaultStartZ);
    forward.set((w.vaultEndX - w.vaultStartX) / length, 0, (w.vaultEndZ - w.vaultStartZ) / length);
    across.set(forward.z, 0, -forward.x);
    const hand = w.vaultOnto === HAND_VAULT;
    const lean = ease(t, 0, 0.22) * (1 - ease(t, hand ? .41 : 0.46, hand ? .86 : 0.90)) * (.28 + .72 * support);
    const push = ease(t, 0, 0.20) * (1 - ease(t, 0.38, 0.83)) * support;
    const reach = ease(t, 0, 0.19) * (1 - ease(t, 0.34, 0.62)) * support;
    for (let i = 0; i < feet.length; i++) feet[i].ankle.getWorldPosition(footStart[i]).y += w.groundY;
    const dip = 0.19 + 0.38 * lower;
    model.position.y += w.groundY + w.y - dip * push;
    tip(pelvis, across, (0.44 + 0.70 * lower) * lean);
    tip(spine, across, (0.60 + 0.70 * lower) * lean);
    tip(neck, across, (-0.48 - 0.50 * lower) * lean);
    // The back rounds over the hands as the feet leave the floor.
    const over = hand ? ease(t, .17, .35) * (1 - ease(t, .37, .55)) * support : 0;
    tip(spine, across, .40 * over);
    tip(neck, across, -.26 * over);
    for (let i = 0; i < feet.length; i++) {
      const foot = feet[i], lead = i === 0;
      const lift = ease(t, running ? (lead ? .04 : .18) : (lead ? .13 : hand ? .20 : .26), lead ? .49 : hand && !running ? .62 : .68);
      const travel = running ? ease(t, lead ? .30 : .49, lead ? .66 : .99) :
        ease(t, lead ? .37 : .52, lead ? .65 : .85);
      const release = running ? (lead ? .71 : .67) : (lead ? .77 : .83);
      const blend = ease(t, 0, .14) * (1 - ease(t, release, 1));
      const gather = ease(t, lead ? 0.12 : hand && !running ? .21 : 0.27, lead ? 0.40 : hand && !running ? .48 : 0.57);
      const start = THREE.MathUtils.lerp(-Math.max(w.vaultCrossDistance, 0.37), lead ? -0.32 : -0.38, gather);
      const depth = length - w.vaultCrossDistance;
      const plant = running ? (lead ? .38 : depth + .18) : depth * (lead ? .26/.66 : .41/.66);
      const along = w.vaultCrossDistance + THREE.MathUtils.lerp(start, plant, travel);
      foot.target.set(w.vaultStartX, w.vaultStartY + ankleHeight[i], w.vaultStartZ)
        .addScaledVector(forward, along).addScaledVector(across, lead ? 0.145 : -0.13);
      const plantX = w.vaultStartX + forward.x * (w.vaultCrossDistance + plant) + across.x * (lead ? 0.145 : -0.13);
      const plantZ = w.vaultStartZ + forward.z * (w.vaultCrossDistance + plant) + across.z * (lead ? 0.145 : -0.13);
      const height = groundAt(plantX, plantZ, surfaces);
      const nearby = Math.max(groundAt(plantX + across.x * 0.23, plantZ + across.z * 0.23, surfaces),
        groundAt(plantX - across.x * 0.23, plantZ - across.z * 0.23, surfaces));
      const swingClearance = (lead ? 0.106 : 0.154) + Math.max(0, nearby - height);
      if (w.vaultJumpTime) foot.target.y += w.vaultEntryHeight * (1 - lift);
      foot.target.y += (height - w.vaultStartY) * lift + swingClearance * lift * (1 - ease(t, lead ? 0.51 : 0.66, lead ? 0.70 : 0.84));
      if (running && w.vaultJumpTime) {
        const gatherKnee = ease(t, 0, .20) * (1 - ease(t, .26, lead ? .52 : .67));
        foot.target.y += (1 - support) * (lead ? .29 : .13) * gatherKnee;
      }
      foot.target.lerp(footStart[i], 1 - blend);
      // Keep the swinging forefoot outside the face until the toe can clear it.
      const belowLip = 1 - ease(foot.target.y - height, -0.09, 0.06);
      const nearFace = (foot.target.x - w.vaultStartX) * forward.x + (foot.target.z - w.vaultStartZ) * forward.z;
      const setback = Math.max(0, nearFace - (w.vaultCrossDistance - 0.32));
      foot.target.addScaledVector(forward, -setback * belowLip);
      // Open the lead knee while it is still below the lip, then turn
      // it over the shoe as the leg takes weight on top.
      const kneeTurn = (lead ? 1.05 + lower : -0.62 - 2.4 * lower) * ease(t, 0, Math.max(0.07, 0.22 - lower))
        * (1 - ease(t, 0.33 + lower * 0.30, 0.60 + lower * 0.20));
      if (hand) easeReach(foot, foot.thigh + foot.shin - .012, .06, blend);
      placeFoot(i, w.yaw + kneeTurn, blend);
      const tuck = ease(t, lead ? 0.15 : 0.29, lead ? 0.32 : 0.47) * (1 - ease(t, lead ? 0.46 : 0.63, lead ? 0.61 : 0.80));
      foot.ankle.getWorldQuaternion(shoeQ[i]);
      orientShoe(foot, shoeQ[i], 0.04, tuck);
      worldQ.setFromAxisAngle(axis.set(0,1,0), w.yaw).multiply(neutralShoes[i]);
      localQ.copy(foot.ankle.parent.getWorldQuaternion(parentQ).invert()).multiply(worldQ);
      foot.ankle.quaternion.slerp(localQ, blend * (1 - tuck));
      foot.toe.quaternion.slerp(foot.restToe, blend);
    }
    tip(spine, across, -.10 * ease(t, .50, .68) * (1 - ease(t, .76, .96)) * support);
    // Rise out of the landing with the chest ahead, ready for the next step.
    if (hand) tip(spine, across, .17 * ease(t, .60, .77) * (1 - ease(t, .84, 1)) * support);
    balanceArm(ease(t, 0, 0.16) * (1 - ease(t, hand ? .66 : 0.57, hand ? .96 : 0.90)) * support, ease(t, 0.18, 0.60),
      hand ? ease(t, .50, .80) : 0);
    // Both palms take the edge. The left one leaves first, out of the way of
    // the rising knee. It needs level deck there and an open face below.
    const wide = Math.abs(forward.x) > Math.abs(forward.z);
    const nx = wide ? Math.sign(forward.x) : 0, nz = wide ? 0 : Math.sign(forward.z);
    palm.set(w.vaultHandX + .50*nz, w.vaultTop + palms[0].thickness, w.vaultHandZ - .50*nx);
    if (hand && !w.vaultHandPitch && Math.abs(groundAt(palm.x, palm.z, surfaces) - w.vaultTop) < .01
      && groundAt(palm.x - .16*nx, palm.z - .16*nz, surfaces) < w.vaultTop - .3) {
      const second = ease(t, .01, .18) * (1 - ease(t, .325, .49)) * support;
      // The elbow stays high enough to keep the sleeve off the edge.
      solveArm(0, palm, second, .27, 1.5);
      orientPalm(w, 0, second * second);
    }
    plantHand(w, reach, 0.24);
  }

  // The studio sneaker flexes across the ankle and toe. Its folded cuff
  // extends below the bind-pose sole when this leg accepts weight on top.
  const plantedShoeOffset = feet[0].ankle.userData.sole ? 0 : 0.013;
  // The two steps use fixed points in the wall's frame. The first shoe
  // pushes off and trails, the other stays loaded through the hand catch.
  function wallFoot(w, i, edgeX, edgeZ, u, pull) {
    const foot = feet[i], first = i === 0, side = first ? 1 : -1;
    const rise = w.wallRise - WALL_REACH;
    const plant = first ? 1 - ease(u, .42, .84) : ease(u, .22, .76);
    const press = w.attachY + (first ? .22 + .58 * rise : rise + .4);
    const free = w.groundY + w.y + (first ? .23 : .14);
    const lift = THREE.MathUtils.lerp(free, press, plant);
    const distance = THREE.MathUtils.lerp(first ? .59 : .67, foot.ankle.userData.sole ? .158 : .175, plant);
    targetFoot.set(edgeX, lift, edgeZ).addScaledVector(forward, -distance)
      .addScaledVector(across, side * (.14 + plant * .047));
    foot.target.lerp(targetFoot, pull);
    return plant * pull;
  }
  const targetFoot = new THREE.Vector3();
  const entryFeet = feet.map(() => new THREE.Vector3());
  const entryHands = hands.map(() => new THREE.Vector3());
  function beginAscent() {
    for (let i = 0; i < 2; i++) {
      feet[i].ankle.getWorldPosition(entryFeet[i]).sub(model.position);
      hands[i].getWorldPosition(entryHands[i]).sub(model.position);
    }
  }
  function soleOnWall(i, plant) {
    const foot = feet[i];
    tip(foot.ankle, across, -1.08 * plant);
    foot.toe.quaternion.slerp(foot.restToe, plant);
  }
  // Where the shoes stood on the last rung, and the lip the ladder leads to.
  const perch = feet.map(() => new THREE.Vector3()), perchLip = new THREE.Vector3(NaN, 0, 0);
  let rungs = false;
  const rungGrab = new Float64Array(2), rungArc = new Float64Array(2);

  // How far each hand has gone from the rungs to the lip, the right first.
  const lipReach = (left, i) => THREE.MathUtils.smoothstep(left, i ? -2.35 : -2.0, i ? -1.62 : -1.54);

  // One stride covers two rungs. Hold the lower contact for half a
  // stride, then lift it clear of the next rung before planting again.
  // Sampling height keeps planted limbs fixed through changes of speed.
  function ladder(w, p) {
    const pitch = p.rungStep, height = w.groundY + w.y;
    const step = (height - p.y) / pitch, blend = ease(w.actionTime, 0, .24);
    const yaw = Math.atan2(w.nx, w.nz);
    forward.set(w.nx, 0, w.nz);
    across.set(w.nz, 0, -w.nx);
    const x = w.nx ? p.x - w.nx * p.w / 2 : w.attachX;
    const z = w.nz ? p.z - w.nz * p.d / 2 : w.attachZ;
    const sway = -Math.sin(step * Math.PI) * blend;
    model.position.addScaledVector(across, .032 * sway);
    // The hips do the work. They hang back off the hands, over the loaded
    // shoe, drive up off it and give a little as the other one lands.
    const beat = 2 * Math.PI * (step - .8), hang = blend * (1 - ease(height - w.gripY, -2.05, -1.6));
    pelvis.position.x -= .04 * Math.cos(Math.PI * (step - .3)) * hang;
    pelvis.position.y -= (.025 + .013 * Math.sin(beat)) * hang;
    pelvis.position.z -= (.055 + .02 * Math.cos(beat)) * hang;
    tip(spine, across, .15 * blend - .05 * hang);
    tip(spine, forward, .095 * sway);
    tip(spine, axis.set(0, 1, 0), -.10 * sway);
    tip(neck, across, -.32 * blend + .04 * hang);
    // Once climbing the hands take their rungs higher, to hang off them. From
    // the floor the first grips have to be within reach.
    const above = 5.1 + .35 * THREE.MathUtils.smoothstep(step, .5, 2.5);
    // The opposite hand leads the stepping foot. Transfer each grip
    // from its last bar to the same edge used by the pull-up. The trunk
    // rolls first, or it would carry the planted shoes off their rungs.
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const reach = (step + above - (1 - i)) / 2, low = Math.floor(reach);
      rungGrab[i] = low + THREE.MathUtils.smoothstep(reach - low, .45, 1);
      const grab = rungGrab[i] - low;
      const top = lipReach(height - w.gripY, i);
      const arc = rungArc[i] = 4 * grab * (1 - grab) * (1 - top);
      // The reaching shoulder rides up and its hip rolls with it, while
      // the eyes find the next rung just before the hand leaves.
      clavicle(i, .30 * arc * blend, .06 * arc * blend);
      tip(pelvis, forward, side * .05 * arc * blend);
      tip(spine, forward, -side * .05 * arc * blend);
      const look = ease(reach - low, .18, .42) * (1 - ease(reach - low, .60, .80)) * blend * (1 - top);
      if (head && look) {
        tip(head, across, -.16 * look);
        tip(head, axis.set(0, 1, 0), side * .20 * look);
      }
    }
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, foot = feet[i];
      const stride = (step + 1.2 - i) / 2, first = Math.floor(stride);
      const lift = ease(stride - first, .5, 1), swing = 4 * lift * (1 - lift);
      const rung = 2 * (first + lift) + i;
      const sole = p.y + pitch * rung + p.rungHeight / 2;
      // Coming on, the shoes take the rungs one after the other.
      const on = ease(w.actionTime, i ? .02 : .10, i ? .20 : .32);
      goal.set(x, sole + ankleHeight[i] + .035 * swing, z)
        .addScaledVector(across, side * .145)
        .addScaledVector(forward, -.12 - .14 * swing);
      foot.ankle.getWorldPosition(foot.target).lerp(goal, on);
      // The shoe in the air gathers onto the other one's rung for the top-out.
      const other = (step + 1.2 - (1 - i)) / 2;
      perch[i].set(x, goal.y, z).addScaledVector(across, side * .145).addScaledVector(forward, -.12);
      if (lift) perch[i].y = p.y + pitch * (2 * Math.floor(other) + 1 - i) + p.rungHeight / 2 + ankleHeight[i];
      placeFoot(i, yaw + side * .15, on);
      worldQ.setFromAxisAngle(axis.set(0, 1, 0), yaw).multiply(neutralShoes[i]);
      foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ), on);
      tip(foot.ankle, across, .25 * swing * on);
      foot.toe.quaternion.slerp(foot.restToe, on);
    }
    perchLip.set(w.attachX + w.nx * CLIMB_GRIP_INSET, w.gripY, w.attachZ + w.nz * CLIMB_GRIP_INSET);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const top = lipReach(height - w.gripY, i);
      const arc = rungArc[i];
      // One hand finds its rung before the other leaves the run.
      const on = ease(w.actionTime, i ? .06 : 0, i ? .23 : .17);
      const gather = 4 * on * (1 - on);
      const bar = Math.min(p.rungs, 2 * rungGrab[i] + 1 - i);
      palm.set(x, p.y + pitch * bar + p.rungHeight / 2, z)
        .addScaledVector(across, side * (.255 + .205 * gather))
        .addScaledVector(forward, -RUNG_SETBACK - .135 * arc * (2 - arc) - .1 * gather);
      palm.y += .035 * gather;
      climbWrist(gripPoint, i, w.attachX + w.nx * CLIMB_GRIP_INSET,
        w.gripY, w.attachZ + w.nz * CLIMB_GRIP_INSET, w.nx, w.nz);
      const liftOver = 4 * top * (1 - top);
      palm.lerp(gripPoint, top).addScaledVector(forward, -.17 * liftOver);
      // Pass the next rung with the fingers above its front edge,
      // then lower the hand onto it and close the grip.
      palm.y += .185 * arc + .14 * liftOver;
      solveArm(i, palm, on, .12, -1.9, on, -1.3+on);
      // Open the recovering hand between rungs and on the way to the lip.
      const hook = on * (1 - .55 * arc) * (1 - top);
      orientPalm(w, i, hook, 'rung', yaw, p.rungHeight, ease(arc + liftOver + 4 * (1 - on), 0, .06));
      if (top) orientPalm(w, i, top * on, 'ledge', yaw - side*.28);
      // Onto the lip the forearm is still below the hand. Stop the fold.
      if (top) limitWrist(i, THREE.MathUtils.lerp(2.3, 1.13, ease(top, 0, .2)));
    }
  }
  // Load a hand and the opposite toe, then push the pelvis up over that
  // toe. The shoulders turn toward the new grip before the hips follow.
  function wallBody(stroke, weight) {
    const load = Math.sin(Math.PI * (stroke - .13));
    const reach = Math.cos(Math.PI * (stroke - .18));
    const drive = Math.sin(Math.PI * 2 * (stroke - .18));
    const low = 1 - ease(stroke, -1.6, .3);
    model.position.addScaledVector(across, -.082 * load * weight)
      .addScaledVector(forward, (-.07 - .12 * low + .03 * drive) * weight);
    // He hangs low off his arms until the last pull brings him up to the rim.
    model.position.y -= .06 * low * weight;
    tip(pelvis, forward, -.09 * reach * weight);
    tip(pelvis, axis.set(0,1,0), .18 * reach * weight);
    tip(pelvis, across, (.12 + .04 * drive) * weight);
    tip(spine, across, (.20 - .055 * drive) * weight);
    tip(spine, forward, .21 * reach * weight);
    tip(spine, axis.set(0,1,0), -.40 * reach * weight);
    tip(neck, across, -.62 * weight);
    tip(neck, axis.set(0,1,0), .43 * reach * weight);
  }

  // How the climb left each knee and elbow facing, for the pull that follows.
  const kneeFrom = new Float64Array(2).fill(NaN), elbowFrom = new Float64Array(2).fill(NaN);
  const carried = (from, own, settle) => Number.isNaN(from) ? own : THREE.MathUtils.lerp(from, own, settle);
  function wallStep(w, i, stroke, weight, settle, from) {
    const foot = feet[i], side = i ? -1 : 1;
    // Let the opposite hand take weight before the toe arrives. Roll
    // the toe off the wall, draw the heel back and open the knee.
    const phase = stroke - .19;
    const index = 2 * Math.floor((phase - (1-i)) / 2) + (1-i);
    const swing = THREE.MathUtils.smoothstep(phase - index, .92, 2);
    const arc = 4 * swing * (1 - swing);
    // Fit the toe to the panel joint using the length and toe spring
    // of each rig's shoe.
    const setback = foot.ankle.userData.sole ? .212 : .219;
    const y = w.gripY + WALL_STEP * (index - 2 + 2*swing) - (foot.ankle.userData.sole ? .044 : .058);
    targetFoot.set(w.attachX, y, w.attachZ)
      .addScaledVector(across, side * (.175 + .038 * arc) + wallOffset(w, index + .19 + 2*swing))
      .addScaledVector(forward, -setback - .275 * arc);
    if (from) foot.target.copy(from); else foot.ankle.getWorldPosition(foot.target);
    foot.target.lerp(targetFoot, weight);
    softReach(foot);
    const knee = side * (.83 - .44 * arc);
    if (settle === undefined) kneeFrom[i] = knee;
    placeFoot(i, w.yaw + (settle === undefined ? knee : carried(kneeFrom[i], knee, settle)), weight);
    worldQ.setFromAxisAngle(axis.set(0,1,0), w.yaw + side * .24).multiply(neutralShoes[i]);
    worldQ.premultiply(localQ.setFromAxisAngle(across, -.58 + .98 * arc));
    foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ), weight);
    foot.toe.quaternion.slerp(foot.restToe, weight);
  }

  function explorerGrip(out,h,i) {
    if (h.part.roof) {
      climbWrist(out,i,h.x+h.nx*CLIMB_GRIP_INSET,h.y,h.z+h.nz*CLIMB_GRIP_INSET,h.nx,h.nz);
      if (hasKnuckles) out.y-=HOLD_SINK;
      return out;
    }
    const offset=(i ? -1 : 1)*Math.min(.225,h.span/2-.075);
    return out.set(h.x+offset*h.nz-.068*h.nx,h.y+palms[i].thickness-(hasKnuckles ? HOLD_SINK : 0),h.z-offset*h.nx-.068*h.nz);
  }

  function explorerStep(out,h,i) {
    const shoe=i ? h.right : h.left;
    const side=i ? -1 : 1;
    if (h.bare) return out.set(h.x+.155*side*h.nz-.46*h.nx,h.y-1.67,h.z-.155*side*h.nx-.46*h.nz);
    const along=h.side ? h.z-side*h.nx*.19 : h.x+side*h.nz*.19;
    if (!shoe) {
      // The heel hangs below the toes. Use the same shoe pitch and
      // toe-to-ankle distance as the unbroken high wall.
      const setback=feet[i].ankle.userData.sole ? .212 : .219;
      const y=h.y-1.345-side*.045;
      return out.set(h.side ? h.wall.x+h.wall.w/2+setback : along,y,
        h.side ? along : h.wall.z+h.wall.d/2+setback);
    }
    // On close routes a previous handhold can also carry a shoe.
    const mid=h.side ? shoe.z : shoe.x, room=(h.side ? shoe.d : shoe.w)*.5-.055;
    const contact=THREE.MathUtils.clamp(along,mid-room,mid+room);
    return out.set(h.side ? shoe.x+shoe.w/2+.138 : contact,
      shoe.y+shoe.h+ankleHeight[i]+.004,h.side ? contact : shoe.z+shoe.d/2+.138);
  }

  function explorerFoot(w,i,swing,hanging,brace,plant,rest=0,settle,from) {
    const foot=feet[i], side=i ? -1 : 1;
    if (from) foot.target.copy(from); else foot.ankle.getWorldPosition(foot.target);
    foot.target.lerp(targetFoot,plant);
    // A shoe braced on the bare wall needs nearly the whole leg.
    softReach(foot,1,.045-.039*brace);
    const knee=side*(.70-.40*hanging)+.8*rest*(1-swing);
    if(settle===undefined) kneeFrom[i]=knee;
    placeFoot(i,w.yaw+(settle===undefined ? knee : carried(kneeFrom[i],knee,settle)),plant);
    worldQ.setFromAxisAngle(axis.set(0,1,0),w.yaw+side*(.15+.09*brace)).multiply(neutralShoes[i]);
    worldQ.premultiply(localQ.setFromAxisAngle(across,.26*swing+.37*hanging-.58*brace*(1-swing)));
    foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ),plant);
    foot.toe.quaternion.slerp(foot.restToe,plant);
  }

  function explorerBody(weight) {
    tip(pelvis,across,.085*weight);
    tip(spine,across,.15*weight);
    tip(neck,across,-.48*weight);
  }
  const receiving = new THREE.Vector3();
  function explorer(w,holds) {
    const a=holds[w.holdId], b=holds[w.nextHold] ?? a;
    const preview=holds[w.aimHold];
    const reaching=preview && longMove(a,preview);
    const t=w.transfer, leap=w.longReach, bend=a.side!==b.side;
    const weight=ease(w.actionTime,0,.24);
    const lead=w.leadHand;
    const direction=(b.x-a.x)*-a.nz+(b.z-a.z)*a.nx;
    const shift=lead*Math.sin(t*Math.PI*2), extend=Math.sin(t*Math.PI);
    const look=THREE.MathUtils.clamp(w.reachX+direction*extend*1.6,-1,1);
    const up=THREE.MathUtils.clamp(w.reachY+(b.y-a.y)*extend*2,-1,1);
    forward.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    across.set(forward.z,0,-forward.x);
    // Coming on to the wall, the shoes stay put while the knees load, then
    // push him up into the holds.
    for (let i=0;i<2;i++) feet[i].ankle.getWorldPosition(footStart[i]);
    pelvis.position.y -= .09*ease(w.actionTime,0,.09)*(1-ease(w.actionTime,.09,.24));
    // Move the hips over the loaded foot. The free shoulder rotates into
    // the wall and the head leads the reach even without a valid target.
    model.position.addScaledVector(across,.033*shift-.045*w.reachX);
    const push=leap ? 0 : extend*extend;
    model.position.addScaledVector(forward,(bend ? .19 : a.bare || b.bare ? .10 : .082)*push);
    tip(pelvis,forward,.10*shift);
    explorerBody(weight);
    const breath = .016 * weight * Math.sin(w.actionTime * 2.9) * (1 - extend);
    tip(spine,across,breath);
    tip(neck,across,-breath);
    tip(spine,forward,-.13*shift-.10*w.reachX);
    // A sideways reach throws the whole trunk over toward the new hold, and
    // the head stays level on top of it.
    const sideways=THREE.MathUtils.clamp(direction/.6,-1,1)*extend;
    tip(pelvis,forward,-.15*sideways);
    tip(spine,forward,-.25*sideways);
    tip(neck,forward,.22*sideways);
    tip(spine,axis.set(0,1,0),.22*shift-.12*look);
    tip(neck,axis.set(0,1,0),-.5*look);
    tip(neck,across,-.28*up);
    // Rest on one side of the body, never square to the wall like a frog.
    // Each hold picks the other side, so the hips swap over on the move.
    // The roof grips stay square for the pull that follows.
    const side0=a.part.roof ? 0 : w.holdId&1 ? 1 : -1;
    const side1=b.part.roof ? 0 : (w.nextHold<0 ? w.holdId : w.nextHold)&1 ? 1 : -1;
    const rest=THREE.MathUtils.lerp(side0,side1,ease(t,0,1))*weight;
    model.position.addScaledVector(across,.06*rest);
    // Between moves he hangs low off that side's arm, nearly straight, with
    // the other arm bent. The next move pulls him up out of it.
    const hung = 1 - extend*extend;
    pelvis.position.x += .03*rest*hung;
    // Feeling for the next hold he draws himself back up.
    const low = (.2-.1*Math.min(1,Math.abs(w.reachHand)))*Math.abs(rest);
    pelvis.position.y -= low*hung;
    tip(pelvis,forward,.10*rest);
    tip(spine,forward,-.12*rest);
    // Only as low as both grips stay in reach. Both arms share that one drop, or
    // together they lift him past where he started.
    let left = low*hung;
    for (let i=0;i<2;i++) {
      explorerGrip(palm,a,i).lerp(explorerGrip(receiving,b,i),ease(t,0,1));
      upperArms[i].getWorldPosition(hips);
      const over=hips.distanceTo(palm)-armReach[i]+.028, soft=.03;
      if (over>-soft) {
        const up=Math.min(over<soft ? (over+soft)**2/(4*soft) : over,left);
        pelvis.position.y+=up;
        left-=up;
      }
    }
    for (let i=0;i<2;i++) {
      const side=i ? -1 : 1, first=side===-lead;
      const step=leap ? ease(t,.16,.93) : first ? ease(t,.04,.57) : ease(t,.32,.98);
      const swing=4*step*(1-step);
      const hanging=THREE.MathUtils.lerp(Number(a.bare),Number(b.bare),step);
      const brace=THREE.MathUtils.lerp(Number(!a.bare && !(i ? a.right : a.left)),
        Number(!b.bare && !(i ? b.right : b.left)),step);
      explorerStep(targetFoot,a,i).lerp(explorerStep(receiving,b,i),step)
        .addScaledVector(forward,-swing*(bend ? .46 : leap ? .18 : .20))
        .addScaledVector(across,side*(swing*.045+.04*hanging));
      if (a.bare && b.bare) {
        targetFoot.copy(model.position).addScaledVector(across,side*.20);
        targetFoot.y+=.14;
      }
      // The knee bends to carry the shoe clear instead of dragging it up.
      targetFoot.y+=swing*(leap ? .38 : .17)+hanging*(.05*side+.035*Math.sin(3*w.actionTime+2*i))
        -.08*brace*Math.max(0,-side*rest)*hung;
      targetFoot.addScaledVector(forward,hanging*(.068*Math.sin(3.6*w.actionTime+2*i)-.055));
      const plant=ease(w.actionTime,i ? .16 : .12,i ? .42 : .36);
      explorerFoot(w,i,swing,hanging,brace,plant,rest,undefined,footStart[i]);

      // Across a short gap, plant the leading palm before lifting the
      // other one. On a leap, catch with one arm, then gather the other.
      const hand=bend ? (first ? ease(t,.22,.49) : ease(t,.51,.78)) :
        leap ? (first ? ease(t,.18,.65) : ease(t,.34,.91)) :
        first ? ease(t,.02,.49) : ease(t,.51,.97);
      const arc=4*hand*(1-hand);
      const aim=Math.max(0,-side*w.reachHand)*(1-ease(t,0,.2));
      explorerGrip(palm,a,i);
      explorerGrip(receiving,b,i);
      // Change grips twice on an outside corner. First gather the
      // trailing hand near the edge, then spread again on the new face.
      if (bend) {
        const tuck=.205*(first ? 1-ease(t,.78,1) : ease(t,0,.22));
        const h=first ? b : a;
        const grip=first ? receiving : palm;
        grip.x-=side*tuck*h.nz;
        grip.z+=side*tuck*h.nx;
        const lift=tuck*(.205-tuck)*2.5;
        grip.y+=lift;
        grip.x-=lift*h.nx;
        grip.z-=lift*h.nz;
      }
      palm.lerp(receiving,hand)
        .addScaledVector(forward,-arc*(bend ? .42 : .145)-.09*aim)
        .addScaledVector(across,-.22*w.reachX*aim);
      palm.y+=arc*(leap ? .23 : .10)+.18*w.reachY*aim;
      // Show the full arm extension toward a distant ledge before the
      // jump. The two-bone solve limits the wrist to this rig's reach.
      if (aim && reaching) palm.lerp(explorerGrip(receiving,preview,i),aim);
      const blend=ease(w.actionTime,i ? .02 : .05,i ? .25 : .31);

      // That shoulder sags from its hand; the other draws up to its own.
      clavicle(i, (.24*Math.max(arc,aim) - .2*side*rest*hung)*blend, .06*arc*blend);
      // Draw both elbows back as the wrist crosses the centreline.
      // Fade the change on either side of the corner to avoid a pole flip.
      const tuckArm = bend ? ease(t,.1,.23) * (1 - ease(t,.77,.90)) : 0;
      elbowFrom[i] = -.90-.26*tuckArm;
      // Come up on full stretch gradually, or the elbow snaps straight and
      // back again as the hanging body shifts.
      upperArms[i].getWorldPosition(hips);
      const span = hips.distanceTo(palm), from = armReach[i] - .015;
      if (span > from) palm.lerp(hips, (1 - aim) * (1 - (from + .012 * (1 - Math.exp((from - span) / .012))) / span));
      // Coming up to the first hold, the wrist swings out ahead of the
      // shoulder; a straight line there folds the elbow shut and open again.
      palm.addScaledVector(forward,.7*(1-blend)).addScaledVector(across,side*.35*(1-blend));
      solveArm(i,palm,blend,0,-1.05,undefined,elbowFrom[i]);
      // The planted hand keeps its own face as the torso turns.
      const yaw=bend ? w.gripYaw+(b.side ? 1 : -1)*Math.PI/2*hand : w.yaw;
      // Let the unloaded hand follow the forearm. Turn in and curl
      // over the new lip only as it comes within reach.
      const release = Math.max(arc,aim);
      const grip = blend * (1 - ease(release,0,.97));
      orientPalm(w,i,grip,'hold',yaw-side*.27);
    }
  }

  function highWall(w) {
    forward.set(w.nx,0,w.nz);
    across.set(w.nz,0,-w.nx);
    const stroke = wallStroke(w.groundY + w.y, w.gripY);
    const blend = ease(w.actionTime, 0, .24);
    for (let i=0; i<2; i++) feet[i].ankle.getWorldPosition(footStart[i]);
    // A dip and a push off both shoes before the first pull.
    pelvis.position.y -= .09*ease(w.actionTime,0,.08)*(1-ease(w.actionTime,.08,.22));
    wallBody(stroke, blend);
    const traverse = Math.abs(wallOffset(w,stroke+1) - wallOffset(w,stroke-1));
    // Make room for the inside elbow as it moves across to the next seam.
    model.position.addScaledVector(forward, -.079 * traverse * blend);
    for (let i=0; i<2; i++) {
      wallStep(w, i, stroke, ease(w.actionTime, i ? .12 : .08, i ? .42 : .33), undefined, footStart[i]);
      // Release the trailing grip earlier when the hips cross the seam.
      const lag = hasKnuckles ? .025 : .19 - .165 * ease(traverse,0,.65);
      const phase = stroke - lag * (1 - ease(stroke,-1.5,0));
      const index = 2 * Math.floor((phase-i)/2) + i;
      const last = index === -1;
      const grab = THREE.MathUtils.smoothstep(phase-index, last ? .64 : .89, last ? 1.43 : 2);
      const arc = 4 * grab * (1 - grab);
      const grip = index === 0 ? 1 : index >= -2 ? grab : 0;
      const side = i ? -1 : 1;
      clavicle(i, .16 * arc * blend, .06 * arc * blend);
      const look = ease(phase - index, .55, .85) * (1 - ease(phase - index, 1.05, 1.35)) * blend;
      if (head && look && !last) {
        tip(head, across, -.14 * look);
        tip(head, axis.set(0, 1, 0), side * .14 * look);
      }
      const y = w.gripY + WALL_STEP * (index + (last ? 1 : 2) * grab);
      // Lift past the rim outside the wall before turning the palm
      // down. The second hand arrives while the first takes the weight.
      const top = ease(stroke, i ? .17 : -.08, i ? .49 : .25);
      const over = ease(grip, .32, .98);
      const wrist = THREE.MathUtils.lerp(hasKnuckles ? -.061 : -.074, palms[i].thickness, over) + .064 * (over-top);
      const setback = THREE.MathUtils.lerp(hasKnuckles ? .125 : .087, .045, top) + .082 * (over-top);
      palm.set(w.attachX, y + wrist + .085 * arc, w.attachZ)
        .addScaledVector(across, side * (.29 + .135 * arc) + (i ? .05 : .06) * grip
          + wallOffset(w, index - .05 + 2*grab))
        .addScaledVector(forward, -setback - .08 * arc);
      const reach = ease(w.actionTime, i ? .05 : 0, i ? .34 : .24);
      elbowFrom[i] = -1.85*top;
      // The first reach swings the wrist out ahead of the shoulder.
      palm.addScaledVector(forward,.5*(1-reach)).addScaledVector(across,(i ? -.25 : .25)*(1-reach));
      solveArm(i, palm, reach, 0, -1.14 + .54 * top, reach, elbowFrom[i]);
      // Open during recovery, curl over a seam under load and flatten
      // the palm only once the fingers clear the top edge.
      const hook = ease(reach,.42,1) * (1 - arc) * (1 - over);
      if (hook) orientPalm(w, i, hook, 'seam');
      if (top) orientPalm(w, i, top * reach);
    }
  }

  function ascend(w, p) {
    forward.set(w.nx, 0, w.nz);
    across.set(w.nz, 0, -w.nx);
    const edgeX = w.nx ? p.x - w.nx * p.w / 2 : w.wallShift ? w.attachX + w.wallShift : w.x;
    const edgeZ = w.nz ? (w.nz < 0 ? p.front : p.back) : w.wallShift ? w.attachZ + w.wallShift : w.z;
    const u = Math.min(1, w.actionTime / WALL_ASCENT);
    const drive = ease(u, 0, .32) * (1 - ease(u, .48, 1));
    tip(pelvis, forward, .085 * Math.sin(2 * Math.PI * u));
    tip(spine, across, .19 * drive);
    tip(neck, across, -.39 * drive);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, foot = feet[i];
      const step = ease(u, 0, i ? .5 : .335);
      foot.target.copy(model.position).add(entryFeet[i]);
      const inset = (foot.target.x-edgeX)*w.nx + (foot.target.z-edgeZ)*w.nz;
      foot.target.addScaledVector(forward, -Math.max(0, inset+.242));
      const plant = wallFoot(w, i, edgeX, edgeZ, u, step);
      // Swing the toe around the face before rolling the sole into it.
      foot.target.addScaledVector(forward, -.17 * step * (1 - step));
      // Knees drive up at the face, open only enough to clear it.
      placeFoot(i, w.yaw + side * (.24 + .63 * plant), step);
      worldQ.setFromAxisAngle(axis.set(0,1,0), w.yaw).multiply(neutralShoes[i]);
      foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ), step);
      soleOnWall(i, plant);
      tip(foot.ankle, across, .53 * (step - plant));
      foot.toe.quaternion.slerp(foot.restToe, step);

      // Reach up outside the plane first, then roll the palm over the lip.
      const reach = ease(u, i ? .23 : .03, i ? .86 : .68);
      const grip = ease(u, i ? .74 : .72, 1);
      const swing = THREE.MathUtils.smoothstep(u, 0, i ? .76 : .69);
      const top = p.frontY + palms[i].thickness;
      const y = THREE.MathUtils.lerp(w.groundY + w.y + 1.63, top + .065, reach) - .065 * grip;
      palm.set(edgeX, y, edgeZ).addScaledVector(across, i ? -.32 + .08 * grip : .35)
        .addScaledVector(forward, -.045 - .071 * (1 - grip))
        .lerp(goal.copy(model.position).add(entryHands[i]), 1 - swing);
      // During the turn from a leap the trailing fingers can still be
      // pointing at the wall. Leave a hand length until the palm is upright.
      const distance = (edgeX-palm.x)*w.nx + (edgeZ-palm.z)*w.nz;
      palm.addScaledVector(forward, -Math.max(0, .19*(1-swing)-distance));
      const arc = swing * (1 - swing);
      palm.addScaledVector(across, side * .35 * arc).addScaledVector(forward, -.17 * arc);
      brace(i, w.yaw, w.nx, w.nz, palm, 1, grip, swing);
      orientPalm(w, i, grip);
    }
  }
  // Under a dead weight the elbow sits back from the face, so the
  // forearm meets the hand on the lip without folding the wrist.
  function hangArm(i, target, dead, elbowY, guide, ahead, slack) {
    across.multiplyScalar(1 - .62 * dead);
    solveArm(i, target, 1, 0, THREE.MathUtils.lerp(elbowY, -.45, dead), guide,
      THREE.MathUtils.lerp(ahead, -2.2, dead), THREE.MathUtils.lerp(slack, .012, dead));
    across.set(forward.z, 0, -forward.x);
  }
  // Blending a backswing to a bent elbow in joint space can send the
  // wrist around the long way. Move it to the lip in world space while
  // the rest of the body finishes its turn underneath.
  function catchHands(w, start) {
    const t = climbPhase(w) / CLIMB_PLANT;
    const stair = w.vaultStyle === STAIR_MANTLE;
    forward.set(w.vaultEndX - w.vaultHandX, 0, w.vaultEndZ - w.vaultHandZ).normalize();
    across.set(forward.z, 0, -forward.x);
    const plant = THREE.MathUtils.smoothstep(t, 0, 1);
    fresh = !(w.vaultTime >= catchClock && w.vaultTime - catchClock < .1);
    // Faster near the plant, to arrive on the guide the climb carries on with.
    catchStep = fresh ? 0 : (w.vaultTime - catchClock) * (16 + 40 * t * t);
    catchTurn = fresh ? 0 : Math.atan2(Math.sin(w.yaw - catchYaw), Math.cos(w.yaw - catchYaw));
    catchClock = w.vaultTime; catchYaw = w.yaw;
    // The hands start where the body was when the catch began. Off a gap,
    // carry them with it or they trail behind the head.
    if (fresh) catchFrom.set(model.position.x, 0, model.position.z);
    const gapCatch = w.vaultGapCatch > .5;
    for (let i = 0; i < 2; i++) {
      climbWrist(gripPoint, i, w.vaultHandX, w.vaultTop, w.vaultHandZ, forward.x, forward.z, stair);
      // Off a gap or into a hang one hand arrives before the other. A running
      // catch is over too soon for more than the arc it already has.
      const running = stair || !gapCatch && (w.movingClimb || w.vaultOnto !== CLIMB_ONTO || w.vaultExitSpeed > .5);
      const lead = running ? plant : THREE.MathUtils.smoothstep(t, i ? .24 : 0, i ? 1 : .92);
      // Off a wall run the hands come up past the chest, not round behind
      // the head: the right hand first, the left just after it.
      const wallRun = w.wallId >= 0 && !stair;
      const own = wallRun ? THREE.MathUtils.smoothstep(t, i ? 0 : .22, i ? .8 : 1) : lead;
      // Swing wide of the shoulder with room for the fingertips to
      // clear the rail. A hand already over the lip can settle directly.
      const sweep = 4 * own * (1 - own);
      // Off a gap the hands are out from the flight: take them straight in.
      const arc = gapCatch ? 0 : sweep * ease(start[i].distanceTo(gripPoint), .12, .68);
      if (wallRun) {
        upperArms[i].getWorldPosition(goal).addScaledVector(forward, .34).addScaledVector(across, i ? -.05 : .05);
        goal.y -= .26;
        palm.copy(start[i]).multiplyScalar((1 - own) ** 2)
          .addScaledVector(goal, 2 * own * (1 - own)).addScaledVector(gripPoint, own * own);
      } else {
        palm.copy(start[i]);
        if (gapCatch) {
          palm.x += model.position.x - catchFrom.x;
          palm.z += model.position.z - catchFrom.z;
        }
        palm.lerp(gripPoint, own);
        palm.y += stair ? .24 * arc + .04 * sweep : (running ? .18 : .13) * arc + (gapCatch ? 0 : (running ? .04 : .03) * sweep);
        if (stair) palm.addScaledVector(forward, -.24 * (1 - plant));
        else palm.addScaledVector(across, (i ? -1 : 1) * (running ? .21 : .06) * arc);
      }
      // Finish on the same elbow guide as the loaded climb.
      const dead = w.movingClimb || w.wallRise || w.vaultOnto !== CLIMB_ONTO ? 0 : ease(climbPhase(w), .115, .19);
      // Into a hang the elbows stay under the hands on the way up, and only
      // take the climb's line as the weight comes on.
      const tuck = running || wallRun || gapCatch ? 0 : ease(plant, .05, .4) * (1 - ease(plant, .55, 1));
      across.multiplyScalar(THREE.MathUtils.lerp(.08 + .92 * plant, .32, tuck) * (1 - .62 * dead * plant));
      // Start from the elbow on screen and swing it out as the hand travels.
      catching = true;
      solveArm(i, palm, 1, 0, THREE.MathUtils.lerp(-1.35 + THREE.MathUtils.lerp(.75, .90, dead) * plant, -1.6, tuck),
        THREE.MathUtils.smoothstep(t, 0, .7),
        THREE.MathUtils.lerp(-.48 - THREE.MathUtils.lerp(.52, 1.72, dead) * plant, -.45, tuck), .035 - .023 * dead * plant);
      catching = false;
      across.set(forward.z,0,-forward.x);
      hands[i].quaternion.copy(relaxedHands[i]);
      orientPalm(w,i,wallRun ? ease(plant,.62,1) : ease(plant,.18,.96));
    }
  }

  // A running climb's take-off: the shoe it keeps on the floor and where.
  const stepAt = new THREE.Vector3();
  // Shoes on the face of the wall, which the floor solve has to leave there.
  const onFace = new Uint8Array(2);
  let stepFoot = 0, stepHeld = 0, stepSeen = NaN, stepX = 0, stepZ = 0;
  // The shoe on the floor and furthest forward, as the climb begins.
  function latchStep(w, t) {
    if (!(t >= stepSeen) || Math.abs(w.vaultHandX - stepX) + Math.abs(w.vaultHandZ - stepZ) > .05) {
      const high0 = footStart[0].y - w.vaultStartY - ankleHeight[0];
      const high1 = footStart[1].y - w.vaultStartY - ankleHeight[1];
      const ahead = (footStart[1].x - footStart[0].x) * forward.x + (footStart[1].z - footStart[0].z) * forward.z;
      stepFoot = Math.abs(high1 - high0) > .12 ? Number(high1 < high0) : Number(ahead > 0);
      stepAt.copy(footStart[stepFoot]);
      stepHeld = 1 - ease(stepFoot ? high1 : high0, .08, .2);
      stepX = w.vaultHandX; stepZ = w.vaultHandZ;
    }
    stepSeen = t;
  }
  // Turn a shoe to the ground it is on: pitch is positive with the heel up.
  function pitchShoe(w, i, pitch, weight) {
    worldQ.setFromAxisAngle(axis.set(0, 1, 0), w.yaw).multiply(neutralShoes[i])
      .premultiply(localQ.setFromAxisAngle(across, pitch));
    const foot = feet[i];
    foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ), weight);
  }

  // Both clavicles raise toward the ears under a hanging load. Negative
  // protraction draws the shoulders back.
  function clavicle(i, elevate, protract) {
    const side = i ? -1 : 1;
    if (elevate) tip(collars[i], forward, side * elevate);
    if (protract) tip(collars[i], vertical, -side * protract);
  }
  // Catching weight drops the hips past their rest, then returns them.
  const bounce = t => t <= 0 || t >= .46 ? 0 : 1.72 * Math.sin(Math.PI * t / .46) * (1 - t / .46);
  // Trade the load between the hands every two and a half seconds.
  const sway = t => t <= 0 ? 0 : THREE.MathUtils.clamp(1.7 * Math.sin((t - .5) * Math.PI / 2.5), -1, 1)
    * ease(t, .5, 1.3);

  function lipGrip(out, w, i, surfaces, hanging, stair) {
    climbWrist(out, i, w.vaultHandX, w.vaultTop, w.vaultHandZ, forward.x, forward.z, stair);
    if (!hanging && w.action !== HANG) return out;
    // Counter the root travel during stance. Move the unloaded hand
    // ahead on the opposite half-cycle and keep both grips on the deck.
    const phase = (w.hangPhase + i*.5) % 1;
    const transfer = THREE.MathUtils.smoothstep(phase,.5,1);
    const shift = (phase-.25-transfer) * w.shimmy * hanging / 1.55;
    // Leave the forearm outside the lip while the fingers bear weight.
    const cuff = palms[i].fingers.length ? .035 * hanging : 0;
    out.addScaledVector(across, shift).addScaledVector(forward, -cuff);
    out.y += 4*transfer*(1-transfer)*.068*Math.abs(w.shimmy)*hanging;
    const deck = faceAt(surfaces,w.face);
    if (deck) {
      // Constrain the pad of the hand while letting the wrist hang out.
      const inset = .051, reach = .096 + cuff;
      out.addScaledVector(forward,reach);
      out.x = THREE.MathUtils.clamp(out.x,deck.x-deck.w/2+inset,deck.x+deck.w/2-inset);
      out.z = THREE.MathUtils.clamp(out.z,deck.back+inset,deck.front-inset);
      out.addScaledVector(forward,-reach);
    }
    return out;
  }
  // A leap leaves one hand on the departure lip until the push. The free
  // wrist sweeps clear of the face before closing over the next lip.
  function leapGrips(w, surfaces, flight, aim) {
    for (let i = 0; i < 2; i++) {
      const first = (i ? -1 : 1) === aim;
      const unload = ease(w.actionTime, first ? .045 : .12, first ? .235 : .315);
      const land = ease(flight, first ? .47 - .1 * Math.abs(w.jumpSide) : .64, first ? .96 : 1);
      plants[i] = 1 - unload + land;
      holds[i] = 1 - unload;
      if (land > 0) {
        const nx = w.jumpSide ? w.nx : -w.nx, nz = w.jumpSide ? w.nz : -w.nz;
        const depth = GRIP_DISTANCE + CLIMB_GRIP_INSET - .115 - (palms[i].fingers.length ? .035 : 0);
        const spread = i ? -.24 : .35;
        grips[i].set(w.gripX + nx*depth + nz*spread, faceAt(surfaces,w.jumpFace).frontY + palms[i].thickness,
          w.gripZ + nz*depth - nx*spread);
      }
    }
  }
  // Lower the hips only as far as both loaded arms can follow. A hand
  // still flying to a lip carries no weight yet.
  function sagLimit(want) {
    let sag = want;
    for (let i = 0; i < 2; i++) {
      if (!holds[i]) continue;
      upperArms[i].getWorldPosition(hips);
      const flat = Math.hypot(grips[i].x - hips.x, grips[i].z - hips.z);
      const reach = armReach[i] * .972;
      const room = Math.sqrt(Math.max(0, reach * reach - flat * flat)) - (grips[i].y - hips.y);
      sag = Math.min(sag, THREE.MathUtils.lerp(want, Math.max(0, room), holds[i]));
    }
    return sag;
  }

  // Hold a shoe out from the face under the lip at handX, handZ. fx, fz
  // point into that face.
  function clearFace(target, fx, fz, handX, handZ, top, weight, room = .26) {
    const out = (handX - target.x) * fx + (handZ - target.z) * fz - CLIMB_GRIP_INSET;
    if (out >= room) return;
    const push = (room - out) * (1 - ease(target.y - top, -.06, .14)) * weight;
    target.x -= fx * push;
    target.z -= fz * push;
  }

  function climb(w, t, surfaces) {
    const jumping = w.action === LEDGE_JUMP;
    const windup = jumping ? ease(w.actionTime, 0, LEDGE_LOAD) : 0;
    const flight = jumping ? THREE.MathUtils.clamp((w.actionTime - LEDGE_LOAD) / w.gripFlight, 0, 1) : 0;
    const stretch = Math.sin(Math.PI * flight);
    const aim = w.jumpSide ? -w.jumpSide : 1;
    const tuck = windup * (1 - ease(flight, .02, .36));
    if (jumping) forward.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    else if (w.action === HANG) forward.set(w.nx,0,w.nz).normalize();
    else forward.set(w.vaultEndX - w.vaultHandX, 0, w.vaultEndZ - w.vaultHandZ).normalize();
    across.set(forward.z, 0, -forward.x);
    const running = w.movingClimb && w.vaultExitSpeed > 2;
    takeoffRun(w);
    const stair = w.vaultStyle === STAIR_MANTLE;
    const pulling = w.vaultStyle === WALL_PULL;
    const onto = w.vaultOnto === CLIMB_ONTO;
    rungs = onto && !pulling && w.vaultEntryVerticalSpeed === 1
      && Math.abs(w.vaultHandX - perchLip.x) + Math.abs(w.vaultTop - perchLip.y) + Math.abs(w.vaultHandZ - perchLip.z) < .005;
    // A deck climb has three beats: pull with the chest rising, press tall
    // over the palms, then fold over the lead knee and open as the hips rise.
    // Treads and wall kicks start too close to the lip to stand that tall.
    const deck = onto && !stair && !w.vaultFromWall && !pulling;
    const lean = deck ? ease(t, .27, .55) * (1 - ease(t, .58, running ? .88 : .80))
      : ease(t, 0.20, 0.49) * (1 - ease(t, 0.61, running ? .91 : .84));
    const tilt = deck ? .66 : 1;
    const press = deck ? ease(t, .33, .42) * (1 - ease(t, .46, .57)) : 0;
    const drive = deck ? ease(t, .20, .27) * (1 - ease(t, .34, .43)) : 0;

    // The panel wall and Explorer end on the same pull-up clock, but
    // their last two footholds have different locations and orientations.
    let summit;
    // The right shoe stands on its hold until .44.
    if (pulling && surfaces.explorer && t < .44) {
      for (const h of surfaces.explorer.holds) {
        if (h.part.roof && Math.abs(h.x+h.nx*CLIMB_GRIP_INSET-w.vaultHandX) < .001 &&
            Math.abs(h.z+h.nz*CLIMB_GRIP_INSET-w.vaultHandZ) < .001) {
          summit = h;
          break;
        }
      }
    }
    const transfer = summit ? 1 - ease(t,.10,.30) : 0;
    const wall = w.wallRise > 0;
    const hanging = ease(w.hangBlend, 0, 1);
    const brace = wall ? (1 - ease(t, .21, .35)) * (1 - hanging) : 0;
    // During an airborne catch the hips continue down to the grip. Carry
    // the free shoes with that drop until each leg starts its own step.
    const entryFeet = w.vaultStartY + w.vaultEntryHeight;
    const initialShoeY = w.vaultGapCatch ? Math.min(entryFeet, w.groundY + w.y) : entryFeet;
    const impact = onto ? 0 : ease(t, 0.86, 0.935) * (1 - ease(t, 0.935, 1));
    // The arms take the weight at the plant and the hips swing in below
    // them. A pull starts from there. Running climbs never stop to hang.
    // A new catch or a new lip starts from its own state, so replays match.
    if (t < .17 || Math.abs(w.vaultHandX - hungX) + Math.abs(w.vaultHandZ - hungZ) > .05) hung = 0;
    hungX = w.vaultHandX; hungZ = w.vaultHandZ;
    hung = Math.max(hung, hanging);
    const direct = onto && !w.movingClimb && !wall && !w.vaultFromWall && !pulling;
    const load1 = ease(t, .115, .19) * (1 - ease(t, .215, .42));
    const dead = load1 * Math.max(hung, Number(direct));
    if (w.action === HANG) {
      const calm = 1 - Math.min(1, Math.abs(w.shimmy) * 1.6);
      // The legs swing out of the catch first, then fold up under him.
      hangFold = ease(w.actionTime, .14, .52);
      hangBounce = bounce(w.actionTime);
      hangLag = bounce(w.actionTime - .11);
      hangShift = sway(w.actionTime) * calm;
      hangTrail = sway(w.actionTime - .16) * calm;
      hangDrag = sway(w.actionTime - .4) * calm;
      hangBreath = Math.sin(w.actionTime * 1.75) * ease(w.actionTime, .35, 1);
    } else if (!jumping && !hung) {
      hangFold = hangBounce = hangLag = hangShift = hangTrail = hangDrag = hangBreath = 0;
    }
    const carry = w.action === HANG ? 1 : jumping ? 1 - ease(w.actionTime, 0, .17) : load1;
    const folded = hangFold * carry;
    const bump = hangBounce * carry, shiftWeight = hangShift * carry, breath = hangBreath * carry;
    for (let i = 0; i < feet.length; i++) feet[i].ankle.getWorldPosition(footStart[i]).y += w.groundY;
    // A run does not stop dead under a climb. The last shoe on the floor keeps
    // pushing, and on a face the other one steps up it.
    const kick = stair || pulling || wall || w.vaultFromWall || w.vaultEntryHeight >= .2 ? 0 : ran;
    if (kick) latchStep(w, t);
    const hit = onto ? kick * ease(t, .03, .13) * (1 - ease(t, .17, .33)) : 0;
    const quick = w.vaultFromWall ? ease(w.vaultStartY + 1.58 - w.vaultTop, 0, .52) : 0;
    const load = quick * ease(t, .025, .21) * (1-ease(t,.29,.425));
    // An approach near the jump apex already puts the shoulders high
    // above the timber. Fold into the plant to keep both wrists in reach.
    const crossing = w.movingClimb && !onto;
    // How far the drop off the far side has gone.
    const fall = onto ? 0 : THREE.MathUtils.clamp((t - (crossing ? .70 : .60)) / (crossing ? .24 : .32), 0, 1);
    const catchLoad = crossing ? ease(w.vaultEntryHeight,.32,.7)
      * ease(t,.02,.18) * (1-ease(t,.32,.48)) : 0;
    const settle = onto ? 0.045 * ease(t, 0.58, 0.70) * (1 - ease(t, 0.76, 0.89)) : 0;
    // A standing catch sinks first and drives off both legs.
    const standing = onto && !stair && !pulling && !wall && !w.vaultFromWall && !w.movingClimb && !(w.vaultExitSpeed > .5)
      && w.vaultEntryHeight < .2 && !(w.wallId >= 0);
    const dip = standing ? ease(t, 0, .05) * (1 - ease(t, .055, .13)) : 0;
    const planted = standing ? 1 - ease(t, .085, .15) : 0;
    // A pull from a hang hauls in late and then goes.
    const haul = hung && !pulling && !jumping && !wall ? ease(t, .192, .25) * (1 - ease(t, .25, .34)) : 0;
    model.position.y += w.groundY + w.y - 0.17 * impact - settle - .042*load - .105*catchLoad
      - .07 * dip - .05 * haul - .06 * hit;
    if (hit) {
      // The face takes the speed: the hips give and the chest folds to it.
      tip(pelvis, across, .07 * hit);
      tip(spine, across, .15 * hit);
      tip(neck, across, -.13 * hit);
    }
    if (dip) {
      tip(pelvis, across, .08 * dip);
      tip(spine, across, .14 * dip);
      tip(neck, across, -.1 * dip);
    }
    // Off a gap the face takes the speed and the chest folds over the lip, so
    // the palms reach the deck they press on. Only a catch with the hips near
    // the lip does: a lower one drops into a hang.
    const slam = w.vaultGapCatch > .5 && !wall ? ease(t, .05, .24) * (1 - ease(t, .29, .47))
      * THREE.MathUtils.smoothstep(w.groundY + w.y - w.vaultTop, -1.0, -.75) : 0;
    if (slam) {
      tip(pelvis, across, .34 * slam);
      tip(spine, across, .46 * slam);
      tip(neck, across, -.62 * slam);
      model.position.y -= .05 * slam;
    }
    // Coming off the far side he looks down at where he will land.
    if (w.movingClimb && !onto) tip(neck, across, .25 * ease(t, .56, .68) * (1 - ease(t, .80, .92)));
    // Keep the shoulders in reach until the lead shoe can accept the load.
    // Off a wall pull the press is shallower and longer, so the head and
    // chest do not whip down and stop.
    const push = pulling ? ease(t, .27, .50) * (1 - ease(t, .50, .70))
      : ease(t, 0.29, 0.455) * (1 - ease(t, 0.48, 0.65));
    tip(pelvis, forward, 0.13 * push);
    tip(spine, forward, 0.21 * push);
    tip(pelvis, across, (0.64 * lean + (pulling ? .12 : .23) * push) * tilt + 0.21 * impact + .21*load + .24*catchLoad);
    tip(spine, across, (0.66 * lean + (pulling ? .20 : .39) * push) * tilt + 0.18 * impact + .49*load + .23*catchLoad);
    tip(neck, across, -(pulling ? .74 : .61) * lean * tilt - 0.17 * impact - .38*load - .20*catchLoad);
    // The shoulders roll over the hands and the hips sink under them
    // for a moment, so the elbows can straighten without losing the lip.
    if (press) {
      model.position.y -= .035 * press; model.position.addScaledVector(forward, -.025 * press);
      for (let i = 0; i < 2; i++) clavicle(i, -.10 * press, .12 * press);
    }
    const stride = onto && !stair ? Math.max(ran, .35 * Number(w.vaultExitSpeed > .5)) : 0;
    if (stride) {
      const ahead = stride * ease(t, .645, .78) * (1 - ease(t, .89, 1));
      tip(spine, across, .24 * ahead);
      tip(neck, across, -.15 * ahead);
    }
    // Off a ladder the hips go over the shoe that stays on the top rung.
    if (rungs) {
      const over = ease(t, .11, .20) * (1 - ease(t, .27, .44));
      pelvis.position.x -= .05 * over;
      pelvis.position.y -= .07 * over;
    }
    // On the deck he folds right over the lead knee and squats onto that shoe
    // before he stands, once the left arm is out of the knee's way.
    if (deck) {
      const deep = .89 * ease(t, .50, .585) * (1 - ease(t, .58, .70));
      tip(pelvis, across, .08 * deep);
      tip(spine, across, .20 * deep);
      tip(neck, across, -.20 * deep);
      model.position.y -= .072 * ease(t, .43, .54) * (1 - ease(t, .61, .86));
    }
    if (summit) explorerBody(transfer);
    else if (pulling) wallBody(.5, 1 - ease(t,.10,.31));
    if (jumping) {
      // Look into the jump while the hands are still planted. Compress
      // the outside leg, then unwind as the leading arm reaches across.
      const look = ease(w.actionTime, 0, .13) * (1 - ease(flight, .36, .9));
      const twist = aim * look * (w.jumpSide ? 1 : 1.35);
      model.position.y -= .075 * tuck;
      // Across to a lip beside this one the whole trunk goes with the reach.
      const over = Math.abs(w.jumpSide) * stretch;
      tip(pelvis, forward, aim * (.15*tuck - .10*stretch - .06*over));
      tip(spine, forward, aim * (-.12*tuck + .21*stretch - .41*over));
      tip(neck, forward, aim * .2*over);
      tip(spine, axis.set(0,1,0), .31 * twist);
      tip(neck, axis.set(0,1,0), .68 * twist);
      tip(neck, across, -.14 * look);
    }
    // The lead hand reaches, then the hips swing across after it.
    const moving = Math.min(1, Math.abs(w.shimmy)) * hanging;
    const follow = -moving * Math.sin((w.hangPhase - .36) * Math.PI * 2);
    // The hips swing toward whichever hand is reaching.
    const reachSwing = moving * Math.sin((w.hangPhase - .5) * Math.PI * 2);
    if (hanging) {
      // Move weight to the loaded arm before the opposite hand reaches.
      const weight = hanging * Math.abs(w.shimmy) * Math.sin(w.hangPhase * Math.PI * 2);
      tip(pelvis, forward, .065 * weight - .07 * follow);
      tip(spine, forward, -.11 * weight + .05 * follow);
      tip(neck, axis.set(0, 1, 0), -.42 * w.shimmy * hanging);
    }
    if (dead) {
      // Hips stay back while the ribs hang in toward the face, eyes on the lip.
      tip(pelvis, across, -.04 * dead);
      tip(spine, across, (.03 + .21 * folded + .11 * bump - .014 * breath) * dead);
      tip(neck, across, (-.30 - .15 * folded - .09 * bump + .012 * breath) * dead);
      if (head) tip(head, across, -.15 * dead);
      // Drop the hip under the straight leg and let the ribs answer it.
      tip(pelvis, forward, -.085 * dead);
      tip(spine, forward, .075 * dead);
      tip(pelvis, forward, -.055 * shiftWeight * dead);
      tip(spine, forward, .045 * shiftWeight * dead);
      tip(spine, axis.set(0, 1, 0), .06 * shiftWeight * dead);
      // Centre the hips under the hands, then sway toward the loaded one.
      model.position.addScaledVector(across, (.055 + .027 * shiftWeight + .022 * follow + .03 * reachSwing) * dead)
        .addScaledVector(forward, (.048 * bump - .105 + .045 * moving) * dead);
      // Folded up, the seat hangs further out. Letting go blends the pelvis.
      pelvis.position.z -= .065 * folded * dead;
    }
    if (jumping) leapGrips(w, surfaces, flight, aim);
    else for (let i = 0; i < 2; i++) {
      lipGrip(grips[i], w, i, surfaces, hanging, stair);
      plants[i] = holds[i] = 1;
    }
    let drop = 0;
    if (dead) {
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1;
        const load = Math.max(0, side * shiftWeight);
        const reach = 4 * THREE.MathUtils.smoothstep((w.hangPhase + i*.5) % 1, .5, 1);
        const swinging = reach * (1 - reach / 4) * moving;
        clavicle(i, (.36 + .09 * load - .05 * Math.max(0, -side * shiftWeight)
          + .024 * breath + .06 * bump + .09 * swinging) * dead, (.09 + .07 * swinging) * dead);
      }
      // Spread hands need the chest higher, so settle less while travelling.
      drop = sagLimit((.30 + .085 * bump + .006 * breath - .13 * moving) * dead);
      model.position.y -= drop;
    }
    // The shoe surfaces also include overhead masonry. Only a floor
    // beneath the hanging runner can shorten the dangling legs.
    const floor = dead ? groundAt(w.x,w.z,surfaces,false,0,w.groundY+w.y) : 0;
    for (let i = 0; i < feet.length; i++) {
      const lead = i === 0, foot = feet[i];
      if (pulling) for (let k = 0; k < 4; k++) clipLegs[i][k].copy(legBones[i][k].quaternion);
      const lift = ease(t, lead ? 0.17 : 0.34, lead ? 0.49 : 0.64);
      const swing = ease(t, lead ? 0.355 : 0.52, lead ? 0.545 : 0.735);
      // Unload the trailing shoe into its first running swing before
      // the lead shoe lands. The hands still use the fixed lip targets.
      const blend = ease(t, 0, 0.16) * (1 - ease(t, running ? (lead ? .84 : .76) : .91, 1));
      const along = (w.x - w.vaultHandX) * forward.x + (w.z - w.vaultHandZ) * forward.z;
      // Off a wall pull the trailing shoe stays by the face, not behind him.
      const gather = THREE.MathUtils.lerp(-w.vaultCrossDistance - CLIMB_GRIP_INSET,
        lead ? -0.57 : pulling ? -0.38 : -0.51, ease(t, 0, 0.24));
      const foothold = w.climbDepth * (lead ? 0.33 : 0.65) - CLIMB_GRIP_INSET;
      let step, shoeY;
      if (onto) {
        // Keep the lead shoe fixed until the trailing shoe has landed farther
        // onto the deck. Only then swing the lead foot through for the exit.
        // Off a wall pull the lead shoe lands sooner, to take the weight
        // while the trailing one comes through.
        const nextStep = ease(t, pulling && !running ? .7 : .74, pulling && !running ? .87 : .94);
        // Match the short finishing stride on thin walls and inset roofs.
        const compact = w.climbDepth < .64;
        const plant = lead || compact ? foothold : 0.57 - CLIMB_GRIP_INSET;
        step = THREE.MathUtils.lerp(gather, plant, swing);
        if (lead) step += (compact ? w.climbDepth*.42 : .64) * nextStep;
        const shoeLift = lead ? 0.13 * (1 - ease(t, 0.435, 0.50)) + 0.12 * Math.sin(Math.PI * nextStep)
          : 0.17 * (1 - ease(t, 0.64, 0.74));
        shoeY = THREE.MathUtils.lerp(initialShoeY, w.vaultTop + (lead ? plantedShoeOffset : 0) + shoeLift, lift);
        if (ran) {
          const gatherKnee = ran * ease(t,0,.15) * (1-ease(t,.22,.41));
          shoeY += (lead ? .27 : .12) * gatherKnee;
          if (!lead) step -= .22 * gatherKnee;
        }
        // The run out still follows the stick.
        if (running && lead && !compact) step += .22 * nextStep;
      } else {
        const departure = ease(t, lead ? 0.665 : 0.60, lead ? 0.81 : 0.76);
        step = THREE.MathUtils.lerp(THREE.MathUtils.lerp(gather, foothold, swing), along + (lead ? -0.05 : 0.29), departure);
        const clearance = lead ? 0.13 * (1 - ease(t, 0.435, 0.50)) + 0.14 * ease(t, 0.665, 0.765) + plantedShoeOffset : 0.17;
        const height = THREE.MathUtils.lerp(w.vaultStartY + w.vaultEntryHeight, w.vaultTop + clearance, lift);
        const landing = w.vaultEndY + w.y + (lead ? 0.10 * (1 - ease(t, 0.89, 0.975)) : 0);
        // The legs reach for the far floor early, the trailing one first.
        shoeY = THREE.MathUtils.lerp(height, landing, ease(t, lead ? 0.71 : 0.64, lead ? 0.875 : 0.835));
        // In the air the front knee rises first, then that leg reaches down
        // for the floor. Off a run the other one trails: a slow drop is still
        // too close to the wall for that.
        if (lead) step -= crossing ? .20 * ease(fall, .34, .66) * (1 - ease(fall, .80, 1.1)) : 0;
        else shoeY += (crossing ? .30 : .12) * ease(fall, .02, .28) * (1 - ease(fall, .38, .84));
        if (crossing) {
          // Carry the knee drive into the pull instead of extending both
          // legs back toward the floor at the instant of hand contact.
          const tuck = ease(t,0,.16) * (1 - ease(t,.22,.43));
          shoeY += (lead ? .32 : .14) * tuck;
          if (!lead) step -= .22 * tuck;
        }
      }
      // Off a wall pull the trailing foot steps up beside the other: the
      // heel leaves and the knee bends, the toe passes forward clear of the
      // deck, then it sets down where he will stand.
      const stepping = pulling && !running && !lead;
      const raise = stepping ? THREE.MathUtils.clamp((t - .78) / .2, 0, 1) : 0;
      const home = stepping ? ease(t, .81, .975) : 0;
      foot.target.set(w.vaultHandX, shoeY + ankleHeight[i], w.vaultHandZ)
        .addScaledVector(forward, step).addScaledVector(across, stair ? (lead ? .125 : -.125) : (lead ? .18 : -.16))
        .lerp(footStart[i], stepping ? Math.max(home, 1 - ease(t, 0, .16)) : 1 - blend);
      foot.target.y += .12 * Math.sin(Math.PI * raise ** .8);
      // Off a wall run the knees come up as the hands reach, one first,
      // instead of the legs hanging straight under the catch.
      if (w.wallId >= 0 && !stair) {
        const gathered = ease(t, 0, lead ? .1 : .14) * (1 - ease(t, lead ? .15 : .19, .34));
        foot.target.y += (lead ? .26 : .2) * gathered * gathered;
      }
      if (pulling && lead) foot.target.y += .52 * (1 - ease(t,.21,.38));
      const plant = brace ? wallFoot(w, i, w.vaultHandX - forward.x * CLIMB_GRIP_INSET,
        w.vaultHandZ - forward.z * CLIMB_GRIP_INSET, 1, brace) : 0;
      foot.hip.getWorldPosition(hips);
      const legLength = foot.thigh + foot.shin;
      let lateralReach = Math.hypot(foot.target.x - hips.x, foot.target.z - hips.z);
      const support = onto ? ease(t, lead ? 0.49 : 0.65, lead ? 0.55 : 0.74)
        : lead ? ease(t, 0.49, 0.55) * (1 - ease(t, 0.665, 0.72)) : 0;
      const free = ease(t, 0.08, 0.20) * (1 - ease(t, 0.87, 0.95)) * (1 - support);
      // Follow the rising hips with a hanging foot. Leave room for a human
      // knee bend as the shoe passes beneath the body during the transfer.
      // The legs let go of the hang first, ahead of the rising hips.
      // The legs leave the floor one after the other.
      const legDead = ease(t, lead ? .09 : .12, lead ? .185 : .21) * (1 - ease(t, .215, .42))
        * Math.max(hung, Number(direct));
      const dangle = Math.max(hanging, legDead * (1 - ease(t, .2, .36)));
      if (dangle) {
        // Aim relative to the hips. An offset from the old floor gets
        // clamped away when the legs are hanging over a gap.
        const phase = (w.hangPhase + (lead ? .5 : 0)) % 1;
        const swing = THREE.MathUtils.smoothstep(phase, .48, 1);
        const stepUp = 4 * swing * (1 - swing) * moving;
        // One knee rides high with its toe on the face, the other trails long.
        const hang = legLength * ((lead ? .72 : .94) - (lead ? .21 : .2) * folded - (.09 + (lead ? .05 : .11) * folded) * stepUp - (lead ? .035 : .015) * (bump - hangLag * carry));
        // The legs are a pendulum under the hips: they drag behind the travel
        // and follow each swing late, the trailing one later.
        const pendulum = w.shimmy * hanging * .08
          + .085 * moving * Math.sin((w.hangPhase - .5 - (lead ? .12 : .24)) * Math.PI * 2);
        // A catch sets them swinging, and they die down.
        const since = w.action === HANG ? Math.max(0, w.actionTime - (lead ? .03 : .13)) : 0;
        const caught = Math.sin(since * 7.5) * Math.exp(-since / .38);
        const lateral = (lead ? .14 : -.085) + pendulum + (lead ? .055 * hangTrail : .075 * hangDrag) * carry
          + (lead ? .07 : .1) * caught;
        // Close over a floor the long leg keeps reaching for it.
        const low = lead ? Infinity : Math.max(hips.y - .94 * legLength, floor + ankleHeight[i] + .3 + .14 * stepUp);
        targetFoot.set(w.x, Math.min(hips.y - hang, low), w.z).addScaledVector(across, lateral)
          .addScaledVector(forward, (lead ? .17 + .1 * folded : .15 - .04 * folded) - .08 * stepUp + .03 * hangLag * carry);
        if (jumping) {
          const first = (lead ? 1 : -1) === aim;
          // Off a side leap both legs trail the hips, the far one longer and
          // later, while the leading knee comes up.
          const side = Math.abs(w.jumpSide);
          const late = first ? stretch : Math.sin(Math.PI * Math.pow(flight, 1.5));
          const lift = first ? .16 * stretch : .13 * tuck - .07 * side * late;
          targetFoot.y += lift;
          targetFoot.addScaledVector(across, aim * (first ? stretch * (.035 - .15 * side) : -late * (.085 + .17 * side)))
            .addScaledVector(forward, .055*tuck - (first ? .12 : .27)*(first ? stretch : late));
        }
        targetFoot.y = Math.max(targetFoot.y, floor + ankleHeight[i] + (lead ? .14 : .035));
        foot.target.lerp(targetFoot, dangle);
        // A released leg is no longer reaching for the departure deck.
        lateralReach = Math.hypot(foot.target.x - hips.x, foot.target.z - hips.z);
      }
      // The pull starts with the lead knee, while the other shoe steps onto
      // the face and pushes the hips up past it.
      if (hung && !pulling && !jumping && !wall && t > .19 && t < .44) {
        if (lead) foot.target.y += .17 * ease(t, .192, .232) * (1 - ease(t, .27, .36));
        else {
          targetFoot.set(w.vaultHandX, w.vaultTop - 1.27, w.vaultHandZ)
            .addScaledVector(forward, -CLIMB_GRIP_INSET - .24).addScaledVector(across, -.13);
          foot.target.lerp(targetFoot, ease(t, .192, .25) * (1 - ease(t, .32, .44)));
        }
        lateralReach = Math.hypot(foot.target.x - hips.x, foot.target.z - hips.z);
      }
      if (dead) {
        // Keep a rising toe outside the face until the ankle clears the lip.
        // A jump back leaves that face behind as it turns: measured against
        // it then, the far wall would push both legs out flat.
        const back = jumping && !w.jumpSide;
        clearFace(foot.target, forward.x, forward.z, w.vaultHandX, w.vaultHandZ, w.vaultTop,
          back ? dead * (1 - ease(flight, 0, .18)) : dead, jumping ? .26 : .232);
        // The far face is met as the hang there will measure it.
        const arrive = back ? ease(flight, .55, .9) : 0;
        if (arrive) {
          const reach = GRIP_DISTANCE + CLIMB_GRIP_INSET;
          clearFace(foot.target, -w.nx, -w.nz, w.gripX - w.nx * reach, w.gripZ - w.nz * reach,
            faceAt(surfaces, w.jumpFace).frontY, dead * arrive);
        }
      }
      let pin = 0, strike = 0, brush = 0, heel = 0, tucked = 0;
      if (kick) {
        // Open below the lip there is no face to take, and the push lasts longer.
        const rise = w.vaultTop - w.vaultStartY, side = lead ? 1 : -1;
        const edgeX = w.vaultHandX - forward.x * CLIMB_GRIP_INSET;
        const edgeZ = w.vaultHandZ - forward.z * CLIMB_GRIP_INSET;
        if (i === stepFoot) {
          pin = kick * stepHeld * ease(t, -.02, .11) * (1 - ease(t, onto ? .08 : .13, onto ? .22 : .23));
          heel = THREE.MathUtils.smoothstep(t, 0, .17);
          targetFoot.set(stepAt.x, w.vaultStartY + ankleHeight[i] + .09 * heel, stepAt.z)
            .addScaledVector(forward, .03 * heel);
          foot.target.lerp(targetFoot, pin);
          if (!onto) tucked = kick * .12 * ease(t, .27, .38) * (1 - ease(t, .42, .52));
          else {
            // then follows up, close enough to the face to brush it.
            brush = kick * ease(t, .16, .32) * (1 - ease(t, .34, .50));
            const off = (edgeX - foot.target.x) * forward.x + (edgeZ - foot.target.z) * forward.z;
            foot.target.addScaledVector(forward, Math.max(0, off - .23) * brush);
          }
        } else if (onto) {
          strike = kick * ease(t, .01, .20) * (1 - ease(t, .30, .44));
          targetFoot.set(edgeX, w.vaultStartY + THREE.MathUtils.clamp(rise * .46, .48, .82), edgeZ)
            .addScaledVector(forward, foot.ankle.userData.sole ? -.17 : -.185).addScaledVector(across, side * .13);
          foot.target.lerp(targetFoot, strike);
        } else tucked = kick * .18 * ease(t, .03, .15) * (1 - ease(t, .24, .38));
      }
      // The lead shoe leaves the top rung first. The other stays and pushes.
      const perched = rungs ? 1 - ease(t, lead ? .11 : .27, lead ? .28 : .44) : 0;
      // Its heel comes up as it pushes, over a toe still on the rung.
      const push = rungs && !lead ? ease(t, .15, .28) : 0;
      onFace[i] = Number(strike > 0 || brush > 0 || perched > 0);
      if (perched) {
        foot.target.lerp(perch[i], perched);
        foot.target.y += perched * .09 * push + (lead ? .8 * perched * (1 - perched) : 0);
      }
      const kicked = Math.max(pin, strike, perched);
      const minDrop = legLength * 0.37;
      const maxDrop = Math.sqrt(Math.max(minDrop ** 2, (legLength * 0.93) ** 2 - lateralReach ** 2));
      // The shoe leaving its press has no hard stop at the end of the leg.
      if (hung && !lead && t > .19) {
        const soft = .09, over = hips.y - foot.target.y - (maxDrop - soft);
        if (over > 0) foot.target.y += (over - soft * (1 - Math.exp(-over / soft))) * ease(t, .19, .24) * (1 - ease(t, .55, .65));
      }
      const fitted = THREE.MathUtils.clamp(foot.target.y, hips.y - maxDrop, hips.y - minDrop);
      foot.target.y = THREE.MathUtils.lerp(foot.target.y, fitted, free * (1 - kicked)) + tucked;
      const kneeTurn = (lead ? 0.44 : -0.32) * ease(t, 0.12, 0.27) * (1 - ease(t, 0.41, 0.57));
      const knee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(kneeTurn, lead ? .6 : -.2, dangle), lead ? .2 : -.87, brace);
      // Turn the knees and elbows on from where the climb left them.
      const settle = ease(t, .10, .24);
      const facing = THREE.MathUtils.lerp(THREE.MathUtils.lerp(knee * (1 - .75 * stretch), lead ? .2 : -.2, strike),
        lead ? .15 : -.15, perched);
      // On a wall catch the legs are already carried: ease them off full reach
      // from the first tick.
      // Through the dip the shoes stay on the floor.
      const solve = Math.max(blend, planted, kicked);
      // As the hips pass over it the pushing leg opens, but never snaps straight.
      if (strike) easeReach(foot, .95 * legLength, .05, kick * ease(t, .2, .28));
      // A shoe on a bare face needs a smaller give, or it leaves the face.
      softReach(foot, w.wallId >= 0 && !stair ? 1 - ease(t, .7, 1) : solve, .045 - .025 * strike);
      placeFoot(i, w.yaw + (pulling ? carried(kneeFrom[i], facing, settle) : facing), solve);
      worldQ.setFromAxisAngle(axis.set(0, 1, 0), w.yaw).multiply(neutralShoes[i]);
      foot.ankle.getWorldQuaternion(shoeQ[i]).slerp(worldQ, blend);
      const swingFoot = lead
        ? ease(t, 0.10, 0.26) * (1 - ease(t, 0.395, 0.495)) + ease(t, 0.715, 0.80) * (1 - ease(t, 0.83, 0.95))
        : ease(t, 0.14, 0.32) * (1 - ease(t, onto ? 0.60 : 0.78, onto ? 0.72 : 0.92));
      orientShoe(foot, shoeQ[i], 0.04, swingFoot * (1 - brace) * (1 - kicked));
      if (perched) pitchShoe(w, i, .6 * push, perched);
      // The shoe keeps its roll a little after it leaves the floor.
      if (kick && i === stepFoot)
        pitchShoe(w, i, .5 * heel, kick * stepHeld * ease(t, -.02, .11) * (1 - THREE.MathUtils.smoothstep(t, .08, .30)));
      if (strike) pitchShoe(w, i, -1.0, strike);
      if (dangle) tip(foot.ankle, across, (lead ? -.22 : -.12) * dangle);
      if (raise) tip(foot.ankle, across, .5 * Math.sin(Math.PI * raise ** .6) * (1 - home));
      if (brace) {
        soleOnWall(i, plant);
        if (lead) tip(foot.ankle, across, .53 * brace);
      }
      foot.toe.quaternion.slerp(foot.restToe, blend);
      // The right foot finishes the push as the left knee rises onto
      // the deck. Retain the actual final contacts across the handoff.
      if (pulling && t < .44) {
        const support = 1 - ease(t, lead ? .10 : .27, lead ? .25 : .44);
        const settle = ease(t, .10, .24);
        // Solve that contact from the same legs the climb solved it from, or
        // their twist jumps on the first tick. Then blend into the pull.
        for (let k = 0; k < 4; k++) {
          pullLegs[i][k].copy(legBones[i][k].quaternion);
          legBones[i][k].quaternion.copy(clipLegs[i][k]);
        }
        if (summit) {
          explorerStep(targetFoot,summit,i);
          // The hips leave this shoe behind. Once moving, come to full stretch
          // gradually, or the knee snaps straight in one tick.
          foot.hip.getWorldPosition(hips);
          const far = targetFoot.distanceTo(hips) / (foot.thigh + foot.shin);
          if (far > .9) targetFoot.lerp(hips, settle * (1 - (.9 + .08 * (1 - Math.exp((.9 - far) / .08))) / far));
          explorerFoot(w,i,0,0,Number(!(i ? summit.right : summit.left)),1,0,settle);
        } else wallStep(w, i, .5, 1, settle);
        for (let k = 0; k < 4; k++) legBones[i][k].quaternion.slerp(pullLegs[i][k], 1 - support);
      }
    }
    // Moving on, the arms keep countering the legs right into the first stride
    // and the chest stays ahead. Only a stop lets them hang.
    const falling = onto || stair ? 0 : ease(fall, .02, .36) * (1 - ease(fall, .74, 1.04));
    for (let i = 0; i < hands.length; i++) {
      const left = i === 0, side = left ? 1 : -1;
      // From a stand one hand reaches the lip before the other, elbows staying
      // under them. A catch on the move is over too soon for that.
      const brisk = w.movingClimb || !onto || w.vaultExitSpeed > .5;
      const offset = brisk ? 0 : .045;
      const approach = wall || pulling ? 1 : stair ? Math.min(t / CLIMB_PLANT, 1)
        : THREE.MathUtils.clamp((t - (left ? 0 : offset)) / (CLIMB_PLANT - (brisk ? 0 : left ? offset * .8 : offset)), 0, 1);
      // Elbows tuck under only while the hand is on its way up: at either end
      // the arm points along that guide and the elbow would have no side.
      const tuck = wall || pulling || stair ? 0 : ease(approach, .05, .55) * (1 - ease(approach, .55, 1))
        * (brisk ? 0 : 1);
      const reach = approach * approach * (3 - 2 * approach);
      // Off a deck or wall pull the left palm holds a little longer. Elsewhere
      // the knee needs its room sooner.
      const held = deck && !brisk ? .04 : 0;
      const release = left ? ease(t, .33 + held, .495 + held) : stair ? ease(t, .415, .66) : ease(t, .445 - .071*quick, .745);
      // Each arm settles to the stand in its own time, the free one first.
      const influence = reach * (1 - ease(t, crossing ? .87 : running ? (left ? .62 : .815) : (left ? .70 : .82), left ? .93 : 1));
      const grip = reach * (1 - release);
      // Keep the wrist on the beam during support, then sweep it outside the
      // rising knee. The elbow follows the same hand target through release.
      if (deck) {
        // Freed arms counter the legs: the lead side swings out and back as
        // its knee comes through, the other reaches forward and then drops.
        const through = ease(t, .54, .74);
        upperArms[i].getWorldPosition(palm)
          .addScaledVector(across, side * (left ? .34 - .18 * through : .2))
          .addScaledVector(forward, left ? .10 - .40 * through + .20 * (1 - stride) * ease(t, .72, .90)
            : .24 + .015 * stride * through - .22 * (1 - stride) * ease(t, .68, .90));
        palm.y -= left ? .24 + (.30 - .08 * stride) * through : .30 + (.22 - .18 * stride) * ease(t, .64, .86);
      } else if (pulling) {
        // Counter the legs off a wall pull too: one arm drives back past the
        // hip while the other reaches ahead, never both spread to the sides.
        const through = ease(t, .52, .74);
        upperArms[i].getWorldPosition(palm)
          .addScaledVector(across, side * (left ? .32 - .16 * through : .15))
          .addScaledVector(forward, left ? .12 - .40 * through + .16 * (1 - stride) * ease(t, .72, .92)
            : .34 - .28 * (1 - stride) * ease(t, .64, .86));
        palm.y -= left ? .16 + .28 * through : .14 + (.38 - .20 * stride) * ease(t, .62, .86);
      } else {
        // One arm drives back past the hip as the other reaches ahead.
        upperArms[i].getWorldPosition(palm).addScaledVector(across,
          side * (left ? (stair ? .378 : .38 - .2 * ease(t, .56, .74)) : .2))
          .addScaledVector(forward, left ? .22 - .44 * ease(t, .56, .74) + .14 * ease(t, .74, .90)
            : .24 - .24 * ease(t, .66, .86));
        palm.y -= left ? .12 + .18 * ease(t, .44, .60) + .2 * ease(t, .56, .72) : .28 + .2 * ease(t, .62, .84);
        // Dropping off the far side both arms open wide, then come in on landing.
        if (falling) {
          upperArms[i].getWorldPosition(goal).addScaledVector(across, side * .44)
            .addScaledVector(forward, left ? .19 : -.10);
          goal.y -= left ? .09 : .23;
          palm.lerp(goal, falling);
        }
      }
      gripPoint.copy(grips[i]);
      if (jumping) {
        const first = side === aim;
        const plant = plants[i], land = ease(flight, first ? .47 - .1 * Math.abs(w.jumpSide) : .64, first ? .96 : 1);
        upperArms[i].getWorldPosition(palm);
        palm.addScaledVector(across, side * (first ? .4 : .28))
          .addScaledVector(forward, first ? .19 : -.1);
        palm.y += first ? .16 : -.27;
        palm.lerp(gripPoint, plant);
        palm.y += .19 * 4 * land * (1 - land);
        hangArm(i, palm, plant * dead, -.6, 1, -1, .012);
        orientPalm(w, i, plant);
        continue;
      }
      palm.lerp(gripPoint, 1 - release);
      hands[i].getWorldPosition(goal);
      palm.lerp(goal, 1 - influence);
      const liftIn = (4 * approach * (1 - approach)) ** 2, liftOut = 4 * release * (1 - release);
      // Off a run the hands go up in front of him to the lip: no swing out
      // wide and back down over it.
      palm.y += THREE.MathUtils.lerp(crossing ? .34 : stair || brisk ? .28 : .17, .08, kick) * liftIn + 0.115 * liftOut;
      palm.addScaledVector(forward, THREE.MathUtils.lerp(stair || brisk ? -.065 : .03, -.05, kick) * liftIn + (left ? 0.17 : 0) * liftOut)
        .addScaledVector(across, side * (THREE.MathUtils.lerp(stair || brisk ? .105 : .02, .03, kick) * liftIn + (left ? (stair ? .238 : held ? .17 : .238) : .06) * liftOut));
      // Lift the uphill palm before sweeping it sideways past the riser.
      if (stair && side * across.z < 0) {
        palm.y += .18 * liftOut;
        palm.addScaledVector(across,-side * ((left ? .20 : .14) * liftOut + .10 * liftIn))
          .addScaledVector(forward,-.09 * (liftIn+liftOut));
      }
      if (transfer && hasKnuckles) palm.y-=HOLD_SINK*transfer;
      let guide = THREE.MathUtils.lerp(ease(t, 0, THREE.MathUtils.lerp(.135, .17, kick)) * (1-ease(t,.80,1)),1,transfer);
      let ahead = -1+.10*transfer - .7*drive;
      if (pulling) {
        guide = THREE.MathUtils.lerp(1, guide, ease(t, .10, .20));
        ahead = carried(elbowFrom[i], ahead, ease(t, .10, .24));
      }
      // A freed arm eases out toward full length instead of locking there.
      if (release) {
        upperArms[i].getWorldPosition(goal);
        const most = armReach[i] * .96, far = palm.distanceTo(goal), soft = .07;
        if (far > most - soft) palm.lerp(sideways.copy(palm).sub(goal)
          .setLength(most - soft * Math.exp((most - soft - far) / soft)).add(goal), ease(release, 0, .4));
      }
      // A freed arm keeps its elbow by the ribs, not out like a wing.
      if (!stair) across.multiplyScalar(1 - .65 * ease(t, left ? .54 : .6, left ? .7 : .76));
      across.multiplyScalar(1 - .6 * tuck);
      // Off a wall pull the right elbow draws back and in as that hand comes to
      // leave, or the wrist folds hard over the lip.
      if (!left && pulling) {
        const draw = ease(t, .34, .44) * (1 - ease(t, .56, .66));
        ahead -= 1.4 * draw;
        across.multiplyScalar(1 - .6 * draw);
      }
      // Elbows drive down and back through the pull.
      hangArm(i, palm, dead, THREE.MathUtils.lerp(-.60-.45*transfer - .28*drive, -1.6, tuck), guide,
        THREE.MathUtils.lerp(ahead, -.45, tuck), .035*(1-transfer));
      // Give the arm back to the gait before the solve stops, or the
      // forearm's roll returns in one frame as the climb ends.
      const home = ease(t, crossing ? .90 : left ? .80 : .83, left ? .985 : .995);
      if (home) {
        upperArms[i].quaternion.slerp(sampledUpper, home);
        elbows[i].quaternion.slerp(sampledForearm, home);
      }

      // The heel of the right hand unweights just before the final
      // push. Let the fingers trail as the arm swings away.
      // The palm turns down onto the lip as it gets there, not on the way. Off
      // a run the fingers meet it first and the palm settles just after.
      const press = (left ? grip : grip * (1 - ease(t, pulling ? .37 : .45, pulling ? .55 : .57)))
        * THREE.MathUtils.lerp(wall || pulling || stair || brisk ? 1
          : THREE.MathUtils.smoothstep(approach, .14, 1), THREE.MathUtils.smoothstep(t, .09, .27), kick);
      orientPalm(w, i, press, 'ledge', w.yaw - side * .52 * hanging);
      if (transfer) orientPalm(w, i, transfer, 'hold', w.yaw-side*.27);
    }
  }

  // A lazy vault leads with the outside leg. Let the other heel follow
  // behind the knee while the lead foot reaches for the landing.
  function lazyLeg(w, i, t, weight, approach) {
    const foot = feet[i], lead = i === 0;
    const rise = THREE.MathUtils.smoothstep(t, lead ? 0 : .035, lead ? .35 : .36);
    const lift = rise * (1 - THREE.MathUtils.smoothstep(t, lead ? .49 : .60, lead ? .88 : .95));
    const sweep = THREE.MathUtils.smoothstep(t, 0, lead ? .37 : .40)
      * (1 - THREE.MathUtils.smoothstep(t, lead ? .48 : .58, lead ? .88 : .93));
    const out = lead ? .11 + .62 * sweep : -.10 + .44 * sweep;
    const along = lead
      ? -.04 + .57 * ease(t, .15, .55) - .25 * ease(t, .60, .91)
      : -.24 + .33 * ease(t, .23, .55) - .36 * ease(t, .57, .86);
    foot.target.set(w.x, w.groundY + .09, w.z)
      .addScaledVector(across, out).addScaledVector(forward, along).lerp(footStart[i], 1 - weight);
    if (w.vaultJumpTime) foot.target.y += w.vaultEntryHeight * (1 - rise);
    foot.target.y = THREE.MathUtils.lerp(foot.target.y, w.vaultTop + (lead ? .30 : .26), lift);

    // On a late jump, draw the stride back before the knee rises past the bar.
    const close = 1 - ease(approach, .50, .76);
    const gather = THREE.MathUtils.smoothstep(t, -.04, .13) * (1 - ease(t, .12, .26));
    const stride = (foot.target.x - w.x) * forward.x + (foot.target.z - w.z) * forward.z;
    foot.target.addScaledVector(forward, -Math.max(0, stride + .18) * close * gather);

    // Soften the last 8 cm of reach, leaving at least 1 cm for knee flexion.
    foot.hip.getWorldPosition(hips);
    const length = hips.distanceTo(foot.target);
    const excess = length - (foot.thigh + foot.shin - .08);
    if (excess > 0) foot.target.lerp(hips, weight * excess * excess / (length * (excess + .07)));

    const turn = lead ? .55 - .30 * ease(t, .18, .61) : -.15 - .28 * ease(t, .36, .68);
    const kneeLift = lead ? .27 : .12 - .25 * ease(t, .26, .55);
    placeFoot(i, w.yaw + turn * sweep, weight, kneeLift * sweep);
    orientShoe(foot, shoeQ[i], (lead ? .10 : .03) * lift, weight);
  }

  // A kong loads both palms before the hips pass the leading edge.
  // Push away as the knees travel between the arms, then split for landing.
  function kong(w, t) {
    const fold = ease(t, .015, .32)*(1-ease(t, .47, .83));
    const push = ease(t, .02, .25)*(1-ease(t, .385, .61));
    const weight = ease(t, 0, .265)*(1-ease(t, .76, 1));
    // Rising approaches meet the block with the hips already high.
    // Load the shoulders lower so both hands still reach their targets.
    const dive = w.vaultJumpTime ? ease(w.vaultEntryHeight, .02, .32) * push : 0;
    // The legs and the chest give as the feet take the far side.
    const landing = Math.sin(Math.PI*ease(t,.74,1));
    // The hands land on long arms, and the shoulders only then sink onto them.
    const sink = ease(t,.25,.40);
    model.position.y += w.groundY + w.y - .073*dive - .13*fold*sink - .074*landing
      + .055*ease(t,.04,.18)*(1-sink)*(1-dive);
    pelvis.position.y -= .08*landing;
    tip(spine, across, .20*landing);
    tip(neck, across, -.14*landing);
    tip(pelvis, across, .90*fold);
    tip(spine, across, .56*fold + .21*push + .20*dive);
    tip(neck, across, -.72*fold - .12*push);
    tip(spine, across, -.14*ease(t,.58,.76)*(1-ease(t,.82,.98)));
    // Both shoulders ride up under the load before the shove.
    for (let i=0; i<2; i++) clavicle(i, .20*push, .12*push);
    for (let i=0; i<2; i++) {
      const side = i === 0 ? 1 : -1, foot = feet[i];
      // Drive off the toes, gather both knees under the chest, then reach
      // for the floor with one leg ahead of the other.
      const lift = ease(t, .065, .425)*(1-ease(t, i ? .68 : .60, i ? .96 : .91));
      // They hang long behind until the palms have the weight.
      const along = -.25 - .28*ease(t,.02,.195)*(1-ease(t,.24,.435))
        + (i ? .16 : .30)*ease(t,.26,.48) + (i ? .04 : .20)*ease(t,.47,i ? .86 : .76)
        // The trailing heel stays behind the seat, so the knee never closes.
        - (i ? .22*Math.sin(Math.PI*ease(t,.50,.94)) : 0);
      foot.target.set(w.x,w.groundY+.09,w.z).addScaledVector(across, side*.113)
        .addScaledVector(forward,along).lerp(footStart[i],1-weight);
      foot.target.y += (w.vaultTop - w.groundY + .19)*lift + w.vaultEntryHeight*(w.vaultJumpTime ? 1-lift : 0);
      easeReach(foot, foot.thigh + foot.shin - .013, .07, weight);
      kneeThrough(foot, weight);
      orientShoe(foot,shoeQ[i],.14*lift,weight);
      palm.set(w.vaultHandX, w.vaultTop+palms[i].thickness, w.vaultHandZ)
        .addScaledVector(across,side*.32).addScaledVector(forward,-.03);
      if (t < .385) solveArm(i,palm,push,.15,-.6,push);
      else {
        // Shove the block down and back past the hips, elbows soft, and
        // swing through into the stride. The hands never rise overhead.
        pelvis.getWorldPosition(goal).addScaledVector(across,side*.37).addScaledVector(forward,-.14);
        goal.y += .02;
        palm.lerp(goal, ease(t,.385,.63));
        upperArms[i].getWorldPosition(hips);
        palm.sub(hips).clampLength(0, armReach[i]*.964).add(hips);
        balance(i, palm, 1-ease(t,.60,.92), -.6, -1, 1);
      }
      orientPalm(w,i,push * (1-ease(t,.37,.51)));
    }
  }

  // Knees lead the way they travel. A projected facing vector flips with the
  // heel up by the hips, so the guide is square to the leg in that plane.
  function kneeThrough(foot, weight, lateral = across) {
    foot.ankle.getWorldQuaternion(shoeSole);
    foot.hip.getWorldPosition(hips);
    foot.knee.getWorldPosition(sampledPole).sub(hips);
    axis.subVectors(foot.target, hips);
    const a = foot.thigh, b = foot.shin;
    const reach = THREE.MathUtils.clamp(axis.length(), Math.abs(a-b)+.001, a+b-.001);
    const along = (a*a-b*b+reach*reach)/(2*reach);
    axis.normalize();
    sampledPole.addScaledVector(axis, -sampledPole.dot(axis)).normalize();
    pole.crossVectors(axis,lateral).normalize();
    // As the leg line sweeps past the sampled knee, that knee reads as bent
    // the other way. A blend of opposite guides would point out to the side.
    const sampled = (1-Math.min(1, weight*1.5)) * Math.min(1, 1+sampledPole.dot(pole));
    pole.lerp(sampledPole, sampled).normalize();
    elbowGoal.copy(hips).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    aim(foot.hip,foot.knee,elbowGoal);
    aim(foot.knee,foot.ankle,foot.target);
    foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(shoeSole));
  }

  // The knee bends in the direction of travel even with the heel up at
  // hip level. A projected forward vector can flip at that point, so take
  // the perpendicular to the leg in the vertical plane instead.
  function hurdleLeg(w, i, t) {
    const foot = feet[i], lead = i === 0;
    const lift = ease(t,lead ? 0 : .075,lead ? .32 : .40);
    const lower = ease(t,lead ? .58 : .66,lead ? .90 : .96);
    const weight = ease(t,0,.24)*(1-ease(t,.64,.97));
    const swing = lead ? -.13+.70*ease(t,.26,.62) : -.235+.20*ease(t,.23,.64);
    const y = w.groundY + ankleHeight[i] + (w.vaultTop-w.groundY+.21)*lift*(1-lower);
    foot.hip.getWorldPosition(hips);
    const height = Math.min(y+w.vaultEntryHeight*(w.vaultJumpTime ? 1-lift : 0),hips.y-.18);
    foot.target.set(w.x,height,w.z).addScaledVector(across,lead?.16:-.075)
      .addScaledVector(forward,swing).lerp(footStart[i],1-weight);
    easeReach(foot, foot.thigh + foot.shin - .012, .05, weight);
    // On a late press the running foot may still be reaching for a stride
    // beyond the wall. Keep the toe on this side until it is high enough.
    if (t < .34) {
      const gap = (w.vaultHandX-foot.target.x)*forward.x+(w.vaultHandZ-foot.target.z)*forward.z;
      foot.target.addScaledVector(forward,Math.min(0,gap-.54)*(1-ease(t,.19,.34)));
    }
    axis.subVectors(foot.target,hips);
    const a = foot.thigh, b = foot.shin;
    const reach = Math.min(axis.length(),a+b-.001);
    const along = (a*a-b*b+reach*reach)/(2*reach);
    axis.normalize();
    pole.crossVectors(axis,across).normalize();
    goal.copy(hips).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    sampledUpper.copy(foot.hip.quaternion);
    sampledForearm.copy(foot.knee.quaternion);
    aim(foot.hip,foot.knee,goal);
    aim(foot.knee,foot.ankle,foot.target);
    const gait = (1-weight)*(w.vaultCrossDistance<1 && t<.34 ? 0 : 1);
    foot.hip.quaternion.slerp(sampledUpper,gait);
    foot.knee.quaternion.slerp(sampledForearm,gait);
    orientShoe(foot,shoeQ[i],-.40,weight);
  }

  function windowVault(w, t) {
    const load = ease(t,.02,.32)*(1-ease(t,.42,.73));
    const roll = ease(t,.04,.33)*(1-ease(t,.41,.80));
    const reach = ease(t,.01,w.vaultCrossDistance < .85 ? .15 : .29);
    const release = ease(t,.41,.62);
    const brace = reach*(1-ease(t,.60,.81));
    // Past the sill, reach for the floor with the chest over the lead knee
    // and one arm out each way, instead of sitting upright in the air.
    // The arms settle into the stride one after the other.
    const flight = ease(t,.52,.72)*(1-ease(t,.74,.98));
    // They stay out until the run's own swing comes round to them, and move
    // to meet it. Let go sooner, each hand flicks back and forth once more.
    const follow = ease(t,.52,.72)*(1-ease(t,.84,1)), join = ease(t,.68,.94);
    const landing = Math.sin(Math.PI*ease(t,.76,1));
    // An early jump carries the shoulder above the sill. Let the torso
    // settle into the plant while the supporting elbow still has flex.
    model.position.y += w.groundY + w.y - (.041 + (w.vaultJumpTime ? .066 : 0))*load;
    pelvis.position.y -= .07*landing;
    tip(spine, across, .16*landing);
    tip(neck, across, -.11*landing);
    tip(pelvis, forward, .38*roll);
    tip(pelvis, across, .18*load);
    tip(spine, forward, (w.vaultJumpTime ? 1.10 : 1.04)*roll);
    tip(spine, across, .55*load);
    tip(spine, axis.set(0,1,0), .68*load);
    tip(neck, forward, -.77*roll);
    tip(neck, across, -.42*load);
    tip(pelvis, across, .14*flight);
    tip(spine, across, .34*flight);
    tip(spine, axis.set(0,1,0), -.26*flight);
    tip(neck, across, -.36*flight);

    clavicle(1, .10*brace*(1-release), .04*brace*(1-release));
    // The lead foot unfolds past the lip while the other heel stays
    // gathered under the seat. Release each leg back into its run cycle.
    hurdleLeg(w,0,t);
    hurdleLeg(w,1,t);
    // At a diagonal stop one wrist can already be over the lip. Draw
    // that arm back until the fingers lift into the hand plant.
    if (w.vaultCrossDistance < .85 && reach < 1) {
      axis.set(w.vaultEndX-w.vaultStartX,0,w.vaultEndZ-w.vaultStartZ).normalize();
      for (let i=0;i<2;i++) {
        hands[i].getWorldPosition(palm);
        const gap=(w.vaultHandX-palm.x)*axis.x+(w.vaultHandZ-palm.z)*axis.z;
        if (gap<.43) tip(upperArms[i],across,Math.min(.26,2*(.43-gap))*(1-reach));
      }
    }
    palm.set(w.vaultHandX,w.vaultTop+palms[1].thickness,w.vaultHandZ)
      .addScaledVector(across,-.31).addScaledVector(forward,-.115);
    // Push past the outside of the trailing heel before the arm picks
    // up the running swing again.
    goal.set(w.x,w.groundY+w.y+.72,w.z).addScaledVector(across,-.35)
      .addScaledVector(forward,-.16+.37*ease(t,.55,.80));
    palm.lerp(goal,release);
    goal.set(w.x,w.groundY+w.y+1.02-.07*landing,w.z).addScaledVector(across,-.40+.12*join).addScaledVector(forward,-.30+.42*join);
    palm.lerp(goal,follow);
    const lift = 1-ease(t,.50,.66);
    balance(1,palm,Math.max(brace,follow),-.6,-1.85,brace,.035,.15*lift,1);
    orientPalm(w,1,reach*(1-release));
    palm.set(w.x,w.groundY+w.y+1.05-.07*landing,w.z).addScaledVector(across,.29)
      .addScaledVector(forward,.33-.58*ease(t,.10,.66));
    goal.set(w.x,w.groundY+w.y+1.24-.32*join-.07*landing,w.z).addScaledVector(across,.24).addScaledVector(forward,.46-.08*join);
    palm.lerp(goal,follow);
    solveArm(0,palm,Math.max(roll,follow),.12*lift,-.45,roll);
  }

  function pose(w, surfaces, dt) {
    ranStep = dt * 5;
    onFace.fill(0);
    rungs = false;
    if (w.vaultOnto === CLIMB_OVER || w.vaultOnto === CLIMB_ONTO) { climb(w, climbPhase(w), surfaces); return; }
    const phase = w.vaultTime / VAULT_END;
    // An airborne leg is already gathered. Meet the existing plant on time
    // without replaying the grounded push-off in the middle of the leap.
    const skip = w.vaultOnto ? 0.10 : 0.17;
    const t = w.vaultJumpTime && w.vaultEntryHeight > 0
      ? phase + skip * ease(w.vaultEntryHeight, 0, 0.20) * (1 - ease(phase, 0, 0.36)) : phase;
    if (w.vaultOnto) { mantle(w, t, surfaces); return; }
    const tuck = ease(t, 0.03, 0.38) * (1 - ease(t, 0.66, 0.96));
    const roll = ease(t, 0, 0.39) * (1 - ease(t, 0.57, 0.94));
    across.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    forward.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    for (let i = 0; i < 2; i++) {
      feet[i].ankle.getWorldPosition(footStart[i]).y += w.groundY;
      feet[i].ankle.getWorldQuaternion(shoeQ[i]);
    }
    if (w.vaultStyle === WINDOW_VAULT) { windowVault(w,t); return; }
    if (w.vaultStyle === KONG_VAULT) { kong(w,t); return; }
    const lazy = w.vaultStyle === LAZY_VAULT && !w.safety;
    const gather = lazy ? THREE.MathUtils.smoothstep(t, 0, .23) : ease(t, 0, .26);
    const weight = gather * (1 - ease(t, .75, 1));
    const approach = Math.abs(w.vaultStartZ - w.vaultHandZ);
    // Leave room for the running knee when the jump starts against the bar.
    if (lazy && approach < .55) {
      model.position.addScaledVector(forward, (approach - .55) * (1 - ease(t, .04, .19)));
    }
    const travelX = w.vaultEndX - w.vaultStartX, travelZ = w.vaultEndZ - w.vaultStartZ;
    const obliqueness = Math.abs(travelX) / Math.max(0.001, Math.hypot(travelX, travelZ));
    // The shoulder travels farther sideways past a fixed palm on a diagonal.
    // Sink into the supporting arm to keep that palm within reach.
    model.position.y += w.groundY + w.y - (0.074 + 0.145 * obliqueness ** 2 + (lazy && w.vaultJumpTime ? .025 : 0)) * roll - 0.105 * Math.sin(Math.PI * ease(t, 0.73, 1));
    // From a standstill or a careful walk, sink before pushing off.
    if (!lazy && !w.vaultJumpTime) pelvis.position.y -= (w.safety ? .045 : .072 * (1 - ease(w.vaultEntrySpeed, .4, 1.6)))
      * ease(t, 0, .12) * (1 - ease(t, .12, .28));
    // A careful step-over squats over the rail with the head above the hips.
    // A speed vault lies over sideways, but only once the lead leg has kicked.
    const side = w.safety ? .40 : 1;
    const pitch = lazy || w.vaultStyle === SPRINT_HURDLE ? roll : ease(t, .08, .41) * (1 - ease(t, .57, .94));
    // The upright shoulder has to come down to its palm, onto a deep knee.
    if (w.safety) {
      pelvis.position.y -= .18 * ease(t, .21, .515) * (1 - ease(t, .565, .715));
      // That shoulder stays back with the hand as the hips go on past it.
      tip(spine, vertical, -.42 * ease(t, .38, .56) * (1 - ease(t, .62, .84)));
    }
    tip(pelvis, forward, (lazy ? 1.03 : .84 * side) * roll);
    tip(pelvis, across, (lazy ? .08 : w.safety ? .41 : .57) * pitch);
    tip(spine, forward, 0.17 * side * roll);
    tip(spine, across, (lazy ? -.12 : .28) * pitch);
    tip(neck, forward, (lazy ? -.46 : -.60 * side) * roll);
    if (head && !lazy) tip(head, forward, -.20 * side * roll);
    tip(neck, across, (lazy ? .23 : -.29) * pitch);
    // The hips go first, the back rounds over the loaded arm, then the
    // chest opens as the lead leg reaches for the ground.
    const hipsFirst = ease(t, .03, .20) * (1 - ease(t, .24, .40));
    const curl = ease(t, .20, .42) * (1 - ease(t, .52, .72));
    const open = ease(t, .60, .76) * (1 - ease(t, .82, .98));
    const load = ease(t, .16, .40) * (1 - ease(t, .50, .70));
    tip(spine, across, -.09 * hipsFirst + .13 * curl - .12 * open);
    tip(spine, forward, .06 * load);
    // Look past the rail to the landing.
    if (head) tip(head, across, .16 * ease(t, .22, .44) * (1 - ease(t, .70, .90)));
    // The supporting shoulder rides up as it takes the weight.
    clavicle(1, (w.safety ? .06 : .22) * load, .10 * load);
    // Stand tall over the palm at mid vault.
    model.position.y += .025 * (1 - obliqueness) * ease(t, .36, .46) * (1 - ease(t, .48, .60));

    // The knees bend in the plane of the rolled pelvis, clear of the rail.
    feet[0].hip.getWorldPosition(sideways).sub(feet[1].hip.getWorldPosition(goal)).normalize();
    // The trailing one turns up out of the way as that leg opens out behind.
    const knees = w.safety ? 1.4 * ease(t, .18, .32) * (1 - ease(t, .42, .56)) : .9 * ease(t, .24, .41) * (1 - ease(t, .70, .86));
    // Started right against the rail, the lead knee has to rise beside it.
    const beside = .9 * (1 - ease(approach, .48, .76)) * (1 - ease(t, .14, .32));
    const quick = w.vaultStyle === SPRINT_HURDLE, trail = lazy || quick || w.safety ? 0 : ease(t, .50, .64) * (1 - ease(t, .74, .90));
    for (let i = 0; i < 2; i++) {
      const foot = feet[i], lead = i === 0;
      if (lazy) {
        lazyLeg(w, i, t, weight, approach);
        continue;
      }
      // The lead leg kicks up in front while the other foot still pushes, long
      // behind the hips. That one folds through after it and opens out behind
      // again as the lead leg reaches down, so neither one is ever parked.
      const own = lead && !quick ? ease(t, 0, w.safety ? .20 : .19) * (1 - ease(t, .75, 1)) : weight;
      const rise = ease(t, lead ? (quick ? .02 : w.safety ? -.013 : .016) : w.safety ? .03 : .07, lead ? (quick ? .37 : w.safety ? .313 : .307) : w.safety ? .36 : quick ? .45 : .40);
      const fall = ease(t, lead ? (w.safety ? .645 : .55) : w.safety || quick ? .67 : .73, lead ? (w.safety ? .97 : .85) : quick ? .97 : 1);
      const sink = 1 - (lead ? .10 : .12) * ease(t, lead ? .52 : .62, lead ? .72 : .80);
      const lift = rise * sink * (1 - fall);
      const sweep = ease(t, .02, lead ? (w.safety ? .33 : .31) : .38) * (1 - ease(t, lead ? .50 : .64, lead ? .90 : .97));
      const lateral = (lead ? .12 : -.11) + (lead ? (w.safety ? .213 : .44) : .39) * sweep;
      const along = lead ? (quick ? -.20 + .43*ease(t,.12,.62) : -.24 + (w.safety ? .553 : .78)*ease(t,w.safety ? .005 : -.026,w.safety ? .342 : .39) - (w.safety ? .24 : .42)*ease(t,.35,.57) + .10*ease(t,.55,.82))
        : w.safety ? -.46 + .48*ease(t,.24,.535) - .12*ease(t,.70,.95)
        // A hurdle is over in half the time: that leg only folds and follows.
        : quick ? -.32 + .34*ease(t,.34,.97)
        : -.50 + .24*ease(t,.26,.48) - .44*ease(t,.52,.65) + .42*ease(t,.67,.84);
      foot.target.set(w.x, w.groundY + 0.09, w.z)
        .addScaledVector(across, lateral).addScaledVector(forward, along).lerp(footStart[i], 1 - own);
      if (w.vaultJumpTime) foot.target.y += w.vaultEntryHeight * (1 - rise);
      foot.target.y += (w.vaultTop - w.groundY + (lead ? (w.safety ? .072 : .16) : 0.12 + .04 * obliqueness + .06 * trail)) * lift;
      // At walking pace briefly share the load between the palm and
      // opposite foot, then step the free leg through before pushing away.
      if (lead && w.safety) {
        const contact = ease(t,.275,.42) * (1-ease(t,.55,.71));
        goal.set(w.vaultHandX,w.vaultTop + .098,w.vaultHandZ).addScaledVector(across,.67);
        foot.target.lerp(goal,contact);
      }
      // Until it is up over the rail a shoe stays on its own side of it.
      // Out of a jump the arriving pose still holds it lower than this for a while.
      // The pushing toe rolls off the floor, not into it.
      if (!lead) foot.target.y += .012 * ease(t, .03, .13) * (1 - ease(t, .24, .40));
      // Out of a long jump the leading shoe reaches the rail sooner, so it lifts sooner.
      if (lead && w.vaultJumpTime && !w.safety && !quick) foot.target.y += .03 * ease(t, .08, .19) * (1 - ease(t, .25, .42));
      const late = w.vaultJumpTime ? 1 - ease(phase, .10, .24) : 0, beyond = t < .5 ? -1 : 1;
      const low = Math.max(late, 1 - ease(foot.target.y - w.vaultTop, .02, .22)) * ease(t, 0, .08);
      const near = .33 + .3 * late + .03 * obliqueness - (foot.target.z - w.vaultHandZ) * Math.sign(travelZ) * beyond;
      // The shoe that steps on the rail is let through to it, and off again.
      const step = lead && w.safety ? ease(t, .14, .295) * (1 - ease(t, .64, .785)) : 0;
      if (near > 0) foot.target.z += Math.sign(travelZ) * beyond * near * low * (1 - step);
      // A shoe out of reach leaves some give in the knee instead of locking it.
      easeReach(foot, foot.thigh + foot.shin - .012, .06, own);
      if (lead) goal.copy(sideways).applyAxisAngle(vertical, beside);
      else goal.copy(sideways).addScaledVector(vertical, knees).normalize();
      if (lead && w.safety) {
        // The standing leg is solved over its turned-out toe from .30 to .73.
        // Bring the knee into that direction before, and out of it after.
        const turned = ease(t, .12, .30) * (1 - ease(t, .735, .93));
        axis.subVectors(foot.target, foot.hip.getWorldPosition(hips));
        sampledPole.set(Math.sin(w.yaw + .61), 0, Math.cos(w.yaw + .61)).cross(axis).normalize();
        goal.lerp(sampledPole, turned).normalize();
      }
      if (quick && !lead) placeFoot(i, w.yaw + .52 * (1 - ease(t, .30, .75)), own);
      else kneeThrough(foot, own, goal);
      // The trailing toes point as that leg stretches out.
      orientShoe(foot, shoeQ[i], (lead ? 0.07 : 0.16) * tuck + (lead ? 0 : .34 * trail), own);
      if (lead && w.safety) {
        const contact = ease(t,.255,.355)*(1-ease(t,.555,.84));
        worldQ.setFromAxisAngle(axis.set(0,1,0),w.yaw+.65).multiply(neutralShoes[i]);
        foot.ankle.getWorldQuaternion(shoeQ[i]).slerp(worldQ,contact);
        foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(shoeQ[i]));
      }
    }

    if (lazy) {
      // The free arm flares wide against the legs and comes through late,
      // its elbow still soft.
      const flare = ease(t, .16, .46) * (1 - ease(t, .66, .96));
      palm.set(w.x, w.groundY + 1.18 + 0.18 * tuck + .08 * flare, w.z).addScaledVector(across, 0.47 + .12 * flare)
        .addScaledVector(forward, 0.24 - 0.46 * ease(t, .22, .96));
      upperArms[0].getWorldPosition(hips);
      palm.sub(hips).clampLength(0, armReach[0] * .93).add(hips);
      solveArm(0, palm, ease(t, 0, 0.34) * (1 - ease(t, 0.64, 0.98)));
    } else {
      // The free arm balances the legs: out and up as they pass under it,
      // then wide at the shoulder until the landing leg has the weight.
      // A hurdle has no time for that: it goes down and through ahead for the
      // first stride.
      const raise = quick ? ease(t, .06, .50) : ease(t, .04, .42), wide = quick ? ease(t, .52, .86) : ease(t, .57, .78), mix = THREE.MathUtils.lerp;
      palm.copy(across).multiplyScalar(mix(mix(.55, quick ? .76 : .66, raise), quick ? .34 : .84, wide))
        .addScaledVector(forward, mix(mix(.05, quick ? -.34 : -.28, raise), quick ? .68 : .10, wide));
      palm.y += mix(mix(-.76, quick ? .12 : w.safety ? .32 : .60, raise), quick ? -.62 : -.24, wide);
      const flex = mix(mix(.78, .55, raise), quick ? .86 : .70, wide);
      upperArms[0].getWorldPosition(hips);
      palm.setLength(armReach[0] * Math.cos(flex / 2)).add(hips);
      balance(0, palm, ease(t, 0, .32) * (1 - ease(t, quick ? .70 : .76, quick ? .98 : 1)), -.7, -.8);
    }
    // The hand that pushed off trails out beside the hip. Only then does it come
    // forward with the stride, instead of whipping there from the rail.
    const leaves = !quick;
    const spread = leaves ? ease(t, .64, .82) : 0;
    palm.copy(across).multiplyScalar(-.46 - .36 * spread).addScaledVector(forward, -.52 + .42 * spread);
    palm.y -= (lazy ? .60 : .34) - (lazy ? 0 : .08) * spread;
    upperArms[1].getWorldPosition(hips);
    trailAt.copy(palm).setLength(armReach[1] * .94).add(hips);
    plantHand(w, ease(t, 0.015, 0.34) * (1 - (leaves ? ease(t, .76, 1) : ease(t, 0.59, 0.84))), .84, leaves ? ease(t, .585, .838) : 0);
  }
  // In passages the palm plane is independent of facing. Guide the
  // elbow in the torso frame even when the palm is behind the back.
  function guideArm(i,yaw,point,weight,out,down,ahead,slack) {
    across.set(Math.cos(yaw),0,-Math.sin(yaw)).multiplyScalar(out/.8);
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    // Blending opposite elbow guides becomes singular as a hand leaves
    // the wall. Solve the braced pose first, then ease each joint back.
    positionArm(i,point,1,0,-down,1,ahead,slack);
    upperArms[i].quaternion.slerp(sampledUpper,1-weight);
    elbows[i].quaternion.slerp(sampledForearm,1-weight);
  }
  // Equipment supplies its own hand constraints after positioning.
  function reach(i, yaw, point, blend, guide) {
    across.set(Math.cos(yaw),0,-Math.sin(yaw)); forward.set(Math.sin(yaw),0,Math.cos(yaw));
    positionArm(i,point,blend,0,guide,blend);
  }
  function reachFree(i, yaw, point, blend, guide, flat) {
    if (!blend) return;
    reach(i, yaw, point, blend, guide);
    arms[i].align();
    // The forearm can follow the fingers once the hand leaves the floor.
    // Holding the palm flat through the whole lift folds the wrist back.
    if (flat) orientPalm(flat,i,blend ** 3);
  }
  function rollArm(i, w, point, blend, slack) {
    across.set(Math.cos(w.yaw),0,-Math.sin(w.yaw)); forward.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    // The elbow leads the shoulder while the hand sweeps in underneath it.
    // The arm can arrive with its elbow on the far side from the roll's.
    rolling = true;
    solveArm(i,point,blend,0,-.25,blend,.9,slack);
    rolling = false;
  }
  // The roll's two palms on the floor: the side each forearm turns, and what
  // it held when it began to leave.
  const floorGrips = [gripMemory(0, 1), gripMemory(1, -1)];
  function rollPalm(i, w, t, blend) {
    // Set the palm in the floor frame after the body has pitched over it.
    // It then leaves with its forearm: a quick release spins the wrist, and a
    // palm that chases the floor while the body rolls over it winds the arm up.
    const weight = blend * ease(t,.04,.26) * (1 - ease(t,.26,.60));
    if (!weight) return;
    const yaw = w.yaw + (i ? 1 : -1) * (.97 + 1.38 * ease(t,.135,.36));
    across.set(Math.cos(yaw),0,-Math.sin(yaw)); forward.set(Math.sin(yaw),0,Math.cos(yaw));
    const held = floorGrips[i];
    const keep = t > .26 && held.at >= 0 && held.at <= t && t - held.at < .2;
    held.at = t;
    orientPalm(w,i,weight,'ledge',yaw,0,0,w.poleZ,held,keep);
  }
  // Facing the palm into a wall requires its own frame. Solve the elbow
  // away from the plane and keep the fingers pointing up along the surface.
  // `cant` lays the fingers of an upright palm over toward the travel.
  function brace(i, yaw, nx, nz, point, blend, grip = 0, turn = blend, cant = 0) {
    const normal = Math.atan2(nx,nz);
    across.set(Math.cos(normal),0,-Math.sin(normal)); forward.set(nx,0,nz);

    // On a lateral run, lead with the elbow and turn the palm near
    // contact. Turning earlier folds the hand against the forearm.
    const side = nx*Math.cos(yaw)-nz*Math.sin(yaw);
    const lateral = Math.abs(side) > .7;
    solveArm(i,point,blend,0,-1.14 + .54 * grip,lateral ? ease(turn,0,.60) : turn,lateral ? -.12 : -1);
    across.set(Math.cos(normal),0,-Math.sin(normal));
    worldQ.setFromAxisAngle(axis.set(0,1,0),normal).multiply(palms[i].frame);
    worldQ.premultiply(parentQ.setFromAxisAngle(across,-Math.PI*.5));
    if (cant) worldQ.premultiply(parentQ.setFromAxisAngle(forward,cant));
    arms[i].turn(worldQ,lateral ? ease(turn,.53,1) : turn);
    for (const joint of palms[i].fingers) {
      const child = joint.children[0];
      joint.getWorldPosition(hips); child.getWorldPosition(fingerGoal);
      fingerDirection.subVectors(fingerGoal,hips).normalize();
      goal.set(0,1,0);
      if (joint.name.startsWith('thumb')) goal.addScaledVector(across,i===0?-.95:.95);
      fingerDirection.lerp(goal.normalize(),turn).normalize();
      aim(joint,child,fingerGoal.copy(hips).add(fingerDirection));
    }
  }
  const hangingReach = Math.min(armLength[0] + foreLength[0], armLength[1] + foreLength[1]) * 0.93;
  // The simplified rig has solid hands with the wrist at the end of the block.
  const hasKnuckles = palms[0].fingers.length > 0;
  function climbLine(w,blend,rope){
    // Travel, rather than elapsed time, fixes which hand is loaded. At
    // every integer stroke one hand passes the other. The support stays
    // at the exact same rung when movement pauses or reverses.
    const spacing=rope?ROPE_STROKE:RUNG;
    const s=w.gripTravel/spacing;
    const slide=rope?w.gripSlide:0;
    const grip=1-(1-blend)*.18;
    const reach=hangingReach*(rope?.39:.86);
    upperArms[0].getWorldPosition(hips).lerp(upperArms[1].getWorldPosition(goal),.5);
    model.position.y+=(w.poleY-reach-hips.y)*blend;
    model.position.z+=(w.poleZ+(rope?.38:.066-spacing/2)-hips.z)*blend;
    across.set(-1,0,0);forward.set(0,0,-1);
    for(let i=0;i<2;i++){
      const side=i?1:-1,base=2*Math.floor((s-i)/2)+i;
      const u=ease(s-base,0,1);
      const passing=4*u*(1-u)*(1-slide);
      const shift=(base+2*u-s-.5)*spacing;
      if(rope){
        const h=THREE.MathUtils.lerp(shift,side*.109,slide);
        palm.set(w.poleX+side*(.067+.099*passing),w.poleY+h,w.poleZ-.022+.058*passing);
        solveArm(i,palm,grip,0,-1.6,grip,-.83);
        orientPalm(w,i,grip,'rope',Math.PI,0,passing);
      }else{
        const z=w.poleZ-shift-spacing/2;
        palm.set(w.poleX+side*(.24+.043*passing),w.poleY+.022-.124*passing,z+.067);
        solveArm(i,palm,grip,0,-.38,grip,-1.55);
        orientPalm(w,i,grip,'swing',Math.PI,0,passing,z);
      }
    }
  }
  function gripBar(w, blend) {
    if(w.tideGrip===HOIST || w.tideGrip===BEAM)return climbLine(w,blend,w.tideGrip===HOIST);
    // Swing the shoulders about the wrists, keeping a little elbow flex and
    // room for the head under the bar on both halves of the arc.
    const y = w.poleY + (hasKnuckles ? 0.022 : 0);
    const z = w.poleZ - w.moveSign * (w.poleRadius + (hasKnuckles ? 0.025 : 0));
    const angle = w.swingAngle;
    // Nearly straight arms carry the weight. Only in front, where the wrists would
    // fold back over the bar, do they draw in. The wheel's shaft wants a closer grip.
    const bend = Math.sin(angle), draw = w.tideGrip === WHEEL ? .155 : .045 + .125 * Math.max(0, bend);
    const extension = hangingReach * (1 - draw * bend ** 2);
    upperArms[0].getWorldPosition(hips).lerp(upperArms[1].getWorldPosition(goal), 0.5);
    model.position.y += (y - extension * Math.cos(angle) - hips.y) * blend;
    model.position.z += (z + w.moveSign * extension * Math.sin(angle) - hips.z) * blend;
    across.set(w.moveSign, 0, 0);
    forward.set(0, 0, w.moveSign);
    for (let i = 0; i < 2; i++) {
      palm.set(w.poleX + (i ? -0.26 : 0.26) * w.moveSign, y, z);

      // The arms already reached for this bar in flight. Keep the hands
      // extended while the torso eases into the load-bearing arc.
      const grip = w.traversalVersion >= 6 ? .92 + .08 * blend : blend;
      // Follow the changing line of tension. The elbow stays behind the
      // grip on the upswing and opens through the bottom of the arc.
      solveArm(i, palm, grip, 0, -1.45 * Math.sin(angle), grip, -1.45 * Math.cos(angle));
      orientPalm(w, i, grip, 'swing');
    }
  }
  const reachLimit=armReach.map(length=>length*.935);
  function releaseCatch() { catchClock = stepSeen = ranSeen = NaN; floorGrips[0].at = floorGrips[1].at = -1; perchLip.x = NaN; rungs = false; kneeFrom.fill(NaN); elbowFrom.fill(NaN); railGrip.at = -1; }
  return { releaseCatch, onFace, fromRungs: () => rungs, pose, arms, reach, reachFree, brace, guideArm, gripBar, beginAscent, ladder, explorer, highWall, ascend, palms, armReach, reachLimit, climbWrist, catchHands, orientShoe, orientPalm, rollArm, rollPalm };
}
