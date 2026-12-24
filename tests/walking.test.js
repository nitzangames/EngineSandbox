import { groundAt, jumpDecks, jumpLineInset, jumpHurdle, studioRamp, studioGround, stairCourse, surfaceHit, tallPlatform } from '../src/walking/ground.js';
import { CLIMB_ONTO, CLIMB_OVER, HAND_VAULT, SPRINT_HURDLE, STEP_VAULT, VAULT_END } from '../src/walking/vault.js';
import { beam, vaultRail, bodyHeight, courseParts, roomToStand, viewDistance } from '../src/walking/course.js';
import { JUMP_END, JUMP_LAND, JUMP_LOAD } from '../src/walking/jump.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, STEP, stepWalker, STRIDE, JOG_STRIDE, JOG_SPEED, RUN_SPEED, SPRINT_STRIDE } from '../src/walking/controller.js';

test('adventure faces travel at full pace in all directions and ignores idle camera rotation', () => {
  for (let i=0; i<8; i++) {
    const w=createWalker(Math.PI), heading=i*Math.PI/4;
    const x=Math.sin(heading), z=Math.cos(heading);
    const step=(side, forward, yaw) =>
      stepWalker(w, side, forward, STEP, 'run', false, yaw, false, [], [], false, false, false, 'adventure');
    for (let t=0;t<64;t++) step(0,0,t*.05);
    assert.equal(w.yaw,Math.PI);
    assert.equal(w.pivotFoot,0);
    for (let t=0;t<90;t++) {
      const before=w.yaw;
      step(x,z,Math.PI);
      assert.ok(Math.abs(w.yaw-before)<.22);
    }
    assert.ok(Math.cos(w.yaw-heading)>.9999);
    assert.ok(Math.abs(w.vx*x + w.vz*z - RUN_SPEED)<1e-6);
    assert.equal(w.leftStep + w.rightStep + w.backStep,0);
  }
});

test('adventure mixes into a camera-facing sidestep and returns to a full walk at partial tilt', () => {
  const w = createWalker(Math.PI);
  const step=(x, mode) =>
    stepWalker(w,x,0,STEP,'jog',false,Math.PI,false,[],[],false,false,false,mode);
  for(let i=0;i<50;i++) step(1,'adventure');
  assert.ok(Math.sin(w.yaw)>.999);
  for(let i=0;i<54;i++) step(1,'strafe');
  assert.ok(w.rightStep>.999 && Math.cos(w.yaw)<-.999);
  step(.48,'adventure');
  assert.ok(w.rightStep>.7 && w.rightStep<1);
  for(let i=0;i<55;i++) step(.48,'adventure');
  assert.ok(w.rightStep<.001 && w.weight>.99 && Math.abs(w.speed-1.32)<.001 && !w.jog);
});

test('reversing a sprint brakes before the runner faces back down the track', () => {
  const w = createWalker(0);
  const step = (z) => stepWalker(w,0,z,STEP,'run',false,0,false,[],[],false,false,false,'adventure');
  for(let i=0;i<70;i++) step(1);
  const start = w.z;
  for(let i=0;i<30;i++) {
    step(-1);
    assert.ok(w.z - start < .65, 'carried the old sprint too far');
    if (Math.cos(w.yaw) < -.8) assert.ok(w.vz <= .1, 'running backwards after the turn');
  }
  assert.ok(w.vz < -2.7 && Math.cos(w.yaw) < -.999);
});

test('adventure air braking on a sideways leap preserves facing and takeoff direction', () => {
  const w = createWalker(Math.PI);
  const step=(x, jump=false) =>
    stepWalker(w,x,0,STEP,'run',jump,Math.PI,false,[],[],false,false,false,'adventure');
  for(let i=0;i<75;i++) step(1);
  step(1,true);
  for(let i=0;i<24 && !w.y;i++) step(1);
  assert.ok(w.y && w.leap>.99);
  for(let i=0;i<11;i++) step(-1);
  assert.ok(w.speed<RUN_SPEED-1 && w.vx>3 && Math.sin(w.yaw)>.999);
});

test('camera-relative starts and stops carry the stride all the way to rest', () => {
  for (const pace of ['jog', 'run']) {
    const w = createWalker(0);
    const speed = pace === 'run' ? RUN_SPEED : JOG_SPEED;
    for (let i = 0; i < 60; i++) {
      const before = w.speed;
      stepWalker(w, 0, 1, STEP, pace, false, 0);
      assert.ok(w.speed >= before && w.speed <= speed && w.speed - before < .18);
      if (i === 9) assert.ok(w.drive > .52 && w.load > .4);
      if (i === 35) assert.equal(w.speed, speed);
    }
    const start = w.z;
    for (let i = 0; i < 90; i++) {
      const before = w.phase, speed = w.speed;
      stepWalker(w, 0, 0, STEP, 'jog', false, 0);
      assert.ok(w.speed <= speed && w.phase - before <= 2 * STEP);
      if (w.speed > .1) assert.ok(w.weight > .1 && w.phase > before);
      if (i === 8) assert.ok(w.drive < -.7 && w.load > .8);
      if (i === 30) assert.equal(w.speed, 0);
    }
    const distance = w.z - start;
    assert.ok(pace === 'run' ? distance > 1 && distance < 1.3 : distance > .3 && distance < .43);
    assert.equal(w.weight + Math.abs(w.drive) + w.load, 0);
  }
});

test('a cut brakes before reversing and keeps strafing and backpedalling camera relative', () => {
  const w = createWalker(0);
  for (let i = 0; i < 90; i++) stepWalker(w, 0, 1, STEP, 'run', false, 0);
  const start = w.z;
  for (let i = 0; i < 60; i++) {
    stepWalker(w, 0, -1, STEP, 'run', false, 0);
    if (i === 5) assert.ok(w.vz > 0 && w.drive < -.6);
    assert.ok(w.z - start < 1.3);
  }
  assert.ok(w.backStep > .95 && w.vz < -1);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 50; i++) {
      stepWalker(w, side, 0, STEP, 'run', false, 0);
      if (i === 7) assert.ok(w.lateral * side > .35);
    }
    assert.equal(w.yaw, 0);
    assert.ok(w.vx * side > 1.5 && Math.abs(w.vz) < .01);
  }
});

test('slow pans plant a foot and a new movement command can interrupt the turn immediately', () => {
  const w = createWalker(0);
  const phase = w.phase;
  for (let i = 1; i <= 60 && !w.pivotFoot; i++) stepWalker(w, 0, 0, STEP, 'jog', false, .01 * i);
  assert.ok(w.pivotFoot && w.leftLift > 0 && w.rightLift === 0);
  assert.equal(w.phase, phase);
  const yaw = w.yaw;
  stepWalker(w, Math.sin(yaw), Math.cos(yaw), STEP, 'run', false, yaw);
  assert.ok(!w.pivotFoot && w.speed > 0 && w.phase > phase);
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 0, STEP, 'jog', false, yaw);
  assert.equal(Math.abs(w.leftYaw) + Math.abs(w.rightYaw) + w.leftLift + w.rightLift, 0);
});

test('walking one calibrated stride plays one cycle in any steady direction', () => {
  for (const [x, z] of [[0, 1], [1, 0], [1, 1]]) {
    const w = createWalker();
    for (let i = 0; i < 120; i++) stepWalker(w, x, z, STEP);
    const start = { ...w };
    for (let i = 0; i < 120; i++) stepWalker(w, x, z, STEP);
    const travelled = Math.hypot(w.x - start.x, w.z - start.z);
    assert.ok(Math.abs(travelled - 2 * 1.32) < 1e-7);
    assert.ok(Math.abs(w.phase - start.phase - travelled / STRIDE) < 1e-7);
  }
});

test('a reversal takes steps and releasing input brings the character to rest', () => {
  const w = createWalker();
  for (let i = 0; i < 100; i++) stepWalker(w, 0, 1, STEP);
  const before = { ...w };
  stepWalker(w, 0, -1, STEP);
  assert.ok(Math.abs(w.yaw - before.yaw) < 0.07);
  assert.ok(w.z > before.z);
  assert.ok(Math.abs(w.lookYaw) > Math.abs(w.yaw - before.yaw));
  assert.ok(w.phase > before.phase);
  for (let i = 0; i < 120; i++) stepWalker(w, 0, -1, STEP);
  assert.ok(w.z < before.z);
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 0, STEP);
  assert.equal(w.speed, 0);
  assert.equal(w.lookYaw, 0);
  assert.equal(w.weight, 0);
  const stopped = { ...w };
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 0, STEP);
  assert.deepEqual(w, stopped);
});

test('changing pace keeps the stride phase continuous through jogging, walking and stopping', () => {
  const w = createWalker();
  w.yaw = 0;
  for (let i = 0; i < 90; i++) stepWalker(w, 0, 1, STEP);
  const walkPhase = w.phase;
  stepWalker(w, 0, 1, STEP, true);
  assert.ok(w.phase > walkPhase && w.phase - walkPhase < 0.035 && w.jog > 0 && w.jog < 0.1);
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 1, STEP, true);
  assert.equal(w.jog, 1);
  const start = { ...w };
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 1, STEP, true);
  assert.ok(Math.abs(w.z - start.z - JOG_SPEED) < 1e-7);
  assert.ok(Math.abs(w.phase - start.phase - JOG_SPEED / JOG_STRIDE) < 1e-7);
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 1, STEP);
  assert.equal(w.jog, 0);
  assert.equal(w.speed, 1.32);
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 0, STEP, true);
  assert.equal(w.speed, 0);
  assert.equal(w.weight, 0);
});

