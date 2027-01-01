# Animation fixes from the January 1 video review

Start with the **lazy vault wrist** and **plane door release**. Both are visible in the right-hand After panel and have a smoother path in Before. Check the weight shift into cover next. The remaining observations also occur in Before or concern the camera.

## Evidence and reproduction

The source is `~/Downloads/animation-before-after.mp4`. The local viewer at `~/Downloads/animation-after-review.html` contains 206 synchronized frame pairs across the 11 findings. Select a move, press **←** or **→** to step one frame, or use **Loop 0.1×**. Both files stay outside Git.

The review covered one normal-speed take of all 78 moves. Times refer to the first normal-speed take. Frame numbers are zero-based across the entire 60 fps MP4. Match the **event** when replaying a route in the sandbox. The edited movie and the simulation use different frame numbering.

The code references below were checked at `4fd30a7`. The exact build in the video is unverified. Reproduce each symptom on current `main` before changing it. The routes in [animation-review.mjs](../tools/animation-review.mjs) let a fresh clone reproduce the actions without the video. The file and function names below are starting points for investigation.

## More visible in After

### 1. Lazy vault • move 33 • `vault-lazy`

**04:34.883 · frames 16491–16496.** Watch the supporting right hand on screen left. As the elbow moves outward, the fingers swing inward almost perpendicular to the forearm in 16493–16494. They drop down again in 16495. Before lifts the fingers away in one arc.

- Inspect [vaultPose.js](../src/walking/vaultPose.js) where `plantHand` calls `orientPalm` and the lazy branch of `pose` brings in `balance(1, …)`. The lazy vault skips the usual `peel` wrist limit. Compare both solves during their overlap before changing a shared limit.
- **Pass when** the palm holds still under load, the shoulder carries the release, the elbow bends on its hinge and the forearm turns smoothly as the fingers clear the rail. Preserve the tuned free arm and leg path. Check the speed and safety vaults for regressions.

### 2. Plane entry • move 78 • `airplane`

**10:52.400 · frames 39138–39151.** Follow the watch against the moving black handle. The hand reaches it at 39142, drops below it by 39144 and appears to sink into the door at the red stripe by 39149.

- In [aircraftEntry.js](../src/art/aircraftEntry.js), compare the outer hand's `latch`, `latchGrip`, plane clearance offset and `brace` against `positionDoor`. The code deliberately releases the swinging door to clear the face. Check whether the hand starts moving down while the fingers still grip.
- **Pass when** the palm tracks the moving handle through the pull, opens on release and clears the panel before moving toward the post. Keep the door and face visible in the same shot. Check exit and helicopter entry too.

### 3. Entering low cover • move 71 • `cover`

**09:53.317 · frames 35596–35604.** The hips appear seated behind both feet. The trailing foot sweeps back in 35600–35604 while the hips stay nearly level. The kneel reads as weightless. Confirm in profile because the camera is turning.

- Inspect `brace` in [coverPose.js](../src/walking/coverPose.js) and, for a dash into cover, the preceding `rush` pose. Compare pelvis height, the two shoe anchors and the start of the rear step.
- **Pass when** the front foot supports the body as the rear leg steps back and the hips settle into the kneel. Check both directions, a pause, a side-step reversal and the rise to blind fire. Keep the feet from crossing.

## Visible in both versions

