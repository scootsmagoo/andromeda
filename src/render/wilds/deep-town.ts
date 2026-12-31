import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { CABLE_ROUND, TOWN_Y, jetAt, type DeepPlan } from '../../game/wilds/deep/plan';
import { Crowd, Mold, skin, type SkinShared } from './deep-skin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TIMBER: Rgb = [0.2, 0.12, 0.07], IRON: Rgb = [0.09, 0.09, 0.1], WALLS: readonly Rgb[] = [[0.62, 0.54, 0.42], [0.55, 0.34, 0.24], [0.4, 0.48, 0.5], [0.7, 0.62, 0.52], [0.5, 0.42, 0.3]], ROOFS: readonly Rgb[] = [[0.36, 0.11, 0.07], [0.08, 0.2, 0.22], [0.16, 0.15, 0.2], [0.3, 0.2, 0.06]], WARM: Rgb = [1, 0.62, 0.26];

/** A gasbag and what hangs under it: middle of the deck from the middle of the town, how far across the deck is, and how big a bag it needs. */
export interface Berg { at: V3; deck: number; bag: number; lift: number }
/** The town that hangs in the eye: decks on ropes under striped gasbags, tied to one another so that nobody drifts off. */
export class Town {
  readonly group = new THREE.Group(); readonly bergs: Berg[] = []; private bin: { dispose(): void }[] = []; private fans!: Crowd; private spin: { at: V3; r: number; q: THREE.Quaternion; w: number }[] = [];
  /** Under the middle, where the cable is let out, and where ships are talked to: town axes. */ readonly winch = V(0, -330, 0);
  readonly lamps: V3[] = [];
  *make(shared: SkinShared, plan: DeepPlan): Generator<void> {
    const r = new Rng(plan.seed ^ 0x70e7), B = this.bergs; B.push({ at: V(), deck: 250, bag: 300, lift: 560 });
    const n = r.int(5, 7), a0 = r.range(0, 6.28); for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283 + r.range(-0.15, 0.15), d = r.range(660, 900), s = r.range(120, 185); B.push({ at: V(Math.cos(a) * d, r.range(-150, 230), Math.sin(a) * d), deck: s, bag: s * r.range(1.15, 1.35), lift: s * r.range(2.3, 2.9) }); }
    const parts = [yield* this.build(plan, r, 0), yield* this.build(plan, r, 1)], mat = skin(shared, { paint: 'float k = textureLod(uVol, vM / 23.0, 0.0).g * 0.6 + textureLod(uVol, vM / 190.0, 0.0).r * 0.4; col *= 0.62 + 0.72 * k; wet = 0.12 * vThin;', both: true });
    mat.uniforms.uHome!.value.makeTranslation(0, TOWN_Y, 0); this.bin.push(mat); for (const m of parts) { yield; const g = m.done(); this.bin.push(g); this.group.add(new THREE.Mesh(g, mat)); } yield;
    const f = new Mold(); f.paint([0.3, 0.2, 0.1]); for (let i = 0; i < 4; i++) f.at(0, 0, 0, () => f.net(1, 4, (u, v, o) => { o.set((v * 0.92 + 0.06), (u - 0.5) * 0.17 * (1 - v * 0.4), (u - 0.5) * 0.1); }), 0, 0, (i * Math.PI) / 2); f.paint(IRON).box(0.14, 0.14, 0.2);
    const fm = skin(shared, { many: true, both: true }); fm.uniforms.uHome!.value.makeTranslation(0, TOWN_Y, 0); this.bin.push(fm); this.fans = new Crowd(f, fm, this.spin.length); this.group.add(this.fans.mesh);
    this.group.position.y = TOWN_Y;
  }
  private *build(plan: DeepPlan, r: Rng, part: 0 | 1): Generator<void, Mold> {
    const m = new Mold();
    for (const [k, b] of this.bergs.entries()) {
      if ((k === 0 ? 0 : 1) !== part) continue; yield;
      m.at(b.at.x, b.at.y, b.at.z, () => {
        // The bag: ribbed, striped, patched, with a crown on it and a skirt.
        const R = b.bag, H = b.lift, seg = 40, ribs = 10, own = k % 3 === 1 ? plan.bagTrim : plan.bag, other = k % 3 === 1 ? plan.bag : plan.bagTrim;
        m.at(0, H, 0, () => { m.turned([[0, R * 1.02], [R * 0.45, R * 0.97], [R * 0.8, R * 0.7], [R, R * 0.2], [R * 0.93, -R * 0.35], [R * 0.6, -R * 0.85], [R * 0.3, -R * 1.18], [R * 0.24, -R * 1.3]], seg, 0.05, ribs, (a, v) => { const s = Math.floor((a / 6.2832) * ribs + 1e-6) % 2, belt = v > 0.4 && v < 0.5; m.paint(belt ? [other[0] * 0.6, other[1] * 0.6, other[2] * 0.6] : s ? own : other, 0, 1); }); m.thin = 0; m.paint([0.7, 0.45, 0.14]).turned([[0, R * 1.2], [R * 0.05, R * 1.12], [R * 0.02, R * 1.08], [R * 0.12, R * 1.0]], 10); });
        // Deck, in rings of planks, with a keel under it like an upside-down hill of engines and cellars.
        const D = b.deck, tiers = k === 0 ? 3 : 1;
        for (let t = 0; t < tiers; t++) { const q = D * (1 - t * 0.24), y = -t * 92; m.paint(TIMBER).at(0, y, 0, () => m.turned([[0, 5], [q * 0.99, 5], [q, 3], [q, -9], [q * 0.92, -12], [0, -13]], 36)); m.paint([0.34, 0.22, 0.12]).at(0, y, 0, () => { for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832; m.at(Math.cos(a) * (q - 2), 10, Math.sin(a) * (q - 2), () => m.box(1.6, 12, 1.6)); } m.net(36, 1, (u, v, o) => { const a = u * 6.2832; o.set(Math.cos(a) * (q - 2), 14 + v * 2, Math.sin(a) * (q - 2)); }); }); }
        m.paint(IRON).at(0, -tiers * 92 + 80, 0, () => m.turned([[D * 0.6, 0], [D * 0.5, -22], [D * 0.28, -44], [D * 0.2, -90], [D * 0.06, -110], [0.5, -112]], 18, 0.08, 9)); m.paint(WARM, 2.2).at(0, -tiers * 92 + 80, 0, () => { for (let i = 0; i < 14; i++) { const a = i * 0.45; m.at(Math.cos(a) * D * 0.42, -29, Math.sin(a) * D * 0.42, () => m.box(5, 5, 5)); } });
        // Ropes up to the net round the bag.
        m.paint([0.4, 0.33, 0.22]); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; m.bar(V(Math.cos(a) * (D - 3), 8, Math.sin(a) * (D - 3)), V(Math.cos(a) * R * 0.97, H - R * 0.12, Math.sin(a) * R * 0.97), 1.5, 4); }
        // Houses in rings, tallest in the middle, all of them with somebody in.
        for (let t = 0; t < tiers; t++) { const q = D * (1 - t * 0.24); for (let ring = t ? 0.62 : 0.2; ring < 0.9; ring += 0.24) { const num = Math.floor((q * ring * 6.28) / 34); for (let i = 0; i < num; i++) { if (r.chance(0.16)) continue; const a = (i / num) * 6.2832 + ring * 9, w = r.range(16, 25), d = r.range(14, 22), h = t ? r.range(16, 40) : r.range(18, 34) * (1.7 - ring); this.house(m, r, Math.cos(a) * q * ring, 5 - t * 92, Math.sin(a) * q * ring, -a + Math.PI / 2, w, h, d); } } }
        // A tower with a light on it, and gardens on the small ones.
        if (k === 0) { m.paint(WALLS[0]!).at(0, 5, 0, () => { m.turned([[0, 190], [16, 160], [13, 158], [15, 110], [22, 40], [30, 0]], 12); m.paint(WARM, 6).at(0, 172, 0, () => m.turned([[0, 14], [11, 6], [11, -6], [0, -14]], 10)); }); this.lamps.push(V(b.at.x, b.at.y + 178, b.at.z)); }
        else if (k % 2) { for (let i = 0; i < 26; i++) { const a = r.range(0, 6.28), q = D * Math.sqrt(r.next()) * 0.86, s = r.range(6, 13); m.paint([0.1 + r.next() * 0.1, 0.22 + r.next() * 0.12, 0.08]).at(Math.cos(a) * q, 5 + s * 1.1, Math.sin(a) * q, () => m.turned([[0, s * 1.2], [s * 0.7, s * 0.5], [s, -s * 0.2], [s * 0.4, -s], [s * 0.15, -s * 1.1]], 7)); } }
        // What keeps it where it is, more or less.
        for (let i = 0; i < (k ? 2 : 4); i++) { const a = (i / (k ? 2 : 4)) * 6.2832 + 0.6, p = V(b.at.x + Math.cos(a) * (D + 30), b.at.y - 24, b.at.z + Math.sin(a) * (D + 30)); m.paint(IRON).bar(V(Math.cos(a) * D * 0.7, -14, Math.sin(a) * D * 0.7), V(Math.cos(a) * (D + 24), -24, Math.sin(a) * (D + 24)), 3); this.spin.push({ at: p, r: k ? 34 : 52, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a + Math.PI / 2, 0)), w: r.range(1.6, 3) * (r.chance(0.5) ? 1 : -1) }); }
        for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832 + k; this.lamps.push(V(b.at.x + Math.cos(a) * D, b.at.y + 22, b.at.z + Math.sin(a) * D)); }
      });
    }
    if (part === 1) this.bergs.forEach((b, k) => {
      if (!k) return; const hub = this.bergs[0]!, next = this.bergs[1 + (k % (this.bergs.length - 1))]!;
      for (const [o, wide] of [[hub, 7], [next, 3]] as const) {
        // A walk slung between two decks, with lamps on the handrail and washing on some of them.
        const to = V().copy(o.at).sub(b.at).setY(0).normalize(), p0 = V().copy(b.at).addScaledVector(to, b.deck - 4).setY(b.at.y + 4), p1 = V().copy(o.at).addScaledVector(to, -o.deck + 4).setY(o.at.y + 4), L = p0.distanceTo(p1), side = V(-to.z, 0, to.x), pt = (t: number, up = 0, s = 0) => V().lerpVectors(p0, p1, t).addScaledVector(side, s).setY(p0.y + (p1.y - p0.y) * t - L * 0.13 * 4 * t * (1 - t) + up);
        m.paint(TIMBER).net(1, 22, (u, v, q) => { q.copy(pt(v, 0, (u - 0.5) * wide * 2)); });
        m.paint([0.4, 0.33, 0.22]); for (const s of [-1, 1]) m.rope(Array.from({ length: 9 }, (_, i) => pt(i / 8, 9, s * wide)), () => 0.9, 4);
        const many = Math.floor(L / 34); for (let i = 1; i < many; i++) { const q = pt(i / many, 13, (i % 2 ? 1 : -1) * wide); m.paint(WARM, 4).at(q.x, q.y, q.z, () => m.box(3.4, 3.4, 3.4)); if (i % 3 === 0) this.lamps.push(q); }
        if (o === next) for (let i = 1; i < 26; i++) { const q = pt(i / 26, 46 - 30 * 4 * (i / 26) * (1 - i / 26)); m.paint([plan.bag, plan.bagTrim, [0.12, 0.4, 0.42] as Rgb, [0.8, 0.62, 0.2] as Rgb][i % 4]!); m.at(q.x, q.y, q.z, () => m.net(1, 1, (u, v, e) => { e.set((u - 0.5) * 9 * (1 - v), -v * 12, 0); }), Math.atan2(to.x, to.z) + Math.PI / 2); }
      }
    });
    else {
      // The winch: a drum as big as a house, in a frame, with the cable going over it and down.
      m.at(0, -300, 0, () => { m.paint(IRON); for (const x of [-34, 34]) for (const z of [-26, 26]) m.bar(V(x, 60, z), V(x * 0.8, -30, z * 0.8), 4); for (const x of [-30, 30]) m.at(x, 0, 0, () => m.turned([[0, 3], [30, 3], [30, -3], [0, -3]], 24), 0, 0, Math.PI / 2); m.paint([0.35, 0.26, 0.16]).at(0, 0, 0, () => m.turned([[20, 28], [22, 0], [20, -28]], 24, 0.03, 40), 0, 0, Math.PI / 2); m.paint([1, 0.3, 0.12], 5); for (const x of [-34, 34]) m.at(x, -34, 26, () => m.box(5, 5, 5)); });
    }
    return m;
  }
  private house(m: Mold, r: Rng, x: number, y: number, z: number, ry: number, w: number, h: number, d: number) {
    m.at(x, y, z, () => {
      m.paint(r.pick(WALLS)).at(0, h / 2, 0, () => m.box(w, h, d)); const e = h * 0.16 + 7; m.paint(r.pick(ROOFS));
      const a = m.vert(-w * 0.56, h - 1, d * 0.58, 0, 0.7, 0.7), b = m.vert(w * 0.56, h - 1, d * 0.58, 0, 0.7, 0.7), c = m.vert(w * 0.5, h + e, 0, 0, 0.7, 0.7), f = m.vert(-w * 0.5, h + e, 0, 0, 0.7, 0.7), a2 = m.vert(-w * 0.56, h - 1, -d * 0.58, 0, 0.7, -0.7), b2 = m.vert(w * 0.56, h - 1, -d * 0.58, 0, 0.7, -0.7), c2 = m.vert(w * 0.5, h + e, 0, 0, 0.7, -0.7), f2 = m.vert(-w * 0.5, h + e, 0, 0, 0.7, -0.7);
      m.i.push(a, b, c, a, c, f, b2, a2, f2, b2, f2, c2, b, b2, c, a2, a, f);
      if (r.chance(0.5)) m.paint([0.3, 0.16, 0.12]).at(w * 0.28, h + e * 0.7, d * 0.18, () => m.box(3, 12, 3));
      const tall = Math.max(1, Math.floor(h / 13)); for (let k = 0; k < tall; k++) for (const s of [-1, 1]) for (const q of [-0.26, 0.26]) { if (r.chance(0.3)) continue; const lit = r.chance(0.75), o = m.count; m.paint(lit ? WARM : [0.05, 0.06, 0.07], lit ? r.range(1.2, 3.2) : 0); const y0 = 4 + k * 13, zz = s * (d / 2 + 0.25); for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) m.vert(q * w + i * 2, y0 + j * 5.4, zz, 0, 0, s); m.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    }, ry);
  }
  private q = new THREE.Quaternion(); private z = V(0, 0, 1);
  update(t: number, near: boolean) { if (!near) return; this.spin.forEach((f, i) => this.fans.set(i, f.at, f.r, this.q.setFromAxisAngle(this.z, t * f.w).premultiply(f.q))); this.life(); this.fans.send(); }
  private life() { for (let i = 0; i < this.spin.length; i++) this.fans.life[i * 4 + 2] = 1; }
  /** Metres from a place, town axes, to anything solid. */
  gap(p: V3) {
    let g = Infinity; if (p.lengthSq() > 2200 * 2200) return p.length() - 1500;
    for (const b of this.bergs) {
      const x = p.x - b.at.x, y = p.y - b.at.y, z = p.z - b.at.z, h = Math.hypot(x, z), dy = y - b.lift; g = Math.min(g, Math.hypot(h, dy < 0 ? dy * 0.86 : dy) - b.bag * 1.02);
      const q = b === this.bergs[0] ? 200 : 45, a = Math.max(h - b.deck, Math.abs(y + q - 22) - q - 22); g = Math.min(g, a > 0 ? a : Math.max(a, -60));
    }
    return g;
  }
  dispose() { for (const b of this.bin) b.dispose(); this.fans?.dispose(); }
}

