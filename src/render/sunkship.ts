import { TAU, clamp, lerp, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { beam, type Fitting, type Panel, type SunkPlan } from '../universe/sunkplan';
import { Hulk } from './hulkkit';

/**
 * Draws a ship that has been on the bottom for some time, in her own metres: a piece at a time, exactly where `planSunk` says
 * she is solid. The skin is a proper hull; the panels behind it are what people swim into.
 */
export interface SunkLook { paint: Rgb; house: Rgb; wood: Rgb; under: Rgb }
export function sunkLook(seed: number): SunkLook {
  const r = new Rng(seed ^ 0x4a11); return { paint: r.pick([[0.07, 0.16, 0.24], [0.09, 0.2, 0.13], [0.16, 0.16, 0.16], [0.34, 0.075, 0.045], [0.4, 0.36, 0.26]] as Rgb[]), house: r.pick([[0.5, 0.47, 0.38], [0.42, 0.45, 0.43], [0.46, 0.36, 0.2]] as Rgb[]), wood: r.pick([[0.36, 0.23, 0.13], [0.31, 0.26, 0.18], [0.42, 0.31, 0.18]] as Rgb[]), under: [0.27, 0.05, 0.03] };
}
const RUST: Rgb = [0.17, 0.075, 0.035], DARK: Rgb = [0.05, 0.045, 0.045], BRASS: Rgb = [0.55, 0.36, 0.1];
type P3 = [number, number, number];

export function drawSunk(p: SunkPlan, stern: boolean, look: SunkLook, seed: number): { hulk: Hulk; doors: Map<string, Hulk> } {
  const k = new Hulk(), q = p.lines, st = p.rig === 'steel', r = new Rng(seed ^ (stern ? 0x51 : 0x52)), B = (z: number, y: number) => beam(q, z, y), doors = new Map<string, Hulk>(), plank = () => (st ? k.mat('rust', RUST) : k.mat('timber', look.wood));
  // How far each strake got before it let go.
  const frayed = Array.from({ length: 24 }, () => r.range(-0.3, 1.5)), torn = (y: number) => { const f = clamp(y / 11, 0, 0.99) * 23, i = Math.floor(f); return lerp(frayed[i]!, frayed[i + 1]!, f - i); };
  // ---- The skin, outside and in
  const zEnd = q.L / 2, za = stern ? q.cut : -q.L / 2 + 0.05, zb = stern ? zEnd : q.cut, nz = Math.round((zb - za) / 0.5), ny = 23, rail = q.D + (st ? 1.05 : 0.9), Z = (i: number) => lerp(za, zb, i / nz), Y = (j: number) => (j / ny) * rail, b = p.breach;
  const gone = (i: number, j: number) => { const z = Z(i + 0.5), y = Y(j + 0.5); if (stern ? z < q.cut + 0.55 + torn(y) : z > q.cut - 0.55 - torn(y)) return true; const n = 0.35 * Math.sin(y * 5 + z * 3) + 0.2 * Math.sin(z * 7.7 - y * 3); return false || (stern && Math.hypot(z - b.z, y - b.y) < b.r + 0.35 + n && Math.sign(b.x) === side); };
  let side = 1;
  for (const s of [1, -1] as const) {
    side = s; if (st) k.mat('skin', look.paint); else k.mat('timber', look.wood);
    k.sheet(nz, ny, (i, j) => [s * (B(Z(i), Y(j)) + 0.3), Y(j), Z(i)], gone, s < 0);
    if (st) k.mat('rust', RUST); k.sheet(nz, ny, (i, j) => [s * B(Z(i), Y(j)), Y(j), Z(i)], gone, s > 0);
    // Along the top, a rail to lean on, where it is still there.
    if (st) k.mat('paint', look.house); for (let i = 0; i < nz; i++) if (!gone(i, ny - 1)) { const a = B(Z(i), rail) + 0.15, c = B(Z(i + 1), rail) + 0.15; k.hexa([[s * a - 0.24, rail, Z(i + 1)], [s * a + 0.24, rail, Z(i + 1)], [s * a + 0.24, rail, Z(i)], [s * a - 0.24, rail, Z(i)], [s * c - 0.24, rail + 0.1, Z(i + 1)], [s * c + 0.24, rail + 0.1, Z(i + 1)], [s * a + 0.24, rail + 0.1, Z(i)], [s * a - 0.24, rail + 0.1, Z(i)]].map((v) => v as P3)); }
    plank(); const every = st ? 1.9 : 1.3; for (let z = za + 1.2; z < zb - 1; z += every) { const cabin = z > q.b2; let was: P3 | null = null; for (let j = 0; j <= 6; j++) { const y = lerp(q.low, cabin ? q.tween - 0.3 : q.D - 0.3, j / 6), at: P3 = [s * (B(z, y) - 0.09), y, z]; if (was && !(stern && s === Math.sign(b.x) && Math.abs(z - b.z) < 2.2) && Math.abs(z - q.cut) > 1.8) k.bar(was, at, st ? 0.1 : 0.22, st ? 0.24 : 0.24); was = at; } }
  }
  // Portholes and hawse.
  if (st) for (const s of [-1, 1]) for (let z = q.b2 + 2; z < q.end - 1 && stern; z += 2.9) { if (Math.sign(b.x) === s && Math.abs(z - b.z) < 2.8) continue; const y = q.tween + 1.75, x = B(z, y) + 0.3; k.at(s * x, y, z, () => { k.mat('brass', BRASS).lathe([[0.24, 0], [0.34, 0.03], [0.34, 0.07], [0.24, 0.08]], 12); k.mat('glass', [0.05, 0.08, 0.08]).lathe([[0.001, 0.04], [0.25, 0.04]], 12); }, 0, 0, s * -Math.PI / 2); }
  if (!st && stern) for (const s of [-1, 1]) for (let z = q.b2 + 2; z < q.end - 1; z += 3.4) { if (Math.sign(b.x) === s && Math.abs(z - b.z) < 2.6) continue; const y = q.tween + 1.6, x = B(z, y) + 0.3; k.at(s * x, y, z, () => { k.mat('timber', [0.1, 0.05, 0.03]); for (const [w, h, l] of [[0.95, 0.09, 0.44], [0.95, 0.09, -0.44]] as const) k.box(0, l - h / 2 + 0.0, 0, w, h, 0.16, 2); for (const u of [-0.45, 0.45]) k.box(u, -0.44, 0, 0.09, 0.88, 0.16, 2); k.mat('glass', DARK).box(0, -0.4, -0.03, 0.8, 0.8, 0.04, 2); }, s * Math.PI / 2); }

  // ---- The panels, stretched out to the skin where they were cut short of it
  const panel = (h: Hulk, g: Panel) => {
    const reach = (x: number, y: number, z: number) => { if (g.kind !== 'deck' && g.kind !== 'bulk') return x; const w = Math.min(B(g.z0, (g.y0 + g.y1) / 2), B(g.z1, (g.y0 + g.y1) / 2), B(g.z0, g.y0), B(g.z1, g.y1)); return Math.abs(x) > w - 0.12 && Math.abs(x) > 0.9 ? Math.sign(x) * (B(z, y) + 0.12) : x; }, c = (x: number, y: number, z: number): P3 => [reach(x, y, z), y, z], { x0, x1, y0, y1, z0, z1 } = g;
    h.hexa([c(x0, y0, z1), c(x1, y0, z1), c(x1, y0, z0), c(x0, y0, z0), c(x0, y1, z1), c(x1, y1, z1), c(x1, y1, z0), c(x0, y1, z0)], 1);
  };
  for (const g of p.panels) {
    if (g.stern !== stern || (g.kind === 'hull' && g.z1 - g.z0 > 0.5)) continue;
    const h = g.id ? (doors.get(g.id) ?? doors.set(g.id, new Hulk()).get(g.id)!) : k;
    if (g.id) h.mat(st ? 'paint' : 'timber', st ? [0.3, 0.24, 0.08] : look.wood); else if (!st) h.mat('timber', g.kind === 'house' ? [look.wood[0] * 1.25, look.wood[1] * 1.2, look.wood[2]] : look.wood); else if (g.kind === 'wall' || g.kind === 'house') h.mat('paint', look.house); else if (g.kind === 'hull') h.mat('skin', look.paint); else h.mat('rust', RUST);
    panel(h, g);
    if (g.id) { const x = (g.x0 + g.x1) / 2, y = (g.y0 + g.y1) / 2, w = (g.x1 - g.x0) / 2; for (const f of [-1, 1]) { const z = f > 0 ? g.z1 : g.z0; h.mat('rust', DARK); for (const e of [-0.8, 0, 0.8]) h.box(x, y + e - 0.06, z + f * 0.03, w * 1.9, 0.12, 0.06, 2); h.mat('brass', BRASS).at(x, y + 0.1, z + f * 0.14, () => { h.lathe([[0.25, -0.025], [0.3, -0.025], [0.3, 0.025], [0.25, 0.025], [0.25, -0.025]], 14); for (let i = 0; i < 3; i++) h.bar([Math.cos((i * TAU) / 3) * 0.27, 0, Math.sin((i * TAU) / 3) * 0.27], [0, 0, 0], 0.035); }, 0, Math.PI / 2); } }
  }
  // Coamings, so that a hatch is a hatch.
  for (const h of p.hatches) if (h.stern === stern) { plank(); const y = q.D; for (const z of [h.z0, h.z1]) k.box((h.x0 + h.x1) / 2, y, z, h.x1 - h.x0 + 0.3, 0.5, 0.16); for (const x of [h.x0, h.x1]) k.box(x, y, (h.z0 + h.z1) / 2, 0.16, 0.5, h.z1 - h.z0); if (st) k.mat('paint', look.house); const n = 3; for (let i = 0; i < n; i++) if (r.chance(0.6)) k.at(h.x1 + 1.1, y + 0.02, lerp(h.z0, h.z1, (i + 0.5) / n), () => k.box(0, 0, 0, 1.7, 0.1, 1.1), r.range(-0.4, 0.4), 0, r.range(0, 0.16)); }

  for (const o of p.posts) if (o.stern === stern) { if (o.r > 1) { k.mat('paint', look.paint).toward(o.a, o.b, (l) => { k.lathe([[o.r, 0], [o.r * 1.03, l * 0.68]], 22); k.mat('paint', [0.34, 0.1, 0.05]).lathe([[o.r * 1.04, l * 0.68], [o.r * 1.04, l * 0.86]], 22); k.mat('rust', DARK).lathe([[o.r * 1.03, l * 0.86], [o.r * 1.05, l], [o.r * 0.94, l], [o.r * 0.9, 0.3], [0.01, 0.3]], 22); }); } else { if (st) k.mat('rust', [0.22, 0.11, 0.04]); else k.mat('timber', look.wood); k.rod(o.a, o.b, o.r, o.r2, 10); } }
  if (!stern) {
    // Winch, bitts, and the chain going nowhere.
    const z = q.b1 - 2.4; plank(); k.at(0, q.D, z, () => { for (const s of [-1, 1]) k.box(s * 0.85, 0, 0, 0.14, 0.8, 0.7); k.mat(st ? 'rust' : 'timber', st ? DARK : look.wood).rod([-1.3, 0.55, 0], [1.3, 0.55, 0], 0.3, 0.3, 12); k.mat('rust', RUST); for (const s of [-1, 1]) k.at(s * 1.3, 0.55, 0, () => k.lathe([[0.001, 0], [0.42, 0], [0.42, 0.12], [0.001, 0.12]], 12), 0, 0, Math.PI / 2); });
    for (const s of [-1, 1]) for (const e of [0, 0.7]) k.rod([s * (B(z - 3, q.D) - 0.8), q.D, z - 3 + e], [s * (B(z - 3, q.D) - 0.8), q.D + 0.55, z - 3 + e], 0.13, 0.13, 8);
    for (let i = 0; i < 9; i++) { const a = -q.L / 2 + 2 + i * 0.32; k.at(0.8, 3.6 - i * 0.15 + 0.02 * i * i, a - 2.3, () => k.lathe([[0.07, -0.03], [0.13, -0.03], [0.13, 0.03], [0.07, 0.03], [0.07, -0.03]], 7), 0.4, i % 2 ? 1.5 : 0.2, 0.7); }
    if (!st) rigging(k, p, look);
  } else {
    // What pushed her along, or steered her when the wind did.
    if (st) { k.mat('brass', BRASS).at(0, 2.2, zEnd + 0.55, () => { k.ball(0, 0, 0, 0.34, 12, 1); for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => k.sheet(3, 5, (u, v) => { const f = v / 5, w = (u / 3 - 0.5) * (0.35 + 1.1 * Math.sin(f * 2.6)); return [w * 0.75, 0.25 + f * 1.55, w * 0.62]; }), 0, 0, (i * TAU) / 4 + 0.3); }); k.mat('paint', look.under).box(0, 0.5, zEnd + 1.5, 0.22, 4.2, 1.5); }
    else k.mat('timber', look.wood).box(0, 0.2, zEnd + 0.6, 0.24, 5.4, 1.2);
    if (st) { k.mat('rust', DARK); for (const s of [-1, 1]) for (const [a, c] of [[q.b2 + 9.6, q.b2 + 14.8]] as const) { const w = B((a + c) / 2, q.D) - 0.7; for (const z of [a, c]) { k.bar([s * w, q.D, z], [s * w, q.D + 2, z], 0.14); k.bar([s * w, q.D + 2, z], [s * (w + 1.2), q.D + 2.7, z], 0.12); } } }
  }
  for (const f of p.fittings) if (f.stern === stern) fitting(k, f, look, st, r);
  return { hulk: k, doors };
}
function rigging(k: Hulk, p: SunkPlan, look: SunkLook) { const m = p.posts[0]!, L = m.b, base = m.a; k.mat('timber', look.wood).at(lerp(base[0], L[0], 0.62), lerp(base[1], L[1], 0.62), lerp(base[2], L[2], 0.62), () => k.rod([-5, 0, 0.3], [4.6, 0, 0.3], 0.17, 0.13), 0.1, 0, 0.24); k.mat('timber', [0.1, 0.085, 0.06]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = base[2] + 1.2 + i * 0.6, x = s * (beam(p.lines, z, p.lines.D) + 0.2); k.rod([x, p.lines.D + 0.9, z], [lerp(base[0], L[0], 0.8), lerp(base[1], L[1], 0.8), lerp(base[2], L[2], 0.8)], 0.03, 0.03, 4, false); if (i) for (let j = 1; j < 7; j++) { const f = j / 9, g = (n: number): P3 => { const zz = base[2] + 1.2 + n * 0.6, xx = s * (beam(p.lines, zz, p.lines.D) + 0.2); return [lerp(xx, lerp(base[0], L[0], 0.8), f), lerp(p.lines.D + 0.9, lerp(base[1], L[1], 0.8), f), lerp(zz, lerp(base[2], L[2], 0.8), f)]; }; k.rod(g(i - 1), g(i), 0.02, 0.02, 4, false); } } }

