import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, stepWalker, interpolateWalker, STEP } from '../src/walking/controller.js';
import { groundAt } from '../src/walking/ground.js';
import { passageCourse, PASSAGE } from '../src/walking/passages.js';

const course=passageCourse({x:7,z:15});
function spawn(c,z=c.z+4.5,profile='explorer') {
  return Object.assign(createWalker(Math.PI,{profile}),{x:c.x,z,groundY:c.y,forwardMantle:1});
}
function step(w,c,iz=-1,ix=0,pace='jog',jump=false) {
  stepWalker(w,ix,iz,STEP,pace,jump,Math.PI,jump,c.parts,c.surfaces,jump,false,jump,'adventure');
}

for (const pace of ['walk','jog','run']) test('passages connect all five moves at a '+pace,()=>{
  const c=course, w=spawn(c), visited=new Set();
  for(let i=0;i<3900 && w.z>c.finish;i++){
    step(w,c,-1,0,pace);
    assert.equal(w.groundY,groundAt(w.x,w.z,c.surfaces));
    if(w.passageMix!==1)continue;
    assert.equal(w.action,PASSAGE);
    const s=c.stages[w.passage-1];
    if(w.z>s.front || w.z<s.back)continue;
    visited.add(s.id);
    if(s===c.tunnel || s===c.low) assert.equal(w.crouch,1);
    if(s===c.slide) assert.equal(w.slide,1);
  }
  assert.deepEqual([...visited],['squeeze','ledge','crawl','duck','slide']);
  assert.ok(w.z<=c.finish);
  assert.equal(w.action+w.passage+w.passageMix+w.crouch+w.slide,0);
});

test('the squeeze, ledge and crawl keep a brisk default pace and stop within a handspan',()=>{
  for(const s of [course.slot,course.cliff,course.tunnel]){
    const w=spawn(course,s.front+s.lead+.8);
    for(let i=0;i<150 && w.z>s.front;i++)step(w,course);
    assert.equal(w.passage,s.type);
    assert.ok(-w.vz>=1.2,s.id+' too slow at entry');
    const jog=-w.vz;
    for(let i=0;i<24;i++)step(w,course,-1,0,'run');
    assert.ok(-w.vz>jog);
    const stop=w.z;
    for(let i=0;i<12;i++)step(w,course,0);
    assert.equal(w.speed,0);
    assert.ok(stop-w.z<.12,s.id+' coasted too far');
    assert.equal(w.passageMix,1);
  }
});

test('only Explorer can enter a marked squeeze, and it needs a clear approach',()=>{
  const c=course;
  for (const profile of ['shooter','adventure']) {
    const w=spawn(c,c.z+1.1,profile);
    for(let i=0;i<75;i++)step(w,c);
    assert.equal(w.passage,0);
    assert.ok(w.z>c.slot.front);
  }
  const w=spawn(c,c.z+1.1);
  w.x+=c.slot.span+.1;
  step(w,c);
  assert.equal(w.passage,0);
});

test('stop, reverse and leave from either end of each level passage',()=>{
  const c=course;
  for(const s of c.stages.slice(0,4))for(const dir of [1,-1]){
    const edge=dir>0?s.front:s.back;
    const w=spawn(c,edge+dir*(s.lead-.01));
    w.yaw=dir>0 ? Math.PI : 0;
    for(let i=0;i<360 && (w.z-edge)*dir>-.7;i++)step(w,c,-dir);
    assert.equal(w.passageDir,dir,s.id);
    for(let i=0;i<12;i++)step(w,c,0);
    const at=w.z;
    for(let i=0;i<30;i++)step(w,c,0,0,'run',true);
    assert.equal(w.z,at);
    assert.equal(w.y,0);
    assert.equal(w.passageMix,1,s.id);
    for(let i=0;i<360 && w.action;i++)step(w,c,dir);
    assert.ok((w.z-edge)*dir>=s.lead,s.id);
    assert.equal(w.action+w.passage+w.crouch,0);
  }
});

test('the crawl checks real headroom and resumes once the opening clears',()=>{
  const c=passageCourse(), s=c.tunnel, w=spawn(c,s.front+2.3);
  s.other.y=c.y+.79;
  for(let i=0;i<120;i++)step(w,c);
  assert.equal(w.speed,0);
  assert.ok(w.z>=s.front+1);
  s.other.y=c.y+.96;
  for(let i=0;i<180;i++)step(w,c);
  assert.ok(w.z<s.front && w.z>s.back);
  assert.equal(w.passageMix,1);
});

test('passage posture interpolates continuously and attachment changes discretely',()=>{
  const c=course, w=spawn(c,c.slot.front+c.slot.lead-.01), old={...w}, display=createWalker();
  step(w,c);
  interpolateWalker(old,w,.5,display);
  assert.equal(display.passage,1);
  assert.equal(display.passageDir,1);
  assert.ok(display.passageMix>0 && display.passageMix<w.passageMix);
});

test('gravity carries a slide, braking limits speed and steering stays on the deck',()=>{
  const c=course, w=spawn(c,c.slide.front+2);
  for(let i=0;i<120 && w.z>c.slide.front-.3;i++)step(w,c);
  const entered=w.speed;
  for(let i=0;i<34;i++)step(w,c,0,1);
  assert.ok(-w.vz>entered);
  const free=-w.vz;
  for(let i=0;i<35;i++)step(w,c,1,1);
  assert.ok(-w.vz<free);
  assert.ok(w.x>c.x+1 && w.x<c.x+c.slide.floor.w/2);
  for(let i=0;i<400 && w.action;i++)step(w,c,1);
  assert.ok(w.z<c.slide.back);
  assert.equal(w.groundY+w.action+w.slide+w.crouch,0);
});

test('passages settle without changing the support phase and load the turn gradually',()=>{
  const c=course,w=spawn(c,c.slot.front+2);
  for(let i=0;i<220 && w.z>c.slot.front-1;i++)step(w,c);
  assert.equal(w.passageMotion,1);
  for(let i=0;i<6;i++)step(w,c,0);
  const z=w.z;
  assert.ok(w.passageMotion>0 && w.passageMotion<1);
  for(let i=0;i<18;i++)step(w,c,0);
  assert.equal(w.z,z);
  assert.equal(w.passageMotion,0);
  const rider=spawn(c,c.slide.front+2);
  for(let i=0;i<120 && rider.z>c.slide.front-.25;i++)step(rider,c);
  step(rider,c,1,1);
  assert.ok(rider.passageTurn>0 && rider.passageTurn<.2);
  assert.ok(rider.passageBrake>0 && rider.passageBrake<.2);
  for(let i=0;i<19;i++)step(rider,c,1,1);
  assert.ok(rider.passageTurn>.8 && rider.passageBrake>.8);
  step(rider,c,-1,-1);
  assert.ok(rider.passageTurn>.5);
  for(let i=0;i<300 && rider.action;i++)step(rider,c);
  assert.equal(rider.passageMotion+rider.passageTurn+rider.passageBrake,0);
});