/** Where the cable goes: straight down out of the winch, over into the jet, and round with it as far as it still reaches. `s` metres along. */
export const CABLE_TURN = -30.2e3, CABLE_DROP = TOWN_Y - 330 - CABLE_TURN;
const BEND = 5200, ROUND = 16e3 * (CABLE_ROUND - 0.16);
export const CABLE_LONG = CABLE_DROP + BEND + ROUND;
export function cableAt(s: number, t: number, out: V3): V3 {
  if (s <= CABLE_DROP) return out.set(Math.sin(s / 2600 + t * 0.24) * Math.min(1, s / 5000) * 70, TOWN_Y - 330 - s, Math.sin(s / 1900 + t * 0.31) * Math.min(1, s / 5000) * 60);
  if (s <= CABLE_DROP + BEND) { const k = (s - CABLE_DROP) / BEND, e = jetAt(0.16); return out.set(e[0] * k * k + Math.sin(CABLE_DROP / 2600 + t * 0.24) * 70 * (1 - k), CABLE_TURN - 2800 * (2 * k - k * k), e[2] * k * k); }
  const a = 0.16 + (s - CABLE_DROP - BEND) / 16e3, p = jetAt(a), k = Math.min(1, (a - 0.16) / 0.3), w = Math.sin(s / 700 - t * 5) * 110 * k, h = Math.sin(s / 930 - t * 4.1) * 90 * k; return out.set(p[0] + Math.cos(a) * w, p[1] + h, p[2] - Math.sin(a) * w);
}
/** The town's cable, with a lamp every so often. Only what is near is drawn, and it moves up the cable with whoever is following it. */
export class Cable {
  readonly mesh: THREE.Mesh; private g: THREE.BufferGeometry; private pos: Float32Array; private nor: Float32Array; private bin: { dispose(): void }[]; readonly lamps: V3[] = Array.from({ length: Math.floor(CABLE_LONG / 420) }, () => V());
  static readonly N = 150;
  constructor(shared: SkinShared) {
    const n = Cable.N, m = new Mold(); m.paint([0.34, 0.27, 0.18]); m.rope(Array.from({ length: n + 1 }, (_, i) => V(0, -i, 0)), () => 1, 6); this.g = m.done(); this.pos = this.g.attributes.position!.array as Float32Array; this.nor = this.g.attributes.normal!.array as Float32Array;
    const mat = skin(shared, { paint: 'col *= 0.7 + 0.5 * step(0.5, fract((atan(vN.z, vN.x) + vP.y * 0.1) * 0.95));' }); this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.bin = [mat, this.g];
  }
  /** Metres along it nearest to a place, roughly. */
  near(p: V3) { if (p.y > CABLE_TURN) return Math.max(0, TOWN_Y - 330 - p.y); const a = Math.atan2(p.z, 16e3 - p.x), k = CABLE_DROP + BEND + (Math.max(a, 0) - 0.16) * 16e3; return Math.min(CABLE_LONG, Math.max(CABLE_DROP, k)); }
  private a = V(); private b = V(); private c = V(); private u = V(); private w = V();
  update(t: number, me: V3) {
    const mid = this.near(me), n = Cable.N, step = 60, s0 = Math.max(0, Math.min(CABLE_LONG - n * step, mid - (n / 2) * step)), { a, b, c, u, w } = this;
    for (let i = 0; i <= n; i++) { const s = s0 + i * step; cableAt(s, t, a); cableAt(s + 30, t, b); c.copy(b).sub(a).normalize(); u.set(0, 0, 1).cross(c).normalize(); w.crossVectors(c, u); for (let j = 0; j <= 6; j++) { const h = (j / 6) * Math.PI * 2, x = Math.cos(h), y = Math.sin(h), o = (i * 7 + j) * 3; const nx = u.x * x + w.x * y, ny = u.y * x + w.y * y, nz = u.z * x + w.z * y, r = 4.5; this.nor[o] = nx; this.nor[o + 1] = ny; this.nor[o + 2] = nz; this.pos[o] = a.x + nx * r; this.pos[o + 1] = a.y + ny * r; this.pos[o + 2] = a.z + nz * r; } }
    this.g.attributes.position!.needsUpdate = this.g.attributes.normal!.needsUpdate = true;
    this.lamps.forEach((l, i) => cableAt(i * 420 + 200, t, l));
  }
  dispose() { for (const b of this.bin) b.dispose(); }
}