test('sprint reaches 5.7 m/s in under 0.8 seconds while version 5 ghosts use the original acceleration and speed', () => {
  const w = createWalker(0), ghost = { ...w, traversalVersion: 5 };
  for (let frame = 1; frame <= 90; frame++) {
    stepWalker(w, 0, 1, STEP, 'run', false, 0);
    stepWalker(ghost, 0, 1, STEP, 'run', false, 0);
    if (frame === 47) assert.equal(w.speed, 5.7);
    assert.ok(Math.abs(ghost.speed - Math.min(4.15, frame * 3.7 * STEP)) < 1e-8);
  }
  assert.ok(w.z > ghost.z + 2);
});

test('a run strides by distance and decelerates through a jog before stopping', () => {
  const w = createWalker();
  w.yaw = 0;
  for (let i = 0; i < 90; i++) stepWalker(w, 0, 1, STEP, 'jog');
  for (let i = 0; i < 50; i++) {
    const last = { ...w };
    stepWalker(w, 0, 1, STEP, 'run');
    assert.ok(w.run >= last.run && w.jog <= last.jog);
    assert.ok(Math.abs(w.jog + w.run - 1) < 1e-7);
    assert.ok(w.phase > last.phase && w.phase - last.phase < 0.032);
  }
  assert.equal(w.run, 1);
  const start = { ...w };
  for (let i = 0; i < 60; i++) stepWalker(w, 0, 1, STEP, 'run');
  assert.ok(Math.abs(w.z - start.z - RUN_SPEED) < 1e-7);
  assert.ok(Math.abs(w.phase - start.phase - RUN_SPEED / SPRINT_STRIDE) < 1e-7);
  stepWalker(w, 0, -1, STEP, 'run');
  assert.ok(w.speed < RUN_SPEED && w.z > start.z + 4);
  for (let i = 0; i < 120; i++) stepWalker(w, 0, -1, STEP, 'jog');
  assert.equal(w.run, 0);
  assert.equal(w.jog, 1);
  for (let i = 0; i < 90; i++) stepWalker(w, 0, 0, STEP, 'run');
  assert.equal(w.speed, 0);
  assert.equal(w.weight + w.jog + w.run, 0);
});

test('a jump carries takeoff speed through one ballistic flight and rearms after landing', () => {
  const w = createWalker();
  w.yaw = 0;
  for (let i = 0; i < 140; i++) stepWalker(w, 0, 1, STEP, 'run');
  let apex = 0, takeoffZ = 0, airborneSteps = 0;
  for (let i = 0; i < 80; i++) {
    const release = w.jumpTime > JUMP_LOAD && w.jumpTime < JUMP_LAND;
    stepWalker(w, 0, release ? 0 : 1, STEP, 'run', i === 0 || i === 28);
    apex = Math.max(apex, w.y);
    if (w.y > 0) {
      if (!airborneSteps) takeoffZ = w.z;
      airborneSteps++;
      assert.ok(w.speed > 3.7, 'Releasing movement in flight preserves takeoff momentum');
      assert.ok(w.jumpTime > JUMP_LOAD && w.jumpTime < JUMP_LAND);
    }
  }
  assert.ok(airborneSteps >= 32 && airborneSteps <= 34);
  assert.ok(apex > 0.38 && apex < 0.39);
  assert.ok(w.z - takeoffZ > 2);
  assert.equal(w.jumpTime, JUMP_END);
  assert.equal(w.y, 0);
  stepWalker(w, 0, 1, STEP, 'run', true);
  assert.equal(w.jumpTime, STEP);
});

test('camera-relative movement keeps facing through strafes, diagonals and reversals', () => {
  for (const yaw of [-3, -0.7, 0, 2.9]) {
    const w = createWalker(yaw);
    for (const [left, forward] of [[1,0], [-1,0], [1,1], [-1,-1], [0,-1], [0,1]]) {
      const dx = left * Math.cos(yaw) + forward * Math.sin(yaw);
      const dz = -left * Math.sin(yaw) + forward * Math.cos(yaw);
      for (let i = 0; i < 100; i++) {
        const vx = w.vx, vz = w.vz;
        stepWalker(w, dx, dz, STEP, 'walk', false, yaw);
        assert.ok(Math.hypot(w.vx - vx, w.vz - vz) <= 5 * STEP + 1e-9);
        assert.equal(w.yaw, yaw);
      }
      assert.ok((dx * w.vx + dz * w.vz) / (w.speed * Math.hypot(dx, dz)) > 0.9999);
      assert.ok(w.speed <= 1.320001 && w.speed >= 1);
      if (left) assert.ok((left > 0 ? w.leftStep : w.rightStep) > (forward ? 0.4 : 0.999));
      if (forward < 0) assert.ok(w.backStep > (left ? 0.3 : 0.999));
    }
    for (let i = 0; i < 60; i++) stepWalker(w, 0, 0, STEP, 'walk', false, yaw + 0.8);
    assert.ok(Math.abs(w.yaw - yaw - 0.8) < 1e-9 && w.speed === 0);
  }
});

test('a lateral jump keeps its sideward momentum when the camera turns in flight', () => {
  const w = createWalker(0);
  for (let i = 0; i < 100; i++) stepWalker(w, 1, 0, STEP, 'run', false, 0);
  for (let i = 0; i < 26; i++) stepWalker(w, 1, 0, STEP, 'run', i === 0, 0);
  assert.ok(w.y > 0.3 && w.leap < 0.001);
  const before = { ...w };
  for (let i = 0; i < 12; i++) stepWalker(w, 0, 1, STEP, 'run', false, Math.PI / 2);
  assert.ok(w.vx > 1.45 && Math.hypot(w.vx - before.vx, w.vz - before.vz) < 0.131);
  assert.ok(w.yaw > 0.5 && w.x > before.x + 0.28);
});

test('holding forward through a camera flick follows the running arc even across the yaw seam', () => {
  for (const mode of ['adventure','sprint']) for (const sign of [-1,1]) {
    const w=Object.assign(createWalker(Math.PI),{cameraSprint:1});
    const run=(angle,forward=1)=>stepWalker(w,forward*Math.sin(angle),forward*Math.cos(angle),
      STEP,'run',false,angle,false,[],[],false,false,false,mode);
    for(let i=0;i<55;i++)run(Math.PI);
    const target=Math.PI+sign*2.95;
    for(let i=0;i<28;i++){
      const yaw=w.yaw, phase=w.phase;
      run(target);
      assert.ok(w.speed>RUN_SPEED-.01 && w.run>.99 && !w.cutFoot);
      assert.ok(Math.abs(w.yaw-yaw)<.16 && Math.abs(w.vx*Math.cos(w.yaw)-w.vz*Math.sin(w.yaw))<.01);
      assert.ok(w.phase>phase);
    }
    assert.ok(Math.cos(w.yaw-target)>.999);
    // Same view, opposite movement key. A deliberate reversal still brakes.
    run(target,-1);
    assert.ok(!w.followingSprint && w.speed<RUN_SPEED-.3);
    if(mode==='sprint')assert.ok(w.cutFoot);
    for(let i=0;i<40;i++)run(target,-1);
    assert.ok(w.vx*Math.sin(target)+w.vz*Math.cos(target)<-4);
  }
});

test('a camera turn at a sprint keeps a running cadence and still allows deliberate strafing', () => {
  for (const angle of [-Math.PI * 0.75, Math.PI / 2]) {
    const w = createWalker(0);
    for (let i = 0; i < 120; i++) stepWalker(w, 0, 1, STEP, 'run', false, 0);
    let highestRate = 0;
    for (let i = 1; i <= 90; i++) {
      const yaw = angle * Math.min(i / 8, 1);
      const phase = w.phase;
      stepWalker(w, Math.sin(yaw), Math.cos(yaw), STEP, 'run', false, yaw);
      highestRate = Math.max(highestRate, (w.phase - phase) / STEP);
    }
    assert.ok(highestRate < 2.3 && w.run > 0.99 && w.leftStep + w.rightStep < 0.01);
    for (let i = 0; i < 120; i++) stepWalker(w, Math.cos(angle), -Math.sin(angle), STEP, 'run', false, angle);
    assert.ok(w.leftStep > 0.99);
    for (let i = 0; i < 120; i++) stepWalker(w, Math.sin(angle), Math.cos(angle), STEP, 'run', false, angle);
    assert.ok(w.leftStep < 0.01 && w.run > 0.99 && Math.abs(w.speed - RUN_SPEED) < 1e-6);
  }
});

