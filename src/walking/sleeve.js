import { BufferAttribute, Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';

// The rig rolls the palm with one forearm bone, so the whole roll lands on the
// elbow. Past a quarter turn the sleeve wrings to a point there. Helper bones
// lie on the forearm and hold part of that roll back, less and less toward the
// wrist. Only the skin follows them: the solved arm, the palm and the elbow's
// hinge stay as they were.
const SHARES = [0, 1 / 3, 2 / 3], FROM = .08, TO = .86;
const FREE = 1.2, GIVE = .35, FULL = 4.2;
const nameOf = (side, k) => `sleeve_${side}_${k}`;

// The roll the elbow shows for the one the forearm has. Ordinary moves keep
// theirs, and the rest eases into a limit just short of 90 degrees.
export function elbowRoll(roll) {
  const over = Math.abs(roll) - FREE;
  return over <= 0 ? roll : Math.sign(roll) * (FREE + GIVE * (1 - Math.exp(-over / GIVE)));
}

function skinOf(model) {
  let skin;
  model.traverse(node => { if (node.isSkinnedMesh && node.skeleton.bones.some(bone => bone.name === 'forearm_L')) skin ??= node; });
  return skin;
}

// Add the helpers to a freshly loaded character, before it is cloned. A clone
// that nothing drives keeps them at rest, and looks as it did without them.
export function addSleeves(model) {
  const skin = skinOf(model);
  if (!skin || skin.skeleton.bones.some(bone => bone.name === nameOf('L', 0))) return;
  const { skeleton, geometry } = skin, { bones, boneInverses } = skeleton;
  const { position, skinIndex, skinWeight } = geometry.attributes, count = skinIndex.count;
  // Keep the file's own number format. The shoes pick their contact points from
  // the skin, and a rounded weight is enough to make them pick another.
  const copy = source => {
    const out = new BufferAttribute(new source.array.constructor(count * 4), 4, source.normalized);
    for (let v = 0; v < count; v++) for (let k = 0; k < 4; k++) out.setComponent(v, k, source.getComponent(v, k));
    return out;
  };
  const index = copy(skinIndex), weight = copy(skinWeight);
  const point = new Vector3(), shaft = new Vector3(), toBone = new Matrix4();
  for (const side of ['L', 'R']) {
    const forearm = bones.findIndex(bone => bone.name === 'forearm_' + side), first = bones.length;
    const wrist = bones.find(bone => bone.name === 'hand_' + side).position;
    toBone.multiplyMatrices(boneInverses[forearm], skin.bindMatrix);
    shaft.copy(wrist).normalize();
    SHARES.forEach((share, k) => {
      const helper = new Bone();
      helper.name = nameOf(side, k);
      bones[forearm].add(helper);
      bones.push(helper);
      boneInverses.push(boneInverses[forearm].clone());
    });
    for (let v = 0; v < count; v++) {
      let slot = -1, spare = -1;
      for (let k = 0; k < 4; k++) if (!weight.getComponent(v, k)) spare = k;
        else if (index.getComponent(v, k) === forearm) slot = k;
      if (slot < 0) continue;
      const along = point.fromBufferAttribute(position, v).applyMatrix4(toBone).dot(shaft) / wrist.length();
      const place = SHARES.length * Math.min(1, Math.max(0, (along - FROM) / (TO - FROM)));
      const near = Math.floor(place), blend = place - near, held = weight.getComponent(v, slot);
      const bone = k => k < SHARES.length ? first + k : forearm;
      if (!blend || spare < 0) { index.setComponent(v, slot, bone(Math.round(place))); continue; }
      index.setComponent(v, slot, bone(near));
      index.setComponent(v, spare, bone(near + 1));
      weight.setComponent(v, spare, held * blend);
      weight.setComponent(v, slot, held - weight.getComponent(v, spare));
    }
  }
  geometry.setAttribute('skinIndex', index);
  geometry.setAttribute('skinWeight', weight);
  skeleton.init();
}

// Drive the helpers from the pose about to be drawn. The renderer updates each
// skeleton once a frame, after every pose and attachment has settled.
export function driveSleeves(model) {
  const skin = skinOf(model);
  if (!skin) return;
  const { skeleton } = skin, find = name => skeleton.bones.find(bone => bone.name === name);
  const inverse = name => skeleton.boneInverses[skeleton.bones.indexOf(find(name))];
  if (!find(nameOf('L', 0))) return;
  const local = new Quaternion();
  const arms = ['L', 'R'].map(side => {
    // The skin was modelled with this much roll already in it.
    const bind = new Quaternion().setFromRotationMatrix(
      new Matrix4().multiplyMatrices(inverse('upperarm_' + side), inverse('forearm_' + side).clone().invert()));
    return { forearm: find('forearm_' + side), shaft: find('hand_' + side).position.clone().normalize(),
      unbound: bind.invert(), helpers: SHARES.map((share, k) => find(nameOf(side, k))), was: 0 };
  });
  skeleton.update = function update() {
    for (const arm of arms) {
      const { forearm, shaft, helpers } = arm;
      local.copy(forearm.quaternion).premultiply(arm.unbound);
      let roll = 2 * Math.atan2(local.x * shaft.x + local.y * shaft.y + local.z * shaft.z, local.w);
      // Both ways round reach a half turn. Stay on the side the motion came from.
      roll += 2 * Math.PI * Math.round((arm.was - roll) / (2 * Math.PI));
      if (Math.abs(roll) > FULL) roll -= 2 * Math.PI * Math.sign(roll);
      arm.was = roll;
      const spread = roll - elbowRoll(roll);
      helpers.forEach((helper, k) => {
        helper.quaternion.setFromAxisAngle(shaft, -spread * (1 - SHARES[k]));
        helper.updateMatrix();
        helper.matrixWorld.multiplyMatrices(forearm.matrixWorld, helper.matrix);
      });
    }
    Skeleton.prototype.update.call(this);
  };
}
