import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import { SITE_CELL, explorable, type Site, type SiteKind, type Sites } from './sites';

/**
 * Looking for places on a whole world without having been there. Everything here is a generator that stops for breath after
 * every little bit of ground it has looked at, so that whoever runs it can stop whenever the frame is full.
 */

/** Sorts of place, in words nobody has to have explained to them. */
export type SiteGroup = 'dungeons' | 'fights' | 'salvage' | 'sights' | 'sea';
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
  dungeons: { name: 'Dungeons', note: 'Caves to explore, and ruins with a vault underneath', css: '#c9a6ff' },
  fights: { name: 'Fights', note: 'Nests of creatures and raider camps', css: '#ff8d68' },
  salvage: { name: 'Wrecks and outposts', note: 'Crashed ships, escape pods, stations nobody answers from', css: '#ffd98a' },
  sights: { name: 'Sights', note: 'Springs, giant bones, groves and old shrines', css: '#9fe59a' },
  sea: { name: 'Under the sea', note: 'Reefs, sunken ships, trenches and domes. You can swim, and dive', css: '#6fd0ff' },
};
export const SITE_GROUPS = Object.keys(GROUP) as SiteGroup[];
export const WORD: Record<SiteKind, SiteWord> = {
  cave: { group: 'dungeons', one: 'Cave', many: 'Caves', what: 'A way down into the rock, with rooms and tunnels below. Something usually lives there.', todo: 'Take a lamp (H), fight what is inside, mine the seams, and find the hoard at the far end.', gain: 'Ore, strongboxes and a hoard', risk: 1, over: ['hoard'], then: 'You have had the hoard out of it' },
  ruin: { group: 'dungeons', one: 'Ruin', many: 'Ruins', what: 'Old stone halls from before anybody wrote things down, with a vault underneath.', todo: 'Work out the lock, go down, and get past whatever was left on guard.', gain: 'Relics and good weapons', risk: 1, over: ['opened'], then: 'You have opened the vault' },
  nest: { group: 'fights', one: 'Nest', many: 'Nests', what: 'A warren full of creatures that do not like company.', todo: 'Close every burrow. The big one comes out last.', gain: 'What they dragged home', risk: 2, over: ['clear'], then: 'You have cleared it' },
  camp: { group: 'fights', one: 'Camp', many: 'Camps', what: 'Tents, a fire and armed people. Most are raiders. A few are friendly.', todo: 'Fight or sneak, find the key, open the strongbox. Look in the cage, if there is one.', gain: 'A strongbox, guns, and thanks from anybody you free', risk: 1, over: ['clear', 'box'], then: 'You have cleared it' },
  wreck: { group: 'salvage', one: 'Crashed ship', many: 'Crashed ships', what: 'A ship that came down hard. Some still smoke, and somebody may have got here first.', todo: 'Go through the holds and lockers. There may be scavengers, or survivors who need a hand.', gain: 'Cargo and ship parts', risk: 1, over: ['clear', 'box', 'gone', 'paid'], then: 'You have been through it' },
  outpost: { group: 'salvage', one: 'Outpost', many: 'Outposts', what: 'A small station that has stopped answering, or never got many calls.', todo: 'Get the power and the dish going again, and see who is about.', gain: 'Supplies, and the places it knows about go on your map', risk: 0, over: ['up'], then: 'You have got it running' },
  pod: { group: 'salvage', one: 'Escape pod', many: 'Escape pods', what: 'An escape pod or a supply drop, still calling for help. Now and then it is bait.', todo: 'Open it, and mind who else heard the call.', gain: 'Supplies, or a grateful passenger', risk: 1, over: ['loot', 'gone', 'safe', 'thanked'], then: 'You have dealt with it' },
  geyser: { group: 'sights', one: 'Hot springs', many: 'Hot springs', what: 'Pools and geysers that go off like clockwork.', todo: 'Ride one up with the jetpack, and look for what the heat brings to the surface.', gain: 'A gemstone', risk: 0, over: ['gem', 'box'], then: 'You have found the stone' },
  bones: { group: 'sights', one: 'Giant bones', many: 'Giant bones', what: 'The skeleton of something the size of a street.', todo: 'Walk through the ribs and look inside the skull.', gain: 'Whatever is in the skull', risk: 0, over: ['skull'], then: 'You have looked in the skull' },
  grove: { group: 'sights', one: 'Glowing grove', many: 'Glowing groves', what: 'Trees that light up and sing when somebody walks past.', todo: 'Play them until the oldest one answers.', gain: 'A piece of heartwood', risk: 0, over: ['heart'], then: 'The old tree has answered you' },
  shrine: { group: 'sights', one: 'Shrine', many: 'Shrines', what: 'A ring of old stones that hums.', todo: 'Find the order the stones like.', gain: 'A blessing that lasts a while, and sometimes a relic', risk: 0, over: ['done'], then: 'You have had its blessing' },
  reef: { group: 'sea', one: 'Reef', many: 'Reefs', what: 'Shallow water full of colour, and pearls.', todo: 'Dive for pearls and find the sea chest. Something long lives in the den.', gain: 'Pearls and a sea chest', risk: 0, over: ['hoard', 'box'], then: 'You have found the best of it' },
  sunken: { group: 'sea', one: 'Sunken ship', many: 'Sunken ships', what: 'A ship on the sea bed with its cargo still aboard.', todo: 'Cut your way in, float the crates up, and open the safe.', gain: 'Cargo and a safe', risk: 1, over: ['safe'], then: 'You have opened the safe' },
  deep: { group: 'sea', one: 'Sea trench', many: 'Sea trenches', what: 'A hole in the sea floor that goes a long way down.', todo: 'Take the sled and a light. Do not wake it. Or do.', gain: 'What it was keeping, and it is a lot', risk: 2, over: ['hoard'], then: 'You have taken what it was keeping' },
  dome: { group: 'sea', one: 'Sea dome', many: 'Sea domes', what: 'Rooms with air in them, on the sea bed. Some still have people.', todo: 'Come up through the pool inside, and get the place working again.', gain: 'Work, supplies and somewhere dry', risk: 0, over: ['open', 'dry'], then: 'You have been inside' },
};
export const DANGER = ['Safe', 'Some danger', 'Dangerous', 'Very dangerous'] as const;
export const danger = (s: { kind: SiteKind; tier: number }) => Math.min(3, WORD[s.kind].risk + (WORD[s.kind].risk ? s.tier - 1 : s.tier > 2 ? 1 : 0)) as 0 | 1 | 2 | 3;
export const riches = (tier: number) => ['A little of it', 'A good deal of it', 'The best there is'][tier - 1]!;
/** How far somebody has got with a place, from what they left in the save. */
export type Progress = 'new' | 'been' | 'over';
export const progress = (kind: SiteKind, words: readonly string[] | undefined): Progress => (!words ? 'new' : words.some((w) => WORD[kind].over.includes(w.replace(/\d+$/, ''))) ? 'over' : words.includes('been') ? 'been' : 'new');
export const kindsIn = (g: SiteGroup) => (Object.keys(WORD) as SiteKind[]).filter((k) => WORD[k].group === g);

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
  if (!explorable(sites.terrain.def) || !(Object.keys(WORD) as SiteKind[]).some((k) => want(k) && sites.has(k))) return null;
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
export function sum(sites: readonly { kind: SiteKind }[], cities = 0): string {
  const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], parts: string[] = cities ? [cities === 1 ? 'one city' : `${NUM[cities] ?? cities} cities`] : [], kinds = [...new Set(sites.map((s) => s.kind))];
  for (const k of kinds) { const n = sites.filter((s) => s.kind === k).length, w = n > 1 ? WORD[k].many : WORD[k].one; parts.push(`${n > 1 ? NUM[n] ?? n : /s$/.test(WORD[k].one) ? 'some' : /^[AEIOU]/.test(w) ? 'an' : 'a'} ${w.toLowerCase()}`); }
  const t = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? '';
  return t && t[0]!.toUpperCase() + t.slice(1);
}
