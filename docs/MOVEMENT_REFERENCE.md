# Movement checklist and implementation notes

## Try the running mantle

[Armed](http://127.0.0.1:5190/walking/?start=tall-platform&gear=1) · [Unarmed](http://127.0.0.1:5190/walking/?start=tall-platform) · [Before and after at half speed](../artifacts/parkour/running-mantle.mp4)

Hold **Shift + W**, tap **Space once** at the floor stripe, and keep both movement keys down. On a pad, push forward, click the left stick and tap **A / ×** once. Keep the stick forward. The character reaches for the 1.75 m lip, brings a knee up and runs out of the pull-up. Keep going and tap Jump at the next two stripes to cross the gaps. In Shooter the pull-up finishes automatically. In the [Adventure drill](http://127.0.0.1:5190/?start=hang), release movement and Jump before hand contact to hang. Jump from a hang to pull up, or drop with C.

The distinction is visible in this [recording of Fortnite's Mantle Activation menu](https://www.youtube.com/watch?v=f2CB3xxrJls&t=21s). **Hold Forward** and **Hold Jump** are separate options there. Adventure accepts either input for a normal ledge catch. A jump from a handhold or a lateral wall transfer still uses held Jump to choose a pull-up. The Rooftops time trial keeps its original controls for replay compatibility.

## Jumping into a grab

[Watch the Walking Studio comparison](../artifacts/parkour/jump-reach.mp4) · [Try the deck jumps](http://127.0.0.1:5190/walking/?start=platforms&gear=1)

In Epic’s [Boosted Jump clip](https://dev.epicgames.com/documentation/en-us/fortnite/player-movements-in-fortnite-creative#boosted-jump), one hand rises as the other swings back, then the arms trade places in flight. In the [Mantling clip](https://dev.epicgames.com/documentation/en-us/fortnite/player-movements-in-fortnite-creative#mantling), watch the second approach around six seconds. The runner carries a weapon close, then brings both hands to the edge.

Walking Studio uses the launch foot to choose the leading arm and vertical speed to time the exchange. The hands lift together on a standing jump. While a weapon is drawn, both wrists follow the same moving grip. Near a deck the character brings the lead shoe back and reaches toward the lip. When the controller accepts the climb, each wrist travels from its last displayed position to the fixed handhold. These animation choices leave jump range and grab eligibility unchanged.

## Review the same motion from four angles

Start the development server with `npm run dev`. In a second terminal, capture specific actions with `node tools/animation-review.mjs sprint cut slide hard swing rifle`. With no action names, it runs all 95 routes. Each route produces 16 timed JPEGs and a state trace under `artifacts/animation-review/`. The first column shows the centre of the live game camera. The others show the same skeleton from the front, side and above. The inspection cameras can see through the cabin, tunnel or ledge, and the front camera can see through a door.

For a close look at a hand, run `HAND=L CHARACTER=mira SHOTS=artifacts/left-hand node tools/animation-review.mjs walk jog sprint idle`. Use `HAND=R` for the other side. The first column keeps the gameplay view. The others follow the wrist from the side, the back of the hand and the thumb edge. The close views follow forearm rotation so you can see the wrist bend against the cuff. Check bare wrists and gloves as the arm changes direction and the fingers settle.

To compare two running worktrees, use their development server URLs, Playwright's Chrome channel and FFmpeg. Run the same capture script against both. The player and drill belong to the server being tested. The extra cameras and stepped clock exist only in the test page.

```sh
SANDBOX_URL=http://127.0.0.1:5190/ SHOTS=artifacts/before VIDEO_LABEL=Before node tools/animation-review.mjs sprint hard crawl
SANDBOX_URL=http://127.0.0.1:5191/ SHOTS=artifacts/after VIDEO_LABEL=After node tools/animation-review.mjs sprint hard crawl
node tools/animation-compare.mjs artifacts/before artifacts/after artifacts/comparison
```

Open `artifacts/comparison/index.html`. Actions are listed by group, each with a note on what changed. The notes in [animation-review.html](../tools/animation-review.html) describe one animation pass, so rewrite them for the next. Switch to one camera to see the two takes side by side. Space toggles playback. Left and right step one recorded frame at a time. Each frame covers two 60 Hz simulation ticks. The comparison tool checks the frame count, character and sampled root positions before stacking a pair into one movie. A mismatch calls for checking the routes before comparing joints.

### What to inspect

- In **Sprint** and **Cut**, follow one shoe from support through toe-off, heel recovery and the next plant. Check that it releases before the body turns away. The hand closes a little after the shoulder drives forward.
- In **Slide** and **Hard landing**, check the floor against the rendered fingertips. The skid brushes the ground while moving. In a hard landing the legs compress, the chest folds over them and the hands take weight.
- In **Crawl**, **Duck** and **Door reversal**, check the approach, a stopped frame, a change of direction and the first frame after release. Compare the elbow bend plane with the relaxed rig and the wrist with the forearm. Check the skinned surface as well as the joint centre.
- In **Rifle** and **Cover**, watch both hands through the draw, recoil, grip changes and recovery. For **Car entry** and either aircraft, use the front and overhead views to inspect the reach around the door as the hips turn.

### Reference comparison

Epic describes [Fortnite's gait changes, turns and weapon handling](https://www.fortnite.com/news/join-the-fight-in-fortnite-battle-royale-chapter-5-season-1-underground) as applications of motion matching and procedural layering. [Lyra's animation breakdown](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-in-lyra-sample-game-in-unreal-engine) shows how travel distance can guide the timing of starts, pivots and landings. Walking Studio uses locally authored stride cycles, distance-driven phase, predicted touchdown and procedural contacts. The comparable details are the timing of the rear heel, the weight change on a turn and how the weapon follows the torso. All before-and-after footage comes from Walking Studio. The references supply no clips or assets and the games have different cameras and rigs.

## What Epic publishes

- [Player Movements in Fortnite Creative](https://dev.epicgames.com/documentation/en-us/fortnite/player-movements-in-fortnite-creative) describes the actions and when they activate. [Chapter 6 movement notes](https://www.fortnite.com/news/fight-as-a-ronin-in-fortnite-battle-royale-chapter-6-season-1-hunters?lang=en-US) link sprinting, ledge jumps, landing rolls and wall moves.
- [Player Movement device settings](https://dev.epicgames.com/documentation/en-us/fortnite/using-player-movement-devices) list the tuning controls. [Character prefab mechanics](https://dev.epicgames.com/documentation/fortnite/modify-character-prefab-mechanics-in-fortnite) break them down by component, including jump chains, ground and air motion, sprint energy, automatic hurdles, mantle height and water exits. This is a useful design checklist. The available settings vary across islands, modes and seasons.
- Epic's [Battle Royale animation presentation](https://www.youtube.com/watch?v=u9Z8CK561_Y&t=1576s) covers motion matching, [movement and the collision capsule](https://www.youtube.com/watch?v=u9Z8CK561_Y&t=1666s) and [upper-body layers](https://www.youtube.com/watch?v=u9Z8CK561_Y&t=2212s). Epic also describes [shipping motion matching in Chapter 5](https://www.unrealengine.com/blog/all-the-big-news-from-the-state-of-unreal-at-gdc-24).
- For implementation detail, open the [Unreal Game Animation Sample](https://dev.epicgames.com/documentation/unreal-engine/game-animation-sample-project-in-unreal-engine) and look for **JustTraversed**, pose history and trajectory. The sample uses the end of a moving traversal to guide selection of the next locomotion pose. It is an inspectable example. Epic's Fortnite settings and talks do not supply the complete Battle Royale controller, animation database or exact timings.

## Movement inventory

This covers core player movement and common traversal devices. It excludes temporary items, weapons with special mobility, vehicles and individual island abilities. The last column describes **Walking Studio**. “Weapon drills” includes a holstered kit. Rooftops has separate rules.

| Movement | Trigger or behavior to check | Current sandbox coverage |
| --- | --- | --- |
| Walk, jog, sprint | Vary input strength, start, stop, turn, change speed | Available with keyboard and stick. Sprint has no energy cost or recovery. |
| Strafe, backpedal, aim | Keep facing the camera heading while changing direction | Available with a weapon or manual strafe. Test hip fire, aim and pivots. |
| Close-wall shooting (The Pit) | Approach the upper deck in the weapon range. Aim along the wall, turn toward it, fire, then back away. | The runner draws both hands closer and keeps the weapon ready. Shots stop at the wall. Backing away restores the normal grip. |
| Crouch and stand | Crouch at low speed, stand when clear | Available with headroom checks. |
| Slide and slide jump | Crouch at speed, jump to leave a slide | Available with clearance checks. In Explorer, the [downhill drill](http://127.0.0.1:5190/?start=passages&stage=slide) adds sustained sliding with steering, gravity and braking on a marked slope. |
| Slide kick | Slide into a player and push them away | Missing player knockback from sliding. |
| Shoulder bash | Sprint into an eligible closed door | Missing door interaction. |
| Ground jump, sprint jump, air steering | Tap Jump while standing or moving and steer in flight | Available. Takeoff and air timing differ between unarmed and weapon drills. |
| Repeated jumps | Change height and range with jump timing | Linked jumps are available. No fatigue curve for rapid repeated jumps. |
| [Boosted ledge jump](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=40s) | Jump near a drop at sprint speed | Available in weapon drills. A flat floor gives a normal jump. |
| Hurdle and vault | Clear a low obstacle without breaking stride | Manual by default. Games can enable automatic sprint vaults and running steps on designated obstacles. |
| [Running mantle](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=78s) | Jump toward a ledge, keep moving into it and continue across the top | Available armed and unarmed. A held Jump also works. |
| Gap catch and pull-up | Reach a higher far edge on the descent | Available on reachable, clear decks. Adventure and Explorer let you release both inputs to hang. |
| [Wall scramble](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=53s) | Jump into a tall face and continue over the top | Available in Adventure. The unarmed wall drill can also engage from a run. |
| Wall kick | Jump off a wall during contact | Available during Adventure wall movement. Check the direction of the push and the second landing. |
| [Roll landing](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=74s) | Hold Jump in the fall or tap just before touchdown while moving | Weapon drills also roll automatically after a high sprint jump onto clear ground. No stamina restoration. |
| Swim, sprint swim, dive and water exit | Enter water, change stroke and mantle out | Missing. |
| Skydive and glide | Steer a fall, deploy a glider, land | Missing. Aircraft have separate flight controls. |
| [Grind rail](https://dev.epicgames.com/documentation/fortnite/using-grind-rail-devices-in-fortnite-creative) | Attach, ride and jump off | Missing. The existing rails are vault obstacles. |
| [Zipline](https://dev.epicgames.com/documentation/fortnite/using-zipline-devices-in-fortnite-creative?lang=en-US) and [ascender](https://dev.epicgames.com/documentation/en-us/fortnite/using-ascender-devices-in-fortnite-creative) | Attach, travel along a cable and dismount | Missing. |
| [Downed movement](https://www.fortnite.com/news/fortnite-battle-royale-chapter-seven-pacific-break-v39-00-update-notes?lang=en-US) | Crawl, sprint, roll or tumble while downed, depending on mode | Missing. Combat rounds use their own defeat and restart rules. |

All four profiles support balance beams. Adventure and Explorer add lowering, shimmying, corner transfers, bar swings and sustained wall runs. [Cover](http://127.0.0.1:5190/?start=cover) uses Shooter movement between blocks. Press **E** near a block to attach and **W** at a clear end to round it.

## Directional climbing

In [Climbing Studio](http://127.0.0.1:5190/?start=climbing), Explorer separates choosing a grip from moving to it. Stop on the third orange hold. Alternate **W** and **D** without pressing **Space**. Watch the free hand and the highlighted target change while the supporting hand stays on the wall. Tap **Space** to move once, or hold it to chain moves.

Try [Max gap](http://127.0.0.1:5190/?start=climbing&wall=max) at half speed. Hold **W** at the first grip to see the free arm extend as far as the rig allows. Then press **Space** to jump the full 1.08 m between grips. Look for a leading hand catch and the second hand joining it. The shoes brace against the flat wall. On teal, keep moving right and orbit at the corner. Both feet hang free as the hands span the two faces. The [wall recipe](../src/walking/climbingWall.js) defines the handholds. The [controller](../src/walking/explorer.js) chooses the target and the [pose solver](../src/walking/vaultPose.js) places the limbs.

## Contextual movement

Open [Passages](http://127.0.0.1:5190/?start=passages) and follow the gold arrows. In the 0.64 m gap, the leading hand feels ahead near eye level. The other hand braces near the chest, with both elbows below the hands. On the 0.56 m shelf, the leading arm reaches farther along the wall while the trailing hand stays low. Right-drag to check the elbows in profile as each palm releases at the edge. Pause mid-step, then reverse. The weight should remain on the same foot until the other one plants.

The 0.96 m tunnel requires hands and knees. The 1.46 m opening allows a short crouched stride. Try releasing movement or pressing Jump in either opening. The raised palm should skim the low roof as the other arm balances each step. Stop mid-crawl to check that the palms settle while the chest and head keep moving. The head should stay below the roof until the body clears it. On the final 5.4 m drop, release forward to coast, steer across the slope and pull back to brake. Watch the trailing hand brush the slope under braking, the other arm counterbalance the turn, and the hips and leading heel cross onto the flat.

See the [course and fixed step](../src/walking/passages.js), [limb targets](../src/walking/passagePose.js) and [palm and finger alignment](../src/walking/passageHands.js). The route is authored along Z. Its near panels fade for inspection and remain solid throughout.

## How the running mantle works here

1. **Remember the press and the direction separately.** A tap requests one takeoff. The fixed-step controller keeps sampling world-space movement even after Jump comes up. A press never repeats just because a button remains down.
2. **Check the actual surface.** [The ledge probe](../src/walking/vault.js) checks the reachable face, contact point, depth, approach and space to stand. The painted line teaches timing and has no collision or trigger. A blocked top must stay blocked.
3. **Choose at hand contact.** [The controller](../src/walking/controller.js) projects input onto the inward face normal. Shooter finishes the mantle and uses movement input to set the exit speed. In Adventure, holding into the ledge or holding Jump continues a normal climb. With both released, a tall catch becomes a hang. An existing hang requires a fresh press.
4. **Plan the first running step.** The old climb capped the exit at 1.65 m/s. The moving version tracks requested pace through the pull and fixes the exit velocity before the last segment of the curve. A sprint ends at 5.7 m/s, a jog at 2.75 m/s. These are sandbox values. The body slows while taking weight on the hands.
5. **Match the pose to motion.** [The climb pose](../src/walking/vaultPose.js) staggers the reach, folds the lead knee and releases the hands as the hips pass the edge. The outgoing gait targets a left-foot contact. [Pose blending](../src/walking/pose.js) reads interpolated state. This project uses procedural poses and contact targets.

## Linking the moves

[Deck jumps](http://127.0.0.1:5190/walking/?start=platforms&gear=1) · [Compare the running landing and shoulder roll](../artifacts/parkour/platform-landing.mp4)

On the first deck, turn toward the open floor beside the timber. Hold **Shift + W**, tap **Space**, and keep running. The runner bends one knee and steps through the landing when the path is clear. Hold **Space** through touchdown or tap again just before landing to request a roll. The roll needs more room than a running step. A high fall, a narrow target or an obstacle in the way can still force a stop.

[High drop](http://127.0.0.1:5190/walking/?start=hard&gear=1) · [Compare the two landings from the same inputs](../artifacts/parkour/high-drop-replay.mp4)

On the 4.15 m roof, sprint toward the edge, tap Jump once and keep moving forward. On clear, level ground the runner tucks the weapon away, rolls and returns to a sprint. The studio allows this automatic roll from drops of about 2.1 to 4.5 m. Walking off the high roof still triggers a hard landing.

[Running recovery into a corner climb](../artifacts/parkour/landing-to-climb.mp4)

Aim diagonally toward the 2.69 m Wall climb platform. If a full roll would hit the wall and there’s room for a step, the runner bends one knee and keeps moving. Release Jump if you were holding it. Tap **Space** or **A / ×** again after touchdown to jump into the wall. Keep moving toward the face to climb, then steer along the top. A slight corner miss can still catch if the shoulder reaches the wall and both hands fit. The comparison uses a saved approach with an added jump after landing and a turn on top.

To capture a problem in the local development build, press **P** in Walking Studio. **K** saves the last 10 seconds and keeps recording. The recorder also saves 1.25 seconds after a landing. **P** again saves and stops. **Replay** opens the recorded player movement in a new tab where you can pause it or switch to Side view. The files in `artifacts/walking/movements/` contain gameplay inputs, movement, weapon state and pose samples. They contain no screen video or audio.

[Momentum run](http://127.0.0.1:5190/walking/?start=momentum) · [Full run and side-by-side landing comparison](../artifacts/parkour/movement-flow.mp4) · [Revised shoulder roll](../artifacts/parkour/shoulder-roll.mp4)

Keep **Shift + W** held from start to finish. Tap **Space** on gold to jump and climb. Tap **C** on blue to slide. On the next gold stripe tap **Space** to jump and land running, or hold it through touchdown to roll. The [progress check](../src/walking/momentum.js) reads the walker after each fixed step and accepts either finish. It never triggers a move.

In the studio, press slide in the last 0.18 seconds of a running mantle or up to 0.15 seconds before a sprint landing. The first supported step can start the slide. Braking, losing the predicted landing or pressing Jump cancels the request. A running landing can also go straight into another jump.

In weapon drills, including while holstered, a Jump tap from the first frame of a moving slide can wait up to 0.14 seconds for headroom. The runner draws the leading foot back, pushes off the rear leg over 0.16 seconds and carries speed into the air. A slide jump gets one push even at a ledge. On a roll request the character lowers the weapon and starts folding into the landing. The ground check still decides whether a roll is safe.

[Sprint vault](http://127.0.0.1:5190/walking/?start=vault&gear=1) · [Low hurdle](http://127.0.0.1:5190/walking/?start=hurdle) · [Watch both approaches](../artifacts/parkour/sprint-hurdles.mp4)

Hold **Shift + W** and tap **Space** near the orange rail or at the stripe before the blue hurdle. On a controller, sprint with **L3** and tap **A / ×**.

Enable **Controls → Auto hurdle** or open the [automatic drill](http://127.0.0.1:5190/walking/?start=hurdle&autoHurdle=1) to clear either obstacle by sprinting straight toward its centre. The runner plants a hand on the orange rail or lengthens a stride over the blue hurdle. Both carry the entry speed into the next stride. A jump or slide tap during the last 0.15 seconds queues the next move. Jogging, aiming, a sharp approach, a nearby post or an obstructed landing prevents automatic traversal.

Ordinary ramps still use the standard slide. The extended slide needs a marked descent.

With the dev server running, use these checks for the current routes.

```sh
node --test tests/momentum.test.js tests/rooftop-moves.test.js tests/walking.test.js
node tools/combat-review.mjs mantle momentum moves landing recovery
node tools/parkour-drills.mjs hang ledges vertical
npm run test:browser
```

Check the first unsupported frame, hand contact, support on top and the first running step. For a sprint, require a single Jump press, no hanging frame, a full-speed exit and more than 1.1 m of travel over the next 12 frames at 60 Hz. Repeat with movement released, a ceiling over the landing and an unreachable lip.

## Reference footage by route

Watched on December 31, 2026 for the pass that compared every review route with a person or a big-budget game. Only the movement was studied. No footage, motion data or artwork from these videos is in the project. Each link opens near the moment that was compared.

| Review route | Footage | What it changed here |
| --- | --- | --- |
| walk | [walk cycle, person](https://www.youtube.com/watch?v=vq9A5FD8G5w) | Already close. |
| jog | [side view, person](https://www.youtube.com/watch?v=w_g1i6tzNGk) | The elbow swings out as it goes back. |
| sprint | [slow-motion run, person](https://www.youtube.com/watch?v=Jd8Jijb7jZY) · [running at the camera, person](https://www.youtube.com/watch?v=_HKrUhkpW6M&t=15s) · [Epic sample](https://www.youtube.com/watch?v=JQII1ELqIss&t=82s) | The start falls further forward. The elbows stay a third of a shoulder width out from the shoulders, and half of one as the hand comes up to the chin. |
| stops | [deceleration, person](https://www.youtube.com/watch?v=fIDxkqWeTpA) · [deceleration drill, person](https://www.youtube.com/watch?v=k0E0QhndJy8&t=196s) | Deeper seat, arms out ahead for balance. Out of a sprint the trunk folds forward over the hips instead of leaning back. |
| cut | [180 degree turn, person](https://www.youtube.com/watch?v=TMgzbgnTv-c) | The braking shoe lands further out and the hips sink behind it. |
| turns | [turning on the spot, person](https://www.youtube.com/watch?v=q3rl3P_qGUw&t=113s) | Head and chest lead, arms trail. |
| backpedal | [walking backwards, person](https://www.youtube.com/watch?v=MP_71FNV0v8) | Already close. |
| crouch | [Epic crouch locomotion](https://www.youtube.com/watch?v=iAGXYmtcdVU&t=5s) | Arms hang lower and swing. |
| slide | [Fortnite](https://www.youtube.com/watch?v=O34cMf1Gm2w&t=18s) | The free arm reaches forward on the way in, not straight up. |
| downhill | [Uncharted 4](https://www.youtube.com/watch?v=O1FUoKC7gRk&t=64s) | The free arm flies up over the dragging hand. |
| stairs | [running up, person](https://www.youtube.com/watch?v=Gmu0v0RUphY&t=2s) · [gait lab](https://www.youtube.com/watch?v=Ieqk9q6Pq-E&t=15s) · [walking down, person](https://www.youtube.com/watch?v=YpLHb3LIGmA&t=84s) | Already close. |
| jump | [standing jump, person](https://www.youtube.com/watch?v=BBQBu-hQ5ec&t=100s) | Arms wind back, legs straighten, both hands go overhead. |
| jump-run, tilt, rebound | [Epic sample](https://www.youtube.com/watch?v=JQII1ELqIss&t=128s) · [person](https://www.youtube.com/watch?v=xmOoOVM0doo&t=5s) | The leading hand goes up, the trailing arm opens for the landing. |
| precision | [person](https://www.youtube.com/watch?v=X4on3IJaD7U&t=14s) · [person](https://www.youtube.com/watch?v=98Do-hTsCrI&t=34s) | Feet reach the block first. |
| roll | [person](https://www.youtube.com/watch?v=uELwLS8h5XM&t=307s) | Comes out low with both hands ahead. The loaded shoe stays put and the other steps through. |
| drop, deep-landing | [person](https://www.youtube.com/watch?v=Gl0EnAaPxxY&t=18s) | Longer legs in the fall and at contact. |
| beam-jump, balance | [person](https://www.youtube.com/watch?v=Cn7ZkNpED1I&t=63s) · [person](https://www.youtube.com/watch?v=muPuB17Ekeg&t=4s) | Arms are out before the shoe arrives. |
| trampoline | [person](https://www.youtube.com/watch?v=8WlJQ2FisI0&t=19s) | Legs hang long on the way up. |
| vault, vault-run, vault-angle | [speed vault, person](https://www.youtube.com/watch?v=hqkfyrp5KZU&t=3s) · [Epic sample](https://www.youtube.com/watch?v=i5bBA1AYxM4&t=19s) | The lead leg kicks first, the other opens out behind. |
| vault-safety | [person](https://www.youtube.com/watch?v=OZFnbIOmmIY&t=110s) | Squats over the rail with the head above the hips. |
| vault-kong | [person](https://www.youtube.com/watch?v=24wYKf8aJxw&t=511s) | Legs stay long until the hands are down. |
| vault-window | [Fortnite, over an open rail](https://www.youtube.com/watch?v=EzEgSxgnCz4&t=7s) | Legs already close. The clip has no window frame, so the tuck through it is unchecked. |
| hurdle | [person](https://www.youtube.com/watch?v=e_5_rbqX9cQ&t=50s) | Already close. |
| step | [person](https://www.youtube.com/watch?v=wb9_EUWOZXk&t=3s) | The opposite arm drives up with each knee. |
| platform, climb-over, gap-catch, momentum | [Epic sample](https://www.youtube.com/watch?v=i5bBA1AYxM4&t=35s) | Both hands press and the trunk rounds over them. |
| wall-pull | [person](https://www.youtube.com/watch?v=iZo1t0c__eU&t=198s) | No stall on top. |
| climb, climb-top, ledges, high-wall | [Uncharted 4](https://www.youtube.com/watch?v=DxACrq3n3tE&t=24s) | The trunk leans into sideways reaches and the hips hang low between them. |
| hang, ledge-lower | [person](https://www.youtube.com/watch?v=lqBIQiAWFxo&t=58s) · [Uncharted 4](https://www.youtube.com/watch?v=DxACrq3n3tE&t=45s) · [shimmy, person](https://www.youtube.com/watch?v=bUTD1olJR_c&t=18s) | Legs fold up under the hips and the shoes step along. |
| ladder | [Tomb Raider](https://www.youtube.com/watch?v=RxTjw2yFp1k&t=17s) · [person](https://www.youtube.com/watch?v=L1mdc291xjE&t=7s) | Already close. |
| swing, rope | [bar, person](https://www.youtube.com/watch?v=zs_Pk0-hneI&t=11s) · [rope, person](https://www.youtube.com/watch?v=58Hi02ERaok&t=8s) · [Uncharted 4](https://www.youtube.com/watch?v=rMQKDp4Inw8&t=8s) | Legs trail on the way back, arms are nearly straight at the bottom. |
| wallrun, wall-jumps | [Star Wars Jedi](https://www.youtube.com/watch?v=aNf9gLwQT-w&t=8s) · [person](https://www.youtube.com/watch?v=Ce60DLVQNAQ&t=2s) | More bank, and the tucked leg opens in flight. |
| zip | [Tomb Raider](https://www.youtube.com/watch?v=5Zk0Om0yMUI&t=39s) | Legs fold smaller and swing. |
| wheel | [Australian Ninja Warrior, person](https://www.youtube.com/watch?v=F4DTJyqpVUg&t=128s) | Already close. |
| hoist | [person](https://www.youtube.com/watch?v=fllp6EBAk9g&t=8s) | Long pulls off a straight arm, legs tucking in time with them. |
| squeeze | [Star Wars Jedi: Survivor](https://www.youtube.com/watch?v=PPc_0MVoVEE&t=100s) | The trailing hand folds across the chest. |
| crawl | [person](https://www.youtube.com/watch?v=kGIQ4szkb4c&t=85s) · [getting down, person](https://www.youtube.com/watch?v=7J3Ldwr_Kgw&t=123s) | Flat back, straighter arms. The trailing knee goes down first while the front shoe holds. |
| duck | [Fortnite crouch, right half](https://www.youtube.com/watch?v=kRkRYtbUaUI&t=17s) | Hips lower on bent knees, chest higher. |
| cover | [Uncharted 4](https://www.youtube.com/watch?v=RPQFdM_C0fM&t=3s) · [The Division](https://www.youtube.com/watch?v=TThb0Z5W-Vg&t=7s) | Feet no longer cross. Turning about, he brings each foot in under his hips, comes round on them and steps out again. |
| rifle, ready, shotgun | [GTA V](https://www.youtube.com/watch?v=DhgtjNd-Q50&t=244s) · [The Division 2](https://www.youtube.com/watch?v=5s8T7uzIzUE&t=47s) | The muzzle stays low at a jog, and the stance is taller. |
| shotgun (reload) | [Fortnite, slow motion](https://www.youtube.com/watch?v=8J5qtkIBdXY&t=126s) | The barrel stays lower and shells come from the front of the belt. |
| jump-armed | [Fortnite](https://www.youtube.com/watch?v=PBrum-6o_NE&t=481s) | The muzzle comes up to level in a standing jump, and rises from the low jog carry in a running one. |
| pistol | [GTA V](https://www.youtube.com/watch?v=DhgtjNd-Q50&t=318s) · [Modern Warfare](https://www.youtube.com/watch?v=ficHo_F1-q8&t=41s) | Reloads in front of the chest. The free hand fetches the magazine from the hip. |
| sling | [person](https://www.youtube.com/watch?v=KfJ4AVErt4s&t=76s) | The shoulder rolls the gun on to the back. |
| rocket | [person](https://www.youtube.com/watch?v=WVeBiJnKs0o&t=8s) · [GTA V](https://www.youtube.com/watch?v=DhgtjNd-Q50&t=368s) | Taller stance. |
| rival-fall | [Red Dead Redemption 2](https://www.youtube.com/watch?v=MkeHtbQ4FI8&t=472s) | One knee stays bent on the ground. |
| doors | [person](https://www.youtube.com/watch?v=iNiR7GQvClU&t=3s) | Already close. |
| cars | [GTA V, getting in](https://www.youtube.com/watch?v=ALWdvAjKkLI&t=20s) · [GTA V, getting out](https://www.youtube.com/watch?v=ALWdvAjKkLI&t=187s) | Straightens as they leave the seat. The hand goes round the rear edge of the door, not through its window. |
| airplane | [Cessna 150, person](https://www.youtube.com/watch?v=MkBDdTbOnmk&t=1s) | The door hand clears the face and goes round the free edge of the door. |
| bailout | [GTA V](https://www.youtube.com/watch?v=DhgtjNd-Q50&t=10s) | Already close. |

No good footage turned up for the sidle along a shelf, stumble, sideways jump, small hit flinch or pulling double doors shut. Fortnite opens a door with one shove and shows no closing move. Check these by eye first.
