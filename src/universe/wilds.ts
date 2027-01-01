import { hash32 } from '../core/rng';
import type { Vec3 } from '../core/math';
import { encodeAddress, starsNear } from './galaxy';
import { strangeAt, strangeStars } from './strange';
import { generateSystem } from './system';
import { lonelySpot } from './trouble';
import type { StarRef } from './types';

/**
 * Wild space: what is out there between the worlds, and big enough to fly about in. Some of it is common as weather, and some of it
 * happened once. The same for everyone. No drawing here: src/game/wilds/ has the things themselves.
 */
export type WildId = 'belt' | 'storm' | 'whales' | 'deep' | 'comet' | 'prix' | 'undertow' | 'ring' | 'nova' | 'ghost' | 'maw' | 'kraken' | 'swarm' | 'pinball' | 'express' | 'mirrors' | 'eater';
/** What it leaves the player with, for their ship. */
export interface GearDef { name: string; /** One line: what it does. */ does: string; /** Seconds until it can be used again. */ wait: number }
export interface WildDef {
  id: WildId; name: string;
  /** What it is, in the plainest words; what there is to do; and what somebody at a bar would say about it. */ what: string; todo: string; rumour: string;
  css: string;
  /** Metres from its middle to the edge of it. Inside this it is all around the ship. */ size: number; /** Metres from the middle the ship is put on coming to it, if not by size. */ stand?: number;
  /** One system in so many has one (0 to 1), or how many light years from home the only one is. */ often?: number; ly?: number;
  gear: GearDef;
}
export const WILD: readonly WildDef[] = [
  { id: 'belt', name: 'The Shoals', what: 'A belt of tumbling rocks, some as big as mountains, with ore in them and people hiding among them.', todo: 'Fly in between the rocks, break them open for ore, and find who lives in the hollow one.', rumour: 'You can hear them knocking together, if you turn your engine off. You should not turn your engine off.', css: '#d9b58c', size: 70e3, often: 0.6, gear: { name: 'The tether', does: 'Hooks a rock or a ship on a cable. Swing it round and let go.', wait: 8 } },
  { id: 'storm', name: 'The Thunderhead', what: 'A cloud between the worlds, lit from inside by lightning, with wrecks in it.', todo: 'Go in, use the lightning, and bring out what the storm has kept.', rumour: 'Radar does not work in there. For anybody. Think about that before you say it is a bad thing.', css: '#9d8cff', size: 66e3, often: 0.35, gear: { name: 'The storm coil', does: 'Lightning jumps from your ship to the nearest enemy, and from that one to the next.', wait: 35 } },
  { id: 'whales', name: 'The Herd', what: 'Whales as long as streets, crossing from one star to the next with their young.', todo: 'Swim along with them, learn the song, and see off the people who hunt them.', rumour: 'If one sings to you, sing back. It is only manners.', css: '#7fe0d8', size: 60e3, often: 0.22, gear: { name: 'The whale song', does: 'Calls a whale to swim beside you. It takes the shots meant for you and tows you along.', wait: 90 } },
  { id: 'deep', name: 'The Deep Sky', what: 'The inside of a gas giant: clouds as tall as continents, and life in them.', todo: 'Dive into the clouds, mind the pressure, and find the town that floats there.', rumour: 'There is no bottom. There is a place where you stop, though.', css: '#ffb574', size: 120e3, gear: { name: 'The cloud maker', does: 'Fills the space round you with thick cloud. Nobody in it can aim at you.', wait: 45 } },
  { id: 'comet', name: 'The Long White', what: 'A comet with a tail you can ride, and ice nobody has ever stood on.', todo: 'Ride the tail, catch up with the head, and get to what is frozen in the middle.', rumour: 'It comes round every nine hundred years. My gran saw it. My gran is a very old robot.', css: '#cdeeff', size: 125e3, stand: 105e3, often: 0.2, gear: { name: 'The ice tail', does: 'You leave a tail of ice behind you. Whoever chases you through it freezes solid.', wait: 40 } },
  { id: 'prix', name: 'The Grand Prix', what: 'A race track hung in space, with a crowd, a commentator, and rivals who do not play fair.', todo: 'Enter a race, fly through the hoops, and win the cup.', rumour: 'It is only illegal if you lose.', css: '#ff5fa2', size: 40e3, stand: 19e3, often: 0.16, gear: { name: 'The nitro', does: 'A huge burst of speed that burns whatever is behind you.', wait: 18 } },
  { id: 'undertow', name: 'The Undertow', what: 'A hole in space with a current in it. It comes out at another star.', todo: 'Fly in and ride the current. Stay off the walls, and look out for the side turnings.', rumour: 'I dropped a spanner in there. It hit me on the back of the head a week later.', css: '#5fc8ff', size: 16e3, often: 0.2, gear: { name: 'The short cut', does: 'Opens a hole in front of you and another far ahead. Go in at one and out at the other, shots and all.', wait: 25 } },
  { id: 'ring', name: 'The Hoop', what: 'A ring built round a small sun, with land, seas and towns on the inside of it.', todo: 'Fly along the inside, land, and find out why the days are getting longer.', rumour: 'You can see your own house from anywhere. Terrible place to keep a secret.', css: '#8fe08a', size: 110e3, ly: 7, gear: { name: 'The hoop', does: 'Puts a ring in front of you that throws ships through it at great speed, and shots too.', wait: 20 } },
  { id: 'pinball', name: 'The Big Table', what: 'A pinball machine the size of a city. Your ship is the ball.', todo: 'Get in at the plunger and beat the high score.', rumour: 'Nobody knows who built it. Everybody knows who has the high score.', css: '#ff4f4f', size: 14e3, ly: 11, gear: { name: 'The bumper', does: 'For ten seconds everything that hits you bounces off, shots and ships alike.', wait: 40 } },
  { id: 'swarm', name: 'The Murmuration', what: 'A hundred thousand tiny machines that fly as one, and make shapes when they are thinking.', todo: 'Follow the shapes, answer them, and find out what they are trying to say.', rumour: 'It made my face. It got the nose right and everything. I left.', css: '#ffd76a', size: 34e3, ly: 16, gear: { name: 'The flock', does: 'A cloud of tiny machines flies with you, stops shots and picks enemies apart.', wait: 60 } },
  { id: 'express', name: 'The Night Express', what: 'A train eleven kilometres long that runs between the worlds and stops for nobody.', todo: 'Catch it, get aboard, and be at the front before the last stop.', rumour: 'It has never been late. We checked. We checked what happens if it is late, too.', css: '#ffb347', size: 52e3, ly: 21, gear: { name: 'The train whistle', does: 'Blow it, and the Night Express comes through your target without slowing down.', wait: 75 } },
  { id: 'ghost', name: 'The Last Admiral', what: 'A battleship from a war nobody won, still fighting it, with its dead fleet round it.', todo: 'Take its guns apart, fly in through the hole in its side, and put out its heart.', rumour: 'It hails you first. Very polite. Then it asks for the password.', css: '#7dffb0', size: 60e3, stand: 10.5e3, ly: 27, gear: { name: 'The ghost fleet', does: 'Four ghost ships come out of nowhere and fire on whoever you are fighting.', wait: 80 } },
  { id: 'mirrors', name: 'The Thousand Mirrors', what: 'A thousand mirrors round a small star, each as wide as a town, and nobody left to turn them.', todo: 'Turn the mirrors, bend the light to where it is needed, and stay out of the beam.', rumour: 'They used to boil the sea for tea. One mirror. One sea.', css: '#fff2b0', size: 60e3, ly: 33, gear: { name: 'The sunbeam', does: 'Calls down a beam of sunlight that burns along wherever you point your nose.', wait: 50 } },
  { id: 'kraken', name: 'The Tangle', what: 'A graveyard of ships, wound together by something that lives in the middle of it.', todo: 'Find a way in through the wrecks, cut people loose, and meet what holds them.', rumour: 'Those are not cables.', css: '#ff7a9c', size: 45e3, stand: 41e3, ly: 40, gear: { name: 'The long arm', does: 'An arm as long as a street comes out of the dark, grabs your target and squeezes.', wait: 55 } },
  { id: 'nova', name: 'The Old Light', what: 'A small old star with towns round it, about to go out with a bang.', todo: 'Get the people away before it blows, and then get away yourself.', rumour: 'They had a party for its last birthday. It has had four last birthdays.', css: '#ff8a4a', size: 60e3, ly: 48, gear: { name: 'The small bang', does: 'Lets off a tiny star. The blast throws everything near you away, shots and ships.', wait: 60 } },
  { id: 'maw', name: 'The Maw', what: 'A small black hole, wandering about on its own, with a ring of fire round it.', todo: 'Ride round it as close as you dare, and bring back a ship that has been falling for two hundred years.', rumour: 'I went round it once. My daughter is older than I am now. She is very good about it.', css: '#ff9f5a', size: 70e3, ly: 56, gear: { name: 'The heavy marble', does: 'Throws a black hole the size of a marble. Everything near it falls in.', wait: 60 } },
  { id: 'eater', name: 'The Star-Eater', what: 'Something is eating the stars, one at a time, and it is coming this way.', todo: 'Bring everybody you have met out here, and stop it.', rumour: 'Count the stars. Now count them again.', css: '#ff3b6b', size: 200e3, stand: 172e3, ly: 65, gear: { name: 'The last word', does: 'Everybody you have helped comes at once.', wait: 180 } },
];
export const WILD_BY = Object.fromEntries(WILD.map((d) => [d.id, d])) as Record<WildId, WildDef>;
/** `planet` only for the deep sky, which every giant has. */
export const wildKey = (id: WildId, planet = -1) => `wild-${id}${id === 'deep' ? planet : ''}`;
export const isWild = (key: string) => key.startsWith('wild-');

