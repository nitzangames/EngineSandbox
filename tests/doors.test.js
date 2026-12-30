import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {runnerFile} from '../src/walking/runner.js';
import {createWalkerPose,createDummyPose} from '../src/walking/pose.js';
import {createWalker,stepWalker,STEP} from '../src/walking/controller.js';
import {createDoors,doorway,nearbyDoor,resetDoors,shopParts,stepDoors,studioShops} from '../src/shops.js';
import {createDoorAction,stepDoorAction,useDoor} from '../src/walking/doorInteraction.js';
import {allowedTravel,insidePart,RADIUS,viewDistance} from '../src/walking/course.js';
import {obstruction} from '../src/walking/equipment.js';

const shops=studioShops();
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,actual+' != '+expected);
const duration=Math.ceil(doorway.seconds/STEP);

test('a sliding opening grows from the centre, reverses mid-travel and resets per game',()=>{
  const d=createDoors([shops[1]]),other=createDoors([shops[1]]);
  const {x,y,z}=d.entries[0];
  const ray=(offset)=>obstruction(x+offset,y+1.3,z+1,0,0,-1,4,d.panels,[]);
  close(ray(0),1-doorway.depth/2);
  d.target[0]=1;
  for(let n=0;n<duration/2;n++)stepDoors(d,x,y,z+1,STEP);
  const travel=d.travel[0];
  assert.ok(travel>.45 && travel<.55 && d.previous[0]<travel);
  close(ray(.3),4);
  close(ray(.65),1-doorway.depth/2);
  assert.equal(other.travel[0],0);
  assert.notEqual(other.panels[0].x,d.panels[0].x);
  d.target[0]=0;
  stepDoors(d,x,y,z+1,STEP);
  assert.equal(d.previous[0],travel);
  assert.ok(d.travel[0]<travel);
  resetDoors(d);
  assert.deepEqual(d,other);
  close(ray(.3),1-doorway.depth/2);
});

test('a closing pair reverses if the runner steps into the opening',()=>{
  const d=createDoors(shops),e=d.entries[0];
  d.target[0]=1;
  for(let j=0;j<duration;j++)stepDoors(d,e.x,e.y,e.z-1,STEP);
  d.target[0]=0;
  for(let j=0;j<8;j++)stepDoors(d,e.x,e.y,e.z-1,STEP);
  assert.ok(d.travel[0]<1 && d.travel[0]>.7);
  for(let j=0;j<9;j++)stepDoors(d,e.x,e.y,e.z,STEP);
  assert.equal(d.travel[0],1);
  assert.equal(d.target[0],1);
  assert.equal(nearbyDoor(d,e.x,e.y+4,e.z),-1);
  assert.equal(nearbyDoor(d,e.x+2,e.y,e.z),-1);
});

test('sprinting from either end stops at each leaf, passes the threshold and stops at the opposite doors',()=>{
  for(const [index,s] of shops.entries())for(const [end,e] of s.entrances.entries()){
    const d=createDoors(shops),sign=e.normal,parts=[...shops.flatMap(shopParts),...d.panels];
    const w=createWalker(Math.atan2(0,-sign));
    w.cameraSprint=w.forwardMantle=1;
    w.x=e.x;w.z=e.z+sign*1.8;
    const run=(n)=>{
      for(let j=0;j<n;j++){
        stepDoors(d,w.x,w.y,w.z,STEP);
        stepWalker(w,0,-sign,STEP,'run',false,undefined,false,parts,[]);
      }
    };
    run(65);
    close(w.z,e.z+sign*(RADIUS+doorway.depth/2));
    d.target[nearbyDoor(d,w.x,w.y,w.z)]=1;
    run(duration+24);
    assert.equal(d.travel[index*2+end],1);
    assert.ok((e.z-w.z)*sign>1);
    close(w.y,s.y);
    run(250);
    const opposite=s.entrances[1-end];
    close(w.z,opposite.z+sign*(RADIUS+doorway.depth/2));
    d.target[nearbyDoor(d,w.x,w.y,w.z)]=1;
    run(duration+28);
    assert.ok((opposite.z-w.z)*sign>1);
    close(w.y,0);
  }
});

