import { clamp, saturate } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Arche, Genome } from '../render/life-body';

/**
 * What wild animals are like, and what happens when something runs into one. Numbers only: who is where is in game/fauna.ts, and
 * how they fall over is in render/life-ground.ts.
 */
export type Kind = 'docile' | 'skittish' | 'defensive' | 'territorial' | 'predator' | 'ambusher' | 'scavenger';
export type MoveName = 'bite' | 'pinch' | 'charge' | 'pounce' | 'sweep' | 'stomp' | 'kick' | 'spit' | 'dive';
export interface Nature {
  kind: Kind;
  /** Comes for androids without being asked. Everybody else has to be given a reason. */ bold: boolean;
  /** Only once the sun is down. */ night: boolean;
  /** Metres at which it first says something about it, and at which it stops talking. */ warn: number; strike: number;
  /** 0 to 1: how much of a beating it takes before it has somewhere else to be. */ grit: number;
  /** 0 to 1: what it thinks of gunfire, of a rover's horn, and of a lamp in the dark. */ gun: number; horn: number; lamp: number;
  moves: MoveName[];
}

/** One way of hurting somebody. Seconds of warning, of doing it, and of being sorry; metres it covers and catches; points and how hard it throws. */
export interface Move { wind: number; go: number; spent: number; from: number; reach: number; hurt: number; shove: number; /** Times its walk. */ pace: number; say: string }
export const MOVES: Record<MoveName, Move> = {
  bite: { wind: 0.55, go: 0.34, spent: 0.9, from: 2.6, reach: 0.5, hurt: 20, shove: 3.2, pace: 4, say: 'Biting' },
  pinch: { wind: 0.5, go: 0.3, spent: 0.8, from: 1.7, reach: 0.4, hurt: 10, shove: 2, pace: 4, say: 'Pinching' },
  charge: { wind: 0.95, go: 1.9, spent: 1.5, from: 19, reach: 0.45, hurt: 30, shove: 9, pace: 9, say: 'Charging. Step aside' },
  pounce: { wind: 0.7, go: 0.75, spent: 1.3, from: 8.5, reach: 0.6, hurt: 16, shove: 2, pace: 0, say: 'About to leap' },
  sweep: { wind: 0.7, go: 0.42, spent: 1, from: 3.2, reach: 1.1, hurt: 22, shove: 8.5, pace: 0, say: 'Swinging its tail' },
  stomp: { wind: 0.95, go: 0.3, spent: 1.4, from: 3.4, reach: 1.3, hurt: 36, shove: 7, pace: 0, say: 'Rearing up' },
  kick: { wind: 0.6, go: 0.3, spent: 0.9, from: 2.1, reach: 0.6, hurt: 15, shove: 8, pace: 3, say: 'Kicking' },
  spit: { wind: 0.75, go: 0.25, spent: 1.2, from: 17, reach: 1.1, hurt: 11, shove: 0.6, pace: 0, say: 'Spitting' },
  dive: { wind: 1.1, go: 2.2, spent: 5, from: 60, reach: 1.2, hurt: 16, shove: 7, pace: 0, say: 'Diving' },
};
/** What each body has to do it with. The first is what it would rather do. */
const ARMS: Record<Arche, MoveName[]> = {
  dainty: ['charge', 'kick'], heavy: ['charge', 'stomp'], colossus: ['stomp', 'sweep'], stilt: ['kick', 'stomp'], cat: ['pounce', 'bite'], biped: ['charge', 'bite'],
  ostrich: ['kick', 'charge'], sprawler: ['bite', 'sweep', 'spit'], hopper: ['kick'], scuttler: ['pinch'], dome: ['sweep', 'bite'],
};
/** How much more of everything a larger one does. */
export const might = (s: number) => clamp(0.3 + 0.58 * s, 0.35, 2.1);

export type Danger = 'calm' | 'night' | 'wild';
/** Whether a world has anything on it that would eat somebody. Two in five do, and a quarter of those keep it for the dark. */
export function dangerOf(seed: number): Danger {
  const r = new Rng(hash32(seed, 0xfa95)); return !r.chance(0.42) ? 'calm' : r.chance(0.25) ? 'night' : 'wild';
}