export interface WildSpot { def: WildDef; pos: Vec3; planet: number; seed: number; /** What this one is called here. */ name: string; /** Metres from its middle at which it is made, and where the ship is put on coming to it. */ reach: number; stand: number; /** Metres from its middle to the edge of it, where that is not `def.size`. */ size?: number }

const HOME: Vec3 = [-20_500, 0, 25_800], NAMES: Partial<Record<WildId, readonly string[]>> = {
  belt: ['Gravel Reach', 'The Shoals', 'Knuckle Drift', 'The Millstones', 'Broken Crockery', 'The Teeth', 'Marrow Shoals', 'Old Rubble', 'The Tumblers', 'Coalhole Reach'],
  storm: ['The Thunderhead', 'Mother’s Temper', 'The Bruise', 'The Violet Dark', 'Widow’s Kettle', 'The Long Rain', 'Grumbling Deep'],
  whales: ['The Herd', 'The Slow Choir', 'The Old Road Herd', 'The Winter Herd', 'The Singing Road'],
  comet: ['The Long White', 'Grandmother’s Comb', 'The Pale Runner', 'Snowblind', 'The Late Visitor'],
  prix: ['The Ember Circuit', 'Neck or Nothing', 'The Corkscrew', 'The Widowmaker Cup', 'The Moonlight Mile'],
  undertow: ['The Undertow', 'The Plughole', 'The Back Stairs', 'The Quick Way', 'The Drain'],
};
/** The deep sky needs a giant to be inside. */
const giants = (star: StarRef) => generateSystem(star).planets.filter((p) => (p.type === 'gas' || p.type === 'icegiant') && !p.rubble);

