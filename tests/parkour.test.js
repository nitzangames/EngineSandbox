import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalker, interpolateWalker, JOG_SPEED, RUN_SPEED, STEP, STRIDE, stepWalker } from '../src/walking/controller.js';
import { beam, courseParts } from '../src/walking/course.js';
import { JUMP_END, JUMP_LAND, JUMP_LOAD } from '../src/walking/jump.js';
import { wallSteering, TURN_END, WALL_OFFSET } from '../src/walking/wallTurn.js';
import { createYardRun, advanceYardRun } from '../src/parkour/yardRun.js';
import { yardLine } from '../tools/yard-lines.mjs';
import { VAULT_END, checkVault, CLIMB_ONTO, HAND_VAULT, KONG_VAULT, SPEED_VAULT, LAZY_VAULT } from '../src/walking/vault.js';
import {
  SOFT,
  DEEP,
  ROLL,
  SHOULDER,
  HARD,
  STUMBLE,
  PRECISION,
  HANG,
  LEDGE_JUMP,
  hangAt,
  LOWER as LOWERING,
  WALL,
  UP,
  SWING,
  REACH,
  GRIP_TIME,
  land
} from '../src/walking/traversal.js';
import {
  deck,
  ascentWalls, ascentLedges, turnLips, kickStart, kickEnd,
  drills,
  jumpDrills,
  wallJumpStripe,
  beamWidth,
  swingLine,
  wallGap,
  wallLip,
  isWallPanel,
  canyonWalls, yardRails, yardHeight, yardPlaza, yardX, yardFinish, yardGaps, yardLane, yardLip,
  practiceSurfaces,
  practiceParts,
  makeRoute,
  GAP,
  RAIL,
  SLIDE,
  BEAM,
  DROP,
  POLE
} from '../src/parkour/layout.js';
import {
  startTrial,
  stepTrial,
  playFrame,
  tape,
  FORWARD,
  LEFT,
  RIGHT,
  FAST,
  JUMP,
  CROUCH,
  RETRY,
  READY,
  CAUGHT,
  FINISHED
} from '../src/parkour/race.js';

function parkourWalker(yaw) {
  return createWalker(yaw, {profile:'adventure'});
}

function start(drill) {
  const { x, y, z } = drills[drill];
  return Object.assign(parkourWalker(Math.PI), { x, z, groundY: y });
}

function tick(
  w,
  options = {}
) {
  stepWalker(
    w,
    options.x ?? 0,
    options.z ?? -1,
    STEP,
    options.walk ? 'walk' : 'run',
    options.jump,
    options.yaw ?? Math.PI,
    options.crouch,
    practiceParts,
    practiceSurfaces,
    false,
    options.lower,
    options.held,
    options.mode
  );
}

test('landing uses impact, momentum, direction and continuous runway', () => {
  for (const [drill, expected, walk] of [
    ['roll', ROLL, false],
    ['roll', DEEP, true],
    ['shoulder', SHOULDER, false],
    ['hard', HARD, false]
  ]) {
    const w = start(drill);
    for (let i = 0; i < 340 && !w.impact; i++) tick(w, { walk });
    assert.equal(w.impact, expected, drill);
    const z = w.z;
    for (let i = 0; i < 45; i++) tick(w, { walk });
    if (expected === ROLL || expected === SHOULDER) assert.ok(z - w.z > 2.4);
    else assert.ok(z - w.z < 0.6);
  }
  for (const [fall, vz, expected] of [
    [3.7, -1, SOFT],
    [5, -4, STUMBLE],
    [5, 4, STUMBLE],
    [5, -1, DEEP]
  ]) {
    const w = Object.assign(parkourWalker(Math.PI), { groundY: 2, vz });
    land(w, fall, Math.abs(vz), [deck(0, 5, -1, 1, 2), deck(0, 5, 2, 6, 2)], []);
    assert.equal(w.impact, expected);
  }
});

// Hand grips use the lip coordinate. The same geometry must work along
// either world axis and without any drill metadata.
function ledgeFixture(surfaces, parts = [], rotated = false) {
  const w = parkourWalker(rotated ? Math.PI/2 : Math.PI);
  hangAt(w, 0, 0, 0, rotated ? 1 : 0, rotated ? 0 : -1, surfaces[0].frontY);
  const step = (x=0,z=0,press=false,held=false,drop=false) =>
    stepWalker(w,x,z,STEP,'jog',press,w.yaw,drop,parts,surfaces,false,false,held,'adventure');
  const leap = (x, z, held=false) => {
    const from = w.groundY+w.y;
    step(x,z,true,true);
    assert.equal(w.action, LEDGE_JUMP);
    let peak = from;
    for (let i=0; i<130 && w.action===LEDGE_JUMP; i++) {
      const x=w.x, z=w.z, feet=w.groundY+w.y, yaw=w.yaw;
      step(0,0,false,held);
      peak = Math.max(peak, w.groundY+w.y);
      assert.ok(Math.hypot(w.x-x,w.z-z)<.13 && Math.abs(w.groundY+w.y-feet)<.1);
      assert.ok(Math.abs(w.yaw-yaw)<.17);
    }
    assert.ok(peak > Math.max(from,w.groundY+w.y)+.05);
    assert.equal(w.action, held ? 0 : HANG);
  };
  return { w, step, leap };
}

test('lateral jumps work both ways on either axis and end in a stable two-hand grip', () => {
  for (const side of [-1,1]) for (const rotated of [false,true]) {
    const c = 2.45*side;
    const {w, step, leap} = ledgeFixture(rotated ?
      [deck(2,4,-1,1,2),deck(2,4,-c-1,-c+1,2.54)] :
      [deck(0,2,0,4,2),deck(c,2,0,4,2.54)], [], rotated);
    const dx=rotated ? 0 : side, dz=rotated ? side : 0;
    leap(dx,dz);
    assert.equal(w.face,1);
    assert.equal(w.vaultTop,2.54);
    assert.ok((rotated ? w.z : w.x)*side>2);
    const grip = [w.x,w.z,w.vaultHandX,w.vaultHandZ,w.groundY,w.vaultTime];
    for (let i=0;i<90;i++) step();
    assert.deepEqual([w.x,w.z,w.vaultHandX,w.vaultHandZ,w.groundY,w.vaultTime],grip);
    assert.ok(Math.abs(w.y-.19)<.01); // The idle hang still breathes.
    leap(-dx,-dz);
    assert.equal(w.face,0);
    step(0,0,false,false,true);
    assert.equal(w.action,0);
    assert.equal(w.vaultTime,VAULT_END);
  }
});

test('jumping back turns to the opposite wall and a held return jump continues climbing', () => {
  const {w,step,leap}=ledgeFixture([deck(0,2,0,4,2),deck(0,2,-7,-3.45,2.55)]);
  leap(0,1);
  assert.ok(w.face===1 && w.nz===1 && Math.cos(w.yaw)>.999);
  leap(0,-1,true);
  assert.ok(w.face===0 && w.nz===-1 && Math.cos(w.yaw)<-.999);
  for(let i=0;i<130 && w.vaultTime<VAULT_END;i++) step();
  assert.equal(w.groundY,2);
  assert.equal(w.y,0);
});

test('on first contact the hands belong to the new lip even if there is no room to climb', () => {
  const {w,step}=ledgeFixture([deck(0,2,0,4,2),deck(2.45,2,0,4,2.54)],
    [{kind:'post',x:2.3,y:2.54,z:-.95,w:.25,d:.25,h:1}]);
  const previous=parkourWalker(), display=parkourWalker();
  step(1,0,true,true);
  assert.equal(w.action,LEDGE_JUMP);
  for(let i=0;i<130 && w.action===LEDGE_JUMP;i++) {
    Object.assign(previous,w);
    step(0,0,false,true);
  }
  assert.equal(w.action,HANG);
  assert.equal(w.face,1);
  for (const fraction of [0,.4,.9]) {
    interpolateWalker(previous,w,fraction,display);
    assert.equal(display.vaultHandX,w.vaultHandX);
    assert.equal(display.vaultTop,w.vaultTop);
    assert.equal(display.face,w.face);
  }
});

test('a missing, unreachable or obstructed transfer leaves the player attached until a fresh jump', () => {
  const start=deck(0,2,0,4,2), end=deck(2.45,2,0,4,2.54);
  for (const {w,step} of [
    ledgeFixture([start]), ledgeFixture([start,deck(-2.45,2,0,4,2)]),
    ledgeFixture([start,deck(4.3,2,0,4,2)]), ledgeFixture([start,deck(2.45,2,0,4,3)]),
    ledgeFixture([start,end], [{kind:'post',x:1.13,y:0,z:.53,w:.06,d:.06,h:4}]),
    ledgeFixture([start,end], [{kind:'bar',x:1.13,y:3.01,z:.53,w:.06,d:.22,h:.15}]),
    ledgeFixture([start,end,deck(1.21,.08,-.7,-.15,3.8)])
  ]) {
    step(1,0,true,true);
    for(let i=0;i<50;i++) step(0,0,false,true);
    assert.equal(w.action,HANG);
    assert.equal(w.face,0);
    step(0,0,true);
    assert.equal(w.action,0);
    assert.ok(w.vaultTime<VAULT_END);
  }
  const old=ledgeFixture([start,end]);
  old.w.traversalVersion=18;
  old.step(1,0,true,true);
  assert.equal(old.w.action,0);
  assert.ok(old.w.vaultTime<VAULT_END);
});

test('The Ascent links three wall runs, two lateral catches, a back jump and a pull-up', () => {
  const w = start('ascent');
  const walls = [], grips = [];
  let held = false;
  for (let i=0; i<850; i++) {
    const action=w.action;
    const kick = action===WALL && walls.length<3 && w.actionTime>.29;
    const leap = action===HANG && w.actionTime>.3;
    if (leap) held=grips.length===3;
    // Keep A down between the two leaps. A sideways shimmy must
    // not turn the corner before reaching the end of the second lip.
    const x=grips.length>0 && grips.length<3 ? -1 : 0;
    const z=leap && held ? 1 : grips.length ? 0 : -1;
    if (action===HANG) assert.equal(w.cornerDir,0);
    tick(w,{x,z,jump:kick||leap,held,yaw:w.yaw});
    if (action!==w.action && w.action===WALL) walls.push(practiceSurfaces[w.face]);
    if (action!==w.action && w.action===HANG) grips.push(practiceSurfaces[w.face]);
    if (w.groundY===ascentLedges[3].frontY && w.y===0 && w.vaultTime===VAULT_END) break;
  }
  assert.deepEqual(walls,ascentWalls);
  assert.deepEqual(grips,ascentLedges.slice(0,3));
  assert.equal(w.groundY,ascentLedges[3].frontY);
  assert.equal(w.vaultTime,VAULT_END);
  assert.equal(w.y,0);
});

