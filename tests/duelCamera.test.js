import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {createDuelCamera} from '../src/walking/duelCamera.js';
import {cameraSolids,duelDecks,yardX} from '../src/walking/rivalYard.js';

test('a close wall shortens the boom while the lens keeps the aim ray and projection scale',()=>{
  const lens=createDuelCamera(cameraSolids);
  const camera=new PerspectiveCamera(40,1.6,.05,160);
  const focus=new Vector3(yardX+.75,1.55,14.92);
  for(const pitch of [-.35,0,.62]){
    const eye=new Vector3(0,Math.sin(pitch),Math.cos(pitch));
    const depth=lens.solve(focus,eye,yardX,focus.z,2.11,1,1/60);
    assert.ok(depth<.4 && depth>.2 && lens.framing===2.11);
    camera.position.copy(focus).addScaledVector(eye,depth);
    camera.lookAt(focus);camera.updateMatrixWorld();
    lens.project(camera);
    for(const range of [0,5,20]){
      const target=focus.clone().addScaledVector(eye,-range);
      const point=target.clone().project(camera);
      assert.ok(Math.hypot(point.x,point.y)<1e-8);
      assert.ok(point.unproject(camera).distanceTo(target)<1e-7);
      const edge=target.add(new Vector3(.25,0,0)).project(camera);
      const size=(2.11+range)*camera.aspect*Math.tan(camera.fov*Math.PI/360);
      assert.ok(Math.abs(edge.x*size-.25)<1e-8);
    }
  }
});

test('the rear post clears without fading the facing deck or a wall alongside the runner',()=>{
  const lens=createDuelCamera(cameraSolids);
  const focus=new Vector3(yardX+5,1.19,7.3),eye=new Vector3(0,0,1);
  const post=cameraSolids.findIndex(b=>b.x===yardX+4.9 && b.frontY>3);
  const deck=cameraSolids.indexOf(duelDecks[1]);
  for(const sign of [1,-1]){
    eye.z=sign;
    lens.solve(focus,eye,focus.x,focus.z,5.32,0,1/60);
    assert.equal(lens.opacity[post],sign===1 ? 0 : 1);
    assert.equal(lens.opacity[deck],sign===1 ? 1 : 0);
  }
  focus.set(yardX,1.55,15.1);
  lens.solve(focus,eye.set(-1,0,0),yardX,14.92,2.11,1,1/60);
  assert.equal(lens.opacity[cameraSolids.findIndex(b=>b.front>15.5)],1);
});

test('the framing spring is time based and a rematch clears its history',()=>{
  const focus=new Vector3(yardX+4.8,1.2,7.3),eye=new Vector3(0,0,1);
  let reference=0;
  for(const hz of [30,60,120]){
    const lens=createDuelCamera(cameraSolids);
    for(let i=0;i<hz/2;i++)lens.solve(focus,eye,focus.x,focus.z,5.32,0,1/hz);
    assert.ok(lens.framing>3.3 && lens.framing<3.6);
    if(reference)assert.ok(Math.abs(reference-lens.framing)<1e-7);
    reference=lens.framing;
    lens.reset();
    lens.solve(new Vector3(yardX+.86,1.01,7.3),eye,yardX,7.3,5.32,0,1/hz);
    assert.equal(lens.framing,5.32);
  }
});
