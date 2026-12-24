import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalker, stepWalker, STEP, JOG_SPEED, RUN_SPEED } from '../src/walking/controller.js';
import { deck, practiceSurfaces, practiceParts, scrambleDeck } from '../src/parkour/layout.js';
import { groundAt, jumpDecks, stairCourse, studioGround, studioRamp, sweepGround, tallPlatform } from '../src/walking/ground.js';
import { beam, courseParts, RADIUS, STANDING_HEIGHT } from '../src/walking/course.js';
import { HANG, HARD, land, PRECISION, SHOULDER, SOFT, STUMBLE, UP } from '../src/walking/traversal.js';
import { CLIMB_OVER, VAULT_END } from '../src/walking/vault.js';

function runner(height=0, speed=RUN_SPEED, profile = 'shooter') {
  return Object.assign(createWalker(Math.PI,{profile}),{ combatMoves:1, groundY:height, speed, vz:-speed });
}
function tick(w, ground, press=false, hold=false, parts=[]) {
  stepWalker(w,0,-1,STEP,'run',press,Math.PI,false,parts,ground,false,false,hold,'sprint');
}

test('one jump at any stride up the stairs or ramp carries the sprint through touchdown', () => {
  for (const combatMoves of [0,1]) for (const sign of [-1,1]) {
    const start = sign < 0 ? stairCourse.front : studioRamp.back;
    const length = sign < 0 ? stairCourse.count * stairCourse.going : stairCourse.ramp;
    const yaw = sign < 0 ? Math.PI : 0;
    const approach = Object.assign(createWalker(yaw), {x:stairCourse.x, z:start-sign*1.6,
      cameraSprint:1, forwardMantle:1, combatMoves});
    const advance = (w, jump=false) => stepWalker(w,0,sign,STEP,'run',jump,yaw,false,
      courseParts,studioGround,false,false,false,combatMoves?'sprint':'adventure');
    // Branch from a real accelerating run on every tick through the crest.
    while (sign*(approach.z-start) < length) {
      const before = approach.z;
      advance(approach);
      assert.ok(sign*(approach.z-before)>0);
      if (approach.speed < RUN_SPEED) continue;
      const w = {...approach};
      const route = 'gear '+combatMoves+' jump at z='+w.z;
      let peak=0, landed=-1;
      for (let i=0; i<95; i++) {
        const z=w.z;
        advance(w, i===0);
        assert.ok(sign*(w.z-z) > RUN_SPEED*STEP-.001 && w.speed>=RUN_SPEED-.01,route+' tick '+i);
        assert.equal(w.vaultTime,VAULT_END,route);
        assert.equal(w.stepJumpTop,0,route);
        peak=Math.max(peak,w.y);
        if (peak && !w.y && landed<0) landed=i;
        if (landed>=0 && i===landed+12) break;
      }
      assert.ok(peak>.2 && landed>20 && !w.y && w.run>.99,route);
    }
  }
});

test('a ramp crest supports a close landing and leaves the exposed sides solid', () => {
  const {x,w,front,frontY}=studioRamp;
  const step=RUN_SPEED*STEP;
  const reach=frontY-.04;
  assert.equal(sweepGround(front-step,front+.01,x,false,reach,RADIUS,studioGround,true),front+.01);
  assert.equal(groundAt(x,front+.01,studioGround,false,.09,reach),frontY);
  const side=x-w/2;
  assert.ok(sweepGround(side-.4,side+.01,front+.25,true,reach,RADIUS,studioGround,true)<side);
  // A diagonal jump leaving the outer edge can brush the join from outside.
  assert.equal(sweepGround(front-step,front+.01,side-.11,false,reach,RADIUS,studioGround,true),front+.01);
  const isolated=[deck(x,w,-front-1,-front,frontY)];
  assert.ok(sweepGround(front-step,front+.01,x,false,reach,RADIUS,isolated,true)<front);
  assert.equal(groundAt(x,front+.01,isolated,false,.09,reach),0);
});

