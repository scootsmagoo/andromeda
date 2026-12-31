import type { Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { HullStyle } from '../civ';
import { Skin, type Block } from '../cityvol';
import { Lay, doorAt, lotOf, mix, trim, type Doors, type StreetFit } from './lay';
import type { CivicForm } from './index';

const S = Skin;
/** What the glass is bent to: a round vault, a plain gable, a pointed arch, a low curve. */
export const VAULT: Record<HullStyle, 0 | 1 | 2 | 3> = { brass: 0, clean: 3, patched: 1, crystal: 2, organic: 0, iron: 1 };
export const LEAF: Rgb = [0.09, 0.2, 0.05], GROW: Rgb = [0.3, 1, 0.42];

const leaf = (r: Rng): Rgb => r.pick([LEAF, [0.13, 0.2, 0.04], [0.05, 0.17, 0.08], [0.16, 0.18, 0.05], [0.2, 0.1, 0.06]] as Rgb[]);
/** One glasshouse: its middle, half length and half breadth, the floor it stands on. */
export interface House { x: number; z: number; hl: number; hw: number; y: number }
/** The numbers of the Terraces: three steps of glasshouses up a hill, a great dome at the back, and stairs up either side of a cascade. */
export function terraces(o: Block) {
  const l = lotOf(o), W = l.W - 1.3, D = l.D - 0.6, lift = 4.32, F = D - 11.5, back = 44, n = F + D - back > 98 ? 4 : 3, d = (F + D - back) / n, run = 6.4, houses: House[] = [];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const a = 16.2, b = W - 1.4, hw = Math.min(8, (d - 8) / 2), z = F - i * d - 3.6 - hw, hl = (b - a - 4.4) / 4;
    for (const e of [0, 1]) houses.push({ x: s * (a + hl + e * (hl * 2 + 4.4)), z, hl, hw, y: lift * (i + 1) });
  }
  return { W, D, F, lift, n, d, run, houses, top: lift * (n + 1), zTop: F - n * d, dome: { x: 0, z: -D + 20.5, r: 16.5 }, wings: [-1, 1].map((s) => ({ x: s * (W - 21), z: -D + 17, r: 11 })), farms: [-1, 1].map((s) => ({ x: s * (W - 6.4), z: -D + 33, r: 4.4 })) };
}

