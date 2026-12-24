import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalker, stepWalker, STEP, RUN_SPEED } from '../src/walking/controller.js';
import { forwardAxis, JUMP_LOAD } from '../src/walking/jump.js';
import { PRECISION } from '../src/walking/traversal.js';
import { advanceGardens, drills, gardenDecks, gardenStripe, practiceParts, practiceSurfaces } from '../src/parkour/layout.js';

function flight(side, forward, yaw = 0, version = 13, start = 0) {
  const w = createWalker(yaw);
  w.traversalVersion = version;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = -85; i <= 0; i++) stepWalker(w, s, c, STEP, 'run', i === 0, yaw);
  for (let i = 0; i < 20 && !w.y; i++) stepWalker(w, s, c, STEP, 'run', false, yaw);
  const { x, z } = w;
  let peak = 0, ticks = 0;
  while (w.y && ticks < 60) {
    const a = ticks >= start ? side : 0, b = ticks >= start ? forward : 1;
    stepWalker(w, s * b + c * a, c * b - s * a, STEP, 'run', false, yaw);
    peak = Math.max(peak, w.y);
    assert.ok(w.speed <= RUN_SPEED + 1e-6);
    ticks++;
  }
  assert.equal(ticks, 33);
  assert.ok(peak > .38 && peak < .39 && !w.y);
  return { across: c * (w.x - x) - s * (w.z - z), distance: s * (w.x - x) + c * (w.z - z), speed: w.speed };
}

test('a sprint jump bends both ways, coasts on release and shortens on a pull without reversing', () => {
  for (const yaw of [0, .77, -2.3, Math.PI]) {
    const straight = flight(0, 1, yaw), coast = flight(0, 0, yaw);
    const brake = flight(0, -1, yaw), late = flight(0, -1, yaw, 13, 12);
    assert.ok(Math.abs(straight.distance - coast.distance) < 1e-6 && coast.speed > 5.69);
    assert.ok(brake.speed > 1 && brake.distance > 1.8 && brake.distance + 1.1 < coast.distance);
    assert.ok(late.distance > brake.distance + .5 && late.distance < straight.distance - .4);
    for (const sign of [-1, 1]) {
      const turn = flight(sign, 1, yaw);
      assert.ok(turn.across * sign > 1 && turn.across * sign < 1.16 && turn.distance > 2.85);
      assert.ok(Math.abs(turn.speed - straight.speed) < 1e-6);
      assert.ok(flight(sign, 0, yaw, 13, 12).across * sign > .5);
      assert.ok(Math.abs(flight(sign, 1, yaw, 12).across) < .05);
    }
  }
});

test('a standing jump can make a small placement correction without passing through a wall', () => {
  for (const blocked of [false, true]) {
    const w = createWalker(0);
    const wall = { x: .66, y: 0, z: 0, w: .2, d: 2, h: 3, kind: 'base' };
    const parts = blocked ? [wall] : [];
    for (let i = 0; i < 48; i++) stepWalker(w, Number(w.y > 0), 0, STEP, 'run', !i, 0, false, parts);
    assert.ok(!w.y && w.z === 0);
    assert.ok(blocked ? w.x > .18 && w.x < .2 : w.x > .48 && w.x < .6);
  }
});

test('Precision Gardens accepts early and midair steering, then a brake and a clean jump off the block', () => {
  for (const delay of [-6, 0, 3, 6, 10]) {
    const w = Object.assign(createWalker(Math.PI), { x: drills.gardens.x, z: 2, groundY: drills.gardens.y });
    let cleared = 0, pressed = false, air = 0, onBlock = 0;
    for (let frame = 0; frame < 410 && cleared < 4; frame++) {
      const deck = gardenDecks[cleared];
      const jump = !pressed && (cleared === 3 ? ++onBlock >= 15 : w.z <= deck.back + gardenStripe);
      pressed ||= jump;
      const wasFlying = w.y > 0;
      const steer = wasFlying ? air >= delay : delay < 0 && pressed && w.jumpTime >= JUMP_LOAD + delay * STEP && !jump;
      const x = !steer ? 0 : cleared === 0 ? 1 : cleared === 1 ? -1 : 0;
      const push = forwardAxis(w, 1, Number(steer && cleared === 2));
      stepWalker(w, x, -push, STEP, 'run', jump, Math.PI, false, practiceParts, practiceSurfaces);
      air = w.y ? air + 1 : 0;
      if (!wasFlying || w.y) continue;
      const next = advanceGardens(cleared, w.x, w.z, w.groundY);
      assert.equal(next, cleared + 1, 'steering delay ' + delay + ', deck ' + cleared);
      if (next < 3) assert.ok(w.speed > 5.6);
      if (next === 3) assert.ok(w.impact === PRECISION && w.speed < .81);
      cleared = next;
      pressed = false;
    }
    assert.equal(cleared, 4);
  }
  const end = gardenDecks[4];
  assert.equal(advanceGardens(2, end.x, end.front - 1, end.frontY), 2);
});
