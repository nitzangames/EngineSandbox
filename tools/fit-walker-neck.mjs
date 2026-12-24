// Fit the studio bind mesh once for every idle and walking pose.
import fs from 'node:fs/promises';
import { Matrix4, Vector3, Quaternion, MathUtils } from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
import { glb, loadWalkerRig } from './walker-glb.mjs';
import { fitWalkerInseam } from './fit-walker-inseam.mjs';

const {source, binary, scene} = await loadWalkerRig({withMesh:true});
scene.updateMatrixWorld(true);
const mesh = scene.getObjectByName('casual-walker'), rig = mesh.skeleton;
const geometry = mesh.geometry, {position,normal,uv,skinIndex,skinWeight} = geometry.attributes;
const rest = new Matrix4().multiplyMatrices(rig.bones[0].matrixWorld,rig.boneInverses[0]);
const packed = rest.clone().invert();
const bone = name => rig.bones.findIndex(b => b.name === name);
const neck = bone('neck'), head = bone('head'), jaw = bone('jaw');

// Weld UV splits when finding the continuous face/neck surface. The sweatshirt
// overlaps the base of the neck, and the hair, eyes and hoodie are separate shells.
const parents = Array.from({length:position.count},(_,i)=>i);
function root(i) {
  while (parents[i] !== i) { parents[i] = parents[parents[i]]; i = parents[i]; }
  return i;
}
const faces = geometry.index.array;
for (let i=0; i<faces.length; i+=3) {
  parents[root(faces[i+1])] = root(faces[i]);
  parents[root(faces[i+2])] = root(faces[i]);
}
// Preserve the texture islands before welding coincident UV splits.
const charts = parents.map((_, i) => root(i));
const welded = [], welds = new Map(), points = [], chin = new Vector3(0,1.549,0.083);
let closest = Infinity, seed = 0;
for (let i = 0; i < position.count; ++i) {
  const p = new Vector3().fromBufferAttribute(position,i);
  const key = p.toArray().join(',');
  if (welds.has(key)) parents[root(i)] = root(welds.get(key)); else welds.set(key,i);
  welded.push(welds.get(key));
  points.push(p.applyMatrix4(rest));
  if (p.distanceToSquared(chin) < closest) { seed = i; closest = p.distanceToSquared(chin); }
}
const skin = root(seed);
const smooth = MathUtils.smoothstep;
function jawline(p) {
  return 1.533 + 0.047*(1-smooth(p.z,-0.060,0.069)) + 0.009*smooth(Math.abs(p.x),0.018,0.072);
}
function aboveCollar(p) {
  const base = 1.482 + 0.032*smooth(Math.abs(p.x),0.045,0.115) + 0.010*(1-smooth(p.z,-0.080,0.040));
  return smooth(p.y,base,base+0.036);
}
function sculpt(p) {
  const jawY = jawline(p);
  const shaft = aboveCollar(p) * (1-smooth(p.y,jawY-0.012,jawY+0.017));
  return new Vector3(p.x*(1-0.235*shaft), p.y, p.z-((p.z+0.019)*0.20 + 0.005*smooth(p.z,0.005,0.055))*shaft);
}

const axes = [new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)];
for (let i=0; i<position.count; i++) {
  const p = points[i];
  if (root(i) !== skin || p.y < 1.482 || p.y > 1.665) continue;
  const shaped = sculpt(p);
  if (shaped.distanceToSquared(p) > 1e-14) {
    shaped.applyMatrix4(packed);
    position.setXYZ(i,shaped.x,shaped.y,shaped.z);
    // Carry the original smooth normals through the local deformation.
    const e = 0.0002;
    const gradients = axes.map(a=>sculpt(p.clone().addScaledVector(a,e)).sub(sculpt(p.clone().addScaledVector(a,-e))).multiplyScalar(0.5/e));
    const transform = new Matrix4().makeBasis(...gradients).invert().transpose();
    const n = new Vector3().fromBufferAttribute(normal,i).transformDirection(transform);
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  const blend = aboveCollar(p);
  const skull = smooth(p.y,jawline(p)-0.023,jawline(p)+0.005);
  const weights = new Map();
  function add(id,w) { if (w>0) weights.set(id,(weights.get(id)||0)+w); }
  let transfer = 0;
  for (let j=0;j<4;j++) {
    const id=skinIndex.getComponent(i,j), w=skinWeight.getComponent(i,j);
    if (id===jaw || rig.bones[id].name.startsWith('eye_')) add(id,w);
    else { add(id,w*(1-blend)); transfer += w*blend; }
  }
  add(head,transfer*skull); add(neck,transfer*(1-skull));
  const top = [...weights].sort((a,b)=>b[1]-a[1]).slice(0,4);
  const sum = top.reduce((n,[,w])=>n+w,0);
  const bytes = top.map(([,w])=>Math.round(255*w/sum));
  bytes[0] += 255-bytes.reduce((a,b)=>a+b,0);
  for (let j=0;j<4;j++) {
    skinIndex.setComponent(i,j,top[j]?.[0]??0);
    skinWeight.setComponent(i,j,(bytes[j]??0)/255);
  }
}

fitWalkerInseam({ geometry, points, packed, welded, charts, thighs: [bone('thigh_R'), bone('thigh_L')] });

// Place the skull above the narrower shaft. The spacer is above the keyed head
// joint so its animation, eye pivots and jaw keep their local coordinate systems.
const neckNode = source.nodes.find(n=>n.name==='neck'), headId = source.nodes.findIndex(n=>n.name==='head');
const lift = new Vector3(0,0.024,0.009).applyQuaternion(rig.bones[neck].getWorldQuaternion(new Quaternion()).invert());
const spacer = source.nodes.push({name:'skull_fit',translation:lift.toArray(),children:[headId]})-1;
neckNode.children = neckNode.children.map(id=>id===headId?spacer:id);

// Preserve the material, images and authored clips. Only replace the
// edited vertex streams, in their original quantization and vertex order.
await MeshoptEncoder.ready;
const replacements = new Map();
for (const [semantic,attribute] of Object.entries({POSITION:position,NORMAL:normal,TEXCOORD_0:uv,JOINTS_0:skinIndex,WEIGHTS_0:skinWeight})) {
  const accessor = source.accessors[source.meshes[0].primitives[0].attributes[semantic]];
  const view = source.bufferViews[accessor.bufferView], ext = view.extensions.EXT_meshopt_compression;
  const array = attribute.array;
  const compressed = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(array.buffer,array.byteOffset,array.byteLength),ext.count,ext.byteStride,ext.mode);
  replacements.set(ext,Buffer.from(compressed));
  delete ext.filter;
}
const chunks = [];
let length = 0;
for (const view of source.bufferViews) {
  const data = view.extensions?.EXT_meshopt_compression ?? view;
  if (data.buffer !== 0) continue;
  const offset = data.byteOffset ?? 0;
  const bytes = replacements.get(data) ?? binary.subarray(offset,offset+data.byteLength);
  data.byteOffset = length; data.byteLength = bytes.length;
  const pad = (4-bytes.length%4)%4;
  chunks.push(bytes,Buffer.alloc(pad));
  length += bytes.length+pad;
}
source.buffers[0].byteLength = length;
await fs.writeFile('public/characters/studio-walker.glb',glb(source,Buffer.concat(chunks)));