let once: Map<WildId, StarRef> | null = null;
/** Where the things that only happened once are. `home` is where a new game begins. */
export function wildStars(home: StarRef): Map<WildId, StarRef> {
  if (once) return once;
  const near = starsNear(HOME, 110), n = near.length, far = new Float64Array(n), used = new Set([home.seed, ...[...strangeStars(home).values()].map((s) => s.seed)]), [hx, hy, hz] = home.pos;
  for (let i = 0; i < n; i++) { const p = near[i]!.pos; far[i] = Math.sqrt((p[0] - hx) ** 2 + (p[1] - hy) ** 2 + (p[2] - hz) ** 2); }
  once = new Map();
  for (const w of WILD) {
    if (w.ly === undefined) continue;
    let best = -1; for (let i = 0; i < n; i++) { const s = near[i]!, d = far[i]!; if (d <= w.ly * 0.8 || used.has(s.seed) || s.kind === 'blackhole' || s.kind === 'neutron') continue; if (best < 0 || d < far[best]! || (d === far[best]! && s.seed < near[best]!.seed)) best = i; }
    if (best >= 0) { used.add(near[best]!.seed); once.set(w.id, near[best]!); }
  }
  return once;
}
/** The common ones at a star, as cheaply as can be told: no system is made for it. Everybody gets at least something. */
export function commonAt(star: StarRef, home: StarRef): WildId[] {
  // Where a new game begins there is something to see at once.
  if (star.seed === home.seed) return ['belt', 'whales', 'prix'];
  const out = WILD.filter((d, i) => d.often && (hash32(star.seed, 0x3117d, i) >>> 0) / 4294967296 < d.often).map((d) => d.id).slice(0, 4);
  return out.length ? out : ['belt'];
}
/** Everything wild at one star, and where: system space. */
export function wildAt(star: StarRef, home: StarRef): WildSpot[] {
  const sys = generateSystem(star), me = encodeAddress(star), lost = strangeAt(star, home), out: WildSpot[] = [], ids = [...commonAt(star, home), ...[...wildStars(home)].filter(([, s]) => encodeAddress(s) === me).map(([id]) => id)];
  const names = (id: WildId, seed: number) => { const l = NAMES[id]; return l ? l[seed % l.length]! : WILD_BY[id].name; };
  for (const id of ids) {
    const def = WILD_BY[id], seed = hash32(star.seed, 0x3117e, WILD.indexOf(def)) >>> 0; let at = lonelySpot(sys.planets, sys.civ.stations, sys.starRadius, seed), room = -Infinity;
    // Not on top of one another, nor with an edge of it over a station, a world or somebody’s lost property.
    const clear = (p: Vec3) => { const gap = (o: Vec3, r: number) => Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) - r - def.size, g = Math.min(...sys.planets.map((o) => gap(o.pos, o.ring ? o.ring.outer : o.radius)), ...sys.civ.stations.map((o) => gap(o.pos, 9e3)), ...lost.map((o) => gap(o.pos, o.def.size))); return g > 40e3 ? 1e12 : g - 1e7; };
    for (let k = 0; k < 12; k++) { const q = lonelySpot(sys.planets, sys.civ.stations, sys.starRadius, hash32(seed, k)), r = Math.min(clear(q.pos), ...out.map((o) => Math.hypot(o.pos[0] - q.pos[0], o.pos[1] - q.pos[1], o.pos[2] - q.pos[2]) - (o.def.size + def.size) * 2.5), 1e12); if (r > room) { room = r; at = q; } if (room > 1e6) break; }
    out.push({ def, pos: at.pos, planet: at.planet, seed, name: names(id, seed), reach: Math.max(260e3, def.size * 3.2), stand: def.stand ?? def.size * 1.5 });
  }
  for (const p of giants(star)) out.push({ def: WILD_BY.deep, pos: p.pos, planet: p.id, seed: hash32(p.seed, 0x3117f) >>> 0, name: `${p.name}, below the clouds`, reach: p.radius * 1.25, stand: p.radius * 1.18, size: p.radius + 110e3 });
  return out;
}
/** The nearest star that has one, for the lists. Quick, but not free: keep the answer. */
export function nearestWild(id: WildId, here: StarRef, home: StarRef): StarRef | null {
  const def = WILD_BY[id]; if (def.ly !== undefined) return wildStars(home).get(id) ?? null;
  const [x, y, z] = here.pos, all = starsNear(here.pos, 40).map((s) => ({ s, d: (s.pos[0] - x) ** 2 + (s.pos[1] - y) ** 2 + (s.pos[2] - z) ** 2 })).sort((a, b) => a.d - b.d);
  return all.find(({ s }) => (id === 'deep' ? giants(s).length > 0 : commonAt(s, home).includes(id)))?.s ?? null;
}
/** The nearest of each of `want`, found a crumb at a time: `null` is a rest between two crumbs. The same ones as `nearestWild` gives, without putting the same stars in order again for each. */
export function* wildsNear(here: StarRef, home: StarRef, want: readonly WildId[]): Generator<{ star: StarRef; spot: WildSpot } | null, void> {
  const left = new Set(want), [x, y, z] = here.pos, once = wildStars(home); let done = 0;
  const at = (id: WildId, star: StarRef) => { left.delete(id); const spot = wildAt(star, home).find((s) => s.def.id === id); return spot ? { star, spot } : null; };
  yield null;
  for (const [id, star] of once) if (left.has(id)) yield at(id, star);
  // Wider and wider: nearly always the first handful has all of them.
  for (const r of [9, 18, 40]) {
    if (!left.size) return; const all = starsNear(here.pos, r).map((s) => ({ s, d: (s.pos[0] - x) ** 2 + (s.pos[1] - y) ** 2 + (s.pos[2] - z) ** 2 })).filter((q) => q.d < r * r).sort((a, b) => a.d - b.d); yield null;
    for (const { s } of all.slice(done)) { if (!left.size) return; for (const id of commonAt(s, home)) if (left.has(id)) yield at(id, s); if (left.has('deep')) { const g = giants(s).length; yield g ? at('deep', s) : null; } }
    done = all.length;
  }
}
/** What the save says of each: words left by whoever plays it, and `been`, `over` (dealt with) and `gear` (its gear is the player's). */
export type WildSave = Partial<Record<WildId, string[]>>;
