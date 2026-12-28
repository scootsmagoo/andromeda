import * as THREE from 'three';
import { TAU, clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import { BLANKETS, type Build, type Tack } from '../universe/beasts';
import { FLYER_COLOR, FLYER_RIG, FLYER_SUN, flyerFlesh, flyerMesh, type AirSpec } from './life-air';
import { BEAST_RIG, beastSkin, beastUniforms } from './life-beast';
import { Mat, buildBeast, type Beast } from './life-body';
import type { P3 } from './life-mesh';
import { SKIN_GLOW, SKIN_NORMAL, SKIN_PARS, SKIN_ROUGH } from './life-skin';
import { patchLit, type LitUniforms } from './lit';
import { TACK_COLOR, TACK_PARS, lampAt, padOf, sew, type Frame } from './tack';
import type { World } from './world';

/**
 * One particular animal, up close: the same flesh the wildlife is made of, but drawn by itself, able to go faster than a herd ever
 * does, and with somewhere to sit. Its axes are the wildlife's: +Z is the nose, +Y is up, and the origin is on the ground between the
 * feet (or, for something with wings, in the middle of it).
 */

// At a gallop the wild ones hurry their feet. One that is going somewhere takes longer strides and spends less of each on the ground.
const RIG = BEAST_RIG.replace('uniform float uTime;', 'uniform float uTime; uniform float uBeta;').replace('beta = mix(0.63, 0.36, g)', 'beta = min(mix(0.63, 0.36, g), uBeta)');
// On foot a flyer walks like something that would sooner not.
const WINGS = FLYER_RIG.replace('uniform float uTime;', 'uniform float uTime; uniform vec4 uStep;')
  .replace('float k = 1.0 - fold; p.z', 'float k = 1.0 - fold; p.z += uStep.y * (-0.06 - p.y) * sin(uStep.x * 6.28318 + (p.x > 0.0 ? 0.0 : 3.14159)); p.y += uStep.y * 0.35 * smoothstep(-0.05, -0.2, p.y) * max(0.0, cos(uStep.x * 6.28318 + (p.x > 0.0 ? 0.0 : 3.14159))); p.z');

const SLICES = 30, ROUND = 40;
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), mt = new THREE.Matrix4();
const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(4), 4).setUsage(THREE.DynamicDrawUsage);

/** Body and tack share their pose, and throwing one away must not take that from the other. */
const shed = (m: THREE.InstancedMesh) => { for (const k of ['aPose', 'aMood', 'aSlope']) m.geometry.deleteAttribute(k); m.geometry.dispose(); m.dispose(); };

/** Everything about how it is holding itself. Whoever moves it writes these; `Steed.update` passes them on. */
export class Bearing {
  /** Turns of the legs, and how long each stride is in body units. */ phase = 0; stride = 0; /** 0 walking to 1 flat out. */ gait = 0;
  /** Head down to the ground; sunk down, 1 is lying; legs gathered up; head round to its left; head up. */ graze = 0; crouch = 0; fold = 0; yaw = 0; up = 0;
  /** How the ground rises, to its left and ahead. */ left = 0; ahead = 0;
  /** Wings: where in the beat, how hard, and how far shut. */ beat = 0; amp = 0; shut = 1; /** Steps on foot. */ pace = 0;
}

/** The hide, felt out once all over the part that matters, so that a saddler does not have to ask the flesh ten thousand times. */
class Hide {
  private r = new Float32Array((SLICES + 1) * ROUND);
  constructor(readonly z0: number, readonly z1: number, readonly axis: (z: number) => number) {}
  *feel(hit: (o: P3, d: P3) => P3): Generator<void, void> {
    for (let i = 0; i <= SLICES; i++) {
      const z = lerp(this.z0, this.z1, i / SLICES), y = this.axis(z);
      for (let j = 0; j < ROUND; j++) { const a = (j / ROUND) * TAU, p = hit([0, y, z], [Math.sin(a), Math.cos(a), 0]); this.r[i * ROUND + j] = Math.hypot(p[0], p[1] - y); }
      yield;
    }
  }
  at(z: number, a: number) {
    const u = clamp((z - this.z0) / (this.z1 - this.z0), 0, 1) * SLICES, i = Math.min(SLICES - 1, Math.floor(u)), f = u - i, w = ((((a / TAU) % 1) + 1) % 1) * ROUND, j = Math.floor(w) % ROUND, g = w - Math.floor(w), k = (j + 1) % ROUND, r = this.r;
    return lerp(lerp(r[i * ROUND + j]!, r[i * ROUND + k]!, g), lerp(r[(i + 1) * ROUND + j]!, r[(i + 1) * ROUND + k]!, g), f);
  }
}