function fitting(k: Hulk, f: Fitting, look: SunkLook, st: boolean, r: Rng) {
  k.at(f.x, f.y, f.z, () => {
    switch (f.k) {
      case 'engine': k.mat('paint', [0.12, 0.17, 0.12]).box(0, 0, 0, 2, 0.7, st ? 4.2 : 3.4); for (let i = 0; i < 4; i++) { const z = (i - 1.5) * (st ? 1 : 0.82); k.mat('paint', [0.16, 0.2, 0.15]).at(0, 0.7, z, () => k.lathe([[0.42, 0], [0.42, 1.1], [0.48, 1.12], [0.48, 1.28], [0.3, 1.36], [0.001, 1.36]], 14)); k.mat('brass', BRASS).rod([0.5, 1.7, z], [0.95, 1.5, z], 0.07, 0.07); } k.mat('brass', BRASS).rod([0.98, 1.5, -2], [0.98, 1.5, 2], 0.11, 0.11, 10); k.mat('rust', RUST).at(0, 0.95, st ? 2.2 : 1.75, () => k.lathe([[0.001, 0], [0.95, 0], [0.95, 0.2], [0.001, 0.2]], 20), 0, Math.PI / 2); break;
      case 'safe': k.mat('paint', [0.05, 0.08, 0.06]).box(0, 0, 0, 1.1, 1.3, 0.86, 0.6); k.mat('rust', DARK).box(0, 0.1, 0.45, 0.86, 1.08, 0.08, 0.6); k.mat('brass', BRASS).at(0.12, 0.68, 0.5, () => k.lathe([[0.001, 0.09], [0.12, 0.08], [0.14, 0], [0.001, 0]], 16), 0, Math.PI / 2); k.bar([-0.24, 0.52, 0.52], [-0.24, 0.84, 0.52], 0.05); break;
      case 'helm': k.mat('paint', look.house).box(0, 0, 0, 2.5, 0.95, 0.66, 0.6); k.mat('glass', DARK); for (const x of [-0.8, 0, 0.8]) k.at(x, 0.97, 0.02, () => k.lathe([[0.001, 0.05], [0.17, 0.05], [0.19, 0]], 12), 0, -0.3); k.mat('brass', BRASS).at(0, 1.12, -0.52, () => { k.lathe([[0.4, -0.03], [0.46, -0.03], [0.46, 0.03], [0.4, 0.03], [0.4, -0.03]], 18); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; k.bar([0, 0, 0], [Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58], 0.035); } }, 0, Math.PI / 2); book(k, 0.72, 0.98, -0.02); break;
      case 'desk': k.mat('timber', look.wood).box(0, 0.68, 0, 1.6, 0.08, 0.8, 0.6); for (const x of [-0.6, 0.6]) k.box(x, 0, 0, 0.34, 0.68, 0.7, 0.8); book(k, 0.1, 0.77, 0.05); k.mat('brass', BRASS).ball(-0.55, 0.88, -0.15, 0.13, 10); break;
      case 'bell': k.mat(st ? 'rust' : 'timber', st ? RUST : look.wood); for (const x of [-0.42, 0.42]) k.bar([x, 0, 0], [x, 1.55, 0], 0.1); k.bar([-0.5, 1.55, 0], [0.5, 1.55, 0], 0.12); k.mat('brass', BRASS).at(0, 0.98, 0, () => k.lathe([[0.31, 0], [0.27, 0.05], [0.19, 0.24], [0.15, 0.42], [0.05, 0.5], [0.001, 0.5]], 18)); k.ball(0, 0.98, 0, 0.07, 8); break;
      case 'locker': k.mat('paint', [0.13, 0.18, 0.2]).box(0, 0, 0, 0.9, 1.9, 0.52, 0.7); k.mat('rust', DARK).box(0, 0.02, 0.27, 0.02, 1.84, 0.02, 1); for (const x of [-0.24, 0.24]) for (let i = 0; i < 4; i++) k.box(x, 1.45 + i * 0.07, 0.27, 0.26, 0.02, 0.02, 1); break;
      case 'galley': k.mat('rust', DARK).box(0, 0, 0, 1.8, 0.85, 0.74, 0.7); for (const x of [-0.5, 0.1]) k.at(x, 0.86, 0, () => k.lathe([[0.001, 0.02], [0.2, 0.02], [0.21, 0]], 12)); k.mat('brass', BRASS).at(0.1, 0.88, 0, () => k.lathe([[0.17, 0], [0.19, 0.22], [0.16, 0.22], [0.14, 0.02], [0.001, 0.02]], 14)); k.mat('rust', RUST).rod([0.65, 0.85, -0.2], [0.65, 2.6, -0.2], 0.1); break;
      default: k.mat(st ? 'rust' : 'timber', st ? RUST : look.wood); for (const y of [0.32, 1.45]) { k.box(0, y, 0, 1.9, 0.08, 0.8, 0.7); k.mat('cloth', [0.3, 0.28, 0.2]).box(0, y + 0.08, 0, 1.8, 0.12 + 0.05 * r.next(), 0.7, 0.5); k.mat(st ? 'rust' : 'timber', st ? RUST : look.wood); } for (const x of [-0.92, 0.92]) for (const z of [-0.37, 0.37]) k.bar([x, 0, z], [x, 2.1, z], 0.07); break;
    }
  }, f.r);
}
function book(k: Hulk, x: number, y: number, z: number) { k.mat('cloth', [0.28, 0.05, 0.04]).at(x, y, z, () => { k.box(0, 0, 0, 0.36, 0.035, 0.27, 0.5); k.mat('cloth', [0.6, 0.55, 0.42]).box(0, 0.036, 0, 0.32, 0.03, 0.24, 0.5); }, 0.3); }

