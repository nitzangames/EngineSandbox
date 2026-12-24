// From the repository root, run node tools/runner/build.mjs. See README.md for Python dependencies.
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { Vector3 } from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
import { glb, loadWalkerRig } from '../walker-glb.mjs';
import { runners } from '../../src/walking/runner.js';

const ids = process.argv.slice(2);
if (!ids.length) ids.push(runners[0].id);
for (const id of ids) {
  const runner = runners.find(r => r.id === id);
  if (!runner) throw new Error('Unknown runner: ' + id);
  await bakeRunner(runner);
}

async function bakeRunner(runner) {
  const folder = await mkdtemp(join(tmpdir(), 'runner-'));
  try {
    await build(folder, runner);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function build(folder, runner) {
  const file = (name) => join(folder, name);
  const { scene, source, binary } = await loadWalkerRig({
    path: 'public/characters/studio-walker.glb',
    withMesh: true
  });
  scene.updateMatrixWorld(true);
  const mesh = scene.getObjectByName('casual-walker'),
    geo = mesh.geometry;
  const { bones, boneInverses } = mesh.skeleton;
  const bind = bones[0].matrixWorld.clone().multiply(boneInverses[0]);
  const ref = {
    runner,
    bone: bones.map((b) => b.name),
    pos: [],
    wt: [],
    ids: [],
    tri: Array.from(geo.index.array),
    mat: bind.elements
  };
  const attr = geo.attributes;
  for (let i = 0; i < attr.position.count; ++i) {
    ref.pos.push(new Vector3().fromBufferAttribute(attr.position, i).applyMatrix4(bind).toArray());
    for (const [key, a] of [
      ['wt', attr.skinWeight],
      ['ids', attr.skinIndex]
    ]) {
      ref[key].push(Array.from({ length: 4 }, (_, j) => a.getComponent(i, j)));
    }
  }
  await writeFile(file('data.json'), JSON.stringify(ref));
  execFileSync(process.env.PYTHON || 'python3', ['-B', 'tools/runner/sculpt.py', folder], { stdio: 'inherit' });
  const info = JSON.parse(await readFile(file('stats.json')));
  console.log(runner.name, info);
  await MeshoptEncoder.ready;
  const chunks = [];
  let length = 0,
    decoded = 0;
  function append(bytes) {
    const offset = length,
      pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(pad));
    length += bytes.length + pad;
    return { buffer: 0, byteOffset: offset, byteLength: bytes.length };
  }
  // Retain the animation samplers, skin and inverse binds byte-for-byte. Replace all geometry and maps.
  const views = source.bufferViews,
    prim = source.meshes[0].primitives[0];
  for (const i of [3, 4, 5, 12]) {
    const v = views[i],
      ext = v.extensions.EXT_meshopt_compression;
    const offset = ext.byteOffset || 0;
    Object.assign(ext, append(binary.subarray(offset, offset + ext.byteLength)));
    v.byteOffset = decoded;
    decoded += v.byteLength;
  }
  async function stream(name, type, componentType, stride, normalized = false) {
    const index =
      name === 'blink' ? prim.targets[0].POSITION : name === 'indices' ? prim.indices : prim.attributes[name];
    const acc = source.accessors[index];
    const raw = await readFile(file(name));
    const count = raw.length / stride,
      isIndex = name === 'indices';
    const mode = isIndex ? 'TRIANGLES' : 'ATTRIBUTES';
    const data = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode);
    const ext = { ...append(data), byteStride: stride, count, mode };
    views[acc.bufferView] = {
      buffer: 1,
      byteOffset: decoded,
      byteLength: raw.length,
      ...(!isIndex && { byteStride: stride }),
      target: isIndex ? 34963 : 34962,
      extensions: { EXT_meshopt_compression: ext }
    };
    decoded += Math.ceil(raw.length / 4) * 4;
    Object.assign(acc, { type, componentType, normalized, count, byteOffset: 0 });
    delete acc.min;
    delete acc.max;
    if (name === 'POSITION') Object.assign(acc, { min: info.min, max: info.max });
  }
  await stream('indices', 'SCALAR', info.vertices > 65535 ? 5125 : 5123, info.vertices > 65535 ? 4 : 2);
  await stream('POSITION', 'VEC3', 5126, 12);
  source.meshes[0].extras = { targetNames: ['blink'] };
  prim.targets = [{ POSITION: source.accessors.length }];
  source.accessors.push({ bufferView: views.length });
  await stream('blink', 'VEC3', 5126, 12);
  Object.assign(source.accessors.at(-1), info.blink);
  await stream('NORMAL', 'VEC3', 5120, 4, true);
  await stream('TEXCOORD_0', 'VEC2', 5123, 4, true);
  prim.attributes.COLOR_0 = source.accessors.length;
  source.accessors.push({ bufferView: views.length });
  await stream('COLOR_0', 'VEC3', 5123, 8, true);
  await stream('WEIGHTS_0', 'VEC4', 5121, 4, true);
  await stream('JOINTS_0', 'VEC4', 5121, 4);
  source.images = [];
  source.textures = [];
  for (const [i, name] of ['shell', 'grain', 'finish'].entries()) {
    const jpg = name === 'shell';
    views[i] = append(await readFile(file(name + (jpg ? '.jpg' : '.png'))));
    source.images.push({ name, mimeType: jpg ? 'image/jpeg' : 'image/png', bufferView: i });
    source.textures.push({ source: i, sampler: 0 });
  }
  source.materials = [
    {
      name: runner.name,
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicRoughnessTexture: { index: 2 },
        metallicFactor: 0
      },
      normalTexture: { index: 1, scale: 0.45 }
    }
  ];
  source.extensionsUsed = source.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
  source.buffers[0].byteLength = length;
  source.buffers[1].byteLength = decoded;
  source.asset = {
    version: '2.0',
    generator: 'Engine Sandbox • tools/runner',
    copyright: 'Based on Casual Walker by tevy (CC0). See THIRD_PARTY.md'
  };
  await writeFile('public/characters/' + runner.id + '.glb', glb(source, Buffer.concat(chunks)));
}
