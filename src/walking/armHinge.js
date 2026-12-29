import { Quaternion, Vector3 } from 'three';

// Calibrate each side in a relaxed, slightly bent pose. The block hand and
// articulated hand share the same convention for the forearm's long axis.
export function createArmHinge(hand) {
  const elbow = hand.parent, shoulder = elbow.parent;
  const upper = elbow.position.clone().normalize();
  const shaft = hand.position.clone().normalize();
  const lower = shaft.clone().applyQuaternion(elbow.quaternion);
  const hinge = new Vector3().crossVectors(upper, lower).normalize();
  const straight = new Quaternion().setFromUnitVectors(lower, upper).multiply(elbow.quaternion);
  const bend = new Vector3(), cross = new Vector3();
  const rotation = new Quaternion(), local = new Quaternion(), twist = new Quaternion();

  // Apply after a positional solve. Roll the shoulder about the upper arm
  // to put the hinge in the solved bend plane, then flex only on that axis.
  // The signed angle also handles a reversed bend without moving the wrist.
  function align() {
    lower.copy(shaft).applyQuaternion(elbow.quaternion);
    bend.crossVectors(upper, lower);
    const flex = Math.atan2(bend.length(), upper.dot(lower));
    const roll = Math.atan2(upper.dot(cross.crossVectors(hinge, bend)), hinge.dot(bend));
    shoulder.quaternion.multiply(rotation.setFromAxisAngle(upper, roll));
    elbow.quaternion.setFromAxisAngle(hinge, flex).multiply(straight);
  }

  // Factor a local hand rotation in place into forearm roll * wrist swing.
  function split(swing, roll) {
    const d = swing.x * shaft.x + swing.y * shaft.y + swing.z * shaft.z;
    roll.set(shaft.x * d, shaft.y * d, shaft.z * d, swing.w).normalize();
    swing.premultiply(rotation.copy(roll).invert());
  }

  // A world-space palm target can turn without twisting the wrist socket.
  // `grip` remembers the forearm roll and wrist of that target. With `keep`
  // the hand is letting go, and fades what it held instead of chasing on.
  // A `level` grip stays flat on its surface until then, however far that
  // bends the wrist.
  function turn(palm, weight, grip, keep = false) {
    if (!keep) {
      local.copy(palm).premultiply(elbow.getWorldQuaternion(rotation).invert());
      split(local, twist);
    }
    if (grip) {
      if (!keep) {
        // Near a half turn the shorter way changes sides between frames.
        // Keep rolling round the side the motion came from.
        let angle = 2 * Math.atan2(twist.x * shaft.x + twist.y * shaft.y + twist.z * shaft.z, twist.w);
        angle -= 2 * Math.PI * Math.round(angle / (2 * Math.PI));
        if (angle * grip.way < -Math.PI / 3) angle += 2 * Math.PI * grip.way;
        grip.angle = angle;
        grip.wrist.copy(local);
      }
      if (keep || !grip.level) {
        elbow.quaternion.multiply(rotation.setFromAxisAngle(shaft, grip.angle * weight));
        // Stop the wrist short of its range, however flat the floor asks.
        hand.quaternion.slerp(grip.wrist, grip.level ? weight :
          Math.min(keep ? weight * weight : weight, .8 / hand.quaternion.angleTo(grip.wrist)));
        return;
      }
    }
    elbow.quaternion.multiply(rotation.identity().slerp(twist, weight));
    hand.quaternion.slerp(local, weight);
  }

  return { shoulder, elbow, upper, shaft, hinge, straight, align, split, turn };
}
