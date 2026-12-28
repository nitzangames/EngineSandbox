# Engine Sandbox

[**Play in your browser**](https://nitzan.games/engine-sandbox) · [Practice guide](GUIDE.md) · [Movement reference](docs/MOVEMENT_REFERENCE.md)

Engine Sandbox is a third-person character controller playground built with JavaScript and Three.js. Four movement profiles share the same simulation, animation system and cast of 45 characters. Try a rooftop vault, hang from a moving platform, drive across town or shoot from cover.

[![Choose Adventure, Shooter, Explorer or Cover in Engine Sandbox](public/preview.jpg)](https://nitzan.games/engine-sandbox)

## Pick a controller

| Controller | Where you start | First move |
| --- | --- | --- |
| [Adventure](https://nitzan.games/engine-sandbox/walking?start=playground&character=hana) | Rooftop Yard | Sprint down the middle lane with **Shift + W**. Tap **Space** at the stripe to vault the rail. |
| [Shooter](https://nitzan.games/engine-sandbox/walking?start=world&character=bram) | Free roam | Pick a weapon and aim on the move, or press **E** beside the red hatchback to drive to the airfield. |
| [Explorer](https://nitzan.games/engine-sandbox/walking?start=ruins) | Cliffside Ruins | Hold **W** to squeeze through the Sun gate. Follow the gold arrows to the first ledge. |
| [Cover](https://nitzan.games/engine-sandbox/walking?start=cover&character=mira) | Cover range | Tap **E** to take cover, hold the right mouse button to peek and left-click to fire. |

**WASD** moves relative to the camera. Drag to look around. **Shift** sprints, **Space** jumps or climbs, and **C** crouches or slides. On a gamepad, use the left stick to move, the right stick to look and **A / ×** to jump. Touchscreens get an on-screen stick and action buttons.

Choose **Character** to swap runners, **Controls** for the current bindings or **← Controllers** to switch sandboxes. For a timed run, try [Rooftops](https://nitzan.games/engine-sandbox/parkour).

## Games built with this engine

[Grand Total Anarchy](https://gta.nitzan.games/) · [The Pit](https://nitzan.games/play/the-pit) · [Red vs Blue Rumble](https://nitzan.games/play/red-vs-blue-rumble) · [Squall Blitz: Battle Royale](https://nitzan.games/play/squall-drop) · [One Tap Town](https://nitzan.games/play/one-tap-town)

## Run locally

Use Node.js 22.12 or newer, npm and a WebGL 2 browser. The repository includes the character models and motion clips.

```sh
git clone https://github.com/nitzangames/EngineSandbox.git
cd EngineSandbox
npm ci
npm run dev
```

Open the [local picker](http://127.0.0.1:5190/engine-sandbox/) or [Walking Studio](http://127.0.0.1:5190/). The [practice guide](GUIDE.md) has local links to individual drills, [gamepad bindings](GUIDE.md#gamepad-controls) and [verification steps](GUIDE.md#verify).

## How movement works

- [Walking Studio](src/walking/main.js) reads input and chooses the profile and practice scene. The [picker](engine-sandbox/index.html) links straight to those scenes.
- [Walker state](src/walking/walkerData.js) and the [controller](src/walking/controller.js) advance movement at a fixed timestep. The simulation is independent of the DOM and Three.js.
- [Traversal](src/walking/traversal.js) and [cover](src/walking/cover.js) use scene geometry to find reachable edges and wall faces. The [pose system](src/walking/pose.js) animates the character from interpolated state.

See the [integration guide](.agents/skills/engine-sandbox/SKILL.md), [parkour implementation notes](.agents/skills/parkour-character-controller/SKILL.md) and [character guide](tools/runner/README.md).

## Test and build

Run `npm test` for the simulation suite. With the dev server running and Chrome installed, use `npm run test:controllers` for the four launch paths and `npm run test:browser` for movement, collision, vehicles and flight.

- `npm run build` produces a root-hosted version in `dist/` with Walking Studio at the homepage.
- `npm run build:site` produces the shareable version in `dist-site/`. Mount that folder at `/engine-sandbox/` and serve each directory's `index.html`. The controller picker is the homepage for this build.

[Source credits and licenses](THIRD_PARTY.md) · [Third-party notices](public/THIRD-PARTY-NOTICES.txt)
