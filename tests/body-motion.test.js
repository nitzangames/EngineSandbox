import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { runnerFile } from '../src/walking/runner.js';
import { createWalker, interpolateWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { createEquipment } from '../src/walking/equipment.js';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import * as body from '../src/walking/bodyMotion.js';

const DEG = Math.PI / 180;

async function loadGLB(name) {
  const bytes = await readFile('public/characters/' + name);
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
}

async function actors() {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const clips = (await Promise.all(['walk', 'jog', 'run'].map(name => loadGLB(name + '.glb')))).flatMap(m => m.animations);
  const npc = await loadGLB('practice-dummy.glb');
  return [createWalkerPose(studio.scene, studio.animations, clips), createDummyPose(npc.scene, npc.animations)];
}

const run = (w, x, z, pace = 'run', mode) => stepWalker(w, x, z, STEP, pace, false, 0, false,
  undefined, undefined, false, false, false, mode);

test('body dynamics match at 30, 60 and 144 frames a second', () => {
  const w = createWalker(0), ticks = [{ ...w }];
  for (let i = 0; i < 360; i++) {
    const angle = Math.min(1.6, Math.max(0, i - 150) / 50);
    const go = i >= 30 && i < 260;
    run(w, go ? Math.sin(angle) : 0, go ? Math.cos(angle) : 0, 'run', 'adventure');
    ticks.push({ ...w });
  }
  const samples = [30, 60, 144].map(rate => {
    const motion = body.createBodyMotion(), display = { ...ticks[0] }, kept = [];
    for (let k = 0; k < rate * 6; k++) {
      const at = k * 60 / rate, i = Math.floor(at + 1e-9);
      interpolateWalker(ticks[i], ticks[i + 1], Math.max(0, at - i), display);
      body.stepBodyMotion(motion, display, 1 / rate, 1);
      if (k % (rate / 6) === 0) kept.push(motion.out.slice());
    }
    return kept;
  });
  const peak = new Float64Array(body.ARM_BOOST);
  for (const [n, truth] of samples[1].entries()) {
    for (const other of [samples[0], samples[2]]) {
      for (let c = 0; c < body.ARM_BOOST; c++) {
        peak[c] = Math.max(peak[c], Math.abs(truth[c]));
        assert.ok(Math.abs(truth[c] - other[n][c]) < DEG, 'channel ' + c + ' differs at sample ' + n);
      }
      assert.ok(Math.abs(truth[body.ARM_BOOST] - other[n][body.ARM_BOOST]) < .03, 'arm boost differs at ' + n);
    }
  }
  // The script has to move the layer for the agreement to mean anything.
  assert.ok(peak[body.CHEST_PITCH] > 8 * DEG && peak[body.PELVIS_ROLL] > 8 * DEG && peak[body.HEAD_YAW] > 4 * DEG);
});

test('both rigs keep planted shoes through starts and stops with the body layer', async () => {
  const toe = new Vector3();
  for (const actor of await actors()) {
    for (const pace of ['walk', 'jog', 'run']) {
      actor.releaseContacts();
      const w = createWalker(0), samples = [0, 0];
      for (let i = 0; i < 330; i++) {
        run(w, 0, i >= 30 && i < 180 ? 1 : 0, pace);
        actor.pose(w, STEP);
        actor.model.updateMatrixWorld(true);
        for (const [n, foot] of actor.feet.entries()) {
          if (!foot.planted || foot.influence < .97) continue;
          samples[n]++;
          foot.toe.getWorldPosition(toe);
          assert.ok(Math.hypot(toe.x - foot.anchor.x, toe.z - foot.anchor.z) < .02, pace + ' supporting toe drift');
        }
      }
      assert.ok(samples.every(count => count > 30), pace + ' needs supporting samples');
    }
  }
});

test('the body layer stands down while aiming and reset clears every spring', async () => {
  const [actor] = await actors();
  const carry = Object.assign(createEquipment(false, true).carry, { ready: 1, draw: 1, focus: 1 });
  const w = createWalker(0);
  for (let i = 0; i < 900; i++) {
    run(w, 0, i >= 20 && i < 100 ? 1 : 0);
    actor.pose(w, STEP, [], carry);
    assert.ok(actor.motion.every(value => value === 0), 'aiming owns the body');
    assert.equal(actor.idle[body.IDLE_FIDGET], -1, 'no fidgets with a weapon up');
  }
  // Raising a weapon in mid stride takes the body back within half a second.
  actor.releaseContacts();
  for (let i = 0; i < 40; i++) { run(w, 0, 1); actor.pose(w, STEP); }
  assert.ok(actor.motion[body.CHEST_PITCH] > 5 * DEG && actor.motion[body.OWNERSHIP] > .9);
  for (let i = 0; i < 30; i++) { run(w, 0, 1); actor.pose(w, STEP, [], carry); }
  assert.ok(Math.abs(actor.motion[body.CHEST_PITCH]) < .1 * DEG && actor.motion[body.OWNERSHIP] < .001);

  for (let i = 0; i < 40; i++) { run(w, 0, 0); actor.pose(w, STEP); }
  actor.releaseContacts();
  assert.ok(actor.motion.every(value => value === 0));
  assert.equal(actor.idle[body.IDLE_FIDGET], -1);
  const motion = body.createBodyMotion(), moving = createWalker(0);
  for (let i = 0; i < 30; i++) { run(moving, 0, 1); body.stepBodyMotion(motion, moving, STEP, 1); }
  assert.ok(motion.spring.some(value => value !== 0));
  body.resetBodyMotion(motion);
  assert.ok([motion.spring, motion.history, motion.out].every(state => state.every(value => value === 0)));
});

test('input fades a fidget out within 0.15 seconds', () => {
  const idle = body.createIdle();
  body.resetIdle(idle);
  let clock = 0;
  while (idle[body.IDLE_FIDGET] < 0 && clock < 20) body.stepIdle(idle, clock += STEP, STEP, true, false);
  for (let i = 0; i < 30; i++) body.stepIdle(idle, clock += STEP, STEP, true, false);
  assert.equal(idle[body.IDLE_FIDGET_WEIGHT], 1);
  for (let i = 0; i < 9; i++) body.stepIdle(idle, clock += STEP, STEP, false, false);
  assert.ok(idle[body.IDLE_FIDGET] < 0 || idle[body.IDLE_FIDGET_WEIGHT] < 1e-9);
});

test('a hard stop throws the weight back by the speed it began at; an easy one does not', () => {
  // Peak of the braking channel after the stick is let go.
  const peak = (states) => {
    const motion = body.createBodyMotion();
    let most = 0;
    for (const state of states) {
      body.stepBodyMotion(motion, state, STEP, 1);
      most = Math.max(most, motion.out[body.BRAKE]);
    }
    return most / DEG;
  };
  const stop = pace => {
    const w = createWalker(0), states = [];
    for (let i = 0; i < 330; i++) {
      run(w, 0, i >= 30 && i < 210 ? 1 : 0, pace);
      states.push({ ...w });
    }
    return peak(states);
  };
  const sprint = stop('run'), jog = stop('jog'), walk = stop('walk');
  assert.ok(sprint > 10 && sprint < 19, 'sprint ' + sprint);
  assert.ok(jog > .35 * sprint && jog < .65 * sprint, 'jog ' + jog);
  assert.ok(walk < .25 * sprint, 'walk ' + walk);
  // Coasting down from the same sprint at 1.5 m/s2.
  const gentle = Array.from({ length: 240 }, (_, i) => {
    const speed = Math.max(0, 5.5 - 1.5 * Math.max(0, i - 30) * STEP);
    return { ...createWalker(0), speed, vx: 0, vz: speed, yaw: 0 };
  });
  assert.ok(peak(gentle) < .1, 'gentle ' + peak(gentle));
});

test('the trunk folds forward in a sprint stop and sits back in a walking or jogging one', () => {
  const range = pace => {
    const w = createWalker(0), motion = body.createBodyMotion();
    let fold = 0, other = 0;
    for (let i = 0; i < 330; i++) {
      run(w, 0, i >= 30 && i < 210 ? 1 : 0, pace);
      body.stepBodyMotion(motion, w, STEP, 1);
      fold = Math.max(fold, motion.out[body.BRAKE_FOLD] / DEG);
      // The trunk goes exactly as far back as the hips.
      other = Math.max(other, Math.abs(motion.out[body.BRAKE_BACK] - motion.out[body.BRAKE]) / DEG);
    }
    return { fold, other };
  };
  const sprint = range('run'), jog = range('jog'), walk = range('walk');
  assert.ok(sprint.fold > 10 && sprint.fold < 20, 'sprint folds ' + sprint.fold);
  for (const [pace, r] of Object.entries({ jog, walk }))
    assert.ok(r.fold < 1e-9 && r.other < 1e-9, pace + ' folds ' + r.fold + ', off the hips by ' + r.other);
});

test('a dead stop swings the shoulders the same at every frame rate', () => {
  for (const speed of [2, 4, 6]) {
    const peaks = [30, 60, 144].map(rate => {
      const motion = body.createBodyMotion(), w = { ...createWalker(0), vz: speed, speed, weight: 1 };
      let peak = 0;
      for (let frame = 0; frame <= 2 * rate; frame++) {
        // The walker loses all its speed inside one 60 Hz tick.
        w.vz = w.speed = speed * (1 - Math.min(1, Math.max(0, (frame / rate - 1) * 60)));
        body.stepBodyMotion(motion, w, 1 / rate, 1);
        if (frame > rate) peak = Math.max(peak, Math.abs(motion.out[body.SHOULDER]));
      }
      return peak;
    });
    assert.ok(Math.min(...peaks) > 5 * DEG && Math.max(...peaks) - Math.min(...peaks) < DEG,
      speed + ' m/s gave ' + peaks.map(p => (p / DEG).toFixed(1)).join(', ') + ' degrees');
  }
});