test('lowering reaches a stable hang, rounds a corner and allows climbing or release', () => {
  const w = start('lower');
  tick(w, { lower: true, z: 0 });
  assert.equal(w.action, LOWERING);
  for (let i = 0; i < 230 && w.action !== HANG; i++) tick(w, { z: 0 });
  assert.equal(w.action, HANG);
  const z = w.z,
    x = w.x;
  for (let i = 0; i < 120; i++) tick(w, { z: 0 });
  assert.ok(Math.hypot(w.x - x, w.z - z) < 0.001);
  for (let i = 0; i < 205; i++) tick(w, { z: Math.sin(w.yaw), x: -Math.cos(w.yaw), yaw: w.yaw });
  assert.ok(!w.cornerDir && Math.abs(w.nx) > 0.99 && w.action === HANG && w.z > -7.6);
  const drop = { ...w };
  tick(drop, { crouch: true, z: 0 });
  assert.equal(drop.action, 0);
  assert.ok(drop.gripLock > 0 && drop.verticalVelocity < 0);
  for (let i = 0; i < 120; i++) tick(drop, { z: 0 });
  assert.equal(drop.groundY + drop.y, 0);
  tick(w, { jump: true, z: 0 });
  for (let i = 0; i < 180; i++) tick(w, { z: 0 });
  assert.equal(w.vaultTime, VAULT_END);
  assert.equal(w.groundY, 1.77);
  assert.ok(Math.abs(w.x - x) < 2);
});

test('lowering needs room for the body outside the lip', () => {
  const w = start('lower');
  stepWalker(
    w,
    0,
    0,
    STEP,
    'walk',
    false,
    w.yaw,
    false,
    practiceParts,
    [...practiceSurfaces, deck(w.x, 4, 8, 11, 1.77)],
    false,
    true
  );
  assert.equal(w.action, 0);
});

test('one held jump flows onto a clear deck throughout takeoff, flight and descent', () => {
  // Shift the press by one tick at a time. Include both sides of the
  // hand vault, two-hand pull-up and wall step thresholds.
  for (const height of [.9, 1.10, 1.16, 1.75, 1.82, 1.85, 1.98, 2.1, 2.2, 2.69, 3.1]) {
    const surfaces = [deck(0, 5, 0, 6, height)];
    for (const [pace, speed] of [['walk', 1.32], ['jog', JOG_SPEED], ['run', RUN_SPEED]]) {
      for (let lead = 0; lead <= 46; lead++) {
        const z = .4 + lead * STEP * speed;
        const w = Object.assign(parkourWalker(Math.PI), { z, vz: -speed, speed });
        const label = `${pace} at ${z.toFixed(2)} m from a ${height} m deck`;
        let finished = false;
        for (let i = 0; i < 240; i++) {
          const feet = w.groundY + w.y;
          stepWalker(w, 0, -1, STEP, pace, i === 0, Math.PI, false, [], surfaces, false, false, true, 'adventure');
          assert.ok(w.groundY + w.y >= 0 && Math.abs(w.groundY + w.y - feet) < .09, 'height snapped ' + label);
          if (w.action || w.vaultTime < VAULT_END) continue;
          assert.ok(w.speed > .01, 'stopped against the face ' + label);
          if (w.groundY === height && !w.y) { finished = true; break; }
        }
        assert.ok(finished, label);
      }
    }
  }
});

test('a coasting jump catches a side face at the apex and still honors the jump hold', () => {
  const surfaces = [deck(3, 6, -2, 2, 1.98)];
  for (const held of [true, false]) {
    const w = Object.assign(parkourWalker(Math.PI / 2), { x: -2, vx: JOG_SPEED, speed: JOG_SPEED });
    let contact = 0;
    for (let i = 0; i < 200; i++) {
      stepWalker(w, i < 16 ? 1 : 0, 0, STEP, 'jog', i === 0, Math.PI / 2, false, [], surfaces, false, false, held, 'adventure');
      if (w.vaultTime < VAULT_END && !contact) contact = w.vaultJumpTime;
      if (w.action === HANG || w.groundY === 1.98) break;
    }
    assert.ok(contact > JUMP_LOAD && contact < JUMP_LAND);
    if (held) assert.equal(w.groundY, 1.98);
    else assert.equal(w.action, HANG);
  }
});

test('a diagonal jump into a reachable platform takes the lip ahead of a wall run', () => {
  const surfaces = [deck(0, 10, 0, 6, 1.98)];
  const a = Math.SQRT1_2;
  const w = Object.assign(parkourWalker(.75 * Math.PI), { z: 1.65, vx: a * JOG_SPEED, vz: -a * JOG_SPEED, speed: JOG_SPEED });
  for (let i = 0; i < 180; i++) {
    stepWalker(w, a, -a, STEP, 'jog', i === 0, Math.PI, false, [], surfaces, false, false, true, 'adventure');
    assert.notEqual(w.action, WALL);
  }
  assert.equal(w.groundY, 1.98);
});

test('jumping at a face requires intent, a reachable lip and clear room to stand', () => {
  for (const height of [1.75, 1.98, 2.69, 3.6]) {
    const surfaces = [deck(0, 5, 0, 6, height)];
    for (const brake of [false, true]) {
      const parts = brake || height > 3.11 ? [] :
        [{ kind: 'bar', x: 0, z: -.8, y: height + 1, w: 4, d: .3, h: .2 }];
      const w = Object.assign(parkourWalker(Math.PI), { z: 2, vz: -JOG_SPEED, speed: JOG_SPEED });
      for (let i = 0; i < 65; i++) {
        stepWalker(w, 0, brake && i >= 16 ? 1 : -1, STEP, 'jog', i === 0, Math.PI, false, parts, surfaces, false, false, true, 'adventure');
        assert.ok(!w.action && w.vaultTime === VAULT_END && w.groundY === 0);
      }
    }
  }
});

test('a short jump lands before the platform and old replays retain the original takeoff', () => {
  for (const [height, z, version] of [[1.75, 2.98, 17], [2.69, 1.35, 16], [1.98, 2, 16]]) {
    const speed = height === 2.69 ? RUN_SPEED : JOG_SPEED;
    const w = Object.assign(parkourWalker(Math.PI), { z, vz: -speed, speed, traversalVersion: version });
    const surfaces = [deck(0, 5, 0, 6, height)];
    for (let i = 0; i < 48; i++) {
      stepWalker(w, 0, -1, STEP, speed === RUN_SPEED ? 'run' : 'jog', i === 0, Math.PI, false, [], surfaces, false, false, true);
      assert.ok(!w.action && w.vaultTime === VAULT_END);
    }
    assert.equal(w.y, 0);
  }
});

test('Space at hand contact decides the platform pull-up independently of forward movement', () => {
  for (const hang of [true, false]) {
    const w = start('hang');
    let jumped = false;
    for (let i = 0; i < 300; i++) {
      const jump = !jumped && w.z < -2.51;
      jumped ||= jump;
      tick(w, { jump, held: !hang && jumped, z: !hang && jumped && !jump ? 0 : -1 });
    }
    if (hang) assert.equal(w.action, HANG);
    else assert.equal(w.groundY, 1.77);
  }
});

test('a last-moment release catches the lip, and a held pull-up commits only once', () => {
  const w = start('hang');
  for (let i=0; i<130 && !w.climbReady; i++) tick(w);
  assert.ok(w.climbReady);
  tick(w,{jump:true,held:true});
  for (let i=0; i<35 && w.vaultTime < GRIP_TIME-.007; i++) tick(w,{held:true});
  assert.ok(w.vaultTime < GRIP_TIME && w.vaultTime >= GRIP_TIME-.007);
  const pulled = {...w}, previous = {...w, traversalVersion:15};
  for (let i=0; i<165; i++) {
    tick(w);
    tick(pulled,{z:0,held:true});
    tick(previous,{z:previous.vaultTime===VAULT_END ? 0 : -1});
    assert.equal(pulled.jumpTime,JUMP_END);
  }
  assert.equal(w.action,HANG);
  assert.equal(pulled.groundY,1.77);
  assert.equal(previous.groundY,1.77);
  const startX = w.x;
  for (let i=0; i<45; i++) tick(w,{x:1});
  assert.ok(w.action===HANG && w.x>startX+.7);
  for (let i=0; i<45; i++) tick(w,{x:-1});
  assert.ok(Math.abs(w.x-startX)<.001 && w.action===HANG);
  tick(w,{jump:true});
  for (let i=0; i<148; i++) tick(w,{z:0});
  assert.ok(!w.action && w.groundY===1.77 && !w.y);
});

test('a solid obstruction stops a corner turn until the hands can move around it', () => {
  const w = start('lower');
  tick(w,{lower:true,z:0});
  for (let i=0; i<220 && w.action!==HANG; i++) tick(w,{z:0});
  for (let i=0; i<190 && w.corner<.15; i++) tick(w,{z:Math.sin(w.yaw),x:-Math.cos(w.yaw),yaw:w.yaw});
  assert.ok(w.cornerDir);
  const before = [w.x,w.z,w.corner,w.nx,w.nz];
  const obstacle = {...courseParts[0],x:w.x,z:w.z,y:1.2};
  for (let i=0; i<55; i++)
    stepWalker(w,-Math.cos(w.yaw),Math.sin(w.yaw),STEP,'jog',false,w.yaw,false,[obstacle],practiceSurfaces);
  assert.deepEqual([w.x,w.z,w.corner,w.nx,w.nz],before);
  assert.ok(Math.abs(w.shimmy)<.001);
  tick(w,{z:Math.sin(w.yaw),x:-Math.cos(w.yaw),yaw:w.yaw});
  assert.ok(Math.hypot(w.x-before[0],w.z-before[1]) < .02 && w.corner>before[2]);
});

