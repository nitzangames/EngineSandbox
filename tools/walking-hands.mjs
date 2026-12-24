// Author local rotations on the studio rig. Palm +Y runs wrist to knuckles,
// +Z points to the thumb, and the pad normal is mirrored across the two hands.
import { Matrix4, Quaternion, Vector3 } from 'three';

const digits = [
  { name: 'index',  fan: 0.07, bends: [22, 32, 14] },
  { name: 'middle', fan: 0.00, bends: [30, 37, 17] },
  { name: 'ring',   fan: -0.05, bends: [36, 42, 20] },
  { name: 'pinky',  fan: -0.11, bends: [41, 47, 23] }
];
const rad = Math.PI / 180;
const worldRotation = bone => bone.getWorldQuaternion(new Quaternion());
const worldPosition = bone => bone.getWorldPosition(new Vector3());
function setWorldRotation(bone, rotation) {
  bone.quaternion.copy(worldRotation(bone.parent).invert().multiply(rotation));
}

export function handRig(scene, side) {
  const joint = name => scene.getObjectByName(name + '_' + side);
  const sign = side === 'L' ? 1 : -1;
  const wrist = joint('hand'), forearm = joint('forearm');
  const fingers = [...digits.map(d => d.name), 'thumb'].flatMap(digit =>
    ['01', '02', '03'].map(link => joint(digit + '_' + link)));

  function pose(direction, swing, recoil, shareRoll) {
    const long = direction.clone().normalize();
    const palm = new Vector3(-sign, 0, -0.10 - 0.23 * swing);
    palm.addScaledVector(long, -palm.dot(long)).normalize();
    // Carry pronation along the forearm so wrist and sleeve meet cleanly.
    if (shareRoll) {
      const shaft = worldPosition(wrist).sub(worldPosition(forearm)).normalize();
      const previous = new Vector3(sign, 0, 0).applyQuaternion(worldRotation(wrist));
      previous.addScaledVector(shaft, -previous.dot(shaft)).normalize();
      const desired = palm.clone().addScaledVector(shaft, -palm.dot(shaft)).normalize();
      const turn = Math.atan2(shaft.dot(previous.clone().cross(desired)), previous.dot(desired));
      const roll = new Quaternion().setFromAxisAngle(shaft, Math.max(-0.55, Math.min(0.55, turn * 0.60)));
      setWorldRotation(forearm, roll.multiply(worldRotation(forearm)));
    }
    const x = palm.multiplyScalar(sign);
    const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, long, x.clone().cross(long)));
    setWorldRotation(wrist, rotation);

    function pointLink(bone, localDirection) {
      const q = worldRotation(bone);
      const current = new Vector3(0, 1, 0).applyQuaternion(q);
      const desired = localDirection.normalize().applyQuaternion(rotation);
      setWorldRotation(bone, new Quaternion().setFromUnitVectors(current, desired).multiply(q));
    }
    for (const digit of digits) {
      let bend = 0;
      for (let j = 0; j < 3; j++) {
        // Each knuckle inherits the previous one's curl. The passive movement
        // is strongest at the fingertips, and is only a few degrees per joint.
        bend += digit.bends[j] * (1 + 0.10 * recoil) * rad;
        pointLink(joint(digit.name + '_0' + (j + 1)),
          new Vector3(sign * Math.sin(bend), Math.cos(bend), digit.fan * Math.cos(bend)));
      }
    }
    // The thumb rests beside the index knuckle, with a separate opposition axis.
    pointLink(joint('thumb_01'), new Vector3(sign * 0.20, 0.80, 0.50));
    pointLink(joint('thumb_02'), new Vector3(sign * 0.26, 0.96, 0.14));
    pointLink(joint('thumb_03'), new Vector3(sign * (0.35 + 0.04 * recoil), 0.94, -0.09));
  }
  return { names: [wrist, ...fingers].map(b => b.name), pose };
}
