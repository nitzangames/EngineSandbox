import * as T from 'three';
import { angle } from '../balance.js';
import { carTypes, glazingFit } from '../cars.js';
import { practiceCar } from './practiceCar.js';

export function createCarModel(v) {
  const model=practiceCar(v);
  model.name=v.name;
  return model;
}

// One draw for the distant fleet. Reuse the full car's interpolated chassis
// transform, but skip the moving doors, interior, driver and wheel detail.
export function createDistantCars(spawns) {
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:1}),7*spawns.length);
  const local=new T.Matrix4(),glass=new T.Color(0x294c69),dark=new T.Color(0x192231);
  const paints=spawns.map(v=>new T.Color(v.color));
  mesh.frustumCulled=false; // The set of cars and their bounds change every frame.
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.setColorAt(0,dark);
  mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  mesh.count=0;
  function box(car,colour,x,y,z,w,h,d){
    local.makeScale(w,h,d).setPosition(x,y,z).premultiply(car.matrix);
    mesh.setMatrixAt(mesh.count,local);
    mesh.setColorAt(mesh.count++,colour);
  }
  function put(car,v,wreck){
    const {deck,roof,width,length,track,axle,radius,tyreWidth}=carTypes[v.body];
    const g=glazingFit[v.body],paint=wreck?dark:paints[v.id];
    car.updateMatrix();
    box(car,paint,0,(deck+.16)/2,0,width,deck-.16,length);
    box(car,glass,0,(deck+roof-.072)/2,(g.z0+g.z1+g.top0+g.top1)/4,
      g.width+g.base,roof-.072-deck,(g.z1-g.z0+g.top1-g.top0)/2);
    box(car,paint,0,roof-.036,(g.top0+g.top1)/2,2*g.width,.072,g.top1-g.top0);
    for(let i=0;i<4;i++)box(car,dark,(i&1?1:-1)*track/2,radius,(i<2?-1:1)*axle,tyreWidth,2*radius,2*radius);
  }
  function finish(){
    mesh.visible=mesh.count>0;
    if(mesh.visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  }
  return {mesh,put,finish};
}

export function placeVehicle(m,d,i,alpha,car) {
  m.position.set(d.px[i]+(d.x[i]-d.px[i])*alpha,d.py[i]+(d.y[i]-d.py[i])*alpha,d.pz[i]+(d.z[i]-d.pz[i])*alpha);
  m.rotation.set(d.pitch[i],d.prevYaw[i]+angle(d.yaw[i]-d.prevYaw[i])*alpha,d.roll[i],'YXZ');
  if(!car)return;
  const travel=d.prevTravel[i]+(d.travel[i]-d.prevTravel[i])*alpha;
  const steer=d.prevSteer[i]+(d.steer[i]-d.prevSteer[i])*alpha;
  for(const w of m.userData.wheels){
    w.pivot.rotation.y=w.front?steer:0;
    w.wheel.rotation.x=-travel/w.radius;
  }
  m.userData.tail.emissiveIntensity=d.braking[i]?2:.28;
}