export interface Body { arche: Arche; size: number; hunts: number; /** The first kind on a world gets the job if nobody better placed has it. */ first?: boolean; /** Has hunters of its own. */ lush?: boolean }
export function natureOf(seed: number, b: Body, danger: Danger): Nature {
  const r = new Rng(hash32(seed, 0x7e3b9)), rough = danger !== 'calm', big = b.size > 2.6; let kind: Kind;
  if (b.hunts) kind = r.weighted([['predator', 6], ['ambusher', b.arche === 'cat' ? 2.6 : 1], ['scavenger', rough ? 0.8 : 2.5]] as const);
  else if (b.size < 0.36) kind = b.arche === 'scuttler' && r.chance(0.4) ? 'defensive' : r.chance(0.75) ? 'skittish' : 'docile';
  else {
    const W: Record<Arche, [number, number, number, number, number]> = {
      // docile, skittish, defensive, territorial, ambusher
      dainty: [3, 6, 0.6, 0.5, 0], heavy: [3, 0.6, 4, 2, 0], colossus: [5, 0, 4, 1, 0], stilt: [5, 2.5, 2, 0.4, 0], cat: [0, 1, 1, 2, 3], biped: [1, 1, 2, 3, 1], ostrich: [2, 5, 1, 2, 0],
      sprawler: [2, 1.5, 2, 3, 2.5], hopper: [3, 6, 0.3, 0, 0], scuttler: [0.5, 4, 3.5, 0.6, 0], dome: [3, 0, 5, 1.2, 0],
    }, w = W[b.arche];
    kind = r.weighted([['docile', w[0]], ['skittish', w[1]], ['defensive', w[2]], ['territorial', rough ? w[3] * 1.5 : 0], ['ambusher', rough ? w[4] * 1.5 : 0]] as const);
  }
  // Somewhere with a bad name has to have earned it.
  if (rough && b.first) { if (b.hunts && kind === 'scavenger') kind = 'predator'; else if (!b.hunts && !b.lush) kind = b.arche === 'sprawler' && r.chance(0.5) ? 'ambusher' : 'territorial'; }
  const bold = rough && (kind === 'predator' || kind === 'territorial' || kind === 'ambusher'), k = Math.sqrt(b.size);
  const own = ARMS[b.arche].filter((m) => (m === 'spit' ? r.chance(0.55) : m === 'stomp' ? b.size > 1.4 || b.arche !== 'heavy' : true));
  const warn = kind === 'territorial' ? 17 + 7 * k : kind === 'defensive' ? 8 + 6 * k : kind === 'predator' ? 34 : kind === 'ambusher' ? 0 : 7 + 3 * k;
  const strike = kind === 'territorial' ? warn * r.range(0.55, 0.68) : kind === 'defensive' ? 3 + 2.4 * k : kind === 'predator' ? 14 : kind === 'ambusher' ? 5.5 + 2 * k : 2;
  const brave = kind === 'territorial' || kind === 'defensive' ? 0.72 : kind === 'predator' ? 0.6 : 0.4;
  return {
    kind, bold, night: bold && danger === 'night', warn: Math.round(warn), strike: Math.round(strike), grit: clamp(brave + r.range(-0.12, 0.12) + (big ? 0.15 : 0), 0.2, 0.95),
    gun: clamp((kind === 'predator' ? 0.45 : kind === 'skittish' ? 1 : 0.3) + r.range(-0.2, 0.2) - (big ? 0.2 : 0), 0, 1), horn: r.chance(0.45) ? r.range(0.5, 1) : r.range(0, 0.25), lamp: danger === 'night' || r.chance(0.3) ? r.range(0.5, 1) : 0, moves: own,
  };
}
/** Something with wings and a wingspan to match, on a world that goes in for that. */
export const swoops = (seed: number, size: number, danger: Danger) => danger !== 'calm' && size > 2 && new Rng(hash32(seed, 0xd1fe)).chance(0.6);

/** Plain words for the scanner. */
export function words(n: Nature): string {
  const dark = n.night ? ' at night' : '';
  switch (n.kind) {
    case 'docile': return 'Docile. Does not attack unless you hurt it or rush at its young.';
    case 'skittish': return 'Skittish. Runs away if you come close.';
    case 'defensive': return `Defensive. Warns you first, and attacks if you come within ${n.strike} m.`;
    case 'territorial': return `Territorial. Attacks${dark} if you come within ${n.strike} m.`;
    case 'predator': return n.bold ? `Predator. Hunts you${dark}${n.moves[0] === 'pounce' ? ' and leaps' : ''}.` : 'Predator. Hunts other animals, and charges you only if you come close.';
    case 'ambusher': return n.bold ? `Ambusher. Lies still${dark} and attacks if you come within ${n.strike} m.` : 'Ambusher. Lies in wait for other animals, and charges you only if you come close.';
    case 'scavenger': return 'Scavenger. Eats the dead, and leaves the living alone.';
  }
}
/** What puts it off, in the same manner. */
export function dread(n: Nature): string { const l = [n.gun > 0.6 && 'gunfire', n.horn > 0.45 && 'a rover horn', n.lamp > 0.45 && 'bright lamps at night'].filter((x): x is string => !!x); return l.length ? `Afraid of ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0]}.` : ''; }

// ---- Making up its mind