test('sprint edge boosts range only over an actual drop, with a short takeoff', () => {
  const arc=(height, surface, speed=RUN_SPEED)=>{
    const w=runner(height,speed);
    let left=0, peak=0, edge=0;
    for(let i=1;i<135;i++){
      tick(w,surface,i===1);
      if(w.y) left ||= i;
      peak=Math.max(peak,w.y+w.groundY-height);
      edge ||= w.edgeLeap;
      if(left && !w.y) return {left,peak,edge,z:w.z,impact:w.impact};
    }
    throw new Error('no landing');
  };
  const flat=arc(0,[]);
  assert.ok(flat.left*STEP<=.11 && flat.peak>.74 && flat.peak<.84 && !flat.impact);
  const roof=deck(0,5,-4,.74,1.85);
  const long=arc(1.85,[roof]);
  const short=arc(1.85,[deck(0,5,-4,1.8,1.85)]);
  assert.ok(long.edge && !short.edge && long.peak>1 && long.z<short.z-1);
  assert.equal(arc(1.85,[roof,deck(0,5,.74,8,1.85)]).edge,0);
  assert.equal(arc(1.85,[roof],2.75).edge,0);
  assert.equal(arc(.18,[deck(0,5,-4,.74,.18)]).edge,0);
});

test('the higher jump stops at an overhead surface and lands without rolling',()=>{
  const w=runner();
  const ceiling={kind:'bar',w:5,d:10,h:.2,x:0,y:STANDING_HEIGHT+.36,z:-1};
  let high=0;
  for(let i=0;i<84;i++){
    tick(w,[],i===0,true,[ceiling]);
    high=Math.max(high,w.y);
    assert.equal(w.impact,0);
  }
  assert.ok(Math.abs(high-.36)<1e-6 && !w.y);
});

test('one jump across the timber keeps its height, catches on descent and lands at the requested pace',()=>{
  for (const side of [-1,1]) for (const combatMoves of [0,1]) for (const pace of ['jog','run']) {
    const speed=pace==='run'?RUN_SPEED:JOG_SPEED;
    const yaw=side<0?Math.PI:0;
    const last= combatMoves ? .885 : .79;
    for (let frame=0; frame*STEP<last; frame++) {
      const distance=.38 + frame*STEP*speed;
      const w=Object.assign(createWalker(yaw),{combatMoves,forwardMantle:1,speed,vz:side*speed,
        z:beam.z-side*(beam.depth/2+distance)});
      const label=[side,combatMoves,pace,frame].join(' ');
      let caught=-1,peak=0;
      for(let i=0;i<135;i++){
        stepWalker(w,0,side,STEP,pace,i===0,yaw,false,courseParts,studioGround,false,false,false,
          combatMoves ? pace==='run'?'sprint':'combat' : 'adventure');
        if(w.vaultTime<VAULT_END){
          if(caught<0)caught=i;
          assert.ok(w.movingClimb && w.vaultOnto===CLIMB_OVER,label);
          if(i-caught<12)assert.ok(w.y>=w.vaultEntryHeight-.17,label);
          peak=Math.max(peak,w.y);
        }else if(caught>=0){
          assert.ok((i-caught)*STEP<1.2,label);
          break;
        }else if(w.y)assert.ok(w.vz*side>0,label);
      }
      assert.ok(caught>=0 && peak>1.60 && w.vaultTime===VAULT_END,label);
      assert.ok(!w.y && !w.action && !w.jumpBuffer && (w.z-beam.z)*side>1.4,label);
      assert.equal(w.vz,side*speed,label);
    }
  }
});

function towardTimber(inset, speed=RUN_SPEED) {
  return Object.assign(createWalker(0),{x:1.1,z:tallPlatform.front-inset,groundY:tallPlatform.frontY,
    combatMoves:1,forwardMantle:1,cameraSprint:1,vz:speed,speed});
}
function returnStep(w, press=false, forward=1, parts=courseParts) {
  stepWalker(w,0,forward,STEP,'run',press,0,false,parts,studioGround,false,false,false,'sprint');
}

