import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, stepWalker, interpolateWalker, STEP } from '../src/walking/controller.js';
import { CLIMB } from '../src/walking/explorer.js';
import { SWING, onUpswing } from '../src/walking/traversal.js';
import { cliffsideRuins, resetRuins, stepRuins } from '../src/walking/ruins.js';
import { groundAt } from '../src/walking/ground.js';

function setup(stage) {
  const c=cliffsideRuins(stage);
  const start=c.checkpoints[c.first];
  const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:start.z,groundY:start.y,forwardMantle:1});
  const previous={...w},display={...w};
  const sections=new Set(), stops=new Set(), leaps=new Set();
  function step(up=1,right=0,press=false,held=press,drop=false) {
    const a=w.action===CLIMB?w.yaw:Math.PI;
    Object.assign(previous,w);
    stepWalker(w,-right*Math.cos(a)+up*Math.sin(a),right*Math.sin(a)+up*Math.cos(a),STEP,
      'run',press,a,drop,c.parts,c.surfaces,false,false,held,'adventure');
    stepRuins(c,w,STEP);
    if(w.passage)sections.add(w.passage);
    stops.add(c.checkpoints[c.checkpoint].id);
    if(w.longReach && w.action===CLIMB)leaps.add(w.holdId);
    const p=c.rope;
    assert.ok(Math.abs(Math.hypot(p.z-p.pivotZ,p.y+p.h/2-p.pivotY)-p.ropeLength)<1e-8);
    if(w.action===SWING && previous.action===SWING) {
      interpolateWalker(previous,w,.5,display);
      assert.ok(Math.abs(display.poleZ-(p.prevZ+p.z)/2)<1e-8);
      assert.ok(Math.abs(display.poleY-(p.prevY+p.y+p.h)/2)<1e-8);
    }
  }
  function until(done,move=step,budget=220) {
    for(let tick=0;tick<budget && !done() && !c.fell;tick++)move();
    assert.ok(done(),JSON.stringify({z:w.z,y:w.groundY+w.y,hold:w.holdId,action:w.action}));
  }
  function jump(deck,distance=1.4) {
    until(()=>w.z<deck.back+distance,step,1900);
    assert.equal(w.y,0);
    step(1,0,true);
  }
  return {c,w,step,until,jump,sections,stops,leaps};
}

for(const teal of [false,true]) test('Cliffside Ruins links all five passages, both gaps and the '+(teal?'outside corner':'gold leaps'),()=>{
  const {c,w,step,until,jump,sections,stops,leaps}=setup();
  jump(c.runway);
  assert.deepEqual([...sections],[1,2,3,4,5]);
  until(()=>onUpswing(w));
  for(let i=0;i<(teal?15:5);i++)step();
  assert.ok(onUpswing(w));
  step(1,0,true);
  assert.ok(w.barFlight && w.vz<0);
  jump(c.bridge);
  until(()=>w.climbReady);
  step(1,0,true);
  assert.equal(w.action,CLIMB);
  const up=()=>step(1,0,false,true);
  until(()=>c.tower.holds[w.holdId]?.fork,up);
  if(teal) {
    until(()=>c.tower.holds[w.holdId]?.side && !c.tower.holds[w.holdId].bare,
      ()=>step(0,1,false,true),380);
    assert.ok(w.x>c.tower.wall.w/2);
  }
  until(()=>c.finished,up,650);
  assert.deepEqual([...stops],['gate','tunnel','rope','gap','tower']);
  assert.equal(c.route,teal?2:1);
  if(!teal) assert.equal(leaps.size,2);
  assert.equal(w.groundY,c.crown.y);
});

test('the rope settles, accepts pumping in both directions and keeps swinging after a drop',()=>{
  const {w,c,step,until,jump}=setup('rope');
  jump(c.runway);
  until(()=>w.action===SWING);
  until(()=>!w.swingRate && !w.swingAngle,()=>step(0),600);
  assert.equal(w.action,SWING);
  until(()=>w.swingAngle<-.38,()=>step(-1));
  until(()=>onUpswing(w));
  assert.ok(w.poleZ<c.rope.pivotZ);
  step(0,0,false,false,true);
  const release=c.rope.z;
  step(0);
  assert.equal(w.action,0);
  assert.notEqual(c.rope.z,release);
  until(()=>c.fell,()=>step(0));
  assert.equal(resetRuins(c,c.checkpoint).id,'rope');
  assert.equal(c.rope.z,c.rope.pivotZ);
  assert.equal(c.rope.rate,0);
});

test('practice starts have solid footing and a miss never awards the next checkpoint',()=>{
  for (const stage of cliffsideRuins().checkpoints) {
    const {c,w,until}=setup(stage.id);
    assert.equal(groundAt(w.x,w.z,c.surfaces),stage.y);
    if(stage.id==='gap' || stage.id==='rope'){
      until(()=>c.fell);
      assert.equal(c.checkpoint,c.first);
      assert.equal(c.finished,false);
    }
  }
});