test('studio camera and shots stay on the correct side of walls, frames, blocks and moving panels',()=>{
  const s=shops[0],d=createDoors([s]),parts=[...shopParts(s),...d.panels];
  const z=s.entrances[0].z;
  const ray=(x,y)=>obstruction(x,y,z+1,0,0,-1,6,parts,[]);
  const camera=()=>viewDistance(0,1.5,z-1,0,0,1,4,parts,[],true);
  assert.ok(camera()<1);
  close(ray(0,1.3),1-doorway.depth/2);
  d.target[0]=1;
  for(let j=0;j<duration;j++)stepDoors(d,0,0,z-1,STEP);
  close(camera(),4);
  close(ray(0,1.3),6);
  assert.ok(ray(0,2.65)<1 && ray(2.6,1.5)<1 && ray(.92,1.5)<1);
  assert.ok(obstruction(0,.8,s.z,1,0,0,6,parts,[])<2);
});

test('both entrances push away from either approach, keeping their pivots on reversal',()=>{
  for(const i of [0,1])for(const sign of [-1,1]){
    const d=createDoors(shops),e=d.entries[i],leaf=d.panels[2*i+1];
    const step=(n,side)=>{for(let j=0;j<n;j++)stepDoors(d,e.x,e.y,e.z+side*1.6,STEP);};
    d.target[i]=1;
    step(18,sign);
    assert.equal(d.direction[i],-sign);
    const {c,s}=leaf.orientation;
    close(leaf.x+c*leaf.w/2,e.x+doorway.width/2);
    close(leaf.z-s*leaf.w/2,e.z);
    // A ray along the face normal hits the angled panel, from both sides.
    close(obstruction(leaf.x+s,1.2,leaf.z+c,-s,0,-c,3,[leaf],[]),1-doorway.depth/2);
    const at=leaf.z;
    d.target[i]=0;step(4,-sign);
    assert.ok((leaf.z-at)*sign>0 && (leaf.z-e.z)*sign<0);
    d.target[i]=1;step(duration,-sign);
    close(leaf.z,e.z-sign*doorway.width/4);
    close(leaf.x,e.x+doorway.width/2);
    const z=e.z-sign*.7;
    close(obstruction(e.x,1.2,z,1,0,0,2,d.panels,[]),doorway.width/2-doorway.depth/2);
    assert.ok(viewDistance(e.x,1.2,z,1,0,0,3,d.panels,[],true)<.8);
    const stop=allowedTravel(e.x,e.x+2,z,1.88,true,d.panels);
    close(stop,e.x+doorway.width/2-doorway.depth/2-RADIUS);
    close(allowedTravel(stop,e.x,z,1.88,true,d.panels),e.x);
    d.target[i]=0;step(duration,-sign);
    assert.equal(d.travel[i],0);
    d.target[i]=1;step(duration,-sign);
    assert.equal(d.direction[i],sign);
    close(leaf.z,e.z+sign*doorway.width/4);
  }
});

test('a sweeping leaf waits before hitting a bystander and reopens on an obstructed close',()=>{
  const d=createDoors(shops),e=d.entries[0];
  d.target[0]=1;
  stepDoors(d,e.x,0,e.z+1,STEP);
  for(let n=0;n<duration;n++)stepDoors(d,e.x+.36,0,e.z-.72,STEP);
  assert.ok(d.travel[0]>0 && d.travel[0]<1);
  for(let n=0;n<duration;n++)stepDoors(d,e.x,0,e.z-1.6,STEP);
  assert.equal(d.travel[0],1);
  d.target[0]=0;
  for(let n=0;n<duration;n++)stepDoors(d,e.x+.32,0,e.z-.66,STEP);
  assert.equal(d.target[0],1);
  assert.equal(d.travel[0],1);
});

test('fully retracted sliders have no visible or collidable width',()=>{
  const d=createDoors([shops[1]]),e=d.entries[0];
  d.target[0]=1;
  for(let n=0;n<duration;n++)stepDoors(d,e.x,0,e.z+1,STEP);
  assert.equal(d.panels[0].w,0);
  close(obstruction(e.x-doorway.width/2,1,e.z+1,0,0,-1,4,d.panels,[]),4);
});

