import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STEP, createWalker, stepWalker} from '../src/walking/controller.js';
import {createEquipment} from '../src/walking/equipment.js';
import {createSquad, stepSquad} from '../src/walking/squad.js';
import {cliffsideRuins} from '../src/walking/ruins.js';
import {createDrop, descend, quay, quaySpawn, resetDrop} from '../src/walking/showcase/quay.js';
import {moves, movement, moveLink} from '../src/walking/showcase/moves.js';

function setup(line) {
  const w=createWalker(Math.PI);
  w.forwardMantle=w.combatMoves=1;
  const k=createEquipment(false,true),d=createDrop(line);
  resetDrop(d,w,k);
  return {w,k,d};
}

test('the drop waits for movement, steers to either side, and resets to the canopy',()=>{
  for(const direction of [-1,0,1]){
    const {w,k,d}=setup();
    descend(d,w,0,0,false);
    assert.equal(w.y,36);
    for(let i=0;i<148 && d.bailed;i++)descend(d,w,i<55?direction:0,0,true);
    assert.equal(d.bailed,false);
    assert.ok(Math.abs(w.x-quaySpawn.x-6*direction)<.1);
    assert.equal(w.z,quaySpawn.z);
    assert.equal(w.y,0);
    assert.equal(d.parachute.fill,0);
    resetDrop(d,w,k);
    assert.equal(d.started,false);
    assert.equal(d.parachute.fill,1);
    assert.equal(d.velocity,0);
  }
});

for(const [id,label,h] of [['vault','Speed vault',0],['climb','Mantle',1.94],['slide','Slide',0],['gap','Gap jump',2.17]]) {
  test('Harbour Drop · '+label,()=>{
    const {w,k,d}=setup(id);
    const seen=new Set();
    let pressed=false;
    for(let i=0;i<128;i++){
      const action=!pressed && w.z<=(id==='gap'?5.1:10.38);
      pressed ||= action;
      const jump=action && id!=='slide';
      stepWalker(w,0,-1,STEP,'run',jump,Math.PI,action&&!jump,quay.parts,quay.decks,false,false,jump,'sprint');
      seen.add(movement(w,k,k.carry,d,'drop'));
    }
    assert.ok(seen.has(label),Array.from(seen).join(', '));
    assert.ok(w.z<(id==='gap'?1:7.6),String(w.z));
    assert.equal(w.groundY,h);
    assert.equal(w.y,0);
  });
}

test('the lane menu preserves the cast and controller and uses existing cliff checkpoints',()=>{
  const stages=cliffsideRuins().checkpoints.map(s=>s.id);
  for(const [profile,list] of Object.entries(moves)) {
    assert.equal(new Set(list.map(m=>m[0])).size,list.length);
    assert.ok(list.length<=31);
    list.forEach(([,start],i)=>{
      const link=new URL(moveLink('https://nitzan.games/engine-sandbox/walking?start=world&character=hana&spawn=airfield',profile,i));
      const p=link.searchParams;
      assert.equal(p.get('start'),start);
      assert.notEqual(start,'world');
      assert.equal(p.get('character'),'hana');
      assert.ok(!p.has('spawn'));
      assert.ok(!p.has('stage') || stages.includes(p.get('stage')));
    });
  }
});

test('all three opponents spawn in the harbour, can fire on the landing lane and reset',()=>{
  const {w,k}=setup('vault');
  const s=createSquad(w,k,undefined,false,quay);
  assert.equal(s.actors.length,3);
  for(let i=0;i<360 && !s.result;i++)stepSquad(s,w,k,true);
  assert.ok(s.shots>0);
  assert.ok(s.hp<100);
  s.reset();
  assert.equal(s.hp,100);
  assert.deepEqual([...s.health],[100,100,100]);
});
