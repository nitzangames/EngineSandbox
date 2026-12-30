# Animation refine pass, 2026-12-29

Slow-motion review of 95 captured routes (928 frame sheets, every tick measured) against commit ea3c0f5. Pose only: root paths, speeds, durations and collision stay identical.

## Must not change
- Leg motion of steady walk, jog and run (leg tracks from 914c1e7). `tests/gait-legs.test.js` guards them.
- The wrist-to-hand joint work and finger poses, apart from real defects named below.
- The lazy vault's style (40337af, ea3c0f5).
- Simulation: player position, velocity, timing, collision, shots, camera.

## Tasks, most visible first. Ids refer to the review reports (A gaits ... M vehicles)
1. **Gate tool.** Joints-only capture and a change report, so every later task proves what it changed and what it did not.
2. **Snaps.** No limb may teleport: hang catch shoe clamped to the lip strip (F, t66), ledge-to-ledge legs tested against the departure lip (F, t188), wall pose hiding the kick-off (G1), armed standing jump squat flash (L2), backpedal release (B2), roll forearm spin (D4), beam-jump flight to walk (I2), climb to wall-pull knee and elbow side (H3), landing after a bar release (J4).
3. **Ground transitions.** False about-turn when run is released in a curve or a gentle steer (A1, I3), sprint reversal plant (A2), sprint stop with the lean before the feet stop and arms that settle (A3), starts without the crouch and with driving arms (A4), stepping shoes lifted when settling (B3).
4. **Feet and hips on terrain.** Stair shoe seating (B1), hip drop eased in and limited on flat ground (B4, E3), take-off skate (J5), climb exit step (H2).
5. **Jump arms and flight.** Arms that drive, trail and prepare one after the other (C1), scaled down for a step-up (E4); flight that keeps moving for its whole length on jumps, drops, trampolines, bar releases and wall exits (C2, D1, J3, G2).
6. **Landings.** Legs that reach before contact and give on it, a crouch that keeps travelling and stands up in sequence, running landings that keep their stride, a stumble that pitches forward (D2, D3, D5, C5, G4).
7. **Walls and climbing.** Planted wall steps (G3), corner reach (G5), soft leg-reach limit (H1), asymmetric rests (H4), staggered entries with a dip (H5).
8. **Catches, mantles, hangs.** One hand then the other (F3), arms down after the push (F4), legs that swing with the body (F5).
9. **Vaults.** Free arm that balances (E1), legs that keep moving and never lock (E2), kong arms and trail knee (E5).
10. **Rides, beam, passages.** Living hangs on zip, wheel and bar (J1), rope climb with clamped feet and reaching arms (J2), beam walk with working arms and lowered eyes (C4, I5), duck arm (I1), planted sidesteps (I4).
11. **Weapons.** Continuous hip-to-back transfers (K1), port arms driven by a smoothed gait (K2), readable reloads (K3), one-hand pistol sprint (K4), launcher on the shoulder (K5), pistol draw close to the hip (C3).
12. **Hits, deaths, cover.** Visible flinch with hips and knees (L1), falls that use the direction and speed of the body (L3, L4), rear shoe steps under when aiming from a kneel (L5).
13. **Doors and vehicles.** Bent-arm door pull (M1), push elbows (M4), blended hand-over to the vehicle rig (M2), seat hand on the right side (M3), climb-in arms (M5).
14. **Idle and sprint arms.** Visible breathing and sway (B5), sprint arm swing centred with the elbow in (A5, arm tracks only).

## Done when
Every task's gate report shows only its own routes changed, root paths identical, no new pop, slide or self-contact. The full suite passes. One opus review of the branch. A before/after page.
