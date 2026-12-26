import {
  AnimationMixer, Bone, BufferAttribute, BufferGeometry, DynamicDrawUsage,
  Frustum, Matrix4, MeshLambertMaterial, Skeleton, SkinnedMesh, Sphere
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { crowdTier, HIDDEN } from './detail.js';

export const crowdMotions = ['idle','walk','jog','run'];
const samples = 48;

// Sample the shared rig once at load. Each actor keeps its own continuous
// phase, including when culled. No scene graph traversal or mixer per actor.
export function sampleClips(root, clips) {
  const {bones, boneInverses} = root.getObjectByName('studio-runner').skeleton;
  const mixer = new AnimationMixer(root);
  const stride = bones.length * 16;
  const poses = clips.map(clip => {
    const data = new Float32Array((samples+1)*stride);
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    for (let frame=0;frame<samples;frame++) {
      mixer.setTime(frame * clip.duration / samples);
      root.updateMatrixWorld(true);
      for (let j=0;j<bones.length;j++) bones[j].matrixWorld.toArray(data,frame*stride+j*16);
    }
    data.copyWithin(samples*stride,0,stride);
    return data;
  });
  mixer.stopAllAction();
  root.updateMatrixWorld(true);
  return {poses, boneInverses};
}

export async function crowdLevels(gltf) {
  const body = gltf.scene.getObjectByName('studio-runner');
  const {nodes} = gltf.parser.json;
  const levels = nodes.find(node => node.mesh === 0).extensions.MSFT_lod.ids;
  const [mid,far] = await Promise.all(levels.map(id => gltf.parser.getDependency('mesh',nodes[id].mesh)));
  return [body.geometry,mid.geometry,far.geometry];
}

// Only fetch distinct outfits and a shared set of motion clips. No full
// player GLBs, normal maps or sources from the hosting game are required.
export async function loadCrowd(ids, base = '/characters/', options) {
  if(!ids.length)throw new RangeError('Expected at least one crowd character');
  const loader = new GLTFLoader();
  const unique = [...new Set(ids)];
  const [models, motions] = await Promise.all([
    Promise.all(unique.map(id => loader.loadAsync(base+'crowd/'+id+'.glb'))),
    Promise.all(crowdMotions.map(name => loader.loadAsync(base+(name==='idle'?'crowd/':'')+name+'.glb')))
  ]);
  const library = await Promise.all(models.map(crowdLevels));
  const bank = sampleClips(models[0].scene,motions.map(g => g.animations[0]));
  return createCrowdView(ids.map(id => library[unique.indexOf(id)]),bank,options);
}

// Static vertex blocks for all levels. Different appearances reference
// disjoint ranges in one joint palette and use the same vertex-colour material.
// Only the index buffer changes on an LOD or visibility transition.
function combine(outfits, jointCount, lowMemory) {
  let vertices=0, indices=0;
  for (const levels of outfits) {
    for (let i=lowMemory?1:0;i<3;i++) vertices+=levels[i].attributes.position.count;
    indices+=levels[lowMemory?1:0].index.count;
  }
  const geometry = new BufferGeometry();
  const Index = vertices>65535 ? Uint32Array : Uint16Array;
  geometry.setIndex(new BufferAttribute(new Index(indices),1).setUsage(DynamicDrawUsage));
  geometry.setDrawRange(0,0);
  const attributes = outfits[0][0].attributes;
  for(const name of ['position','normal','color','skinIndex','skinWeight']) {
    const src = attributes[name];
    const ArrayType = name==='skinIndex' ? Uint16Array : src.array.constructor;
    geometry.setAttribute(name,new BufferAttribute(new ArrayType(vertices*src.itemSize),src.itemSize,src.normalized));
  }
  let offset=0;
  const ranges = outfits.map((levels,i) => levels.map((g,tier) => {
    if(lowMemory && tier===0)return null;
    for (const name of Object.keys(geometry.attributes)) {
      const dst = geometry.attributes[name], src = g.attributes[name];
      if(name==='skinIndex'){
        for (let j=0;j<src.array.length;j++) dst.array[offset*4+j]=src.array[j]+i*jointCount;
      } else dst.array.set(src.array,offset*dst.itemSize);
    }
    const range = new Index(g.index.count);
    for(let j=0;j<range.length;j++)range[j]=g.index.array[j]+offset;
    offset+=g.attributes.position.count;
    return range;
  }));
  return {geometry,ranges};
}

export function createCrowdView(outfits, {poses,boneInverses}, {lowMemory=false}={}) {
  const capacity = outfits.length, joints = boneInverses.length;
  if (!capacity || joints*capacity>65535) throw new RangeError('Invalid crowd batch size');
  const {geometry,ranges} = combine(outfits,joints,lowMemory);
  const uploadRange={start:0,count:0};
  const bones = Array.from({length:capacity*joints},()=>new Bone());
  const skeleton = new Skeleton(bones, bones.map((_,i)=>boneInverses[i%joints]));
  const mesh = new SkinnedMesh(geometry,new MeshLambertMaterial({vertexColors:true}));
  mesh.bind(skeleton,new Matrix4());
  mesh.name='Studio crowd';
  mesh.frustumCulled=false;
  mesh.boundingSphere=new Sphere();
  const tiers = new Uint8Array(capacity).fill(HIDDEN);
  const counts = new Uint32Array(4);
  const bounds = new Sphere(), frustum = new Frustum(), projection = new Matrix4();
  const transform = new Matrix4();

  function pose(i, frame) {
    const data=poses[frame.motion[i]];
    const phase=(frame.phase[i]-Math.floor(frame.phase[i]))*samples;
    const start=Math.floor(phase), t=phase-start;
    const stride=joints*16;
    const scale=frame.scale[i];
    transform.makeRotationY(frame.yaw[i]);
    const e=transform.elements;
    e[0]*=scale; e[2]*=scale; e[5]*=scale; e[8]*=scale; e[10]*=scale;
    transform.setPosition(frame.x[i],frame.y[i],frame.z[i]);
    for(let j=0;j<joints;j++){
      const matrix=bones[i*joints+j].matrixWorld;
      const offset=start*stride+j*16;
      for(let k=0;k<16;k++){
        const a=data[offset+k];
        matrix.elements[k]=a+(data[offset+stride+k]-a)*t;
      }
      matrix.premultiply(transform);
    }
  }

  let lastQuality;
  function update(frame,camera,quality='auto') {
    if(lowMemory)quality='low';
    camera.updateWorldMatrix(true,false);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection,camera.coordinateSystem,camera.reversedDepth);
    const view=camera.matrixWorldInverse.elements;
    const focal=camera.projectionMatrix.elements[5];
    counts.fill(0);
    let changed=false;
    for(let i=0;i<capacity;i++){
      let tier=HIDDEN;
      if (i<frame.count && frame.active[i]) {
        const scale=frame.scale[i], center=bounds.center;
        center.set(frame.x[i],frame.y[i]+.9*scale,frame.z[i]);
        bounds.radius=1.3*scale;
        if(frustum.intersectsSphere(bounds)){
          const depth=camera.isPerspectiveCamera ?
            Math.max(.01,-(view[2]*center.x+view[6]*center.y+view[10]*center.z+view[14])) : 1;
          const height=.9*scale*focal/depth;
          tier=crowdTier(height*height,lastQuality===quality?tiers[i]:HIDDEN,quality);
          pose(i,frame);
        }
      }
      if(tier!==tiers[i])changed=true;
      tiers[i]=tier;
      counts[tier]++;
    }
    lastQuality=quality;
    if (changed) {
      let used=0;
      for(let i=0;i<capacity;i++)if(tiers[i]!==HIDDEN){
        const range=ranges[i][tiers[i]];
        geometry.index.array.set(range,used);
        used+=range.length;
      }
      uploadRange.count=used;
      geometry.index.updateRanges[0]=uploadRange;
      geometry.index.needsUpdate=true;
      geometry.setDrawRange(0,used);
    }
    mesh.visible=geometry.drawRange.count>0;
  }
  function dispose(){
    mesh.removeFromParent();
    mesh.material.dispose();
    geometry.dispose();
    skeleton.dispose();
  }
  mesh.visible=false;
  const fullTriangles=Uint16Array.from(outfits,levels=>levels[0].index.count/3);
  return {mesh,update,dispose,counts,tiers,fullTriangles};
}
