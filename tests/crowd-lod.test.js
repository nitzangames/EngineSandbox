import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {runners} from '../src/walking/runner.js';
import {bindOriginal} from '../src/crowd/originals.js';
import {crowdFrame,crowdTier,HIDDEN} from '../src/crowd/detail.js';
import {sampleClips,createCrowdView,crowdLevels} from '../src/crowd/view.js';

const outfit = id => loadWalkerRig({path:'public/characters/crowd/'+id+'.glb',withMesh:true});

test('all crowd exports fit their budgets, preserve the player rig and separate the knees', async () => {
  const original = await loadWalkerRig({withMesh:true});
  const rig=original.scene.getObjectByName('studio-runner').skeleton;
  const side = n => n>=6 && n<=9 ? 1 : n>=29 && n<=32 ? -1 : 0;
  for(const {id} of runners){
    const model=await outfit(id);
    const {source,scene}=model;
    assert.equal(source.textures,undefined);
    assert.equal(source.materials.length,1);
    assert.ok(source.buffers[0].byteLength<80000,id);
    const skin=scene.getObjectByName('studio-runner').skeleton;
    assert.deepEqual(skin.bones.map(b=>b.name),rig.bones.map(b=>b.name));
    assert.deepEqual(skin.boneInverses,rig.boneInverses);
    const levels=await crowdLevels(model);
    for(let lod=0;lod<3;lod++){
      const {index,attributes:{position:p,skinIndex:j,skinWeight:w}}=levels[lod];
      const info=id+' level '+lod;
      assert.ok(index.count>0 && index.count<=[2000,520,160][lod]*3,info);
      assert.ok(index.array.every(k=>k<p.count),info);
      assert.ok(p.array.every(Number.isFinite),info);
      assert.ok(j.array.every(k=>k<rig.bones.length),info);
      const sole=[Infinity,Infinity];
      for(let k=0;k<p.count;k++){
        assert.ok(Math.abs(w.getX(k)+w.getY(k)+w.getZ(k)+w.getW(k)-1)<1e-5,info);
        const foot=Number(p.getX(k)>0);
        sole[foot]=Math.min(sole[foot],p.getY(k));
      }
      assert.ok(sole.every(y=>Math.abs(y)<.025),info);
      for(let t=0;t<index.count;t+=3){
        let left=false,right=false,minY=Infinity;
        for(let k=t;k<t+3;k++){
          const vertex=index.array[k], s=side(j.getX(vertex));
          left ||= s===1;right ||= s===-1;
          minY=Math.min(minY,p.getY(vertex));
        }
        assert.ok(!left || !right || minY>.7,info+' spans the stride');
      }
    }
  }
});

test('thresholds have hysteresis and low mode caps the closest tier',()=>{
  assert.equal(crowdTier(.2**2,0,'auto'),0);
  assert.equal(crowdTier(.2**2,1,'auto'),1);
  assert.equal(crowdTier(.07**2,1,'auto'),1);
  assert.equal(crowdTier(.07**2,2,'auto'),2);
  assert.equal(crowdTier(1,0,'low'),1);
  assert.equal(crowdTier(.09**2,1,'low'),2);
  assert.equal(crowdTier(.001,HIDDEN,'reference'),0);
});

test('100 actors share one batch with independent animation, transforms and culling', async()=>{
  const a=await outfit('breakwater'),b=await outfit('banana');
  const walk=await loadWalkerRig({path:'public/characters/walk.glb'});
  const bank=sampleClips(a.scene,walk.animations);
  const library=await Promise.all([crowdLevels(a),crowdLevels(b)]);
  const frame=crowdFrame(100);
  const view=createCrowdView(Array.from({length:100},(_,i)=>library[i%2]),bank);
  const camera=new PerspectiveCamera(50,1,.1,100);
  camera.position.set(0,1,0);
  frame.z.fill(-40);
  frame.z[0]=-5;frame.z[1]=-14;frame.z[2]=4;
  frame.x[3]=100;
  view.update(frame,camera);
  assert.deepEqual(Array.from(view.counts),[1,1,96,2]);
  const {geometry,skeleton}=view.mesh;
  assert.equal(geometry.index.array.constructor,Uint32Array);
  assert.ok(geometry.drawRange.count/3<=2000+520+96*160);
  const indices=geometry.index, version=indices.version;
  const initial=skeleton.bones[7].matrixWorld.clone();
  const staticPose=skeleton.bones[59].matrixWorld.clone();
  frame.phase[0]=.5;
  view.update(frame,camera);
  assert.equal(indices.version,version);
  assert.ok(!skeleton.bones[7].matrixWorld.equals(initial));
  assert.ok(skeleton.bones[59].matrixWorld.equals(staticPose));
  const vertex=new Vector3();
  view.mesh.getVertexPosition(indices.array[geometry.drawRange.count-1],vertex);
  assert.ok(Math.abs(vertex.z+40)<1);
  frame.count=2;
  frame.active[1]=0;
  view.update(frame,camera,'low');
  assert.deepEqual(Array.from(view.counts),[0,1,0,99]);
  assert.equal(geometry.index,indices);
  frame.z[0]=-22;
  view.update(frame,camera,'auto');
  assert.equal(view.tiers[0],1);
  camera.zoom=3;camera.updateProjectionMatrix();
  view.update(frame,camera,'auto');
  assert.equal(view.tiers[0],0);
  frame.count=0;
  view.update(frame,camera);
  assert.equal(geometry.drawRange.count,0);
  assert.equal(view.mesh.visible,false);
  const compact=createCrowdView(Array(100).fill(library[0]),bank,{lowMemory:true});
  frame.count=1; frame.z[0]=-2;
  compact.update(frame,camera);
  assert.equal(compact.tiers[0],1);
  assert.ok(compact.mesh.geometry.attributes.position.count<geometry.attributes.position.count*.3);
  assert.equal(compact.mesh.geometry.index.array.constructor,Uint16Array);
  compact.dispose();
  view.dispose();
});

test('originals retain player geometry and materials while following the matching crowd slot', async()=>{
  const original=await loadWalkerRig({withMesh:true});
  const source=original.scene.getObjectByName('studio-runner');
  const proxy=await outfit('breakwater');
  const levels=await crowdLevels(proxy);
  const bank=sampleClips(proxy.scene,original.animations);
  const view=createCrowdView([levels,levels],bank);
  const first=bindOriginal(source,view.mesh,0);
  const second=bindOriginal(source,view.mesh,1);
  assert.equal(first.geometry,source.geometry);
  assert.equal(second.material,source.material);
  assert.notEqual(first.skeleton,source.skeleton);
  assert.notEqual(first.skeleton,second.skeleton);
  assert.equal(first.skeleton.bones[0],view.mesh.skeleton.bones[0]);
  assert.equal(second.skeleton.bones[0],view.mesh.skeleton.bones[source.skeleton.bones.length]);
  const frame=crowdFrame(2);
  frame.z.fill(-6);
  frame.x[1]=2;
  const camera=new PerspectiveCamera(50,1,.1,100);
  view.update(frame,camera,'reference');
  const a=new Vector3(),b=new Vector3();
  first.getVertexPosition(0,a);
  second.getVertexPosition(0,b);
  assert.ok(b.sub(a).distanceTo(new Vector3(2,0,0))<1e-5);
  frame.phase[1]=.65;
  view.update(frame,camera,'reference');
  assert.ok(!first.skeleton.bones[0].matrixWorld.equals(second.skeleton.bones[0].matrixWorld));
  first.skeleton.dispose();
  second.skeleton.dispose();
  view.dispose();
});
