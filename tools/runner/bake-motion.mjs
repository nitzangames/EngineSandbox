// Build the movement library and the comparison dummy without any source GLBs.
import { writeFile } from 'node:fs/promises';
import { Bone, Group, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { studioJoints } from './rig.mjs';
import { movement, actions } from './movement.mjs';
import { pack } from './pack.mjs';
import { mannequin } from '../../src/art/mannequin.js';

const save = (name, bytes) => writeFile('public/characters/' + name + '.glb',bytes);
const joints = studioJoints();
for (const name of actions.slice(1)) {
  await save(name,pack(joints,[movement(name,joints)]).finish());
}

// Give the dummy a narrower stance and slightly different segment lengths.
// Its independent bindings exercise the alternate joint map in the pose solver.
const names = { hips:'Hips', spine:'Lumbar', spine1:'Spine', chest:'Chest', neck:'Neck', head:'Head',
  shoulder:'Collar', upperarm:'Arm', forearm:'ForeArm', hand:'Hand', thigh:'UpLeg', calf:'Leg', foot:'Foot', toe:'Toe' };
function label(key) {
  if (!key) return null;
  const [base,side] = key.split('_');
  return (side ? side==='L' ? 'Left' : 'Right' : '') + names[base];
}
const body = joints.filter(j=>j.name.split('_')[0] in names).map(j=>{
  const [x,y,z]=j.at;
  return {...j, at:[x*(y<.94 ? .96 : 1),y+(j.name.startsWith('calf') ? .01 : 0),z]};
});
const dummy = body.map(j=>({...j,name:label(j.name),parent:label(j.parent)}));
const clips = actions.map(name=>{
  const {times,tracks} = movement(name,body);
  const mapped = new Map();
  for (const [key,value] of tracks) {
    const [joint,path]=key.split('.');
    if (joint.split('_')[0] in names) mapped.set(label(joint)+'.'+path,value);
  }
  return {name,times,tracks:mapped};
});
const root=new Group(), mesh=new SkinnedMesh(), bones=[];
mesh.name='humanoid';
root.add(mesh);
for (const {name,parent,at} of dummy) {
  const bone=new Bone(), p=root.getObjectByName(parent) ?? root;
  bone.name=name;
  bone.position.set(...at).sub(p.getWorldPosition(new Vector3()));
  bones.push(bone);
  p.add(bone);
}
root.updateMatrixWorld(true);
mesh.bind(new Skeleton(bones));
mannequin(root,true);
const {doc,skin,floats,finish,append}=pack(dummy,clips);
const prim=skin('humanoid');
for (const [attr, semantic] of Object.entries({
  position:'POSITION', normal:'NORMAL', color:'COLOR_0', skinWeight:'WEIGHTS_0', skinIndex:'JOINTS_0'
})) {
  const {array,itemSize}=mesh.geometry.attributes[attr];
  if (attr==='skinIndex') {
    prim.attributes[semantic]=doc.accessors.push({
      componentType:5123,type:'VEC4',bufferView:append(array),count:array.length/4
    })-1;
  } else {
    const limits={};
    if (attr==='position') {
      mesh.geometry.computeBoundingBox();
      const {min,max}=mesh.geometry.boundingBox;
      Object.assign(limits,{min:min.toArray(),max:max.toArray()});
    }
    prim.attributes[semantic]=floats(array,'VEC'+itemSize,itemSize,limits);
  }
}
for (const node of doc.nodes) if (node.name.endsWith('Foot')) {
  node.extras={sole:{left:.058,right:-.058,y:-.083,heel:-.073,toe:.2}};
}
await save('practice-dummy',finish());
