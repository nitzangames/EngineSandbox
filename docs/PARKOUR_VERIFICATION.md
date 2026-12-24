# Breakwater verification, 11 December 2026

The [run guide](../README.md#breakwater-rooftop-run) has the controls, test commands and entry points. The [parkour skill](../.agents/skills/parkour-character-controller/SKILL.md) maps those checks to the controller. The local video is an uninterrupted game canvas capture at 1360 × 820 and 30 fps. Its timer, instructions and controls live in the browser overlay, so use the screenshots to inspect those.

## Evidence

- The Vite production build passed. Vite still warns about the size of the harbor bundle.
- All 95 tests passed. The chase test completed the original layout and 250 seeds, then replayed each input tape through the fixed-step controller and compared the entire trial state. The straight route collected seven rings. A different approach is needed for the ring on the right.
- In Chrome, the scripted keyboard run started from spawn, collected eight rings, scored 11,223 flow and finished in 32.43 seconds with zero retries. Playback matched the final position, time, penalty, pickups and score. The browser script reads the current obstacle to time keyboard inputs. The controls were automated.
- The seed 6 chase finished in 34.75 seconds. A separate idle run verified capture by the drone. The checks also cover orbit, checkpoint retry, full restart, mode changes, ghost playback, course shuffle and touch controls.
- Fourteen practice routes ran in the browser with the studio and comparison rigs. The older walking review also completed, including the stair and ramp route, vault, mantle, slide and platform catches. The new mesh tests measured maximum wrist distance from the bar centerline of 17 mm on both rigs during full grip. Maximum absolute roll support errors in the sampled interval were 11 mm for the studio walker and 14 mm for the comparison rig.
- Inspected the practice poses and the rooftop approach, swing, ascent, roll, finish, ghost and phone layouts. The camera pitches down before the final drop. The previous framing cut off the runner at the waist. A cyan rim keeps the ghost readable against the roof.

## Frame timing and scope

The rooftop run sampled 1,946 browser frames. After discarding the first 30, the mean frame interval was 16.67 ms, the 95th percentile was 16.8 ms and the longest was 16.8 ms. Camera distance stayed between 4.30 m and 4.58 m on this run. The separate harbor WebGPU regression passed 13 routes and the scenery obstruction check. Its 3,762 frame sample averaged 16.81 ms and included a 516.7 ms worst frame. These observations are specific to this machine and run.

The course combines fixed modules, axis-aligned faces and horizontal bars. It does not test arbitrary curved ledges or moving platforms. Special actions combine procedural poses with existing licensed locomotion assets. Minor mesh intersections remain possible during transitions. Browser storage is local to the origin and replay tapes are limited to five minutes. A single chase and the simulated seed sample do not establish every possible course or input combination.

## Automatic traversal, 12 December 2026

The studio and rooftop game now use movement and geometry to select grips. The automated keyboard routes use no grip key. All 98 tests and the production build passed, including a check that running past a wall on level ground stays grounded. The 14 practice drills and the walking studio review passed. The phone test crossed the wall run and caught the high lip on seed 1 with the stick held, then tapped Jump to pull up.

The new full run collected eight rings with zero retries, 11,222 flow and a time of 32.45 seconds. Replay matched the finish. Across 1,947 sampled frames, the mean after warmup was 16.67 ms and the longest frame after warmup was 16.8 ms. Inspected the wall run, bar swing, high grip, touch controls and finish. The separate 13 harbor checks and obstruction test passed. That scene averaged 16.80 ms and had a 500 ms worst frame.

## Automatic wall finish, 12 December 2026

Holding forward now carries the runner through the grip and onto the roof. The [wall drill](http://127.0.0.1:5190/walking/?start=vertical) tests a continuous ascent and a second ascent with a deliberate hang. Both use movement alone. The phone test crossed the wall run and high wall on seed 1 with one continuous push on the stick. The keyboard course finished in 32.28 seconds with eight rings, 11,236 flow and zero retries. Playback matched. The 1,937 sampled frames averaged 16.67 ms after warmup with a 16.8 ms maximum.

All 101 tests passed, including side approaches, blocked pull-ups, lowering, dropping and playback of the previous manual control scheme. The production build, 14 drills, studio review, 13 harbor routes and camera and obstruction checks passed. The harbor averaged 16.82 ms per frame with a 499.9 ms maximum.

## Player-controlled swing, 12 December 2026

In the [bar drill](http://127.0.0.1:5190/walking/?start=swing), the keyboard test held the initial jump key through the catch and waited for the runner to come to rest. It then pulled back with S, pushed forward with W and pressed Space on the upswing to cross the gap. The touch test repeated this from a dead hang on seed 2. The half-speed check followed the runner through both turning points. During full grip on both rigs, the measured wrist positions stayed within 0.03 mm of the overhand grip targets. Minimum sampled head clearance was 80 mm for the studio walker and 24 mm for the comparison rig.

The build and 104 tests passed. Cases include 30 seconds of continuous pumping, release in either direction, early and late misses, a deliberate drop and playback of older recordings. The full keyboard route finished in 32.16 seconds with eight rings, 11,245 flow and zero retries. Playback matched. Across 1,926 samples the mean interval after warmup was 16.70 ms. The longest frame took 66.7 ms during the wall climb. The seed 6 chase finished in 38.31 seconds with eight rings and zero retries, with a maximum frame interval of 16.8 ms after warmup.

## Balance beam landings, 12 December 2026

The [balance drill](http://127.0.0.1:5190/walking/?start=balance) now carries a moving jump straight into a balance walk. The [local recording](../artifacts/parkour/beam-landing.mp4) tracks a sprint, jump and crossing with forward held. All 143 grounded beam samples maintained 1.32 m/s. The half-speed jog check also verified stopping and resuming on the beam. Short blocks and heavy landings retained their braking.

The production build and 106 tests passed. The keyboard route included a jump onto the beam and finished in 31.88 seconds with eight rings and zero retries. Playback matched. Across 1,914 frames the mean interval after warmup was 16.67 ms with a 16.8 ms maximum. The seed 6 chase finished in 35.46 seconds with eight rings. The separate harbor run averaged 16.82 ms per frame with a 483.3 ms maximum.

## Linked jumps and precision landings, 12 December 2026

The [jump comparison](../artifacts/parkour/jump-comparison.mp4) pairs two uncut side views at normal speed. Each keyboard run starts on the open grid, links a pair of jumps, makes a single sprint jump and finishes with a standing jump. The game selects the push foot from the approach stride. The live inputs vary slightly in timing.

In the fixed-step comparison, pressing jump again four ticks before touchdown reduced the time between landing and the next takeoff from 21 ticks to eight at 60 Hz. The [linked jumps recording](../artifacts/parkour/linked-jumps.mp4) shows the two gaps and the short middle deck. Tests cover three approaches and three press timings, an early press, cancellation, a reversal and the [previous movement rules](http://127.0.0.1:5190/parkour/?v=10).

The [precision recording](../artifacts/parkour/precision-landing.mp4) shows the stop on a 64 cm wide block. During the first 17 contact ticks the largest measured gap under either shoe was 3.5 mm on the studio runner and 3.0 mm on the Anima walker. Both rigs also passed a rail catch during jump preparation. The floor check runs after blending the jump into the vault.

The build, 128 tests and 21 practice drills passed. The walking review, mobile inputs and rooftop replay passed. The seed 1 wall run collected eight rings in 31.07 seconds. Both strafe directions and two jump-to-vault approaches were checked again in the running game after the final pose changes.

## Landing input window, 12 December 2026

The [linked jumps](http://127.0.0.1:5190/walking/?start=rebound) and [precision](http://127.0.0.1:5190/walking/?start=precision) drills now show a gold cue throughout the descent and on the middle deck. Sprint at the stripe and tap a second time during the cue. Keep holding forward. The [version 11 course](http://127.0.0.1:5190/parkour/?v=11) retains the previous timing and records.

At 60 Hz, the regression test starts the first jump 1.76 m past the origin and varies the second press by one tick per run. Both drills reached the final deck with exactly two impulses on all 36 timings, from 16 ticks before contact to 19 ticks after. The running push took at most eight ticks from contact or the press, whichever came later. The precision block still brakes and uses a two-foot push of up to 15 ticks. The test for walking off the side of the stair landing also passed.

The build and 130 tests passed. Chrome cleared both drills with early and grounded taps, including a press during the precision landing. Holding Space produced a single jump. Touch emulation cleared both drills with the movement stick held. The seed 1 wall run took 31.08 seconds with eight rings and 11,333 points. Replay matched the time, score, pickups, penalty and final position. The mean frame interval was 16.68 ms and the longest was 33.4 ms.

## Air control and Precision Gardens, 12 December 2026

The [four-jump drill](http://127.0.0.1:5190/walking/?start=gardens) and [uncut keyboard recording](../artifacts/parkour/precision-gardens.mp4) show both lateral corrections, braking and the push from the short block. The fixed-step tests repeat the crossing with five different input timings. Skinned contact checks cover the studio and comparison rigs.

From the first airborne sample of a level sprint jump, holding forward covered 3.14 m. Pulling back immediately covered 1.93 m. Holding forward and right moved the runner 1.08 m sideways, compared with 0.035 m in version 12. The peak stayed at 0.384 m and all runs returned to the floor after 33 more simulation ticks.

The production build, 134 tests, 24 keyboard drills and walking review passed. The seed 1 wall route finished in 31.07 seconds with eight rings and 11,334 points. Replay matched the finish. The mean frame interval was 16.67 ms with a 16.8 ms peak after warmup. A version 12 test recording played through the menu on the previous route and stayed separate from versions 11 and 13. The separate harbor review passed and had a 499.9 ms worst frame.

## Starts, stops and pivots, 12 December 2026

The [Footwork drill](http://127.0.0.1:5190/walking/?start=footwork) starts on the open grid. The [side-by-side video](../artifacts/parkour/footwork-comparison.mp4) pairs two live keyboard and mouse runs with the same controls and camera sequence. The cut between views trims idle time. Both runs play at normal speed, with slight differences in the timing of mouse drags. The [current run](../artifacts/parkour/footwork.mp4) is uncut.

For each pace, start from rest facing forward, hold for 90 simulation ticks and release both pace and movement. Count ticks at 60 Hz to the speed cap and back to zero. Distances come from the simulated root on level ground.

| Measure | v9 | v10 |
| --- | ---: | ---: |
| Time to 2.75 m/s | 0.75 s | 0.42 s |
| Jog stopping distance | 0.76 m | 0.36 m |
| Time to 5.7 m/s | 0.78 s | 0.58 s |
| Sprint stopping distance | 2.13 m | 1.18 m |
| Sprint stopping time | 0.88 s | 0.50 s |

The two-rig regression test releases the sprint at eight different points in the stride, then checks a 2.8 radian turn in each direction. The supporting toe moved at most 0.8 mm on the studio runner and 3.5 mm on the Anima walker during a step. The earlier [v9 course](http://127.0.0.1:5190/parkour/?v=9) uses its original movement rules and ghost storage.

The production build, 125 tests, walking review and all 20 practice drills passed. Four timed drills needed a rerun after screenshot capture delayed the next input or observation. The review now saves those frames asynchronously. The seed 1 wall route finished in 31.08 seconds with all eight rings. The keyboard, replay and mobile checks passed.

## Beam guidance and corner approaches, 12 December 2026

In Chrome, a 210 ms D press while jogging forward on the [balance beam](http://127.0.0.1:5190/walking/?start=balance) previously took the runner off the deck. On the same approach the runner stayed at 2.1 m and returned to the centre. The [keyboard recording](../artifacts/parkour/guided-beam.mp4) includes a diagonal correction, a brief sideways step and a run off the far end. A separate test held the stick sideways until the runner stepped off. Portrait screenshots were checked at 393 × 852 with touch emulation.

The [edge climb](../artifacts/parkour/edge-climb.mp4) starts 9 cm inside the right end of a 2.69 m wall and finishes 42 cm inside the end. Tests also cover the opposite end, an interrupted shimmy, a jump across a gap, and obstruction of the shifted landing. The [practice drill](http://127.0.0.1:5190/walking/?start=vertical) uses the same controller as the rooftops.

The production build, 121 tests, walking review and 19 practice drills passed. The seed 1 wall route finished in 31.23 seconds with all eight rings. Keyboard replay and touch checks passed. Previous course times and ghosts remain available with `v=8`.

## Wall climb and balance transitions, 12 December 2026

The [climb comparison](../artifacts/parkour/climb-comparison.mp4) uses the same side camera, start and sprint input. Both runs entered the wall at sample 72. The runner reached the deck at sample 183 in the new run and 212 in the previous run, about 0.48 s earlier at 60 Hz. The two ankle plants and the two grips each have a 12 mm drift limit during their supported frames on both rigs. The skin check counts penetration below the lip so the hands can travel over it.

The [beam recording](../artifacts/parkour/narrow-beam.mp4) shows a running jump onto the 23 cm beam and the return to a sprint. The practice and rooftop decks share a surface recipe. Checks cover the width, side support, hips at touchdown, arm motion and all three walking speeds. The [open floor recording](../artifacts/parkour/run-strafe-jump.mp4) covers sprint, strafe, sprint and jump.

The build, 119 tests, walking review, 17 keyboard drills and touch review passed. The seed 1 wall course finished in 31.23 seconds with eight rings, 11,321 flow and zero retries. Chrome also played back the input tape. Use `v=7` with the same seed, mode and wall option to access the previous course and records.

## Alternating wall jumps, 12 December 2026

The [studio crossing](http://127.0.0.1:5190/walking/?start=walls) and [rooftop crossing](http://127.0.0.1:5190/parkour/?seed=1&walls=1) use two manual kicks across a 3.17 m opening. The [studio recording](../artifacts/parkour/wall-jumps.mp4) and [rooftop recording](../artifacts/parkour/rooftop-walls.mp4) show normal-speed keyboard runs. The touchscreen check held the stick forward through the two taps and the following high climb.

Both rigs passed the mirrored foot and skin checks after easing the last part of the approach into the plant. Fixed-step tests covered taps between 0.14 and 0.56 seconds after attachment, a buffered tap before contact, a missed kick, a missing middle wall and a quarter turn of the course with all panel metadata removed. Holding Space after the first kick missed the crossing as intended. The half-speed keyboard run finished after a reset.

The build, 118 tests and 17 practice drills passed. All 251 wall layouts finished with eight rings and replayed in simulation. In Chrome the seed 1 run finished in 31.85 seconds with eight rings, 11,271 flow and zero retries. Playback matched. The mean frame time was 16.67 ms after warmup with a 16.8 ms maximum. The separate harbor test passed all 13 checks and averaged 16.86 ms with a 683.3 ms worst frame. These are local measurements.

## Faster sprint and three-bar crossing, 12 December 2026

The shared grid and rooftop controller reached 5.7 m/s in 47 simulation ticks from rest. The original sprint was 4.15 m/s. At full speed the gait advances 3.06 m per cycle. Maximum measured planted toe drift was 0.2 mm on the courier and 0.1 mm on the comparison rig.

The [practice recording](../artifacts/parkour/swing-chain.mp4) and [rooftop recording](../artifacts/parkour/rooftop-swings.mp4) show separate keyboard runs at normal speed. The rooftop run uses seed 2 and continues into a roll and wall run. The touchscreen check pumped from a dead hang on the first bar and released three times. Both rigs passed the wrist and head clearance checks. With the second pole removed or the player steering back, the runner missed the next catch.

The production build and 113 tests passed. All 251 layouts ran and replayed with straight inputs and again with the off-centre pickup. The initial eight-ring chase on seed 6 needed a retry after the drop. Increasing the runway before the next obstacle allowed time to finish rolling and steer back to the wall. The repeated browser run finished in 30.22 seconds with eight rings and zero retries. The standard keyboard route finished in 26.20 seconds with eight rings and zero retries, and its replay matched. Both runs averaged 16.67 ms per frame after warmup with a 16.8 ms maximum. These are local measurements. The separate harbor check averaged 16.82 ms with a 533.3 ms worst frame.
