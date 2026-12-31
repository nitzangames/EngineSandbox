import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {runnerFile} from '../src/walking/runner.js';
import {createWalkerPose} from '../src/walking/pose.js';
import {studioSoleSampler} from '../src/walking/shoes.js';
import {createWalker, stepWalker, STEP} from '../src/walking/controller.js';
import {createCover,moveInCover} from '../src/walking/cover.js';
import {createEquipment,equipmentInput,stepEquipment,shoulder,targets,weapons,PISTOL,SHOTGUN,LAUNCHER,UZI} from '../src/walking/equipment.js';
import {createDuel,canSee,stepDuel} from '../src/walking/rival.js';
import {coverArena,coverSpawn,duelParts,duelDecks,rivalSpawn,yardX as X} from '../src/walking/rivalYard.js';

test('solo cover route clears every plate from cover and the tall block shields the right lane',()=>{
  const {parts,decks,obstacles,targets:plates}=coverArena;
  const w=Object.assign(createWalker(Math.PI),{x:coverSpawn.x,z:coverSpawn.z});
  const kit=createEquipment(false,true,false,plates), input=equipmentInput();
  const c=kit.cover=createCover(obstacles,decks);
  function advance(n,action,plate){
    const aim=action==='fire',dash=action==='dash';
    for(let i=0;i<n;i++){
      input.focus=aim;
      input.fire=aim && i===n-1;
      input.swap=action==='swap' && !i;
      input.yaw=input.pitch=0;
      if(aim){
        // Follow the moving plate from the active shoulder, including
        // the lateral step that brings the weapon past the corner.
        const dx=kit.x[plate]-w.x,dz=w.z-plates[plate].z;
        const depth=Math.sqrt(dx*dx+dz*dz-shoulder*shoulder);
        input.yaw=Math.atan2(-dx,dz)+Math.atan2(shoulder*kit.side,depth);
        input.pitch=Math.atan2(1.55-plates[plate].y,depth);
      }
      moveInCover(c,w,kit,parts,decks,input.yaw,0,0,aim,(dash || action==='enter') && !i,
        false,false,false,input.swap,dash);
      stepEquipment(kit,w,input,STEP,parts,decks);
    }
    assert.ok(c.active>=0 && !c.approach && (!aim || c.ready));
  }
  advance(105,'enter');
  for(const i of [0,1,5])advance(58,'fire',i);
  assert.equal(kit.cleared,3);
  advance(58,'fire',2);
  assert.equal(kit.shots,4);
  assert.equal(kit.lit[2],0);
  assert.ok(Math.abs(kit.endZ[0]-decks[1].front)<.1);
  advance(66,'tuck');
  advance(220,'dash');
  assert.ok(!c.low);
  advance(135,'swap');
  advance(115,'fire',2);
  assert.equal(kit.lit[2],1);
  advance(88,'tuck');
  advance(135,'swap');
  advance(226,'dash');
  assert.ok(c.low);
  for(const i of [4,3])advance(101,'fire',i);
  assert.equal(kit.cleared,plates.length);
});

function setup(x=0,z=rivalSpawn.z,yaw=0){
  const w=Object.assign(createWalker(yaw+Math.PI),{x:X+x,z});
  const kit=createEquipment(false,true),input=equipmentInput(),d=createDuel(w,kit);
  const c=kit.cover,r=d.rival;
  function advance(n,{toggle=false,aim=false,fire=false,side=0,forward=0,back=false,jump=false,swap=false,live=false,held=false,look=yaw}={}){
    for(let i=0;i<n;i++){
      if(!i)yaw=look;
      input.yaw=yaw;input.focus=aim;input.swap=swap && !i;input.fire=fire && !i;
      const peek=aim || (c.active<0 && (input.fire || kit.request>0));
      const moving=moveInCover(c,w,kit,duelParts,duelDecks,yaw,side,back?-1:forward,peek,
        toggle && !i,jump && !i,jump,false,input.swap,held);
      if(moving)yaw+=c.align;
      else stepWalker(w,0,0,STEP,'jog',jump && !i,yaw+Math.PI,false,duelParts,duelDecks,false,false,jump);
      stepEquipment(kit,w,input,STEP,duelParts,duelDecks);
      if(live)stepDuel(d,w,kit,true);
    }
  }
  return {c,w,kit,r,d,input,advance};
}

