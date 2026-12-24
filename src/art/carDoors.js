import * as THREE from 'three';
import { carTypes, doorFit } from '../cars.js';
import { Batches, transform } from './vehicleGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Build in body coordinates so the two stampings share exactly the same
// edge. Only after batching do we move the door's origin to the hinge.
export function buildDoors(root,body,shell,trim,paint) {
  const fit=doorFit[body],spec=carTypes[body];
  const panels=[new Batches(),new Batches()];
  const panel=(side)=>panels[side<0?0:1];
  function finish(){
    // The floor pan and firewall have to remain opaque from inside the
    // cabin as well as underneath the parked car.
    const panY=body==='trail'?.314:body==='coupe'?.238:.202;
    const span=fit.back-fit.front;
    shell.add(new RoundedBoxGeometry(2*fit.x-.17,.06,span+.16,1,.009),trim,
      transform([0,panY-.03,(fit.front+fit.back)/2]));
    shell.add(new RoundedBoxGeometry(2*fit.x-.14,spec.deck-panY,.07,1,.01),trim,
      transform([0,(spec.deck+panY)/2,fit.front-.032]));
    root.userData.doors=panels.map((batch,index)=>{
      const side=index?1:-1;
      const length=fit.back-fit.front,mid=(fit.front+fit.back)/2;
      const depth=spec.deck-fit.sill;
      // Form the inside card, armrest, pull, bottom return and fixed threshold.
      const box=(target,m,x,y,z,w,h,l)=>
        target.add(new RoundedBoxGeometry(w,h,l,2,.014),m,transform([side*x,y,z]));
      box(batch,trim,fit.x-.107,fit.sill+depth*.47,mid,.088,depth*.94,length-.006);
      box(batch,trim,fit.x-.167,fit.sill+depth*.66,mid,.092,.061,length*.64);
      box(batch,paint,fit.x-.188,fit.sill+depth*.74,fit.front+fit.pull,.033,.052,.19);
      box(batch,trim,fit.x-.09,spec.deck-.061,mid,.118,.07,length-.022);
      box(batch,paint,fit.x-.067,fit.sill+.015,mid,.112,.038,length);
      for(const z of [fit.front+.012,fit.back-.012]){
        box(batch,paint,fit.x-.07,fit.sill+depth*.48,z,.128,depth*.955,.024);
        box(shell,trim,fit.x-.084,fit.sill+depth*.48,z<0?fit.front-.018:fit.back+.018,.122,depth*.963,.034);
      }
      box(shell,trim,fit.x-.098,fit.sill-.035,mid,.221,.07,length+.025);
      const pivot=new THREE.Group(),skin=new THREE.Group();
      pivot.name=side<0?'Left front door':'Right front door';
      pivot.position.set(side*fit.x,0,fit.front);
      skin.position.copy(pivot.position).negate();
      batch.finish(skin,pivot.name);
      pivot.add(skin);root.add(pivot);
      return pivot;
    });
  }
  return {panel,finish};
}
