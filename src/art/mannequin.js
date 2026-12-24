import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Substitute a rigid, segmented practice skin. Retain the loaded skeleton,
// clip bindings, root scale and contact markers, including for the driver.
export function mannequin(model, comparison=false) {
  const skin=model.getObjectByName(comparison?'humanoid':'casual-walker');
  const {bones,boneInverses}=skin.skeleton;
  const positions=[],normals=[],colors=[],joints=[],weights=[];
  const up=new T.Vector3(0,1,0);
  const shell=0xdce5ed, joint=0x354963, pad=0x718aa5, accent=comparison?0x15a6b6:0xf15b2b;
  model.updateMatrixWorld(true);
  const anchor=(name)=>model.getObjectByName(name).getWorldPosition(new T.Vector3());

  function piece(name,geo,center,color,axis=up){
    const id=bones.findIndex(b=>b.name===name);
    // Artwork is measured in practice metres. The courier's bind matrix
    // includes a scale and offset, so convert through each joint's bind frame.
    const rest=skin.bindMatrix.clone().invert().multiply(boneInverses[id].clone().invert())
      .multiply(bones[id].matrixWorld.clone().invert());
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis));
    geo.translate(center.x,center.y,center.z).applyMatrix4(rest);
    const {position,normal}=geo.attributes,tint=new T.Color(color);
    const n=geo.index?.count??position.count;
    for(let k=0;k<n;k++){
      const i=geo.index?geo.index.getX(k):k;
      positions.push(position.getX(i),position.getY(i),position.getZ(i));
      normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
      colors.push(tint.r,tint.g,tint.b);joints.push(id,0,0,0);weights.push(1,0,0,0);
    }
    geo.dispose();
  }
  function box(name,at,w,h,d,color,r=.018){
    piece(name,new RoundedBoxGeometry(w,h,d,1,r),at,color);
  }
  function ball(name,r,color=joint){
    piece(name,new T.SphereGeometry(r,10,7),anchor(name),color);
  }
  function segment(name,end,r,tip,color,inset){
    const start=anchor(name),axis=end.clone().sub(start);
    piece(name,new T.CylinderGeometry(tip,r,axis.length()-inset*2,10),
      start.lerp(end,.5),color,axis.normalize());
  }
  const hips=comparison?'Hips':'hips',chest=comparison?'Chest':'chest';
  const spine=comparison?'Spine':'spine1',neck=comparison?'Neck':'neck',head=comparison?'Head':'head';
  const offset=(name,y,z=0)=>anchor(name).add(new T.Vector3(0,y,z));
  box(hips,offset(hips,.006),.3,.164,.204,pad,.046);
  box(spine,offset(spine,comparison?.044:-.02),.231,.244,.17,joint,.042);
  box(chest,offset(chest,.082),.338,.278,.212,shell,.058);
  box(chest,offset(chest,.145,-.102),.177,.041,.018,accent,.006);
  segment(neck,offset(head,.048),.071,.064,joint,0);
  const headY=comparison?.093:.035;
  box(head,offset(head,headY,.018),.197,.246,.214,shell,.068);
  box(head,offset(head,headY+.012,.115),.167,.058,.04,joint,.018);
  for(const side of ['L','R']){
    const limb=(a,b)=>comparison?(side==='L'?'Left':'Right')+b:a+'_'+side;
    const arm=limb('upperarm','Arm'),elbow=limb('forearm','ForeArm'),hand=limb('hand','Hand');
    const thigh=limb('thigh','UpLeg'),knee=limb('calf','Leg'),foot=limb('foot','Foot');
    ball(arm,.084,accent);
    segment(arm,anchor(elbow),.065,.053,shell,.045);
    ball(elbow,.053);
    segment(elbow,anchor(hand),.055,.039,pad,.028);
    ball(hand,.041);
    const fingers=anchor(hand).lerp(anchor(elbow),-.5);
    segment(hand,fingers,.046,.037,joint,.004);
    ball(thigh,.078);
    segment(thigh,anchor(knee),.087,.064,shell,.042);
    ball(knee,.068);
    segment(knee,anchor(foot),.065,.046,shell,.042);
    ball(foot,.049);
    const ankle=anchor(foot),toe=limb('toe','Toe');
    const boot=new T.Vector3(ankle.x,.049,ankle.z+.024);
    box(foot,boot,.116,.096,.194,joint,.028);
    box(comparison?foot:toe,boot.clone().add(new T.Vector3(0,-.016,.129)),.117,.064,.095,pad,.019);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  skin.geometry=geo;
  skin.material=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
  skin.castShadow=true;
}