test('cover follows all four deck faces and rejects rails, jumps and upper floors',()=>{
  const block=duelDecks[1];
  for(const [nx,nz] of [[1,0],[-1,0],[0,-1],[0,1]]){
    const {advance,c,w}=setup(5.6+nx*2.5,1.9+nz*2.8,Math.atan2(nx,nz));
    advance(40,{toggle:true});
    const f=c.faces[c.active];
    assert.ok(f && f.nx===nx && f.nz===nz && !f.low && !c.approach);
    assert.ok(Math.abs((w.x-f.x)*nx+(w.z-f.z)*nz-.59)<.02);
  }
  assert.equal(createCover(duelParts.filter(p=>p.kind==='rail'),[]).faces.length,0);
  for(const props of [{y:.2},{groundY:block.frontY}]){
    const {w,c,advance}=setup();
    Object.assign(w,props);advance(1,{toggle:true});
    assert.equal(c.active,-1);
  }
});

test('low cover blocks sight, exposes the body before shooting and returns to the tuck',()=>{
  const {advance,c,r,w,kit}=setup();
  advance(115,{toggle:true});
  assert.ok(c.low && w.crouch>.95 && !c.approach);
  r.x=w.x+shoulder;r.z=-3;
  assert.ok(!canSee(r,w,true));
  advance(9,{aim:true,fire:true});
  assert.ok(!c.ready && !kit.shots && kit.target===-1);
  advance(24,{aim:true});
  assert.ok(c.ready && canSee(r,w,true));
  assert.equal(kit.shots,1);
  assert.equal(kit.hits,1);
  advance(24);
  assert.ok(w.crouch>.95 && !canSee(r,w,true));
  const x=w.x;
  advance(230,{side:-1});
  assert.ok(w.x<x-1.8 && w.x>x-2 && !c.ready && !w.speed);
  advance(1,{back:true});
  assert.equal(c.active,-1);
});

test('a short shuffle turns in cover before the midpoint and retains the last direction',()=>{
  for(const [x,initial] of [[0,1],[3.25,-1]]){
    const {c,w,advance}=setup(x);
    advance(115,{toggle:true});
    const face=c.active,z=w.z;
    assert.ok(face>=0 && initial*Math.sin(w.yaw)>.97);
    for(const side of [-initial,initial]){
      const phase=w.phase;
      advance(12,{side});
      assert.ok(w.phase-phase<.4,'a pivot should not cycle the walk in place');
      advance(32,{side:.05}); // small stick drift after release
      assert.ok(side*Math.sin(w.yaw)>.97);
      assert.ok(c.active===face && c.u*initial>0 && c.edge===initial);
      assert.ok(Math.abs(w.z-z)<.03 && !c.aiming && !c.ready);
      assert.equal(w.crouch,c.low ? 1 : 0);
    }
  }
});

test('corner peeks step out on the selected shoulder and restore the entry side',()=>{
  const {advance,c,kit,w,r}=setup(3.25);
  advance(105,{toggle:true});
  assert.ok(!c.low && !c.approach && c.edge===-1);
  for(const edge of [-1,1]){
    if(edge===1)advance(120,{swap:true});
    const start=w.x,shots=kit.shots;
    assert.equal(kit.side,edge);
    advance(20,{aim:true,fire:true});
    assert.ok(!c.ready && kit.shots===shots);
    advance(46,{aim:true});
    assert.ok(c.ready && (w.x-start)*edge>.89);
    assert.equal(kit.shots,shots+1);
    // The next deck still stops a shot after clearing our own corner.
    if(edge===-1){
      r.x=w.x-shoulder;r.z=-13;
      advance(24,{aim:true});
      assert.notEqual(kit.target,targets.length);
      advance(1,{aim:true,fire:true});
      assert.ok(kit.endZ[0]>r.z && kit.endZ[0]<-9);
    }
    advance(58);
    assert.ok(Math.abs(w.x-start)<.03 && !c.ready);
  }
  advance(1,{toggle:true});
  assert.equal(c.active,-1);
  assert.equal(kit.side,1);
});