/** A crate of something, netted, standing on y 0. */
export function drawCargo(k: Hulk, rare: boolean, n: number) {
  const c = ([[0.09, 0.16, 0.2], [0.2, 0.14, 0.06], [0.1, 0.17, 0.1]] as Rgb[])[n % 3]!; k.mat('clean', rare ? [0.2, 0.06, 0.045] : c).box(0, 0.06, 0, 1.54, 1.08, 1.14, 0.6); k.mat('rust', DARK); for (const x of [-0.76, 0.76]) for (const z of [-0.56, 0.56]) k.box(x, 0, z, 0.12, 1.22, 0.12, 0.7); for (const y of [0, 1.12]) { for (const z of [-0.57, 0.57]) k.box(0, y, z, 1.6, 0.1, 0.1, 0.8); for (const x of [-0.77, 0.77]) k.box(x, y, 0, 0.1, 0.1, 1.2, 0.8); }
  k.mat('clean', [0.5, 0.47, 0.4]).box(0.32, 0.45, 0.575, 0.5, 0.3, 0.01, 1); if (rare) k.mat('brass', BRASS).box(-0.35, 0.46, 0.58, 0.2, 0.28, 0.06, 1);
}
/** A lift bag, a metre and a half across when full, its hook at y 0. */
export function drawBag(k: Hulk) { k.mat('clean', [0.95, 0.42, 0.02]).at(0, 1.1, 0, () => k.lathe([[0.16, -0.3], [0.34, -0.05], [0.62, 0.35], [0.76, 0.8], [0.7, 1.25], [0.45, 1.6], [0.001, 1.74]], 20)); k.mat('clean', [0.9, 0.85, 0.7]).at(0, 1.1, 0, () => k.lathe([[0.765, 0.72], [0.775, 0.8], [0.765, 0.9]], 20)); k.mat('cloth', [0.12, 0.12, 0.12]); for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + 0.4; k.rod([0, 0, 0], [Math.cos(a) * 0.5, 1.3, Math.sin(a) * 0.5], 0.018, 0.018, 4, false); } k.mat('brass', BRASS).ball(0, 0.02, 0, 0.07, 8); }

