---
name: parkour-character-controller
description: Build or tune a third-person parkour controller, synchronize skeletal animation to physical movement, and verify traversal with playable drills. Use for running, strafing, jumping, crouching, slides, vaults, climbs, ledge movement, wall runs, bar swings, impact recovery, or timed rooftop routes and ghost runs.
---

# Parkour character controller

Start with one move, one obstacle and a way to reset. Make it work from both sides, from a standstill when appropriate, in motion and after a near miss. Then put it between two other moves in a playable route. Use the destination game's scale and controls.

## Choose the controller at spawn

Use `createWalker(yaw)` for Shooter. It shares jumps, sprinting, slides, window vaults, climb clearance, mantles and landing recovery with Adventure. A committed mantle always finishes. Use `createWalker(yaw, {profile:'adventure'})` for an actor that can attach to walls, hang from ledges or swing on bars. For city routes pass the same profile to `createBlock` so the wall markings follow the available surface contacts. The per-tick movement mode named `adventure` steers the runner toward movement and does not enable those abilities.

For a Shooter trampoline, register the same flat landing in the surface list and `Ground.pads`. Set `rise` in meters above the mat. Trigger only on supported foot contact and replace the incoming vertical speed with `sqrt(2 * gravity * rise)` at toe-off. Keep horizontal momentum, steer with bounded acceleration and use the usual overhead and landing checks. Verify a straight drop bounces to the same height each time, even with jump held down.

Set `forwardMantle` on the studio player to probe unmarked solids. Use `supportsFeet` for contact eligibility and `projectTop` for the live lip, so the same box stops a run, accepts a mantle and supports a landing. Keep space under a raised slab open. Check that a moved or removed box immediately loses its old grip. During a jump, keep the takeoff elevation while the same slab is underfoot. Switching to a gap catch too early can hide a reachable ledge on an upper floor.

When entering stairs from the side, gather the stance onto one tread. Check adjacent risers separately from walls and posts. Allow the head to clear a gallery ending flush at the opening while preserving standing clearance above the target. Keep both hands on that step and lift the uphill hand before swinging it outward. Check the skinned hand through approach, loading and release in `tests/studio-motion.test.js`.

Use `createWalker(yaw, {profile:'explorer'})` to add climbing between authored holds and contextual passages to Adventure. Check Shooter and Adventure with identical input on the same geometry in `tests/city.test.js` and check all three profiles against the wall in `tests/explorer.test.js`. Resetting, switching weapons and changing steering modes must preserve the actor's profile. Test a released jump during a mantle as well as the approach and landing.

## Find the working reference

EngineSandbox lives three levels above this skill. Paths below start at that repository root. Keep the existing asset licenses and provenance in `THIRD_PARTY.md` when transferring clips or meshes.

| What you need | Open |
| --- | --- |
| Fixed step, velocity, gait selection, buffered input and interpolation | `src/walking/controller.js` |
| Load transfer, braking and planted turns in place | `src/walking/footwork.js`, `pose.js` |
| Treads, walkable planes, collision and camera queries | `src/walking/ground.js`, `course.js` |
| Flight, reach, rail crossings and deck climbs | `src/walking/jump.js`, `vault.js` |
| Attachments, momentum transfers and landing decisions | `src/walking/traversal.js` |
| Squeezes, ledge walking, crawling, ducking and downhill slides | `src/walking/passages.js`, `passagePose.js`, `passageHands.js`, `passageView.js` |
| Directional reaches, footholds and outside corners | `src/walking/climbingWall.js`, `explorer.js`, `vaultPose.js` |
| Rig mapping, contact solves and transition poses | `src/walking/pose.js`, `vaultPose.js`, `parkourPose.js`, `shoes.js` |
| Playable skin, bind-space authoring and blink checks | `src/walking/runner.js`, `tools/runner/README.md`, `tests/runner.test.js` |
| Practice geometry and deterministic rooftop recipes | `src/parkour/layout.js` |
| Checkpoints, scoring, chase, recordings and playback | `src/parkour/race.js`, `records.js` |
| Perception, cover and navigation for another runner | `src/walking/rival.js`, `rivalYard.js`, `rivalView.js` |
| Input and presentation examples | `src/walking/main.js`, `src/parkour/main.js` |

## Establish motion ownership

1. Use metres and seconds. Give the fixed tick sole ownership of position, velocity, facing, gait phase, support height, action, timers and attachment coordinates. Here the tick runs at 60 Hz. Queue press edges until consumed. Keep held inputs separate. Store repeated agents or tape samples in preallocated parallel arrays.
2. Represent feet height as support elevation plus airborne offset. Preserve absolute height when changing support at a gap. Sweep the whole body, with an allowance for the leading shoe. Generate visible faces and their collision data from one recipe. Keep surface indices stable while attached.
3. Keep steering yaw separate from inspection yaw. Project velocity onto the facing frame for forward, backward and lateral blends. Match gait phase to distance travelled, calibrated against the planted portions of each clip. Maintain phase through turns and match the finishing step to the exit speed.
4. Read interpolated state for rendering. Copy discrete actions, targets and new clocks at transitions. Store the last displayed joint rotations and hip offset on a change of support, then ease into the incoming pose relative to the moving root. Invalidate cached contacts on resets and teleports. Never let a visual correction write back to gameplay.
5. Retain the capture's pelvis bounce and relaxed hands. Solve the stance leg to the visible surface, hold the planted foot in world space and release it before extension reverses the knee. Guide each elbow on its own side of the torso. Evaluate strong bends against skinned shoes, fingers and clothing. A joint position alone misses mesh penetration.

## Check the whole arm

Review both arms whenever a hand follows a target, including a wall, weapon, prop or steering wheel. A palm can hit its mark with a folded wrist or an elbow bending sideways.

