# Original coastal vehicle models

`src/art/vehicleModels.js` constructs three original models. `vehicleGeometry.js` supplies surface sampling, shape-preserving Hermite stations, foil sections, rounded tire profiles and material batching. No geometry is imported from `src/vendor/our-games`, GTA, Palm Bay or another game repository. The [vehicle reference list](../refs/vehicles/CREDITS.md) links to the photographs used to study proportions and construction.

All dimensions are metres. +Y is up, the nose is −Z, +X is the vehicle's right. Each root sits on the actual tire/skid contact plane at **y=0**. Use the root at simulation scale, with no scale correction or vertical offset.

| Hardpoint | Aster 64 coupe | Luma 6 helicopter | Gull 172 airplane |
|---|---:|---:|---:|
| Body/fuselage length | 4.64 | 9.97 | 8.36 overall |
| Width | 1.92 body / 2.21 mirrors | 2.02 cabin / 2.28 skids | 1.10 cabin / 11.084 with lights |
| Height | 1.38 | 3.36 fin | 2.851 beacon |
| Front / rear axle Z | −1.36 / +1.36 | — | −2.83 nose / −0.40 main |
| Track | 1.61 front / 1.63 rear | 2.16 skid center spacing | 2.20 main |
| Tire radius | .335 front / .345 rear | — | .23 nose / .28 main |
| Tire width | .225 front / .245 rear | — | .135 nose / .185 main |
| Rocker / wing height | .22 rocker | — | 2.34 wing reference plane |
| Rotor / propeller | — | 10.20 main / 1.74 tail diameter | 2.05 propeller diameter |

The coupe's cowl is at Z −1.03, its front roof edge at Z −.28, rear roof edge at Z +.67, and rear glazing base at Z +1.48. Both front arches have .405 m opening radius; the rear arches have .410 m. Their lips and .065 m painted returns share the flank's exact cut. A continuous open-bottom wheelhouse tub closes against a recessed, dished inner wall at X ±.535 m front / ±.550 m rear, clear of full steering travel. Formed beads and suspension domes add depth. Front and rear panel terminations sweep back around the corners; the lamp housings share that curvature. Glass openings define the narrow pillars. The cabin is an opening in the upper stamping, with seats and a dashboard visible through curved glazing.

The helicopter hub is `(0, 3.18, .03)`. Its continuously rounded shell uses material-separated glass apertures, rubber surrounds and return surfaces. Doors are scribed on that same skin. A tapered oval boom, bevelled fin, finite-thickness horizontal stabilizer and separate rotor hubs complete the airframe. The skid runners use a straight contact segment and cubic curved ends, avoiding the below-ground overshoot of a smoothed polyline.

The airplane's rounded square cabin blends into an oval cowling and tapered tail. Its wings use a 13% thick NACA-like section, slight camber, dihedral and taper. Tail surfaces have thickness and closed ends. The two-blade propeller has changing chord and pitch; the spinner uses round stations. Gear forks clear the tires.

## Integration

```js
import {createCar, createHelicopter, createPlane} from './art/vehicleModels.js';
const car = createCar('#426f79', 0);
const heli = createHelicopter();
const plane = createPlane();
```

`createCar(color, variant?)` returns a `THREE.Group`. Variant 1 has a dark roof; variant 2 uses five split spokes and warm upholstery. `car.userData.wheels` holds `{pivot, wheel, front, radius, side}` records: rotate the front `pivot.rotation.y` for steering and `wheel.rotation.x` for rolling. A forward-moving −Z vehicle rolls with a negative wheel X angle. `car.userData.tail` is the rear lamp `MeshStandardMaterial`; idle emissive intensity is .28, so a brake state can increase it without rebuilding geometry.

`heli.userData.rotors` holds `{mesh, axis, rate}` records. The main rotor rotates about local Y at rate 1; the tail rotor about local X at rate 4.3. `plane.userData.propeller` rotates about local Z. Airplane wheel records use the same schema as the car. `vehicleHardpoints` and each root's `userData.hardpoints` expose static measurements. All parts are allocated during construction; these factories contain no simulation, input, timers, DOM, animation loop or mutable gameplay state.

Static geometry is merged once per finish. Wheels, steering uprights, calipers, rotors and propeller retain their pivots. Author-time counts after the wheelhouse revision: coupe **32 meshes / 138,458 triangles**, helicopter **17 / 87,396**, airplane **25 / 104,716**. These are model counts, not a measured running frame budget.

## Matched review cameras

Coordinates below are local to an unrotated root; use a 16:9 frame. Keep lighting, exposure, FOV, paint, steering and placement identical between revisions. Add the vehicle's world position to both camera and target.

| Camera | Position | Target | Vertical FOV |
|---|---|---|---:|
| Coupe front three-quarter | `(4.8, 2.0, −6.3)` | `(0, .68, 0)` | 32° |
| Coupe rear three-quarter | `(−4.8, 1.8, 6.3)` | `(0, .68, 0)` | 32° |
| Coupe right profile | `(6.4, 1.20, 0)` | `(0, .68, 0)` | 32° |
| Coupe arch/contact detail | `(2.0, .70, −2.10)` | `(.80, .40, −1.36)` | 40° |
| Helicopter front three-quarter | `(10, 4.3, −11)` | `(0, 1.60, 1.25)` | 37° |
| Helicopter right profile | `(13, 3.0, 1.7)` | `(0, 1.65, 1.7)` | 39° |
| Airplane front three-quarter | `(10, 4.6, −11.5)` | `(0, 1.30, 0)` | 38° |
| Airplane right profile | `(12, 2.9, 0)` | `(0, 1.30, 0)` | 37° |

