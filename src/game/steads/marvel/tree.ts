import { TAU, clamp, lerp, mixRgb, smoothstep, type Rgb } from '../../../core/math';
import { Noise } from '../../../core/noise';
import { Rng } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { hutlet, lump, plant, through, tuft } from '../../../render/steads/marvel-bits';
import { S, type Clay } from '../../../render/steads/marvel-clay';
import type { Glints } from '../../../render/stationkit';
import type { PlanetType } from '../../../universe/types';
import type { Ctx, Stead } from '../kit';
import { MarvelPlace } from './place';

const LEAF: Partial<Record<PlanetType, readonly (readonly [Rgb, Rgb])[]>> = {
  terran: [[[0.07, 0.17, 0.025], [0.2, 0.3, 0.04]], [[0.42, 0.13, 0.02], [0.55, 0.3, 0.03]], [[0.05, 0.13, 0.05], [0.14, 0.26, 0.1]]], ocean: [[[0.03, 0.15, 0.1], [0.12, 0.32, 0.2]], [[0.36, 0.34, 0.12], [0.5, 0.5, 0.26]]],
  exotic: [[[0.3, 0.04, 0.2], [0.55, 0.14, 0.34]], [[0.03, 0.16, 0.24], [0.1, 0.4, 0.44]], [[0.2, 0.07, 0.36], [0.42, 0.24, 0.6]]],
};
interface Pad { x: number; y: number; z: number; r: number; h: number }
const DECK = 372, IN = 21;
/** A tree with weather of its own: hollow, and it breathes. In at the roots, up on the breath, out along the boughs, and off the edge on a leaf. */
export class Tree extends MarvelPlace {
  private pads: Pad[] = []; private boughs: { pts: number[][]; out: number }[] = []; private N = new Noise(this.stead.seed); private leaf: readonly [Rgb, Rgb]; private bark: Rgb; private lean = { x: 0, z: 0 }; private stay = 0; private motes: number[] = [];
  constructor(s: Stead, b: PlanetBody, c: Ctx) {
    const r = new Rng(s.seed ^ 0x7ee), L = r.pick(LEAF[b.def.type] ?? LEAF.terran!);
    super(s, b, c, 'tree', { hue: b.def.type === 'exotic' ? [0.4, 0.9, 1] : [1, 0.72, 0.3], lie: 0.35, wing: { name: 'Leaf', tint: L[1], rib: [L[0][0] * 0.6, L[0][1] * 0.6, L[0][2] * 0.6], shape: (v) => 0.12 + 0.95 * Math.sin(Math.min(1, v * 1.06 + 0.02) * Math.PI) ** 0.75, span: 2.5, long: 4.6 } });
    this.leaf = L; this.bark = r.pick([[0.16, 0.1, 0.06], [0.26, 0.22, 0.18], [0.2, 0.09, 0.05], [0.1, 0.1, 0.09]] as Rgb[]); this.camp = { x: 34, z: 168, r: 0.2 };
  }
  /** How thick the trunk is, all round. */
  private girth(a: number, y: number) { const low = Math.max(0, 1 - y / 120), root = low * low * low, lobe = 0.5 + 0.5 * Math.cos(a * 7 + Math.sin(a * 2 + 1) * 1.4), R = lerp(43, 29, smoothstep(0, 300, y)) + smoothstep(300, DECK, y) * 12; return R + root * (16 + 56 * lobe * lobe) + this.N.get(Math.cos(a) * 1.7, y / 70, Math.sin(a) * 1.7) * (6 + 5 * low) + Math.sin(a * 13 + y * 0.02) * 1.1; }
  private bend(y: number, o: { x: number; z: number }) { const t = (y / DECK) ** 2; o.x = this.lean.x * t; o.z = this.lean.z * t; return o; }
  protected lay() {
    const r = new Rng(this.stead.seed ^ 0xb0), n = r.int(7, 9); this.lean = { x: r.range(-16, 16), z: r.range(-16, 16) };
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r.range(-0.2, 0.2), out = r.range(150, 232), y0 = DECK - r.range(14, 90) * (i % 2), up = r.range(50, 130), dx = Math.cos(a), dz = Math.sin(a), sw = r.range(-0.3, 0.3), at = (f: number, h: number, rad: number, s = 0) => [this.lean.x + dx * out * f - dz * s, y0 + h, this.lean.z + dz * out * f + dx * s, rad]; const pts = [at(0.08, -14, 15), at(0.24, 4, 12), at(0.5, up * 0.24, 8.5, out * sw * 0.3), at(0.78, up * 0.55, 6, out * sw * 0.55), at(1, up, 3, out * sw * 0.6)]; this.boughs.push({ pts, out });
      for (const f of [0.6, 1]) { const e = pts[f < 1 ? 3 : 4]!; const R = r.range(44, 62) * (f < 1 ? 0.85 : 1); this.pads.push({ x: e[0]! - dx * 6, y: e[1]! + R * 0.3, z: e[2]! - dz * 6, r: R, h: R * r.range(0.42, 0.6) }); }
    }
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + r.next(), q = i ? 62 : 0; this.pads.push({ x: this.lean.x + Math.cos(a) * q, y: DECK + (i ? r.range(112, 140) : 186), z: this.lean.z + Math.sin(a) * q, r: r.range(60, 74), h: r.range(32, 42) }); }
    this.drafts.push({ x: 0, z: 0, r: IN - 1, y0: -20, y1: DECK + 14, v: 17, hold: 14 });
    for (let i = 0; i < 90; i++) this.motes.push(r.range(0, TAU), r.next(), r.next(), r.next());
  }
  protected *shape(k: Clay, q: number): Generator<void, void> {
    const N = this.N, fine = q > 0.5, bark = this.bark, dark: Rgb = [bark[0] * 0.5, bark[1] * 0.5, bark[2] * 0.5], o = { x: 0, z: 0 }, gr = this.gy(0, 0), DOOR = 0.34, side = TAU / 4, doorway = (u: number, y: number) => { const d = Math.abs(u * TAU - side) / DOOR; return d < 1 && y < gr + 30 * Math.sqrt(1 - d * d) + 2; };
    const nu = Math.round(112 * q), nv = Math.round(92 * q), hi = (v: number) => -40 + (DECK + 40) * v ** 1.25;
    yield* k.turned(nu, nv, 0, 0, (a, v, p) => { const y = hi(v), R = this.girth(a, Math.max(0, y)); p.k = S.bark; p.c = mixRgb(bark, [0.12, 0.16, 0.05], clamp(0.5 - y / 130 + N.get(a * 2, y / 20, 3) * 0.5, 0, 0.6)); p.ao = 0.55 + 0.45 * smoothstep(0, 40, y); p.lie = 0.3; return [R, y]; }, { gap: (u, v) => doorway(u, hi(v)) }); this.shift(k, 0);
    // The inside: smooth, warm, and with the light running up it.
    yield* k.turned(Math.round(52 * q), Math.round(70 * q), 0, 0, (a, v, p) => { const y = -40 + (DECK + 42) * v, R = IN + 3 * N.get(Math.cos(a) * 2, y / 30, Math.sin(a) * 2) + 5 * Math.max(0, 1 - y / 40), vein = Math.max(0, 1 - Math.abs(Math.sin(a * 4 + y * 0.03 + N.get(a, y / 25, 7) * 2)) * 6); p.k = S.bark; p.c = [bark[0] * 1.3 + 0.05, bark[1] * 1.1 + 0.02, bark[2]]; p.ao = 0.3 + 0.5 * smoothstep(DECK - 90, DECK, y); p.glow = vein * 0.5; return [R, y]; }, { inward: true, gap: (u, v) => doorway(u, -40 + (DECK + 42) * v) });
    // Lips to the door, as on any old wound in a tree.
    yield* k.tube(Math.round(18 * q) + 4, Math.round(40 * q), (v, c) => { const d = v * 2 - 1, an = side + d * DOOR * 1.02, y = gr - 6 + 38 * Math.sqrt(Math.max(0, 1 - d * d)), R = (this.girth(an, Math.max(0, y)) + IN + 5) / 2; c[0] = Math.cos(an) * R; c[1] = y; c[2] = Math.sin(an) * R; c[3] = 1; }, (a, v, p, n) => { const d = v * 2 - 1, an = side + d * DOOR * 1.02, y = Math.max(0, p.y), half = (this.girth(an, y) - IN - 4) / 2 + 3, rx = Math.cos(an), rz = Math.sin(an), along = n.x * rx + n.z * rz; p.x += rx * along * (half - 1) + n.x * 2.2; p.z += rz * along * (half - 1) + n.z * 2.2; p.y += n.y * 2.6; p.k = S.bark; p.c = mixRgb(dark, bark, 0.5 + 0.5 * Math.abs(Math.sin(a))); p.ao = 0.7; });
    // The bowl at the top of the trunk: a rim, a floor that slopes to the hole, and somewhere to sit.
    const rim = (a: number) => this.girth(a, DECK); yield* k.turned(Math.round(64 * q), 7, this.lean.x, this.lean.z, (a, v, p) => { const R = rim(a), hole = IN + 1.5; p.k = S.bark; p.c = mixRgb(bark, [0.3, 0.2, 0.1], 0.5); p.ao = 0.75; const r = lerp(hole, R, Math.min(1, v * 1.15)); return v < 0.05 ? [hole - 1, DECK - 4] : [r, DECK + (v > 0.86 ? 1.4 : 0) + N.get(Math.cos(a) * 3, v * 2, Math.sin(a) * 3) * 0.3]; }, { inward: true });
    for (const B of this.boughs) { const sp = through(B.pts); yield* k.tube(Math.round(20 * q) + 4, Math.round(38 * q) + 4, sp, (a, v, p, n) => { const w = 1 + N.get(p.x / 14, p.y / 14, p.z / 14) * 2.2; p.x += n.x * w; p.z += n.z * w; p.y += n.y * w; if (n.y > 0.5) p.y -= (n.y - 0.5) * 3 * (1 - v * 0.6); p.k = S.bark; p.c = n.y > 0.3 ? mixRgb(bark, [0.09, 0.13, 0.04], 0.55) : bark; p.ao = 0.8 + 0.2 * v; void a; }); }
    // Twigs the size of oaks, from the trunk up into the top.
    for (let i = this.pads.length - 5; i < this.pads.length; i++) { const P = this.pads[i]!, mx = (P.x + this.lean.x) / 2; yield* k.tube(Math.round(14 * q) + 4, Math.round(18 * q) + 3, through([[lerp(this.lean.x, P.x, 0.42), DECK - 12, lerp(this.lean.z, P.z, 0.42) + (P.x === this.lean.x ? 30 : 0), 9], [lerp(this.lean.x, mx, 1.15), (DECK + P.y) / 2, lerp(this.lean.z, P.z, 0.6) + (P.x === this.lean.x ? 22 : 0), 6.5], [P.x, P.y, P.z, 3]]), (_a, _v, p) => { p.k = S.bark; p.c = bark; p.ao = 0.7; }); }
    for (const P of this.pads) yield* lump(k, N, P.x, P.y, P.z, P.r, P.h, P.r, Math.round(30 * q) + 6, (a, v, p) => { const t = N.get(a * 1.5, v * 4, P.x) * 0.5 + 0.5; p.k = S.turf; p.c = mixRgb(this.leaf[0], this.leaf[1], clamp(t * 0.5 + (v - 0.5) * 0.9, 0, 1)); p.ao = 0.35 + 0.65 * smoothstep(0.15, 0.75, v); }, { rough: 0.34, grain: 2.1, flat: 0.55 });
    // Steps, for those who do not trust a tree's breath: brackets of fungus, round and round.
    const r = new Rng(this.stead.seed ^ 0xf6), steps = fine ? 96 : 30; for (let i = 0; i < steps; i++) { const f = i / steps, y = gr + 4 + f * (DECK - 12), an = side + 0.9 + f * TAU * 3.1, R = this.girth(an, y) - 2, w = r.range(5, 8.5) * (fine ? 1 : 1.6); this.bend(y, o); const X = o.x + Math.cos(an) * R, Z = o.z + Math.sin(an) * R; yield* k.turned(fine ? 12 : 7, 4, X, Z, (a, v, p) => { const t = v * Math.PI - Math.PI / 2; p.k = v > 0.5 ? S.turf : S.flow; p.c = v > 0.5 ? [0.34, 0.2, 0.09] : [0.55, 0.42, 0.25]; p.glow = v < 0.45 ? 0.34 : 0; void a; return [Math.cos(t) * w, y + Math.sin(t) * 1.1]; }); }
    // And those who came up for the view and stayed.
    const wall: Rgb = [0.3, 0.2, 0.11], B0 = this.boughs; for (const [i, f] of [[0, 0.42], [2, 0.5], [3, 0.36], [5, 0.46], [6, 0.52]] as const) { const B = B0[i % B0.length]!, c = [0, 0, 0, 0]; through(B.pts)(f, c); yield* hutlet(k, c[0]!, c[1]! + c[3]! - 1.5, c[2]!, 4.6 - (i % 3) * 0.5, i * 1.7, wall, this.look.cloth[i % 3]!, [1, 0.7, 0.34]); }
  }
  /** Leans what was just made, more the higher it is. Done to the corners as they lie. */
  private shift(k: Clay, from: number) { const P = k.pos.a, o = { x: 0, z: 0 }; for (let i = from; i < k.pos.n; i += 3) { this.bend(Math.max(0, P[i + 1]!), o); P[i]! += o.x; P[i + 2]! += o.z; } }
  private leaves: ReturnType<MarvelPlace['tufts']> | null = null; private full = 0;
  protected override *grow(): Generator<void, void> {
    const r = new Rng(this.stead.seed ^ 0x1eaf), g = tuft(8, 0.36, 0.9, this.stead.seed % 97), lean = this.c.world.lean < 1, list: Parameters<MarvelPlace['tufts']>[2][number][] = [], per = lean ? 54 : 80;
    for (const P of this.pads) { const n = Math.round(per * (P.r / 60) ** 2); for (let i = 0; i < n; i++) { const u = r.range(-0.55, 1), a = r.range(0, TAU), c = Math.sqrt(1 - u * u), x = Math.cos(a) * c, z = Math.sin(a) * c, t = clamp(u * 0.6 + r.range(0, 0.6), 0, 1), b = r.range(0.75, 1.2), k = mixRgb(this.leaf[0], this.leaf[1], t); list.push({ m: plant(P.x + x * P.r * 0.93, P.y + u * P.h * (u > 0 ? 0.5 : 0.95), P.z + z * P.r * 0.93, x * 1.2, u * 1.4 + 0.35, z * 1.2, r.range(0, TAU), r.range(13, 23) * (lean ? 1.3 : 1)), c: [k[0] * b, k[1] * b, k[2] * b] }); } yield; }
    // In no order, so that any first part of them is the whole crown, only thinner: from far off a third does.
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)), q = list[i]!; list[i] = list[j]!; list[j] = q; }
    this.leaves = this.tufts(g, [this.leaf[1][0] * 0.8, this.leaf[1][1] * 0.8, this.leaf[1][2] * 0.6], list); this.full = list.length;
  }
  protected dress() {
    const C = this.culture; this.pitch([['fire', 0, 0, 0], ['bench', 0, -2.4, 0], ['bench', 2.6, 0.4, -1.57], ['marquee', -7, 2, 0.5], ['table', -3.6, 3.2, 0.5], ['rack', -5.4, 5.4, 0.5], ['lamp', 3.4, -3, 0], ['dome', 7, -4, 0], ['ridge', 9, 2, -0.6], ['crate', -9.6, 4.6, 0.3]]);
    this.cards(this.by(-3.6, 1.9)); this.bench(this.by(0, -2.4).x, this.by(0, -2.4).z);
    this.person(this.by(2.2, 1.7, -0.6), { title: 'Counts its rings', hello: ['I have been counting the rings from a core sample since spring. I am at nine thousand and I have lost my place twice.', 'People ask me how old it is. It is older than asking.'], ask: [['How do I get up there?', 'In at the door between the roots, and stand in the middle. It breathes out through the top all day. Keep your elbows in.'], ['It breathes?', 'In at the roots, out at the crown. Fast by day, slow by night. You would breathe slowly too with lungs four hundred metres long.'], ['What if I would rather climb?', 'There is a stair of bracket fungus round the outside, nearly all of it sound. A jetpack helps with the parts that are not.']], after: ['You came down on a leaf? I have a form for that. Nobody has ever filled in the last box.'] }, { pose: 'sit' });
    this.person(this.by(5.6, -1, -1), { title: 'Pilgrim', hello: [`${C.minder.name} planted it, and went for water. That is what we say where I come from.`, 'I walked here. Eleven weeks. I can see it from my house.'], ask: [['Have you been up?', 'Not yet. I have been looking at it for three days. There is no hurry with a tree.'], [`What do they say about it on ${C.home}?`, `That when the last leaf comes down, ${C.minder.name} comes back to ask who was watering it. So we all bring a cup.`], ['What happens at night?', 'Go up and sit still, and see. I am told not to spoil it.']] });
    const deck = (a: number, r: number) => ({ x: this.lean.x + Math.cos(a) * r, z: this.lean.z + Math.sin(a) * r, y: DECK + 0.3, r: Math.PI / 2 - a }); this.person(deck(0.7, IN + 5), { title: 'Lives up here', hello: ['You came up the quick way. Your ears will catch up in a minute.', 'Mind the hole. Well, you know about the hole.'], ask: [['You live in a tree?', 'In the top of one. We have a school and a boat. Nobody remembers why we have a boat.'], ['How do I get down?', 'Take a leaf. Hold on with both hands and do not look for the brake. Or step back in the hole, it will let you down gently.'], ['Do things fall off it?', 'A leaf a day. They take four hours to land. We run out and wait.']], after: ['Back for another leaf? She does not mind. She has a few.'] }, { curious: true });
    this.person(deck(3.4, IN + 6), { title: 'Keeps the lamp', hello: ['I light it when the sun goes, and then I put it out again, because you can see better without.'], ask: [['See what?', 'Stay until it is dark, and keep still. Up here, not down there. She only does it for company.'], ['Is it lonely?', `There are forty of us and one of her. On ${C.feast.name} we sing, and something in the trunk sings back, slowly. It is still doing last year’s.`]] }, { pose: 'sit' });
    for (let i = 0; i < 4; i++) { const B = this.boughs, n = B.length, j = Math.floor((i * n) / 4), way = (q: number) => { const e = B[q % n]!.pts[3]!; return Math.atan2(e[2]! - this.lean.z, e[0]! - this.lean.x); }, a0 = way(j), a1 = way(j + 1), a = a0 + ((((a1 - a0) % TAU) + TAU) % TAU) / 2, R = this.girth(a, DECK), d = deck(a, R - 4); this.deed({ key: `leaf${i}`, x: d.x, y: DECK + 1, z: d.z, reach: 4.2, label: 'Take a leaf and jump', when: () => !!this.wing && this.at.y > DECK - 3, fn: () => { this.put(this.lean.x + Math.cos(a) * (R + 4), DECK + 3, this.lean.z + Math.sin(a) * (R + 4)); this.fly(this.lean); } }); } const s = deck(5, 33); this.bench(s.x, s.z, DECK + 0.4, 'sit2');
  }
  protected override lift(p: { x: number; y: number; z: number }) { const r = Math.hypot(p.x, p.z); return r < 260 && p.y < DECK + 220 ? 1.6 * (1 - this.night) * (1 - r / 260) + 0.4 : 0; }
  protected override glided(far: number) { if (far > 150) this.made('Off the top of the tree', 'They say nobody forgets their first leaf'); if (far > 900) this.c.say(`You flew ${Math.round(far / 10) * 10} metres`, 'On one leaf.'); }
  protected live(dt: number) { if (this.leaves) this.leaves.count = Math.round(this.full * clamp(1.15 - this.far / 1500, 0.34, 1));
    const up = this.at.y > DECK - 20 && Math.hypot(this.at.x, this.at.z) < 290, v = this.c.walker; this.drafts[0]!.v = 17 - 7 * this.night; this.mu.uGlow.value = 0.5 + 0.9 * this.night + 0.25 * Math.sin(this.t * 0.8);
    if (up && this.night > 0.6 && v && v.speed < 1) { this.stay += dt; if (this.stay > 1 && this.stay - dt <= 1) this.c.say('Something is coming loose, all round you', 'Keep still.'); if (this.stay > 15) this.found('A seed came down and chose you', 'Lumen crystal ×2, Amber resin ×6. The seeds of it are light, and they only let go for somebody who waits.', () => { this.c.pack.add('lumen', 2); this.c.pack.add('resin', 6); for (const m of [60, 67, 72, 76, 84]) this.vox.note('sine', m, (m - 60) * 0.06, 0.4, 5, 0.1, { hall: 1 }); }); } else if (this.stay > 0) this.stay = Math.max(0, this.stay - dt * 2);
    if (this.aloft) { this.vox.bed('breath', 0.22, 520 + 180 * Math.sin(this.t * 2)); } else this.vox.bed('breath', this.far < 60 && this.at.y < 60 ? 0.07 + 0.05 * Math.sin(this.t * 0.9) : 0, 240);
  }
  protected override twinkle(g: Glints, k: number) {
    const n = this.night, M = this.motes, rise = clamp(this.stay / 6, 0, 1), c = this.mu.uHue.value; if (this.far > 2600) return;
    for (let i = 0; i < M.length; i += 4) {
      // In the trunk, going up on the breath.
      if (i < 120 && this.far < 120) { const f = (M[i + 1]! + this.t * 0.035) % 1, y = f * DECK, r = 4 + 14 * M[i + 2]!, a = M[i]! + this.t * 0.4; g.add(this.lean.x * (y / DECK) ** 2 + Math.cos(a) * r, y, this.lean.z * (y / DECK) ** 2 + Math.sin(a) * r, 0.5, c.r * k * 0.7, c.g * k * 0.7, c.b * k * 0.7, 1 + M[i + 3]! * 0.9); }
      // And out of the leaves, after dark.
      if (n > 0.05) { const P = this.pads[(i / 4) % this.pads.length]!, f = (M[i + 1]! + this.t * (0.008 + 0.03 * rise)) % 1, r = P.r * Math.sqrt(M[i + 2]!), a = M[i]! + this.t * 0.05, s = n * Math.sin(f * Math.PI) * (0.5 + 1.4 * rise); g.add(P.x + Math.cos(a) * r, P.y + P.h * 0.3 + f * 90 * (0.4 + M[i + 3]!), P.z + Math.sin(a) * r, 2.6, c.r * k * s, c.g * k * s, c.b * k * s, 0); }
    }
  }
}