test('only a fresh late jump press carries through climb recovery, and crouching cancels it', () => {
  for (const [pressAt, cancel, expectJump] of [[0.4, false, false], [0.91, true, false], [0.93, false, true]]) {
    const w = createWalker(Math.PI);
    w.x = tallPlatform.x; w.z = tallPlatform.front + 0.45;
    const tick = (jump = false, crouch = false) => stepWalker(w, 0, 0, STEP, 'jog', jump, Math.PI, crouch, courseParts, studioGround, false, false, w.vaultTime < .22 || jump);
    tick(true);
    assert.equal(w.vaultOnto, CLIMB_ONTO);
    let pressed = false, anticipation = false;
    for (let i=0; i < 180 && w.vaultTime < VAULT_END; i++) {
      const press = !pressed && w.vaultTime >= pressAt * VAULT_END;
      tick(press, cancel && pressed);
      pressed ||= press;
      if (w.jumpTime < JUMP_LOAD && w.vaultTime < VAULT_END) {
        assert.equal(w.y, 0);
        anticipation = true;
      }
    }
    tick();
    assert.equal(anticipation, expectJump);
    assert.equal(w.jumpTime < JUMP_LOAD, expectJump);
    let flights = 0, airborne = false;
    for (let i = 0; i < 150; i++) {
      tick();
      if (w.y > 0 && !airborne) flights++;
      airborne = w.y > 0;
    }
    assert.equal(flights, Number(expectJump));
    assert.equal(w.groundY, tallPlatform.frontY);
  }
});

test('a sprinting crouch carries momentum once per press and recovers to the requested pace', () => {
  const w = createWalker(0);
  const tick = (c, pace = 'run', forward = 1) => stepWalker(w, 0, forward, STEP, pace, false, 0, c);
  for (let i = 0; i < 90; i++) tick(false);
  const entry = w.z;
  for (let i = 0; i < 30; i++) tick(true);
  assert.equal(w.slide, 1);
  assert.ok(w.z - entry > 1.7 && w.speed > JOG_SPEED && w.speed < RUN_SPEED);
  for (let i = 0; i < 120; i++) tick(true);
  assert.equal(w.slide, 0);
  assert.equal(w.crouch, 0);
  assert.equal(w.speed, RUN_SPEED);
  tick(false);
  tick(true);
  assert.ok(w.slide > 0);
  for (let i = 0; i < 90; i++) tick(false, 'jog');
  assert.equal(w.speed, JOG_SPEED);
  for (let i = 0; i < 40; i++) tick(false);
  tick(true);
  const coast = w.z;
  for (let i = 0; i < 100; i++) tick(false, 'run', 0);
  assert.ok(w.z - coast > 1 && w.z - coast < 2.2);
  assert.equal(w.speed, 0);
  assert.equal(w.crouch, 0);
});

test('walking, jogging, starting a run and jumping keep ordinary crouch input', () => {
  for (const pace of ['walk', 'jog', 'run']) {
    const w = createWalker(0);
    for (let i = 0; i < (pace === 'run' ? 15 : 90); i++) stepWalker(w, 0, 1, STEP, pace);
    for (let i = 0; i < 60; i++) {
      stepWalker(w, 0, 1, STEP, pace, false, 0, true);
      assert.equal(w.slide, 0);
    }
    assert.equal(w.crouch, 1);
  }
  const w = createWalker(0);
  for (let i = 0; i < 110; i++) stepWalker(w, 0, 1, STEP, 'run', i === 90);
  assert.ok(w.y > 0);
  for (let i = 0; i < 100; i++) {
    stepWalker(w, 0, 1, STEP, 'run', false, 0, true);
    assert.equal(w.slide, 0);
  }
  assert.equal(w.crouch, 1);
});

test('a slide under the beam stays low until clear, including a late tap at the lip', () => {
  for (const distance of [3.35, 1.8, 0.95]) {
    const w = createWalker(Math.PI);
    w.z = beam.z + 7;
    const tick = (c) => stepWalker(w, 0, -1, STEP, 'run', false, Math.PI, c, courseParts, studioGround);
    for (let i = 0; i < 150 && w.z > beam.z + distance; i++) tick(false);
    let slid = false, crouchWalk = false;
    for (let i = 0; i < 200; i++) {
      tick(i === 0);
      slid ||= w.slide === 1;
      if (!roomToStand(w.x, w.z, courseParts)) {
        assert.ok(bodyHeight(w.crouch) <= beam.underside);
        crouchWalk ||= w.slide === 0 && w.crouch === 1 && w.speed > 0;
      }
    }
    assert.ok(slid && w.z < beam.z - 1);
    assert.equal(crouchWalk, distance === 3.35);
    assert.equal(w.crouch, 0);
    assert.equal(w.speed, RUN_SPEED);
  }
});

test('releasing sprint and movement on the slide press can coast to a crouched stop under the beam', () => {
  const w = createWalker(Math.PI);
  w.z = beam.z + 7;
  for (let i = 0; i < 150 && w.z > beam.z + 2.1; i++) {
    stepWalker(w, 0, -1, STEP, 'run', false, w.yaw, false, courseParts, studioGround);
  }
  stepWalker(w, 0, 0, STEP, 'jog', false, w.yaw, true, courseParts, studioGround);
  assert.ok(w.slide > 0);
  for (let i = 0; i < 160; i++) stepWalker(w, 0, 0, STEP, 'jog', i === 100, w.yaw, false, courseParts, studioGround);
  assert.ok(!roomToStand(w.x, w.z, courseParts));
  assert.equal(w.slide, 0);
  assert.equal(w.crouch, 1);
  assert.equal(w.speed, 0);
  assert.equal(w.jumpTime, JUMP_END);
});

test('sliding feet stop at the hurdle and beam supports', () => {
  for (const [x, face] of [[jumpHurdle.x, jumpHurdle.front], [beam.x + beam.width / 2 - 0.15, beam.z + beam.depth / 2]]) {
    const w = createWalker(Math.PI);
    w.x = x;
    w.z = face + 6;
    let blocked = false, pressed = false;
    for (let i = 0; i < 160; i++) {
      const press = !pressed && w.z - face <= 2.7;
      pressed ||= press;
      stepWalker(w, 0, -1, STEP, 'run', false, Math.PI, press, courseParts, studioGround);
      if (w.slide === 1) {
        assert.ok(w.z - face >= 0.87);
        blocked ||= w.speed < 0.01;
      }
    }
    assert.ok(blocked && w.z > face && w.slide === 0);
  }
});

test('the beam blocks standing travel, holds a released crouch, and lets both edges clear before rising', () => {
  for (const sign of [-1, 1]) {
    const w = createWalker(0);
    w.z = beam.z - sign * 1.8;
    const move = (c, jump = false, x = 0, z = sign) =>
      stepWalker(w, x, z, STEP, 'run', jump, 0, c, courseParts);
    for (let i = 0; i < 120; i++) move(false);
    assert.equal(w.speed, 0);
    assert.ok(roomToStand(w.x, w.z, courseParts) && w.crouch === 0);
    const lip = w.z;
    for (let i = 0; i < 120 && sign * (w.z - beam.z) < 0; i++) {
      move(true);
      if (Math.abs(w.z - lip) > 1e-6) assert.ok(bodyHeight(w.crouch) <= beam.underside);
    }
    assert.ok(Math.abs(w.z - beam.z) < 0.02);
    move(false, true);
    for (let i = 0; i < 25; i++) move(false, false, 1, 0);
    assert.equal(w.crouch, 1);
    assert.equal(w.jumpTime, JUMP_END);
    assert.ok(w.x > 0.15 && w.y === 0);
    for (let i = 0; i < 220; i++) {
      move(false);
      if (!roomToStand(w.x, w.z, courseParts)) assert.equal(w.crouch, 1);
    }
    assert.ok(sign * (w.z - beam.z) > 1 && w.crouch === 0);
    move(false, true);
    assert.ok(w.jumpTime < JUMP_END);
  }
});

test('crouch still collides with the uprights and camera endpoints stay outside the beam', () => {
  const w = createWalker(0);
  w.z = beam.z;
  w.crouch = 1;
  for (let i = 0; i < 320; i++) stepWalker(w, 1, 0, STEP, 'run', false, 0, true, courseParts);
  assert.ok(w.x > 1.4 && w.x < 1.6 && w.speed === 0);
  assert.equal(viewDistance(0, 0.75, beam.z, 1, 0, 0, 4.8), 4.8);
  assert.ok(viewDistance(0, 0.75, beam.z, 1, 0, 0, 2.05) < 1.94);
});

test('a vault commits to a clear crossing from either side and hands control back at landing', () => {
  for (const dz of [-1, 1]) {
    const yaw = Math.atan2(0.18, dz);
    const w = createWalker(yaw);
    w.x = vaultRail.x;
    w.z = vaultRail.z - dz * 0.87;
    stepWalker(w, 0.18, dz, STEP, 'jog', false, yaw, false, courseParts);
    assert.equal(w.vaultReady, 1);
    stepWalker(w, 0.18, dz, STEP, 'jog', true, yaw, false, courseParts);
    const end = w.vaultEndZ;
    let lastZ = w.z;
    for (let i = 0; i < 60 && w.vaultTime < VAULT_END; i++) {
      stepWalker(w, -1, -dz, STEP, 'walk', true, yaw + Math.PI, true, courseParts);
      assert.ok(dz * (w.z - lastZ) >= 0 && Math.abs(w.z - lastZ) < 0.08);
      assert.equal(w.crouch, 0);
      assert.equal(w.jumpTime, JUMP_END);
      lastZ = w.z;
    }
    assert.equal(w.vaultTime, VAULT_END);
    assert.equal(w.z, end);
    assert.ok(dz * (w.z - vaultRail.z) > 0.9 && w.y === 0 && w.speed > 1);
    stepWalker(w, 0, dz, STEP, 'walk', true, yaw, false, courseParts);
    assert.equal(w.jumpTime, STEP);
  }
});

