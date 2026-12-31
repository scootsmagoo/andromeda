import { BUMPERS, DROPS, GEMS, GOLDS, LANES, LANE_Z, SHOTS, SLING, type P2 } from './plan';

type RGB = readonly [number, number, number];
export const HUE = { red: [1, 0.1, 0.07], amber: [1, 0.5, 0.07], gold: [1, 0.72, 0.2], white: [1, 0.93, 0.8], green: [0.15, 1, 0.35], cyan: [0.12, 0.8, 1], blue: [0.16, 0.3, 1], violet: [0.6, 0.2, 1], pink: [1, 0.2, 0.55] } as const satisfies Record<string, RGB>;
export type Hue = keyof typeof HUE;
/** Shapes the shader knows. `none` is a lamp under a plastic: nothing on the playfield, but it lights what is round it. */
export const SHAPE = { none: -1, round: 0, arrow: 1, bar: 2, star: 3, ring: 4 } as const;
export interface Lamp { id: string; x: number; z: number; y: number; shape: number; /** Half its length and half its width, metres. */ l: number; w: number; /** Which way it points, from +x towards +z. */ turn: number; hue: Hue; /** How far its light carries, metres, and how strong. */ reach: number; k: number }
export const LAMPS: Lamp[] = [];
const INDEX = new Map<string, number>();
const lamp = (id: string, at: P2, hue: Hue, shape: number, l: number, w = l, turn = -Math.PI / 2, reach = 620, k = 0.8, y = 0) => { INDEX.set(id, LAMPS.length); LAMPS.push({ id, x: at[0], z: at[1], y, shape, l, w, turn, hue, reach, k }); };
export const at = (id: string) => INDEX.get(id) ?? -1;

SHOTS.forEach((s, i) => {
  const a = Math.atan2(s.dir[1], s.dir[0]), p = (d: number): P2 => [s.at[0] - s.dir[0] * d, s.at[1] - s.dir[1] * d], hue: Hue = (['green', 'cyan', 'amber', 'white', 'cyan', 'green'] as const)[i]!;
  lamp(`shot${i}`, p(0), hue, SHAPE.arrow, 235, 190, a, 900, 1.1); lamp(`jack${i}`, p(430), 'pink', SHAPE.round, 120, 120, a); for (let k = 0; k < 3; k++) lamp(`run${i}${k}`, p(690 + k * 200), hue, SHAPE.bar, 62, 150, a, 420, 0.4);
});
LANES.forEach((x, i) => lamp(`lane${i}`, [x, LANE_Z - 40], 'gold', SHAPE.round, 125, 125));
for (const [k, x] of [[0, -2540], [1, -1985], [2, 1985], [3, 2540]] as const) lamp(`low${k}`, [x, 3120], k % 3 ? 'white' : 'red', SHAPE.bar, 150, 90);
lamp('kick', [-2540, 3760], 'green', SHAPE.arrow, 190, 150); lamp('again', [0, 4880], 'amber', SHAPE.round, 190); 
DROPS.forEach(([a, b], i) => lamp(`drop${i}`, [(a[0] + b[0]) / 2 + 60, (a[1] + b[1]) / 2 + 240], 'amber', SHAPE.round, 80));
GOLDS.forEach(([a, b], i) => lamp(`gold${i}`, [(a[0] + b[0]) / 2 + 60, (a[1] + b[1]) / 2 + 240], 'gold', SHAPE.star, 105));
GEMS.forEach(([a, b], i) => lamp(`gem${i}`, [(a[0] + b[0]) / 2, a[1] + 330], (['cyan', 'pink', 'green'] as const)[i]!, SHAPE.star, 150, 150, -Math.PI / 2, 600, 0.8, 912));
/** The middle of the table: three chapters round a star, three cells, and what the bonus is worth. */
export const HEART: P2 = [0, 1500];
[-2.5, -Math.PI / 2, -0.64].forEach((a, i) => lamp(`chap${i}`, [HEART[0] + Math.cos(a) * 640, HEART[1] + Math.sin(a) * 640], (['violet', 'gold', 'red'] as const)[i]!, SHAPE.round, 215));
lamp('owner', HEART, 'white', SHAPE.star, 330, 330, -Math.PI / 2, 1100, 1.2);
for (let i = 0; i < 3; i++) lamp(`cell${i}`, [-420 + i * 420, 2330], 'cyan', SHAPE.bar, 90, 165);
for (let i = 0; i < 4; i++) lamp(`mult${i}`, [-510 + i * 340, 3000], 'pink', SHAPE.round, 105);
for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; lamp(`ring${i}`, [HEART[0] + Math.cos(a) * 1020, HEART[1] + Math.sin(a) * 1020], i % 2 ? 'red' : 'gold', SHAPE.round, 46, 46, 0, 300, 0.25); }
// Under the plastics, and along the rails.
BUMPERS.forEach((p, i) => lamp(`bump${i}`, p, (['red', 'cyan', 'gold'] as const)[i]!, SHAPE.none, 0, 0, 0, 1300, 1.5));
for (const s of [-1, 1]) { const k = s < 0 ? 0 : 1; lamp(`sling${k}`, [(SLING[0]![0] + 200) * -s, SLING[0]![1] + 800], 'white', SHAPE.none, 0, 0, 0, 1000, 1); }
export const RAILS = 26;
for (let i = 0; i < RAILS; i++) { const s = i % 2 ? 1 : -1, z = 4600 - Math.floor(i / 2) * 760; lamp(`rail${i}`, z > -3300 ? [s < 0 ? -2720 : 2720, z] : [s * (2720 - (-3300 - z) * 0.75), z], 'white', SHAPE.none, 0, 0, 0, 1150, 0.5); }
lamp('scoop', [380, -1350], 'white', SHAPE.none, 0, 0, 0, 800, 1); lamp('apron', [0, 4700], 'white', SHAPE.none, 0, 0, 0, 1500, 0.4);

