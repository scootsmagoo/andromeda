# Andromeda

A space exploration game in the browser, set in a full-size recreation of the Andromeda galaxy (M31). Pick any star on the map, warp there, fly down to a planet or moon, land, and walk around. There are no loading screens along the way.

Press N for a list of everywhere people live and pick one. Appear there and you are standing on its pad at once, or warp there and watch the ship come down on it by itself. Trade goods, haul freight, carry passengers, smuggle past patrols, and join one of six groups.

Or fight. Hunt bounties, pick a side in a fleet battle, fit better guns, and buy one of five bigger ships. Save up enough and there is the Sovereign: a mile of command ship with 1,140 crew, their 436 children, a school, a garden and a bridge you can walk onto. You will want her for the Quiet Engines, ancient stations that wander the galaxy and burn a hole in a planet at each stop, unless somebody stops them.

The five peoples are at war, and the border between them moves. Systems change hands while you are elsewhere, and more of them when you are not. Land in a city under attack and there is a battle in its streets: crossings to take one after the other, soldiers on both sides, shells, dropships. Press Y to pick a side, or to stay out of it and be left alone. Whoever wins has the city and the system, from the flags to the names on the map. Enlist (B, then War) and merit makes you anything from a recruit to a marshal, with supplies, squads, artillery, gunships and reinforcements to call for on the way up.

Or be the problem yourself. For five million credits a shipyard will sell you the Last Word, a death star 22 km across, less if you already own a Sovereign to build it on. It comes with two warships, four gunships and eight fighters that go wherever it goes, fight whoever attacks it and are replaced when lost. Sit in the captain's chair, pick something from the Tab list or point at it and press T, then press X. Distance does not matter: for anything far off in the same system the beam takes a short cut and you watch from the other end. Planets, moons, gas giants, stations, fleets and Quiet Engines all go, and stay gone: what is left is a debris field you can fly through, round a lump of hot core you can land on. It asks first. Fire on a world and every ship nearby comes to stop you, and your escort goes to meet them. If anybody lived there, the survivors' friends follow you from star to star, a few more each time, and it never helps them.

Inside it is a city: a boulevard with thousands of soldiers drawn up on it, a throne, barracks, and a hangar with twelve ships in it, any of which you can walk up to and fly away. Press C aboard to give orders. The legions conquer worlds, which then pay you, occupy stations, strip rocks, raid the trade lanes, hunt down every ship in range, or fly beside you as an escort.

Or take what you like the look of. Hail any ship and ask to come aboard, frighten it into stopping, or shoot its engines out. If it says no to all of that, fly alongside and hold L: the grapples go across, the airlock gives up, and the crew will be waiting behind it. Dock with it, walk in through the airlock, argue with the crew, empty the crates and sit down in the pilot's chair: the ship is yours to fly or to sell. Sixteen hand weapons help with the arguing, bought from an armourer or picked up off the deck: some shoot, some burn or freeze, one opens a small black hole and one just makes people float. Eleven kinds of gun fit on a ship, from pulse lasers to a singularity driver, and any you own can be changed in flight.

There is a story, too. A retired surveyor calls about the monoliths, and it goes on from there for six chapters and one of three endings. The journal (O) always says what to do next, and nothing happens if you ignore it.

You need not go alone. Nine people around the galaxy are looking for a ship. Hire them at a port, bring two along on foot or into a fight, and find the rest of them at home: every ship big enough to stand up in has rooms, and you can walk about in yours while the autopilot flies it.

Every world with ground under it has things to do on it. The places page (N) sorts all of it: cities, stations, dungeons, fights, wrecks, sights, what is under the sea, battles, and whatever is yours, each with what to do there, how dangerous it is and two ways to be taken to it. Every world is known for a handful of places, marked from orbit by thin beads of light, and the page will find you the nearest cave, ruin or nest on any world in the system, whether or not anybody has been there. On foot a strip along the top shows which way everything is, and F gives it all a name: ruins with a lock to work out and a vault under them, shrines, caves with something living in them, nests to close, raider camps, crashed ships, silent outposts, escape pods, geysers, bones and glowing groves. Get closer and they are yours to search. In between there is ore: with no weapon out, hold the left button on a rock and follow the bright seam. What you find goes in your pack (Tab), where it can be used, made into missiles, repairs and suit parts, or sold over a counter. Nearly anything loose can be picked up with X and thrown.

