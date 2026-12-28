import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, stepWalker, STEP, interpolateWalker } from '../src/walking/controller.js';
import { SWING, WALL, SHOULDER, STUMBLE, HANG } from '../src/walking/traversal.js';
import { VAULT_END, SPRINT_HURDLE } from '../src/walking/vault.js';
import { cliffsideRuins, resetRuins, stepRuins } from '../src/walking/ruins.js';
import { TAKEOFF, rollReady, bellHint } from '../src/walking/bellTower.js';
import { inputTape, recordInput, saveTape, loadTape, createRuinsGhost } from '../src/walking/ruinsTrial.js';

function route(id) {
  const c=cliffsideRuins(id,'bell'),s=c.checkpoints[c.first],b=c.bell;
  const w=Object.assign(createWalker(Math.PI,{profile:'explorer',autoHurdle:true}),
    {x:s.x,z:s.z,groundY:s.y,forwardMantle:1,cameraSprint:1});
  const spawn={...w},previous={...w},tape=inputTape();
  const stops=new Set(),walls=[],bars=[],vaults=[];
  function tick(jump=false,up=1,low=false,pace='run',held=jump) {
    Object.assign(previous,w);
    recordInput(tape,0,-up,Math.PI,pace,jump,low,false,false,held,'adventure');
    stepWalker(w,0,-up,STEP,pace,jump,Math.PI,low,c.parts,c.surfaces,false,false,held,'adventure');
    stepRuins(c,w,STEP);
    if(w.action===WALL && previous.action!==WALL)walls.push([w.nx,w.attachY]);
    if(w.action===SWING && previous.action!==SWING)bars.push(w.poleZ);
    if(w.vaultStyle===SPRINT_HURDLE && previous.vaultStyle!==SPRINT_HURDLE)vaults.push(w.vaultEntrySpeed);
    stops.add(c.checkpoints[c.checkpoint].id);
  }
  function until(done,advance=tick,n=260){
    for(let i=0;i<n && !done() && !c.fell;i++)advance();
    assert.ok(done(),JSON.stringify({id,x:w.x,z:w.z,height:w.y+w.groundY,action:w.action,tick:tape.ticks}));
  }
  function jumpAt(deck){
    until(()=>w.z<deck.back+TAKEOFF);
    assert.equal(w.y,0);
    tick(true);
  }
  return {c,b,w,previous,tape,spawn,stops,walls,bars,vaults,tick,until,jumpAt};
}

test('a continuous sprint links two vaults, the roll, three swings, three kicks and the zip line',()=>{
  const {c,b,w,previous,spawn,tape,stops,walls,bars,vaults,tick,until,jumpAt}=route('bell');
  until(()=>rollReady(w) && w.z<b.approach.back);
  assert.equal(vaults.length,2);
  assert.ok(vaults.every(speed=>speed>5.5));
  tick(true);
  until(()=>!w.y);
  assert.equal(w.impact,SHOULDER);
  until(()=>!w.impact);
  assert.ok(w.speed>4.4);
  jumpAt(b.court);
  for(const bar of b.bars){
    until(()=>w.action===SWING && w.swingAngle>.32);
    assert.equal(w.poleZ,bar.z);
    tick(true);
    assert.equal(w.action,0);
    assert.ok(w.vz< -4);
  }
  for(let i=0;i<3;i++){
    until(()=>w.action===WALL && w.actionTime>.31);
    tick(true);
    assert.ok(w.verticalVelocity>5);
  }
  until(()=>stops.has('zip'));
  assert.deepEqual(walls.map(([side])=>side),[1,-1,1,-1]);
  assert.ok(walls.at(-1)[1]-walls[0][1]>5);
  assert.equal(w.groundY,b.top.frontY);
  jumpAt(b.top);
  until(()=>w.zipSpeed>0);
  const entrySpeed=w.zipSpeed,display={...w},line=b.cable;
  until(()=>w.poleZ<line.releaseZ,()=>{
    tick();
    interpolateWalker(previous,w,.4,display);
    assert.ok(Math.abs(display.poleZ-(line.prevZ*.6+line.z*.4))<1e-7);
    assert.ok(Math.abs(display.poleY-(line.prevY*.6+line.y*.4+line.h/2))<1e-7);
  });
  assert.ok(w.zipSpeed>entrySpeed+2);
  tick(true);
  assert.ok(!w.action && w.vz< -6 && w.verticalVelocity>2);
  until(()=>c.finished);
  assert.equal(w.groundY,b.finish.frontY);
  assert.deepEqual([...stops],b.stages.map(s=>s.id));
  assert.deepEqual(bars,[...b.bars.map(p=>p.z),line.startZ]);
  const best=inputTape();
  assert.equal(loadTape(best,saveTape(tape)),tape.ticks);
  const ghost=createRuinsGhost('bell',spawn,'bell');
  for(let i=0;i<best.ticks;i++)ghost.step(best,i);
  assert.equal(ghost.course.finished,true);
  assert.deepEqual(ghost.state,w);
  assert.notEqual(ghost.course.bell.cable,line);
  ghost.reset();
  assert.equal(ghost.course.bell.cable.z,line.startZ);
  assert.equal(ghost.course.finished,false);
  assert.equal(c.finished,true);
});

