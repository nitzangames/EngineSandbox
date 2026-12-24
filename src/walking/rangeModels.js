import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { buildWeapon } from '../art/practiceProp.js';

export function finish(color, metalness=.2, roughness=.4) {
  return new T.MeshStandardMaterial({color,metalness,roughness});
}
export const ink=finish(0x132441), trim=finish(0x385677,.43), ceramic=finish(0xe6f1fb);
export const glow=(color)=>new T.MeshBasicMaterial({color,toneMapped:false});
export const light=glow(0xf6feff), mint=glow(0x62ffd8), gold=glow(0xffc234);

export function mesh(g,geo,m,x=0,y=0,z=0) {
  const o=new T.Mesh(geo,m);
  o.position.set(x,y,z); o.receiveShadow=true; o.castShadow=!('isMeshBasicMaterial' in m);
  g.add(o);
  return o;
}
export function box(g,m,x,y,z,w,h,d,r=0) {
  return mesh(g,r ? new RoundedBoxGeometry(w,h,d,2,r) : new T.BoxGeometry(w,h,d),m,x,y,z);
}
export function ring(g,m,r,t,z=0,start=0,arc=2*Math.PI) {
  const o=mesh(g,new T.TorusGeometry(r,t,8,Math.max(10,Math.round(11*arc)),arc),m,0,0,z);
  o.rotation.z=start;
  return o;
}
// Batch the parts of a rigid model once. Grip and pad copies share buffers.
export function batch(root) {
  const byMaterial=new Map();
  root.updateMatrixWorld(true);
  for(const m of root.children) if(m instanceof T.Mesh) {
    const buf=m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    buf.applyMatrix4(m.matrix);
    if(!byMaterial.has(m.material)) byMaterial.set(m.material,[]);
    byMaterial.get(m.material).push(buf);
  }
  root.clear();
  for(const [m,parts] of byMaterial) mesh(root,mergeGeometries(parts),m);
  return root;
}

export function addRangeRail(g,p) {
  // Only the yellow cap reaches the vault surface. Sink the body
  // beneath it, leaving a short overlap to close the bevels.
  const cap=.034, body=p.h-cap+.012;
  box(g,ink,p.x,p.y+body/2,p.z,p.w,body,p.d,.016);
  box(g,gold,p.x,p.y+p.h-cap/2,p.z,p.w-.025,cap,p.d+.012,.004);
  for(const x of [-1.51,-1.36,-1.21,1.21,1.36,1.51])
    box(g,light,p.x+x,p.y+.052,p.z+p.d/2+.002,.074,.07,.008);
}

// Orthographic silhouettes rendered once from the live models, including
// negative spaces. No duplicate icon art to keep in sync with the props.
export function portrait(model) {
  const canvas=document.createElement('canvas');
  canvas.width=288;canvas.height=100;
  const c=canvas.getContext('2d');
  const bounds=new T.Box3().setFromObject(model);
  const scale=Math.min(280/(bounds.max.z-bounds.min.z),94/(bounds.max.y-bounds.min.y));
  c.translate(144,50); c.scale(scale,-scale);
  c.translate(-(bounds.max.z+bounds.min.z)/2,-(bounds.max.y+bounds.min.y)/2);
  c.fillStyle=c.strokeStyle='white'; c.lineWidth=.9/scale;
  for(const m of model.children) if(m instanceof T.Mesh) {
    const pos=m.geometry.attributes.position;
    for(let j=0;j<pos.count;j+=3) {
      c.beginPath(); c.moveTo(pos.getZ(j),pos.getY(j));
      c.lineTo(pos.getZ(j+1),pos.getY(j+1));c.lineTo(pos.getZ(j+2),pos.getY(j+2));
      c.closePath(); c.fill(); c.stroke();
    }
  }
  return canvas;
}
