import { smooth } from './balance.js';
import { insidePart, RADIUS, STANDING_HEIGHT } from './walking/course.js';
import { allocateDoors, doorway } from './shopData.js';
export { shop, studioShops, shopParts, createPanels, doorway, wallDepth } from './shopData.js';

export function shopAt(shops,x,y,z) {
  for(const s of shops)if(Math.abs(x-s.x)<s.w/2&&Math.abs(z-s.z)<s.d/2&&y<s.ceiling.y)return s;
}

export function createDoors(shops) {
  const d=allocateDoors(shops);
  resetDoors(d);
  return d;
}

export function resetDoors(d) {
  d.direction.fill(0);d.target.fill(0);d.phase.fill(0);d.previous.fill(0);d.travel.fill(0);
  for(let i=0;i<d.entries.length;i++)projectDoor(d.panels,d.entries[i],0,0);
}

// Rotate hinged leaves about fixed jambs. For sliders only the width
// still exposed outside the wall pocket exists.
export function projectDoor(panels,e,travel,direction) {
  const half=e.opening/2, leaf=e.opening/e.count;
  const angle=travel*Math.PI/2,c=Math.cos(angle),s=direction*Math.sin(angle);
  for(let j=0;j<e.count;j++){
    const p=panels[e.first+j],side=j?1:-1;
    if(p.orientation){
      p.orientation.c=c;p.orientation.s=side*s;
      p.w=leaf;
      p.x=e.x+side*(half-leaf*c/2);
      p.z=e.z+leaf*s/2;
    }else{
      p.w=half*(1-travel);
      p.x=e.x+side*(half-p.w/2);
    }
  }
}

export function nearbyDoor(d,x,y,z) {
  for(let i=0;i<d.entries.length;i++) {
    const e=d.entries[i];
    if(Math.abs(x-e.x)<=e.opening/2+.32 && Math.abs(z-e.z)<=doorway.reach && Math.abs(y-e.y)<.48)return i;
  }
  return -1;
}

export function stepDoors(d,x,y,z,dt,occupants) {
  d.previous.set(d.travel);
  for(let i=0;i<d.entries.length;i++){
    if(d.phase[i]===d.target[i])continue;
    const e=d.entries[i];
    // Choose a side only at the latch. Walking through or reversing a
    // partially open pair must never flip the hinges to the opposite arc.
    if(!d.phase[i] && !d.direction[i] && e.kind!=='slide')d.direction[i]=z>=e.z?-1:1;
    const inHeight=y<e.y+doorway.height && y+STANDING_HEIGHT>e.y;
    if(!d.target[i] && inHeight && Math.abs(z-e.z)<RADIUS+doorway.depth/2-1e-6 &&
      Math.abs(x-e.x)<e.opening/2+RADIUS)d.target[i]=1;
    const delta=dt/doorway.seconds;
    const phase=d.target[i]?Math.min(1,d.phase[i]+delta):Math.max(0,d.phase[i]-delta);
    const travel=smooth(0,1,phase);
    projectDoor(d.panels,e,travel,d.direction[i]);
    // A closing edge reopens on contact. An opening edge waits if someone
    // gets between it and the jamb, without pushing or trapping the walker.
    let blocked=false;
    if(inHeight)for(let j=0;j<e.count;j++){
      if(insidePart(d.panels[e.first+j],x,z,RADIUS-1e-8))blocked=true;
    }
    if(occupants)for(let k=0;k<occupants.count;k++){
      for(let j=0;j<e.count;j++)if(insidePart(d.panels[e.first+j],occupants.x[k],occupants.z[k],RADIUS-1e-8))blocked=true;
    }
    if(blocked){
      projectDoor(d.panels,e,d.travel[i],d.direction[i]);
      d.target[i]=1;
      continue;
    }
    if(!phase)d.direction[i]=0;
    d.phase[i]=phase;d.travel[i]=travel;
  }
}
