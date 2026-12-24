import * as THREE from 'three';
import { rayBox } from '../rayBox.js';

// The arena has flat-topped blocks. Sweep the shoulder and the runner's
// sight line against the same boxes, including their raised trim.
function room(blocks,x,y,z,eye,limit){
  const pad=.095;
  for(const b of blocks){
    const hit=rayBox(x,y,z,eye.x,eye.y,eye.z,b.x,-pad,(b.front+b.back)*.5,
      b.w+2*pad,b.frontY+2*pad,b.front-b.back+2*pad);
    limit=Math.min(limit,hit);
  }
  return Math.max(.02,limit);
}

export function createDuelCamera(blocks){
  const shift=new THREE.Matrix4();
  // One value per solid. The final slot holds the permanent floor paint.
  const opacity=new Float32Array(blocks.length+1).fill(1);
  let squeeze=0,speed=0,offset=0,initialized=false;
  const rig={
    aperture:0,framing:0,opacity,
    reset(){
      squeeze=speed=offset=0;
      initialized=false;
    },
    get tight(){return squeeze;},
    shoulder(focus,yaw,target,dt){
      // Ease in as a corner approaches the shoulder. A single side ray
      // changes length abruptly on passing the end of a block.
      const sx=Math.cos(yaw)*Math.sign(target),sz=-Math.sin(yaw)*Math.sign(target);
      let limit=Math.abs(target);
      for(const b of blocks){
        const dx=THREE.MathUtils.clamp(focus.x,b.x-b.w*.5,b.x+b.w*.5)-focus.x;
        const dz=THREE.MathUtils.clamp(focus.z,b.back,b.front)-focus.z;
        const dist=Math.hypot(dx,dz);
        if(dist<.01 || dist>limit+.3)continue;
        const toward=THREE.MathUtils.smoothstep((dx*sx+dz*sz)/dist,.05,.75);
        const height=1-THREE.MathUtils.smoothstep(focus.y-b.frontY,.1,.48);
        limit=THREE.MathUtils.lerp(limit,THREE.MathUtils.clamp(dist-.29,0,limit),toward*height);
      }
      target=Math.sign(target)*limit;
      offset=initialized ? THREE.MathUtils.damp(offset,target,12,dt) : target;
      initialized=true;
      return offset;
    },
    solve(focus,eye,x,z,desired,zoom,dt){
      // A zoom is a framing input, not evidence of a nearby wall.
      const floor=eye.y<0 ? Math.max(.12,(focus.y-.14)/-eye.y) : Infinity;
      const limit=Math.min(Math.max(desired,5.05),floor);
      const center=room(blocks,x,focus.y,z,eye,limit);
      const shoulder=room(blocks,focus.x,focus.y,focus.z,eye,limit);
      const clear=Math.min(center,shoulder);
      // Contact is immediate. Composition follows a critically damped
      // spring, so brushing an edge cannot jump the perspective in one frame.
      const target=1-THREE.MathUtils.smoothstep(clear,1.6,5.05);
      const rate=target>squeeze ? 12 : 7;
      const decay=Math.exp(-rate*dt),error=squeeze-target;
      const drift=(speed+rate*error)*dt;
      squeeze=THREE.MathUtils.clamp(target+(error+drift)*decay,0,1);
      speed=(speed-rate*drift)*decay;
      rig.framing=Math.min(floor,desired*(1-.36*squeeze*(1-zoom)));
      rig.aperture=Math.min(clear,rig.framing);
      // Clear the corridor from the runner to the lens only on the
      // camera side. No changes to the surfaces, hit tests or shadows.
      const dx=focus.x-x+eye.x*rig.framing,dz=focus.z-z+eye.z*rig.framing;
      const length=Math.max(.001,Math.hypot(dx,dz));
      const nx=dx/length,nz=dz/length;
      for(let i=0;i<blocks.length;i++){
        const b=blocks[i],hx=b.w*.5,hz=(b.front-b.back)*.5;
        const cx=b.x-x,cz=(b.back+b.front)*.5-z;
        const qx=cx-THREE.MathUtils.clamp(cx,-hx,hx);
        const qz=cz-THREE.MathUtils.clamp(cz,-hz,hz);
        const distance=Math.hypot(qx,qz);
        // Signed clearance from the lens to the block's closest face.
        // Even a grazing camera must clear the wall completely.
        const beyond=(qx*dx+qz*dz)/Math.max(.001,distance)-distance;
        const along=Math.max(0,cx*nx+cz*nz-hx*Math.abs(nx)-hz*Math.abs(nz));
        const gap=Math.max(Math.abs(cx*nz-cz*nx)-hx*Math.abs(nz)-hz*Math.abs(nx),
          Math.abs(cx-dx*.5)-hx-Math.abs(dx*.5),Math.abs(cz-dz*.5)-hz-Math.abs(dz*.5));
        const height=focus.y+eye.y*rig.framing*Math.min(1,along/length);
        const rear=THREE.MathUtils.smoothstep(beyond,-.098,-.038)*THREE.MathUtils.smoothstep(distance,.015,.2);
        const obstacle=1-THREE.MathUtils.smoothstep(height-b.frontY,.03,.52);
        opacity[i]=1-rear*obstacle*(1-THREE.MathUtils.smoothstep(gap,.76,1.37));
      }
      return rig.aperture;
    },
    project(camera){
      // Recess the optical centre when the physical boom has to retract.
      // Retain a short near plane so the backs of the shoes remain intact.
      // Translation along camera Z leaves the centre aiming ray intact.
      const extra=rig.framing-rig.aperture;
      camera.near=.05;
      camera.updateProjectionMatrix();
      if(extra>0){
        camera.projectionMatrix.multiply(shift.makeTranslation(0,0,-extra));
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
    }
  };
  return rig;
}