test('diagonal rail vaults keep their approach line through touchdown from either side', () => {
  for (const side of [-1, 1]) for (const angle of [-60, -45, -30, 30, 45, 60]) {
    const dx = Math.sin(angle * Math.PI / 180), dz = side * Math.cos(angle * Math.PI / 180);
    const heading = Math.atan2(dx, dz);
    // At 45 degrees, use forward + strafe with the camera looking squarely at the rail.
    const facing = Math.abs(angle) === 45 ? Math.atan2(0, side) : heading;
    const w = createWalker(facing);
    w.x = vaultRail.x - dx * 0.68 / Math.abs(dz);
    w.z = vaultRail.z - side * 0.68;
    const tick = (press) => stepWalker(w, dx, dz, STEP, 'jog', press, facing, false, courseParts);
    tick(false);
    assert.equal(w.vaultReady, 1);
    tick(true);
    assert.ok(w.vaultTime < VAULT_END);
    for (let i = 0; i < 60 && w.vaultTime < VAULT_END; i++) {
      tick(false);
      const lateralError = (w.x - vaultRail.x) * dz - (w.z - vaultRail.z) * dx;
      assert.ok(Math.abs(lateralError) < 1e-5);
    }
    assert.equal(w.vaultTime, VAULT_END);
    assert.ok(side * (w.z - vaultRail.z) > 0.89 && w.y === 0);
    assert.ok(Math.cos(w.yaw - heading) > 0.999 && w.vx * dx + w.vz * dz > 1);
  }
});

test('vaulting requires forward intent, a reachable face, and room above and beyond it', () => {
  const blocked = (x, z, dx, dz, parts, yaw = Math.PI) => {
    const w = createWalker(yaw);
    w.x = x; w.z = z;
    stepWalker(w, dx, dz, STEP, 'walk', true, yaw, false, parts);
    assert.equal(w.vaultTime, VAULT_END);
    assert.equal(w.jumpTime, STEP);
  };
  const { x, z } = vaultRail;
  for (const [dx, dz] of [[0, 1], [1, 0], [0, 0]]) blocked(x, z + 0.75, dx, dz, courseParts);
  blocked(x, z + 0.75, 0, -1, courseParts, 0);
  blocked(x + vaultRail.w/2 - 0.3, z + 0.75, 0, -1, courseParts);
  blocked(x, z + 0.75, 1, -0.2, courseParts);
  blocked(x + 0.6, z + 0.75, 1, -1, courseParts);
  blocked(x - 0.75, z + 0.75, 1, -1, [...courseParts,
    { x: x + 0.9, y: 0, z: z - 0.9, w: 0.2, h: 1, d: 0.2, kind: 'post' }]);
  blocked(x, z + 1.4, 0, -1, courseParts);
  for (const [y, obstacleZ] of [[0, z - 1.1], [1.8, z]]) {
    blocked(x, z + 0.75, 0, -1, [...courseParts, { x, y, z: obstacleZ, w: 1, h: 0.25, d: 0.3, kind: 'bar' }]);
  }
});

test('a standing, diagonal or airborne approach can climb the beam from either side', () => {
  for (const side of [-1, 1]) for (const angle of [0, Math.PI/4, -Math.PI/3]) {
    const dx = Math.sin(angle), dz = side * Math.cos(angle);
    const yaw = Math.atan2(dx, dz), w = createWalker(yaw);
    const early = angle < 0;
    const gap = early ? 1.38 : 0.48;
    w.z = beam.z - side * (beam.depth/2 + gap);
    w.x = -dx * gap / Math.abs(dz);
    if (early) { w.speed = 2.75; w.vx = dx * w.speed; w.vz = dz * w.speed; }
    const tick = (press) => stepWalker(w, dx, dz, STEP, 'jog', press, yaw, false, courseParts, studioGround);
    tick(false);
    assert.equal(w.climbReady, Number(!early));
    tick(true);
    let highest = 0;
    for (let i = 0; i < 180; i++) {
      tick(false);
      highest = Math.max(highest, w.y);
      if (w.vaultOnto === CLIMB_OVER && w.vaultTime === VAULT_END) break;
    }
    assert.equal(w.vaultOnto, CLIMB_OVER);
    assert.equal(w.vaultTime, VAULT_END);
    if (early) assert.ok(w.vaultJumpTime > JUMP_LOAD);
    assert.ok(highest > 1.35 && side * (w.z - beam.z) > 1.3 && w.y === 0);
    assert.ok(w.vz * side > 0.8);
  }
});

test('the tall deck accepts a climb on all four faces and carries the character across and back to the floor', () => {
  const p = tallPlatform;
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const yaw = Math.atan2(dx, dz), w = createWalker(yaw);
    w.x = p.x - dx * (p.w / 2 + 1.4);
    w.z = (p.front + p.back) / 2 - dz * ((p.front - p.back) / 2 + 1.4);
    const tick = (moving, jump = false) => stepWalker(w, moving ? dx : 0, moving ? dz : 0, STEP, 'jog', jump, yaw, false, courseParts, studioGround, false, false, jump || w.vaultTime < VAULT_END);
    for (let i = 0; i < 90; i++) tick(true);
    assert.equal(w.groundY, 0);
    tick(false);
    assert.equal(w.climbReady, 1);
    tick(false, true);
    for (let i = 0; i < 160; i++) tick(false);
    assert.equal(w.vaultOnto, CLIMB_ONTO);
    assert.equal(w.groundY, p.frontY);
    assert.equal(w.y, 0);
    assert.equal(w.speed, 0);
    tick(false, true);
    let peak = 0;
    for (let i = 0; i < 90; i++) { tick(false); peak = Math.max(peak, w.y); }
    assert.ok(peak > 0.25 && w.y === 0 && w.groundY === p.frontY);
    let dropped = false;
    for (let i = 0; i < 230; i++) { tick(true); dropped ||= w.groundY === 0 && w.y > 0.35; }
    assert.ok(dropped && w.groundY === 0 && w.y === 0);
  }
});

test('two sprint jumps cross the deck course with a foot landing and a descending two-hand catch', () => {
  for (const extraHeight of [0, 4]) {
    const decks = jumpDecks.map(p => ({ ...p, frontY: p.frontY + extraHeight, backY: p.backY + extraHeight,
      travelFront: p.travelFront + extraHeight, travelBack: p.travelBack + extraHeight }));
    const [start, middle, far] = decks, w = createWalker(Math.PI);
    w.x = start.x; w.z = start.front - 0.42; w.groundY = start.frontY;
    let presses = 0, catches = 0, landed = false;
    for (let i = 0; i < 390; i++) {
      const press = presses < 2 && w.z <= decks[presses].back + jumpLineInset;
      if (press) presses++;
      const lastHeight = w.groundY + w.y, before = w.vaultTime;
      stepWalker(w, 0, catches ? 0 : -1, STEP, 'run', press, Math.PI, false, [], decks, false, false, presses === 2);
      landed ||= !w.y && w.groundY === middle.frontY && w.z < middle.front - 0.1;
      if (w.vaultTime < before) {
        assert.ok(landed && presses === 2 && w.vaultGapCatch && w.vaultOnto === CLIMB_ONTO);
        assert.ok(w.vaultEntryVerticalSpeed < -2 && w.vaultStartZ > far.front);
        assert.ok(Math.abs(w.groundY + w.y - lastHeight) < 0.09);
        catches++;
      }
    }
    assert.ok(presses === 2 && catches === 1 && w.z < far.front - 0.8);
    assert.ok(Math.abs(w.groundY - far.frontY) < 1e-8 && w.y === 0 && w.speed === 0);
  }
});

test('a sprint jump pressed just off the edge takes off once, but a later press during the fall cannot launch', () => {
  const [start, middle] = jumpDecks;
  for (const delay of [2, 9, 10]) {
    const w = createWalker(Math.PI);
    w.x = start.x; w.z = start.front - 0.42; w.groundY = start.frontY;
    let ticksOffDeck = 0, takeoffs = 0;
    for (let i = 0; i < 160; i++) {
      if (w.groundY === 0 && w.y > 0) ticksOffDeck++;
      const lastSpeed = w.verticalVelocity;
      stepWalker(w, 0, -1, STEP, 'run', ticksOffDeck === delay || ticksOffDeck === delay + 6, Math.PI, false, [], jumpDecks);
      if (lastSpeed <= 0 && w.verticalVelocity > 0) takeoffs++;
      if (ticksOffDeck && w.y === 0) break;
    }
    assert.equal(takeoffs, delay <= 9 ? 1 : 0);
    assert.equal(w.groundY, delay <= 9 ? middle.frontY : 0);
  }
});

