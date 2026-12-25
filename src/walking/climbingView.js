import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { applyGrid } from './floor.js';

// Paint the routes onto the actual solids. The broad orange start leads
// to two lines. Highlight the current aim even before the player commits.
export function climbingView(scene, grid, course, stone) {
  const material = color => new THREE.MeshStandardMaterial({color});
  const faces=stone || applyGrid(material(0x385074),grid);
  const lip=stone ? material(0xe6bc78) : material(0x19bdaf), chalk=material(0xe1f0ff);
  const routes=[material(0xff922c),material(0xffc131),material(0x27dace)];
  const active=material(0xfff8ab);
  active.emissive.setHex(0x994900);
  const {wall,cap,holds}=course;
  const grips=[];
  function box(x,y,z,w,h,d,paint,r=0) {
    const geo=r ? new RoundedBoxGeometry(w,h,d,2,r) : new THREE.BoxGeometry(w,h,d);
    const mesh=new THREE.Mesh(geo,paint);
    mesh.position.set(x,y,z);
    mesh.receiveShadow=true;
    mesh.castShadow=h>.04;
    scene.add(mesh);
    return mesh;
  }
  for (const p of course.parts) {
    const i=holds.findIndex(h=>h.part===p);
    const paint=p===wall ? faces : p===cap ? lip : routes[holds[i].route];
    const mesh=box(p.x,p.y+p.h/2,p.z,p.w,p.h,p.d,paint,i<0 ? .008 : .024);
    if (i>=0 && p!==cap) grips[i]=mesh;
  }
  // Contrasting cap markings sit exactly above the two dismounts.
  for (let i=0;i<holds.length;i++) {
    const h=holds[i];
    if (h.part===cap) grips[i]=box(h.x-h.nx*.022,h.y-.068,h.z-h.nz*.022,
      h.side ? .055 : h.span,.115,h.side ? h.span : .055,routes[h.route],.013);
  }
  const front=wall.z+wall.d/2;
  box(wall.x,wall.y+.004,front+.94,1.33,.008,.056,routes[0]);
  for (const sign of [-1,1]) {
    box(wall.x+sign*.66,wall.y+.004,front+.72,.045,.008,.42,routes[0]);
    if(!stone) box(wall.x+sign*(wall.w/2-.065),wall.y+wall.h/2,front+.002,.036,wall.h,.005,chalk);
  }
  if(!stone) wallPicker(course);
  else for(const grip of grips)grip.layers.enable(1);
  let last=-1;
  return w=>{
    const activeId=w.nextHold>=0?w.nextHold:w.aimHold;
    if (activeId===last) return;
    if (last>=0) grips[last].material=routes[holds[last].route];
    if (activeId>=0) grips[activeId].material=active;
    last=activeId;
  };
}

function wallPicker(course) {
  const label=document.createElement('label');
  label.id='climb-layout';
  const selector=document.createElement('select');
  selector.add(new Option('Compact','compact'));
  selector.add(new Option('Standard','standard'));
  selector.add(new Option('Long reach','reach'));
  selector.add(new Option('Max gap','max'));
  selector.value=course.layout;
  selector.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.delete('replay');
    url.searchParams.set('wall',selector.value);
    location.href=url.href;
  };
  label.append('Wall ',selector);
  document.body.append(label);
}
