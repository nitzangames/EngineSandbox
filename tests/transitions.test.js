import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { createWalker, interpolateWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { pivot } from '../src/walking/footwork.js';
import { speedBlend } from '../src/walking/gait.js';
import { playRoute, routes } from './routes.js';

// Getting going, stopping and turning round on flat ground.
const actors = [];
for (const dummy of [false, true]) {
  const load = (name, withMesh = false) => loadWalkerRig({ path: 'public/characters/' + name, withMesh });
  const rig = await load(dummy ? 'practice-dummy.glb' : runnerFile, true);
  const clips = dummy ? [] : await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => load(n + '.glb')));
  const actor = dummy ? createDummyPose(rig.scene, rig.animations)
    : createWalkerPose(rig.scene, rig.animations, clips.flatMap(c => c.animations));
  const names = dummy
    ? { hips: 'Hips', neck: 'Neck', head: 'Head', toeL: 'LeftToe', toeR: 'RightToe', ankleL: 'LeftFoot', ankleR: 'RightFoot',
      armL: 'LeftArm', armR: 'RightArm', elbowL: 'LeftForeArm', elbowR: 'RightForeArm', handL: 'LeftHand', handR: 'RightHand' }
    : { hips: 'hips', neck: 'neck', head: 'head', toeL: 'toe_L', toeR: 'toe_R', ankleL: 'foot_L', ankleR: 'foot_R',
      armL: 'upperarm_L', armR: 'upperarm_R', elbowL: 'forearm_L', elbowR: 'forearm_R', handL: 'hand_L', handR: 'hand_R' };
  const bones = Object.entries(names).map(([key, name]) => [key, actor.model.getObjectByName(name)]);
  actors.push({ actor, bones, name: dummy ? 'dummy' : 'studio' });
}

// World positions and the walker on every tick up to `last`.
const traces = new Map();
function trace({ actor, bones, name }, route, last) {
  const key = name + route + last;
  if (traces.has(key)) return traces.get(key);
  const ticks = [];
  actor.releaseContacts();
  playRoute(route, (tick, w, surfaces, carry) => {
    actor.pose(w, STEP, surfaces, carry);
    actor.model.updateMatrixWorld(true);
    if (tick >= 0) ticks[tick] = { w: { ...w }, ...Object.fromEntries(bones.map(([k, bone]) => [k, bone.getWorldPosition(new Vector3())])) };
    return tick < last;
  });
  traces.set(key, ticks);
  return ticks;
}
const moved = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Trunk lean in degrees, forward positive, and how bent an elbow is.
const lean = f => Math.atan2((f.neck.x - f.hips.x) * Math.sin(f.w.yaw) + (f.neck.z - f.hips.z) * Math.cos(f.w.yaw),
  f.neck.y - f.hips.y) * 180 / Math.PI;
const bent = (f, side) => f['elbow' + side].clone().sub(f['arm' + side])
  .angleTo(f['hand' + side].clone().sub(f['elbow' + side])) * 180 / Math.PI;

test('releasing run in a curve, or a slight steer while slowing, is not an about-turn', () => {
  for (const rig of actors) for (const [route, from, to] of [['turns', 262, 280], ['carve', 330, 346]]) {
    const t = trace(rig, route, to);
    for (let i = from; i <= to; i++) for (const side of ['L', 'R']) {
      const reach = moved(t[i]['hand' + side], t[i]['arm' + side]);
      const rise = t[i]['hand' + side].y - t[i]['arm' + side].y;
      // A sprint's front hand rides just above its shoulder, up by the chin.
      assert.ok(rise < .06 && reach < .48, `${rig.name} ${route} t${i} hand_${side} thrown ${reach.toFixed(2)} m out, ${rise.toFixed(2)} up`);
    }
  }
});

test('an unarmed about-turn brakes on one planted shoe', () => {
  for (const rig of actors) {
    const t = trace(rig, 'cut', 100);
    assert.ok(t[64].w.yaw - t[74].w.yaw > 1.5, 'the body comes round over it');
    for (let i = 65; i <= 75; i++)
      assert.ok(moved(t[i].toeL, t[64].toeL) < .03, `${rig.name} braking shoe moved ${moved(t[i].toeL, t[64].toeL).toFixed(2)} m by t${i}`);
    // Off the mark it is lifted, not dragged.
    for (let i = 76; i <= 96; i++)
      if (moved(t[i].toeL, t[i-1].toeL) > .04) assert.ok(t[i].toeL.y > .045, `${rig.name} dragged at t${i}, toe ${t[i].toeL.y.toFixed(3)}`);
  }
});

