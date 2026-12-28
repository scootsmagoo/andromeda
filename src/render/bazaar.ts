import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { FACTIONS } from '../universe/civ';
import { KEEPER_LABEL, type KeeperRole, type Post } from '../universe/keepers';
import { CARGO, buildHull } from './hulls';
import { SlowWork } from './life';
import type { PlanetBody } from './planet';
import { blobMesh, plantTree, type Blob } from './stationdeck';
import { K, Kit, Signs, hullMaterial, hullUniforms, livery, type HullUniforms, type Livery } from './stationkit';
import type { World } from './world';

// ------------------------------------------------------------ one keeper's stall

/** Metres in front of the keeper's feet: the customer's edge of the counter, and where a customer stands. */
export const COUNTER = 1.15, FRONT = 1.95;
export interface StallFit {
  /** Things to walk into, in the stall's own axes. */
  solids: { x: number; z: number; w: number; d: number; h: number }[];
  lamps: { x: number; y: number; z: number; c: Rgb; p: number; r: number }[];
}
export interface StallSize {
  /** Half the width, and how far the back wall is behind the keeper. */
  hw: number; back: number;
  /** Stands by itself, with walls, a roof and a sign. Otherwise it fills a shop that has them. */
  shell: boolean;
  label?: string; faction: number; seed: number;
}
/** What each trade is lit in, so that they can be told apart from across a hall. */
export const STALL_LIGHT: Record<KeeperRole, Rgb> = { market: [1, 0.74, 0.42], work: [0.8, 0.92, 1], hunt: [1, 0.3, 0.17], yard: [0.35, 0.8, 1], arms: [1, 0.58, 0.14], groups: [0.8, 0.66, 1] };
const WOOD: Rgb = [0.21, 0.13, 0.07], DARK: Rgb = [0.045, 0.047, 0.055], CARD: Rgb = [0.3, 0.215, 0.13], PAPER: Rgb = [0.5, 0.47, 0.4], GOLD: Rgb = [0.5, 0.31, 0.04];
const FRUIT: readonly Rgb[] = [[0.5, 0.09, 0.03], [0.5, 0.27, 0.03], [0.16, 0.3, 0.05], [0.36, 0.05, 0.13], [0.46, 0.4, 0.09], [0.16, 0.08, 0.26]];

/** Departures, three wanted people and a guild seal, on one strip. */
function pictures(signs: Signs) {
  const c = signs.art('stalls', 560, 110, (g) => {
    const say = (s: string, x: number, y: number, px: number, col: string, w = 600) => { g.font = `${w} ${px}px "Barlow Semi Condensed", "Arial Narrow", sans-serif`; g.fillStyle = col; g.fillText(s, x, y); };
    g.letterSpacing = '0px';
    g.fillStyle = '#071018'; g.fillRect(0, 0, 208, 110);
    say('FREIGHT OUT', 8, 17, 14, '#ffc46b');
    [['OUTER RIM', 'LATE'], ['SEAT OF THE COMPACT', '02:10'], ['FRAGILE, MOSTLY', '03:35'], ['SOMEWHERE COLD', '04:00'], ['NOT YOUR PROBLEM', 'GONE']].forEach(([a, b], i) => { g.fillStyle = i % 2 ? '#0c1a26' : '#0a141e'; g.fillRect(4, 24 + i * 17, 200, 16); say(a!, 8, 36 + i * 17, 12, '#cfe6ff', 500); g.textAlign = 'right'; say(b!, 200, 36 + i * 17, 12, i === 0 ? '#ff7a55' : '#8fe0a0'); g.textAlign = 'left'; });
    for (let i = 0; i < 3; i++) {
      const x = 212 + i * 80, r = new Rng(41 + i * 7), m = x + 38;
      g.fillStyle = '#1a0806'; g.fillRect(x, 0, 76, 110);
      g.textAlign = 'center';
      say('WANTED', m, 15, 15, '#ff8a5c');
      g.fillStyle = '#3a130c'; g.fillRect(x + 8, 20, 60, 62);
      g.save(); g.beginPath(); g.rect(x + 8, 20, 60, 62); g.clip();
      g.fillStyle = '#ffb48c';
      g.beginPath(); g.ellipse(m, 50, 11 + i * 2, 15 - i, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(m, 86, 25, 19, 0, 0, 7); g.fill();
      if (i === 0) { g.fillRect(m - 21, 35, 42, 4); g.fillRect(m - 12, 24, 24, 13); }
      if (i === 1) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(m + s * 6, 40); g.lineTo(m + s * 19, 24); g.lineTo(m + s * 13, 44); g.fill(); }
      g.fillStyle = '#3a130c'; for (const s of [-1, 1]) g.fillRect(m + s * 5 - 2, 47, 4, 3);
      if (i === 2) g.fillRect(m - 16, 44, 32, 8);
      g.restore();
      say(`${r.int(11, 96) * 100} CR`, m, 98, 15, '#ffd9a0');
      g.textAlign = 'left';
    }
    g.fillStyle = '#0e0a18'; g.fillRect(452, 0, 108, 110);
    g.strokeStyle = '#dcc6ff'; g.lineWidth = 3;
    g.beginPath(); g.arc(506, 55, 46, 0, 7); g.stroke();
    // Five houses round one table.
    g.beginPath(); g.arc(506, 55, 13, 0, 7); g.stroke();
    FACTIONS.forEach((f, i) => { const a = (i * TAU) / 5 - TAU / 4, x = 506 + Math.cos(a) * 29, y = 55 + Math.sin(a) * 29; g.fillStyle = f.css; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); });
  });
  const cut = (a: number, b: number): [number, number, number, number] => { const [u0, v0, u1, v1] = c.uv, w = u1 - u0; return [u0 + (w * a) / 560, v0, u0 + (w * b) / 560, v1]; };
  return { board: cut(0, 208), wanted: [cut(212, 288), cut(292, 368), cut(372, 448)] as const, seal: cut(452, 560) };
}

