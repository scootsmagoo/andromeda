import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import { lightAt, loose, type CaveDeck, type Dug } from '../../render/cave-deck';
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

interface Lode { spot: Spot; item: string; n: number; hp: number; mesh: THREE.InstancedMesh; slot: number; mark: Target }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Seams implements Mining {
  private all: Lode[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  constructor(private c: Ctx, private deck: CaveDeck, dug: Dug, geo: (id: ShapeId) => THREE.BufferGeometry, private T: Tracers, gone: (id: string) => boolean, private done: (id: string) => void) {
    // Sorted by what they are shaped like, so that all of one shape are drawn at once.
    const by = new Map<string, { s: Spot; tint: number[]; glow: number[]; size: number; n: number }[]>();
    for (const s of dug.dress.spots) {
      if ((s.kind !== 'ore' && s.kind !== 'crystal') || gone(s.id)) continue;
      const it = ITEM[s.item!]!, r = new Rng(hash32(dug.cave.plan.seed, s.id.length, s.pos.x * 100)), glass = s.kind === 'crystal' || it.id === 'lumen' || it.id === 'frost' || it.id === 'voidglass', k = 1.3, g = (it.glow ?? 0) * 3 + (glass ? 0.5 : 0.35), id = glass ? `crystal${r.int(0, 1)}` : 'ore', l = by.get(id) ?? []; by.set(id, l);
      l.push({ s, tint: [it.tint[0] * k, it.tint[1] * k, it.tint[2] * k, glass ? 1 : 2], glow: [it.tint[0] * g, it.tint[1] * g, it.tint[2] * g, 1], size: s.size * (glass ? 0.7 : 1), n: r.int(2, 3) + Math.round(s.size * 2) - (it.worth > 100 ? 2 : 0) });
    }
    for (const [id, list] of by) {
      const mesh = loose(geo(id), deck.things, [1, 1, 1], [1, 1, 1], [0, 0, 0, 0], list.length), at = (k: string) => mesh.geometry.getAttribute(k) as THREE.InstancedBufferAttribute; this.meshes.push(mesh); deck.group.add(mesh);
      list.forEach((q, slot) => {
        const s = q.s, w = lightAt(dug, s.pos.clone().addScaledVector(s.up, 0.4)); at('aT').set(q.tint, slot * 4); at('aG').set(q.glow, slot * 4); at('aW').set([w[0]!, w[1]!, w[2]!, w[3]!].map((x) => Math.min(6, x)), slot * 4); mesh.setMatrixAt(slot, M.compose(s.pos, Q.setFromUnitVectors(UP, s.up), new THREE.Vector3().setScalar(q.size)));
        const l: Lode = { spot: s, item: s.item!, n: q.n, hp: 34, mesh, slot, mark: null! }; l.mark = { key: l, mid: s.pos.clone().addScaledVector(s.up, 0.2), r: 0.5 * s.size, dead: true, blow: (b) => this.struck(l, b) }; this.all.push(l);
      });
    }
  }
  private struck(l: Lode, b: Blow) { if (l.hp <= 0 || b.how === 'pull' || b.how === 'cold' || b.how === 'lift') return; l.hp -= b.damage * (b.how === 'blast' ? 2 : 1); this.T.crumble(b.at, b.dir.clone().negate(), 0.3, ITEM[l.item]!.tint); this.c.audio.tink('carbine', 0.8, 0.8); if (l.hp <= 0) this.out(l); }
  private out(l: Lode) {
    const p = l.mark.mid, it = ITEM[l.item]!; l.hp = 0; l.mesh.setMatrixAt(l.slot, M.makeScale(0, 0, 0)); l.mesh.instanceMatrix.needsUpdate = true; this.all.splice(this.all.indexOf(l), 1);
    this.T.shatter(p, it.tint); this.T.dust(p, l.spot.face, 1.2); this.c.audio.glass(0.7); this.c.shake(0.15); this.c.pack.add(it.id, Math.max(1, l.n)); this.c.say(it.name, l.n > 1 ? `${l.n} pieces. ${it.note}` : it.note); this.done(l.spot.id);
  }
  acts(feet: THREE.Vector3): Act[] { return this.all.filter((l) => l.spot.pos.distanceToSquared(feet) < 9).map((l) => ({ key: l.spot.id, pos: l.spot.pos, reach: 2.5, label: `Break out the ${ITEM[l.item]!.name.toLowerCase()}`, hold: 1.4, do: () => this.out(l) })); }
  update() { const eye = this.deck.u.uEye.value; for (const m of this.meshes) m.visible = this.all.some((l) => l.mesh === m && l.spot.pos.distanceToSquared(eye) < 45 * 45); }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best = max, got: Lode | null = null; for (const l of this.all) { const d = l.mark.mid.clone().sub(from), t = d.dot(dir), h = l.mark.r ** 2 - (d.lengthSq() - t * t); if (h < 0) continue; const s = t - Math.sqrt(h); if (s > 0 && s < best) { best = s; got = l; } } return got ? { d: best, head: false, t: got.mark } : null; },
    near: (at, r, out) => { for (const l of this.all) if (l.mark.mid.distanceTo(at) < r + l.mark.r) out.push(l.mark); },
  };
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); } }
}