// A runner pulling up hard sits back behind the leading shoe and folds forward
// over the hips. Footage: docs/MOVEMENT_REFERENCE.md, stops.
test('a sprint stop folds forward over low hips while the feet are still braking, then stands up', () => {
  for (const rig of actors) {
    const t = trace(rig, 'stops', 130);
    let fold = 66;
    for (let i = 67; i <= 130; i++) if (lean(t[i]) > lean(t[fold])) fold = i;
    const f = t[fold], deep = lean(f);
    assert.ok(f.w.speed > .8, `${rig.name} deepest at t${fold}, ${f.w.speed.toFixed(1)} m/s`);
    assert.ok(deep > 20 && deep < 30, `${rig.name} folds ${deep.toFixed(1)} deg`);
    assert.ok(deep - lean(t[60]) > 3, `${rig.name} folds no further than it ran`);
    assert.ok(t[60].hips.y - f.hips.y > .1, `${rig.name} folds over high hips`);
    for (let i = 60; i <= 84; i++) {
      assert.ok(lean(t[i]) > 12, `${rig.name} upright at t${i}, ${lean(t[i]).toFixed(1)} deg`);
      const ahead = Math.max(...['toeL', 'toeR'].map(toe => (t[i][toe].x - t[i].hips.x) * Math.sin(t[i].w.yaw) +
        (t[i][toe].z - t[i].hips.z) * Math.cos(t[i].w.yaw)));
      assert.ok(ahead > .15, `${rig.name} no shoe ahead of the hips at t${i}, ${ahead.toFixed(2)} m`);
    }
    for (let i = 96; i <= 130; i++) assert.ok(Math.abs(lean(t[i])) < 4, `${rig.name} leans ${lean(t[i]).toFixed(1)} deg at t${i}`);
    // No arms held out sideways once the feet are down.
    for (let i = 90; i <= 104; i++) for (const side of ['L', 'R']) {
      const f = t[i], out = Math.abs((f['hand' + side].x - f['arm' + side].x) * Math.cos(f.w.yaw) -
        (f['hand' + side].z - f['arm' + side].z) * Math.sin(f.w.yaw));
      assert.ok(out < .17, `${rig.name} hand_${side} ${out.toFixed(2)} m out at t${i}`);
    }
  }
});

test('a run sets off without a squat, the arms driving from the first step', () => {
  // route, first key tick, tick the arms must be up by, ticks watched, most the hips may drop
  for (const rig of actors) for (const [route, from, step, ticks, drop] of
      [['jog', 0, 9, 18, .055], ['starts', 72, 78, 12, .04]]) {
    const t = trace(rig, route, from + 24);
    // A lean from the ankles, not a stoop.
    if (route === 'jog') for (let i = from; i <= from + 24; i++)
      assert.ok(lean(t[i]) < 20.5, `${rig.name} ${route} stooped ${lean(t[i]).toFixed(1)} deg at t${i}`);
    for (let i = from; i <= from + ticks; i++)
      assert.ok(t[from].hips.y - t[i].hips.y < drop, `${rig.name} ${route} sat ${(t[from].hips.y - t[i].hips.y).toFixed(3)} m at t${i}`);
    for (const side of ['L', 'R'])
      assert.ok(bent(t[step], side) > 45, `${rig.name} ${route} elbow_${side} ${bent(t[step], side).toFixed(0)} deg at t${step}`);
  }
});

test('a shoe that moves as the body stops is lifted over, never dragged', () => {
  for (const rig of actors) for (const [route, from, to] of
      [['crouch', 88, 104], ['crouch-strafe', 181, 196], ['backpedal-walk', 98, 114], ['stops', 80, 104], ['jog', 90, 112]]) {
    const t = trace(rig, route, to);
    for (const side of ['L', 'R']) {
      const floor = Math.min(...t.slice(0, to + 1).map(f => f['toe' + side].y));
      for (let i = from; i <= to; i++) {
        const step = moved(t[i]['toe' + side], t[i-1]['toe' + side]), up = t[i]['toe' + side].y - floor;
        assert.ok(step < .012 || up > .008,
          `${rig.name} ${route} toe_${side} dragged ${(step * 100).toFixed(1)} cm at t${i}, ${(up * 100).toFixed(1)} cm up`);
      }
    }
  }
});

// What the pose holds on to must not reach the walker: a jump reads its step shares.
test('a released sidestep fades out of the walker, and sets the next jump', () => {
  for (let gap = 1; gap <= 20; gap++) {
    const w = createWalker(Math.PI);
    const step = (x, z, mode, jump = false) =>
      stepWalker(w, x, z, STEP, 'run', jump, Math.PI, false, [], [], false, false, jump, mode);
    for (let i = 0; i < 60; i++) step(0, -1, 'adventure');
    for (let i = 0; i < 14; i++) step(1, 0, 'strafe');
    const held = [w.shownLeft, w.shownRight, w.shownBack];
    assert.deepEqual(held, [w.leftStep, w.rightStep, w.backStep]);
    assert.ok(held[0] + held[1] > .3);
    let sum, speed;
    for (let i = 1; i <= gap; i++) {
      const before = [w.leftStep, w.rightStep, w.backStep];
      sum = before[0] + before[1] + before[2];
      speed = w.speed;
      step(0, 0, 'adventure', i === gap);
      for (const [k, now] of [w.leftStep, w.rightStep, w.backStep].entries())
        assert.ok(Math.abs(now - before[k] * Math.exp(-14 * STEP)) < 1e-12, `gap ${gap} tick ${i} share ${k} ${now}`);
      if (w.weight) assert.deepEqual([w.shownLeft, w.shownRight, w.shownBack], held, `gap ${gap}: the shown gait is kept`);
    }
    const shown = { ...w };
    interpolateWalker(w, w, 1, shown);
    assert.deepEqual([shown.leftStep, shown.rightStep, shown.backStep], [w.shownLeft, w.shownRight, w.shownBack]);
    const leap = speedBlend(speed, .45, 2.6) * Math.max(0, 1 - sum);
    assert.ok(Math.abs(w.leap - leap) < 1e-12, `gap ${gap} leap ${w.leap.toFixed(3)} for ${leap.toFixed(3)}`);
    assert.equal(w.launchFoot !== 0, leap > .5, `gap ${gap} launch foot ${w.launchFoot}`);
  }
});

