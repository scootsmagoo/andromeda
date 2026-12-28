import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { livery, K, Kit, type Glints } from '../../render/stationkit';
import { SHAPES, Serpent, serpentGeo } from '../../render/serpent';
import type { PlanetBody } from '../../render/planet';
import { patchLit } from '../../render/lit';
import { shellGeo } from '../../render/seakit';
import { Sprig } from '../../render/sprig';
import { itemGeo, thingMat } from '../../render/things';
import { planReef, type Clam, type ReefPlan } from '../../universe/reefplan';
import type { Site } from '../../universe/sites';
import { FRAME } from '../../universe/smallarms';
import { Crate, type Box } from '../box';
import type { Act, Ctx, Sight } from '../field';
import type { Quarry } from '../munitions';
import { V, type V3 } from './open';
import { SeaPlace, preyOf } from './sea';

interface Shell { c: Clam; open: number; want: number; shut: number; nerve: number; top: THREE.Object3D; pearl: THREE.Mesh | null; had: boolean }
type Mood = 'lurk' | 'tell' | 'lunge' | 'back' | 'gone';
const SAY = { city: 'Arches, all the way down', canyon: 'A street with nobody driving on it', ring: 'Somebody small built a wall round nothing' } as const;

/** A coral city, and the people who live there, none of whom are people. */
export class ReefPlace extends SeaPlace {
  readonly plan: ReefPlan; protected override hail: string;
  private shells: Shell[] = []; private box: Box; private eggs: { at: V3; mesh: THREE.Object3D; i: number }[] = [];
  private eel: Serpent | null = null; private mood: Mood = 'lurk'; private clock = 0; private hp: number; private aim = V(); private nose = V(); private bitten = false; private seen = false;
  private fish: THREE.InstancedMesh | null = null; private rest = 0; private cleaned = -999; private cross = 0; private hoard: THREE.Object3D[] = [];
  protected override hits: Quarry | null = null;

  constructor(site: Site, body: PlanetBody, c: Ctx) {
    super(site, body, c, livery(null));
    const P = this.plan = planReef({ seed: site.seed, tier: site.tier, depth: -site.h }, this.ground), r = new Rng(hash32(site.seed, 0xf1)), L = this.water;
    this.hail = SAY[P.shape]; this.hp = 90 + 90 * site.tier;
    for (const l of P.solids.lumps) this.B.add(l);
    this.clear([{ x: 0, z: 0, r: 58 }]);
    const rich = c.world.quality === 'low' ? 0.6 : 1;
    for (const h of P.heads) this.rock(h.rock, r, Math.round((h.kind === 'table' ? 60 : 80 + h.r * 15) * rich), h.r > 7 ? 0.46 : 0.38, this.ground(h.x, h.z) + 0.3);
    this.sown.push({ kind: 'brain', at: { x: P.cleaner.x, y: P.cleaner.y - 0.2, z: P.cleaner.z }, n: { x: 0, y: 1, z: 0 }, s: P.cleaner.r * 2.25, tall: 1.5, c: L.live[2 % L.live.length]!, yaw: 1 }); this.later(() => this.lawns(r, rich)); this.plant(site.seed);
    this.later(() => this.clams(L.live[r.int(0, L.live.length - 1)]!));
    this.box = new Crate(c.world, body.lit, this.group, { at: [P.box.x, P.box.y - 0.08, P.box.z], turn: P.box.r, tilt: [0.14, 0.1], seed: site.seed + 5, tier: site.tier, locked: site.tier > 1, open: this.has('box'), name: 'Sea chest', done: () => this.done('box') });
    this.later(() => this.iron(r)); this.later(() => this.spawn(L.live[1]!)); this.later(() => this.wrasse(L.live[4 % L.live.length]!)); this.later(() => this.lair());
  }

  // ---- Putting it up

