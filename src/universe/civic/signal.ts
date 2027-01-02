import type { Rgb } from '../../core/math';
import type { HullStyle } from '../civ';
import { Skin, type Block } from '../cityvol';
import { Lay, RISE, doorAt, lotOf, mix, trim, type Doors, type StreetFit } from './lay';
import type { CivicForm } from './index';

const S = Skin;
/** The colour words are in while they are on their way: coming, and going. */
export const PULSE: Record<HullStyle, readonly [Rgb, Rgb]> = { brass: [[1, 0.6, 0.2], [1, 0.3, 0.1]], clean: [[0.15, 0.7, 1], [0.6, 0.9, 1]], patched: [[0.2, 1, 0.55], [1, 0.55, 0.12]], crystal: [[0.6, 0.35, 1], [0.2, 0.9, 1]], organic: [[0.4, 1, 0.5], [0.9, 1, 0.4]], iron: [[1, 0.08, 0.05], [1, 0.7, 0.6]] };
export interface Dish { x: number; y: number; z: number; r: number }
type P3 = readonly [number, number, number];
/** The Relay: one great mast on the roof of a round black house, three lesser ones about it, wires between, and dishes on everything that will hold one. */
export function relay(o: Block) {
  const { W, D } = lotOf(o), z = -4, R = 21, H = RISE * 20, k = Math.min(1, W / 73), decks = [58, 104, 148], top = 232;
  const masts = [{ x: -W + 13, z: D * 0.38, h: 104 }, { x: W - 12, z: D * 0.12, h: 128 }, { x: -W * 0.52, z: -D + 13, h: 116 }] as const;
  const dishes: Dish[] = [{ x: W - 17 * k, y: 9.5, z: D - 19, r: 9.5 * k }, { x: W - 21 * k, y: 12, z: -D + 20, r: 12 * k }, { x: -W + 16 * k, y: 7.5, z: -D * 0.28, r: 7.5 * k }, { x: 12, y: H + 5, z: z - 11, r: 4.4 }, { x: -13, y: H + 4.4, z: z - 9, r: 3.8 }, ...decks.flatMap((y, i): Dish[] => [0, 1, 2].map((j) => { const a = j * 2.094 + i * 0.9, q = 9.4 - i * 1.7; return { x: Math.cos(a) * q, y: y + 4.4 - i * 0.5, z: z + Math.sin(a) * q, r: 3.4 - i * 0.6 }; }))];
  const wires: [P3, P3][] = []; masts.forEach((m, i) => { for (let j = 0; j < 3; j++) wires.push([[0, decks[j]! + 1, z], [m.x, m.h * (0.55 + 0.21 * j), m.z]]); const n = masts[(i + 1) % 3]!; wires.push([[m.x, m.h * 0.97, m.z], [n.x, n.h * 0.97, n.z]]); });
  return { W, D, z, R, H, k, decks, top, masts, dishes, wires };
}
const great: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = relay(o), c = p.d, [A, B] = PULSE[T.style], { z, R, H, W, D } = q, black: Rgb = [0.05, 0.055, 0.065];
    // The ground: dark slabs, and lines of light in it that all go to the house.
    p.next(); p.stone(0, 0, W, D, 0, 0.06, mix(c.dark, black, 0.6));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832 + 0.26, n = 7; for (let j = 0; j < n; j++) { const d = R + 5 + j * 6.2, x = Math.cos(a) * d, y = z + Math.sin(a) * d; if (Math.abs(x) > W - 2 || Math.abs(y) > D - 2 || (Math.abs(x) < 5 && y > 0)) continue; p.lamp(x, y, 0.55, 0.55, 0.05, 0.1, j % 2 ? A : B, 8); } }
    for (const s of [-1, 1]) { p.lamp(s * 4.4, (z + R + D) / 2, 0.09, (D - z - R) / 2 - 1.5, 0.05, 0.11, A); for (let y = z + R + 11; y < D - 2; y += 8) { p.next(); p.c(A).box(s * 6.4, y, 0.55, 0.55, 0, 3.4, S.Slab); } }
    // The house, its roof, the stair up to it.
    p.next(); p.c(A).drum(0, z, R, 0, H - 0.6, S.Slab); p.c(c.metal).drum(0, z, R + 0.7, H - 0.6, H, S.Stone); p.lamp(0, z, R + 0.75, R + 0.75, H - 0.4, H - 0.22, A, 20); p.c(c.metal).drum(0, z, R + 0.5, 0, 0.7, S.Metal);
    p.climb(z, 2, R + 11.8, R + 1.3, 0, H, c.pale); p.stone(R + 0.6, z, 0.75, 2, 0, H, c.pale); for (const s of [-1, 1]) p.stone(R + 6, z + s * 2.25, 5.6, 0.25, 0, H * 0.5 + 0.8, c.metal);
    p.c(B).drum(0, z, 9.6, H, H + 5.4, S.Slab, 0.94, 8); p.c(c.metal).drum(0, z, 9.9, H + 5.4, H + 6, S.Metal, 1, 8);
    // The mast: a black heart with the pulses climbing it, four legs, three round decks.
    const base = H + 6; p.next(); p.c(A).box(0, z, 3.2, 3.2, base, q.decks[2]!, S.Slab, 0.62); p.c(B).box(0, z, 1.66, 1.66, q.decks[2]!, 190, S.Slab, 0.5); p.c(c.metal).drum(0, z, 0.6, 190, q.top, S.Metal, 0.25, 8);
    q.decks.forEach((y, i) => { const d = 7.4 - i * 1.7; p.next(); p.c(c.metal).drum(0, z, d, y - 1.4, y, S.Metal, 1.25); p.c(mix(c.pale, c.metal, 0.4)).drum(0, z, d * 1.02, y, y + 3.4, S.Curtain); p.c(c.metal).drum(0, z, d * 1.24, y + 3.4, y + 4, S.Metal); p.lamp(0, z, d * 1.26, d * 1.26, y - 0.2, y + 0.15, A, 20); p.c(c.metal).drum(0, z, d * 1.1, y + 4, y + 5, S.Metal, 0.5); });
    for (const [y, w] of [[168, 1.9], [190, 1.5], [212, 1]] as const) p.lamp(0, z, w, w, y, y + 0.6, y > 180 ? [1, 0.1, 0.06] : B, 8);
    for (const m of q.masts) { p.next(); p.c(c.dark).drum(m.x, m.z, 3.4, 0, 1.6, S.Stone, 0.8, 8); p.c(A).box(m.x, m.z, 1.15, 1.15, 1.6, m.h, S.Slab, 0.45); for (const e of [0.34, 0.55, 0.76]) { p.c(c.metal).drum(m.x, m.z, 1.8 - e * 0.9, m.h * e, m.h * e + 0.5, S.Metal, 1, 8); } p.lamp(m.x, m.z, 0.5, 0.5, m.h, m.h + 1.1, [1, 0.1, 0.06], 8); p.mast(m.x, m.z, 0.3, m.h + 1, m.h + 8); }
    // Feet for the dishes, and the stores along the back.
    for (const d of q.dishes.slice(0, 3)) { p.next(); p.c(A).drum(d.x, d.z, d.r * 0.5, 0, 2.2, S.Slab, 0.9, 8); p.c(c.pale).drum(d.x, d.z, d.r * 0.2, 2.2, d.y, S.Metal, 0.75, 8); } for (const d of q.dishes.slice(3, 5)) p.c(c.pale).drum(d.x, d.z, 0.7, H, d.y, S.Metal, 0.8, 8);
    for (let i = 0; i < 5; i++) { p.next(); const x = (i - 2) * 9.4 + 6; p.c(i % 2 ? B : A).box(x, -D + 6, 3.6, 4.4, 0, 4.6 + (i % 3) * 1.1, S.Slab); p.c(c.metal).box(x, -D + 6, 3.8, 4.6, 4.6 + (i % 3) * 1.1, 5 + (i % 3) * 1.1, S.Metal); }
  },
  fit(p) {
    const q = relay(p.o), l = lotOf(p.o); trim(p, 'signal.door', 0, q.z + q.R + 0.1, 0, 3, 0.6, 5.4);
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832; if (Math.abs(Math.sin(a)) < 0.13 && Math.cos(a) > 0) continue; trim(p, 'signal.rail', Math.cos(a) * (q.R + 0.3), q.z + Math.sin(a) * (q.R + 0.3), q.H, (q.R + 0.3) * 0.079, 0.1, 1, a + Math.PI / 2); }
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.7; trim(p, i % 2 ? 'signal.console' : 'signal.bench', Math.cos(a) * 15, q.z + Math.sin(a) * 15, q.H, 1, 0.4, 1, a + Math.PI / 2); }
    for (const s of [-1, 1]) for (const z of [0.3, 0.62]) p.try('bench', l.x + s * 9.4, l.z + z * q.D, 1, 0.35, 0.5, false, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    for (const s of [-1, 1]) for (const z of [-0.6, -0.1, 0.55]) p.try('tree', l.x + s * (q.W - 2.5), l.z + z * q.D, 0.8, 0.8, 0.1, false, 0, true);
  },
};

