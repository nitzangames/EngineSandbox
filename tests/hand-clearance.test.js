import test from 'node:test';
import assert from 'node:assert/strict';
import { Line3, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
const runner = await load(runnerFile, true);
const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
const actor = createWalkerPose(runner.scene, runner.animations, clips.flatMap(c => c.animations));

test('a driving arm passes outside the hip and thigh', () => {
  const bone = name => actor.model.getObjectByName(name);
  const at = name => bone(name).getWorldPosition(new Vector3());
  const segment = new Line3(), nearest = new Vector3(), point = new Vector3();
  for (const route of ['cut', 'turns']) {
    let worst = 0, when = 0;
    actor.releaseContacts();
    playRoute(route, (tick, w, surfaces, carry) => {
      actor.pose(w, STEP, surfaces, carry);
      if (w.speed < 3 || w.action || w.impact) return;
      actor.model.updateMatrixWorld(true);
      for (const side of ['L', 'R']) {
        const wrist = at('hand_' + side), tip = at('middle_01_' + side).sub(wrist).multiplyScalar(1.5).add(wrist);
        for (const [from, to, radius] of [['thigh_L', 'thigh_R', .115], ['thigh_' + side, 'calf_' + side, .1]]) {
          segment.set(at(from), at(to));
          for (let k = 0; k <= 8; k++) {
            point.lerpVectors(wrist, tip, k / 8);
            const depth = radius - segment.closestPointToPoint(point, true, nearest).distanceTo(point);
            if (depth > worst) { worst = depth; when = tick; }
          }
        }
      }
    });
    assert.ok(worst < .025, route + ' hand ' + worst + ' into the leg at ' + when);
  }
});