test('a wall kick preserves forward travel, locks out the first face and reaches the opposite wall', () => {
  const w = start('wall');
  for (let i = 0; i < 200 && w.action !== WALL; i++) tick(w);
  assert.equal(w.action, WALL);
  const face = w.face;
  for (let i = 0; i < 22; i++) tick(w);
  tick(w, { jump: true });
  assert.ok(w.wallKick > 0 && w.vx < 0 && w.vz < 0 && w.verticalVelocity > 0);
  for (let i = 0; i < 80 && w.action !== WALL; i++) tick(w);
  assert.equal(w.action, WALL);
  assert.notEqual(w.face, face);
  assert.ok(w.nx < 0);
});

test('two timed jumps cross right, left, right without ground contact or lateral input', () => {
  for (const delay of [.14, .23, .35, .49, .56]) {
    const w = start('walls'), faces = [], sides = [];
    let kicks = 0;
    for (let i = 0; i < 340; i++) {
      const jump = w.action === WALL && kicks < 2 && w.actionTime >= delay;
      if (jump) kicks++;
      const prior = w.action;
      const z = w.z;
      tick(w, { jump });
      if (jump || (!prior && w.action === WALL)) assert.ok(z - w.z > .06, 'paused on wall transfer');
      if (w.action === WALL && !prior) {
        faces.push(w.face);
        sides.push(w.nx);
      }
      if (-w.z > wallLip && !w.y) break;
      if (kicks) assert.ok(w.vz < -4, 'lost forward momentum');
    }
    assert.deepEqual(sides, [1, -1, 1], 'tap delay ' + delay);
    assert.equal(new Set(faces).size, 3);
    assert.equal(kicks, 2);
    assert.ok(!w.action && !w.y && w.groundY === drills.walls.y && -w.z >= wallLip + wallGap);
  }
});

test('the same jumps work on unmarked walls rotated a quarter turn', () => {
  const { x, y, z } = drills.walls;
  const surfaces = practiceSurfaces.filter(p => Math.abs(p.x - x) < 4).map(p =>
    deck(-(p.front + p.back) / 2, p.front - p.back, x - p.x - p.w / 2, x - p.x + p.w / 2, p.frontY));
  const w = Object.assign(parkourWalker(Math.PI / 2), { x: -z, z: 0, groundY: y });
  const contacts = [];
  for (let i = 0; i < 320; i++) {
    const prior = w.action;
    const jump = prior === WALL && contacts.length < 3 && w.actionTime > .31;
    stepWalker(w, 1, 0, STEP, 'run', jump, Math.PI / 2, false, [], surfaces);
    if (!prior && w.action === WALL) contacts.push(w.nz);
    if (!w.y && w.x > wallLip) break;
  }
  assert.deepEqual(contacts, [1, -1, 1]);
  assert.ok(w.x > wallLip + wallGap && w.groundY === y && !w.y);
});

test('a fresh tap just before touching the opposite wall waits for the plant and fires once', () => {
  const w = start('walls');
  for (let i = 0; i < 160 && w.actionTime < .32; i++) tick(w);
  assert.equal(w.action, WALL);
  tick(w, { jump: true });
  for (let i = 0; i < 50 && w.wallKick > .29; i++) tick(w);
  assert.ok(w.wallKick > 0 && !w.action && !w.jumpBuffer);
  tick(w, { jump: true });
  for (let i = 0; i < 8 && !w.action; i++) tick(w);
  assert.ok(w.action === WALL && w.nx === -1 && w.jumpBuffer > 0);
  for (let i = 0; i < 14 && w.action; i++) tick(w);
  assert.ok(!w.action && w.wallKick > 0 && w.vx > 0 && !w.jumpBuffer);
  for (let i = 0; i < 60; i++) tick(w);
  assert.ok(w.action === WALL && w.nx === 1 && w.actionTime > .2);
});

test('missing a kick drops the runner, and removing the middle wall prevents the transfer', () => {
  for (const attempts of [0, 1, 2]) {
    const w = start('walls');
    const surfaces = practiceSurfaces.filter(p => attempts < 2 || !isWallPanel(p) || p.panel !== 1);
    let contacts = 0, kicks = 0;
    for (let i = 0; i < 320; i++) {
      const prior = w.action;
      const jump = prior === WALL && kicks < attempts && w.actionTime >= .34;
      if (jump) kicks++;
      stepWalker(w, 0, -1, STEP, 'run', jump, Math.PI, false, practiceParts, surfaces);
      if (w.action === WALL && !prior) contacts++;
      if (!w.y && !w.groundY) break;
    }
    assert.equal(contacts, attempts === 1 ? 2 : 1);
    assert.equal(w.groundY + w.y, 0);
  }
});

test('keeping forward held runs up a wall and climbs onto the roof without pausing or jumping', () => {
  for (const side of [false, true]) {
    const w = start('vertical');
    if (side) Object.assign(w, { x: 34.8, z: -5.6, yaw: Math.PI / 2 });
    let up = false, reached = false;
    for (let i = 0; i < 320 && !(w.groundY === 2.69 && w.vaultTime === VAULT_END); i++) {
      const time = w.vaultTime;
      tick(w, side ? { x: 1, z: 0, yaw: Math.PI / 2 } : {});
      if (reached) assert.ok(w.vaultTime > time);
      up ||= w.action === UP;
      reached ||= w.action === REACH;
      assert.notEqual(w.action, HANG);
    }
    assert.ok(up && reached);
    assert.equal(w.groundY, 2.69);
    assert.equal(w.vaultTime, VAULT_END);
    assert.equal(w.jumpTime, JUMP_END);
    assert.ok(w.speed > 0 && !w.y);
  }
});

test('releasing forward on a wall allows hanging, shimmying along the lip and climbing with Space', () => {
  const w = start('vertical');
  for (let i = 0; i < 180 && w.action !== REACH; i++) tick(w);
  assert.equal(w.action, REACH);
  for (let i = 0; i < 60; i++) tick(w, { z: 0 });
  assert.equal(w.action, HANG);
  const x = w.x;
  for (let i = 0; i < 30; i++) tick(w, { x: 1, z: 0 });
  assert.ok(w.x > x + 0.4 && w.action === HANG);
  const blocked = { ...w };
  const obstacle = { ...courseParts[0], x: w.vaultEndX, z: w.vaultEndZ, y: w.vaultTop + beam.underside };
  stepWalker(blocked, 0, -1, STEP, 'run', true, Math.PI, false, [obstacle], practiceSurfaces);
  assert.equal(blocked.action, HANG);
  const dropped = { ...w };
  tick(dropped, { crouch: true });
  assert.ok(dropped.verticalVelocity < 0 && dropped.gripLock > 0);
  tick(w);
  assert.equal(w.action, HANG);
  tick(w, {jump: true});
  assert.equal(w.action, 0);
  for (let i = 0; i < 200; i++) tick(w, { z: 0 });
  assert.equal(w.groundY, 2.69);
});

test('lowering over an edge ignores forward movement until Space', () => {
  const w = start('lower');
  tick(w, { lower: true, z: 0 });
  for (let i = 0; i < 220; i++) tick(w, { z: 1, yaw: 0 });
  assert.equal(w.action, HANG);
  tick(w, { z: 0, yaw: 0 });
  tick(w, { z: 1, yaw: 0 });
  assert.equal(w.action, HANG);
  tick(w, { z: 0, yaw: 0, jump: true });
  assert.equal(w.action, 0);
  for (let i = 0; i < 150; i++) tick(w, { z: 0, yaw: 0 });
  assert.equal(w.groundY, 1.77);
});

test('Shooter stays in free flight through Adventure wall and swing routes', () => {
  for (const drill of ['wall', 'swing', 'vertical']) {
    const { x, y, z } = drills[drill];
    const w = Object.assign(createWalker(Math.PI), { x, z, groundY:y });
    let jumped = false;
    for (let i=0;i<130;i++) {
      const jump = !jumped && w.z < (drill === 'vertical' ? -2.6 : -1.77);
      jumped ||= jump;
      tick(w, {jump});
      assert.equal(w.action,0);
      assert.equal(w.wallBlend + w.barReach + w.wallKick,0);
    }
    assert.ok(jumped);
  }
});

function grabBar() {
  const w = start('swing');
  let jumped = false;
  for (let i = 0; i < 180 && w.action !== SWING; i++) {
    const jump = !jumped && w.z < -1.77;
    jumped ||= jump;
    tick(w, { jump });
  }
  assert.equal(w.action, SWING);
  return w;
}

test('a bar holds through repeated arcs and settles into a stable hang with no input', () => {
  const w = grabBar();
  let turns = 0, direction = 1;
  for (let i = 0; i < 1800; i++) {
    if (direction * w.swingRate < 0) {
      direction *= -1;
      turns++;
    }
    tick(w, { z: -direction });
    assert.equal(w.action, SWING);
    assert.ok(Math.abs(w.swingAngle) < 1.3);
  }
  assert.ok(turns > 20);
  for (let i = 0; i < 600; i++) tick(w, { z: 0 });
  assert.equal(w.action, SWING);
  assert.equal(w.swingAngle, 0);
  assert.equal(w.swingRate, 0);
  assert.equal(w.z, w.poleZ);
  const released = { ...w };
  tick(released, { z: 0, jump: true });
  assert.equal(released.action, 0);
  assert.equal(released.speed, 0);
  tick(w, { z: 0, crouch: true });
  assert.ok(!w.action && w.verticalVelocity < 0 && w.gripLock > 0);
});

test('pumping from rest and releasing on the forward upswing clears the gap', () => {
  const w = grabBar();
  for (let i = 0; i < 360; i++) tick(w, { z: 0 });
  for (let i = 0; i < 68; i++) tick(w, { z: 1 });
  assert.ok(w.swingAngle < -0.8);
  for (let i = 0; i < 90 && w.swingAngle < 0.5; i++) tick(w);
  assert.ok(w.action === SWING && w.swingRate > 2.5);
  tick(w, { jump: true });
  assert.ok(!w.action && !w.jumpBuffer && w.vz < -3 && w.verticalVelocity > 2.5);
  for (let i = 0; i < 100 && w.y; i++) tick(w);
  assert.ok(w.z < -7.5 && w.groundY === 2.6 && w.y === 0);
});