test('walking, partial stick and sprinting get nine ticks to jump after the last supported step', () => {
  const [start] = jumpDecks;
  for (const armed of [false, true]) for (const pace of ['walk', 'jog', 'run']) {
    const w = createWalker(Math.PI);
    w.combatMoves = Number(armed);
    w.x = start.x; w.z = start.back + 1; w.groundY = start.frontY;
    const move = (a, press) =>
      stepWalker(a, 0, pace === 'jog' ? -.42 : -1, STEP, pace, press, Math.PI, false, [], jumpDecks,
        false, false, false, armed ? 'combat' : 'adventure');
    for (let i = 0; !w.y && i < 90; i++) move(w, false);
    assert.ok(w.y && !w.groundY);
    for (let tick = 1; tick <= 11; tick++) {
      const a = { ...w };
      move(a, true);
      assert.equal(a.verticalVelocity > 0, tick <= 9, [armed, pace, tick].join(' '));
      if (tick <= 9) {
        assert.equal(a.jumpBuffer, 0);
        assert.equal(a.edgeGrace, 0);
        assert.equal(!!a.edgeLeap, armed && pace === 'run');
      }
      move(w, false);
    }
  }
});

test('version 21 retains the original speed cutoff and sprint timing on the same deck', () => {
  const [start] = jumpDecks;
  for (const pace of ['walk', 'run']) for (const delay of [1, 2, 9]) {
    const w = Object.assign(createWalker(Math.PI), { traversalVersion: 21, x: start.x,
      z: start.back + 1, groundY: start.frontY });
    const move = (press) => stepWalker(w, 0, -1, STEP, pace, press, Math.PI, false, [], jumpDecks);
    for (let i = 0; !w.y && i < 90; i++) move(false);
    assert.ok(w.y);
    for (let tick = 1; tick < delay; tick++) move(false);
    move(true);
    assert.equal(w.verticalVelocity > 0, pace === 'run' && delay <= 2);
  }
});

test('a jump queued at touchdown survives a deck with only one to three running steps left', () => {
  const [start] = jumpDecks;
  for (const steps of [1, 2, 3]) for (const tap of [-1, 0, 1, steps]) {
    // The incoming jump lands within a few ticks of the far lip. The foot
    // still has support for 9 cm past the visible edge.
    const w = Object.assign(createWalker(Math.PI), { x: start.x, z: start.back - .09 + (steps + .5) * RUN_SPEED * STEP,
      speed: RUN_SPEED, vz: -RUN_SPEED, groundY: start.frontY, y: .01, verticalVelocity: -2.7,
      jumpTime: JUMP_LAND - .004, launchFoot: 1 });
    for (let tick = 0; tick <= steps + 1; tick++) {
      stepWalker(w, 0, -1, STEP, 'run', tick === tap, Math.PI, false, [], jumpDecks, false, false, true);
      if (!tick) assert.ok(!w.y && w.groundY === start.frontY);
    }
    assert.equal(w.verticalVelocity > 0, tap >= 0, [steps, tap].join(' '));
    if (tap >= 0) {
      assert.equal(w.launchFoot, -1);
      assert.equal(w.jumpBuffer, 0);
      assert.equal(w.edgeGrace, 0);
    }
  }
});

test('sprinting across a gap at an angle takes a reachable lip and runs out on top', () => {
  const [, middle, far] = jumpDecks;
  for (const side of [-1, 1]) for (const [angle, inset, expected] of [
    [20, 1.8, CLIMB_ONTO], [32, 1.4, CLIMB_ONTO], [20, 1, HAND_VAULT], [38, .7, HAND_VAULT],
    [20, 2.5, 0], [45, 1.3, 0]
  ]) {
    const yaw = Math.PI - side * angle * Math.PI / 180;
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const w = Object.assign(createWalker(yaw), {
      x: middle.x - side * 1.79, z: middle.back + inset, groundY: middle.frontY,
      vx: RUN_SPEED * dx, vz: RUN_SPEED * dz, speed: RUN_SPEED, combatMoves: 1, forwardMantle: 1
    });
    const route = [side, angle, inset].join(' ');
    for (let i = 0; i < 135; i++) {
      stepWalker(w, dx, dz, STEP, 'run', i === 0, yaw, false, courseParts, studioGround, false, false, false, 'sprint');
      if (expected) assert.equal(w.action, 0, route);
      if (expected === HAND_VAULT) assert.ok(w.speed > 3.5, route);
      if (i > 10 && !w.y && w.vaultTime === VAULT_END) break;
    }
    assert.equal(w.vaultOnto, expected, route);
    assert.equal(w.groundY, expected ? far.frontY : 0, route);
    if (expected) {
      assert.ok(w.vaultGapCatch && w.vaultTime === VAULT_END && !w.y, route);
      assert.ok(Math.abs(w.x - far.x) < far.w/2 && w.z < far.front && w.speed >= RUN_SPEED - .001, route);
    }
  }
  // Reproduce the tick just after a glancing impact. Only the component
  // along the deck survives, so comparing total velocity to input fails.
  const yaw = Math.PI - .4;
  for (const route of ['inward', 'reverse', 'ceiling', 'outside']) {
    const w = Object.assign(createWalker(yaw), {
      x: route === 'outside' ? far.x + far.w/2 + .25 : far.x, z: far.front + .37,
      y: far.frontY - .74, verticalVelocity: -4.7, speed: 2.2, vx: 2.2, airSpeed: -1,
      jumpOriginY: middle.frontY, jumpTime: JUMP_LAND - .001, combatMoves: 1, forwardMantle: 1
    });
    const parts = route === 'ceiling' ?
      [{ kind: 'bar', x: far.x, z: far.front - .9, y: far.frontY + 1.1, w: far.w, d: .3, h: .18 }] : [];
    stepWalker(w, Math.sin(yaw), route === 'reverse' ? 1 : Math.cos(yaw), STEP, 'run', false, yaw,
      false, parts, studioGround, false, false, false, 'sprint');
    assert.equal(!!w.vaultGapCatch, route === 'inward', route);
  }
});

test('a sprint up the side of the stair landing carries the run through the plant and respects release and clearance', () => {
  const { x, w: width, front, going, count, deck, rise } = stairCourse;
  const z = front - going * count - deck / 2;
  for (const sign of [-1, 1]) for (const gear of [0, 1]) for (const route of ['run', 'high', 'late', 'release', 'blocked']) {
    const yaw = sign * Math.PI / 2, edge = x - sign * width / 2;
    const gap = route === 'high' ? 3.2 : route === 'late' ? .37 : .8;
    const w = Object.assign(createWalker(yaw), { x: edge - sign * gap, z, speed: RUN_SPEED, vx: sign * RUN_SPEED,
      combatMoves: gear, forwardMantle: 1 });
    const parts = route === 'blocked' ?
      [{ kind: 'post', x: edge + sign * .74, z, w: .2, d: .2, y: rise * count, h: 1.7 }] : [];
    let climbing = 0;
    for (let i = 0; i < 90; i++) {
      const before = w.x;
      stepWalker(w, route === 'release' && i > 2 ? 0 : sign, 0, STEP, 'run', i === 0, yaw,
        false, parts, studioGround, false, false, false, gear ? 'sprint' : 'adventure');
      if (route === 'blocked') {
        assert.ok(w.vaultTime === VAULT_END && (w.x - edge) * sign < 0);
        continue;
      }
      assert.ok((w.x - before) * sign > 0, route);
      if (route === 'run') assert.ok(w.speed > 4.6, 'braked during the plant');
      if (w.vaultTime < VAULT_END) climbing++;
      else if (climbing) break;
    }
    if (route === 'blocked') continue;
    assert.ok(climbing && climbing <= 21 && w.vaultOnto === HAND_VAULT && w.vaultTime === VAULT_END);
    assert.equal(w.groundY, count * rise);
    assert.equal(w.vx * sign, route === 'release' ? 0 : RUN_SPEED);
  }
});

test('a gap catch needs a jump, sufficient range, forward intent, room for both hands and a clear deck', () => {
  const [, middle, far] = jumpDecks;
  for (const scenario of ['jog', 'walk off', 'early', 'reverse', 'corner', 'ceiling', 'old corner']) {
    const w = createWalker(Math.PI);
    if (scenario === 'old corner') w.traversalVersion = 8;
    w.x = scenario.endsWith('corner') ? middle.x + middle.w / 2 - 0.12 : middle.x;
    w.z = middle.front - 0.42; w.groundY = middle.frontY;
    const parts = scenario === 'ceiling' ? [
      { kind: 'bar', x: far.x, z: far.front - 0.9, y: far.frontY + 1.1, w: far.w, d: 0.3, h: 0.18 }
    ] : [];
    let pressed = false;
    for (let frame = 0; frame < 270; frame++) {
      const press = !pressed && scenario !== 'walk off' && w.z <= middle.back + (scenario === 'early' ? 2.4 : jumpLineInset);
      pressed ||= press;
      const away = scenario === 'reverse' && w.groundY === 0;
      const before = w.x;
      stepWalker(w, 0, away ? 1 : -1, STEP, scenario === 'jog' ? 'jog' : 'run', press, Math.PI, false, parts, jumpDecks, false, false, pressed);
      if (scenario === 'corner') {
        assert.ok(Math.abs(w.x - before) < .03, 'grip shifted sideways in a single frame');
        if (w.groundY === far.frontY && w.vaultTime === VAULT_END) break;
      } else assert.equal(w.vaultTime, VAULT_END, scenario);
      if (w.groundY === 0 && w.y === 0) break;
    }
    if (scenario === 'corner') {
      assert.equal(w.groundY, far.frontY);
      assert.ok(w.x <= far.x + far.w / 2 - .41 && w.vaultGapCatch);
    } else assert.ok(w.groundY === 0 && w.y === 0, scenario);
  }
});

