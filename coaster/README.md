# The Kingfisher at Lake Oriole Park

A separate browser ride in the EngineSandbox workspace. Run `npm run dev` at the repository root and open [Lake Oriole Park](http://127.0.0.1:5190/coaster/).

The overlook holds one composition as the train and attractions move. Front seat follows the lead car continuously, including both inversions. Midway holds the camera at pedestrian eye level. Drag to look around, double-click to center the view, or press R to board at the station. Space pauses, and the 1× button switches to quarter speed. Sound starts when enabled.

The 634 m circuit, 49 m lift, four-car train, passengers, walkers, park structures, foliage, cloud field, sky lighting and synthesized rail sounds were built for this scene. The implementation uses Three.js, its MIT-licensed geometry helpers, and the planar reflection pass from its Water addon. The lake surface shader is original. It samples moving wind ripples in world coordinates and uses the depth of the modeled lake bed to color the shallows. The camera review hook comes from the project's world-taste skill. The running coaster loads its visuals from procedural geometry and generated textures.

StarKnightt's [Crimson Comet](https://github.com/StarKnightt/rollercoaster) and its published ride frames are the comparison target. Its source is present elsewhere in this repository as a licensed reference. Lake Oriole has its own track, people, animation and park code under `src/coaster/`. The comparison frames and Commons study photos remain in the local review folder. The Commons credits are recorded with the downloaded photos.

For review, build the separate ride with `npx vite build --mode coaster`, run `npx vite preview --outDir dist-coaster --port 5191` and execute `node tools/coaster-review.mjs` from the repository root. The script checks the view, pause, sound and speed controls. It records the live canvas and synthesized audio until the train completes one lap, then records 20 seconds beside the pedestrian lane. Both takes are saved as MP4 files in `artifacts/coaster/`. Set `RIDE_URL` to use another running instance.

The [published reference midway](https://starknightt.github.io/rollercoaster/?hud=0&cam=midway) uses the original demo's stationary camera. After recording Lake Oriole, run `node tools/coaster-midways.mjs` to record that camera and place the two continuous shots side by side. The comparison has two different compositions and uses the same playback speed on both sides.