test('a jump releases on the requested tick and carries velocity in either direction', () => {
  const w = grabBar();
  for (let i = 0; i < 6; i++) tick(w);
  const early = { ...w };
  tick(early, { jump: true });
  assert.ok(!early.action && early.swingAngle < 0 && !early.jumpBuffer);
  for (let i = 0; i < 90; i++) {
    tick(early);
    assert.notEqual(early.action, SWING);
  }
  assert.equal(early.groundY, 0);
  for (let i = 0; i < 90 && w.swingRate > 0; i++) tick(w);
  assert.ok(w.action === SWING && w.swingAngle > 1);
  const late = { ...w };
  tick(late, { jump: true });
  assert.ok(!late.action && late.speed < 0.5);
  for (let i = 0; i < 90 && w.swingAngle > -0.45; i++) tick(w, { z: 1 });
  tick(w, { z: 1, jump: true });
  assert.ok(!w.action && w.vz > 3 && w.verticalVelocity > 2.5);
  for (let i = 0; i < 100 && w.y; i++) tick(w, { z: 1 });
  assert.ok(w.z > -3 && w.groundY === 2.6 && w.y === 0);
});

function releaseFromBar(frame) {
  const w = grabBar();
  for (let i = 1; i < frame; i++) tick(w);
  tick(w, { jump: true });
  assert.ok(w.barFlight && !w.action);
  return w;
}

test('a short swing steps up or pulls up into a sprint without a third jump', () => {
  for (const [frame,kind] of [[9,CLIMB_ONTO],[10,HAND_VAULT],[37,HAND_VAULT],[39,CLIMB_ONTO]]) {
    const w = releaseFromBar(frame);
    let caught = false;
    for (let i = 0; i < 130; i++) {
      const before = w.groundY + w.y;
      tick(w);
      assert.equal(w.action, 0);
      if (w.vaultTime < VAULT_END) {
        if (!caught) {
          assert.ok(before < drills.swing.y && w.vaultEntryVerticalSpeed < 0);
          assert.equal(w.vaultOnto, kind);
          assert.ok(w.movingClimb && w.vaultGapCatch && !w.barFlight && !w.gripLock);
        }
        caught = true;
      } else if (caught) break;
    }
    assert.ok(caught && w.vaultTime === VAULT_END && !w.y && !w.impact, 'release frame '+frame);
    assert.equal(w.groundY, drills.swing.y);
    assert.equal(w.vz, -RUN_SPEED);
    const exit = w.z;
    for (let i = 0; i < 12; i++) tick(w);
    assert.ok(exit-w.z > 1.1 && w.run > .99 && !w.y);
  }
});

test('swing catches respect release, braking, clearance, reach and the old replay rules', () => {
  const block = { kind:'wall', x:drills.swing.x, y:drills.swing.y, z:-8.1, w:4, h:2, d:.25 };
  for (const route of ['neutral','brake','blocked','early','legacy']) {
    const w = releaseFromBar(route==='early' ? 5 : 9);
    if (route==='legacy') w.traversalVersion = 22;
    const parts = route==='blocked' ? [...practiceParts,block] : practiceParts;
    const forward = route==='neutral' ? 0 : route==='brake' ? 1 : -1;
    for (let i=0; i<100; i++) {
      stepWalker(w,0,forward,STEP,'run',false,Math.PI,false,parts,practiceSurfaces);
      assert.ok(!w.movingClimb && w.action!==SWING,route);
    }
    if (route==='neutral' || route==='legacy') assert.equal(w.action,HANG,route);
    else assert.ok(!w.y && !w.groundY && !w.action,route);
  }
});

test('three timed releases carry the runner across open air without snapping to a bar', () => {
  const poles = practiceParts.filter(p => p.kind === 'pole' && p.x === drills.chain.x);
  assert.equal(poles.length, swingLine.count);
  for (const angle of [.24, .44, .61, .76]) {
    const w = start('chain');
    const previous = parkourWalker(), display = parkourWalker();
    let jumped = false, catches = 0, releases = 0, flight = 0;
    for (let frame = 0; frame < 360; frame++) {
      const holding = w.action === SWING;
      const release = holding && w.swingRate > 0 && w.swingAngle >= angle;
      const jump = !jumped && w.z <= -1.76;
      jumped ||= jump;
      const z = w.z, feet = w.groundY + w.y;
      Object.assign(previous, w);
      tick(w, { jump: jump || release });
      assert.ok(Math.abs(w.z - z) < .101 && Math.abs(w.groundY + w.y - feet) < .09);
      if (release) {
        releases++;
        assert.ok(w.barFlight && !w.action && w.vz < -3 && w.verticalVelocity > 2);
        flight = 0;
      } else if (holding) assert.equal(w.action, SWING);
      else if (w.action === SWING) {
        assert.equal(w.poleZ, poles[catches].z);
        for (const fraction of [0, .1, .5, .99]) {
          interpolateWalker(previous, w, fraction, display);
          assert.equal(display.swingAngle, w.swingAngle);
          assert.equal(display.swingRate, w.swingRate);
          assert.equal(display.swingPump, w.swingPump);
        }
        if (catches) assert.ok(flight >= 24 && flight < 54);
        catches++;
      } else if (releases && !w.y) break;
      else if (w.barFlight) flight++;
    }
    assert.equal(catches, 3);
    assert.equal(releases, 3);
    assert.ok(!w.y && w.groundY === drills.chain.y && w.z < poles[2].z - swingLine.exit);
    // A high release can land in a roll. Keep moving through its recovery.
    for (let i = 0; i < 66; i++) {
      tick(w);
      assert.ok(w.speed > 3.5);
    }
    assert.equal(w.speed, RUN_SPEED);
  }
});

test('the second grip needs a reachable bar and forward travel, and waits for another jump', () => {
  const w = start('chain');
  let jumped = false;
  for (let i = 0; i < 160 && !w.barFlight; i++) {
    const jump = (!jumped && w.z < -1.76) || (w.action === SWING && w.swingAngle > .38);
    jumped ||= jump;
    tick(w, { jump });
  }
  assert.ok(w.barFlight);
  const brake = { ...w }, missing = { ...w };
  const noNextBar = practiceParts.filter(p => p.z >= w.poleZ);
  for (let i = 0; i < 70; i++) {
    tick(brake, { z: 1 });
    stepWalker(missing, 0, -1, STEP, 'run', false, Math.PI, false, noNextBar, practiceSurfaces);
    assert.ok(brake.action !== SWING && missing.action !== SWING);
  }
  for (let i = 0; i < 60 && w.action !== SWING; i++) tick(w);
  assert.ok(w.action === SWING && w.poleZ < -8);
  const bar = w.poleZ;
  for (let i = 0; i < 600; i++) {
    tick(w, { z: 0 });
    assert.ok(w.action === SWING && w.poleZ === bar);
  }
  assert.equal(w.swingRate, 0);
});

test('beam guidance catches a crooked approach, holds through nudges and releases on a side step or jump', () => {
  for (const side of [-1, 1]) for (const jump of [false, true]) {
    const w = start('balance');
    w.x += side * .36;
    for (let i = 0; i < 155 && !w.narrow; i++) tick(w, { jump: jump && w.z < -1.77 && w.jumpTime === JUMP_END });
    assert.ok(w.narrow && !w.y && Math.abs(w.x - 56) <= .145);
    for (let i = 0; i < 50; i++) tick(w, { x: side });
    assert.ok(w.narrow && !w.y && Math.abs(w.x - 56) < .055 && Math.abs(w.beamLean) > .9);
    for (let i = 0; i < 18; i++) tick(w, { x: -side, z: 0 });
    for (let i = 0; i < 35; i++) tick(w);
    assert.ok(w.narrow && !w.y && Math.abs(w.x - 56) < .001);
    const hop = { ...w };
    for (let i = 0; i < 37; i++) tick(hop, { z: 0, x: side, jump: !i });
    assert.ok(hop.y && !hop.narrow && (hop.x - 56) * side > .25);
    for (let i = 0; i < 45; i++) tick(w, { x: side, z: 0 });
    assert.ok(!w.narrow && w.y && !w.groundY);
  }
});

test('a wall approach near either end gathers inward and a corner hang can pull up with one tap', () => {
  for (const side of [-1, 1]) {
    const w = start('vertical');
    w.x += side * 1.96;
    for (let i = 0; i < 130 && w.action !== REACH; i++) {
      const x = w.x;
      tick(w);
      assert.ok(Math.abs(w.x - x) < .04);
    }
    assert.equal(w.action, REACH);
    assert.ok(Math.abs(w.x - drills.vertical.x) < 1.59);
    for (let i = 0; i < 17; i++) tick(w, {z: 0});
    for (let i = 0; i < 36; i++) tick(w, {z: 0, x: side});
    assert.ok(w.action === HANG && w.cornerDir);
    for (let i = 0; i < 210; i++) tick(w, {z: 0, jump: !i});
    assert.ok(w.groundY === 2.69 && !w.y && !w.action);
  }
});

test('the narrow beam has matching visible and physical width on both courses', () => {
  const beam = practiceSurfaces.find(p => p.x === drills.balance.x && p.w < 1);
  assert.equal(beam.w, beamWidth);
  assert.ok(beamWidth < .25 && makeRoute().surfaces.some(p => p.w === beamWidth));
  assert.ok(makeRoute(1, 7).surfaces.some(p => p.w === .46));
  const w = start('balance');
  w.z = (beam.front + beam.back) / 2;
  w.x += beamWidth / 2 + .05;
  tick(w);
  assert.ok(!w.narrow && w.y > 0 && !w.groundY, 'held up by an invisible side extension');
});

test('jumping onto the beam steps straight into the balance walk at either approach speed', () => {
  for (const pace of ['jog', 'run']) {
    const w = start('balance');
    let jumped = false, airborne = false;
    for (let i = 0; i < 240 && !w.narrow; i++) {
      const jump = !jumped && w.z < -1.77;
      jumped ||= jump;
      stepWalker(w, 0, -1, STEP, pace, jump, Math.PI, false, practiceParts, practiceSurfaces);
      airborne ||= w.y > 0.25;
    }
    assert.ok(airborne && w.narrow && w.groundY === 2.1);
    const stopped = { ...w };
    const beamSpeed = pace === 'run' ? 1.85 : 1.32;
    for (let i = 0; i < 32; i++) {
      assert.equal(w.impact, 0);
      assert.ok(Math.abs(w.speed - beamSpeed) < 1e-6 && w.weight > 0.95);
      const phase = w.phase, z = w.z;
      stepWalker(w, 0, -1, STEP, pace, false, Math.PI, false, practiceParts, practiceSurfaces);
      assert.ok(w.phase > phase && w.z < z - 0.02);
      tick(stopped, { z: 0 });
    }
    assert.equal(w.balance, 1);
    assert.ok(stopped.narrow && stopped.speed === 0 && !stopped.y);
  }
});