const great: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = terraces(o), { W, D, F, lift, n, d, run, top } = q, c = p.d, soil = mix(c.dark, [0.05, 0.04, 0.03], 0.5);
    // The hill, in steps, with a slot left on each side of the middle for the stairs.
    for (let i = 0; i <= n; i++) {
      const y = lift * (i + 1), z = F - i * d, mid = (z - D) / 2, hz = (z + D) / 2;
      p.next();
      p.stone(0, mid, 9, hz, 0, y, i % 2 ? c.stone : c.pale);
      for (const s of [-1, 1]) {
        p.stone(s * (14.4 + W) / 2, mid, (W - 14.4) / 2, hz, 0, y);
        p.stone(s * 11.7, mid - run / 2, 2.7, hz - run / 2, 0, y, c.stone);
        p.flight(s * 11.7, 2.7, z, z - run, y - lift, y);
        // A coping and a line of light along every edge.
        p.parapet(s > 0 ? 14.4 : -W, s > 0 ? W : -14.4, z - 0.3, y);
        p.lamp(s * (14.4 + W) / 2, z + 0.08, (W - 14.4) / 2 - 0.6, 0.06, y - 0.5, y - 0.36);
        for (const e of [8.8, 14.6]) p.stone(s * e, z - run / 2, 0.22, run / 2 + 0.4, y - 0.02, y + 0.95, c.pale);
      }
      p.parapet(-9, 9, z - 0.3, y);
      // Basins of the cascade, one a terrace, and the lip each spills from.
      if (i < n) { const hz2 = d / 2 - 4.6, zc = z - d / 2 - 0.4; for (const s of [-1, 1]) { p.stone(s * 5.6, zc, 0.4, hz2, y, y + 0.55, c.pale); p.stone(0, zc + s * hz2, 6, 0.4, y, y + 0.55, c.pale); } p.c().box(0, zc, 5.3, hz2, y, y + 0.42, S.Water); p.c(GROW); p.lamp(0, zc, 5.3, 0.07, y + 0.38, y + 0.46, GROW); }
    }
    // Buttresses along the flanks with climbers between, green hanging over every coping, a bed under every wall.
    for (const s of [-1, 1]) for (let z = F - 1; z > -D; z -= 8.2) {
      const i = Math.min(n, Math.floor((F - z) / d)), y = lift * (i + 1); if (z < -D + 1.4) break;
      p.next(); p.stone(s * (W + 0.45), z, 0.5, 0.8, 0, y + 0.95, c.pale, 0.96); const far = z - 8.2 < -D + 1.4 ? z + D - 1.2 : 6.4;
      p.c(leaf(r)).box(s * (W + 0.25), z - 0.9 - far / 2, 0.3, far / 2, 0, y * r.range(0.45, 0.98), S.Hedge); if (y > 5) p.lamp(s * (W + 0.06), z - 0.9 - far / 2, 0.06, far / 2, y - 0.9, y - 0.76);
    }
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
      const y = lift * (i + 1), z = F - i * d; let x = 16;
      while (x < W - 3) { const l = Math.min(r.range(3, 9), W - x) / 2; p.c(leaf(r)).box(s * (x + l), z + 0.28, l * 0.92, 0.32, y - r.range(0.5, 2.6), y + 0.35, S.Hedge); x += l * 2; }
      if (i) p.c(leaf(r)).box(s * (17 + W) / 2, z + 1, (W - 17) / 2, 0.6, y - lift, y - lift + 1.1, S.Hedge);
      if (i < n) for (const e of [0, 1]) { const h = q.houses[i * 4 + (s > 0 ? 2 : 0) + e]!; p.c([0.08, 0.13, 0.035]).box(h.x, h.z - h.hw - 1.9, h.hl, 1.1, y - 0.1, y + 0.07, S.Green); }
    }
    // The gatehouse at the foot of it.
    p.next(); p.stone(0, F + 1.1, 7.4, 1.3, 0, 8.6, c.pale); p.stone(0, F + 1.1, 8, 1.6, 8.6, 9.3, c.stone); for (const s of [-1, 1]) { p.stone(s * 6.6, F + 1.6, 1, 1.5, 0, 9.9, c.stone); p.c(LEAF).add(s * 6.6, F + 1.6, 1.3, 1.3, 9.9, 12, 8, 0.4, S.Hedge); }
    // Glasshouses: a knee wall you cannot step over, a door at each end, three beds with lamps over them, a ridge.
    for (const h of q.houses) {
      p.next();
      const y = h.y, k = VAULT[T.style], hi = k === 1 ? 7.4 : k === 3 ? 6.4 : 7.9;
      for (const s of [-1, 1]) { p.stone(h.x, h.z + s * h.hw, h.hl, 0.2, y, y + 0.9, c.pale); for (const e of [-1, 1]) p.stone(h.x + s * h.hl, h.z + e * (h.hw + 1.7) / 2, 0.2, (h.hw - 1.7) / 2, y, y + 0.9, c.pale); }
      p.c(c.metal).box(h.x, h.z, h.hl + 0.3, 0.17, y + hi, y + hi + 0.4, S.Metal);
      for (const e of [-1, 0, 1]) {
        const z = h.z + e * h.hw * 0.64, hz = e ? 1.05 : 1.3;
        p.c(soil).box(h.x, z, h.hl - 2.6, hz, y, y + 0.55, T.style === 'clean' || T.style === 'crystal' ? S.Stone : S.Wood);
        p.c(leaf(r)).box(h.x, z, h.hl - 2.8, hz * 0.8, y + 0.55, y + 0.55 + (e ? 0.7 : 1.15), S.Hedge);
        p.lamp(h.x, z, h.hl - 2.6, 0.1, y + (e ? 3.5 : 4.9), y + (e ? 3.62 : 5.02), e ? GROW : [0.55, 1, 0.6]);
      }
    }
    // The palm house, two smaller, and two towers of shelves.
    const dome = (x: number, z: number, R: number, h: number, s: number) => {
      p.next(); p.c(c.pale).drum(x, z, R + 1.6, top, top + 0.45, S.Stone);
      p.c(mix(c.pale, [0.5, 0.8, 0.55], 0.4)).drum(x, z, R, top + 0.45, top + h, S.Curtain); p.c(c.metal).drum(x, z, R + 0.5, top + h, top + h + 0.7, S.Metal);
      p.lamp(x, z, R + 0.56, R + 0.56, top + h + 0.25, top + h + 0.45, GROW, 20);
      const t = p.c(mix(c.pale, [0.45, 0.8, 0.5], 0.45)).dome(x, z, R * 0.985, top + h + 0.7, T.style === 'crystal' ? S.Crystal : S.Curtain, s, 7);
      p.lamp(x, z, R * 0.2, R * 0.2, t - 0.6, t + R * 0.16, GROW, 8); p.c(c.metal).drum(x, z, R * 0.23, t + R * 0.16, t + R * 0.42, S.Metal, 0.1, 8); p.mast(x, z, 0.3, t + R * 0.36, t + R * 0.75);
    };
    dome(q.dome.x, q.dome.z, q.dome.r, 6.6, T.style === 'crystal' ? 1.5 : 1.02);
    for (const w of q.wings) dome(w.x, w.z, w.r, 4.4, T.style === 'crystal' ? 1.4 : 0.95);
    for (const f of q.farms) {
      p.next(); const hi = 46;
      p.c(c.pale).drum(f.x, f.z, f.r * 0.62, top, top + hi, S.Curtain);
      for (let y = top + 3.4; y < top + hi - 1; y += 3.9) { p.c(c.stone).drum(f.x, f.z, f.r, y, y + 0.5, S.Stone); p.c(LEAF).drum(f.x, f.z, f.r * 0.96, y + 0.5, y + 1.7, S.Hedge, 0.92); p.lamp(f.x, f.z, f.r * 0.9, f.r * 0.9, y - 0.16, y, GROW, 20); }
      p.c(c.metal).drum(f.x, f.z, f.r * 1.1, top + hi, top + hi + 3.4, S.Metal, 0.1); p.mast(f.x, f.z, 0.3, top + hi + 3, top + hi + 9);
    }
  },
  fit(p) {
    const q = terraces(p.o), k = VAULT[p.style], { lift, F, d, n } = q;
    trim(p, 'granary.gate', 0, F + 2.4, 0, 5, 0.5, 8.6);
    for (const h of q.houses) { trim(p, 'granary.vault', h.x, h.z, h.y, h.hl, h.hw, 7.9, 0, [k]); for (const e of [-1, 0, 1]) trim(p, 'granary.bed', h.x, h.z + e * h.hw * 0.64, h.y + 0.55, h.hl - 2.9, e ? 0.85 : 1.05, e ? 0.7 : 1.15, 0, [p.r.int(0, 4), h.x > 0 ? 1 : 0]); }
    for (let i = 0; i < n; i++) trim(p, 'granary.fall', 0, F - i * d + 0.05, lift * (i + 1), 4.6, 0.4, lift - (i ? 0 : 8));
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (const e of [0.25, 0.75]) trim(p, 'granary.urn', s * (15.5 + (q.W - 16) * e), F - i * d - 1.5, lift * (i + 1), 0.6, 0.6, 1);
    for (const w of [q.dome, ...q.wings]) trim(p, 'granary.ribs', w.x, w.z, q.top, w.r, w.r, w === q.dome ? 7.3 : 5.1, 0, [p.style === 'crystal' ? (w === q.dome ? 1.5 : 1.4) : w === q.dome ? 1.02 : 0.95]);
    // Fruit trees in tubs along the front.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (18 + i * 11.5); if (x > -q.W + 3 && x < q.W - 3) trim(p, 'granary.tree', x, q.D - 4.4, 0, 0.8, 0.8, 3); }
    const l = lotOf(p.o); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.try('bench', l.x + s * (24 + i * 11.5), l.z + q.D - 4.4, 1, 0.35, 0.5, false, 0);
  },
};