test('running jumps off the tall platform carry the next stride from the lip and farther back',()=>{
  for(const combatMoves of [0,1])for(const angle of [0,.22,-Math.PI/2])for(let press=0;press<=39;press++){
    const dx=Math.sin(angle),dz=Math.cos(angle);
    const w=Object.assign(towardTimber(3.15),{combatMoves,x:tallPlatform.x,yaw:angle,
      vx:dx*RUN_SPEED,vz:dz*RUN_SPEED,weight:1,run:1});
    if(angle<0)w.x=tallPlatform.x-tallPlatform.w/2+3.15;
    const label=[combatMoves,angle,press].join('/');
    let launch=false,landed=-1;
    for(let i=0;i<155;i++){
      const x=w.x,z=w.z;
      stepWalker(w,dx,dz,STEP,'run',i===press,angle,false,courseParts,studioGround,false,false,false,
        combatMoves?'sprint':'adventure');
      launch ||= w.verticalVelocity>1;
      if(launch && !w.y && !w.groundY && landed<0){
        landed=i;
        assert.equal(w.impact,SOFT,label);
      }
      assert.ok(w.speed>=RUN_SPEED-.01 && w.run>.99 && !w.crouch && !w.slide,label+' tick '+i);
      assert.ok((w.x-x)*dx+(w.z-z)*dz>RUN_SPEED*STEP-.001,label);
      if(landed>=0 && i===landed+26)break;
    }
    assert.ok(landed>press && !w.y && !w.impact,label);
  }
});

test('a single tap off the 4.15 m roof carries a sprint through a shoulder roll',()=>{
  const ground=[...studioGround,...practiceSurfaces], parts=[...courseParts,...practiceParts];
  // Oblique exit across the east lip of High drop, as in the captured run.
  const angle=1.38, dx=Math.sin(angle), dz=Math.cos(angle);
  for (const jump of [true,false]) for (const inset of [.25,1.55]) {
    const w=Object.assign(createWalker(angle),{x:26.5-inset,z:.37,groundY:4.15,combatMoves:1,
      forwardMantle:1,cameraSprint:1,vx:dx*RUN_SPEED,vz:dz*RUN_SPEED,speed:RUN_SPEED,run:1,weight:1});
    let contact=-1, prep=0;
    for(let i=0;i<165;i++){
      const x=w.x;
      stepWalker(w,dx,dz,STEP,'run',jump && !i,angle,false,parts,ground,false,false,false,'sprint');
      if(w.y)prep=Math.max(prep,w.rollPrep);
      if(!w.y && !w.groundY && contact<0){
        contact=i;
        assert.equal(w.impact,jump?SHOULDER:HARD);
        if(!jump)break;
      }
      if(contact<0)continue;
      assert.ok(!w.crouch && !w.slide && !w.y && w.speed>4.8 && w.x-x>.077);
      if(i===contact+48){
        assert.ok(!w.impact && w.run>.99 && w.speed>RUN_SPEED-.01);
        break;
      }
    }
    assert.ok(contact>0 && (jump ? prep>.7 : prep===0));
  }
});

test('a running landing needs a supported step or enough space for a full roll',()=>{
  const wall={x:0,y:0,z:-1.1,w:4,h:2,d:.2,kind:'wall'};
  const gap=[deck(0,4,-1,.45,1),deck(0,4,.9,3,1)];
  for(const [name,expected] of [['wall',STUMBLE],['gap',STUMBLE],['roll',SHOULDER],
    ['high',SHOULDER],['roof',SHOULDER],['hard',HARD],['narrow',PRECISION]]){
    const w=runner(name==='gap'?1:0);
    if(name==='narrow')w.narrow=1;
    land(w,name==='hard'?9.6:name==='roof'?9:name==='high'?7:5.86,w.speed,name==='gap'?gap:[],
      name==='wall'?[wall]:[],name==='roll',true);
    assert.equal(w.impact,expected,name);
  }
  for (const name of ['wall','gap','narrow','released','jog','backward']) {
    const w=runner(name==='gap'?1:0,name==='jog'?JOG_SPEED:RUN_SPEED);
    if(name==='narrow')w.narrow=1;
    if(name==='backward')w.yaw=0;
    land(w,9,w.speed,name==='gap'?gap:[],name==='wall'?[wall]:[],true,name!=='released');
    assert.equal(w.impact,HARD,name);
  }
  // Several descending treads can fit inside one sprint step.
  const stairs=Object.assign(towardTimber(0),{x:stairCourse.x,z:stairCourse.front-1.55,
    groundY:3*stairCourse.rise});
  land(stairs,5.1,stairs.speed,studioGround,courseParts,false,true);
  assert.equal(stairs.impact,SOFT);
});

