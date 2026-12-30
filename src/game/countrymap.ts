import * as THREE from 'three';
import { clamp } from '../core/math';
import { spend } from '../core/spare';
import type { PlanetBody } from '../render/planet';
import type { Lens } from '../ui/mapink';
import type { Land } from '../ui/minimap';
import type { Leg, Lot } from '../universe/outskirts';
import type { SurfaceSample } from '../universe/terrain';
import { countryOf } from './countryside';

/** The lie of the land for the round map, when there is no town to draw: hills with the light on them, water, and the roads. Drawn a few rows at a time on a sheet a good deal larger than the map, which is only taken again when the player nears its edge. */

const N = 104, V = () => new THREE.Vector3();
interface Sheet { can: HTMLCanvasElement; at: THREE.Vector3; x: THREE.Vector3; z: THREE.Vector3; half: number }
/** What there is out there that belongs on a road map, and has no blip of its own kind elsewhere. */
export const mapped = (l: Lot) => l.kind !== 'wayside';

export class CountryMap implements Land {
  private body: PlanetBody | null = null; private sheet: Sheet | null = null; private spare: HTMLCanvasElement | null = null; private job: Generator<void, void> | null = null;
  /** Roads: points of each stretch that is near, planet axes, and how wide. */
  private ways: { pts: Float32Array; half: number; id: string }[] = []; private near: { leg: Leg; id: string }[] = [];
  /** Lots within reach, nearest first. */ lots: readonly Lot[] = []; private from = V();