test('each clear corner follows its solid once, even with forward held through arrival',()=>{
  const {c:map}=setup();
  let turned=0,blocked=0;
  for(const [i,f] of map.faces.entries())for(const side of [-1,1]){
    const u=side*(f.half-.48);
    const x=f.x+.59*f.nx+u*f.nz,z=f.z+.59*f.nz-u*f.nx;
    const {advance,c,w,kit}=setup(x-X,z,Math.atan2(f.nx,f.nz));
    advance(72,{toggle:true});
    assert.equal(c.active,i);
    const next=c.corner;
    if(next<0){
      advance(120,{forward:1});
      assert.equal(c.active,i);
      assert.ok(!c.turn && Math.hypot(w.x-x,w.z-z)<.03);
      blocked++;
      continue;
    }
    const n=c.faces[next];
    assert.equal(n.block,f.block);
    assert.ok(n.nx===side*f.nz && n.nz===-side*f.nx);
    let pan=0;
    for(let step=0;step<146;step++){
      const px=w.x,pz=w.z;
      advance(1,{forward:1});
      if(!step)assert.equal(c.turn,side);
      assert.ok(c.active===i || c.active===next);
      assert.ok(!c.ready && !c.aiming && !c.dashing && !w.action && !w.y);
      assert.ok(!c.turn || c.target<0);
      assert.equal(w.crouch,f.low ? 1 : 0);
      assert.ok(kit.carry.brace===1 && Math.hypot(px-w.x,pz-w.z)<.034);
      assert.ok(Math.abs(c.align)<.045);
      pan+=c.align;
      for(const b of c.bounds)assert.ok(Math.abs(w.x-b.x)>=b.w/2+.369 || Math.abs(w.z-b.z)>=b.d/2+.369);
    }
    assert.ok(c.active===next && !c.turn && !w.speed);
    assert.ok(c.edge===-side && c.facing===side);
    assert.ok(Math.abs(pan-side*Math.PI/2)<1e-6);
    assert.ok(Math.abs((w.x-n.x)*n.nx+(w.z-n.z)*n.nz-.59)<.025);
    assert.ok(Math.abs((w.x-n.x)*n.nz-(w.z-n.z)*n.nx+side*(n.half-.48))<.025);
    turned++;
  }
  assert.equal(turned,92);
  assert.equal(blocked,4);
});

test('a forward tap turns back, ignores a mid-turn shot and restores peeking on the new face',()=>{
  for(const x of [0,3.25]){
    const {advance,c,kit,w}=setup(x);
    advance(120,{toggle:true});
    const start=c.active,next=c.corner,px=w.x,pz=w.z;
    advance(1,{forward:1});
    advance(22);
    advance(1,{fire:true});
    advance(100);
    assert.ok(c.active===next && !c.turn && !kit.shots && !kit.blindRequest && !kit.request);
    advance(76,{aim:true,fire:true});
    assert.ok(c.ready && kit.carry.focus===1 && kit.shots===1);
    advance(64);
    assert.equal(c.corner,start);
    advance(1,{forward:1});
    advance(130);
    assert.ok(c.active===start && Math.hypot(px-w.x,pz-w.z)<.035);
    // A tall corner needs a pivot back to the outside arm before lifting.
    advance(40,{fire:true});
    assert.equal(kit.shots,2);
  }
});