/** Long arms and short ones, seen from the side: muzzle toward +X. */
function gun(k: Kit, n: number) {
  const steel: Rgb = [0.12, 0.125, 0.135], body: Rgb = ([[0.24, 0.25, 0.26], [0.3, 0.12, 0.05], [0.09, 0.11, 0.075], [0.17, 0.15, 0.27], [0.4, 0.27, 0.05]] as Rgb[])[n % 5]!, L = [0.62, 0.46, 0.98, 0.5, 0.42][n % 5]!, R = [0.017, 0.032, 0.015, 0.024, 0.055][n % 5]!;
  k.mat(steel, K.metal, n).rod([0.12, 0.02, 0], [0.12 + L, 0.02, 0], R, 8, R, true);
  k.mat(body, K.metal, n).box(0, -0.045, 0, 0.36, 0.12, 0.06, 0.015);
  k.mat(n % 2 ? WOOD : body, K.metal, n).box(-0.32, -0.085, 0, 0.3, 0.12, 0.045, 0.015);
  k.box(0.3, -0.03, 0, 0.26, 0.055, 0.055, 0.012);
  k.mat(steel, K.metal, n);
  k.at(-0.08, -0.03, 0, () => k.box(0, -0.13, 0, 0.055, 0.13, 0.04, 0.01), 0, 0, -0.3);
  if (n % 5 !== 2) k.box(0.07, -0.19, 0, 0.07, 0.15, 0.035, 0.01);
  if (n % 5 === 2 || n % 5 === 0) k.rod([-0.07, 0.115, 0], [0.17, 0.115, 0], 0.024, 8, 0.03, true);
  if (n % 5 === 3) for (let i = 0; i < 4; i++) k.glow([0.7, 0.5, 1], 5).box(0.24 + i * 0.09, 0.005, 0, 0.02, 0.07, 0.066);
}

/**
 * A counter somebody stands behind. Their feet are at the origin, they look along +Z, and customers come from
 * there. Every trade has its own fittings, so the sign over it is only a courtesy.
 */