You do not have to walk. Every ship carries a rover: press L on foot and it is dropped beside you, with six wheels, jets for jumping, a winch, a rack for cargo and a roof tool that cuts ore or shoots. It can be upgraded, your crew ride in the back, and survey posts out in the wild have timed courses for it. Or make a friend. Walk up slowly to anything big enough to sit on, with something it likes to eat, get on, and stay on. After that it has a name, comes when you whistle, can be saddled and loaded, lives in a paddock at your colony or rides along in the hold, and if it has wings, it flies.

And most seas can be swum in, right down to the bottom. The deeper you go the darker it gets and the more your plates complain, until better ones are made. Your ship floats and carries a sled with a harpoon and a sonar. Down there are kelp and coral, pearls, sunken ships with something still in the strong room, domes where people live or used to, and trenches with something very large at the bottom.

Or stay put. Walk to a spot you like on almost any world, press C, and claim it. Then build: a landing pad, habitats, greenhouses, a mine, a market, a statue of yourself. Settlers fly in, take jobs, complain and stay. The colony earns while you are away, freighters buy what it makes, and sooner or later raiders notice the lights.

Cities have a column of light over them, and an old quarter beside every port: shops with somebody minding each, gardens, city farms, a bar, a night house, and a laundry that is not a laundry. People there want favours done, from snails to house calls. Any car in the street is yours to take, and all of them fly.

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
| Mouse, arrow keys | Steer | W A S D | Walk. The mouse or the arrow keys look round |
| W, S | Faster, slower | Shift | Run |
| A, D | Roll | Space | Jump, then hold for the jetpack |
| Space, C | Rise, sink | E | Board, talk, trade at a counter, open a crate, read a monolith |
| Shift | Boost | R | Call the ship over |
| Left mouse, Z | Fire | Q | Draw or holster a weapon |
| Right mouse, R | Missile. Keep a ship in front to lock on first, hold to mark several. Y or middle mouse throws flares | Mouse, R | With a weapon out: fire, aim, reload |
| T, Tab | Pick out the ship or place you see (again for the next), next place | F | Scan |
| Q | Fly to the ship picked out and stay beside it | T | Talk to crew beside you. E does too, when it has nothing else to do |
| J | Pulse drive to the target | H | Lamp |
| N | Places: everything there is to visit, the nearest of any kind, and two ways to be taken there. Arrows move, Enter goes, / searches | B | Your contracts, bounties and cargo (works in the ship too) |
| X | Throw illegal cargo overboard | 0 to 9, wheel | Change weapon, on foot or in the ship; numbers answer somebody |
| L | Land, dock with a station or a stopped ship, take off. Hold it beside any ship that refuses you, fighters and ships in dock included, to force the airlock | V | First or third person |
| V | First or third person: on foot, in the ship, at a helm and in vehicles. Remembered | G | Wave |
| G | Hail a station or ship | U | Hide the display |
| K | Get up and walk about the ship | K | Into the ship by its airlock |
| Y, middle mouse | Flares, for a missile that is after you | X | Pick up something loose, or put it down. Hold left mouse to throw it |
| Fly near | Take aboard a canister from a wreck | Hold left mouse | No weapon out: cut ore |
| | | Tab | Your pack: use, make, improve |
| | | J | Patch yourself up |
| | | L | Call the rover, or roll it out of the ship you are standing by. In it: W, S, A, D drive, Shift rushes, Space jumps, C is the handbrake, left mouse uses the roof tool and Q changes it, X winches, G sounds the horn, R rights it, V changes the view, H does the lights, E gets out |
| | | Y, in a battle | Pick a side, then radio for help |
| | | Y | Whistle for your beasts. Beside one, tell it to wait or to come along |
| | | E at a beast | Get on, if it lets you. A and D lean while it makes up its mind. Then W and S, the mouse to turn, Shift to gallop, Space to jump. With wings, Space climbs and C dives |
| | | In the sea | Space goes up, C down, H is the lamp. On the sled, Shift is faster, left mouse the harpoon, X the sonar |
| | | C | Claim land. On your own land, build |
| | | E at a car | Take it. W and S drive, the mouse steers, Space and C go up and down, Shift is faster, E gets out. Walls are hard, lamp posts are not, and a car that starts burning is a car to leave |
| O | Journal: the story and your crew | O | The same |
| I | Map of the town below, when low over one | I, M | Map of the town: click where you want to go and the dots show the way. Click it again to forget it |
| M | Galaxy map and warp | Esc | Pause, settings, discoveries |
| Backspace | Your ship gear and powers, once you have one: the wheel or a number chooses, 0 turns the page, Backspace again closes | Backspace | The same |
| Enter | Use the gear or power that is chosen | Enter | The same |
| ~ | Console, for cheats | ~ | The same |

