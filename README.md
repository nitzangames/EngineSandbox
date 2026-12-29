# Engine Sandbox

[**Play in your browser**](https://nitzan.games/engine-sandbox) · [Practice guide](GUIDE.md) · [Movement reference](docs/MOVEMENT_REFERENCE.md)

Engine Sandbox is a third-person character controller playground built with JavaScript and Three.js. Four movement profiles share the same simulation, animation system and cast of 45 characters. Glide into a firefight, chain three different vaults, hang from a moving waterwheel or blind-fire from cover.

[![Choose Adventure, Shooter, Explorer or Cover in Engine Sandbox](public/preview.jpg)](https://nitzan.games/engine-sandbox)

## Pick a controller

| Controller | Where you start | First move |
| --- | --- | --- |
| [Adventure](https://nitzan.games/engine-sandbox/walking?start=canyon&play=1&character=hana) | Skyline Run | Sprint with **Shift + W** and tap **Space** at the first gold stripe to speed vault. |
| [Shooter](https://nitzan.games/engine-sandbox/walking?start=drop&character=bram) | Harbour Drop | Press **Space** to drop. Land in front of the rail, sprint with **Shift + W** and tap **Space** at the stripe. |
| [Explorer](https://nitzan.games/engine-sandbox/walking?start=ruins&play=1) | Sunspire Ruins | Hold **W** to squeeze through the Sun gate. Follow the gold arrows to the first ledge. |
| [Cover](https://nitzan.games/engine-sandbox/walking?start=squad&play=1&character=mira) | Market Square | Tap **E** to take cover, hold the right mouse button to peek and left-click to fire. |

Each course leads from the first move to the finish. Follow the gold markings and the on-screen cue. Use the checkpoint selector to repeat a section, or choose **Moves** for a single drill. **Moves → Full course** takes you back to the start with your current character. Checkmarks track the moves you perform with each controller in this tab. Use **½ speed** to study the animation.

Shooter starts with a firefight. In Cover, three defenders hold separate crates and peek to fire. Watch their overhead health bars and use the gaps between bursts to advance. Try [climbing a container](https://nitzan.games/engine-sandbox/walking?start=drop&line=climb&character=bram), [sliding under the shutter](https://nitzan.games/engine-sandbox/walking?start=drop&line=slide&character=bram) or [dashing between cover positions](https://nitzan.games/engine-sandbox/walking?start=cover&play=1&line=dash&character=mira). The cover practice range uses targets so you can rehearse at your own pace.

**WASD** moves relative to the camera. Drag to look around. **Shift** sprints, **Space** jumps or climbs, and **C** crouches or slides. On a gamepad, use the left stick to move, the right stick to look and **A / ×** to jump. Touchscreens get an on-screen stick and action buttons.

Choose **Character** to swap runners, **Controls** for the current bindings or **← Controllers** to switch sandboxes. For a timed run, try [Rooftops](https://nitzan.games/engine-sandbox/parkour). Vehicle and aircraft practice is available separately in [Free roam](https://nitzan.games/engine-sandbox/walking?start=world).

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
- The [move list](src/walking/showcase/moves.js) connects each action to its practice start. The [harbour layout](src/walking/showcase/quay.js) supplies the same geometry to the renderer, walker, shot tests and rival navigation.
- [Walker state](src/walking/walkerData.js) and the [controller](src/walking/controller.js) advance movement at a fixed timestep. The simulation is independent of the DOM and Three.js.
- [Traversal](src/walking/traversal.js) and [cover](src/walking/cover.js) use scene geometry to find reachable edges and wall faces. The [pose system](src/walking/pose.js) animates the character from interpolated state.

See the [integration guide](.agents/skills/engine-sandbox/SKILL.md), [parkour implementation notes](.agents/skills/parkour-character-controller/SKILL.md) and [character guide](tools/runner/README.md).

## Test and build

Run `npm test` for the simulation suite. With the dev server running and Chrome installed, use `npm run test:controllers` for the four launch paths and `npm run test:browser` for movement, collision, vehicles and flight.

- `npm run build` produces a root-hosted version in `dist/` with Walking Studio at the homepage.
- `npm run build:site` produces the shareable version in `dist-site/`. Mount that folder at `/engine-sandbox/` and serve each directory's `index.html`. The controller picker is the homepage for this build.

## License

Engine Sandbox is free to use in your own games, including commercial ones, under the [MIT License](LICENSE). That covers the code, the characters and the motion clips. Keep the copyright notice with your copy. Material from other projects keeps its own license, listed below.

[Source credits and licenses](THIRD_PARTY.md) · [Third-party notices](public/THIRD-PARTY-NOTICES.txt)
