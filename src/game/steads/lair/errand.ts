import * as THREE from 'three';
import { Kit } from '../../../render/stationkit';
import type { Act, Sight } from '../../field';
import type { Giant } from './giant';

/** Things lying about that want to be somewhere else. */
export interface Want { id: string; /** "the melon", and "Pick the melon". */ label: string; take: string; place: string; spots: { x: number; z: number; y?: number }[]; /** Where they go. It may move. */ to: () => { x: number; y: number; z: number } | null; reach?: number; /** Where each ends up, from there. */ lay?: (i: number) => [number, number, number]; draw: (k: Kit, i: number) => void; /** Shown over them once the player has been told. */ name: string; goal: string; /** When one has been picked up, and put where it belongs. */ took?: (n: number) => void; got: (n: number) => void; /** Not now, and why. */ off?: () => string | null; told?: () => boolean }
export class Errand {
  n = 0; private held = -1; private at: ('lying' | 'held' | 'there')[]; private groups: THREE.Group[] = []; done = false;
  constructor(private G: Giant, readonly w: Want) {
    const P = G.P; this.at = w.spots.map(() => 'lying'); w.spots.forEach((s, i) => P.slice(() => { const k = new Kit(), g = new THREE.Group(); w.draw(k, i); g.position.set(s.x, this.y(s), s.z); g.rotation.y = i * 1.7; P.group.add(g); this.groups[i] = g; P.part(k, g); g.visible = this.at[i] === 'lying'; }));
  }
  private y(s: { x: number; z: number; y?: number }) { return s.y ?? this.G.P.ground(s.x, s.z); }
  acts(o: Act[]) {
    if (this.done) return; const { G, w } = this, P = G.P, m = G.me; if (this.held >= 0 && P.load?.id !== w.id) this.drop();
    if (!P.load) w.spots.forEach((s, i) => { if (this.at[i] === 'lying' && Math.hypot(s.x - m.x, s.z - m.z) < 5) o.push(P.offer(`${w.id}${i}`, s.x, this.y(s) + 0.5, s.z, 2.8, w.take, () => { this.at[i] = 'held'; this.held = i; if (this.groups[i]) this.groups[i]!.visible = false; P.load = { id: w.id, label: w.label }; G.c.audio.scoop(); w.took?.(this.n); })); });
    else if (P.load.id === w.id) { const t = w.to(), R = w.reach ?? 5; if (t && Math.hypot(t.x - m.x, t.z - m.z) < R + 2 && Math.abs(t.y - m.y) < R + 3) o.push(P.offer(`${w.id}there`, t.x, t.y, t.z, R + 1, w.place, () => { const i = this.held, l = w.lay?.(this.n) ?? [0, 0, 0]; this.at[i] = 'there'; this.held = -1; P.load = null; const g = this.groups[i]; if (g) { g.position.set(t.x + l[0], t.y + l[1], t.z + l[2]); g.visible = true; } this.n++; G.c.audio.rap('soft', 1, 1); w.got(this.n); }, { off: w.off?.() ?? null })); }
  }
  /** Put down somewhere on the way. */
  private drop() { const s = this.w.spots[this.held]!, g = this.groups[this.held], m = this.G.me; s.x = m.x + 0.8; s.z = m.z + 0.4; s.y = undefined; this.at[this.held] = 'lying'; this.held = -1; if (g) { g.position.set(s.x, this.y(s), s.z); g.visible = true; } }
  /** They are used up. */ gone() { this.done = true; this.at.forEach((w, i) => { if (w === 'there' && this.groups[i]) this.groups[i]!.visible = false; }); }
  sights(o: Sight[]) {
    const { G, w } = this, P = G.P; if (this.done || (w.told ? !w.told() : !P.did('told'))) return; if (P.load?.id === w.id) { const t = w.to(); if (t) o.push({ key: w.goal, pos: P.out(t.x, t.y + 1.6, t.z), label: w.goal, edge: true }); return; } if (P.load) return;
    let b = -1, d = 1e9; w.spots.forEach((s, i) => { const l = Math.hypot(s.x - G.me.x, s.z - G.me.z); if (this.at[i] === 'lying' && l < d) { d = l; b = i; } }); if (b >= 0 && d > 3) { const s = w.spots[b]!; o.push({ key: w.id, pos: P.out(s.x, this.y(s) + 1.4, s.z), label: w.name, edge: true }); }
  }
}
/** Things to be seen to where they are: a hand on each, and a while. */
export class Chores {
  readonly did: boolean[]; n = 0;
  constructor(private G: Giant, readonly o: { id: string; label: string; name: string; hold: number; reach?: number; at: (() => { x: number; y: number; z: number } | null)[]; on(i: number, n: number): void; off?: () => string | null; told?: () => boolean; quiet?: boolean }) { this.did = o.at.map(() => false); }
  get done() { return this.n >= this.did.length; }
  acts(o: Act[]) { const { G, o: q } = this, m = G.me, R = q.reach ?? 3.2; q.at.forEach((f, i) => { if (this.did[i]) return; const t = f(); if (t && Math.hypot(t.x - m.x, t.z - m.z) < R + 2 && Math.abs(t.y - m.y) < R + 4) o.push(G.P.offer(`${q.id}${i}`, t.x, t.y, t.z, R + 0.6, q.label, () => { this.did[i] = true; this.n++; q.on(i, this.n); }, { hold: q.hold, off: q.off?.() ?? null })); }); }
  sights(o: Sight[]) { const { G, o: q } = this; if (this.done || q.quiet || (q.told ? !q.told() : !G.P.did('told'))) return; let b: { x: number; y: number; z: number } | null = null, d = 1e9; q.at.forEach((f, i) => { if (this.did[i]) return; const t = f(); if (!t) return; const l = Math.hypot(t.x - G.me.x, t.z - G.me.z); if (l < d) { d = l; b = t; } }); if (b && d > 4) { const t = b as { x: number; y: number; z: number }; o.push({ key: q.id, pos: G.P.out(t.x, t.y + 1.5, t.z), label: q.name, edge: true }); } }
  again() { this.did.fill(false); this.n = 0; }
}
