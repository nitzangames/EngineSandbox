import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, Scene } from 'three';
import { cliffsideRuins } from '../src/walking/ruins.js';
import { aqueductView } from '../src/walking/aqueductView.js';
import { crossingView } from '../src/walking/ruinsCrossingView.js';
import { batch } from '../src/walking/rangeModels.js';
import { checkFaces } from './checkFaces.js';

test('moving platforms and breaking ledges have no overlapping faces at the rim',()=>{
  const {aqueduct,crossing,surfaces}=cliffsideRuins();
  const scene=new Scene(),cube=new BoxGeometry();
  const solid=(geometry,material)=>{
    const mesh=new Mesh(geometry,material);
    scene.add(mesh);
    return mesh;
  };
  const skipStatic=()=>{};
  aqueductView(scene,aqueduct,skipStatic,skipStatic,cube,solid)([...surfaces])(1);
  crossingView(scene,crossing,skipStatic,solid,cube)(1,crossing.ferry);

  // Bake each moving assembly in its own coordinates so the trim,
  // planks and base are compared on the same planes throughout the ride.
  for(const p of [...aqueduct.platforms,...aqueduct.stones,crossing.ferry,...crossing.slabs]){
    const z=(p.front+p.back)/2;
    const group=scene.children.find(g=>g.isGroup && Math.abs(g.position.x-p.x)<1e-6 &&
      Math.abs(g.position.y-p.frontY)<1e-6 && Math.abs(g.position.z-z)<1e-6);
    assert.ok(group?.children.length,'Missing platform at '+z);
    checkFaces(batch(group));
  }
});
