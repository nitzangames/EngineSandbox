import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, Vector3 } from 'three';
import { createDistricts, worldCars } from '../src/walking/worldData.js';
import { districtMesh } from '../src/art/districts.js';
import { createDistantCars } from '../src/art/carView.js';
import { carTypes } from '../src/cars.js';

test('districts cover each roof and wall once with outward-facing triangles',()=>{
  const {buildings}=createDistricts();
  const {geometry,userData}=districtMesh(buildings);
  assert.equal(userData.shells,buildings.length);
  const {position}=geometry.attributes,index=geometry.index;
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  const area=[0,0,0,0,0,0],expected=[0,0,0,0,0,0];
  for(const {w,h,d} of buildings){
    expected[0]+=h*d;expected[1]+=h*d;
    expected[2]+=w*d; // The underside is against the ground.
    expected[4]+=w*h;expected[5]+=w*h;
  }
  for(let i=0;i<index.count;i+=3){
    a.fromBufferAttribute(position,index.getX(i));
    b.fromBufferAttribute(position,index.getX(i+1));
    c.fromBufferAttribute(position,index.getX(i+2));
    const n=b.sub(a).cross(c.sub(a));
    assert.ok(n.lengthSq()>0);
    const axis=n.x?0:n.y?1:2;
    area[2*axis+(n.getComponent(axis)<0?1:0)]+=n.length()/2;
  }
  for(let i=0;i<6;i++)assert.ok(Math.abs(area[i]-expected[i])<.01);
});

test('distant traffic shares one batch and follows the interpolated chassis',()=>{
  const cars=createDistantCars(worldCars),car=new Group(),matrix=new Matrix4();
  const {mesh}=cars;
  car.position.set(8,60,-47);
  car.rotation.set(.1,1.4,-.2,'YXZ');
  for(const v of worldCars)cars.put(car,v,false);
  cars.finish();
  assert.equal(mesh.count,mesh.instanceMatrix.count);
  assert.ok(mesh.visible);
  mesh.getMatrixAt(0,matrix);
  const centre=new Vector3().setFromMatrixPosition(matrix);
  const {deck}=carTypes[worldCars[0].body];
  assert.ok(centre.distanceTo(new Vector3(0,(deck+.16)/2,0).applyMatrix4(car.matrix))<1e-5);
  mesh.count=0;
  cars.finish();
  assert.equal(mesh.visible,false);
});
