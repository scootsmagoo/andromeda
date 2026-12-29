import { clamp, smoothstep } from '../../core/math';
import { SHAPES, Serpent, serpentGeo } from '../../render/serpent';
import type { P3 } from '../../universe/bulk';
import type { Quarry } from '../munitions';
import { V, type V3 } from './open';
import { preyOf, type SeaPlace, type Swimmer } from './sea';

type Mood = 'lurk' | 'tell' | 'lunge' | 'back' | 'gone';
const at = (p: P3) => V(p.x, p.y, p.z);
/** Somebody long who lives in a hole. It comes out as far as it likes and no further, and always says so first. */
export class Eel {
  body: Serpent | null = null; mood: Mood = 'lurk'; clock = 0; readonly nose = V(); private aim = V(); private bitten = false; private seen = false; private home: V3; private mouth: V3; private out: V3; readonly quarry: Quarry;
  /** How cross it is, 0 to 1: how far out it will come. */ cross = 0;
  constructor(private p: SeaPlace & Swimmer, private o: { inside: P3; out: P3; mouth: P3; reach: number; hp: number; bite: number; /** Which way it leaves. */ vent: P3; /** How much of it there is room for. */ coil: number; gone(): void; met?(): void }) {
    this.out = V(o.out.x, 0, o.out.z).normalize(); this.mouth = at(o.mouth); this.home = at(o.inside).lerp(this.mouth, 0.52);
    this.quarry = preyOf({ place: p, r: 0.9, dead: () => this.mood === 'gone' || !this.body, mid: () => this.nose, near: (q) => this.body!.near(q).d, ray: (q, d, m) => { const h = this.body!.ray(q, d, m); return h ? { t: h.t, head: h.i < 3 } : null; }, blow: (q, _at, head) => this.wound(q.damage * (head ? 1.6 : 1)) });
  }
  *build(): Generator<void, void> {
    const g = yield* serpentGeo(SHAPES.eel); if (this.p.over) return; const { p, o } = this, e = this.body = new Serpent(p.body.lit, p.c.world.tex.detail, g, SHAPES.eel, p.group), i = o.inside, d = this.out, spot = (u: number, v: number, y: number) => V(i.x + d.x * u - d.z * v, i.y + y, i.z + d.z * u + d.x * v), k = o.coil;
    this.nose.copy(this.home); const pts = [this.nose.clone()]; for (let q = 0; q < 60; q++) { const f = q / 60, a = f * 11; pts.push(spot(0.4 - 0.9 * k * Math.sin(a * 0.5) - f * 0.4, k * Math.sin(a) * (1 - f * 0.3), -0.25 - f * 0.5 * k)); } e.along(pts); e.jaw = 0.25; e.glow = 0.5;
  }
  update(dt: number) {
    const e = this.body, { p, o } = this, c = p.c; if (!e) return;
    if (this.mood === 'gone') { if (!e.mesh.visible) return; const d = at(o.vent).sub(this.nose), l = d.length(); e.effort = 1; e.jaw = 0; this.nose.addScaledVector(d, Math.min(1, (5 * dt) / Math.max(l, 1e-3))); e.follow(dt, this.nose); e.update(p.now, dt); if (l < 0.5) e.mesh.visible = false; return; }
    const m = p.heart, { home, mouth } = this, reach = o.reach * (1 + 0.4 * this.cross), dm = p.wet ? m.distanceTo(mouth) : 99, dh = p.wet ? m.distanceTo(this.nose) : 99, ahead = this.out.dot(V().copy(m).sub(home)), inside = p.wet && m.distanceTo(at(o.inside)) < 4.6, to = V();
    this.clock += dt; e.effort = 0.25; e.glow = 0.5;
    if (this.mood === 'lurk') {
      to.copy(home).addScaledVector(this.out, 0.5 + 0.35 * Math.sin(p.now * 0.7)); to.y += 0.1 * Math.sin(p.now * 1.1); e.jaw = 0.22 + 0.14 * Math.sin(p.now * 1.9);
      const seen = p.wet && this.clock > 1.4 && ((ahead > -0.5 && dm < reach) || (dh < 3.4 && (p.pace > 1.5 || dh < 1.7)) || (inside && ahead > 0)) && p.B.clear(this.nose, m);
      if (seen) { this.mood = 'tell'; this.clock = 0; c.audio.beast('hiss', clamp(1.2 - dh / 14, 0.2, 1), 1.6); if (!this.seen) { this.seen = true; o.met?.(); } }
    } else if (this.mood === 'tell') {
      // Out a little, mouth wide, head back. Anybody would understand.
      to.copy(home).lerp(mouth, ahead > 0 ? 1.05 : 0); to.y += 0.12; e.jaw = 1; e.glow = 2.6; to.addScaledVector(V().copy(m).sub(to).normalize(), -0.5 * smoothstep(0.5, 1, this.clock)); this.aim.copy(m);
      if (this.clock > 1.15) { this.mood = dm < reach + 1.5 || dh < 4 ? 'lunge' : 'lurk'; this.clock = 0; this.bitten = false; if (this.mood === 'lunge') { c.audio.whoosh(0.9); this.aim.addScaledVector(p.drift, 0.12); const far = V().copy(this.aim).sub(mouth); if (far.length() > reach) this.aim.copy(mouth).addScaledVector(far.normalize(), reach); } }
    } else if (this.mood === 'lunge') {
      to.copy(this.aim); e.jaw = this.bitten ? 0 : 1; e.effort = 1; e.glow = 3;
      if (!this.bitten && this.nose.distanceTo(m) < 1) { this.bitten = true; c.hurt(o.bite); c.shake(0.7); c.audio.snap(1, 1); p.throw(V().copy(m).sub(home), 5); p.bubble(m, 24, 0.5, 0.025); }
      if (this.clock > 0.55 || this.bitten) { this.mood = 'back'; this.clock = 0; }
    } else { to.copy(home); e.jaw = 0.4; e.effort = 0.6; if (this.clock > 2.3) { this.mood = 'lurk'; this.clock = 0; } }
    const d = to.sub(this.nose), l = d.length(), pace = this.mood === 'lunge' ? 15 : this.mood === 'back' ? 3.4 : this.mood === 'tell' ? 4.5 : 1.5; if (l > 0.01) this.nose.addScaledVector(d, Math.min(1, (pace * dt) / l)); e.haul(dt, this.nose); e.update(p.now, dt);
  }
  private wound(n: number) {
    if (!this.body || this.mood === 'gone') return; this.o.hp -= n; this.body.hurt = 1; this.p.bubble(this.nose, 6, 0.3, 0.015);
    if (this.o.hp > 0) { if (this.mood !== 'back') { this.mood = 'back'; this.clock = 0.6; } return; }
    this.mood = 'gone'; this.p.c.audio.beast('shriek', 0.8, 1.5); this.o.gone();
  }
  dispose() { this.body?.dispose(); }
}
