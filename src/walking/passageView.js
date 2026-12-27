import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { partHit } from './course.js';
import { applyGrid } from './floor.js';
import { DESCENT, SIDLE, SQUEEZE } from './passages.js';
import { smooth } from '../balance.js';

function lettering(text) {
  const canvas=document.createElement('canvas');
  canvas.width=1024; canvas.height=256;
  const g=canvas.getContext('2d');
  g.font='italic 900 180px Arial';
  g.fillStyle='#ffca43';
  g.fillText(text.slice(0,2),12,193);
  g.fillStyle='#ecf9ff';
  g.font='900 94px Arial';
  g.fillText(text.slice(3).toUpperCase(),265,168,735);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;
  return new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false});
}

export function passageView(scene,grid,course,chosen) {
  const {parts,surfaces,x,y,stages}=course;
  const mat=color=>new THREE.MeshStandardMaterial({color});
  const deck=applyGrid(mat(0x6886a8),grid);
  const deep=mat(0x142c4d), light=mat(0xe5f6ff), gold=mat(0xffae19), teal=mat(0x14cdbd);
  const blue=applyGrid(mat(0x25497c),grid);
  const cuts=[];
  const unit=new THREE.BoxGeometry();
  function box(cx,base,cz,w,h,d,paint,round=0) {
    const geo=round ? new RoundedBoxGeometry(w,h,d,2,round) : unit;
    const mesh=new THREE.Mesh(geo,paint);
    if(!round)mesh.scale.set(w,h,d);
    mesh.position.set(cx,base+h/2,cz);
    mesh.castShadow=h>.07;
    mesh.receiveShadow=true;
    scene.add(mesh);
    return mesh;
  }
  function print(text,cx,cy,cz,w,yaw=0,floor=false) {
    const stamp=new THREE.Mesh(new THREE.PlaneGeometry(w,w/4),lettering(text));
    stamp.position.set(cx,cy,cz);
    stamp.rotation.y=yaw;
    if(floor)stamp.rotation.x=-Math.PI/2;
    scene.add(stamp);
    return stamp;
  }
  for(const p of surfaces) {
    const mid=(p.front+p.back)/2, length=p.front-p.back;
    const slope=Math.atan2(p.backY-p.frontY,length);
    const cy=(p.frontY+p.backY)/2;
    // Place the top plane exactly on the same two elevations as the sweep.
    function strip(dx,w,h,base,paint) {
      const offset=base+h/2;
      const m=box(p.x+dx,cy+offset*Math.cos(slope)-h/2,mid+offset*Math.sin(slope),
        w,h,length/Math.cos(slope),paint);
      m.rotation.x=slope;
    }
    if (!slope) box(p.x,0,mid,p.w,p.frontY-.26,length,deep);
    strip(0,p.w,.26,-.26,deck);
    for(const dir of [-1,1]) {
      strip(dir*(p.w/2-.05),.09,.01,0,teal);
      strip(dir*(p.w/2+.003),.008,.09,-.17,teal);
    }
    if(slope) {
      for(let i=0;i<10;i++) for(const dir of [-1,1]){
        const a=(i+.5)/10;
        const m=box(x+dir*1.83,p.frontY+(p.backY-p.frontY)*a+.009,p.front-length*a,.27,.012,.10,light);
        m.rotation.x=slope;
      }
    }
  }
  for(const p of parts) {
    const mesh=box(p.x,p.y,p.z,p.w,p.h,p.d,p.cut?applyGrid(mat(0x25497c),grid):blue,.028);
    if(p.cut) {
      mesh.material.transparent=true;
      let outline;
      if (p===course.slot.other) {
        const edges=new THREE.EdgesGeometry(unit);
        outline=new THREE.LineSegments(edges,new THREE.LineBasicMaterial({color:0xb0edf8,transparent:true}));
        outline.scale.set(p.w,p.h,p.d);
        outline.position.copy(mesh.position);
        scene.add(outline);
      }
      cuts.push({mesh,p,outline,marks:[]});
    }
  }
  for(const s of stages) {
    const text='0'+s.type+' '+s.label;
    if (s.type===SQUEEZE || s.type===SIDLE) {
      const p=s.wall;
      const face=p.x+p.w/2;
      print(text,face+.01,y+2.11,p.z,2.8,Math.PI/2);
      if(s.type===SQUEEZE) print(text,p.x,y+2.33,s.front+.012,1.98);
      for(const edge of [s.front-.085,s.back+.085])box(face+.003,y,edge,.016,3.11,.09,teal);
      box(face+.008,y+.10,p.z,.014,.047,p.d-.22,gold);
      box(face+.008,y+2.93,p.z,.015,.055,p.d-.22,teal);
      if(s.type===SQUEEZE) {
        for(const dir of [-1,1]){
          box(x+dir*.43,y+.003,p.z,.058,.01,p.d+.48,gold);
          for(let i=0;i<6;i++)box(x+dir*(.56+i*.275),y+.01,s.front+.27,.16,.012,.42,gold).rotation.y=dir*.42;
        }
      }
    } else if (s.type!==DESCENT) {
      const roof=s.other;
      cuts.find(c=>c.p===roof).marks.push(
        print(text,x,roof.y+.19,s.front+.012,1.52),
        print(text,roof.x+roof.w/2+.01,roof.y+.19,roof.z,1.5,Math.PI/2),
        box(x,roof.y,s.front+.015,roof.w,.04,.027,gold),
        box(roof.x+roof.w/2+.006,roof.y,roof.z,.018,.04,roof.d,gold)
      );
      box(x-.84,y,s.front+.006,.07,roof.y-y,.024,teal);
      cuts.find(c=>c.p===s.near).marks.push(box(x+.84,y,s.front+.006,.07,roof.y-y,.024,teal));
    } else print(text,x,y+.014,s.front+.76,2.55,0,true);
    for(const dir of [-1,1])for(const offset of [1.58,1.92]) {
      const m=box(x+dir*.142,y+.011,s.front+offset,.36,.014,.086,gold);
      m.rotation.y=-dir*.52;
    }
  }
  box(x,.006,course.finish,4.4,.014,.26,teal);
  print('05 FINISH',x,.028,course.finish-1,2.56,0,true);

  stagePicker(stages,chosen);
  return passageCamera(course,parts,cuts);
}

