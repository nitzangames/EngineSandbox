import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, stepWalker, interpolateWalker, STEP } from '../src/walking/controller.js';
import { CLIMB } from '../src/walking/explorer.js';
import { SWING, onUpswing, HANG, LEDGE_JUMP, LOWER, WALL, SHOULDER } from '../src/walking/traversal.js';
import { cliffsideRuins, resetRuins, stepRuins } from '../src/walking/ruins.js';
import { inputTape, recordInput, saveTape, loadTape, createRuinsGhost } from '../src/walking/ruinsTrial.js';
import { FIRST, SECOND, LIFT, CATCH, STRIPE } from '../src/walking/aqueductData.js';
import { TAKEOFF, rollReady } from '../src/walking/bellTower.js';
import { STRIPE as TIDE_STRIPE, HOIST, BEAM, WHEEL } from '../src/walking/tideData.js';
import { tideReady } from '../src/walking/tideHint.js';
import { crossingSample } from '../src/walking/ruinsCrossing.js';
import { CLIMB_GRIP_INSET } from '../src/walking/vault.js';
import { groundAt } from '../src/walking/ground.js';
import { RADIUS } from '../src/walking/course.js';
import { VAULT_END } from '../src/walking/walkerData.js';

function setup(stage,tape) {
  const c=cliffsideRuins(stage);
  const start=c.checkpoints[c.first];
  const w=Object.assign(createWalker(Math.PI,{profile:'explorer',autoHurdle:true}),{x:start.x??0,z:start.z,groundY:start.y,forwardMantle:1});
  const previous={...w},display={...w};
  const sections=new Set(), stops=new Set(), leaps=new Set();
  function step(up=1,right=0,press=false,held=press,drop=false,lower=false,pace='run') {
    const a=w.action===CLIMB?w.yaw:Math.PI;
    Object.assign(previous,w);
    const x=-right*Math.cos(a)+up*Math.sin(a),z=right*Math.sin(a)+up*Math.cos(a);
    if(tape)recordInput(tape,x,z,a,pace,press,drop,false,lower,held,'adventure');
    stepWalker(w,x,z,STEP,pace,press,a,drop,c.parts,c.surfaces,false,lower,held,'adventure');
    stepRuins(c,w,STEP);
    if(w.passage)sections.add(w.passage);
    stops.add(c.checkpoints[c.checkpoint].id);
    if(w.longReach && w.action===CLIMB)leaps.add(w.holdId);
    const p=c.rope;
    assert.ok(Math.abs(Math.hypot(p.z-p.pivotZ,p.y+p.h/2-p.pivotY)-p.ropeLength)<1e-8);
    if(w.ropeLength && w.action===SWING && previous.action===SWING) {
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
  const idle=()=>step(0);
  const jog=(up=1,right=0)=>step(up,right,false,false,false,false,'jog');
  function stop(){for(let i=0;i<24;i++)idle();}
  function board() {
    const r=c.crossing;
    until(()=>w.z<r.dock.back+.8,jog);
    stop();
    until(()=>r.docked!==1,idle);
    until(()=>r.docked===1,idle,530);
    until(()=>w.z<r.dock.back-1.35,jog);
    stop();
    assert.ok(r.riding);
  }
  function cross(detour) {
    const r=c.crossing;
    until(()=>w.passageTravel>3.65,step,500);
    until(()=>w.passageTravel>6.85,()=>jog(0,1));
    until(()=>!w.passage,jog,300);
    until(()=>w.z<r.balcony.back+.86,jog);
    stop();
    step(0,0,false,false,false,true);
    until(()=>w.action===HANG,idle);
    step(0,1,true);
    assert.equal(w.action,LEDGE_JUMP);
    until(()=>w.action===HANG,idle);
    assert.equal(w.vaultTop,r.lip.frontY);
    step(0,0,false,false,true);
    until(()=>w.groundY===r.basin.frontY && !w.y,idle);
    until(()=>w.x<.4,()=>jog(0,-1));
    stop();
    until(()=>w.z<r.dock.front+.6,jog);
    step(1,0,true);
    until(()=>c.checkpoints[c.checkpoint].id==='ferry',jog);
    board();
    const local=w.z-r.ferry.front;
    until(()=>r.docked===-1,()=>{
      idle();
      assert.ok(r.riding && Math.abs(w.z-r.ferry.front-local)<1e-6);
      assert.equal(w.groundY,r.ferry.frontY);
    },300);
    until(()=>w.z<r.fork.front-2.6,jog);
    stop();
    if(detour) {
      until(()=>w.x<-5.5,()=>jog(0,-1));
      stop();
      until(()=>w.z<r.court.front-1.55,step,440);
      stop();
      until(()=>w.x>-.36,()=>jog(0,1));
      stop();
      assert.equal(r.branch,1);
      assert.ok(r.age.every(t=>t===0));
    } else {
      jump(r.slabs[1]);
      until(()=>c.checkpoints[c.checkpoint].id==='tower');
      assert.equal(r.branch,2);
      assert.ok(r.drop[0]>0);
    }
  }
  return {c,w,step,until,jump,sections,stops,leaps,cross,jog,stop,idle,board};
}

test('the gate, ledge and galleries stop sprints and running jumps along either edge',()=>{
  for(const name of ['slot','cliff','tunnel','low']) {
    // The inside line beside the shelf used to allow a catch on the far lip.
    const lanes=name==='cliff' ? [-2.14,.84,2.14] : [-2.14,2.14];
    for(const x of lanes) for(const jumpAt of [-1,12,24,36]) {
      const {c,w,step}=setup();
      const s=c.path[name];
      w.x=x;
      w.z=s.front+3.1;
      for(let i=0;i<135;i++)step(1,0,i===jumpAt);
      assert.ok(Math.abs(w.z-s.front-RADIUS)<.001,s.id+' at x='+x+' jump='+jumpAt);
      assert.equal(w.groundY,c.path.y);
      assert.equal(w.passage,0);
      assert.equal(c.fell,false);
    }
  }
});

test('jumping at either gallery cannot catch the roof and still allows entry after landing',()=>{
  for(const name of ['tunnel','low']) for(const jumpAt of [9,18,27]) {
    const {c,w,step}=setup('tunnel');
    const s=c.path[name];
    w.z=s.front+3.1;
    let airborne=false;
    for(let i=0;i<160 && w.z>s.front-.6;i++) {
      step(1,0,i===jumpAt,i>=jumpAt);
      airborne ||= w.y>0;
      assert.equal(w.vaultTime,VAULT_END,s.id+' roof grab');
      assert.equal(w.groundY,c.path.y);
    }
    assert.ok(airborne && w.z<=s.front-.6);
    assert.equal(w.passage,s.type);
  }
});

function summit(run,teal){
  const {c,w,step,until,jump,sections,stops,leaps,cross}=run;
  jump(c.runway);
  assert.deepEqual([...sections],[1,2,3,4,5]);
  until(()=>onUpswing(w));
  for(let i=0;i<(teal?15:5);i++)step();
  assert.ok(onUpswing(w));
  step(1,0,true);
  assert.ok(w.barFlight && w.vz<0);
  jump(c.bridge);
  cross(teal);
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
  until(()=>c.summit,up,650);
  assert.deepEqual([...stops],c.checkpoints.slice(0,-c.aqueduct.stages.length-c.bell.stages.length-c.tide.stages.length).map(s=>s.id));
  assert.equal(c.route,teal?2:1);
  if(!teal) assert.equal(leaps.size,2);
  assert.equal(w.groundY,c.aqueduct.entry.frontY);
  assert.equal(c.finished,false);
}

for(const teal of [false,true]) test('Cliffside Ruins links all five passages, both gaps and the '+(teal?'outside corner':'gold leaps'),()=>{
  const run=setup();
  summit(run,teal);
  const {c,until,jog}=run;
  until(()=>c.checkpoints[c.checkpoint].id==='aqueduct',jog,170);
});

test('a saved Sun gate run replays through every checkpoint to the Tideworks balcony on the same tick',()=>{
  const tape=inputTape(),run=setup('gate',tape);
  const {c,w,step,until,jump,stops,jog,idle}=run;
  const spawn={...w},q=c.aqueduct,b=c.bell;
  const wait=n=>{for(let i=0;i<n;i++)idle();};
  const leap=()=>step(1,0,true,true,false,false,'jog');
  function crossGap(deck){
    until(()=>w.z<deck.back+STRIPE,jog,550);
    leap();
    until(()=>w.vaultTime<VAULT_END || !w.y && w.jumpTime>=.8,jog);
    if(w.vaultTime<VAULT_END)until(()=>w.action===HANG,idle);
    wait(23);
  }
  function pull(){
    if(w.action!==HANG)return;
    step(0,0,true);
    until(()=>!w.action && w.vaultTime===VAULT_END,idle);
    wait(18);
  }
  summit(run,false);
  crossGap(q.entry);pull();
  until(()=>q.platforms[FIRST].front>q.entry.back-1.02,idle,380);
  wait(32);
  crossGap(q.platforms[FIRST]);pull();
  crossGap(q.platforms[SECOND]);pull();
  const lift=q.platforms[LIFT];
  until(()=>lift.frontY>q.gallery.frontY-.25,idle,840);
  until(()=>lift.frontY<q.launch.frontY+.87,idle,730);
  crossGap(q.launch);
  until(()=>lift.frontY>=q.gallery.frontY-.3,idle,400);
  pull();
  crossGap(lift);pull();
  // The gold route exits left of the centre of the first breaking ledge.
  until(()=>w.x>-.37,()=>jog(0,1));
  wait(23);
  crossGap(q.gallery);
  for(let i=0;i<2;i++){
    wait(20);
    step(0,1,true);
    until(()=>w.action===HANG,idle);
  }
  pull();
  until(()=>w.action===WALL,jog);
  until(()=>w.z<q.runway.back-4.5,jog);
  leap();
  until(()=>w.vaultTime<VAULT_END,jog);
  until(()=>w.action===HANG,idle);
  wait(20);
  pull();
  crossGap(q.platforms[CATCH]);pull();
  until(()=>c.aqueductComplete,jog);
  until(()=>rollReady(w) && w.z<b.approach.back,step,500);
  step(1,0,true);
  until(()=>!w.y);
  assert.equal(w.impact,SHOULDER);
  jump(b.court,TAKEOFF);
  for(const bar of b.bars){
    until(()=>w.action===SWING && w.poleZ===bar.z && w.swingAngle>.32);
    step(1,0,true);
  }
  for(let i=0;i<3;i++){
    until(()=>w.action===WALL && w.actionTime>.31);
    step(1,0,true);
  }
  jump(b.top,TAKEOFF);
  until(()=>w.zipSpeed>0 && w.poleZ<b.cable.releaseZ,step,340);
  step(1,0,true);
  until(()=>c.bellComplete);
  assert.ok(!c.finished);
  const t=c.tide;
  until(()=>w.z<t.entry.back+.82,jog,560);wait(20);
  step(0,0,false,false,false,true);
  until(()=>w.action===HANG,idle);
  step(0,0,false,false,true);
  until(()=>w.action===HANG && w.face===t.entryFace+1,idle);
  wait(16);step(0,0,false,false,true);
  until(()=>!w.y,idle);wait(31);
  for(const [p,kind] of [[t.foot,HOIST],[t.fork,BEAM]]){
    jump(p,TIDE_STRIPE);
    until(()=>w.tideGrip===kind);
    until(()=>tideReady(t,w),step,460);
    step(1,0,true);
    until(()=>!w.y);
  }
  for(const p of [t.quay,...t.planks])jump(p,TIDE_STRIPE);
  until(()=>!w.y && w.z<t.dock.front-1);
  wait(49);
  until(()=>tideReady(t,w),idle);
  jump(t.dock,TIDE_STRIPE);
  until(()=>w.tideGrip===WHEEL);
  until(()=>tideReady(t,w));
  step(1,0,true);
  until(()=>c.finished);
  assert.deepEqual([...stops],c.checkpoints.map(s=>s.id));
  const ghost=createRuinsGhost('gate',spawn),best=inputTape();
  assert.equal(loadTape(best,saveTape(tape)),tape.ticks);
  for(let n=0;n<best.ticks;n++){
    assert.equal(ghost.course.finished,false);
    ghost.step(best,n);
  }
  assert.ok(ghost.course.finished);
  assert.deepEqual(ghost.state,w);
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

test('a straight sprint stalls on the bend, which supports pauses and reversing through either entrance',()=>{
  for(const reverse of [false,true]){
    const {w,c,step,until,stop}=setup(reverse?'transfer':'bend');
    const bend=c.crossing.bend, dir=reverse?-1:1;
    until(()=>w.passage,()=>step(dir));
    for(let tick=0;tick<360;tick++)step(dir);
    stop();
    const u=w.passageTravel;
    assert.ok(w.passage && u>3 && u<bend.length-3);
    stop();
    assert.equal(w.passageTravel,u);
    for(let i=0;i<38;i++)step(0,-dir);
    until(()=>!w.passage,()=>step(-dir),420);
    assert.ok(reverse ? w.z<bend.back : w.z>bend.front);
    assert.equal(w.groundY,bend.y);
    assert.equal(c.checkpoint,c.first);
  }
});

test('the projecting ceiling blocks running drops and diagonal jumps from the balcony',()=>{
  for(const x of [2.52,3.8,4.5])for(const jumpAt of [-1,10,15,30])for(const turn of [20,40,44,64]){
    const {w,c,step}=setup('transfer');
    w.x=x;
    for(let tick=0;tick<150 && !c.fell;tick++)
      step(1,tick>=turn ? -1 : 0,tick===jumpAt,jumpAt>=0 && tick>=jumpAt);
    assert.equal(c.checkpoint,c.first,'skipped the gold lip');
  }
});

test('the gold plate supports a stride onto either dock before the swing stops',()=>{
  for(const up of [1,-1])for(const pace of ['walk','jog','run']){
    const {w,c,step,idle,until}=setup('ferry');
    const r=c.crossing, p=r.ferry;
    w.z=p.front-r.halfDeck;
    if(up<0)until(()=>r.docked===-1,idle,300);
    const gap=()=>up>0?p.back-r.fork.front:r.dock.back-p.front;
    until(()=>gap()<.49,idle,300);
    assert.equal(r.open,-up);
    assert.equal(r.docked,0);
    w.z=up>0?p.back+.015:p.front-.015;
    const end=up>0?r.fork.front-.4:r.dock.back+.4;
    let crossed=false;
    until(()=>up*(w.z-end)<0,()=>{
      step(up,0,false,false,false,false,pace);
      assert.equal(w.y,0,pace+' lost its footing');
      assert.equal(w.vaultTime,VAULT_END);
      assert.ok(w.groundY>=p.frontY-.025);
      if(!r.riding && gap()>.1 && !r.docked)crossed=true;
    });
    assert.ok(crossed);
    assert.equal(w.groundY,r.dock.frontY);
  }
});

test('the plate stays extended under a passenger finishing a late step',()=>{
  for(const up of [-1,1]){
    const {w,c,step,idle,until}=setup('ferry');
    const r=c.crossing,p=r.ferry;
    w.z=p.front-r.halfDeck;
    if(up>0)until(()=>r.docked===-1,idle,300);
    const gap=()=>up>0?p.back-r.fork.front:r.dock.back-p.front;
    until(()=>gap()>.32,idle);
    w.z=up>0?p.back+.01:p.front-.01;
    const walk=()=>step(up,0,false,false,false,false,'walk');
    until(()=>!r.riding,walk);
    const span=gap();
    assert.ok(span>.4 && span<.5,JSON.stringify({span,up,z:w.z,y:w.y}));
    for(let i=0;i<30;i++)idle();
    assert.equal(gap(),span);
    until(()=>gap()>.55,()=>{walk();assert.equal(w.y,0);});
    assert.equal(w.groundY,r.dock.frontY);
  }
});

test('a narrow moving seam supports a jog, a wide gap still drops the runner',()=>{
  for(const ticks of [192,130]){
    const {w,c,idle,jog,until}=setup('ferry');
    const r=c.crossing;
    w.z=r.ferry.front-r.halfDeck;
    for(let i=0;i<ticks;i++)idle();
    until(()=>!r.riding,jog);
    if(ticks===130){
      assert.equal(r.open,0);
      until(()=>c.fell,jog);
      assert.equal(c.checkpoint,c.first);
    }else{
      const gap=r.ferry.back-r.fork.front;
      assert.ok(gap>.1 && gap<.2);
      until(()=>c.checkpoint>c.first,()=>{jog();assert.equal(w.y,0);});
      assert.equal(c.checkpoints[c.checkpoint].id,'fork');
    }
  }
});

test('a short jump catches a moving rim, leaves room at the dock and pulls up on Space',()=>{
  const {w,c,idle,jog,step,until}=setup('ferry');
  const r=c.crossing,p=r.ferry;
  for(let i=0;i<324;i++)idle();
  until(()=>w.z<r.dock.back+1.4,jog);
  step(1,0,true,true,false,false,'jog');
  until(()=>w.vaultTime<VAULT_END,jog);
  const start=p.front;
  function checkGrip() {
    assert.equal(w.face,r.face);
    assert.ok(Math.abs(w.vaultHandZ-p.front+CLIMB_GRIP_INSET)<1e-7);
    assert.ok(Math.abs(w.vaultTop-p.frontY)<1e-7);
    assert.ok(r.dock.back-p.front>=.95);
    assert.ok(!r.riding);
    assert.equal(c.checkpoint,c.first);
  }
  until(()=>w.action===HANG,()=>{idle();checkGrip();});
  for(let i=0;i<120;i++){
    step(0,i<20?1:i<40?-1:0);
    if(i===19)assert.ok(w.x>.3);
    checkGrip();
  }
  assert.ok(p.front>start+.5 && Math.abs(w.x)<.05);
  step(0,0,true);
  until(()=>r.riding,idle);
  assert.ok(w.z<p.front-.9);
  until(()=>r.docked===1,idle);
});

test('lowering and hanging follow all four moving edges and release cleanly',()=>{
  for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const {w,c,idle,step,until}=setup('ferry');
    const r=c.crossing,p=r.ferry;
    const contacts=[...c.surfaces],sample=crossingSample(r,c.surfaces,contacts);
    const prev={...w},display={...w};
    w.z=p.front-r.halfDeck;
    until(()=>r.dock.back-p.front>2,idle);
    w.x=x*(p.w/2-.42);
    w.z+=z*(r.halfDeck-.42);
    step(0,0,false,false,false,true);
    assert.equal(w.action,LOWER);
    const hand=w.vaultHandZ-p.front;
    function attached() {
      Object.assign(prev,w);
      idle();
      interpolateWalker(prev,w,.35,display);
      const deck=sample(.35);
      assert.equal(contacts[r.face],deck);
      assert.notEqual(deck,p);
      if(r.riding)return; // The climb ended and both hands have released.
      assert.ok(Math.abs(display.vaultHandZ-deck.front-hand)<1e-7);
      assert.ok(Math.abs(display.vaultTop-deck.frontY)<1e-7);
      if(z===-1 && (w.action || w.z<p.back+.31))assert.ok(p.back-r.fork.front>.95);
    }
    until(()=>w.action===HANG,attached);
    assert.equal(w.face,r.face);
    assert.ok(w.nx===-x && w.nz===-z);
    if(z!==-1)until(()=>r.docked===0,attached);
    for(let i=0;i<30;i++)attached();
    if(x===-1){
      step(0,0,false,false,true);
      assert.ok(!w.action && !r.riding);
      until(()=>c.fell,idle);
      assert.equal(c.checkpoint,c.first);
    }else{
      step(0,0,true);
      until(()=>r.riding,attached);
      assert.equal(w.groundY,p.frontY);
    }
  }
});

test('a jumping rider inherits deck speed once and a missed crossing restores the dock',()=>{
  const {w,c,step,until,board,idle}=setup('ferry');
  const r=c.crossing;
  board();
  until(()=>r.ferry.front<r.dock.back-1,idle);
  const roof=r.ferry.frontY;
  assert.equal(groundAt(w.x,w.z,c.surfaces,false,0,roof-.3),0);
  assert.equal(groundAt(w.x,w.z,c.surfaces,false,0,roof),roof);
  step(0,1,true);
  let vz;
  until(()=>w.y>0,()=>{
    vz=((r.ferry.front+r.ferry.back)/2-r.prevZ)/STEP;
    step(0,1);
  },22);
  assert.ok(!r.riding && vz<-1);
  assert.ok(Math.abs(w.airZ*w.airSpeed-vz)<.001);
  const z=w.z,coast=w.vz;
  for(let i=0;i<10;i++)idle();
  assert.ok(Math.abs(w.z-z-10*STEP*coast)<.001);
  until(()=>c.fell,()=>step(0,1));
  assert.equal(resetRuins(c,c.checkpoint).id,'ferry');
  assert.equal(r.docked,1);
  assert.ok(Math.abs(r.ferry.front-r.dock.back)<.001);
});

test('a loaded slab collapses under a stationary runner and resets in place at the fork',()=>{
  const {c,w,until,jog,stop,idle}=setup('fork');
  const {age,drop,slabs}=c.crossing;
  until(()=>w.z<slabs[0].front-1.1,jog);
  stop();
  assert.ok(age[0]>0 && !drop[0]);
  until(()=>c.fell,idle);
  assert.ok(drop[0]>2 && !age[1]);
  assert.equal(resetRuins(c,c.checkpoint).id,'fork');
  assert.equal(c.crossing.age,age);
  assert.equal(c.crossing.drop,drop);
  assert.equal(age[0]+drop[0],0);
  assert.equal(groundAt(w.x,w.z,c.surfaces),c.crossing.fork.frontY);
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
