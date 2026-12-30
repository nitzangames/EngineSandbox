import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { interpolateWalker, STEP } from '../src/walking/controller.js';
import { VAULT_END } from '../src/walking/vault.js';
import { playRoute, routes } from './routes.js';

// Vaults read as one athlete's effort: a bent free arm that balances, legs
// that keep travelling and wrists that stay within what a wrist can do.
const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
const rig = await load(runnerFile, true);
const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
const actor = createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
const bone = name => actor.model.getObjectByName(name);
const names = ['upperarm', 'forearm', 'hand', 'middle_01', 'thigh', 'calf', 'foot'];
const joints = Object.fromEntries(['L', 'R'].flatMap(side => names.map(n => [n + '_' + side, bone(n + '_' + side)])));
const head = bone('head');
const at = name => joints[name].getWorldPosition(new Vector3());
const degrees = (a, b) => a.angleTo(b) * 180 / Math.PI;
// How far a joint is bent: 0 with the three points in a line.
const bent = (a, b, c) => degrees(at(b).sub(at(a)), at(c).sub(at(b)));

function play(route, visit) {
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    return visit(tick, w, w.vaultTime < VAULT_END ? w.vaultTime / VAULT_END : null) !== false;
  });
}

// Every tick of a route's vaults: [tick, walker phase, measured value].
function during(route, from, to, measure) {
  const seen = [];
  play(route, (tick, w, phase) => {
    if (phase !== null && phase >= from && phase <= to) seen.push({ tick, phase, value: measure(w) });
  });
  assert.ok(seen.length > 3, route + ' never reached its vault');
  return seen;
}
const range = seen => {
  const v = seen.map(s => s.value);
  return [Math.min(...v), Math.max(...v)];
};

for (const route of ['vault', 'vault-run', 'vault-safety']) {
  test(route + ': the free arm stays bent while it balances', () => {
    const [low, high] = range(during(route, .25, .65, () => bent('upperarm_L', 'forearm_L', 'hand_L')));
    assert.ok(low > 22 && high < 58, `free elbow ran from ${low.toFixed(0)} to ${high.toFixed(0)} deg`);
  });

  test(route + ': neither knee locks on the way over', () => {
    for (const side of ['L', 'R']) {
      const [low] = range(during(route, .2, .85, () => bent('thigh_' + side, 'calf_' + side, 'foot_' + side)));
      assert.ok(low > 15, `${side} knee straightened to ${low.toFixed(0)} deg`);
    }
  });
}

const wrist = () => degrees(at('hand_R').sub(at('forearm_R')), at('middle_01_R').sub(at('hand_R')));

test('a hurdle let-go leaves the wrist straight with its forearm', () => {
  const [, high] = range(during('stumble', .70, .90, wrist));
  assert.ok(high <= 30, `wrist held ${high.toFixed(0)} deg after the rail`);
});

test('an angled vault does not fold the planted wrist back', () => {
  const [, high] = range(during('vault-angle', .30, .75, wrist));
  assert.ok(high <= 78, `wrist bent ${high.toFixed(0)} deg`);
});

test('a kong drives the hands down and keeps both knees under the chest', () => {
  // The route's second vault is the kong.
  const seen = [];
  play('vault-kong', (tick, w, phase) => {
    if (phase === null || w.vaultStyle !== 2 || phase < .40 || phase > .85) return;
    const top = head.getWorldPosition(new Vector3()).y;
    const across = new Vector3(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    seen.push({ tick, phase, hands: Math.max(at('hand_L').y, at('hand_R').y) - top,
      splay: Math.max(...['L', 'R'].map(side => Math.abs(at('calf_' + side).sub(at('thigh_' + side)).dot(across)))) });
  });
  assert.ok(seen.length > 3, 'the route never reached its kong');
  const hands = Math.max(...seen.map(s => s.hands)), splay = Math.max(...seen.map(s => s.splay));
  assert.ok(hands < -.20, `a hand rose to ${hands.toFixed(2)} m from the head`);
  assert.ok(splay < .17, `a knee went ${splay.toFixed(2)} m out sideways`);
});

test('a kong knee does not flick sideways on a fast screen', () => {
  const calves = [joints.calf_L, joints.calf_R], last = calves.map(c => c.quaternion.clone());
  let worst = 0;
  // Where the frames fall between the steps decides which of them are seen.
  for (let k = 0; k < 30; k++) {
    let clock = 0, frame = k / 30 / 144, seen = false, display;
    actor.releaseContacts();
    playRoute('vault-kong', (tick, shown, surfaces, carry, previous, w) => {
      display ??= { ...w };
      for (clock += STEP; frame <= clock; frame += 1 / 144) {
        interpolateWalker(previous, w, Math.min(.999, Math.max(0, 1 - (clock - frame) / STEP)), display);
        actor.pose(display, 1 / 144, surfaces, carry);
        calves.forEach((c, i) => {
          if (seen && tick >= 160) worst = Math.max(worst, last[i].angleTo(c.quaternion) * 180 / Math.PI);
          last[i].copy(c.quaternion);
        });
        seen = true;
      }
      return tick < 215;
    });
  }
  assert.ok(worst < 45, `a calf turned ${worst.toFixed(0)} deg in one frame`);
});

test('the idle arms fade, not switch off, as a standing vault leaves', () => {
  let last, worst = 0;
  play('vault', (tick, w, phase) => {
    if (phase === null || phase > .2) { last = null; return; }
    const now = joints.forearm_L.quaternion.clone();
    if (last) worst = Math.max(worst, last.angleTo(now) * 180 / Math.PI);
    last = now;
  });
  assert.ok(worst < 25, `the free forearm turned ${worst.toFixed(0)} deg in a tick`);
});

test('a late climb keeps both shoes below the hips', () => {
  const [entry, , ticks] = routes['tall-platform'];
  routes['tall-platform-late'] = [entry, { 0: '+Shift +w', 60: 'Space', 105: '-w -Shift' }, ticks];
  const hips = bone('hips');
  let highest = -Infinity;
  during('tall-platform-late', 0, 1, () => {
    const y = hips.getWorldPosition(new Vector3()).y;
    highest = Math.max(highest, at('foot_L').y - y, at('foot_R').y - y);
    return 0;
  });
  assert.ok(highest < .1, `a shoe rose ${highest.toFixed(2)} m over the hips`);
});

test('letting go of the stick part way up a climb does not throw a leg', () => {
  const [entry, , ticks] = routes['tall-platform'];
  const hips = bone('hips');
  // Forward is let go six ticks after the jump, and in the second run held again.
  for (const again of [{}, { 65: '+w' }]) {
    routes['tall-platform-let-go'] = [entry, { 0: '+Shift +w', 58: 'Space', 64: '-w', ...again }, ticks];
    let last, worst = 0;
    during('tall-platform-let-go', 0, 1, () => {
      const at0 = hips.getWorldPosition(new Vector3()), now = [at('foot_L').sub(at0), at('foot_R').sub(at0)];
      if (last) worst = Math.max(worst, now[0].distanceTo(last[0]), now[1].distanceTo(last[1]));
      last = now;
    });
    assert.ok(worst < .3, `a shoe moved ${worst.toFixed(2)} m from the hips in a tick`);
  }
});
