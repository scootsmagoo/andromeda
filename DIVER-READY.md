# Under water: ready to merge at c4821df (branch wt-diver, local)

Swimming, the picture from inside, pressure, depth gauge and sound work. Sea life, plants, the floating ship and the sled come later on the same branch.

**Is somebody under water?** `walker.swimming` in the water at all; `walker.under` metres of water over the eyes (0 at the surface); `world.deep` metres of sea over the CAMERA (0 inland, above water, or in a sealed room). Sea level is planet radius: height 0. Feet are 1.35 m lower than the surface when floating.

**Solid things.** A Layer's `floor`, `ceiling`, `collide`, `blocked` are asked while swimming as on land, with negative heights. The sea itself is no longer a floor for the walker. Somebody swims while the floor is more than their depth down. Where the floor under them is within reach they rest their feet but still swim; ledges up to 1.35 m above the feet at the surface are climbed. Dry rooms: use an inside (`seal`), or whatever says the camera is in a sealed room; `world.deep` is then 0.

**Light.** Everything made with `patchLit` or LIT_PARS (`sunAt`, `skyAt`) dims with depth by itself while the camera is under water (`uSea`). Lamps (`uLamp`, emissive, three lights) are not dimmed. The composite then puts haze, absorption, caustics and shafts over all of the scene by depth. So: opaque things in `world.scene` just work; at 30 m and more only what glows is seen without the lamp (H). Make lights bright: red dies in a few metres.
Transparent things in `world.fx` are drawn after the haze. An `FxFollow` is hidden while the camera is under water unless `.wet = true`, and has to fade itself: multiply by `exp(-uBeamC * distance)`, with `body.view.under.uBeamC` as the uniform.

**Bubbles.** `import { seaFx } from '../diving'` (live, null inland): `seaFx?.bubble(at, count, spread, size, push?)`, planet axes. Good for vents.

**Sway.** `SEA_SWAY` in `src/render/seasway.ts`: put in `vertPars` with `uTime`, then `transformed += seaSway(seed, height, loose);`.

**Sound.** The whole effects bus is muffled under water. `audio.groan(k)` hull creak, `audio.bubbles(n, near)`, `audio.plunge(k)`.

**Pressure.** Suit rated 60 m, plates to 130, 240, 420 (`src/universe/pressure.ts`, `suitDepth`). Something ridden can have `rated` (metres) to protect its rider. Places meant for a new player should be shallower than 60 m.

**New items.** pearl, sponge, seagrape.

**Test.** `tools/lib/sea.mjs`: `await wet(page)` after `play(...)`, then in the page `await sea({ type: 'terran', deep: 20, sun: 0.6 })` lands, steps out and floats you over a bed that deep; `float(dir, metresUnder)`, `heading(yaw, pitch)`, `depth()`, `state()`. Example: `tools/dive.mjs [terran|ocean|toxic|exotic] [day,night,life,deep,ship,sled,leave]`.
