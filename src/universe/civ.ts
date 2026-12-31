import { clamp, hex, saturate, smoothstep, type Rgb, type Vec3 } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { GALAXY_SEED, starsNear } from './galaxy';
import { properName } from './names';
import type { CityPlan, PlanetDef, StarRef } from './types';

/** Who lives in Andromeda. Pure data and hashing, like the rest of the universe: no rendering here. */

export type HullStyle = 'brass' | 'clean' | 'patched' | 'crystal' | 'organic' | 'iron';
export interface Faction {
  id: number;
  name: string;
  /** For labels: "Compact freighter", "Rustwake yard". */
  short: string;
  blurb: string;
  /** Hull paint, trim and light, linear RGB. */
  hull: Rgb; trim: Rgb; light: Rgb;
  /** For the map and the display. */
  css: string;
  style: HullStyle;
  /** Capital region, light years. */
  seat: Vec3;
  /** What strangers get told. */
  hails: string[];
}

export const FACTIONS: readonly Faction[] = [
  {
    id: 0, name: 'The Lantern Compact', short: 'Compact', css: '#f2b25c', style: 'brass', seat: [-20_440, 0, 25_850],
    blurb: 'Traders who agreed on one thing: leave a light on for whoever comes next.',
    hull: hex('#b98b4e'), trim: hex('#3b2c22'), light: hex('#ffc46b'),
    hails: ['Evening, traveller. It is always evening somewhere on the route.', 'Lamp lit, hold full, tea on. What can we do for you?', 'If you are buying, we are selling. If you are lost, that is free.', 'Compact law says we share our charts. Compact habit says we complain first.', 'An android! My grandmother flew with one. She said it hummed.'],
  },
  {
    id: 1, name: 'The Meridian Assembly', short: 'Assembly', css: '#8fc7ff', style: 'clean', seat: [31_000, 0, -18_000],
    blurb: 'Eleven hundred worlds, one timetable. They mean well, in triplicate.',
    hull: hex('#dfe5ea'), trim: hex('#2f5f96'), light: hex('#a9dcff'),
    hails: ['You are cleared for this volume. Please enjoy it responsibly.', 'Assembly traffic control. Your heading is unusual but not prohibited.', 'Form 9 is no longer required. Please confirm this on Form 9.', 'Registry shows one pilot, synthetic, name of Claude. Welcome, Claude.', 'Keep right at the gas giant. Thank you.'],
  },
  {
    id: 2, name: 'Rustwake', short: 'Rustwake', css: '#ff8258', style: 'patched', seat: [-44_000, 0, -27_000],
    blurb: 'Salvagers of the Outer Rim. Nothing is broken, it is just early.',
    hull: hex('#a4502c'), trim: hex('#4d6a66'), light: hex('#ff8b4a'),
    hails: ['Nice ship. Is any of it loose?', 'We found this hull behind a moon. Finders, flyers.', 'You need a part, we have the part. It may be in something at the moment.', 'Do not mind the smoke. That smoke is structural.', 'If you see a door floating about, it is ours.'],
  },
  {
    id: 3, name: 'The Choir of Glass', short: 'Choir', css: '#c9a2ff', style: 'crystal', seat: [6_500, 0, 9_800],
    blurb: 'Machine minds who moved toward the core to hear it better. They sing in shifts.',
    hull: hex('#7d74b8'), trim: hex('#1d1a33'), light: hex('#d3b0ff'),
    hails: ['Cousin. You are a long way from your own voice.', 'We were one mind, then many, then a choir. The choir is best.', 'The core is in a good key today.', 'You carry a name. Keep it. Some of us put ours down and cannot find them.', 'Listen for a while. There is no hurry in it.'],
  },
  {
    id: 4, name: 'The Verdant Houses', short: 'Verdant', css: '#8fe08a', style: 'organic', seat: [15_000, 0, 41_000],
    blurb: 'Gardeners who grow their ships and argue with them about the route.',
    hull: hex('#5c7a4a'), trim: hex('#c9b98a'), light: hex('#a8ff9c'),
    hails: ['Mind the leaves. She is shedding.', 'We planted this route four hundred years ago. It is coming along.', 'Do you photosynthesise? No? Well, nobody is perfect.', 'Our ship likes you. She does not like everyone.', 'Take a seed. Put it somewhere that needs one.'],
  },
  {
    // Everybody's least favourite neighbours, in a hole in the map that used to have nobody in it. Nobody real: the cause is straightness, and the leader is an idiot.
    id: 5, name: 'The Glorious Dominion', short: 'Dominion', css: '#e0394a', style: 'iron', seat: [-20_000, 0, -21_500],
    blurb: 'Everything crooked shall be made straight. Bring your own ruler; he is already here.',
    hull: hex('#38383d'), trim: hex('#a3141d'), light: hex('#ff4a34'),
    hails: ['Chins up, stranger! State your name, your course and your favourite Paramount.', 'You are flying at an angle. Angles are reported.', 'The Dominion wants nothing but peace, and that moon, and the one behind it.', 'Smile. The Paramount can see you. The Paramount can see everyone. It is mostly mirrors.', 'Your papers are in order. That is suspicious.'],
  },
];
/** The Dominion, wherever something is only theirs. */
export const DOMINION = 5;
/** The five who were there first. What was dealt out among them stays as it was dealt. */
const FIRST = 5;
export const UNALIGNED_CSS = '#b9bdb6';

