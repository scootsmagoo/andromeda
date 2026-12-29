import * as THREE from 'three';
import { TAU, smoothstep } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { DomeKit } from '../../render/domedeck';
import { domeLook, drawOutside } from '../../render/domekit';
import { Hulk, hulkMat, shadeHulk } from '../../render/hulkkit';
import type { PlanetBody } from '../../render/planet';
import { COLD, raise, stoneSkin, strike, type StoneSkin } from '../../render/ruinstone';
import { VaultKit } from '../../render/ruinvault';
import { livery, type Glints } from '../../render/stationkit';
import { LEVEL, turned, type P3 } from '../../universe/bulk';
import { DOWN, planDome, type DomePlan } from '../../universe/domeplan';
import { OrderLock } from '../../universe/ruinpuzzle';
import { S, type Piece } from '../../universe/ruinplan';
import { VaultPlan } from '../../universe/ruinvault';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Sight } from '../field';
import { DomeRoom } from './dome-room';
import { V } from './open';
import { noteOf } from './ruin';
import { Vault } from './ruinvault';
import { SeaPlace } from './sea';

interface Task { at: P3; mesh: THREE.Object3D; i: number; done: boolean }
const JOB = { floats: ['Thump the lamp', 'A dark lamp', 'It thinks about it, and comes on'], cores: ['Pull the core', 'A core drill', 'Four metres of mud, in order of age'], nets: ['Cut the net away', 'A net', 'It goes off on its own, looking for somebody else'] } as const;
/** The door of the old sort, and the stones before it. */
const FRONT = 11.6, WAY = 2.1;

/** Somewhere on the sea bed with a roof on. */
export class DomePlace extends SeaPlace {
  readonly plan: DomePlan; readonly kit: DomeKit | null = null; /** Where the deck's zero is, over the bed. */ readonly lift: number; private tasks: Task[] = []; private shell: THREE.Material | null = null;
  readonly lock: OrderLock | null = null; private skin: StoneSkin | null = null; private stone: THREE.Object3D | null = null; private gate: THREE.Object3D | null = null; private vault: VaultKit | null = null; private open = 0; private wrong = 9; private near2 = false;
  constructor(site: Site, body: PlanetBody, c: Ctx) {
    super(site, body, c, livery(null));
    const P = this.plan = planDome({ seed: site.seed, tier: site.tier }), r = new Rng(hash32(site.seed, 0xd3)); let hi = -1e9; const old = P.mood === 'old', R = old ? 13 : 23;
    for (let i = 0; i < 20; i++) for (const q of [0, 0.35, 0.7, 1]) hi = Math.max(hi, this.ground(Math.cos((i / 20) * TAU) * q * R, Math.sin((i / 20) * TAU) * q * R));
    this.lift = old ? hi + 0.3 : hi + 1.9 - DOWN + 0.8; this.clear([{ x: 0, z: 0, r: old ? 20 : 24 }]);
    this.hail = P.mood === 'kept' ? 'Somebody has left the lights on' : old ? 'Nobody has left anything on, for a long time' : 'Dark, and rather fuller than it was meant to be';
    if (old) { this.lock = new OrderLock(site.seed, site.tier); if (this.has('open')) { this.lock.finish(); this.open = 1; } this.antique(); } else this.modern(r);
    this.later(() => this.lawn(r, old ? 15 : 20)); this.plant(site.seed);
  }
  /** Weed, and a few lumps of something, round about. */
  private lawn(r: Rng, from: number) { const L = this.water; for (let i = 0; i < 260; i++) { const a = r.range(0, TAU), d = from + 26 * Math.sqrt(r.next()), x = Math.cos(a) * d, z = Math.sin(a) * d, y = this.ground(x, z); if (this.B.dist(x, y + 0.5, z) < 0.6 || this.tasks.some((t) => Math.hypot(t.at.x - x, t.at.z - z) < 2)) continue; const g = i % 3 !== 0; this.sown.push({ kind: g ? 'grass' : r.pick(L.most), at: { x, y, z }, n: { x: 0, y: 1, z: 0 }, s: r.range(0.6, 1.4), c: g ? [0.16, 0.3, 0.06] : r.pick(L.live), yaw: a * 7 }); } }