/** The Hall of Record: black blocks lying one across another with light in the joints, over a field of stones that rise as one gets nearer. */
export function hall(o: Block) {
  const { W, D } = lotOf(o), zh = -D + 31, hx = Math.min(38, W - 14), hz = 25, foot = { hx: hx - 11, hz: hz - 9 }, face = zh + foot.hz, stones: { x: number; z: number; h: number; w: number }[] = [], pitch = 6.1;
  for (let i = 0; 9 + i * pitch < W - 2.5; i++) for (let j = 0; D - 5 - j * pitch > zh + hz + 4; j++) for (const s of [-1, 1]) { const z = D - 5 - j * pitch, t = (D - 5 - z) / (D - 5 - zh - hz), n = Math.sin(i * 12.9 + j * 78.2 + s * 3.1) * 43758.5; stones.push({ x: s * (9 + i * pitch), z, h: 0.7 + 7.5 * t * t + 2.2 * (n - Math.floor(n)) * (0.3 + t), w: 0.85 }); }
  return { W, D, zh, hx, hz, foot, face, stones, sill: 0.1, belly: 6.4 };
}
const lesser: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = hall(o), c = p.d, [A, B] = PULSE[T.style], { W, D, zh, hx, hz } = q, y = q.belly;
    p.next(); p.stone(0, 0, W, D, 0, 0.05, [0.1, 0.105, 0.115]); p.stone(0, (D + q.face) / 2, 4.4, (D - q.face) / 2, 0.05, 0.1, mix(c.pale, c.stone, 0.5)); for (const s of [-1, 1]) p.lamp(s * 4.55, (D + q.face) / 2, 0.09, (D - q.face) / 2 - 0.5, 0.04, 0.13, A);
    // Water as thin as glass either side of the way in, with the stones standing in it.
    for (const s of [-1, 1]) { const z1 = D - 2, z0 = zh + hz + 1; p.c().box(s * (W + 5.6) / 2, (z0 + z1) / 2, (W - 5.6) / 2 - 1, (z1 - z0) / 2, 0.05, 0.16, S.Water); }
    q.stones.forEach((s, i) => { if (i % 6 === 0) p.next(); p.c(i % 5 ? A : B).box(s.x, s.z, s.w, s.w, 0, s.h, S.Slab); });
    // The foot, in shadow, all lit from the inside; then the blocks.
    p.next(); p.c(A).box(0, zh, q.foot.hx + 0.15, q.foot.hz + 0.15, 0, 0.8, S.Slab); p.c(mix(A, [1, 1, 1], 0.4)).box(0, zh, q.foot.hx, q.foot.hz, 0.8, y, S.Curtain); for (const s of [-1, 1]) { p.lamp(0, zh + s * (hz - 3), hx - 3, 0.12, y - 0.1, y + 0.6, A); p.lamp(s * (hx - 3), zh, 0.12, hz - 3, y - 0.1, y + 0.6, A); } for (const s of [-1, 1]) for (const e of [-1, 1]) p.c(A).box(s * (hx - 5), zh + e * (hz - 5), 1.5, 1.5, 0, y, S.Slab);
    let on: [number, number, number, number] | null = null;
    /** One block on the last, with a joint of light only where the two really touch. */
    const slab = (x: number, z: number, w: number, d: number, b: number, t: number, tone: Rgb) => { p.next(); const now: [number, number, number, number] = [x - w, x + w, z - d, z + d]; if (on) { const a0 = Math.max(on[0], now[0]) + 1, a1 = Math.min(on[1], now[1]) - 1, b0 = Math.max(on[2], now[2]) + 1, b1 = Math.min(on[3], now[3]) - 1; p.lamp((a0 + a1) / 2, (b0 + b1) / 2, (a1 - a0) / 2, (b1 - b0) / 2, b, b + 0.55, tone); } p.c(tone).box(x, z, w, d, b + 0.55, t, S.Slab); on = now; };
    slab(0, zh, hx, hz, y, 22, A); slab(-5, zh - 2, hx * 0.66, hz + 3, 22, 37, B); slab(6, zh + 2, hx * 0.82, hz * 0.6, 37, 48, A); slab(-3, zh, hx * 0.4, hz * 0.72, 48, 66, B); p.lamp(-3, zh, hx * 0.4 - 1, hz * 0.72 - 1, 66, 66.4, A);
    // One needle, for the line that comes in from everywhere else.
    p.next(); p.c(A).box(hx * 0.62, zh - 6, 1.1, 1.1, 48, 104, S.Slab, 0.3); p.lamp(hx * 0.62, zh - 6, 0.4, 0.4, 104, 105, [1, 0.12, 0.06], 8);
  },
  fit(p) {
    const q = hall(p.o); trim(p, 'signal.door', 0, q.face + 0.1, 0.1, 3, 0.6, 5.2); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) trim(p, 'signal.case', s * (8 + i * 5.4), q.face + 2.4, 0.05, 1.5, 0.45, 1.2, 0, [i]); for (const s of [-1, 1]) for (let z = q.D - 6; z > q.zh + q.hz + 6; z -= 13) trim(p, 'signal.bench', s * 3.3, z, 0.1, 0.9, 0.3, 0.5, s * Math.PI / 2);
  },
};
export const signal = { great, lesser };
export const DOOR: Doors = { great: (o) => { const q = relay(o); return doorAt(o, 0, q.z + q.R + 0.1, 0.06); }, lesser: (o) => doorAt(o, 0, hall(o).face + 0.1, 0.1) };
export const STREET: readonly StreetFit[] = [
  { k: 'x:signal.junction', hx: 0.45, hz: 0.35, t: 6.4, solid: true, weight: 3 }, { k: 'x:signal.cabinet', hx: 0.8, hz: 0.35, t: 1.5, solid: true, weight: 2.5 }, { k: 'x:signal.duct', hx: 2, hz: 0.18, t: 0.12, solid: false, weight: 3 },
  { k: 'x:signal.dish', hx: 0.6, hz: 0.6, t: 2.4, solid: true, weight: 2 }, { k: 'x:signal.post', hx: 0.35, hz: 0.25, t: 1.7, solid: true, weight: 2 },
];
