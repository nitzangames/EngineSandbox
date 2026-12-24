import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalker, RUN_SPEED, STEP, stepWalker } from '../src/walking/controller.js';
import { courseParts } from '../src/walking/course.js';
import { createCarry, createEquipment, equipmentInput, stepEquipment } from '../src/walking/equipment.js';
import { studioGround, tallPlatform } from '../src/walking/ground.js';
import { movementTrace, readMovement } from '../src/walking/movementTrace.js';
import { SOFT } from '../src/walking/traversal.js';

test('ten seconds wrap chronologically and restore the recorded walker and weapon without sharing live state',()=>{
  const tape=movementTrace(), w=createWalker(0, {autoHurdle:true}), gun=createCarry();
  const old={...w};
  for(let tick=0;tick<1327;tick++){
    w.x=tick;
    gun.sight=tick%2===0;
    tape.input.jumpTap=Number(tick===760);
    tape.input.jumpHeld=Number(tick>=760 && tick<=770);
    tape.sample(old,w,gun);
    if(tick%3===0)tape.pose(.82,1.54,1,2,3,4);
  }
  const take=JSON.parse(JSON.stringify(tape.snapshot('test','platforms','manual')));
  const c=take.columns;
  assert.equal(take.count,600);
  assert.equal(c.x[0],727);
  assert.equal(c.jumpTap.indexOf(1),33);
  assert.equal(c.jumpHeld.lastIndexOf(1),43);
  assert.equal(c.rendered[0],0);
  assert.equal(c.hipHeight[0],0);
  assert.equal(c.gunY[599],3);
  const copy=createWalker(), weapon=createCarry();
  readMovement(take,599,copy,weapon);
  assert.deepEqual(copy,w);
  assert.deepEqual(weapon,gun);
  delete c.adventureMoves;
  delete c.climbFace;
  delete c.autoHurdle;
  readMovement(take,599,copy);
  assert.equal(copy.adventureMoves,1);
  assert.equal(copy.climbFace,-1);
  assert.equal(copy.autoHurdle,0);
  w.x=9000;
  tape.sample(old,w,gun);
  assert.equal(c.x[0],727);
});

test('the automatic recording includes the press, impact, weapon recovery and 75 subsequent ticks',()=>{
  for(const inset of [.42,2.3]){
    const tape=movementTrace();
    const w=Object.assign(createWalker(0),{x:tallPlatform.x,z:tallPlatform.front-inset,groundY:tallPlatform.frontY,
      speed:RUN_SPEED,vz:RUN_SPEED,combatMoves:1,forwardMantle:1,cameraSprint:1,run:1,weight:1});
    const previous={...w}, kit=createEquipment(false,true), input=equipmentInput();
    let count=0;
    for(let i=0;i<175;i++){
      Object.assign(previous,w);
      tape.input.forward=tape.input.shift=1;
      tape.input.jumpTap=Number(i===0);
      stepWalker(w,0,1,STEP,'run',!i,0,false,courseParts,studioGround,false,false,false,'sprint');
      stepEquipment(kit,w,input,STEP,courseParts,studioGround);
      if(!tape.sample(previous,w,kit.carry))continue;
      const {columns:c,ticks}=tape.snapshot('test','platforms','landing');
      count++;
      const land=c.impact.indexOf(SOFT);
      assert.ok(land>0 && c.jumpTap[0] && !c.jumpHeld[0]);
      assert.equal(ticks-1-land,75);
      assert.ok(c.crouch.every(v=>!v) && c.run.every(v=>v===1));
      assert.ok(c.gun_draw.slice(land,land+11).every(v=>v===0));
      assert.equal(c.gun_draw[land+30],1);
    }
    assert.equal(count,1);
  }
});

test('a shot can still interrupt balancing immediately after a running landing',()=>{
  const w=Object.assign(createWalker(Math.PI),{run:1,impact:SOFT,impactTime:STEP});
  const k=createEquipment(false,true), input=equipmentInput();
  k.carry.draw=0;input.fire=true;
  for(let i=0;i<25;i++){
    stepEquipment(k,w,input,STEP,courseParts,studioGround);
    input.fire=false;
    w.impactTime+=STEP;
  }
  assert.equal(k.shots,1);
});
