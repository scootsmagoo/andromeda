# Andromeda

A space exploration game in the browser, set in a full-size recreation of the Andromeda galaxy (M31). Pick any star on the map, warp there, fly down to a planet or moon, land, and walk around. There are no loading screens along the way.

About 86 billion stars have an address you can visit. None of them are stored: every star, planet, mountain, tree and creature is worked out from a seed when you arrive, and is the same for everyone.

## Run it

```sh
npm install
npm run dev
```

Then open the address it prints. You need a desktop browser with WebGL 2 and hardware acceleration, a mouse and a keyboard.

| Command | What it does |
| --- | --- |
| `npm run build` | Type check, then a static site in `dist/` |
| `npm run build:single` | The whole game as one HTML file in `dist-single/` |
| `npm test` | Checks that the galaxy, systems and terrain are deterministic and sane |

## Controls

| In the ship | | On foot | |
| --- | --- | --- | --- |
| Mouse | Steer | W A S D | Walk |
| W, S | Faster, slower | Shift | Run |
| A, D | Roll | Space | Jump, then hold for the jetpack |
| Space, C | Rise, sink | E | Board, read a monolith |
| Shift | Boost | R | Call the ship over |
| T, Tab | Target what you see, next world | F | Scan |
| J | Pulse drive to the target | H | Lamp |
| L | Land or take off | U | Hide the display |
| V | Cockpit or chase view | Esc | Pause, settings, discoveries |
| M | Galaxy map and warp | | |

You cannot crash. Speed follows altitude, so the ship slows itself as you approach the ground.

## How it works

- **Scale.** Worlds and orbits are about a tenth of real size, so trips take seconds or minutes. Distances between stars are real light years.
- **Galaxy** (`src/universe`). A density model of M31 is cut into 10 light year sectors. Hashing a sector's coordinates gives its stars, and hashing a star gives its planets.
- **Precision** (`src/render/world.ts`). Positions are doubles. The camera stays at the origin and everything is drawn relative to it, with a logarithmic depth buffer.
- **Planets** (`src/render/planet.ts`, `src/workers`). A cube-sphere quadtree of terrain chunks built in web workers. The same height function drives physics.
- **Air, sea and clouds** (`src/render/shaders/composite.ts`). Drawn from the depth buffer after the scene, with one set of formulas from orbit down to the beach.
- **Night sky** (`src/render/shaders/galaxy.ts`). The real galaxy model ray marched from wherever you are. Nearby stars in the sky are the ones on the map.
- **Ship, plants, creatures and sound.** All made in code. There are no asset files.

## Automated playtest

`tools/playtest.mjs` flies the whole trip headlessly and saves screenshots, and `tools/looks.mjs` takes stills of any kind of world. Both need Playwright available to Node:

```sh
npm run dev
SHOTS=shots node tools/shot.mjs tools/playtest.mjs
SHOTS=shots node tools/shot.mjs tools/looks.mjs terran:3:0.5:0 ice:200:0.3:0:1:peak
```
