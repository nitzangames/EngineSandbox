// The walk, jog and run leg motion is approved as it is. Upper body and pelvis
// styling may change around it; these samples keep the feet where they were.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { studioJoints } from '../tools/runner/rig.mjs';
import { movement } from '../tools/runner/movement.mjs';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

// Every eighth frame of 96, left then right: ankle x, y, z in mm, shoe pitch
// and knee flexion in degrees. Sampled before the upper-body pass.
const approved = {
  walk: [
    [[91,104.1,284,-10.4,24.2],[91,93.7,285.5,-7.1,18.8],[91,84,177.2,0,21.6],[91,84,57.2,0,19.1],[91,84,-62.8,0,16.1],[91,84,-182.8,0,15.6],[91,96.9,-296.9,3.7,15.4],[91,154.1,-374.3,22.5,32],[91,210.7,-323.2,39.5,53.5],[91,245.5,-193.1,34.9,69],[91,181.1,-37.1,12.2,58.2],[91,117.4,155.3,-1.6,37.9]],
    [[-91,88.3,-272.2,1.2,15.3],[-91,140,-359.7,17.4,28.6],[-91,195.4,-348.4,36.6,45.5],[-91,245.2,-225.1,38.6,66.7],[-91,202,-79,17.8,62.8],[-91,122.3,109.7,0.1,42.7],[-91,106.4,263.9,-8.3,29.2],[-91,99.5,295.6,-11.9,20.5],[-91,84,206,0,16.4],[-91,84,86,0,17.1],[-91,84,-34,0,17.6],[-91,84,-154,0,20.4]]],
  jog: [
    [[100,118.4,313.1,-5.3,30.2],[100,84,261.5,0,29.1],[100,84,89,0,52],[100,84,-83.5,0,54.9],[100,85,-255.6,0.3,38.4],[100,126.2,-404.7,12.6,13.5],[100,243.3,-453.2,33,48],[100,390.7,-467.5,47.5,78],[100,412.6,-333.8,44.9,101],[100,331.7,-124,30,105.2],[100,208.7,103,12.2,81.1],[100,108.9,267.7,0.8,37.3]],
    [[-100,253.6,-455.7,34.2,50.3],[-100,398.2,-464.6,47.9,79.5],[-100,409.6,-322.4,44.3,101.7],[-100,325,-110.5,28.9,104.6],[-100,201.3,115.7,11.3,79.1],[-100,104.3,274.3,0.5,34.5],[-100,118.5,313.6,-5.4,30.1],[-100,84,251.1,0,30.7],[-100,84,78.6,0,52.4],[-100,84,-93.9,0,54.6],[-100,85.9,-265.5,0.6,37.4],[-100,130.4,-411.3,13.8,14.2]]],
  run: [
    [[100,141.8,385.3,-2.3,28.4],[100,98.7,327.7,-2.6,26.5],[100,84,154.6,0,51.7],[100,84,-55.4,0,59.6],[100,102,-256.9,5.3,49.1],[100,152.5,-427.6,20.1,28.8],[100,299.5,-480.4,38,57.9],[100,449.7,-463.8,52.3,87.7],[100,538,-340.9,56.3,116.8],[100,474.1,-134.6,44.4,128.7],[100,322.8,89.2,23.9,105.3],[100,161.1,292.2,5.7,54.8]],
    [[-100,289.3,-479,37,55.9],[-100,436.6,-467.3,51.7,85.4],[-100,537.9,-352,56.5,115.5],[-100,480.9,-147.7,45.4,128.9],[-100,333.2,75.8,25.2,107.4],[-100,171.2,281.7,6.6,58.5],[-100,141.9,385.4,-1.8,28.4],[-100,101.8,331.1,-3.2,27.4],[-100,84,167.2,0,50.9],[-100,84,-42.8,0,59.8],[-100,99.8,-245.4,4.6,49.6],[-100,147.9,-420.4,19.1,28.6]]],
};

const joints = studioJoints(), byName = new Map(joints.map(j => [j.name,j]));
function world(tracks, frame, name) {
  const { parent, at } = byName.get(name), r = tracks.get(name+'.rotation');
  const q = r ? new Quaternion().fromArray(r, frame*4) : new Quaternion();
  if (!parent) return { p: new Vector3().fromArray(tracks.get(name+'.translation'), frame*3), q };
  const up = world(tracks, frame, parent);
  const p = new Vector3(...at).sub(new Vector3(...byName.get(parent).at)).applyQuaternion(up.q).add(up.p);
  return { p, q: up.q.clone().multiply(q) };
}

for (const [gait, sides] of Object.entries(approved)) {
  test(gait + ' keeps its approved ankle path, shoe pitch and knee bend', t => {
    const { tracks } = movement(gait, joints);
    const worst = { ankle: 0, pitch: 0, knee: 0 };
    for (const [i, side] of ['L','R'].entries()) for (const [k, [x,y,z,pitch,knee]] of sides[i].entries()) {
      const foot = world(tracks, k*8, 'foot_'+side), calf = world(tracks, k*8, 'calf_'+side).p;
      const hip = world(tracks, k*8, 'thigh_'+side).p;
      const shoe = new Vector3(0,0,1).applyQuaternion(foot.q);
      const flex = calf.clone().sub(hip).angleTo(foot.p.clone().sub(calf)) * 180 / Math.PI;
      worst.ankle = Math.max(worst.ankle, foot.p.distanceTo(new Vector3(x,y,z).divideScalar(1000)) * 1000);
      worst.pitch = Math.max(worst.pitch, Math.abs(Math.asin(-shoe.y) * 180 / Math.PI - pitch));
      worst.knee = Math.max(worst.knee, Math.abs(flex - knee));
    }
    t.diagnostic('ankle ' + worst.ankle.toFixed(2) + ' mm, shoe ' + worst.pitch.toFixed(2)
      + ' deg, knee ' + worst.knee.toFixed(1) + ' deg');
    assert.ok(worst.ankle < 3, 'ankle left its path by ' + worst.ankle + ' mm');
    assert.ok(worst.pitch < 1, 'shoe pitch moved ' + worst.pitch + ' degrees');
    assert.ok(worst.knee <= 6.05, 'knee moved ' + worst.knee + ' degrees');
  });
}

