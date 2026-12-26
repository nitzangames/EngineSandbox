// Sandbox comparison only. Keep the portable crowd renderer independent of
// the full player assets and load a skin only when a comparison asks for it.
import { Group, Skeleton, Sphere } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { finishRunner } from '../walking/runnerMaterial.js';
import { HIDDEN } from './detail.js';

// Use the very same animated joint matrices as this slot in the crowd.
// The source GLB's joint indices start at zero, even for repeated outfits.
export function bindOriginal(source, batch, slot) {
  const mesh=source.clone(false);
  const {boneInverses}=source.skeleton;
  const offset=slot*boneInverses.length;
  const bones=batch.skeleton.bones.slice(offset,offset+boneInverses.length);
  mesh.bind(new Skeleton(bones,boneInverses),source.bindMatrix);
  // Culling already ran on this actor in the crowd view. Avoid skinning
  // every vertex on the CPU to compute a second set of bounds.
  mesh.frustumCulled=false;
  mesh.boundingSphere=new Sphere();
  mesh.visible=false;
  return mesh;
}

export function originalView(ids, base, crowd, track) {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const root=new Group();
  const sources=new Map();
  const meshes=new Array(ids.length);
  root.visible=false;

  async function load(id) {
    const {scene}=await loader.loadAsync(base+id+'.glb');
    finishRunner(scene);
    return scene.getObjectByName('studio-runner');
  }

  // Limit concurrent image decoding. Store in-flight loads as well so
  // returning to an outfit while it is loading never requests it twice.
  async function prepare(slots,current,progress) {
    let next=0, done=0;
    async function worker(){
      while(current() && next<slots.length){
        const slot=slots[next++], id=ids[slot];
        if(!meshes[slot]){
          if(!sources.has(id))sources.set(id,load(id).catch(error=>{
            sources.delete(id);
            throw error;
          }));
          const source=await sources.get(id);
          if(!current())return;
          const mesh=meshes[slot]=bindOriginal(source,crowd.mesh,slot);
          track(mesh);
          root.add(mesh);
        }
        progress(++done,slots.length);
      }
    }
    await Promise.all(Array.from({length:Math.min(4,slots.length)},worker));
  }

  function show(){
    root.visible=true;
    for(let i=0;i<meshes.length;i++)if(meshes[i]){
      meshes[i].visible=crowd.tiers[i]!==HIDDEN;
    }
  }
  return {root,prepare,show,triangles:slot=>meshes[slot].geometry.index.count/3};
}
