import * as THREE from 'three';
import { Rng } from '../../../core/rng';
import { BroodView, sculpt } from '../../../render/brood-body';
import type { DelveDeck } from '../../../render/steads/delvefloor';
import { Tracers } from '../../../render/tracers';
import type { Foe } from '../../../universe/delveplan';
import type { Masonry, Solid } from '../../../universe/masonry';
import { Brood, type Beast } from '../../brood';
import { Between, SAME } from '../../brood-host';
import type { Lair } from '../../brood-rig';
import type { Ctx } from '../../field';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CELL = 3, WIDE = 2.6;
/** How far it is to the nearest stone, which is what things that walk on walls need to know. */
function hollow(S: Masonry) {
  const grid = new Map<number, Solid[]>(), key = (i: number, j: number) => (i + 200) * 400 + j + 200; for (const s of S.solids) { const e = s.round ? s.hw : Math.abs(s.c) * s.hw + Math.abs(s.s) * s.hd, f = s.round ? s.hw : Math.abs(s.s) * s.hw + Math.abs(s.c) * s.hd; for (let i = Math.floor((s.x - e - WIDE) / CELL); i <= Math.floor((s.x + e + WIDE) / CELL); i++) for (let j = Math.floor((s.z - f - WIDE) / CELL); j <= Math.floor((s.z + f + WIDE) / CELL); j++) { const k = key(i, j), l = grid.get(k); if (l) l.push(s); else grid.set(k, [s]); } }
  return (x: number, y: number, z: number): number => { let best = WIDE; for (const s of grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) { if (s.off) continue; const a = x - s.x, b = z - s.z, u = a * s.c - b * s.s, v = a * s.s + b * s.c, top = s.y1 + s.g * Math.max(-s.hd, Math.min(s.hd, v)), dx = s.round ? Math.hypot(a, b) - s.hw : Math.abs(u) - s.hw, dz = s.round ? -9 : Math.abs(v) - s.hd, dy = Math.max(s.y0 - y, y - top), o = Math.hypot(Math.max(0, dx), Math.max(0, dy), Math.max(0, dz)), d = o > 0 ? o : Math.max(dx, dy, dz); if (d < best) best = d; } return best; };
}
/** What lives in the walls of a mine that went too far. */
export class Bugs {
  readonly brood: Brood; readonly host: Between; private T: Tracers; private view: BroodView;
  static ready = false; static warm() { if (!this.ready) { this.ready = true; sculpt(['skitter', 'spitter', 'ram', 'hanger', 'mother'] as never); } }
  constructor(c: Ctx, deck: DelveDeck, foes: readonly Foe[], gone: (room: number) => boolean, dead: (b: Beast, room: number) => void) {
    const F = deck.F, S = F.stone, dist = hollow(S), deep = F.n / F.delve.floors, at = V(), look = deck.kit.look; this.T = new Tracers(c.world, c.world.self); deck.fx.add(this.T.fx); deck.group.add(this.T.solid); this.T.floor = (x, y, z) => S.floor(x, y, z); this.T.wall = (p, d, m) => deck.ray(p, d, m);
    const lair: Lair = { dist, normal: (x, y, z, o) => { const e = 0.06, a = dist(x + e, y, z) - dist(x - e, y, z), b = dist(x, y + e, z) - dist(x, y - e, z), q = dist(x, y, z + e) - dist(x, y, z - e), l = Math.hypot(a, b, q); if (l > 1e-5) { o.x = a / l; o.y = b / l; o.z = q / l; } else { o.x = 0; o.y = 1; o.z = 0; } return o; }, ray: (p, v, m) => deck.ray(V(p.x, p.y, p.z), V(v.x, v.y, v.z), m), floor: (x, y, z) => deck.floor(x, y, z), ceiling: (x, y, z) => S.ceiling(x, y, z), nodes: F.nodes, push: (p, r) => { S.collide(p, Math.min(r, 1.35)); } };
    this.view = new BroodView(c.world, c.world.self, false); deck.group.add(this.view.solid); deck.fx.add(this.view.fx); const rooms = new Map<string, number>(); this.host = new Between(c, SAME, () => c.world.lamp.intensity > 1, (b) => dead(b, rooms.get(b.id) ?? -1));
    this.brood = new Brood(lair, this.host, { seed: deck.def.seed, tier: F.n < 4 ? 1 : F.n < 8 ? 2 : 3, hue: look.accent, hue2: look.mote }, this.view, this.T);
    foes.forEach((f, i) => { if (f.k !== 'bug' || gone(f.room)) return; const r = new Rng(f.seed), kind = r.weighted([['skitter', 6], ['spitter', 2.4], ['ram', deep > 0.25 ? 1 + deep : 0.2], ['hanger', F.n > 1 ? 1.1 : 0]] as const), top = S.ceiling(f.x, f.y, f.z), id = `d${i}`; rooms.set(id, f.room); this.brood.add({ id, kind, at: kind === 'hanger' && top < f.y + 12 ? at.set(f.x, top, f.z).clone() : V(f.x, f.y, f.z), den: f.room, up: kind === 'hanger' ? V(0, -1, 0) : undefined } as never); });
  }
  update(dt: number, c: Ctx, eye: THREE.Vector3) { this.host.update(dt, this.brood); this.brood.update(dt, c.time); this.brood.draw(eye); }
  dispose() { this.brood.dispose(); }
}
