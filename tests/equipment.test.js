import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalker, STEP,stepWalker } from '../src/walking/controller.js';
import { createEquipment, equipmentInput, PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER, UZI,
  weapons, createCarry, interpolateCarry, fullKit, labDeck, labParts, labSpawn, labX, fanCount, targets, needsHands,
  descentDraw, stepEquipment, resetEquipment } from '../src/walking/equipment.js';
import { HANG, LOWER, WALL, UP, SWING, LEDGE_JUMP, ROLL, SHOULDER } from '../src/walking/traversal.js';
import { VAULT_END } from '../src/walking/vault.js';
import { surfacePadding } from '../src/walking/ground.js';
import {GamepadInput,Pad} from '../src/gamepad.js';

function fixture(packed=false,parts=labParts) {
  const w=Object.assign(createWalker(Math.PI),{x:labX,z:labSpawn.z});
  const k=createEquipment(true,packed);
  const input=equipmentInput();
  const step=(signals={},n=1)=>{
    const action=Object.assign({},input,signals);
    for(let i=0;i<n;i++) stepEquipment(k,w,action,STEP,parts,[labDeck]);
  };
  return {w,k,step};
}
test('the rack grants every slot in range, accepts direct selection and preserves manual stow',()=>{
  const {w,k,step}=fixture();
  w.z-=4;
  step({take:true});step({slot:UZI});assert.ok(!k.inventory && !k.near);
  w.z=labSpawn.z;
  step({take:true});assert.equal(k.inventory,fullKit);assert.equal(k.selected,PISTOL);assert.equal(k.near,false);
  step({},20);
  for(const slot of [SHOTGUN,MACHINE_GUN,LAUNCHER,UZI,NaN,1.5,6,-1])step({slot});
  step({},30);
  assert.equal(k.carry.item,UZI);assert.equal(k.carry.draw,1);
  step({toggle:true});w.action=HANG;step({fire:true},25);
  w.action=0;step({},30);assert.ok(k.holstered && !k.carry.draw && !k.shots);
  step({toggle:true});step({},20);assert.equal(k.carry.draw,1);
  resetEquipment(k);assert.equal(k.inventory|k.cleared|k.selected,0);
  assert.equal(k.carry.draw+k.previous.draw,0);
  step({slot:SHOTGUN});assert.equal(k.inventory,fullKit);assert.equal(k.selected,SHOTGUN);
});
test('all five slots accept a tap through draw, only automatics repeat, release stops the next shot',()=>{
  const counts=[];
  for(const r of weapons) {
    const {w,k,step}=fixture();
    const before={...w};
    step({slot:r.id,fire:true});step({held:true},60);
    const n=k.shots;
    assert.ok(r.automatic ? n>1 : n===1,r.name);
    counts[r.id]=n;
    assert.equal(k.ammo[r.id],r.capacity-n);
    step({},30);assert.equal(k.shots,n);
    assert.ok(k.lit[0]);assert.deepEqual(w,before);
    assert.ok(k.x[1]!==targets[1].x && k.x[0]===targets[0].x);
  }
  assert.ok(counts[UZI]>counts[MACHINE_GUN]);
});
test('partial ammo stays with its slot, manual reload cancels on switch, empty slots refill',()=>{
  const {k,step}=fixture(true);
  step({fire:true});step({},20);
  const full=weapons[PISTOL-1].capacity;
  assert.equal(k.ammo[PISTOL],full-1);
  step({reload:true});assert.ok(k.reload>0);
  step({slot:UZI});assert.equal(k.reload,0);step({},60);
  assert.equal(k.ammo[PISTOL],full-1);
  step({slot:PISTOL});step({},30);
  step({reload:true});step({},60);assert.equal(k.ammo[PISTOL],full);
  step({slot:UZI});step({held:true},125);assert.ok(k.reload>0);assert.equal(k.ammo[UZI],0);
  step({},55);assert.equal(k.ammo[UZI],weapons[UZI-1].capacity);
});
test('the fan has multiple endpoints and scores a plate only once per shot',()=>{
  const {k,w,step}=fixture();
  w.z=-4.67;
  resetEquipment(k,true);
  step({slot:SHOTGUN});step({},24);step({fire:true});step({},45);
  assert.equal(k.burst,fanCount);assert.ok(new Set(k.endX).size>=5);
  assert.deepEqual([k.cleared,k.hits,k.score],[1,1,100]);
  step({fire:true});step({},20);
  assert.deepEqual([k.cleared,k.hits,k.score],[1,2,200]);
});
test('a traveling arcade rocket can land after a switch and score nearby plates',()=>{
  const {k,step}=fixture();
  step({slot:LAUNCHER,fire:true});step({},15);
  assert.ok(k.rocket>0 && !k.hits);
  step({slot:UZI});step({},26);
  assert.ok(!k.rocket && k.blast>0 && k.hits>=2);
  assert.equal(k.carry.item,UZI);
});
test('scenery blocks the shot at both the shoulder point and the body',()=>{
  for (const x of [labX+.75,labX+.24]) {
    const {k,step}=fixture(true,[...labParts,{kind:'post',x,y:0,z:0,w:.18,h:3,d:.2}]);
    step({fire:true});step({},30);
    assert.equal(k.shots,1);
    assert.equal(k.cleared,0);
    assert.ok(k.endZ[0]>-.2);
  }
});
test('switching shoulders preserves the aimed plate over the full camera arc and on reversal',()=>{
  const {k,w,step}=fixture(true);
  const frame=createCarry();
  let yaw=0;
  step({focus:true},20);
  for(const direction of [-1,1]){
    for(let j=0;j<25;j++){
      step({focus:true,swap:j===0,yaw});
      yaw+=k.pan;
      w.yaw=Math.PI+yaw;
      assert.equal(k.target,0);
      interpolateCarry(frame,k.previous,k.carry,.5);
      assert.ok(Math.abs(frame.side-(k.previous.side+k.carry.side)/2)<1e-7);
      if(j===10)assert.ok(Math.abs(frame.side)<.2 && frame.pitch>.025);
    }
    assert.equal(k.carry.side,direction);
    step({focus:true,fire:true,yaw});
    assert.equal(k.hits,direction===-1 ? 1 : 2);
  }
  assert.ok(Math.abs(yaw)<1e-10);
});