Press ~ (the key left of 1) anywhere to type a cheat. Tab finishes a word and the up arrow brings back the last one.

| Cheat | What it does |
| --- | --- |
| `god` | Nothing hurts you, your ship or your command ship. Fly into a building and the building loses |
| `ammo` | Endless rounds, missiles, gun power and jetpack |
| `money`, `money 50k` | An endless purse, or just some |
| `weapons` | Every hand weapon, and every gun on the ship you are flying |
| `ship`, `ship needle` | The best ship with everything fitted, and the command ship. Or any ship by name |
| `deathstar` | A death star with its escort, free, right where you are. `deathstar bridge` starts you at the helm. `moon` and `thatsnomoon` do the same |
| `restore` | Puts back every planet and station you have destroyed |
| `fit` | Every upgrade and gun on the ship you are flying |
| `crew` | All nine hands hired and working |
| `strange`, `strange kitchen` | All nine powers from the lost places. With a name, marks that place done, or not done again |
| `wild`, `wild belt` | All the ship gear from wild space. With a name, marks that one done, or not done again |
| `friends`, `heal`, `kill` | Everybody likes you; everything is mended; everybody hostile nearby is not there any more |
| `all`, `off`, `status`, `help` | The lot; god, ammo and money off again; what is on; the list |

Trading is done with people. Step out at a station or in a city and look for the counters: a trader, a freight agent, a bounty clerk, a shipwright, an armourer and a recruiter.

While building: look where it should go, click to place it, Q and E or the wheel to choose, R to turn it, X to take down or mend what you are looking at, C when you are done. The Colonies tab (O) has the accounts.

At the command ship's helm: the mouse steers, W and S work the engines, the left button fires the lances, G launches fighters, J jumps to the target, V looks from outside and E stands up. Lifts are picked with the number keys. A death star has more: Tab lists targets by kind and a number picks one, X fires the main gun (X again calls it off), R sends 24 missiles after everybody at once, Y sets off an ion pulse that leaves ships drifting, C gives orders, A and D slide, Space and Z rise and sink, Shift boosts, and holding Q or the middle button looks round it while the wheel zooms.

You can crash. Speed follows altitude, so the ship slows itself as you approach the ground, and it warns you of walls and leans away from them if you let go of the stick. Brushing a building costs paint and shield. Flying into one costs the ship, and most of the building: everybody gets out, and the city sends a bill. Autopilot, landing and taking off are safe. Crashing or being shot down costs you the cargo, any contracts and a salvage fee, and puts you back at a port.

### Lost property

Nine places near the home system should not be there. Press N and pick Lost property to see where each one is, how far, and what there is to do. Enter takes you there from any system. The journal (O) lists the ones you have found and what is left to do in them. Put one right and it gives you a power, which works anywhere in the game and then has to recharge.

| Power | From | What it does | Where |
| --- | --- | --- | --- |
| The pinch | The Kitchen Table | Shrinks the enemies in front of you to the size of mice for 16 seconds. Recharges in 50 s | On foot and in the ship |
| The seed | The Orchard of Small Worlds | Throw it and it grows into a tiny planet that pulls people, loose things and shots into orbit for 12 seconds. Recharges in 60 s | On foot |
| The whistle | The Long Animal | Calls the Long Animal, which swallows any ship that is attacking you. Recharges in 150 s | In the ship |
| The plumb bob | The House of Six Downs | You fall towards whatever you are looking at and land softly on it. Recharges in 7 s | On foot |
| The pocket watch | The Same Tuesday | Puts you back as you were eight seconds ago. It works by itself if you would be knocked out or lose your ship. Recharges in 100 s | On foot and in the ship |
| The tuning fork | The Unfinished Song | A ring of sound throws people back, stops shots, opens locks and shows people through walls. Recharges in 45 s | On foot and in the ship |
| The yawn | The Sleeper | Everybody near you sits down and sleeps for 30 seconds, and the police forget you. Loud noises wake them. Recharges in 75 s | On foot and in the ship |
| The reflection | The Other Side | A second you fights at your side for 30 seconds. Recharges in 90 s | On foot and in the ship |
| The staff key | The Office of Lost Property | Opens a door to any of the nine lost places, from anywhere, and back. Recharges in 20 s | On foot and in the ship |

