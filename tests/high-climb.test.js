import test from 'node:test';
import assert from 'node:assert/strict';
import { climbParts } from '../src/parkour/layout.js';
import { climbFaces, insidePart, RADIUS, roomToStand, viewDistance } from '../src/walking/course.js';
import { createWalker, stepWalker, interpolateWalker, STEP } from '../src/walking/controller.js';
import { needsHands } from '../src/walking/equipment.js';
import { UP } from '../src/walking/traversal.js';
import { CLIMB_ONTO, VAULT_END, WALL_PULL } from '../src/walking/vault.js';

const [ladder, bridge, wall] = climbParts;
test('the orbit camera stops on the near side of the ladder and walkway', () => {
  const front = ladder.z+ladder.d/2;
  assert.ok(viewDistance(ladder.x,1,front+2.8,0,0,-1,5,climbParts,[])<2.8);
  assert.ok(viewDistance(bridge.x,bridge.y-2,bridge.z,0,1,0,5,climbParts,[])<2);
  assert.equal(viewDistance(ladder.x,ladder.h+1,front+2.8,0,0,-1,5,climbParts,[]),5);
});

function setup(p, nx=0, nz=-1, parts=climbParts) {
  const w = Object.assign(createWalker(Math.atan2(nx,nz)), {
    x:p.x-nx*(p.w/2+RADIUS), z:p.z-nz*(p.d/2+RADIUS), forwardMantle:1
  });
  const surfaces = Object.assign([], {climbs:climbFaces(parts)});
  function step({x=0,z=0,run=false,press=false,hold=false,drop=false}={}) {
    stepWalker(w,x,z,STEP,run?'run':'jog',press,w.yaw,drop,parts,surfaces,false,false,hold,'adventure');
  }
  return {w,step};
}

test('both ladder faces and the wall lead onto a shared walkway, with an uninterrupted pull-up', () => {
  for (const p of [ladder,wall]) for (const sign of [-1,1]) {
    const {w,step} = setup(p,0,sign);
    const prev = {...w}, display = createWalker();
    step();
    assert.ok(w.climbReady);
    step({press:true});
    assert.equal(w.action,UP);
    let contact = 0;
    for (let tick=0; tick<300; tick++) {
      Object.assign(prev,w);
      step({hold:!!w.action,run:tick>=30});
      interpolateWalker(prev,w,.35,display);
      assert.equal(display.climbFace,w.climbFace);
      assert.ok(Math.abs(w.groundY+w.y-prev.groundY-prev.y)<.16);
      if (w.action) {
        assert.equal(w.nz,sign);
        assert.ok(needsHands(w) && roomToStand(w.x,w.z,climbParts,w.groundY+w.y));
        if (p.rungs && (tick===18 || tick===35)) {
          const expected = tick<30 ? 1.52 : 1.95;
          assert.ok(Math.abs(w.y-prev.y-STEP*expected)<1e-9);
        }
      } else if (prev.action) {
        contact++;
        assert.equal(w.vaultOnto,CLIMB_ONTO);
        assert.equal(w.vaultStyle===WALL_PULL, !p.rungs);
        assert.equal(display.vaultTime,w.vaultTime);
        assert.equal(display.wallBlend,0);
        assert.equal(w.climbDepth<.64,!!p.rungs);
      } else if (w.vaultTime===VAULT_END) break;
    }
    assert.equal(contact,1);
    assert.equal(w.climbFace,-1);
    assert.ok(!needsHands(w) && !w.y && !w.speed && w.groundY===p.h && insidePart(p,w.x,w.z));
    if (sign<0) {
      for (let i=0; i<100; i++) {
        step({x:p===ladder?1:-1});
        assert.equal(w.groundY,ladder.h);
      }
      assert.ok(insidePart(bridge,w.x,w.z));
    }
  }
});

test('the wall climb loads and pushes on every step, with a faster sprint and a controlled pull-up', () => {
  for (const run of [false,true]) {
    const {w,step} = setup(wall);
    let ticks=0, strokes=0, pull=0, loading=false;
    do {
      step({hold:true,run});
      if (w.action) {
        ticks++;
        assert.ok(w.verticalVelocity>0 && w.verticalVelocity<2.7);
        if (w.verticalVelocity < (run?1.55:1.12)) loading=true;
        if (loading && w.verticalVelocity > (run?2.4:1.7)) { strokes++; loading=false; }
      } else pull++;
    } while ((w.action || w.vaultTime<VAULT_END) && ticks+pull<350);
    assert.ok(strokes>=9 && strokes<=10);
    assert.ok(run ? ticks>140 && ticks<170 : ticks>210 && ticks<240);
    assert.ok(pull>55 && pull<70);
    assert.equal(w.groundY,wall.h);
  }
});

test('sideways ladder orientation, off-centre alignment and a tap with forward held', () => {
  const p = {...ladder, w:ladder.d, d:ladder.w};
  for (const x of [-1,1]) {
    const {w,step} = setup(p,x,0,[p]);
    w.z += .55;
    step({press:true,x});
    assert.equal(w.action,UP);
    for (let i=0; i<300 && (w.action || w.vaultTime<VAULT_END); i++) step({x});
    assert.ok(w.groundY===p.h && x*w.vx>2 && Math.abs(w.z-p.z)<.3);
  }
});