/** The Vault: a planted mound with a wedge of stone run into it, and one very large round door. */
export function vault(o: Block) { const { W, D } = lotOf(o), R = Math.min(W - 1.5, D - 8.6); return { W, D, R, zc: D - 17 - R + 0.5, face: D - 13.5, w: 11.5, h: 17, n: 21, up: 0.5 }; }
const lesser: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = vault(o), c = p.d, { zc, R } = q, green: Rgb[] = [[0.1, 0.19, 0.045], [0.14, 0.2, 0.05], [0.07, 0.16, 0.05]];
    const pitch = 1.75;
    for (let i = 0; i < q.n; i++) { if (i % 4 === 0) p.next(); p.c(i % 7 === 6 ? c.stone : green[i % 3]).drum(0, zc, R - i * pitch, 0, (i + 1) * q.up, i % 7 === 6 ? S.Stone : S.Hedge); }
    const crown = q.n * q.up;
    // The wedge, higher at its face than where it goes under.
    p.next();
    const back = zc - 6, len = q.face - back;
    p.stone(0, (q.face + back) / 2, q.w, len / 2, 0, crown + 0.3, c.pale);
    for (let i = 0; i < 14; i++) { const z = back + 10 + ((len - 10) * i) / 14; p.stone(0, (z + q.face) / 2, q.w - 0.02 * i, (q.face - z) / 2, 0, crown + 0.3 + (i + 1) * 0.45, c.pale); }
    const lid = crown + 0.3 + 14 * 0.45;
    for (const s of [-1, 1]) { p.stone(s * (q.w + 1), q.face - 9, 1.1, 10.6, 0, lid + 1.2, c.stone); p.stone(s * (q.w + 3.2), q.face - 11, 1.1, 8.4, 0, lid - 4.5, c.stone); p.stone(s * (q.w + 5.4), q.face - 13, 1.1, 6.2, 0, lid - 9, c.stone); }
    p.stone(0, q.face + 0.4, q.w, 1, lid - 1.6, lid + 1.2, c.stone);
    // Slots of light let into its back, brighter toward the street.
    for (let i = 0; i < 9; i++) p.lamp(0, q.face - 3.2 - i * 2.6, q.w - 2.5 - i * 0.7, 0.16, crown, lid + 0.06 - Math.max(0, i * 0.4 - 0.4), i % 2 ? GROW : c.glow);
    p.lamp(0, q.face + 1.44, q.w - 0.8, 0.05, lid - 0.5, lid - 0.2, GROW);
    // Cold towers: where the breath of the place comes out.
    for (const [x, z, h, w] of [[-26, zc - 8, 40, 5.4], [26, zc - 8, 34, 5.4], [-13, zc - 25, 47, 6], [13, zc - 25, 52, 6]] as const) {
      p.next();
      p.c(c.stone).drum(x, z, w + 1.2, 0, crown + 0.2, S.Stone); p.c(T.style === 'patched' ? c.metal : c.pale).drum(x, z, w, crown, h, T.style === 'patched' || T.style === 'brass' ? S.Metal : S.Stone, 0.88);
      for (let y = crown + 5; y < h - 3; y += 6.5) { p.c(c.metal).drum(x, z, w * (1.05 - 0.12 * ((y - crown) / (h - crown))), y, y + 0.5, S.Metal); }
      p.lamp(x, z, w * 0.94, w * 0.94, h, h + 0.5, GROW, 20); p.c(c.dark).drum(x, z, w * 0.98, h + 0.5, h + 1.3, S.Metal); p.c(T.style === 'organic' ? LEAF : c.roof).dome(x, z, w * 0.94, h + 1.3, T.style === 'organic' ? S.Hedge : c.dome, T.style === 'crystal' ? 2 : 0.8, 3); 
    }
    for (const [x, z] of [[-9, zc + 1], [9, zc + 1], [0, zc - 9]] as const) { p.next(); p.c(c.metal).drum(x, z, 1.1, crown - 1, crown + 3.2, S.Metal); p.drum(x, z, 1.7, crown + 3.2, crown + 4, S.Metal, 0.4); }
    // Pillars of glass along the way in, something growing in each.
    for (const s of [-1, 1]) for (const [x, z] of [[15.6, 8.6], [22, 6], [28.5, 4]] as const) { p.next(); p.c(c.stone).drum(s * x, q.D - z, 1.15, 0, 0.75, S.Stone, 1, 8); p.c(c.metal).drum(s * x, q.D - z, 1.05, 5.6, 6.1, S.Metal, 0.7, 8); p.c(LEAF).drum(s * x, q.D - z, 0.35, 0.7, 5.6, S.Hedge, 0.8, 8); }
  },
  fit(p) {
    const q = vault(p.o); trim(p, 'granary.door', 0, q.face, 0, 6.4, 0.6, 13.6);
    for (const s of [-1, 1]) for (const [x, z] of [[15.6, 8.6], [22, 6], [28.5, 4]] as const) trim(p, 'granary.jar', s * x, q.D - z, 0.75, 0.85, 0.85, 4.85, 0, [p.r.int(0, 5)]);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832, R = q.R - 6.6 * 1.75 + 0.9 + (i % 2) * 5, x = Math.cos(a) * R, z = q.zc + Math.sin(a) * R; if (Math.abs(x) > q.w + 7 || z < q.zc - 10) trim(p, i % 3 ? 'granary.shrub' : 'granary.tree', x, z, (Math.floor((q.R - R) / 1.75) + 1) * q.up, 0.8, 0.8, 1.5); }
  },
};
export const granary = { great, lesser };
export const DOOR: Doors = { great: (o) => doorAt(o, 0, terraces(o).F + 2.4), lesser: (o) => doorAt(o, 0, vault(o).face) };
export const STREET: readonly StreetFit[] = [
  { k: 'x:granary.crops', hx: 1.7, hz: 0.55, t: 0.8, solid: true, weight: 4 }, { k: 'x:granary.trellis', hx: 1.5, hz: 0.4, t: 2.4, solid: true, weight: 2 }, { k: 'x:granary.stand', hx: 1.3, hz: 0.7, t: 2.4, solid: true, weight: 2 },
  { k: 'x:granary.tower', hx: 0.5, hz: 0.5, t: 3.2, solid: true, weight: 2 }, { k: 'x:granary.tub', hx: 0.6, hz: 0.6, t: 0.7, solid: true, weight: 2 },
];
