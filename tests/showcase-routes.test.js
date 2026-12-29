import assert from 'node:assert/strict';
import test from 'node:test';
import {createRoute,startRoute,stepRoute} from '../src/walking/showcase/routes.js';
import {createDrop,descend} from '../src/walking/showcase/quay.js';
import {moveLink,moves} from '../src/walking/showcase/moves.js';
import {createWalker,stepWalker,STEP} from '../src/walking/controller.js';
import {createEquipment} from '../src/walking/equipment.js';
import {moveInCover} from '../src/walking/cover.js';
import {createSquad,stepSquad} from '../src/walking/squad.js';
import {WALL,HANG,SWING,HARD,SHOULDER} from '../src/walking/traversal.js';
import {lazyLine} from '../src/parkour/layout.js';
import {wallSteering,TURN_END} from '../src/walking/wallTurn.js';

const home='https://nitzan.games/engine-sandbox/walking?checkpoint=corner&character=hana';
const entries={adventure:'canyon',shooter:'drop',cover:'squad'};
function setup(profile,checkpoint=''){
  const route=createRoute(entries[profile],new URLSearchParams({checkpoint}));
  const w=createWalker(Math.PI,{profile});
  const k=profile==='adventure'?null:createEquipment(false,true);
  const drop=profile==='shooter'?createDrop(null):null;
  w.forwardMantle=w.cameraSprint=1;
  w.combatMoves=Number(!!k);
  startRoute(route,w,drop,k);
  return {w,route,drop,k};
}

test('the public course links always start at the entrance and drills stay independent',()=>{
  for(const [profile,entry] of Object.entries(entries)){
    const params=new URL(moveLink(home,profile,null)).searchParams;
    assert.equal(params.get('start'),entry);
    assert.equal(params.get('character'),'hana');
    assert.equal(createRoute(entry,params).first,0);
    for(const i of moves[profile].keys()){
      const practice=new URL(moveLink(home,profile,i)).searchParams;
      assert.equal(createRoute(practice.get('start'),practice),undefined);
    }
  }
  assert.equal(createRoute('ruins',new URLSearchParams()),undefined);
});

test('every checkpoint supports a stationary runner without falling, drifting or skipping a stage',()=>{
  for(const profile of Object.keys(entries)){
    for(const c of setup(profile).route.stages){
      const {route:r,w,k,drop}=setup(profile,c.id);
      if(drop?.bailed){assert.equal(c.id,'drop');continue;}
      for(let i=0;i<24;i++){
        stepWalker(w,0,0,STEP,'jog',false,w.yaw,false,r.parts,r.decks,false,false,false,k?'combat':'adventure');
        stepRoute(r,w,{result:0},k,drop);
      }
      assert.equal(r.stages[r.index].id,c.id);
      assert.ok(!r.fell && w.x===c.x && w.z===c.z && !w.y && Math.abs(w.groundY-c.y)<.001,c.id);
    }
  }
});

// A single uninterrupted input stream. Each jump or change of direction
// depends on the current approach, without placing the runner on a target.
test('Skyline Run connects all Adventure moves ending with three wall runs',()=>{
  const {route:r,w}=setup('adventure'),last={...w};
  assert.deepEqual(r.stages.slice(0,3).map(s=>s.id),['speed','lazy','slide']);
  assert.deepEqual(moves.adventure.slice(0,3).map(([name])=>name),['Speed vault','Lazy vault','Slide']);
  assert.equal(r.parts.filter(p=>p.kind==='rail').length,2);
  const jumps=[25.45,lazyLine.stripe,69.85,82.85,87,95.85,99.2];
  let yaw=0,kicks=0,slide=false,released=false,corner=false,lowered=false,leap=false;
  const stages=new Set();
  for(let i=0;i<2900 && !r.finished;i++){
    stages.add(r.index);
    const s=-w.z;
    let jump=s>=jumps[0],lower=false,side=0;
    if(jump)jumps.shift();
    if(s>=lazyLine.stripe && s<lazyLine.rail)side=-1;
    const finale=r.stages[r.index].id==='canyon';
    if(finale && w.action===WALL && w.actionTime>.26 && kicks<2){jump=true;kicks++;}
    if(!released && w.action===SWING && w.swingAngle>.38)jump=released=true;
    if(!corner && w.action===WALL && w.turnTravel>=TURN_END+1.75)jump=corner=true;
    if(corner && w.groundY===r.ledge.frontY && w.vaultTime>=.96 && w.speed<.1 && !lowered)
      lower=lowered=true;
    if(w.action===HANG && lowered && !finale){
      side=-1;
      if(w.actionTime>.43 && !leap)jump=leap=true;
    }
    const forward=Number(finale || !corner || w.action===WALL || w.wallKick && w.x>r.ledge.x+r.ledge.w/2+.6);
    const crouch=s>=r.slideStripe && !slide;
    slide ||= crouch;
    const held=finale ? kicks===2 : corner && !lowered || leap;
    Object.assign(last,w);
    stepWalker(w,side*Math.cos(yaw)-forward*Math.sin(yaw),-side*Math.sin(yaw)-forward*Math.cos(yaw),
      STEP,'run',jump,yaw+Math.PI,crouch,r.parts,r.decks,false,lower,held,'adventure');
    yaw+=wallSteering(last,w);
    if(w.action===HANG)yaw=w.yaw-Math.PI;
    stepRoute(r,w);
    assert.ok(!r.fell,r.stages[r.index].id);
  }
  assert.equal(stages.size,r.stages.length);
  assert.ok(r.finished);
  assert.deepEqual([...r.bits].filter(([,bit])=>!(r.seen & bit)),[]);
});