export type Show = 'up' | 'down' | 'out' | 'strobe' | 'spin' | 'rain';
interface Go { what: Show; t: number; dur: number; x: number; z: number; hue: Hue | null }
/** What every lamp on the table is doing. Rules say what they should be; shows run over the top; hits flash and fade. */
export class Lamps {
  /** Brightness, and red, green and blue. */ readonly on = new Float32Array(LAMPS.length * 4);
  private want = new Float32Array(LAMPS.length); private flash = new Float32Array(LAMPS.length); private hue: (Hue | null)[] = LAMPS.map(() => null); private shows: Go[] = [];
  /** 0 the lights are out, 1 all is well. */ general = 1; wash: Hue = 'white';
  set(id: string, v: number, hue: Hue | null = null) { const i = INDEX.get(id); if (i === undefined) return; this.want[i] = v; this.hue[i] = hue; }
  hit(id: string, v = 1.6) { const i = INDEX.get(id); if (i !== undefined) this.flash[i] = Math.max(this.flash[i]!, v); }
  show(what: Show, dur = 1, x = 0, z = 0, hue: Hue | null = null) { if (this.shows.length > 3) this.shows.shift(); this.shows.push({ what, t: 0, dur, x, z, hue }); }
  update(dt: number, time: number) {
    for (const s of this.shows) s.t += dt; if (this.shows.some((s) => s.t >= s.dur)) this.shows = this.shows.filter((s) => s.t < s.dur);
    const ease = 1 - Math.exp(-dt * 22), fade = Math.exp(-dt * 7);
    for (let i = 0; i < LAMPS.length; i++) {
      const L = LAMPS[i]!; let v = this.want[i]!, h: RGB = HUE[this.hue[i] ?? L.hue]; if (L.shape < 0) { v = v || this.general; if (L.id.startsWith('rail') || L.id === 'apron') h = HUE[this.wash]; }
      for (const s of this.shows) {
        const k = s.t / s.dur, r = Math.hypot(L.x - s.x, L.z - s.z); let g = 0;
        if (s.what === 'up') g = band(L.z - (6200 - 12800 * k), 900); else if (s.what === 'down') g = band(L.z - (-6200 + 12800 * k), 900); else if (s.what === 'out') g = band(r - 11000 * k, 800);
        else if (s.what === 'strobe') g = Math.sin(s.t * 55 + (i % 2) * 3.14) > 0 ? 1 - k * 0.5 : -1; else if (s.what === 'spin') { const a = Math.atan2(L.z - s.z, L.x - s.x) - s.t * 9; g = Math.max(0, Math.cos(a * 2)) ** 4 * (1 - k * k); } else g = ((i * 7919 + Math.floor(s.t * 14) * 104729) % 17) < 5 ? 1 - k * k : 0;
        if (g < 0) v = 0; else if (g > v) { v = Math.max(v, g * 1.35); if (s.hue) h = HUE[s.hue]; }
      }
      const f = (this.flash[i] = this.flash[i]! * fade); v += f; const o = i * 4, k = v > this.on[o]! ? Math.min(1, ease * 2.4) : ease;
      this.on[o] = this.on[o]! + (v - this.on[o]!) * k; for (let c = 0; c < 3; c++) this.on[o + 1 + c] = this.on[o + 1 + c]! + (h[c]! - this.on[o + 1 + c]!) * Math.min(1, k * 1.5);
    }
    void time;
  }
}
const band = (d: number, w: number) => Math.max(0, 1 - Math.abs(d) / w);