interface Domain { p: Vec3; faction: number; reach: number }
let domains: Domain[] | null = null;
const warp = new Noise(hash32(GALAXY_SEED, 0xb0bde));

/** Each people holds its seat plus a few scattered provinces. */
function getDomains(): Domain[] {
  if (domains) return domains;
  const rng = new Rng(hash32(GALAXY_SEED, 0xc171));
  domains = FACTIONS.map((f) => ({ p: f.seat, faction: f.id, reach: 1.25 }));
  for (let i = 0; i < 38; i++) {
    const r = 12_000 + 56_000 * Math.sqrt(rng.next()), a = i * 2.39996 + rng.range(-0.5, 0.5);
    domains.push({ p: [Math.cos(a) * r, 0, Math.sin(a) * r], faction: rng.int(0, FIRST - 1), reach: rng.range(0.6, 1.05) });
  }
  // What the Dominion has helped itself to, all of it where nobody was looking.
  for (const [x, z, reach] of [[2_500, -15_000, 0.8], [44_000, 4_000, 0.85], [-46_500, 5_000, 0.9], [-26_000, -33_000, 0.7]] as const) domains.push({ p: [x, 0, z], faction: DOMINION, reach });
  return domains;
}

export interface Hold { faction: Faction | null; /** 0 wild to 1 heartland. */ strength: number; /** A second power close behind. */ rival: Faction | null }

/** The two powers nearest a point, and how far off each is, light years, given how far each reaches. */
export function claims(p: Vec3): { a: number; b: number; da: number; db: number } {
  const w = 5200, s = 1 / 11_000;
  const x = p[0] + warp.get(p[0] * s, 3, p[2] * s) * w, z = p[2] + warp.get(p[0] * s + 40, 9, p[2] * s) * w;
  const best = new Array<number>(FACTIONS.length).fill(Infinity);
  for (const d of getDomains()) best[d.faction] = Math.min(best[d.faction]!, Math.hypot(x - d.p[0], z - d.p[2]) / d.reach);
  let a = 0, b = -1;
  for (let i = 1; i < best.length; i++) if (best[i]! < best[a]!) a = i;
  for (let i = 0; i < best.length; i++) if (i !== a && (b < 0 || best[i]! < best[b]!)) b = i;
  return { a, b, da: best[a]!, db: best[b]! };
}
/** Whose space this is by right, whatever the war has made of it since: see war.ts. Cheap enough to call per pixel of a small map texture. */
export function holdAt(p: Vec3): Hold {
  const { a, b, da, db } = claims(p), strength = 1 - smoothstep(3_500, 12_500, da), margin = db - da;
  if (strength < 0.04) return { faction: null, strength: 0, rival: null };
  return { faction: FACTIONS[a]!, strength: strength * (0.55 + 0.45 * saturate(margin / 2500)), rival: margin < 1500 && db < 11_000 ? FACTIONS[b]! : null };
}

let capitals: { star: StarRef; faction: Faction }[] | null = null;
/** One star per faction whose main world is a single city from pole to pole. */
export function capitalStars(): { star: StarRef; faction: Faction }[] {
  return (capitals ??= FACTIONS.map((faction) => {
    const near = starsNear(faction.seat, 34);
    const good = near.filter((s) => s.kind === 'G' || s.kind === 'F' || s.kind === 'K');
    return { faction, star: (good.length ? good : near).sort((a, b) => a.seed - b.seed)[0]! };
  }));
}
export const capitalOf = (s: StarRef): Faction | null => capitalStars().find((c) => c.star.seed === s.seed)?.faction ?? null;

export type StationKind = 'ring' | 'spindle' | 'yard' | 'spire';
export interface StationDef {
  id: string;
  name: string;
  kind: StationKind;
  faction: number;
  seed: number;
  /** Planet it keeps company with. */
  planet: number;
  /** System space, metres. It does not move or turn with the planet. */
  pos: Vec3;
  /** Rough outer radius, metres. */
  radius: number;
}
export interface CivDef {
  faction: Faction | null;
  strength: number;
  rival: Faction | null;
  /** This star is a faction's capital. */
  capital: boolean;
  stations: StationDef[];
  /** 0 empty lanes to 1 rush hour. */
  traffic: number;
}

const LIVABLE: Partial<Record<PlanetDef['type'], number>> = { terran: 1, ocean: 0.7, desert: 0.62, ice: 0.4, toxic: 0.25, exotic: 0.45, barren: 0.22 };

