import { glb } from '../walker-glb.mjs';

// Assemble a fresh glTF document. No input model, geometry or sampler data.
export function pack(joints, clips) {
  const nodes = [], accessors = [], bufferViews = [], chunks = [];
  const indices = new Map(joints.map(({ name }, i) => [name, i]));
  const inverse = [];
  let length = 0;
  const doc = {
    asset: { version: '2.0', generator: 'Engine Sandbox / studio rig 2' },
    scene: 0, scenes: [{ nodes: [0] }], nodes, bufferViews, accessors,
    animations: [], buffers: [{ byteLength: 0 }]
  };
  function append(data, options = {}) {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const view = bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...options })-1;
    const pad = (-bytes.length) & 3;
    chunks.push(bytes, Buffer.alloc(pad));
    length += bytes.length + pad;
    return view;
  }
  function floats(data, type, size, limits = {}) {
    const bufferView = append(new Float32Array(data));
    return accessors.push({ bufferView, type, componentType: 5126, count: data.length / size, ...limits })-1;
  }
  for (const { name, at, parent } of joints) {
    const i = indices.get(parent);
    const origin = parent ? joints[i].at : [0,0,0];
    const node = { name, translation: at.map((n, k) => n-origin[k]) };
    if (parent) (nodes[i].children ??= []).push(nodes.length);
    nodes.push(node);
    inverse.push(1,0,0,0, 0,1,0,0, 0,0,1,0, -at[0],-at[1],-at[2],1);
  }
  for (const { name, times, tracks } of clips) {
    const input = floats(times, 'SCALAR', 1, { min: [0], max: [times.at(-1)] });
    const channels = [], samplers = [];
    for (const [key, values] of tracks) {
      const [joint,path] = key.split('.');
      const node = indices.get(joint);
      if (node === undefined) throw new Error('Unknown animation target ' + joint);
      const output = path === 'rotation' ? floats(values,'VEC4',4) : floats(values,'VEC3',3);
      channels.push({ target: {node,path}, sampler: samplers.length });
      samplers.push({ input, output });
    }
    doc.animations.push({ name, channels, samplers });
  }
  function skin(name) {
    const inverseBindMatrices = floats(inverse,'MAT4',16);
    doc.skins = [{ joints: joints.map((_, i) => i), inverseBindMatrices, skeleton: 0 }];
    doc.scenes[0].nodes.push(nodes.length);
    nodes.push({ name, skin: 0, mesh: 0 });
    const prim = { attributes: {} };
    doc.meshes = [{ primitives: [prim] }];
    return prim;
  }
  function finish() {
    doc.buffers[0].byteLength = length;
    return glb(doc, Buffer.concat(chunks));
  }
  return { doc, append, floats, skin, finish };
}