test('changing beam pace keeps a continuous planted walk and restores the ground gait on exit', () => {
  const w = start('balance');
  w.z = -3.5;
  const step = (pace) =>
    stepWalker(w, 0, -1, STEP, pace, false, Math.PI, false, practiceParts, practiceSurfaces);
  for (let i = 0; i < 30; i++) step('jog');
  const legacy = { ...w, traversalVersion: 4 };
  for (const [pace, speed] of [['run', 1.85], ['jog', 1.32], ['walk', 0.88], ['run', 1.85]]) {
    for (let i = 0; i < 32; i++) {
      const { z, phase, speed: previous } = w;
      step(pace);
      assert.ok(w.narrow && w.balance === 1 && w.jog < 1e-6 && !w.run && !w.y);
      assert.ok(Math.abs(w.speed - previous) <= STEP * 5 + 1e-8);
      assert.ok(Math.abs((w.phase - phase) * STRIDE - (z - w.z)) < 1e-6);
      stepWalker(legacy, 0, -1, STEP, pace, false, Math.PI, false, practiceParts, practiceSurfaces);
      assert.equal(legacy.speed, 1.32);
    }
    assert.ok(Math.abs(w.speed - speed) < 1e-6);
  }
  for (let i = 0; i < 175 && !w.run; i++) step('run');
  assert.ok(!w.narrow && w.run > 0 && w.groundY === 2.1);
});

test('a crosswise beam accepts a moving step, while a heavy landing or an older replay still brakes', () => {
  const surfaces = [deck(0, 6, -0.22, 0.22, 2.1)];
  for (const [fall, version, expected] of [[2.7, 4, 0], [5, 4, PRECISION], [9, 4, HARD], [2.7, 3, PRECISION]]) {
    const w = Object.assign(parkourWalker(Math.PI / 2), {
      groundY: 2.1, y: 0.02, vx: 3, speed: 3, fall, verticalVelocity: -fall, traversalVersion: version
    });
    stepWalker(w, 1, 0, STEP, 'run', false, Math.PI / 2, false, [], surfaces);
    assert.ok(w.narrow && !w.y);
    assert.equal(w.impact, expected);
    assert.ok(expected ? w.speed < 1 : w.vx > 1.2);
  }
});

test('late jump presses link two gaps on the receiving leg at sprint speed', () => {
  for (const mark of [1.45, 1.75, 1.93]) for (const lead of [.15, .08, .035]) {
    const w = start('rebound');
    let presses = 0, firstFoot = 0, flights = 0, touches = 0, planted = 0, next = 0;
    for (let i = 0; i < 175; i++) {
      const jump = presses === 0 ? w.z < -mark :
        presses === 1 && w.verticalVelocity < 0 && w.touchIn < lead;
      if (jump) presses++;
      const air = w.y > 0;
      tick(w, { jump });
      if (w.y > 0 && !air) {
        flights++;
        if (flights === 1) firstFoot = w.launchFoot;
        else {
          assert.ok(w.rebound && w.launchFoot === -firstFoot && !w.jumpBuffer);
          next = i;
        }
      }
      if (air && !w.y) {
        touches++;
        if (touches === 1) planted = i;
        assert.equal(w.groundY, drills.rebound.y);
        assert.ok(w.jumpTime >= JUMP_LAND);
      }
      if (flights) assert.ok(Math.abs(w.speed - RUN_SPEED) < 1e-5 && !w.action && !w.impact);
    }
    assert.equal(flights, 2);
    assert.equal(touches, 2);
    assert.ok(firstFoot && next - planted >= 7 && next - planted <= 9);
    assert.ok(w.z < -11 && w.groundY === drills.rebound.y);
  }
});

test('a single tap on any frame across touchdown reaches the next deck', () => {
  for (const drill of ['rebound', 'precision']) {
    const approach = start(drill);
    for (let i = 0; approach.z > -1.76 && i < 90; i++) tick(approach);
    tick(approach, { jump: true });
    const probe = { ...approach };
    let landing = 0;
    while (probe.verticalVelocity >= 0 && landing < 60) { tick(probe); landing++; }
    const descent = landing + 1;
    while (probe.y && landing < 60) { tick(probe); landing++; }
    assert.ok(landing - descent >= 15 && probe.groundY === drills[drill].y);
    // Include the last running step and five ticks beyond the middle lip.
    for (let press = descent; press <= landing + 19; press++) {
      const w = { ...approach };
      const label = drill + ' press at tick ' + (press - landing);
      let launches = 0, takeoff = 0;
      for (let i = 1; i <= landing + 84; i++) {
        const vy = w.verticalVelocity;
        tick(w, { jump: i === press });
        if (vy <= 0 && w.verticalVelocity > 0) {
          launches++;
          takeoff = i;
          assert.equal(w.jumpBuffer, 0, label);
        }
        if (i === landing) assert.ok(!w.y && w.groundY === drills[drill].y, label);
      }
      assert.equal(launches, 2, label);
      const delay = takeoff - Math.max(press, landing);
      assert.ok(delay >= 0 && delay <= (drill === 'precision' ? 15 : 8), label);
      assert.ok(!w.y && w.groundY === drills[drill].y && -w.z > jumpDrills[drill].finish, label);
    }
  }
});

test('the last step of a running landing keeps its short push until recovery ends', () => {
  for (const version of [11, 12]) {
    const w = parkourWalker(0);
    w.traversalVersion = version;
    for (let i = 0; i < 80; i++) stepWalker(w, 0, 1, STEP, 'run', false, 0);
    stepWalker(w, 0, 1, STEP, 'run', true, 0);
    for (let i = 0; w.jumpTime < JUMP_LAND + .20 && i < 80; i++) stepWalker(w, 0, 1, STEP, 'run', false, 0);
    for (let i = 0; i < 5; i++) stepWalker(w, 0, 1, STEP, 'run', i === 0, 0);
    assert.equal(w.y > 0, version === 12);
  }
});

test('a second jump requires a fresh, uncancelled press near touchdown', () => {
  for (const mode of ['none', 'early', 'cancel', 'back', 'late', 'v10']) {
    const w = parkourWalker(0);
    if (mode === 'v10') w.traversalVersion = 10;
    for (let i = 0; i < 80; i++) stepWalker(w, 0, 1, STEP, 'run', false, 0);
    let takeoffs = 0, second = 0;
    for (let i = 0; i < 85; i++) {
      const jump = i === 0 || (mode !== 'none' && i === (mode === 'early' ? 28 : 43));
      const air = w.y > 0;
      stepWalker(w, 0, mode === 'back' && i > 42 ? -1 : 1, STEP, 'run', jump, 0, mode === 'cancel' && i === 45);
      if (!air && w.y) {
        assert.ok(w.jumpTime > JUMP_LOAD);
        takeoffs++;
        if (takeoffs === 2) second = i;
      }
      if (mode !== 'late') assert.ok(!w.rebound);
    }
    assert.equal(takeoffs, ['back', 'late', 'v10'].includes(mode) ? 2 : 1, mode);
    if (mode === 'late') assert.equal(second, 55);
    if (mode === 'v10') assert.equal(second, 68);
  }
});

test('precision landing brakes on a small block and remembers a late jump press', () => {
  const w = start('precision');
  let jumped = false;
  for (let i = 0; i < 180 && !w.impact; i++) {
    const jump = !jumped && w.z < -1.77;
    jumped ||= jump;
    tick(w, { jump });
  }
  assert.equal(w.impact, PRECISION);
  assert.ok(w.narrow && w.speed < 1);
  for (let i = 0; i < 15; i++) tick(w, { z: 0 });
  const block = practiceSurfaces[w.narrow - 1];
  assert.ok(w.z > block.back && w.z < block.front);
  tick(w, { jump: true });
  for (let i = 0; i < 25; i++) tick(w);
  assert.ok(w.y > 0.12 && w.jumpBuffer === 0);
});

test('the same rail selects a safety vault at walking speed and a speed vault at a run', () => {
  for (const walk of [true, false]) {
    const w = start('safety');
    for (let i = 0; i < 300 && w.vaultTime === VAULT_END; i++) tick(w, { jump: w.z < -2.51, walk });
    assert.ok(w.vaultTime < VAULT_END);
    assert.equal(Boolean(w.safety), walk);
  }
});

test('slide jumps launch in open space and stay tucked under a beam', () => {
  for (const blocked of [false, true]) {
    const w = parkourWalker(Math.PI);
    w.z = beam.z + 8;
    const step = (c = false, jump = false) =>
      stepWalker(w, 0, -1, STEP, 'run', jump, Math.PI, c, blocked ? courseParts : []);
    for (let i = 0; i < 180 && w.z > beam.z + 2.25; i++) step();
    step(true);
    for (let i = 0; i < 60 && w.z > beam.z + 0.22; i++) step();
    assert.ok(w.slide > 0.5);
    step(false, true);
    if (blocked) assert.ok(w.jumpTime === JUMP_END && w.slide > 0.5 && !w.slideJump);
    else {
      for (let i = 0; i < 20; i++) step();
      assert.ok(w.y > 0.1 && w.slideJump);
    }
  }
});