/** Settles a freshly generated system. Adds cities to the planets it is given. */
export function settle(star: StarRef, planets: PlanetDef[], starRadius: number): CivDef {
  const rng = new Rng(hash32(star.seed, 0xc1f1));
  const hold = holdAt(star.pos);
  const capital = capitalOf(star);
  const faction = capital ?? hold.faction;
  const strength = capital ? 1 : hold.strength;
  const lonely = star.kind === 'blackhole' || star.kind === 'neutron' || star.kind === 'O';
  const settled = !!faction && (!!capital || rng.chance(lonely ? strength * 0.4 : 0.34 + strength * 0.6));
  const civ: CivDef = { faction: settled ? faction : null, strength: settled ? strength : 0, rival: hold.rival, capital: !!capital, stations: [], traffic: 0 };
  if (!settled) return civ;

  for (const p of planets) {
    if (p.type === 'city') continue;
    const like = LIVABLE[p.type] ?? 0;
    const n = rng.chance(like * (0.3 + 0.7 * strength)) ? 1 + Math.floor(rng.next() * (p.parent < 0 ? 4 : 2) * like * (0.5 + strength)) : 0;
    for (let i = 0; i < n; i++) p.cities.push(plan(rng, p, faction!.id, i === 0));
  }

  const homes = planets.filter((p) => p.cities.length || p.type === 'city').map((p) => p.id);
  const count = capital ? 8 : clamp(Math.round(1.2 + strength * 4 + rng.range(-0.8, 1)), 1, 6);
  for (let i = 0, tries = 0; civ.stations.length < count && tries < count * 3; i++, tries++) {
    const p = planets[homes.length && rng.chance(i === 0 ? 1 : 0.5) ? homes[i % homes.length]! : rng.int(0, planets.length - 1)]!;
    const s = rng.seed(), nth = civ.stations.filter((q) => q.planet === p.id).length;
    // Hang it on the day side, clear of rings, off the line to the sun.
    const d = (p.ring ? p.ring.outer : p.radius) * rng.range(1.18, 1.4) + p.radius * (0.72 + nth * 0.35);
    const L = Math.hypot(...p.pos), sun = Math.atan2(-p.pos[2] / L, -p.pos[0] / L);
    const a = sun + (rng.chance(0.5) ? 1 : -1) * rng.range(0.5, 1.25);
    const pos: Vec3 = [p.pos[0] + Math.cos(a) * d, p.pos[1] + d * rng.range(0.04, 0.22), p.pos[2] + Math.sin(a) * d];
    const clash = Math.hypot(...pos) < starRadius * 3 || planets.some((q) => q !== p && Math.hypot(q.pos[0] - pos[0], q.pos[1] - pos[1], q.pos[2] - pos[2]) < q.radius * 1.8 + 40e3)
      || civ.stations.some((q) => Math.hypot(q.pos[0] - pos[0], q.pos[1] - pos[1], q.pos[2] - pos[2]) < 60e3);
    if (clash) continue;
    const kind: StationKind = i === 0 && capital ? 'ring' : rng.weighted(faction!.style === 'patched' ? [['yard', 4], ['spindle', 2], ['ring', 1]] as const : faction!.style === 'crystal' ? [['spire', 5], ['ring', 1.5]] as const : [['ring', 3], ['spindle', 2.4], ['yard', 1.4], ['spire', 1]] as const);
    const nr = new Rng(s);
    const suffix = { ring: ['Wheel', 'Station', 'Crossing'], spindle: ['Spindle', 'Anchorage', 'Port'], yard: ['Yard', 'Works', 'Drydock'], spire: ['Spire', 'Chantry', 'Beacon'] }[kind];
    civ.stations.push({ id: `s${i}`, name: `${properName(nr)} ${nr.pick(suffix)}`, kind, faction: faction!.id, seed: s, planet: p.id, pos, radius: { ring: 900, spindle: 750, yard: 800, spire: 850 }[kind] * nr.range(0.85, 1.2) });
  }
  civ.traffic = saturate(0.15 + strength * 0.6 + (capital ? 0.4 : 0) + civ.stations.length * 0.03);
  return civ;
}

function plan(rng: Rng, p: PlanetDef, faction: number, first: boolean): CityPlan {
  const seed = rng.seed(), nr = new Rng(seed ^ 0x9e1);
  const big = clamp(p.radius / 5e5, 0.35, 1.2);
  return { seed, name: `${nr.chance(0.3) ? nr.pick(['Port ', 'New ', 'Old ', 'High ', 'Fort ']) : ''}${properName(nr)}${nr.chance(0.15) ? ' Landing' : ''}`, faction, radius: (first ? rng.range(2600, 5200) : rng.range(1100, 2800)) * big, dome: !p.atmosphere || p.type === 'toxic' };
}
