import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
let made;
const makeActor = async () => {
  made ??= (async () => {
    const rig = await load(runnerFile, true);
    const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
    return createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  })();
  return made;
};

// Every tick of a route, in the body's own frame: right, up and forward.
async function play(route) {
  const actor = await makeActor(), ticks = [];
  actor.releaseContacts();
  const bone = n => actor.model.getObjectByName(n);
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw);
    const local = v => {
      const x = v.x - w.x, z = v.z - w.z;
      return new Vector3(-x * c + z * s, v.y - w.groundY - w.y, x * s + z * c);
    };
    const at = n => local(bone(n).getWorldPosition(new Vector3()));
    const grip = actor.grip;
    const along = new Vector3(0, 0, -1).applyQuaternion(grip.rotation);
    ticks[tick] = { item: carry.item, draw: carry.draw, speed: w.speed, run: w.run, gun: local(grip.position),
      along: new Vector3(-along.x * c + along.z * s, along.y, along.x * s + along.z * c),
      right: at('middle_01_R'), left: at('middle_01_L'), shoulder: at('upperarm_R'),
      toeL: at('toe_L'), toeR: at('toe_R') };
  });
  return ticks;
}

test('long guns come off the back and go home without a jump', async () => {
  for (const route of ['shotgun', 'rocket']) {
    const t = await play(route);
    // Draw, holster and draw again. The old sling let-down covered half a metre in one tick.
    for (let i = 13; i <= 105; i++) {
      if (t[i].item !== t[i - 1].item) continue;
      const move = t[i].gun.distanceTo(t[i - 1].gun), turn = t[i].along.angleTo(t[i - 1].along);
      assert.ok(move < .25, route + ' tick ' + i + ' moves the gun ' + move.toFixed(3) + ' m');
      assert.ok(turn < .62, route + ' tick ' + i + ' turns the gun ' + turn.toFixed(2) + ' rad');
    }
  }
});

test('a holstered pistol goes down the thigh in the hand', async () => {
  const t = await play('pistol');
  for (let i = 50; i <= 60; i++) {
    const hand = t[i].right.distanceTo(t[i].gun), out = t[i].gun.x;
    assert.ok(hand < .09, 'tick ' + i + ' the hand is ' + hand.toFixed(3) + ' m off the gun');
    assert.ok(out < .34, 'tick ' + i + ' the gun swings ' + out.toFixed(3) + ' m out to the side');
  }
});

test('a sprinter pumps the free arm and takes the pistol up again on slowing', async () => {
  const t = await play('sprint-armed');
  let apart = 0, low = Infinity, high = -Infinity;
  for (let i = 40; i <= 88; i++) {
    apart = Math.max(apart, t[i].left.distanceTo(t[i].gun));
    low = Math.min(low, t[i].left.z);
    high = Math.max(high, t[i].left.z);
  }
  assert.ok(apart > .3, 'the second hand stays ' + apart.toFixed(3) + ' m from the gun');
  assert.ok(high - low > .3, 'the free arm swings ' + (high - low).toFixed(3) + ' m');
  assert.ok(t[120].left.distanceTo(t[120].gun) < .13, 'the second hand does not come back');
});

test('the launcher rides on the shoulder at a run', async () => {
  const t = await play('rocket');
  for (let i = 350; i <= 388; i++) {
    const { gun, along, shoulder } = t[i];
    const offset = shoulder.clone().sub(gun);
    const gap = offset.addScaledVector(along, -offset.dot(along)).length();
    assert.ok(gap < .22, 'tick ' + i + ' the tube is ' + gap.toFixed(3) + ' m off the shoulder');
  }
});

test('the port arms pose does not flip the muzzle on a start or a reversal', async () => {
  const t = await play('reverse-armed');
  for (let i = 45; i <= 150; i++) {
    const step = Math.abs(Math.asin(t[i].along.y) - Math.asin(t[i - 1].along.y));
    assert.ok(step < .2, 'tick ' + i + ' the muzzle jumps ' + step.toFixed(3) + ' rad');
  }
});

test('an armed turn in place steps the feet round', async () => {
  const t = await play('turn-armed');
  // A quarter turn each way. The shoes keep up and never cross under the body.
  for (let i = 8; i <= 116; i++) {
    const stance = t[i].toeR.x - t[i].toeL.x;
    assert.ok(stance > 0, 'tick ' + i + ' the feet cross by ' + (-stance).toFixed(3) + ' m');
  }
});
