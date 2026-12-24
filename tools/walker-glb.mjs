import fs from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export function glb(json, binary) {
  const jsonBytes = Buffer.from(JSON.stringify(json)), jsonSize = Math.ceil(jsonBytes.length / 4) * 4;
  const out = Buffer.alloc(28 + jsonSize + binary.length);
  out.write('glTF'); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonSize, 12); out.write('JSON', 16);
  out.fill(32, 20, 20 + jsonSize); jsonBytes.copy(out, 20);
  out.writeUInt32LE(binary.length, 20 + jsonSize); out.write('BIN\0', 24 + jsonSize); binary.copy(out, 28 + jsonSize);
  return out;
}

export async function loadWalkerRig({ path = 'public/characters/casual-walker-v1.glb', withMesh = false } = {}) {
  const file = await fs.readFile(path);
  const size = file.readUInt32LE(12);
  const source = JSON.parse(file.subarray(20,20+size));
  const binary = file.subarray(28+size);
  const target = structuredClone(source);
  if (withMesh) {
    for (const mesh of target.meshes) for (const primitive of mesh.primitives) delete primitive.material;
  } else {
    for (const node of target.nodes) { delete node.mesh; delete node.skin; }
    delete target.meshes; delete target.skins;
  }
  delete target.images; delete target.textures; delete target.materials;
  target.extensionsUsed = target.extensionsRequired = ['EXT_meshopt_compression'];
  const stripped = glb(target,binary);
  const rig = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    stripped.buffer.slice(stripped.byteOffset,stripped.byteOffset+stripped.length), '');
  return { ...rig, source, binary };
}