test('cornering respects a blocked bend, an inward shuffle, aim, cancellation and reset',()=>{
  const {advance,c,w}=setup();
  advance(120,{toggle:true});
  const start=c.active,f=c.faces[start];
  c.bounds.push({x:f.x+f.half+.52,z:f.z+.48,w:.11,d:.11});
  advance(36,{forward:1});
  assert.ok(c.active===start && c.corner<0 && !c.turn);
  c.bounds.pop();
  advance(8,{side:-1,forward:1});
  assert.ok(!c.turn && w.crouch===1);
  advance(22,{aim:true,forward:1});
  assert.ok(!c.turn && c.ready);
  for(const cancel of [{back:true},{toggle:true},{jump:true},null]){
    const {advance,c,d,kit}=setup(3.25);
    advance(120,{toggle:true});
    advance(36,{forward:1});
    assert.ok(c.turn && c.phase>.25 && kit.carry.corner>.5);
    if(cancel)advance(1,cancel);
    else d.reset();
    assert.ok(c.active<0 && c.corner<0 && !c.turn && !c.align && !c.phase);
    assert.ok(!kit.carry.corner && !kit.request && !kit.blindTime);
  }
});

test('the lowered weapon previews the blind ray without a lift, shot or target lock',()=>{
  for(const x of [0,3.25]){
    const {advance,w,c,kit,r}=setup(x);
    const a=kit.carry;
    assert.ok(!a.sight);
    advance(120,{toggle:true});
    assert.ok(a.sight && !a.blind && !kit.blindTime && !kit.shots && !kit.blocked);
    if(!c.low){
      const face=c.faces[c.active];
      assert.ok((a.sightX-face.x)*c.edge>face.half,'preview must start outside the selected end');
    }
    const oldX=a.sightX;
    advance(1,{look:.2});
    assert.ok(a.sight && a.sightX<oldX-1 && kit.target===-1);
    advance(1,{look:Math.PI});
    assert.ok(kit.blocked && a.sight && !kit.blindRequest);
    advance(2,{look:0});
    r.x=a.sightX;r.z=w.z-3;
    advance(25);
    assert.ok(a.sight && !kit.blocked && Math.abs(a.sightZ-r.z)<.32 && !kit.shots && kit.target===-1);
    advance(55,{aim:true});
    assert.ok(!a.sight && c.ready);
    advance(60);
    assert.ok(a.sight && !kit.shots);
    advance(1,{back:true});
    assert.ok(!a.sight);
  }
});

test('blind fire can hit over the lip without lifting the head or granting a target lock',()=>{
  const {advance,w,r,c,kit}=setup();
  advance(120,{toggle:true});
  r.x=w.x+.46;r.z=-3.5;
  assert.ok(!canSee(r,w,true));
  advance(7,{fire:true});
  assert.ok(c.blind && kit.carry.blind>0 && !kit.shots);
  advance(9);
  assert.ok(!c.ready && !c.aiming && w.crouch===1 && !canSee(r,w,true));
  assert.equal(kit.shots,1);
  assert.equal(kit.hits,1);
  assert.ok(kit.carry.focus===0 && kit.target===-1);
  advance(30);
  assert.ok(kit.carry.sight && !kit.blindTime && !kit.carry.blind && !c.blind);
});

test('blind bursts clear either edge, keep the capsule tucked and stop on release',()=>{
  for(const side of [-1,1]){
    const {advance,w,c,kit,input}=setup(3.25);
    input.slot=2;
    advance(120,{toggle:true});
    if(side===1)advance(130,{side:1});
    advance(36);
    const face=c.faces[c.active];
    input.held=true;
    advance(55,{fire:true});
    assert.ok(kit.shots>=3 && c.blind && !c.aiming && !c.ready);
    assert.ok((w.x-face.x)*side<face.half-.33);
    assert.ok((w.x+kit.carry.blindX-face.x)*side>face.half+.11);
    const count=kit.shots;
    input.held=false;
    advance(32);
    assert.equal(kit.shots,count);
    assert.ok(!kit.carry.blind && !kit.carry.focus);
    assert.equal(kit.ammo[2],40-count);
  }
});