test('crouch, back and releasing both inputs break the grip without recatching', () => {
  for (const input of [{drop:true,hold:true},{z:1,hold:true},{}]) {
    const {w,step} = setup(ladder);
    for (let i=0; i<95; i++) step({hold:true});
    assert.ok(w.y>2 && w.action===UP);
    step(input);
    assert.ok(!w.action && w.climbFace===-1 && w.vz>0);
    for (let i=0; i<110 && w.y; i++) {
      step({hold:input.hold,z:-1});
      assert.ok(!w.action && w.vaultTime===VAULT_END);
    }
    assert.equal(w.groundY+w.y,0);
  }
});

test('ordinary walls, end posts, blocked climbs and a blocked landing cannot start a high climb', () => {
  const roof = {x:ladder.x,z:ladder.z,y:ladder.h+.55,h:.25,w:1.5,d:.7};
  const overhang = {...roof,z:ladder.z+1,y:3};
  for (const parts of [[{...wall,highClimb:false}],[ladder,roof],[ladder,overhang]]) {
    const {w,step} = setup(parts[0],0,-1,parts);
    step();
    assert.equal(w.climbReady,0);
    for (let i=0; i<55; i++) {
      step({press:!i,hold:true});
      assert.equal(w.action,0);
    }
  }
  const {w,step} = setup(ladder,1,0);
  step({press:true,hold:true});
  assert.equal(w.action,0);
});

test('a new obstruction above the lip cancels the pull-up before either foot lands', () => {
  const parts = [wall], {w,step} = setup(wall,0,-1,parts);
  for (let i=0; i<45; i++) step({hold:true});
  assert.equal(w.action,UP);
  parts.push({x:w.x,z:wall.z+wall.d/2-.3,y:wall.h,w:1,h:1,d:.4});
  for (let i=0; i<240 && w.action; i++) step({hold:true});
  assert.ok(!w.action && w.vaultTime===VAULT_END && w.groundY===0 && w.verticalVelocity<0);
});

test('a bridge guides the ascent to the nearer clear side on every face, with a continuous pull-up', () => {
  for (const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]]) for (const sign of [-1,1]) {
    const p={...wall,x:10,z:14,w:7,d:7,y:1.25};
    const span={kind:'walkway',x:p.x-6*nx,z:p.z-6*nz,w:nx?5:3,d:nx?3:5,y:p.y+p.h-.25,h:.25};
    const parts=[p,span], {w,step}=setup(p,nx,nz,parts);
    const axis=nx?'z':'x';
    w[axis]+=.16*sign;
    w.groundY=p.y;
    const start=w[axis];
    step({press:true,hold:true});
    assert.equal(w.action,UP);
    assert.ok(w.wallShift*sign>1.7);
    let previous=start;
    for(let i=0;i<340;i++){
      step({hold:true,run:i>25 && i<85});
      if(w.action){
        assert.ok(roomToStand(w.x,w.z,parts,w.groundY+w.y));
        const lateral=(w[axis]-previous)*sign;
        assert.ok(lateral>=-1e-8 && lateral<.05);
        if(w.y>2.9)assert.ok((w[axis]-p[axis])*sign>1.5+RADIUS);
      }else if(w.vaultTime===VAULT_END)break;
      previous=w[axis];
    }
    assert.equal(w.groundY,p.y+p.h);
    assert.equal(w.wallShift,0);
    assert.ok(insidePart(p,w.x,w.z) && !w.y);
  }
});

test('a bridge detour needs room for the approach, both grips and a clear landing', () => {
  const p={...wall,x:0,z:0,w:7,d:4};
  const span={kind:'walkway',x:0,z:5,w:3,d:6,y:p.h-.25,h:.25};
  const post={x:1.25,z:2.45,w:.1,d:.6,y:1,h:1};
  const blocked={x:-2,z:1.6,w:.7,d:1,y:p.h,h:1};
  function attempt(parts, x=.16) {
    const {w,step}=setup(parts[0],0,-1,parts);
    w.x+=x;
    step();
    const ready=w.climbReady;
    step({press:true,hold:true});
    assert.equal(!!ready,w.action===UP);
    return {w,step};
  }
  const {w,step}=attempt([p,span,post]);
  assert.ok(w.wallShift< -2);
  for(let i=0;i<42;i++)step({hold:true});
  const x=w.x;
  step({drop:true});
  assert.equal(w.wallShift,0);
  assert.equal(w.x,x);
  assert.ok(w.verticalVelocity<0 && !w.action);
  const clear=attempt([p,span],2.4).w;
  assert.ok(clear.action===UP && !clear.wallShift);
  for(const parts of [[p,span,post,blocked],[p,{...span,y:4.5}],[p,{...span,w:6}],
    [{...p,w:4.6},span],[p,{...span,moving:true}],[p,{...span,y:p.h+.4}],
    [ladder,{...span,x:ladder.x,z:ladder.z+2}]]){
    assert.equal(attempt(parts).w.action,0);
  }
});