export interface Sense {
  /** Metres to the nearest of the player's party. */ d: number;
  /** One of them has been hurt lately, and by the player. */ hurt: boolean;
  /** 0 to 1, how much of the worst off is left; and of the group. */ hp: number; left: number;
  dark: boolean; awake: boolean;
  /** The player is in something with wheels, or up in the air. */ car: boolean; high: boolean;
  /** 0 to 1 how frightened it has just been. */ fright: number;
  /** Has had enough of it for now. */ sated: boolean;
}
export type Mind = 'calm' | 'watch' | 'warn' | 'stalk' | 'lurk' | 'fight' | 'rout';
/** What a group does next, given what it was doing. The same answer for the same question, always. */
export function decide(n: Nature, s: Sense, was: Mind): Mind {
  if (s.high) return 'calm';
  const on = n.bold && (!n.night || s.dark) && s.awake, tough = n.kind !== 'docile' && n.kind !== 'skittish' && n.kind !== 'scavenger';
  if (s.hurt && !tough) return 'rout';
  if (tough && (s.hp < 1 - n.grit || s.left <= 0.5) && (s.hurt || was === 'fight' || was === 'rout')) return 'rout';
  if (s.fright > 0.5 && (was !== 'calm' || !tough)) return 'rout';
  if (s.hurt) return s.d < 90 ? 'fight' : 'calm';
  if (s.sated) return 'calm';
  const go = was === 'fight';
  switch (n.kind) {
    case 'docile': case 'scavenger': return s.d < n.warn ? 'watch' : 'calm';
    case 'skittish': return s.d < n.warn ? 'rout' : 'calm';
    case 'defensive': return s.d < n.strike * (go ? 2.2 : 1) ? 'fight' : s.d < n.warn ? 'warn' : 'calm';
    case 'territorial': return !on ? (s.d < n.warn * 0.5 ? 'watch' : 'calm') : s.d < (go ? n.warn * 1.7 : n.strike) ? 'fight' : s.d < n.warn ? 'warn' : 'calm';
    case 'predator': return !on ? 'calm' : s.d < (go ? 60 : n.strike) ? 'fight' : s.d < (was === 'stalk' ? 95 : 70) ? 'stalk' : 'calm';
    case 'ambusher': return !on ? 'calm' : s.d < (go ? 26 : n.strike) ? 'fight' : s.d < 60 ? 'lurk' : 'calm';
  }
}

/** How close to a young one a gentle animal lets somebody come at a run, and at what distance it stops asking. Whoever goes slowly is let through. */
export const guardAt = (size: number) => 3.2 + size * 1.8;
/** What a gentle one makes of somebody that near to its young: `v` metres a second, `d` metres off, `t` seconds since it first said so. */
export function guards(size: number, d: number, v: number, was: Mind, t: number): Mind | null {
  const r = guardAt(size); if (was === 'fight') return d < r * 2.6 && t < 7 ? 'fight' : null;
  if (was === 'warn') return d > r * 1.8 || (v < 1.4 && t > 5) ? null : d < r * 0.55 && t > 2.2 && v > 1.4 ? 'fight' : 'warn';
  return d < r && v > 2.4 ? 'warn' : null;
}

// ---- Weight

/** Kilograms, from the shape: a body is a barrel, more or less, and more or less water. */
export const massOf = (g: Pick<Genome, 'T' | 'belly' | 'chest' | 'dome'>, s: number) => 1080 * Math.PI * (g.T + 0.35) * ((g.belly[0] * g.belly[1] + g.chest[0] * g.chest[1]) / 2) * (g.dome ? 1.55 : 1) * s ** 3;
export const lifeOf = (s: number) => 24 * Math.pow(s, 1.4);
export interface Crash { /** How little it gives, 0 to 1: what the thing with wheels feels. */ heavy: number; /** Metres a second it is sent off at. */ dv: number; /** Points, of `lifeOf`. */ harm: number; what: 'nudge' | 'stagger' | 'down' }
/** `M` kilograms meet `m` at `v` metres a second. */
export function crash(M: number, m: number, v: number, s: number): Crash {
  const heavy = m / (m + M), dv = (v * 1.15 * M) / (M + m);
  return { heavy, dv, harm: dv < 2 ? 0 : lifeOf(s) * ((dv - 1) / 8.5) ** 2, what: dv < 0.9 ? 'nudge' : dv < 2.6 ? 'stagger' : 'down' };
}
/** How much of a hit gets through, by where it lands: 1 is the middle of it. `along` is metres forward of the middle over half its length, `up` the same for height. */
export const soft = (g: Pick<Genome, 'dome'>, along: number, head: boolean) => (head ? 1.9 : g.dome ? (along > 0.75 ? 1 : 0.4) : 1);
export const scared = (n: Nature | undefined, by: 'gun' | 'horn', near: number) => saturate((n ? n[by] : 1) * near * 1.4);