  /** Says where the player is and how much is shown. Does its share of the drawing. */
  update(body: PlanetBody, me: THREE.Vector3, span: number) {
    if (body !== this.body) { this.body = body; this.sheet = null; this.job = null; this.ways = []; this.near = []; this.lots = []; }
    const s = this.sheet, want = span * 1.75;
    if (!this.job && (!s || s.at.distanceTo(me) > s.half - span * 1.32 || s.half > want * 2.6)) this.job = this.draws(body, me.clone(), want);
    if (this.job) spend(1.6, () => { const n = this.job!.next(); if (n.done) this.job = null; return !!n.done; });
  }
  private *draws(b: PlanetBody, at: THREE.Vector3, half: number): Generator<void, void> {
    const T = b.terrain!, R = b.def.radius, C = countryOf(b), up = at.clone().normalize(), x = V().crossVectors(V().set(0.13, 0.97, 0.21), up).normalize(), z = V().crossVectors(x, up), p = V(), H = new Float32Array((N + 2) ** 2), cell = (half * 2) / N, o: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 };
    const to = (i: number, j: number) => p.copy(up).multiplyScalar(R).addScaledVector(x, (i - N / 2) * cell).addScaledVector(z, (j - N / 2) * cell).normalize();
    for (let j = 0; j < N + 2; j++) for (let i = 0; i < N + 2; i++) { to(i, j); H[j * (N + 2) + i] = T.height(p.x, p.y, p.z, cell * 1.6); if (i % 26 === 25) yield; }
    // Colours of the ground change slowly, so every fourth point will do.
    const M = N / 4 + 1, col = new Float32Array(M * M * 3); for (let j = 0; j < M; j++) { for (let i = 0; i < M; i++) { to(i * 4, j * 4); T.surface(p.x, p.y, p.z, H[Math.min(N + 1, j * 4) * (N + 2) + Math.min(N + 1, i * 4)]!, 0.97, o); const l = o.r * 0.3 + o.g * 0.59 + o.b * 0.11, k = 0.6; col.set([l + (o.r - l) * k, l + (o.g - l) * k, l + (o.b - l) * k], (j * M + i) * 3); } yield; }
    const can = (this.spare ??= document.createElement('canvas')); can.width = can.height = N; const g = can.getContext('2d')!, img = g.createImageData(N, N), d = img.data, wet = !!b.def.ocean, hot = b.def.type === 'molten';
    let lo = 1e9, hi = -1e9; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const h = H[j * (N + 2) + i]!, gx = (H[j * (N + 2) + i + 1]! - h) / cell, gz = (H[(j + 1) * (N + 2) + i]! - h) / cell, light = clamp(1 + (gx + gz) * 1.5, 0.45, 1.6), rise = (h - lo) / Math.max(30, hi - lo), c = (Math.min(M - 1, Math.round(j / 4)) * M + Math.min(M - 1, Math.round(i / 4))) * 3, e = (j * N + i) * 4, line = Math.abs(gx) + Math.abs(gz) > 0.02 && Math.floor(h / 20) !== Math.floor(H[j * (N + 2) + i + 1]! / 20) ? 0.86 : 1;
      if (wet && h < 0) { const q = clamp(-h / 60, 0, 1); d[e] = 30 - 12 * q; d[e + 1] = 62 - 26 * q; d[e + 2] = 84 - 30 * q; }
      else { const tone = (v: number) => clamp((26 + 92 * Math.sqrt(clamp(v, 0, 1))) * light * (0.82 + 0.3 * rise) * line, 0, 205); d[e] = tone(col[c]!); d[e + 1] = tone(col[c + 1]!); d[e + 2] = tone(col[c + 2]!); if (hot && h < 6) { d[e] = 190; d[e + 1] = 70; d[e + 2] = 20; } }
      d[e + 3] = 255;
    }
    g.putImageData(img, 0, 0); yield;
    this.spare = this.sheet?.can ?? null; this.sheet = { can, at: up.clone().multiplyScalar(at.length()), x, z, half };
    // Then the roads across it, and what stands beside them.
    while (!C.survey.next().done) yield; if (!C.live) return;
    const near: { leg: Leg; id: string }[] = [], ways: typeof this.ways = [];
    for (const { road, k } of C.legsNear(up, half * 1.35)) { const id = `${road.id}/${k}`, leg = C.leg(road, k); yield; if (!leg) continue; near.push({ leg, id }); const n = leg.dir.length, pts: number[] = []; for (let i = 0; i < n; i += i < n - 3 ? 3 : Math.max(1, n - 1 - i)) { const e = R + leg.deck[i]!, q = leg.dir[i]!; pts.push(q.x * e, q.y * e, q.z * e); } ways.push({ pts: Float32Array.from(pts), half: road.half, id }); }
    this.near = near; this.ways = ways; const it = C.scan(up, Math.min(9000, half * 1.3)); let n = it.next(); while (!n.done) { yield; n = it.next(); } this.lots = n.value;
  }
  /** The road under the player's feet, or beside them: its name and how far the towns at its ends are. */
  road(me: THREE.Vector3): { name: string; ends: string } | null {
    const R = this.body?.def.radius ?? 1, u = this.from.copy(me).normalize(); let best: Leg | null = null, d0 = 34 / R, at = 0;
    for (const { leg } of this.near) for (let i = 0; i < leg.dir.length; i += 2) { const d = leg.dir[i]!.distanceTo(u); if (d < d0) { d0 = d; best = leg; at = i; } }
    if (!best) return null; const r = best.road, done = (best.k + at / best.dir.length) * (r.metres / r.legs), km = (m: number) => `${(m / 1000).toFixed(1)} km`, [a, b] = r.towns;
    return { name: r.name, ends: b ? `${a.name} ${km(done)}, ${b.name} ${km(r.metres - done)}` : `${a.name} ${km(done)}` };
  }
  draw(c: CanvasRenderingContext2D, lens: Lens, W: number, k: number) {
    c.fillStyle = '#2b2d2b'; c.fillRect(0, 0, W, W); const s = this.sheet;
    if (s) { lens.to(s.at.x, s.at.y, s.at.z); const e = ((s.half * 2) / N) * lens.s, dot = (a: THREE.Vector3, b: { x: number; y: number; z: number }) => a.x * b.x + a.y * b.y + a.z * b.z; c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.transform(dot(s.x, lens.r) * e, dot(s.x, lens.d) * e, dot(s.z, lens.r) * e, dot(s.z, lens.d) * e, lens.px, lens.py); c.drawImage(s.can, -N / 2, -N / 2); c.restore(); }
    c.lineCap = c.lineJoin = 'round';
    for (const under of [true, false]) for (const w of this.ways) { const p = w.pts, wide = Math.max(2.1 * k, w.half * 2 * lens.s * 0.9); c.beginPath(); for (let i = 0; i < p.length; i += 3) { lens.to(p[i]!, p[i + 1]!, p[i + 2]!); i ? c.lineTo(lens.px, lens.py) : c.moveTo(lens.px, lens.py); } c.lineWidth = under ? wide + 2.6 * k : wide; c.strokeStyle = under ? 'rgba(14,14,16,0.72)' : w.half > 3.5 ? '#e9dcc0' : '#c3b394'; c.stroke(); }
  }
  leave() { this.body = null; this.sheet = null; this.job = null; this.ways = []; this.near = []; this.lots = []; }
}
