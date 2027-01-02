import * as THREE from 'three';
import { TAU, clamp, lerp, mixRgb, smoothstep, type Rgb } from '../../../core/math';
import { Noise } from '../../../core/noise';
import { Rng } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { lump, plant, through, tuft } from '../../../render/steads/marvel-bits';
import { S, type Clay } from '../../../render/steads/marvel-clay';
import { Flow } from '../../../render/steads/marvel-mat';
import { K, Kit, type Glints } from '../../../render/stationkit';
import type { Ctx, Stead } from '../kit';
import { MarvelPlace } from './place';
import { Rafts, raftGeo, type Raft } from './raft';
import { stone } from './water';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), t0 = V(), t1 = V();
const grey = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** Anything with stones that go about: what feet and shoulders make of them. */
abstract class Moving extends MarvelPlace {
  readonly rafts = new Rafts(); protected override over = 160; private r0 = V(); private r1 = V();
  protected boats(geo: THREE.BufferGeometry) { const m = new THREE.InstancedMesh(geo, this.solid, this.rafts.all.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.rafts.mesh = m; this.bin.push(geo, m); this.rafts.draw(); }
  protected move(go: (q: Raft) => void) { const w = this.c.feet && !this.c.riding ? this.c.walker : null, to = this.rafts.step(go, this.at, w, this.r0); if (to && w) { this.to(to.x, to.y, to.z, this.r1); w.pos.copy(this.r1); this.at.copy(to); } this.rafts.draw(); }
  protected override more(x: number, y: number, z: number) { return this.rafts.floor(x, y, z); }
  override collide(p: V3, r: number) { super.collide(p, r); if (this.far > 420) return; const l = this.rig(p, t0), to = this.rafts.shove(l.x, l.y, l.z, r); if (to) { const h = p.length(); this.to(to[0], l.y, to[1], p).setLength(h); } }
  override ceiling(p: V3) { const f = super.ceiling(p); if (this.far > 420) return f; const l = this.rig(p, t0), h = this.rafts.lid(l.x, l.y, l.z); return h < 1e6 ? Math.min(f, p.length() - this.body.def.radius + h - l.y) : f; }
  override blocked(p: V3) { if (super.blocked(p)) return true; if (this.far > 420) return false; const l = this.rig(p, t0); return this.rafts.inside(l.x, l.y, l.z); }
}

interface Isle { x: number; y: number; z: number; r: number; deep: number }
/** Islands that would be off, if it were not for their roots. Up by the roots or the jetpack, and the last one is let go of by hand. */
export class Isles extends Moving {
  private N = new Noise(this.stead.seed); private isles: Isle[] = []; private rock: Rgb; private green: readonly [Rgb, Rgb]; private falls = new Flow(); private loose = { y: 0, free: false, top: 0 }; private ringing = 0; private rode = 0; private bell: V3 = V();
  constructor(s: Stead, b: PlanetBody, c: Ctx) {
    const t = b.def.type, G: readonly [Rgb, Rgb] = t === 'exotic' ? [[0.24, 0.04, 0.22], [0.5, 0.2, 0.12]] : t === 'toxic' ? [[0.16, 0.17, 0.02], [0.34, 0.3, 0.05]] : [[0.07, 0.17, 0.03], [0.2, 0.3, 0.05]];
    super(s, b, c, 'isles', { hue: t === 'toxic' ? [0.7, 1, 0.2] : [1, 0.7, 0.35], lie: 0.3, wing: { name: 'Island kite', tint: [0.75, 0.68, 0.5], rib: [0.1, 0.25, 0.3], shape: (v) => 0.75 + 0.35 * Math.sin(v * 3.1), span: 2.9, long: 2.2 } }); this.green = G; this.rock = stone(new Rng(s.seed ^ 0x15), this.soil(), t); this.camp = { x: -22, z: 188, r: 0.1 };
  }
  protected lay() {
    const r = new Rng(this.stead.seed ^ 0x151e5), n = 11, a0 = r.range(0, TAU); for (let i = 0; i < n; i++) { const f = i / (n - 1), a = a0 + i * 0.98 + r.range(-0.15, 0.15), q = lerp(150, 96, f ** 0.8) + r.range(-10, 10); this.isles.push({ x: Math.cos(a) * q, z: Math.sin(a) * q, y: this.gy(0, 0) + 24 + f * 262 + r.range(-4, 4), r: i === n - 1 ? 38 : r.range(21, 36), deep: r.range(28, 46) }); }
    const L = this.isles[n - 1]!; this.bell = V().set(L.x, L.y + 1, L.z); this.loose.y = L.y + 8; this.loose.top = L.y + 120; this.rafts.add(L.x + L.r + 9, this.loose.y, L.z, 6.5, 9);
    const F = this.falls; if (this.body.def.type !== 'toxic') F.u.uTint.value.setRGB(0.85, 0.93, 1); else F.u.uTint.value.setRGB(0.75, 0.85, 0.3); for (const i of [3, 6, 9, 10]) { const q = this.isles[i]!, a = r.range(0, TAU), w = r.range(3, 7), long = Math.min(q.y - 20, r.range(60, 130)); F.sheet(5, 14, (u, v) => { const o = q.r * 0.98 + v * 7, s = (u - 0.5) * w * (1 + v); return { p: [q.x + Math.cos(a) * o - Math.sin(a) * s, q.y - v ** 1.7 * long + 0.4, q.z + Math.sin(a) * o + Math.cos(a) * s], uv: [u * w * 2, v * long], speed: 18, a: 0.95 * (1 - v) ** 0.6, torn: 0.7 }; }); } this.flows.push(F);
  }
  protected *shape(k: Clay, q: number): Generator<void, void> {
    const N = this.N, rock = this.rock, [g0, g1] = this.green, root: Rgb = this.body.def.type === 'exotic' ? [0.24, 0.12, 0.2] : [0.17, 0.11, 0.065], bark = (c: Rgb) => (_a: number, v: number, p: { k: number; c: Rgb; ao: number }) => { p.k = S.bark; p.c = mixRgb(c, g0, v * 0.25); p.ao = 0.85; }, r = new Rng(this.stead.seed ^ 0x2007);
    for (const [i, I] of this.isles.entries()) {
      yield* k.turned(Math.round(40 * q) + 7, Math.round(24 * q) + 6, I.x, I.z, (a, v, p) => { const s = N.get(Math.cos(a) * 1.6 + i * 3, 0.3, Math.sin(a) * 1.6), w = N.get(Math.cos(a) * 2.2 + i, v * 5, Math.sin(a) * 2.2), edge = I.r * (1 + s * 0.3); p.k = S.rock; p.c = grey(rock, 0.9 + w * 0.4); p.ao = 0.62 + 0.38 * v; if (v < 0.68) { const f = v / 0.68; return [edge * (0.06 + 0.97 * f ** 0.62) * (1 + w * 0.3 * (1 - f)), I.y - 1.2 - I.deep * (1 - f) ** 1.25 * (1 + w * 0.35)]; } const f = (v - 0.68) / 0.32; p.k = S.turf; p.ao = 1; p.c = mixRgb(g0, g1, clamp(0.4 + w + s * 0.5, 0, 1)); return [edge * (1.03 - f * 1.025), I.y + Math.min(1, f * 5) * 0.9 - 0.9 + Math.sin(f * 3.14) * (1 + s * 2)]; });
      // Held down: three or four roots as thick as houses, to the ground.
      for (let j = 0; j < (i < 4 ? 3 : 2); j++) { const a = r.range(0, TAU), o = r.range(18, 46), gx = I.x + Math.cos(a) * o, gz = I.z + Math.sin(a) * o, gg = this.gy(gx, gz), w = r.range(1.6, 3); const pts = [[I.x + Math.cos(a) * I.r * 0.35, I.y - I.deep * 0.42, I.z + Math.sin(a) * I.r * 0.35, w * 0.9], [lerp(I.x, gx, 0.5) + r.range(-9, 9), lerp(I.y - I.deep, gg, 0.33), lerp(I.z, gz, 0.5) + r.range(-9, 9), w * 0.7], [gx + r.range(-6, 6), lerp(I.y - I.deep, gg, 0.72), gz + r.range(-6, 6), w * 0.85], [gx, gg - 3, gz, w * 2.4]]; yield* k.tube(Math.round(9 * q) + 4, Math.round(26 * q) + 4, through(pts), bark(root)); }
      // And to each other, which is the way up for those with no jetpack and some nerve.
      const J = this.isles[i + 1]; if (J) { const dx = J.x - I.x, dz = J.z - I.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, A = [I.x + ux * I.r * 0.72, I.y - 2.2, I.z + uz * I.r * 0.72, 3.2], B = [J.x - ux * J.r * 0.8, J.y - 2.3, J.z - uz * J.r * 0.8, 3.2]; yield* k.tube(Math.round(13 * q) + 4, Math.round(24 * q) + 4, through([A, [lerp(A[0]!, B[0]!, 0.35), lerp(A[1]!, B[1]!, 0.3) - 1.5, lerp(A[2]!, B[2]!, 0.35), 2.4], [lerp(A[0]!, B[0]!, 0.7), lerp(A[1]!, B[1]!, 0.68) - 1, lerp(A[2]!, B[2]!, 0.7), 2.4], B]), (_a, _v, p, n) => { p.k = S.bark; p.c = n.y > 0.5 ? mixRgb(root, g1, 0.35) : root; if (n.y > 0.55) p.y -= (n.y - 0.55) * 1.6; }); }
      else { // The bell, on the last of them, in a frame of old root.
        const ir: Rgb = [0.3, 0.2, 0.09], B = this.bell; for (const s of [-1, 1]) yield* k.tube(8, 8, through([[B.x + s * 5, B.y - 2, B.z, 0.7], [B.x + s * 4.6, B.y + 5, B.z, 0.55], [B.x, B.y + 10.5, B.z, 0.5]]), bark(root)); yield* k.turned(Math.round(20 * q) + 6, 8, B.x, B.z, (_a, v, p) => { p.k = S.iron; p.c = ir; const f = v; return [0.15 + 2.5 * f ** 0.55 * (0.75 + 0.35 * f * f), B.y + 9.3 - f * 5]; }); }
      if (I.r > 24) for (let j = 0; j < 4; j++) { const a = r.range(0, TAU), o = I.r * r.range(0.4, 0.8), x = I.x + Math.cos(a) * o, z = I.z + Math.sin(a) * o, tall = r.range(7, 16), b = r.range(-3, 3); if (q > 0.5) this.trees.push([x + b, I.y + tall, z + b, tall]); yield* k.tube(6, 4, through([[x, I.y - 1, z, 0.8], [x + b * 0.3, I.y + tall * 0.5, z + b * 0.3, 0.5], [x + b, I.y + tall, z + b, 0.3]]), bark(root), { soft: true }); if (q < 0.5) yield* lump(k, N, x + b, I.y + tall, z + b, tall * 0.5, tall * 0.36, tall * 0.5, 7, (_a, v, p) => { p.k = S.turf; p.c = mixRgb(g0, g1, v); }, { soft: true }); }
    }
  }
  private trees: [number, number, number, number][] = [];
  protected override *grow(): Generator<void, void> { const r = new Rng(77), g = tuft(10, 0.3, 1, 13), list = [], [g0, g1] = this.green; for (const [x, y, z, t] of this.trees) for (let i = 0; i < 10; i++) { const a = r.range(0, TAU), o = r.range(0, t * 0.35), c = mixRgb(g0, g1, r.next()), b = r.range(0.8, 1.4); list.push({ m: plant(x + Math.cos(a) * o, y - r.range(-0.1, 0.25) * t, z + Math.sin(a) * o, Math.cos(a), 0.6, Math.sin(a), a, r.range(3, 5.6)), c: grey(c, b) }); } for (const I of this.isles) for (let i = 0; i < 26; i++) { const a = r.range(0, TAU), o = I.r * r.range(0.86, 1), b = r.range(0.7, 1.3); list.push({ m: plant(I.x + Math.cos(a) * o, I.y - 1, I.z + Math.sin(a) * o, Math.cos(a), 0.15, Math.sin(a), a, r.range(2, 4.6)), c: grey(g1, b) }); } yield; this.tufts(g, grey(g1, 1.5), list, true); }
  protected dress() {
    const C = this.culture, t = this.body.def.type; this.boats(raftGeo(S.rock, this.green[1], this.rock, 0.2, 3)); this.pitch([['fire', 0, 0, 0], ['bench', 0.4, -2.3, 0], ['marquee', -8, 1, 0.5], ['table', -4.7, 2.6, 0.5], ['rack', -6.5, 5, 0.5], ['lamp', 3, -3, 0], ['hab', 9, -2, -0.5], ['crate', 5.6, 1.2, 0.4], ['sacks', 6.6, 2.8, 0]]); this.cards(this.by(-4.9, 1.2, 0.5)); const B = this.by(0.4, -2.3); this.bench(B.x, B.z);
    this.person(this.by(2.5, 1.2, -0.4), { title: 'Root inspector', hello: ['I check the knots. They are not knots, they are roots, but it says knots on the form.', 'Two hundred and six roots, and I have a name for the ones that worry me.'], ask: [['What keeps them up?', 'Nothing keeps them up. Ask what keeps them down. I do, mostly.'], ['How do I get up there?', 'Jetpack to the lowest, if you have the fuel. Then the roots between them are as good as a stair, if you do not look at the stair.'], ['Has one ever gone?', `Once, in my grandfather’s time. They named a star after it on ${C.home}. It was a mistake. It was the island.`]], after: ['I heard the bell. I put my tools down, like everybody. It is the custom, and I like to.'] }, { pose: 'work' });
    this.person(this.by(-1.6, -3.4), { title: 'Has come to ring it', hello: [`My mother rang it. Her mother rang it. I am not good with heights, and I have told ${C.minder.name} so.`], ask: [['Why ring it?', 'So the ones down here know somebody got up there. That is the whole of it. We are not a complicated people.'], ['What is the small one at the very top?', 'That one is not grown in. Somebody tied it on. I would not untie it. But I am not you.']] }, { pose: 'sit' });
    const L = this.isles[this.isles.length - 1]!; this.person({ x: L.x - 9, z: L.z + 8, y: L.y + 0.8, r: 0 }, { title: 'Hermit, mostly', hello: ['Oh. Another one. Ring it if you must, I have moss in my ears for it.', 'You can see nine rivers from here. I have counted them to make sure none of them leaves.'], ask: [['Do you live up here?', 'I came up for an afternoon. Then there was a sunset, and I thought: just one more.'], ['What is that little island for?', 'For when I want to be alone.'], ['How do I get down?', t === 'toxic' ? 'Kite, by the edge. Breathe through your nose.' : 'Kite, by the edge. It knows the way down. They all do.']] }, { curious: true });
    const bl = this.bell; this.deed({ key: 'bell', x: bl.x, y: bl.y + 1, z: bl.z, reach: 3.4, label: 'Ring the bell', hold: 0.5, fn: () => { this.ringing = 9; for (const [m, v] of [[43, 1], [55, 0.8], [62, 0.5]] as const) this.vox.ring(m, v, 7); this.c.shake(0.1); this.made('The highest bell', 'Everybody below has put down what they were doing'); } });
    for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.6; this.deed({ key: `kite${i}`, x: L.x + Math.cos(a) * L.r * 0.86, y: L.y + 0.9, z: L.z + Math.sin(a) * L.r * 0.86, reach: 3.6, label: 'Take a kite and jump', when: () => !!this.wing, fn: () => this.fly() }); }
    const R = this.rafts.all[0]!; this.deed({ key: 'knot', get x() { return R.x; }, get y() { return R.y + 0.5; }, get z() { return R.z; }, reach: 4.5, label: () => (this.loose.free ? 'Pull it in again' : 'Let it go'), hold: 1, when: () => this.rafts.on === R, fn: () => { this.loose.free = !this.loose.free; this.vox.note('triangle', this.loose.free ? 52 : 47, 0, 0.01, 1, 0.16); this.c.say(this.loose.free ? 'The knot comes undone' : 'You haul on the root', this.loose.free ? 'Up it goes, with you on it. The root is long. Stay and see how long.' : 'It comes down as slowly as it went up.'); } } as Parameters<MarvelPlace['deed']>[0]);
  }
  protected override lift(p: V3) { return p.y < 380 && Math.hypot(p.x, p.z) < 200 ? 1.5 : 0; }
  protected live(dt: number) {
    const L = this.loose, R = this.rafts.all[0]; this.ringing -= dt; if (this.ringing > 0 && Math.floor(this.ringing / 3) !== Math.floor((this.ringing + dt) / 3)) this.vox.ring(43, 0.5 * (this.ringing / 9), 6);
    if (!R) return; const base = this.isles[this.isles.length - 1]!.y + 1.5, want = L.free ? L.top : base; L.y += clamp(want - L.y, -4.5 * dt, 4.5 * dt); this.move((q) => { q.y = L.y + Math.sin(this.t * 0.7) * 0.3; q.turn += dt * (L.free ? 0.06 : 0.01); });
    if (this.rafts.on && L.free && L.y > L.top - 3) { this.rode += dt; if (this.rode > 8) this.found('Somebody had been keeping things up here', 'Survey chart ×1, Pearl ×1, and half a sandwich you left where it was. It was a tin, tied under the edge.', () => { this.c.pack.add('chart', 1); this.c.pack.add('pearl', 1); }); }
  }
  protected override twinkle(g: Glints, k: number) { const n = this.night, c = this.mu.uHue.value, R = this.rafts.all[0]; if (this.far < 1800) for (const [i, I] of this.isles.entries()) for (let j = 0; j < 7; j++) { const a = j * 2.4 + i, o = I.r * 0.8, b = 0.15 + n; g.add(I.x + Math.cos(a) * o, I.y + 1.6 + Math.sin(this.t * 0.6 + j + i) * 1.2, I.z + Math.sin(a + this.t * 0.03) * o, 1.5, c.r * k * b * n, c.g * k * b * n, c.b * k * b * n); } if (R) for (let j = 0; j < 24; j++) { const f = j / 24, I = this.isles[this.isles.length - 1]!; g.add(lerp(I.x + I.r * 0.8, R.x - 4, f), lerp(I.y, R.y - 2, f) - Math.sin(f * 3.14) * 9 * (this.loose.free ? 0.4 : 1), lerp(I.z, R.z, f), 0.5, 0.35 * k, 0.25 * k, 0.12 * k); } }
}