test('the roll needs a fresh tap near the landing and clear space to run out',()=>{
  for(const input of ['none','early','held','late','blocked']){
    const {w,c,b,tick,until}=route('roll');
    if(input==='blocked')c.parts.push({kind:'wall',x:b.court.x,z:b.court.front-6,
      y:b.court.frontY,w:3,h:2,d:.4});
    until(()=>w.verticalVelocity< -2);
    if(input==='early')tick(true);
    if(input==='late'||input==='blocked'){
      until(()=>w.y<.8);
      tick(true);
    }
    until(()=>!w.y,()=>tick(false,1,false,'run',input==='held'));
    assert.equal(w.impact,input==='late'?SHOULDER:STUMBLE,input);
    if(input==='late')assert.ok(w.speed>5);
    else assert.ok(w.speed<3.5);
  }
});

test('a missed bar resets the chain, and staying on one wall cannot reach the balcony',()=>{
  for(const id of ['bars','shaft']){
    const {c,w,until}=route(id);
    until(()=>c.fell);
    assert.ok(!w.action && !c.finished);
    assert.equal(resetRuins(c,c.checkpoint).id,id);
  }
});

test('a late third kick or extra forward tap leaves the runner on the balcony facing the line',()=>{
  for(const pace of ['run','jog'])for(const [delays,extra] of [
    [[.64,.64,.64]], [[.28,.64,.52]], [[.31,.31,.31],'on wall'], [[.31,.31,.31],'buffered']
  ]){
    const {b,w,tick,until,stops}=route('shaft');
    const forward=(press=false)=>tick(press,1,false,pace);
    for(let i=0;i<delays.length;i++){
      until(()=>w.action===WALL && w.actionTime>=delays[i],forward);
      assert.ok(bellHint(b,w,false).includes('Kick '+(i+1)+'/3'));
      forward(true);
    }
    assert.ok(bellHint(b,w,false).includes('Hold W'));
    assert.ok(bellHint(b,w,true).includes('Hold Up'));
    if(extra){
      if(extra==='buffered')for(let i=0;i<25;i++)forward();
      else until(()=>w.action===WALL && w.actionTime>.3,forward);
      forward(true);
    }
    until(()=>stops.has('zip'),forward);
    assert.equal(w.groundY,b.top.frontY);
    assert.ok(Math.abs(w.x-b.cable.x)<.5);
    assert.ok(w.vz<0);
  }
});

test('an early launch can catch the bell platform, hang and pull up within reach',()=>{
  for(const early of [5.7,7]){
    const {c,b,w,tick,until,jumpAt}=route('zip');
    jumpAt(b.top);
    until(()=>w.zipSpeed>0 && w.poleZ<b.cable.endZ+early);
    tick(true);
    until(()=>w.vaultTime<VAULT_END || c.fell,()=>{
      const line=b.cable;
      if(Math.abs(line.z-w.z)<.6)assert.ok(line.y>w.groundY+w.y+1.8,'retract above the jumper');
      tick(false,1,false,'jog');
    });
    if(early===7){
      assert.ok(c.fell && !c.finished);
      continue;
    }
    assert.ok(w.vaultGapCatch);
    until(()=>w.action===HANG,()=>tick(false,0));
    for(let i=0;i<30;i++)tick(false,0);
    assert.equal(w.action,HANG);
    assert.ok(!c.finished);
    tick(true);
    until(()=>c.finished);
  }
});

test('a cable drop cannot reattach and the handle returns on retry',()=>{
  const {c,b,w,tick,until,jumpAt}=route('zip');
  const line=b.cable;
  jumpAt(b.top);
  until(()=>w.zipSpeed>0 && w.poleZ<line.startZ-3);
  tick(false,1,true);
  assert.ok(!w.zipSpeed && !w.action);
  until(()=>c.fell,()=>{tick();assert.notEqual(w.action,SWING);});
  assert.equal(resetRuins(c,c.checkpoint).id,'zip');
  assert.equal(line.z,line.startZ);
  assert.equal(line.z,line.prevZ);
  assert.equal(line.y,line.startY-line.h/2);
  assert.equal(line.y,line.prevY);
  assert.equal(line.speed,0);
});

test('a ghost times its own platform catch and cannot move the live deck',()=>{
  const {w,c,spawn,tape,tick,until}=route('aqueduct');
  assert.equal(recordInput(tape,0,0,Math.PI,'jog',false,false,false,false,false,'adventure'),false);
  const jog=()=>tick(false,1,false,'jog');
  until(()=>w.z<c.aqueduct.entry.back+.93,jog);
  tick(true,1,false,'jog');
  until(()=>w.vaultTime<VAULT_END,jog);
  until(()=>w.action===HANG,()=>tick(false,0));
  for(let i=0;i<62;i++)tick(false,0);
  const at=w.vaultHandZ;
  const rival=createRuinsGhost('aqueduct',spawn);
  const decoded=inputTape();
  loadTape(decoded,saveTape(tape));
  for(let i=0;i<decoded.ticks;i++)rival.step(decoded,i);
  assert.equal(rival.state.action,HANG);
  assert.equal(rival.state.vaultHandZ,at);
  assert.deepEqual(rival.course.aqueduct.z,c.aqueduct.z);
  rival.reset();
  assert.notDeepEqual(rival.course.aqueduct.z,c.aqueduct.z);
  assert.equal(w.vaultHandZ,at);
});