test('the Harbour Drop landing feeds the rail, shutter, window, cargo, stairs and both climbs',()=>{
  const {route:r,w,k,drop}=setup('shooter');
  const jumps=[-10,13.8,29.85,76.4],visited=new Set();
  let slid=false;
  for(let t=0;t<2200 && !r.finished;t++){
    visited.add(r.index);
    if(drop.bailed)descend(drop,w,0,0,true);
    else{
      const s=-w.z;
      let jump=s>=jumps[0];
      if(jump)jumps.shift();
      const turn=s>=50.8 && w.x<r.upper-.44;
      const climb=s>22 && s<24.3 || s>58 && s<60.2 || s>66 && s<68.4 || turn;
      if(climb && w.climbReady && !w.action && w.vaultTime>=.96)jump=true;
      const slide=s>=3.9 && !slid;
      slid ||= slide;
      stepWalker(w,turn?1:0,turn?0:-1,STEP,'run',jump,Math.PI,slide,r.parts,r.decks,
        false,false,climb || s>=40 && s<43,'sprint');
    }
    stepRoute(r,w,null,k,drop);
    assert.ok(!r.fell,r.stages[r.index].id);
  }
  assert.equal(visited.size,r.stages.length);
  assert.ok(r.finished);
  for(const name of ['Parachute glide','Speed vault','Slide','Window vault','Mantle','Gap jump',
    'Landing roll','Stair mantle','Ladder','High wall'])assert.ok(r.seen & r.bits.get(name),name);
});

test('missing a cargo jump retries the takeoff without repeating the parachute or losing progress',()=>{
  const {route:r,w,k,drop}=setup('shooter','cargo');
  for(let i=0;i<260 && !r.fell;i++){
    stepWalker(w,0,-1,STEP,'run',!!w.climbReady,Math.PI,false,r.parts,r.decks,false,false,w.z>-24.3,'sprint');
    stepRoute(r,w,null,k,drop);
  }
  assert.ok(r.fell);
  assert.equal(r.stages[r.index].id,'gap');
  startRoute(r,w,drop,k,r.index);
  assert.ok(r.seen & r.bits.get('Mantle'));
  assert.deepEqual([w.z,w.groundY,w.y,drop.bailed,r.fell],[-25.5,1.94,0,false,false]);
});

test('Market Square stays playable after a victory and finishes through the arch',()=>{
  const {route:r,w,k}=setup('cover');
  const team=createSquad(w,k,undefined,false,r.range);
  assert.ok(k.cover.sequence);
  team.damage.fill(100);
  stepSquad(team,w,k,true);
  assert.equal(team.result,1);
  stepRoute(r,w,team,k);
  assert.equal(r.finished,false);
  startRoute(r,w,null,k,r.stages.length-1);
  for(let t=0;t<110 && !r.finished;t++){
    stepWalker(w,0,-1,STEP,'jog',false,Math.PI,false,r.parts,r.decks,false,false,false,'combat');
    stepSquad(team,w,k,true,true);
    stepRoute(r,w,team,k);
  }
  assert.ok(r.finished);
});

