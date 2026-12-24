import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderScale } from '../src/walking/renderScale.js';

function run(scale,hz,seconds) {
  for(let i=0;i<hz*seconds;i++)scale.sample(1000/hz);
}

test('sustained missed refreshes reduce pixel density, steady frames slowly restore it',()=>{
  const scale=createRenderScale(2);
  run(scale,52,1);
  assert.equal(scale.fps,52);
  assert.equal(scale.ratio,1.5);
  run(scale,60,5);
  assert.equal(scale.ratio,1.5);
  run(scale,60,6);
  assert.equal(scale.ratio,2);
  run(scale,30,5);
  assert.equal(scale.ratio,1);
  run(scale,120,22);
  assert.equal(scale.ratio,2);
});

test('a slow load, a background tab and occasional dropped frames preserve sharpness',()=>{
  const scale=createRenderScale(2);
  scale.sample(200);
  run(scale,60,1);
  scale.sample(5000);
  for(let i=0;i<600;i++)scale.sample(i%60===0?45:1000/60);
  assert.equal(scale.ratio,2);
  assert.equal(scale.fps,58);
});

test('one short burst straddling two windows only lowers resolution once',()=>{
  const scale=createRenderScale(2);
  run(scale,60,.5);
  run(scale,30,1);
  run(scale,60,1);
  assert.equal(scale.ratio,1.5);
});

test('scaling respects fractional display ratios and never reduces a 1x canvas',()=>{
  for(const max of [.8,1,1.25,1.75]){
    const scale=createRenderScale(max);
    run(scale,35,4);
    assert.equal(scale.ratio,Math.min(1,max));
    run(scale,60,24);
    assert.equal(scale.ratio,max);
  }
});
