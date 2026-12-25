import { LEDGE_JUMP, LEDGE_LOAD, GRIP_DISTANCE } from './ledgeJump.js';
import { longMove } from './explorer.js';
import { HANG, WALL_ASCENT, WALL_REACH } from './traversal.js';
import { createArmHinge } from './armHinge.js';
import { WALL_STEP, wallOffset, wallStroke } from './highClimb.js';
import * as THREE from 'three';
import { faceAt, groundAt } from './ground.js';
import { CLIMB_GRIP_INSET, CLIMB_ONTO, CLIMB_OVER, climbPhase, KONG_VAULT, WINDOW_VAULT, STAIR_MANTLE, LAZY_VAULT, WALL_PULL, VAULT_END } from './vault.js';

const ease = THREE.MathUtils.smootherstep;
export const CLIMB_PLANT = .185;

// Work in metres in the character's facing frame. Only the supporting hand
// stays in obstacle space as the shoulders and hips pass it.
export function createVaultPose(model, pelvis, spine, neck, upperArms, elbows,
  hands, feet, aim, tip,
  placeFoot) {
  const hips = new THREE.Vector3(), goal = new THREE.Vector3(), axis = new THREE.Vector3(), pole = new THREE.Vector3();
  const sampledPole = new THREE.Vector3(), gripPoint = new THREE.Vector3();
  const sampledAxis = new THREE.Vector3(), redirect = new THREE.Quaternion();
  const sampledUpper = new THREE.Quaternion(), sampledForearm = new THREE.Quaternion();
  const across = new THREE.Vector3(), forward = new THREE.Vector3(), palm = new THREE.Vector3(), elbowGoal = new THREE.Vector3();
  const localQ = new THREE.Quaternion(), worldQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion();
  const hinges = hands.map(createArmHinge);
  const armLength = upperArms.map((a,i) => a.getWorldPosition(hips).distanceTo(elbows[i].getWorldPosition(goal)));
  const foreLength = elbows.map((e,i) => e.getWorldPosition(hips).distanceTo(hands[i].getWorldPosition(goal)));
  const armReach = armLength.map((length,i)=>length+foreLength[i]);
  const footStart = feet.map(() => new THREE.Vector3());
  const shinUp = new THREE.Vector3(), hinge = new THREE.Vector3(), calfSide = new THREE.Vector3();
  const shoeQ = feet.map(() => new THREE.Quaternion());
  const palms = hands.map((hand, i) => {
    const side = i === 0 ? 'L' : 'R';
    const knuckle = hand.getObjectByName('middle_01_' + side);
    const fingers = knuckle ? knuckle.position.clone().normalize() : hand.position.clone().normalize();
    const thumb = knuckle ? hand.getObjectByName('index_01_' + side).position.clone().sub(hand.getObjectByName('pinky_01_' + side).position)
      : new THREE.Vector3(0, 0, 1);
    if (i === 0) thumb.negate();
    thumb.addScaledVector(fingers, -thumb.dot(fingers)).normalize();
    return {
      frame: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
        thumb, new THREE.Vector3().crossVectors(fingers, thumb), fingers)).invert(),
      thickness: knuckle ? 0.0345 : 0.054,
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

  function solveArm(i, target, blend, lift = 0, elbowY = 0.84, elbowGuide, elbowForward = -1, slack = .035) {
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
      pole.lerp(sampledPole, 1 - elbowGuide).normalize();
    }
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

  function plantHand(w, plant, elbowY = 0.84) {
    palm.set(w.vaultHandX, w.vaultTop + palms[1].thickness, w.vaultHandZ).addScaledVector(forward, -0.005);
    hands[1].getWorldQuaternion(localQ);
    solveArm(1, palm, plant, 0.20, elbowY);
    orientPalm(w, 1, plant, localQ);
  }

  // A bar needs an overhand grip, with the knuckles above the cylinder.
  function orientPalm(w, i, plant, from, grip = 'ledge', yaw = w.yaw) {
    const hand = hands[i], contact = palms[i];
    worldQ.setFromAxisAngle(axis.set(0, 1, 0), yaw).multiply(contact.frame);
    const seam = grip === 'seam', bar = grip === 'bar';
    parentQ.setFromAxisAngle(across, seam ? -1.05 : bar ? -0.46 : 0.19);
    worldQ.premultiply(parentQ);
    if (grip === 'ledge' && w.vaultHandPitch) worldQ.premultiply(parentQ.setFromAxisAngle(axis.set(1, 0, 0), w.vaultHandPitch));
    if (!from) hinges[i].turn(worldQ, 1 - (1 - plant) ** 2);
    else hand.quaternion.slerpQuaternions(from, worldQ, 1 - (1 - plant) ** 2)
      .premultiply(hand.parent.getWorldQuaternion(parentQ).invert());
    for (const joint of contact.fingers) {
      const child = joint.children[0];
      joint.getWorldPosition(hips);
      child.getWorldPosition(fingerGoal);
      fingerDirection.subVectors(fingerGoal, hips).normalize();
      goal.copy(forward);
      const thumb = joint.name.startsWith('thumb');
      if (thumb) goal.addScaledVector(across, i === 0 ? -0.8 : 0.8);
      if (seam) {
        // Only the fingertips fit into a panel joint. Keep the wrist
        // below the knuckles and close the last joint under load.
        goal.y = thumb ? .65 : joint.parent === hand ? .30 : -.58;
      } else if (bar) {
        if (!thumb) goal.multiplyScalar(joint.parent === hand ? 0.53 : -0.26);
        goal.y = thumb && joint.parent !== hand ? -0.3 : -1;
      } else goal.y = joint.parent === hand ? -0.04 : -0.18;
      fingerDirection.lerp(goal.normalize(), plant).normalize();
      aim(joint, child, fingerGoal.copy(hips).add(fingerDirection));
    }
  }

  const neutralShoes = feet.map(f => model.getWorldQuaternion(parentQ).invert().multiply(f.ankle.getWorldQuaternion(worldQ)).clone());
  const ankleHeight = feet.map(f => f.ankle.getWorldPosition(goal).y);

  function balanceArm(weight, sweep) {
    if (weight === 0) return;
    // The free hand follows the rising shoulder. Swing the upper arm back as
    // the lead knee rises, keeping the forearm flexed on its animated hinge.
    const shoulder = upperArms[0], elbow = elbows[0];
    shoulder.getWorldPosition(hips);
    goal.copy(hips).addScaledVector(across, 0.57).addScaledVector(forward, -0.96 - 0.12 * sweep);
    goal.y += 0.05 - 0.15 * sweep;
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
    tip(elbow, hinge.normalize(), (1.20 - 0.15 * sweep - flex) * bendWeight);
  }

  function mantle(w, t, surfaces) {
    const lower = Math.max(0, 0.90 - (w.vaultTop - w.vaultStartY));
    const running = w.movingClimb && w.vaultExitSpeed > 2;
    // A high incoming knee can take the step without reaching down for
    // a palm plant. Blend by the rise still left at the moment of contact.
    const remaining = w.vaultTop - w.vaultStartY - (w.vaultJumpTime ? w.vaultEntryHeight : 0);
    const support = w.movingClimb ? ease(remaining, .46, .86) : 1;
    const length = Math.hypot(w.vaultEndX - w.vaultStartX, w.vaultEndZ - w.vaultStartZ);
    forward.set((w.vaultEndX - w.vaultStartX) / length, 0, (w.vaultEndZ - w.vaultStartZ) / length);
    across.set(forward.z, 0, -forward.x);
    const lean = ease(t, 0, 0.22) * (1 - ease(t, 0.46, 0.90)) * (.28 + .72 * support);
    const push = ease(t, 0, 0.20) * (1 - ease(t, 0.38, 0.83)) * support;
    const reach = ease(t, 0, 0.19) * (1 - ease(t, 0.34, 0.62)) * support;
    for (let i = 0; i < feet.length; i++) feet[i].ankle.getWorldPosition(footStart[i]).y += w.groundY;
    const dip = 0.19 + 0.38 * lower;
    model.position.y += w.groundY + w.y - dip * push;
    tip(pelvis, across, (0.44 + 0.70 * lower) * lean);
    tip(spine, across, (0.60 + 0.70 * lower) * lean);
    tip(neck, across, (-0.48 - 0.50 * lower) * lean);
    for (let i = 0; i < feet.length; i++) {
      const foot = feet[i], lead = i === 0;
      const lift = ease(t, running ? (lead ? .04 : .18) : (lead ? .13 : .26), lead ? .49 : .68);
      const travel = running ? ease(t, lead ? .30 : .49, lead ? .66 : .99) :
        ease(t, lead ? .37 : .52, lead ? .65 : .85);
      const release = running ? (lead ? .71 : .67) : (lead ? .77 : .83);
      const blend = ease(t, 0, .14) * (1 - ease(t, release, 1));
      const gather = ease(t, lead ? 0.12 : 0.27, lead ? 0.40 : 0.57);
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
      placeFoot(i, w.yaw + kneeTurn, blend);
      const tuck = ease(t, lead ? 0.15 : 0.29, lead ? 0.32 : 0.47) * (1 - ease(t, lead ? 0.46 : 0.63, lead ? 0.61 : 0.80));
      foot.ankle.getWorldQuaternion(shoeQ[i]);
      orientShoe(foot, shoeQ[i], 0.04, tuck);
      worldQ.setFromAxisAngle(axis.set(0,1,0), w.yaw).multiply(neutralShoes[i]);
      localQ.copy(foot.ankle.parent.getWorldQuaternion(parentQ).invert()).multiply(worldQ);
      foot.ankle.quaternion.slerp(localQ, blend * (1 - tuck));
      foot.toe.quaternion.slerp(foot.restToe, blend);
    }
    balanceArm(ease(t, 0, 0.16) * (1 - ease(t, 0.57, 0.90)) * support, ease(t, 0.18, 0.60));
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
  // One stride covers two rungs. Hold the lower contact for half a
  // stride, then lift it clear of the next rung before planting again.
  // Sampling height keeps planted limbs fixed through changes of speed.
  function ladder(w, p) {
    const pitch = p.rungStep, height = w.groundY + w.y;
    const step = (height - p.y) / pitch, blend = ease(w.actionTime, 0, .18);
    const yaw = Math.atan2(w.nx, w.nz);
    forward.set(w.nx, 0, w.nz);
    across.set(w.nz, 0, -w.nx);
    const x = w.nx ? p.x - w.nx * p.w / 2 : w.attachX;
    const z = w.nz ? p.z - w.nz * p.d / 2 : w.attachZ;
    const sway = -Math.sin(step * Math.PI) * blend;
    model.position.addScaledVector(across, .032 * sway);
    tip(spine, across, .15 * blend);
    tip(spine, forward, .095 * sway);
    tip(spine, axis.set(0, 1, 0), -.10 * sway);
    tip(neck, across, -.32 * blend);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, foot = feet[i];
      const stride = (step + 1.2 - i) / 2, first = Math.floor(stride);
      const lift = ease(stride - first, .5, 1), swing = 4 * lift * (1 - lift);
      const rung = 2 * (first + lift) + i;
      const sole = p.y + pitch * rung + p.rungHeight / 2;
      goal.set(x, sole + ankleHeight[i] + .035 * swing, z)
        .addScaledVector(across, side * .145)
        .addScaledVector(forward, -.12 - .14 * swing);
      foot.ankle.getWorldPosition(foot.target).lerp(goal, blend);
      placeFoot(i, yaw + side * .15, blend);
      worldQ.setFromAxisAngle(axis.set(0, 1, 0), yaw).multiply(neutralShoes[i]);
      foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ), blend);
      tip(foot.ankle, across, .25 * swing * blend);
      foot.toe.quaternion.slerp(foot.restToe, blend);

      // The opposite hand leads the stepping foot. Transfer each grip
      // from its last bar to the same edge used by the pull-up.
      const reach = (step + 5.1 - (1 - i)) / 2, low = Math.floor(reach);
      const grab = ease(reach - low, .5, 1);
      const bar = Math.min(p.rungs, 2 * (low + grab) + 1 - i);
      const top = ease(height - w.gripY, i ? -2.12 : -1.94, i ? -1.72 : -1.55);
      const arc = 4 * grab * (1 - grab) * (1 - top);
      palm.set(x, p.y + pitch * bar + p.rungHeight / 2, z).addScaledVector(across, side * .255)
        .addScaledVector(forward, -.048 - .11 * arc);
      climbWrist(gripPoint, i, w.attachX + w.nx * CLIMB_GRIP_INSET,
        w.gripY, w.attachZ + w.nz * CLIMB_GRIP_INSET, w.nx, w.nz);
      const liftOver = 4 * top * (1 - top);
      palm.lerp(gripPoint, top).addScaledVector(forward, -.17 * liftOver);
      palm.y += .09 * liftOver;
      hands[i].getWorldQuaternion(localQ);
      solveArm(i, palm, blend, 0, -1.9, blend, -.3);
      orientPalm(w, i, blend, localQ, 'bar', yaw);
      if (top) orientPalm(w, i, top * blend, hands[i].getWorldQuaternion(localQ), 'ledge', yaw);
    }
  }
  // Load a hand and the opposite toe, then push the pelvis up over that
  // toe. The shoulders turn toward the new grip before the hips follow.
  function wallBody(stroke, weight) {
    const load = Math.sin(Math.PI * (stroke - .13));
    const reach = Math.cos(Math.PI * (stroke - .18));
    const drive = Math.sin(Math.PI * 2 * (stroke - .18));
    model.position.addScaledVector(across, -.082 * load * weight)
      .addScaledVector(forward, (-.07 + .03 * drive) * weight);
    tip(pelvis, forward, -.09 * reach * weight);
    tip(pelvis, axis.set(0,1,0), .18 * reach * weight);
    tip(pelvis, across, (.12 + .04 * drive) * weight);
    tip(spine, across, (.20 - .055 * drive) * weight);
    tip(spine, forward, .21 * reach * weight);
    tip(spine, axis.set(0,1,0), -.40 * reach * weight);
    tip(neck, across, -.62 * weight);
    tip(neck, axis.set(0,1,0), .43 * reach * weight);
  }

  function wallStep(w, i, stroke, weight) {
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
    foot.ankle.getWorldPosition(foot.target).lerp(targetFoot, weight);
    placeFoot(i, w.yaw + side * (.83 - .44 * arc), weight);
    worldQ.setFromAxisAngle(axis.set(0,1,0), w.yaw + side * .24).multiply(neutralShoes[i]);
    worldQ.premultiply(localQ.setFromAxisAngle(across, -.58 + .98 * arc));
    foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ), weight);
    foot.toe.quaternion.slerp(foot.restToe, weight);
  }

  function explorerGrip(out,h,i) {
    if (h.part.roof) return climbWrist(out,i,h.x+h.nx*CLIMB_GRIP_INSET,h.y,h.z+h.nz*CLIMB_GRIP_INSET,h.nx,h.nz);
    const offset=(i ? -1 : 1)*Math.min(.225,h.span/2-.075);
    return out.set(h.x+offset*h.nz-.068*h.nx,h.y+palms[i].thickness+.002,h.z-offset*h.nx-.068*h.nz);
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
    // Move the hips over the loaded foot. The free shoulder rotates into
    // the wall and the head leads the reach even without a valid target.
    model.position.addScaledVector(across,.033*shift-.045*w.reachX);
    const push=leap ? 0 : extend*extend;
    model.position.addScaledVector(forward,(bend ? .16 : a.bare || b.bare ? .10 : .082)*push);
    tip(pelvis,forward,.10*shift);
    tip(pelvis,across,.085*weight);
    tip(spine,across,.15*weight);
    tip(spine,forward,-.13*shift-.10*w.reachX);
    tip(spine,axis.set(0,1,0),.22*shift-.12*look);
    tip(neck,axis.set(0,1,0),-.5*look);
    tip(neck,across,-.48*weight-.28*up);
    for (let i=0;i<2;i++) {
      const side=i ? -1 : 1, first=side===-lead;
      const step=leap ? ease(t,.24,.93) : first ? ease(t,.04,.57) : ease(t,.43,.98);
      const swing=4*step*(1-step);
      const hanging=THREE.MathUtils.lerp(Number(a.bare),Number(b.bare),step);
      const brace=THREE.MathUtils.lerp(Number(!a.bare && !(i ? a.right : a.left)),
        Number(!b.bare && !(i ? b.right : b.left)),step);
      const foot=feet[i];
      explorerStep(targetFoot,a,i).lerp(explorerStep(receiving,b,i),step)
        .addScaledVector(forward,-swing*(bend ? .46 : leap ? .32 : .20))
        .addScaledVector(across,side*(swing*.045+.04*hanging));
      if (a.bare && b.bare) {
        targetFoot.copy(model.position).addScaledVector(across,side*.20);
        targetFoot.y+=.14;
      }
      targetFoot.y+=swing*(leap ? .24 : .10)+hanging*(.05*side+.035*Math.sin(3*w.actionTime+2*i));
      targetFoot.addScaledVector(forward,hanging*(.068*Math.sin(3.6*w.actionTime+2*i)-.055));
      const plant=ease(w.actionTime,i ? .10 : .06,i ? .35 : .28);
      foot.ankle.getWorldPosition(foot.target).lerp(targetFoot,plant);
      placeFoot(i,w.yaw+side*(.70-.40*hanging),plant);
      worldQ.setFromAxisAngle(axis.set(0,1,0),w.yaw+side*(.15+.09*brace)).multiply(neutralShoes[i]);
      worldQ.premultiply(localQ.setFromAxisAngle(across,.26*swing+.37*hanging-.58*brace*(1-swing)));
      foot.ankle.quaternion.slerp(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(worldQ),plant);
      foot.toe.quaternion.slerp(foot.restToe,plant);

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
        const tuck=.34*(first ? 1-ease(t,.78,1) : ease(t,0,.22));
        const h=first ? b : a;
        const grip=first ? receiving : palm;
        grip.x-=side*tuck*h.nz;
        grip.z+=side*tuck*h.nx;
        const lift=tuck*(.34-tuck)*2.5;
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
      const blend=ease(w.actionTime,0,i ? .19 : .26);
      hands[i].getWorldQuaternion(localQ);
      solveArm(i,palm,blend,0,-1.45,undefined,-.38);
      // The planted hand keeps its own face as the torso turns.
      const yaw=bend ? w.gripYaw+(b.side ? 1 : -1)*Math.PI/2*hand : w.yaw;
      orientPalm(w,i,blend,localQ,'ledge',yaw);
      // Keep the open hand in line with the forearm until the catch.
      if (aim && reaching) tip(hands[i],across,Math.sign(a.y-preview.y)*1.17*aim);
    }
  }

  function highWall(w) {
    forward.set(w.nx,0,w.nz);
    across.set(w.nz,0,-w.nx);
    const stroke = wallStroke(w.groundY + w.y, w.gripY);
    const blend = ease(w.actionTime, 0, .24);
    wallBody(stroke, blend);
    const traverse = Math.abs(wallOffset(w,stroke+1) - wallOffset(w,stroke-1));
    // Make room for the inside elbow as it moves across to the next seam.
    model.position.addScaledVector(forward, -.079 * traverse * blend);
    for (let i=0; i<2; i++) {
      wallStep(w, i, stroke, ease(w.actionTime, i ? .04 : .01, i ? .34 : .23));
      // Release the trailing grip earlier when the hips cross the seam.
      const lag = hasKnuckles ? .025 : .19 - .165 * ease(traverse,0,.65);
      const phase = stroke - lag * (1 - ease(stroke,-1.5,0));
      const index = 2 * Math.floor((phase-i)/2) + i;
      const last = index === -1;
      const grab = THREE.MathUtils.smoothstep(phase-index, last ? .64 : .89, last ? 1.43 : 2);
      const arc = 4 * grab * (1 - grab);
      const grip = index === 0 ? 1 : index >= -2 ? grab : 0;
      const y = w.gripY + WALL_STEP * (index + (last ? 1 : 2) * grab);
      const side = i ? -1 : 1;
      // Lift past the rim outside the wall before turning the palm
      // down. The second hand arrives while the first takes the weight.
      const top = ease(stroke, i ? .17 : -.08, i ? .49 : .25);
      const over = ease(grip, .32, .98);
      const wrist = THREE.MathUtils.lerp(hasKnuckles ? -.061 : -.074, palms[i].thickness, over) + .064 * (over-top);
      const setback = THREE.MathUtils.lerp(hasKnuckles ? .125 : .087, .045, top) + .082 * (over-top);
      palm.set(w.attachX, y + wrist + .085 * arc, w.attachZ)
        .addScaledVector(across, side * (.29 + .135 * arc) + (i ? .05 : .06) * grip
          + wallOffset(w, index - .05 + 2*grab))
        .addScaledVector(forward, -setback - .07 * arc);
      const reach = ease(w.actionTime, 0, i ? .32 : .21);
      solveArm(i, palm, reach, 0, -1.14 + .54 * top, reach, -1.85*top);
      hinges[i].align();
      // Open during recovery, curl over a seam under load and flatten
      // the palm only once the fingers clear the top edge.
      const hook = ease(reach,.42,1) * (1 - arc) * (1 - over);
      if (hook) orientPalm(w, i, hook, null, 'seam');
      if (top) orientPalm(w, i, top * reach, null);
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
      placeFoot(i, w.yaw + side * (.32 + .76 * plant), step);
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
      hands[i].getWorldQuaternion(localQ);
      orientPalm(w, i, grip, localQ);
    }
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
    for (let i = 0; i < 2; i++) {
      climbWrist(gripPoint, i, w.vaultHandX, w.vaultTop, w.vaultHandZ, forward.x, forward.z, stair);
      palm.lerpVectors(start[i], gripPoint, plant);
      // Swing wide of the shoulder with room for the fingertips to
      // clear the rail. A hand already over the lip can settle directly.
      const sweep = 4 * plant * (1 - plant);
      const arc = sweep * ease(start[i].distanceTo(gripPoint), .12, .68);
      palm.y += (stair ? .24 : .18) * arc + .04 * sweep;
      if (stair) palm.addScaledVector(forward, -.18 * (1 - plant));
      else palm.addScaledVector(across, (i ? -.21 : .21) * arc);
      solveArm(i, palm, 1, 0, -.60, 1);
    }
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
    const lean = ease(t, 0.20, 0.49) * (1 - ease(t, 0.61, running ? .91 : .84));
    const onto = w.vaultOnto === CLIMB_ONTO;
    const stair = w.vaultStyle === STAIR_MANTLE;
    const pulling = w.vaultStyle === WALL_PULL;
    const wall = w.wallRise > 0;
    const hanging = ease(w.hangBlend, 0, 1);
    const brace = wall ? (1 - ease(t, .21, .35)) * (1 - hanging) : 0;
    // During an airborne catch the hips continue down to the grip. Carry
    // the free shoes with that drop until each leg starts its own step.
    const entryFeet = w.vaultStartY + w.vaultEntryHeight;
    const initialShoeY = w.vaultGapCatch ? Math.min(entryFeet, w.groundY + w.y) : entryFeet;
    const impact = onto ? 0 : ease(t, 0.86, 0.935) * (1 - ease(t, 0.935, 1));
    for (let i = 0; i < feet.length; i++) feet[i].ankle.getWorldPosition(footStart[i]).y += w.groundY;
    const quick = w.vaultFromWall ? ease(w.vaultStartY + 1.58 - w.vaultTop, 0, .52) : 0;
    const load = quick * ease(t, .025, .21) * (1-ease(t,.29,.425));
    // An approach near the jump apex already puts the shoulders high
    // above the timber. Fold into the plant to keep both wrists in reach.
    const crossing = w.movingClimb && !onto;
    const catchLoad = crossing ? ease(w.vaultEntryHeight,.32,.7)
      * ease(t,.02,.18) * (1-ease(t,.32,.48)) : 0;
    const settle = onto ? 0.045 * ease(t, 0.58, 0.70) * (1 - ease(t, 0.76, 0.89)) : 0;
    model.position.y += w.groundY + w.y - 0.17 * impact - settle - .042*load - .105*catchLoad;
    // Keep the shoulders in reach until the lead shoe can accept the load.
    const push = ease(t, 0.29, 0.455) * (1 - ease(t, 0.48, 0.65));
    tip(pelvis, forward, 0.13 * push);
    tip(spine, forward, 0.21 * push);
    tip(pelvis, across, 0.64 * lean + 0.23 * push + 0.21 * impact + .21*load + .24*catchLoad);
    tip(spine, across, 0.66 * lean + 0.39 * push + 0.18 * impact + .49*load + .23*catchLoad);
    tip(neck, across, -0.61 * lean - 0.17 * impact - .38*load - .20*catchLoad);
    if (pulling) wallBody(.5, 1 - ease(t,.10,.31));
    if (jumping) {
      // Look into the jump while the hands are still planted. Compress
      // the outside leg, then unwind as the leading arm reaches across.
      const look = ease(w.actionTime, 0, .13) * (1 - ease(flight, .36, .9));
      const twist = aim * look * (w.jumpSide ? 1 : 1.35);
      model.position.y -= .075 * tuck;
      tip(pelvis, forward, aim * (.15*tuck - .10*stretch));
      tip(spine, forward, aim * (-.12*tuck + .21*stretch));
      tip(spine, axis.set(0,1,0), .31 * twist);
      tip(neck, axis.set(0,1,0), .68 * twist);
      tip(neck, across, -.14 * look);
    }
    if (hanging) {
      // Move weight to the loaded arm before the opposite hand reaches.
      const weight = hanging * Math.abs(w.shimmy) * Math.sin(w.hangPhase * Math.PI * 2);
      tip(pelvis, forward, .065 * weight);
      tip(spine, forward, -.11 * weight);
      tip(spine, across, .095 * hanging);
      tip(neck, across, -.09 * hanging);
      tip(neck, axis.set(0, 1, 0), -.26 * w.shimmy * hanging);
    }
    for (let i = 0; i < feet.length; i++) {
      const lead = i === 0, foot = feet[i];
      const lift = ease(t, lead ? 0.17 : 0.34, lead ? 0.49 : 0.64);
      const swing = ease(t, lead ? 0.355 : 0.52, lead ? 0.545 : 0.735);
      // Unload the trailing shoe into its first running swing before
      // the lead shoe lands. The hands still use the fixed lip targets.
      const blend = ease(t, 0, 0.16) * (1 - ease(t, running ? (lead ? .84 : .76) : .91, 1));
      const along = (w.x - w.vaultHandX) * forward.x + (w.z - w.vaultHandZ) * forward.z;
      const gather = THREE.MathUtils.lerp(-w.vaultCrossDistance - CLIMB_GRIP_INSET, lead ? -0.57 : -0.51, ease(t, 0, 0.24));
      const foothold = w.climbDepth * (lead ? 0.33 : 0.65) - CLIMB_GRIP_INSET;
      let step, shoeY;
      if (onto) {
        // Keep the lead shoe fixed until the trailing shoe has landed farther
        // onto the deck. Only then swing the lead foot through for the exit.
        const nextStep = ease(t, 0.74, 0.94);
        // Match the short finishing stride on thin walls and inset roofs.
        const compact = w.climbDepth < .64;
        const plant = lead || compact ? foothold : 0.57 - CLIMB_GRIP_INSET;
        step = THREE.MathUtils.lerp(gather, plant, swing);
        if (lead) step += (compact ? w.climbDepth*.42 : .64) * nextStep;
        const shoeLift = lead ? 0.13 * (1 - ease(t, 0.435, 0.50)) + 0.12 * Math.sin(Math.PI * nextStep)
          : 0.17 * (1 - ease(t, 0.64, 0.74));
        shoeY = THREE.MathUtils.lerp(initialShoeY, w.vaultTop + (lead ? plantedShoeOffset : 0) + shoeLift, lift);
        if (running) {
          const gatherKnee = ease(t,0,.15) * (1-ease(t,.22,.41));
          shoeY += (lead ? .27 : .12) * gatherKnee;
          if (!lead) step -= .22 * gatherKnee;
          else if (!compact) step += .22 * nextStep;
        }
      } else {
        const departure = ease(t, lead ? 0.665 : 0.60, lead ? 0.81 : 0.76);
        step = THREE.MathUtils.lerp(THREE.MathUtils.lerp(gather, foothold, swing), along + (lead ? -0.05 : 0.29), departure);
        const clearance = lead ? 0.13 * (1 - ease(t, 0.435, 0.50)) + 0.14 * ease(t, 0.665, 0.765) + plantedShoeOffset : 0.17;
        const height = THREE.MathUtils.lerp(w.vaultStartY + w.vaultEntryHeight, w.vaultTop + clearance, lift);
        const landing = w.vaultEndY + w.y + (lead ? 0.10 * (1 - ease(t, 0.89, 0.975)) : 0);
        shoeY = THREE.MathUtils.lerp(height, landing, ease(t, lead ? 0.77 : 0.70, lead ? 0.875 : 0.835));
        if (crossing) {
          // Carry the knee drive into the pull instead of extending both
          // legs back toward the floor at the instant of hand contact.
          const tuck = ease(t,0,.16) * (1 - ease(t,.22,.43));
          shoeY += (lead ? .32 : .14) * tuck;
          if (!lead) step -= .22 * tuck;
        }
      }
      foot.target.set(w.vaultHandX, shoeY + ankleHeight[i], w.vaultHandZ)
        .addScaledVector(forward, step).addScaledVector(across, stair ? (lead ? .125 : -.125) : (lead ? .18 : -.16)).lerp(footStart[i], 1 - blend);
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
      if (hanging) {
        // Aim relative to the hips. An offset from the old floor gets
        // clamped away when the legs are hanging over a gap.
        const phase = (w.hangPhase + (lead ? .5 : 0)) % 1;
        const swing = THREE.MathUtils.smoothstep(phase, .48, 1);
        const moving = Math.abs(w.shimmy);
        const stepUp = 4 * swing * (1 - swing) * moving;
        const drop = legLength * ((lead ? .79 : .87) - .12 * stepUp);
        const lateral = (lead ? .17 : -.17) + (phase - .25 - swing) * w.shimmy * .38;
        targetFoot.set(w.x, hips.y - drop, w.z).addScaledVector(across, lateral)
          .addScaledVector(forward, (lead ? .10 : .045) - .10 * stepUp);
        if (jumping) {
          const first = (lead ? 1 : -1) === aim;
          const lift = first ? .16 * stretch : .13 * tuck;
          targetFoot.y += lift;
          targetFoot.addScaledVector(across, aim * stretch * (first ? .035 : -.085))
            .addScaledVector(forward, .055*tuck - (first ? .12 : .27)*stretch);
          // A released leg is no longer reaching for the departure deck.
          lateralReach = Math.hypot(targetFoot.x - hips.x, targetFoot.z - hips.z);
        }
        foot.target.lerp(targetFoot, hanging);
      }
      const minDrop = legLength * 0.37;
      const maxDrop = Math.sqrt(Math.max(minDrop ** 2, (legLength * 0.93) ** 2 - lateralReach ** 2));
      const fitted = THREE.MathUtils.clamp(foot.target.y, hips.y - maxDrop, hips.y - minDrop);
      foot.target.y = THREE.MathUtils.lerp(foot.target.y, fitted, free);
      const kneeTurn = (lead ? 0.44 : -0.32) * ease(t, 0.12, 0.27) * (1 - ease(t, 0.41, 0.57));
      const knee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(kneeTurn, lead ? .84 : -.76, hanging), lead ? .32 : -1.08, brace);
      placeFoot(i, w.yaw + knee * (1 - .75 * stretch), blend);
      worldQ.setFromAxisAngle(axis.set(0, 1, 0), w.yaw).multiply(neutralShoes[i]);
      foot.ankle.getWorldQuaternion(shoeQ[i]).slerp(worldQ, blend);
      const swingFoot = lead
        ? ease(t, 0.10, 0.26) * (1 - ease(t, 0.395, 0.495)) + ease(t, 0.715, 0.80) * (1 - ease(t, 0.83, 0.95))
        : ease(t, 0.14, 0.32) * (1 - ease(t, onto ? 0.60 : 0.78, onto ? 0.72 : 0.92));
      orientShoe(foot, shoeQ[i], 0.04, swingFoot * (1 - brace));
      if (hanging) tip(foot.ankle, across, -.32 * hanging);
      if (brace) {
        soleOnWall(i, plant);
        if (lead) tip(foot.ankle, across, .53 * brace);
      }
      foot.toe.quaternion.slerp(foot.restToe, blend);
      // The right foot finishes the push as the left knee rises onto
      // the deck. Retain the actual final contacts across the handoff.
      if (pulling && t < .34) wallStep(w, i, .5, 1 - ease(t, lead ? .10 : .19, lead ? .25 : .34));
    }
    for (let i = 0; i < hands.length; i++) {
      const left = i === 0, side = left ? 1 : -1;
      const approach = wall || pulling ? 1 : Math.min(t / CLIMB_PLANT, 1);
      const reach = approach * approach * (3 - 2 * approach);
      const release = left ? ease(t, 0.33, 0.495) : ease(t, stair ? .415 : .48 - .071*quick, .66);
      const influence = reach * (1 - ease(t, running ? .68 : .80, 1));
      const grip = reach * (1 - release);
      // Keep the wrist on the beam during support, then sweep it outside the
      // rising knee. The elbow follows the same hand target through release.
      upperArms[i].getWorldPosition(palm).addScaledVector(across, side * (left ? 0.378 : 0.24))
        .addScaledVector(forward, 0.22 - 0.32 * ease(t, 0.62, 0.84));
      palm.y -= left ? 0.12 + 0.18 * ease(t, 0.44, 0.60) : 0.30;
      climbWrist(gripPoint, i, w.vaultHandX, w.vaultTop, w.vaultHandZ, forward.x, forward.z, stair);
      if (hanging || w.action === HANG) {
        // Counter the root travel during stance. Move the unloaded hand
        // ahead on the opposite half-cycle and keep both grips on the deck.
        const phase = (w.hangPhase + i*.5) % 1;
        const transfer = THREE.MathUtils.smoothstep(phase,.5,1);
        const shift = (phase-.25-transfer) * w.shimmy * hanging / 1.55;
        // Leave the forearm outside the lip while the fingers bear weight.
        const cuff = palms[i].fingers.length ? .035 * hanging : 0;
        gripPoint.addScaledVector(across, shift).addScaledVector(forward, -cuff);
        gripPoint.y += 4*transfer*(1-transfer)*.068*Math.abs(w.shimmy)*hanging;
        const deck = faceAt(surfaces,w.face);
        if (deck) {
          // Constrain the pad of the hand while letting the wrist hang out.
          const inset = .051, reach = .096 + cuff;
          gripPoint.addScaledVector(forward,reach);
          gripPoint.x = THREE.MathUtils.clamp(gripPoint.x,deck.x-deck.w/2+inset,deck.x+deck.w/2-inset);
          gripPoint.z = THREE.MathUtils.clamp(gripPoint.z,deck.back+inset,deck.front-inset);
          gripPoint.addScaledVector(forward,-reach);
        }
      }
      if (jumping) {
        // Leave one hand on the departure lip until the push. The free
        // wrist sweeps clear of the face before closing over the next lip.
        const first = side === aim;
        const unload = ease(w.actionTime, first ? .045 : .12, first ? .235 : .315);
        const land = ease(flight, first ? .47 : .64, first ? .96 : 1);
        const plant = 1 - unload + land;
        if (land > 0) {
          const nx = w.jumpSide ? w.nx : -w.nx, nz = w.jumpSide ? w.nz : -w.nz;
          const depth = GRIP_DISTANCE + CLIMB_GRIP_INSET - .115 - (palms[i].fingers.length ? .035 : 0);
          const spread = left ? .35 : -.24;
          gripPoint.set(w.gripX + nx*depth + nz*spread, faceAt(surfaces,w.jumpFace).frontY + palms[i].thickness,
            w.gripZ + nz*depth - nx*spread);
        }
        upperArms[i].getWorldPosition(palm);
        palm.addScaledVector(across, side * (first ? .4 : .28))
          .addScaledVector(forward, first ? .19 : -.1);
        palm.y += first ? .16 : -.27;
        palm.lerp(gripPoint, plant);
        palm.y += .19 * 4 * land * (1 - land);
        solveArm(i, palm, 1, 0, -.6, 1);
        hands[i].getWorldQuaternion(localQ);
        orientPalm(w, i, plant, localQ);
        continue;
      }
      palm.lerp(gripPoint, 1 - release);
      hands[i].getWorldPosition(goal);
      palm.lerp(goal, 1 - influence);
      const liftIn = (4 * approach * (1 - approach)) ** 2, liftOut = 4 * release * (1 - release);
      palm.y += (crossing ? .34 : onto ? 0.28 : 0.25) * liftIn + 0.115 * liftOut;
      palm.addScaledVector(forward, -0.065 * liftIn + (left ? 0.17 : 0) * liftOut)
        .addScaledVector(across, side * (0.105 * liftIn + (left ? 0.238 : 0.06) * liftOut));
      // Lift the uphill palm before sweeping it sideways past the riser.
      if (stair && side * across.z < 0) {
        palm.y += .18 * liftOut;
        palm.addScaledVector(across,-side * ((left ? .20 : .14) * liftOut + .10 * liftIn))
          .addScaledVector(forward,-.09 * (liftIn+liftOut));
      }
      const guide = ease(t, 0, .135) * (1 - ease(t, .80, 1));
      solveArm(i, palm, 1, 0, -.60, guide, pulling ? -1-.85*grip : -1);
      if (pulling) {
        hinges[i].align();
        const press = left ? grip : grip * (1 - ease(t,.36,.51));
        if (press) orientPalm(w, i, press, null);
      } else orientPalm(w, i, grip, hands[i].getWorldQuaternion(localQ));
    }
  }

  // A kong loads both palms before the hips pass the leading edge.
  // Push away as the knees travel between the arms, then split for landing.
  function kong(w, t) {
    const fold = ease(t, .015, .32)*(1-ease(t, .47, .83));
    const push = ease(t, .02, .25)*(1-ease(t, .385, .61));
    const weight = ease(t, 0, .24)*(1-ease(t, .76, 1));
    // Rising approaches meet the block with the hips already high.
    // Load the shoulders lower so both hands still reach their targets.
    const dive = w.vaultJumpTime ? ease(w.vaultEntryHeight, .02, .32) * push : 0;
    model.position.y += w.groundY + w.y - .073*dive - .13*fold - .074*Math.sin(Math.PI*ease(t,.74,1));
    tip(pelvis, across, .90*fold);
    tip(spine, across, .56*fold + .21*push + .20*dive);
    tip(neck, across, -.72*fold - .12*push);
    for (let i=0; i<2; i++) {
      const side = i === 0 ? 1 : -1, foot = feet[i];
      const lift = ease(t, .035, .345)*(1-ease(t, i ? .69 : .63, i ? .96 : .91));
      const along = -.25 + (i ? .14 : .48)*ease(t,.3,.78);
      foot.target.set(w.x,w.groundY+.09,w.z).addScaledVector(across, side*.113)
        .addScaledVector(forward,along).lerp(footStart[i],1-weight);
      foot.target.y += (w.vaultTop - w.groundY + .19)*lift + w.vaultEntryHeight*(w.vaultJumpTime ? 1-lift : 0);
      placeFoot(i,w.yaw+side*.14,weight);
      orientShoe(foot,shoeQ[i],.14*lift,weight);
      palm.set(w.vaultHandX, w.vaultTop+palms[i].thickness, w.vaultHandZ)
        .addScaledVector(across,side*.32).addScaledVector(forward,-.03);
      hands[i].getWorldQuaternion(localQ);
      solveArm(i,palm,push,.15,-.6,push);
      orientPalm(w,i,push,localQ);
    }
  }

  // The knee bends in the direction of travel even with the heel up at
  // hip level. A projected forward vector can flip at that point, so take
  // the perpendicular to the leg in the vertical plane instead.
  function hurdleLeg(w, i, t) {
    const foot = feet[i], lead = i === 0;
    const lift = ease(t,lead ? 0 : .075,lead ? .32 : .40);
    const lower = ease(t,lead ? .58 : .66,lead ? .90 : .96);
    const weight = ease(t,0,.24)*(1-ease(t,.64,.97));
    const swing = lead ? -.13+.56*ease(t,.26,.62) : -.235+.38*ease(t,.23,.64);
    const y = w.groundY + ankleHeight[i] + (w.vaultTop-w.groundY+.21)*lift*(1-lower);
    foot.hip.getWorldPosition(hips);
    const height = Math.min(y+w.vaultEntryHeight*(w.vaultJumpTime ? 1-lift : 0),hips.y-.18);
    foot.target.set(w.x,height,w.z).addScaledVector(across,lead?.16:-.075)
      .addScaledVector(forward,swing).lerp(footStart[i],1-weight);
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
    model.position.y += w.groundY + w.y - (.041 + (w.vaultJumpTime ? .045 : 0))*load;
    tip(pelvis, forward, .38*roll);
    tip(pelvis, across, .18*load);
    tip(spine, forward, (w.vaultJumpTime ? 1.10 : 1.04)*roll);
    tip(spine, across, .55*load);
    tip(spine, axis.set(0,1,0), .68*load);
    tip(neck, forward, -.77*roll);
    tip(neck, across, -.42*load);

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
    hands[1].getWorldQuaternion(localQ);
    solveArm(1,palm,brace,.15,-.6,brace,-1.85);
    orientPalm(w,1,reach*(1-release),localQ);
    palm.set(w.x,w.groundY+w.y+1.05,w.z).addScaledVector(across,.29)
      .addScaledVector(forward,.33-.58*ease(t,.10,.66));
    solveArm(0,palm,roll,.12,-.45,roll);
  }

  function pose(w, surfaces) {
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
    const weight = ease(t, 0, 0.26) * (1 - ease(t, 0.75, 1));
    across.set(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    forward.set(Math.sin(w.yaw), 0, Math.cos(w.yaw));
    for (let i = 0; i < 2; i++) {
      feet[i].ankle.getWorldPosition(footStart[i]).y += w.groundY;
      feet[i].ankle.getWorldQuaternion(shoeQ[i]);
    }
    if (w.vaultStyle === WINDOW_VAULT) { windowVault(w,t); return; }
    if (w.vaultStyle === KONG_VAULT) { kong(w,t); return; }
    const lazy = w.vaultStyle === LAZY_VAULT;
    const travelX = w.vaultEndX - w.vaultStartX, travelZ = w.vaultEndZ - w.vaultStartZ;
    const obliqueness = Math.abs(travelX) / Math.max(0.001, Math.hypot(travelX, travelZ));
    // The shoulder travels farther sideways past a fixed palm on a diagonal.
    // Sink into the supporting arm to keep that palm within reach.
    model.position.y += w.groundY + w.y - (0.074 + 0.145 * obliqueness ** 2 + (lazy && w.vaultJumpTime ? .025 : 0)) * roll - 0.105 * Math.sin(Math.PI * ease(t, 0.73, 1));
    tip(pelvis, forward, (lazy ? 1.03 : .84) * roll);
    tip(pelvis, across, (lazy ? .08 : .57) * roll);
    tip(spine, forward, 0.17 * roll);
    tip(spine, across, (lazy ? -.12 : .28) * roll);
    tip(neck, forward, -0.46 * roll);
    tip(neck, across, (lazy ? .23 : -.29) * roll);

    for (let i = 0; i < 2; i++) {
      const foot = feet[i], lead = i === 0;
      // Lift before crossing the near edge. The trailing knee stays folded
      // past the centreline while the lead leg unfolds onto the far side.
      const rise = ease(t, lead ? 0.025 : 0.075, lazy ? (lead ? .26 : .35) : (lead ? .37 : .42));
      const fall = ease(t, lead ? 0.59 : 0.66, lead ? 0.89 : 0.96);
      const lift = rise * (1 - fall);
      const lateral = (lead ? 0.12 : -0.11) + (lead ? 0.42 : 0.36) * tuck;
      // A lazy vault leads with the near hip and a long, unfolding leg.
      const along = lazy ? (lead ? -.16+.64*ease(t,.31,.63) : -.16+.36*ease(t,.34,.73))
        : lead ? -.10 + .31*ease(t,.31,.78) : -.24 + .10*ease(t,.44,.92);
      foot.target.set(w.x, w.groundY + 0.09, w.z)
        .addScaledVector(across, lateral).addScaledVector(forward, along).lerp(footStart[i], 1 - weight);
      if (w.vaultJumpTime) foot.target.y += w.vaultEntryHeight * (1 - rise);
      foot.target.y += (w.vaultTop - w.groundY + (lead ? 0.16 : 0.12)) * lift;
      // At walking pace briefly share the load between the palm and
      // opposite foot, then step the free leg through before pushing away.
      if (lead && w.safety) {
        const contact = ease(t,.32,.46) * (1-ease(t,.57,.71));
        goal.set(w.vaultHandX,w.vaultTop + .098,w.vaultHandZ).addScaledVector(across,.67);
        foot.target.lerp(goal,contact);
      }
      const kneeTurn = (lead ? 0.72 : 0.52) * (1 - ease(t, 0.30, 0.75)) + (lazy ? .67*tuck : 0);
      placeFoot(i, w.yaw + kneeTurn, weight);
      orientShoe(foot, shoeQ[i], (lead ? 0.07 : 0.16) * tuck, weight);
      if (lead && w.safety) {
        const contact = ease(t,.33,.435)*(1-ease(t,.59,.69));
        worldQ.setFromAxisAngle(axis.set(0,1,0),w.yaw+.65).multiply(neutralShoes[i]);
        foot.ankle.getWorldQuaternion(shoeQ[i]).slerp(worldQ,contact);
        foot.ankle.quaternion.copy(foot.ankle.parent.getWorldQuaternion(parentQ).invert().multiply(shoeQ[i]));
      }
    }

    // Reach out with the free arm to balance the lower body swinging left.
    palm.set(w.x, w.groundY + 1.18 + 0.18 * tuck, w.z).addScaledVector(across, 0.49).addScaledVector(forward, 0.26 - 0.46*t);
    solveArm(0, palm, roll);
    const plant = ease(t, 0.015, 0.34) * (1 - ease(t, 0.60, 0.92));
    plantHand(w, plant);
  }
  // In passages the palm plane is independent of facing. Guide the
  // elbow in the torso frame even when the palm is behind the back.
  function guideArm(i,yaw,point,weight,out,down,ahead,slack) {
    across.set(Math.cos(yaw),0,-Math.sin(yaw)).multiplyScalar(out/.8);
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    // Blending opposite elbow guides becomes singular as a hand leaves
    // the wall. Solve the braced pose first, then ease each joint back.
    solveArm(i,point,1,0,-down,1,ahead,slack);
    upperArms[i].quaternion.slerp(sampledUpper,1-weight);
    elbows[i].quaternion.slerp(sampledForearm,1-weight);
  }
  function reach(i, yaw, point, blend, guide, flat) {
    across.set(Math.cos(yaw),0,-Math.sin(yaw)); forward.set(Math.sin(yaw),0,Math.cos(yaw));
    hands[i].getWorldQuaternion(localQ);
    solveArm(i,point,blend,0,guide,blend);
    if (flat) orientPalm(flat,i,blend,localQ);
  }
  function rollArm(i, w, point, blend) {
    across.set(Math.cos(w.yaw),0,-Math.sin(w.yaw)); forward.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    // The elbow leads the shoulder while the hand sweeps in underneath it.
    solveArm(i,point,blend,0,-.25,blend,.9);
  }
  function rollPalm(i, w, t, blend) {
    // Set the palm in the floor frame after the body has pitched over it.
    const weight = blend * (1 - ease(t,.25,.34));
    if (!weight) return;
    const yaw = w.yaw + (i ? 1 : -1) * (.75 + 1.6 * ease(t,.16,.29));
    across.set(Math.cos(yaw),0,-Math.sin(yaw)); forward.set(Math.sin(yaw),0,Math.cos(yaw));
    hands[i].getWorldQuaternion(localQ);
    orientPalm(w,i,weight,localQ,'ledge',yaw);
  }
  // Facing the palm into a wall requires its own frame. Solve the elbow
  // away from the plane and keep the fingers pointing up along the surface.
  function brace(i, yaw, nx, nz, point, blend, grip = 0, turn = blend) {
    const normal = Math.atan2(nx,nz);
    across.set(Math.cos(normal),0,-Math.sin(normal)); forward.set(nx,0,nz);
    hands[i].getWorldQuaternion(localQ);
    const side = nx*Math.cos(yaw)-nz*Math.sin(yaw);
    if (Math.abs(side)>.7) across.multiplyScalar(-.34);
    solveArm(i,point,blend,0,-1.14 + .54 * grip,turn);
    across.set(Math.cos(normal),0,-Math.sin(normal));
    worldQ.setFromAxisAngle(axis.set(0,1,0),normal).multiply(palms[i].frame);
    worldQ.premultiply(parentQ.setFromAxisAngle(across,-Math.PI*.5));
    hands[i].quaternion.slerpQuaternions(localQ,worldQ,turn)
      .premultiply(hands[i].parent.getWorldQuaternion(parentQ).invert());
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
  function gripBar(w, blend) {
    // Swing the shoulders about the wrists, keeping a little elbow flex and
    // room for the head under the bar on both halves of the arc.
    const y = w.poleY + (hasKnuckles ? 0.022 : 0);
    const z = w.poleZ - w.moveSign * (w.poleRadius + (hasKnuckles ? 0.025 : 0));
    upperArms[0].getWorldPosition(hips).lerp(upperArms[1].getWorldPosition(goal), 0.5);
    model.position.y += (y - hangingReach * Math.cos(w.swingAngle) - hips.y) * blend;
    model.position.z += (z + w.moveSign * hangingReach * Math.sin(w.swingAngle) - hips.z) * blend;
    across.set(w.moveSign, 0, 0);
    forward.set(0, 0, w.moveSign);
    for (let i = 0; i < 2; i++) {
      palm.set(w.poleX + (i ? -0.26 : 0.26) * w.moveSign, y, z);
      hands[i].getWorldQuaternion(localQ);
      // The arms already reached for this bar in flight. Keep the hands
      // extended while the torso eases into the load-bearing arc.
      const grip = w.traversalVersion >= 6 ? .92 + .08 * blend : blend;
      solveArm(i, palm, grip, 0, -0.65, grip);
      orientPalm(w, i, grip, localQ, 'bar');
    }
  }
  const reachLimit=armReach.map(length=>length*.935);
  return { pose, hinges, reach, brace, guideArm, gripBar, beginAscent, ladder, explorer, highWall, ascend, palms, armReach, reachLimit, climbWrist, catchHands, orientShoe, rollArm, rollPalm };
}
