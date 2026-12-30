import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { createWalker, STEP } from '../src/walking/controller.js';
import { STEP_VAULT, VAULT_END } from '../src/walking/vault.js';
import { playRoute } from './routes.js';
import { groundAt, studioGround } from '../src/walking/ground.js';

// Where the feet and hips go at a run start, at take-off and after a step.
const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
const rig = await load(runnerFile, true);
const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
const actor = createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
const named = name => actor.model.getObjectByName(name);
const hips = named('hips');
const legs = ['L', 'R'].map(side => ['thigh_', 'calf_', 'foot_', 'toe_'].map(n => named(n + side)));

function trace(route, last) {
  const ticks = [];
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    if (tick >= 0) ticks[tick] = {
      hips: hips.getWorldPosition(new Vector3()).y - w.groundY - w.y,
      feet: legs.map(bones => {
        const [hip, knee, ankle, toe] = bones.map(b => b.getWorldPosition(new Vector3()));
        return { toe, bend: knee.clone().sub(hip).angleTo(ankle.clone().sub(knee)) * 180 / Math.PI, floor: toe.y - w.groundY };
      })
    };
    return tick < last;
  });
  return ticks;
}

test('the take-off foot steps out to its mark without skating along the floor', () => {
  const t = trace('jump-run', 56);
  for (let i = 46; i <= 56; i++) for (let side = 0; side < 2; side++) {
    const a = t[i - 1].feet[side], b = t[i].feet[side];
    const slid = Math.hypot(b.toe.x - a.toe.x, b.toe.z - a.toe.z);
    assert.ok(slid < .05 || b.floor > .06, `toe ${side} skates ${(slid * 100).toFixed(1)} cm at t${i}`);
  }
});

test('the push-off leg of a run start extends and leaves without snapping back', () => {
  const t = trace('jump-run', 32);
  for (let i = 22; i <= 32; i++) {
    const bend = k => t[k].feet[1].bend, turn = Math.abs(bend(i) - 2 * bend(i - 1) + bend(i - 2));
    assert.ok(turn < 14, `right knee changes speed by ${turn.toFixed(1)} deg at t${i}`);
  }
});

test('walking on from a step, the hips do not sink after the shoe left behind', () => {
  const t = trace('step', 100);
  for (let i = 80; i <= 100; i++)
    assert.ok(t[i].hips > .76, `hips sink to ${t[i].hips.toFixed(3)} m at t${i}`);
});

// Every vertex of each shoe, to see what it stands on and what it runs into.
const mesh = actor.model.getObjectByName('studio-runner');
actor.releaseContacts();
actor.model.updateMatrixWorld(true);
const soles = [[], []], point = new Vector3();
const ankles = actor.feet.map(f => f.ankle.getWorldPosition(new Vector3()));
for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
  mesh.localToWorld(mesh.getVertexPosition(i, point));
  if (point.y < .12) soles[Math.abs(point.x - ankles[0].x) < Math.abs(point.x - ankles[1].x) ? 0 : 1].push(i);
}

// Per tick and shoe: its height over the tread under its ball, and how far any
// point of it has gone into a step (the shorter way out of it).
function onTreads(route, seen) {
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    if (tick < 0) return;
    for (const [side, foot] of actor.feet.entries()) {
      const ankle = foot.ankle.getWorldPosition(new Vector3()), toe = foot.toe.getWorldPosition(new Vector3());
      const ball = toe.sub(ankle).setY(0).setLength(.13).add(ankle);
      const tread = groundAt(ball.x, ball.z, surfaces);
      let height = Infinity, into = 0;
      for (const id of soles[side]) {
        mesh.localToWorld(mesh.getVertexPosition(id, point));
        const top = groundAt(point.x, point.z, surfaces);
        if (top <= tread + .01) height = Math.min(height, point.y - tread);
        let depth = 0;
        while (depth < top - point.y && depth < .2 && groundAt(point.x, point.z - depth, surfaces) > point.y + .004 &&
          groundAt(point.x, point.z + depth, surfaces) > point.y + .004) depth += .002;
        into = Math.max(into, depth);
      }
      seen(tick, side, foot.planted && foot.influence > .995 && !w.y, height, into);
    }
  });
}