export function stall(k: Kit, signs: Signs, L: Livery, role: KeeperRole, o: StallSize): StallFit {
  const { hw, back } = o, rng = new Rng(hash32(o.seed, 0x57a11, hw * 10)), light = STALL_LIGHT[role], art = pictures(signs), Z = -back, W = hw - 0.12, tall = o.shell ? 2.85 : 3.6;
  const fit: StallFit = { solids: [{ x: 0, z: (COUNTER - back) / 2, w: hw * 2, d: COUNTER + back, h: 1.09 }], lamps: [] };
  const lamp = (x: number, y: number, z: number, c: Rgb, p: number, r = 6) => fit.lamps.push({ x, y, z, c, p, r });
  const wood = role === 'market' || role === 'groups', bz = COUNTER - 0.36;
  if (o.shell) shell(k, signs, L, role, o, light);

  // The counter itself.
  const front: Rgb = role === 'market' ? WOOD : role === 'work' ? [0.2, 0.22, 0.24] : role === 'hunt' ? [0.09, 0.075, 0.08] : role === 'yard' ? L.alt : role === 'arms' ? [0.11, 0.115, 0.1] : [0.14, 0.085, 0.06];
  k.mat(front, wood ? K.metal : K.wall, 3).box(0, 0, bz, hw * 2 - 0.1, 1, 0.6, 0.04);
  k.mat(wood ? [0.3, 0.2, 0.11] : role === 'yard' ? [0.24, 0.16, 0.09] : [0.3, 0.3, 0.31], K.metal, 5).box(0, 1, bz, hw * 2, 0.07, 0.74, 0.02);
  if (role === 'arms' || role === 'yard') k.mat(GOLD, K.hazard).box(0, 0.08, COUNTER - 0.05, hw * 2 - 0.16, 0.24, 0.04);
  else for (let x = -hw + 0.7; x < hw - 0.3; x += 1.15) k.mat(wood ? [0.16, 0.095, 0.05] : L.steel, K.metal).box(x, 0.06, COUNTER - 0.05, 0.08, 0.92, 0.05);
  k.glow(light, 4).box(0, 0.95, COUNTER + 0.005, hw * 2 - 0.2, 0.035, 0.03);
  lamp(0, 0.8, COUNTER + 0.5, light, 3, 3.2);
  // A pendant either side of whoever is serving, so there is light on their face.
  for (let x = Math.min(1.15, hw * 0.45); x < hw - 0.4; x += 2.6) for (const s of [-x, x]) {
    k.mat(DARK).rod([s, tall + (o.shell ? 0 : 1.4), 0.85], [s, 2.5, 0.85], 0.012, 4);
    k.mat(L.alt, K.metal).at(s, 2.3, 0.85, () => k.lathe([[0.2, 0], [0.07, 0.17], [0.025, 0.23]], 12));
    k.glow([1, 0.82, 0.6], 15).ball(s, 2.31, 0.85, 0.07, 8);
    lamp(s, 2.2, 0.85, [1, 0.84, 0.64], o.shell ? 11 : 16, o.shell ? 5.5 : 7.5);
  }
  lamp(0, Math.min(3, tall - 0.2), Z + 1.1, light, 9, 7);
  // A deep shop needs lighting from above as well.
  if (!o.shell) for (const x of [-0.62, 0, 0.62]) { k.glow([1, 0.92, 0.8], 9).box(x * hw, 4.9, -1, 1.9, 0.06, 0.5); lamp(x * hw, 4.6, -1, [1, 0.9, 0.76], 34, 11); }

  const cols = Math.max(1, Math.round((W * 2) / 2.6));
  const shelf = (y: number, d: number, col: Rgb) => k.mat(col, K.metal, y).box(0, y, Z + d / 2 + 0.05, W * 2, 0.05, d);
  if (role === 'market') {
    for (let q = 0; q < 3; q++) {
      const y = 0.75 + q * 0.68;
      shelf(y, 0.5, WOOD);
      for (let x = -W + 0.3; x < W - 0.2; x += rng.range(0.42, 0.62)) {
        const c = rng.pick(FRUIT);
        if (rng.chance(0.45)) {
          k.mat([0.32, 0.21, 0.1], K.leaf, x).at(x, y + 0.05, Z + 0.3, () => k.lathe([[0.15, 0], [0.2, 0.16], [0.18, 0.16], [0.13, 0.04]], 10));
          for (let i = 0; i < 6; i++) k.mat(c, K.metal, i).ball(x + Math.cos(i * 1.26) * 0.09 * (i ? 1 : 0), y + 0.19 + (i ? 0 : 0.05), Z + 0.3 + Math.sin(i * 1.26) * 0.09 * (i ? 1 : 0), 0.06, 7);
        } else k.mat([c[0] * 0.6 + 0.08, c[1] * 0.6 + 0.08, c[2] * 0.6 + 0.08], K.metal, x).at(x, y + 0.05, Z + 0.3, () => { k.lathe([[0.1, 0], [0.12, 0.05], [0.12, 0.24], [0.08, 0.3]], 10); k.mat(WOOD).lathe([[0.09, 0.3], [0.09, 0.34], [0, 0.34]], 10); });
      }
    }
    // Sloping bins of produce out in front, either side of the gap where one stands.
    for (const s of [-1, 1]) {
      const w = hw - 1.05, x = s * (1.02 + w / 2), n = Math.max(1, Math.round(w / 0.75)), z = COUNTER + 0.42;
      k.mat(WOOD, K.metal, s).box(x, 0, z, w, 0.34, 0.76, 0.02);
      for (let i = 0; i < n; i++) {
        const cx = x + ((i + 0.5) / n - 0.5) * w, cw = w / n - 0.05, c = FRUIT[(i + (s > 0 ? 3 : 0)) % FRUIT.length]!, R = rng.range(0.055, 0.085);
        k.at(cx, 0.36, z, () => {
          k.mat([0.32, 0.22, 0.12], K.metal, i).box(0, 0, 0, cw, 0.04, 0.72);
          for (const t of [-1, 1]) { k.box(0, 0, t * 0.35, cw, 0.17, 0.025); k.box(t * (cw / 2 - 0.012), 0, 0, 0.025, 0.17, 0.72); }
          const nx = Math.floor((cw - 0.05) / (R * 1.9)), nz = Math.floor(0.66 / (R * 1.9));
          for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const m = rng.range(0.75, 1.2); k.mat([c[0] * m, c[1] * m, c[2] * m], K.metal, a + b).ball((a - (nx - 1) / 2) * R * 1.95 + (b % 2) * R * 0.4, 0.11 + rng.range(0, 0.05), (b - (nz - 1) / 2) * R * 1.95, R, 7); }
        }, 0, 0.42);
      }
      fit.solids.push({ x, z, w, d: 0.78, h: 0.85 });
    }
    // Scales, and strings of something dried.
    k.mat(L.steel, K.metal).at(hw * 0.55, 1.07, bz, () => { k.lathe([[0.16, 0], [0.14, 0.04], [0.02, 0.06], [0.02, 0.4]], 12); k.bar([-0.24, 0.4, 0], [0.24, 0.38, 0], 0.02); for (const s of [-0.24, 0.24]) k.at(s, 0.2, 0, () => k.lathe([[0.03, 0], [0.12, 0.03], [0.13, 0.05], [0, 0.02]], 12)); });
    for (let i = 0; i < 9; i++) { const x = -W + 0.4 + (i / 8) * (W * 2 - 0.8); if (Math.abs(x) < 0.7) continue; for (let q = 0; q < 6; q++) k.mat(FRUIT[i % 2 ? 0 : 4]!, K.metal, q).ball(x + (q % 2 ? 0.035 : -0.035), 2.62 - q * 0.075, 0.55, 0.042, 6); }
  } else if (role === 'work') {
    // Pigeonholes full of other people's parcels.
    const x0 = -W, nx = Math.max(6, Math.round((W * 2) / 0.62)), dx = (W * 2) / nx, x1 = 1.35;
    k.mat([0.17, 0.18, 0.2], K.metal).box(0, 0.35, Z + 0.06, W * 2, 2.1, 0.04);
    for (let q = 0; q <= 4; q++) k.mat([0.26, 0.27, 0.29], K.metal).box(0, 0.35 + q * 0.52, Z + 0.3, W * 2, 0.035, 0.5);
    for (let i = 0; i <= nx; i++) k.box(x0 + i * dx, 0.35, Z + 0.3, 0.03, 2.1, 0.5);
    for (let i = 0; i < nx; i++) for (let q = 0; q < 4; q++) {
      const x = x0 + (i + 0.5) * dx, y = 0.386 + q * 0.52;
      if (Math.abs(x) < x1 && q === 3) continue;
      if (rng.chance(0.2)) continue;
      const w = dx * rng.range(0.4, 0.8), h = rng.range(0.14, 0.42);
      k.mat(rng.chance(0.7) ? [CARD[0] * rng.range(0.7, 1.2), CARD[1] * rng.range(0.7, 1.1), CARD[2]] : rng.pick(CARGO), K.metal, i + q).box(x, y, Z + 0.32, w, h, 0.34, 0.01);
      k.mat(PAPER).box(x, y + h * 0.35, Z + 0.495, w * 0.4, h * 0.3, 0.008);
    }
    k.glow([1, 1, 1], 3.4, K.screen).at(0, 2.02, Z + 0.62, () => k.quad([-1.05, 0, 0], [1.05, 0, 0], [1.05, 0.72, 0], [-1.05, 0.72, 0], art.board), 0, 0.05);
    k.mat(DARK, K.metal).box(0, 1.98, Z + 0.55, 2.2, 0.8, 0.09, 0.02);
    lamp(0, 2.2, Z + 1.2, [0.6, 0.8, 1], 4, 3);
    // Weighing plate with a parcel on it, stamps, and a pile that will not fit behind.
    k.mat(L.steel, K.metal).box(-hw * 0.55, 1.07, bz, 0.5, 0.06, 0.46, 0.02);
    k.mat(CARD, K.metal, 9).box(-hw * 0.55, 1.13, bz, 0.34, 0.26, 0.3, 0.01);
    k.mat([0.4, 0.05, 0.03]).box(-hw * 0.55, 1.13, bz, 0.05, 0.268, 0.308);
    for (let i = 0; i < 3; i++) k.mat(rng.pick([L.trim, DARK, [0.3, 0.04, 0.03]] as Rgb[])).at(hw * 0.45 + i * 0.13, 1.07, bz + 0.05, () => k.lathe([[0.035, 0], [0.035, 0.03], [0.012, 0.05], [0.022, 0.11], [0, 0.13]], 8));
    for (const [px, w] of [[-hw + 0.5, 0.86], [hw - 0.52, 0.8]] as const) {
      const z = COUNTER + 0.46;
      let y = 0;
      for (let i = 0; i < 3; i++) { const s = w * (1 - i * 0.17), h = rng.range(0.3, 0.46); k.at(px, y, z, () => { k.mat(i === 1 ? rng.pick(CARGO) : CARD, i === 1 ? K.box : K.metal, i).box(0, 0, 0, s, h, s * 0.9, 0.015); k.mat(PAPER).box(0, h * 0.4, s * 0.45, s * 0.4, h * 0.35, 0.01); }, rng.range(-0.16, 0.16)); y += h; }
      fit.solids.push({ x: px, z, w: w + 0.06, d: w, h: y });
    }
  } else if (role === 'hunt') {
    k.mat([0.06, 0.05, 0.055], K.wall, 4).box(0, 0.1, Z + 0.08, W * 2, 2.65, 0.06);
    const n = Math.max(3, Math.round((W * 2) / 1.25));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * W * 2, w = 0.45;
      // The middle one hangs higher: somebody stands in front of it.
      const y = Math.abs(x) < 0.5 ? 1.75 : 1.25 + (i % 2) * 0.12;
      k.mat(DARK, K.metal).box(x, y - 0.06, Z + 0.16, w * 2 + 0.12, w * 2.6 + 0.12, 0.1, 0.02);
      k.glow([1, 1, 1], 3, K.screen).quad([x - w, y, Z + 0.215], [x + w, y, Z + 0.215], [x + w, y + w * 2.6, Z + 0.215], [x - w, y + w * 2.6, Z + 0.215], art.wanted[i % 3]!);
      lamp(x, y + 0.5, Z + 0.9, [1, 0.4, 0.22], 5, 3);
    }
    // Paper ones too, for the traditionalists: most of them crossed off.
    for (let i = 0; i < n * 2; i++) { const x = rng.range(-W + 0.2, W - 0.2), y = rng.range(0.3, 0.75); k.at(x, y, Z + 0.13, () => { k.mat(PAPER, K.metal, i).box(0, 0, 0, 0.24, 0.32, 0.005); k.mat(DARK).box(0, 0.12, 0.004, 0.13, 0.12, 0.005); if (i % 3) k.mat([0.4, 0.02, 0.01]).bar([-0.1, 0.03, 0.01], [0.1, 0.29, 0.01], 0.018, 0.004); }, 0, 0, rng.range(-0.15, 0.15)); }
    // A grille with a gap to talk through.
    k.mat([0.16, 0.16, 0.17], K.metal);
    for (let x = -hw + 0.12; x <= hw - 0.1; x += 0.17) if (Math.abs(x) > 0.92) k.rod([x, 1.07, bz + 0.18], [x, 2.05, bz + 0.18], 0.012, 5);
    for (const s of [-1, 1]) { k.bar([s * 0.92, 1.07, bz + 0.18], [s * 0.92, 2.1, bz + 0.18], 0.05); for (const y of [1.55, 2.07]) k.bar([s * 0.92, y, bz + 0.18], [s * (hw - 0.05), y, bz + 0.18], 0.035); }
    k.mat(DARK, K.metal).at(-0.62, 1.07, bz, () => { k.box(0, 0, 0, 0.36, 0.03, 0.26, 0.01); k.glow([1, 0.5, 0.3], 0.7).at(0, 0.03, -0.1, () => k.box(0, 0, 0, 0.36, 0.24, 0.015), 0, -0.3); });
    k.mat(L.steel, K.metal).at(0.6, 1.07, bz + 0.05, () => { k.lathe([[0.075, 0], [0.07, 0.02], [0.045, 0.06], [0, 0.075]], 12); });
    for (let i = 0; i < 2; i++) k.at(hw - 0.55 + i * 0.05, 1.07 + i * 0.03, bz - 0.08, () => { k.mat(L.steel, K.metal); for (const s of [-0.08, 0.08]) k.at(s, 0.014, 0, () => k.lathe([[0.075, -0.012], [0.075, 0.012], [0.055, 0.012], [0.055, -0.012], [0.075, -0.012]], 14)); }, i * 0.7);
  } else if (role === 'yard') {
    // Engine bells, valves and gears on a steel rack, sheet samples, and the ship somebody would like to sell you.
    k.mat(L.steel, K.metal);
    for (let i = 0; i <= cols; i++) k.box(-W + (i / cols) * W * 2, 0, Z + 0.3, 0.08, 2.6, 0.5);
    for (const y of [0.35, 1.1, 1.85, 2.55]) k.mat([0.24, 0.24, 0.25], K.metal).box(0, y, Z + 0.3, W * 2, 0.05, 0.55);
    for (let i = 0; i < cols * 3; i++) for (let q = 0; q < 3; q++) {
      const x = -W + ((i + 0.5) / (cols * 3)) * W * 2, y = 0.4 + q * 0.75, kind = rng.int(0, 5), c = rng.pick([L.steel, L.trim, L.alt, [0.32, 0.17, 0.07], [0.1, 0.1, 0.11]] as Rgb[]);
      k.mat(c, K.metal, i + q);
      if (kind === 0) k.at(x, y + 0.02, Z + 0.3, () => k.lathe([[0.1, 0], [0.12, 0.08], [0.09, 0.2], [0.2, 0.48], [0.18, 0.48], [0.07, 0.2]], 16));
      else if (kind === 1) k.at(x, y + 0.24, Z + 0.32, () => { k.lathe([[0.05, -0.04], [0.21, -0.04], [0.21, 0.04], [0.05, 0.04]], 20); for (let t = 0; t < 12; t++) k.at(Math.cos(t * 0.5236) * 0.225, -0.03, Math.sin(t * 0.5236) * 0.225, () => k.box(0, 0, 0, 0.05, 0.06, 0.05), -t * 0.5236); }, 0, Math.PI / 2);
      else if (kind === 2) for (let t = 0; t < 3; t++) k.rod([x - 0.13 + t * 0.13, y, Z + 0.3], [x - 0.13 + t * 0.13, y + 0.36 - t * 0.05, Z + 0.3], 0.05, 9, 0.05, true);
      else if (kind === 3) { k.box(x, y + 0.02, Z + 0.3, 0.38, 0.24, 0.34, 0.03); k.mat(DARK).box(x, y + 0.26, Z + 0.3, 0.2, 0.08, 0.2, 0.02); }
      else if (kind === 4) k.at(x, y + 0.02, Z + 0.3, () => { k.lathe([[0.15, 0], [0.16, 0.04], [0.16, 0.3], [0.1, 0.36], [0.04, 0.38], [0.04, 0.44]], 14); });
    }
    const h = buildHull('courier', o.faction, 1, false), s = 0.72 / h.radius, mx = -hw + 1.05;
    k.mat(DARK, K.metal).at(mx, 1.07, bz, () => k.lathe([[0.2, 0], [0.2, 0.03], [0.02, 0.05], [0.02, 0.34]], 14));
    k.merge(h.geo, new THREE.Matrix4().makeRotationY(2.1).scale(tmp.set(s, s, s)).setPosition(mx, 1.62, bz));
    k.glow(light, 9).at(mx, 1.1, bz, () => k.lathe([[0.27, 0], [0.24, 0.004]], 24));
    lamp(mx, 1.3, bz + 0.3, light, 4, 2.2);
    // Vice, spanners, and a plan nobody has folded properly.
    k.mat([0.07, 0.13, 0.17], K.metal).at(hw - 0.75, 1.07, bz, () => { k.box(0, 0, 0, 0.2, 0.14, 0.24, 0.03); k.box(0, 0.12, 0.1, 0.26, 0.09, 0.06, 0.01); k.box(0, 0.12, -0.03, 0.26, 0.09, 0.06, 0.01); k.mat(L.steel).rod([0, 0.09, 0.12], [0, 0.09, 0.33], 0.018, 7); k.rod([-0.11, 0.09, 0.31], [0.11, 0.09, 0.31], 0.01, 6); });
    k.mat([0.05, 0.11, 0.22], K.metal).at(0.95, 1.078, bz, () => { k.box(0, 0, 0, 0.62, 0.006, 0.42); k.glow([0.6, 0.85, 1], 1.4); for (let i = 0; i < 5; i++) k.box(-0.2 + i * 0.1, 0.007, 0, 0.008, 0.002, 0.3 - i * 0.04); k.box(0, 0.007, 0, 0.5, 0.002, 0.008); }, 0.2);
    k.mat(GOLD, K.metal).rod([-W, tall + 0.1, Z + 0.9], [W, tall + 0.1, Z + 0.9], 0.05, 7);
    k.mat(DARK).rod([hw * 0.55, tall + 0.1, Z + 0.9], [hw * 0.55, tall - 0.6, Z + 0.9], 0.015, 5);
    k.mat(L.trim, K.metal).box(hw * 0.55, tall - 0.77, Z + 0.9, 0.14, 0.2, 0.1, 0.02);
  } else if (role === 'arms') {
    k.mat([0.075, 0.078, 0.07], K.wall, 6).box(0, 0.1, Z + 0.05, W * 2, 2.6, 0.06);
    // Racked goods, a lit strip over each row, and a cage across the lot.
    const nx = Math.max(2, Math.round((W * 2) / 1.55)), cell = (W * 2) / nx;
    for (let i = 0; i < nx; i++) for (let q = 0; q < 4; q++) {
      const x = -W + (i + 0.44) * cell, y = 0.72 + q * 0.5;
      k.at(x, y, Z + 0.2, () => gun(k, i * 3 + q * 2 + o.seed));
      k.mat(L.steel).box(x - 0.1, y - 0.1, Z + 0.13, 0.03, 0.05, 0.16); k.box(x + 0.3, y - 0.06, Z + 0.13, 0.03, 0.05, 0.16);
    }
    for (const y of [1.6, 2.62]) { k.glow([1, 0.86, 0.62], 7).box(0, y, Z + 0.34, W * 2 - 0.1, 0.03, 0.03); for (let x = -W + 0.7; x < W; x += 1.6) lamp(x, y - 0.05, Z + 0.5, [1, 0.84, 0.6], 4, 2.6); }
    k.mat([0.2, 0.2, 0.2], K.metal);
    for (let x = -W; x <= W + 0.01; x += (W * 2) / Math.round((W * 2) / 0.21)) k.rod([x, 0.35, Z + 0.46], [x, 2.7, Z + 0.46], 0.009, 4);
    for (let y = 0.35; y <= 2.71; y += 0.235) k.rod([-W, y, Z + 0.46], [W, y, Z + 0.46], 0.009, 4);
    for (let i = 0; i <= nx; i++) k.mat(L.alt, K.metal).box(-W + i * cell, 0.1, Z + 0.46, 0.08, 2.65, 0.08);
    k.mat(GOLD, K.metal).box(0.62, 1.35, Z + 0.53, 0.14, 0.18, 0.06, 0.02);
    // Ammunition boxes in the bottom, one gun out on the mat, and a pile of shells for a paperweight.
    for (let x = -W + 0.35; x < W - 0.2; x += 0.55) k.mat(rng.pick([[0.1, 0.12, 0.06], [0.17, 0.15, 0.08], [0.09, 0.09, 0.1]] as Rgb[]), K.metal, x).box(x, 0.1, Z + 0.26, 0.44, 0.25, 0.26, 0.02);
    k.mat([0.03, 0.05, 0.04]).box(-hw * 0.48, 1.07, bz, 1.25, 0.012, 0.5);
    k.at(-hw * 0.48 - 0.12, 1.12, bz, () => gun(k, o.seed + 1), 0.12, -Math.PI / 2);
    for (let i = 0; i < 7; i++) k.mat([0.42, 0.27, 0.08], K.metal).at(hw * 0.5 + (i % 4) * 0.055, 1.07, bz + (i >> 2) * 0.06, () => k.lathe([[0.02, 0], [0.02, 0.075], [0.008, 0.11], [0, 0.112]], 8));
  } else {
    // Everybody recruits in the same hall, so everybody's colours hang in it.
    k.mat([0.12, 0.075, 0.055], K.wall, 8).box(0, 0.1, Z + 0.05, W * 2, 2.65, 0.06);
    const houses = FACTIONS.map((f) => livery(f)), n = o.shell ? 5 : 7;
    for (let i = 0; i < n; i++) {
      const w = Math.min(0.8, (W * 2) / n - 0.12), x = ((i + 0.5) / n - 0.5) * W * 2, h = houses[i % houses.length]!, f = FACTIONS[i % houses.length]!, y1 = o.shell ? 2.7 : 3.3, y0 = y1 - (o.shell ? 1.75 : 2.3), z = Z + 0.24;
      const c: Rgb = [f.hull[0] * 0.6 + 0.02, f.hull[1] * 0.6 + 0.015, f.hull[2] * 0.6 + 0.02];
      k.mat(GOLD, K.metal).rod([x - w / 2 - 0.06, y1, z], [x + w / 2 + 0.06, y1, z], 0.025, 7, 0.025, true);
      k.mat(c, K.metal, i).sheet([x - w / 2, y0, z], [w, 0, 0], [0, y1 - y0, 0], 0.4);
      k.tri([x - w / 2, y0, z], [x, y0 - 0.26, z], [x + w / 2, y0, z]);
      k.mat(h.trim, K.metal, i);
      for (const s of [-1, 1]) k.box(x + s * (w / 2 - 0.05), y0, z + 0.004, 0.035, y1 - y0, 0.006);
      k.glow(f.light, 2.4).at(x, (y0 + y1) / 2 + 0.2, z + 0.01, () => { k.lathe([[w * 0.27, 0], [w * 0.21, 0.004]], i % 2 ? 6 : 24, { flat: true }); if (i % 3) k.lathe([[w * 0.1, 0.002], [0, 0.004]], 3 + i, { flat: true }); }, 0, Math.PI / 2);
    }
    for (let x = -W + 0.6; x < W; x += 1.5) lamp(x, 2.6, Z + 1, [1, 0.86, 0.7], 6, 3.4);
    k.mat(DARK, K.metal).box(-hw * 0.52, 1.07, bz + 0.12, 0.76, 0.76, 0.06, 0.02);
    k.glow([1, 1, 1], 3.4, K.screen).quad([-hw * 0.52 - 0.33, 1.12, bz + 0.155], [-hw * 0.52 + 0.33, 1.12, bz + 0.155], [-hw * 0.52 + 0.33, 1.78, bz + 0.155], [-hw * 0.52 - 0.33, 1.78, bz + 0.155], art.seal);
    // The book, open, and a pen on a chain, and a lamp.
    k.at(0.72, 1.07, bz, () => { k.mat([0.2, 0.05, 0.04]).box(0, 0, 0, 0.6, 0.025, 0.4, 0.01); for (const s of [-1, 1]) { k.mat(PAPER, K.metal).box(s * 0.14, 0.025, 0, 0.27, 0.03, 0.36, 0.01); k.mat(DARK); for (let i = 0; i < 7; i++) k.box(s * 0.14, 0.055, -0.13 + i * 0.042, 0.2, 0.002, 0.006); } k.rod([0.3, 0.07, 0.1], [0.42, 0.03, -0.1], 0.008, 5); }, -0.15);
    k.mat(GOLD, K.metal).at(hw - 0.5, 1.07, bz, () => k.lathe([[0.1, 0], [0.09, 0.03], [0.02, 0.06], [0.02, 0.2], [0.09, 0.24], [0.1, 0.27]], 12));
    k.glow([1, 0.66, 0.3], 11).ball(hw - 0.5, 1.4, bz, 0.055, 8, 0.1);
    lamp(hw - 0.5, 1.5, bz, [1, 0.66, 0.3], 4, 2.6);
  }
  return fit;
}