test('a left shoulder shot still checks scenery between the camera, actor and plate',()=>{
  for(const x of [labX-.75,labX-.24]){
    const {k,step}=fixture(true,[...labParts,{kind:'post',x,y:0,z:0,w:.18,h:3,d:.2}]);
    step({swap:true});step({},32);
    step({fire:true});step({},30);
    assert.equal(k.carry.side,-1);
    assert.equal(k.shots,1);
    assert.ok(k.endZ[0]>-.2);
  }
});

test('the reload gesture defers a shoulder swap, cancels on traversal and clears on reset',()=>{
  const {k,w,step}=fixture(true);
  step({fire:true});step({},20);
  step({reload:true});step({swap:true});step({},24);
  assert.ok(k.carry.cycle>.4 && k.carry.cycle<.6 && k.carry.loading===1);
  assert.equal(k.carry.side,1);
  w.action=HANG;
  step({},30);
  assert.equal(k.carry.side,-1);
  assert.equal(k.carry.loading+k.carry.cycle+k.reload,0);
  assert.equal(k.ammo[1],weapons[0].capacity-1);
  resetEquipment(k,true);
  assert.equal(k.carry.side,1);
  assert.deepEqual(k.carry,k.previous);
});

test('traversal borrows both hands and never replays a shot after the contact',()=>{
  for(const contact of [
    ...[HANG,LOWER,WALL,UP,SWING,LEDGE_JUMP].map(action=>({action})),
    {barReach:.4},{balance:1},{wallBlend:.6},{swingBlend:.7},
    {impact:ROLL},{impact:SHOULDER},{vaultTime:.28}
  ]){
    const {w,k,step}=fixture(true);
    const original={...w};
    // A ready hip shot fires immediately. Queue a shot during a draw so
    // the contact still has an outstanding request to cancel.
    step({slot:MACHINE_GUN,fire:true});assert.ok(k.request && !k.shots);
    Object.assign(w,contact);assert.ok(needsHands(w));
    step({focus:true,fire:true},16);
    assert.equal(k.carry.draw,0);assert.equal(k.carry.focus,0);
    step({slot:SHOTGUN});
    Object.assign(w,original);step({},25);
    assert.equal(k.selected,SHOTGUN);assert.equal(k.carry.item,SHOTGUN);
    assert.equal(k.carry.draw,1);assert.equal(k.shots,0);
  }
});
test('sprinting through the actual range frees both hands then returns the selected weapon on top',()=>{
  const {w,k}=fixture(true);
  const inputs=equipmentInput(),surfaces=[labDeck];
  let rail=false,climb=false,returning=false;
  for(let j=0;j<360;j++){
    const vault=!rail && w.z< -2.15;
    const mount=!climb && w.z< -8.12;
    rail ||= vault;climb ||= mount;
    const arrived=w.groundY===labDeck.frontY && w.vaultTime===VAULT_END;
    stepWalker(w,0,arrived?0:-1,STEP,'run',vault||mount,Math.PI,false,labParts,surfaces,false,false,climb,'adventure');
    stepEquipment(k,w,inputs,STEP,labParts,surfaces);
    if(w.vaultTime>.13 && w.vaultTime<VAULT_END) assert.equal(k.carry.draw,0);
    if(rail && w.z< -5.8 && !climb && k.carry.draw===1) returning=true;
    if(arrived && k.carry.draw===1) break;
  }
  assert.ok(rail && climb && returning);
  assert.equal(w.groundY,labDeck.frontY);assert.equal(k.carry.draw,1);
});
test('extra gamepad actions are opt-in, edge-triggered and clear on disconnect',()=>{
  const d={index:0,id:'test',mapping:'standard',connected:true,
    axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===3||i===7,value:0,touched:false}))};
  const pad=new GamepadInput(true),plain=new GamepadInput();
  plain.sample([d]);assert.equal(plain.consume(),0);
  pad.sample([d]);pad.sample([d]);assert.equal(pad.consume(),Pad.equip|Pad.fire);
  assert.equal(pad.consume(),0);
  pad.sample([]);assert.equal(pad.held,0);
});