test('a blocked roll leaves a supported sprint step and accepts a fresh jump into the next corner',()=>{
  const surfaces=[...studioGround,...practiceSurfaces], parts=[...courseParts,...practiceParts];
  // High drop to the outside corner of Wall climb. At touchdown there
  // is ~2.5 m to the wall, between a 1.70 m step and a 3.54 m roll.
  const yaw=Math.PI-1.104;
  const start=Object.assign(createWalker(yaw,{profile:'adventure'}),{x:26.14,z:-1.86,groundY:4.15,combatMoves:1,
    forwardMantle:1,cameraSprint:1,vx:Math.sin(yaw)*RUN_SPEED,vz:Math.cos(yaw)*RUN_SPEED,
    speed:RUN_SPEED,run:1,weight:1});
  function advance(w, angle, press=false, held=false) {
    stepWalker(w,Math.sin(angle),Math.cos(angle),STEP,'run',press,angle,false,parts,surfaces,false,false,held,'sprint');
  }
  for(const held of [false,true]){
    const landed={...start};
    for(let i=0;i<110 && !landed.impact;i++)
      advance(landed,yaw,i===0 || (held && i===57),held && i>=57);
    assert.equal(landed.impact,SOFT);
    assert.ok(landed.speed>6.5 && !landed.y && !landed.crouch && !landed.jumpBuffer);
    const face=Math.PI-.888;
    // Holding the original press never creates a second takeoff.
    const wait={...landed};
    for(let i=0;i<22;i++){
      advance(wait,face,false,held);
      assert.ok(wait.speed>5.6 && !wait.y && !wait.action && !wait.crouch && !wait.slide);
    }
    for(const tap of [1,6,10,17,23]){
      const w={...landed};
      let up=false;
      for(let i=1;i<125;i++){
        advance(w,face,i===tap);
        if(i<=tap)assert.ok(w.speed>5.6 && !w.crouch);
        up ||= w.action===UP;
        assert.notEqual(w.action,HANG);
        if(up && !w.action && w.vaultTime===VAULT_END)break;
      }
      assert.ok(up && w.groundY===scrambleDeck.frontY && w.speed===RUN_SPEED && !w.y,'tap '+tap);
      const steer={...w}, jump={...w};
      advance(steer,Math.PI/2);
      advance(jump,face,true);
      assert.equal(steer.cornerStride,0);
      assert.equal(jump.cornerStride,0);
      const x=w.x;
      for(let i=0;i<16;i++)advance(w,face);
      assert.ok(w.x-x>1.4 && w.speed>5.6 && w.groundY===scrambleDeck.frontY && !w.y);
    }
  }
});

test('corner assistance needs a reachable shoulder, inward travel and a clear grip on either side',()=>{
  for(const sign of [-1,1])for(const route of ['corner','wide','away','blocked','low ceiling']){
    const angle=sign*(route==='away'?1.03:.68);
    const w=Object.assign(runner(0,RUN_SPEED,'adventure'),{x:sign*(route==='wide'?.84:.55),z:2.54,yaw:Math.PI-angle,
      forwardMantle:1,cameraSprint:1,vx:RUN_SPEED*Math.sin(angle),vz:-RUN_SPEED*Math.cos(angle),run:1});
    const ground=[deck(0,4,0,4,2.69)];
    const parts=route==='blocked'?[{kind:'post',x:sign*1.58,z:-.1,y:0,w:.16,d:.16,h:3}]:
      route==='low ceiling'?[{kind:'bar',x:sign*1.58,z:-.86,y:3.8,w:1,d:.25,h:.2}]:[];
    let climbed=false;
    for(let i=0;i<116;i++){
      stepWalker(w,Math.sin(angle),-Math.cos(angle),STEP,'run',i===9,Math.PI-angle,false,parts,ground,false,false,false,'sprint');
      climbed ||= w.action===UP || w.groundY===2.69;
    }
    assert.equal(climbed,route==='corner',route+' '+sign);
  }
});