1. Start with a relaxed, slightly bent pose for each rig and side. Measure the signed bend axis in upper-arm space from the cross product of the shoulder-to-elbow and elbow-to-wrist vectors. A straight arm gives an unreliable axis. Turn the upper arm at the shoulder to align the hinge with the reach, then flex on that hinge.
2. Roll the forearm to turn the palm. Check the angle from the forearm to the middle knuckle and the twist at the cuff separately. If the reach still looks forced, adjust the torso, shoulder or contact point. Allow different hand heights and release times when the movement calls for them.
3. Play entry, loading, a pause, reversal and release in both directions. Check the gameplay view, front, profile and a high angle. Inspect sleeves, thumbs and fingers against the surface. Keep planted hands steady through breathing and weight shifts, and let free hands relax. For sustained slides, check the balance arm and head during steering and braking.
4. Test the signed elbow axis against the idle pose, wrist bend and twist, frame-to-frame turns and surface contact together. Fit the limits to the rig and action. Review the rendered motion even when the numbers pass. The executable example is the `Explorer wall braces` test in `tests/studio-motion.test.js` and the [Passages drill](#build-contextual-passages).

## Adventure and strafe movement

Transform the stick or WASD into world space once. Pass the steering heading and movement mode separately to `stepWalker`. Walking Studio normally uses the steering camera. In Cliffside Ruins, project free movement onto the last displayed camera yaw in Follow, Orbit and Side views. Record those resolved inputs for replay. Unarmed play defaults to `adventure`. The low-level API defaults to `strafe` for existing callers with an explicit facing yaw.

- In the ruins, reserve automatic pans for constrained traversal so the camera cannot steer a free run. When the wheel is on screen left, holding left should take the runner to the catch. Turn toward travel in every direction. Enter strafe only on explicit input. At the waterwheel, stop forward travel while preserving the requested facing. Check small deflections on either side of horizontal, a full reversal, manual strafe and a right-stick pan with `node tools/gamepad-review.mjs ruinsMovement waterwheel`.
- In adventure mode, turn towards movement with a bounded angular rate. At rest the camera can pan independently. Keep forward pace on every heading. Blend out the directional tracks on the same phase clock. At half stick deflection, check that walking speed produces a full walking stride. Brake more firmly only for an intentional reversal.
- In strafe mode, face the steering heading and project velocity onto the facing frame. Use the authored side and back steps with their shorter distances. The current bindings are hold Q or LT/L2, or tap Strafe on touch.
- In flight, face the velocity in adventure mode. Resolve steering and braking against takeoff so pulling back can shorten a leap. Keep the steering frame for shimmy and swing input, and leave the attached pose to traversal.
- Record the selected mode at each fixed step. The `ADVENTURE` bit is clear on historical tapes. Replay uses the recorded mode even if the live user is holding a different modifier.

### Armed direction changes

Choose `combat` for a drawn weapon, `aim` for a focused shot and `sprint` for a run facing travel. Keep the first two camera-relative. Project the inputs once and let the fixed step own braking, acceleration and turn timing. Begin unloading the old lateral gait when the player reverses input. Capture the outside shoe in world space as the leg takes weight. Blend that contact into the leg solve using the interpolated cut clock, then release it before the next swing. Check the knees and pelvis as well as shoe drift during the loaded part of the step.

Run `node tools/combat-review.mjs` against the dev server. Inspect the same D to A reversal with the rifle raised and at a sprint. At the first frame with negative lateral velocity, compare the old side-step weight and the change in yaw since input. Check both rigs and both directions at several stride phases. Keep the test clock fixed and record the view, input frame and pose together when refreshing the review with `VIDEO=1`.

## Gamepad input and replay

Use `src/gamepad.js` at the browser boundary. Poll once per render, remap the stick radius after the dead zone and integrate the right stick as radians per second. Keep temporary orbit separate from steering. Retain button presses until a fixed step consumes them. Pass the held state independently through the ledge catch. Mask menu buttons until release, clear queued input on disconnect and wait for neutral after focus loss.

Pick the layout when the scene loads. In drills with equipment, the bumpers select the previous and next slots, D-pad up holds orbit and D-pad left toggles comparison. Keep this layout through holstering, reloads and hand contacts. Consume one switch per press, keep aim held and show the two destination slots with device-specific labels. Leave D-pad navigation to the menu while open. Unarmed drills retain the orbit and jump bumpers. Check both layouts with `node tools/equipment-review.mjs gamepad`, `node tools/rival-review.mjs squad` and `node tools/gamepad-review.mjs studio`.

Use the right stick click for crouch and ledge drops even with aim held. Consume the press edge immediately at slide speed, even if the stick has already been released. A press during sprint acceleration can wait briefly for speed. Clear it when sprint ends. Keep `CROUCH_ONLY` for playback of older runs. Check a single-frame click, a sustained click, a jog and a sprint start. Keep the east face button for cover, lowering to a ledge and closing menus. In gear drills, hold the west button to collect the kit and tap to reload. Double-click the left stick to auto-run. Test cancellation on aim, fire, steering and input handoff. D-pad right centers the view or switches shoulders while aiming. Test a reload behind cover, a crouch while aiming and both stick durations at the same speed.

Use stick radius for walking through jogging. Consume the left-stick click on the fixed step to toggle sprint. Let it survive a quick pass through center and clear it on sustained neutral, input handoff, retry and disconnect. Resolve the south button against the current traversal context, including an uphill step, and keep a separate held signal through ledge contact.

For a race, quantize both stick axes before simulation and record that same value. Here the two signed bytes occupy the upper half of each 32-bit input word. Preserve the old 16-bit reader for keyboard ghosts. Run `node --test tests/gamepad.test.js` and `node tools/gamepad-review.mjs` to check dead zones, input handoff, holds, checkpoint retries and replay after reload. The browser test supplies simulated standard gamepad samples. Check physical controls separately when hardware is available.

## Carry an object without changing footwork

Run `node tools/combat-review.mjs shift` for Shift before W. Check both Shift keys, starting a camera drag between presses, holding Shift across a scene load and leaving mouse look. Clear input on focus loss and use the modifier reported by the next movement event to recover a held key. Release Shift while W stays down and check the return to a jog.

When a pointer lock ends, release the mouse gestures separately. The browser can deliver `pointerlockchange` after a new keyboard event. Verify a jump tap followed by unlock before the next fixed step and keep the forward key held through the landing.

Run `node tools/combat-review.mjs steer` with W and Shift held. Check the minimum speed and shot count on every tick of a free-cursor drag and a captured mouse flick. Let forward momentum turn with the hips when the view moves faster than the character can turn. Keep the planted braking step for an actual change of movement input. Verify that a click, a sustained burst and deliberate aim still work.

Separate weapon readiness from camera magnification. A trigger press can fire from the hip before the view tightens. Test both mouse button orders and keep an automatic burst going when aim starts or ends. Use the same shoulder ray as the reticle. Lower its origin during a slide and check nearby obstacles for muzzle clearance. Give traversal the hands during a vault or hang and discard pending shots at contact.

Run `/walking/?start=equipment` and `/walking/?start=swing&gear=1`. Keep the equipment state separate from the walker. Map inputs to intent at the browser boundary. In `src/walking/equipment.js`, the fixed tick resolves inventory, selection, draw, focus, per-slot ammo, reloads and target progress after movement. Separate one-shot presses from held inputs. Test a tap while drawing, release between ticks, switching during reload and a projectile arriving after the player has changed slots. Treat deliberate stowing and temporarily occupied hands separately. Cancel pending interactions at a traversal contact. Keep the selected slot available for the return even if the player switches while hanging.

Use the interpolated draw and focus values in `carryPose.js`. Build a shared object frame from the animated shoulders and facing, project the shared frame into both arms’ reach limits, and solve each wrist toward its own socket. Check the stowed model from the side during the deepest forward lean. Use the chest transform and the prop’s center line to keep the back attachment in contact with the jacket. Guide the elbows down and out. Orient each hand from its own thumb and knuckle axes. Keep the captured pelvis and planted shoes intact. Give the vault, swing or wall pose exclusive control of the arms when it needs a contact. Restore the sampled joint rotations before evaluating the next frame.

Layer the carry pose on the existing gait. Use the step phase for sway, a simulation clock for breathing and the actual sprint weight for lowering the item. Keep sprint intent while aiming limits speed so a held run resumes on release. For a reload, drive the support wrist from the same normalized clock that awards ammo. Track a separate fade weight for interruptions. Keep the other wrist on its socket. For stowing, move one model around the shoulder and release the support wrist first. Check the elbow bend plane while the grip passes beside the upper arm, particularly with large props. A wrist traveling parallel to its elbow guide can flip the forearm in a single frame.

The shoulder offset, focus height and pitch belong to both the reticle and the simulation. Keep the boom behind that point so a wall shortening the camera does not move the selected target. Keep the horizontal field wide enough for the full shoulder offset on portrait phones and split views. Test occlusion from both the shoulder and body. Move foreground targets out of the view before they obscure a climb. When focusing with a held mouse button, test continued dragging after a click with the second button. Browsers can drop pointer capture with the first button still held.

For a shoulder swap, capture the horizontal distance to the point under the reticle once. Ease the signed camera offset across the body. Adjust yaw by the change in the arcsine of offset divided by that distance. Lift the camera enough to clear the head in the middle, and compensate pitch for that lift. Apply those changes to the gameplay ray and interpolate them in the follow view. Preserve the player’s own look input throughout. Check a stationary plate every tick through the swap and shoot past a blocking post from each side. Confirm both hands exchange roles and the next reload uses the new support wrist.

When changing an equipped model, check its scale against the hands and the rest of the prop in the live scene. Fit the support palm to the underside of a horizontal fore-end, or keep the fingers wrapped around a vertical grip. Rotate the palm about its knuckles. Check the contact in a normal hold, a shoulder swap, a shot over cover and a reload. A wrist can follow its animation target perfectly while the fingers close on empty space. Keep the visible muzzle aligned with the flash and shot line at both ends of the usable camera sweep.

Build removable parts in the same local frame as the prop. Share geometry between the mounted part, in-hand copy and projectile. Center each copy once, then blend back to the original attachment transform before revealing the seated mesh. Verify this with a frame sequence from the side. In the Walking Studio range, check that switching slots or firing the last round leaves just one visible copy at each location.

Pivot a stocked weapon around its butt plate at the firing shoulder. Check the eye, shoulder and both palms in the same frame. Give recoil its own damped response in the fixed step, with a separate time since the accepted shot. Use that clock for moving parts, ejection and mechanical sounds. Share pump travel between the fore-end and the support wrist. Keep an empty slide open until the fresh magazine seats. Advance recovery even after the decisive hit. Test a firing tap through a switch, an interrupted reload and the last round in the magazine.

Record effects only at a confirmed shot's final endpoint after both visibility checks. In `src/walking/impacts.js`, remove the collision margin before placing marks, align them with the hit normal and skip permanent marks for moving targets. Inspect a close rail, a slope, open sky and a shot stopped near the firing shoulder. Anchor smoke in world space and track the moving ejection port until release. Sample the landing surface under each casing's path. Check that crossing a platform edge lets it fall to the ground.

Keep sounds and effects bounded. In `weaponSound.js`, reuse buffers, pan sources in the camera frame and emit a single impact sound per pellet group. In `shotEffects.js`, use an instance pool for smoke, casings, sparks and marks. Clear it on restart. Keep camera recoil on the aim axis, check the reticle against a nearby obstruction and respect reduced motion. Run `node --test tests/weapon-handling.test.js` and inspect normal-speed footage as well as individual frames.

Review carried props in side, rear and shoulder views at the same camera distance. A recognizable side silhouette can disappear behind the actor. In `src/walking/propSurface.js`, build the form around the existing attachment frame, bake color and finish into the vertices, and share the mesh across the rack, inventory portrait and carried views. Keep enough depth between adjacent visible surfaces to prevent flickering. Check for detached trim separately. Run `node --test tests/range-geometry.test.js` to inspect face overlaps, triangle counts and vertex memory per model.

Verify both wrists against their sockets for every slot and compare toe positions with the same unequipped motion on both skeletons. Include the full aim pitch range, kick and reload. Run `node --test tests/equipment.test.js tests/studio-motion.test.js`, `node tools/equipment-review.mjs` and `node tools/yard-video.mjs equipment`. Inspect side, front and over-the-shoulder views at full speed and through draw, crouch, transfer and release.

## Drive a rival with the player controller

Open `/walking/?start=rival`. Give the second runner its own walker, input, previous pose, equipment and rig. On each fixed tick, translate decisions into movement, facing, pace, stance and jump signals. Use the same controller probes and hand occupancy rules as the player. A waypoint is a destination. The controller owns the vault, grip, climb and landing.

- Derive navigation and visibility from the same bounds as the meshes. Precompute clear paths between padded corners in typed arrays for a small static course. Validate rail approach and landing width. Let the controller step off the current deck or climb a destination deck. Keep pursuing an elevated target until the elevation is resolved, even at close horizontal range.
- Test the facing cone and eye-to-body rays. Save the last visible position, expire it and only update from a hidden shot at the instant it happens. Check cover from the threat to a crouched body. Test footing before strafing or backing up.
- Check the shot from the shoulder and the shooter's body. Clamp the aim camera and ray origin together near walls. If a low obstacle blocks the chest, check the exposed upper body. Reposition if the weapon stays blocked. Damage and reaction time belong to the simulation.
- Run `node --test tests/rival.test.js` and `node tools/rival-review.mjs`. Inspect a cover retreat, vault, firing warning and result. Verify both runners can win, scenery stops direct and splash damage, and rematch clears timers, input, contacts and interpolation history.

## Coordinate several rivals

Open `/walking/?start=squad`. Keep the walkers and gear in stable slots. Use parallel arrays for each runner's sighting, memory, destination, cover and burst timers. Stage every tick so all living actors perceive the same world before choosing movement. Resolve spacing and check allies along the line of fire before shooting.

- Share sightings as timed snapshots. Lose the last witness, move silently behind another wall and verify that the old search position stays put. Only fresh sight or sound should move it.
- Reserve cover by physical obstacle. Test the hidden torso and the exposed shoulder separately. A wall ascent can begin before the controller has picked a landing point. Give that climber room at the approach, then check the actual landing to keep adjacent routes from converging over a corner.
- Let a visible hand signal precede a flank. Budget one warned burst across the team and immediately cancel it on lost visibility, stagger or a teammate crossing the line. Use the active shooter's position for the camera-relative warning.
- Trace each pellet to the closest living body or solid. Accumulate damage by slot for one tick. For a blast, test the line from the impact to each body independently. Retain the original slot for the fall, dropped weapon and rematch.
- Run `node --test tests/squad.test.js` and `node tools/rival-review.mjs squad`. Inspect the signal, crossing, peek, tucked reload and the result after each kind of rematch.

## Take cover and peek

Use `src/walking/cover.js` and the Rival duel in Walking Studio as the playable reference. Build static faces from the collision parts and landings once per arena. Use the outward normal, a signed distance along the face and an inset for body clearance. Rank candidates by distance and camera direction. Reject blocked approaches with a capsule-width sweep. On sloped or raised floors, resolve walkable support before extending the flat arena rule.

- Keep approach, shuffle, peek and return on the ordinary walker. Keep the tucked position separate from the temporary peek destination. Direct the outside shoulder around a corner and restore the previous shoulder on exit. Let the existing traversal probes handle jumping out of a tuck.
- In cover, keep the last deliberate lateral input as the tucked facing. Track the nearest peek corner separately. Test a short shuffle and reversal on the same half of the wall, then release the stick and check for drift. Keep the leading hand in frame through the turn.
- In `coverPose.js`, stage the hips and feet before the leg solve. Derive the leading side from the animated body relative to the wall. Lower and stagger the stance, keep one shoe planted in world space and step the other toward the next support point. Limit how far a turn can advance a short crouched stride. Clear plant history on exit and reset.
- Let the eyes and torso start the peek ahead of the weapon. In `carryPose.js`, keep the grip sockets rigid and lift the barrel before the shoulders duck behind the lip. Inspect long barrels and the back of a launcher on both shoulders, including an automatic reload during the return.
- For aimed peeks, require physical exposure before accepting a shot. For a short wall, wait for the body to rise. For a tall one, move the capsule beyond the edge. Keep the reticle trace and the actor-to-hit obstruction test. Buffer a short fire tap through the movement and cancel it on aim release, exit or reset.
- For blind fire, keep the capsule tucked and drive both the weapon pose and shot origin from the same wall-relative point. Wait for the hands to reach it. Check clearance from the runner to that point and along the barrel before spending ammo. Keep the normal spread and hit tests for each pellet, add spread for blind fire and give the rival a sound cue. Cancel a pending shot on exit, aim, reload or swap.
- Check low blind fire from the front, behind and at hand level. For a one-handed pistol raise, move the barrel to the firing side, release the other wrist from the weapon constraints and brace that palm against the wall. Raise a gun held in both hands beside the head on the firing side, never over it. Turn the body into the wall from the hips and let it lead the gun up, spread any extra turn over the spine, lift the collarbones with the arms and duck the head away from the gun. Keep both contacts within reach, move the gun round the skull instead of through it, and close the thumb and fingers on either side of the fore-end. When the gun hand is on the wall side, take its elbow direction from the wall: a direction taken from the chest points back along the arm there and flips the elbow. Pivot the wrists around the knuckles so the trigger finger stays forward and the thumb wraps behind the grip. Check the forearm-to-palm angle and elbow motion through the raise, recoil and return on both shoulders and in both directions along the wall.
- While tucked with a weapon, preview the center of the spread even with the arm lowered. On a tall face, use the barrel position at the selected end. Project the unscattered ray through the rendered camera. For close contacts, smooth the depth along the ray so crossing an edge cannot change the shot direction. Show blocked angles distinctly and hand off to the normal reticle on an aimed peek.
- Use `node tools/rival-review.mjs blind gamepad touch` and `node tools/yard-video.mjs blind`. Check that a camera drag stays silent, a tap fires once, releasing a burst stops fire and turning into the wall blocks a shot. Compare the rendered barrel with the simulation and check both wrists through recoil at both wall heights.
- Interpolate the cover pose and camera offset. Check the path from the runner to the offset camera as well as the shoulder boom. Inspect a low shuffle with a second deck behind the camera. A fully aimed shot must still agree with the reticle.
- To turn around the end of cover, link perpendicular faces of the same solid by their outward normals. Sweep the run-up, a quarter circle at the wall offset and the destination with padded bounds. A clear stance at both ends can still have an obstruction between them. Offer the turn only near a clear edge and consume one forward input until it returns to neutral. Leave lateral input free for shuffling.
- Project the walker's resolved position onto the path. Steer toward a point a short distance ahead, then brake into the new inset. Rotate the camera by the change in eased progress so the player can keep looking around. Interpolate the wall normal through the angle wrap, carry the tuck through the bend and keep the travel direction separate from the new peek shoulder. Keep sight and damage active. Clear firing buffers during the turn.
- Check both directions, blocked bends, sustained input, reversal and an aimed shot after the turn. Run `node tools/rival-review.mjs corners gamepad touch` and `node tools/yard-video.mjs cover-corners`. Inspect shoe plants, barrel clearance and camera framing on the short and tall blocks. Keep the touch target clear of the camera drag area.
- For cover-to-cover dashes, score reachable stances along camera-facing surfaces. Check each leg against capsule-padded collision bounds, including rails. A short path around the current block can need two extra corners. Show the route length at the landing stance. Lock it on press and consume the hold once. Drive the existing walker, decelerate before bends, and hand the last fraction of travel back to the normal cover constraint. Keep line of sight and damage live during transit.
- Run `node tools/rival-review.mjs dash gamepad touch` and `node tools/yard-video.mjs dash`. Check a short tap, holding through arrival, the low slide and the standing brace. Verify that reversing, jumping, aiming and tapping again can interrupt travel. An obstructed lane should leave the runner tucked on a long hold.
- Check hidden, exposed, interrupted and flanked states with `node --test tests/cover.test.js`. With the server up, use `node tools/rival-review.mjs cover gamepad touch` and `node tools/yard-video.mjs cover` to inspect the actual motion.

## Keep the runner in frame in a tight space

Use `src/walking/duelCamera.js` and the arena in `src/walking/rivalView.js` for the flat block case. Check both the runner and the shoulder for obstructions. Constrain the physical boom immediately and ease the apparent distance with a time-based spring. When the boom is shorter than the framing distance, translate the projection along camera Z, rebuild the inverse and verify that a point on the weapon ray projects to the reticle. Keep the near plane off the player's clothing and the floor.

A foreground fade belongs in presentation. Tag trim and signs with the same obstacle index as their parent surface before batching. Keep collision, shadows, line of sight and shot obstruction intact. Test with the camera behind a post, against the perimeter, alongside a wall, looking up and while swapping shoulders. Compare consecutive projected sizes through the pass, since the collision distance alone can change abruptly even with steady framing. Use `node tools/rival-review.mjs camera` for browser inputs and `node --test tests/duelCamera.test.js` for projection, clearance and timing checks.

## Animate a hit and finish a round

- In `src/walking/reaction.js`, project the shot into the victim’s facing frame. Add angular velocity to a damped response. Interpolate from the previous tick, including under repeated fire. Apply the response to the torso after leg contact and before the shared weapon grip solve. Leave committed hand and foot contacts alone.
- Lock the result and match time on the decisive tick. Use the controller to finish a committed vault, drop from a hang or reach the ground. Keep effects and pose clocks running without accepting new shots. Let restart clear both interpolation samples and all cached contacts.
- Choose a supported strip for the body on the current floor or deck. In `combatPose.js`, blend from the last pose into a bind-space sequence. Decompose inverse bind matrices before extracting rotations. Sequence the contacts from hips through shoulders to head. Fit the skinned hull, then rotate each shin to seat the heel with ankle orientation preserved.
- Run `node --test tests/reaction.test.js` and inspect both outcomes in `node tools/rival-review.mjs`. Check head, heels, hands and hips on both sides, the ground below an airborne defeat, the stopped match clock and the first frame after reset.

## Check starts, stops and pivots

Use `/walking/?start=footwork` and `node tools/parkour-drills.mjs footwork`. In Side view, sprint and release at several points in the stride. In Follow view, first verify that a camera pan at rest leaves both feet still. Hold Q to pan slowly, turn sharply from rest and interrupt the pivot by moving. Release Q and reverse a full sprint. Check both rigs. Measure time to full speed, distance to rest, head acceleration and supporting toe drift.

Drive the stride from actual distance through braking. Fade to idle with speed. Shorten the outgoing contact before mixing into a slower gait and prevent it from reattaching as the contact window expands. Absorb sudden changes in sole height at the hips, respecting the remaining reach of each leg. Keep the captured bounce at steady speed.

Turn in place by keeping the supporting shoe's heading fixed in world space while the other foot lifts and turns. Accumulate small camera deltas so a slow continuous pan still takes steps. Keep the travel clock still. Let movement take over immediately and ease out the offsets into the next step.

## Tune sprint speed and reach

Keep the original capture stride for calibration. Above the captured speed, increase stride length with velocity and shorten stance in proportion to the old and new stride lengths. A late toe-off can pull the pelvis down. Lift a dipping toe at the ankle and check head and hip acceleration across multiple cycles. Measure hand and ankle motion relative to the advancing root when entering a vault. Bound the root displacement separately.

Run the actual approach from a standing start. Recheck takeoff stripes, short landing blocks, slide braking, roll distance and the time to steer back from an off-centre pickup. Drive each shuffled route both straight ahead and through all the pickups. Version the course as well as the input recording when changing distances.

For uphill jumps, start at `/walking/?start=stairs&gear=1` and `/walking/?start=ramp&gear=1`. Hold Shift and W, tap Space at the foot, halfway up and just before the crest. Include the loading stride when identifying a rising grade. Let the feet land on walkable risers and flush joins while retaining collision on exposed sides. Keep the explicit step vault available independently of a running jump. Run `node tools/combat-review.mjs uphill stride timber` and check the actual distance travelled each tick through the first stride after touchdown. Repeat with the stick held forward and a single jump tap.

## Armed jumps and roll landings

Try `/walking/?start=traversal` and run `node tools/combat-review.mjs moves`. Set `combatMoves` on the player when the scene starts so holstering or grabbing a wall preserves the movement profile. Keep race playback on its own timing. Separate the real loading and flight times from the captured jump clock. Split the toe-off tick at the actual impulse, predict the next supporting surface and feed the clip normalized flight time. Test the upward sweep under an overhang as well as entry into a low passage.

Probe along actual travel at toe-off to distinguish a sprint off a real lip from running over stairs or seams. Test the same direction change on a flat floor. When the flight outlasts the pose clip, drive the exchange of legs from vertical velocity and open the arms until the receiving step. Check that the belt follows the pelvis during deep flexion. Keep both climbing palms attached to the existing grip targets as you change the time to pull up.

For the jump into a grab, compare both launch feet and a standing jump. Drive the free arm opposite the high knee, and lift a drawn weapon through its shared grip. Anticipate a deck in the pose layer using the visible surface. Once the controller accepts the climb, move each wrist from its displayed world position to its fixed palm target. Check the turn into contact in profile and follow view. Sample the mesh for toes, knees and fingertips entering the wall before the hands take weight. Run `node --test --test-name-pattern='swing opposite|plant hands and feet' tests/studio-motion.test.js` on both rigs.

Give roll requests a separate short input window. At touchdown remove the launch contribution to impact speed, check for space to finish the whole roll and consume any buffered rebound on a committed drop. Check a held button, an early press, a late tap, an ordinary landing and an obstructed runway. In automation release forward when the feet arrive on the roof. A fixed delay can turn a faster climb into an unintended second drop.

## Connect a mantle, slide, jump and roll

Use `/walking/?start=momentum`, `node --test tests/momentum.test.js` and `node tools/combat-review.mjs momentum`. Mark the timing from the deck and gate geometry. Score the run by observing each contact in order, with no scripted movement. Keep the keyboard sprint held for the entire route. Repeat with a controller and check the first available shot after recovery.

Queue a late slide through the last running step of the mantle. Cancel on braking or a conflicting action. Give an early jump out of the tuck a short clearance window, then discard it if the gate still blocks the head. Test the entrance and exit by position because a change in slide drag moves the player relative to the bar. Inspect the folded knee, the extended heel gathering under the hips and the push from the rear shoe. Preserve takeoff velocity for air steering. Prevent stacking the slide and edge impulses. Anticipate a requested roll during descent while reserving the final decision for the contact and runway checks.

At the same drop, test both a single tap and a held jump. A sprinting slide jump can use the normal running recovery when there is room for a step. Test another jump on the receiving foot and a slide pressed just before contact. Recheck the predicted contact each tick so steering off the deck discards that request. Keep the test for releasing forward before touchdown.

For quick rolls, inspect the interpolated frames around touchdown. The fixed step can report an impact while the displayed feet still have height. Wait for visual contact before applying the fold. Blend the incoming lean with the outgoing airborne pose once, then release that pose before the shoulder takes weight. Check head travel per frame and ground contact on both rigs.

Inspect the inverted pose from both sides and behind. Keep heel targets relative to the hips during the tuck, align the shoes with the shins and turn the chin away from the supporting shoulder. Orient the planted palm against the floor after rotating the body. Follow support from the forearm across the shoulder and back to the opposite heel. In `tests/studio-motion.test.js`, mirror the roll on each rig and check the skinned head against the floor, knees, ankles and toes. A smooth head path alone can hide a boot crossing the face.

## Cross a high timber beam

Try `/walking/?start=slide&gear=1`. Run `node tools/combat-review.mjs timber` for a rising jump from the Deck jumps practice area and a descending catch from the longer runway. Use the same beam for a slide. Reject a walk-off, braking away, either end post, blocked headroom or a missing landing. Sweep the extra distance of the running landing before committing.

Also start at `/walking/?start=platforms&gear=1` and turn back so the orange rail is on the right. Check a sprint from the near edge, a short diagonal jump, a tap during a blocked landing and a tap while stopped at the timber. Sweep both the head and the feet. For a descending runner, check the leading shoe against the visible top before trying a grip below it. Keep the underside open for slides. A tap spent on a roll must never also start a climb. Recheck the approach and exit if a blocked roll defers the tap.

Keep the incoming height and velocity through the reach. Time the hand pull separately from the fall off the far edge. Use `climbPhase` to place the palms, lead shoe and releasing foot against the same physical path. Keep horizontal travel on elapsed time after the foot pushes off. End the jump blend before the grip and inspect the skinned fingers and trailing heel between simulation ticks.

## Link running jumps

Try `/walking/?start=rebound` and `/walking/?start=precision`. Run `node tools/parkour-drills.mjs rebound rebound-landed precision precision-link beam-jump`. Compare a running landing on a long deck, two feet stopping on a short block, and the first balance step on a beam.

- Predict the support phase at the middle of the push. Choose the matching lead side once and carry it through interpolation as a discrete value. Mirroring a capture by swapping left and right tracks and reflecting X works here because both rigs use symmetric local axes. Check that assumption on any new rig.
- Aim the swing leg at the earliest descending intersection of the ballistic arc with a supported top. Keep the prediction separate from the collision sweep. Blend into the receiving leg's stride phase by contact. When a jump transfers to a rail, sample the soles again after the outgoing and incoming poses blend.
- Give a fresh press enough time to survive the descent, the planted frames and fixed-step rounding. This controller uses 350 ms for a 280 ms descent and 50 ms of foot contact. During the first stance, push from the receiving leg. For a later tap, choose the current support foot and keep the short push through the rest of the running landing.
- Apply precision braking at contact. Allow a fresh jump to interrupt the settling pose on a short target. Preserve recovery on heavy falls and rolls. When walking off a deck, retire the old flight clock before checking edge grace. Consume each press once and cancel the queue on crouch.
- Give every pace the same 150 ms after a supported step off a platform. Keep the sprint boost conditional on speed. If the next lip cuts the receiving step short, spend a queued jump on the last supporting foot. Check ticks nine and ten separately at 60 Hz to catch timer rounding. Run `node tools/combat-review.mjs edge moves` for partial stick, sprint, keyboard and landing roll checks.
- Sweep one tap per run over every tick from the first descending frame through departure from the middle deck. Assert two impulses and a supported finish. Also test a held key, an ascent tap, a reversal, a cancelled tap and a walk-off. Inspect the cue and both feet on early and late jumps in the browser.

## Keep a running stride through a ledge or drop

Run `node tools/combat-review.mjs stride`. The keyboard route approaches the side of the stair landing in `/walking/?start=platform&gear=1`, then sprints off it. The gamepad route taps jump once per deck in `/walking/?start=platforms&gear=1` and approaches the last corner diagonally.

Run `node tools/combat-review.mjs landing` for the jump from the 1.75 m platform to open ground. Check velocity, distance and foot motion through the first stride. When forward input continues, test the space for a running step separately from the longer clear path needed by a shoulder roll. Include a release before contact, a missed lip, an interrupted takeoff and a late roll tap. A walk-off and a slide jump have separate recovery rules.

Repeat at `/walking/?start=hard&gear=1` on the 4.15 m roof. A single sprint jump with continued forward intent should fold into a shoulder roll, put the gun away through rotation and resume the run. Check the actual drop after subtracting the launch energy. Allow this transition only when the entire roll has support and clearance. Verify a walk-off, a narrow target and a larger fall separately.

Run `node tools/combat-review.mjs recovery` for the diagonal jump from High drop toward Wall climb. Check the full roll path first, then test the shorter step independently. At 6.55 m/s those paths measure 3.54 m and 1.70 m. Preserve a fresh Jump on the first grounded tick. A held roll request must never launch a second jump by itself. Keep a tucked weapon down through a quick second push unless the player asks to use it.

For corner catches, project the shoulder position at body contact. Limit the inward shift by reach and check both palms, the ascent and room to stand. Test both sides, a post, low headroom, a wider miss and steering away. Keep the first step on top aligned with the pull while the player holds the same diagonal. Let new steering or a fresh jump override that step immediately.

For an intermittent problem, press P to record local gameplay, K to save the last ten seconds and P again to save and stop. Replay shows the stored motion. Run `node tools/check-landing.mjs artifacts/walking/movements/<id>.json` to test the saved free-movement inputs against the current controller. Check position drift and contact tick before comparing recovery speeds. Compare crouch input, actual crouch and impact type separately. A hard landing can lower the hips without a crouch request. Keep recordings local and turn the measured route into a standalone regression test.

- Separate closing speed from travel along the lip. The arms can extend while the chest approaches the edge. Predict the drop during the longer of those two intervals. After a glancing collision, check inward input again at the actual face. Keep the bounds on hand span, vertical reach and landing clearance.
- Run `node tools/combat-review.mjs mantle` with a light stick, an early tap and a start against the wall. Use stick direction for climb intent and magnitude for exit speed. On descent, convert animation time to flight seconds and check whether the hands can reach a supported lip by touchdown. A wall step requires foot contact.
- Sprint off the first deck without jumping. Toe clearance at the lip must expand back to body clearance as the hips pass the face. Test a fresh tap on the first grounded frame in the gap. Keep it through recovery only while the player still steers into the ledge.
- Compare the top with the feet at contact. Let a jump that clears the lip finish in flight. On a short running step, sweep the extra space needed by the first stride. Keep the leading shoe planted while the opposite leg takes the first running contact. Check a late press, a high incoming knee, release during the plant and a blocked exit.
- Apply the landing bend over the distance-driven gait while the body is moving. Test ankle separation during the middle of recovery on both rigs. A phase clock can advance while the displayed feet stay together. Keep rolls, precision stops and hard falls on their own recovery poses.

## Steer a jump

Use `/walking/?start=gardens`, `node --test tests/air.test.js` and `node tools/parkour-drills.mjs gardens`. The four landings require a right correction, a left correction, braking onto a short target and a push from that target. Derive the stripe, cue, planted footprint and deck art from the same geometry. Count contacts in order so a successful ledge rescue cannot silently skip a target.

- Capture the actual velocity and facing at toe-off. Resolve lateral steering in the takeoff frame. Limit the rate of change and compute the remaining forward component from the speed budget. Releasing movement should preserve the vector. Pulling back should shorten travel progressively without making the character reverse midair.
- Preserve the last sprint step if the player starts steering a few ticks early. Keep the ballistics and collision sweep authoritative. Retire the steering frame on collision or transfer to another move. Test delayed input, sharp camera turns, opposing keys, standing corrections, and both thumbstick axes. Use the same input rule during replay.
- Shape the torso and arms for the takeoff direction and reach with the receiving foot along the updated path. Build both ankle targets before running a solver that reuses vector scratch space. Measure each rig's soles and ankle separation through touchdown. Recheck any new colour or marker through the live follow camera with the runner in front of it.

## Choose actions from geometry and intent

- **Jump and vault.** Re-evaluate a directed jump during load and flight. Test the face normal, lateral hand span, actual height, incoming velocity, top clearance and free landing. Keep a clean leap when the feet clear the obstacle. Measure wall steps and direct grips from the same current foot height so an airborne runner cannot fall between their reach limits. Prefer a reachable lip over a sideways wall run when jumping into a face. On descent, compare the remaining distance to the face with the travel before touchdown. Keep the incoming vertical blend above the supporting floor. Respect braking, steering away, turning at an angle and blocked exits. Preserve position and velocity at transfer. On a slow broad rail, plant a supporting foot and hand. At speed, swing the legs past the rail. Sweep the jump press one tick at a time at walk, jog and sprint speeds across each height threshold. Check diagonal and coasting approaches, blocked tops and jumps that land short.
- **Toggle crouch.** Queue one press from keyboard, touch or gamepad. Resolve the stance once per live tick in `src/walking/crouch.js`. Treat a fresh sprint as a request to stand. An already held sprint must still allow crouched aiming. A slide or drop consumes the press. Keep the desired stance separate from physical clearance so a low ceiling delays standing without remembering a blocked jump. Rise during jump anticipation, with the slide boost reserved for an actual slide. Record the resolved stance and crouch takeoff in the race tape so older runs retain their original behavior.
- **Slide.** Consume one crouch edge at running speed. Preserve incoming momentum and limit steering. Sweep the head through the rise and the next stretch of travel before standing or launching a slide jump. Stay crouched under a ceiling, then resume the requested pace.
- **Ledge.** Save a face, inward normal, tangent and hand target. Catch high lips automatically. Record the jump press and held state separately for keyboard, touch and replays. Sample the live direction and held jump when the hands take weight. For studio platform and descending gap catches, carry either inward input or a held jump into the pull-up. Release both to hang. Keep the held-jump rule for transfers from a lateral wall or another grip and for the versioned Rooftops course. Allow forward to finish a straight vertical wall climb in one motion. After entering a hang, require jump to climb, including after lowering. To lower from above, check clearance outside the lip before reversing the supported climb. Shimmy along the face and rotate the root on a quarter circle at a clear exterior corner. Recheck both hands and standing room before pulling up. Prevent an immediate recatch after dropping.
- **Running mantle.** Measure reach from the current feet but classify the obstacle from the takeoff floor. Resolve the input against the ledge normal. Keep the incoming elevation on a rising catch. Match the exit slope to the requested pace and the next foot contact before the final trajectory segment. A faster animation alone can still leave the player stationary. Use `/walking/?start=tall-platform` with and without `&gear=1`. Hold Shift and W, tap Space once on the stripe, then keep moving. Check the first tick on top and the next full stride. Repeat with a neutral stick, blocked headroom and a side approach. Run `node tools/combat-review.mjs mantle` and inspect the reach, knee drive and return to gait from both follow and side views. See [the movement checklist](../../../docs/MOVEMENT_REFERENCE.md).
- **Drop from a hang.** Use the raw downward stick axis before movement scaling or tape quantization. Full downward travel with a centered lateral axis gives one drop per push. Leave a short window for a back jump and require a fresh push after the lower catch. Route the result through the existing crouch press so saved runs replay the same drop. Check partial travel and diagonals with `node tools/gamepad-review.mjs ledgeDrop ledges`.
- **Shimmy.** Advance the hand cycle by distance travelled. Alternate the loaded hand and the opposite knee. Blend the hanging pose out through the first part of the pull-up. Reject the entire corner step if blocked, including its rotation. Check the skinned forearms against the lip as well as planted wrist drift. Orbit along the outside of the hanging face to keep the runner in frame.
- **Wall and bar.** Resolve approach speed into normal and tangent components. Use forward intent for running up a wall and tangential speed for running along it. Engage automatically when the next stride crosses a gap or the player jumps alongside the face. Keep ordinary grounded travel on level pavement. Leave the wall when the player steers away or releases forward. On a kick keep some forward speed, push away and lock out the same face. Match contact to each rig's shoe length. Automatically catch a reachable bar during a jump, respecting a reversal away from it. Integrate a damped pendulum and drive it with signed forward and back input. Keep the grip at both turning points and at rest. Carry approach momentum into the first swing, limit added energy and let neutral input settle into a relaxed hang. On a fresh jump press, release immediately with signed tangential velocity. Test backward launches, a drop, a missed landing and a full crossing after rebuilding momentum from rest. Solve shoulder reach before the wrists so the far end of the arc stays within arm length.
- **Landings.** Use downward impact speed, forward speed and direction. Sample the full recovery path for both support and clearance. A level roof beyond a hole can fool an endpoint test. Brake on a precision block. On a narrow beam long enough for a full stride, carry an ordinary landing into a balance walk on the first grounded tick. Keep the captured knee compression while fading into the walk, then check the final shoe positions after narrowing the stance. Preserve braking on heavy impacts. Stagger when a running roll lacks space. For a roll, fold the limbs, rotate around the moving hips and project the supporting skin onto the floor as load transfers from palms to back to soles. Consume a late jump input once.
- **Camera.** Start from the displayed view when orbit begins. Retract against solid surfaces, ease out, and recheck after damping. Fade thin rails between subject and lens. Look down before a large drop and keep the landing visible through recovery.

## Blend movement through a contact

Use `/walking/?start=vertical` and inspect a side view. Start from the outgoing wrists and ankles. Plant each shoe at a different fixed point on the wall. Let the higher foot keep pushing while the hands catch. Use the same reach height, grip targets and pull-up clock through the catch, hang and climb. Restarting a crossfade at every state change pulls the hands off the edge. Smooth the captured arm motion before solving for contact. Check both rigs for sliding in world space and for skin inside the solid below the lip.

On a narrow beam, align the midpoint of each heel and toe with the available width before querying support. Otherwise a floor sample from beside the beam can drop the hips on touchdown. Share the width between mesh and collision, cap side support by shoe overlap, and fade the arms through the first free stride. Test walking on, jumping on and sprinting off with `node tools/parkour-drills.mjs vertical balance beam-jump`.

## Help the player stay on a line

For long beams, steer toward the centre before sweeping against solids. Limit the lateral speed and keep the real support width. Use a short approach window for a grounded stride or a descending foot. Give a sideways tap a visible counterbalance, reset its timer on reversal, and allow sustained sideways input or a jump to leave. Leave the short precision blocks alone. Check an off-centre jump and look past the runner's shoulder on a phone as well as a desktop.

Near an end, inset the grip by the outside wrist offset plus the palm width. Keep the actual takeoff position, sweep the move to the new grip, and check both shoes and headroom there. Give the lateral reach its own easing even if the forward gap closes in one tick. From a hang, allow a single pull-up input to finish a short shimmy to a safe point. Reject a genuinely missed edge or obstructed step. Run `node tools/parkour-drills.mjs edge-climb beam-hold beam-jump`.

## Jump between ledges

Resolve a fresh jump press in the frame of the current grip. Search for a parallel lip to the chosen side or an opposing lip behind the runner. Leave room for both palms and check the height change, sideways reach and takeoff speed. Sweep the body along the same arc the simulation will play, including the outward push away from the wall. Keep the original grip when the route is blocked. Check pull-up space separately on arrival.

Load the legs and lead with the gaze and reaching hand. Release the old footholds in flight so the knees follow the hips. For a back jump, turn the torso and camera toward the new wall, then align movement to its normal at contact. Switch the hand targets to the new lip on the first contact frame while interpolating the body. Test for corners along the tangent only. Reconstructing a lip from a body offset can introduce a tiny error on the normal axis and trigger a spurious turn when the player keeps moving sideways. Use the ordinary hang pose and pull-up clock on arrival. Releasing jump before contact should leave the runner hanging. Holding it should pull up in one motion when clear.

Use `/walking/?start=ledges` to repeat the jumps and `/walking/?start=ascent` to test entry from three walls. Run `node tools/parkour-drills.mjs ledges ascent hang lower` and `node tools/gamepad-review.mjs ledges`. Inspect both rigs, the handoff between hands, the trailing leg, and camera clearance as the opposite wall moves behind the camera.

## Climb between authored holds

Start at `/walking/?start=climbing&wall=standard&compare=1`. The reference supports one static wall with a front face toward +Z and a right face toward +X. Use the same recipe to move the course or change spacing.

1. Create `climbingWall({x,z,layout})` once. Choose `compact`, `standard`, `reach` or `max`. Spawn facing the first grip from positive Z with yaw π. Pass the recipe's `parts` and `surfaces` to `stepWalker` and assign `shoeSurfaces.explorer = surfaces.explorer`. If combining solids from several recipes, copy this property onto the combined surface array too. Spreading an array loses named properties.
2. Keep grip zero as the entry and keep hold indices stable for recordings. Author handholds only. A shoe may reuse a lower grip within reach or brace with the toe on the wall plane. Set `bare` for a free hang where neither foot braces. Keep these pose choices independent of jump eligibility. Use the same cap for the last hand contacts, collision and landing. The controller ranks grips by distance, direction and clearance.
3. During `CLIMB`, use the current facing to transform input as in `main.js`. Orbit should never change the next hold. Let direction alone preview a reach. Jump commits one transfer and held Jump continues. Test the whole trajectory before leaving the grip and check clearance on each step. Reuse `clearAscent` and `WALL_PULL` at the roof and the normal fall on release.
4. Read the interpolated actor in `pose.js`. Copy the hold indices and leading hand as discrete values while blending the body and reach. On a corner, gather the trailing hand near the edge before the shoulders rotate. Check that one hand rests on each face halfway around, that hanging ankles stay apart and that the shoe mesh meets each support when braced.

Run `node --test tests/explorer.test.js` and `node --test --test-name-pattern=Explorer tests/studio-motion.test.js`. Run `npm run test:climbing` against the dev server. Inspect the preview, leap, corner, side view, touch controls and comparison in `artifacts/climbing/` and the simulated controller captures in `artifacts/parkour/`.

Record both routes at 60 fps with `SHOTS=artifacts/climbing node tools/yard-video.mjs climb-gold climb-teal`. Review the one-hand catch in `climb-gold.mp4` and the change from bracing to a free hang in `climb-teal.mp4`.

For the reach limit, use `CLIMB_WALL=max SHOTS=artifacts/climbing/max` before either `node tools/climbing.mjs desktop` or `node tools/yard-video.mjs climb-gold climb-teal`. Check the free wrist at full arm extension before pressing Jump and the lead hand at the catch. Measure diagonals in the wall plane using the same jump radius as the controller. Verify a translated route still fits at full reach and a grip 1 mm farther away stays unavailable.

## Build contextual passages

Open `/walking/?start=passages` or select an entry with `&stage=squeeze|ledge|crawl|duck|slide`. The reference uses static sections along Z with the entrance at positive Z. The slope descends toward negative Z.

1. Create `passageCourse({x,z})` once. Use its solids and decks for collision and drawing. Pass `parts` and `surfaces` to `stepWalker` with the Explorer profile. Copy `surfaces.passages` to the shoe surfaces and any combined deck list. Preserve the order for recorded takes. Only the camera may ignore a cutaway panel.
2. Leave enough approach space for the full body to turn or lower before a hand or head passes the opening. Check the candidate position against the actual solids and floor each tick. On level sections, use distance to the opening for the posture blend, and distance along the section for limb placement. Stopping and reversing should preserve loaded contacts. Interpolate the blend and copy the current section and direction as discrete values.
3. Derive downhill acceleration from the deck grade. Fit the seated pose between the trailing palm and leading heel where the slope meets the floor. End the slide on the flat even if the player brakes to a stop. Keep the camera yaw offset independent of steering input.
4. Drive the contact phase from signed travel. Ease `passageMotion` to zero when the actor stops so a raised limb can settle. Keep the gaze and breath on `actionTime`. Move the torso before solving the wrists. In `passageHands.js`, give each hand a normal toward the back of the hand, a finger direction, and an elbow guide relative to the torso. [Check the whole arm](#check-the-whole-arm) throughout the brace. In a squeeze, keep the elbows below the palms, tuck the hands inward near the wall ends and stagger the releases. On a shelf, let the arms hang low with a soft bend. Derive hand height from shoulder position and arm length. Use the resting shoulder while stopped to keep the palm still. Project the elbow-to-wrist line onto the wall to orient the fingers.
5. Interpolate `passageBrake` and `passageTurn` from the fixed step. Check the trailing palm against the incline and its lateral edge while steering, and check the free arm at both extremes of a turn. Sample the heel, palm and rear of the seat separately across a change of grade.

Run `node --test tests/passages.test.js` and `node --test --test-name-pattern="Explorer (passages|hands|wall braces)" tests/studio-motion.test.js`. Check both skins against the squeeze walls, tunnel ceiling and floor. Run `npm run test:passages` against the server and inspect `artifacts/passages/`. Record the route with `SHOTS=artifacts/passages node tools/yard-video.mjs passages passages-detail`. The second take adds pauses, a closer view and a braking turn. Use separate output folders for matched comparisons.

## Jump onto a wall

Count the takeoff press once, including when a gap triggers automatic attachment during the loading step. Require a new press for a kick. Resolve signed speed along the face and reject braking or outward steering. Use extra reach only for sideways contact. Keep a directed jump into a reachable lip available for climbing. Check the lateral path for obstructions, then ease the remaining distance over the initial shoe plant. Keep an orbit camera outside the supporting wall.

Test both sides over flat ground with and without a jump, then sweep early and late presses on approach to a gap. Include a shallow angle that brushes the leading corner, a blocked side and a jump out of reach. Use `/walking/?start=jump-wall`, `node tools/parkour-drills.mjs jump-wall jump-climb` and `node tools/gamepad-review.mjs jumpWall`.

## Run through an inside corner

A runner can push away from a wall. Following the exposed convex edge of a block would require a force pulling them inward. Carry momentum straight off that edge. For a 90° turn, find a second wall across the approach, meeting the first in an L. Check headroom, approach distance, space for a full step on the receiving face and remaining speed. Sweep the body from the first foot plant to the next and along the exit. Keep course paint independent of these checks.

Push off before reaching the seam. Between contacts carry a constant diagonal horizontal velocity and let gravity shape the vertical arc. At the next foot plant absorb the velocity into the receiving wall and continue along its tangent. Preserve stride phase through the transfer. Queue a jump pressed in flight until the next plant. On release preserve the current velocity. Turn the body and input heading together. Delay the camera pan until there is room for its boom behind the runner. Keep the recorded input heading on replay.

Lead with the gaze and shoulders. Time the support shoe to both plants, lifting the knee and releasing the hand in between. Measure skin clearance on both faces through takeoff, flight and contact. Verify that the body clears both walls at the midpoint and the planted shoe stays put on either side.

Try `/walking/?start=corner`. Mirror the L and swap the approach axes. Test a release at the midpoint, early jumps, an isolated block, short walls and obstructions. Sweep the whole painted kick zone at a jog and sprint through the catch and lateral climb. Run `node tools/parkour-drills.mjs corner`, `node tools/gamepad-review.mjs corner` and `node tools/yard-video.mjs corner` for an uncut recording.

## Alternate between opposite walls

Build the crossing from ordinary solid faces. Use the panel numbers for paint and cues only. Keep the kick manual, resolve it along the tangent and away from the current face, then require an approaching velocity and a reachable surface for the next wall run. Lock out the departed face. Consume one fresh jump tap per launch. A tap just before contact can wait in the input buffer until the receiving foot plants.

Turn the chest into the jump, lift the receiving knee and trail the leg that just pushed off. Ease the body inward while the outstretched arm folds. Measure signed skin clearance along each face normal through that transition. Center the follow camera between the walls while the runner crosses, then return it to the runner on exit.

Use `/walking/?start=walls` and `/parkour/?seed=1&walls=1`. Run `node tools/parkour-drills.mjs walls wall kick` to compare both rigs. Try an early tap, a late tap, a missed kick and a missing middle wall. Check a complete replay and a continuous stick press with two separate Jump taps.

## Carry a wall run onto a roof

At each contact, keep the velocity component parallel to the face. Use elapsed time on that face for the rise, gravity and loss of support. Resolve the kick in the current face frame and preserve the input from the actual tap while it is buffered. Changing the parallel speed changes how far down the next wall a late kick lands. Sweep early and late taps and verify the actual painted wall still reaches both landings.

For a visible arc, estimate the time to the end of the face from the entry speed, remaining distance and deceleration. Store that duration on contact. For a fraction `u` of that duration, the lift is `4 * peak * u * (1 - u)`. Use its derivative for a walk-off. Drive the shoe from metres travelled. With changing speed, invert the distance to midstance and evaluate the same curve there. Let the camera follow only part of the rise so the crest reads against the horizon. Bank only the presentation camera and preserve the steering frame.

Test two consecutive transfers at a jog and a sprint with forward input alone. Vary both tap times independently and count the contacts as well as successful grabs. A late kick can skip a wall. Buffer one fresh press just before contact and allow a brief grace period when the side key precedes the jump. Check that steering out still works next to a roof and that an extra forward tap there preserves the catch.

For a roof ahead, probe the same reachable and unobstructed deck used for a gap catch. Carry the incoming foot height into the pull-up. When the player releases jump, let the hips settle under the grip over several ticks. An immediate drop to hanging height makes a high approach snap. Shorten the pull and bring the shoulders forward early enough to keep both wrists within reach. Measure each wrist only until that hand starts releasing. Check headroom, a blocked landing and late entry on both rigs.

## Choose a rail vault from the approach

Keep hurdles manual by default. A game can enable automatic sprint crossings with `createWalker(yaw, { autoHurdle: true })` and mark eligible physical recipes with `hurdle: true`. Configure forward mantling independently. Keep options local to the game and copy them on reset. In Walking Studio, compare **Controls → Auto hurdle** off and on, or add `&autoHurdle=1` to the drill URL.

Test the approach velocity against the current intent, keep explicit inputs first, reserve space for the feet beyond the obstacle and reject a blocked sweep. Leave other rail and balance surfaces alone. Round the travel to a whole number of fixed steps before testing the exit so the last frame carries the same speed. For a low obstacle, use the incoming gait phase to select the receiving leg and extend a single stride. For a hip-high rail, check the palm and both shoes on each rig. Run `node tools/combat-review.mjs hurdles` and inspect `/walking/?start=vault&gear=1` and `/walking/?start=hurdle` from both sides.

Use dimensions and speed to select support. The speed vault needs a firm outside palm. A broad block needs a near-square approach, space for both hands and enough tuck to clear the far edge. At a low rail, avoid extending the leading leg until it is high enough, especially when blending from a running jump. Keep the action clock normalized so the release, planted foot and gait phase agree at different durations. Version physics and route geometry together for saved ghosts.

Use `/walking/?start=canyon` and `/walking/?start=playground&trial=1`. Run `node tools/parkour-drills.mjs canyon yard-swings yard-jumps`, inspect the captured frames, and run `npm run test:yard` for varied timing with deterministic replay. Queue screenshots during a kick or swing so encoding cannot delay the next key. See the skin contact checks in `tests/studio-motion.test.js` and route examples in `tools/yard-lines.mjs`.

## Link multiple swings

Run `node tools/combat-review.mjs swing`. Keep forward and sprint held through a short release on the single bar and the last bar of a chain. Give a reachable next bar priority. The old bar's release lock must still allow a descending grip on a clear deck. Measure the lip from the feet in flight, then check the first stride after a low step or a two-hand pull-up. Test braking, a neutral hang, blocked landings and the preceding replay version.

Use the same physical poles and spacing for practice and race layouts. Keep the release manual. Project signed tangential speed into the jump, and let the upward part of the swing add lift. Lock out the previous bar without blocking a different reachable bar. Carry the incoming velocity into the first part of the catch. Start the arm reach during flight, then keep the hands extended until the shoulder and wrist constraints take over.

Use `/walking/?start=chain` and `/parkour/?seed=2`. Test several release angles, a deliberate miss, stopping on the middle bar and pumping from rest. Inspect the entire flight and both grip transitions from the side. Verify head clearance and both wrist contacts. Keep the next grip visible and fade foreground supports that cross the runner.

Ease the wide camera's forward offset back to zero near the final landing. A low catch can put the focus point inside the deck and retract the camera into the wall. Check camera distance and head position throughout the pull-up.

## Make a reproducible test

Run `npm run dev` and use `/walking/?start=roll&compare=1`. Change the start to `hang`, `lower`, `wall`, `vertical`, `swing`, `balance`, `precision`, `shoulder`, `hard`, `safety`, `slide` or `platforms`. Compare both rigs at full and half speed, from profile and from the playable camera. Use R to reset.

- Add fixed-step acceptance and rejection cases in `tests/parkour.test.js`. Exercise rotated approaches, blocked clearance, interrupted input and chained moves. Add skinned contact checks in `tests/studio-motion.test.js` using the existing rig loaders. Calibrate tolerances against the target skeleton.
- Run `npm test`, `npm run build`, `node tools/parkour-drills.mjs` and `node tools/parkour-touch.mjs`. For locomotion changes include `node tools/walking-review.mjs`. Inspect the images in `artifacts/parkour` and `artifacts/walking`, especially the frames before and after transfers.
- Run `node tools/parkour-drills.mjs balance beam-jump precision` to compare walking onto a beam, jumping onto it and stopping on a short block. Check Shift, Alt and release while moving. Drive the same grounded walk by distance at all three speeds. Apply the selected speed at touchdown too. Verify sole contact and hand span through the full sway cycle. Keep recorded input compatible when changing beam speeds.
- Run `RINGS=1 REPLAY=1 VIDEO=1 node tools/parkour-review.mjs` for a full keyboard route, playback and uncut canvas capture. The recording uses Chrome and FFmpeg. Also try `/parkour/?seed=6&mode=chase`. Leave space for recovery before the following input marker when reordering a course.
- Store the seed, mode, input bits and float-rounded heading at fixed ticks. Replay through the same controller. Include retries and penalties. Compare final position, time, points and pickups. Version stored records when changing the physics or route. Inspect real frame intervals after warmup and report hitches.

## Replace a player skin without losing contacts

Preserve the skeleton and inverse binds when the motion already works. Rebuild in bind space. Give trims the same weight field as the surface beneath them. Ankle weights on a raised pant cuff can open a gap over the sock, even when a standing preview looks correct.

Check garment overlap at maximum joint flexion. For a separate jacket and trousers, blend the seat and rear pocket weights into the jacket's hip weights by the waistband. Strong thigh influence at the top edge can pull the trousers below the hem in a squat. Inspect from a low rear angle and both sides during a crouched stride. The coverage test in `tests/runner.test.js` casts rays against the deformed rear fabric in the pelvis frame so other body parts cannot mask gaps.

Run the contact suite on the file selected by gameplay. Sample the crown during a crouched stride, the entire toe box at jump touchdown and a lateral step vault, the hands at a bar, and the back and shoulders through a roll. Check the actual silhouettes at both chase distance and close orbit. Inspect each morph at full weight and verify that unrelated vertices remain fixed and finite. A valid rest pose cannot expose a broken morph stream.
