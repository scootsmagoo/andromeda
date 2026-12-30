import type { SkinId } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import { tones } from './hubtaste';
import type { CivicForm } from './index';

/**
 * The exchange, where every line of the town calls at one side or another: one tall roof on pillars, open all round, so
 * that people changing trains walk straight through under cover. Offices in the four corners, a lantern over the middle.
 */
export const hub: CivicForm = {
  build(o, r, T) {
    const p = new Pen(o, r), [x0, x1, z0, z1] = o.lot, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, w = (x1 - x0) / 2 - 5, d = (z1 - z0) / 2 - 5, t = tones(T.style), H = t.high, c = Math.min(15, w * 0.24);
    const wall: SkinId = t.wall, roof: SkinId = t.roof;
    // Corners: shops at the bottom, whoever runs the railway above.
    for (const i of [-1, 1]) for (const j of [-1, 1]) { p.next(); const x = mx + i * (w - c - 2), z = mz + j * (d - c - 2); p.box(x, z, c, c, 0, 5.2, Skin.Shop); p.box(x, z, c, c, 5.2, H, wall); }
    // Pillars round the edge between them, and a double row down the middle each way.
    const post = (x: number, z: number, q = 0.75) => { if (t.round) p.drum(x, z, q, 0, H, Skin.Solid, 0.8, 10); else p.box(x, z, q * 0.85, q * 0.85, 0, H, t.post, 0.86); };
    p.next();
    for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) { const u = (w - c * 2 - 8) * (k / 2), v = (d - c * 2 - 8) * (k / 2); post(mx + u, mz + s * (d - 1.6)); post(mx + s * (w - 1.6), mz + v); }
    for (const a of [0.785, 2.356, 3.927, 5.498]) post(mx + Math.cos(a) * 24, mz + Math.sin(a) * 24, 1.15);
    p.next();
    p.box(mx, mz, w + 2.4, d + 2.4, H, H + 1.3, roof);
    p.box(mx, mz, w + 0.6, d + 0.6, H + 1.3, H + 2, Skin.Solid);
    // The lantern: windows all round, so the hall has daylight, and the town has something to look at after dark.
    p.next();
    let b = H + 2;
    if (T.style === 'organic') { b = p.dome(mx, mz, Math.min(w, d) * 0.62, b, Skin.Green, 0.42, 4); p.drum(mx, mz, 8, b - 1, b + 9, Skin.Curtain, 0.9); p.dome(mx, mz, 8.4, b + 9, Skin.Metal, 0.6); p.mast(mx, mz, 0.5, b + 13, b + 34); }
    else if (T.style === 'crystal') { for (const [q, n, h] of [[30, 6, 16], [20, 6, 34], [11, 6, 62]] as const) p.drum(mx, mz, q, b, b + h, Skin.Crystal, 0.55, n); p.mast(mx, mz, 0.5, b + 60, b + 84); }
    else if (T.style === 'brass') { for (const s of [-1, 1]) { p.box(mx + s * w * 0.5, mz, w * 0.4, d * 0.42, b, b + 4, Skin.Punched); p.box(mx + s * w * 0.5, mz, w * 0.36, d * 0.38, b + 4, b + 7, Skin.Metal, 0.6); } p.drum(mx, mz, 22, b, b + 9, Skin.Curtain, 1, 24); b = p.dome(mx, mz, 23.2, b + 9, Skin.Metal, 0.72, 5, 24); p.drum(mx, mz, 4, b - 1, b + 6, Skin.Curtain, 1, 12); p.dome(mx, mz, 4.6, b + 6, Skin.Metal, 1); p.mast(mx, mz, 0.4, b + 10, b + 24); }
    else if (T.style === 'patched') { for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4, q = 17 + r.range(-3, 6); p.next(); p.box(mx + Math.cos(a) * q, mz + Math.sin(a) * q, r.range(9, 14), r.range(8, 12), b, b + r.range(4, 9), r.pick([Skin.Industrial, Skin.Ribbon, Skin.Metal] as const)); } p.next(); p.box(mx, mz, 9, 9, b, b + 24, Skin.Curtain); p.box(mx, mz, 10, 10, b + 24, b + 25.2, Skin.Metal); p.mast(mx, mz, 0.7, b + 25, b + 52); }
    else { p.box(mx, mz, w * 0.66, d * 0.66, b, b + 6, Skin.Curtain); p.box(mx, mz, w * 0.7, d * 0.7, b + 6, b + 7, Skin.Solid); p.box(mx, mz, w * 0.34, d * 0.34, b + 7, b + 15, Skin.Curtain); p.box(mx, mz, w * 0.38, d * 0.38, b + 15, b + 16, Skin.Solid); p.mast(mx, mz, 0.5, b + 16, b + 46); }
  },
  fit(p) {
    const [x0, x1, z0, z1] = p.o.lot, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, w = (x1 - x0) / 2 - 5, d = (z1 - z0) / 2 - 5, H = tones(p.style).high;
    p.put('x:inlay', mx, mz, 8, 8, 0.03, false); p.put('x:chandelier', mx, mz, 7, 7, H, false); p.put('x:booth', mx, mz, 2.1, 2.1, 3.6, true);
    // The floor beyond the pillars: somewhere to ask on each side, somewhere to sit between.
    for (const s of [-1, 1]) { p.try('x:booth', mx + s * w * 0.42, mz, 1.5, 1.5, 3.6, true); p.try('x:booth', mx, mz + s * d * 0.42, 1.5, 1.5, 3.6, true); for (const e of [-1, 1]) { p.try('x:island', mx + s * w * 0.5, mz + e * 11, 2, 2, 0.55, true); p.try('x:island', mx + e * 11, mz + s * d * 0.5, 2, 2, 0.55, true); } }
    for (const i of [-1, 1]) for (const j of [-1, 1]) { p.put('x:island', mx + i * 11, mz + j * 11, 2.3, 2.3, 0.55, true); p.put('x:lampring', mx + i * w * 0.36, mz + j * 9, 2, 2, H, false); p.put('x:lampring', mx + i * 9, mz + j * d * 0.36, 2, 2, H, false); }
    // Seats along the ways in, backs to each other, and something hot at the corners.
    for (const s of [-1, 1]) for (const k of [0.52, 0.72]) { for (const e of [-1, 1]) { p.try('bench', mx + s * w * k, mz + e * 5.4, 1.1, 0.35, 0.5, false, e > 0 ? Math.PI : 0); p.try('bench', mx + e * 5.4, mz + s * d * k, 1.1, 0.35, 0.5, false, e > 0 ? Math.PI / 2 : -Math.PI / 2); } }
    for (const a of [0.4, 1.97, 3.54, 5.11]) p.try('stall', mx + Math.cos(a) * 32, mz + Math.sin(a) * 32, 1.4, 1, 2.6, true, a + Math.PI / 2);
  },
};