test('a single door has one full-width leaf, a fixed pivot and no invisible second panel',()=>{
  const d=createDoors([shops[2],shops[0]]),e=d.entries[1],p=d.panels[e.first];
  assert.equal(d.panels.length,6);
  assert.equal(e.count,1);
  assert.equal(d.entries[2].first,2);
  close(p.w,e.opening);
  const ray=()=>obstruction(e.x+.1,e.y+1.2,e.z-1,0,0,1,4,d.panels,[]);
  close(ray(),1-doorway.depth/2);
  d.target[1]=1;
  for(let j=0;j<duration;j++){
    stepDoors(d,e.x,e.y,e.z-1,STEP);
    close(p.x-p.orientation.c*p.w/2,e.x-e.opening/2);
    close(p.z+p.orientation.s*p.w/2,e.z);
  }
  close(ray(),4);
  assert.equal(d.direction[1],1);
  close(d.panels[d.entries[2].first].w,doorway.width/2);
});

test('walking and running approaches plant before contact and resume on held input',()=>{
  for(const shop of shops)for(const sign of [1,-1])for(const pace of ['walk','run'])
    for(const distance of [1.7,.44]){
      const d=createDoors([shop]),e=d.entries[0],a=createDoorAction(),parts=[...shopParts(shop),...d.panels];
      const w=createWalker(sign>0?Math.PI:0);
      w.cameraSprint=w.forwardMantle=1;
      w.x=e.x;w.z=e.z+sign*4;
      const walk=()=>stepWalker(w,0,-sign,STEP,pace,false,w.yaw,false,parts,[],false,false,false,'adventure');
      for(let n=0;n<240 && sign*(w.z-e.z)>distance;n++)walk();
      if(distance>1)assert.ok(w.speed>(pace==='run'?3:1));
      useDoor(a,d,0,w);
      let touch=false,retreat=false;
      for(let n=0;n<190;n++){
        const last=w.z;
        if(!stepDoorAction(a,d,w,parts,[]))walk();
        if((w.z-last)*sign>.001 && w.backStep>.1)retreat=true;
        assert.ok(Math.abs(w.z-last)<.1);
        if(!touch && d.travel[0]){
          touch=true;
          assert.ok(a.weight>.98 && w.speed<.31);
          assert.ok(sign*(w.z-e.z)>.56);
        }
        for(const p of d.panels)assert.ok(!insidePart(p,w.x,w.z,RADIUS-1e-6));
      }
      assert.ok(touch && (distance>1 || retreat));
      assert.ok(a.stage==='idle' && !a.weight && d.travel[0]===1);
      if(e.kind!=='slide')assert.equal(d.direction[0],-sign);
      assert.ok((e.z-w.z)*sign>1);
    }
});

test('closing from the threshold steps clear of the entire sweep on either side',()=>{
  for(const shop of shops)for(const side of [-1,1])for(const direction of [-1,1])
    for(const speed of [0,1.32,5.7]){
      const d=createDoors([shop]),a=createDoorAction(),parts=[...shopParts(shop),...d.panels],e=d.entries[0];
      const w=createWalker(side>0?Math.PI:0);
      d.target[0]=1;
      for(let n=0;n<duration;n++)stepDoors(d,e.x,e.y,e.z-direction,STEP);
      w.x=e.x;w.z=e.z+side*.14;w.speed=speed;w.vz=-speed*side;
      useDoor(a,d,0,w);
      let contacted=false;
      for(let n=0;n<165 && a.stage!=='idle';n++){
        const z=w.z;
        stepDoorAction(a,d,w,parts,[]);
        assert.ok(Math.abs(w.z-z)<.05);
        if(!contacted && d.travel[0]<1){
          contacted=true;
          assert.ok(a.weight>.99);
          const reach=side===direction && e.kind!=='slide' ? e.opening/e.count : 0;
          assert.ok((w.z-e.z)*side>Math.max(.45,reach));
        }
        for(const p of d.panels)assert.ok(!insidePart(p,w.x,w.z,RADIUS-1e-6));
      }
      assert.ok(contacted && a.stage==='idle' && !a.weight);
      assert.equal(d.travel[0],0);
    }
});

