import { clamp, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { CityLayout } from './citylayout';
import type { Block, Vol } from './cityvol';
import { intoBlock } from './hullhit';
import { height, parts, volume, worn } from './wreck';

/** What a battle does to the houses along its street: which there are to hit, what has been done to them before anybody looks, and where a shell meets the wall. Pure sums; game/havoc.ts brings them down. */

export interface House {
  o: Block; s: number;
  /** Its widest part at the ground, block metres. */ x: number; z: number; hx: number; hz: number;
  H: number; V: number;
  /** The crossing it is nearest to, how far off, and which way that is from its middle, block axes. */ i: number; d: number; tx: number; tz: number;
}
/** How far from a crossing a house is still part of the battle, metres. */
export const REACH = 170;
/** At most so many buildings brought down in one battle, on top of what was down already. */
export const RAZED = 16;

const e: Vec3 = [0, 0, 0];
/** Every house worth shelling near a row of crossings, planet axes. Public buildings are left alone: there are rooms in them, with people one may be talking to. */
export function houses(L: CityLayout, corners: readonly Vec3[]): House[] {
  const out: House[] = [], seen = new Set<number>();
  for (const c of corners) {
    const l = Math.hypot(...c), at = L.toCell(c[0] / l, c[1] / l, c[2] / l);
    for (let x = at.cx - 3; x <= at.cx + 3; x++) for (let y = at.cy - 3; y <= at.cy + 3; y++) {
      if (x < 0 || y < 0 || x >= L.N || y >= L.N) continue;
      const o = L.fetch(at.face, x, y); if (!o || seen.has(o.key) || (o.kind !== 'built' && o.kind !== 'quarter') || o.zone?.civic) continue; seen.add(o.key);
      const vols = o.intact ?? o.vols, done = new Set<number>();
      for (const v of vols) {
        if (done.has(v.seed) || v.b > 1.5 || Math.min(v.hx, v.hz) < 2.5 || v.t < 5) continue; done.add(v.seed);
        const vs = parts({ kind: o.kind, vols }, { s: v.seed, x: v.x, z: v.z }), b = vs.reduce<Vol>((a, q) => (q.b <= 1.5 && q.hx * q.hz > a.hx * a.hz ? q : a), v);
        let i = 0, d = Infinity, tx = 1, tz = 0;
        corners.forEach((k, n) => { intoBlock(o, L.R, k[0], k[1], k[2], e); const m = Math.hypot(e[0] - b.x, e[2] - b.z); if (m < d) { d = m; i = n; tx = (e[0] - b.x) / m; tz = (e[2] - b.z) / m; } });
        if (d < REACH) out.push({ o, s: v.seed, x: b.x, z: b.z, hx: b.hx, hz: b.hz, H: height(vs), V: volume(vs), i, d, tx, tz });
      }
    }
  }
  return out;
}

export interface Blow { h: House; at: Vec3; /** Which way it is pushed, block axes. */ dx: number; dz: number; hurt: number }
/** A spot on the side that faces the street, `up` of the way to the roof, `along` -1 to 1 of its width. */
export function face(h: House, up: number, along: number): Vec3 {
  const wide = Math.abs(h.tx) / h.hx > Math.abs(h.tz) / h.hz;
  return wide ? [h.x + Math.sign(h.tx) * h.hx, h.H * up, h.z + along * h.hz * 0.8] : [h.x + along * h.hx * 0.8, h.H * up, h.z + Math.sign(h.tz) * h.hz];
}
export const blow = (h: House, r: Rng, hurt: number): Blow => ({ h, at: face(h, h.H < 14 ? r.range(0.3, 0.7) : r.range(0.12, 0.85), r.range(-1, 1)), dx: -h.tx + r.range(-0.7, 0.7), dz: -h.tz + r.range(-0.7, 0.7), hurt });
/** One shell, in the same points as the ship's guns. Small houses are given a few to live, so that one can see it coming; a tower takes what it is given. */
export const shellHurt = (r: Rng, h: House) => Math.min(h.V / 118, 420) * r.range(0.75, 1.3) * (r.chance(0.15) ? 1.8 : 1) + 25;

/** A battle has been going on for a while by the time anybody gets there: the nearer the street the worse it is, and worst where the attackers have already been. */
export function scars(all: readonly House[], seed: number, taken: (i: number) => boolean): Blow[] {
  const out: Blow[] = [];
  for (const h of all) {
    const r = new Rng(hash32(seed, h.s, h.o.key & 0xffffff)), k = clamp(1.15 - h.d / REACH, 0, 1) * (taken(h.i) ? 0.95 : 0.5);
    if (!r.chance(k * 0.8)) continue;
    // Most have lost a wall or a corner; one in four has had far more than it could stand.
    const n = r.chance(0.28) ? r.range(5, 13) : r.range(0.7, 2.6);
    out.push(blow(h, r, n * shellHurt(r, h)));
  }
  // Never the whole street: something has to be left to fight over.
  const down = (b: Blow) => { const h = b.h; return worn(parts({ kind: h.o.kind, vols: h.o.intact ?? h.o.vols }, { s: h.s, x: h.x, z: h.z }), b.at[1], b.hurt, h.o.kind).how >= 3; };
  let fallen = 0; const most = Math.max(3, Math.round(all.length * 0.16));
  return out.sort((a, b) => a.h.d - b.h.d).flatMap((b) => { return down(b) && ++fallen > most ? [] : [b]; }).slice(0, 42);
}
