import type { Rng } from '../core/rng';

/** Two people on a round floor, and the one who leaves it first has lost. Nobody is hit: one leans, goes, and had better have aimed. */
export const RING = 3.5;
export type Mood = 'set' | 'lean' | 'go' | 'lost' | 'out';
export interface Pusher { x: number; z: number; vx: number; vz: number; /** Which way they face, radians: 0 is -z. */ a: number; mood: Mood; t: number; /** 0 a beginner, 1 nobody you want to meet. */ skill: number; /** Harder to shift. */ weight: number; rest: number; /** Set feet, after being shoved twice in the same place. */ dug: number }
export const pusher = (x: number, z: number, skill: number, weight = 1): Pusher => ({ x, z, vx: 0, vz: 0, a: Math.atan2(x, z), mood: 'set', t: 0, skill, weight, rest: 1.1, dug: 0 });
/** How long the lean lasts that says a lunge is coming. */
export const warning = (skill: number) => 0.72 - 0.34 * skill;
/** What a shove does to somebody: metres a second, along x z. Twice as much when they have just missed, a third when their feet are set. */
export function shove(o: Pusher, dx: number, dz: number, hard: number) { const l = Math.hypot(dx, dz) || 1, k = (hard * (o.mood === 'lost' ? 2 : o.mood === 'lean' ? 1.35 : o.dug > 1.5 ? 0.4 : 1)) / o.weight; o.vx += (dx / l) * k; o.vz += (dz / l) * k; o.dug = Math.min(3, o.dug + 1); if (o.mood === 'lean') { o.mood = 'set'; o.rest = 0.5; } }
/** One of them thinks and moves for a moment. `foe` is where the other is; returns how hard the other has been hit, and which way, or null. */
export function think(o: Pusher, foe: { x: number; z: number; mood?: Mood }, dt: number, r: Rng): { x: number; z: number; k: number } | null {
  if (o.mood === 'out') return null; let hit: { x: number; z: number; k: number } | null = null; const dx = foe.x - o.x, dz = foe.z - o.z, d = Math.hypot(dx, dz) || 1e-3, face = Math.atan2(-dx, -dz); o.t += dt; o.rest -= dt; o.dug = Math.max(0, o.dug - dt * 0.9);
  const turn = (k: number) => { let e = face - o.a; while (e > Math.PI) e -= Math.PI * 2; while (e < -Math.PI) e += Math.PI * 2; o.a += Math.max(-k * dt, Math.min(k * dt, e)); };
  let wx = 0, wz = 0; const mid = Math.hypot(o.x, o.z);
  if (o.mood === 'set') {
    turn(5); const want = 1.75, go = 1.1 + 1.1 * o.skill; if (d > want) { wx = (dx / d) * go; wz = (dz / d) * go; } else { // Round towards the middle, which is the place to be.
      const s = o.x * dz - o.z * dx > 0 ? 1 : -1; wx = (-dz / d) * s * 0.5 * go; wz = (dx / d) * s * 0.5 * go; } if (mid > RING * 0.62) { wx -= (o.x / mid) * go * (0.5 + o.skill); wz -= (o.z / mid) * go * (0.5 + o.skill); }
    // Somebody coming: out of the way, if they are quick enough and have seen it.
    if (foe.mood === 'go' && d < 1.9 && r.chance(dt * 9 * o.skill)) { const s = r.chance(0.5) ? 1 : -1; o.vx += (-dz / d) * s * 3.6; o.vz += (dx / d) * s * 3.6; }
    if (o.rest <= 0 && d < 2.3) { o.mood = 'lean'; o.t = 0; }
  } else if (o.mood === 'lean') { turn(3.2); if (o.t > warning(o.skill)) { o.mood = 'go'; o.t = 0; const v = 5.2 + 1.4 * o.skill; o.vx = -Math.sin(o.a) * v; o.vz = -Math.cos(o.a) * v; } }
  else if (o.mood === 'go') {
    const ahead = -Math.sin(o.a) * dx - Math.cos(o.a) * dz; if (d < 0.95 && ahead > 0.2) { hit = { x: -Math.sin(o.a), z: -Math.cos(o.a), k: 6.2 + 2 * o.skill }; o.mood = 'set'; o.rest = 0.9 + 0.9 * (1 - o.skill) + 0.5 * r.next(); o.vx *= 0.15; o.vz *= 0.15; }
    else if (o.t > 0.34) { o.mood = 'lost'; o.t = 0; }
  } else if (o.mood === 'lost' && o.t > 1.15 - 0.45 * o.skill) { o.mood = 'set'; o.rest = 0.6 + 0.8 * (1 - o.skill); }
  // Feet: they go where they want to unless they are sliding, and a slide runs out.
  const slide = Math.hypot(o.vx, o.vz), grip = o.mood === 'go' ? 0.6 : o.mood === 'lost' ? 3 : slide > 2 ? 2.5 : 5; const k = Math.max(0, 1 - grip * dt); o.vx *= k; o.vz *= k; if (slide > 1.4) { wx *= 0.25; wz *= 0.25; } o.x += (o.vx + wx) * dt; o.z += (o.vz + wz) * dt;
  if (d < 0.62 && hit === null) { const e = (0.62 - d) * 0.5; o.x -= (dx / d) * e; o.z -= (dz / d) * e; } if (Math.hypot(o.x, o.z) > RING + 0.12) { o.mood = 'out'; o.t = 0; } return hit;
}
/** A whole round between two of them, for the tests and for whoever wants to know how it would have gone. True if the first wins. */
export function round(a: Pusher, b: Pusher, r: Rng, most = 90): boolean | null {
  for (let t = 0; t < most; t += 1 / 30) { const h = think(a, b, 1 / 30, r); if (h) shove(b, h.x, h.z, h.k); const g = think(b, a, 1 / 30, r); if (g) shove(a, g.x, g.z, g.k); if (a.mood === 'out') return false; if (b.mood === 'out') return true; } return null;
}
