# Studio characters in a crowd

Use this renderer for remote players or background pedestrians. Keep the local player on the full Studio rig. Each outfit has a small, separate GLB with a common skeleton and three distance levels. The crowd uses vertex colours for clothing and skin. Faces, fingers, small accessories and cloth patterns lose detail at these budgets. Use a full actor for close interactions or a scoped target.

## Try the reference scene

Open **Rendering → Crowd LOD** in Walking Studio or visit [/crowd/](http://127.0.0.1:5190/crowd/). Drag to orbit, scroll to zoom, or right-drag to pan. Pause to compare the same pose. The 40-person setting has 40 distinct outfits. The 100-person setting uses all 45 outfits and repeats some. This scene reserves 100 slots and preloads all outfits so changing the count is instantaneous. A host game can allocate exactly the slots it needs.

| Crowd tier | Triangle cap | Auto, on approach | Low, on approach |
| --- | ---: | ---: | ---: |
| Near | 2,000 | ≥ 22% of screen height | Disabled |
| Mid | 520 | ≥ 7.8% | ≥ 12.48% |
| Far | 160 | Smaller | Smaller |

The renderer estimates a 1.8 m figure's projected height from camera depth, projection and actor scale. Zooming in increases detail. On departure the cutoffs are 19% and 6.6% in Auto and 10.56% in Low. The gap prevents chatter at a boundary. Offscreen slots skip pose sampling and draw no triangles. The host keeps advancing their movement.

These are WebGL measurements from the paused opening view at 1240 × 800. Change the camera or player distribution and the totals change.

| Active characters | Fixed 2K | Auto | Low |
| --- | ---: | ---: | ---: |
| 40 | 80,000 | 26,000 | 13,594 |
| 100 | 200,000 | 35,588 | 23,182 |

Each case used a single character draw for the main camera. The totals exclude the practice floor, grid and contact patches. Shadow passes, equipment and promoted player models cost extra. The measurements cover submitted geometry. Frame rate depends on the host game. Test the consuming game on its target devices.

## Use it in another Three.js game

Copy `src/crowd/detail.js`, `src/crowd/view.js`, the required GLBs in `public/characters/crowd/` including `idle.glb`, and the shared `walk.glb`, `jog.glb` and `run.glb` in `public/characters/`. Keep the software notices with the distribution. The sample uses Three.js 0.187.0 and WebGLRenderer. It needs a lit scene.

```js
import { crowdFrame } from './src/crowd/detail.js';
import { loadCrowd } from './src/crowd/view.js';

const ids = ['breakwater', 'mira', 'soren', 'hana'];
const frame = crowdFrame(ids.length);
const crowd = await loadCrowd(ids, '/characters/');
scene.add(crowd.mesh);

// Call after interpolating simulation state and updating the camera.
function present(players, camera, quality = 'auto') {
  for (let i = 0; i < ids.length; i++) {
    const p = players[i];
    frame.active[i] = Number(p.visible && !p.fullActor);
    frame.x[i] = p.x;
    frame.y[i] = p.groundY;
    frame.z[i] = p.z;
    frame.yaw[i] = p.yaw;
    frame.scale[i] = p.scale;
    frame.motion[i] = p.clipIndex;
    frame.phase[i] = p.phase;
  }
  crowd.update(frame, camera, quality);
}
// Call crowd.dispose() on level teardown.
```

- Keep one slot per player ID and keep the batch at the world origin with an identity transform. Set `active[i] = 0` when a player disconnects or gets a full actor. Change `count` for an active prefix. Rebuild the batch at a roster change. Duplicate outfit IDs share downloads.
- Use metres, +Y up, +Z forward, yaw in radians, positive scale and a normalized cycle phase. Clip indices 0–3 mean idle, walk, jog and run. The original strides are 1.44, 2.07 and 2.52 m per cycle at unit scale. For a walk, advance phase by distance divided by `1.44 * scale`. A full idle cycle takes four seconds. The caller owns transitions and timing. The batch samples looping clips from a shared table.
- For a nearby opponent, set the crowd slot inactive and drive the full model from the same transform and phase. Reverse the handoff when they recede. Keep gameplay capsules, hitboxes, sockets, IK and weapon logic in the game. The batch has no per-player collision or combat state. Use the host's equipment and aim poses where needed.
- Choose `'auto'` or `'low'` per frame. `'reference'` fixes every visible actor at the 2K crowd level. For a permanent device cap, pass `{lowMemory:true}` as the third argument to `loadCrowd`. This omits the near geometry from the combined buffers and locks Low. The 100-slot reference batch used 1,687,760 bytes for positions, normals, colours, skin attributes and indices versus 7,783,760 bytes with all tiers. This excludes animation data and other resources. Downloads are identical. Try [low memory](http://127.0.0.1:5190/crowd/?memory=low&count=100).
- Each GLB contains one 52-joint skin with up to four weights per vertex. The default scene shows the 2K mesh. The optional `MSFT_lod` node extension points to the other two meshes. An importer that ignores the extension gets the first level. The supplied Three.js loader resolves the lower meshes explicitly. Use `crowdLevels`, `sampleClips` and `createCrowdView` to supply other looping clips on this rig.
- The batch packs all joints into one palette and updates indices only on a visibility or tier change. Its 16-bit joint indices allow up to 1,260 actors with this rig. Split larger worlds into spatial batches. Each additional visible batch costs a draw. The renderer skips offscreen actors for the active camera, so use a separate pass policy if offscreen shadows matter.

## Rebuild and verify in EngineSandbox

Use `npm ci` and install `tools/runner/crowd-requirements.txt` into a Python environment. Run `npm run crowd:bake` or `npm run crowd:bake -- breakwater mira` with `PYTHON` pointing to that environment. Rebuild after editing an outfit. Regenerate the shared motion library using the original Studio workflow when changing clips.

The bake starts with the project's procedural GLBs. It samples layered surfaces onto a centimetre grid, separates the trousers at the inseam and transfers the garment atlas, colours and bind weights. Meshoptimizer reduces this surface with extra weight on joint changes and locks at the wrists, inner legs and soles. Original player models and animation files remain separate.

Run `node --test tests/crowd-lod.test.js tests/character-sources.test.js` and `npm run test:crowd` against the running server. The latter compares both populations at the same camera and pose, exercises orbit, zoom, pause and low memory, and saves captures in `artifacts/crowd/`. Set `SANDBOX_URL` to a different server URL with a trailing slash when needed.