test('releasing forward before touchdown lets the runner stop and a late jump tap still rolls',()=>{
  for(const release of [true,false]){
    const w=towardTimber(.42);
    w.x=tallPlatform.x;
    let late=false,impact=0;
    for(let i=0;i<142;i++){
      const tap=!late && w.verticalVelocity < -3 && w.touchIn < .12;
      late ||= tap;
      returnStep(w,!i || (!release && tap),release && late?0:1);
      impact ||= w.impact;
    }
    assert.ok(late && !w.y && !w.impact && !w.jumpBuffer);
    assert.equal(impact,release?STUMBLE:SHOULDER);
    assert.equal(w.speed,release?0:RUN_SPEED);
  }
});

test('return jump from the blue deck clears, steps on or catches the timber without hitting air',()=>{
  const top=beam.underside+beam.height;
  for(let cm=30;cm<=300;cm+=2) {
    const w=towardTimber(cm/100);
    let caught=false, planted=false, above=false;
    for(let i=0;i<170;i++) {
      const z=w.z;
      returnStep(w,i===0);
      if(w.vaultTime<VAULT_END){
        assert.ok(w.movingClimb && w.vaultGapCatch && w.vaultOnto===CLIMB_OVER);
        assert.ok(w.vaultEntryVerticalSpeed<0 && w.vaultEntryHeight<top && w.y>=0);
        caught=true;
      }else if(caught){
        assert.equal(w.vz,RUN_SPEED);
        break;
      }else if(w.z>beam.z-beam.depth/2-RADIUS && w.z<=beam.z+beam.depth/2){
        assert.ok(w.z>z && w.vz>=RUN_SPEED && w.groundY+w.y>=top,'blocked at '+cm);
        if(!w.y){assert.equal(w.groundY,top);planted=true;}
        else above=true;
      }
      if(w.z>beam.z+1.4 && !w.y)break;
    }
    assert.ok(w.z>beam.z+1.4 && !w.y && !w.groundY,'failed at '+cm);
    if(cm===42)assert.ok(above && !caught && !planted);
    if(cm===100)assert.ok(planted && !caught);
    if(cm>=150)assert.ok(caught);
  }
});

test('one tap before or after a blocked roll carries over the timber, with no automatic walk-off climb',()=>{
  for(const frame of [-1,36,42,50,85]){
    const w=towardTimber(.42);
    let crossed=false;
    for(let i=0;i<175;i++){
      returnStep(w,i===frame);
      if(w.vaultTime<VAULT_END)crossed=true;
      else if(crossed)break;
    }
    if(frame<0)assert.ok(!crossed && w.climbReady && !w.speed && w.z<beam.z);
    else assert.ok(crossed && !w.y && w.vz===RUN_SPEED && w.z>beam.z+1.4,'tap '+frame);
    assert.equal(w.queuedLedgeY,0);
  }
  const w=towardTimber(.42);
  for(let i=0;i<50;i++)returnStep(w,i===45);
  assert.equal(w.queuedLedgeY,beam.underside+beam.height);
  returnStep(w,false,0);
  for(let i=0;i<110;i++)returnStep(w);
  assert.ok(w.climbReady && !w.queuedLedgeY && w.z<beam.z);
});

