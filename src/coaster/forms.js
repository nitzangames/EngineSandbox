// Static components share one instanced draw per geometry. All dimensions are metres.
import * as T from 'three';
export const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
export const tau = Math.PI*2;
export function randomSequence(seed) {
  return () => {seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296;};
}
const shapes = {
  box: new T.BoxGeometry(), rod: new T.CylinderGeometry(1,1,1,10),
  disk: new T.CylinderGeometry(1,1,1,48), cone: new T.ConeGeometry(1,1,40),
  ball: new T.SphereGeometry(1,12,9), bush: new T.IcosahedronGeometry(1,1)
};
export function forms(parent) {
  const groups = new Map(), obj = new T.Object3D(), up=v(0,1,0);
  const mat = new T.MeshStandardMaterial({roughness:.76,metalness:.12});
  function put(shape,position,scale,color,rotation=null) {
    const list=groups.get(shape)??[];groups.set(shape,list);
    obj.position.copy(position);obj.scale.copy(scale);obj.quaternion.identity();
    if(rotation?.isQuaternion)obj.quaternion.copy(rotation);
    else if(rotation)obj.rotation.set(...rotation);
    obj.updateMatrix();list.push([obj.matrix.clone(),new T.Color(color)]);
  }
  function box(x,y,z,w,h,d,c,r){put('box',v(x,y,z),v(w,h,d),c,r);}
  function beam(a,b,r,c,shape='rod',depth=r){
    const diff=b.clone().sub(a),len=diff.length();if(len<.0001)return;
    put(shape,a.clone().lerp(b,.5),v(r,len,depth),c,new T.Quaternion().setFromUnitVectors(up,diff.normalize()));
  }
  function flush(){
    for(const [shape,list] of groups){
      const m=new T.InstancedMesh(shapes[shape]??shape,mat,list.length);
      list.forEach(([mx,c],i)=>{m.setMatrixAt(i,mx);m.setColorAt(i,c);});
      m.castShadow=m.receiveShadow=true;parent.add(m);
    }
    groups.clear();
  }
  return {put,box,beam,flush};
}
export function sign(scene, label,x,y,z,width,height, bg='#194a47', ink='#ffdfa0',yaw=0) {
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=192;
  const c=canvas.getContext('2d');c.fillStyle=bg;c.fillRect(0,0,1024,192);c.strokeStyle=ink;c.lineWidth=3;
  c.strokeRect(9,9,1006,174);c.strokeRect(16,16,992,160);
  c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.font='bold 94px Georgia';c.fillText(label,512,101,960);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map:tex,roughness:.82}));
  mesh.position.set(x,y,z);mesh.rotation.y=yaw;scene.add(mesh);
}