test('the market dash still targets the third crate after rounding the second one',()=>{
  const {route:r,w,k}=setup('cover');
  createSquad(w,k,undefined,false,r.range);
  const c=k.cover;
  let yaw=0;
  function play(frames,{side=0,forward=0,hold=false,tap=false,swap=false}={}){
    for(let i=0;i<frames;i++){
      moveInCover(c,w,k,r.parts,r.decks,yaw,side,forward,false,
        (tap || hold) && i===0,false,false,false,swap && i===0,hold);
      yaw+=c.align;
      stepRoute(r,w,{live:true},k);
    }
  }
  play(85,{tap:true});
  assert.equal(c.faces[c.active].block,0);
  play(28,{hold:true});
  play(130);
  assert.equal(c.faces[c.active].block,1);
  play(90,{swap:true});
  play(50,{side:1});
  play(20,{side:1,forward:1});
  assert.ok(c.turn);
  play(90);
  assert.equal(c.faces[c.active].nx,1);
  assert.equal(c.faces[c.target].block,2);
  play(28,{hold:true});
  play(170);
  assert.equal(c.faces[c.active].block,2);
  assert.equal(r.stages[r.index].id,'out');
});

test('the harbour staircase can also be walked and sprinted up from the front',()=>{
  for(const pace of ['walk','run']){
    const {route:r,w,k,drop}=setup('shooter','stairs');
    for(let t=0;t<720 && -w.z<54;t++){
      const side=w.x<r.upper-.28 && w.z>-47;
      stepWalker(w,side?1:0,side?0:-1,STEP,pace,false,Math.PI,false,r.parts,r.decks,false,false,false,'sprint');
      stepRoute(r,w,null,k,drop);
      assert.ok(!r.fell && !w.action && !w.y && w.vaultTime>=.96);
    }
    assert.equal(w.groundY,2.52,pace);
    assert.equal(r.stages[r.index].id,'ladder');
  }
});

test('the tower stops a held sprint and a deliberate jump lands in a roll on the pad',()=>{
  const {route:r,w,k,drop}=setup('shooter','dive');
  let roll=false;
  for(let t=0;t<570 && !r.finished;t++){
    stepWalker(w,0,-1,STEP,'run',t===180,Math.PI,false,r.parts,r.decks,false,false,false,'sprint');
    stepRoute(r,w,null,k,drop);
    if(t===179)assert.ok(w.groundY===r.top && w.z>r.diveZ && w.z<r.diveZ+1 && !w.y);
    if(w.impact===SHOULDER)roll=true;
    assert.ok(!r.fell && w.impact!==HARD);
  }
  assert.ok(roll && r.finished);
});

test('all three defenders tuck, peek and fire from distinct cover without rushing',()=>{
  const {route:r,w,k}=setup('cover');
  const s=createSquad(w,k,undefined,false,r.range);
  const faces=[...s.face];
  const blocks=s.guns.map((g,i)=>g.cover.faces[faces[i]].block);
  assert.equal(new Set(blocks).size,3);
  assert.ok(blocks.every(b=>r.decks[b].defender));
  // Wait in low cover, then step out into all three firing lanes.
  for(let t=0;t<480;t++){
    moveInCover(k.cover,w,k,r.parts,r.decks,0,0,0,false,!t,false,false,false,false);
    stepSquad(s,w,k,true);
  }
  assert.equal(s.hp,100);
  w.x=r.x;w.z=0;w.crouch=0;k.cover.reset();
  const tucked=new Set(),peeking=new Set();
  for(let t=0;t<900;t++){
    stepSquad(s,w,k,true);
    assert.equal(s.flanker,-1);
    for(const [i,gun] of s.guns.entries()){
      const a=s.actors[i];
      assert.equal(gun.cover.active,faces[i]);
      assert.ok(Math.hypot(a.x-s.start[i].x,a.z-s.start[i].z)<.12);
      if(gun.cover.ready)peeking.add(i);
      if(gun.shots && a.crouch>.9)tucked.add(i);
    }
  }
  assert.equal(peeking.size,3);
  assert.equal(tucked.size,3);
  assert.ok(s.hp<100);
  s.reset();
  assert.deepEqual([...s.face],faces);
  assert.ok(s.guns.every(g=>!g.shots && g.cover.active>=0));
});