test('a return jump still respects the posts, ceiling, blocked exit and steering away',()=>{
  const clear=towardTimber(.42);
  clear.x=beam.width/2-.15;
  for(let i=0;i<85;i++)returnStep(clear,!i);
  assert.ok(clear.z>beam.z+1.4 && !clear.y,'a high jump can pass over the post and its base');
  for(const why of ['post','ceiling','exit','reverse']){
    const w=towardTimber(2);
    if(why==='post')w.x=beam.width/2-.15;
    const obstacle={kind:'wall',x:w.x,y:2.6,z:beam.z,w:1,h:.25,d:.2};
    const parts=why==='ceiling'?[...courseParts,obstacle]:why==='exit'?
      [...courseParts,{...obstacle,y:0,z:beam.z+1.65}]:courseParts;
    for(let i=0;i<140;i++){
      returnStep(w,!i,why==='reverse' && i>=42?-1:1,parts);
      assert.ok(w.vaultTime===VAULT_END && w.z<beam.z,why);
    }
  }
});

test('late bar catches require an actual jump, clear posts, headroom and a supported runout',()=>{
  const face=beam.z+beam.depth/2;
  const block={kind:'wall',x:0,z:beam.z-2.1,y:0,w:1,d:.18,h:1};
  for(const why of ['fall','post','ceiling','landing','gap','reverse','short','release']){
    const w=runner();
    w.z=face+(why==='short'?6.4:5.12);
    if(why==='fall'){w.z=face+.7;w.y=.4;w.verticalVelocity=-2;}
    if(why==='post')w.x=beam.width/2-.53;
    const parts=why==='ceiling'?[...courseParts,{...block,z:beam.z,y:2.48}]:
      why==='landing'?[...courseParts,block]:courseParts;
    const ground=why==='gap'?[deck(0,6,-3,-beam.z+1,1.8)]:studioGround;
    if(why==='gap')w.groundY=1.8;
    const course=why==='gap'?parts.map(p=>({...p,y:p.y+1.8})):parts;
    let crossed=false;
    for(let i=0;i<136;i++){
      const dz=why==='reverse' && i>=35?1:why==='release' && crossed?0:-1;
      stepWalker(w,0,dz,STEP,'run',!i && why!=='fall',Math.PI,false,course,ground,false,false,false,'sprint');
      if(w.vaultTime<VAULT_END)crossed=true;
      else if(crossed)break;
    }
    assert.equal(crossed,why==='release',why);
    if(crossed)assert.ok(!w.speed && !w.y && w.z<beam.z);
    else assert.ok(w.z>beam.z,why);
  }
});

test('hold or tap late to roll a drop, with no queued second jump',()=>{
  const roof=[deck(0,5,-3,1,1.85)];
  for(const input of ['hold','tap','early','none']){
    const w=runner(1.85);
    let fall=0, impact=0, rolled=0, jumps=0;
    for(let i=0;i<120;i++){
      if(w.y)fall++;
      const press=(input==='early' && fall===10) || (input==='tap' && fall===32);
      tick(w,roof,press,input==='hold' && fall>=17);
      if(impact && w.y)jumps++;
      impact ||= w.impact;
      if(w.impact===SHOULDER)rolled++;
    }
    const roll=input==='hold'||input==='tap';
    assert.equal(impact,roll?SHOULDER:STUMBLE,input);
    if(roll)assert.ok(rolled>=30 && rolled<=34);
    assert.equal(jumps,0);
    assert.equal(w.rollTap,0);
  }
});

test('roll requests respect a gap, a blocking wall, a narrow landing and a hard fall',()=>{
  const w=runner(1.85);
  const gap=[deck(0,4,-1,.8,1.85),deck(0,4,1.6,5,1.85)];
  land(w,6,w.speed,gap,[],true);
  assert.equal(w.impact,STUMBLE);
  const block={x:0,y:0,z:-2,w:4,h:2,d:.2,kind:'wall'};
  const hit=runner();
  land(hit,6,hit.speed,[],[block],true);
  assert.equal(hit.impact,STUMBLE);
  const narrow=runner();narrow.narrow=1;
  land(narrow,6,narrow.speed,[],[],true);
  assert.equal(narrow.impact,PRECISION);
  const high=runner();
  land(high,9,high.speed,[],[],true);
  assert.equal(high.impact,HARD);
});

