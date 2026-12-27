import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createWalker, interpolateWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { barTop, supportsFeet } from '../src/walking/course.js';
import { passageCourse } from '../src/walking/passages.js';
import { cliffsideRuins, stepRuins } from '../src/walking/ruins.js';
import { crossingSample } from '../src/walking/ruinsCrossing.js';
import { HANG, LEDGE_JUMP, hangAt } from '../src/walking/traversal.js';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { contactSamples, studioSoleSampler } from '../src/walking/shoes.js';

async function load(file) {
  const bytes=await readFile(new URL('../public/characters/'+file+'.glb',import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
}

test('the twin ledges keep both legs below the hips under the projecting roof',async()=>{
  const c=cliffsideRuins('transfer'), {balcony,lip,basin}=c.crossing;
  // The renderer includes the tops of solid boxes as possible shoe
  // contacts. The collision decks alone omit the overhead lintel.
  const surfaces=[...c.surfaces,...c.parts.filter(supportsFeet).map(barTop)];
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const [walk,dummy]=await Promise.all(['walk','practice-dummy'].map(load));
  for(const actor of [createWalkerPose(runner.scene,runner.animations,walk.animations),createDummyPose(dummy.scene,dummy.animations)]) {
    const w=createWalker(0,{profile:'explorer'});
    hangAt(w,c.surfaces.indexOf(balcony),balcony.x,balcony.back,0,1,balcony.frontY);
    const position=new Vector3(), last=actor.feet.map(()=>new Vector3());
    const sole=studioSoleSampler(actor.model);
    for(let tick=0;tick<195;tick++){
      const jump=tick===24, drop=tick===165;
      stepWalker(w,jump?1:0,0,STEP,'jog',jump,Math.PI,drop,c.parts,c.surfaces,false,false,jump,'adventure');
      actor.pose(w,STEP,surfaces);
      if(jump)assert.equal(w.action,LEDGE_JUMP);
      if(tick>=80 && tick<165){
        assert.equal(w.action,HANG);
        assert.equal(w.vaultTop,lip.frontY);
        const gap=sole()-basin.frontY;
        assert.ok(gap>=-.005 && gap<.4,'trailing shoe above terrace by '+gap);
      }
      for(const [i,foot] of actor.feet.entries()){
        const hip=foot.hip.getWorldPosition(position).y;
        const knee=foot.knee.getWorldPosition(position).y;
        const ankle=foot.ankle.getWorldPosition(position).y;
        const label=foot.ankle.name+' at tick '+tick;
        assert.ok(hip>knee && knee>ankle,label+' inverted leg');
        if(tick)assert.ok(position.distanceTo(last[i])<.18,label+' ankle jumped');
        last[i].copy(position);
      }
    }
    assert.equal(w.groundY,basin.frontY);
    assert.ok(Math.abs(sole()-basin.frontY)<.01);
  }
});

test('both rigs keep their wrists planted relative to the swinging rim between ticks',async()=>{
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const [walk,dummy]=await Promise.all(['walk','practice-dummy'].map(load));
  for(const [actor,names] of [
    [createWalkerPose(runner.scene,runner.animations,walk.animations),['hand_L','hand_R']],
    [createDummyPose(dummy.scene,dummy.animations),['LeftHand','RightHand']]
  ]){
    const c=cliffsideRuins('ferry'),r=c.crossing;
    const contacts=[...c.surfaces],sample=crossingSample(r,c.surfaces,contacts);
    const w=createWalker(Math.PI,{profile:'explorer'}),prev={...w},display={...w};
    const hands=names.map(name=>actor.model.getObjectByName(name));
    const planted=hands.map(()=>new Vector3()),wrist=new Vector3();
    for(let i=0;i<140;i++)stepRuins(c,w,STEP);
    hangAt(w,r.face,0,r.ferry.front,0,-1,r.ferry.frontY);
    const start=w.z;
    for(let i=0;i<105;i++){
      Object.assign(prev,w);
      stepWalker(w,0,0,STEP,'jog',false,Math.PI,false,c.parts,c.surfaces,false,false,false,'adventure');
      stepRuins(c,w,STEP);
      for(const alpha of [.25,.75]){
        interpolateWalker(prev,w,alpha,display);
        const p=sample(alpha);
        actor.pose(display,STEP/2,contacts);
        for(const [index,h] of hands.entries()){
          h.getWorldPosition(wrist);
          wrist.y-=p.frontY;
          wrist.z-=p.front;
          if(i===15)planted[index].copy(wrist);
          if(i>15){
            const slip=wrist.distanceTo(planted[index]);
            assert.ok(slip<.01,h.name+' slipped '+slip+' m');
            assert.ok(wrist.z>0 && wrist.z<.12 && Math.abs(wrist.y)<.09);
          }
        }
      }
    }
    assert.ok(w.action===HANG && start-w.z>4);
  }
});

test('both rigs brace around the sea bend and keep the hands planted through a rest',async()=>{
  const c=cliffsideRuins('bend'), s=c.crossing.bend;
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const [walk,dummy]=await Promise.all(['walk','practice-dummy'].map(load));
  const wrist=new Vector3(), elbow=new Vector3(), shoulder=new Vector3(), finger=new Vector3(), q=new Quaternion();
  // Measure against the actual faceted wall, including the join at
  // either end of each arc, independently of the arm targets.
  const wall=s.sections.map(p=>new Vector3(p.x-.25*Math.sin(p.yaw),0,p.z-.25*Math.cos(p.yaw)));
  const edge=new Vector3(), offset=new Vector3();
  function gap(point) {
    let nearest=Infinity;
    for(let j=1;j<wall.length;j++){
      edge.subVectors(wall[j],wall[j-1]);
      offset.subVectors(point,wall[j-1]).setY(0);
      const f=Math.min(1,Math.max(0,edge.dot(offset)/edge.lengthSq()));
      nearest=Math.min(nearest,offset.addScaledVector(edge,-f).length());
    }
    return nearest;
  }
  for(const [actor,names] of [
    [createWalkerPose(runner.scene,runner.animations,walk.animations),['hand_L','hand_R']],
    [createDummyPose(dummy.scene,dummy.animations),['LeftHand','RightHand']]
  ]) {
    const hands=names.map(name=>actor.model.getObjectByName(name));
    const dir=hands.map(h=>(h.children.find(j=>j.name.startsWith('middle_01')) ?? h).position.clone().normalize());
    const planted=hands.map(()=>new Vector3());
    const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:s.front+2,groundY:s.y});
    actor.pose(w,0);
    const hinge=h=>edge.crossVectors(h.parent.position,offset.copy(h.position).applyQuaternion(h.parent.quaternion)).normalize();
    const relaxed=hands.map(h=>hinge(h).clone());
    let pause=-1;
    for(let tick=0;tick<900 && w.z>s.back-1.6;tick++){
      if(pause<0 && w.passageTravel>3.7)pause=110;
      const across=w.passageTravel>3.36 && w.passageTravel<6.86;
      const drive=pause>22 ? 0 : pause>0 ? -1 : 1;
      stepWalker(w,across ? drive : 0,across ? 0 : -drive,STEP,'run',false,Math.PI,false,c.parts,c.surfaces,false,false,false,'adventure');
      actor.pose(w,STEP,c.surfaces);
      if(w.passageTravel>.9 && w.passageTravel<s.length-.9)for(let i=0;i<2;i++){
        const h=hands[i], label=h.name+' at '+w.passageTravel;
        h.getWorldPosition(wrist);
        h.parent.getWorldPosition(elbow);
        h.parent.parent.getWorldPosition(shoulder);
        const distance=gap(wrist);
        assert.ok(distance>.023 && distance<.112,label+' wall distance '+distance);
        assert.ok(hinge(h).angleTo(relaxed[i])<.18,label+' elbow axis');
        assert.ok(shoulder.y>elbow.y+.13 && elbow.y>wrist.y+.16,label+' folded arm');
        const bend=offset.subVectors(wrist,elbow).angleTo(finger.copy(dir[i]).applyQuaternion(h.getWorldQuaternion(q)));
        assert.ok(bend<.65,label+' wrist angle '+bend);
        if(pause===75)planted[i].copy(wrist);
        if(pause<=75 && pause>22)assert.ok(wrist.distanceTo(planted[i])<.005,label+' slipping wrist');
      }
      if(pause>0)pause--;
    }
    assert.ok(!pause && w.z<s.back-1.5 && !w.passage);
  }
});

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
