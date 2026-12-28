import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import { loose, type CaveDeck, type Dug } from '../../render/cave-deck';
import type { Spot } from '../../render/cave-dress';
import type { ShapeId } from '../../render/cave-shapes';
import type { Tracers } from '../../render/tracers';
import { ITEM } from '../../universe/items';
import type { Act, Ctx } from '../field';
import type { Blow, Quarry, Target } from '../munitions';

/**
 * Things in a wall worth having. All the cave knows of mining is this much, so whoever does it better can be put in instead:
 * somewhere to stand and hold E, something to shoot at, and a word when one is gone.
 */
export interface Mining { acts(feet: THREE.Vector3): Act[]; readonly quarry: Quarry; update(dt: number): void; dispose(): void }

interface Lode { spot: Spot; item: string; n: number; hp: number; mesh: THREE.InstancedMesh; mark: Target; flash: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Seams implements Mining {
  private all: Lode[] = [];
  constructor(private c: Ctx, private deck: CaveDeck, dug: Dug, geo: (id: ShapeId) => THREE.BufferGeometry, private T: Tracers, gone: (id: string) => boolean, private done: (id: string) => void) {
    for (const s of dug.dress.spots) {
      if ((s.kind !== 'ore' && s.kind !== 'crystal') || gone(s.id)) continue;
      const it = ITEM[s.item!]!, r = new Rng(hash32(dug.cave.plan.seed, s.id.length, s.pos.x * 100)), glass = s.kind === 'crystal' || it.id === 'lumen' || it.id === 'frost' || it.id === 'voidglass', k = 1.3, g = (it.glow ?? 0) * 3 + (glass ? 0.5 : 0.35);
      const lit = new Float32Array(4); { const p = s.pos.clone().addScaledVector(s.up, 0.4); for (const q of dug.dress.glows) { const l = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), f = Math.max(0, 1 - l / q.reach); if (f > 0) for (let i = 0; i < 3; i++) lit[i]! += (q.rgb[i]! * f * f * 0.4) / (1 + l * l * 0.12); } }
      const mesh = loose(geo(glass ? `crystal${r.int(0, 2)}` : 'ore'), deck.things, [it.tint[0] * k, it.tint[1] * k, it.tint[2] * k, glass ? 1 : 2], [it.tint[0] * g, it.tint[1] * g, it.tint[2] * g], lit);
      mesh.setMatrixAt(0, M.compose(s.pos, Q.setFromUnitVectors(UP, s.up), new THREE.Vector3().setScalar(s.size * (glass ? 0.7 : 1)))); mesh.frustumCulled = false; deck.group.add(mesh);
      const l: Lode = { spot: s, item: it.id, n: r.int(2, 3) + Math.round(s.size * 2) - (it.worth > 100 ? 2 : 0), hp: 34, mesh, flash: 0, mark: null! }; l.mark = { key: l, mid: s.pos.clone().addScaledVector(s.up, 0.2), r: 0.5 * s.size, dead: true, blow: (b) => this.struck(l, b) }; this.all.push(l);
    }
  }
  private struck(l: Lode, b: Blow) { if (l.hp <= 0 || b.how === 'pull' || b.how === 'cold' || b.how === 'lift') return; l.hp -= b.damage * (b.how === 'blast' ? 2 : 1); this.T.crumble(b.at, b.dir.clone().negate(), 0.3, ITEM[l.item]!.tint); this.c.audio.tink('carbine', 0.8, 0.8); if (l.hp <= 0) this.out(l); }
  private out(l: Lode) {
    const p = l.mark.mid, it = ITEM[l.item]!; l.hp = 0; this.deck.group.remove(l.mesh); l.mesh.geometry.dispose(); l.mesh.dispose(); this.all.splice(this.all.indexOf(l), 1);
    this.T.shatter(p, it.tint); this.T.dust(p, l.spot.face, 1.2); this.c.audio.glass(0.7); this.c.shake(0.15); this.c.pack.add(it.id, Math.max(1, l.n)); this.c.say(it.name, l.n > 1 ? `${l.n} pieces. ${it.note}` : it.note); this.done(l.spot.id);
  }
  acts(feet: THREE.Vector3): Act[] { return this.all.filter((l) => l.spot.pos.distanceToSquared(feet) < 9).map((l) => ({ key: l.spot.id, pos: l.spot.pos, reach: 2.5, label: `Break out the ${ITEM[l.item]!.name.toLowerCase()}`, hold: 1.4, do: () => this.out(l) })); }
  update(dt: number) { void dt; for (const l of this.all) l.mesh.visible = l.spot.pos.distanceToSquared(this.deck.u.uEye.value) < 45 * 45; }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best = max, got: Lode | null = null; for (const l of this.all) { const d = l.mark.mid.clone().sub(from), t = d.dot(dir), h = l.mark.r ** 2 - (d.lengthSq() - t * t); if (h < 0) continue; const s = t - Math.sqrt(h); if (s > 0 && s < best) { best = s; got = l; } } return got ? { d: best, head: false, t: got.mark } : null; },
    near: (at, r, out) => { for (const l of this.all) if (l.mark.mid.distanceTo(at) < r + l.mark.r) out.push(l.mark); },
  };
  dispose() { for (const l of this.all) { l.mesh.geometry.dispose(); l.mesh.dispose(); } }
}
