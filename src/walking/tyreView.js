import * as T from 'three';
import { trailCapacity } from '../cars.js';
import { rimRadius } from '../carShots.js';
import { STEP } from './controller.js';

export function wheelDamage(car,spec){
  const wheels=car.userData.wheels;
  for(const w of wheels){
    w.tread=w.wheel.children.find((node)=>node.material.name==='tire rubber');
    w.bit=1<<((w.front?0:2)+(w.side>0?1:0));
  }
  return (d,i,alpha,spring,pitch,roll)=>{
    const flats=d.flats[i],drop=spec.radius-rimRadius(spec);
    const fl=flats&1,fr=(flats>>1)&1,rl=(flats>>2)&1,rr=flats>>3;
    const road=d.inverted[i] || d.airborne[i]?0:drop;
    const sink=road*(fl+fr+rl+rr)*.25;
    const lean=road*(fl+rl-fr-rr)/(spec.track*2);
    const dip=road*(rl+rr-fl-fr)/(spec.axle*4);
    car.position.y-=sink;car.rotation.x+=dip;car.rotation.z+=lean;
    const locked=T.MathUtils.lerp(d.prevWheelSlide[i],d.wheelSlide[i],alpha);
    const travel=T.MathUtils.lerp(d.prevTravel[i],d.travel[i],alpha);
    for(const w of wheels){
      const flat=flats&w.bit;
      w.tread.visible=!flat;
      const radius=flat?w.radius-drop:w.radius;
      w.pivot.position.y=radius+sink+(pitch+dip)*w.pivot.position.z-(roll+lean)*w.pivot.position.x-spring;
      w.wheel.rotation.x=-(travel-(w.front?0:locked))/radius;
    }
  };
}

// Reuse the tyre contact samples for rubber, smoke and hot metal. All
// three stay on the driven path when the car changes direction.
export function tyreEffects(scene,d){
  const marks=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x262932,transparent:true,opacity:.68,depthWrite:false}),trailCapacity);
  marks.frustumCulled=false;marks.renderOrder=1;
  scene.add(marks);
  // Each bare wheel can leave two hot fragments per tick for .32 s.
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),
    d.flats.length*4*2*Math.ceil(.32/STEP));
  sparks.frustumCulled=false;sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(sparks);
  const hot=new T.Color(),axis=new T.Vector3(0,0,1),dir=new T.Vector3();
  const m=new T.Object3D();
  let written=0;
  return (alpha,puff)=>{
    if(written>d.trails)written=0;
    const end=d.trails;
    if(written!==end){
      for(let j=Math.max(written,end-trailCapacity);j<end;j++){
        const k=j%trailCapacity,x=d.skidStartX[k],z=d.skidStartZ[k],dx=d.skidEndX[k]-x,dz=d.skidEndZ[k]-z;
        m.position.set(x+dx*.5,.019,z+dz*.5);
        m.rotation.y=Math.atan2(dx,dz);m.scale.set(d.rim[k]?.054:.186,1,Math.hypot(dx,dz)+.018);
        m.updateMatrix();marks.setMatrixAt(k,m.matrix);
      }
      written=end;marks.instanceMatrix.needsUpdate=true;
    }
    marks.count=Math.min(end,trailCapacity);
    let count=0;
    const now=d.clock-(1-alpha)*STEP;
    for(let j=end-1;j>=Math.max(0,end-trailCapacity);j--){
      const k=j%trailCapacity,t=now-d.skidTime[k];
      if(t>1)break;
      const x=d.skidEndX[k],z=d.skidEndZ[k];
      if(d.rim[k]){
        if(t<0 || t>.31)continue;
        for(let n=0;n<2;n++){
          const seed=k*2.39+n*3,up=1.27+Math.sin(seed*17)*.88;
          const y=.045+t*(up-6*t);
          if(y<.015)continue;
          const vx=Math.sin(seed)*2-(x-d.skidStartX[k])*.14/STEP;
          const vz=Math.cos(seed)*2-(z-d.skidStartZ[k])*.14/STEP;
          dir.set(vx,up-12*t,vz).normalize();
          m.position.set(x+t*vx,y,z+t*vz);m.quaternion.setFromUnitVectors(axis,dir);
          m.scale.set(.015,.015,.095-.22*t);m.updateMatrix();
          sparks.setMatrixAt(count,m.matrix);
          sparks.setColorAt(count++,hot.setRGB(1,Math.max(.09,.8-2.9*t),.025));
        }
        if(t<.1)puff(x,.07,z,.19,1.05,.65-5*t,k);
      }else if(t>0 && k%3!==0){
        puff(x+t*.25,.16+t*.83,z,.78+t*1.65,-1,.7*(1-t)**2,k+.3*t);
      }
    }
    sparks.count=count;
    if(count)sparks.instanceMatrix.needsUpdate=sparks.instanceColor.needsUpdate=true;
  };
}