test('a second press during the swing reverses the contact and returns control',()=>{
  const d=createDoors([shops[2]]),e=d.entries[0],a=createDoorAction(),parts=[...shopParts(shops[2]),...d.panels];
  const w=Object.assign(createWalker(Math.PI),{x:e.x,z:e.z+.65});
  useDoor(a,d,0,w);
  for(let n=0;n<100 && d.travel[0]<.5;n++)stepDoorAction(a,d,w,parts,[]);
  const weight=a.weight;
  useDoor(a,d,0,w);
  stepDoorAction(a,d,w,parts,[]);
  assert.ok(d.travel[0]<d.previous[0] && a.weight>weight);
  for(let n=0;n<60;n++)stepDoorAction(a,d,w,parts,[]);
  assert.equal(d.travel[0],0);
  assert.equal(a.stage,'idle');
  assert.equal(a.weight,0);
});

test('both rigs reach the door with the correct hands, then release to the gait',async()=>{
  const load=async(name)=>{
    const b=await readFile('public/characters/'+name);
    return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
  };
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const clip=await load('walk.glb'),npc=await load('practice-dummy.glb');
  for(const comparison of [false,true]){
    const rig=comparison?npc:runner;
    // Measure the same hand tips as the studio's rigid mannequin skin.
    const tips=(comparison?['LeftHand','RightHand']:['hand_L','hand_R']).map(name=>{
      const hand=rig.scene.getObjectByName(name);
      const end=hand.getWorldPosition(new Vector3()).lerp(hand.parent.getWorldPosition(new Vector3()),-.5);
      const local=hand.worldToLocal(end);
      return ()=>hand.localToWorld(local.clone());
    });
    const actor=comparison?createDummyPose(npc.scene,npc.animations):
      createWalkerPose(runner.scene,runner.animations,clip.animations);
    for(const shop of shops)for(const side of [-1,1])for(const direction of [0,1,-1]){
      const d=createDoors([shop]),e=d.entries[0],parts=[...shopParts(shop),...d.panels],a=createDoorAction();
      const w=Object.assign(createWalker(side>0?Math.PI:0),{x:e.x,z:e.z+side*.55});
      if(direction){
        d.target[0]=1;
        for(let n=0;n<duration;n++)stepDoors(d,e.x,e.y,e.z-direction,STEP);
      }
      useDoor(a,d,0,w);
      for(let n=0;n<150 && a.stage!=='move';n++)stepDoorAction(a,d,w,parts,[]);
      assert.equal(a.stage,'move');
      actor.releaseContacts();
      actor.pose(w,STEP,[]);
      actor.poseDoor(w,a,d,d.panels,1);
      const active=tips.map(tip=>tip()).filter(p=>p.y>1);
      assert.equal(active.length,e.count);
      const x=direction ? e.opening/2 : e.kind==='single' ? .4 : e.kind==='swing' ? .23 : .135;
      const z=a.nearTips?e.opening/e.count:0;
      for(const p of active){
        const error=Math.hypot(Math.abs(p.x-e.x)-x,(p.z-e.z)*side-z);
        assert.ok(error<.17,[comparison,shop.kind,side,direction,error,p.toArray()].join(' '));
        if(e.count===1)assert.equal(Math.sign(p.x-e.x),direction?-1:1);
      }
      for(let n=0;n<duration;n++)stepDoorAction(a,d,w,parts,[]);
      actor.pose(w,STEP,[]);
      actor.poseDoor(w,a,d,d.panels,1);
      assert.ok(tips.every(tip=>tip().y<1));
    }
  }
});

