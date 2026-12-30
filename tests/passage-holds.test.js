import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

async function load(file) {
  const bytes=await readFile(new URL('../public/characters/'+file+'.glb',import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
}
const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
const [walk,dummy]=await Promise.all(['walk','practice-dummy'].map(load));
const actors=[
  ['runner',createWalkerPose(runner.scene,runner.animations,walk.animations),['hand_L','hand_R']],
  ['dummy',createDummyPose(dummy.scene,dummy.animations),['LeftHand','RightHand']]
];

// Every tick of a route's window: both wrists, and where the floor and body are.
function record(actor,names,route,from,to) {
  const hands=names.map(name=>actor.model.getObjectByName(name)), ticks=[];
  actor.releaseContacts();
  playRoute(route,(tick,w,shoes)=>{
    actor.pose(w,STEP,shoes);
    if(tick<from)return true;
    actor.model.updateMatrixWorld(true);
    ticks.push({tick,z:w.z,ground:w.groundY,wrists:hands.map(h=>h.getWorldPosition(new Vector3()))});
    return tick<to;
  });
  return ticks;
}

test('each palm holds one spot on the wall while the body passes, then moves ahead in turn',()=>{
  for(const [rig,actor,names] of actors)for(const [route,from,to] of [['squeeze',170,272],['sidle',285,405]]) {
    const ticks=record(actor,names,route,from,to);
    for(let i=0;i<2;i++) {
      let held=0, longest=0, run=0;
      for(let t=1;t<ticks.length;t++) {
        const still=ticks[t].wrists[i].distanceTo(ticks[t-1].wrists[i])<.004;
        run=still ? run+1 : 0;
        held+=still;
        longest=Math.max(longest,run);
      }
      assert.ok(longest>=7,rig+' '+route+' hand '+i+' never holds, longest '+longest);
      assert.ok(held/ticks.length>.3,rig+' '+route+' hand '+i+' held '+held+' of '+ticks.length);
    }
    // One palm is down whenever the other travels, bar the tick they pass over.
    let both=0;
    for(let t=1;t<ticks.length;t++) {
      both=Math.min(...[0,1].map(i=>Math.abs(ticks[t].wrists[i].z-ticks[t-1].wrists[i].z)))<.016 ? 0 : both+1;
      assert.ok(both<2,rig+' '+route+' both palms sliding at '+ticks[t].tick);
    }
  }
});

test('in the slot the leading palm is at the chest and the trailing one by the ribs',()=>{
  for(const [rig,actor,names] of actors) {
    for(const t of record(actor,names,'squeeze',170,272)) {
      // Hand 0 is the left, which leads on the way in.
      const lead=t.wrists[0].y-t.ground, trail=t.wrists[1].y-t.ground;
      assert.ok(lead>1.22 && lead<1.40,rig+' lead wrist at '+lead+' tick '+t.tick);
      assert.ok(trail>.96 && trail<1.14,rig+' trailing wrist at '+trail+' tick '+t.tick);
    }
  }
});

test('the shuffle steps out and closes without dragging a planted shoe', async () => {
  for (const [rig, actor] of actors) {
    for (const route of ['squeeze', 'sidle']) {
      const feet=(rig==='runner' ? ['foot_L','foot_R'] : ['LeftFoot','RightFoot'])
        .map(name=>actor.model.getObjectByName(name));
      const last=feet.map(()=>new Vector3()), now=feet.map(()=>new Vector3());
      let narrow=1, wide=0, moving=0, stopped=0, rest=null;
      actor.releaseContacts();
      playRoute(route,(tick,w,shoes)=>{
        actor.pose(w,1/60,shoes);
        actor.model.updateMatrixWorld(true);
        feet.forEach((foot,i)=>foot.getWorldPosition(now[i]));
        const spread=Math.hypot(now[0].x-now[1].x,now[0].z-now[1].z);
        const inside=w.passageMix===1;
        if(inside && w.speed>1.2) {
          moving++;
          narrow=Math.min(narrow,spread); wide=Math.max(wide,spread);
          // One shoe stays where it was put while the other travels.
          const still=Math.min(...now.map((p,i)=>Math.hypot(p.x-last[i].x,p.z-last[i].z)));
          assert.ok(still<.012,rig+' '+route+' both shoes moving '+still+' at '+tick);
        }
        stopped=inside && w.speed<.01 ? stopped+1 : 0;
        if(stopped===24)rest=spread;
        feet.forEach((foot,i)=>last[i].copy(now[i]));
      });
      assert.ok(moving>60 && narrow>.09 && narrow<.18 && wide>.56 && wide<.7,
        rig+' '+route+' spread '+narrow+' to '+wide);
      if(route==='sidle')assert.ok(rest>.24 && rest<.36,rig+' rest spread '+rest);
    }
  }
});

test('a flat shoe is not dragged on the way into a passage or out of it', () => {
  for (const [rig, actor] of actors) {
    for (const route of ['squeeze', 'sidle', 'duck']) {
      const feet=(rig==='runner' ? ['foot_L','foot_R'] : ['LeftFoot','RightFoot'])
        .map(name=>actor.model.getObjectByName(name));
      const last=feet.map(()=>new Vector3()), now=new Vector3();
      let flat=[0,0], drag=0, ticks=0, rest=null;
      actor.releaseContacts();
      playRoute(route,(tick,w,shoes)=>{
        actor.pose(w,STEP,shoes);
        actor.model.updateMatrixWorld(true);
        const between=w.passageMix>.05 && w.passageMix<.95;
        feet.forEach((foot,i)=>{
          foot.getWorldPosition(now);
          const height=now.y-w.groundY;
          rest=rest===null ? height : Math.min(rest,height);
          const down=height<rest+.012;
          if(between && down && flat[i])drag+=Math.hypot(now.x-last[i].x,now.z-last[i].z);
          flat[i]=down; last[i].copy(now);
        });
        ticks+=between;
      });
      assert.ok(ticks>30 && drag<.35,rig+' '+route+' dragged '+drag+' m over '+ticks+' ticks');
    }
  }
});

test('ducking, the back pitches over as the knees give rather than after a squat', () => {
  for (const [rig, actor] of actors) {
    const [hips,neck]=(rig==='runner' ? ['hips','neck'] : ['Hips','Neck'])
      .map(name=>actor.model.getObjectByName(name));
    const low=new Vector3(), high=new Vector3();
    let lean=null;
    actor.releaseContacts();
    playRoute('duck',(tick,w,shoes)=>{
      actor.pose(w,STEP,shoes);
      if(lean!==null || w.passageMix<.75)return;
      actor.model.updateMatrixWorld(true);
      hips.getWorldPosition(low); neck.getWorldPosition(high);
      high.sub(low);
      lean=Math.atan2(Math.hypot(high.x,high.z),high.y);
    });
    assert.ok(lean>.65,rig+' trunk '+lean+' rad from upright');
  }
});

test('on the ledge the arms stay long and low, with no elbow bowed out from the body', () => {
  for (const [rig, actor] of actors) {
    const bones=(rig==='runner' ? ['hand_L','hand_R','hips'] : ['LeftHand','RightHand','Hips'])
      .map(name=>actor.model.getObjectByName(name));
    const shoulder=new Vector3(), elbow=new Vector3(), wrist=new Vector3(), hips=new Vector3();
    const upper=new Vector3(), line=new Vector3();
    let flex=0, samples=0, bowed=-1, bowedAt=0;
    actor.releaseContacts();
    playRoute('sidle',(tick,w,shoes)=>{
      actor.pose(w,STEP,shoes);
      if(tick<150 || tick>240)return tick<=240;
      actor.model.updateMatrixWorld(true);
      bones[2].getWorldPosition(hips);
      for(const hand of bones.slice(0,2)) {
        hand.parent.parent.getWorldPosition(shoulder);
        hand.parent.getWorldPosition(elbow);
        hand.getWorldPosition(wrist);
        upper.subVectors(elbow,shoulder);
        line.subVectors(wrist,elbow);
        flex+=upper.angleTo(line); samples++;
        // How far the elbow stands outside the straight shoulder to wrist line.
        line.subVectors(wrist,shoulder).normalize();
        upper.addScaledVector(line,-upper.dot(line));
        const out=upper.z*Math.sign(wrist.z-hips.z);
        if(out>bowed) { bowed=out; bowedAt=tick; }
        const height=wrist.y-w.groundY, spread=Math.abs(wrist.z-hips.z);
        assert.ok(height>.8 && height<1.02,rig+' ledge wrist height '+height+' at '+tick);
        assert.ok(spread>.3 && spread<.6,rig+' ledge wrist spread '+spread+' at '+tick);
      }
    });
    const mean=flex/samples*180/Math.PI;
    assert.ok(mean<50,rig+' ledge elbows bent '+mean+' degrees on average');
    assert.ok(bowed<.04,rig+' ledge elbow bowed out '+bowed+' m at '+bowedAt);
  }
});