/** Posts, back, roof and sign for a stall with nothing around it. */
function shell(k: Kit, signs: Signs, L: Livery, role: KeeperRole, o: StallSize, light: Rgb) {
  const { hw, back } = o, H = 2.9, Z = -back, F = COUNTER + 0.15, wood = role === 'market' || role === 'groups';
  const post: Rgb = wood ? WOOD : role === 'work' ? [0.1, 0.17, 0.22] : role === 'yard' ? [0.36, 0.22, 0.03] : L.alt, skin: Rgb = role === 'work' ? CARGO[2]! : role === 'hunt' ? [0.08, 0.07, 0.075] : role === 'arms' ? [0.12, 0.13, 0.1] : role === 'yard' ? L.main : [0.17, 0.11, 0.07];
  const kind = role === 'work' ? K.box : wood ? K.metal : K.wall;
  k.mat(skin, kind, 2).box(0, 0, Z - 0.05, hw * 2, H, 0.12);
  for (const s of [-1, 1]) {
    k.mat(skin, kind, 2).box(s * (hw - 0.05), 0, (Z + 0.35) / 2, 0.09, H, 0.35 - Z);
    k.mat(post, K.metal, s).box(s * (hw - 0.06), 0, F - 0.1, 0.16, H, 0.16, 0.03);
    k.box(s * (hw - 0.06), 0, Z, 0.16, H, 0.18, 0.03);
  }
  // Header with the name on it, facing whoever comes.
  k.mat(role === 'market' ? [0.12, 0.07, 0.04] : DARK, K.metal, 1).box(0, H, F - 0.06, hw * 2 + 0.06, 0.62, 0.24, 0.04);
  k.at(0, H + 0.32, F + 0.075, () => k.text(signs, o.label ?? KEEPER_LABEL[role].shop, 0, 0, 0, 0.44, light, 8, hw * 1.8));
  if (wood) {
    // Cloth on a slope, striped, with a hanging edge.
    const n = Math.round(hw * 2.2), w = (hw * 2 + 0.3) / n, a: Rgb = role === 'market' ? [0.4, 0.08, 0.04] : [0.15, 0.09, 0.24], b: Rgb = role === 'market' ? [0.46, 0.4, 0.3] : [0.3, 0.22, 0.1];
    for (let i = 0; i < n; i++) {
      const x0 = -hw - 0.15 + i * w, x1 = x0 + w, y0 = H + 0.62, y1 = H + 0.95, zf = F + 0.75, zm = -0.3;
      k.mat(i % 2 ? b : a, K.metal, i % 2);
      for (const up of [1, -1]) {
        const q = (p: Pt, r: Pt, s: Pt, t: Pt) => (up > 0 ? k.quad(p, r, s, t) : k.quad([t[0], t[1] - 0.012, t[2]], [s[0], s[1] - 0.012, s[2]], [r[0], r[1] - 0.012, r[2]], [p[0], p[1] - 0.012, p[2]]));
        q([x0, y0 - 0.05, zf], [x1, y0 - 0.05, zf], [x1, y1, zm], [x0, y1, zm]);
        q([x0, y1, zm], [x1, y1, zm], [x1, y0 - 0.1, Z - 0.1], [x0, y0 - 0.1, Z - 0.1]);
      }
      for (const s of [1, -1]) k.at((x0 + x1) / 2, y0 - 0.05, zf, () => { k.quad([-w / 2, -0.16, 0], [w / 2, -0.16, 0], [w / 2, 0, 0], [-w / 2, 0, 0]); k.tri([-w / 2, -0.16, 0], [0, -0.27, 0], [w / 2, -0.16, 0]); }, s > 0 ? 0 : Math.PI);
    }
    for (const s of [-1, 1]) k.mat(post, K.metal).bar([s * hw, H + 0.3, F], [s * hw, H + 0.55, F + 0.74], 0.05);
  } else {
    k.mat(skin, kind, 5).box(0, H, (Z + F) / 2 - 0.1, hw * 2 + 0.1, 0.14, F - Z - 0.1);
    k.mat(post, K.metal).box(0, H + 0.14, Z + 0.1, hw * 2 + 0.1, 0.2, 0.16, 0.03);
    if (role === 'yard') { k.mat(post, K.metal).truss([-hw, H + 0.95, 0], [hw, H + 0.95, 0], 0.36, 0.04, 0.36); k.mat(GOLD, K.hazard).box(0, H - 0.02, F + 0.07, hw * 2, 0.08, 0.02); }
    if (role === 'work') for (const s of [-1, 1]) k.mat(CARGO[0]!, K.box, s).box(s * hw * 0.45, H + 0.14, Z + 0.95, hw * 0.7, 0.62, 1, 0.03);
    if (role === 'hunt') for (const s of [-1, 1]) k.glow([1, 0.2, 0.1], 12).at(s * (hw - 0.25), H + 0.62, F - 0.06, () => k.lathe([[0.1, 0], [0.1, 0.12], [0.05, 0.19], [0, 0.2]], 10));
    if (role === 'arms') { k.mat([0.2, 0.2, 0.2], K.metal).rod([-hw, H + 0.8, Z + 0.4], [hw, H + 0.8, Z + 0.4], 0.02, 5); for (let i = 0; i < 9; i++) k.at(((i + 0.5) / 9 - 0.5) * hw * 2, H + 0.8, Z + 0.4, () => k.lathe([[0.13, -0.012], [0.13, 0.012], [0.115, 0.012], [0.115, -0.012], [0.13, -0.012]], 10), 0, 0.3, Math.PI / 2); }
  }
}
type Pt = [number, number, number];