test('a scramble needs Jump, continues over a clear lip, and accepts a wall kick',()=>{
  const deck=[scrambleDeck];
  for(const route of ['wait','up','kick','blocked']){
    const w=runner(0,RUN_SPEED,'adventure');w.x=scrambleDeck.x;w.z=scrambleDeck.front+1;
    const parts=route==='blocked'?[{x:w.x,y:2.69,z:-4,w:4,h:2,d:.5,kind:'wall'}]:[];
    let entered=false, kicked=false;
    for(let i=0;i<83;i++){
      tick(w,deck,(i===0 && route!=='wait') || (i===13 && route==='kick'),false,parts);
      entered ||= w.action===UP;
      kicked ||= !!w.wallKick && w.vz>0 && w.verticalVelocity>0;
    }
    if(route==='up')assert.ok(entered && w.groundY===scrambleDeck.frontY && !w.action && w.vaultTime===VAULT_END);
    else if(route==='kick')assert.ok(entered && kicked);
    else assert.ok(!entered && !w.groundY && w.z>scrambleDeck.front);
  }
});

test('one running Jump carries onto a clear deck at full pace with or without a weapon',()=>{
  const ledge=[deck(0,4,2.55,9,1.75)];
  for(const combatMoves of [0,1]) for(const held of [false,true]){
    const w=Object.assign(runner(),{combatMoves,forwardMantle:1});
    let caught=false;
    for(let i=0;i<110;i++){
      stepWalker(w,0,-1,STEP,'run',i===0,Math.PI,false,[],ledge,false,false,held,combatMoves?'sprint':'adventure');
      assert.notEqual(w.action,HANG);
      if(w.vaultTime<VAULT_END)caught=true;
      else if(caught)break;
    }
    assert.ok(caught && w.vaultTime===VAULT_END && !w.y);
    assert.equal(w.groundY,1.75);
    assert.equal(w.speed,RUN_SPEED);
    assert.equal(w.vz,-RUN_SPEED);
    const exit=w.z;
    for(let i=0;i<10;i++)tick(w,ledge);
    assert.ok(exit-w.z>.9 && !w.y && w.run>.95);
  }
});

test('late jogging catches keep their height and carry the requested pace into the next step',()=>{
  const ledge=[deck(0,4,2.25,9,1.75)];
  const w=runner(0,JOG_SPEED);
  let caught=false;
  for(let i=0;i<115;i++){
    const y=w.groundY+w.y;
    stepWalker(w,0,-1,STEP,'jog',i===0,Math.PI,false,[],ledge,false,false,false,'combat');
    if(w.vaultTime<VAULT_END){
      assert.ok(w.groundY+w.y>=y-.05);
      caught=true;
    }else if(caught)break;
  }
  assert.ok(caught && w.vaultEntryVerticalSpeed<0 && w.groundY===1.75);
  assert.equal(w.speed,JOG_SPEED);
});

test('one tap climbs a tall face from a standstill, light stick or descending approach',()=>{
  for(const [top, distance, tilt, pace] of [
    [tallPlatform,RADIUS,1,'jog'],
    [tallPlatform,.85,.475,'jog'],
    [scrambleDeck,.60,.25,'jog'],
    [tallPlatform,3.12,1,'jog'],
    [tallPlatform,5.5,1,'run'],
  ]){
    const speed=tilt*(pace==='run'?RUN_SPEED:JOG_SPEED);
    const w=Object.assign(runner(0,distance===RADIUS?0:speed,top===scrambleDeck?'adventure':'shooter'),{forwardMantle:1,x:top.x,z:top.front+distance});
    const surfaces=[top];
    let caught=false;
    for(let i=0;i<150;i++){
      stepWalker(w,0,-tilt,STEP,pace,i===0,Math.PI,false,[],surfaces,false,false,false,pace==='run'?'sprint':'combat');
      assert.notEqual(w.action,HANG);
      if(w.vaultTime<VAULT_END)caught=true;
      else if(caught)break;
    }
    assert.ok(caught && w.vaultTime===VAULT_END && !w.y, 'distance '+distance);
    if(distance>3)assert.ok(w.vaultEntryVerticalSpeed < -1.8);
    assert.equal(w.groundY,top.frontY);
    assert.ok(Math.abs(w.vz+speed)<.001);
  }
});