test('blind fire respects obstructions, interruption, weapon changes and reset',()=>{
  const {advance,w,c,r,kit,input,d}=setup();
  advance(120,{toggle:true});
  advance(18,{look:Math.PI,fire:true});
  assert.ok(kit.blocked && !kit.shots);
  advance(32,{look:0});
  assert.ok(!kit.blocked && !kit.shots);
  // A second deck across the lane must still catch a shot past our lip.
  r.x=w.x+.85;r.z=-15;
  advance(20,{fire:true});
  assert.ok(kit.shots===1 && kit.hits===0 && kit.endZ[0]>r.z);
  advance(30);advance(4,{fire:true});input.slot=2;advance(46);
  assert.ok(!kit.carry.blind && kit.shots===1);
  advance(5,{fire:true});advance(1,{toggle:true});advance(35);
  assert.ok(c.active===-1 && !kit.blindRequest && kit.shots===1);
  d.reset();
  assert.ok(!kit.blindTime && !kit.blocked && !kit.previous.blind && !kit.shots);
});

test('a dash rounds the starting wall at sprint speed and settles on the marked face',()=>{
  for(const x of [0,3.25]){
    const {w,c,advance,kit}=setup(x);
    advance(120,{toggle:true});
    assert.ok(c.target>=0 && c.bends===2);
    const to=c.target,tx=c.tx,tz=c.tz;
    advance(8,{toggle:true,held:true});
    assert.ok(!c.dashing && c.hold>0);
    advance(8,{held:true,look:.32});
    assert.ok(c.dashing && c.target===to,'lock the marked stance during the press');
    let speed=0,skid=false;
    for(let i=0;i<190;i++){
      const px=w.x,pz=w.z;
      advance(1,{held:true});
      speed=Math.max(speed,w.speed);
      assert.ok(Math.hypot(w.x-px,w.z-pz)<.097);
      if(c.dashing){
        assert.ok(!c.ready && !kit.shots && !w.action && !w.y);
        for(const b of c.bounds)assert.ok(Math.abs(w.x-b.x)>=b.w/2+.369 || Math.abs(w.z-b.z)>=b.d/2+.369);
        if(c.skid && w.crouch>.7 && w.speed>1)skid=true;
      }
    }
    assert.ok(speed>5 && c.active===to && !c.dashing && !c.hold);
    assert.ok(Math.hypot(w.x-tx,w.z-tz)<.035 && w.speed<.15);
    assert.equal(skid,c.low);
    assert.equal(c.low,w.crouch>.95);
    advance(4);
    assert.equal(c.active,to,'release after a dash stays attached');
    advance(60,{aim:true});
    assert.ok(c.ready && kit.carry.focus===1);
  }
});

test('a short tap leaves, a dash can be interrupted and restart clears its destination',()=>{
  for(const cancel of [{toggle:true},{back:true},{aim:true},{jump:true}]){
    const {c,w,d,advance}=setup();
    advance(120,{toggle:true});
    advance(30,{toggle:true,held:true});
    advance(25);
    assert.ok(c.dashing);
    const x=w.x,z=w.z;
    advance(1,cancel);
    assert.ok(c.active<0 && c.target<0 && !c.dashing && !c.hold && Math.hypot(w.x-x,w.z-z)<.11);
    d.reset();
    assert.ok(!c.skid && c.target<0);
  }
  const {c,advance,d,kit}=setup();
  advance(120,{toggle:true});
  advance(6,{toggle:true,held:true});
  advance(1);
  assert.equal(c.active,-1);
  advance(90,{toggle:true});
  advance(40,{toggle:true,held:true});
  assert.ok(c.dashing);
  d.reset();
  assert.ok(c.target<0 && c.active<0 && !c.dashing && !kit.carry.dash && !kit.previous.dash);
});

test('a blocked lane offers no dash and a long hold cannot send the runner out of cover',()=>{
  const {advance,c,w}=setup();
  advance(120,{toggle:true});
  const id=c.active,x=w.x,z=w.z;
  // An unbroken low rail crosses both exits. It cannot be a destination.
  c.bounds.push({x:X,z:3.9,w:24,d:.2});
  advance(2);
  assert.equal(c.target,-1);
  advance(32,{toggle:true,held:true});advance(4);
  assert.ok(c.active===id && !c.dashing && Math.hypot(w.x-x,w.z-z)<.025);
});

