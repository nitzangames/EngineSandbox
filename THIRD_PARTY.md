# Sources and adaptations

## StarKnightt / rollercoaster (MIT)

https://github.com/StarKnightt/rollercoaster

Original character geometry, rider and crowd implementations, plant geometry, texture helpers and math are retained as reference material under `src/vendor/rollercoaster/` with the license. Earlier character and plant shaders adapted the gait, geometry and vegetation from this source.

## StarKnightt / world-taste (MIT)

https://github.com/StarKnightt/world-taste

The rendering kit and its license remain under `src/vendor/world-taste/`. Its reverse-depth and cascaded shadow changes are preserved with the reference code. The review workflow lives in `.agents/skills/world-taste/`. Its checker adds a `WORLD_CHECK_BROWSER_CHANNEL` override and WebGPU launch flag for installed Chrome on macOS.

## MengTo / Skills (MIT)

https://github.com/MengTo/Skills/tree/main/agent-skills/game-development

The selected procedural cars, structures, landscapes and rigged-asset skills are retained in `.agents/skills/`, with Meng To's root license at `.agents/skills/MENGTO_LICENSE`. The cars' hardpoint/section workflow, structures' footprints/openings/thresholds and landscape surface-scale/masking guidance inform the original factories. A downloaded rigged-asset skill does not mean the procedural characters have been replaced with imported rigged clips.

## GLSL Studies (MIT)

https://github.com/gokayfem/glsl-studies

Original selected shaders and their license are in `src/vendor/glsl-studies/`. Earlier material studies used urban/09 for trowel arcs and chalk grain and construction/13 for overlapping clay roof tiles. Construction/14 was a paving reference.

## Original vehicle art

`src/art/vehicleModels.js` and `src/art/vehicleGeometry.js` contain original model construction. `docs/VEHICLE_ART.md` records dimensions, workflow and model review. Photo and dimension credits are in `refs/vehicles/CREDITS.md`. The earlier village and boats were original work.

## Poly Haven materials (CC0)

The following historical material credits cover maps removed from the playable build.

- [White Plaster 02](https://polyhaven.com/a/white_plaster_02) — Rob Tuytel.
- [Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08).
- [Stone Wall](https://polyhaven.com/a/stone_wall) — Charlotte Baglioni and Dario Barresi.
- [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02).
- [Marble Cliff 06](https://polyhaven.com/a/marble_cliff_06) — Amal Kumar.

[Poly Haven license](https://polyhaven.com/license)

## Coastal heightfield / Mapzen–Tilezen Terrain Tiles

https://registry.opendata.aws/terrain-tiles/
https://github.com/tilezen/joerd/blob/master/docs/attribution.md

The retired heightfield used Terrarium elevation tiles centered at 43.2138 N, 5.5378 E near Cassis. Horizontal distance was scaled by 0.68 and height by 0.55. Town, road, runway and underwater elevations were modified for gameplay. The following provider credits are retained for provenance.

Europe terrain data produced using Copernicus data and information funded by the European Union — EU-DEM layers. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data: DOC/NOAA/NESDIS/NCEI, National Centers for Environmental Information, U.S. Department of Commerce. U.S. Government source material is not subject to copyright protection within the United States.

## Review references

`refs/CREDITS.md`, `refs/vehicles/CREDITS.md` and `refs/motion/CREDITS.md` record authors, licenses and source URLs. Real photographic walk frames originate in Eadweard Muybridge's *Animal Locomotion*, Plate 2 (1887), public domain; Jjkutch's 2013 GIF supplies the frame sequence. The original reference images stay in local study folders. The repository includes their credits and source links.

## Dependencies

Three.js (MIT), Vite (MIT) and Playwright (Apache-2.0) retain their licenses in their npm packages. An earlier interface used DM Sans and Libre Caslon Display from Google Fonts under their open font licenses. No model, image or audio generation service is called at runtime.

The review-only `src/review/coasterReference.js` contains the unmodified crowd material function from rollercoaster commit `adf94a55ec7a983572415a8bb2dea43feb0e847f`, with dependency-only adapters. It is retained as a reference for locomotion comparisons.

## Walking studio

The procedural ladder grips and steps, continuous wall climb, compact pull-up, free-fall blend and optional elimination beam were adapted from the sibling project ThePit at `b918aff89f58aef65b193e07603074b4685364af`. The source files were `src/climb.js`, `src/arena.js`, `src/scenery.js`, `src/view.js`, `engine/walking/pose.js` and `engine/walking/vaultPose.js`. ThePit is a sibling project. The wall and ladder poses have since been adjusted to the new Studio rig.

The bridge detour, contact offsets, armed idle, descent draw and arm solvers use the local ThePit working tree based on `ccb318d4239a2e44eee9cda68dd0a9f852ceb8f7`, including local edits. References include `src/climb.js`, `src/match.js`, `src/view.js` and `engine/walking/{highClimb,vaultPose,pose,carryPose,armHinge,gripArm}.js`. The two arm helpers were brought across and integrated with the Studio rigs, grip sockets and cover poses. The practice geometry and recordings are from EngineSandbox.

## Studio character assets

The current roster, practice dummy and animations are built from the recipes in [tools/runner](tools/runner/README.md). The build starts with joint centres in `rig.mjs`, procedural surfaces from `sculpt.py` and mathematical motion curves in `movement.mjs`. The character builder does not load a base mesh, skeleton, animation take or texture from another model. Three.js provides maths, geometry primitives, rigging and playback. Meshoptimizer compresses the generated geometry.

### Historical provenance

Earlier builds used tevy’s [Casual Walker v1](https://tevy.dev/models/casual-walker) under CC0, the SCENA contributors’ [Anima](https://github.com/pariharshyamu/anima) under MIT, and retargeted [Carnegie Mellon motion capture](https://mocap.cs.cmu.edu/) for locomotion and jumps. Takes included 07/01, 35/17, 16/46, 16/03, 127/25 and directional stepping. The data used in those builds was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Consult the matching revision for each retired asset’s license, credits and workflow. The corresponding character files and conversion tools have been removed from the current tree.

## Distribution

Include [software notices](public/THIRD-PARTY-NOTICES.txt) with the playable build. They cover Three.js and the bundled mesh decoder, triangulator and Vite helpers. The separate coaster review build also uses the world-taste hook. Keep the individual licenses listed above with their reference files when distributing source.

## Controller picker

The previews are screenshots of Engine Sandbox. The game thumbnails come from the nitzan.games catalog. The picker uses the Latin 800 weight of [Barlow](https://github.com/jpt/barlow), bundled from the nitzan.games site under the [SIL Open Font License 1.1](public/Barlow-LICENSE.txt).
