import type { SkinId } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import { naveOf, tones } from './hubtaste';
import type { CivicForm } from './index';

/**
 * The exchange, where every line of the town calls at one side or another. Two great naves cross in the middle, high enough
 * that people look up, with a tower over the crossing; low aisles fill the corners. It is open at all four ends, so that people
 * changing trains walk straight through under cover. The arches and the glass are fits: render/fits/hubhall.ts.
 */
export const hub: CivicForm = {
  build(o, r, T) {
    const p = new Pen(o, r), [x0, x1, z0, z1] = o.lot, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, w = (x1 - x0) / 2 - 5, d = (z1 - z0) / 2 - 5, t = tones(T.style), H = t.high, N = naveOf(w, d), V = H + t.nave, U = V + t.tower, c = Math.min(15, (Math.min(w, d) - N) * 0.36);
    const wall: SkinId = t.wall, roof: SkinId = t.roof, W = w + 2.4, D = d + 2.4;
    // Corners: shops at the bottom, whoever runs the railway above.
    for (const i of [-1, 1]) for (const j of [-1, 1]) { p.next(); const x = mx + i * (w - c - 2), z = mz + j * (d - c - 2); p.box(x, z, c, c, 0, 5.2, Skin.Shop); p.box(x, z, c, c, 5.2, H, wall); }
    // Pillars: round the outside, and a pair of rows down each nave.
    const post = (x: number, z: number, q = 0.75) => { if (t.round) p.drum(x, z, q, 0, H, Skin.Solid, 0.8, 10); else p.box(x, z, q * 0.85, q * 0.85, 0, H, t.post, 0.86); };
    p.next();
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      post(mx + i * (N + 1.3), mz + j * (N + 1.3), 1.5); post(mx + i * (N + 1.3), mz + j * (d - 1.6), 1.1); post(mx + i * (w - 1.6), mz + j * (N + 1.3), 1.1);
      for (const k of [0.36, 0.68]) { post(mx + i * (N + 1.3), mz + j * (N + 1.3 + (d - N - 3) * k), 0.8); post(mx + i * (N + 1.3 + (w - N - 3) * k), mz + j * (N + 1.3), 0.8); }
    }
    // Aisles: a flat roof over each quarter of the hall.
    p.next();
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = mx + i * (N + W) / 2, z = mz + j * (N + D) / 2, hx = (W - N) / 2, hz = (D - N) / 2; p.box(x, z, hx, hz, H, H + 1.3, roof); p.box(x, z, hx - 1.6, hz - 1.6, H + 1.3, H + 2, Skin.Solid); }
    // Clerestory: windows along both sides of the naves, so that the hall has daylight and the town something to look at after dark.
    p.next();
    for (const i of [-1, 1]) for (const j of [-1, 1]) { p.box(mx + i * (N + 0.35), mz + j * (N + D) / 2, 0.35, (D - N) / 2 - 0.6, H + 1.3, V, Skin.Curtain); p.box(mx + i * (N + W) / 2, mz + j * (N + 0.35), (W - N) / 2 - 0.6, 0.35, H + 1.3, V, Skin.Curtain); }
    // Roofs of the four arms, and the tower walls standing on where they meet.
    p.next();
    for (const s of [-1, 1]) {
      p.box(mx, mz + s * (N + D) / 2, N + 1.3, (D - N) / 2, V, V + 0.9, roof); p.box(mx + s * (N + W) / 2, mz, (W - N) / 2, N + 1.3, V, V + 0.9, roof);
      p.box(mx, mz + s * (N + 0.4), N + 0.8, 0.4, V + 0.9, U, Skin.Curtain); p.box(mx + s * (N + 0.4), mz, 0.4, N, V + 0.9, U, Skin.Curtain);
    }
    const arms = (h: number, skin: SkinId, taper?: number) => { for (const s of [-1, 1]) { p.ridge(mx, mz + s * ((N + D) / 2 + 0.4), N + 1.2, (D - N) / 2 - 0.4, V + 0.9, V + 0.9 + h, skin, taper); p.ridge(mx + s * ((N + W) / 2 + 0.4), mz, (W - N) / 2 - 0.4, N + 1.2, V + 0.9, V + 0.9 + h, skin, taper); } };
    p.box(mx, mz, N + 1.6, N + 1.6, U, U + 1.2, Skin.Solid);
    let b = U + 1.2; p.next();
    if (T.style === 'organic') { arms(5, Skin.Green, 0.35); b = p.dome(mx, mz, N * 1.35, b, Skin.Green, 0.55, 4); p.drum(mx, mz, 5, b - 1, b + 6, Skin.Curtain, 0.9); p.dome(mx, mz, 5.4, b + 6, Skin.Metal, 0.7); p.mast(mx, mz, 0.4, b + 9, b + 24); }
    else if (T.style === 'crystal') { arms(12, Skin.Crystal); for (const [q, h] of [[1.15, 14], [0.8, 34], [0.45, 66]] as const) p.drum(mx, mz, N * q, b, b + h, Skin.Crystal, 0.5, 6); p.mast(mx, mz, 0.5, b + 64, b + 88); for (const i of [-1, 1]) for (const j of [-1, 1]) p.drum(mx + i * (N + 2.4), mz + j * (N + 2.4), 2.6, H + 2, U + 9, Skin.Crystal, 0.1, 6); }
    else if (T.style === 'brass') { arms(8, Skin.Metal); p.drum(mx, mz, N * 1.02, b, b + 5, Skin.Curtain, 1, 24); b = p.dome(mx, mz, N * 1.1, b + 5, Skin.Metal, 0.8, 5, 24); p.drum(mx, mz, 3.4, b - 1, b + 5, Skin.Curtain, 1, 12); p.dome(mx, mz, 4, b + 5, Skin.Metal, 1); p.mast(mx, mz, 0.4, b + 8, b + 22); for (const i of [-1, 1]) for (const j of [-1, 1]) { p.box(mx + i * (N + 2), mz + j * (N + 2), 2.2, 2.2, H + 2, U - 1, Skin.Punched); p.dome(mx + i * (N + 2), mz + j * (N + 2), 2.6, U - 1, Skin.Metal, 1.1, 3, 12); } }
    else if (T.style === 'patched') { arms(4.5, Skin.Metal, 0.12); for (let i = 0; i < 5; i++) { p.next(); const a = i * 1.257 + 0.4; p.box(mx + Math.cos(a) * N * 0.7, mz + Math.sin(a) * N * 0.7, r.range(4, 6.5), r.range(4, 6), b, b + r.range(4, 11), r.pick([Skin.Industrial, Skin.Ribbon, Skin.Metal] as const)); } p.next(); p.box(mx, mz, 5.5, 5.5, b, b + 20, Skin.Curtain); p.box(mx, mz, 6.3, 6.3, b + 20, b + 21.2, Skin.Metal); p.mast(mx, mz, 0.7, b + 21, b + 46); p.drum(mx + N * 0.75, mz - N * 0.75, 1.1, b, b + 26, Skin.Metal, 0.9, 10); }
    else { for (const s of [-1, 1]) { p.box(mx, mz + s * (N + D) / 2, 3, (D - N) / 2 - 3, V + 0.9, V + 3, Skin.Curtain); p.box(mx + s * (N + W) / 2, mz, (W - N) / 2 - 3, 3, V + 0.9, V + 3, Skin.Curtain); } p.box(mx, mz, N * 0.72, N * 0.72, b, b + 7, Skin.Curtain); p.box(mx, mz, N * 0.9, N * 0.9, b + 7, b + 8, Skin.Solid); p.mast(mx, mz, 0.5, b + 8, b + 42); }
  },
  fit(p) {
    const [x0, x1, z0, z1] = p.o.lot, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, w = (x1 - x0) / 2 - 5, d = (z1 - z0) / 2 - 5, t = tones(p.style), H = t.high, N = naveOf(w, d), V = H + t.nave, U = V + t.tower;
    p.put('x:inlay', mx, mz, 8, 8, 0.03, false); p.put('x:chandelier', mx, mz, 9, 9, U, false); p.put('x:booth', mx, mz, 2.1, 2.1, 3.6, true); p.put('x:hub.tower', mx, mz, N, N, U, false);
    // Arches down each arm, with the vault between them, and a great window over each way in. `t` is the crown; the springing is the aisle roof.
    for (let s = 0; s < 4; s++) {
      const along = s < 2 ? d : w, g = s & 1 ? 1 : -1, n = Math.max(2, Math.round((along - N) / 10)), step = (along + 1.4 - N) / n, a = s < 2 ? 0 : Math.PI / 2, at = (q: number): [number, number] => (s < 2 ? [mx, mz + g * q] : [mx + g * q, mz]);
      for (let k = 0; k < n; k++) p.put('x:hub.arch', ...at(N + step * (k + 0.5)), N, step / 2, V, false, a);
      p.put('x:hub.gate', ...at(along + 1.6), N, 0.4, V, false, s < 2 ? (g > 0 ? 0 : Math.PI) : g > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    // The floor beyond the pillars: somewhere to ask on each side, somewhere to sit between.
    for (const s of [-1, 1]) { p.try('x:booth', mx + s * w * 0.42, mz, 1.5, 1.5, 3.6, true); p.try('x:booth', mx, mz + s * d * 0.42, 1.5, 1.5, 3.6, true); for (const e of [-1, 1]) { p.try('x:island', mx + s * w * 0.56, mz + e * 8.5, 2, 2, 0.55, true); p.try('x:island', mx + e * 8.5, mz + s * d * 0.56, 2, 2, 0.55, true); } }
    for (const i of [-1, 1]) for (const j of [-1, 1]) { p.put('x:island', mx + i * 9.5, mz + j * 9.5, 2.3, 2.3, 0.55, true); p.put('x:lampring', mx + i * (N + (w - N) * 0.3), mz + j * (N + 5), 2, 2, H, false); p.put('x:lampring', mx + i * (N + 5), mz + j * (N + (d - N) * 0.3), 2, 2, H, false); }
    // Seats along the ways in, backs to each other, and something hot at the corners.
    for (const s of [-1, 1]) for (const k of [0.68, 0.84]) { for (const e of [-1, 1]) { p.try('bench', mx + s * w * k, mz + e * 5.4, 1.1, 0.35, 0.5, false, e > 0 ? Math.PI : 0); p.try('bench', mx + e * 5.4, mz + s * d * k, 1.1, 0.35, 0.5, false, e > 0 ? Math.PI / 2 : -Math.PI / 2); } }
    for (const a of [0.7854, 2.356, 3.927, 5.498]) p.try('stall', mx + Math.cos(a) * (N + 8) * 1.3, mz + Math.sin(a) * (N + 8) * 1.3, 1.4, 1, 2.6, true, a + Math.PI / 2);
  },
};