test('a high ledge needs reachable hands, room to stand, and a supported landing', () => {
  const p = tallPlatform;
  const probe = (x, surface = p, parts = [], surfaces = [surface]) => {
    const w = createWalker(Math.PI);
    w.x = x; w.z = surface.front + 0.45;
    stepWalker(w, 0, -1, STEP, 'walk', true, Math.PI, false, parts, surfaces);
    return w.vaultOnto;
  };
  assert.equal(probe(p.x), CLIMB_ONTO);
  assert.equal(probe(p.x + p.w / 2 - 0.12), CLIMB_ONTO);
  assert.equal(probe(p.x + p.w / 2 + 0.18), 0);
  assert.equal(probe(p.x + p.w / 2 - .05, p, [{ kind: 'post', x: p.x + p.w / 2 - .65,
    z: p.front - .6, y: p.frontY, w: .12, h: 1.6, d: .12 }]), 0);
  assert.equal(probe(p.x, { ...p, frontY: 2.5, backY: 2.5, travelFront: 2.5, travelBack: 2.5 }), 0);
  assert.equal(probe(p.x, { ...p, back: p.front - 0.45 }), 0);
  assert.equal(probe(p.x, p, [{ kind: 'bar', x: p.x, y: p.frontY + 1.1, z: p.front - 0.9, h: 0.16, d: 0.34, w: 1 }]), 0);
  const block = { ...p, front: p.front + 0.28, back: p.front + 0.12, frontY: 0.6, backY: 0.6, travelFront: 0.6, travelBack: 0.6 };
  assert.notEqual(probe(p.x, p, [], [p, block]), CLIMB_ONTO);
});

test('climbing uses the visible box dimensions and needs both a clear grip and a clear landing', () => {
  const timber = courseParts.find(p => p.kind === 'bar');
  function probe(parts, x, z, yaw, crouch = false) {
    const w = createWalker(yaw);
    w.x = x; w.z = z;
    stepWalker(w, 0, 0, STEP, 'walk', true, yaw, crouch, parts);
    return w;
  }
  const z = timber.z + timber.d/2 + 0.5;
  const rotated = { ...timber, w: timber.d, d: timber.w, x: 4, z: 6 };
  const sideways = probe([rotated], rotated.x + rotated.w/2 + 0.5, rotated.z, -Math.PI/2);
  assert.equal(sideways.vaultOnto, CLIMB_OVER);
  for (let i = 0; i < 140; i++) stepWalker(sideways, 0, 0, STEP, 'walk', false, -Math.PI/2, false, [rotated]);
  assert.ok(sideways.x < rotated.x - 1 && sideways.y === 0 && sideways.speed === 0);
  const obstruction = { ...timber, w: 0.25, d: 0.25 };
  for (const w of [
    probe(courseParts, timber.x, z, 0), probe(courseParts, timber.x + timber.w/2 - 0.30, z, Math.PI),
    probe(courseParts, timber.x, z, Math.PI, true), probe(courseParts, timber.x, timber.z, Math.PI),
    probe([{ ...timber, y: 2.1 }], timber.x, z, Math.PI),
    probe([...courseParts, { ...obstruction, y: 2.35 }], timber.x, z, Math.PI),
    probe([...courseParts, { ...obstruction, y: 0, z: timber.z - 1.45 }], timber.x, z, Math.PI)
  ]) assert.equal(w.vaultTime, VAULT_END);
});

test('the connected course carries a walker smoothly in either direction at all three paces', () => {
  const { x, front, rise, going, count } = stairCourse;
  const ramp = studioRamp;
  for (let i = 0; i < count; i++) {
    assert.equal(groundAt(x, front - (i + 0.5) * going, studioGround), (i + 1) * rise);
  }
  for (const pace of ['walk', 'jog', 'run']) for (const dz of [-1, 1]) {
    const w = createWalker(dz < 0 ? Math.PI : 0);
    w.x = x;
    w.z = dz < 0 ? front + 1 : ramp.back - 1;
    let highest = 0;
    for (let i = 0; i < 780; i++) {
      const old = w.groundY;
      stepWalker(w, 0, dz, STEP, pace, false, w.yaw, false, courseParts, studioGround);
      assert.ok(Math.abs(w.groundY - old) < 0.032 && w.y === 0);
      highest = Math.max(highest, w.groundY);
    }
    assert.equal(highest, rise * count);
    assert.equal(w.groundY, 0);
    assert.ok(dz < 0 ? w.z < ramp.back : w.z > front);
  }
});

test('the landing blocks a side approach, supports a jump and can be walked off', () => {
  const deck = studioGround.find(p => p.kind === 'landing');
  const w = createWalker();
  w.z = (deck.front + deck.back) / 2;
  w.x = deck.x - deck.w/2 - 1;
  const move = (x, jump = false) => stepWalker(w, x, 0, STEP, 'walk', jump, Math.PI, false, courseParts, studioGround);
  for (let i = 0; i < 120; i++) move(1);
  assert.equal(w.groundY, 0);
  assert.ok(w.x < deck.x - deck.w/2 - 0.3);
  w.x = deck.x;
  w.groundY = deck.frontY;
  let apex = 0;
  for (let i = 0; i < 75; i++) { move(0, !i); apex = Math.max(apex, w.y); }
  assert.ok(apex > 0.38 && apex < 0.39 && w.y === 0 && w.groundY === deck.frontY);
  let falling = 0, previousHeight = deck.frontY;
  for (let i = 0; i < 200; i++) {
    // After grace expires, pressing Jump during the fall cannot lift the feet.
    move(1, falling >= 10 && w.y > 0);
    const feet = w.groundY + w.y;
    assert.ok(feet <= previousHeight + 1e-7 && previousHeight - feet < 0.08);
    if (w.y > 0) { falling++; assert.equal(w.jumpTime, JUMP_END); }
    previousHeight = feet;
  }
  assert.ok(falling >= 24 && falling <= 28 && w.groundY + w.y === 0);
});

test('a travelling jump lands at the new elevation on either ramp heading', () => {
  const ramp = studioRamp;
  const landingTime = [];
  for (const dz of [-1, 1]) {
    const w = createWalker(dz < 0 ? Math.PI : 0);
    w.x = ramp.x;
    w.z = dz < 0 ? ramp.front + 0.85 : ramp.back - 0.85;
    w.groundY = groundAt(w.x, w.z, studioGround, true);
    const advance = (jump = false) => stepWalker(w, 0, dz, STEP, 'jog', jump, w.yaw, false, courseParts, studioGround);
    for (let i = 0; i < 55; i++) advance();
    let flying = false, takeoffY = 0;
    for (let tick = 0; tick < 100; tick++) {
      const previousY = w.groundY;
      advance(tick === 0);
      if (w.y > 0 && !flying) { flying = true; takeoffY = previousY; }
      if (flying && w.y === 0) {
        assert.ok(dz * (w.groundY - takeoffY) > 0.16);
        assert.ok(w.jumpTime >= JUMP_LAND);
        landingTime.push((tick + 1) * STEP);
        break;
      }
    }
  }
  assert.equal(landingTime.length, 2);
  assert.ok(landingTime[0] > JUMP_LAND && landingTime[1] < JUMP_LAND);
});

test('camera rays stop at the wedge face and pass through the space above its low end', () => {
  const p = studioRamp;
  const z = p.back + 0.25 * (p.front - p.back);
  const y = groundAt(p.x, z, studioGround);
  const x = p.x - p.w / 2 - 1;
  assert.equal(surfaceHit(p, x, y + 0.15, z, 1, 0, 0), Infinity);
  assert.ok(viewDistance(x, y - 0.05, z, 1, 0, 0, 4) < 1);
  const fromAbove = surfaceHit(p, p.x, y + 2, z, 0, -1, 0);
  assert.ok(fromAbove > 1.9 && fromAbove < 2);
});

test('a directed jump reaches the second tread from the foot of the stairs and either side wall', () => {
  const tread = studioGround[1], z = (tread.back + tread.front) / 2;
  for (const [x, startZ, dx, dz] of [
    [tread.x, stairCourse.front + 0.25, 0, -1],
    [tread.x - tread.w/2 - 0.37, z, 1, 0], [tread.x + tread.w/2 + 0.37, z, -1, 0]
  ]) {
    const w = createWalker(Math.atan2(dx, dz));
    w.x = x; w.z = startZ;
    let leftGround = false, landed = false;
    for (let i = 0; i < 85; i++) {
      stepWalker(w, dx, dz, STEP, 'walk', i === 0, w.yaw, false, courseParts, studioGround);
      assert.equal(w.vaultTime, VAULT_END);
      if (w.y > 0) leftGround = true;
      if (leftGround && w.y === 0) {
        assert.ok(w.z <= tread.front && w.z >= tread.back && Math.abs(w.x - tread.x) < tread.w/2);
        assert.equal(w.groundY, tread.frontY);
        landed = true;
        break;
      }
    }
    assert.ok(landed);
  }
});

test('the takeoff push survives releasing the movement key after leaving the floor', () => {
  const tread = studioGround[1], w = createWalker(Math.PI / 2);
  w.x = tread.x - tread.w / 2 - 0.37;
  w.z = (tread.back + tread.front) / 2;
  let airborne = false;
  for (let i = 0; i < 85; i++) {
    stepWalker(w, airborne ? 0 : 1, 0, STEP, 'walk', i === 0, w.yaw, false, courseParts, studioGround);
    airborne ||= w.y > 0;
  }
  assert.ok(airborne && w.x > tread.x - tread.w / 2);
  assert.ok(Math.abs(w.groundY - tread.frontY) < 1e-6);
});