for (const [rings, walls] of [[false,false], [true,false], [true,true]]) test('251 chases finish and replay with ' +
  (walls ? 'three walls and all eight rings' : rings ? 'all eight rings' : 'a straight sprint'), () => {
  for (let seed = 0; seed <= 250; seed++) {
    const r = makeRoute(seed, undefined, walls),
      a = startTrial(r, true),
      log = tape();
    let last = -1, linedUp = false, returning = false;
    for (let i = 0; i < 3000 && a.status < FINISHED; i++) {
      const l = r.legs[a.checkpoint],
        w = a.walker;
      let keys = FORWARD | FAST;
      if (rings && l.type === DROP && !linedUp) {
        if (w.x < 1.1) keys |= RIGHT;
        else linedUp = returning = true;
      }
      if (returning && l.type !== DROP && a.checkpoint < 8 && !w.impact) {
        if (w.x >= .39) keys |= LEFT;
        else returning = false;
      }
      const marked = l.type === GAP || l.type === RAIL || l.type === SLIDE || l.type === POLE || (rings && l.type === BEAM);
      if (last !== a.checkpoint && -w.z >= l.mark && marked) {
        last = a.checkpoint;
        keys |= l.type === SLIDE ? CROUCH : JUMP;
      }
      if (w.action === SWING && w.swingAngle > 0.48 && w.swingRate > 0) keys |= JUMP;
      const face = r.surfaces[w.face];
      if (w.action === WALL && isWallPanel(face) && face.panel < 2 && w.actionTime >= .34) keys |= JUMP;
      assert.notEqual(w.action, HANG, 'unexpected hang on seed ' + seed);
      stepTrial(a, r, keys, 0, log);
    }
    assert.equal(a.status, FINISHED, 'seed ' + seed);
    assert.equal(a.resets, 0);
    assert.equal(a.tokens, rings ? 8 : 7);
    assert.ok(a.combo > 1 && a.score > 4000);
    assert.ok(a.split.every((v, i) => v > (i ? a.split[i - 1] : 0)));
    const ghost = startTrial(r, true);
    for (let i = 0; i < log.length; i++) playFrame(ghost, r, log);
    assert.deepEqual(ghost, a);
  }
});

test('older recordings wait for their original jump input at a high wall', () => {
  const route = makeRoute(1, 1);
  const a = startTrial(route, false);
  const log = tape();
  log.version = 1;
  log.length = 800;
  log.keys.fill(FORWARD | FAST, 0, log.length);
  while (a.time < 600 && a.walker.action !== HANG) playFrame(a, route, log);
  assert.equal(a.walker.action, HANG);
  for (let i = 0; i < 30; i++) playFrame(a, route, log);
  assert.equal(a.walker.action, HANG);
  log.keys[a.time] |= JUMP;
  playFrame(a, route, log);
  assert.equal(a.walker.action, 0);
  while (a.time < log.length && a.checkpoint < 2) playFrame(a, route, log);
  assert.equal(a.checkpoint, 2);
  assert.equal(a.resets, 0);
});

test('only older recordings cross a bar without a recorded release', () => {
  const route = makeRoute(2, 3);
  assert.equal(route.legs[0].type, POLE);
  for (const version of [1, 2, 3]) {
    const log = tape();
    log.version = version;
    const a = startTrial(route, false);
    let jumped = false;
    while (a.time < 350 && !a.checkpoint) {
      const jump = !jumped && -a.walker.z >= route.legs[0].mark;
      jumped ||= jump;
      log.keys[log.length++] = FORWARD | FAST | (jump ? JUMP : 0);
      playFrame(a, route, log);
    }
    assert.equal(a.resets, 0);
    if (version < 3) assert.equal(a.checkpoint, 1);
    else assert.equal(a.walker.action, SWING);
  }
});

test('the scaffold crosses the gap and a checkpoint retry preserves the best route split', () => {
  const r = makeRoute(),
    a = startTrial(r, false),
    log = tape();
  stepTrial(a, r, FAST, 0, log);
  assert.equal(a.status, READY);
  for (let i = 0; i < 240 && !a.checkpoint; i++) stepTrial(a, r, FORWARD | FAST, a.walker.x > -3.6 ? 0.515 : 0, log);
  assert.equal(a.checkpoint, 1);
  assert.equal(a.tokens, 0);
  const split = a.split[0];
  stepTrial(a, r, RETRY, 0, log);
  assert.ok(!a.combo && a.penalty === 120 && a.walker.x === 0 && a.split[0] === split);
  const other = startTrial(r, false);
  for (let i = 0; i < log.length; i++) playFrame(other, r, log);
  assert.deepEqual(other, a);
});

test('falling short restores the initial roof and idling loses a chase only after it starts', () => {
  const r = makeRoute(),
    a = startTrial(r, false);
  for (let i = 0; i < 360 && !a.resets; i++) stepTrial(a, r, FORWARD, 0);
  assert.equal(a.checkpoint, 0);
  assert.ok(a.resets === 1 && a.penalty === 120 && a.walker.groundY === r.legs[0].h);
  const chase = startTrial(r, true);
  for (let i = 0; i < 360; i++) stepTrial(chase, r, 0, 0);
  assert.equal(chase.time, 0);
  stepTrial(chase, r, FORWARD, 0);
  for (let i = 0; i < 360; i++) stepTrial(chase, r, 0, 0);
  assert.equal(chase.status, CAUGHT);
});

test('an early kick or pull-up press survives a short attachment transition once', () => {
  const along = start('wall');
  for (let i = 0; i < 180 && along.action !== WALL; i++) tick(along);
  assert.equal(along.action, WALL);
  tick(along, { jump: true });
  for (let i = 0; i < 5; i++) tick(along);
  assert.ok(along.vx < 0 && along.wallKick > 0 && !along.jumpBuffer);

  const up = start('vertical');
  for (let i = 0; i < 200 && (up.action !== REACH || up.vaultTime < GRIP_TIME - 0.03); i++) tick(up);
  assert.equal(up.action, REACH);
  tick(up, { jump: true, z: 0 });
  for (let i = 0; i < 175; i++) tick(up, { z: 0 });
  assert.equal(up.action, 0);
  assert.ok(up.groundY === 2.69 && !up.jumpBuffer && !up.y);
});

test('a wall touch fades when the character leaves the face and a beam still permits a deliberate exit', () => {
  const w = start('wall');
  w.z = -2.53;
  for (let i = 0; i < 18; i++) tick(w, { z: 0 });
  assert.ok(w.touchWeight > 0.9 && w.touchX > w.x);
  for (let i = 0; i < 29; i++) tick(w, { x: -1, z: 0 });
  assert.equal(w.touchWeight, 0);
  const b = start('balance');
  for (let i = 0; i < 180 && b.balance < 0.99; i++) tick(b);
  assert.ok(b.narrow > 0 && b.groundY === 2.1);
  for (let i = 0; i < 45; i++) tick(b, { x: 1, z: 0 });
  assert.ok(!b.narrow && b.groundY < 2.1);
});

test('a flat path beside a wall stays grounded, while jumping alongside it starts a wall run', () => {
  const surfaces = [deck(0.98, 1, 1, 20, 3.6)];
  const w = parkourWalker(Math.PI);
  const move = (jump = false) => stepWalker(w, 0, -1, STEP, 'run', jump, Math.PI, false, [], surfaces);
  for (let i = 0; i < 100; i++) {
    move();
    assert.equal(w.action, 0);
    assert.equal(w.y, 0);
  }
  move(true);
  for (let i = 0; i < 30 && !w.action; i++) move();
  assert.equal(w.action, WALL);
});

test('a jump just before a gap starts the wall run and only a fresh tap kicks off', () => {
  for (const drill of ['wall', 'walls', 'canyon']) for (const pace of ['jog', 'run']) {
    for (let lead = 1; lead <= 35; lead++) {
      const w = start(drill);
      let pressed = false;
      for (let i = 0; i < 150 && w.actionTime < .25; i++) {
        const tap = !pressed && w.z < -1.9 + lead * .1;
        pressed ||= tap;
        stepWalker(w, 0, -1, STEP, pace, tap, Math.PI, false, practiceParts, practiceSurfaces,
          false, false, pressed && lead % 2 === 0, 'adventure');
        assert.equal(w.wallKick, 0, 'used the takeoff press twice');
      }
      assert.ok(pressed && w.action === WALL && w.actionTime >= .25 && !w.jumpBuffer, drill + ' ' + lead);
      tick(w, { jump: true });
      assert.ok(w.wallKick > 0 && w.vx < 0 && w.vz < -4);
    }
  }
  const replay = start('wall');
  replay.traversalVersion = 17;
  for (let i = 0; i < 120 && replay.z > -1.2; i++) tick(replay);
  tick(replay, { jump: true });
  for (let i = 0; i < 18 && !replay.wallKick; i++) tick(replay);
  assert.ok(replay.wallKick > 0);
});

test('either side accepts a running jump over flat ground without snapping to the wall', () => {
  for (const side of [-1, 1]) for (const pace of ['jog', 'run']) {
    const surfaces = [deck(side * 1.24, 1, 2.8, 12.2, 3.6)];
    const w = Object.assign(parkourWalker(Math.PI), { z: 3 });
    let jumped = false, contact = false;
    for (let i = 0; i < 220 && w.actionTime < .4; i++) {
      const jump = !jumped && w.z <= -1;
      jumped ||= jump;
      const x = w.x, y = w.y;
      stepWalker(w, 0, -1, STEP, pace, jump, Math.PI, false, [], surfaces, false, false, jumped, 'adventure');
      assert.ok(Math.abs(w.x - x) < .06 && Math.abs(w.y - y) < .06);
      if (w.action === WALL && !contact) {
        assert.ok(jumped && y > 0 && w.vz < -4);
        assert.equal(w.nx, side);
        contact = true;
      }
    }
    assert.ok(contact && w.action === WALL && !w.wallKick && !w.jumpBuffer);
    assert.ok(Math.abs(w.x - side * .30) < .001);
  }
});

test('a slightly angled jump clears the leading corner while a grounded approach still collides', () => {
  const yaw = Math.PI - .1;
  for (const pace of ['jog', 'run']) for (const jump of [false, true]) {
    const w = start('jump-wall');
    w.yaw = yaw;
    let pressed = false;
    for (let i = 0; i < 210 && w.actionTime < .3; i++) {
      const tap = jump && !pressed && w.z <= wallJumpStripe;
      pressed ||= tap;
      stepWalker(w, Math.sin(yaw), Math.cos(yaw), STEP, pace, tap, yaw, false, practiceParts, practiceSurfaces, false, false, false, 'adventure');
    }
    if (jump) assert.ok(w.action === WALL && w.vz < -4 && w.actionTime >= .3);
    else assert.ok(!w.action && !w.y && w.z > -2.8);
  }
});