/** A needle of black iron and the stones that will not leave it alone. Nobody has ever been able to say what they are waiting for. */
export class Carousel extends Moving {
  private N = new Noise(this.stead.seed); private H = 290; private way = 1; private spin = 1; private orbit: { r: number; a: number; y: number; w: number; bob: number }[] = []; private lap = 0; private on: Raft | null = null; private hum = 0; private iron: Rgb = [0.13, 0.125, 0.14];
  constructor(s: Stead, b: PlanetBody, c: Ctx) { super(s, b, c, 'carousel', { hue: [0.35, 0.6, 1], lie: 0.3 }); this.camp = { x: 18, z: 150, r: 0.1 }; }
  protected lay() {
    const r = new Rng(this.stead.seed ^ 0xca5), n = 30, g0 = this.gy(0, 0); this.H = r.range(260, 310) + g0; for (let i = 0; i < n; i++) { const f = i / (n - 1), R = lerp(56, 25, f) + (i % 2 ? 4 : -2) + r.range(-2, 2); this.orbit.push({ r: R, a: i * 0.52, y: g0 + 5 + f * (this.H - g0 - 12), w: 0.12, bob: r.range(0, 6) }); this.rafts.add(0, 0, 0, r.range(6, 9.5) * (1 - f * 0.25), r.range(7, 12)); }
    // Bigger ones further out, for the look of the thing.
    for (let i = 0; i < 22; i++) { this.orbit.push({ r: r.range(90, 190), a: r.range(0, TAU), y: g0 + r.range(40, 270), w: r.range(0.02, 0.05), bob: r.range(0, 6) }); this.rafts.add(0, 0, 0, r.range(4, 17), r.range(7, 24)); }
  }
  protected *shape(k: Clay, q: number): Generator<void, void> {
    const N = this.N, g0 = this.gy(0, 0), H = this.H, iron = this.iron, rock = stone(new Rng(this.stead.seed), this.soil(), this.body.def.type);
    yield* k.turned(Math.round(26 * q) + 7, Math.round(70 * q) + 10, 0, 0, (a, v, p) => { const y = lerp(g0 - 12, H, v), t = clamp((y - g0) / (H - g0), 0, 1), fa = Math.round(a / (TAU / 9)) * (TAU / 9), facet = Math.cos(a - fa) ** -1 * 0.97, w = N.get(Math.cos(fa) * 2, y / 22, Math.sin(fa) * 2), step = Math.floor(y / 13) % 2 ? 1 : 0.94; p.k = S.iron; p.c = iron; p.ao = 0.9; p.glow = Math.max(0, N.get(a * 0.6, y / 9, 4) - 0.18) * 2.2; return [(lerp(17, 5, t ** 0.7) + 14 * (1 - t) ** 9) * facet * step * (1 + w * 0.16), y]; });
    yield* k.turned(Math.round(24 * q) + 8, 6, 0, 0, (a, v, p) => { p.k = S.iron; p.c = iron; p.lie = 0.8; const w = N.get(Math.cos(a) * 2, 1, Math.sin(a) * 2); return v < 0.5 ? [5 + v * 14 * (1 + w * 0.2), H - 5 + v * 9] : [Math.max(0.01, (1 - v) * 24 * (1 + w * 0.2)), H - 0.4 + Math.min(0.4, (v - 0.5) * 2)]; });
    const r = new Rng(this.stead.seed ^ 9); for (let i = 0; i < 26; i++) { const a = r.range(0, TAU), o = r.range(26, 120), x = Math.cos(a) * o, z = Math.sin(a) * o, s = r.range(2, 8); yield* lump(k, N, x, this.gy(x, z) + s * 0.1, z, s, s * 0.7, s, Math.round(12 * q) + 5, (_a, v, p) => { p.k = S.rock; p.c = grey(rock, 0.7 + v * 0.4); p.lie = 1; }, { rough: 0.45 }); }
  }
  /** The handle: a capstan of four worn bars, which goes round when it is leant on, and the whole dance after it. */
  private bar = new THREE.Group(); private lean = 0;
  private handle() {
    const k = new Kit(), H = this.H - 0.1, wood: Rgb = [0.3, 0.17, 0.08], brass: Rgb = [0.55, 0.38, 0.14]; k.mat([0.16, 0.155, 0.17], K.metal).lathe([[1.15, 0], [1.05, 0.22], [0.62, 0.34], [0.5, 0.8], [0.62, 1.02], [0.62, 1.34], [0.44, 1.5], [0, 1.56]], 14);
    k.mat(brass, K.metal).lathe([[0.65, 1.02], [0.7, 1.07], [0.65, 1.12]], 14); k.lathe([[0.65, 1.24], [0.7, 1.29], [0.65, 1.34]], 14); k.lathe([[0.2, 1.54], [0.26, 1.64], [0.16, 1.78], [0, 1.82]], 10);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3, c = Math.cos(a), s = Math.sin(a); k.mat(wood, K.leaf).rod([c * 0.5, 1.18, s * 0.5], [c * 2.3, 1.1, s * 2.3], 0.085, 8, 0.065); k.mat(brass, K.metal).rod([c * 2.2, 1.104, s * 2.2], [c * 2.4, 1.095, s * 2.4], 0.1, 8, 0.08); k.mat([0.5, 0.36, 0.2], K.leaf).rod([c * 1.35, 1.142, s * 1.35], [c * 1.95, 1.115, s * 1.95], 0.1, 8, 0.095); }
    this.mesh(k, this.bar, this.many()); this.bar.position.set(0, H, 0); this.group.add(this.bar);
  }
  protected dress() {
    this.later(() => this.handle()); const air = !!this.body.def.atmosphere, H = this.H, C = this.culture, rock = stone(new Rng(this.stead.seed), this.soil(), this.body.def.type); this.boats(raftGeo(S.rock, grey(rock, 1.15), rock, 0.8, 5)); this.pitch(air ? [['fire', 0, 0, 0], ['bench', 0, -2.3, 0], ['marquee', -8, 1, 0.5], ['table', -4.7, 2.6, 0.5], ['lamp', 3, -3, 0], ['ridge', 8, 0, -0.4]] : [['hab', -9, -1, 0.5], ['hab', 9, -2, -0.5], ['bench', 0, -2.3, 0], ['table', -4, 2.4, 0.4], ['lamp', 3.4, -3, 0], ['lamp', -5.6, 4.4, 0], ['tank', 9, 5, 0], ['dish', 15, 2, 0]]); this.cards(this.by(-4.2, 1, 0.4)); const B = this.by(0, -2.3); this.bench(B.x, B.z);
    this.person(this.by(2.6, 1.6, -0.5), { title: 'Times them', hello: ['Stone fourteen is late. It is always late. I have stopped saying anything.', 'Fifty-two stones. I have a watch for each.'], ask: [['Why do they go round?', 'The needle is a magnet, and the stones have iron in them. That explains why they should all be stuck to it. It does not explain this.'], ['How do I get on one?', `The low ones come past at the height of your knee. Step on as it goes by, as you would a tram${air ? '' : '. You weigh next to nothing here, so do not stamp'}. The rest go up behind it like a stair, if a stair could not keep still.`], ['What is at the top?', 'A handle. I do not know who puts a handle on a thing like that. Somebody who knew people.']], after: ['You turned it round. All my watches are wrong. I have not been so happy in years.'] });
    this.person(this.by(-1.8, 2.4, 0.3), { title: 'Waiting for hers to come round', hello: ['I rode that grey one when I was nine. I am waiting to see whether it remembers.'], ask: [['Which one?', 'The one with the flat top. No. The other one with the flat top.'], ['Will you ride it again?', `I thought I might just go round once. All the way round, and get off where I got on. ${C.minder.name} says that is the only journey there is.`]] }, { pose: 'sit' });
    this.deed({ key: 'turn', x: 0, y: H + 1, z: 0, reach: 4.5, label: 'Lean on the handle', hold: 1.5, fn: () => { this.way = -this.way; this.lean = 1; this.c.audio.groan(1); this.c.shake(0.3); for (const m of [31, 38, 43]) this.vox.note('sawtooth', m, 0, 0.6, 4, 0.12, { cut: 400, to: m + this.way * 2 }); this.made('You turned the dance round', 'Every stone has stopped, thought about it, and gone back the way it came'); } });
  }
  protected live(dt: number) {
    this.spin += clamp(this.way - this.spin, -dt * 0.4, dt * 0.4); const O = this.orbit, t = this.t; this.move((q) => { const o = O[q.i]!; o.a += o.w * this.spin * dt; const a = o.a + (q.i < 30 ? 0.1 * Math.sin(t * 0.21 + o.bob) : 0); q.x = Math.cos(a) * o.r; q.z = Math.sin(a) * o.r; q.y = o.y + Math.sin(t * 0.35 + o.bob) * 1.1; q.turn -= o.w * this.spin * dt; });
    this.lean = Math.max(0, this.lean - dt / 2.5); this.bar.rotation.y += dt * (0.05 * this.spin + 2.4 * this.lean * this.way);
    // Whoever is off the ground in here goes round too, a little: otherwise nobody would ever catch the next one.
    const w = this.c.walker, p = this.at; if (w && this.c.feet && !this.c.riding && !w.grounded && !this.rafts.on && p.y > this.gy(0, 0) + 1.5 && p.y < this.H + 12 && Math.hypot(p.x, p.z) < 82) { const d = 0.12 * this.spin * dt, cs = Math.cos(d), sn = Math.sin(d); this.to(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs, t1); t1.sub(this.to(p.x, p.y, p.z, t0)); w.pos.add(t1); }
    const on = this.rafts.on; if (on !== this.on) { if (on) this.vox.note('sine', 38 + (on.i % 12) * 2, 0, 0.05, 1.6, 0.12); if (on || !this.c.walker || this.c.walker.grounded) { this.on = on; this.lap = 0; } } if (on && this.on === on) { this.lap += O[on.i]!.w * Math.abs(this.spin) * dt; if (this.lap > TAU) this.found('All the way round', 'You are back where you started. Titanium ×4 and Cobalt ×3 were rattling about in a crack.', () => { this.c.pack.add('titanium', 4); this.c.pack.add('cobalt', 3); }); }
    if (this.far < 260 && (this.hum -= dt) < 0) { this.hum = 5; this.vox.note('sine', 29 + this.way, 0, 2, 6.5, 0.16 * (1 - this.far / 280), { hall: 0.6 }); this.vox.note('sine', 36.1 + this.way, 0.5, 2, 6, 0.08 * (1 - this.far / 280), { hall: 0.9 }); }
    this.mu.uGlow.value = 0.75 + 0.3 * Math.sin(t * 0.9) + this.night * 0.6 + (1 - Math.abs(this.spin)) * 2;
  }
  protected override twinkle(g: Glints, k: number) { const f = (this.t * 0.05) % 1; for (let i = 0; i < 40; i++) { const u = (i / 40 + f) % 1, y = lerp(this.gy(0, 0), this.H, u), a = u * 21 + this.t * 0.3 * this.spin, r = lerp(22, 8, u); g.add(Math.cos(a) * r, y, Math.sin(a) * r, 0.9, 0.35 * k * (0.3 + this.night), 0.6 * k * (0.3 + this.night), 1.2 * k * (0.3 + this.night)); } }
}
void smoothstep;