// ------------------------------------------------------------ six of them by a landing pad

/** Where the ship stands: `CityLayout.pad()` gives one of these. */
export interface PadSpot { dir: readonly [number, number, number]; /** Height above the datum. */ h: number; /** Unit, along the ground: which way the ship's nose points. */ heading: readonly [number, number, number] }
export interface BazaarFit { faction: number; seed: number; /** Metres round the middle of the pad that belong to the ship. */ clear: number; /** `CityLayout.roof`: finds level ground with nothing on it. */ roof?: (x: number, y: number, z: number) => number }
/** Half the length of the row, half its width over all, and the middle of one side's keepers. */
const HX = 8.7, HZ = 5.4, KEEP = 3.75, PITCH = 5.7, HW = 2.72;
const ROWS: readonly (readonly [KeeperRole, KeeperRole])[] = [['market', 'work'], ['yard', 'arms'], ['groups', 'hunt']];

/** A covered row of stalls on the landing field, one end toward the ship. Axes are the planet's own, like the city's. */
export class Bazaar {
  readonly posts: Post<THREE.Vector3>[] = [];
  /** Middle of the aisle and the way it lies: +X leads away from the ship. */
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly radius = Math.hypot(HX, HZ) + 2;
  private inv = new THREE.Quaternion();
  private group = new THREE.Group();
  private work = new SlowWork();
  private solids: { x0: number; x1: number; z0: number; z1: number }[] = [];
  private trash: { dispose(): void }[] = [];
  private signs = new Signs(1024, 512);
  private time = { value: 0 };
  private dim = new THREE.Color(1, 1, 1);
  private dead = false;
  /** True once it can be seen. The posts and the walls are there from the start. */
  ready = false;