export class Steed {
  /** Put this where the animal is: its scale is seen to here. */
  readonly group = new THREE.Group();
  readonly bear = new Bearing();
  readonly air: AirSpec | null;
  readonly beast: Beast | null;
  /** Metres from the ground to where the origin is: nothing for a walker. */
  readonly stand: number;
  /** Has a body to look at yet. */ ready = false;
  private frame: Frame | null = null;
  private hide!: Hide;
  private seatY = 0; private seatZ = 0; private tackTop = 0;
  /** Metres from the middle of its back to where it starts going down, and whether that is too far to sit astride. */ half = 0.25; broad = false;
  private coat: THREE.Material; private depth: THREE.Material; private leather: THREE.Material;
  private pose = attr(); private mood = attr(); private slope = attr();
  private beta = { value: 1 }; private walk = { value: new THREE.Vector4() }; private clothA = { value: new THREE.Color() }; private clothB = { value: new THREE.Color() };
  private body: THREE.InstancedMesh | null = null; private gear: THREE.InstancedMesh | null = null;
  private wants: Tack | null = null; private hasLamp = false; private dead = false;
  private gu: THREE.Vector4; private mu: THREE.Vector4;

  /** `mesh`: the flesh, if somebody has grown it already. It is copied, not taken. */
  constructor(world: World, lit: LitUniforms, time: { value: number }, build: Build, readonly size: number, private ph: number, private shade: number, readonly fresh: THREE.BufferGeometry | null = null) {
    const detail = world.tex.detail, key = build.kind === 'air' ? 'steed-air' : 'steed';
    let rig: Record<string, THREE.IUniform>, vert: string;
    if (build.kind === 'ground') {
      const s = build.spec, b = this.beast = buildBeast(s.g, s.seed);
      this.air = null; this.stand = 0;
      rig = { ...beastUniforms(b, time), uBeta: this.beta }; vert = RIG;
      // The ones that go sideways have been asked, as a favour, not to.
      if (s.g.leg === 'arch') (rig.uMove!.value as THREE.Vector4).z = 0;
      this.coat = beastSkin(b, s.dress, size, lit, detail, rig, { rig: RIG, key });
      this.gu = rig.uGait!.value as THREE.Vector4; this.mu = rig.uMove!.value as THREE.Vector4;
    } else {
      const s = this.air = build.spec, sh = s.shape, c = (v: readonly [number, number, number]) => ({ value: new THREE.Color(...v) });
      this.beast = null; this.stand = 0.27 * size; this.gu = this.mu = new THREE.Vector4();
      rig = { uTime: time, uStep: this.walk, uWing: { value: new THREE.Vector4(sh.span, 0, sh.kind === 'feather' ? 1 : 1.6, 0) } }; vert = WINGS;
      this.coat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), lit, {
        key, uniforms: { ...rig, uDetail: { value: detail }, uCA: c(s.coat.a), uCB: c(s.coat.b), uCC: c(s.coat.belly), uGlowC: c(s.coat.glow), uSkin: { value: 2.4 }, uMark: { value: new THREE.Vector4(s.pattern, s.pattern > 0.5 ? 0 : 1, s.glow, 0) } },
        vertPars: WINGS, vertNormal: 'vec3 rp = position; rig(rp, objectNormal);', vertBegin: 'transformed = rp;', fragPars: `${SKIN_PARS}float skSun;`, color: FLYER_COLOR, normal: SKIN_NORMAL, rough: SKIN_ROUGH, emissive: SKIN_GLOW + FLYER_SUN,
      });
    }
    this.leather = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), lit, {
      key: `${key}-tack`, uniforms: { ...rig, uDetail: { value: detail }, uClothA: this.clothA, uClothB: this.clothB },
      vertPars: `${vert}\nattribute vec4 aTack; varying vec4 vT; varying vec3 vW;`, vertNormal: 'vec3 rp = position; vT = aTack; vW = position; rig(rp, objectNormal);', vertBegin: 'transformed = rp;',
      fragPars: TACK_PARS, color: TACK_COLOR, rough: 'roughnessFactor = tkRough; ', emissive: 'metalnessFactor = tkMetal; totalEmissiveRadiance += tkGlow * vec3(1.0, 0.56, 0.2) * 2.2;',
    });
    const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, rig);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; rig(transformed, dn);');
    };
    m.customProgramCacheKey = () => `${key}-depth`;
    this.depth = m;
    this.group.visible = false;
  }

  /** Grows it, a little at a time. Give this to a `SlowWork`. */
  *grow(): Generator<void, void> {
    let g: THREE.BufferGeometry;
    if (this.fresh) { g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aRig', 'aBit', 'aWing', 'aMat']) { const a = this.fresh.getAttribute(k); if (a) g.setAttribute(k, a.clone()); } g.setIndex(this.fresh.index!.clone()); }
    else g = this.beast ? yield* this.beast.near(1) : yield* flyerMesh(this.air!.shape, 1);
    if (this.dead) return g.dispose();
    const b = this.beast;
    if (b) {
      const n = b.legs.length, row = (i: number) => (b.legs[i * 2]!.hip[1] + b.legs[i * 2]!.hip[1]) / 2, T = b.g.T, L = b.g.rows > 1 ? row(n / 2 - 1) : 0, F = row(0), lie = b.g.leg === 'arch' ? 0.02 : 0.12;
      const axis = (z: number) => lerp(b.g.rows > 1 ? L + b.g.rump[1] * lie * 1.6 : F + b.g.chest[1] * 0.19, F + b.g.chest[1] * lie * 1.6, saturate(z / T + 0.5));
      const reach = Math.min(T * 0.62, 1.35 / this.size);
      this.hide = new Hide(-reach, reach, axis);
      yield* this.hide.feel((o, d) => b.hide(o, d));
    } else {
      const f = flyerFlesh(this.air!.shape), hit = (o: P3, d: P3): P3 => { let a = 0, e = 0.01; while (e < 0.6 && f(o[0] + d[0] * e, o[1] + d[1] * e, o[2] + d[2] * e) < 0) { a = e; e += 0.012; } for (let i = 0; i < 7; i++) { const c = (a + e) / 2; if (f(o[0] + d[0] * c, o[1] + d[1] * c, o[2] + d[2] * c) < 0) a = c; else e = c; } return [o[0] + d[0] * a, o[1] + d[1] * a, o[2] + d[2] * a]; };
      this.hide = new Hide(-0.2, 0.3, (z) => (z > 0.16 ? 0.02 + (z - 0.16) * 0.2 : 0));
      yield* this.hide.feel(hit);
    }
    if (this.dead) return g.dispose();
    this.sitting();
    if (b) this.shear(g);
    this.body = this.instance(g, this.coat, b ? 1 : 0.5);
    this.ready = true;
    if (this.wants) this.dress(this.wants);
  }

  /** Finds the best place on it to sit: low, near the shoulders, and not on the hump. */
  private sitting() {
    const b = this.beast, H = this.hide, m = this.size, top = (z: number) => H.axis(z) + H.at(z, 0);
    let z = 0.13;
    if (b) {
      const T = b.g.T, want = b.g.dome > 0 ? 0 : b.g.rows > 1 ? T * 0.06 : -0.04, room = b.g.dome > 0 ? 0 : T * 0.2;
      let best = Infinity; z = want;
      for (let k = -8; k <= 8; k++) { const q = want + (k / 8) * room, c = top(q) + Math.abs(q - want) * 0.22 + Math.abs(top(q + 0.12) - top(q - 0.12)) * 0.12; if (c < best) { best = c; z = q; } }
    }
    this.seatZ = z; this.seatY = top(z);
    let w = 0;
    for (let a = 0.7; a < 1.9; a += 0.12) w = Math.max(w, Math.sin(a) * H.at(z, a));
    this.half = w * m; this.broad = this.half > 0.47;
    this.frame = { hide: (o, d) => { const a = Math.atan2(d[0], d[1]), r = H.at(o[2], a); return [Math.sin(a) * r, H.axis(o[2]) + Math.cos(a) * r, o[2]]; }, axis: H.axis, size: m, seat: z, half: this.half, broad: this.broad, wings: !b };
  }
  /** Whatever stands up along its back is trimmed where somebody is going to sit. It grows out again, one supposes. */
  private shear(g: THREE.BufferGeometry) {
    const p = g.getAttribute('position'), rig = g.getAttribute('aRig'), bit = g.getAttribute('aBit'), H = this.hide, m = 1 / this.size, fore = 0.5 * m, back = 0.75 * m;
    for (let i = 0; i < p.count; i++) {
      const k = Math.floor(bit.getW(i) + 0.5);
      if ((k !== Mat.Horn && k !== Mat.Hair && k !== Mat.Show) || bit.getX(i) > 0.45 || bit.getY(i) > 0.01 || rig.getZ(i) > 0.01) continue;
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = z - this.seatZ, c = H.axis(z), r = Math.hypot(x, y - c), r0 = H.at(z, Math.atan2(x, y - c));
      const cut = smoothstep(fore, fore * 0.6, d) * smoothstep(-back, -back * 0.7, d);
      if (cut < 0.01 || r < r0) continue;
      const f = lerp(r, r0 - 0.012 + (r - r0) * 0.05, cut) / r;
      p.setXYZ(i, x * f, c + (y - c) * f, z);
    }
  }
  private instance(g: THREE.BufferGeometry, mat: THREE.Material, rough: number) {
    g.setAttribute('aPose', this.pose); g.setAttribute('aMood', this.mood); g.setAttribute('aSlope', this.slope);
    const q = new THREE.InstancedMesh(g, mat, 1);
    q.setMatrixAt(0, mt.identity()); q.frustumCulled = false; q.castShadow = rough > 0; q.receiveShadow = true; q.customDepthMaterial = this.depth;
    q.scale.setScalar(this.size);
    this.group.add(q);
    return q;
  }

  /** Puts its things on, or takes them off. */
  dress(t: Tack) {
    this.wants = { ...t };
    if (!this.frame) return;
    if (this.gear) { this.group.remove(this.gear); shed(this.gear); this.gear = null; }
    const c = BLANKETS[t.blanket] ?? BLANKETS[4]!;
    this.clothA.value.setRGB(...c.a); this.clothB.value.setRGB(...c.b);
    const g = sew(this.frame, t);
    if (g) this.gear = this.instance(g, this.leather, 1);
    this.tackTop = padOf(t); this.hasLamp = t.lamp;
  }

  /** Where the shader will have put something on the trunk: `p` in body units, turned in place. */
  private flex(p: THREE.Vector3) {
    const b = this.bear;
    if (!this.beast) { p.y -= b.amp * 0.035 * Math.sin(b.beat * TAU - 0.4) * (1 - b.shut); return p; }
    const ph = b.phase * TAU, G = this.gu, U = this.mu, mv = Math.min(1, b.stride * 1.7), g = b.gait * mv, w = mv - g, x = p.x, z = p.z;
    p.y -= G.w * b.graze * smoothstep(-0.45, 0.55, z);
    p.y += g * G.z * (0.13 * Math.sin(ph + 0.6) * z + 0.1 * Math.cos(ph + 0.4) * (0.22 - z * z)) + g * G.y * 2.6 * Math.sin(ph + 3.6);
    p.y += w * G.y * Math.cos(ph * 2 + 0.7);
    p.x += w * G.y * 1.2 * Math.sin(ph) + mv * U.y * Math.sin(ph + z * 2.4) * (Math.abs(z) + 0.08);
    p.y -= b.crouch * G.x;
    p.y += b.ahead * z * 0.88 + b.left * x * 0.5 - 0.05 * (b.left * b.left + b.ahead * b.ahead);
    return p;
  }
  /** Where to sit, in the group's axes, metres, and which way is forwards and up there: +Z the nose. */
  seat(out: THREE.Vector3, turn: THREE.Quaternion) {
    const m = 1 / this.size;
    this.flex(out.set(0, this.seatY + this.tackTop * m, this.seatZ));
    this.flex(va.set(0, this.seatY, this.seatZ + 0.12)).sub(this.flex(vb.set(0, this.seatY, this.seatZ - 0.12))).normalize();
    this.flex(vc.set(0.1, this.seatY, this.seatZ)).sub(this.flex(vb.set(-0.1, this.seatY, this.seatZ))).normalize();
    vb.crossVectors(va, vc).normalize(); vc.crossVectors(vb, va);
    turn.setFromRotationMatrix(mt.makeBasis(vc, vb, va));
    return out.multiplyScalar(this.size);
  }
  /** Where its lamp hangs, in the group's axes, if it has one. */
  lamp(out: THREE.Vector3): THREE.Vector3 | null { return this.hasLamp && this.frame ? this.flex(out.set(...lampAt(this.frame))).multiplyScalar(this.size) : null; }
  /** Metres from the ground to the top of its back, and from its middle to its nose. */
  get back() { return (this.seatY || (this.beast ? this.beast.g.hip : 0.1)) * this.size + this.stand; }
  get nose() { const b = this.beast; return (b ? b.head.z + b.g.head.long * Math.cos(b.head.tilt) : 0.3 + (this.air?.shape.neck ?? 0) * 0.72) * this.size; }
  get brow() { const b = this.beast; return b ? b.head.y * this.size : (0.32 + (this.air?.shape.neck ?? 0) * 0.35) * this.size; }

  /** `v` metres a second along the ground: keeps the feet where they were put. */
  step(dt: number, v: number, walk: number, gallop: number, spin: number) {
    const b = this.bear, B = this.beast, s = Math.abs(v);
    if (!B) { b.pace += (saturate(s / 2 + Math.abs(spin) * 0.25) - b.pace) * damp(9, dt); this.walk.value.set((this.walk.value.x + dt * (s / (0.42 * this.size) + Math.abs(spin) * 0.5)) % 1024, b.pace * 0.75, 0, 0); return; }
    const leg = Math.max(0.3, B.g.hip * this.size), run = smoothstep(walk * 1.5, lerp(walk, gallop, 0.55), s), arch = B.g.leg === 'arch', low = arch || B.g.leg === 'sprawl';
    // Turns of the legs a second: quicker for the little ones, and never a blur.
    const beat = lerp(0.75, low ? 2.9 : 2.25, Math.pow(saturate(s / gallop), 0.62)) / Math.pow(leg, 0.3), pivot = Math.min(1, Math.abs(spin)) * (1 - Math.min(1, s * 0.8));
    const want = s > 0.12 ? clamp(s / (beat * this.size), 0.16, 9) : pivot > 0.05 ? 0.14 : 0;
    b.stride += (want - b.stride) * damp(want > b.stride ? 7 : 9, dt);
    const f = b.stride > 0.02 && s > 0.12 ? s / (Math.max(b.stride, 0.14) * this.size) : pivot * 1.3;
    b.phase += dt * f * (v < 0 ? -1 : 1);
    b.gait += (run - b.gait) * damp(4, dt);
    this.beta.value = clamp((B.stride * (low ? 0.7 : 0.78)) / Math.max(0.01, b.stride), 0.13, 1);
  }
  /** Which foot is down: a number that goes up by one for every footfall worth hearing. */
  get falls() { return Math.floor(this.bear.phase * (this.beast && this.beast.g.rows > 1 ? (this.bear.gait > 0.6 ? 3 : 4) : 2)); }

  update() {
    const b = this.bear, P = this.pose.array as Float32Array, M = this.mood.array as Float32Array, S = this.slope.array as Float32Array;
    if (this.beast) {
      P[0] = b.phase % 1024; P[1] = b.stride; P[2] = b.graze; P[3] = this.ph;
      M[0] = b.yaw; M[1] = b.crouch; M[2] = b.gait; M[3] = b.fold;
      S[0] = b.left; S[1] = b.ahead; S[2] = b.up; S[3] = this.shade;
      this.mood.needsUpdate = this.slope.needsUpdate = true;
    } else { P[0] = b.beat % 1024; P[1] = b.amp; P[2] = b.shut; P[3] = this.ph; }
    this.pose.needsUpdate = true;
    this.group.visible = this.ready;
  }
  /** Its flesh, for somebody who wants to draw it elsewhere. */
  get flesh(): THREE.BufferGeometry | null { return this.body?.geometry ?? null; }
  dispose() {
    this.dead = true;
    for (const m of [this.body, this.gear]) if (m) shed(m);
    for (const m of [this.coat, this.depth, this.leather]) m.dispose();
    this.group.removeFromParent();
  }
}