test('missing a deck leaves room to climb on one fresh tap from the floor',()=>{
  for(const index of [0,1])for(const delay of [0,12,50]){
    const top=jumpDecks[index], target=jumpDecks[index+1];
    const w=Object.assign(runner(top.frontY),{forwardMantle:1,x:top.x,z:top.back+.5});
    for(let i=0;i<80 && (w.groundY || w.y);i++)tick(w,studioGround);
    assert.ok(!w.y && !w.groundY && w.impact);
    assert.ok(w.z>=target.front+RADIUS-.001);
    for(let i=0;i<delay;i++)tick(w,studioGround);
    tick(w,studioGround,true);
    let caught=false;
    for(let i=0;i<160;i++){
      tick(w,studioGround);
      if(w.vaultTime<VAULT_END)caught=true;
      else if(caught)break;
    }
    assert.ok(caught && w.vaultTime===VAULT_END && !w.y && !w.queuedLedgeY);
    assert.equal(w.groundY,target.frontY);
    assert.equal(w.speed,RUN_SPEED);
  }
});

test('a walk-off alone, releasing the stick or crouching leaves the runner on the floor',()=>{
  for(const cancel of ['no tap','release','crouch']){
    const w=Object.assign(runner(tallPlatform.frontY),{forwardMantle:1,x:tallPlatform.x,z:tallPlatform.back+.5});
    for(let i=0;i<80 && (w.groundY || w.y);i++)tick(w,studioGround);
    tick(w,studioGround,cancel!=='no tap');
    if(cancel!=='no tap')assert.equal(w.queuedLedgeY,jumpDecks[1].frontY);
    stepWalker(w,0,cancel==='release'?0:-1,STEP,'run',false,Math.PI,cancel==='crouch',[],studioGround);
    assert.equal(w.queuedLedgeY,0);
    for(let i=0;i<90;i++){
      tick(w,studioGround);
      assert.ok(!w.groundY && !w.y && !w.action && w.vaultTime===VAULT_END);
    }
  }
});

test('a descending reach still needs a clear landing within arm span',()=>{
  const top=tallPlatform;
  const block={kind:'wall',x:top.x,z:top.front-.8,y:top.frontY,w:4,d:.25,h:2};
  for(const [distance,parts] of [[3.5,[]],[3.12,[block]]]){
    const w=Object.assign(runner(0,JOG_SPEED),{forwardMantle:1,x:top.x,z:top.front+distance});
    for(let i=0;i<100;i++){
      stepWalker(w,0,-1,STEP,'jog',i===0,Math.PI,false,parts,studioGround,false,false,false,'combat');
      assert.equal(w.vaultTime,VAULT_END);
    }
    assert.ok(!w.groundY && !w.y && w.z>top.front);
  }
});

test('a released mantle finishes in Shooter and hangs only in Adventure',()=>{
  const ledge=[deck(0,4,.67,8,1.75)];
  for(const profile of ['shooter','adventure'])for(const held of [true,false]){
    const w=runner(0,RUN_SPEED,profile);
    tick(w,ledge,true,held);
    for(let i=0;i<70;i++)stepWalker(w,0,0,STEP,'run',false,Math.PI,false,[],ledge,false,false,held,'sprint');
    if(profile==='adventure' && !held){
      assert.equal(w.action,HANG);
      for(let i=0;i<65;i++)tick(w,ledge,i===0);
    }
    assert.equal(w.action,0);
    assert.equal(w.groundY,1.75);
    assert.equal(w.vaultTime,VAULT_END);
    assert.equal(w.y,0);
  }
});
