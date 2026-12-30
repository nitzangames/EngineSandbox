import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Vector3 } from 'three';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { runners } from '../src/walking/runner.js';
import { createEntryRig, openAngle } from '../src/art/carEntry.js';
import { createCarModel } from '../src/art/carView.js';
import { practiceCars, releaseGap, releaseZ, rolloutTicks } from '../src/walking/carPractice.js';
import { carTypes, doorFit, doorTicks } from '../src/cars.js';

test('both front doors carry glass and trim, swing out, and return to the same latch',()=>{
  for(const v of practiceCars){
    const car=createCarModel(v);
    const {front,back,x}=doorFit[v.body];
    for(const side of [-1,1]){
      const door=car.userData.doors[side<0?0:1];
      assert.ok(door.children[0].children.some(m=>m.material.transparent));
      const latch=new Vector3(0,0,back-front);
      for(const t of [0,.5,1]){
        door.rotation.y=side*openAngle(t,side);
        const p=door.localToWorld(latch.clone());
        if(t===.5)assert.ok(p.x*side>x+1);
        else assert.ok(Math.abs(p.x-side*x)<1e-5 && Math.abs(p.z-back)<1e-5);
      }
    }
  }
});

for (const runner of runners) test(runner.name + ' — entry and exit maintain knee and elbow continuity and duck the skinned head below the roof',async()=>{
  const {scene,animations}=await loadWalkerRig({path:'public/characters/'+runner.id+'.glb',withMesh:true});
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(animations.find(a=>a.name==='idle')).play();mixer.update(0);
  const rig=createEntryRig(scene,practiceCars.map(c=>c.body));
  const mesh=rig.model.getObjectByName('studio-runner');
  const p=new Vector3(),head=[];
  for(let j=0;j<mesh.geometry.attributes.position.count;j+=12){
    mesh.getVertexPosition(j,p);
    if(p.y>1.55)head.push(j);
  }
  assert.ok(head.length>50);
  const joints=['calf_R','calf_L','forearm_R','forearm_L'].map(name=>rig.model.getObjectByName(name));
  const previous=joints.map(()=>new Vector3());
  for(const {body,id} of practiceCars)for(const side of [-1,1]){
    const front=body==='coupe'?-.28:body==='sprint'?-.46:-.63;
    const width=body==='coupe'?.66:body==='sprint'?.74:.91;
    const ticks=doorTicks(side);
    for(let k=0;k<=ticks;k++){
      rig.sample(id,side,k/ticks);
      rig.model.updateMatrixWorld(true);
      if(side>0 && k>=90){
        assert.equal(openAngle(k/ticks,side),0);
        rig.model.getObjectByName('hips').getWorldPosition(p);
        if(k===90)assert.ok(p.x>.32);
        if(k===113)assert.ok(Math.abs(p.x)<.02 && p.y>doorFit[body].seatY+.06);
      }
      joints.forEach((joint,i)=>{
        joint.getWorldPosition(p);
        if(k)assert.ok(previous[i].distanceTo(p)<.15,body+' '+joint.name+' at '+k);
        previous[i].copy(p);
      });
      for(const j of head){
        mesh.getVertexPosition(j,p);p.applyMatrix4(mesh.matrixWorld);
        if(Math.abs(p.x)<width && p.z>front)
          assert.ok(p.y<carTypes[body].roof-.025,body+' head at '+k);
      }
    }
    rig.model.getObjectByName('hips').getWorldPosition(p);
    assert.ok(Math.abs(p.x+doorFit[body].seatX)<.001);
  }
  // Getting out has its own order. It must meet the same pose at both ends,
  // keep the joints continuous and keep the head under the roof.
  const hips=rig.model.getObjectByName('hips'),seated=new Vector3(),standing=new Vector3();
  for(const {body,id} of practiceCars)for(const side of [-1,1]){
    const front=body==='coupe'?-.28:body==='sprint'?-.46:-.63;
    const width=body==='coupe'?.66:body==='sprint'?.74:.91;
    const ticks=doorTicks(side);
    for(const [t,goal] of [[0,standing],[1,seated]]){
      rig.sample(id,side,t);rig.model.updateMatrixWorld(true);hips.getWorldPosition(goal);
      rig.exit(id,side,t);rig.model.updateMatrixWorld(true);
      assert.ok(hips.getWorldPosition(p).distanceTo(goal)<.001,body+' exit end '+t);
    }
    for(let k=ticks;k>=0;k--){
      rig.exit(id,side,k/ticks);
      rig.model.updateMatrixWorld(true);
      joints.forEach((joint,i)=>{
        joint.getWorldPosition(p);
        if(k<ticks)assert.ok(previous[i].distanceTo(p)<.15,body+' exit '+joint.name+' at '+k);
        previous[i].copy(p);
      });
      for(const j of head){
        mesh.getVertexPosition(j,p);p.applyMatrix4(mesh.matrixWorld);
        if(Math.abs(p.x)<width && p.z>front)
          assert.ok(p.y<carTypes[body].roof-.025,body+' head at exit '+k);
      }
    }
  }
  for(const {body,id} of practiceCars)for(const angle of [.61,2.53]){
    const spec=carTypes[body];
    for(let k=0;k<=rolloutTicks;k++){
      rig.sample(id,-1,k/rolloutTicks,true,angle);
      rig.model.updateMatrixWorld(true);
      for(const j of head){
        mesh.getVertexPosition(j,p);p.applyMatrix4(mesh.matrixWorld);
        if(Math.abs(p.x)<doorFit[body].x-.1 && p.z>spec.cabinStart)
          assert.ok(p.y<spec.roof-.025,body+' head at moving exit '+k);
      }
    }
    rig.model.getObjectByName('hips').getWorldPosition(p);
    assert.ok(Math.abs(p.x+spec.width/2+releaseGap)<.001 && Math.abs(p.z-releaseZ)<.001);
  }
});

