import * as THREE from 'three';
import { clamp, lerp, smoothstep, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { BED, type DeepPlan } from '../../game/wilds/deep/plan';
import { Crowd, Mold, skin, type SkinShared } from './deep-skin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Metres from nose to tail. It looks along -Z, and is so wide that from close by it is a landscape. */
export const LONG = 2800; const HALF = LONG / 2;
type Key = readonly (readonly [number, number])[];
const curve = (k: Key) => (u: number) => { for (let i = 1; i < k.length; i++) if (u <= k[i]![0]) { const t = clamp((u - k[i - 1]![0]) / (k[i]![0] - k[i - 1]![0]), 0, 1); return lerp(k[i - 1]![1], k[i]![1], t * t * (3 - 2 * t)); } return k[k.length - 1]![1]; };
const wide = curve([[0, 60], [0.02, 210], [0.07, 330], [0.14, 380], [0.26, 470], [0.4, 480], [0.55, 380], [0.7, 210], [0.84, 95], [1, 22]]);
const high = curve([[0, 20], [0.02, 75], [0.07, 120], [0.14, 135], [0.28, 190], [0.42, 180], [0.58, 125], [0.74, 70], [0.88, 38], [1, 12]]);
const deep = curve([[0, 30], [0.02, 95], [0.08, 170], [0.2, 250], [0.34, 260], [0.5, 190], [0.68, 105], [0.84, 52], [1, 12]]);
const uOf = (z: number) => clamp((z + HALF) / LONG, 0, 1);
/** Where the skin is, straight body: `an` 0 is out to the right, a quarter turn up. */
const hide = (u: number, an: number, o: V3) => { const c = Math.cos(an), s = Math.sin(an), e = 0.8, w = wide(u), h = s > 0 ? high(u) : deep(u); return o.set(Math.sign(c) * Math.abs(c) ** e * w, Math.sign(s) * Math.abs(s) ** (s > 0 ? 1.15 : e) * h, u * LONG - HALF); };
export const topAt = (x: number, z: number) => { const u = uOf(z), k = clamp(Math.abs(x) / wide(u), 0, 0.999); return Math.pow(Math.sqrt(1 - Math.pow(k, 2.5)), 1.15) * high(u); };
/** Where the breath comes out, and where the hooks are in it. */
export const BLOWS: readonly V3[] = [-620, -160, 330].map((z) => V(0, topAt(0, z) + 26, z));
export const HOOKS: readonly V3[] = [V(430, 40, -260), V(-440, 34, 60), V(300, 66, 420)];
/** Where the diver's bell came down. */
export const NEST = V(-120, topAt(-120, -330) + 14, -330);

export class Titan {
  readonly group = new THREE.Group(); readonly chains = new THREE.Group(); private body!: THREE.Mesh; private bin: { dispose(): void }[] = []; private u!: Record<'uBeat' | 'uSwim' | 'uGlow' | 'uPulse' | 'uLamp', THREE.IUniform>; private links!: Crowd; private hooks!: Crowd; barge!: THREE.Mesh; bell!: THREE.Mesh; private bellM!: THREE.ShaderMaterial; private bargeM!: THREE.ShaderMaterial; private chainM!: THREE.ShaderMaterial; private hookM!: THREE.ShaderMaterial;
  readonly pos = V(); readonly quat = new THREE.Quaternion(); /** How it swims: a phase, and how much of it there is. */ beat = 0; swim = 0.35; /** How lit up it is. */ glow = 0.5; pulse = -1;
  /** The other end of each chain on the old dredger, in the eye's axes; and each hook still in: 1, or 0 once it is out. */ readonly held = [1, 1, 1]; readonly bargeAt = V(); bargeRoll = 0;
  /** Puts it together a little at a time: there is a great deal of it. */
  *build(shared: SkinShared, plan: DeepPlan, few: boolean): Generator<void> {
    const r = new Rng(plan.seed ^ 0xf100), m = new Mold(), L = plan.lamp, base: Rgb = plan.ice ? [0.12, 0.2, 0.26] : [0.2, 0.13, 0.13], pale: Rgb = [base[0] * 2.3 + 0.1, base[1] * 2.3 + 0.1, base[2] * 2.2 + 0.1];
    const back = (u: number, an: number, o: V3) => { hide(u, an, o); const s = Math.sin(an), k = 16 * Math.sin(u * 90 + 3 * Math.cos(an)) * Math.sin(an * 7) * smoothstep(0.04, 0.12, u) * smoothstep(1, 0.7, u), keel = s > 0 ? 34 * Math.exp(-(((an - Math.PI / 2) / 0.1) ** 2)) * Math.abs(Math.sin(u * 66)) * smoothstep(0.1, 0.16, u) * smoothstep(0.95, 0.7, u) : 0, pleat = s < -0.15 ? -12 * (0.5 + 0.5 * Math.cos(an * 40)) * smoothstep(0.02, 0.06, u) * smoothstep(0.55, 0.3, u) : 0; o.y += (k + keel) * Math.max(s, 0) + pleat * s; o.x += k * 0.4 * Math.cos(an); };
    const nu = few ? 90 : 140, nv = few ? 40 : 64;
    yield* m.weave(nv, nu, (v, u, o) => { back(clamp(u, 0, 1), v * Math.PI * 2, o); }, (v, u) => { const s = Math.sin(v * Math.PI * 2), k = smoothstep(0.1, -0.6, s); m.paint([lerp(base[0], pale[0], k), lerp(base[1], pale[1], k), lerp(base[2], pale[2], k)], 0); m.beat = u; m.sway = 0; }, true);
    // The skirts it swims with, a street wide, which never stop.
    for (const s of [1, -1]) yield* m.weave(few ? 70 : 110, 9, (u, f, o) => { const k = 0.1 + u * 0.72, reach = 470 * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.6 * (1 + 0.05 * Math.sin(u * 70)), g = clamp(f, 0, 1); o.set(s * (wide(k) * 0.97 + reach * f), -14 - 20 * g, k * LONG - HALF + g * g * 210 * u); }, (u, f) => { const rib = Math.cos(u * 220) > 0.55 ? 0.6 : 1; m.paint([lerp(base[0], L[0] * 0.5, f * 0.6) * rib, lerp(base[1], L[1] * 0.5, f * 0.6) * rib, lerp(base[2], L[2] * 0.5, f * 0.6) * rib], f > 0.95 ? 1.6 : 0.05 * f, 0.9); m.sway = f; }, s < 0);
    m.thin = 0; m.sway = 0;
    // Three eyes a side, the front ones largest, under heavy lids.
    for (const s of [1, -1]) for (const [u, an, q] of [[0.052, 0.22, 30], [0.082, 0.1, 21], [0.106, 0.02, 15]] as const) { const p = V(); hide(u, an, p); p.x *= s; m.at(p.x, p.y, p.z, () => { m.paint(pale); m.turned([[q * 0.9, q * 0.25], [q * 1.25, q * 0.1], [q * 1.4, -q * 0.3], [q * 1.2, -q * 0.7]], 18); m.paint([0.01, 0.012, 0.015]).turned([[0, q * 0.62], [q * 0.6, q * 0.45], [q * 0.95, 0], [q * 0.8, -q * 0.5]], 18); m.paint([L[0], L[1], L[2]], 2.6).turned([[q * 0.42, q * 0.575], [q * 0.56, q * 0.51], [q * 0.6, q * 0.47]], 20); }, 0, 0.12, -s * (Math.PI / 2 - 0.25)); }
    // A mouth like the front of an organ, for sieving snow.
    for (let i = 0; i < 46; i++) { yield; const t = (i / 45 - 0.5) * 2, x = t * 270, z = -HALF + 26 + Math.abs(t) ** 2.4 * 190; m.paint([0.75, 0.7, 0.58]).rope([V(x, 6, z), V(x * 0.99, -34, z - 7), V(x * 0.94, -88 + 40 * t * t, z + 10)], (k) => 5.2 * (1 - k * 0.5), 5, 2); }
    // Feelers, with a lamp at the end of each.
    for (const s of [1, -1]) for (const k of [0, 1]) { const p = [V(s * (120 + k * 90), 60, -HALF + 60 + k * 60), V(s * (200 + k * 130), 140 - k * 60, -HALF - 160), V(s * (300 + k * 200), 60 - k * 160, -HALF - 420 + k * 130), V(s * (340 + k * 320), -90 - k * 160, -HALF - 600 + k * 260)]; m.paint(base).rope(p, (t) => 13 * (1 - t) + 3, 7, 6); m.paint([L[0], L[1], L[2]], 7).at(p[3]!.x, p[3]!.y, p[3]!.z, () => m.turned([[0, 26], [18, 12], [20, -6], [0, -22]], 12)); }
    for (const s of [1, -1]) m.paint(base, 0, 0.6).net(2, 26, (u, v, o) => { o.set(s * (12 + v * v * 190) + (u - 0.5) * 60 * (1 - v * 0.8), Math.sin(v * 9 + s) * 24, HALF - 30 + v * 1050); }, (_u, v) => { m.paint([lerp(base[0], L[0], v * 0.7), lerp(base[1], L[1], v * 0.7), lerp(base[2], L[2], v * 0.7)], v * v * 1.4, 0.8); });
    // Portholes of light along the flank.
    m.thin = 0; const p = V(); for (const s of [1, -1]) for (let i = 0; i < 40; i++) { const u = 0.12 + i * 0.019; for (const an of [-0.16, 0.2]) { hide(u, an, p); if (an > 0 && i % 2) continue; m.beat = 10 + u; m.paint([L[0], L[1], L[2]], 3.4).at(p.x * s * 1.004, p.y, p.z, () => m.turned([[0, 8], [7, 4], [8, -4], [0, -8]], 7)); } } m.beat = 0;
    // What grows on a back that has not moved for a hundred years: chimneys, shelves, fans, and the three blowholes among them.
    for (const b of BLOWS) m.paint(pale).at(b.x, b.y - 30, b.z, () => m.turned([[14, 8], [24, 36], [36, 30], [58, 6], [92, -14]], 20, 0.06, 9));
    const spot = (o: V3) => { for (let k = 0; k < 9; k++) { const z = r.range(-HALF * 0.78, HALF * 0.55), x = r.range(-0.82, 0.82) * wide(uOf(z)); o.set(x, topAt(x, z) - 6, z); if (BLOWS.every((b) => b.distanceTo(o) > 115) && NEST.distanceTo(o) > 95) break; } return o; };
    for (let i = 0; i < (few ? 90 : 170); i++) { yield; spot(p); const s = r.range(9, 30) * (r.chance(0.08) ? 2.2 : 1), c = r.pick([[0.42, 0.3, 0.26], [0.3, 0.36, 0.34], [0.5, 0.44, 0.34]] as const) as unknown as Rgb; m.paint(c).at(p.x, p.y, p.z, () => { const n = r.int(1, 4); for (let k = 0; k < n; k++) m.at(k * s * 0.8, 0, (k % 2) * s * 0.7, () => { m.paint(c).turned([[s * 0.22, s * 1.4], [s * 0.4, s * 1.7], [s * 0.46, s * 1.2], [s * 0.6, s * 0.3], [s * 0.9, -s * 0.3]], 9, 0.12, 6); if (r.chance(0.4)) m.paint([L[0], L[1], L[2]], 1.3).turned([[0, s * 1.5], [s * 0.24, s * 1.42]], 7); }, 0, r.range(-0.25, 0.25), r.range(-0.25, 0.25), 1 - k * 0.2); }, r.range(0, 6)); }
    for (let i = 0; i < 40; i++) { yield; spot(p); const s = r.range(26, 74); m.at(p.x, p.y, p.z, () => m.net(10, 5, (u, v, o) => { const an = (u - 0.5) * 2.2; o.set(Math.sin(an) * v * s, Math.cos(an) * v * s, Math.sin(u * 20) * 2.5 * v); }, (_u, v) => m.paint([lerp(base[0], L[0] * 0.8, v), lerp(base[1], L[1] * 0.8, v), lerp(base[2], L[2] * 0.8, v)], 0.22 * v, 0.9)), r.range(0, 6)); } m.thin = 0;
    // And everything that ever fell, set down tidily: hulls, a lighthouse buoy, a piano-sized probe or six.
    for (let i = 0; i < 9; i++) { yield; spot(p); const s = r.range(0.7, 1.7), rust = r.pick([[0.3, 0.13, 0.07], [0.2, 0.21, 0.2], [0.34, 0.27, 0.13]] as const) as unknown as Rgb; m.at(p.x, p.y + 10 * s, p.z, () => { m.paint(rust); m.at(0, 0, 0, () => m.turned([[0, 74], [11, 62], [17, 30], [17, -30], [13, -58], [15, -66], [0, -66]], 12, 0.04, 6), 0, Math.PI / 2); m.at(26, 3, 14, () => m.box(38, 3, 30)); m.at(-26, 6, 14, () => m.box(38, 3, 24), 0, 0, 0.4); m.paint([rust[0] * 0.5, rust[1] * 0.5, rust[2] * 0.5]).at(0, 17, -24, () => m.box(12, 9, 20)); if (i % 3 === 0) m.paint([1, 0.4, 0.15], 2.5).at(0, 24, -24, () => m.box(3, 3, 3)); }, r.range(0, 6), r.range(-0.2, 0.2), r.range(-0.4, 0.4), s); }
    yield;
    this.u = { uBeat: { value: 0 }, uSwim: { value: 0.3 }, uGlow: { value: 0.5 }, uPulse: { value: -1 }, uLamp: { value: new THREE.Color(...L) } };
    const mat = skin(shared, { both: true, uniforms: this.u, pars: 'uniform float uBeat, uSwim;', fragPars: 'uniform float uGlow, uPulse; uniform vec3 uLamp;',
      bend: `float u = clamp((p.z + ${HALF.toFixed(1)}) / ${LONG.toFixed(1)}, 0.0, 1.5), f = aSway.x; p.y += sin(uBeat - u * 4.6) * (26.0 + 190.0 * u * u) * uSwim; p.x += sin(uBeat * 0.5 - u * 3.0) * 120.0 * u * u * uSwim;
        if (f > 0.0) { float w = uBeat * 1.7 - u * 26.0; p.y += (sin(w) * 78.0 * f + 60.0 * f * f) * (0.35 + 0.65 * uSwim); n = normalize(n + vec3(0.0, 0.0, cos(w) * 0.9 * f)); } if (aSway.y > 9.0) vLit *= 0.35 + 1.3 * pow(0.5 + 0.5 * sin(uBeat * 1.3 - aSway.y * 26.0), 3.0);`,
      paint: `{ vec3 q = vM / 210.0; float a = textureLod(uVol, q, 0.0).r, b1 = textureLod(uVol, q * 3.7, 0.0).g, e = textureLod(uVol, q * 0.45 + 0.2, 0.0).b; col *= 0.5 + 0.55 * a + 0.5 * b1; wet = 0.35;
          float line = abs(e - 0.5) * 34.0, thin = abs(textureLod(uVol, q * 0.9 + 0.7, 0.0).b - 0.5) * 46.0, top = smoothstep(-0.2, 0.5, n.y), run = 0.5 + 0.5 * sin(vM.z * 0.006 + uTime * 1.1);
          float vein = exp(-line * line) + 0.55 * exp(-thin * thin); own += uLamp * vein * uGlow * (0.16 + 0.5 * run) * (0.35 + 0.65 * top) * (1.0 - vThin * 0.6);
          if (uPulse >= 0.0) { float d = (vM.z + ${HALF.toFixed(1)} - uPulse) / 190.0; own += uLamp * exp(-d * d) * (0.4 + 2.4 * vein); } }` });
    const g = m.done(); this.body = new THREE.Mesh(g, mat); this.body.frustumCulled = false; this.group.add(this.body); this.bin.push(g, mat);
    yield;
    // The hooks, each with a winch that still shoots at whatever comes to see to it.
    const h = new Mold(), rust: Rgb = [0.34, 0.14, 0.07]; h.paint(rust); h.box(60, 34, 60); h.paint([0.12, 0.11, 0.11]).at(0, 24, 0, () => h.turned([[0, 22], [16, 18], [22, 4], [26, -8]], 14)); h.paint([0.07, 0.07, 0.08]); for (const x of [-7, 7]) h.at(x, 34, -22, () => h.box(6, 6, 46)); h.paint(rust); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) h.rope([V(x * 26, 0, z * 26), V(x * 54, 14, z * 54), V(x * 70, -16, z * 70), V(x * 62, -46, z * 62)], (t) => 8 * (1 - t * 0.7), 6, 3); h.paint([1, 0.12, 0.05], 8); for (const x of [-22, 22]) h.at(x, 22, 22, () => h.box(7, 7, 7));
    this.hookM = skin(shared, { many: true }); this.hooks = new Crowd(h, this.hookM, 3); this.bin.push(this.hookM);
    yield;
    const k = new Mold(); k.paint([0.17, 0.1, 0.07]); k.rope(Array.from({ length: 13 }, (_, i) => { const an = (i / 12) * Math.PI * 2; return V(Math.cos(an) * 13, Math.sin(an) * 25, 0); }), () => 5, 6, 1);
    this.chainM = skin(shared, { many: true, paint: 'col *= 0.7 + 0.8 * textureLod(uVol, vP / 40.0, 0.0).g;' }); this.links = new Crowd(k, this.chainM, 3 * 72); this.bin.push(this.chainM); this.chains.add(this.links.mesh, this.hooks.mesh);
    yield;
    // The dredger: a works on its side, half in the fire, that let its anchors go and never got them back.
    const d = new Mold(); d.paint(rust); d.box(320, 90, 900); d.paint([0.14, 0.12, 0.11]); d.at(0, 70, 260, () => d.box(220, 90, 240)); d.at(0, 120, 320, () => d.box(120, 70, 90)); for (let i = 0; i < 5; i++) d.at(-90 + (i % 2) * 180, 100, -330 + i * 110, () => { d.paint(rust).turned([[14, 120], [22, 100], [26, -20], [40, -50]], 12); }); d.paint([0.2, 0.12, 0.08]); for (const s of [-1, 1]) { d.bar(V(s * 120, 40, -120), V(s * 200, 300, -300), 10); d.bar(V(s * 200, 300, -300), V(s * 60, 230, -520), 8); } d.paint([1, 0.42, 0.12], 3); for (let i = 0; i < 26; i++) { if (i % 4 === 1) continue; d.at(161, 10, -400 + i * 32, () => d.box(3, 9, 14)); d.at(-161, 10, -400 + i * 32, () => d.box(3, 9, 14)); }
    this.bargeM = skin(shared, { paint: 'col *= 0.5 + 0.9 * textureLod(uVol, vM / 90.0, 0.0).r;' }); const dg = d.done(); this.barge = new THREE.Mesh(dg, this.bargeM); this.barge.frustumCulled = false; this.chains.add(this.barge); this.bin.push(dg, this.bargeM);
    yield;
    // The diver's bell, which is a bell.
    const e = new Mold(), brass: Rgb = [0.62, 0.36, 0.1]; e.paint(brass); e.turned([[0, 17], [6, 16], [9, 12], [11, 2], [13, -9], [17, -14], [16, -15], [0, -15]], 24); e.at(0, 19, 0, () => e.turned([[1.5, 5], [4, 3], [4, -2], [1.5, -4]], 10)); e.paint([1, 0.72, 0.35], 7); for (let i = 0; i < 6; i++) { const an = (i / 6) * 6.283; e.at(Math.cos(an) * 10.6, 1, Math.sin(an) * 10.6, () => e.turned([[0, 2.4], [2.2, 1.4], [2.4, -1.4], [0, -2.4]], 8)); } e.paint([1, 0.2, 0.1], 9).at(0, 26, 0, () => e.box(2, 2, 2));
    this.bellM = skin(shared, {}); const eg = e.done(); this.bell = new THREE.Mesh(eg, this.bellM); this.bell.frustumCulled = false; this.bin.push(eg, this.bellM);
  }
  /** A place on the straight body, as it lies just now: the eye's axes. */
  place(l: V3, out: V3, f = 0) { const u = clamp((l.z + HALF) / LONG, 0, 1.5), s = this.swim; out.copy(l); out.y += Math.sin(this.beat - u * 4.6) * (26 + 190 * u * u) * s; out.x += Math.sin(this.beat * 0.5 - u * 3) * 120 * u * u * s; void f; return out.applyQuaternion(this.quat).add(this.pos); }
  private l = V(); private i = new THREE.Quaternion();
  unplace(p: V3, out: V3) { out.copy(p).sub(this.pos).applyQuaternion(this.i.copy(this.quat).invert()); const u = clamp((out.z + HALF) / LONG, 0, 1.5), s = this.swim; out.y -= Math.sin(this.beat - u * 4.6) * (26 + 190 * u * u) * s; out.x -= Math.sin(this.beat * 0.5 - u * 3) * 120 * u * u * s; return out; }
  /** Metres from a place, the eye's axes, to its hide. */
  gap(p: V3) { const d = p.distanceTo(this.pos); if (d > 3200) return d - 2400; const l = this.unplace(p, this.l), u = uOf(l.z), z = Math.max(Math.abs(l.z) - HALF, 0), w = wide(u) + 8, h = (l.y > 0 ? high(u) : deep(u)) + 8, k = Math.hypot(l.x / w, l.y / h), g = k < 1e-3 ? -h : (k - 1) * Math.hypot(l.x, l.y) / k; return z > 0 ? Math.hypot(Math.max(g, 0), z) : g; }
  private m = new THREE.Matrix4(); private a = V(); private b = V(); private c = V(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private one = V(1, 1, 1);
  readonly hookAt = [V(), V(), V()];
  /** Gun of each hook looks at `me`. `falls` is how far each let-go chain has dropped. */
  update(me: V3, falls: readonly number[]) {
    const u = this.u; u.uBeat.value = this.beat; u.uSwim.value = this.swim; u.uGlow.value = this.glow; u.uPulse.value = this.pulse;
    this.group.position.copy(this.pos); this.group.quaternion.copy(this.quat); (this.body.material as THREE.ShaderMaterial).uniforms.uHome!.value.copy(this.m.compose(this.pos, this.quat, this.one));
    if (!this.chains.visible) return; const { a, b, c, q, q2 } = this;
    this.barge.position.copy(this.bargeAt); this.barge.quaternion.setFromEuler(new THREE.Euler(0.12, 0.7, this.bargeRoll)); this.bargeM.uniforms.uHome!.value.compose(this.barge.position, this.barge.quaternion, this.one);
    let n = 0; for (let k = 0; k < 3; k++) {
      this.place(HOOKS[k]!, a); this.hookAt[k]!.copy(a); const on = this.held[k]! > 0; if (!on) a.y -= falls[k]!; q.copy(this.quat); b.copy(me).sub(a); if (on) { b.applyQuaternion(q2.copy(this.quat).invert()); q.multiply(q2.setFromAxisAngle(c.set(0, 1, 0), Math.atan2(-b.x, -b.z))); }
      this.hooks.set(k, a, a.y < BED - 3000 ? 0 : 1.15, q); this.hooks.life[k * 4 + 2] = on ? 1 : 0; b.set((k - 1) * 110, 40, -200 + k * 230).applyQuaternion(this.barge.quaternion).add(this.bargeAt); c.copy(b).sub(a); const len = c.length(); c.divideScalar(Math.max(len, 1)); q.setFromUnitVectors(this.one.set(0, 1, 0), c); this.one.set(1, 1, 1);
      for (let i = 0; i < 72; i++) { const t = (i + 0.5) / 72, sag = (on ? 60 : 900) * Math.sin(t * Math.PI); b.copy(a).addScaledVector(c, t * len); b.y -= sag; b.x += Math.sin(t * 21 + this.beat) * 10; this.links.set(n++, b, len / 72 / 38, q2.copy(q).multiply(this.q90[i % 2]!)); }
    }
    this.links.send(); this.hooks.send();
  }
  private q90 = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2)];
  hang(p: V3, q: THREE.Quaternion) { this.bell.position.copy(p); this.bell.quaternion.copy(q); this.bellM.uniforms.uHome!.value.compose(p, q, this.one); }
  dispose() { for (const b of this.bin) b.dispose(); this.links?.dispose(); this.hooks?.dispose(); }
}