| Move and route | Evidence in the MP4 | Where to look and what should change |
| --- | --- | --- |
| 10 · Shoulder roll · `roll` | **01:04.033** · 3842–3848. The far shoe looks flat as it slides left across a floor seam by more than a shoe length. | Follow the first recovery step out of `rollPose` in [parkourPose.js](../src/walking/parkourPose.js) into [pose.js](../src/walking/pose.js). Track the loaded heel and toe in world space. Keep the contact point fixed until push-off or visibly lift the foot. |
| 13 · Kong vault · `vault-kong` | **01:24.750** · 5084–5088. On landing, the rifle separates from the back in 5085 while both hands are forward. A gap remains in 5086. | Check the automatic draw after the second obstacle with a rifle equipped. The hand should reach the grip before the rifle moves free. See the shared check below. |
| 30 · Car exit · `cars` | **04:10.817** · 15048–15053. Fingers disappear behind the red sill and reappear outside at the handle. **Possible clipping** from one angle. | In [carEntry.js](../src/art/carEntry.js), inspect the outer hand between `pull`, `brace` and `latch` on exit. Verify from above and outside with the door rendered. Change the path only if the fingers cross the window or panel. |
| 61 · Climb over the top · `climb-top` | **08:25.567** · 30330–30337. The lower shoe moves back almost a shoe length between 30333 and 30334, then hardly moves. | Compare the last yellow foothold in `explorerFoot` with the first pull-up targets in `climb` in [vaultPose.js](../src/walking/vaultPose.js). Keep the toe on the hold through push-off and carry its position and velocity into the swing. |
| 75 · Launcher draw · `rocket` | **10:26.833** · 37608–37612. During the redraw the launcher leaves the back before the hand catches it. Daylight is visible at 37610. | Check the second holster toggle. The launcher should stay supported throughout the draw and reverse smoothly when stowed. |
| 76 · Pistol reload · `pistol` | **10:34.617** · 38075–38078. A magazine grows out of an empty palm in midair. **Low priority** for the blockout. | Check `frame.tokenSize` in [carryPose.js](../src/walking/carryPose.js) and refill scaling in [rangeView.js](../src/walking/rangeView.js). If a visible pickup is intended, reveal it at the belt and keep it full size until insertion. |

**Shared check for moves 13 and 75.** In [carryPose.js](../src/walking/carryPose.js), compare the sling motion in `transfer` with `reachBy` and `contact` in `solve`. Record the grip socket, palm and weapon relative to the back each tick. Confirm a continuous handoff in both directions without forcing a bent wrist. Check the automatic draw after traversal and a manual draw on each shoulder.

## Camera obstructions

| Move and route | Evidence in the MP4 | Verification |
| --- | --- | --- |
| 48 · Kick between walls · `kick-shaft` | **06:40.067** · 24004–24020. A dark wall hides nearly the whole character for about 0.28 seconds. | Keep the foot contact, push and transfer to the opposite wall in view. |
| 53 · Stumbling on landing · `stumble` | **07:21.833** · 26510–26512. A green pillar hides the character at takeoff. | Keep the departure edge, takeoff and first landing step visible. |

First compare the recorded angle with the live follow camera. If only the recording is blocked, adjust the capture angle. If gameplay is blocked too, inspect camera clearance and `passageArt.update` in [main.js](../src/walking/main.js). Preserve collision geometry. The hidden poses need a clear view before they can be judged.

## Capture and verify

Run `npm run dev` from the repository root. In another terminal, capture the affected routes before editing. This example covers the first three. Substitute any route names above and use the same list for both runs. The movie encoder uses FFmpeg.

```sh
DENSE=1 SLOWMO=4 VIDEO_LABEL=Baseline SHOTS=artifacts/after-review/base \
  node tools/animation-review.mjs vault-lazy airplane cover

# After the changes
DENSE=1 SLOWMO=4 VIDEO_LABEL=Candidate SHOTS=artifacts/after-review/candidate \
  node tools/animation-review.mjs vault-lazy airplane cover
node tools/motion-metrics.mjs --changed artifacts/after-review/base artifacts/after-review/candidate
npm test
```

- Inspect the normal-speed movie and step through `<route>-slow.mp4`, which includes every captured tick. The standard sheets can skip the two frames that reveal a pop. Use [the four-camera review](../docs/MOVEMENT_REFERENCE.md#review-the-same-motion-from-four-angles) for gameplay, front, side and overhead views. Vehicle witness views can isolate the body, so also capture the moving door with the hand.
- Check entry, contact, pauses, reversals and release with real keyboard and mouse input. Compare arm mechanics against the approved Passages squeeze and cliff ledge. Preserve the fixed-step gameplay path, collision, weapon timing and existing test limits.
- For each finding, report whether it reproduced, what changed and which matched frames show the result. Keep uncertain or obscured cases open until the view resolves them.
