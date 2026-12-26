# Andromeda

A space exploration game in the browser, set in a full-size recreation of the Andromeda galaxy (M31). Pick any star on the map, warp there, fly down to a planet or moon, land, and walk around. There are no loading screens along the way.

Press N for a list of everywhere people live, pick one, and the ship flies you there. Trade goods, haul freight, carry passengers, smuggle past patrols, and join one of six groups.

You are Claude, an android with a ship. Five peoples share the galaxy with you: they fly their own ships, build stations you can dock at and cities you can land in, and each has a capital world that is one single city from pole to pole.

About 86 billion stars have an address you can visit. None of them are stored: every star, planet, city, station, mountain, tree and creature is worked out from a seed when you arrive, and is the same for everyone.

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
| Space, C | Rise, sink | E | Board, talk, read a monolith |
| Shift | Boost | R | Call the ship over |
| T, Tab | Target what you see, next world, station or city | F | Scan |
| J | Pulse drive to the target | H | Lamp |
| N | Places: the list, and a ride there | B | Market, contracts and cargo |
| X | Throw illegal cargo overboard | | |
| L | Land, dock or take off | V | First or third person |
| V | Cockpit or chase view | G | Wave |
| G | Hail a station or ship | U | Hide the display |
| M | Galaxy map and warp | Esc | Pause, settings, discoveries |

You cannot crash. Speed follows altitude, so the ship slows itself as you approach the ground.

## How it works

- **Scale.** Worlds and orbits are about a tenth of real size, so trips take seconds or minutes. Distances between stars are real light years.
- **Galaxy** (`src/universe`). A density model of M31 is cut into 10 light year sectors. Hashing a sector's coordinates gives its stars, and hashing a star gives its planets.
- **Peoples** (`src/universe/civ.ts`). Who holds which stars, where the capitals are, and which systems get stations and cities. The map colours their territory. Most of the galaxy belongs to nobody.
- **Precision** (`src/render/world.ts`). Positions are doubles. The camera stays at the origin and everything is drawn relative to it, with a logarithmic depth buffer.
- **Planets** (`src/render/planet.ts`, `src/workers`). A cube-sphere quadtree of terrain chunks built in web workers. The same height function drives physics.
- **Air, sea and clouds** (`src/render/shaders/composite.ts`). Drawn from the depth buffer after the scene, with one set of formulas from orbit down to the beach.
- **Night sky** (`src/render/shaders/galaxy.ts`). The real galaxy model ray marched from wherever you are. Nearby stars in the sky are the ones on the map.
- **Cities** (`src/universe/citylayout.ts`, `src/render/city*.ts`). A street grid over the whole planet decides every block. The ground shader paints the same plan from orbit that is built in 3D as you come down, and you collide with those buildings.
- **Stations and ships** (`src/render/station*.ts`, `hulls.ts`, `traffic.ts`). Built from kits of parts in each people's style.
- **Traffic** (`src/render/traffic.ts`, `traffic-lanes.ts`). Ships near you think for themselves. The thousands further off are placed on their lanes by the clock alone, and swap over as they come close.
- **Economy** (`src/universe/trade.ts`, `src/game/dealings.ts`). Prices, stock and contract boards are functions of a port's seed and the time played, nudged by what you buy and sell. Everything you own is in the save.
- **Wildlife** (`src/render/life*.ts`). Each living world gets its own species: herds, hunters, flyers and swimmers, with bodies and gaits grown from the seed.
- **On foot** (`src/game/walker.ts`, `footing.ts`). One walker works on planets, rooftops and station decks.
- **Ship, plants, creatures and sound.** All made in code. There are no asset files.

## Automated playtest

`tools/playtest.mjs` flies the whole trip headlessly and saves screenshots, `tools/civil.mjs` docks at a station and visits a city and a city world, and `tools/looks.mjs` takes stills of any kind of world. They need Playwright available to Node:

```sh
npm run dev
SHOTS=shots node tools/shot.mjs tools/playtest.mjs
SHOTS=shots node tools/shot.mjs tools/civil.mjs dock city world
SHOTS=shots node tools/shot.mjs tools/trade.mjs work law city far
SHOTS=shots node tools/shot.mjs tools/traffic.mjs
SHOTS=shots node tools/shot.mjs tools/looks.mjs terran:3:0.5:0 ice:200:0.3:0:1:peak
```