test('a jumping approach needs clearance, reach and movement along the wall', () => {
  for (const mode of ['diagonal', 'away', 'brake', 'distant', 'blocked', 'head-on']) {
    const diagonal = mode === 'diagonal';
    const distance = diagonal ? 1.55 : mode === 'distant' ? 1.05 : .74;
    const surfaces = [deck(.5 + distance, 1, -6, 14, 3.6)];
    const parts = mode === 'blocked' ?
      [{ kind: 'post', x: .63, z: -1.5, y: 0, h: 3, w: .1, d: 3 }] : [];
    const x = diagonal ? Math.SQRT1_2 : mode === 'head-on' ? 1 : 0;
    const z = diagonal ? -Math.SQRT1_2 : x ? 0 : -1;
    const w = Object.assign(parkourWalker(Math.atan2(x, z)), { speed: JOG_SPEED, vx: JOG_SPEED * x, vz: JOG_SPEED * z });
    let ran = false;
    for (let i = 0; i < 50; i++) {
      const ix = mode === 'away' && i >= 12 ? -1 : x;
      const iz = mode === 'brake' && i >= 12 ? 1 : z;
      stepWalker(w, ix, iz, STEP, 'jog', !i, Math.PI, false, parts, surfaces, false, false, false, 'adventure');
      ran ||= w.action === WALL;
    }
    assert.equal(ran, diagonal, mode);
  }
});

test('releasing movement or steering away disengages the wall without an immediate recatch', () => {
  for (const [x, z] of [[0, 0], [-1, -1]]) {
    const w = start('wall');
    for (let i = 0; i < 160 && w.action !== WALL; i++) tick(w);
    assert.equal(w.action, WALL);
    for (let i = 0; i < 24; i++) tick(w);
    tick(w, { x, z });
    assert.ok(w.action === 0 && w.gripLock > 0);
    for (let i = 0; i < 24; i++) {
      tick(w);
      assert.equal(w.action, 0);
    }
  }
});

test('walking into a tall wall and running off the bar approach without jumping stay ordinary movement', () => {
  const slow = start('vertical');
  for (let i = 0; i < 320; i++) tick(slow, { walk: true });
  assert.ok(slow.action === 0 && slow.y === 0 && slow.groundY === 0);
  const fall = start('swing');
  for (let i = 0; i < 165; i++) {
    tick(fall);
    assert.notEqual(fall.action, SWING);
  }
  assert.equal(fall.groundY, 0);
});

// Mirror the L and exchange X/Z to exercise all four entry normals.
// Use the same fixed-step steering as a player holding forward.
function bend(side=1, rotated=false, variant='clear', version=21) {
  const walls = [deck(0,3.1,-4,3,2.6),deck(side*1.17,1.4,1.9,6.15,7.1)];
  if (variant==='isolated') walls[1]=deck(side*2.62,4.3,1.9,6.15,7.1);
  else if (variant==='short') walls.push(deck(-side*.83,2.6,6.15,7.25,7.1));
  else if (variant==='gap') walls.push(deck(-side*2.33,5.6,6.5,7.25,7.1));
  else walls.push(deck(-side*2.33,5.6,6.15,7.25,variant==='low' ? 4.65 : 7.1));
  const surfaces = rotated
    ? walls.map(p=>deck((p.front+p.back)/2,p.front-p.back,-(p.x+p.w/2),-(p.x-p.w/2),p.frontY))
    : walls;
  const parts = variant==='blocked' ?
    [{kind:'post',x:-.48,y:2.6,z:-5.2,w:.06,h:2,d:.06}] : [];
  let heading=rotated ? Math.PI/2 : 0;
  const w=Object.assign(parkourWalker(heading+Math.PI),{x:rotated ? 2 : 0,z:rotated ? 0 : 2,groundY:2.6,traversalVersion:version});
  const last={...w};
  function step(jump=false,forward=1) {
    Object.assign(last,w);
    stepWalker(w,-forward*Math.sin(heading),-forward*Math.cos(heading),STEP,'run',jump,Math.PI+heading,
      false,parts,surfaces,false,false,false,'adventure');
    heading+=wallSteering(last,w);
  }
  for(let i=0;i<110 && !w.action;i++) step();
  assert.equal(w.action,WALL);
  return {w,last,step};
}

test('inside corners redirect only at foot plants, with one crest and a ballistic step between walls',()=>{
  for(const side of [-1,1]) for(const rotated of [false,true]) {
    const {w,last,step}=bend(side,rotated);
    assert.equal(w.wallTurn,1);
    const initial=w.yaw, arc=w.wallArc;
    let falling=false, free=0;
    for(let i=0;i<160 && w.turnTravel<TURN_END+1.3;i++) {
      step();
      assert.equal(w.action,WALL);
      assert.equal(w.wallArc,arc);
      assert.ok(w.phase>last.phase && w.actionTime>last.actionTime);
      assert.ok(Math.abs(w.speed-last.speed)<.01 && Math.abs(w.yaw-last.yaw)<.14);
      if (falling) assert.ok(w.verticalVelocity<0);
      falling ||= w.verticalVelocity<0;
      const entryGap=.47-side*(rotated ? w.z : w.x);
      const exitGap=6.15+(rotated ? w.x : w.z);
      assert.ok(Math.min(entryGap,exitGap)>=WALL_OFFSET-1e-6);
      if (w.turnTravel>0 && w.turnTravel<TURN_END) {
        assert.equal(w.face,1);
        if (free++) {
          assert.equal(w.vx,last.vx);
          assert.equal(w.vz,last.vz);
          assert.ok(Math.abs(w.verticalVelocity-last.verticalVelocity+9.81*STEP)<1e-6);
          assert.ok(Math.hypot(w.x-last.x-w.vx*STEP,w.z-last.z-w.vz*STEP)<1e-6);
        }
        assert.ok(-side*(rotated ? w.vz : w.vx)>3 && (rotated ? w.vx : w.vz)<-3);
      }
    }
    assert.ok(falling && free>=14);
    assert.equal(w.face,2);
    assert.ok(Math.abs(w.yaw-initial+w.moveSign*Math.PI/2)<.01);
    assert.ok(-side*(rotated ? w.vz : w.vx)>4);
  }
});

test('an inside corner buffers an airborne jump until the next wall and releases on loss of input',()=>{
  for(const side of [-1,1]) for(const fraction of [-.6,.05,.45,.8,1.5]) {
    const {w,step}=bend(side);
    for(let i=0;i<100 && w.turnTravel<TURN_END*fraction;i++) step();
    assert.equal(w.action,WALL);
    step(true);
    if (fraction>0 && fraction<1) {
      assert.ok(w.jumpBuffer>0 && !w.wallKick);
      for(let i=0;i<30 && w.action===WALL;i++) {
        assert.ok(w.turnTravel<TURN_END);
        step();
      }
      assert.ok(w.turnTravel>=TURN_END && w.turnTravel<TURN_END+.1);
    }
    assert.equal(w.action,0);
    assert.equal(w.face,fraction<0 ? 1 : 2);
    assert.ok(w.wallKick>0 && !w.jumpBuffer);
    assert.ok(w.vx*w.nx+w.vz*w.nz < -3.9);
    assert.ok((w.vz*w.nx-w.vx*w.nz)*w.moveSign>4);
  }
  const {w,last,step}=bend();
  while(w.action===WALL && w.turnAngle<.45) step();
  step(false,0);
  assert.ok(!w.action && !w.wallKick && !w.wallGrace);
  assert.equal(w.vx,last.vx);
  assert.equal(w.vz,last.vz);
});

test('outside edges, disconnected, low, short and obstructed corners never trigger a turn',()=>{
  for(const variant of ['isolated','short','gap','low','blocked','old']) {
    const {w,step}=bend(1,false,variant,variant==='old' ? 20 : 21);
    assert.equal(w.wallTurn,0,variant);
    for(let i=0;i<110 && w.action===WALL;i++) {
      step();
      assert.equal(w.turnAngle,0,variant);
    }
    if (variant==='isolated') assert.ok(!w.action && w.vz < -4 && Math.abs(w.vx)<.01);
  }
});

test('kicks across the gold zone reach the lip and can link directly into a lateral climb',()=>{
  for(const pace of ['jog','run']) for(let i=0;i<=8;i++) {
    const w=start('corner'), last={...w};
    const mark=TURN_END+kickStart+(kickEnd-kickStart)*i/8;
    let angle=0, kicked=false, caught=false, held=false;
    for(let j=0;j<410;j++) {
      Object.assign(last,w);
      const kick=!kicked && w.action===WALL && w.turnTravel>=mark;
      kicked ||= kick;
      const leap=w.action===HANG && w.actionTime>.13 && !held;
      held ||= leap;
      if (w.action===HANG) {
        assert.equal(practiceSurfaces[w.face],turnLips[0]);
        caught=true;
      }
      const forward=Number(!caught), side=leap ? -1 : 0;
      stepWalker(w,side*Math.cos(angle)-forward*Math.sin(angle),-side*Math.sin(angle)-forward*Math.cos(angle),
        STEP,pace,kick||leap,angle+Math.PI,false,practiceParts,practiceSurfaces,false,false,held,'adventure');
      angle+=wallSteering(last,w);
      if (w.action===HANG) angle=w.yaw-Math.PI;
      if (leap) assert.equal(w.action,LEDGE_JUMP);
      if (held && w.vaultTime===VAULT_END) break;
    }
    assert.ok(kicked && caught && held && !w.y && w.groundY===turnLips[1].frontY,pace+' kick '+i);
  }
});

test('a wall run has a visible crest and falling steps before the end of the face', () => {
  for (const version of [14,15]) {
    const w=start('canyon');
    w.traversalVersion=version;
    for (let i=0;i<120 && !w.action;i++) tick(w);
    assert.equal(w.action,WALL);
    const takeoff=w.attachY;
    let peak=0, last=0, falling=false;
    for (let i=0;i<100 && w.action===WALL;i++) {
      const height=w.groundY+w.y-takeoff;
      if (w.verticalVelocity<-.1) falling=true;
      if (falling) assert.ok(height<=last+.002);
      peak=Math.max(peak,height);
      last=height;
      tick(w);
    }
    assert.ok(falling);
    if (version===14) assert.ok(peak>.20 && peak<.21);
    else assert.ok(peak>.55 && peak-last>.48);
  }
});

