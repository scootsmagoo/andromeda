import { lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { hash32 } from '../core/rng';
import type { Noise } from '../core/noise';
import { dealt, type Hand, type Lay } from './plants';
import type { SurfaceSample, Terrain } from './terrain';
import type { PlanetType } from './types';

/**
 * What the ground between places is like: where there is turf and where bare earth, woods with openings in them, brooks with wet banks, which
 * sort of wood it is. The workers paint the ground by it and plant by it, so a mossy bank is mossy in both. Pure, and the same in every thread.
 */
/** Turf, woods, brooks: how much of each a sort of world goes in for. */
const SORT: Partial<Record<PlanetType, { turf: number; wood: number; brook: boolean }>> = {
  terran: { turf: 1, wood: 1, brook: true }, ocean: { turf: 1, wood: 1, brook: true }, exotic: { turf: 1, wood: 1, brook: false }, toxic: { turf: 0.7, wood: 0.9, brook: true }, desert: { turf: 0.34, wood: 0.5, brook: false }, ice: { turf: 0.3, wood: 0.5, brook: false },
};
/** Metres between one brook and the next, about, and half the width of one. */
const BROOK = 620, WET = 1.15;
export class Verdure {
  readonly hand: Hand; private n: Noise; private R: number; private sort: { turf: number; wood: number; brook: boolean } | undefined; private o: number;
  private turfTone: Rgb; private mossTone: Rgb; private leafTone: Rgb; private strawTone: Rgb; private deepTone: Rgb; private mud: Rgb; private bedTone: Rgb;
  constructor(readonly t: Terrain) {
    const d = t.def, p = d.palette; this.hand = dealt(d); this.n = t.noise; this.R = t.R; this.sort = d.atmosphere ? SORT[d.type] : undefined; this.o = hash32(d.seed, 0x3e2d) % 9000;
    const T = this.hand.tones, k = d.type === 'ice' ? 0.8 : d.type === 'desert' ? 0.9 : 0.62; this.turfTone = [p.grass[0] * k, p.grass[1] * k, p.grass[2] * k]; this.mossTone = [T.moss[0] * 0.7, T.moss[1] * 0.7, T.moss[2] * 0.7];
    this.strawTone = [(T.dry[0] + p.grass[0] * 0.5) * 0.52, (T.dry[1] + p.grass[1] * 0.5) * 0.52, (T.dry[2] + p.grass[2] * 0.5) * 0.46]; this.deepTone = [p.grass[0] * 0.26, p.grass[1] * 0.36, p.grass[2] * 0.36];
    this.leafTone = [(T.bark[0] + T.dry[0]) * 0.25, (T.bark[1] + T.dry[1]) * 0.23, (T.bark[2] + T.dry[2]) * 0.2]; this.mud = [p.low[0] * 0.42 + 0.012, p.low[1] * 0.36 + 0.01, p.low[2] * 0.32 + 0.008]; this.bedTone = [T.stone[0] * 0.42, T.stone[1] * 0.42, T.stone[2] * 0.4];
  }
  /** Metres from the middle of the nearest brook, or so, negative on one side of it. Meant for where it is nearly nought. */
  brook(x: number, y: number, z: number): number { const k = 1 / BROOK; return (this.n.get(x * k + 31, y * k, z * k - 7) + 0.16 * this.n.get(x * k * 6.1, y * k * 6.1 + 3, z * k * 6.1)) * BROOK * 0.62; }
  hasBrooks() { return !!this.sort?.brook; }
  /** `x y z` is a unit direction, `slope` the dot of the ground with straight up. `minWave` leaves out what is finer than that. */
  at(dx: number, dy: number, dz: number, h: number, slope: number, s: SurfaceSample, out: Lay, minWave = 2): Lay {
    const S = this.sort, n = this.n, R = this.R, x = dx * R + this.o, y = dy * R, z = dz * R, sea = !!this.t.def.ocean; out.turf = out.wood = out.glade = out.damp = out.brook = out.bank = out.shore = 0; out.grove = 0.5;
    out.rock = saturate(s.rock); out.snow = s.snow; out.high = smoothstep(500, 1350, h);
    if (!S || s.urban > 0.02) { if (s.urban > 0.02) out.rock = 0; return out; }
    const dry = sea ? smoothstep(1.5, 5, h) : 1, wide = n.fbm(x, y, z + 500, 1700, 2, minWave, 0.5), steep = smoothstep(0.1, 0.26, 1 - slope);
    out.damp = saturate(0.45 + wide * 0.9 - out.high * 0.3) * dry; out.shore = sea ? dry * (1 - smoothstep(7, 20, h)) : 0;
    const level = smoothstep(0.95, 0.985, slope) * (1 - out.high) * dry;
    if (S.brook && level > 0 && minWave < 60) { const b = Math.abs(this.brook(x - this.o, y, z)), w = WET * (0.6 + out.damp); out.brook = level * (1 - smoothstep(w * 0.8, w * 1.25, b)); out.bank = level * (1 - smoothstep(w * 1.5, w * 1.5 + 6, b)) * (1 - out.brook); }
    // Turf comes in patches with edges, closed where it is wet and worn through where it is dry.
    const patch = n.fbm(x + 77, y, z, 46, 3, minWave, 0.55), bare = smoothstep(0.02, 0.2, patch - 0.22 - (out.damp - 0.5) * 0.7 - (S.turf - 1) * 0.75 + out.high * 0.22 + steep * 0.3);
    out.turf = (1 - bare) * (1 - steep) * dry * (1 - 0.75 * out.shore) * (1 - saturate(s.snow * 1.4)) * (1 - out.brook) * (1 - saturate(s.lava * 3));
    // Woods, with openings and edges. The broad shape is the one the trees always had.
    const stand = smoothstep(-0.12, 0.38, n.fbm(x - this.o + 4000, y, z, 900, 3, 20, 0.55)), hole = smoothstep(0.2, 0.34, n.get(x / 120, y / 120 + 9, z / 120));
    const w = stand * S.wood * (1 - smoothstep(0.35, 0.8, out.high)) * (1 - steep) * smoothstep(3, 9, sea ? h : 99) * (1 - out.brook);
    out.glade = smoothstep(0.25, 0.6, w) * hole; out.wood = w * (1 - hole); out.grove = saturate(0.5 + 1.1 * n.fbm(x, y + 800, z, 1500, 2, 30, 0.5));
    return out;
  }
  /** Lays the colours of that over the bare ground. */
  paint(l: Lay, s: SurfaceSample, dx: number, dy: number, dz: number, minWave = 2) {
    if (!this.sort) return; const R = this.R, fine = this.n.fbm(dx * R, dy * R + 60, dz * R, 15, 2, minWave, 0.6), mix = (c: Rgb, t: number) => { s.r += (c[0] - s.r) * t; s.g += (c[1] - s.g) * t; s.b += (c[2] - s.b) * t; };
    const ice = this.t.def.type === 'ice', hot = this.t.def.type === 'desert', under = l.wood * (1 - l.snow);
    // No meadow is one green: straw on the dry rises, deep green where the wet stands, in drifts a stone's throw and more across.
    const broad = ice || l.turf < 0.02 ? 0 : this.n.fbm(dx * R + 210, dy * R, dz * R + 90, 170, 3, minWave, 0.55) + (0.5 - l.damp) * 0.25;
    mix(this.turfTone, l.turf * (ice ? 0.35 : hot ? 0.5 : 0.78) * lerp(0.8, 1, saturate(0.5 + fine * 1.5)));
    if (broad > 0.04) mix(this.strawTone, smoothstep(0.04, 0.42, broad) * l.turf * 0.6 * (1 - under)); else if (broad < -0.06) mix(this.deepTone, smoothstep(0.06, 0.4, -broad) * l.turf * 0.55);
    // Under trees it is dark, and moss takes the damp half of it.
    if (!hot && !ice) { mix(this.leafTone, under * (0.45 + 0.35 * saturate(0.5 + fine * 2))); mix(this.mud, under * 0.25); mix(this.mossTone, smoothstep(0.02, 0.22, fine + (l.damp - 0.5) * 0.3 + l.bank * 0.25 - 0.08) * saturate(under * 0.8 + l.bank * 0.8)); }
    mix(this.mud, l.bank * 0.35); mix(this.bedTone, l.brook);
    s.green = Math.max(s.green, l.turf * (ice || hot ? 0.45 : 0.85)) * (1 - l.brook);
  }
}
const made = new WeakMap<Terrain, Verdure>();
export const verdureOf = (t: Terrain) => { let v = made.get(t); if (!v) made.set(t, (v = new Verdure(t))); return v; };
export const blank = (): Lay => ({ turf: 0, wood: 0, glade: 0, damp: 0, brook: 0, bank: 0, high: 0, shore: 0, snow: 0, rock: 0, grove: 0.5 });
