import test from 'node:test';
import assert from 'node:assert/strict';
import { open, readdir, readFile } from 'node:fs/promises';
import { studioJoints } from '../tools/runner/rig.mjs';
import { actions, movement } from '../tools/runner/movement.mjs';
import { runners } from '../src/walking/runner.js';

const folder = new URL('../public/characters/', import.meta.url);
const joints = studioJoints();

async function header(file) {
  const input = await open(new URL(file, folder));
  try {
    const header = Buffer.alloc(20);
    await input.read(header);
    assert.equal(header.toString('ascii',0,4),'glTF');
    const metadata = Buffer.alloc(header.readUInt32LE(12));
    await input.read(metadata);
    return JSON.parse(metadata);
  } finally {
    await input.close();
  }
}

test('only current studio models and the generated movement library ship', async () => {
  const files = (await readdir(folder)).filter(f=>!f.startsWith('.'));
  const ids = runners.map(r=>r.id);
  const motions = actions.filter(name=>name!=='idle');
  assert.deepEqual(files.sort(),['cards', 'crowd', ...[...ids,...motions,'practice-dummy'].map(n=>n+'.glb')].sort());
  const cards = (await readdir(new URL('cards/',folder))).filter(f=>!f.startsWith('.'));
  assert.deepEqual(cards.sort(),ids.flatMap(id=>[id+'.webp',id+'.png']).sort());
  const crowd = (await readdir(new URL('crowd/',folder))).filter(f=>!f.startsWith('.'));
  assert.deepEqual(crowd.sort(),[...ids,'idle'].map(n=>n+'.glb').sort());
  for (const file of [...files,...crowd.map(f=>'crowd/'+f)]) {
    if (file==='cards' || file==='crowd') continue;
    const doc = await header(file);
    assert.equal(doc.asset.generator,'Engine Sandbox / studio rig 2',file);
    assert.ok(doc.buffers.every(b=>!b.uri) && !doc.images?.some(i=>i.uri),file);
    if (file==='practice-dummy.glb') {
      assert.deepEqual(doc.animations.map(a=>a.name),actions);
      assert.equal(doc.skins[0].joints.length,22);
      continue;
    }
    const name=file.slice(0,-4);
    assert.deepEqual(doc.nodes.slice(0,joints.length).map(n=>n.name),joints.map(j=>j.name),file);
    if(file.startsWith('crowd/')){
      if(name==='crowd/idle')assert.deepEqual(doc.animations.map(a=>a.name),['idle']);
      else assert.equal(doc.meshes.length,3);
      continue;
    }
    assert.deepEqual(doc.animations.map(a=>a.name),[ids.includes(name)?'idle':name],file);
  }
});

test('every shipped stride and jump is reproducible from joint targets', async () => {
  for (const action of actions.slice(1)) {
    const file = action+'.glb';
    const bytes = await readFile(new URL(file,folder));
    const doc = await header(file);
    const {tracks,times} = movement(action,joints);
    const clip = doc.animations[0];
    assert.equal(clip.channels.length,tracks.size);
    for (const {target,sampler} of clip.channels) {
      const key = doc.nodes[target.node].name + '.' + target.path;
      const {input,output} = clip.samplers[sampler];
      for (const [id,values] of [[input,times],[output,tracks.get(key)]]) {
        const accessor = doc.accessors[id];
        const view = doc.bufferViews[accessor.bufferView];
        const start = 28 + bytes.readUInt32LE(12) + view.byteOffset;
        const expected = Buffer.from(new Float32Array(values).buffer);
        assert.ok(expected.equals(bytes.subarray(start,start+view.byteLength)),file+' '+key);
      }
    }
  }
});
