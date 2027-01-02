import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import { WARDS, type PlotAt } from './capital';
import type { WonderKind } from './outskirts';
import { STEAD_KINDS, type SteadKind } from './steads';
import { SITE_CELL, SITE_KINDS, explorable, type Site, type SiteKind, type Sites } from './sites';

/**
 * Looking for places on a whole world without having been there. Everything here is a generator that stops for breath after
 * every little bit of ground it has looked at, so that whoever runs it can stop whenever the frame is full.
 */

/** Everything one can look for: sites, and those of the places out in the country (outskirts.ts) that are worth going to on purpose. */
export type SpotKind = SiteKind | WonderKind | SteadKind | 'stop' | 'hamlet';
export interface Spot extends Omit<Site, 'kind'> { kind: SpotKind; plot?: PlotAt }
/** Sorts of place, in words nobody has to have explained to them. */
export type SiteGroup = 'homes' | 'bases' | 'dungeons' | 'fights' | 'salvage' | 'sights' | 'country' | 'wonders' | 'sea' | 'capital';
export interface SiteWord {
  group: SiteGroup;
  /** One of them, and several. */
  one: string; many: string;
  /** What it is, and what there is to do there. */
  what: string; todo: string;
  /** What is in it for the player. */
  gain: string;
  /** 0 to 3 for the easiest of them. */
  risk: 0 | 1 | 2 | 3;
  /** Words left in the save by somebody who has finished with the place, without any number on the end. Any one will do. */
  over: readonly string[];
  /** Said of it then. */
  then: string;
}
export const GROUP: Record<SiteGroup, { name: string; note: string; css: string }> = {
  capital: { name: 'Venar Prime', note: 'The Paramount’s own city world, ward by ward', css: '#ff6a5e' },
  homes: { name: 'Villages and harbours', note: 'Small places where people live, trade and sail, on every settled world', css: '#ffd08a' },
  bases: { name: 'Moon bases', note: 'Bases on airless and frozen worlds: some at work, some with nobody left in them', css: '#a9d8ff' },
  dungeons: { name: 'Dungeons', note: 'Caves, vaults, mines and lost cities, some of them many floors deep', css: '#c9a6ff' },
  fights: { name: 'Fights', note: 'Nests of creatures and raider camps', css: '#ff8d68' },
  salvage: { name: 'Wrecks and outposts', note: 'Crashed ships, escape pods, stations nobody answers from', css: '#ffd98a' },
  sights: { name: 'Sights', note: 'Springs, giant bones, groves and old shrines', css: '#9fe59a' },
  country: { name: 'Out in the country', note: 'Hamlets and way stations along the roads between towns', css: '#ffcf9a' },
  wonders: { name: 'Wonders', note: 'Rigs, rails, old landings and stranger things, mostly where nobody lives', css: '#b9e4ff' },
  sea: { name: 'Under the sea', note: 'Reefs, sunken ships, trenches and domes. You can swim, and dive', css: '#6fd0ff' },
};
export const SITE_GROUPS = Object.keys(GROUP) as SiteGroup[];
export const WORD: Record<SpotKind, SiteWord> = {
  ward: { group: 'capital', one: 'Landmark', many: 'Landmarks', what: 'One of the great places of Venar Prime.', todo: 'Go in.', gain: 'It depends who you ask', risk: 0, over: ['over'], then: 'You have done what there was to do here' },
  village: { group: 'homes', one: 'Village', many: 'Villages', what: 'A village with its own trade, its own food and its own way of building.', todo: 'Meet people, buy and sell, take work, and stay the night.', gain: 'Work, local goods and good neighbours', risk: 0, over: ['friend'], then: 'They know you here' },
  outland: { group: 'homes', one: 'Settlement', many: 'Settlements', what: 'People living where nobody should be able to, and how they manage it.', todo: 'Meet people, buy and sell, take work, and see how they stay alive.', gain: 'Work, local goods and good neighbours', risk: 0, over: ['friend'], then: 'They know you here' },
  harbour: { group: 'homes', one: 'Harbour', many: 'Harbours', what: 'A town on the water, with piers, a fish market and ships coming and going.', todo: 'Go aboard a ship, work the quays, or take a boat out yourself.', gain: 'Passage, cargo, fish and stories', risk: 0, over: ['friend'], then: 'They know you here' },
  moonbase: { group: 'bases', one: 'Moon base', many: 'Moon bases', what: 'Domes, tunnels and a crew who work in hardly any gravity.', todo: 'Go in through the airlock, meet the crew and take a shift.', gain: 'Work, supplies and a bunk', risk: 0, over: ['friend'], then: 'The crew know you' },
  husk: { group: 'bases', one: 'Abandoned base', many: 'Abandoned bases', what: 'A base with the lights off. Somebody left in a hurry, or did not leave.', todo: 'Find a way in, get the power back, and work out what happened.', gain: 'Supplies, records and whatever they were keeping', risk: 1, over: ['solved'], then: 'You know what happened here' },
  lostcity: { group: 'dungeons', one: 'Lost city', many: 'Lost cities', what: 'A whole city nobody has lived in for longer than anybody can say.', todo: 'Walk its streets, climb what is still standing, and find the way to its heart.', gain: 'Old treasures and old secrets', risk: 1, over: ['heart'], then: 'You have reached the heart of it' },
  delve: { group: 'dungeons', one: 'Deep vault', many: 'Deep vaults', what: 'A dungeon many floors deep, with something worse on each one.', todo: 'Go down floor by floor. You can climb out at any stair and come back later.', gain: 'The best loot on the planet', risk: 2, over: ['bottom'], then: 'You have been to the bottom' },
  underland: { group: 'dungeons', one: 'Underland', many: 'Underlands', what: 'A cavern so large it has its own weather, and its own life.', todo: 'Find the way down and see what lives there.', gain: 'Things that grow nowhere else', risk: 1, over: ['crossed'], then: 'You have crossed it' },
  marvel: { group: 'sights', one: 'Marvel', many: 'Marvels', what: 'One of the great sights of this world. You can see it from a long way off.', todo: 'Go and stand in front of it. Then do what people cross the galaxy to do there.', gain: 'The view, and what it keeps to itself', risk: 0, over: ['top'], then: 'You have done what people come here for' },
  lair: { group: 'sights', one: 'Great beast', many: 'Great beasts', what: 'The only one of its kind, and the size of a building.', todo: 'Follow the tracks, keep your distance, and find out what it wants.', gain: 'Something nobody else has', risk: 2, over: ['met'], then: 'It knows you' },
  cave: { group: 'dungeons', one: 'Cave', many: 'Caves', what: 'A way down into the rock, with rooms and tunnels below. Something usually lives there.', todo: 'Take a lamp (H), fight what is inside, mine the seams, and find the hoard at the far end.', gain: 'Ore, strongboxes and a hoard', risk: 1, over: ['hoard'], then: 'You have had the hoard out of it' },
  ruin: { group: 'dungeons', one: 'Ruin', many: 'Ruins', what: 'Old stone halls from before anybody wrote things down, with a vault underneath.', todo: 'Work out the lock, go down, and get past whatever was left on guard.', gain: 'Relics and good weapons', risk: 1, over: ['opened'], then: 'You have opened the vault' },
  nest: { group: 'fights', one: 'Nest', many: 'Nests', what: 'A warren full of creatures that attack on sight.', todo: 'Close every burrow. The big one comes out last.', gain: 'A larder full of loot', risk: 2, over: ['clear'], then: 'You have cleared it' },
  camp: { group: 'fights', one: 'Camp', many: 'Camps', what: 'Tents, a fire and armed people. Most are raiders. A few are friendly.', todo: 'Fight or sneak, find the key, open the strongbox. Look in the cage, if there is one.', gain: 'A strongbox, guns, and thanks from anybody you free', risk: 1, over: ['clear', 'box'], then: 'You have cleared it' },
  wreck: { group: 'salvage', one: 'Crashed ship', many: 'Crashed ships', what: 'A ship that came down hard. Some still smoke, and somebody may have got here first.', todo: 'Go through the holds and lockers. There may be scavengers, or survivors who need a hand.', gain: 'Cargo and ship parts', risk: 1, over: ['clear', 'box', 'gone', 'paid'], then: 'You have been through it' },
  outpost: { group: 'salvage', one: 'Outpost', many: 'Outposts', what: 'A small station that has stopped answering, or never got many calls.', todo: 'Get the power and the dish going again, and see who is about.', gain: 'Supplies, and the places it knows about go on your map', risk: 0, over: ['up'], then: 'You have got it running' },
  pod: { group: 'salvage', one: 'Escape pod', many: 'Escape pods', what: 'An escape pod or a supply drop, still calling for help. Now and then it is bait.', todo: 'Open it, and mind who else heard the call.', gain: 'Supplies, or a grateful passenger', risk: 1, over: ['loot', 'gone', 'safe', 'thanked'], then: 'You have dealt with it' },
  geyser: { group: 'sights', one: 'Hot springs', many: 'Hot springs', what: 'Pools and geysers that go off like clockwork.', todo: 'Ride one up with the jetpack, and look for what the heat brings to the surface.', gain: 'A gemstone', risk: 0, over: ['gem', 'box'], then: 'You have found the stone' },
  bones: { group: 'sights', one: 'Giant bones', many: 'Giant bones', what: 'The skeleton of something the size of a street.', todo: 'Walk through the ribs and look inside the skull.', gain: 'Whatever is in the skull', risk: 0, over: ['skull'], then: 'You have looked in the skull' },
  grove: { group: 'sights', one: 'Glowing grove', many: 'Glowing groves', what: 'Trees that light up and sing when somebody walks past.', todo: 'Play them until the oldest one answers.', gain: 'A piece of heartwood', risk: 0, over: ['heart'], then: 'The old tree has answered you' },
  shrine: { group: 'sights', one: 'Shrine', many: 'Shrines', what: 'A ring of old stones that hums.', todo: 'Work out the right order for the stones.', gain: 'A blessing that lasts a while, and sometimes a relic', risk: 0, over: ['done'], then: 'You have had its blessing' },
  reef: { group: 'sea', one: 'Reef', many: 'Reefs', what: 'Shallow water full of colour, and pearls.', todo: 'Dive for pearls and find the sea chest. Something long lives in the den.', gain: 'Pearls and a sea chest', risk: 0, over: ['hoard', 'box'], then: 'You have found the best of it' },
  sunken: { group: 'sea', one: 'Sunken ship', many: 'Sunken ships', what: 'A ship on the sea bed with its cargo still aboard.', todo: 'Cut your way in, float the crates up, and open the safe.', gain: 'Cargo and a safe', risk: 1, over: ['safe'], then: 'You have opened the safe' },
  deep: { group: 'sea', one: 'Sea trench', many: 'Sea trenches', what: 'A hole in the sea floor that goes a long way down.', todo: 'Take the sled and a light. Move slowly so you do not wake it.', gain: 'A large hoard', risk: 2, over: ['hoard'], then: 'You have taken the hoard' },
  dome: { group: 'sea', one: 'Sea dome', many: 'Sea domes', what: 'Rooms with air in them, on the sea bed. Some still have people.', todo: 'Come up through the pool inside, and get the place working again.', gain: 'Work, supplies and somewhere dry', risk: 0, over: ['open', 'dry'], then: 'You have been inside' },
  hamlet: { group: 'country', one: 'Hamlet', many: 'Hamlets', what: 'A few houses round a green, with a shop and somebody who needs a hand.', todo: 'Ask what is wrong, put it right, and come back for the thanks.', gain: 'Pay, a shop, and better standing with the town', risk: 0, over: ['paid'], then: 'You have helped them' },
  stop: { group: 'country', one: 'Way station', many: 'Way stations', what: 'Somewhere to stop on a long road: bunks, chargers, a counter, and people passing through.', todo: 'Charge up, sleep until morning or until dark, and ask what is worth seeing.', gain: 'Repairs, supplies and directions', risk: 0, over: [], then: '' },
  icerig: { group: 'wonders', one: 'Ice rig', many: 'Ice rigs', what: 'A drill two kilometres down in old ice, and the crew who mind it.', todo: 'Work the drill by hand. Keep it hot and not too hot.', gain: 'Deep ice, credits, and sometimes a crystal', risk: 0, over: ['core'], then: 'You have pulled a clean core' },
  tubes: { group: 'wonders', one: 'Lava tube colony', many: 'Lava tube colonies', what: 'A street under the rock, in a tunnel that lava left behind.', todo: 'Go in through the airlock, trade, and pick what is ripe.', gain: 'Supplies, and a place marked on your map', risk: 0, over: ['tip'], then: 'They have told you what they know' },
  harvester: { group: 'wonders', one: 'Helium harvester', many: 'Helium harvesters', what: 'A machine the size of a street that never stops going round.', todo: 'Climb aboard while it moves, and clear the drum.', gain: 'Credits and titanium', risk: 0, over: ['drum'], then: 'You have cleared the drum' },
  landing: { group: 'wonders', one: 'First landing', many: 'First landings', what: 'Where somebody stood on this world before anybody else did. The lander is still there.', todo: 'Look inside the lander, straighten the flag, and read the stones.', gain: 'Old things worth money, and a keystone', risk: 0, over: ['hatch'], then: 'You have been through the lander' },
  driver: { group: 'wonders', one: 'Mass driver', many: 'Mass drivers', what: 'A long rail that throws freight into the sky. It still works.', todo: 'Launch a crate at the right moment, and then yourself.', gain: 'Credits, and quite a view', risk: 1, over: ['flown'], then: 'You have been fired out of it' },
  crystals: { group: 'wonders', one: 'Crystal forest', many: 'Crystal forests', what: 'Glowing crystals as tall as houses. Five of them each hold a note.', todo: 'Ask the tall one for its tune and play it back.', gain: 'Lumen crystals', risk: 0, over: ['sung'], then: 'You have played it the tune' },
  dunes: { group: 'wonders', one: 'Singing dunes', many: 'Singing dunes', what: 'Sand that hums when enough of it moves at once.', todo: 'Run down the steep side until the whole field sings.', gain: 'A buried chest', risk: 0, over: ['sang'], then: 'You have made them sing' },
  waves: { group: 'wonders', one: 'Frozen waves', many: 'Frozen waves', what: 'A sea that froze as it broke, with a small ship caught in it.', todo: 'Chip the ship out of the ice.', gain: 'Whatever is in its hold', risk: 0, over: ['chip2'], then: 'You have opened the ship' },
  leap: { group: 'wonders', one: 'Leaping course', many: 'Leaping courses', what: 'Pillars and hoops put up by a mining crew on a moon with hardly any pull.', todo: 'Jump from pillar to pillar through the hoops, in order, before the clock beats you.', gain: 'Credits, more for beating the crew’s time', risk: 0, over: ['record'], then: 'You hold the record' },
  jets: { group: 'wonders', one: 'Ice jets', many: 'Ice jets', what: 'Cracks in the ice that throw a sea a hundred metres up into black sky.', todo: 'Stand on the big one when it rumbles, and catch the stars of ice at the top.', gain: 'Old ice and lumen crystals', risk: 1, over: ['caught'], then: 'You have caught every star' },
  strike: { group: 'wonders', one: 'Fresh crater', many: 'Fresh craters', what: 'Something came down here not long ago, and is still in the hole it made.', todo: 'Climb over the rim and find out what it is.', gain: 'Star metal, or something stranger', risk: 0, over: ['core'], then: 'You have been to the bottom of it' },
};
/** The words for one place: a plot of the Metropole has its own. */
export const wordOf = (s: { kind: SpotKind; plot?: PlotAt }): SiteWord => { const p = s.plot; return p ? { ...WORD.ward, one: WARDS[p.ward].name, what: p.def.what, todo: p.def.todo, gain: p.def.gain, risk: p.def.risk ?? 0 } : WORD[s.kind]; };
export const DANGER = ['Safe', 'Some danger', 'Dangerous', 'Very dangerous'] as const;
export const danger = (s: { kind: SpotKind; tier: number }) => Math.min(3, WORD[s.kind].risk + (WORD[s.kind].risk ? s.tier - 1 : s.tier > 2 ? 1 : 0)) as 0 | 1 | 2 | 3;
export const riches = (tier: number) => ['A little of it', 'A good deal of it', 'The best there is'][tier - 1]!;
/** How far somebody has got with a place, from what they left in the save. */
export type Progress = 'new' | 'been' | 'over';
export const progress = (kind: SpotKind, words: readonly string[] | undefined): Progress => (!words ? 'new' : words.some((w) => WORD[kind].over.includes(w) || WORD[kind].over.includes(w.replace(/(~\d+|\d+)$/, ''))) ? 'over' : words.includes('been') ? 'been' : 'new');
export const SPOT_KINDS = Object.keys(WORD) as SpotKind[];
export const kindsIn = (g: SiteGroup) => SPOT_KINDS.filter((k) => WORD[k].group === g);