### Wild space

Seventeen huge things to fly about in, out between the worlds. Seven kinds are common and turn up in many systems, starting with the one you begin in. The other ten are at one star each, further and further out. Press N and pick Wild space for everything in this system and the nearest of every other kind, with what to do there and what you win. The galaxy map (M) can mark the stars that have a certain kind. The journal (O) keeps what you have found, finished and won, and your best times and scores.

Finish one and you win a piece of gear for your ship, which then works anywhere. Gear shares a row with the powers from the lost places: Backspace opens it, a number or the wheel chooses, 0 turns the page, Enter uses it. In the ship your gear comes first. On foot you only see the powers.

| Place | What it is | Where | What you win |
| --- | --- | --- | --- |
| The Shoals | A belt of tumbling rocks, some as big as mountains, with ore in them and people hiding among them. | About 60 systems in 100 | The tether. Hooks a rock or a ship on a cable. Swing it round and let go. Recharges in 8 s |
| The Thunderhead | A cloud between the worlds, lit from inside by lightning, with wrecks in it. | About 35 systems in 100 | The storm coil. Lightning jumps from your ship to the nearest enemy, and from that one to the next. Recharges in 35 s |
| The Herd | Whales as long as streets, crossing from one star to the next with their young. | About 22 systems in 100 | The whale song. Calls a whale to swim beside you. It takes the shots meant for you and tows you along. Recharges in 90 s |
| The Deep Sky | The inside of a gas giant: clouds as tall as continents, and life in them. | Every gas or ice giant | The cloud maker. Fills the space round you with thick cloud. Nobody in it can aim at you. Recharges in 45 s |
| The Long White | A comet with a tail you can ride, and ice nobody has ever stood on. | About 20 systems in 100 | The ice tail. You leave a tail of ice behind you. Whoever chases you through it freezes solid. Recharges in 40 s |
| The Grand Prix | A race track hung in space, with a crowd, a commentator, and rivals who do not play fair. | About 16 systems in 100 | The nitro. A huge burst of speed that burns whatever is behind you. Recharges in 18 s |
| The Undertow | A hole in space with a current in it. It comes out at another star. | About 20 systems in 100 | The short cut. Opens a hole in front of you and another far ahead. Go in at one and out at the other, shots and all. Recharges in 25 s |
| The Hoop | A ring built round a small sun, with land, seas and towns on the inside of it. | One star, about 7 light years from home | The hoop. Puts a ring in front of you that throws ships through it at great speed, and shots too. Recharges in 20 s |
| The Big Table | A pinball machine the size of a city. Your ship is the ball. | One star, about 11 light years from home | The bumper. For ten seconds everything that hits you bounces off, shots and ships alike. Recharges in 40 s |
| The Murmuration | A hundred thousand tiny machines that fly as one, and make shapes when they are thinking. | One star, about 16 light years from home | The flock. A cloud of tiny machines flies with you, stops shots and picks enemies apart. Recharges in 60 s |
| The Night Express | A train eleven kilometres long that runs between the worlds and stops for nobody. | One star, about 21 light years from home | The train whistle. Blow it, and the Night Express comes through your target without slowing down. Recharges in 75 s |
| The Last Admiral | A battleship from a war nobody won, still fighting it, with its dead fleet round it. | One star, about 27 light years from home | The ghost fleet. Four ghost ships come out of nowhere and fire on whoever you are fighting. Recharges in 80 s |
| The Thousand Mirrors | A thousand mirrors round a small star, each as wide as a town, and nobody left to turn them. | One star, about 33 light years from home | The sunbeam. Calls down a beam of sunlight that burns along wherever you point your nose. Recharges in 50 s |
| The Tangle | A graveyard of ships, wound together by something that lives in the middle of it. | One star, about 40 light years from home | The long arm. An arm as long as a street comes out of the dark, grabs your target and squeezes. Recharges in 55 s |
| The Old Light | A small old star with towns round it, about to go out with a bang. | One star, about 48 light years from home | The small bang. Lets off a tiny star. The blast throws everything near you away, shots and ships. Recharges in 60 s |
| The Maw | A small black hole, wandering about on its own, with a ring of fire round it. | One star, about 56 light years from home | The heavy marble. Throws a black hole the size of a marble. Everything near it falls in. Recharges in 60 s |
| The Star-Eater | Something is eating the stars, one at a time, and it is coming this way. | One star, about 65 light years from home | The last word. Everybody you have helped comes at once. Recharges in 180 s |

