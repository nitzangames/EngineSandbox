# Animation work: handoff, 2026-12-31

Work stopped part way at the user's request. This file is enough to continue from a fresh clone. A fuller local kit (all task briefs, reports, joint pictures, check scripts, video clips, the user's screenshots) is on the author's machine in `artifacts/animation-refine-pass/handoff/`, which git ignores. Its scripts contain absolute paths to a temporary folder: change `S=` at the top before use.

## Where things stand

| Branch | State |
|---|---|
| `main` | The 95-movement refine pass is merged (8791553). 982 tests passed on it, and so did the browser playtests. Plan: `plans/2026-12-29-animation-refine.md`. |
| `look-at-landing` (4c95278) | He looks down at the landing. Built, **not accepted**: 1 test fails, frames not reviewed. |
| `hip-crease` (29f40f2) | The leg folds at the hip. **Unfinished**: source only, the character files are not rebuilt in the branch. |

Nothing on the two branches is merged.

## What the user said, and what is still owed

1. After watching the before/after page: **"I can't tell any difference, can you highlight the differences"**. The refine pass has not been approved. Until the user accepts it, the approved look is ea3c0f5.
2. **"when falling / jumping down, I think the player should be looking down at what they are going to land"**.
3. **"The thigh hip connection looks terrible, like it bends in the middle of the leg"**, with three screenshots: two of the gap-catch pull-up and one of running up stairs.
4. **"can you check all the other joints too?"** Checked. The faults found are listed below, not fixed.

The user judges by eye, at normal speed. Fewer jerks in a table did not count as an improvement for them. Look at enlarged frames before calling anything done.

## 1. Look at the landing (`look-at-landing`)

Before: on a 4.15 m drop the face points only 5-10 degrees below level for the whole fall.

Built in `src/walking/gazePose.js`, applied last in `pose.js`. It works out the landing spot from the arc and the surfaces, and turns head, then neck, then upper back toward it. `main.js` passes the bars to the pose so that it can tell a catch from a drop. Tests: `tests/landing-gaze.test.js`.

Rules it has to keep: neck plus head at most 40 degrees past the chest, because beyond about 45 the mouth sinks into a stand-up collar. The back leans for the rest. Unchanged while aiming, when the flight ends in a catch, in skydives and seats, and when shot.

Left to do
- Fix the failing test: `tests/traversal-arms.test.js:146`, "studio-runner froze over the planted hands" (hard landing). 988 others pass. Fix the pose, not the limit.
- Run the 95-route comparison on the final commit. The last capture was made before that commit. Leg jerk counts differed in it (409 against 419) although legs should not change: find out why.
- Check 30 and 144 Hz, random play, and that the simulation is identical in every field.
- Look at frames of drop, hard, roll, ledge-roll, jump, jump-run, trampoline, zip, wall-kick, vault-kong and gap-catch, on Breakwater, Hana, Sami, Tomas, Odell, Banana Joe and the practice dummy. Look for the mouth in the collar.

## 2. The hip (`hip-crease`)

Cause: `pants_rig` in `tools/runner/legs.py` blended pelvis to thigh with `ease(h, 768, 937)` in mm, while the hip joint is at 931. The bend was centred 8 cm below the joint, on all 45 characters.

Done in the source: `hip_fold` in `jacket.py` picks the blend by the way the cloth faces. `folds` holds the middle and run in mm for front, outside, back and inside: 950/110, 930/150, 870/230, 852.5/169. `legs.py` and the coat panel in `wardrobe.py` use it. `torso` lets the front of a hem ride up on the thigh. Joints, clips and the rest shape must stay as they are.

All 45 characters were rebuilt with an earlier state of this and compared in a deep knee-up and a crouch; the implementer saw no tears. Nobody else has looked at them yet.

Left to do
- **Hem over thigh.** Jacket cloth ends up 21-46 mm inside the raised thigh with the ride on, 48-70 mm without it, 15-31 mm in the old mesh. It should be no worse than the old mesh. The implementer was finding out where the rest of the overlap sits.
- **Bare lower back.** `tests/runner.test.js` fails for 13 characters with "Uncovered lower back at (-105, 865) mm" while sinking into a crouch: Breakwater, Tomas, Dax, Rafi, Cole, Kai, Ash, Banana Joe, Rewind, Slice, Fizz, Radar, Bolt. The trousers now move away from the hem at the back.
- Check belts, shorts, coats, aprons and tubs in a moderate stride. In the deep poses folded arms hid the hem.
- Rebuild (see `tools/runner/README.md`): Python environment from `tools/runner/requirements.txt`, then `build.mjs` for every id in `src/walking/runner.js`, then `measure.mjs`. Breakwater's sizes are in `character.json`. Until they are updated, the file size check in `runner.test.js` fails for all 45.
- Before that, rebuild one character from `main` and compare it with the committed file, to know that only weights change. The result of this check was not recorded.
- Check the mascots, the practice dummy and the crowd bodies for the same fault.
- Add a test: the half-way point lies within 3 cm of the joint at the front and side on every character. Add a line to the README on where the hip folds.
- Compare with the user's three moments: `gap-catch` ticks 180-196 and `stairs-up`, from the side.