Inspect front/rear lamp framing, broad panel highlights, windshield/cowl joins, window thickness, tire contact and arches at ±.34 rad steering. Check rotors/propeller and wheel spin at .25× time. Review aircraft from below and behind to expose the wing, tail and gear cross sections. Gameplay entry, exits, steering, flight/landing and collision clearance remain the integration owner's in-game tests.

During validation, all position/normal values are finite; measured world minimum Y is zero within Float32 rounding (less than 10⁻⁸ m). The first integrated GPU profile/contact/front captures exposed a see-through wheelhouse, which prompted the closed tub revision. Twenty-eight side-view rays through the space between tire and arch now strike the moulded inner liner. The revision still needs the integration owner's coordinated screenshot/motion review; geometry checks alone do not establish visual quality.

## Workflow and provenance

The authoring workflow combines the local `car-builder` skill and its Quarter Mile measured hardpoint/arch guidance with `.agents/skills/model-procedural-3d-cars/` station interpolation and glazing-first construction. Its sample fleet tables were read as workflow references; the dimensions and station values above were authored for this project with the local −Z nose convention. `world-taste/references/motion.md` supplies the contact and slow-motion acceptance criteria. The DOD skill keeps this construction in presentation, outside gameplay logic. Reference credit and external dimension sources are recorded in `refs/vehicles/CREDITS.md`.

## Integrated review

Root reviewed front, rear, profile, arch/contact, helicopter and airplane captures in `artifacts/rebuild/vehicles/`. The first car review showed background leaking through the upper wheelhouse. The revised curved tub and recessed inner wall close it; the later contact image confirms the correction. Wheel rotation direction and metre-scale placement are integrated, and the sandbox browser suite covers driving and car jumps. The aircraft models are retained as art references. This review establishes construction/contact corrections; it is not a claim that the models match production GTA art or the modern coupe reference's final styling.

## Walking Studio aircraft blockouts

The [Gull 172](http://127.0.0.1:5190/?start=airplane) and [Luma 6](http://127.0.0.1:5190/?start=helicopter) drills use the low-detail assemblies in `src/art/practiceAircraft.js`. Both share the original hardpoints in `src/aircraft.js` with the detailed designs above. The blockouts use flat-shaded sections, contrasting wing and blade tips, and a single centered seat for the studio mannequin. Boarding switches to a seated pose immediately. There is no animated door transfer.

Run `node tools/studio-flight.mjs` against the local server to reproduce the gameplay views in `artifacts/flight/`.

After a bailout, press **Space** to deploy the [eleven-cell canopy](http://127.0.0.1:5190/artifacts/flight/parachute-open.jpg). The mesh and suspension lines share the same seam profile in `src/art/parachute.js`. Check the pilot's lower hand on the inside of a [turn](http://127.0.0.1:5190/artifacts/flight/parachute-turn.jpg). Close and reopen the canopy to check the transition from a prone fall to the seated harness pose.

Use [Aerobatics](http://127.0.0.1:5190/?start=aerobatics) to inspect the Gull's hinged ailerons, elevator and rudder. Check opposite aileron motion from behind, then pull up and inspect the elevator against the fixed stabilizer. The rotation pivot sits inside the cabin, 1.4 m above the wheel datum. The pilot, landing gear and propeller follow that pivot through inversion. Compare the horizon instrument in the [loop](http://127.0.0.1:5190/artifacts/flight/loop-top.jpg) with the [aileron roll](http://127.0.0.1:5190/artifacts/flight/aileron-inverted.jpg).

The practice Gull separates along 12 joints defined by `planeSections` in `src/aircraft.js`. Each hinged surface stays on its parent section. Inspect the [initial separation](http://127.0.0.1:5190/artifacts/flight/airplane-impact.jpg) and [settled wreck](http://127.0.0.1:5190/artifacts/flight/airplane-wreck.jpg). Press **R** and check the restored wing roots, landing gear and propeller, then press **E** in flight to check [pilot clearance](http://127.0.0.1:5190/artifacts/flight/airplane-bail.jpg) and [free fall](http://127.0.0.1:5190/artifacts/flight/airplane-freefall.jpg).

- The Gull's high wing hid the pilot from a raised side camera. The lower lens in [profile](http://127.0.0.1:5190/artifacts/flight/airplane-profile.jpg) shows the cockpit and tires. The [exit view](http://127.0.0.1:5190/artifacts/flight/airplane-exit.jpg) faces across the nose to keep the tail clear of the walker. Check the [bank](http://127.0.0.1:5190/artifacts/flight/airplane-bank.jpg) against the horizon.
- The Luma's fin crossed the next ring in forward flight. The cabin now pitches farther under acceleration and levels out at cruise. Compare the [approach](http://127.0.0.1:5190/artifacts/flight/helicopter-flight.jpg) with the [landing](http://127.0.0.1:5190/artifacts/flight/helicopter-landed.jpg) and inspect skid contact and pilot fit in [orbit](http://127.0.0.1:5190/artifacts/flight/helicopter-orbit.jpg).

These captures use the gameplay cameras. The simulator tests broad contact volumes, including blade sweep clearance. It does not model individual blade strikes or aircraft damage.