  /** Its counters and posts for things heavier than a customer: middle, sides, half sizes. */
  boxes(add: (pos: THREE.Vector3, side: THREE.Vector3, fwd: THREE.Vector3, hx: number, y0: number, y1: number, hz: number) => void) {
    const X = new THREE.Vector3(1, 0, 0).applyQuaternion(this.quat), Z = new THREE.Vector3(0, 0, 1).applyQuaternion(this.quat);
    for (const s of this.solids) add(new THREE.Vector3((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2).applyQuaternion(this.quat).add(this.pos), X, Z, (s.x1 - s.x0) / 2, -0.5, 3, (s.z1 - s.z0) / 2);
  }
  constructor(private world: World, readonly body: PlanetBody, pad: PadSpot, private fit: BazaarFit) {
    this.site(pad);
    this.inv.copy(this.quat).invert();
    this.group.position.copy(this.pos);
    this.group.quaternion.copy(this.quat);
    body.group.add(this.group);
    const at = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyQuaternion(this.quat).add(this.pos);
    ROWS.forEach((pair, i) => pair.forEach((role, j) => {
      const s = j ? -1 : 1, x = (i - 1) * PITCH;
      this.posts.push({ role, pos: at(x, -s * KEEP), face: new THREE.Vector3(0, 0, s).applyQuaternion(this.quat), front: at(x, -s * (KEEP - FRONT)) });
      this.solids.push({ x0: x - HW, x1: x + HW, z0: s > 0 ? -HZ : KEEP - COUNTER, z1: s > 0 ? COUNTER - KEEP : HZ });
    }));
    this.work.add(this.raise());
  }

  /** Beside the ship, whichever side has room, as close as it may be. */
  private site(pad: PadSpot) {
    const R = this.body.def.radius + pad.h, up = new THREE.Vector3(...pad.dir), fwd = new THREE.Vector3(...pad.heading), right = fwd.clone().cross(up).normalize(), roof = this.fit.roof;
    fwd.copy(up).cross(right);
    const spot = (s: number, a: number, out: THREE.Vector3) => out.copy(up).multiplyScalar(R).addScaledVector(right, s).addScaledVector(fwd, a);
    let best = Infinity, S = this.fit.clear + 2 + HX, A = 0, D = 1;
    if (roof) for (const side of [1, -1]) for (let far = 0; far <= 24 && best > far; far += 2) for (const a of [0, 4, -4, 8, -8]) {
      const s = this.fit.clear + 2 + HX + far;
      let bad = 0;
      for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { spot(side * (s + (i / 3) * (HX + 1)), a + (j / 2) * (HZ + 0.6), tmp).normalize(); if (Math.abs(roof(tmp.x, tmp.y, tmp.z) - pad.h) > 0.25) bad++; }
      const score = far + Math.abs(a) * 0.5 + bad * 40;
      if (score < best) { best = score; S = s; A = a; D = side; }
    }
    spot(S * D, A, this.pos).setLength(R);
    const y = this.pos.clone().normalize(), x = right.multiplyScalar(D).addScaledVector(y, -y.dot(right)).normalize();
    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  }

  private *raise(): Generator<void, void> {
    const { faction, seed } = this.fit, L = livery(FACTIONS[faction] ?? null), k = new Kit(), signs = this.signs, rng = new Rng(hash32(seed, 0xba2a)), blobs: Blob[] = [];
    const lamps: StallFit['lamps'] = [];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const s = j ? -1 : 1, x = (i - 1) * PITCH;
        k.at(x, 0, -s * KEEP, () => {
          const f = stall(k, signs, L, ROWS[i]![j]!, { hw: HW, back: 1.5, shell: true, faction, seed: seed + i * 2 + j });
          for (const l of f.lamps) lamps.push({ ...l, x: x + s * l.x, z: s * (l.z - KEEP) });
          // Whatever stands out in front of a counter is as solid as the counter.
          for (const q of f.solids.slice(1)) this.solids.push({ x0: x + s * q.x - q.w / 2, x1: x + s * q.x + q.w / 2, z0: s * (q.z - KEEP) - q.d / 2, z1: s * (q.z - KEEP) + q.d / 2 });
        }, s > 0 ? 0 : Math.PI);
        blobs.push({ x, z: -s * (KEEP + 0.2), w: HW, d: 1.35, soft: 0.9, a: 0.6 });
        yield;
        if (this.dead) return;
      }
    }
    // A strip of matting, hoops over the aisle with cloth between, and strings of lamps.
    k.mat([0.2, 0.17, 0.14], K.tile).sheet([-HX, 0.03, HZ], [HX * 2, 0, 0], [0, 0, -HZ * 2], 1.5);
    k.mat([L.trim[0] * 0.6 + 0.05, L.trim[1] * 0.6 + 0.03, L.trim[2] * 0.6 + 0.03], K.leaf).sheet([-HX + 0.2, 0.045, 1.1], [HX * 2 - 0.4, 0, 0], [0, 0, -2.2], 1);
    const hoop = (t: number): [number, number] => { const a = Math.PI * t; return [-Math.cos(a) * 2.7, 3.75 + Math.sin(a) * 1.5]; }, N = 10;
    for (let i = 0; i <= 6; i++) {
      const x = -HX + 0.15 + (i * (HX * 2 - 0.3)) / 6;
      for (let t = 0; t < N; t++) { const [z0, y0] = hoop(t / N), [z1, y1] = hoop((t + 1) / N); k.mat(L.alt, K.metal, i).rod([x, y0, z0], [x, y1, z1], 0.05, 6); }
      if (i % 6 === 0) for (const s of [-1, 1]) { k.mat(L.alt, K.metal, i).box(x, 0, s * 2.7, 0.14, 3.8, 0.14, 0.02); this.solids.push({ x0: x - 0.1, x1: x + 0.1, z0: s * 2.7 - 0.1, z1: s * 2.7 + 0.1 }); }
      if (i === 6) continue;
      const x1 = x + (HX * 2 - 0.3) / 6;
      if (i % 2 === 0) for (let t = 1; t < N - 1; t++) {
        // Every other bay is roofed: light comes in between.
        const [z0, y0] = hoop(t / N), [z1, y1] = hoop((t + 1) / N);
        k.mat(t % 2 ? [0.42, 0.37, 0.28] : [L.trim[0] * 0.7 + 0.06, L.trim[1] * 0.7 + 0.04, L.trim[2] * 0.7 + 0.04], K.metal, t);
        k.quad([x, y0 + 0.05, z0], [x, y1 + 0.05, z1], [x1, y1 + 0.05, z1], [x1, y0 + 0.05, z0]);
        k.quad([x1, y0 + 0.03, z0], [x1, y1 + 0.03, z1], [x, y1 + 0.03, z1], [x, y0 + 0.03, z0]);
      }
      for (const s of [-1, 1]) for (let q = 0; q < 6; q++) {
        const u = (q + 0.5) / 6, px = x + (x1 - x) * u, py = 4.35 - Math.sin(u * Math.PI) * 0.4;
        k.glow([1, 0.78, 0.46], 14).ball(px, py, s * 1.5, 0.05, 6);
        const v = (q + 1.5) / 6;
        if (q < 5) k.mat(DARK).rod([px, py + 0.05, s * 1.5], [x + (x1 - x) * v, 4.4 - Math.sin(v * Math.PI) * 0.4, s * 1.5], 0.008, 3);
      }
      lamps.push({ x: (x + x1) / 2, y: 3.9, z: 0, c: [1, 0.8, 0.52], p: 16, r: 9 });
    }
    // The way in, facing the ship, and the way out at the other end.
    for (const s of [-1, 1]) {
      const x = s * (HX - 0.1);
      k.mat(DARK, K.metal).box(x, 3.72, 0, 0.18, 0.78, 5.3, 0.05);
      k.at(x + s * 0.1, 4.11, 0, () => k.text(signs, s < 0 ? 'Port market' : 'Mind the ships', 0, 0, 0, s < 0 ? 0.56 : 0.4, L.light, 8, 4.8), (s * Math.PI) / 2);
      lamps.push({ x: x + s * 0.8, y: 3.6, z: 0, c: L.light, p: 9, r: 6 });
      for (const t of [-1, 1]) {
        const px = s * (HX + 0.75), pz = t * 3.6;
        k.mat([0.34, 0.32, 0.29], K.wall, t).at(px, 0, pz, () => k.lathe([[0.42, 0], [0.55, 0.55], [0.5, 0.6], [0.44, 0.52]], 16));
        k.mat([0.035, 0.024, 0.016], K.leaf).at(px, 0.5, pz, () => k.lathe([[0.46, 0], [0, 0.05]], 12));
        plantTree(k, rng, px, 0.5, pz, rng.range(2.4, 3.1), undefined, 26, 0.8);
        this.solids.push({ x0: px - 0.5, x1: px + 0.5, z0: pz - 0.5, z1: pz + 0.5 });
        blobs.push({ x: px, z: pz, w: 0.3, d: 0.3, soft: 0.6, a: 0.7 });
      }
    }
    yield;
    // Goods round the back, where goods end up.
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1, x = rng.range(-HX + 0.8, HX - 0.8), w = rng.range(0.5, 1), z = s * (HZ + 0.75);
      k.at(x, 0, z, () => k.mat(rng.pick(CARGO), K.box, i).box(0, 0, 0, w, w * 0.8, w * 0.9, 0.03), rng.range(-0.2, 0.2));
      this.solids.push({ x0: x - w * 0.55, x1: x + w * 0.55, z0: z - w * 0.5, z1: z + w * 0.5 });
      blobs.push({ x, z, w: w / 2, d: w / 2, soft: 0.5, a: 0.6 });
    }
    for (let v = 0; v < k.nv; v += 5000) {
      k.bake((x, y, z, nx, ny, nz, o) => {
        let r = 0.05, g = 0.042, b = 0.035;
        for (const l of lamps) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > l.r * l.r) continue;
          const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * f * f) / (1 + d2 * 0.22);
          r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2];
        }
        o[0] = r; o[1] = g; o[2] = b;
      }, v, Math.min(k.nv, v + 5000));
      yield;
      if (this.dead) return;
    }
    const u: HullUniforms = hullUniforms(this.world.tex.detail, L, signs.tex), geo = k.build();
    u.uTime = this.time;
    u.uDim!.value = this.dim;
    const mat = hullMaterial(this.body.lit, u, 'open'), mesh = new THREE.Mesh(geo, mat), shade = blobMesh(blobs, 0.06);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh, shade);
    this.trash.push(geo, mat, shade.geometry, shade.material);
    this.ready = true;
  }

  /** `cam` in system space. */
  update(_dt: number, time: number, cam: THREE.Vector3) {
    this.time.value = time % 3600;
    if (!this.work.idle) this.work.run(6);
    // Lamps look the same to an eye that has got used to the dark as to one that has not.
    this.dim.setScalar(clamp(1.5 * (0.6 / this.world.pipe.exposure) ** 1.45, 0.16, 1.6));
    this.group.visible = this.body.toLocal(cam, tmp).distanceTo(this.pos) < 2500;
  }

  /** Pushes a walker off walls and counters. Planet axes. */
  collide(p: THREE.Vector3, r: number): boolean {
    const q = tmp.copy(p).sub(this.pos);
    if (q.lengthSq() > (this.radius + r + 4) ** 2) return false;
    q.applyQuaternion(this.inv);
    if (q.y > 3.6) return false;
    let hit = false;
    for (let pass = 0; pass < 2; pass++) for (const b of this.solids) {
      const cx = clamp(q.x, b.x0, b.x1), cz = clamp(q.z, b.z0, b.z1), dx = q.x - cx, dz = q.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-8) { const k = r / Math.sqrt(d2); q.x = cx + dx * k; q.z = cz + dz * k; }
      else { const l = q.x - b.x0, m = b.x1 - q.x, n = q.z - b.z0, f = b.z1 - q.z, e = Math.min(l, m, n, f); if (e === l) q.x = b.x0 - r; else if (e === m) q.x = b.x1 + r; else if (e === n) q.z = b.z0 - r; else q.z = b.z1 + r; }
    }
    if (hit) p.copy(q.applyQuaternion(this.quat).add(this.pos));
    return hit;
  }

  dispose() {
    this.dead = true;
    this.work.clear();
    this.body.group.remove(this.group);
    for (const t of this.trash) t.dispose();
    this.signs.dispose();
  }
}
const tmp = new THREE.Vector3();