async function coverRig(){
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const motions=await Promise.all(['walk','jog','run','jump',
    'leap','strafe-left','strafe-right','backpedal'].map(name=>loadWalkerRig({path:'public/characters/'+name+'.glb'})));
  return {studio,clips:motions.flatMap(m=>m.animations)};
}

test('over low cover either hand can raise the pistol while the free palm braces the wall',async()=>{
  const {studio,clips}=await coverRig();
  for(const facing of [1,-1])for(const side of [1,-1]){
    const {c,w,kit,input,advance}=setup();
    input.slot=PISTOL;
    const model=clone(studio.scene);
    const actor=createWalkerPose(model,studio.animations,clips);
    const pos=(name)=>model.getObjectByName(name).getWorldPosition(new Vector3());
    const fire=side===1?'R':'L', free=side===1?'L':'R';
    let lastFire=pos('forearm_'+fire),lastFree=pos('forearm_'+free);
    for(let i=0;i<266;i++){
      advance(1,{toggle:!i,side:facing<0 && i>=116 && i<161?-1:0,swap:side<0 && i===168,fire:i===207});
      actor.pose(w,STEP,duelDecks,kit.carry);
      if(i<206)continue;
      const elbow=pos('forearm_'+fire),brace=pos('forearm_'+free);
      if(i>206){
        assert.ok(lastFire.distanceTo(elbow)<.24 && lastFree.distanceTo(brace)<.24,'elbow flip at '+i);
        assert.ok(brace.z>duelDecks[4].front+.05,'elbow in wall at '+i);
      }
      lastFire=elbow;lastFree=brace;
      if(!kit.carry.flash)continue;
      assert.equal(c.facing,facing);
      assert.equal(kit.carry.side,side);
      const wrist=pos('hand_'+fire),palm=pos('middle_01_'+fire).sub(wrist);
      assert.ok(wrist.clone().sub(elbow).angleTo(palm)<.85,'folded firing wrist');
      assert.ok((wrist.x-pos('head').x)*side>.19,'gun behind head');
      const hand=pos('hand_'+free),gap=hand.z-duelDecks[4].front;
      assert.ok(gap>0 && gap<.05 && pos('middle_03_'+free).y>hand.y+.14,'missing wall contact');
      const local=actor.grip.rotation.clone().invert();
      const finger=pos('index_03_'+fire).sub(actor.grip.position).applyQuaternion(local);
      const thumb=pos('thumb_03_'+fire).sub(actor.grip.position).applyQuaternion(local);
      assert.ok(finger.z<-.025 && finger.y>0 && thumb.x*side<-.02 && thumb.z>.025,'lost grip');
    }
    assert.equal(kit.shots,1);
    assert.equal(kit.carry.blind,0);
  }
});