  /** Sand gardens: grass, kelp where there is any, and lumps that have not joined anything yet. */
  private lawns(r: Rng, rich: number) {
    const P = this.plan, L = this.water, tall = Math.max(3, this.top - 2.5);
    for (const g of P.gardens) for (let i = 0; i < 26 * rich; i++) {
      const q = r.range(0, TAU), d = Math.sqrt(r.next()) * g.r, x = g.x + Math.cos(q) * d, z = g.z + Math.sin(q) * d, y = this.ground(x, z); if (this.B.dist(x, y + 0.6, z) < 0.5) continue;
      const kind = L.kelp && i % 5 === 0 && tall > 5 ? 'kelp' : i % 9 === 4 ? r.pick(L.most) : 'grass', c: Rgb = kind === 'grass' ? [0.16, 0.3, 0.06] : kind === 'kelp' ? [0.36, 0.3, 0.05] : r.pick(L.live), s = kind === 'kelp' ? 1.3 : kind === 'grass' ? r.range(0.6, 1.3) : r.range(0.6, 1.3);
      this.sown.push({ kind, at: { x, y, z }, n: { x: 0, y: 1, z: 0 }, s, c, yaw: r.range(0, TAU), tall: kind === 'kelp' ? (Math.min(tall, 26) * r.range(0.6, 1)) / 6 / s : undefined });
    }
  }
  private clams(lip: Rgb) {
    const inside: Rgb = [0.78, 0.72, 0.68], top = shellGeo(true, lip, inside), low = shellGeo(false, lip, inside), pearl = new THREE.SphereGeometry(0.1, 20, 14); this.bin.push(top, low, pearl);
    const white = this.pearly([0.86, 0.8, 0.78]), black = this.pearly([0.07, 0.08, 0.12]);
    this.plan.clams.forEach((c, i) => {
      const g = new THREE.Group(), lid = new THREE.Group(), had = this.has(`pearl${i}`); g.position.set(c.x, c.y + 0.24 * c.size, c.z); g.rotation.set(-0.18, c.r, 0, 'YXZ'); g.scale.setScalar(c.size); this.group.add(g); g.add(lid);
      this.mesh(low, g, this.liveMat); this.mesh(top, lid, this.liveMat);
      let p: THREE.Mesh | null = null; if (!had) { p = new THREE.Mesh(pearl, c.black ? black : white); p.position.set(0, 0.03, 0.72); p.scale.setScalar(c.black ? 1.25 : 1); g.add(p); }
      this.shells.push({ c, open: had ? 0.15 : 1, want: had ? 0.15 : 1, shut: 0, nerve: 0, top: lid, pearl: p, had });
    });
  }
  private pearly(c: Rgb) { const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: 0.22, emissive: new THREE.Color(...c), emissiveIntensity: 0.12 }); this.bin.push(m); return patchLit(m, this.body.lit); }
  /** An anchor, and the chain it was meant to be on. */
  private iron(r: Rng) {
    const { anchor: q, box } = this.plan, k = new Kit(), rust: Rgb = [0.2, 0.075, 0.035], dark: Rgb = [0.1, 0.045, 0.028]; k.fine = 2;
    k.at(q.x, q.y + 0.5, q.z, () => {
      k.mat(rust, K.metal, 1).bar([0, -0.35, 0], [0, 3.1, 0], 0.3, 0.24); k.mat(dark, K.metal, 2).bar([-1, 2.7, 0], [1, 2.7, 0], 0.2);
      for (const s of [-1, 1]) { let p: [number, number, number] = [0, -0.3, 0]; for (let i = 1; i <= 6; i++) { const f = i / 6, n: [number, number, number] = [s * 1.45 * Math.sin(f * 1.35), -0.3 + 1.05 * (1 - Math.cos(f * 1.5)), 0]; k.mat(rust, K.metal, i).bar(p, n, 0.3 - 0.1 * f, 0.26 - 0.06 * f); p = n; } k.at(p[0], p[1], 0, () => k.box(0, -0.35, 0, 0.12, 0.95, 0.72, 0.05), 0, 0, s * -0.55); }
      k.at(0, 3.25, 0, () => k.lathe([[0.17, -0.05], [0.3, -0.05], [0.3, 0.05], [0.17, 0.05], [0.17, -0.05]], 14), 0, Math.PI / 2);
    }, q.r, 0.35, 1.02);
    // Links, laid along the bed to the box somebody tied to the end.
    let x = q.x, z = q.z; const n = 15; for (let i = 0; i < n; i++) { const f = (i + 1) / n, nx = q.x + (box.x - q.x) * f + Math.sin(i * 0.9) * 0.35 * Math.sin(f * 3.14), nz = q.z + (box.z - q.z) * f + Math.cos(i * 1.1) * 0.35 * Math.sin(f * 3.14), y = this.ground(nx, nz) + 0.05; k.mat(i % 2 ? rust : dark, K.metal, i).at(nx, y, nz, () => { k.at(0, 0, 0, () => k.lathe([[0.075, -0.03], [0.13, -0.03], [0.13, 0.03], [0.075, 0.03], [0.075, -0.03]], 8), 0, 0, i % 2 ? 1.3 : 0.2, 1); }, Math.atan2(nx - x, nz - z)); x = nx; z = nz; }
    void r; this.finish(k, 0);
    this.B.bone({ x: q.x, y: q.y + 0.4, z: q.z }, { x: q.x + Math.cos(q.r) * -2.2, y: q.y + 1.6, z: q.z + Math.sin(q.r) * 2.2 }, 0.3);
  }
  private spawn(c: Rgb) {
    this.plan.eggs.forEach((e, i) => {
      if (this.has(`eggs${i}`)) return;
      const k = new Sprig(), r = new Rng(hash32(this.site.seed, i, 0xe9)); for (let j = 0; j < 26; j++) { const a = j * 2.4, d = Math.sqrt(j / 26) * 0.5; k.blob(Math.cos(a) * d, 0.1 + 0.2 * (1 - d * 1.6) + r.range(0, 0.05), Math.sin(a) * d, r.range(0.075, 0.12), [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], { n: 8, glow: 0.55 }); k.blob(Math.cos(a) * d + 0.02, 0.12 + 0.2 * (1 - d * 1.6), Math.sin(a) * d, 0.045, [0.02, 0.02, 0.03], { n: 5 }); }
      const m = this.mesh(k.build(), undefined, this.liveMat); m.position.set(e.x, e.y, e.z); m.scale.setScalar(e.s); this.eggs.push({ at: V(e.x, e.y, e.z), mesh: m, i });
    });
  }
  /** Small blue-striped people with a trade. */
  private wrasse(c: Rgb) {
    const k = new Sprig(); k.stem([[0, 0, 0.13], [0, 0, 0.1], [0, 0, 0.04], [0, 0, -0.04], [0, 0, -0.1]], [0.004, 0.018, 0.028, 0.022, 0.008], (f) => (f > 0.3 && f < 0.7 ? [0.9, 0.92, 0.95] : [0.1, 0.3, 0.9]), { n: 7, glow: () => 0.3 }); k.sheet(2, 2, (i, j) => ({ p: [0.001 * i, (i - 1) * 0.035 * (0.3 + j * 0.5), -0.09 - j * 0.03], c: [0.1, 0.3, 0.9], glow: 0.3, sway: 0 }));
    const g = k.build(), n = 11; this.fish = new THREE.InstancedMesh(g, this.liveMat, n); this.fish.frustumCulled = false; for (let i = 0; i < n; i++) this.fish.setColorAt(i, new THREE.Color(0.5 + c[0] * 0.6, 0.5 + c[1] * 0.6, 0.5 + c[2] * 0.6)); this.group.add(this.fish); this.bin.push(g, this.fish);
  }
  private lair() {
    const { den: D } = this.plan, M = thingMat(this.c.world, this.body.lit).mat;
    if (!this.has('hoard')) ['pearl', 'gold', 'idol', 'bone'].forEach((id, i) => { const m = new THREE.Mesh(itemGeo(id === 'bone' ? 'egg' : id), M); m.position.set(D.hoard.x + Math.cos(i * 1.9) * 0.4, D.hoard.y + 0.34, D.hoard.z + Math.sin(i * 1.9) * 0.4); m.scale.setScalar(1.4); this.group.add(m); this.hoard.push(m); });
    if (this.has('eel')) { this.mood = 'gone'; return; }
    const self = this; this.slow.add((function* (): Generator<void, void> {
      const g = yield* serpentGeo(SHAPES.eel); if (self.gone) return;
      const e = self.eel = new Serpent(self.body.lit, self.c.world.tex.detail, g, SHAPES.eel, self.group), i = D.inside, o = D.out, at = (u: number, v: number, y: number) => V(i.x + o.x * u - o.z * v, i.y + y, i.z + o.z * u + o.x * v);
      self.nose.copy(at(1.2, 0, 0.1)); const pts = [self.nose.clone()]; for (let k = 0; k < 40; k++) { const f = k / 40, a = f * 7; pts.push(at(0.6 - 1.3 * Math.sin(a * 0.5) * (1 - f * 0.4) - f * 0.6, 1.5 * Math.sin(a) * (1 - f * 0.3), -0.5 - f * 0.5)); } e.along(pts); e.jaw = 0.25; e.glow = 0.5;
      self.hits = preyOf({ place: self, r: 0.9, dead: () => self.mood === 'gone', mid: () => self.nose, near: (p) => e.near(p).d, ray: (p, d, m) => { const h = e.ray(p, d, m); return h ? { t: h.t, head: h.i < 3 } : null; }, blow: (q, _at, head) => self.wound(q.damage * (head ? 1.6 : 1)) });
    })(), () => 5);
  }

  // ---- What it does about you

  tick(dt: number) {
    const { c } = this, near = this.far < 90;
    this.cross = Math.max(0, this.cross - dt / 90);
    this.box.update(dt, c);
    if (!near) return;
    this.mind(dt); this.hunt(dt); this.barber(dt);
  }
  private mind(dt: number) {
    const holding = this.c.input.held('KeyE') && this.c.free;
    for (const s of this.shells) {
      const d = this.wet ? this.gap({ x: s.c.x, y: s.c.y + 0.4, z: s.c.z }) : 99;
      if (!s.had) {
        if (s.shut > 0) { s.shut -= dt; if (s.shut <= 0) { s.want = 1; s.nerve = 0; } }
        else if (d < 4.2) {
          // It feels the water move long before it sees anybody.
          s.nerve += dt * (d < 2.4 ? 0.2 : 0.03) + Math.max(0, this.pace - 0.9) * dt * (4.4 - d) * 0.75;
          s.want = 1 - 0.35 * smoothstep(0.35, 1, s.nerve);
          if (s.nerve >= 1) { s.want = 0; s.shut = 7 + (s.c.x % 3) + 3; this.c.audio.rap('china', clamp(1 - d / 9, 0.1, 1), 0.8); this.bubble({ x: s.c.x, y: s.c.y + 0.5, z: s.c.z }, 14, 0.4, 0.02); if (d < 2 && holding) { this.c.hurt(7); this.c.shake(0.3); this.c.say('It has your hand', 'It gives it back, after thinking about it', true); this.throw(this.heart.sub(V(s.c.x, s.c.y, s.c.z)), 2.4); } }
        } else s.nerve = Math.max(0, s.nerve - dt * 0.3);
      }
      s.open += (s.want - s.open) * damp(s.want < s.open - 0.5 ? 16 : 1.6, dt); s.top.rotation.x = -0.03 - 0.95 * s.open * (1 + 0.02 * Math.sin(this.t * 0.9 + s.c.x));
      if (s.pearl) s.pearl.visible = s.open > 0.06;
    }
  }
  private pluck(s: Shell, i: number) {
    s.had = true; s.want = 0.15; s.shut = 0; s.pearl?.removeFromParent(); s.pearl = null; this.done(`pearl${i}`); const c = this.c, n = s.c.black ? 3 + this.site.tier : 1; c.pack.add('pearl', n); c.audio.pick(3); c.audio.bubbles(4, 0.8);
    c.say(s.c.black ? 'A black pearl' : 'A pearl', s.c.black ? `Any dealer will call it ${n} ordinary ones, and be lying` : 'Still warm, somehow'); this.bubble({ x: s.c.x, y: s.c.y + 0.5, z: s.c.z }, 8, 0.3, 0.015);
  }
  private rob(e: { mesh: THREE.Object3D; i: number }) { e.mesh.visible = false; this.eggs = this.eggs.filter((q) => q !== e); this.done(`eggs${e.i}`); this.cross = 1; this.c.loot(this.site, 'nest', 40 + e.i, 'Eggs'); if (this.mood !== 'gone') this.c.say('Something in the rocks has noticed', 'They were not its eggs. It is the principle', true); }

  /** The eel. It comes out as far as it likes and no further, and says so first. */
  private hunt(dt: number) {
    const e = this.eel; if (!e || this.mood === 'gone') { if (e?.mesh.visible && this.nose.distanceTo(V(this.plan.den.vent.x, this.plan.den.vent.y, this.plan.den.vent.z)) > 0.3) this.flee(dt, e); return; }
    const c = this.c, D = this.plan.den, m = this.heart, home = V(D.inside.x + D.out.x * 3.6, D.inside.y, D.inside.z + D.out.z * 3.6), mouth = V(D.mouth.x, D.mouth.y, D.mouth.z), reach = 6 + 2.5 * this.cross, dm = this.wet ? m.distanceTo(mouth) : 99, dh = this.wet ? m.distanceTo(this.nose) : 99, ahead = V(D.out.x, 0, D.out.z).dot(V().copy(m).sub(home)), inside = this.wet && m.distanceTo(V(D.inside.x, D.inside.y, D.inside.z)) < 4.6;
    this.clock += dt; e.effort = 0.25; e.glow = 0.5;
    const to = V();
    if (this.mood === 'lurk') {
      to.copy(home).addScaledVector(V(D.out.x, 0, D.out.z), 0.9 + 0.35 * Math.sin(this.t * 0.7)); to.y += 0.12 * Math.sin(this.t * 1.1); e.jaw = 0.22 + 0.14 * Math.sin(this.t * 1.9);
      const seen = this.wet && this.clock > 1.4 && this.B.clear(this.nose, m) && ((ahead > -0.5 && dm < reach) || (dh < 3.4 && (this.pace > 1.5 || dh < 1.7)) || (inside && ahead > 0));
      if (seen) { this.mood = 'tell'; this.clock = 0; c.audio.beast('hiss', clamp(1.2 - dh / 14, 0.2, 1), 1.6); if (!this.seen) { this.seen = true; c.say('Two eyes, and a great deal behind them', 'It would like you to leave', true); } }
    } else if (this.mood === 'tell') {
      // Out a little, mouth wide, head back. Anybody would understand.
      to.copy(home).lerp(mouth, ahead > 0 ? 1.05 : 0); to.y += 0.12; e.jaw = 1; e.glow = 2.6; to.addScaledVector(V().copy(m).sub(to).normalize(), -0.5 * smoothstep(0.5, 1, this.clock)); this.aim.copy(m);
      if (this.clock > 1.15) { this.mood = dm < reach + 1.5 || dh < 4 ? 'lunge' : 'lurk'; this.clock = 0; this.bitten = false; if (this.mood === 'lunge') { c.audio.whoosh(0.9); this.aim.addScaledVector(this.c.walker ? this.seat.dirLocal(this.c.walker.vel, V()) : V(), 0.12); const far = V().copy(this.aim).sub(mouth); if (far.length() > reach) this.aim.copy(mouth).addScaledVector(far.normalize(), reach); } }
    } else if (this.mood === 'lunge') {
      to.copy(this.aim); e.jaw = this.bitten ? 0 : 1; e.effort = 1; e.glow = 3;
      if (!this.bitten && this.nose.distanceTo(m) < 1) { this.bitten = true; c.hurt(10 + 6 * this.site.tier); c.shake(0.7); c.audio.snap(1, 1); this.throw(V().copy(m).sub(home), 5); this.bubble(m, 24, 0.5, 0.025); }
      if (this.clock > 0.55 || this.bitten) { this.mood = 'back'; this.clock = 0; }
    } else { to.copy(home); e.jaw = 0.4; e.effort = 0.6; if (this.clock > 2.3) { this.mood = 'lurk'; this.clock = 0; } }
    this.go(e, to, this.mood === 'lunge' ? 15 : this.mood === 'back' ? 3.4 : this.mood === 'tell' ? 4.5 : 1.5, dt);
    e.update(this.t, dt);
  }
  /** Moves the nose, and the rest of it as it can. Backwards it gathers itself up again. */
  private go(e: Serpent, to: V3, pace: number, dt: number) { const d = V().copy(to).sub(this.nose), l = d.length(); if (l > 0.01) this.nose.addScaledVector(d, Math.min(1, (pace * dt) / l)); e.haul(dt, this.nose); }
  private flee(dt: number, e: Serpent) { const v = this.plan.den.vent, d = V(v.x, v.y, v.z).sub(this.nose), l = d.length(); e.effort = 1; e.jaw = 0; this.nose.addScaledVector(d, Math.min(1, (5 * dt) / l)); e.follow(dt, this.nose); e.update(this.t, dt); if (l < 0.5) e.mesh.visible = false; }
  private wound(n: number) {
    const e = this.eel; if (!e || this.mood === 'gone') return; this.hp -= n; e.hurt = 1; this.bubble(this.nose, 6, 0.3, 0.015);
    if (this.hp > 0) { if (this.mood !== 'back') { this.mood = 'back'; this.clock = 0.6; } return; }
    this.mood = 'gone'; this.done('eel'); this.c.audio.beast('shriek', 0.8, 1.5); this.c.say('It has gone out the back', 'It took its dignity and left the furniture');
  }
  /** Hold still by the round rock, and somebody will see to you. */
  private barber(dt: number) {
    const { cleaner: q } = this.plan, F = this.fish; if (!F) return; const c = this.c, at = V(q.x, q.y + q.r * 1.7 + 0.6, q.z), d = this.wet ? this.heart.distanceTo(at) : 99, still = d < 3 && this.pace < 0.9 && this.t - this.cleaned > 80 && !this.cross;
    this.rest = still ? this.rest + dt : Math.max(0, this.rest - dt * 2);
    const K = c.armed.kit, on = clamp(this.rest / 1.4, 0, 1); if (on >= 1 && K.hull < FRAME.hull) { K.hull = Math.min(FRAME.hull, K.hull + dt * 7); if (Math.random() < dt * 3) c.audio.click(0.4); }
    if (this.rest > 7) { this.rest = 0; this.cleaned = this.t; c.say('Cleaned', 'They found a great deal to do. They were too polite to list it'); }
    const m4 = new THREE.Matrix4(), e = new THREE.Euler(), p = V(), one = V(1, 1, 1), h = this.heart;
    for (let i = 0; i < F.count; i++) { const t = this.t * (0.5 + (i % 4) * 0.13) + i * 2.1, R = q.r + 0.35 + 0.25 * Math.sin(t * 0.7 + i); p.set(q.x + Math.cos(t) * R, q.y + q.r * 0.9 + 0.7 * Math.sin(t * 1.3 + i), q.z + Math.sin(t) * R); let yaw = -t; if (on > 0) { const u = this.t * 1.6 + i * 1.7, v = V(h.x + Math.cos(u) * 0.55, h.y + ((i / F.count) * 1.6 - 0.8) + 0.12 * Math.sin(u * 3), h.z + Math.sin(u) * 0.55); p.lerp(v, on); yaw += (Math.PI / 2) * on; } F.setMatrixAt(i, m4.compose(p, new THREE.Quaternion().setFromEuler(e.set(0, yaw, 0.2 * Math.sin(this.t * 14 + i))), one)); }
    F.instanceMatrix.needsUpdate = true;
  }
  protected override twinkle(g: Glints, k: number) { if (this.eel && this.mood !== 'gone' && this.far < 40) { const n = this.nose; g.add(n.x, n.y + 0.1, n.z, 0.12, 0.6 * k, 0.55 * k, 0.15 * k); } }

  acts(): Act[] {
    if (this.far > 75) return []; const out: Act[] = this.box.acts((p, o) => this.seat.global(p.x, p.y, p.z, o)), D = this.plan.den;
    if (!this.wet) return out;
    this.shells.forEach((s, i) => { if (!s.had) out.push(this.act(`clam${i}`, s.c.x, s.c.y + 0.1, s.c.z, 2.2, 'Take the pearl', () => this.pluck(s, i), { hold: 0.9, off: s.open < 0.5 ? 'Shut. It will open again if you are nobody for a while' : null })); });
    for (const e of this.eggs) out.push(this.act(`eggs${e.i}`, e.at.x, e.at.y, e.at.z, 1.9, 'Take the eggs', () => this.rob(e), { hold: 0.7 }));
    if (!this.has('hoard')) out.push(this.act('hoard', D.hoard.x, D.hoard.y, D.hoard.z, 2.3, 'Take what it was sleeping on', () => { this.done('hoard'); for (const h of this.hoard) h.removeFromParent(); this.c.loot(this.site, 'hoard', 61, 'The eel’s things'); this.c.pack.add('pearl', 2); }, { hold: 0.8 }));
    return out;
  }
  sights(): Sight[] { const D = this.plan.den; return this.wet && this.far < 60 && !this.has('hoard') && this.gap(D.mouth) < 24 ? [{ key: `${this.site.id}/den`, pos: this.seat.global(D.mouth.x, D.mouth.y + 2.6, D.mouth.z, V()), label: 'A hole in the rock' }] : []; }
  scan() { if (this.far > 120) return null; const n = this.shells.filter((s) => !s.had).length; return n || this.mood !== 'gone' ? [n ? `${n} clams with something in them` : '', this.mood !== 'gone' ? 'something long in the big rock' : ''].filter(Boolean).join(', ') : 'Picked clean'; }
  override collide(p: V3, r: number) { super.collide(p, r); const l = this.seat.local(p, V()); if (Math.hypot(l.x - this.plan.box.x, l.z - this.plan.box.z) < 2) { const x = l.x, z = l.z; this.box.collide(l, r); if (l.x !== x || l.z !== z) this.seat.global(l.x, l.y, l.z, p); } }
  override dispose() { super.dispose(); this.box.dispose(); this.eel?.dispose(); }
}