test('early and late taps carry a jog or sprint across all three faces and onto the roof', () => {
  for (const pace of ['jog','run']) for (const a of [.07,.18,.46,.72,.83]) for (const b of [.07,.22,.52,.69,.83]) {
    const w=start('canyon');
    let next=0, kicks=0, grab=false;
    for (let i=0; i<490 && w.z>-18; i++) {
      const old=w.action;
      const jump=old===WALL && next===kicks+1 && kicks<2 && w.actionTime>=(kicks===0?a:b);
      if (jump) kicks++;
      stepWalker(w,0,-1,STEP,pace,jump,Math.PI,false,practiceParts,practiceSurfaces,false,false,kicks === 2);
      if (w.action===WALL && old!==WALL) assert.equal(practiceSurfaces[w.face],canyonWalls[next++]);
      grab ||= !!w.vaultFromWall;
    }
    assert.deepEqual([next,kicks,grab,w.groundY],[3,2,true,yardHeight],pace+' '+a+' / '+b);
  }
});

test('a crooked approach, a strafe before the kick and a spare jump on the last face still reach the grip', () => {
  for (const angle of [-.11,.11]) {
    const w=start('canyon');
    let stage=0, grace=0, grab=false;
    for (let i=0;i<450 && w.z>-18;i++) {
      const steer=stage===1 || (stage===0 && w.action===WALL && w.actionTime>.31);
      let jump=false;
      if (steer) {
        stage=1;
        if (grace++===5) { jump=true; stage=2; }
      } else if (stage===2 && w.wallKick && w.wallKick<.44) {
        jump=true; stage=3;
      } else if (stage===3 && w.action===WALL && w.nx===1 && w.actionTime>.26) {
        jump=true; stage=4;
      }
      stepWalker(w,-Math.sin(angle)-(steer?Math.cos(angle):0),-Math.cos(angle)+(steer?Math.sin(angle):0),
        STEP,'run',jump,Math.PI+angle,false,practiceParts,practiceSurfaces,false,false,stage === 4);
      grab ||= !!w.vaultFromWall;
    }
    assert.deepEqual([stage,grab,w.groundY],[4,true,yardHeight]);
  }
});

test('the grab assist leaves a deliberate kick away from the last wall under player control', () => {
  const w = start('canyon');
  for (const panel of canyonWalls) {
    for (let i = 0; i < 150 && !(w.action === WALL && w.actionTime >= .32); i++) tick(w);
    assert.equal(w.action, WALL);
    assert.equal(practiceSurfaces[w.face], panel);
    const away = -w.nx;
    tick(w, { jump: true, x: panel === canyonWalls[2] ? away : 0 });
    assert.ok(w.wallKick > 0 && w.vx * away > 0);
    assert.equal(w.vaultFromWall, 0);
  }
});

test('two tapped kicks catch the Canyon roof, settle smoothly and allow a sideways exit', () => {
  const w = start('canyon');
  let kicks = 0;
  for (let i=0; i<365 && w.action!==HANG; i++) {
    const jump = w.action===WALL && kicks<2 && w.actionTime>.28;
    if (jump) kicks++;
    tick(w,{jump});
  }
  assert.equal(w.action,HANG);
  assert.equal(practiceSurfaces[w.face],yardPlaza);
  assert.ok(w.hangLift>.2);
  const x=w.x;
  for (let i=0; i<55; i++) {
    const feet = w.groundY + w.y;
    tick(w,{x:-1});
    assert.ok(Math.abs(w.groundY+w.y-feet)<.045);
  }
  assert.ok(w.x<x-.8 && w.hangLift===0 && w.action===HANG);
  tick(w,{jump:true});
  for (let i=0; i<155; i++) tick(w,{z:0});
  assert.ok(w.groundY===yardHeight && !w.action && !w.y);
});

test('the Canyon transfers from a running wall into a supported roof catch without sinking into a full hang', () => {
  for (const delay of [.15, .28, .41, .51]) {
    const w=start('canyon');
    let kicks=0, caught=0, transfer=0;
    for (let i=0; i<390; i++) {
      const jump=w.action===WALL && kicks<2 && w.actionTime>=delay;
      if (jump) kicks++;
      const feet=w.groundY+w.y;
      tick(w,{jump,held:kicks === 2});
      if (w.vaultFromWall) {
        if (!caught) caught=feet;
        transfer++;
        assert.ok(w.vaultGapCatch && w.groundY+w.y>caught-.16);
      }
      if (w.z<-18) break;
    }
    assert.ok(kicks===2 && transfer>60 && transfer<110);
    assert.ok(w.z<-18 && w.groundY===yardHeight && !w.y && w.speed>5);
  }
});

test('a wall kick follows input and clearance decides the transfer even without panel metadata', () => {
  const kicks = [-1,0,1].map(aim=>{
    const w=start('canyon');
    for (let i=0;i<100 && !(w.action===WALL && w.actionTime>.24);i++) tick(w);
    assert.equal(practiceSurfaces[w.face],canyonWalls[0]);
    tick(w,{jump:true,x:-w.nx*aim});
    return [Math.abs(w.vx),-w.vz];
  });
  assert.ok(kicks[0][0]<kicks[1][0] && kicks[1][0]<kicks[2][0] && kicks[2][1]<kicks[1][1]);
  const roof = { ...yardRails[0], kind:'bar', z:yardPlaza.front-.66, y:yardHeight+1.31 };
  const w=start('canyon'), parts=[...practiceParts,roof];
  let launches=0;
  for(let i=0;i<320;i++) {
    const jump=w.action===WALL && launches<2 && w.actionTime>.28;
    if (jump) launches++;
    stepWalker(w,0,-1,STEP,'run',jump,Math.PI,false,parts,practiceSurfaces);
    assert.equal(w.vaultTime,VAULT_END);
  }
  assert.equal(launches,2);
  assert.ok(-w.z < -yardPlaza.front);
});

test('width, approach, overhead room and the exit govern vault selection from either direction', () => {
  // Keep testing the controller's wide-block case independently of the playable lane.
  const narrow=yardRails[0], wide={...narrow,y:yardHeight,h:.78,d:.54};
  for (const [i,rail] of [narrow,wide].entries()) for (const side of [-1,1]) {
    const w=start('playground');
    w.z=rail.z-side*.99; w.yaw=side>0?0:Math.PI;
    w.speed=RUN_SPEED; w.vz=side*RUN_SPEED;
    const probe=(parts=[rail])=>checkVault(w,0,side,parts,true,practiceSurfaces);
    for (const dz of [0,1]) {
      const overhead={...rail,kind:'bar',z:rail.z+side*dz,y:yardHeight+2.06};
      assert.equal(probe([rail,overhead]),false);
    }
    assert.equal(w.vaultTime,VAULT_END);
    assert.ok(probe());
    assert.equal(w.vaultStyle,[SPEED_VAULT,KONG_VAULT][i]);
    w.traversalVersion=13;
    assert.equal(probe(),i!==1);
    if (i!==1) assert.equal(w.vaultStyle,0);
    else {
      w.traversalVersion=14;
      assert.equal(probe([{...rail,w:.81}]),false);
      assert.equal(probe([{...rail,d:.84}]),false);
      assert.equal(checkVault(w,.8,side,[rail],true,practiceSurfaces),false);
      w.speed=1.32;
      assert.equal(probe(),false);
    }
  }
});

test('one low rail gives a speed vault straight on and a lazy vault on a diagonal', () => {
  const rail=yardRails[1];
  for (const side of [-1,1]) for (const [x,speed,style] of [
    [0,RUN_SPEED,SPEED_VAULT],[.1,RUN_SPEED,SPEED_VAULT],[0,2.5,0],[-1,1.4,0],
    [-1,2.5,LAZY_VAULT],[1,RUN_SPEED,LAZY_VAULT],[-1,RUN_SPEED,LAZY_VAULT]
  ]) {
    const w=start('playground');
    w.x=rail.x-x*.99; w.z=rail.z-side*.99; w.yaw=Math.atan2(x,side);
    w.speed=speed; w.vz=side*speed/Math.hypot(x,side); w.vx=x*Math.abs(w.vz);
    assert.ok(checkVault(w,x,side,practiceParts,true,practiceSurfaces));
    assert.equal(w.vaultStyle,style);
    assert.ok(Math.abs(w.vaultEndX-w.x-x*side*(w.vaultEndZ-w.z))<1e-6);
  }
});

test('each yard route repeats from either spawn and the return ramp cannot set a time', () => {
  assert.equal(yardRails.length,2);
  for (const seed of [0,1,2,3,4,5,107,265,560,1202,1203]) assert.deepEqual(yardLine(seed),yardLine(seed));
  const run=createYardRun(), w=start('playground'), prev=parkourWalker();
  w.x=yardX+10;
  for (let i=0; i<500 && -w.z<yardFinish+1; i++) {
    Object.assign(prev,w);
    tick(w);
    advanceYardRun(run,prev,w);
  }
  assert.ok(-w.z>yardFinish && !run.finished);
});

test('all nine line choices can be reached on foot, including opposite crossovers', () => {
  for (const from of [-1,0,1]) for (const to of [-1,0,1]) {
    const w=start('playground'), prev=parkourWalker(), run=createYardRun();
    const marks=to===-1 ? [yardLip-1.25] : to===1 ? yardGaps.map(s=>s-1.24) : [-yardRails[1].z-1.4];
    if (!from) marks.unshift(-yardRails[0].z-1.32);
    let mode='line up', tap=0, slid=false;
    for (let i=0; i<2200 && !run.finished && !run.invalid; i++) {
      let x=0, z=0;
      const s=-w.z;
      if (mode==='line up' || mode==='cross') {
        const dx=yardX+yardLane*(mode==='line up' ? from : to)-w.x;
        if (Math.abs(dx)>.28) x=Math.sign(dx);
        else if (!w.speed) mode=mode==='line up' ? 'first' : 'second';
      } else if (mode==='first' && s>=30.96) mode='brake';
      else if (mode==='brake') { if (!w.speed) mode='cross'; }
      else z=-1;
      if (!to && s>=-yardRails[1].z-1.4 && s<-yardRails[1].z) x=-1;
      const jump=s>=marks[tap] || (w.action===SWING && w.swingAngle>.39);
      if (s>=marks[tap]) tap++;
      const crouch=from===1 && !slid && s>25.2;
      slid ||= crouch;
      Object.assign(prev,w);
      tick(w,{x,z,jump,crouch,mode:'adventure'});
      advanceYardRun(run,prev,w);
    }
    assert.deepEqual([run.finished,run.first,run.second],[true,from+1,to+1]);
  }
});