test('all weapons stay drawn at the deck wall and shots stop at its face',()=>{
  for(const r of weapons){
    const {w,k,step}=fixture(true);
    step({slot:r.id},35);
    w.z=labDeck.front+.37;
    step({focus:true},20);
    assert.ok(!k.busy && k.carry.draw===1 && k.carry.focus===1 && k.carry.wallRoom<.37,r.name);
    step({focus:true,fire:true});
    assert.equal(k.shots,1);
    assert.equal(k.ammo[r.id],r.capacity-1);
    for(let i=0;i<k.burst;i++)assert.ok(Math.abs(k.endZ[i]-labDeck.front-surfacePadding)<1e-6);
    step({reload:true});
    assert.ok(k.reload>0);
    step({},100);
    assert.equal(k.ammo[r.id],r.capacity);
    assert.equal(k.hits,0);
    if(r.id===LAUNCHER)assert.equal(k.impactZ,k.endZ[0]);
  }
});

test('turning along a wall releases the grip, and manual stow still wins at contact',()=>{
  const wall={kind:'wall',x:labX,y:0,z:2.5,w:6,h:3,d:.2};
  const {w,k,step}=fixture(true,[wall]);
  step({fire:true});step({},20);
  assert.equal(k.shots,1);
  assert.equal(k.cleared,0);
  assert.ok(Math.abs(k.endZ[0]-2.6)<1e-6 && Math.abs(k.carry.wallRoom-.4)<.001);
  w.yaw=-Math.PI/2;
  const yaw=Math.PI/2,frame=createCarry();
  step({yaw});
  interpolateCarry(frame,k.previous,k.carry,.5);
  assert.ok(k.previous.wallRoom<frame.wallRoom && frame.wallRoom<k.carry.wallRoom);
  step({yaw},20);step({yaw,fire:true});
  assert.ok(k.carry.wallRoom>.94 && k.carry.draw===1 && k.shots===2);
  assert.ok(k.endZ[0]>2.6 && k.endX[0]<labX-10);
  w.yaw=Math.PI;
  step({toggle:true});step({fire:true},25);
  assert.ok(k.holstered && !k.carry.draw && k.shots===2);
  step({toggle:true});step({},25);
  assert.ok(k.carry.draw===1 && k.carry.wallRoom<.41 && k.shots===2);
});

test('raising the sights above a low wall releases the grip and opens the shot',()=>{
  const {k,step}=fixture(true,[{kind:'wall',x:labX,y:0,z:2.5,w:6,h:1.4,d:.2}]);
  step({},20);
  assert.ok(k.carry.wallRoom<.41 && k.carry.draw===1);
  step({focus:true},25);
  assert.ok(k.carry.wallRoom>1 && k.target===0);
  step({focus:true,fire:true});
  assert.equal(k.cleared,1);
});

test('hip shots on foot and mid-slide fire without zoom and keep the sight line below cover',()=>{
  for(const low of [0,1]){
    const {w,k,step}=fixture(true);
    w.slide=w.crouch=low;
    step({fire:true});
    assert.equal(k.shots,1);
    assert.equal(k.carry.focus,0);
    assert.ok(k.carry.hip>0 && k.carry.draw===1);
    assert.equal(k.cleared,1-low);
    step({focus:true},14);assert.equal(k.carry.focus,1);
    step({},14);assert.equal(k.carry.focus,0);
  }
});

test('the last 9 m of the draw respect a redeployed canopy, holstering and the selected weapon',()=>{
  for(const id of [PISTOL,MACHINE_GUN,SHOTGUN,LAUNCHER,UZI]) {
    const {w,k,step}=fixture(true);
    step({slot:id},35);
    const input=equipmentInput();
    function fall(y,fill=0) {
      w.y=y;
      stepEquipment(k,w,input,STEP,[],[],undefined,false,descentDraw(y,fill));
      return k.carry.draw;
    }
    for(let y=35;y>=21;y--)fall(y);
    assert.ok(k.busy && !k.carry.draw);
    let previous=0;
    for(let j=1;j<=24;j++){
      const value=fall(21-9*j/24);
      assert.ok(value>=previous && value-previous<.1);
      if(j===12)assert.ok(Math.abs(value-.5)<1e-6);
      previous=value;
    }
    assert.equal(previous,1);
    assert.equal(k.carry.item,id);
    for(let j=0;j<15;j++)fall(11,(j+1)/15);
    assert.equal(fall(10,.001),0);
    assert.ok(k.busy);
    assert.ok(fall(9)>0 && k.carry.draw<.1);
    input.toggle=true;fall(8);input.toggle=false;
    for(let j=0;j<25;j++)fall(7);
    assert.ok(k.holstered && !k.carry.draw && !k.shots);
  }
});
