import { Matrix4, Quaternion, Vector3, MathUtils } from 'three';

// A solver that picks the other elbow side, forearm roll or swing direction
// moves an arm in one tick as no motion does: further than it ever should, and
// nowhere near where its last step was taking it. Catch that on the finished
// pose and fade from what was shown. Rates, so every frame rate agrees.
const FADE = .12, TURN = .75 * 60, MOVE = .24 * 60;
// A jump is the same size at any frame rate, so a short frame still allows a
// sixtieth's worth. A long one allows its own.
const TICK = 1 / 60;
// Metres a second no body travels, so the root was placed somewhere else.
const TRAVEL = 100;
// No move at all is this much faster than the shortest jump.
const CAP = 1.85;
// The most one tick may show while a fade is running.
const FAST = .66 * 60, LONG = .21 * 60;
// A palm turned less than this is still on the same contact.
const HELD = .35;
// What jumped. Only that is faded, so a spin leaves the hand on its contact.
const PLACE = 1, ELBOW = 2, PALM = 4, ALL = 7;
const wrap = angle => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));
const ease = age => 1 - MathUtils.smoothstep(age, 0, 1);

// Everything is measured and solved in the chest frame, straight from the
// local transforms of chest > collar > upper arm > forearm > hand.
export function createArmNet(model, arms, hands) {
  // Where the hand holds things: the middle knuckle, or the same on a block hand.
  const knuckles = hands.map((hand, i) => {
    const finger = hand.children.find(f => f.name.startsWith('middle_01'));
    return finger ? finger.position.clone() : arms[i].shaft.clone().multiplyScalar(.077);
  });
  // grip is the knuckle seen from the shoulder; line and span are the wrist.
  const pose = () => ({ grip: new Vector3(), far: 0, hand: new Vector3(), line: new Vector3(), span: 0, normal: new Vector3(),
    upper: new Quaternion(), lower: new Quaternion(), turn: new Quaternion(), wrist: new Quaternion(), roll: 0 });
  const keep = (from, out) => {
    out.grip.copy(from.grip);
    out.far = from.far;
    out.hand.copy(from.hand);
    out.line.copy(from.line);
    out.span = from.span;
    out.normal.copy(from.normal);
    out.upper.copy(from.upper);
    out.lower.copy(from.lower);
    out.turn.copy(from.turn);
    out.wrist.copy(from.wrist);
    out.roll = from.roll;
  };
  const raw = hands.map(pose), seen = hands.map(pose), shown = hands.map(pose), now = pose();
  // The captured difference: the line and length from shoulder to knuckle, the
  // elbow side about the arm, and the palm. A palm that hardly turned stays where
  // it is on its contact. One that did fades as forearm roll and wrist, so
  // the wrist never bends further than it does at either end.
  const swing = hands.map(() => new Quaternion()), turn = hands.map(() => new Quaternion());
  const bent = hands.map(() => new Quaternion()), rolled = new Float64Array(2), loose = new Uint8Array(2);
  const stretch = new Float64Array(2), swivel = new Float64Array(2);
  // How far through its fade each arm is, how far its hand is off the gun, and
  // which arms caught a jump on this tick. A hand never drifts off a gun again
  // once it has begun to close on it.
  const age = new Float64Array(2).fill(1), off = new Float64Array(2).fill(1), caught = new Uint8Array(2);
  const root = new Vector3(), ahead = new Vector3(), guess = new Quaternion();
  // The solvers' last step on each arm, to tell a jump from a fast move.
  const drift = hands.map(() => new Vector3()), rates = hands.map(() => [new Quaternion(), new Quaternion(), new Quaternion()]);
  const parts = ['upper', 'lower', 'turn'];
  let lastDt = 0, lastDraw = 0;
  const shoulder = new Vector3(), elbow = new Vector3(), upperQ = new Quaternion(), lowerQ = new Quaternion();
  const collarQ = new Quaternion(), line = new Vector3(), normal = new Vector3();
  const upper = new Vector3(), lower = new Vector3(), bend = new Vector3(), side = new Vector3();
  const from = new Vector3(), to = new Vector3();
  const rotation = new Quaternion(), local = new Quaternion(), wrist = new Quaternion();
  const roll = new Quaternion(), kept = new Quaternion(), goalTurn = new Quaternion();
  const held = new Vector3(), wristAt = new Vector3();
  const basis = new Matrix4(), frame = new Quaternion();
  // The arm as the solvers left it, while a fade writes over it.
  const sampled = [new Quaternion(), new Quaternion(), new Quaternion()];
  const prior = pose(), palmAt = new Quaternion();
  const restore = i => {
    arms[i].shoulder.quaternion.copy(sampled[0]);
    arms[i].elbow.quaternion.copy(sampled[1]);
    hands[i].quaternion.copy(sampled[2]);
  };
  let known = false;

  function measure(i, out) {
    const { shoulder: bone, elbow: forearm, hinge } = arms[i], collar = bone.parent, hand = hands[i];
    collarQ.copy(collar.quaternion);
    shoulder.copy(bone.position).applyQuaternion(collarQ).add(collar.position);
    upperQ.copy(collarQ).multiply(bone.quaternion);
    elbow.copy(forearm.position).applyQuaternion(upperQ).add(shoulder);
    lowerQ.copy(upperQ).multiply(forearm.quaternion);
    out.hand.copy(hand.position).applyQuaternion(lowerQ).add(elbow);
    out.turn.copy(lowerQ).multiply(hand.quaternion);
    out.wrist.copy(hand.quaternion);
    const q = forearm.quaternion, axis = arms[i].shaft;
    out.roll = wrap(2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w));
    out.upper.copy(upperQ);
    out.lower.copy(lowerQ);
    out.line.subVectors(out.hand, shoulder);
    out.span = out.line.length();
    out.line.divideScalar(out.span || 1);
    out.grip.copy(knuckles[i]).applyQuaternion(out.turn).add(out.hand).sub(shoulder);
    out.far = out.grip.length();
    out.grip.divideScalar(out.far || 1);
    // The hinge says which way the elbow points, even with the arm straight.
    out.normal.copy(hinge).applyQuaternion(upperQ);
  }

  // Take an arm's elbow side along the share of the swing still to fade, then
  // the little way left onto line. Going straight from one line to the other
  // has no steady way round when they point nearly opposite ways.
  function carry(i, arm, left, onto, out) {
    out.copy(arm.normal).addScaledVector(arm.line, -arm.normal.dot(arm.line));
    rotation.identity().slerp(swing[i], left);
    out.applyQuaternion(rotation);
    side.copy(arm.line).applyQuaternion(rotation);
    return out.applyQuaternion(rotation.setFromUnitVectors(side, onto));
  }

  // The turn about the shown line from there to the shown elbow side.
  function swivelBetween(i, next, shownArm) {
    carry(i, next, 1, shownArm.line, from);
    to.copy(shownArm.normal).addScaledVector(shownArm.line, -shownArm.normal.dot(shownArm.line));
    return Math.atan2(shownArm.line.dot(side.crossVectors(from, to)), from.dot(to));
  }

  function frameOf(x, y, out) {
    side.copy(y).addScaledVector(x, -y.dot(x)).normalize();
    return out.setFromRotationMatrix(basis.makeBasis(x, side, bend.crossVectors(x, side)));
  }

  // Solve the two bones for a wrist place. The elbow keeps the share of its
  // side still to be faded, and the palm turns on the forearm.
  function solve(i, left, turned, palm) {
    const { shoulder: bone, elbow: forearm, hinge, split } = arms[i];
    measure(i, now);
    upper.subVectors(elbow, shoulder);
    lower.subVectors(now.hand, elbow);
    const a = upper.length(), b = lower.length();
    // Round the shoulder, not straight across, so the arm never folds into it.
    held.copy(now.grip).applyQuaternion(rotation.identity().slerp(swing[i], left))
      .multiplyScalar(now.far + stretch[i] * left);
    line.copy(held).sub(wristAt.copy(knuckles[i]).applyQuaternion(palm));
    const reach = MathUtils.clamp(line.length(), Math.abs(a - b) + 1e-4, a + b - 1e-6);
    line.normalize();
    if (Math.abs(reach - now.span) > 1e-6) {
      upper.divideScalar(a);
      lower.divideScalar(b);
      bend.crossVectors(upper, lower);
      const sine = bend.length(), flex = Math.atan2(sine, upper.dot(lower));
      if (sine > 1e-4) bend.divideScalar(sine); else bend.copy(now.normal);
      const wanted = Math.acos(MathUtils.clamp((reach * reach - a * a - b * b) / (2 * a * b), -1, 1));
      bend.applyQuaternion(rotation.copy(upperQ).invert());
      forearm.quaternion.premultiply(rotation.setFromAxisAngle(bend, wanted - flex));
    }
    carry(i, now, left, line, normal).applyQuaternion(rotation.setFromAxisAngle(line, swivel[i] * turned));
    // Where the bent arm reaches now, before the shoulder carries it over.
    lowerQ.copy(upperQ).multiply(forearm.quaternion);
    to.copy(hands[i].position).applyQuaternion(lowerQ).add(elbow).sub(shoulder).normalize();
    frameOf(to, now.normal, frame).invert();
    frameOf(line, normal, rotation).multiply(frame);
    bone.quaternion.copy(collarQ).invert().multiply(rotation).multiply(upperQ);
    if (loose[i]) {
      forearm.quaternion.multiply(rotation.setFromAxisAngle(arms[i].shaft, rolled[i] * left));
      hands[i].quaternion.premultiply(rotation.identity().slerp(bent[i], left));
      return;
    }
    // The palm turn rides on the forearm. The wrist keeps the new pose's own.
    lowerQ.copy(collarQ).multiply(bone.quaternion).multiply(forearm.quaternion);
    local.copy(lowerQ).invert().multiply(palm);
    split(local, roll);
    wrist.copy(hands[i].quaternion);
    split(wrist, kept);
    forearm.quaternion.multiply(roll).multiply(goalTurn.copy(kept).invert());
    hands[i].quaternion.copy(kept).multiply(local);
  }

  // Show the arm between the new pose and the shown one. Nothing changes as
  // the differences reach zero. left is the hand's share, turned the elbow's.
  function apply(i, left, turned) {
    goalTurn.identity().slerp(turn[i], left);
    palmAt.copy(goalTurn).multiply(raw[i].turn);
    solve(i, left, turned, palmAt);
    measure(i, shown[i]);
    // Forearm roll and wrist lead the palm somewhere a little different. Solve
    // once more for that, so the knuckle stays on what it holds.
    if (loose[i]) {
      palmAt.copy(shown[i].turn);
      restore(i);
      solve(i, left, turned, palmAt);
      measure(i, shown[i]);
    }
  }

  // Take the difference from a solve to what is shown, ready to fade out. A part
  // that did not jump keeps only what was left of the last fade.
  function capture(i, next, from, what) {
    const turned = ease(age[i]), left = turned * off[i];
    if (what & PLACE) {
      swing[i].setFromUnitVectors(next.grip, from.grip);
      stretch[i] = from.far - next.far;
    } else {
      swing[i].copy(rotation.identity().slerp(swing[i], left));
      stretch[i] *= left;
    }
    swivel[i] = what & (PLACE | ELBOW) ? swivelBetween(i, next, from) : swivel[i] * turned;
    // A hand that moves takes its palm with it, wrist and all.
    if (what & (PLACE | PALM)) {
      turn[i].copy(from.turn).multiply(rotation.copy(next.turn).invert());
      bent[i].copy(from.wrist).multiply(rotation.copy(next.wrist).invert());
      rolled[i] = wrap(from.roll - next.roll);
      loose[i] = what & PLACE || from.turn.angleTo(next.turn) > HELD ? 1 : 0;
    } else {
      turn[i].copy(rotation.identity().slerp(turn[i], left));
      bent[i].copy(rotation.identity().slerp(bent[i], left));
      rolled[i] *= left;
      if (!left) loose[i] = 0;
    }
    age[i] = 0;
    off[i] = 1;
  }

  // The fade and the arm's own motion can add up to a jump of their own.
  // Then show only as much of this step as one tick allows.
  function limit(i, step) {
    const to = shown[i];
    const far = to.hand.distanceTo(prior.hand) / (LONG * step);
    const spun = Math.max(to.upper.angleTo(prior.upper), to.lower.angleTo(prior.lower), to.turn.angleTo(prior.turn)) / (FAST * step);
    if (!(far > 1 || spun > 1)) return;
    if (far > 1) {
      const share = 1 / far;
      to.grip.sub(prior.grip).multiplyScalar(share).add(prior.grip).normalize();
      to.far = prior.far + (to.far - prior.far) * share;
      to.line.sub(prior.line).multiplyScalar(share).add(prior.line).normalize();
    }
    const share = Math.min(1, 1 / Math.max(far, spun));
    to.normal.sub(prior.normal).multiplyScalar(share).add(prior.normal).normalize();
    to.turn.copy(rotation.slerpQuaternions(prior.turn, to.turn, share));
    to.wrist.copy(rotation.slerpQuaternions(prior.wrist, to.wrist, share));
    to.roll = prior.roll + wrap(to.roll - prior.roll) * share;
    // apply() reads the sampled joints again, so put them back first.
    restore(i);
    capture(i, raw[i], to, ALL);
    apply(i, 1, 1);
  }

  function reset() {
    known = false;
    age.fill(1);
    off.fill(1);
    caught.fill(0);
    lastDt = lastDraw = 0;
    for (let i = 0; i < hands.length; i++) {
      drift[i].set(0, 0, 0);
      for (const q of rates[i]) q.identity();
    }
  }

  // Compare each part with the last tick's solve, and remember this step. A
  // fast move carries on from the last one. During a fade the arm is not on its
  // own path, and a weapon on its way out or back spins the roll for several
  // ticks, so there any long step is caught.
  function jumped(i, next, was, step, scale, strict) {
    const fading = strict || age[i] < 1;
    held.copy(next.grip).multiplyScalar(next.far);
    wristAt.copy(was.grip).multiplyScalar(was.far);
    const moved = held.distanceTo(wristAt);
    let found = moved > MOVE * step && (fading || moved > CAP * MOVE * step ||
      held.distanceTo(ahead.copy(wristAt).addScaledVector(drift[i], scale)) > MOVE * step) ? PLACE : 0;
    drift[i].subVectors(held, wristAt);
    for (let k = 0; k < parts.length; k++) {
      const to = next[parts[k]], from = was[parts[k]], rate = rates[i][k];
      const angle = to.angleTo(from);
      if (angle > TURN * step && (fading || angle > CAP * TURN * step ||
          to.angleTo(guess.identity().slerp(rate, scale).multiply(from)) > TURN * step)) found |= parts[k] === 'turn' ? PALM : ELBOW;
      rate.copy(from).invert().premultiply(to);
    }
    return found;
  }

  // Call once on the finished pose. A paused tick keeps what was on show.
  // onGun says how firmly each hand follows a gun, from 0 to 1.
  function catchJumps(dt, draw = 0, onGun, planted = false) {
    const handling = draw !== lastDraw;
    if (dt > 0) {
      lastDraw = draw;
      if (known && root.distanceTo(model.position) > .5 + TRAVEL * dt) reset();
      root.copy(model.position);
    }
    const step = Math.max(dt, TICK);
    for (let i = 0; i < hands.length; i++) {
      const free = 1 - (onGun ? onGun[i] : 0);
      measure(i, raw[i]);
      if (dt > 0) {
        const was = seen[i], next = raw[i];
        // Against the last pose the solvers gave, so a fade never retriggers.
        let what = known ? jumped(i, next, was, step, lastDt ? dt / lastDt : 0, handling) : 0;
        // A planted hand keeps its own solve, unless it is taking out a gun.
        if (planted && !handling || free < .01) what &= ELBOW;
        caught[i] = what ? 1 : 0;
        if (what) capture(i, next, shown[i], what);
        off[i] = Math.min(off[i], free);
        keep(next, was);
        age[i] = Math.min(1, age[i] + dt / FADE);
      }
      if (age[i] < 1) {
        keep(shown[i], prior);
        const bone = arms[i].shoulder, forearm = arms[i].elbow;
        sampled[0].copy(bone.quaternion);
        sampled[1].copy(forearm.quaternion);
        sampled[2].copy(hands[i].quaternion);
        const turned = ease(age[i]);
        apply(i, turned * off[i], turned);
        if (dt > 0 && (!planted || handling) && free === 1) limit(i, dt);
      } else if (dt > 0 || !known) keep(raw[i], shown[i]);
    }
    if (dt > 0) { known = true; lastDt = dt; }
  }
  catchJumps.reset = reset;
  // A blend that starts from the pose on screen already carries what is left of
  // a fade. Go on from that pose, or the same difference is added twice.
  catchJumps.adopt = () => {
    for (let i = 0; known && i < hands.length; i++) keep(shown[i], seen[i]);
    age.fill(1);
    off.fill(1);
  };
  catchJumps.fading = () => age[0] < 1 || age[1] < 1;
  catchJumps.caught = caught;
  return catchJumps;
}