  // ---- The sort with a pool in the floor

  private modern(r: Rng) {
    const P = this.plan, y = this.lift, B = this.B, look = domeLook(this.site.seed), self = this, L = this.water, own = this.soil(), kept = P.mood === 'kept';
    P.rooms.forEach((q, i) => {
      const R = q.r + 0.36, side = i === 1 ? 2.75 : q.h + 0.1, cap = i === 1 ? 3.95 : 1.25, y0 = y + q.y - 0.82, y1 = y + q.y + side, pool = P.pool.r, hole = i === 0;
      const d = (X: number, Y: number, Z: number) => { const h = Math.hypot(X - q.x, Z - q.z); if (Y > y1) { const k = Math.hypot(h / R, (Y - y1) / cap); return (k - 1) * Math.min(R, cap) * 0.9; } let e = Math.max(h - R, y0 - Y); if (e > 0 && h > R && Y < y0) e = Math.hypot(h - R, y0 - Y); if (hole && h < pool + 1.2 && Y < y + q.y - 0.3) e = Math.max(e, pool - h > 0 ? Math.min(pool - h, y + q.y - 0.3 - Y) : pool - h); return e; };
      B.add({ d, x0: q.x - R, x1: q.x + R, y0, y1: y1 + cap, z0: q.z - R, z1: q.z + R });
      const n = i === 1 ? 6 : 4; for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * TAU + q.a, s = R - 0.74, x = q.x + Math.cos(a) * s, z = q.z + Math.sin(a) * s, X = q.x + Math.cos(a) * s * 1.25, Z = q.z + Math.sin(a) * s * 1.25; B.bone({ x, y: y0 + 0.2, z }, { x: X, y: this.ground(X, Z) - 0.4, z: Z }, 0.22, 0.26); }
    });
    for (const l of P.links) { const A = P.rooms[l.a]!, C = P.rooms[l.b]!; B.bone({ x: l.x0, y: y + A.y + 1.2, z: l.z0 }, { x: l.x1, y: y + C.y + 1.2, z: l.z1 }, 1.72); }
    const mat = this.shell = hulkMat(this.body.lit, this.c.world.tex.detail, this.rocks.uTime, { line: -99, under: [0, 0, 0], grown: kept ? 0.55 : 1, turf: L.turf, crust: L.crust, silt: [own[0] * 0.75, own[1] * 0.75, own[2] * 0.75] }); this.bin.push(mat);
    this.slow.add((function* (): Generator<void, void> {
      const h = drawOutside(P, look, (x, z) => self.ground(x, z) - y, { hall: true, lit: kept || self.has('dry') }), same = (q: readonly [number, number, number]) => q; yield; const s = yield* shadeHulk(h, (a, b, c, d, e, f, m) => (b < self.ground(a, c) ? 0 : B.ray(a, b, c, d, e, f, m)), (q) => [q[0], q[1] + y, q[2]], same); if (self.gone) return; self.mesh(h.build(s), undefined, mat).position.y = y;
    })(), () => 0);
    const kit = new DomeKit(P, look, this.site.seed, this.ground(0, 0) - y); (this as { kit: DomeKit | null }).kit = kit; this.bin.push(kit); this.slow.add(kit.build(), () => 10);
    if (kept) this.later(() => this.jobs(r));
    const c = look.warm, q = P.pool; if (kept) { this.lamps.push({ x: q.x, y: y - 1.4, z: q.z, c, p: 14, r: 9, far: true }, { x: 0, y: y + 3, z: 0, c, p: 16, r: 16, far: true }); P.rooms.slice(2).forEach((k) => { const d = Math.hypot(k.x, k.z), o = d + k.r + 1.4; this.lamps.push({ x: (k.x / d) * o, y: y + k.y + 1.6, z: (k.z / d) * o, c, p: 6, r: 6, far: true }); }); } else this.lamps.push({ x: q.x, y: y - 1.4, z: q.z, c: [0.3, 0.9, 0.8], p: 5, r: 7, far: true });
    this.later(() => this.lights());
  }
  private jobs(r: Rng) {
    const job = this.plan.job, base = r.range(0, TAU);
    for (let i = 0; i < 3; i++) {
      let x = 0, z = 0; for (let k = 0; k < 12; k++) { const a = base + i * 2.1 + r.range(-0.4, 0.4), d = r.range(28, 38); x = Math.cos(a) * d; z = Math.sin(a) * d; if (this.ground(x, z) < this.top - 6) break; }
      const y = this.ground(x, z), h = new Hulk(), done = this.has(`job${i}`);
      if (job === 'floats') { h.mat('paint', [0.3, 0.31, 0.32]).lathe([[0.5, 0], [0.42, 0.25], [0.12, 0.3], [0.1, 1.9], [0.24, 1.95]], 14); h.mat('lamp', [0.02, 0.05, 0.05]).at(0, 2.18, 0, () => h.ball(0, 0, 0, 0.25, 14)); h.mat('brass', [0.45, 0.3, 0.1]); for (let k = 0; k < 4; k++) h.rod([Math.cos(k * 1.57) * 0.27, 1.9, Math.sin(k * 1.57) * 0.27], [Math.cos(k * 1.57) * 0.2, 2.5, Math.sin(k * 1.57) * 0.2], 0.018); }
      else if (job === 'cores') { h.mat('paint', [0.5, 0.36, 0.04]); for (let k = 0; k < 3; k++) h.rod([Math.cos(k * 2.09) * 0.95, -0.2, Math.sin(k * 2.09) * 0.95], [0, 2.1, 0], 0.05); h.mat('clean', [0.4, 0.41, 0.43]).rod([0, -0.3, 0], [0, 2.5, 0], 0.11); h.mat('paint', [0.3, 0.31, 0.32]).box(0, 1.9, 0, 0.42, 0.4, 0.42); }
      else { h.mat('cloth', [0.12, 0.2, 0.16]); const f = (u: number, v: number): readonly [number, number, number] => { const a = (u / 14) * TAU, q = 0.25 + (v / 8) * 1.5; return [Math.cos(a) * q, 1.7 * Math.cos((v / 8) * 1.45) + 0.2 * Math.sin(a * 3 + v), Math.sin(a) * q]; }; for (let u = 0; u < 14; u++) for (let v = 0; v < 8; v++) { h.bar(f(u, v), f(u + 1, v + 1), 0.022); h.bar(f(u + 1, v), f(u, v + 1), 0.022); } h.mat('clean', [0.6, 0.24, 0.04]); for (let u = 0; u < 14; u += 2) h.ball(...f(u, 1), 0.1, 8); h.mat('rust', [0.3, 0.14, 0.06]).rod([0, -0.2, 0], [0.15, 1.5, 0.1], 0.14); }
      const m = this.mesh(h.build(), undefined, this.shell!); m.position.set(x, y, z); if (done && job !== 'floats') m.visible = false; this.tasks.push({ at: { x, y, z }, mesh: m, i, done }); if (job !== 'nets') this.B.bone({ x, y: y + 0.2, z }, { x, y: y + 2, z }, 0.22, 0.2, `task${i}`); if (done && job !== 'floats') this.B.open(`task${i}`);
    }
  }
  private enter() {
    const c = this.c, w = this.body.view.under.uScat.value, col = new THREE.Color(w.x, w.y, w.z), self = this, deep = Math.exp(-(-this.site.h) / 90);
    c.audio.splash(0.8); c.enter(new DomeRoom(c, this.site, this.kit!, this.water, col, { job: this.plan.job, get left() { return self.tasks.filter((t) => !t.done).length; }, day: () => { const up = V().copy(self.site.dir).applyQuaternion(self.body.quat).dot(self.body.sunDir); return smoothstep(-0.1, 0.35, up) * (0.35 + 0.65 * deep) + 0.05; } }), this.site);
  }

  // ---- The other sort

  /** A dome the surveyors cut. There is a door in it, and stones to press in the order that is over the door. */
  private antique() {
    const y = this.lift, L = this.lock!, self = this, k = this.skin = stoneSkin(this.c.world, this.body.lit, this.body.def.type, new THREE.Color(...this.soil())); k.gain.value = 1.6; const P: Piece[] = [], b = { x: 0, z: 0, r: 0 }, lo = Math.min(...Array.from({ length: 16 }, (_, i) => this.ground(Math.cos(i * 0.393) * 17, Math.sin(i * 0.393) * 17))) - 1;
    P.push({ ...b, t: 'drum', y: lo, k: S.slab, r0: 17.4, r1: 17, h: y - lo, n: 28, wear: 0.4, broken: false }, { ...b, t: 'drum', y, k: S.dark, r0: 9.2, r1: 9, h: 1.3, n: 28, wear: 0.2, broken: false });
    // Courses, each a little further in.
    const n = 9; for (let i = 0; i < n; i++) { const a0 = (i / n) * 1.45, a1 = ((i + 1) / n) * 1.45; P.push({ ...b, t: 'drum', y: y + 1.3 + 7.4 * Math.sin(a0), k: i % 3 === 2 ? S.dark : S.pale, r0: 8.7 * Math.cos(a0), r1: 8.7 * Math.cos(a1) + 0.12, h: 7.4 * (Math.sin(a1) - Math.sin(a0)), n: 24, wear: 0.25, broken: false }); }
    P.push({ ...b, t: 'drum', y: y + 8.6, k: S.brass, r0: 0.9, r1: 0.5, h: 0.9, n: 12, wear: 0, broken: false });
    for (const s of [-1, 1]) P.push({ ...b, t: 'block', x: s * 2.35, y, z: FRONT - 1.7, k: S.slab, sx: 1.2, sy: 4.4, sz: 4.4, wear: 0.2 }); P.push({ ...b, t: 'block', y: y + 4.3, z: FRONT - 1.7, k: S.dark, sx: 6.4, sy: 1.5, sz: 4.7, wear: 0.25 }, { ...b, t: 'block', y, z: FRONT - 3, k: S.void, sx: 3.5, sy: 4.3, sz: 0.4, wear: 0 });
    L.order.forEach((o, i) => { const x = (i - (L.order.length - 1) / 2) * 1.12; P.push({ ...b, t: 'mark', x, y: y + 5.05, z: FRONT + 0.67, k: S.light, w: 0.95, h: 0.95, art: `e${L.sign[o]!}`, ch: 1 }, { ...b, t: 'mark', x, y: y + 4.45, z: FRONT + 0.67, k: S.light, w: 0.32, h: 0.32, art: `n${i + 1}` as never, ch: 1 }); });
    L.spots.forEach((s, i) => { const z = s.z + 5.2; P.push({ ...b, t: 'block', x: s.x, y: y - 0.1, z, r: s.r, k: S.slab, sx: 1.25, sy: 2.4, sz: 0.5, wear: 0.35 }); for (const e of [1, -1]) P.push({ ...b, t: 'mark', x: s.x + Math.sin(s.r) * 0.27 * e, y: y + 1.35, z: z + Math.cos(s.r) * 0.27 * e, r: s.r + (e > 0 ? 0 : Math.PI), k: S.light, w: 0.92, h: 0.92, art: `e${L.sign[i]!}`, ch: 4 + i }); this.B.box({ x: s.x, y: y + 1.1, z, t: turned(s.r) }, 0.62, 1.2, 0.25); });
    const B = this.B; B.add({ d: (x, Y, z) => Math.max(Math.hypot(x, z) - 17.2, Y - y) * 0.98, x0: -17.2, x1: 17.2, y0: lo, y1: y, z0: -17.2, z1: 17.2 }); B.add({ d: (x, Y, z) => { const h = Math.hypot(x, z); return Y < y + 1.3 ? h - 9.2 : (Math.hypot(h / 8.8, (Y - y - 1.3) / 7.7) - 1) * 7.2; }, x0: -9.2, x1: 9.2, y0: y - 1, y1: y + 9.2, z0: -9.2, z1: 9.2 });
    for (const s of [-1, 1]) B.box({ x: s * 2.35, y: y + 2.2, z: FRONT - 1.7, t: LEVEL }, 0.6, 2.2, 2.2); B.box({ x: 0, y: y + 5.05, z: FRONT - 1.7, t: LEVEL }, 3.2, 0.75, 2.35); B.box({ x: 0, y: y + 2.1, z: FRONT - 0.4, t: LEVEL }, 1.8, 2.2, 0.35, 'gate'); if (this.open) B.open('gate');
    this.slow.add((function* (): Generator<void, void> {
      const g = yield* raise(k, self.site.seed, P, null, {}); if (self.gone) { strike(g); return; } self.stone = g; self.group.add(g); const d = yield* raise(k, self.site.seed + 1, [{ ...b, t: 'block', y: 0, k: S.slab, sx: 3.6, sy: 4.3, sz: 0.6, wear: 0.1 }, { ...b, t: 'mark', y: 2.1, z: 0.32, k: S.light, w: 2.9, h: 2.9, art: 'chart', ch: 2 }], null, {}); if (self.gone) { strike(d); return; } self.gate = d; d.position.set(0, y, FRONT - 0.4); self.group.add(d);
      const v = self.vault = new VaultKit(self.c.world, self.body.def.type, new THREE.Color(...self.soil()), new VaultPlan(self.site.seed, self.site.tier)); yield* v.build(); if (self.gone) v.dispose();
    })(), () => 1);
    this.lamps.push({ x: 0, y: y + 3, z: FRONT + 3, c: [...COLD], p: 9, r: 12, far: true }, { x: 0, y: y + 10, z: 0, c: [...COLD], p: 7, r: 12, far: true }); for (const s of [-1, 1]) this.lamps.push({ x: s * 8, y: y + 2.6, z: 9.4, c: [...COLD], p: 5, r: 8, far: true }); this.later(() => this.lights());
  }
  private press(i: number) {
    const a = this.lock!.use(i), c = this.c; if (a.how === 'nothing') { c.audio.deny(); return; } if (a.how === 'wrong') { this.wrong = 0; c.audio.deny(); c.audio.chime(44, 0.8, 0.5); return; } c.audio.chime(noteOf(a.pitch ?? 0.5), 1); const s = this.lock!.spots[i]!; this.bubble({ x: s.x, y: this.lift + 2.2, z: s.z + 5.2 }, 10, 0.4, 0.02);
    if (a.how === 'done') this.opens();
  }
  private opens() { const c = this.c; this.done('open'); this.open = 0.001; c.audio.grind(0.9, 3.4); c.shake(0.4); c.announce(this.site.name, 'The door is open. It is dry in there, which nobody can explain', 4); }

  // ---- Every frame

  tick(dt: number) {
    if (this.far > 140) return; const t = this.t, c = this.c;
    if (this.skin && this.lock) {
      const G = this.skin.glow, L = this.lock; this.wrong += dt; const no = this.wrong < 0.9 ? Math.max(0, Math.sin(this.wrong * 21)) * 1.5 : 0, beat = 0.8 + 0.2 * Math.sin(t * 0.9); G[0] = 0.5 * beat; G[1] = 0.95 * beat; G[2] = 0.5 * beat + (L.done ? 0.7 : 0); L.spots.forEach((_, i) => { const n = L.order.indexOf(i), on = no || (L.done || (n >= 0 && n < L.at) ? 1.6 : 0.3); G[4 + i]! += (on - G[4 + i]!) * Math.min(1, dt * 8); });
      if (this.open > 0 && this.open < 1) { this.open = Math.min(1, this.open + dt / 3.4); if (Math.random() < dt * 30) this.bubble({ x: (Math.random() - 0.5) * 3, y: this.lift + 0.3, z: FRONT }, 5, 0.4, 0.03); if (this.open === 1) { this.B.open('gate'); c.audio.thump(1, 9); } } if (this.gate) { this.gate.position.y = this.lift - 4.5 * this.open; this.gate.visible = this.open < 1; }
    } else if (this.wet && this.plan.mood === 'kept' && !this.near2 && this.far < 34) { this.near2 = true; if (!this.has('been')) c.say('There is a pool under the tall end', 'Come up inside'); }
  }
  protected override twinkle(g: Glints, k: number) {
    const y = this.lift, P = this.plan; if (P.mood === 'old') { g.add(0, y + 9.8, 0, 1.1, 0.5 * k, 1.5 * k, 1.8 * k); return; }
    if (P.mood === 'kept') { g.add(P.pool.x, y - 1.6, P.pool.z, 1.6, 1.4 * k, 1.1 * k, 0.7 * k); g.add(0, y + DOWN + 7.2, 0, 0.7, 1.8 * k * (Math.sin(this.t * 2) > 0 ? 1 : 0.1), 0.2 * k, 0.1 * k); }
    if (P.job === 'floats') for (const q of this.tasks) if (q.done) g.add(q.at.x, q.at.y + 2.2, q.at.z, 1.1, 0.6 * k, 1.8 * k, 1.5 * k);
  }
  private toil(t: Task) { const c = this.c, J = JOB[this.plan.job]; t.done = true; this.done(`job${t.i}`); if (this.plan.job !== 'floats') { t.mesh.visible = false; this.B.open(`task${t.i}`); } c.audio.rap('metal', 1, 0.8); this.bubble({ ...t.at, y: t.at.y + 1.6 }, 18, 0.5, 0.025); const n = this.tasks.filter((q) => !q.done).length; c.say(n ? `${3 - n} of three` : 'That is all three', n ? J[2] : 'They will want to know'); }
  acts(): Act[] {
    if (this.far > 60 || !this.wet) return []; const out: Act[] = [], P = this.plan, y = this.lift;
    if (this.lock) {
      if (!this.lock.done) { this.lock.spots.forEach((s, i) => out.push(this.act(`s${i}`, s.x, y + 0.5, s.z + 5.2, 2.2, 'Touch the stone', () => this.press(i)))); if (this.c.pack.count('keystone')) out.push(this.act('key', 0, y + 0.8, FRONT + 0.4, 2, 'Fit a keystone', () => { if (!this.c.pack.take('keystone')) return; this.lock!.finish(); this.opens(); }, { hold: 1.2 })); }
      else if (this.open >= 1) out.push(this.act('in', 0, y + 0.4, FRONT - 1.6, WAY + 0.6, 'Go in', () => { this.c.audio.drone(33, 0.9, 10); this.c.enter(new Vault(this.vault!, this.site, this.c, () => { /* Nobody left out here to mind. */ }), this.site); }, { off: this.vault?.ready ? null : 'It is still draining' })); return out;
    }
    const q = P.pool; out.push(this.act('pool', q.x, y - 1.9, q.z, 2.9, 'Come up inside', () => { this.done('been'); this.enter(); }, { off: this.kit?.inside ? null : 'Somebody is still wiping the glass' }));
    if (this.has('took')) for (const t of this.tasks) if (!t.done) out.push(this.act(`job${t.i}`, t.at.x, t.at.y + 0.6, t.at.z, 2.6, JOB[P.job][0], () => this.toil(t), { hold: 1.2 }));
    return out;
  }
  sights(): Sight[] { const out: Sight[] = [], y = this.lift, P = this.plan; if (!this.wet || this.far > 70) return out; const at = (key: string, x: number, Y: number, z: number, label: string, edge = false): Sight => ({ key: `${this.site.id}/${key}`, pos: this.seat.global(x, Y, z, V()), label, edge }); if (this.lock) { if (this.open < 1) out.push(at('door', 0, y + 6.6, FRONT, 'A door')); } else { out.push(at('pool', P.pool.x, y - 1.2, P.pool.z, 'A way up inside')); if (this.has('took')) for (const t of this.tasks) if (!t.done) out.push(at(`j${t.i}`, t.at.x, t.at.y + 3, t.at.z, JOB[P.job][1], true)); } return out; }
  scan() { return this.far > 120 ? null : this.plan.mood === 'kept' ? `${this.plan.people} people, one kettle, dry` : this.lock ? 'Hollow, and dry inside' : this.has('dry') ? 'Dry where it matters' : 'Hollow. Most of it is full of sea'; }
  override dispose() { super.dispose(); if (this.stone) strike(this.stone); if (this.gate) strike(this.gate); this.skin?.dispose(); this.vault?.dispose(); }
}