test('the ribs turn against the hips and the hips drop on the swinging side', () => {
  for (const gait of ['walk','jog','run','strafe-left','strafe-right','backpedal']) {
    const { tracks, times } = movement(gait, joints);
    let against = 0, turning = 0, low = 0, high = 0;
    for (let frame = 0; frame < times.length-1; frame++) {
      const hips = new Vector3(1,0,0).applyQuaternion(world(tracks, frame, 'hips').q);
      const ribs = new Vector3(1,0,0).applyQuaternion(world(tracks, frame, 'chest').q);
      turning += Math.abs(hips.z * ribs.z);
      against -= hips.z * ribs.z;
      low = Math.min(low, hips.y);
      high = Math.max(high, hips.y);
    }
    assert.ok(against > .6*turning, gait + ' twists its ribs with its hips');
    assert.ok(Math.asin(high) - Math.asin(low) > .09, gait + ' carries a level pelvis');
  }
});

// The tracks above are not the last word: the pose seats the shoes and lowers
// the hips after them. These knee bends, left and right, are what is shown in a
// steady gait on flat ground. The walk's ticks span the middle of a stance.
const shown = {
  walk: { 72: [14.263, 66.615], 73: [14.315, 64.062], 74: [14.431, 60.917], 75: [14.581, 57.342], 76: [14.724, 53.428] },
  jog: { 60: [71.321, 19.391], 70: [98.894, 48.006], 80: [29.082, 53.823] },
  sprint: { 70: [49.352, 124.516], 80: [92.529, 19.913] },
};

test('a steady walk, jog and sprint show the approved knees on flat ground', async () => {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(runnerFile, true);
  const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const legs = ['L', 'R'].map(side => ['thigh_', 'calf_', 'foot_'].map(n => actor.model.getObjectByName(n + side)));
  for (const [gait, ticks] of Object.entries(shown)) {
    const last = Math.max(...Object.keys(ticks).map(Number));
    actor.releaseContacts();
    playRoute(gait, (tick, w, surfaces) => {
      actor.pose(w, STEP, surfaces);
      actor.model.updateMatrixWorld(true);
      for (const [i, [hip, knee, foot]] of (ticks[tick] ? legs.entries() : [])) {
        const k = knee.getWorldPosition(new Vector3());
        const flex = k.clone().sub(hip.getWorldPosition(new Vector3()))
          .angleTo(foot.getWorldPosition(new Vector3()).sub(k)) * 180 / Math.PI;
        assert.ok(Math.abs(flex - ticks[tick][i]) < .05,
          `${gait} t${tick} ${i ? 'right' : 'left'} knee ${flex.toFixed(2)} for ${ticks[tick][i]}`);
      }
      return tick < last;
    });
  }
});

// The jump and leap takes may rekey an arm, not how a hand sits in its cuff.
// Approved hand turns, left then right, at four frames of each take.
const hands = {
  jump: [[[0.00445, -0.00021, 0.0473, 0.99887], [0.00138, -0.00006, 0.04281, 0.99908], [-0.02008, 0.00023, 0.01139, 0.99973], [-0.01925, 0.00024, 0.0126, 0.99974]],
    [[0.00536, -0.00002, 0.00366, 0.99998], [-0.0011, -0.00001, -0.00581, 0.99998], [-0.03074, -0.00152, -0.04923, 0.99831], [-0.02574, -0.00108, -0.0419, 0.99879]]],
  leap: [[[-0.01018, 0.00026, 0.02589, 0.99961], [-0.01977, 0.00023, 0.01185, 0.99973], [-0.03316, -0.00026, -0.00776, 0.99942], [-0.02579, 0.00008, 0.00303, 0.99966]],
    [[-0.00965, -0.00018, -0.01833, 0.99979], [0.00154, 0, -0.00194, 1], [0.01241, -0.00017, 0.01398, 0.99983], [0.00794, -0.00006, 0.00743, 0.99994]]],
};

test('the jump and leap takes keep the approved hand turns', async () => {
  for (const [take, sides] of Object.entries(hands)) {
    const { animations } = await loadWalkerRig({ path: `public/characters/${take}.glb`, withMesh: false });
    for (const [i, side] of ['L', 'R'].entries()) {
      const { values } = animations[0].tracks.find(t => t.name === `hand_${side}.quaternion`);
      for (const [j, frame] of [12, 20, 32, 48].entries()) {
        const turn = new Quaternion().fromArray(values, frame * 4);
        const off = turn.angleTo(new Quaternion(...sides[i][j]).normalize()) * 180 / Math.PI;
        assert.ok(off < .1, `${take} hand_${side} frame ${frame} is ${off.toFixed(2)} deg off`);
      }
    }
  }
});