export function stagePicker(stages,chosen) {
  const label=document.createElement('label');
  label.id='passage-stage';
  const select=document.createElement('select');
  select.setAttribute('aria-label','Start at');
  for (const s of stages) select.add(new Option((s.type?'0'+s.type+'  ':'')+s.label,s.id));
  select.value=chosen.id;
  select.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.delete('replay');
    url.searchParams.set('stage',select.value);
    location.href=url.href;
  };
  label.append('Start at ',select);
  document.body.append(label);
}

export function passageCamera(course,parts,cuts) {
  const {x,y,stages}=course;
  // Cut away only the near panels. Leave the profile of the slot and
  // the lower edge of each ceiling visible during inspection.
  return {
    cameraParts:parts.filter(p=>!p.cut),
    angle(w) {
      let mix=0;
      for(const s of stages) {
        const outside=Math.max(w.z-s.front,s.back-w.z);
        const target=s.type===DESCENT ? .55 : s.type===SIDLE ? .98 : 1.22;
        const approach=s===course.slot && w.z>s.front;
        mix=Math.max(mix,target*(1-smooth(.05,approach ? 3.9 : 4.9,outside)));
      }
      return mix;
    },
    update(w,focus,camera,dt) {
      for (const {mesh,p,outline,marks,stage,overhang} of cuts) {
        const roof=p.y>y;
        const outside=Math.abs(w.z-p.z)-p.d/2;
        // Keep the ruins facade solid when a jump or an off-centre
        // approach stops against it. Only cut into the active opening.
        const near=stage ? (course.surfaces.passages[w.passage-1]===stage ? 1-smooth(.1,1.1,outside) : 0) :
          1-smooth(.2,2.6,outside);
        const side=roof ? smooth(p.y,p.y+.35,camera.y) : smooth(x+.1,x+.58,camera.x);
        // On the way out the eye may still be behind the panel. Keep a
        // clear sightline until both ends of the boom have passed it.
        const blocked=partHit(p,focus.x,focus.y,focus.z,camera.x-focus.x,
          camera.y-focus.y,camera.z-focus.z,.23,.12)<1;
        // Keep the overhang visible from the approach, then reveal
        // the destination grip as the runner settles into the hang.
        const target=blocked ? 1 : near*(overhang ? w.hangBlend : side);
        const range=outline ? .85 : .97;
        const prior=(1-mesh.material.opacity)/range;
        const fade=THREE.MathUtils.damp(prior,target,target>prior ? 35 : 11,dt);
        mesh.material.opacity=1-range*fade;
        mesh.material.depthWrite=fade<.05;
        if(outline) outline.material.opacity=.64*fade;
        for(const mark of marks)mark.visible=fade<.45;
      }
    }
  };
}
