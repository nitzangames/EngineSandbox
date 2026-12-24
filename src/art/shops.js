import * as T from 'three';
import { applyGrid } from '../walking/floor.js';
import { createPanels, doorway, projectDoor } from '../shops.js';

const matte=(color)=>new T.MeshStandardMaterial({color,roughness:1});

// All markings are painted into the face itself. No decals, duplicate
// floor, transparent panes, or moving handles passing through a wall.
function marking(w,h,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'));
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshStandardMaterial({map,roughness:1});
}

const signs={
  swing:{number:'01',band:'#ffab36',panel:'#f68620'},
  slide:{number:'02',band:'#40dddb',panel:'#119fa9'},
  single:{number:'03',band:'#c9afff',panel:'#9161dc'}
};
function label(kind) {
  return marking(1024,256,c=>{
    c.fillStyle='#20344a';c.fillRect(0,0,1024,256);
    c.fillStyle=signs[kind].band;c.fillRect(0,0,244,256);
    c.textBaseline='middle';c.textAlign='center';c.font='bold 142px Arial';
    c.fillStyle='#142437';c.fillText(signs[kind].number,122,137);
    c.fillStyle='#ffffff';c.font='bold 124px Arial';c.fillText(kind.toUpperCase(),634,137,722);
  });
}

// UV zero is the meeting edge on both faces. The sliding pair keeps a
// constant texel scale as each panel retracts into its pocket.
function panelPaint(kind) {
  return marking(384,1152,c=>{
    c.fillStyle=signs[kind].panel;c.fillRect(0,0,384,1152);
    c.fillStyle='#20344a';c.fillRect(0,0,6,1152);c.fillRect(0,1105,384,47);
    if(kind==='single'){
      c.fillRect(26,612,79,56);
      c.fillStyle='#f2f7fc';c.fillRect(32,619,67,33);
    }else if(kind==='swing'){
      c.fillRect(36,615,312,56);
      c.fillStyle='#f2f7fc';c.fillRect(44,623,296,34);
    }else{
      c.fillRect(40,489,40,263);
      c.fillStyle='#f2f7fc';c.fillRect(47,496,26,249);
      c.beginPath();c.moveTo(179,549);c.lineTo(249,619);c.lineTo(179,689);
      c.lineWidth=21;c.strokeStyle='#f2f7fc';c.stroke();
    }
  });
}

export function createShopView(scene,grid,shops,doors) {
  const wall=applyGrid(matte(0xc9d7e4),grid),block=applyGrid(matte(0x738fa9),grid);
  const frame=matte(0x26394c),cap=matte(0x536e88),unit=new T.BoxGeometry();
  const root=new T.Group();
  scene.add(root);
  function box(x,y,z,w,h,d,mat){
    const mesh=new T.Mesh(unit,mat);
    mesh.position.set(x,y+h/2,z);mesh.scale.set(w,h,d);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  const jamb=.12;
  for(const s of shops){
    const sign=label(s.kind),lintel=(s.opening+2*jamb)/4;
    for(const p of s.walls){
      if(p.y>s.y)continue; // Split the header into a sign and the wall above it.
      if(p.w>p.d){
        const side=Math.sign(p.x-s.x);
        box(p.x+side*jamb/2,p.y,p.z,p.w-jamb,p.h,p.d,wall);
        box(s.x+side*(s.opening+jamb)/2,p.y,p.z,jamb,doorway.height,p.d,frame);
      }else box(p.x,p.y,p.z,p.w,p.h,p.d,wall);
    }
    for(const e of s.entrances.slice(0,2)){
      const top=doorway.height+lintel;
      box(e.x,e.y+doorway.height,e.z,s.opening+2*jamb,lintel,s.walls[0].d,[frame,frame,frame,frame,sign,sign]);
      box(e.x,e.y+top,e.z,s.opening+2*jamb,s.h-top,s.walls[0].d,wall);
    }
    for(const r of s.roofParts)box(r.x,r.y,r.z,r.w,r.h,r.d,cap);
    if(s.hatch){
      const {x,z,w,d}=s.hatch, {y,h}=s.ceiling, trim=.14, gold=matte(0xffb72e);
      for(const side of [-1,1]){
        box(x,y-.006,z+side*((d+trim)/2-.005),w+2*trim,h+.012,trim,gold);
        box(x+side*((w+trim)/2-.005),y-.006,z,trim,h+.012,d-.01,gold);
      }
    }
    for(const p of s.fixtures)box(p.x,p.y,p.z,p.w,p.h,p.d,block);
  }
  const panels=createPanels(doors.entries);
  const paints={swing:panelPaint('swing'),slide:panelPaint('slide'),single:panelPaint('single')};
  const owners=doors.entries.flatMap(e=>Array.from({length:e.count},()=>e));
  const leaves=panels.map((p,j)=>{
    const mat=paints[owners[j].kind];
    const node=box(p.x,p.y+.006,p.z,p.w,p.h-.012,p.d,[frame,frame,frame,frame,mat,mat]);
    const geometry=node.geometry=unit.clone();
    const {position,uv}=geometry.attributes;
    const side=j===owners[j].first?-1:1;
    for(let k=0;k<uv.count;k++)uv.setX(k,.5+side*position.getX(k));
    return node;
  });
  function update(alpha){
    for(let i=0;i<doors.entries.length;i++){
      const t=doors.previous[i]+(doors.travel[i]-doors.previous[i])*alpha;
      projectDoor(panels,doors.entries[i],t,doors.direction[i]);
    }
    for(let j=0;j<panels.length;j++){
      const p=panels[j],node=leaves[j];
      node.visible=p.w>.001;
      if(!node.visible)continue;
      node.position.x=p.x;node.position.z=p.z;
      if(p.orientation){
        node.rotation.y=Math.atan2(p.orientation.s,p.orientation.c);
        // Recess the free corners slightly so they never intersect on release.
        node.scale.x=p.w-.005;
      }else if(node.scale.x!==p.w){
        node.scale.x=p.w;
        const {position,uv}=node.geometry.attributes;
        const side=j===owners[j].first?-1:1;
        for(let k=0;k<uv.count;k++)uv.setX(k,(.5+side*position.getX(k))*p.w*2/owners[j].opening);
        uv.needsUpdate=true;
      }
    }
  }
  // Carry the shoulder through an open frame. A lateral ray alone clears
  // the jamb as soon as the player passes it, while the camera is still outside.
  function shoulderRoom(x,z,yaw,distance,alpha){
    const facing=Math.cos(yaw);
    let offset=.46;
    for(let i=0;i<doors.entries.length;i++){
      const e=doors.entries[i],dx=x-e.x,dz=z-e.z;
      if(Math.abs(dx)>e.opening || Math.abs(dz)>distance+1)continue;
      const t=T.MathUtils.lerp(doors.previous[i],doors.travel[i],alpha);
      const across=1-T.MathUtils.smoothstep(Math.abs(dx),e.opening/2,e.opening);
      const along=1-T.MathUtils.smoothstep(Math.abs(dz),distance,distance+1);
      const room=Math.max(0,e.opening/2-.28-dx*Math.sign(facing));
      const blend=across*along*Math.abs(facing)*T.MathUtils.smoothstep(t,.18,.88);
      offset=Math.min(offset,T.MathUtils.lerp(.46,room,blend));
    }
    return offset;
  }
  update(0);
  return {panels,update,shoulderRoom};
}
