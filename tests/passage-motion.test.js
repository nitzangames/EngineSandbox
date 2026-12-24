import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { barTop, supportsFeet } from '../src/walking/course.js';
import { passageCourse } from '../src/walking/passages.js';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { contactSamples } from '../src/walking/shoes.js';

async function load(file) {
  const bytes=await readFile(new URL('../public/characters/'+file+'.glb',import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
}

test('Explorer transfers weight through crawl, duck and braking with both rigs',async t=>{
  const c=passageCourse();
  const surfaces=Object.assign([...c.surfaces,...c.parts.filter(supportsFeet).map(barTop)],{passages:c.stages});
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const [walk,jog,run,dummy]=await Promise.all(['walk','jog','run','practice-dummy'].map(load));
  const hero=createWalkerPose(runner.scene,runner.animations,[...walk.animations,...jog.animations,...run.animations]);
  const guest=createDummyPose(dummy.scene,dummy.animations);
  const v=new Vector3(), wrist=new Vector3(), elbow=new Vector3(), shoulder=new Vector3(), q=new Quaternion();
  const identity=new Quaternion();
  const forearm=new Vector3();
  function hinge(h) {
    forearm.copy(h.position).applyQuaternion(h.parent.quaternion);
    return v.crossVectors(h.parent.position,forearm).normalize();
  }
  for(const a of [hero,guest]) {
    const mesh=a.model.getObjectByName(a===hero ? 'studio-runner' : 'humanoid');
    const {hull,shoes}=contactSamples(mesh);
    const knees=hull.filter(id=>{
      const bone=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(id)];
      return a.feet.some(f=>bone===f.knee || bone===f.hip);
    });
    const hands=(a===hero ? ['hand_L','hand_R'] : ['LeftHand','RightHand']).map(n=>a.model.getObjectByName(n));
    const sleeves=hull.filter(id=>{
      const bone=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(id)];
      return hands.some(h=>bone===h || bone===h.parent);
    });
    const finger=hands.map(h=>(h.children.find(j=>j.name.startsWith('middle_01')) ?? h).position.clone().normalize());
    a.pose(createWalker(),0);
    const rest=hands.map(h=>hinge(h).clone());
    const last=hands.map(()=>new Quaternion());
    function low(ids) {
      let y=Infinity;
      for(const id of ids)y=Math.min(y,mesh.getVertexPosition(id,v).applyMatrix4(mesh.matrixWorld).y);
      return y-c.y;
    }
    for(const stage of [c.tunnel,c.low,c.slide]) {
      let worstBend=0,worstHinge=0,worstTurn=0,supports=0,transfers=0;
      const slope=stage===c.slide;
      for(const dir of slope ? [1] : [1,-1]) {
        a.releaseContacts();
        const yaw=dir>0 ? Math.PI : 0;
        const z=dir>0 ? stage.front+3.1 : stage.back-3.1;
        const x=stage===c.low ? stage.wall.x+stage.wall.w*.5+.38 : 0;
        const w=Object.assign(createWalker(yaw,{profile:'explorer'}),{x,z,groundY:c.y,forwardMantle:1});
        let entered=false,pause=-1;
        for(let tick=0;tick<750;tick++) {
          if(pause<0 && (slope ? w.z<stage.front-.3 : dir*(w.z-(stage.front+stage.back)/2)<0))pause=90;
          // Reverse on the flat after a pause. On the grade, brake while
          // steering left and right, then accelerate through the runout.
          let ix=0, iz=-dir;
          if(pause>0) {
            iz=slope || pause<=25 ? dir : 0;
            if(slope)ix=pause>55 ? -1 : 1;
            pause--;
          }
          // Pass one jamb on the way in and the other on the way out.
          if(stage===c.low && entered && pause<=0)ix=pause===0 ? 1 : -1;
          stepWalker(w,ix,iz,STEP,'run',false,yaw,false,c.parts,c.surfaces,false,false,false,'adventure');
          a.pose(w,STEP,surfaces);
          a.model.updateMatrixWorld(true);
          if(w.passage===stage.type)entered=true;
          const label=mesh.name+' '+stage.id+' at '+w.z;
          if(entered && !slope && w.passageMix>0 && w.passageMix<1) {
            // Most of the drop and rise happens outside the opening. Check
            // the whole shoe, including the upper edge as it rolls over.
            for(const ids of shoes)assert.ok(low(ids)>-.006,label+' shoe through floor');
            transfers++;
          }
          if(w.passageMix===1 && stage===c.low && Math.abs(w.x-stage.x)>.4) {
            const width=stage.near.x-stage.near.w*.5-stage.x;
            for(const id of sleeves) {
              mesh.getVertexPosition(id,v).applyMatrix4(mesh.matrixWorld);
              if(v.z<=stage.front && v.z>=stage.back) {
                assert.ok(Math.abs(v.x-stage.x)<width,label+' sleeve through wall');
                assert.ok(v.y<stage.other.y,label+' hand through ceiling');
              }
            }
            supports++;
          }
          if(w.passageMix===1 && stage===c.tunnel) {
            const gap=low(knees);
            assert.ok(gap>-.006 && gap<.017,label+' knee support '+gap);
            supports++;
          }
          for(let i=0;i<2;i++) {
            const hand=hands[i];
            hand.getWorldQuaternion(q);
            if(entered) {
              hand.getWorldPosition(wrist);
              hand.parent.getWorldPosition(elbow);
              hand.parent.parent.getWorldPosition(shoulder);
              if(slope && i===1 && w.passageMix===1) {
                const length=elbow.distanceTo(shoulder)+elbow.distanceTo(wrist);
                assert.ok(wrist.distanceTo(shoulder)<.96*length,label+' locked balance arm');
                supports++;
              }
              const angle=wrist.sub(elbow).angleTo(v.copy(finger[i]).applyQuaternion(q));
              worstHinge=Math.max(worstHinge,hinge(hand).angleTo(rest[i]));
              worstTurn=Math.max(worstTurn,q.angleTo(last[i]));
              worstBend=Math.max(worstBend,angle);
              const local=hand.quaternion;
              assert.ok(local.angleTo(identity)<1.18,label+' wrist rotation');
              // During a full plant the wrist supplies only swing. A
              // quaternion component along the forearm means residual twist.
              if(w.passageMix===1 && (stage!==c.low || Math.min(stage.front-w.z,w.z-stage.back)>.24)) {
                const twist=v.set(local.x,local.y,local.z).dot(forearm.copy(hand.position).normalize());
                assert.ok(Math.abs(twist)<.01,label+' twist left in the wrist');
              }
            }
            last[i].copy(q);
          }
          if(entered && !w.passage)break;
        }
        assert.ok(entered && !w.passage,stage.id+' must include entry and release');
      }
      assert.ok(stage===c.slide || transfers>30);
      assert.ok(supports>40);
      const peak=[worstHinge,worstBend,worstTurn].map(x=>(x*180/Math.PI).toFixed(1)).join(', ');
      t.diagnostic(mesh.name+' '+stage.id+' peak hinge error, wrist bend and hand turn per tick in degrees '+peak);
      assert.ok(worstHinge<.27,stage.id+' sideways elbow');
      assert.ok(worstBend<(stage===c.tunnel ? 1.15 : 1.05),stage.id+' folded wrist');
      assert.ok(worstTurn<.44,stage.id+' hand snap');
    }
  }
});