### Radio Nowhere

Every few minutes, when nothing else is going on, somebody called Wick comes on the radio: weather, traffic, letters, dedications, news of what you have been up to, and where to find something wild. If Wick asks you something, H answers. "Radio Nowhere" in the settings turns it off.

## How it works

- **Scale.** Worlds and orbits are about a tenth of real size, so trips take seconds or minutes. Distances between stars are real light years.
- **Galaxy** (`src/universe`). A density model of M31 is cut into 10 light year sectors. Hashing a sector's coordinates gives its stars, and hashing a star gives its planets.
- **Peoples** (`src/universe/civ.ts`). Who holds which stars, where the capitals are, and which systems get stations and cities. The map colours their territory. Most of the galaxy belongs to nobody.
- **Precision** (`src/render/world.ts`). Positions are doubles. The camera stays at the origin and everything is drawn relative to it, with a logarithmic depth buffer.
- **Planets** (`src/render/planet.ts`, `src/workers`). A cube-sphere quadtree of terrain chunks built in web workers. The same height function drives physics.
- **You** (`src/render/android*.ts`, `tools/models/android*.py`). The android is modelled in code: distance fields for the shell and the machinery, a jacket dropped on it by Blender's cloth solver, all baked to one skinned mesh and three maps in `src/assets`. `python tools/models/android.py` with `bpy`, scikit-image, scipy and Pillow installed builds it again in a few minutes. If the files cannot be fetched, a plainer body is grown on the spot.
- **Everybody else** (`src/render/figures.ts`, `figure-*.ts`, `crowd.ts`, `tools/models/people*`). Nineteen dressed bodies and sixteen heads that mix, in three sizes for near and far, cut down from MakeHuman's public domain models. They walk and run the way somebody once did in a recording studio, and everything else (sitting, carrying, talking with their hands) is worked out on top. Poses go to the graphics card as one texture, so a street of two hundred is a few dozen draws.
- **Air, sea and clouds** (`src/render/shaders/composite.ts`). Drawn from the depth buffer after the scene, with one set of formulas from orbit down to the beach.
- **The finish** (`src/render/pipeline.ts`, `src/render/shaders/finish.ts`, `src/render/farshade.ts`). What the picture gets once the scene is drawn: contact shading, reflections in wet ground and water, streaks at speed, light shafts and the grade. A second, wide shadow map covers what the near one cannot reach and is only redrawn every few frames. If frames get slow these switch off one at a time. "Motion blur" in the settings turns the streaks off, and starts off for anyone whose system asks for less motion.
- **Underfoot** (`src/render/scuff.ts`). Dust, powder and spray from feet, landings and the jetpack.
- **Night sky** (`src/render/shaders/galaxy.ts`). The real galaxy model ray marched from wherever you are. Nearby stars in the sky are the ones on the map.
- **Cities** (`src/universe/citylayout.ts`, `src/render/city*.ts`). A street grid over the whole planet decides every block. The ground shader paints the same plan from orbit that is built in 3D as you come down, and you collide with those buildings. Every town has a temper (`citylook.ts`), neighbourhoods, a cluster of towers and one landmark (`cityforms.ts`, `landmarks.ts`). What stands in its streets and squares comes from `streetplan.ts`, who walks there from `src/game/streetlife.ts`. `tools/citylook.mjs` takes stills of any of it.
- **City cars** (`src/render/citytraffic.ts`, `src/game/cars.ts`). Every car is somewhere on a loop worked out from the clock, on the street as well as in the air, so none appears or vanishes in front of you. Taking one takes it out of the loop, and so does running into it: from then on it is a body with weight in `pileup.ts` (contacts in `crash.ts`, what stands on the pavement in `kerbside.ts`, people who are missed or not quite in `falls.ts`). Cars that would hit something stop, and catch up later. `tools/crash.mjs` runs into one of everything and checks what came of it.
- **The town map** (`src/universe/citymap.ts`, `src/game/wayfind.ts`, `src/ui/minimap.ts`, `mapink.ts`, `citymap.ts`). Drawn from the same plan the streets are built from, a few blocks at a time on tiles that are kept. It turns with you, widens with speed and height, and is there in towns, on city worlds, low over either and, without the streets, in your own colonies. Street names come from the seed, so directions stay good. The pause menu turns it off.
- **Quarters** (`src/universe/quarter.ts`, `favours.ts`, `src/game/downtown.ts`). Who minds what, what they say and what they ask for are data. The houses are the ones colonies use, with a few more kinds.
- **Stations and ships** (`src/render/station*.ts`, `hulls.ts`, `traffic.ts`). Built from kits of parts in each people's style.
- **Traffic** (`src/render/traffic.ts`, `traffic-lanes.ts`). Ships near you think for themselves. The thousands further off are placed on their lanes by the clock alone, and swap over as they come close.
- **Economy** (`src/universe/trade.ts`, `src/game/dealings.ts`). Prices, stock and contract boards are functions of a port's seed and the time played, nudged by what you buy and sell. Everything you own is in the save.
- **Crashing** (`src/universe/wreck.ts`, `hullhit.ts`, `src/game/havoc.ts`, `src/render/wreckage.ts`, `cityruin.ts`, `pall.ts`). The hull is swept against the same prisms the city is drawn from. A hit is graded by the ship's size and speed against the building's, the building is taken out of its tile and brought down piece by piece, and the block is laid out again with a stump and rubble, which the save remembers until the builders have finished.
- **Fighting** (`src/render/ordnance.ts`, `traffic-war.ts`, `src/game/combat.ts`, `trouble.ts`). Shots, missiles and wrecks; ships that hold grudges; and the bounties, ambushes and battles that bring them. What is happening where depends only on the star and the time played.
- **Your ships** (`src/render/craft*.ts`, `src/universe/arms.ts`). Six hulls, anything you manage to steal, five kinds of upgrade and a choice of guns.
- **Boarding** (`src/game/hail.ts`, `boarding.ts`, `armed.ts`, `firefight.ts`, `src/render/prize*.ts`). Every ship you can board has an inside: rooms, doors, cover, crates and a crew, laid out from its seed and class. The firefight is plain arithmetic with no drawing in it, so tests can play it.
- **Forcing a lock** (`src/game/breach.ts`, `src/render/grapple.ts`). Four seconds of holding on, and four cables to do it with.
- **Lost property** (`src/universe/strange.ts`, `src/game/strange/`, `src/render/strange/`). Nine places and the way in and out of them. `powers.ts` is what each power is called and does, `gifts.ts` does it, `word.ts` is what people say about them.
- **Wild space** (`src/universe/wilds.ts`, `src/game/wilds/`, `src/render/wilds/`). What there is and where, worked out from a star's address. Each thing has a folder of its own and is fetched when you come near. `rack.ts` works the gear, and `word.ts` finds the nearest of everything a little at a time, so that the list opens at once.
- **Radio Nowhere** (`src/universe/nowhere.ts`, `src/game/radio-nowhere.ts`). Everything Wick says, and when. `tools/almanac.mjs` plays all of this.
- **Cheats** (`src/game/cheats.ts`, `src/ui/console.ts`). A table of commands, and a line to type them into. The ones that stay on are kept in the save.
- **Counters** (`src/game/counter.ts`, `keepers.ts`, `src/render/bazaar.ts`). Whoever stands behind one is the same person every visit, and remembers you.
- **The command ship** (`src/render/flagship*.ts`, `src/game/command.ts`, `crew.ts`). She moves with you walking around inside. Everyone aboard has a name, a job, a shift, a family and an opinion.
- **The death star** (`src/universe/deathstar.ts`, `lost.ts`, `src/render/battlemoon.ts`, `sunder.ts`, `src/game/ruin.ts`). Systems are still worked out from their address; what has been destroyed is a short list in the save, laid over the top, which is why `restore` can put it all back. The city inside is `src/render/citadel*.ts` and `deep.ts`, its people `src/game/legionnaires.ts`, orders and tribute `legion.ts`, and the ships that follow you `pursuit.ts`.
- **Inside the death star** (`src/render/evil-bridge.ts`, `evil-upper.ts`, `evil-decks.ts`, `hats.ts`). The same ship with other rooms: a war bridge, the Black Mile, barracks, a war college, the works of the great gun, and a gallery with a piece of every world you have destroyed. A `post` in a room is a job with one person at it, dressed for it by `src/game/legionnaires.ts`. `tools/evil.mjs` walks through all of it.
- **The war** (`src/universe/war.ts`, `siege.ts`, `siegemap.ts`, `src/game/war.ts`, `src/game/towns/battlefield.ts`). Who owns a system is worked out from its address, a line between each two powers that drifts with the clock and is pushed by battles, and a short list of systems taken for good. A battle is a row of crossings beside the port; what nobody is near enough to see is guessed. `tools/battle.mjs` and `tools/warpage.mjs` play it.
- **Quiet Engines** (`src/universe/breaker.ts`, `src/render/breaker*.ts`, `src/game/doom.ts`). They follow fixed routes from star to star. The scars they leave are cut into the terrain itself.
- **The story** (`src/universe/saga.ts`, `src/game/saga.ts`, `vault.ts`, `src/render/archive*.ts`). The words are data, and the places in them are picked from wherever you are.
- **Crew** (`src/universe/hands.ts`, `src/game/hands.ts`, `mates*.ts`). Each has a trade that helps the ship, a past to tell and a place they like to sit. They only ever walk the way they face.
- **Home** (`src/game/cabin.ts`, `src/render/home*.ts`). The rooms in each of your ships. The hold fills up with what you carry. A ship you captured keeps the rooms you fought through.
- **Colonies** (`src/universe/colony.ts`, `colonyplan.ts`, `src/render/settlement.ts`, `colonykit.ts`, `src/game/homestead.ts`). The rules are plain arithmetic on fifteen-second ticks, so a colony you have not visited for an hour catches up in one go. Buildings stand on the real ground, light the grass at night, and can all be walked into or round.
- **Wildlife** (`src/render/life*.ts`). Each living world gets its own species: herds, hunters, flyers and swimmers, with bodies and gaits grown from the seed. They breathe, flinch, bleed, fall and hold a grudge.
- **Being hit** (`src/game/ragdoll.ts`, `falls.ts`, `bystanders.ts`). Anybody knocked off their feet becomes fifteen joints and the bones between them until they get up. Townspeople get up after a while unless the harm was too much; those who do not are about again once you have gone away. Children are never hit: they are too quick. Weapons see wildlife, people and cars as one list of targets, and constables see weapons. Blood can be turned off in the settings.
- **Weapons** (`src/universe/smallarms.ts`, `src/game/firefight.ts`, `munitions.ts` for things that fly, bounce and burn; `src/universe/arms.ts`, `src/game/combat.ts`, `src/render/ordnance.ts` for ships).
- **Anything with a seat** (`src/game/ride.ts`). One way to get on, steer, look round and get off. Rovers, beasts and the sled each only say how they move.
- **The rover** (`src/game/rover*.ts`, `src/universe/rover.ts`, `src/render/rover-*.ts`). A body on six springs with tyres that grip, slide and leave tracks. It is stepped finely enough to stay out of the ground at any frame rate, and tests drive it.
- **Beasts** (`src/universe/beasts.ts`, `src/game/beast.ts`, `ranch.ts`, `taming.ts`, `src/render/steed.ts`, `tack.ts`). The ones you ride are the ones that were grazing there. Their size, gait, wings and temper come from the species, and the ones you keep are in the save.
- **Under water** (`src/game/swimming.ts`, `diving.ts`, `afloat.ts`, `sled.ts`, `src/render/undersea.ts`, `seabed.ts`, `life-deep.ts`). Light is lost by colour and by depth, so each sea has its own. What grows on the bottom is strewn round the swimmer from the seed.
- **Finding places** (`src/universe/finder.ts`, `src/game/atlas.ts`, `src/ui/atlas.ts`, `compass.ts`). A site can be worked out from its square of the map alone, so nothing has to be visited to be found. The looking is done a millisecond at a time. Other systems are read the same way, outward from the player star by star (`src/game/starbook.ts`), and from the nearest settled space if they are in the wild.
- **Places under the sea** (`src/game/places/coral.ts`, `sunken.ts`, `deep.ts`, `dome.ts`). Planned as plain data first, so tests can check that every room can be reached.
- **On foot** (`src/game/walker.ts`, `footing.ts`). One walker works on planets, rooftops and station decks.
- **Gore** (`src/game/gore.ts` for the rules, `src/render/gore.ts` for the mess). Every part of somebody keeps its own tally of harm and comes off when that is enough; the living can lose arms, the rest is for the dead. A lost limb is a mask on the bones that the shader leaves out, and the limb is a second figure with the mask turned round. "Blood and gore" in the settings switches all of it off. Children and companions are never touched.
- **Giving up** (`firefight.ts`). Crews who surrender kneel, or run if they see another prisoner shot. They can be killed; companions will not do it for you.
- **Signs** name rooms, doors, shops and cargo. Nothing is written on a wall for the sake of it.
- **Ship, plants, creatures and sound.** All made in code, but for Claude's body, the people of the towns, and the recordings of weapons (`src/assets/sounds.bin`, packed by `tools/pack-sounds.mjs`, played by `src/game/samples.ts` with a little synthesiser underneath).

