import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Box3, SkinnedMesh } from 'three';
import { mannequin } from '../src/art/mannequin.js';
import { createWalkerModels } from '../src/walking/actor.js';
import { runnerFile } from '../src/walking/runner.js';
import { RADIUS, STANDING_HEIGHT } from '../src/walking/course.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';

test('the player and replay keep Breakwater when practice NPCs use mannequins', async () => {
  const { scene } = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const body = model => model.getObjectByName('studio-runner');
  const { geometry, material, skeleton } = body(scene);
  const [player, rival, pedestrian] = createWalkerModels(scene, 3, { mannequinNPCs: true });
  assert.equal(body(player).geometry, geometry);
  assert.equal(body(player).material, material);
  assert.equal(body(player).castShadow, true);
  assert.notEqual(body(rival).geometry, geometry);
  assert.ok(body(rival).geometry.attributes.color);
  assert.equal(body(pedestrian).geometry, body(rival).geometry);
  assert.notEqual(body(pedestrian).skeleton, body(rival).skeleton);
  const [, ghost] = createWalkerModels(scene, 2);
  assert.equal(body(ghost).geometry, geometry);
  assert.notEqual(body(ghost).skeleton, skeleton);
});

for(const comparison of [false,true]){
  const file=comparison?'practice-dummy.glb':runnerFile;
  test(file+' practice skin keeps the original joints and fits the standing capsule',async()=>{
    const {scene,animations}=await loadWalkerRig({path:'public/characters/'+file,withMesh:true});
    const skin=scene.getObjectByName(comparison?'humanoid':'studio-runner');
    assert.ok(skin instanceof SkinnedMesh);
    const skeleton=skin.skeleton;
    mannequin(scene,comparison);
    assert.equal(skin.skeleton,skeleton);
    assert.equal(skin.material.map,null);
    const {position,skinIndex,skinWeight}=skin.geometry.attributes;
    for(let i=0;i<position.count;i++){
      assert.ok(skinIndex.getX(i)<skeleton.bones.length);
      assert.equal(skinWeight.getX(i),1);
    }
    const mixer=new AnimationMixer(scene);
    mixer.clipAction(animations.find(a=>a.name==='idle')).play();
    for(let n=0;n<4;n++){
      mixer.update(.3);
      scene.updateMatrixWorld(true);
      const {min,max}=new Box3().setFromObject(scene,true);
      assert.ok(Math.abs(min.y)<.01 && max.y>1.5 && max.y<STANDING_HEIGHT);
      assert.ok(min.x> -RADIUS && max.x<RADIUS);
    }
  });
}
