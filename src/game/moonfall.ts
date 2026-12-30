import * as THREE from 'three';
import { TAU, clamp } from '../core/math';
import { Rng } from '../core/rng';
import { CrashFx, Puff } from '../render/crashfx';
import { FxFollow, tangents } from '../render/life-mesh';
import type { PlanetBody } from '../render/planet';
import { Glints } from '../render/stationkit';
import { lump, thingGeo, thingMat, tintMat } from '../render/things';
import { ITEM } from '../universe/items';
import { NOTICE, WARN, WIDE, showerAt, struck } from '../universe/meteors';
import { SMALL_ARM } from '../universe/smallarms';
import type { Act, Ctx, Layer, Sight } from './field';
import type { Target } from './munitions';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), P = V(), UP = V(0, 1, 0), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = V();
/** Stones on their way at once, and dents that stay. */
const SKY = 14, DENTS = 24, WARM = 75;
interface Stone { at: V3; up: V3; /** Two ways along the ground. */ e: V3; f: V3; lean: V3; t: number; kind: string | null; size: number }
interface Dent { at: V3; t: number; kind: string | null; size: number; id: number }

/**
 * Meteor showers, on worlds with no air to stop them. There is a warning first, then a ring of light on the ground wherever one is about to
 * land. No sound but what comes up through the boots, and dust that goes up and comes straight down. Now and then what fell is worth having.
 */
export class Moonfall implements Layer {
  private stones: Stone[] = []; private dents: Dent[] = []; private wait = 0; private told = 0; private over = 0; private on = false; private ids = 0; private calm = true; private look = 0; private r: Rng;
  private glints: Glints | null = null; private fx: FxFollow | null = null; private puffs: CrashFx | null = null; private time = { value: 0 }; private at = V(); private holes: THREE.InstancedMesh | null = null; private bits: THREE.InstancedMesh | null = null; private dirty = false; private bin: { dispose(): void }[] = [];
  constructor(private body: PlanetBody, private c: Ctx) { this.r = new Rng((body.def.seed ^ Math.floor(c.time)) >>> 0); }
  private get airless() { return !this.body.def.atmosphere && !!this.body.terrain; }