## 3. The other joints (not started)

Every joint was bent as far as the game bends it and looked at close up. **Good, leave alone:** knee, elbow bend, wrist, neck, head, back, waist, collar bone.

In the character files, on `hip-crease` after the hip:
- **Shoulder, clear fault.** With the arm above about 100 degrees the jacket hangs as a bag under the armpit (43 of 95 routes, for example `ledge-lower` 280, `hang` 101, `zip` 194). Source: `jacket.py` `shell` and `trunk`, `outfits.py:40`. Proposed half-way point of the arm weight: 3 cm down the arm on top over 12 cm, 2 cm under the arm over 20 cm, starting on the ribs, and 2.5 cm over 16 cm at front and back. Apply it to the shell, sleeve and cap only: in the shared field it dragged Tomas' backpack and Odell's apron along.
- **Toe, small.** The top of the shoe folds in a sharp V. Try `ease(z, 70, 175)` for the upper only at `legs.py:129`.

In the pose code, on `look-at-landing` after the gaze:
- **Fingers on a rope, clear fault.** Knuckles bend 116 degrees backwards and the hand is open (`hoist` 151, `rope` 94). Source: finger aim in `orientPalm`, `vaultPose.js`. Close the hand round the rope, with at most 30 degrees back.
- **Forearm roll, clear fault.** Beyond about 110 degrees the sleeve wrings to a point at the elbow (21 routes: `vault-lazy` 111, `cover` 200, `hoist` 146, `reverse` 176). `armHinge.js` puts the whole roll on the forearm. Limit it to about 95 and let the shoulder and elbow take the rest. Do not push it into the wrist. If the palms then leave their holds, a forearm twist bone is the alternative, which changes the rig.
- **Ankle, small.** The foot turns 87, rolls 77 and lifts 94 degrees (`cover` 80 and 261, `climb-hang` 115). Aim for about 35, 30 and 40.
- **Upper arm roll, small.** A notch at the shoulder seam near 150-175 degrees. Look again after the shoulder fix.

## 4. The video that marks the differences (almost done)

Three panels: before, after, and both bodies laid over each other in orange and blue, with rings and distances in cm. The clips of 11 movements are rendered in the local kit under `reel/clips`; they were not reviewed, and the final join was not finished. `reel/mark.sh` makes it. It compares ea3c0f5 with 8791553, so it still shows the old hip.

Measured before against after, joints relative to the hips: 2 of 95 movements never differ by more than 5 cm, 5 never by more than 10 cm. In the median movement the largest difference is 50 cm, and 45 % of its frames have a joint more than 10 cm apart. A good part of that can be the same motion happening at a slightly different moment, so do not present it as visible improvement.

Best shown to the user again once the hip, the shoulder and the landing look are in, against ea3c0f5.

## Rules to keep
- The simulation stays identical for the same input: compare every walker field in random play, not only positions on recorded routes. Known display-only fields: `turnAsk`, every `shown*` field, `carry.put`.
- Steady walk, jog and run legs, and the wrists, hands and fingers in ordinary moves, were approved earlier. `tests/gait-legs.test.js` guards the legs.
- The lazy vault was tuned with the user: fix faults only.
- Never loosen a test limit to make a change pass.
- Look at frames from side, front and follow camera, before and after.

## How to check
- `npm test` runs everything. `studio-motion.test.js` is the slow file; run it beside the others.
- `JOINTS=1 SHOTS=<dir> SANDBOX_URL=<server> SHARD=i/6 node tools/animation-review.mjs` records every joint on every tick of all 95 routes. `node tools/motion-metrics.mjs --changed <old dir> <new dir>` lists new pops, slides, contacts and changed root paths. Without `JOINTS`, `DENSE=1` saves frame sheets.
- `DENSE=1 VIDEO_LABEL=After` records clips, and `tools/animation-compare.mjs <before> <after> <out>` builds the before/after page.
- Jerks above 1000 degrees per second between ticks on `main`: legs 419, arms 1079. Do not raise them.

## Order from here
1. Finish and accept `look-at-landing`, then the rope grip, forearm roll and ankle on it.
2. Finish the hip, then the shoulder and toe on `hip-crease`, with one rebuild of all characters at the end.
3. Merge both, run every test, play the merged game in the browser, and show the user a new comparison.

Known and left from the refine pass: sliding or jumping during a sprint turnaround at 30 fps jerks the legs more often than before (110 against 90, and 65 against 39 cases), drawing a pistol while running is too fast, long guns pass under the arm, getting down to crawl is a drop and a hop, and the plane and helicopter seat is reached late.
