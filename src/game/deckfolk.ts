import * as THREE from 'three';
import { BLOOD } from '../render/guards';
import type { Legion } from '../render/legion';
import type { Tracers } from '../render/tracers';
import { Crash } from './crash';
import { Elbows, type Near } from './elbows';
import { Falls, type Folk } from './falls';
import type { Footing } from './footing';
import { Patch } from './kerbside';
import type { Blow, Quarry, Target } from './munitions';
import type { Car } from './pileup';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), up = V().set(0, 1, 0);

/** What `Pileup` is to a street, for somewhere with a roof on it: people can fall over in it, and there are no cars. Its patch is the deck's own axes. */
export class DeckPile {
  readonly patch = new Patch();
  readonly falls: Falls;
  readonly elbows: Elbows;
  private near: Near[] = [];
  readonly cars: readonly Car[] = [];
  private on: Footing | null = null;
  private last = 0;
  constructor() {
    const sim = new Crash(); sim.gravity = 9.2;
    this.patch.o.set(0, 0, 0);
    // Past the edge of a floor there is no telling how deep it is. It is as deep as the last one.
    this.falls = new Falls(sim, this.patch, (x, y, z) => { const f = this.on?.floor(a.set(x, y + 0.3, z)) ?? -Infinity; return f > -Infinity ? (this.last = f) : this.last; }, () => {});
    this.falls.wall = (p, r) => this.on?.collide(p, r);
    this.falls.wide = true; this.elbows = new Elbows(this.falls);
  }
  aim(): { d: number; c: Car } | null { return null; }
  shot() {}
  /** `feet` is where the player stands, and is moved if there is somebody there already. */
  update(dt: number, on: Footing | null, feet: V3 | null = null, folk: readonly Folk[] = []) {
    if (on !== this.on) { this.falls.clear(); this.elbows.reset(); this.on = on; }
    if (!on || dt <= 0) return;
    if (feet) {
      let n = 0;
      for (const f of folk) {
        const p = f.hit && this.falls.down.has(f) ? f.hit.pos : f.p;
        if (f.here < 0.5 || Math.abs(p.y - feet.y) > 2.5 || p.distanceToSquared(feet) > 900) continue;
        const q = (this.near[n++] ??= { f, x: 0, y: 0, z: 0 }); q.f = f; q.x = p.x; q.y = p.y; q.z = p.z;
      }
      if (this.elbows.walk(dt, feet, this.near, n, b)) { a.copy(feet).add(b); const x = a.x, z = a.z; on.collide(a, 0.35); if (Math.hypot(a.x - x, a.z - z) < 0.3) { feet.x = a.x; feet.z = a.z; } }
      this.elbows.mix(this.near, n);
    }
    this.falls.update(dt);
  }
}

/** What it takes to put a soldier down through all that plate, and what it takes to leave nothing to pick up. */
const TOUGH = 45, SHREDS = 95;
interface Mark extends Target { harm: number }

/** The massed ranks, as weapons see them. They do not run, and they do not shoot back: nobody has given the order. */
export class Ranks implements Quarry {
  private marks = new Map<number, Mark>();
  private of: Legion | null = null;
  /** `find` gives the soldiers standing in the same hall as the player, and where that hall's axes start, in the deck's. */
  constructor(private find: () => { legion: Legion; at: V3 } | null, private hit: (down: boolean, head: boolean, wet: ((T: Tracers, into: (p: V3) => V3) => void) | null) => void) {}
  private here() {
    const h = this.find();
    if (h?.legion !== this.of) { this.marks.clear(); this.of = h?.legion ?? null; }
    return h;
  }
  private mark(h: { legion: Legion; at: V3 }, i: number): Mark {
    let m = this.marks.get(i);
    if (!m) {
      m = { key: {}, mid: V(), r: 0.45, dead: false, harm: 0, blow: (x) => this.blow(h, i, m!, x) };
      this.marks.set(i, m);
    }
    h.legion.spot(i, m.mid).add(h.at).y += 1.1;
    return m;
  }
  private blow(h: { legion: Legion; at: V3 }, i: number, m: Mark, x: Blow) {
    if (m.dead) return;
    if (x.how === 'pull') return;
    m.harm += x.damage * (x.head ? 2.2 : x.how === 'blast' ? 2.5 : 1) + (x.how === 'shove' || x.how === 'lift' ? TOUGH : 0);
    const down = m.harm >= TOUGH, wet = x.how === 'shot' || x.how === 'blade' || x.how === 'blast', gone = down && x.how === 'blast' && x.damage >= SHREDS, at = x.at.clone(), dir = x.dir.clone();
    if (down) { m.dead = true; h.legion.fell(i, dir, Math.min(9, x.punch * 0.8 + 1.2), x.how === 'blast' || x.how === 'lift' || x.how === 'shove' ? 3.4 : 0, gone); }
    const mid = m.mid.clone();
    this.hit(down, !!x.head, wet ? (T, into) => {
      if (gone) T.mince(into(mid), dir, BLOOD[0]!, 1); else T.bleed(into(at), dir, Math.min(1, x.damage / 45), BLOOD[0]!);
      if (down && !gone) T.stain(into(mid.clone().addScaledVector(up, -1.09).addScaledVector(b.set(dir.x, 0, dir.z), 1.1)), up, 0.75, BLOOD[0]!, 0.15, 6);
    } : null);
  }
  line(from: V3, dir: V3, max: number) {
    const h = this.here(), r = h?.legion.ray(a.copy(from).sub(h.at), dir, max);
    return h && r ? { d: r.d, head: r.head, t: this.mark(h, r.i) } : null;
  }
  near(at: V3, r: number, out: Target[]) {
    const h = this.here();
    if (h) h.legion.within(a.copy(at).sub(h.at), r + 1, (i) => { const m = this.mark(h, i); if (!m.dead && m.mid.distanceTo(at) < r + m.r) out.push(m); });
  }
}