/** The other people's boat: two seats, a bubble, a claw, and somebody's cousin's welding. Nose towards +z, middle at y 0. */
export function drawSub(k: Hulk, paint: Rgb) {
  k.mat('clean', paint).at(0, 0, -0.5, () => k.lathe([[0.001, -2], [0.3, -1.95], [0.72, -1.4], [0.98, -0.5], [1.02, 0.5], [0.94, 1.15]], 20), 0, Math.PI / 2); k.mat('rust', DARK).at(0, 0, 0.64, () => k.lathe([[0.94, 0], [1.02, 0.02], [1.02, 0.18], [0.9, 0.2]], 24), 0, Math.PI / 2);
  k.mat('glass', [0.05, 0.12, 0.14]).at(0, 0, 0.78, () => k.lathe([[0.9, 0], [0.84, 0.35], [0.62, 0.66], [0.3, 0.84], [0.001, 0.9]], 22), 0, Math.PI / 2);
  k.mat('clean', [0.12, 0.12, 0.13]); for (const s of [-1, 1]) { k.rod([s * 0.95, -0.85, -1.8], [s * 0.95, -0.85, 1.3], 0.17, 0.17, 10); k.bar([s * 0.95, -0.85, -0.9], [s * 0.7, -0.3, -0.9], 0.1); k.bar([s * 0.95, -0.85, 0.5], [s * 0.7, -0.3, 0.5], 0.1); k.at(s * 1.25, 0.25, -1.5, () => { k.lathe([[0.34, -0.25], [0.4, 0], [0.34, 0.25], [0.3, 0.2], [0.3, -0.2], [0.34, -0.25]], 14); for (let i = 0; i < 3; i++) k.bar([0, 0, 0], [Math.cos(i * 2.09) * 0.3, 0, Math.sin(i * 2.09) * 0.3], 0.07, 0.03); }, 0, Math.PI / 2); k.mat('lamp', [3.4, 3.1, 2.4]).ball(s * 0.55, 0.98, 0.5, 0.11, 8); k.mat('clean', [0.12, 0.12, 0.13]); k.rod([s * 0.45, -0.75, 0.9], [s * 0.5, -0.95, 1.9], 0.07); k.rod([s * 0.5, -0.95, 1.9], [s * 0.22, -1, 2.4], 0.055, 0.03); }
  k.mat('clean', paint).at(0, 0.95, -0.6, () => k.lathe([[0.42, 0], [0.4, 0.4], [0.3, 0.46], [0.001, 0.47]], 14)); k.box(0, 0.8, -1.9, 0.1, 0.9, 0.7); k.mat('lamp', [2.6, 0.25, 0.1]).ball(0, 1.76, -1.9, 0.07, 6);
}