test('a side vault lands on the deck from either face and checks the landing and headroom before committing', () => {
  const deck = studioGround.find(p => p.kind === 'landing');
  for (const side of [-1, 1]) for (const atRest of [true, false]) {
    const yaw = Math.atan2(side, 0.15);
    const w = createWalker(yaw);
    w.x = deck.x - side * (deck.w/2 + 0.45); w.z = (deck.front + deck.back)/2;
    const dx = atRest ? 0 : side, dz = atRest ? 0 : 0.15;
    const action = (press) => stepWalker(w, dx, dz, STEP, 'walk', press, yaw, false, courseParts, studioGround);
    action(false); assert.equal(w.vaultReady, 1);
    action(true);
    assert.equal(w.vaultOnto, 1);
    for (let i = 0; i < 75 && w.vaultTime < VAULT_END; i++) action(false);
    assert.ok(w.x === w.vaultEndX && Math.abs(w.x - deck.x) < deck.w / 2 - 0.35 && w.y === 0);
    assert.equal(w.groundY, deck.frontY);
    if (atRest) assert.equal(w.speed, 0);
    action(false);
    assert.equal(w.vaultReady, 0);
    assert.equal(w.groundY, deck.frontY);
  }
  for (const [offset, width, height] of [[-0.1, 0.4, 2], [0.7, 0.3, 0.92]]) {
    const yaw = Math.PI / 2, w = createWalker(yaw);
    const edge = deck.x - deck.w/2;
    w.x = edge - 0.55; w.z = (deck.back + deck.front)/2;
    const part = { x: edge + offset, z: w.z, w: width, d: 0.25, y: height, h: 0.3, kind: 'bar' };
    stepWalker(w, 1, 0, STEP, 'walk', true, yaw, false, [...courseParts, part], studioGround);
    assert.equal(w.vaultTime, VAULT_END);
    assert.equal(w.jumpTime, STEP);
  }
});

test('deliberate vaults reach the landing from the foot of the stairs and from the ramp toe', () => {
  const ramp = studioRamp;
  for (const dz of [-1, 1]) {
    const w = createWalker(dz < 0 ? Math.PI : 0);
    w.x = stairCourse.x; w.z = dz < 0 ? stairCourse.front + 0.65 : ramp.back - 0.65;
    const tick = (press = false) => stepWalker(w, 0, 0, STEP, 'walk', false, w.yaw, false, courseParts, studioGround, press);
    let actions = 0, support = 0;
    while (support < 0.89 && actions < 8) {
      tick();
      assert.equal(w.stepVaultReady, 1);
      tick(true);
      assert.equal(w.vaultOnto, STEP_VAULT);
      let apex = 0;
      for (let i = 0; i < 75 && w.vaultTime < VAULT_END; i++) {
        apex = Math.max(apex, w.y);
        tick();
      }
      const higher = groundAt(w.x, w.z, studioGround);
      assert.ok(higher > support && w.vaultTime === VAULT_END && apex > 0.25);
      assert.ok(w.y === 0 && w.speed === 0 && w.jumpTime === JUMP_END);
      support = higher;
      actions++;
    }
    assert.ok(actions >= 3 && support > 0.89);
    tick(true);
    assert.equal(w.vaultTime, VAULT_END);
  }
});

test('vaults reach every tread from either side and find unmarked front and back faces', () => {
  const box = { ...studioGround[0], kind: 'landing', frontY: 0.65, backY: 0.65, travelFront: 0.65, travelBack: 0.65 };
  for (const sign of [-1, 1]) {
    for (const p of studioGround.filter(p => p.kind === 'tread')) {
      const w = createWalker(Math.atan2(sign, 0));
      w.x = p.x - sign * (p.w / 2 + 0.42); w.z = (p.back + p.front) / 2;
      stepWalker(w, 0, 0, STEP, 'walk', false, w.yaw, false, [], studioGround, true);
      assert.ok(w.vaultTime < VAULT_END);
      assert.equal(w.vaultOnto, p.frontY < 0.43 ? STEP_VAULT : HAND_VAULT);
      assert.equal(groundAt(w.vaultEndX, w.vaultEndZ, studioGround), p.frontY);
    }
    const w = createWalker(sign < 0 ? Math.PI : 0);
    w.x = box.x; w.z = sign < 0 ? box.front + 0.50 : box.back - 0.50;
    stepWalker(w, 0, 0, STEP, 'walk', false, w.yaw, false, [], [box], true);
    assert.equal(w.vaultOnto, HAND_VAULT);
    assert.equal(w.vaultEndY, box.frontY);
  }
});

test('unmarked collision boxes support a climb, a pause and a walk off the far edge', () => {
  for (const kind of ['base','wall','post','bar']) for (const height of [.32,.78,1.32,1.92,2.24]) {
    const yaw = kind==='post' ? .54 : 0, c=Math.cos(yaw), s=Math.sin(yaw);
    const p = {kind,x:0,z:0,y:0,h:height,w:2.5,d:2,orientation:yaw?{c,s}:undefined};
    const w=Object.assign(createWalker(yaw),{x:-1.37*s,z:-1.37*c,forwardMantle:1,combatMoves:1});
    const tick=(move,jump=false)=>stepWalker(w,s*move,c*move,STEP,'jog',jump,yaw,false,[p],[]);
    let committed=false;
    for(let i=0;i<130;i++){
      tick(committed?0:1,!i);
      committed ||= w.vaultTime<VAULT_END;
    }
    assert.ok(committed && !w.y && w.groundY===height,`${kind} at ${height}m`);
    for(let i=0;i<115;i++)tick(1);
    assert.ok(w.x*s+w.z*c>1 && !w.groundY && !w.y);
  }
});

test('a directed jump stretches for a near miss on both solid boxes and landing decks', () => {
  for (const solid of [true,false]) for (const [height,distance,speed,success] of [
    [2.87,.37,0,true], [2.87,2.1,JOG_SPEED,true], [1.75,3.3,JOG_SPEED,true],
    [3.3,.37,0,false], [1.75,3.8,JOG_SPEED,false]
  ]) {
    const w=Object.assign(createWalker(Math.PI),{forwardMantle:1,combatMoves:1,z:distance,speed,vz:-speed});
    const parts=solid?[{kind:'wall',x:0,z:-2,y:0,w:4,d:4,h:height}]:[];
    const ground=solid?[]:[{kind:'landing',x:0,w:4,front:0,back:-4,
      frontY:height,backY:height,travelFront:height,travelBack:height}];
    let caught=false;
    for(let i=0;i<135;i++){
      const feet=w.groundY+w.y;
      stepWalker(w,0,caught?0:-1,STEP,'jog',!i,Math.PI,false,parts,ground);
      if(!caught && w.vaultTime<VAULT_END){
        assert.ok(w.vaultJumpTime>JUMP_LOAD && Math.abs(w.groundY+w.y-feet)<.08);
        caught=true;
      }
    }
    assert.equal(caught,success,`solid ${solid}, height ${height}, distance ${distance}`);
    assert.equal(w.groundY,success?height:0);
    assert.equal(w.y,0);
  }
});

test('live solids stop offering a climb when moved, removed or blocked', () => {
  const box={kind:'wall',x:0,z:1.37,y:0,h:1.32,w:3,d:2};
  const parts=[box];
  const w=Object.assign(createWalker(0),{forwardMantle:1});
  function ready(){
    stepWalker(w,0,0,STEP,'jog',false,0,false,parts,[]);
    return w.climbReady;
  }
  assert.equal(ready(),1);
  box.x=4;
  assert.equal(ready(),0);
  box.x=0;
  box.moving=true;
  assert.equal(ready(),0);
  box.moving=false;
  parts.push({kind:'bar',x:0,y:2.5,z:1,w:2,h:.15,d:1});
  assert.equal(ready(),0);
  parts.pop();
  assert.equal(ready(),1);
  parts.pop();
  assert.equal(ready(),0);
});

test('a deliberate low vault needs a higher foothold, body clearance and a standing takeoff', () => {
  const p = studioGround[0], low = [{ ...p, front: 0, back: -2 }];
  const blocker = { x: p.x + 0.26, y: 1.99, z: 0.09, w: 0.10, d: 0.10, h: 0.2, kind: 'bar' };
  const shoulderWall = { ...p, x: p.x + 0.27, w: 0.10, front: 0.13, back: 0.09, frontY: 1.5, backY: 1.5 };
  for (const scenario of ['downhill', 'backward', 'wall', 'overhead', 'narrow', 'flat', 'crouched', 'airborne']) {
    const w = createWalker(scenario === 'backward' || scenario === 'downhill' ? 0 : Math.PI);
    w.x = p.x; w.z = scenario === 'downhill' ? -0.6 : 0.6;
    if (scenario === 'airborne') w.y = 0.1;
    const surfaces = scenario === 'wall' ? [...low, shoulderWall] : scenario === 'flat' ? [] :
      scenario === 'narrow' ? [{ ...low[0], w: 0.24 }] : low;
    stepWalker(w, 0, scenario === 'backward' ? -1 : 0, STEP, 'walk', false, w.yaw, scenario === 'crouched',
      scenario === 'overhead' ? [blocker] : [], surfaces, true);
    assert.equal(w.vaultTime, VAULT_END, scenario);
    assert.equal(w.stepVaultReady, 0, scenario);
  }
});