test('only the shown shoe is carried on after a drawn weapon turns', () => {
  const w = createWalker(0);
  w.guard = 1;
  pivot(w, 0, .5, true, STEP);
  const end = w.pivotEnd;
  // The pan runs on while the shoe is in the air.
  for (let i = 0; i < 5; i++) pivot(w, 0, 1, true, STEP);
  assert.equal(w.pivotEnd, end);
  assert.ok(w.shownPivotEnd > end + .3, `shown step ends at ${w.shownPivotEnd.toFixed(2)}`);
});

// The furthest either ankle moves against the hips in one tick, over from..to.
function snap(t, from, to) {
  let most = 0;
  for (let i = from; i <= to; i++) for (const side of ['L', 'R']) {
    const a = t[i]['ankle' + side].clone().sub(t[i].hips), b = t[i-1]['ankle' + side].clone().sub(t[i-1].hips);
    most = Math.max(most, a.distanceTo(b));
  }
  return most;
}

test('a jump soon after running off a deck loads without a leg jumping', () => {
  // He comes down on tick 87.
  routes['run-off-jump'] = ['platform', { 0: '+Shift +w', 20: 'Space', 91: 'Space' }, 130];
  for (const rig of actors) {
    const t = trace(rig, 'run-off-jump', 125);
    assert.ok(t[90].w.y === 0 && t[86].w.y > 0 && t.slice(92).some(f => f.w.y > 0), `${rig.name} landed and jumped again`);
    const most = snap(t, 91, 125);
    assert.ok(most < .3, `${rig.name} ankle ${(most * 100).toFixed(0)} cm in one tick`);
  }
});

test('a slide jump comes down without the legs snapping', () => {
  routes['slide-jump'] = ['footwork', { 0: '+Shift +w', 60: 'c', 72: 'Space' }, 147];
  for (const rig of actors) {
    const t = trace(rig, 'slide-jump', 147);
    const down = t.findIndex((f, i) => i > 75 && t[i-1].w.y > 0 && !f.w.y);
    assert.ok(down > 0 && t[75].w.slideJump && !t[down].w.impact, `${rig.name} slide jump`);
    const most = snap(t, down - 1, down + 4);
    assert.ok(most < .2, `${rig.name} ankle ${(most * 100).toFixed(0)} cm in one tick at t${down}`);
  }
});

test('a jump or slide out of the about-turn eases off its planted shoe', () => {
  for (const rig of actors) for (const key of ['Space', 'c']) for (const [pan, start, held, after] of
      [['-w +a +s', 68, 14, 30], ['-w +d +s', 76, 4, 20]]) {
    const route = `about-${key}-${start}`;
    routes[route] = ['footwork', { 0: '+Shift +w', [start]: pan, [start + held]: '+w -s -a -d', [start + after]: key },
      start + after + 30];
    const t = trace(rig, route, start + after + 30);
    const most = snap(t, start + after, start + after + 30);
    assert.ok(most < .3, `${rig.name} ${route} ankle ${(most * 100).toFixed(0)} cm in one tick`);
  }
});

test('a pad flight that ends in a grip does not fold the hips', () => {
  const states = [];
  playRoute('hang', (tick, w, surfaces) => { states[tick] = { w: { ...w }, surfaces }; return tick < 110; });
  const grab = states.findIndex(s => s.w.action);
  assert.ok(grab > 8 && states[grab - 1].w.y > 0, 'caught the ledge out of a flight');
  for (const { actor, bones, name } of actors) {
    const hips = bones[0][1];
    // The same catch, with and without a fast fall from a pad before it.
    const [plain, padded] = [false, true].map(pad => {
      actor.releaseContacts();
      return states.slice(0, grab + 20).map(({ w, surfaces }, tick) => {
        actor.pose(pad && tick < grab && tick > grab - 8 ? { ...w, launchPad: 1, verticalVelocity: -7 } : w, STEP, surfaces);
        actor.model.updateMatrixWorld(true);
        return hips.getWorldPosition(new Vector3()).y;
      });
    });
    const most = Math.max(...plain.slice(grab).map((y, i) => Math.abs(y - padded[grab + i])));
    assert.ok(most < .01, `${name} hips dropped ${(most * 100).toFixed(0)} cm on the grip`);
  }
});
