import type * as THREE from 'three';
import { clamp, saturate, smoothstep } from '../../../core/math';
import { trapAt, trapParts, type DelveDeck, type Piece } from '../../../render/steads/delvefloor';
import type { Trap } from '../../../universe/delveplan';
import type { Solid } from '../../../universe/masonry';
import type { Ctx } from '../../field';
import type { Comrade } from '../../firefight';
import { ARM, type Foes } from './foes';
import type { Target } from '../../munitions';

interface Part { x: number; z: number; v: number; t: number; was: number; piece: Piece | null; solid: Solid | null; up: number }
/** What lies in wait between the rooms. It does the same thing over and over, says so first, and does not care who is under it. */
export class Traps {
  private sets: { t: Trap; parts: Part[]; c: number; s: number; near: number }[] = []; private hit = new Map<object, number>(); private out: Target[] = [];
  constructor(private c: Ctx, private deck: DelveDeck, private foes: Foes, private slow: number) {
    deck.F.traps.forEach((t, i) => { const s = Math.sin(t.r), co = Math.cos(t.r), parts: Part[] = []; for (let j = 0; j < trapParts(t); j++) { const v = trapAt(t, j), x = t.x + s * v, z = t.z + co * v; parts.push({ x, z, v, t: 0, was: 0, piece: deck.kit.traps[i]?.[j] ?? null, up: 0, solid: t.k === 'press' ? deck.F.stone.add({ x, z, r: t.r, hw: t.w - 0.04, hd: 0.62, y0: t.y + t.h, y1: t.y + t.h + 1.4 }) : null }); } this.sets.push({ t, parts, c: co, s, near: 99 }); });
  }
  /** Everybody inside a box gets it, a couple of times a second at most. `o` is where along the way and across. */
  private box(S: { t: Trap; c: number; s: number }, x: number, z: number, hw: number, hl: number, y0: number, y1: number, dmg: number, push = 0) {
    const { c, foes } = this, f = c.armed.fight, now = c.time, inside = (p: THREE.Vector3, r: number, tall: number) => { const dx = p.x - x, dz = p.z - z, u = dx * S.c - dz * S.s, v = dx * S.s + dz * S.c; return Math.abs(u) < hw + r && Math.abs(v) < hl + r && p.y < y1 && p.y + tall > y0; }, may = (k: object) => { if ((this.hit.get(k) ?? -9) > now - 0.55) return false; this.hit.set(k, now); return true; }; let any = false; const from = this.deck.door.pos.clone().set(x, S.t.y + 1, z);
    if (c.feet && inside(c.feet, 0.25, 1.7) && may(this)) { foes.strike(null, dmg, from); any = true; if (push) { const dx = c.feet.x - x, dz = c.feet.z - z, v = Math.sign(dx * S.s + dz * S.c) || 1; c.shove(from.clone().set(S.s * v, 0.35, S.c * v).multiplyScalar(push), 0.3); } } for (const a of f?.allies ?? []) if (a.state !== 'down' && inside(a.pos, 0.2, 1.7) && may(a)) foes.strike(a as Comrade, dmg * 0.5, from);
    this.out.length = 0; for (const t of f?.near?.(from, Math.max(hw, hl) + 2) ?? this.out) if (!t.dead && inside(t.mid, t.r * 0.6, 0.1) && may(t.key)) t.blow({ damage: dmg * 2.4, dir: t.mid.clone().sub(from).setY(0.3).normalize(), at: t.mid.clone(), punch: 5, how: 'blast', arm: ARM }); return any;
  }
  update(dt: number) {
    const { c, deck } = this, feet = c.feet, R = deck.rays, au = c.audio; if (!feet) return;
    for (const S of this.sets) {
      const { t, parts } = S; S.near = Math.hypot(feet.x - t.x, feet.z - t.z); if (S.near > 34) continue; const loud = 1 / (1 + S.near / 7), T = (c.time * this.slow + t.phase);
      parts.forEach((p, j) => {
        if (t.k === 'jets') { const q = (T + j * 1.15) % 3.4, on = q > 0.75 && q < 1.9, tell = q < 0.75 ? q / 0.75 : 0; for (const e of [-1, 1]) { const x = p.x + S.c * e * (t.w - 0.15), z = p.z - S.s * e * (t.w - 0.15); if (tell) R.glow(x, t.y + 0.9, z, 0.14 + 0.25 * tell, [1, 0.5, 0.15], tell); if (on && Math.random() < dt * 42) { const k = -e * (3.5 + Math.random() * 2.5); R.mote(x, t.y + 0.9, z, S.c * k, 0.7 + Math.random(), -S.s * k, 0.55, 0.3 + Math.random() * 0.25, Math.random() < 0.5 ? [1, 0.42, 0.08] : [1, 0.2, 0.03], 0.75); } } if (on && p.was <= 0.75) au.spout(0.5, loud); if (on) this.box(S, p.x, p.z, t.w, 0.35, t.y + 0.25, t.y + 1.9, 13); p.was = q; }
        else if (t.k === 'press') { const q = (T + j * 1.3) % 3.9, y = q < 0.7 ? t.h - 0.12 * Math.abs(Math.sin(q * 26)) * (1 - q) : q < 0.9 ? t.h * (1 - smoothstep(0.7, 0.9, q)) + 0.02 : q < 1.7 ? 0.02 : t.h * smoothstep(1.7, 3.4, q); p.solid!.y0 = t.y + Math.max(0.05, y); p.solid!.y1 = t.y + y + 1.4; if (q > 0.7 && q < 0.95) this.box(S, p.x, p.z, t.w, 0.6, t.y + y - 0.2, t.y + y + 1, 34, 6); if (p.was < 0.88 && q >= 0.88) { au.boom(9, loud); c.shake(0.35 * loud * loud); R.puff(8, p.x, t.y + 0.15, p.z, t.w, [0.3, 0.27, 0.23], { a: 0.3, size: 0.5 }); } if (q < 0.7 && Math.random() < dt * 20) R.mote(p.x + (Math.random() - 0.5) * 2, t.y + t.h - 0.1, p.z + (Math.random() - 0.5), 0, -2, 0, 0.8, 0.02, [1, 0.8, 0.5], 0.8); R.pane(p.x, t.y + 0.02, p.z, S.s, S.c, t.w, 0.01, [1, 0.3, 0.1], 0); if (p.piece) p.piece.mesh.position.y = p.piece.at.y - t.h + y; p.was = q; }
        else if (t.k === 'blades') { const a = Math.sin(T * 2.1 + j * 1.05) * 1.02, L = t.h - 0.55; if (p.piece) p.piece.mesh.rotation.set(0, p.piece.r, a, 'YXZ'); const off = Math.sin(a) * L, yy = t.y + t.h + 0.1 - Math.cos(a) * L; if (Math.sign(a) !== Math.sign(p.was) && p.was) au.whoosh(0.35 * loud); this.box(S, p.x + S.c * off, p.z - S.s * off, 0.42, 0.14, yy - 0.35, yy + 0.4, 20, 7); p.was = a; }
        else if (t.k === 'spikes') { const on = (q: THREE.Vector3) => { const dx = q.x - p.x, dz = q.z - p.z; return Math.abs(dx * S.c - dz * S.s) < t.w && Math.abs(dx * S.s + dz * S.c) < 0.55 && Math.abs(q.y - t.y) < 0.35; }; if (p.t <= 0) { if (on(feet) || this.foes.all.some((f) => f.state !== 'dead' && !f.off && on(f.pos)) || (c.armed.fight?.allies ?? []).some((a) => on(a.pos))) { p.t = 2.6; au.click(0.8 * loud); } } else { const was = p.t; p.t -= dt * this.slow; const q = 2.6 - p.t; if (q < 0.55) { R.glow(p.x, t.y + 0.1, p.z, 0.8, [1, 0.3, 0.1], 0.35 + 0.3 * Math.sin(q * 40)); } if (q >= 0.55 && 2.6 - was < 0.55) { au.scrape(0.9 * loud); this.box(S, p.x, p.z, t.w, 0.5, t.y, t.y + 1.3, 24); } } const q = 2.6 - p.t, want = p.t > 0 ? (q < 0.55 ? 0.08 : q < 1.7 ? 1 : 0) : 0; p.up += clamp(want - p.up, -dt * 2.2, dt * 14); if (p.piece) p.piece.mesh.position.y = p.piece.at.y + p.up * 0.76; }
        else { const q = (T * 0.42 + j * 0.5) % 1, v = (Math.sin(q * Math.PI * 2)) * t.len * 0.46, x = t.x + S.s * v, z = t.z + S.c * v; if (p.piece) { p.piece.mesh.position.x = x; p.piece.mesh.position.z = z; } const hot = p.t > 0 ? 1 : 0.6; p.t = Math.max(0, p.t - dt); for (const y of j ? [0.45, 1.05] : [1.05, 1.65]) R.beam(x + S.c * (t.w - 0.1), t.y + y, z - S.s * (t.w - 0.1), x - S.c * (t.w - 0.1), t.y + y, z + S.s * (t.w - 0.1), 0.035, [1, 0.12, 0.06], hot); if (this.box(S, x, z, t.w, 0.06, t.y + (j ? 0.35 : 0.95), t.y + (j ? 1.15 : 1.7), 11)) { p.t = 0.6; au.snap(0.8, 0.6); for (const r of [deck.room, deck.F.ways[t.way]!.a, deck.F.ways[t.way]!.b]) this.foes.wake(r); } }
      });
    }
  }
  dispose() { for (const S of this.sets) for (const p of S.parts) if (p.solid) p.solid.off = true; }
  /** Whether somebody ought to be told. */ ahead(feet: THREE.Vector3): Trap | null { for (const S of this.sets) if (Math.hypot(feet.x - S.t.x, feet.z - S.t.z) < S.t.len / 2 + 3.5) return S.t; return null; }
}
export const TRAP: Record<Trap['k'], string> = { jets: 'Fire jets. They rest between bursts', press: 'Presses. Go under when one is up', blades: 'Swinging blades. Watch the swing', spikes: 'Loose floor plates. Keep moving', beams: 'Tripwires of light. Keep clear of them' };
export { saturate };
