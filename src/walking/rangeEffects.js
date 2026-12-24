import { createShotEffects } from './shotEffects.js';
import * as T from 'three';
import { weapons,LAUNCHER,muzzleDepth,fanCount } from './equipment.js';
import {glow} from './rangeModels.js';

// One visible flash, one shared streak buffer, one independent travelling
// effect. The simulation can keep the latter alive across a slot change.
export function createRangeEffects(root,k,surfaces,round) {
  const up=new T.Vector3(0,1,0),dir=new T.Vector3(),end=new T.Vector3(),start=new T.Vector3();
  const hot=glow(0xfff5ab);
  const light=new T.PointLight(0xffb344,0,1.9);
  root.add(light);
  const streaks=new T.InstancedMesh(new T.CylinderGeometry(.005,.007,1,6),
    new T.MeshBasicMaterial({color:0xffdc89,toneMapped:false,transparent:true,depthWrite:false}),fanCount);
  const part=new T.Object3D();
  streaks.frustumCulled=false;
  root.add(streaks);
  const rocket=round?.clone() ?? new T.Group();
  root.add(rocket);
  const discharge=createShotEffects(root,k,rocket,surfaces);
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),hot,32);
  sparks.frustumCulled=false;root.add(sparks);
  function pose(position,rotation,a,visibility) {
    const r=weapons[k.source-1], active=r && a.item===k.source && visibility>.7;
    const f=active ? a.flash : 0;
    light.intensity=0;
    discharge(position,rotation,a,visibility);
    streaks.visible=f>.33 && k.source!==LAUNCHER;
    if(f>.33){
      start.set(r.id===LAUNCHER?.042*a.side:0,r.height,-muzzleDepth(r.id)).applyQuaternion(rotation).add(position);
      light.position.copy(start);light.intensity=f>.6 ? 3.2*f*f*f : 0;
      if(streaks.visible) {
        streaks.count=k.burst;
        streaks.material.opacity=.83*f;
        for(let i=0;i<k.burst;i++) {
          end.set(k.endX[i],k.endY[i],k.endZ[i]);
          dir.subVectors(end,start);
          const len=dir.length(), segment=Math.min(len,.86+len*.28);
          dir.normalize();
          part.position.lerpVectors(start,end,len>0 ? .5+(Math.min(1,(1-f)*1.72)-.5)*(1-segment/len) : 0);
          part.quaternion.setFromUnitVectors(up,dir);
          part.scale.set(1,segment,1);
          part.updateMatrix();streaks.setMatrixAt(i,part.matrix);
        }
        streaks.instanceMatrix.needsUpdate=true;
      }
    }
    sparks.visible=k.blast>0;
    if(sparks.visible) {
      const age=1-k.blast/.53;
      for(let i=0;i<sparks.count;i++) {
        part.position.set(k.impactX,k.impactY,k.impactZ);
        const p=i*2.399+k.shots;
        dir.set(Math.sin(p),Math.sin(3.7*p)+.37,Math.cos(p)).normalize();
        part.position.addScaledVector(dir,age*2.8*(.69+.3*Math.cos(i)));
        part.position.y-=age*age*1.3;
        part.scale.set(1,4,1).multiplyScalar((1-age)*.056);
        part.quaternion.setFromUnitVectors(up,dir);
        part.updateMatrix();sparks.setMatrixAt(i,part.matrix);
      }
      sparks.instanceMatrix.needsUpdate=true;
    }
  }
  return {pose};
}