test('a single early jump can catch the rail during its load, ascent or descent', () => {
  for (const sign of [-1, 1]) for (const distance of [1.45, 2.25, 2.85]) {
    const w = createWalker(sign < 0 ? Math.PI : 0);
    w.x = vaultRail.x; w.z = vaultRail.z - sign * distance;
    w.vz = sign * 2.75; w.speed = 2.75; w.weight = w.jog = 1;
    let caught = false;
    for (let i = 0; i < 130; i++) {
      const last = { ...w };
      // Coast through the apex on the second route.
      const dz = distance === 2.25 && w.y > 0 ? 0 : sign;
      stepWalker(w, 0, dz, STEP, 'jog', i === 0, w.yaw, false, courseParts, studioGround);
      if (i === 0) assert.ok(w.jumpTime > 0 && w.vaultTime === VAULT_END);
      if (!caught && w.vaultTime < VAULT_END) {
        caught = true;
        assert.equal(w.vaultJumpTime, last.jumpTime);
        assert.equal(w.vaultEntryHeight, last.y);
        assert.ok(Math.abs((w.y - last.y) - STEP * last.verticalVelocity) < 0.005);
        assert.ok(Math.abs((w.z - last.z) - STEP * last.vz) < 0.004);
        if (distance === 1.45) assert.ok(last.jumpTime < JUMP_LOAD);
        else assert.ok(last.y > 0.15 && (distance < 2.5 ? last.verticalVelocity > 0 : last.verticalVelocity < 0));
      }
      if (caught && w.vaultTime === VAULT_END) break;
    }
    assert.ok(caught && w.y === 0 && w.jumpTime === JUMP_END && sign * (w.z - vaultRail.z) > 0.89);
  }
});

test('an airborne catch still needs forward intent, a clear path, and time before touchdown', () => {
  for (const scenario of ['reverse', 'edge', 'blocked', 'ceiling', 'terrain', 'late', 'fall']) {
    const w = createWalker(Math.PI);
    w.x = vaultRail.x + (scenario === 'edge' ? 1.12 : 0);
    w.z = vaultRail.z + (scenario === 'late' ? 3.5 : 2.16);
    w.vz = -2.75; w.speed = 2.75;
    const block = { ...vaultRail, z: vaultRail.z - 0.85, y: 0, kind: 'post' };
    if (scenario === 'ceiling') { block.y = 2.12; block.z = vaultRail.z; }
    const parts = scenario === 'blocked' || scenario === 'ceiling' ? [...courseParts, block] : courseParts;
    const floor = scenario === 'terrain' ? [{ ...studioGround[0], x: w.x, front: vaultRail.z - 0.50, back: vaultRail.z - 0.80 }] : studioGround;
    if (scenario === 'fall') { w.y = 0.35; w.z = vaultRail.z + 0.92; }
    for (let i = 0; i < 100; i++) {
      const dz = scenario === 'reverse' && w.jumpTime > JUMP_LOAD && w.jumpTime < JUMP_END ? 1 : -1;
      stepWalker(w, 0, dz, STEP, 'jog', i === 0 && scenario !== 'fall', w.yaw, false, parts, floor);
      assert.equal(w.vaultTime, VAULT_END, scenario);
    }
  }
});

test('the practice hurdle blocks running on the floor and clears a running jump from each side', () => {
  const mid = (jumpHurdle.front + jumpHurdle.back) / 2;
  for (const dz of [-1, 1]) for (const jump of [false, true]) {
    const w = createWalker(dz < 0 ? Math.PI : 0);
    w.x = jumpHurdle.x; w.z = mid - dz * 5.5;
    let pressed = false, crossed = false;
    for (let i = 0; i < 180; i++) {
      const press = jump && !pressed && dz * (mid - w.z) <= jumpHurdle.runMark;
      pressed ||= press;
      stepWalker(w, 0, dz, STEP, 'run', press, w.yaw, false, courseParts, studioGround);
      assert.equal(w.vaultTime, VAULT_END);
      if (w.z < jumpHurdle.back || w.z > jumpHurdle.front) continue;
      assert.ok(jump && w.y > 0 && w.speed > 4);
      crossed = true;
    }
    assert.equal(crossed, jump);
    assert.ok(jump ? dz * (w.z - mid) > 2 && w.y === 0 : w.speed === 0 && Math.abs(w.z - mid) > 0.4);
  }
});

const sprintLanes = [
  { x: vaultRail.x, z: vaultRail.z, kind: 0 },
  { x: jumpHurdle.x, z: (jumpHurdle.front + jumpHurdle.back) / 2, kind: STEP_VAULT }
];

test('sprint hurdles are manual by default even with running mantles enabled', () => {
  for (const { x, z, kind } of sprintLanes) for (const jump of [false, true]) {
    const w = createWalker(Math.PI, jump ? { autoHurdle: false } : undefined);
    w.forwardMantle = 1;
    w.x = x;
    w.z = z + 5;
    let pressed = false, crossed = false;
    for (let i = 0; i < 125; i++) {
      const press = jump && !pressed && w.z - z <= (kind ? jumpHurdle.runMark : 1.1);
      pressed ||= press;
      stepWalker(w, 0, -1, STEP, 'run', press, Math.PI, false, courseParts, studioGround, false, false, false, 'adventure');
      assert.notEqual(w.vaultStyle, SPRINT_HURDLE);
      crossed ||= w.z < z;
    }
    assert.equal(crossed, jump);
    if (!jump) assert.equal(w.speed, 0);
  }
});

test('automatic hurdles carry the actual sprint velocity across either face, including the last tick', () => {
  for (const { x, z, kind } of sprintLanes) for (const dir of [-1, 1]) for (const dx of [0, .22]) {
    const dz = dir * Math.sqrt(1 - dx*dx), yaw = Math.atan2(dx, dz);
    const w = createWalker(yaw, { autoHurdle: true });
    w.x = x - dx * 5;
    w.z = z - dz * 5;
    let frames = 0, peak = 0;
    for (let i = 0; i < 110; i++) {
      const oldX = w.x, oldZ = w.z;
      stepWalker(w, dx, dz, STEP, 'run', false, yaw, false, courseParts, studioGround, false, false, false, 'adventure');
      if (w.vaultTime < VAULT_END) {
        frames++;
        peak = Math.max(peak, w.y);
        assert.equal(w.vaultStyle, SPRINT_HURDLE);
        assert.equal(w.vaultOnto, kind);
        assert.equal(w.vaultReady, 0);
      }
      if (frames) {
        assert.ok(Math.abs(w.x - oldX - dx * RUN_SPEED * STEP) < 1e-6);
        assert.ok(Math.abs(w.z - oldZ - dz * RUN_SPEED * STEP) < 1e-6);
      }
    }
    assert.ok(frames > 20 && frames < 38 && peak > .3);
    assert.ok(dir * (w.z - z) > 2 && !w.y && !w.impact && !w.slide && !w.vaultStyle);
  }
});

test('a sprint needs a clear, designated hurdle, enough approach speed and room to land', () => {
  for (const { x, z, kind } of sprintLanes) {
    const obstacle = { x, y: 0, z: z - 1, kind: 'post', w: .2, d: .1, h: 1 };
    for (const reason of ['jog','aim','strafe','release','brake','edge','angle','post','terrain','ceiling','unmarked','crouch','jump']) {
      const dx = reason === 'angle' ? .6 : 0, dz = -Math.sqrt(1 - dx*dx);
      const yaw = Math.atan2(dx,dz), w = createWalker(yaw, { autoHurdle: true });
      w.x = x - dx*5 + (reason === 'edge' ? .83 : 0);
      w.z = z - dz*5;
      const parts = reason === 'unmarked' ? courseParts.map(p => ({...p, hurdle:false})) :
        reason === 'post' ? [...courseParts, obstacle] :
        reason === 'ceiling' ? [...courseParts, {...obstacle, z, y:2.08}] : courseParts;
      const ground = reason === 'unmarked' ? studioGround.map(p => ({...p, hurdle:false})) :
        reason === 'terrain' ? [...studioGround, {...jumpHurdle, x, front:z-.72, back:z-1, hurdle:false}] : studioGround;
      let acted = false;
      for (let i=0; i<95; i++) {
        const close = w.z - z <= (kind ? 1.66 : 1.26);
        const press = close && !acted;
        const input = !close ? dz : reason === 'release' ? 0 : reason === 'brake' ? 1 : dz;
        stepWalker(w, dx, input, STEP, reason === 'jog' ? 'jog' : 'run', press && reason === 'jump',
          yaw, press && reason === 'crouch', parts, ground, false, false, false,
          reason === 'aim' || reason === 'strafe' ? reason : 'adventure');
        assert.notEqual(w.vaultStyle, SPRINT_HURDLE, reason);
        if (press && reason === 'jump') assert.ok(w.jumpTime < JUMP_END || w.vaultTime < VAULT_END);
        if (press && reason === 'crouch') assert.ok(w.slide);
        acted ||= press;
        if (acted && (reason === 'release' || reason === 'brake')) break;
      }
      assert.ok(acted, reason);
    }
  }
});