/** `n` directions spread evenly over a ball, the same ones for the same seed. */
export function* spread(n: number, seed: number): Generator<THREE.Vector3> {
  const rng = new Rng(seed), turn = rng.range(0, Math.PI * 2), tip = new THREE.Quaternion(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = turn + i * 2.399963; yield new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyQuaternion(tip); }
}

const LOOKED = 150;
/** The handful of places a world is known for: worth the trip, not all the same or all murderous, and well apart. Always the same ones. */
export function* notable(sites: Sites): Generator<void, Site[]> {
  const d = sites.terrain.def, out: Site[] = [];
  if (!explorable(d)) return out;
  const seed = hash32(d.seed, 0x4a07), rng = new Rng(seed), want = d.radius < 120e3 ? rng.int(4, 6) : rng.int(5, 8), pool: Site[] = [];
  for (const dir of spread(LOOKED, seed)) { const s = sites.byId(sites.cellOf(dir)); if (s && !pool.includes(s)) pool.push(s); yield; }
  while (out.length < want && pool.length) {
    let best = 0, score = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i]!, w = WORD[s.kind], apart = out.reduce((n, o) => Math.min(n, o.dir.angleTo(s.dir)), 1.2);
      const v = [0, 0.8, 2.2, 2.4][s.tier]! - out.filter((o) => o.tier === s.tier).length * 0.85 + (out.some((o) => o.kind === s.kind) ? 0 : 1.6) - out.filter((o) => WORD[o.kind].group === w.group).length * 0.9 + apart * 1.3 + (w.group === 'dungeons' ? 0.5 : 0);
      if (v > score) { score = v; best = i; }
    }
    out.push(...pool.splice(best, 1));
  }
  return out;
}

