# Engine Sandbox practice guide

[Play online](https://nitzan.games/engine-sandbox) · [Project overview](README.md)

Practice third-person movement in a Three.js playground. Pick one of 45 characters and a controller to practice traversal, aerial drops, weapon handling and cover. All 45 playable characters share a rig built here. The practice dummy has a separate skeleton. Both use the same procedural motion and movement rules.

[![Banana Joe, Frank, Sundae, Prickles and Kernel in Walking Studio](docs/images/mascot-preview.jpg)](docs/images/mascot-roster.jpg)

[All 20 mascots](docs/images/mascot-roster.jpg) · [Character guide](tools/runner/README.md) · [Controls](#controls) · [Build and test](#verify) · [Credits](THIRD_PARTY.md)

## Run

Use Git, Node.js 22.12 or newer with npm, and a browser with WebGL 2. The game includes the character models and animation clips. You can play without installing the Python asset tools.

```sh
git clone https://github.com/nitzangames/EngineSandbox.git
cd EngineSandbox
npm ci
npm run dev
```

Open the [controller picker](http://127.0.0.1:5190/engine-sandbox/) or go straight to **[Walking Studio](http://127.0.0.1:5190/)**. Keep the terminal running while you play. Press **Ctrl+C** there to stop the server. The play links below open your local copy on port 5190.

## First session

1. Choose **Character** and select **Mascots ↓** to try one of the costumes. Choose **Orbit**, drag to turn the camera and scroll to zoom. Switch characters to compare them from the same angle.
2. Choose **Follow** and hold **W** to approach the beam straight ahead. Tap **C** to duck under it. Tap **C** again once you clear the beam.
3. Open the drill menu at the top left or go straight to the [orange vault rail](http://127.0.0.1:5190/?start=vault&character=banana). Hold **W** and tap **Space** as you reach the rail.

## Controls

| On foot | Keyboard and mouse |
| --- | --- |
| Move | W A S D or arrow keys |
| Change pace | Hold Shift to run or Alt (Option on Mac) to walk |
| Jump, vault or climb | Space |
| Crouch or slide while running | C |
| Turn and zoom | Drag and scroll |
| Free look | L to start, Esc to release |
| Enter or exit a vehicle | E |

On touchscreens, use the virtual stick and the action buttons. See [gamepad controls](#gamepad-controls) for controller bindings.

### Pick a drill

| Practice | Open locally | Guide |
| --- | --- | --- |
| Movement and animation | [Practice floor](http://127.0.0.1:5190/) | [Walking Studio](#walking-studio) |
| Connected Explorer course and two summit routes | [Cliffside Ruins](http://127.0.0.1:5190/?start=ruins) | [Route and checkpoints](#cliffside-ruins) |
| Handholds and footwork | [Climbing Studio](http://127.0.0.1:5190/?start=climbing) | [Climbing controls](#climbing-studio) |
| Squeezing, ledge walking, crawling, ducking and downhill slides | [Passages](http://127.0.0.1:5190/?start=passages) | [Passages controls](#passages) |
| Parkour and replays | [Rooftops](http://127.0.0.1:5190/parkour/) | [Rooftop run](#breakwater-rooftop-run) |
| Driving | [Cars](http://127.0.0.1:5190/?start=cars) | [Car controls](#drive-and-climb-the-cars) |
| Flying | [Airfield](http://127.0.0.1:5190/?start=world&spawn=airfield) | [Flight practice](#flight-practice) |
| Combat | [Weapon range](http://127.0.0.1:5190/?start=equipment) | [Range controls](#weapon-range-in-walking-studio) |
| All activities on one map | [Free roam](http://127.0.0.1:5190/?start=world) | [First route](#free-roam) |

### Characters and camera

Select **Character** beside the drill menu, or tap the portrait on a phone. In Rooftops, open **Controls → Character**. Switching keeps your current position, camera mode, viewing angle and zoom. The URL keeps your choice across drill changes, Free roam and Rooftops. Without a selection you play as Breakwater. All 45 characters use the same movement, clearance and equipment rules. Scroll the picker or use the arrow keys or directional pad to move between rows.

Choose **Mascots ↓** in the character picker to jump to the 20 costumes. Use **Runners ↑** to return to the first row. Try [Banana Joe](http://127.0.0.1:5190/?view=portrait&character=banana), [Frank](http://127.0.0.1:5190/?view=portrait&character=hotdog) or [Bonbon](http://127.0.0.1:5190/?view=portrait&character=bonbon).

Browse the [full roster](tools/runner/README.md) or open a runner in Orbit. Select **Follow** to play. [Breakwater](http://127.0.0.1:5190/?view=portrait) · [Mira](http://127.0.0.1:5190/?view=portrait&character=mira) · [Soren](http://127.0.0.1:5190/?view=portrait&character=soren) · [Hana](http://127.0.0.1:5190/?view=portrait&character=hana) · [Jules](http://127.0.0.1:5190/?view=portrait&character=jules) · [Vega](http://127.0.0.1:5190/?view=portrait&character=vega) · [Ash](http://127.0.0.1:5190/?view=portrait&character=ash)

Press **L** or choose **Free look** in any Walking Studio drill. Move the mouse without holding a button. **Follow** steers your next step. Select **Orbit** before pressing **L** to look around while keeping your movement direction. Press **Esc** or **L** to release the cursor. If the browser blocks capture, **Cursor look** works within the game window.

## Free roam

[Start beside the red hatchback](http://127.0.0.1:5190/?start=world) or [start at the airfield](http://127.0.0.1:5190/?start=world&spawn=airfield). Both starts use the same map. Travel between the market, stair house, northern roofs, runway and helipads without switching drills. The map turns with the camera. **N** marks north, **C** the city, **P** a nearby drivable car, **H** the helicopter and **+** the marked roof.

1. Press **E** to enter the hatchback. Hold **W** to head south past the airfield signs. Brake with **Space** at the gold stripes. Stop and press **E** to get out.
2. Walk up to the airplane cabin and press **E**. Hold **W** to accelerate. Once above 72 km/h, briefly hold **Space** to lift off. Release it for a shallow climb toward town. **A/D** roll, **Space/C** pitch, **Z/X** steer the rudder and **W/S** adjust throttle.
3. Use **E** in flight to jump out. Tap **Space** to open or close the parachute. Use **A/D** to turn and **W/S** to change glide. Open early enough to slow down. The gold circle on the northern roof leads to a series of lower roofs to the east.
4. In the helicopter use **W/S** to fly forward or backward, **A/D** to turn, **Z/X** to bank sideways and **Space/C** to climb or descend. Press **F** for manual flight. Press **E** to bail out in the air or step out after landing.

Weapons start stowed. Use **H** to draw or stow. Traffic, doors, parked vehicles and aircraft wreckage persist as you move around. **Backspace** or **Reset** restarts the entire world. The focused practice drills remain available in the menu.

[Start at the shops](http://127.0.0.1:5190/?start=world&spawn=shops) to try the car-to-roof jump. This start parks the blue GT beside the orange shop. Tap **Space** to climb the car, then hold **W** and tap **Space** again to catch the shop roof. Turn left toward the market and jump again near the edge. Keep steering into the ledge until the hands catch. A short approach on the car is enough.

[Start under the roof opening](http://127.0.0.1:5190/?start=world&spawn=hatch) or walk into the orange **01 Swing** shop beside the market. Inside the gold square, face a rim and tap **Space** or **Jump** once. The runner jumps higher to catch the overhead edge and pulls up automatically. Steer toward another side to choose a different rim. Walk back into the opening to drop inside.

Run `node --test tests/world.test.js` for collision, landing and vehicle checks. With the dev server running, `npm run test:world` drives the route in Chrome and saves screenshots under `artifacts/world/`.

Free roam and the flight drills use a gradual haze from 120 m to 2.6 km. The whole skyline stays visible from the airfield. Cars switch to simpler models beyond 180 m and regain full detail inside 165 m. Pedestrians draw out to 260 m.

Run `node tools/view-distance.mjs` with the server running to measure a helicopter flight from the airfield to the city at 60 m altitude. It saves screenshots and frame statistics in `artifacts/view-distance/`. Pass a different output folder as the first argument to compare builds. Set `DPR=1` for a 1728 × 1000 render target or leave the default at twice that resolution on each axis. Compare runs with the same drawing buffer width.

For a separate visibility check, run `node tools/view-distance.mjs --range`. The helicopter backs away from the city to about 1.54 km and stops for three screenshots. The check fails if any district geometry drops out.

## Play the four courses

Open the [local picker](http://127.0.0.1:5190/engine-sandbox/). Each controller has one continuous route. Follow the gold markings. The guide names your current move and suggests the next input for your device. Use the checkpoint menu to repeat a section. **Moves** opens individual drills with the same character and tracks your checkmarks in this tab. Choose **Moves → Full course** to return to the entrance.

#### [Skyline Run](http://127.0.0.1:5190/walking/?start=canyon&play=1&character=hana)

1. Sprint with **Shift + W**. Tap **Space** at the first stripe for a speed vault. At the second stripe, keep sprinting and press **A + Space** together to vault diagonally left. Release **A** as your hand plants. On a stick, aim up-left and jump, then push forward again. Tap **C** at the third stripe to slide. Centre yourself on the balance beam.
2. Jump at the next stripe to catch the bar. Tap **Space** again on the upswing. Land on the small precision block, jump off it, then link the next jumps by tapping **Space** just before landing.
3. Keep moving into the wall to climb. Sprint off the two drops for the landing and shoulder rolls.
4. Hold **W** around the corner, hold **Space** on gold and release **W** at the ledge. After pulling up, press **F** by the gold edge to lower. Shimmy left with **A**, then hold **A + Space** to leap onto the runway.
5. Release **Space**. Hold **W**, tap **Space** on wall 1, then hold **Space** on wall 2 through the last wall and pull-up. Run through the finish.

#### [Harbour Drop](http://127.0.0.1:5190/walking/?start=drop&character=bram)

1. Tap **Space** to glide or hold it to dive. Steer with **A / D**. Vault the rail and face three armed rivals. Hold right click to aim, move sideways to strafe, left-click to shoot, reload with **R** and crouch with **C**.
2. Sprint and press **C** at the shutter. Jump through the window and climb the first container. Jump the gap, sprint off the second container and hold **Space** during the fall to roll.
3. Turn right after the roll and walk up the stairs from the front. To practise the stair mantle, stay left of the steps until the side arrow, then hold **D + Space**.
4. Hold **W + Space** to climb the ladder. Cross the walkway and climb the high wall the same way. Release **Space** at the top.
5. Follow the rails to the gold stripe. Press **W + Space** to jump onto the marked pad below. Your weapon comes out during the fall. Keep moving through the landing roll and cross the chequered line.

#### [Sunspire Ruins](http://127.0.0.1:5190/walking/?start=ruins&play=1)

Begin with the narrow passage. Follow the gold arrows or use **Start at** to go to a checkpoint. A full downward stick motion drops you from a ledge. Use **Space** to climb up. Try [Waterwheel](http://127.0.0.1:5190/walking/?start=ruins&stage=wheel&play=1) to catch a moving grip.

#### [Market Square](http://127.0.0.1:5190/walking/?start=squad&play=1&character=mira)

Three defenders peek and fire from the red crates. The bars above their heads show remaining health. Fire when they rise, or use **4** for the rocket launcher. Rockets damage rivals within 5 m. A direct hit on a low crate deals reduced splash damage behind it. Tall walls stop the blast.

1. Tap **E** to tuck behind the first crate. Hold right click to peek. Release aim and left-click to blind-fire. Shuffle with **A / D**.
2. Hold **E** to dash to the tall container. Press **V** to switch shoulders. Shuffle to the right end and press **W** to round the corner.
3. Hold **E** again to dash to the last crate. Hold **Space** to climb out, defeat any remaining rivals and cross the finish line. You can clear the rivals earlier and continue through the route.

Press **R** in Adventure and Explorer or **Backspace** in Shooter and Cover to restart from the selected starting point. A missed crossing returns you to the latest safe checkpoint. Use **½ speed** to study an animation.

The [Walking Studio](http://127.0.0.1:5190/) drill menu also includes the standalone practice floor, Free roam, car and flight tests.

## Movement profiles

**Shooter** is the default for the practice floor, city, weapon range and driving. Press **Space** to jump, vault through a window or mantle a reachable ledge. Once you catch the lip, the pull-up finishes even if you release the keys. Keep moving to carry speed onto the deck.

Unmarked solids can be climbed too. Face an exposed edge and tap **Space** from a stop or on approach. The character needs a reachable grip, headroom and space to plant both feet. On stairs, approach the lower half of the flight from either side. If a step is too high, move downhill a few steps and try again.

**Adventure** drills and [Rooftops](http://127.0.0.1:5190/parkour/) add wall runs, wall kicks, hanging, shimmying, ledge transfers and bar swings. Choose an activity under **Adventure** in the drill menu. Equipping or stowing a weapon keeps the current profile. To try Adventure on a Shooter route, add `&profile=adventure` to a drill link. Choosing another drill restores its usual profile.

**Explorer** adds directional climbing and contextual movement to Adventure. Choose **Explorer → Cliffside Ruins** for the connected course, or practice individual moves in **Climbing Studio** and **Passages**. Other Walking Studio scenes can opt in with `&profile=explorer`. Level authors mark the handholds or passage sections that enable the extra moves.

**Cover** adds wall movement, peeking, blind fire and dashes to Shooter. Choose **Cover → Cover sandbox** to practice solo, **Rival duel** for one opponent or **Squad · 1v3** for three.

### Cover sandbox

[Open the solo range](http://127.0.0.1:5190/?start=cover) with all five weapons. Try to light all six targets from cover. You can keep practicing after the last hit.

1. Tap **E** at spawn. Hold **right mouse** to peek over the teal block and left-click to fire. Release aim to duck. Left-click while tucked to blind-fire.
2. Hold **E** with the mint marker on the blue block. Aim to step around its left end. Release aim and press **V** to switch ends and reach the target down the right lane. Switch back to the left and dash to the far teal block.
3. Use **A/D** to shuffle. At a gold turn arrow, press **W** to round the corner. Tap **E** to detach or hold **Space** to climb. Use **Reset** or **Backspace** to return to the start and clear all hits.

On a controller, use **B / Circle** for cover and the triggers to aim and fire. On touch, tap **Take cover**, then hold the same button to dash. With the server running, use `npm run test:cover` to check all three input methods.

### Cliffside Ruins

[Start at the Sun gate](http://127.0.0.1:5190/?start=ruins) and follow the gold arrows. On foot, push the stick or use **WASD** toward the target as it appears on screen. The runner turns toward travel. Rotating the camera while holding a direction steers the run, too. Press **D-pad →** or click **Follow** to recenter the view. To strafe, hold **LT / L2** or **Q**, or toggle **Strafe** on screen.

1. Hold **W** to squeeze through the gate, sidle along the cliff, crawl, duck and slide. Steer with **A / D** and brake with **S** on the slope.
2. Hold **Shift + W** and tap **Space** on the gold stripe to catch the rope swing. Tap **Space** again on the forward upswing when the prompt lights up. Use **W / S** to build momentum if you stop swinging.
3. Keep sprinting and tap **Space** at the next stripe to jump the broken bridge.
4. At the [sea bend](http://127.0.0.1:5190/?start=ruins&stage=bend), follow the stripe with **W → D → W**. You can pause on either turn. Use **S → A → S** to retrace the ledge.
5. At the [twin ledges](http://127.0.0.1:5190/?start=ruins&stage=transfer), stop on the gold edge and press **F** to lower yourself. When the camera turns, hold **D** and tap **Space** to leap right. Release both keys when you catch the lip. Tap **S**, **↓** or **C** to drop onto the [lower terrace](http://127.0.0.1:5190/?start=ruins&stage=basin). Use **W + Space** at its far wall to pull up.
6. At the [suspended crossing](http://127.0.0.1:5190/?start=ruins&stage=ferry), board on green and release **W** on the centre diamond. Walk off as soon as the far lights turn green. A gold plate spans the last half metre while the platform is still moving. If a jump comes up short, release **W** and **Space** as you catch the rim to hang. From the deck, tap **F** near an open edge to lower yourself. Use **A / D** to shimmy, **Space** to haul yourself up or **C** to let go.
7. At the [split viaduct](http://127.0.0.1:5190/?start=ruins&stage=fork), follow the teal arrows left, forward and right for solid footing. For the shortcut, sprint straight ahead with **Shift + W**, tap **Space** on the gold stripe and keep running. Each red slab drops just over a second after you step on it.
8. Line up with the orange holds and press **Space** to grab. Hold **W + Space** to climb. At the third orange hold, continue up for the two gold jumps, or switch to **D + Space** to traverse the teal holds around the corner. Switch back to **W + Space** when your feet find support. Release **W** as you pull up.
9. Walk through the summit arch into [The Hanging Aqueduct](http://127.0.0.1:5190/?start=ruins&stage=aqueduct). Hold **W** and tap **Space** on the gold stripe to jump to the first swing. Release both keys as your hands catch to hang, then tap **Space** to pull up. Jump from the next stripe when the paired arrows turn green. Your jump carries the platform’s speed and direction at takeoff. Jump from the second swing to the landing.
10. At the [counterweight lift](http://127.0.0.1:5190/?start=ruins&stage=lift), jump from the stripe on green. Release **W** and **Space** as you catch the rim to ride the lift up 3.6 metres. Pull up near the top and jump on green to the upper terrace.
11. Line up with the middle of the first red ledge and jump from the stripe to the [breaking ledges](http://127.0.0.1:5190/?start=ruins&stage=fracture). Each red ledge lasts **3.2 seconds** after you grab it. If you catch near the left end, shimmy right with **D** first. Hold **D** and tap **Space** to leap right. Release both keys as you catch, then repeat to reach the gold rim. Press **Space** to pull up.
12. For the [cliff kick](http://127.0.0.1:5190/?start=ruins&stage=kick), hold **W** to run along the right wall. Tap **Space** at the gold chevrons to kick left toward the swinging deck. Catch the rim, pull up and jump through the arch at the end of the aqueduct.
13. Enter [The Bell Tower](http://127.0.0.1:5190/?start=ruins&stage=bell). Hold **Shift + W** to vault both rails automatically. Keep running straight off the red edge.
14. For the [landing roll](http://127.0.0.1:5190/?start=ruins&stage=roll), tap **Space** when the roll cue lights up, in the last 0.38 seconds before landing. A fresh tap lets you roll through the drop at speed. Holding the key from the start of the fall won't work.
15. At the [swing chain](http://127.0.0.1:5190/?start=ruins&stage=bars), sprint and jump at the gold stripe. Keep holding forward and tap **Space** on each of the three forward swings as the bar ends turn green. Pump with **W / S** if you lose momentum.
16. In the [tower shaft](http://127.0.0.1:5190/?start=ruins&stage=shaft), hold **W** straight ahead. Tap **Space** once per gold panel to kick left, right and left again. After **3/3**, keep holding **W** and let the runner step onto the balcony. Wait for the zip-line stripe before jumping again.
17. Sprint and jump at the stripe to grab the [zip line](http://127.0.0.1:5190/?start=ruins&stage=zip). Tap **Space** at the green flags to launch toward the bell or **C** to let go. If an early jump catches the rim, release movement to hang and tap **Space** to pull up.
18. Continue under the bell to [The Tideworks](http://127.0.0.1:5190/?start=ruins&stage=tide). Walk off the gold edge or stop there and press **F** to hang. Tap **S**, **↓** or **C** to catch the lower lip. Release and press again to land on the walkway. On a gamepad, push the left stick fully down for each drop.
19. Sprint with **Shift + W** and tap **Space** on the stripe to catch the [climbing rope](http://127.0.0.1:5190/?start=ruins&stage=hoist). Hold **W** to climb or **S** to slide. Release the direction to brake. Tap **Space** at the green knot to jump to the fork.
20. At the [overhead crossing](http://127.0.0.1:5190/?start=ruins&stage=beam), follow teal straight ahead. Sprint and jump from the stripe, then use **W / S** to move hand over hand. Jump at the green end rung. For the faster gold shortcut, move right before takeoff, sprint and jump at each stripe across both pistons. Move left on the far bank.
21. Sprint straight through the [tilting platforms](http://127.0.0.1:5190/?start=ruins&stage=tilt). Tap **Space** on each stripe. The far end tips down as you cross the pivot, so waiting on the tip changes your takeoff.
22. At the [waterwheel](http://127.0.0.1:5190/?start=ruins&stage=wheel), push toward the wheel. If it's on the left of the screen, hold **left**. The runner stops at the edge. Keep holding toward the wheel and jump when the incoming bar turns green (**A** on Xbox, **×** on PlayStation, **Space** on keyboard). In the default Follow view, the camera swings to the side after the catch. Jump again when the bar turns green over the top to land on the balcony. For a faster crossing, start sprinting on green and jump at the stripe.

To ride back, head toward the wheel from the balcony. Hold toward the wheel at the edge and jump on green. Ride **under** the axle, then jump again when the bar turns green beside the dock. Your time trial ends on the first balcony landing.

On touch, steer with the stick. Tap **Lower** on a gold edge, push right and tap **Jump** to cross, then tap **Crouch** to drop. In the aqueduct, release the stick and **Jump** when you catch a platform. Tap **Climb** to pull up or push right and tap **Jump** to leap between the red ledges. At the Bell Tower, tap **Run** once, push up and tap **Jump** for each cue. In the Tideworks, pull the stick fully down or tap **Crouch** once for each drop. Push the stick up or down on the rope and the overhead beam, and center it to stop.

Falls return you to the last checkpoint. **R** restarts from the selected start. Use **Start at** to practice the [galleries](http://127.0.0.1:5190/?start=ruins&stage=tunnel), [rope swing](http://127.0.0.1:5190/?start=ruins&stage=rope), [broken bridge](http://127.0.0.1:5190/?start=ruins&stage=gap) or [summit climb](http://127.0.0.1:5190/?start=ruins&stage=tower).

For a [full-course time trial](http://127.0.0.1:5190/?start=ruins&trial=1), press **T** or select **Time trial** at the Sun gate. You can also race from any practice start to the Tideworks balcony, including a [Tideworks-only trial](http://127.0.0.1:5190/?start=ruins&stage=tide&trial=1). The [original finish at the bell](http://127.0.0.1:5190/?start=ruins&trial=1&finish=bell) keeps its own times and ghosts. Add `&finish=bell` to an earlier practice trial to race its old ghost. The first movement or action starts the clock. Trials run at full speed and a fall restarts the attempt from the selected start. Your browser keeps a separate best time for each start. Runs up to 10 minutes also save a ghost to race on the next attempt.

### Climbing Studio

[Play the standard wall](http://127.0.0.1:5190/?start=climbing) · [Try Max gap](http://127.0.0.1:5190/?start=climbing&wall=max) · [Compare two rigs on Long reach](http://127.0.0.1:5190/walking/?start=climbing&wall=reach&compare=1)

1. Walk to the orange holds and tap **Space** to grab. Steer with **W A S D** to test a reach. The character reaches with one hand and the next available grip lights up. Change direction before committing to try a different grip.
2. Tap **Space** while steering to move once, or hold it to keep climbing. Use **W** to climb and **S** to descend. At the third orange hold, choose a route.
   - **Gold** — Keep holding **W + Space** to jump the gap, catch with one hand and pull up.
   - **Teal** — Hold **D + Space** to traverse right. Keep going around the corner until the feet find support. Switch to **W + Space** to finish. **A** takes you back around the corner.
3. Release **W** as you pull onto the roof. Press **C** to drop during a climb or **R** to retry the drill.

On a controller, steer with the left stick and climb with **A / ×**. On touchscreens, use the stick and **Climb**, then tap the summit message to retry. Try **½ speed**, **Compare NPC** or a right-drag to inspect the hands and feet.

Use **Wall** to switch between **Compact**, **Standard**, **Long reach** and **Max gap**. On Max gap, grab the first hold and hold **W** alone to see the arm fully extend while the toes brace against the wall. Add **Space** to jump the full 1.08 m between grips on the gold route. The teal route tests the 0.84 m sideways limit and a free hang around the corner. Both routes finish on the 9.91 m roof. All layouts use handholds only.

### Passages

[Start the course](http://127.0.0.1:5190/?start=passages) and hold **W** or push the stick forward. The runner turns sideways through the gap, walks the ledge with their back against the wall, crawls through the tunnel, ducks under a low roof and slides down the ramp.

- In the first four sections, release movement to stop or press **S** to back out. The posture changes automatically at each opening.
- On the ramp, steer with **A/D** and hold **S** to brake. On a stick, steer sideways and pull back to brake.
- Choose **Start at** to practice a section. **R** returns you to the selected start. Right-drag to orbit. The near wall fades so you can see the contacts.

[Cliff ledge](http://127.0.0.1:5190/?start=passages&stage=ledge) · [Crawl](http://127.0.0.1:5190/?start=passages&stage=crawl) · [Duck](http://127.0.0.1:5190/?start=passages&stage=duck) · [Downhill](http://127.0.0.1:5190/?start=passages&stage=slide)

## City block

[Play City block](http://127.0.0.1:5190/?start=block) from the crossing opposite the teal market. The stair building is on the left. The red hatchback and two smaller shops are on the right. Click once in the scene to start free look. Subsequent left clicks fire. Enter the market or fire a shot to activate the squad. You can keep exploring after defeating them. **Backspace** resets the entire block.

| Practice drill | Route to try |
| --- | --- |
| [Market · 1v3](http://127.0.0.1:5190/?start=market) | Move or aim to begin. Walk to the sliders and press **E**. Press **E** near a counter to take cover, hold **right mouse** to peek and use **left click** to fire. Defeat all three rivals or cross the front entrance, stockroom and rear exit in order. A rival may open the next door for you. |
| [Stairs & windows](http://127.0.0.1:5190/?start=heights) | Halfway up either flight, face a gold side edge and hold **W** as you press **Space** to pull up onto the gallery or roof. Follow the first gallery toward the street to reach the balconies. |
| [Side of the stairs](http://127.0.0.1:5190/?start=heights&climb=stairs) or [Blue blocks](http://127.0.0.1:5190/?start=heights&climb=blocks) | Hold **W** and tap **Space** at the edge. Release **W** during the climb to stand on top. **Backspace** resets the approach. |
| [Trampolines](http://127.0.0.1:5190/?start=trampolines) | In Shooter, hold **W** to run onto the cyan pad (10.8 m) or [start at the gold pad](http://127.0.0.1:5190/?start=trampolines&pad=2) (9 m). Both launch you on contact. Steer with **WASD** and keep moving to land on the roof. **Backspace** resets the drill. |
| [Window run](http://127.0.0.1:5190/?start=heights&window=1) | Hold **Shift + W** and tap **Space** one stride before each gold sill. Keep running straight to vault out the back, or turn through a side window. To vault automatically while sprinting, enable **Auto hurdle** in Controls or [start with it on](http://127.0.0.1:5190/?start=heights&window=1&autoHurdle=1). |
| [Single-file windows](http://127.0.0.1:5190/?start=heights&window=narrow&autoHurdle=1) | Hold **Shift + W** to vault through the two 1.24 m openings on the left. The right lane pairs a 2.1 m front window with a 3 m rear window. Both side walls have a wide opening near the street and a narrow one farther back. |
| [Right side window](http://127.0.0.1:5190/?start=heights&window=side) · [Left side window](http://127.0.0.1:5190/?start=heights&window=side-left) | Face a gold sill and tap **Space** from a stop. You can let go of **W** first. The character steps toward the center of a narrow opening and lands on the other side. Turn around and try it from inside. |
| [Roof jump](http://127.0.0.1:5190/?start=heights&roof=1) | Hold **W** into the gold-topped parapet and press **Space** to clear it. You can jump from a stop or on approach. Press **Space** without moving for a vertical jump. **Backspace** returns you to the roof. |
| [Balcony jump](http://127.0.0.1:5190/?start=heights&balcony=1) or [close to the wall](http://127.0.0.1:5190/?start=heights&balcony=wall) | Press **W + Space** to cross the gap between the gold edges. Both takeoffs give you an ordinary jump. **Backspace** resets the drill. |
| [Crowd LOD](http://127.0.0.1:5190/crowd/) | Compare 40 or 100 animated characters at fixed, automatic and low detail. See [the integration guide](docs/CROWD_LOD.md) to use the models in another game. |
| [Pedestrians](http://127.0.0.1:5190/?start=crowd) | Follow the green shopper through the orange doors. Fire into the air to see nearby people run and then resume their routes. |
| [City traffic](http://127.0.0.1:5190/?start=traffic) | Press **E** to enter the red hatchback. Drive with **W/S**, steer with **A/D**, hold **Space** to brake and press **E** to exit. Follow the arrows. Colored lines show which approach has the green light. Stand on a crossing to check that traffic yields. |

For an [Adventure balcony transfer](http://127.0.0.1:5190/?start=heights&balcony=1&profile=adventure), stop one step from the open gold edge of a balcony and tap **F** to lower yourself. Once the camera turns to face your hands, press **S + Space** together to jump backward. Release **S** when you catch the other side and press **Space** again to climb.

The block uses eight pedestrians and eight traffic cars. Pedestrians steer around one another, react to approaching vehicles and open doors along their routes. They are noncombatants without a damage model. The red hatchback is the player vehicle. Traffic follows two one-way circuits through four intersections and waits behind stopped cars. A blocked lane can queue until you move the obstruction or reset. NPC routing covers street level and shop interiors. The upper floors are a player traversal course.

Run `node --test tests/city.test.js` for fixed-step checks. With the server running, `npm run test:city` exercises the five entries in Chrome. Inspect the captures in `artifacts/city/`. To repeat a subset, use `node tools/city.mjs market escape` or `node tools/city.mjs windows heights transfers grips`.

## Doors and buildings

[Open the door drill](http://127.0.0.1:5190/?start=doors) facing the orange double doors. The [purple single door](http://127.0.0.1:5190/?start=doors&door=single) is to the left and the [teal sliding doors](http://127.0.0.1:5190/?start=doors&door=slide) are to the right. Each building has a second exit.

Press **E** (Xbox **X** or PlayStation **□**) near an entrance, or tap the on-screen button. Keep holding forward as you walk, jog or sprint. The runner steps clear if needed, reaches for the door and resumes your pace. Hinged doors swing away from you on either side. Press again to close or reverse a moving door, even when standing in the opening.

**Backspace** or **Reset** closes all six entrances and returns you to the starting mark. [Start with weapons](http://127.0.0.1:5190/?start=doors&gear=1) to check how the moving panels block shots.

Run `node --test tests/doors.test.js` for movement, clearance, hand contact, rays, reversal and reset. With the local server running, `node tools/doors.mjs` tests all three buildings in Chrome and saves screenshots in `artifacts/doors/`.

## Flight practice

[Aerobatics](http://127.0.0.1:5190/?start=aerobatics) puts you in the Gull 172 at 150 m with full power and level wings. Press **R** to try again from that position. The small blue and brown instrument shows the horizon as seen from the cockpit, even when the chase camera is looking straight up.

In free fall, the runner spreads their arms, banks gently and flexes each leg to stay level. Between 36 and 21 metres above the ground they bring their legs underneath them. These movements change the pose only. Open the parachute well before then for a safe landing.

Press **E** or select **Jump out** in flight to leave either aircraft. The pilot keeps the aircraft's momentum, and the camera follows the pilot into free fall. The empty airplane noses down. An abandoned helicopter loses rotor speed, banks and falls. Both break into solid pieces on impact.

Tap **Space** to open the parachute. Tap again to close it, then again to reopen. On a gamepad use **A / ×**, or tap the on-screen parachute button. **A / D** steer and **W / S** speed up or brake under the canopy. The left stick does both on touch and gamepad. Watch the height and descent rate. The canopy needs time to slow you down, so leaving it closed or opening too late is fatal. After a safe landing you can walk or board the helicopter. **R** or **Reset** restarts the drill.

- **Loop** — Hold **Space** through the climb, inverted pass and dive. Release as the nose comes back to the horizon, about 4½ seconds from the airborne start.
- **Barrel roll** — Pull up with **Space** for about a third of a second, then hold **A** or **D** as well. Release both just before the wings come level. Try the opposite direction after a reset.
- **Aileron roll** — Hold **A** or **D** alone. The airplane loses height while inverted. Level the wings and pull out of the descent.

**Space / C** or **↓ / ↑** control pitch. **A / D** roll left and right. Apply opposite roll to level the wings after a turn. **Z / X** control the rudder. **W / S** increase and decrease power. The throttle stays where you leave it. The trainer uses simplified lift, drag, thrust and gravity tuned for the practice field. Pulling too hard at low speed can stall the wing. Ease off pitch and add power to recover.

[Airplane](http://127.0.0.1:5190/?start=airplane) and [Helicopter](http://127.0.0.1:5190/?start=helicopter) start beside different cockpits on the same airfield. Approach either side and press **E** or click **Fly**. The pilot walks to the door, climbs onto the airplane's step or the helicopter's skid, then ducks into the seat. Flight controls engage once the pilot is seated.

Fly through the three gold rings in order, then land and stop. Press **E** to climb back down. If the doorway is blocked, the pilot tries the opposite side. Walk around the noses to switch aircraft, or choose the other drill to start beside it.

With the dev server running and FFmpeg installed, run `node tools/aircraft-entry.mjs` to save both animations to `artifacts/flight/boarding.mp4`.

| Aircraft | Takeoff and flight | Landing |
| --- | --- | --- |
| Gull 172 airplane | Hold **W** down runway 36. You can lift off from 72 km/h. For the rings, pull up with **Space** at about 80 km/h for a third of a second, then release both keys. | After the third ring hold **S** to cut power, glide and brake on the strip. Keep the wings level. A steep descent or wing strike ends the attempt. |
| Luma 6 helicopter | Hold **Space** while the rotor spins up. At about 9 m release it to hover. **W/S** fly forward and back. **A/D** turn in place or while moving. **Z/X** let you bank left or right while keeping the nose pointed at the same target. | With hover assist on, release **W** as the far pad approaches. Leave room to slow down. Hover above the **H** and hold **C** to descend. |

**Manual helicopter flight** starts when you press **F** or click **Hover assist**. **W/S** pitch the nose, **Z/X** roll the aircraft, **A/D** turn it and **Space/C** raise or lower lift. Release the keys to hold your tilt. The helicopter keeps accelerating in the direction the rotor tilts, and a steep bank costs altitude. Use opposite inputs to level out, or press **F** again to brake and recover a hover. Leave room for recovery. There's no fixed altitude limit.

Drag to look around. **Backspace** or **Reset** restarts the drill. On a gamepad use **X / □** to board, exit or jump out, the left stick for **WASD**, right and left triggers for **Space / C**, and D-pad left and right for rudder or helicopter bank. Click the right stick to toggle hover assist. Touch uses the movement stick with **Pitch up / Pitch down** on the airplane and **Climb / Descend** plus **Bank left / Bank right** on the helicopter.

Both aircraft use a flat landing surface. Rings are guidance markers. Buildings and parked aircraft are solid. Add `&gear=1` to try shooting at the parked aircraft on foot. With the dev server running, `node tools/helicopter.mjs` checks manual flight, bailouts and parachute landings in free roam and the narrow touch layout.

## Motor Park

Open [Motor Park](http://127.0.0.1:5190/?start=motor-park&fps=1) in Walking Studio. The runner starts with all five weapons. **Backspace** or **Reset** restores the cars, obstacles, crossing SUV, player health and loadout.

- **Shoot the car.** Hold the right mouse button to aim and click the left to fire. Try the rear window, then shoot through the opening. Metal keeps bullet marks. Hits to the engine bay do extra damage. Smoke starts above 45% damage. Sustained fire can ignite the car.
- **Try a flat.** Move left for a side view of the red car and shoot a tire. Drive it to feel the pull, reduced grip and longer braking distance. Each tire can fail independently. Exposed rims leave sparks and narrow scratches.
- **Drive the smash lane.** Press **E** and accelerate straight with **W**. Slow contact stops at an intact barrier. At speed, the first barrier, fence, lamp and final pair of barriers break away. Loose pieces are visual and the lane is clear for a return pass.
- **Drift.** Keep accelerating, steer with **A/D** and hold **Shift** (Xbox **B** or PlayStation **○**) at the painted circle. Release it to recover grip. **Space** (Xbox **A** or PlayStation **×**) remains the service brake.
- **Test a pedestrian hit.** On foot, press **T** or **Send SUV** at the starting stripe. Dodge or take the hit. Closing speed determines damage and knockdown. Survivors get back up. A knockout requires a reset.
- **Save an overturned car.** In [Car rollover](http://127.0.0.1:5190/?start=rollover&gear=1), drive straight over the ramp. Press **E** to escape, step back toward the stopped car and hold **E** (Xbox **X** or PlayStation **□**) for 1.25 seconds. Releasing early cancels. Damage continues during the hold and stays on the car when upright. Once the fire starts, run clear.

Run `node tools/studio-motor-park.mjs` against the local server for keyboard, mouse and simulated gamepad routes. Add `--video` to record a silent demo to `artifacts/studio-cars/motor-park.mp4` with FFmpeg.

## Drive and climb the cars

Open [Cars in Walking Studio](http://127.0.0.1:5190/?start=cars) or [start with weapons](http://127.0.0.1:5190/?start=cars&gear=1). You can also select **Cars** in the drill menu. Press **E** at the start to drive the red Vela Sprint, or hold **Shift + W** and jump halfway to the door to run over the roof. The other bays hold a Brava Trail and an Azzurra GT. The oval has 10 m markings and open space beyond the bends. **Reset** or **Backspace** restores all three cars and the runner. **R** resets without gear and reloads on foot with gear.

Press **E** (Xbox **X** or PlayStation **□**) once near a car. The runner walks to a clear front door, opens it, ducks in and closes it. From the passenger seat, the runner moves across to the wheel before you can accelerate with **W**.

Press the same button again when **Roll out** appears above 2 m/s (about 7 km/h). The runner rolls out of the driver's door in the direction of travel, even in reverse. Hold **Shift + W** to sprint out of the roll. The empty car coasts and can still crash. If the car is spinning or the path is blocked, wait for a clear stretch and try again. For a normal exit, brake with **Space** until the button reads **Exit**. At low speed the runner can use the passenger door if the driver's side is blocked. Select **½ speed** to inspect the animation.

In [Car collisions](http://127.0.0.1:5190/?start=collisions), press **E** and hold **W** to drive the Vela into the Brava. The Brava hits the rear corner of the GT. Try steering slightly before contact. The studio layouts simulate momentum transfer, skidding and rotation.

Open [Car jumps](http://127.0.0.1:5190/?start=ramps) for a straight approach to each ramp. Press **E**, then hold **W** to launch the Vela off the yellow 3.6 m ramp. The Brava starts on the left facing the teal 1.9 m ramp. The GT starts on the right facing the orange 5.2 m ramp. All three ramps are also inside the oval in **Cars** and **Car collisions**. Try **Side** for a profile of the jump. The landing marks measure metres from the lip, and the driving display shows distance and airtime. Steering and braking resume on touchdown. Return to flat ground to exit, or use **Backspace** to line up another jump.

[Show live FPS in Car jumps](http://127.0.0.1:5190/?start=ramps&fps=1) or add `&fps=1` to the Cars or Car collisions URL. The counter measures browser animation frames. On high-density displays the car drills reduce the 3D drawing resolution during sustained drops below 56 FPS. Each step back up needs about ten seconds of stable rendering at 59 FPS or higher. The controls and physics keep their normal resolution and timing.

To try a two-wheel launch, steer with **A** or **D** until the white edge stripe runs down the middle of the car, then straighten out. The unsupported side drops and the car keeps rotating in the air. A shallow tilt can recover on the tyres. Enough rotation can put the car on its roof. In **Side** view, accelerate with **W** and brake with **Space** on the flat to see the nose rise and dip. Each car has its own centre-of-gravity height and front axle weight fraction.

Open [Car rollover](http://127.0.0.1:5190/?start=rollover) for a car already lined up with the edge. Press **E** and hold **W** straight through the jump. Once the car lands on its roof, release **W**, press **E** (Xbox **X** or PlayStation **□**) to escape, then hold **Shift + S** to sprint away with the car in view. You can escape while the car is still sliding.

An upside-down car takes 12.5 percentage points of damage per second. Smoke thickens as damage builds, even after you get out. The car catches fire at 100% damage, which takes eight seconds for an undamaged car or four seconds for a car at 50%. The car explodes six seconds after ignition. Blast damage falls with distance and reaches zero at 11 m. The blast can push nearby cars and set them on fire if it brings their damage to 100%. Those cars explode 2.5 seconds later.

Hard hits dent and scuff both cars at the point of contact. Damage accumulates and appears as a percentage beside the speed or the nearby car's name. Dented cars stay drivable. Burning cars and wrecks are disabled. Select **Orbit**, drag and scroll to inspect the panels. **Backspace** restores your health and resets all three cars.

Run `node tools/studio-cars.mjs` with the dev server running to check entry, parked exits, forward and reverse rolls, mouse orbit, climbing after parking, controller braking, a three-car collision, reset and switching back to stairs. Screenshots go to `artifacts/studio-cars/`.

Run `node tools/studio-jumps.mjs` to walk to all three cars, drive the jumps, verify the landings and check reset. Run `node tools/studio-edge.mjs` for matching left and right edge launches and a braking test. Add `--video` with ffmpeg installed to save `artifacts/studio-cars/edge-jumps.mp4`.

Run `node tools/studio-edge.mjs --rollover` to test the flip, rising damage, escape before ignition, chain reaction and reset. Add `--video` to save `artifacts/studio-cars/rollover.mp4`.

## Armed movement and aiming in Walking Studio

[Try the footwork drill](http://127.0.0.1:5190/?start=footwork&gear=1) · [Compare the old and new turns](http://127.0.0.1:5190/tools/combat-study.html)

Select **2** for the rifle. Press **L** or click **Free look** to capture the pointer. Press **Escape** or **L** to release it. With the rifle drawn, **A / D** sidestep and **S** backs up while you face the crosshair. Hold **left mouse** to fire. Hold and release **right mouse** during the burst to bring the camera in and out. In Follow view the wheel changes weapons and **Alt + wheel** zooms.

Hold **D**, then switch to **A**. Repeat while aiming, then while sprinting. The aiming runner loads the outside leg and pushes off while keeping the rifle forward. The sprinter turns toward travel. To shoot from a slide, build speed with **Shift + W**, tap **C** or **Left Ctrl** and fire. Jumping out of the slide requires overhead clearance.

The replay shows two recordings of this sandbox at 60 fps. Choose **Show reversal** to pause at the first frame of leftward travel. Run `node tools/combat-review.mjs` to check controls and turn timing in Chrome. With the original recordings in `artifacts/parkour/combat/before`, run `VIDEO=1 node tools/combat-review.mjs turn` to refresh the updated side.

The Fortnite references were the [Builder Pro layout at 0:21](https://www.youtube.com/watch?v=So941N-oGCo&t=21s), [standing and crouched movement at 0:25](https://www.youtube.com/watch?v=kRkRYtbUaUI&t=25s), [a Zero Build firefight at 8:35](https://www.youtube.com/watch?v=J9Ku3m89hJ4&t=515s) and [Epic’s description of sliding](https://www.fortnite.com/news/fortnite-creative-v19-00-update-new-battle-royale-weapons-and-new-features-including-sliding). The studio retains its own cover, parkour and inspection controls.

## Jumping, climbing and rolling

Try [Ladder](http://127.0.0.1:5190/?start=ladder) or [High wall](http://127.0.0.1:5190/?start=high-wall) to practise ThePit’s climbing moves. Walk up with **W**, hold **Space** and release **W** once you grip the surface. Hold **Shift** to speed up. Press **C**, pull back or release both movement and Jump to drop. On touch, move up to the face, hold **Climb** and release the stick.

On a gamepad, push forward, hold **A / ×** and release the stick once attached. At the top, move right from the ladder or left from the wall to cross the walkway. Press **R** to retry, or **Backspace** with gear enabled. [Compare both rigs](http://127.0.0.1:5190/?start=ladder&compare=1) in Orbit view to see successive grips, foot placements and the short step onto the ladder cap.

In [High wall comparison](http://127.0.0.1:5190/?start=high-wall&compare=1), switch to **Orbit** and drag to a three-quarter view. Watch each finger grip and the opposite shoe stay on a panel seam as the body rises. Both hands move onto the rim before the runner brings the lead knee over.

In [Bridge climb](http://127.0.0.1:5190/?start=bridge), walk under the bridge with **W**. Hold **Space** at the wall and release **W**. The runner moves sideways to the nearest clear lane and pulls onto the 7.5 m platform. Approach a little left of center to take the other side. Pull back to jump away. Press **R** to retry.

In [Armed drop](http://127.0.0.1:5190/?start=armed-drop), press **2** for the rifle. Watch the weight shift between planted feet. Hold **right mouse** or **Q** to steady the stance, then release. Run off the gold edge with **Shift + W**. The runner stows the weapon for the dive, starts drawing at 21 m and braces for impact. **Backspace** resets the drill. This practice drop allows a hard landing. In [equipped aircraft](http://127.0.0.1:5190/?start=aerobatics&gear=1), deploy the parachute early to survive. The risers take both hands until they go slack.

With the dev server running, use `node tools/bridge-review.mjs` to record [Bridge climb](artifacts/bridge/bridge.mp4) and [Armed drop](artifacts/bridge/armed-drop.mp4). Each video shows live gameplay followed by the saved take at half speed from four angles. The command needs Chrome and FFmpeg and prints local replay links. To capture your own take, [start recording](http://127.0.0.1:5190/?start=bridge&review=arms&record=1), press **K** to save the last ten seconds, then open **Replay**. Use **Pause** to inspect contact and **½ speed** to change the playback rate.

[Play Momentum run](http://127.0.0.1:5190/?start=momentum)

1. Hold **Shift + W** for the whole run. Tap **Space** at the first gold stripe and let the runner climb onto the deck.
2. Tap **C** or **Left Ctrl** at the blue stripe. Slide under the gate.
3. At the second gold stripe, **tap Space** to jump and land in stride or **hold Space** through landing to roll. A second tap just before landing also requests a roll. Both finishes count.

**Backspace** restarts the drill. On a gamepad, push forward and click the left stick, tap **A / ×**, click the right stick to slide, then tap or hold **A / ×** as you clear the gate. On touch, select **Run**, keep the stick forward and use **Jump**, **Crouch**, then **Jump**. Keep moving forward through touchdown to carry speed into the next jump or slide.

[Movement checklist and implementation notes](docs/MOVEMENT_REFERENCE.md) · [Try Running mantle](http://127.0.0.1:5190/?start=tall-platform&gear=1)

Hold **Shift + W**, tap **Space once** at the yellow floor stripe and keep running toward the 1.75 m deck. The runner grabs the lip and runs out of the climb at sprint speed. This works with or without a weapon. In the [Adventure version](http://127.0.0.1:5190/?start=tall-platform&profile=adventure), release **W and Space** before hand contact to hang. From a hang press **Space** to climb or **S**, **↓** or **C** to drop.

[Play Adventure · Rooftop moves](http://127.0.0.1:5190/?start=traversal) · [Practice just the landing](http://127.0.0.1:5190/?start=roll&gear=1)

1. Hold **Shift + W**. Tap **Space** near the blue wall to scramble up it. Keep moving forward to pull over the lip. A second tap during the wall steps kicks you away.
2. Keep sprinting and press **Space** again on the gold roof stripe. You’ll get a longer jump with a stronger knee drive and both arms out for balance.
3. Hold **Space** through touchdown or tap it in the last **0.2 seconds** of the fall to roll. Try the same drop without pressing Jump. Use **Backspace** to reset.

On a controller, push forward and click the left stick to sprint. Use **A / ×** for Jump and **View / Share** to reset. On touch, select **Run** and use **Jump**. At a lower [ledge](http://127.0.0.1:5190/?start=hang&gear=1), keep moving toward the lip or hold Jump to climb. Center the stick and release Jump before contact to hang.

Try [Deck jumps](http://127.0.0.1:5190/?start=platforms&gear=1). In Walking Studio and Rooftops, you can tap Jump up to **0.15 seconds after stepping off** a platform, even with the stick partly tilted. If you land close to the far edge, a fresh tap at touchdown uses the last step to jump again.

The boosted jump and roll timings apply to the studio player in weapon drills, including while holstered. A roll needs forward speed, a drop of about 1–3.4 m and a clear landing path. A level jump has its own landing. Unarmed practice and Rooftops keep their original jump timing and automatic rolls. The studio has no stamina meter.

The movement references are [Epic’s Chapter 6 controls](https://www.fortnite.com/news/fight-as-a-ronin-in-fortnite-battle-royale-chapter-6-season-1-hunters?lang=en-US) and HarryNinetyFour’s demonstrations of the [edge jump](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=40s), [wall scramble](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=53s), [roll](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=74s) and [mantle](https://www.youtube.com/watch?v=0EgSMl0wa_o&t=78s). The game uses its own rigs, movement distances and animation timing.

Run `node --test tests/rooftop-moves.test.js tests/walking.test.js` and `node tools/combat-review.mjs mantle edge moves` to check the route. Set `VIDEO=1` on the browser run to save numbered frames under `artifacts/parkour/combat/after/rooftop` for 60 fps playback.

## Squad · 1v3 in Walking Studio

[Play against the squad](http://127.0.0.1:5190/?start=squad)

Move or aim to start. The teal rifleman signals the first flank and fires bursts from cover. The purple scout carries an Uzi and looks for a side angle. The yellow runner closes in with a pump shotgun. A red arrow points toward the next shooter, even off screen. Each runner has 100 HP. **Backspace** restarts the round.

Try **E** from spawn and watch both ends of the block. Hold **right mouse** to peek and **left mouse** to fire, or shoot from cover without aiming. Switch with **1–5** and reload with **R**. To test pursuit, sprint right and then forward to the high platform. Hold **Space** as you reach the face. Break line of sight and move quietly to leave the squad searching your last known position.

Run `node tools/rival-review.mjs squad` for browser checks or `node tools/yard-video.mjs squad` to record the scripted keyboard and mouse run.

## Rival duel in Walking Studio

[Play the duel](http://127.0.0.1:5190/?start=rival)

For ThePit’s rising beam and fragments, try [Rival with the beam](http://127.0.0.1:5190/?start=rival&elimination=beam) or [Squad with the beam](http://127.0.0.1:5190/?start=squad&elimination=beam). The default finish still plays the fall and weapon drop. Both versions use the same rematch timing.

You start in orange with all five weapons. Move, aim or tap the start prompt to begin. Both runners start with 100 HP. The teal rival carries a pistol. When the marker turns red, move or get behind solid cover. Reduce your opponent's health to zero to win. Press **Backspace** for a fresh round at any time, or use **Rematch** after the round.

Press **E** from spawn to crouch behind the short block on the left. Hold **right mouse** to rise and aim over it, then fire with **left click**. Release aim to duck back down. Try **Backspace**, move right with **D** for about a second and press **E** again. At the tall deck, aiming steps you around the nearest corner. **V** changes ends of the wall. **A / D** move along either type of cover. **S** or **E** leaves it. Release aim and hold **Space** to climb a reachable deck.

To **turn a corner**, shuffle to the end of a block and press **W** when the gold turn arrow appears. On a controller push the left stick forward. On touch tap **Turn** or push the stick up. The runner stays crouched at low walls and the camera follows the bend. You can still take hits while crossing an open angle. Release forward before starting another turn. Tap **E**, pull back or jump to break away.

Try it from spawn. Tap **E**, wait for the arrow, then press **W** to round the right end. Press **W** again once you settle to go back, or shuffle right with **D** until the arrow changes direction and press **W** to reach the far side. A blocked bend has no arrow.

To **blind-fire**, stay in cover and leave aim off. The gold crosshair shows the center of the spread before the first shot and between bursts. A red slash means the current angle is blocked. Drag with the left mouse button to line up the shot, then click or press **X**. Use **RT / R2** on a controller or **Fire** on touch. Hold fire for an automatic burst. Over low cover the runner raises the pistol one-handed and braces the free palm against the wall. The other weapons keep a two-handed grip. At a tall corner the runner reaches around the side. Shots have a wider spread and the rival can hear them. If the barrel is blocked, turn toward the open side or switch corners with **V**.

While tucked, drag the camera toward another wall. A mint marker gives the distance along a clear route. Hold **E** for about a quarter second to dash there. You can release once the runner moves. Tap **E** again, pull back, jump or aim to break off the dash. The runner slides into low cover and turns to brace at a tall wall. The rival can still hit you on the way. From spawn, tap **E**, wait for the tuck and hold **E** without turning to try the first route.

On a controller use **B / Circle** for cover and the left stick to move along it. Aim with **LT / L2** to peek. Hold **B / Circle** to dash while tucked. **X / Square** reloads whether you are tucked, peeking or in the open. On touch, tap **Take cover**, then hold the cover button to dash or tap it to leave. Cover works from the arena floor on deck faces and tall posts. The low rails are for vaulting. The rival can flank you. It pauses briefly at your last visible position, investigates nearby shots and eventually resumes patrol.

Try a single pistol hit from spawn to watch the rival break sight, crouch, come back out and jump the center rail.

Hold **right mouse** and drag to aim. **Left click** fires, **1–5** change weapons, **R** reloads and **C** toggles crouch. On a standard pad use **LT / L2** to aim, **RT / R2** to fire and **View / Share** to restart. On a phone, tap a weapon, tap **Aim**, drag to look and use **Fire**.

The arena supports one opponent, rail vaults and deck climbs. The rival uses the same locomotion, rig and weapon simulation as the player. It does not plan wall runs or swings. A hit moves the shoulders and head without interrupting the controls. A decisive hit locks the score immediately. An airborne runner reaches the landing first, then drops the weapon and falls. The rematch panel appears after the body settles. Backspace or View / Share can restart the round during the animation. The fall is an authored skeletal sequence with floor and ledge checks. The dropped weapon is visual only.

Try jogging right past the post or sprinting backward to the boundary. The camera eases closer to the runner while nearby scenery between you and the runner fades. These obstacles still block movement and shots. Run `node tools/rival-review.mjs camera` to check the pass, a full turn, aiming along the wall and switching shoulders. Record a repeatable route with `node tools/yard-video.mjs camera`.

Run `node --test tests/rival.test.js tests/cover.test.js tests/reaction.test.js tests/duelCamera.test.js` for simulation and camera checks. With the dev server running, use `node tools/rival-review.mjs` for Chrome input and layout checks and `node tools/yard-video.mjs rival` to record the round with FFmpeg. Use `node tools/yard-video.mjs cover` for both peeks, the return to cover and the climb. The recording uses Backspace between the two approaches. Use `node tools/yard-video.mjs dash` to capture the continuous cover transfers and cancellation. Use `node tools/rival-review.mjs corners gamepad touch` to check corner controls and `node tools/yard-video.mjs cover-corners` to record the low and tall routes. Run `node tools/yard-video.mjs blind` for two pistol shots over low cover and a rifle burst around a corner.

## Weapon range in Walking Studio

[Play the range](http://127.0.0.1:5190/?start=equipment)

Collect all five weapons at the starting rack with **E**, or press a number to collect the kit with that slot selected. Every weapon works on every target. A green rim marks a target you’ve hit. Repeated hits add points. Clear all six targets to finish.

| Slot | Weapon | Arcade behavior |
| --- | --- | --- |
| 1 | Pistol | One shot per tap |
| 2 | M16-style rifle | Sustained fire while held |
| 3 | Pump shotgun | A spread that can score on several targets |
| 4 | Rocket launcher | A traveling projectile with an area effect |
| 5 | Uzi | Faster automatic fire with a smaller ammo pool |

The practice props use simple boxes with a colour for each slot. The M16-style rifle keeps the same 40-round capacity and automatic fire as the original second slot. The rifle and Uzi share their magazine meshes between carry and reload. The launcher hides the round after firing until the next one is seated.

Hold aim and fire once with the pistol to see the slide cycle. On the shotgun, the support hand pulls the pump back before the spent shell comes out. Each weapon has its own recoil and recovery. The small camera kick follows the aim axis and respects the system’s reduced-motion preference.

Try the black rail, the deck wall and a moving target. Metal throws sparks, concrete sheds chips and dust, and marks on fixed surfaces last up to ten seconds. Stereo sound places the impact and the rival’s shots relative to the camera. The 14-second close-up uses a separate review camera and the game’s sound cues. The uncut range video uses the playable camera.

Try the three lower targets first. Run down the middle with **Shift + W**, tap **Space** to vault the rail and tap **Space** at the wall while keeping **W** held to climb to the upper deck. The character stows the selected item for parkour and draws it again when their hands are free. A manual stow lasts until you draw or select a slot.

| Action | Keyboard and mouse | Standard gamepad |
| --- | --- | --- |
| Collect at the rack | E | Hold X / □ for 0.2 seconds |
| Previous / next weapon | Wheel in Follow, 1–5 for a specific slot | LB / RB on Xbox, L1 / R1 on PlayStation |
| Stow or draw | H | Y / △ |
| Aim over the shoulder | Hold right mouse or Q | Hold LT / L2 and use the right stick |
| Switch shoulders | V | Hold LT / L2 and press D-pad right |
| Fire from the hip or while aiming | Left mouse or X | RT / R2 |
| Reload | R or click the ammo counter | Tap X / □ |
| Inspect while carrying | Alt + drag, or select Orbit | Hold D-pad up and move the right stick |
| Restart an armed drill | Backspace | View / Share |

Hold **Shift + W** to sprint with the weapon lowered. Keep Shift held and aim to settle into a jog. Strafe with **A/D** or tap **C** to aim low. Tap **C** again to stand. Release aim and stand up to resume sprinting. Try switching shoulders with the center plate in your sights. The camera moves over the character’s head while both hands trade places. The swap waits for a reload in progress. Switching weapons or starting a vault interrupts the reload.

On touch, tap **Collect all five**, tap **Aim**, drag to look and use **Fire**. Tap **⇄** above the aim button to switch shoulders. Tap a slot to switch or the ammo counter to reload. Each slot tracks ammo separately and reloads automatically when empty. Try **Compare NPC** or **½ speed** to review the animation.

Use `gear=1` in another Walking Studio drill to start with the kit. Try [swing](http://127.0.0.1:5190/?start=swing&gear=1), [climb](http://127.0.0.1:5190/?start=tall-platform&gear=1), or [wall run](http://127.0.0.1:5190/?start=wall&gear=1). In those drills **R** reloads and **Backspace** restarts. The targets stay in the range. The Rooftops race and its replays are unchanged.

Run `node tools/equipment-review.mjs` to play through the browser checks and `node tools/yard-video.mjs equipment` to record a continuous 60 fps canvas view. The video omits the HTML controls and sound.

## Breakwater rooftop run

[Play the time trial](http://127.0.0.1:5190/parkour/) · [Outrun the drone](http://127.0.0.1:5190/parkour/?mode=chase) · [Try a shuffled chase](http://127.0.0.1:5190/parkour/?mode=chase&seed=6) · [Practise on the grid](http://127.0.0.1:5190/?start=roll)

Rooftops uses the **Adventure** profile. Move relative to the camera and the runner turns into the stride. Pull back to run toward the camera. Look around while standing still to plan a route. Hold **Q** or **LT / L2** for **Strafe** mode. The runner will face the camera heading while sidestepping or backpedaling. On touch screens tap **Strafe** to toggle it.

Hold **W + Shift** to sprint at 5.7 m/s. Follow the orange markings and read the next move at the bottom left. Jump at the stripe before the gap, vault the rail with **Space**, then press **C** at the slide stripe. Walk or jump onto the [balance beam](http://127.0.0.1:5190/?start=balance). Keep holding forward to walk straight out of the landing.

Run alongside the wall, then jump at the stripe to catch the first of three bars. Keep holding forward. Tap **Space** as your feet swing forward past the bottom of each arc. The next grip is automatic if you reach it. If you lose momentum, swing back with **S** and push through with **W**. [Practise the three swings](http://127.0.0.1:5190/?start=chain) or [start a rooftop run with them](http://127.0.0.1:5190/parkour/?seed=2).

Keep **Shift + W** held after releasing the last bar. If you come up short but can reach the lip, the runner steps up or pulls up and keeps sprinting. No extra jump press is needed. For times from before this change, use `v=22` with your seed and mode in [Rooftops](http://127.0.0.1:5190/parkour/?seed=2&v=22) or the [Yard](http://127.0.0.1:5190/?start=playground&trial=1&v=22).

Try [Jump into wall run](http://127.0.0.1:5190/?start=jump-wall). Hold **W** to jog or **Shift + W** to sprint. Press **Space** at the gold stripe and keep moving along the wall. The first press starts the jump. Press again to kick off, or release forward to drop. With a gamepad, push the stick forward and use **A / ×** for each press. On flat ground you can run past the wall without jumping.

Try [Inside corner wall run](http://127.0.0.1:5190/?start=corner). Hold **W** or **Shift + W** to run along the right wall. The runner pushes across to the wall ahead and turns left automatically. Tap **Space** on the gold panel and keep moving forward. Release Space before catching 02. Once hanging, release W and hold **A + Space** to leap left and climb onto 03. On a gamepad, keep the stick forward, tap **A / ×** on gold, then hold left and **A / ×** at the ledge. Press **R** to retry.

The two turquoise rings mark the last foot plant on the first wall and the first on the second. The runner needs two tall walls meeting in an L, a clear path between them and enough speed for the next step. At an exposed edge the runner continues straight. Pressing Jump between plants queues a kick for the second wall. Release forward to let go.

[Practise ledge jumps](http://127.0.0.1:5190/?start=ledges) from the first handhold. Tap **A + Space** twice, once per gap. Release Space before each catch to hang. At the curved arrow, press **S + Space** and hold Space through the catch to pull up onto the summit. On a gamepad, point the left stick left, right or down and press **A / ×**. The runner stays attached if the next lip is out of reach or the jump is blocked.

[The Ascent](http://127.0.0.1:5190/?start=ascent) adds a running approach to those jumps. Hold **Shift + W**, tap **Space** on walls 01 and 02, then keep moving along wall 03 with Space released. Let go of movement once you catch ledge 04. **R** restarts either drill. Record the full keyboard run with `node tools/yard-video.mjs ascent`.

Jumping a little early still works. Move toward the [practice ledge](http://127.0.0.1:5190/?start=hang) and tap **Space** while moving forward to climb. Release **W** and **Space** before your hands catch to hang. On taller walls the runner can start the wall steps during takeoff or in the air.

Run straight into the [high wall](http://127.0.0.1:5190/?start=vertical). Keep holding **W** through both steps to climb onto the roof. Release forward as you reach the lip to hang, then press **Space** to pull up. On the final roof, steer right for the eighth ring, then run off the edge to roll through the landing. The left scaffold bypasses the difficult gaps.

The 23 cm beam guides you toward the centre. Keep holding forward through small corrections. To step off, release forward and hold **A** or **D** for about 0.4 seconds, or push the stick sideways. Jumping works immediately. Near a corner, aim into the wall. The runner reaches inward for a secure grip and can finish a short shimmy automatically before pulling up. Press **?** in the studio to see the controls.

Try [The Canyon](http://127.0.0.1:5190/?start=canyon) for one continuous run from the wall course into the yard. Hold **W** to jog or **Shift + W** to sprint. Tap **Space** on the first wall. Press it again on the second wall and hold it through the roof catch to climb in one motion. Let go before the catch to hang. You can start either kick just before contact or wait until the runner starts descending. To jump away, steer outward with **A** or **D** and tap **Space**. Holding a side key alone lets you drop off. The follow camera banks slightly. Orbit view and the system reduced-motion preference turn banking off.

[Start at Rooftop Yard](http://127.0.0.1:5190/?start=playground) or [turn on the time trial](http://127.0.0.1:5190/?start=playground&trial=1). Choose a lane on the first plaza and switch lines on the middle one.

| Lane | First half | Second half |
| --- | --- | --- |
| Left | Align with the narrow beam. Hold Shift to move faster. | Jump at the gold stripe. Pump each swing with W and S, then release with Space on the upswing. |
| Centre | Sprint and tap Space at the stripe for a speed vault. | Hold Shift + W. Add A + Space at the stripe for a diagonal lazy vault. Release A as your hand plants. |
| Right | Tap C while sprinting to slide beneath the gate. | Jump at each stripe and land on the middle deck before the second jump. |

To record the canyon, vaults, beam, swings and jumps with a fixed render clock, run `node tools/yard-video.mjs` with the dev server, Chrome and FFmpeg available. `node tools/yard-touch.mjs` checks the mobile controls, both wall kicks, the vaults, the timer and a touch restart.

Press **T** or click **Time trial**. Timing starts at the edge of the plaza and ends on the finish deck under the gantry. Complete the first obstacle, then take the swings, lazy vault or jumps. Each of the nine lane combinations keeps a separate local best. The outside lane leads back to the start, and its sloped end lets you walk up after a fall. **R** resets to your chosen drill.

Try the [Footwork drill](http://127.0.0.1:5190/?start=footwork) on open ground. Hold **Shift + W**, then release both keys. Use **Side** to see the runner take the last step and settle. Switch to **Follow** and drag while standing still to look around. Press **W** to run into the new view. Hold **Q** and drag to pivot in place. Keep **Q** held to sidestep with **A / D** or backpedal with **S**.

Try [Linked jumps](http://127.0.0.1:5190/?start=rebound). Hold **Shift + W**, tap **Space** at the stripe and tap it again when **Jump again** turns gold. You can tap on the way down or while running across the middle deck. **Jump queued** confirms an early tap. Holding Space alone gives you one jump. In the [Precision drill](http://127.0.0.1:5190/?start=precision), the same controls work on the short block. Skip the second tap to practice stopping on two feet.

Try [Precision Gardens](http://127.0.0.1:5190/?start=gardens). Hold **Shift + W** and tap **Space** at each gold stripe. Steer **D** on the first jump and **A** on the second. Release the side key as you line up. On the third jump, hold **S** in the air to land short on the yellow block. Release **S** and tap **Space** again to finish. On a phone, tap **Run**, steer the stick diagonally and pull it back for the short jump. The drill counts all four landings. Press **R** or tap the retry prompt on touch.

Releasing movement in flight lets you coast. Steering and braking change your landing point while gravity sets the arc. A standing jump allows a small correction. A ledge catch can save a miss, but the drill still needs contact with the target.

The rooftop course keeps times and ghosts by movement version. Keep your seed and mode and add `v=21` for [the previous edge jump timing](http://127.0.0.1:5190/parkour/?v=21), `v=20` for [runs before inside corners](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=20), `v=19` for [runs before corner wall runs](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=19), `v=18` for [runs before ledge jumps](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=18), `v=17` for [the previous wall-run controls and records](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=17), `v=16` for [runs before the early jump catches](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=16), `v=15` for the [previous automatic pull-up](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=15), `v=14` for the [previous wall runs](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=14) or `v=13` for the [earlier wall timing](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=13). Use `v=12` for the [earlier air steering](http://127.0.0.1:5190/parkour/?v=12) or [previous wall crossing](http://127.0.0.1:5190/parkour/?seed=1&walls=1&v=12). Use `v=11` for the shorter input window, `v=10` for the course before linked jumps, `v=9` for the earlier acceleration and braking, `v=8` for the course before beam guidance and corner assists or `v=7` for the wider beam.

For [alternating wall jumps](http://127.0.0.1:5190/?start=walls), hold **Shift + W** straight ahead. Tap **Space** on wall 01 to jump left, then on wall 02 to jump right. Run out along wall 03 to land. The practice cue turns gold when you can kick. Press **R** to reset. [Start a rooftop run with the same crossing](http://127.0.0.1:5190/parkour/?seed=1&walls=1) or add `walls=1` to another seed. This variant has separate times and ghosts.

The [original single-bar course](http://127.0.0.1:5190/parkour/?classic=1) keeps its earlier sprint speed, times and ghosts. Add `classic=1` to an older seed or chase URL to access those records.

| Control | What it does |
| --- | --- |
| WASD, Shift, Alt or Option | Jog, sprint or walk in any direction. |
| Hold Q | Face the camera heading to strafe or backpedal. |
| Shift or Alt on the balance beam | Hold Shift for a brisk balance walk or Alt (Option) for a careful one. Release to return to normal pace. |
| Drag, right-drag, wheel | Steer, orbit without turning, zoom. |
| Space | Jump, vault or kick off a wall. Hold through a platform catch to climb, release before contact to hang. On the bar it releases immediately. A slide jump needs room to stand and launch. |
| W / S on the bar | Push forward with W and back with S. Switch at each turnaround to build momentum. Release both to settle into a hang. |
| C | Tap to crouch or stand. At speed, slide. While hanging, drop. |
| Hold forward on a wall | Keep running through an inside corner. Tap Jump between walls to kick off at the next foot plant. |
| Release forward | Leave a wall run or hang at the top of a vertical wall climb. |
| While hanging | **A / D** to shimmy and turn corners, **A / D + Space** to leap sideways, **S + Space** to jump to an opposite wall, **Space** alone to climb, **S**, **↓** or **C** to drop. |
| F | Lower over a nearby exposed lip. |
| R, Enter | Return to the last checkpoint for two seconds of penalty or restart the clock from the beginning. In the studio R resets an unarmed drill. |
| H or Escape | Pause, view controls, enable sound, change the ghost, watch a saved run or shuffle the route. |

On touch screens tap **Run** and push the stick. Tap **Crouch** to stay low or stand. The button changes to **Slide** at speed and **Drop** while hanging. On the bar, move the stick up and down to swing and tap **Jump** to release. Drag anywhere on the scene to look around. **Jump**, **Slide** and **Lower** perform the matching contextual actions.

Moving, crouching or jumping starts the timer. Land on each roof to bank its split. Link moves and rings for flow. Stopping, stumbling, a hard landing or a retry breaks the multiplier. The drone advances against your clock, including penalties. A course seed changes the order and spacing of the eight challenges. Share the URL to reproduce it. Records stay in local browser storage per seed and mode. The best time has a racing ghost and a **Watch best run** option for recordings up to five minutes. Drag while watching to orbit the playback. Scores and times can still save for longer runs.

### Gamepad controls

Focus the [walking studio](http://127.0.0.1:5190/?start=hang) or [rooftop course](http://127.0.0.1:5190/parkour/) and press a button on a controller the browser reports with the standard mapping. The prompts switch with your input. Press **Menu / Options** to see the bindings.

| Action | Xbox | PlayStation |
| --- | --- | --- |
| Walk / jog | Tilt left stick lightly / fully | Tilt left stick lightly / fully |
| Toggle sprint | Click left stick | L3 |
| Auto-run in weapon drills | Double-click left stick | Double-click L3 |
| Look around | Right stick | Right stick |
| Strafe or backpedal | Weapon drawn or hold LT | Weapon drawn or hold L2 |
| Shimmy / pump a swing | Left stick sideways / up and down | Left stick sideways / up and down |
| Jump, vault, wall kick or release a bar | A | × |
| Drop from a ledge | Left stick fully down or click right stick | Left stick fully down or R3 |
| Toggle crouch | Click right stick | R3 |
| Slide while sprinting | Click right stick | R3 |
| Take or leave cover, hold to dash | B | ○ |
| Lower over the edge | B | ○ |
| Collect kit / reload | Hold / tap X | Hold / tap □ |
| Holster or draw | Y | △ |
| Previous / next weapon | LB / RB | L1 / R1 |
| Orbit in weapon drills | Hold D-pad up + right stick | Hold D-pad up + right stick |
| Orbit in unarmed drills and races | Hold LB + right stick | Hold L1 + right stick |
| Center camera behind runner | D-pad right | D-pad right |
| Switch shoulder while aiming | LT + D-pad right | L2 + D-pad right |
| Reset drill or retry checkpoint | View | Share |

Click the right stick once at sprint speed to slide. At a jog or slower, click to crouch and click again to stand. This works with the same stick you use to aim. On a keyboard, **Left Ctrl** and **C** both toggle crouch or immediately slide at speed.

Click the left stick once as you run. Click again or let the stick rest at center to end the sprint. A quick reversal keeps the sprint going. **A / ×** selects a vault when a rail or uphill step is in reach.

In weapon drills, click the left stick twice within 0.3 seconds to keep running forward with the stick centered. Click again, steer sideways, pull back, aim or fire to cancel auto-run.

In the studio, keep the left stick toward a normal ledge or hold Jump to pull up. Center it and release Jump to hang. In Rooftops and on lateral wall transfers, hold Jump through the catch to climb. On [The Canyon](http://127.0.0.1:5190/?start=canyon), push forward, tap jump on wall 1 and hold jump on wall 2 through the roof catch.

In the range, duel, squad fight and drills with `gear=1`, tap a bumper to cycle through all five slots, including while aiming. The weapon bar marks the previous and next choices. These controls stay active while holstered. In unarmed drills and rooftop races, **RB / R1** is a second jump button.

In the studio, open controls and use **D-pad left / right** to browse drills. Press **A / ×** to select. During practice, D-pad left toggles NPC comparison in weapon drills and D-pad up does so in unarmed drills. D-pad down toggles half speed. On the rooftops, Menu pauses the clock. Navigate with the D-pad, select with **A / ×** or close with **B / ○**. Press **View / Share** while paused to restart the run.

### Movement practice and checks

Try the [ledge drill](http://127.0.0.1:5190/?start=hang). Run `node tools/yard-video.mjs ledge` to capture the sequence again.

Select a drill in the [studio](http://127.0.0.1:5190/?start=lower&compare=1). Try [a corner shimmy](http://127.0.0.1:5190/?start=lower), [opposite wall kicks](http://127.0.0.1:5190/?start=wall), [a bar swing](http://127.0.0.1:5190/?start=swing), [a precision landing](http://127.0.0.1:5190/?start=precision) and [a slow safety vault](http://127.0.0.1:5190/?start=safety). The roll, shoulder and high-drop drills show different impact responses. Use **Compare NPC**, **Orbit** and **½ speed** for close inspection.

Shooter, Cover, Adventure and Explorer share the same fixed-step locomotion and collision code. [Cover](src/walking/cover.js) uses the exposed faces of static blocks for shuffles, turns and dashes. Adventure adds probes for axis-aligned deck faces, exterior ledge shimmies, inside wall runs and horizontal bars across the travel lane. Explorer adds a [wall recipe](src/walking/climbingWall.js) and a [controller for moving between holds](src/walking/explorer.js). The controller builds special poses procedurally over the licensed locomotion captures. [Reusable controller guide](.agents/skills/parkour-character-controller/SKILL.md)

With the server running, Chrome installed and FFmpeg available for video output, run the following from the project root.

```sh
npm test
npm run build
node tools/parkour-drills.mjs
node tools/yard-video.mjs corner
node tools/parkour-touch.mjs
node tools/gamepad-review.mjs
RINGS=1 REPLAY=1 VIDEO=1 node tools/parkour-review.mjs
PARKOUR_URL='http://127.0.0.1:5190/parkour/?mode=chase&seed=6' SHOTS=artifacts/parkour/chase node tools/parkour-review.mjs
```

The browser checks save screenshots under `artifacts/parkour/`. The optional video saves the game canvas to `artifacts/parkour/rooftops.mp4`. The browser overlays and sound are separate. Compare these captures against the rendered studio poses after changing a contact or camera setting.

## Walking studio

[Inspect the Breakwater courier](http://127.0.0.1:5190/?view=portrait). Drag to orbit, scroll out for a full view, and choose **Follow** to play. Walking Studio and the rooftop run share the [playable roster](tools/runner/README.md). The rooftop replay ghost uses your selected silhouette. Pedestrians, opponents and the optional comparison character use practice mannequins.

[Walking studio](http://127.0.0.1:5190/) opens on the practice floor. The crouch beam is straight ahead, the waist-high orange rail is to the left, and the stair flight is to the right. In **Follow**, click the practice floor once for free look or drag to turn the camera. Right-drag or hold Alt (Option on Mac) and drag to orbit while keeping your movement heading. Release the drag to return to your previous view. For a lasting camera angle, select **Orbit** and drag with the mouse or one finger. Use WASD to move and turn in any direction. Hold **Q** or select **Strafe** to keep facing the camera heading. Combine keys for diagonals. The arrow keys and touch pad follow the same controls. Tap **C**, the gamepad’s **B / ○**, or **Crouch** to stay low. Tap again to stand. Starting a sprint or jumping also exits crouch. Under the beam you stay low until there’s room to stand. A blocked jump won’t fire on exit. Movement defaults to jogging. Hold **Shift** to run or **Alt** (**Option** on Mac) to walk. Press **Space** or tap **Jump** for a standing jump or a travelling leap. Approach speed selects the pose and carries through the air. To vault manually, press **Space** while crossing toward the orange rail from either side. You can steer in at an angle or hold **W+A** or **W+D**. Leave room to pass the end posts and land. If you jump early and reach the rail during flight, the character catches it automatically and swings over. The same input can catch a reachable platform edge. [Try a 45° approach with both characters](http://127.0.0.1:5190/?start=vault-angle&compare=1). The **Walk** and **Run** buttons select a pace for the keyboard or touch pad. Select the active pace again to return to jogging. Scroll to zoom. Select Side to inspect a stride in profile while keeping the same movement directions, or ½ speed to slow playback. Select **Compare NPC** to drive the studio walker and the procedurally built practice dummy through the same turns and stops. [Open the comparison directly](http://127.0.0.1:5190/?compare=1). Run `npm run walk:check` to measure toe travel, planted drift and flight at both faster paces on both rigs. Rebuild the NPC from the studio clips with `npm run walk:bake-npc`. Run `node tools/walking-review.mjs` to exercise the controls, measure head travel and planted-toe drift, and save uncut takes to `artifacts/walking/walk.mp4`, `jog.mp4`, `run.mp4`, `jump.mp4`, `strafe.mp4`, `crouch.mp4` and `vault.mp4` in the same directory.

[Try a running slide](http://127.0.0.1:5190/?start=slide). Hold **W + Shift** to build speed, then press **C** once. On touch, select **Run**, push the stick forward and tap **Crouch**. Keep moving to resume running. Slide about three grid squares before the beam to finish in a crouch, or about two squares before it to slide all the way through. You stand automatically when there’s room. Holding **C** gives one slide per press.

At the [timber beam](http://127.0.0.1:5190/?start=slide&gear=1), run between the posts and tap **A / ×** or **Space** once. Keep moving forward to plant both hands on the 1.68 m top, step over and run out of the landing. An early jump can catch the beam on the way down. To slide under, click **R3** or tap **C** while sprinting. [Compare the climb on both rigs](http://127.0.0.1:5190/?start=climb&compare=1).

For the [return jump from the blue deck](http://127.0.0.1:5190/?start=platforms&gear=1), turn toward the beam with the orange rail on your right. Hold **Shift + W** and tap **Space** once. A high jump clears the timber, a closer landing can plant a foot on top, and a short jump within reach flows into a climb. If you're already at the beam, tap **Space** when **Climb** appears.

Beyond the beam, between it and the stairs, the green training platform has a 1.75 m timber deck. Face any side. Tap **Space** or the touch **Climb** button while moving into the ledge to step up onto the deck. Holding Jump works too. You can move across the top and step or jump down. Press **Space** again during the last step of the climb to load a jump as your feet settle on the deck. [Start at the tall platform](http://127.0.0.1:5190/?start=tall-platform).

Two more timber decks extend beyond the tall platform. Hold **W + Shift** and press **Space** once at each yellow line. The first gap is 1.65 m. The second spans 4.4 m and ends at a higher lip. Keep moving into the second lip to climb and keep running. [Start on the first deck](http://127.0.0.1:5190/?start=platforms).

The six 15 cm steps lead to a level landing and a 4.8 m ramp back to the floor. Hold W to cross the course from either end. Face uphill and press **E** or tap **Vault** to bound up the steps or ramp. Each press targets a higher foothold. From the side, **E** also climbs a reachable edge. Higher exposed edges support a hand plant and accept **Space** as well. On low steps and along the ramp, **Space** keeps its ordinary jump. Side view and ½ speed make it easier to inspect contact at the edge of a step. The walking review records the round trip to `artifacts/walking/stairs-ramp.mp4`. [Start at the stairs](http://127.0.0.1:5190/?start=stairs) · [Start at the ramp](http://127.0.0.1:5190/?start=ramp)

Hold a movement key toward the second tread and press **Space** to jump onto it. At the higher platform, approach either exposed side. Press **Space** or tap **Vault** when the button changes to Vault. The character plants a hand on the lip and steps onto the deck. [Try the second step](http://127.0.0.1:5190/?start=step) · [Face the platform edge](http://127.0.0.1:5190/?start=platform)

**Hurdles are manual by default.** Sprint with **Shift + W** or push the left stick forward and click **L3**. Tap **Space / A / ×** near the [orange rail](http://127.0.0.1:5190/?start=vault&gear=1) to vault, or at the stripe before the [blue hurdle](http://127.0.0.1:5190/?start=hurdle) to jump.

In Walking Studio, open **Controls → Auto hurdle** to try automatic crossings. With the controller menu open, **X / Square** toggles the setting. The setting follows this Studio URL through resets and drill changes. [Try automatic vaulting](http://127.0.0.1:5190/?start=vault&gear=1&autoHurdle=1).

Each game can pass its own options to `createWalker(yaw, { autoHurdle: true })`. Omit the option or set it to `false` for manual input. Automatic crossings use obstacles marked `hurdle: true` and sills registered in `Ground.windows`. Running ledge climbs are controlled separately by `forwardMantle`.

## Engine layout

The engine and tests use JavaScript ES modules. Vite serves and bundles the browser entries. Node runs the same simulation modules directly.

The studio stages input, steps gameplay at 60 Hz and interpolates the previous and current states for rendering. A vehicle's spawn ID indexes its position, velocity, suspension and damage columns. For example, `d.vx[i]` is the horizontal velocity along X for slot `i`. Reset writes into the existing buffers.

| System | Data and allocation | Simulation |
| --- | --- | --- |
| Free roam | [Districts, roads and parking](src/walking/worldData.js) | [Shared world](src/walking/freeRoam.js), [spatial queries](src/spatialGrid.js) |
| Walker | [State and clocks](src/walking/walkerData.js) | [Movement](src/walking/controller.js), [vaults](src/walking/vault.js), [traversal](src/walking/traversal.js) |
| Fleet | [Vehicle columns](src/vehicleData.js), [specifications](src/cars.js) | [Motion](src/carMotion.js), [contacts](src/carContacts.js) |
| Flight | [Aircraft and wreckage](src/walking/flightData.js), [airfield](src/aircraft.js) | [Flight and bailouts](src/walking/flight.js), [aerodynamics](src/walking/aerodynamics.js) |
| City | [Pedestrians and traffic](src/walking/cityData.js), [shop parts](src/shopData.js) | [Pedestrians](src/walking/pedestrians.js), [traffic](src/walking/traffic.js), [doors](src/shops.js) |
| Combat | [Equipment](src/walking/equipmentData.js), [squad](src/walking/squadData.js), [impacts](src/walking/impactData.js) | [Weapons](src/walking/equipment.js), [opponents](src/walking/squad.js) |
| Rooftop run | [Trial and replay buffers](src/parkour/raceData.js) | [Race rules](src/parkour/race.js) |

Run `node --test tests/data-layout.test.js` to check buffer reuse, slot counts, replay and the coaster's numeric track profile.

## Verify

Stop the dev server with **Ctrl+C** to free port 5190. From the project directory, run the tests, make a production build, and preview it locally.

```sh
npm test
npm run build
npm run preview
```

Open [the preview](http://127.0.0.1:5190/). To host the production build, serve the contents of `dist/` at the web root so the absolute asset paths resolve.

With either server running, use `npm run test:browser` to check traversal, doors, shots, camera clearance, driving, exits, car jumps and all three flight drills in Chrome. Inspect the screenshots in `artifacts/playtest/`, `artifacts/doors/`, `artifacts/studio-cars/` and `artifacts/flight/`.

Run `npm run test:ruins` for keyboard and touch runs through Cliffside Ruins, fall recovery, both viaduct and summit routes, mouse orbit, the aqueduct, the Bell Tower, both Tideworks routes and saved ghosts after reload. Use `TIDE_ONLY=1 npm run test:ruins` or `BELL_ONLY=1 npm run test:ruins` to isolate either section. Use `REVIEW=arms SHOTS=artifacts/ruins/review npm run test:ruins` on the dev server for synchronized front, side, overhead and gameplay views.

Run `npm run test:climbing` against the running server to check both routes, camera orbit, rig comparison, a drop, touch input and a simulated gamepad. Inspect `artifacts/climbing/` and `artifacts/parkour/pad-explorer-*.png`.

Run `npm run test:passages` for the five-section route, reversing, orbiting, steering, braking, retrying and touch controls. Use `SHOTS=artifacts/passages node tools/yard-video.mjs passages passages-detail` to record an uninterrupted run and a closer take with pauses, braking and a change of direction. Inspect the screenshots and video in `artifacts/passages/`.

Run `node tools/pose-review.mjs` with Chrome and FFmpeg installed to record `artifacts/walking/poses/review.mp4`. The recording shows the standing weight shift and glances, a [high drop](http://127.0.0.1:5190/?start=hard), a [trampoline jump](http://127.0.0.1:5190/?start=trampolines), a [precision landing](http://127.0.0.1:5190/?start=precision) and an [aircraft bailout](http://127.0.0.1:5190/?start=aerobatics) through parachute deployment.

See [source credits and licenses](THIRD_PARTY.md) and the [sandbox integration guide](.agents/skills/engine-sandbox/SKILL.md).