test('a gun held in both hands goes over low cover beside the head, with the body turned under it',async()=>{
  const {studio,clips}=await coverRig();
  const bones=['upperarm_L','forearm_L','upperarm_R','forearm_R'];
  for(const spec of weapons)for(const facing of [1,-1])for(const side of [1,-1]){
    if(spec.id===PISTOL)continue;
    const {c,w,kit,input,advance}=setup();
    input.slot=spec.id;
    const model=clone(studio.scene);
    const actor=createWalkerPose(model,studio.animations,clips);
    const bone=name=>model.getObjectByName(name);
    const pos=name=>bone(name).getWorldPosition(new Vector3());
    const across=(a,b)=>{const v=pos(b+'_R').sub(pos(a+'_L'));return Math.atan2(v.x,v.z);};
    const last=bones.map(()=>new Quaternion()),q=new Quaternion();
    const free=side===1?'L':'R', name=[spec.name,facing,side].join(' ');
    let up=0;
    for(let i=0;i<285;i++){
      advance(1,{toggle:!i,side:facing<0 && i>=116 && i<161?-1:0,swap:side<0 && i===168,fire:i>=207 && i<243});
      actor.pose(w,STEP,duelDecks,kit.carry);
      const grip=actor.grip,a=kit.carry;
      const at=(x,y,z)=>new Vector3(x,y,z).applyQuaternion(grip.rotation).add(grip.position);
      const steps=bones.map((b,j)=>{const step=bone(b).getWorldQuaternion(q).angleTo(last[j]);last[j].copy(q);return step;});
      if(i<207)continue;
      assert.equal(c.facing,facing);
      assert.equal(a.side,side);
      // The arms swing up and back in one motion, and the gun passes round the
      // head. A launcher takes its own way back, to be loaded.
      assert.ok(Math.max(...steps)<.88,'arm jump '+Math.max(...steps).toFixed(2)+' '+name+' at '+i);
      const head=bone('head'),skull=new Vector3(0,.115,.01).applyQuaternion(head.getWorldQuaternion(q)).add(pos('head'));
      const stock=at(0,spec.height,spec.id===UZI?.12:.34),barrel=at(0,spec.height,-.35).sub(stock);
      const along=Math.max(0,Math.min(1,skull.clone().sub(stock).dot(barrel)/barrel.lengthSq()));
      if(a.blind)assert.ok(stock.addScaledVector(barrel,along).distanceTo(skull)>.12,'gun in the head '+name+' at '+i);
      if(a.blind<1){up=0;continue;}
      if(++up<6)continue;
      // The hips come round with the chest, so the waist never wrings.
      const waist=across('upperarm','upperarm')-across('thigh','thigh');
      const twist=Math.abs(Math.atan2(Math.sin(waist),Math.cos(waist)));
      assert.ok(twist<.95,'wrung waist '+twist.toFixed(2)+' '+name);
      assert.ok((grip.position.x-skull.x)*side>.14,'gun over the head '+name);
      if(spec.id===LAUNCHER)continue;
      // The thumb closes on the near side of the fore-end, the fingers on the far one.
      const local=grip.rotation.clone().invert();
      const tip=finger=>pos(finger+'_03_'+free).sub(grip.position).applyQuaternion(local);
      const thumb=tip('thumb'),middle=tip('middle');
      assert.ok(thumb.x*side<-.025 && middle.x*side>.025,'open hand '+name);
      assert.ok(Math.min(thumb.y,middle.y)>spec.height-(spec.id===SHOTGUN?.08:.055),'low hand '+name);
    }
    assert.ok(kit.shots>0 && kit.carry.blind===0,name);
  }
});

test('cover keeps a shoe planted and both wrists on their contacts through turns, peeks and blind shots',async()=>{
  const {studio,clips}=await coverRig();
  for(const high of [false,true])for(const spec of weapons){
    const {c,w,kit,input,advance}=setup(high?3.25:0);
    input.slot=spec.id;
    const model=clone(studio.scene);
    const soles=[studioSoleSampler(model,'L'),studioSoleSampler(model,'R')];
    const actor=createWalkerPose(model,studio.animations,clips);
    const hands=['hand_L','hand_R'].map(name=>model.getObjectByName(name));
    const toes=[new Vector3(),new Vector3()],point=new Vector3();
    const deck=duelDecks[high?1:4];
    let turned=false;
    for(let i=0;i<653;i++){
      const direction=high?1:-1;
      const side=i>=125 && i<192 ? direction : i>=218 && i<280 ? -direction : 0;
      advance(1,{toggle:!i,side,aim:i>=310 && i<356,fire:i===425,forward:i>=515?1:0});
      if(c.turn)turned=true;
      actor.pose(w,STEP,duelDecks,kit.carry);
      if(c.approach)continue;
      const frame=spec.name+' '+(high?'tall':'low')+' frame '+i;
      const grip=actor.grip;
      if(kit.carry.draw===1){
        for(const [j,hand] of hands.entries()){
          assert.ok(hand.getWorldPosition(point).distanceTo(grip.sockets[j])<.001,'wrist slip '+frame);
        }
        point.set(0,spec.height,-spec.tip).applyQuaternion(grip.rotation).add(grip.position);
        assert.ok(point.y>deck.frontY || point.z>deck.front || Math.abs(point.x-deck.x)>deck.w/2,'buried muzzle '+frame);
      }
      let drift=Infinity;
      for(const [j,foot] of actor.feet.entries()){
        foot.toe.getWorldPosition(point);
        drift=Math.min(drift,toes[j].distanceTo(point));
        toes[j].copy(point);
      }
      if(i>=120){
        assert.ok(drift<.016,'both shoes slid '+frame);
        assert.ok(Math.abs(Math.min(soles[0](),soles[1]()))<.016,'ground contact '+frame);
      }
      if(i===120){
        assert.ok(toes[0].distanceTo(toes[1])>.38,'narrow stance '+frame);
        const y=model.getObjectByName('head').getWorldPosition(point).y;
        assert.ok(high ? y>1.36 && y<1.55 : y<1.18,'tuck '+frame);
      }
      if(i===355)assert.ok(c.ready && kit.carry.focus===1);
      if(kit.carry.flash>0){
        const a=kit.carry;
        assert.ok(c.blind && !c.ready && a.blind===1,'exposed during blind shot '+frame);
        point.set(spec.id===LAUNCHER ? .042*a.side : 0,spec.height,0).applyQuaternion(grip.rotation).add(grip.position);
        assert.ok(Math.hypot(point.x-w.x-a.blindX,point.y-a.blindY,point.z-w.z-a.blindZ)<.03,'barrel drift '+frame);
        assert.ok(high ? Math.abs(point.x-deck.x)>deck.w/2 : point.y>deck.frontY,'blocked barrel '+frame);
      }
    }
    assert.ok(turned && !c.turn && c.active>=0 && c.faces[c.active].nx!==0,'missed corner '+spec.name);
    assert.equal(kit.shots,1,spec.name+' blind shot');
    advance(24,{back:true});
    assert.equal(kit.carry.brace,0);
    assert.equal(kit.carry.peek,0);
  }
});