/** The nearest place of some kind to a direction, wherever on the world it is. `skip` passes over those that will not do. */
export function* nearest(sites: Sites, from: THREE.Vector3, want: (k: SiteKind) => boolean, skip: (s: Site) => boolean = () => false): Generator<void, Site | null> {
  if (!explorable(sites.terrain.def) || !SITE_KINDS.some((k) => want(k) && sites.has(k))) return null;
  const R = sites.terrain.R, up = from.clone().normalize(), e = new THREE.Vector3(0, 1, 0), step = SITE_CELL * 0.62, seen = new Set<string>(), p = new THREE.Vector3();
  if (Math.abs(up.y) > 0.9) e.set(1, 0, 0);
  e.cross(up).normalize();
  const f = up.clone().cross(e);
  let best: Site | null = null, far = Infinity;
  const look = () => {
    const id = sites.cellOf(p);
    if (seen.has(id)) return;
    seen.add(id);
    const s = sites.byId(id, want);
    if (s && !skip(s)) { const d = s.dir.angleTo(up) * R; if (d < far) { far = d; best = s; } }
  };
  // Round and round from where they stand. Nothing further out can be nearer once there is a ring to spare.
  for (let k = 0, r = 0; k < 46 && r < far + SITE_CELL * 1.2 && r < R * 3; k++, r = k * step) {
    const n = Math.max(1, Math.ceil((Math.PI * 2 * r) / step)), a = r / R;
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; p.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(e, Math.sin(a) * Math.cos(t)).addScaledVector(f, Math.sin(a) * Math.sin(t)); look(); yield; }
  }
  // The wrong side of an ocean: any of them will do, the closer the better.
  if (!best) for (const d of spread(4000, sites.terrain.def.seed)) { if (d.angleTo(up) * R >= far) continue; p.copy(d); look(); yield; }
  return best;
}

