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

The [45 playable runners](src/walking/runner.js) are stored in `public/characters/<id>.glb`. They share the fitted studio skeleton, embedded animation tracks, palm and finger geometry, modified trouser topology and sole surfaces described below. Their faces, eyes and blink, hairstyles, clothing, insignia, accessories, footwear uppers and material maps are authored in [tools/runner](tools/runner/README.md). The 20 mascot designs, costume geometry, expressions and graphics are original procedural work on the same rig. Practice mannequins for pedestrians and opponents use the courier's skeleton and animation.

The studio character is adapted from the [Casual Walker v1 model and skeletal animations by tevy](https://tevy.dev/models/casual-walker) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The unmodified source is retained in `public/characters/casual-walker-v1.glb`. The fitted studio mesh narrows the neck, adjusts the skull pivot, and reweights the jaw and throat. The jeans have reshaped inner-thigh panels, smoothed shading at the crotch, and a repaired denim texture mapping. Rebuild it with `node tools/fit-walker-neck.mjs`. The embedded clips supply the idle pose and skin-twist reference. [Pinned GLB](https://tevy.dev/models/casual-walker/v1/lod0.glb)

The walking performance uses Carnegie Mellon Graphics Lab subject 07, trial 01. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. The studio uses a retargeted stride with adjusted weight transfer, rib and collarbone motion, and step width fitted to the studio character’s trouser cuffs and shoes. The knee-bend direction comes from the capture’s tibia hinge and the character’s neutral shoe heading. Runtime foot planting guides the passing foot around the supporting shoe during turns. The wrist direction is derived from the captured arm and hand. The relaxed finger poses and their movement are authored for the studio. [Motion database and usage terms](https://mocap.cs.cmu.edu/) · [Trial index](https://mocap.cs.cmu.edu/search.php?subjectnumber=7)

Run `node tools/bake-walking-clip.mjs` to rebuild `public/characters/walking-07-01.glb` from the original skeleton and take. For an offline bake, pass the paths to `07.asf` and `07_01.amc` in that order.

The jogging performance uses CMU subject 35, trial 17. The animation-only file `public/characters/jogging-35-17.glb` contains one in-place cycle sampled from the 120 Hz take. Bent elbows, heel recovery and pelvic rotation follow the capture. Sole contact and flight are fitted to the shoes. Rebuild with `node tools/bake-walking-clip.mjs --jog`, optionally followed by local paths to `35.asf` and `35_17.amc`. [CMU trial 35/17](https://mocap.cs.cmu.edu/search.php?subjectnumber=35&trinum=17)

The running performance uses CMU subject 16, trial 46. The studio plays an in-place stride covering 80 source frames at 120 Hz, with ground travel driven by the controller. The pelvis follows the captured vertical arc. Each shoe rolls into contact independently, and the NPC matches that sole path on its own rig. Left and right contacts align to the jogging cycle for transitions. Rebuild `public/characters/running-16-46.glb` with `node tools/bake-walking-clip.mjs --run`, optionally followed by local paths to `16.asf` and `16_46.amc`. [CMU trial 16/46](https://mocap.cs.cmu.edu/search.php?subjectnumber=16&trinum=46)

The left and right side steps come from separate passages of CMU subject 141, trial 33. The backward walk comes from subject 143, trial 39. Each cycle preserves the original facing relative to its direction of travel. Rebuild the clips with `node tools/bake-walking-clip.mjs` and the respective flag `--strafe-left`, `--strafe-right` or `--backpedal`. [Side steps](https://mocap.cs.cmu.edu/search.php?subjectnumber=141&trinum=33) · [Backward walk](https://mocap.cs.cmu.edu/search.php?subjectnumber=143&trinum=39)

The standing jump uses CMU subject 16, trial 03. The travelling leap uses subject 127, trial 25. Both one-shot clips retain the recorded limb motion. The studio controller supplies the airborne arc and horizontal travel. Rebuild them with `node tools/bake-walking-clip.mjs --jump` and `--leap`, then run `npm run walk:bake-npc` to fit the comparison character. Each bake also accepts local ASF and AMC paths. [Standing jump](https://mocap.cs.cmu.edu/search.php?subjectnumber=16&trinum=3) · [Running leap](https://mocap.cs.cmu.edu/search.php?subjectnumber=127&trinum=25)

The optional comparison mannequin uses the rig generated with anima3d 0.70.0 by the SCENA contributors. Its body is generated from seed 7. The studio idle, forward gaits, side steps, backward walk and jumps are retargeted onto its 19-bone rig after aligning the arm reference poses. The bake adds two sole markers for foot contact. The stride check uses Anima’s `measureFootSkate` on both shipped rigs. [Anima source](https://github.com/pariharshyamu/anima) · [MIT notice distributed with the character](public/characters/anima-LICENSE.txt)