test('getting in and out moves one arm after the other, keeps the hands low and plants a shoe early',async()=>{
  const {scene,animations}=await loadWalkerRig();
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(animations.find(a=>a.name==='idle')).play();mixer.update(0);
  const rig=createEntryRig(scene,practiceCars.map(c=>c.body));
  const bone=n=>rig.model.getObjectByName(n),hips=bone('hips');
  const arms=['L','R'].map(s=>['upperarm_','forearm_','hand_'].map(n=>bone(n+s)));
  const feet=['L','R'].map(s=>bone('foot_'+s));
  const [a,b,c]=[new Vector3(),new Vector3(),new Vector3()];
  for(const {body,id} of practiceCars)for(const side of [-1,1]){
    const ticks=doorTicks(side);
    // Both arms locked out together read as a sleepwalker.
    let locked=0,raised=-Infinity,planted=0;
    for(let k=0;k<=ticks;k++){
      rig.sample(id,side,k/ticks);rig.model.updateMatrixWorld(true);
      const t=k/100;
      const straight=arms.filter(([upper,fore,hand])=>{
        upper.getWorldPosition(a);fore.getWorldPosition(b);hand.getWorldPosition(c);
        return b.clone().sub(a).angleTo(c.sub(b))<.5 && c.add(b).y>a.y-.3;
      }).length;
      if(t>.2 && t<.45 && straight===2)locked++;
      rig.exit(id,side,k/ticks);rig.model.updateMatrixWorld(true);
      for(const [upper,,hand] of arms)if(t<.6)
        raised=Math.max(raised,hand.getWorldPosition(c).y-upper.getWorldPosition(a).y);
      if(t>.44 && t<.52)planted+=feet.some(f=>f.getWorldPosition(a).y<.2);
    }
    assert.equal(locked,0,body+' '+side+' both arms locked');
    assert.ok(raised<-.05,body+' '+side+' hand flung up '+raised);
    assert.ok(planted>0,body+' '+side+' no shoe down as the hips leave');
  }
});