test('the skinned hand meets each push bar and clears the moving edge on release',async()=>{
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const clip=await loadWalkerRig({path:'public/characters/walk.glb'});
  const actor=createWalkerPose(runner.scene,runner.animations,clip.animations);
  const mesh=actor.model.getObjectByName('studio-runner'),ids=[];
  const {skinIndex}=mesh.geometry.attributes;
  for(let i=0;i<skinIndex.count;i++){
    const bone=mesh.skeleton.bones[skinIndex.getX(i)];
    if(/^(hand|thumb|pinky|index|middle|ring)_/.test(bone.name))ids.push(i);
  }
  const point=new Vector3();
  for(const shop of shops.slice(0,3))for(const side of [-1,1])for(const direction of [0,side,-side]){
    if(shop.kind==='slide' && direction===-side)continue;
    const d=createDoors([shop]),e=d.entries[0],parts=[...shopParts(shop),...d.panels],a=createDoorAction();
    const w=Object.assign(createWalker(side>0?Math.PI:0),{x:e.x,z:e.z+side*.55});
    if(direction){
      d.target[0]=1;
      for(let n=0;n<duration;n++)stepDoors(d,e.x,e.y,e.z-direction,STEP);
    }
    actor.releaseContacts();
    useDoor(a,d,0,w);
    let touched=false;
    for(let n=0;n<150 && a.stage!=='idle';n++){
      stepDoorAction(a,d,w,parts,[]);
      actor.pose(w,STEP,[]);
      actor.poseDoor(w,a,d,d.panels,1);
      if(!a.weight)continue;
      actor.model.updateMatrixWorld(true);
      const gaps=new Float64Array(e.count).fill(Infinity);
      for(const id of ids){
        mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
        for(let j=0;j<e.count;j++){
          const p=d.panels[e.first+j],c=p.orientation?.c??1,s=p.orientation?.s??0;
          const dx=point.x-p.x,dz=point.z-p.z;
          const clearance=Math.max(Math.abs(dx*c-dz*s)-p.w/2,Math.abs(dx*s+dz*c)-p.d/2);
          gaps[j]=Math.min(gaps[j],clearance);
        }
      }
      assert.ok(Math.min(...gaps)>-.009,shop.kind+' hand through panel at '+n);
      if(Math.max(...gaps)<.012)touched=true;
    }
    if(!direction)assert.ok(touched,'missed the '+shop.kind+' push bar');
  }
});

test('both doors are pulled shut with bent arms and no snap of the forearms',async()=>{
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const clip=await loadWalkerRig({path:'public/characters/walk.glb'});
  const actor=createWalkerPose(runner.scene,runner.animations,clip.animations);
  const arms=['L','R'].map(s=>['upperarm_','forearm_','hand_'].map(n=>actor.model.getObjectByName(n+s)));
  const [a0,a1,a2]=[new Vector3(),new Vector3(),new Vector3()];
  for(const side of [-1,1]){
    const d=createDoors([shops[0]]),e=d.entries[0],parts=[...shopParts(shops[0]),...d.panels],a=createDoorAction();
    const w=Object.assign(createWalker(side>0?Math.PI:0),{x:e.x,z:e.z+side*.55});
    d.target[0]=1;
    for(let n=0;n<duration;n++)stepDoors(d,e.x,e.y,e.z+side,STEP);
    actor.releaseContacts();
    useDoor(a,d,0,w);
    const last=arms.map(()=>null);
    let flex=180,wide=0,snap=0;
    for(let n=0;n<190 && a.stage!=='idle';n++){
      stepDoorAction(a,d,w,parts,[]);
      actor.pose(w,STEP,[]);
      actor.poseDoor(w,a,d,d.panels,1);
      actor.model.updateMatrixWorld(true);
      arms.forEach(([upper,fore,hand],i)=>{
        if(last[i])snap=Math.max(snap,last[i].angleTo(fore.quaternion));
        last[i]=fore.quaternion.clone();
        upper.getWorldPosition(a0);fore.getWorldPosition(a1);hand.getWorldPosition(a2);
        if(a.weight<.8 || a.stage==='align')return;
        const out=Math.abs(a2.x-w.x)-Math.abs(a0.x-w.x);
        flex=Math.min(flex,a1.clone().sub(a0).angleTo(a2.sub(a1))*180/Math.PI);
        wide=Math.max(wide,out);
      });
    }
    assert.equal(d.travel[0],0);
    assert.ok(flex>28,'elbows locked at '+flex);
    assert.ok(wide<.43,'arms spread '+wide);
    assert.ok(snap<.4,'forearm snapped '+snap*180/Math.PI+' degrees in a tick');
  }
});