test('on a flight the support shoe stands on the tread under its ball and no shoe runs into a step', () => {
  for (const route of ['stairs-up', 'stairs-down']) {
    let support = 0;
    onTreads(route, (tick, side, standing, height, into) => {
      assert.ok(into < .022, `${route}: shoe ${side} is ${(into * 100).toFixed(1)} cm into a step at t${tick}`);
      if (!standing) return;
      support++;
      assert.ok(height < .015, `${route}: shoe ${side} hovers ${(height * 100).toFixed(1)} cm at t${tick}`);
    });
    assert.ok(support > 60, `${route}: ${support} support ticks`);
  }
});

test('landing on a step from its side, the shoe comes down onto it and stays', () => {
  onTreads('step', (tick, side, standing, height) => {
    if (standing && tick >= 74 && tick <= 90)
      assert.ok(height < .015, `shoe ${side} hovers ${(height * 100).toFixed(1)} cm at t${tick}`);
  });
});

test('coming to rest, a shoe part way through a step is not stopped dead', () => {
  for (const route of ['jog', 'crouch']) {
    actor.releaseContacts();
    const at = [[], []];
    playRoute(route, (tick, w, surfaces, carry) => {
      actor.pose(w, STEP, surfaces, carry);
      actor.model.updateMatrixWorld(true);
      actor.feet.forEach((foot, side) => {
        const p = foot.ankle.getWorldPosition(new Vector3()).sub(new Vector3(w.x, 0, w.z));
        const last = at[side];
        if (tick > 2 && w.speed < .3) {
          const jerk = Math.hypot(p.x - 2 * last[1].x + last[0].x, p.z - 2 * last[1].z + last[0].z);
          assert.ok(jerk < .05, `${route}: ankle ${side} changes speed by ${(jerk * 100).toFixed(1)} cm/tick at t${tick}`);
        }
        at[side] = [last[1], p];
      });
      return true;
    });
  }
});

// Just after a step up the stride clock can all but stand while the body moves
// on, leaving the planted shoe behind the gait.
test('setting off on a step, a planted shoe steps forward instead of dragging', async () => {
  const dummy = await load('practice-dummy.glb');
  const tread = studioGround[1];
  for (const [who, body, names] of [
    ['runner', actor, ['foot_L', 'foot_R']],
    ['dummy', createDummyPose(dummy.scene, dummy.animations), ['LeftFoot', 'RightFoot']]
  ]) {
    const feet = names.map(name => body.model.getObjectByName(name));
    // Stride phases that hold the left shoe down, then the right.
    for (const [side, phase] of [[0, .2], [1, .7]]) {
      const w = Object.assign(createWalker(Math.PI / 2), {
        x: tread.x - tread.w / 2 + .5, z: (tread.front + tread.back) / 2, groundY: tread.frontY,
        vaultOnto: STEP_VAULT, vaultTime: VAULT_END, phase
      });
      body.releaseContacts();
      for (let i = 0; i < 30; i++) {
        w.actionTime += STEP;
        body.pose(w, STEP, studioGround);
      }
      const at = new Vector3(), last = new Vector3();
      let slid = 0, rest = Infinity;
      for (let i = 0; i < 34; i++) {
        Object.assign(w, { speed: 1.3, vx: 1.3, weight: 1, x: w.x + 1.3 * STEP, actionTime: w.actionTime + STEP });
        body.pose(w, STEP, studioGround);
        body.model.updateMatrixWorld(true);
        feet[side].getWorldPosition(at);
        rest = Math.min(rest, at.y);
        if (i && at.y < rest + .025) slid += Math.hypot(at.x - last.x, at.z - last.z);
        last.copy(at);
      }
      assert.ok(slid < .15, `${who} shoe ${side} dragged ${slid.toFixed(3)} m`);
    }
  }
});