test('jump hands low and high cover to the regular climb probes',()=>{
  for(const [x,y] of [[0,1.39],[3.25,1.92]]){
    const {c,w,advance}=setup(x);
    advance(112,{toggle:true});
    advance(165,{jump:true});
    assert.ok(c.active<0 && Math.abs(w.groundY-y)<.01 && !w.action);
  }
});

test('losing sight behind the block gives a short peek window without tracking or immunity',()=>{
  const {advance,d,w,c,kit}=setup();
  advance(110,{toggle:true,live:true});
  assert.ok(!d.sees && d.watch>0 && !d.shots);
  const last=d.lastX;
  advance(28,{side:-1,live:true});
  assert.ok(w.x<last-.2 && d.lastX===last);
  advance(250,{live:true});
  assert.ok(d.sees && d.hp<100);
  d.reset();
  assert.ok(c.active<0 && !kit.request && !kit.carry.brace && !d.watch);
});

test('rising from the low kneel to aim brings the rear shoe in under the hips',async()=>{
  const {studio,clips}=await coverRig();
  const {w,kit,input,advance}=setup();
  input.slot=PISTOL;
  const model=clone(studio.scene);
  const actor=createWalkerPose(model,studio.animations,clips);
  const at=name=>model.getObjectByName(name).getWorldPosition(new Vector3());
  // A short shuffle and a shot first leave the front shoe's turn next.
  for(let i=0;i<222;i++){
    advance(1,{toggle:!i,side:i>=119 && i<133?-1:0,fire:i===170});
    actor.pose(w,STEP,duelDecks,kit.carry);
  }
  assert.ok(w.crouch>.95 && !w.speed,'not kneeling');
  let widest=0,last=at('hips').y;
  const from=last;
  for(let i=0;i<24;i++){
    advance(1,{aim:true});
    actor.pose(w,STEP,duelDecks,kit.carry);
    const hips=at('hips');
    assert.ok(hips.y>last-.008,'hips hitched at '+i+' '+(hips.y-last));
    last=hips.y;
    for(const name of ['foot_L','foot_R']){
      const foot=at(name);
      widest=Math.max(widest,Math.hypot(foot.x-hips.x,foot.z-hips.z));
    }
  }
  assert.ok(last>from+.2,'did not rise');
  assert.ok(widest<.56,'side split '+widest);
});