  private kit() {
    if (this.glints) return; const { c, body } = this, w = c.world, T = body.terrain!, d = P.copy(c.near).normalize(), s = T.surface(d.x, d.y, d.z, body.heightAt(d), 1, { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0 } as never);
    this.glints = new Glints(240, w.pipe.depthUniforms, this.time); this.fx = new FxFollow(body.group); this.fx.add(this.glints.mesh); w.fx.add(this.fx); this.puffs = new CrashFx(w, body); this.puffs.dust.setRGB(s.r, s.g, s.b); this.bin.push(this.glints, this.puffs);
    const ring = thingGeo('moondent', (k) => { k.mat([0.7, 0.7, 0.7], 0); k.lathe([[0.02, -0.02], [0.45, 0.03], [0.8, 0.16], [1, 0.24], [1.25, 0.15], [1.7, 0.03], [2.1, -0.12]].reverse() as [number, number][], 22, { crease: 1 }); k.mat([0.5, 0.5, 0.5], 0); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 1.3 + (i % 4) * 0.36; k.at(Math.cos(a) * q, 0.06, Math.sin(a) * q, () => lump(k, 0.07 + (i % 3) * 0.05, 90 + i, { rough: 0.08, sharp: 0.7, n: 2 })); } });
    this.holes = new THREE.InstancedMesh(ring, tintMat(w, body.lit, [s.r, s.g, s.b]), DENTS); this.bits = new THREE.InstancedMesh(thingGeo('moonstone', (k) => { k.mat([0.09, 0.075, 0.07], 0); lump(k, 0.24, 77, { rough: 0.09, sharp: 0.6, sq: [1.1, 0.8, 0.95] }); }), thingMat(w, body.lit).mat, DENTS);
    for (const m of [this.holes, this.bits]) { m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; body.group.add(m); }
  }
  update(dt: number, c: Ctx) {
    this.time.value = c.time % 3600; if (!this.airless) return; const b = this.body;
    if ((this.look -= dt) <= 0) { this.look = 1; const u = P.copy(c.near).normalize(); this.calm = !c.feet || !!c.room || c.near.length() - b.def.radius - b.heightAt(u) > 160 || !!b.terrain!.cityAt(u.x, u.y, u.z, 1.6) || (!!c.home && c.home.distanceTo(c.near) < 160); }
    const s = showerAt(b.def.seed, c.time), to = s.from - c.time, live = to <= 0 && c.time < s.to;
    if (!this.calm && to < WARN && to > 0 && this.told !== s.from) { this.told = s.from; this.kit(); c.audio.alarm(); c.say('Meteor shower in ' + Math.ceil(to) + ' seconds', 'Stand under a roof or by a tall rock, or stay in the open and keep out of the rings on the ground.', true); }
    if (live && !this.calm && !this.on) { this.on = true; this.over = s.to; this.kit(); if (this.told !== s.from) { this.told = s.from; c.say('Meteor shower', 'Keep out of the rings on the ground. Some of the stones are worth picking up.', true); } }
    if (this.on && !live) { this.on = false; if (!this.calm && c.time - this.over < 5) c.say('The shower is over', this.dents.some((d) => d.kind) ? 'Some of what fell is still glowing.' : undefined); }
    if (!this.glints) return;
    if (this.on && !this.calm && (this.wait -= dt) <= 0 && this.stones.length < SKY) { this.wait = this.r.range(0.4, 1.6) / s.rate; this.aim(); }
    for (let i = this.stones.length - 1; i >= 0; i--) { const q = this.stones[i]!; if ((q.t -= dt) <= 0) { this.stones.splice(i, 1); this.land(q); } }
    for (let i = this.dents.length - 1; i >= 0; i--) { const d = this.dents[i]!; d.t += dt; if (d.at.distanceToSquared(c.near) > 4e5) { this.dents.splice(i, 1); this.dirty = true; } }
    if (this.dirty) this.lay(); this.puffs!.update(dt, b.def.gravity); if (this.stones.length || this.dents.length || this.glints.n) this.shine();
  }
  /** Mostly round about; one in five where the player will be if they go on as they are. */
  private aim() {
    const { c, body: b, r } = this, w = c.walker, up = D.copy(c.near).normalize(), [e, f] = tangents(up), at = c.near.clone();
    if (w && r.chance(0.2)) at.addScaledVector(w.vel, NOTICE * 0.8).addScaledVector(e, r.range(-2, 2)).addScaledVector(f, r.range(-2, 2)); else { const a = r.range(0, TAU), d = 7 + 58 * Math.sqrt(r.next()); at.addScaledVector(e, Math.cos(a) * d).addScaledVector(f, Math.sin(a) * d); }
    const u = at.clone().normalize(); at.copy(u).multiplyScalar(b.def.radius + b.heightAt(u)); const top = w ? w.on.floor(P.copy(at).addScaledVector(u, 60)) : -Infinity; if (Number.isFinite(top)) at.setLength(b.def.radius + Math.max(top, b.heightAt(u)));
    const v = r.next(); this.stones.push({ at, up: u, e, f, lean: u.clone().addScaledVector(e, r.range(-0.5, 0.5)).addScaledVector(f, r.range(-0.5, 0.5)).normalize(), t: NOTICE, size: r.range(0.7, 1.35), kind: v < 0.24 ? 'iron' : v < 0.31 ? 'titanium' : v < 0.36 ? 'cobalt' : v < 0.385 ? 'gold' : v < 0.4 ? 'voidglass' : null });
  }
  private land(q: Stone) {
    const c = this.c, d = q.at.distanceTo(c.near), p = this.puffs!, near = clamp(1 / (1 + d / 14), 0, 1); if (d > 400) return;
    // The dust has axes of its own, laid down nearby, so that small numbers stay small and down is down.
    this.settle(); const l = P.copy(q.at).sub(this.at).applyQuaternion(this.back); p.floor = l.y; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, v = 2 + 1.6 * q.size; p.burst(Puff.Dust, 1, l.x, l.y + 0.1, l.z, Math.cos(a) * v, v * 1.3, Math.sin(a) * v, 0.6, 1.3 * q.size, 1.4); } p.burst(Puff.Spark, 12, l.x, l.y, l.z, 0, 5, 0, 7);
    if (!c.room) { c.audio.crash(q.size * 0.7, near, true); if (d < 45) c.shake(0.5 * near); }
    // A roof is what a roof is for.
    const w = c.walker, roof = w && c.feet ? w.on.ceiling(c.feet) : Infinity, under = roof < 1e6; if (!under && c.feet) { const n = struck(d); if (n > 0) { c.hurt(n); D.copy(c.near).sub(q.at).addScaledVector(q.up, 0.6).normalize(); c.shove(D.clone().multiplyScalar(2.5 + n * 0.09), n > 20 ? 0.6 : 0.1); if (n > 20) c.say('A stone hit the ground beside you', 'Move out of a ring as soon as you see one.', true); } }
    const hit: Target[] = []; c.quarry.near(q.at, WIDE * 0.7, hit); for (const t of hit) if (!t.dead) t.blow({ damage: struck(t.mid.distanceTo(q.at)) * 1.6, dir: V().copy(t.mid).sub(q.at).normalize(), at: t.mid.clone(), punch: 4, how: 'blast', arm: SMALL_ARM.shove });
    const ground = q.at.length() - this.body.def.radius - this.body.heightAt(q.up) < 0.3; if (!ground) return;
    this.dents.push({ at: q.at, t: 0, kind: q.kind, size: q.size, id: this.ids++ }); if (this.dents.length > DENTS) this.dents.splice(Math.max(0, this.dents.findIndex((x) => !x.kind)), 1); this.dirty = true;
  }
  /** Everything drawn hangs from one point near the player. */ private back = new THREE.Quaternion(); private laid = false;
  private settle() { if (this.laid && this.at.distanceToSquared(this.c.near) < 2.5e5) return; this.laid = true; this.at.copy(this.c.near); Q.setFromUnitVectors(UP, D.copy(this.at).normalize()); this.puffs!.lay(this.at, Q); this.back.copy(Q).invert(); this.glints!.mesh.position.copy(this.at); }
  private lay() {
    this.dirty = false; const h = this.holes!, s = this.bits!; let n = 0, m = 0; const b = this.body, R = b.def.radius;
    for (const d of this.dents) { const u = D.copy(d.at).normalize(), [e, f] = tangents(u), h0 = b.heightAt(u), hx = b.heightAt(P.copy(u).addScaledVector(e, 1 / R).normalize()) - h0, hz = b.heightAt(P.copy(u).addScaledVector(f, 1 / R).normalize()) - h0; P.copy(u).addScaledVector(e, -hx).addScaledVector(f, -hz).normalize(); Q.setFromUnitVectors(UP, P); h.setMatrixAt(n++, M.compose(d.at, Q, S.setScalar(d.size * 0.9))); if (d.kind) s.setMatrixAt(m++, M.compose(V().copy(d.at).addScaledVector(P, 0.16), Q, S.setScalar(0.8 + d.size * 0.4))); }
    h.count = n; s.count = m; h.instanceMatrix.needsUpdate = s.instanceMatrix.needsUpdate = true;
  }
  private shine() {
    const G = this.glints!, t = this.time.value; this.settle(); G.reset(); const add = (p: V3, s: number, r: number, g: number, b: number) => { if (G.n < G.cap) G.add(p.x - this.at.x, p.y - this.at.y, p.z - this.at.z, s, r, g, b, 0); }; if (this.c.room) { G.flush(); return; }
    for (const q of this.stones) {
      const k = 1 - q.t / NOTICE, { e, f } = q, rad = WIDE * 0.62 * (1.25 - 0.62 * k), hot = 0.6 + 2 * k * k; if (G.n + 16 < G.cap) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + t * 0.4; add(P.copy(q.at).addScaledVector(q.up, 0.14).addScaledVector(e, Math.cos(a) * rad).addScaledVector(f, Math.sin(a) * rad), 0.55, 2.2 * hot, 0.75 * hot * (1 - k * 0.6), 0.16); }
      if (q.t < 0.55) for (let i = 0; i < 5; i++) add(P.copy(q.at).addScaledVector(q.lean, q.t * 420 + i * 5), 1.6 - i * 0.24, 3, 2.7, 2.2);
    }
    for (const d of this.dents) { if (d.t < 0.25) add(P.copy(d.at).addScaledVector(d.at, 0.4 / d.at.length()), 14 * (1 - d.t * 4) + 1, 5, 3.4, 1.6); if (!d.kind) continue; const c = ITEM[d.kind]!.tint, w = Math.max(0, 1 - d.t / WARM), p = 0.75 + 0.25 * Math.sin(t * 2.6 + d.id); add(P.copy(d.at).addScaledVector(d.at, 0.3 / d.at.length()), 0.55 + 0.35 * w, (1.6 * w + c[0] * 1.2) * p, (0.5 * w + c[1] * 1.2) * p, (0.1 * w + c[2] * 1.2) * p); }
    G.flush();
  }
  acts(feet: V3): Act[] {
    if (!this.dents.length) return []; const c = this.c, out: Act[] = [];
    for (const d of this.dents) if (d.kind && d.at.distanceTo(feet) < 3) out.push({ key: `fall${d.id}`, pos: d.at.clone().addScaledVector(D.copy(d.at).normalize(), 0.3), reach: 2.1, label: `Pick up the ${ITEM[d.kind]!.name.toLowerCase()}`, do: () => { const n = d.kind === 'iron' ? 3 : 1, id = d.kind!; d.kind = null; this.dirty = true; c.pack.add(id, n); c.touch.gather(id, d.at); c.audio.pick(ITEM[id]!.worth); c.say(`${ITEM[id]!.name} ×${n}`, d.t < WARM ? 'Still warm.' : ITEM[id]!.note); } });
    return out;
  }
  sights(): Sight[] { return this.dents.filter((d) => d.kind && d.at.distanceTo(this.c.near) < 70).slice(-3).map((d) => ({ key: `fall${d.id}`, pos: d.at.clone().addScaledVector(D.copy(d.at).normalize(), 1.1), label: `Fallen ${ITEM[d.kind!]!.name.toLowerCase()}`, sub: `${Math.round(d.at.distanceTo(this.c.near))} m`, css: '#ffd9a0' })); }
  dispose() { if (this.fx) this.c.world.fx.remove(this.fx); for (const m of [this.holes, this.bits]) if (m) { m.removeFromParent(); m.dispose(); } for (const b of this.bin) b.dispose(); this.bin = []; this.glints = null; this.stones = []; this.dents = []; }
}