## Automated playtest

`tools/playtest.mjs` flies the whole trip headlessly and saves screenshots, `tools/civil.mjs` docks at a station and visits a city and a city world, `tools/board.mjs` talks to shopkeepers, boards ships and flies them away, `tools/breach.mjs` types cheats and forces its way into ships, `tools/beside.mjs` picks ships out, flies over to them and jumps at every ceiling, `tools/colony.mjs` founds a colony, builds a town and gets it raided, `tools/story.mjs` hires a crew and plays the story to all three endings, and `tools/looks.mjs` takes stills of any kind of world. They need Playwright available to Node:

```sh
npm run dev
SHOTS=shots node tools/shot.mjs tools/playtest.mjs
SHOTS=shots node tools/shot.mjs tools/civil.mjs dock city world
SHOTS=shots node tools/shot.mjs tools/trade.mjs work law city far
SHOTS=shots node tools/shot.mjs tools/cities.mjs travel drive-city quarter-city people favour-noodles
SHOTS=shots node tools/shot.mjs tools/atlas.mjs page find trips orbit walk
SHOTS=shots node tools/shot.mjs tools/impact.mjs house mid tower scrape safe back
SHOTS=shots node tools/shot.mjs tools/crash.mjs
SHOTS=shots node tools/shot.mjs tools/maplook.mjs clean
SHOTS=shots node tools/shot.mjs tools/traffic.mjs
SHOTS=shots node tools/shot.mjs tools/mischief.mjs street arms car beasts
SHOTS=shots node tools/shot.mjs tools/gore.mjs scatter rail disc breacher
SHOTS=shots node tools/shot.mjs tools/war.mjs lock missiles neutral shots flares scoop mayday air helmlock guns shop duel bounty battle flag quiet burn die reload
SHOTS=shots node tools/shot.mjs tools/deathstar.mjs yard bridge world people ship station engine jump reload restore
SHOTS=shots node tools/shot.mjs tools/legion.mjs helm list far uproar hunt orders walk armada conquer
SHOTS=shots node tools/shot.mjs tools/citadel.mjs
SHOTS=shots node tools/shot.mjs tools/rover.mjs look terran race sea
SHOTS=shots node tools/shot.mjs tools/beasts.mjs ride
SHOTS=shots node tools/shot.mjs tools/dive.mjs terran ship,sled
SHOTS=shots node tools/shot.mjs tools/sunken.mjs reef
SHOTS=shots node tools/shot.mjs tools/looks.mjs terran:3:0.5:0 ice:200:0.3:0:1:peak
SKY=small SHOTS=shots Q=medium node tools/shot.mjs tools/artpass.mjs space cruise fast wood shore dusk bare step
```

`tools/artpass.mjs` takes the same pictures every time, for comparing two builds: point `BASE` at each one's server and ask for the same scenes in the same order. `COST=1` times a frame too. `SKY=small` draws a coarse night sky, which saves a minute or more a star without a graphics card.

## Credits

- The people are made from the [MakeHuman](http://www.makehumancommunity.org/) base mesh, targets, clothes, hair and skins, released under CC0 by the MakeHuman community.
- Their walks and runs come from the Carnegie Mellon University motion capture database, [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu/), created with funding from NSF EIA-0196217. They were taken from the copy in [ara3d](https://www.npmjs.com/package/ara3d) (MIT).
- The recordings of weapons, explosions and injuries are CC0 1.0 sounds by Kenney and by authors on OpenGameArt and Freesound, taken from the npm package [game-sound-effects](https://www.npmjs.com/package/game-sound-effects), whose licence says that its sounds are CC0.
- Seven of the vehicles are built on shapes from Kenney's [Space Kit 2.0](https://kenney.nl/assets/space-kit) (CC0 1.0, [www.kenney.nl](https://www.kenney.nl)), packed by `tools/models/kenney-craft.py`. Its licence is in `src/render/motor/LICENSE-kenney-space-kit.txt`. The other bodies are our own.