/** Runs a job for so many milliseconds. True once it has an answer. */
export function work<T>(job: { gen: Generator<void, T>; out?: T; done?: boolean }, ms: number, clock: () => number = () => performance.now()): boolean {
  const end = clock() + ms;
  while (!job.done) { const r = job.gen.next(); if (r.done) { job.done = true; job.out = r.value; } else if (clock() > end) break; }
  return !!job.done;
}

/** "Two caves, a nest and a crashed ship", for somebody coming in from above. */
export function sum(sites: readonly { kind: SpotKind }[], cities = 0): string {
  const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], parts: string[] = cities ? [cities === 1 ? 'one city' : `${NUM[cities] ?? cities} cities`] : [], rank = (k: SpotKind) => (STEAD_KINDS as readonly string[]).indexOf(k), all = [...new Set(sites.map((s) => s.kind))].sort((a, b) => (rank(a) < 0 ? 99 : rank(a)) - (rank(b) < 0 ? 99 : rank(b))), kinds = all.length > 5 ? all.slice(0, 4) : all;
  for (const k of kinds) { const n = sites.filter((s) => s.kind === k).length, w = n > 1 ? WORD[k].many : WORD[k].one; parts.push(`${n > 1 ? NUM[n] ?? n : /s$/.test(WORD[k].one) ? 'some' : /^[AEIOU]/.test(w) ? 'an' : 'a'} ${w.toLowerCase()}`); }
  const left = sites.filter((s) => !kinds.includes(s.kind)).length; if (left) parts.push(`${left} other places`);
  const t = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? '';
  return t && t[0]!.toUpperCase() + t.slice(1);
}
