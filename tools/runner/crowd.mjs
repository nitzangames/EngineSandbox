// Offline only. Keep the original player files and movement library untouched.
import { mkdir, mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { MeshoptSimplifier } from 'meshoptimizer';
import { loadWalkerRig } from '../walker-glb.mjs';
import { runners } from '../../src/walking/runner.js';
import { pack } from './pack.mjs';
import { movement } from './movement.mjs';
import { studioJoints } from './rig.mjs';
import { surface, colours } from './crowdColour.mjs';

const out = 'public/characters/crowd';
const ids = process.argv.length > 2 ? process.argv.slice(2) : runners.map(r => r.id);
await mkdir(out, {recursive:true});
const joints = studioJoints();
await writeFile(out+'/idle.glb',pack(joints,[movement('idle',joints)]).finish());
await MeshoptSimplifier.ready;
const temp = await mkdtemp(join(tmpdir(),'crowd-'));
const outfits = new Map();
try {
  const paths = [];
  for (const id of ids) {
    if (!runners.some(r => r.id === id)) throw Error('Unknown runner ' + id);
    const path = join(temp,id);
    await mkdir(path);
    paths.push(path);
    const {scene,source,binary} = await loadWalkerRig({path:'public/characters/'+id+'.glb',withMesh:true});
    const {byteOffset,byteLength} = source.bufferViews[source.images[0].bufferView];
    await writeFile(join(path,'shell.jpg'),binary.subarray(byteOffset,byteOffset+byteLength));
    const {attributes:a,index} = scene.getObjectByName('studio-runner').geometry;
    const data = new Float32Array(a.position.count*16);
    for (let i=0; i<a.position.count; i++) {
      let offset=i*16;
      for(const key of ['position','uv','color','skinIndex','skinWeight']){
        for(let k=0;k<a[key].itemSize;k++) data[offset++]=a[key].getComponent(i,k);
      }
    }
    await writeFile(join(path,'source'),data);
    await writeFile(join(path,'faces'),new Uint32Array(index.array));
    const all = key => Float32Array.from({length:a[key].count*a[key].itemSize},
      (_,i) => a[key].getComponent(Math.floor(i/a[key].itemSize),i%a[key].itemSize));
    outfits.set(id,{position:all('position'),normal:all('normal'),colour:all('color'),uv:all('uv'),index:index.array});
  }
  execFileSync(process.env.PYTHON || 'python3',['tools/runner/crowd_shell.py', ...paths],{stdio:'inherit'});
  for(const id of ids) await bake(id);
} finally {
  await rm(temp,{recursive:true,force:true});
}

async function bake(id) {
  const vertices = await readFile(join(temp,id,'vertices'));
  const triangles = await readFile(join(temp,id,'triangles'));
  const data = new Float32Array(vertices.buffer,vertices.byteOffset,vertices.length/4);
  const indices = new Uint32Array(triangles.buffer,triangles.byteOffset,triangles.length/4);
  const count = data.length/17;
  if(!Number.isInteger(count))throw Error('Invalid vertex format');
  const positions = new Float32Array(count*3), features = new Float32Array(count*10);
  const bones=studioJoints().map(j=>j.name);
  for (let i=0;i<count;i++) {
    positions.set(data.subarray(i*17,i*17+3),3*i);
    features.set(data.subarray(i*17+3,i*17+9),10*i);
    // Protect articulation and the inseam even on the smallest mesh.
    for(let k=0;k<4;k++){
      const name=bones[data[i*17+9+k]], w=data[i*17+13+k];
      const side=name.endsWith('_L')?1:-1;
      if(/^(thigh|calf|foot|toe)/.test(name)) features[10*i+6]+=side*w;
      if(/^(calf|foot|toe)/.test(name)) features[10*i+7]+=side*w;
      if(/^(foot|toe)/.test(name)) features[10*i+8]+=side*w;
      if(/^(forearm|hand)/.test(name)) features[10*i+9]+=side*w;
    }
  }
  // Anchor the inside of each leg and the sole as the surface collapses.
  const locks=new Uint8Array(count);
  for(const side of [-1,1]){
    for(const [x,y,z] of [[.02,.765,0],[.04,.5,0],[.10,.0,.13],[.10,.0,-.055],[.61,1,.09]]){
      let closest=0, distance=Infinity;
      for(let i=0;i<count;i++){
        const d=(positions[i*3]-side*x)**2+(positions[i*3+1]-y)**2+(positions[i*3+2]-z)**2;
        if (d<distance){closest=i;distance=d;}
      }
      locks[closest]=1;
    }
  }
  const [width,height] = new Uint32Array((await readFile(join(temp,id,'texture-size'))).buffer.slice(0,8));
  const points = surface({...outfits.get(id),texture:{data:await readFile(join(temp,id,'texture')),width,height}});
  const {doc,skin,append,floats,finish} = pack(studioJoints(),[]);
  const primary = skin('studio-runner');
  delete doc.animations;
  doc.materials=[{pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1}}];
  const root = doc.nodes.at(-1);
  doc.extensionsUsed=['MSFT_lod'];
  const ids = [];
  root.extensions={MSFT_lod:{ids}};
  const counts=[];
  // The inseam is common cloth. Keep it on the pelvis so a long
  // triangle cannot be pulled across the stride by the opposite thigh.
  const inseam = i => Math.abs(positions[i*3])<.045 && positions[i*3+1]>.735 && positions[i*3+1]<.88;
  const leg = i => {
    const name=bones[data[i*17+9]];
    return !inseam(i) && /^(thigh|calf|foot|toe)/.test(name) ? (name.endsWith('_L') ? 1 : 2) : 0;
  };
  // A triangle from one leg to the other below the crotch shows as webbing.
  const webbed = faces => {
    for(let t=0;t<faces.length;t+=3){
      const corners=[faces[t],faces[t+1],faces[t+2]];
      if(corners.reduce((sides,i)=>sides|leg(i),0)===3 && corners.some(i=>positions[i*3+1]<=.7))return true;
    }
    return false;
  };
  for (const limit of [2000,520,160]) {
    let faces;
    // Hold the thighs apart only as firmly as this outfit needs.
    for(const thighs of [.07,.1,.14,.2,.28]){
      [faces] = MeshoptSimplifier.simplifyWithAttributes(indices,positions,3,features,10,
        [.003,.003,.003,.014,.014,.014,thighs,.04,.04,.03],locks,3*limit,1,['Prune']);
      if(!webbed(faces))break;
      console.log(id,limit,'joins the legs at',thighs);
    }
    if(webbed(faces))throw Error(id+' '+limit+' joins the legs');
    const [remap,size] = MeshoptSimplifier.compactMesh(faces);
    const p=new Float32Array(size*3), n=new Float32Array(size*3), rgb=new Uint8Array(size*4);
    const joints=new Uint8Array(size*4), weights=new Uint8Array(size*4);
    const min=[Infinity,Infinity,Infinity], max=min.map(v=>-v);
    for (let i=0;i<count;i++) {
      const dst=remap[i], src=i*17;
      if(dst>=size)continue;
      for(let k=0;k<3;k++){
        const x=p[dst*3+k]=data[src+k];
        min[k]=Math.min(x,min[k]); max[k]=Math.max(x,max[k]);
        n[dst*3+k]=data[src+3+k];
      }
      if(inseam(i)){
        weights[dst*4]=255;
        continue;
      }
      for(let k=0;k<4;k++){
        joints[dst*4+k]=data[src+9+k];
        weights[dst*4+k]=Math.round(data[src+13+k]*255);
      }
    }
    rgb.set(colours(points,p,n));
    const prim=counts.length ? {} : primary;
    if(prim!==primary){
      ids.push(doc.nodes.length);
      doc.nodes.push({name:'crowd-'+limit,mesh:doc.meshes.length,skin:0});
      doc.meshes.push({primitives:[prim]});
    }
    function bytes(array,normalized){
      return doc.accessors.push({bufferView:append(array),componentType:5121,normalized,type:'VEC4',count:size})-1;
    }
    prim.attributes={POSITION:floats(p,'VEC3',3,{min,max}),NORMAL:floats(n,'VEC3',3),
      COLOR_0:bytes(rgb,true),JOINTS_0:bytes(joints,false),WEIGHTS_0:bytes(weights,true)};
    prim.indices=doc.accessors.push({bufferView:append(new Uint16Array(faces)),componentType:5123,type:'SCALAR',count:faces.length})-1;
    prim.material=0;
    counts.push(faces.length/3);
    if(!faces.length || faces.length>limit*3 || max[1]<1.52 || min[1]>.04)throw Error('Check '+id+' '+limit+' '+counts);
  }
  const bytes=finish();
  console.log(id,counts,bytes.length);
  await writeFile(out+'/'+id+'.glb',bytes);
}
