// From the repository root, run node tools/runner/build.mjs. See README.md for Python dependencies.
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { studioJoints } from './rig.mjs';
import { pack } from './pack.mjs';
import { MeshoptEncoder } from 'meshoptimizer';
import { movement } from './movement.mjs';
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
  const joints = studioJoints();
  const ref = { runner, joints };
  await writeFile(file('data.json'), JSON.stringify(ref));
  execFileSync(process.env.PYTHON || 'python3', ['-B', 'tools/runner/sculpt.py', folder], { stdio: 'inherit' });
  const info = JSON.parse(await readFile(file('stats.json')));
  console.log(runner.name, info);
  await MeshoptEncoder.ready;
  const { doc: source, append, skin, finish } = pack(joints, [movement('idle', joints)]);
  const prim = skin('studio-runner');
  prim.material = 0;
  let decoded = 0;
  async function stream(name, type, componentType, stride, normalized = false) {
    const index = source.accessors.length;
    if (name === 'blink') prim.targets = [{ POSITION: index }];
    else if (name === 'indices') prim.indices = index;
    else prim.attributes[name] = index;
    const acc = {};
    source.accessors.push(acc);
    const raw = await readFile(file(name));
    const count = raw.length / stride,
      isIndex = name === 'indices';
    const mode = isIndex ? 'TRIANGLES' : 'ATTRIBUTES';
    const data = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode);
    const ext = { ...source.bufferViews[append(data)], byteStride: stride, count, mode };
    acc.bufferView = source.bufferViews.length;
    source.bufferViews.push({
      buffer: 1,
      byteOffset: decoded,
      byteLength: raw.length,
      ...(!isIndex && { byteStride: stride }),
      target: isIndex ? 34963 : 34962,
      extensions: { EXT_meshopt_compression: ext }
    });
    decoded += Math.ceil(raw.length / 4) * 4;
    Object.assign(acc, { type, componentType, normalized, count, byteOffset: 0 });
    delete acc.min;
    delete acc.max;
    if (name === 'POSITION') Object.assign(acc, { min: info.min, max: info.max });
  }
  await stream('indices', 'SCALAR', info.vertices > 65535 ? 5125 : 5123, info.vertices > 65535 ? 4 : 2);
  await stream('POSITION', 'VEC3', 5126, 12);
  source.meshes[0].extras = { targetNames: ['blink'] };
  await stream('blink', 'VEC3', 5126, 12);
  Object.assign(source.accessors.at(-1), info.blink);
  await stream('NORMAL', 'VEC3', 5120, 4, true);
  await stream('TEXCOORD_0', 'VEC2', 5123, 4, true);
  await stream('COLOR_0', 'VEC3', 5123, 8, true);
  await stream('WEIGHTS_0', 'VEC4', 5121, 4, true);
  await stream('JOINTS_0', 'VEC4', 5121, 4);
  source.samplers = [{}];
  source.images = [];
  source.textures = [];
  for (const [i, name] of ['shell', 'grain', 'finish'].entries()) {
    const jpg = name === 'shell';
    const bufferView = append(await readFile(file(name + (jpg ? '.jpg' : '.png'))));
    source.images.push({ name, mimeType: jpg ? 'image/jpeg' : 'image/png', bufferView });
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
  source.buffers.push({ byteLength: decoded, extensions: { EXT_meshopt_compression: { fallback: true } } });
  await writeFile('public/characters/' + runner.id + '.glb', finish());
}
