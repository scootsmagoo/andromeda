import * as THREE from 'three';
import { TAU, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { glowMat, makeAir, officeMat, sees, Works } from '../../../render/strange/office-kit';
import { PROPS, REACH, type Prop } from '../../../render/strange/office-props';
import { Floating } from '../../../render/stationkit';
import type { Outside, StrangeCtx } from '../kit';
import { hush, swirl, type Hum } from './sound';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
/** How far down it goes, how wide it is at the top and at the door, metres. */
const DEEP = 3000, WIDE = 2350, NECK = 120;
/** How wide the funnel is at `s`, 0 at the door to 1 at the rim: the way a cloth dips under a weight. */
const bell = (s: number) => NECK + (WIDE - NECK) * Math.pow(s, 1.9);
/** What is going round: how many, how big, and how much bigger the biggest are. */
const CROWD: readonly [Prop, number, number, number, Rgb[]?][] = [
  ['umbrella', 64, 60, 170, [[0.5, 0.05, 0.05], [0.05, 0.16, 0.12], [0.07, 0.09, 0.26], [0.5, 0.34, 0.08], [0.06, 0.05, 0.05]]], ['shoe', 42, 50, 130, [[0.2, 0.07, 0.03], [0.05, 0.04, 0.04], [0.42, 0.06, 0.05]]], ['key', 46, 60, 170], ['teapot', 20, 60, 140, [[0.12, 0.22, 0.3], [0.5, 0.44, 0.34]]], ['watch', 24, 60, 150], ['case', 40, 60, 150, [[0.26, 0.12, 0.05], [0.06, 0.12, 0.1], [0.3, 0.06, 0.05]]], ['piano', 9, 150, 260], ['chair', 30, 60, 130], ['hat', 34, 50, 110], ['lamp', 22, 80, 170], ['horn', 12, 90, 190], ['bear', 7, 90, 170], ['book', 34, 40, 90, [[0.4, 0.05, 0.04], [0.05, 0.1, 0.22], [0.06, 0.18, 0.1]]], ['ship', 6, 300, 520], ['moon', 5, 180, 460], ['lighthouse', 2, 560, 700], ['carousel', 1, 520, 520],
];
interface Lost { s: number; a: number; out: number; size: number; spin: V3; turn: number; rate: number }

/** Everything nobody can find, going round and down towards one small lit door. */
export class Whirl implements Outside {
  readonly enter = 'Fall in at the door'; readonly door: { pos: V3; reach: number };
  private root: Floating; private fx: Floating; private bin: { dispose(): void }[] = []; private air = makeAir();
  private packs: { mesh: THREE.InstancedMesh; list: Lost[] }[] = []; private train: { mesh: THREE.InstancedMesh; first: number }[] = [];
  private streak: THREE.ShaderMaterial; private job: Generator<void> | null; private t = 0; private hum: Hum | null = null; private frame = new THREE.Quaternion(); private home: boolean; private uP = { value: 0 }; private way = 1;
  constructor(private c: StrangeCtx, at: V3) {
    sees(c.world.pipe.depthUniforms);
    this.home = c.has('over'); const W = c.world, out = at.clone().normalize(), side = V().crossVectors(Y, out).normalize(), axis = out.multiplyScalar(0.62).addScaledVector(Y, 0.86).addScaledVector(side, 0.22).normalize();
    this.frame.setFromUnitVectors(Y, axis); this.root = new Floating(W, at); this.fx = new Floating(W, at); for (const g of [this.root, this.fx]) g.quaternion.copy(this.frame);
    W.scene.add(this.root); W.fx.add(this.fx); this.door = { pos: at.clone().addScaledVector(axis, -DEEP * 0.5 + 90), reach: 1100 }; this.air.uThick.value = 0; this.air.uWake.value = 1;
    this.streak = this.well(); this.job = this.build();
  }
  get ready() { return !this.job; }
  private keep<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }

  /** The funnel itself: light that has been bent round so often that it has worn grooves. */
  private well() {
    const N = 96, M = 60, p: number[] = [], u: number[] = [], ix: number[] = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const s = (j / M) ** 1.6 * 1.06, a = (i / N) * TAU, r = bell(s); p.push(Math.cos(a) * r, (s - 0.5) * DEEP, Math.sin(a) * r); u.push(i / N, s); } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const o = j * (N + 1) + i; ix.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1); }
    const g = this.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    const m = this.keep(glowMat({ uT: { value: 0 }, uWay: { value: this.home ? -1 : 1 }, uP: this.uP, uDet: { value: this.c.world.tex.detail } }, 'varying vec2 vQ; varying vec3 vE;', 'vQ = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vE = v.xyz; gl_Position = projectionMatrix * v;', 'varying vec2 vQ; varying vec3 vE; uniform float uT, uWay, uP; uniform sampler2D uDet;', /* glsl */ `
      float s = clamp(vQ.y, 0.0, 1.06), k = 1.0 / (0.12 + s), a = vQ.x + uWay * 0.42 * log(0.06 + s);
      // Two layers of streaks, the inner turning faster, and slow arms through both.
      float t1 = texture2D(uDet, vec2(a * 2.0 + uT * 0.004 * uWay, log(0.05 + s) * 1.9 + uT * 0.012 * uWay)).r, t2 = texture2D(uDet, vec2(a * 5.0 + uT * 0.011 * uWay, s * 0.5 + 0.3)).r, arm = 0.5 + 0.5 * sin((a * 3.0 + uT * 0.006 * uWay) * 6.28318);
      float line = smoothstep(0.52, 0.86, t1 * 0.62 + t2 * 0.5), ring = smoothstep(0.93, 1.0, 1.0 - abs(fract(log(0.05 + s) * 4.0 - uT * 0.02 * uWay) - 0.5) * 2.0) * 0.4;
      vec3 deep = vec3(1.0, 0.62, 0.25), rim = vec3(0.16, 0.26, 0.55), col = mix(deep, rim, smoothstep(0.04, 0.62, s));
      float edge = smoothstep(1.06, 0.72, s) * smoothstep(0.0, 0.03, s);
      gl_FragColor = vec4(col * edge * (line * (0.35 + 0.9 * arm) + ring * (0.4 + arm) + 0.06) * (0.3 + 0.1 * k) * smoothstep(60.0, 900.0, length(vE)) * (1.0 + 1.4 * uP), 1.0);`));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; this.fx.add(mesh); return m;
  }
  private *build(): Generator<void> {
    const c = this.c, r = new Rng(0x105f), lit = { ...c.world.lit, uStarAmb: { value: new THREE.Color(0.13, 0.135, 0.18) }, uSunE: { value: new THREE.Color(8.5, 6.4, 4.6) } }, mat = this.keep(officeMat(lit, c.world.tex.detail, this.air, { key: 'out' }));
    const pack = (geo: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(this.keep(geo), mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; this.root.add(m); this.bin.push(m); return m; };
    for (const [id, n, lo, hi, dyes] of CROWD) {
      const ks = dyes ?? [undefined]; for (const [q, dye] of ks.entries()) {
        const w = new Works(); PROPS[id](w, dye); const cnt = Math.ceil((n - q) / ks.length), mesh = pack(w.make(), cnt), list: Lost[] = [];
        for (let i = 0; i < cnt; i++) { const s = Math.pow(r.next(), 0.62) * 1.02, big = id === 'lighthouse' ? 0.45 + 0.28 * i : id === 'carousel' ? 0.34 : id === 'moon' ? 0.35 + 0.6 * r.next() : s; list.push({ s: big, a: r.range(0, TAU), out: r.range(-0.16, 0.1), size: 1.35 * lerp(lo, hi, r.next() ** 2) / REACH[id] * lerp(0.5, 1, Math.min(1, big * 1.6)), spin: V(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), turn: r.range(0, TAU), rate: r.range(-0.16, 0.16) }); }
        this.packs.push({ mesh, list }); yield;
      }
    }
    // One whole train, still running. Nobody has told it.
    for (const [id, n] of [['engine', 1], ['coach', 11]] as const) { const w = new Works(); PROPS[id](w); this.train.push({ mesh: pack(w.make(), n), first: id === 'engine' ? 0 : 1 }); yield; }
    const w = new Works(); doorway(w); const mesh = new THREE.Mesh(this.keep(w.make([{ x: 0, y: 44, z: 17, r: 90, rgb: [60, 40, 20] }])), mat); mesh.scale.setScalar(4.2); mesh.position.set(0, -DEEP * 0.5 + 10, 0); this.root.add(mesh); this.stoop = mesh;
    const beam = this.keep(glowMat({ uP: this.uP }, 'varying vec2 vQ; varying float vD;', 'vQ = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = length(v.xyz); gl_Position = projectionMatrix * v;', 'varying vec2 vQ; varying float vD; uniform float uP;', 'float e = 1.0 - abs(vQ.x * 2.0 - 1.0); gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * e * e * pow(max(1.0 - vQ.y, 0.0), 2.0) * (0.2 + 0.4 * uP) * smoothstep(300.0, 2600.0, vD), 1.0);'));
    for (let i = 0; i < 3; i++) { const g = this.keep(new THREE.PlaneGeometry(1, 1, 1, 12)); const p = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const v = p.getY(k) + 0.5; p.setXYZ(k, p.getX(k) * (70 + 700 * v), v * 1500, 0); } const b = new THREE.Mesh(g, beam); b.position.y = -DEEP * 0.5 + 40; b.rotation.y = (i * Math.PI) / 3; b.frustumCulled = false; this.fx.add(b); }
    const star = this.keep(glowMat({ uP: this.uP }, 'varying vec2 vQ; varying float vD;', 'vQ = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * 620.0; vD = length(v.xyz); gl_Position = projectionMatrix * v;', 'varying vec2 vQ; varying float vD; uniform float uP;', 'float r = length(vQ), a = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * (a * a * a * 0.9 + 0.5 * smoothstep(0.05, 0.0, abs(r - 0.52)) * 0.25) * (1.0 + uP) * (0.05 + 0.95 * smoothstep(900.0, 4500.0, vD)), 1.0);'));
    const q = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(2, 2)), star); q.position.y = -DEEP * 0.5 + 60; q.frustumCulled = false; this.fx.add(q);
  }
  private stoop: THREE.Mesh | null = null;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = V(); private z = V(); private x = V(); private s1 = V();
  private spot(s: number, a: number, out: number, o: V3) { const r = bell(Math.max(0, s)) * (1 + out); return o.set(Math.cos(a) * r, (s - 0.5) * DEEP + 60 * out, Math.sin(a) * r); }
  update(dt: number, c: StrangeCtx) {
    if (this.job) { const t = performance.now(); while (this.job && performance.now() - t < 4) if (this.job.next().done) this.job = null; }
    const way = (this.way += ((this.home ? -1 : 1) - this.way) * damp(1, dt)); this.t += dt; this.streak.uniforms.uT!.value = this.t; const near = c.craft.pos.distanceTo(this.door.pos); this.uP.value = (this.home ? 0.7 : 0.15) + 0.5 * smoothstep(4000, 900, near);
    for (const { mesh, list } of this.packs) {
      list.forEach((l, i) => {
        // Slow at the rim, brisk at the bottom, and then round again from the top.
        l.a += (dt * 0.011 * way) / Math.pow(0.1 + l.s, 1.25); l.s -= dt * 0.0011 * way * (0.6 + 0.5 / (0.3 + l.s)); if (l.s < 0.015) { l.s = 1.02; } else if (l.s > 1.03) l.s = 0.02; l.turn += l.rate * dt;
        const g = smoothstep(0.015, 0.12, l.s) * smoothstep(1.03, 0.95, l.s); this.spot(l.s, l.a, l.out, this.p); this.q.setFromAxisAngle(l.spin, l.turn); mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s1.setScalar(Math.max(1e-3, l.size * g))));
      }); mesh.instanceMatrix.needsUpdate = true;
    }
    const K = 26, run = this.t * 0.03; for (const { mesh, first } of this.train) { for (let i = 0; i < mesh.count; i++) { const n = first + i, a = run - n * 0.29 * 0.62, s = 0.5 + 0.045 * Math.sin(a * 2), b = a + 0.02; this.spot(s, a, -0.06, this.p); this.spot(0.5 + 0.045 * Math.sin(b * 2), b, -0.06, this.z).sub(this.p).normalize(); this.x.copy(this.p).setY(0).normalize().multiplyScalar(-0.8).addScaledVector(Y, 0.6); this.s1.crossVectors(this.x, this.z).normalize(); this.x.crossVectors(this.z, this.s1); mesh.setMatrixAt(i, this.m.makeBasis(this.s1, this.x, this.z).scale(V(K, K, K)).setPosition(this.p)); } mesh.instanceMatrix.needsUpdate = true; }
    // Lying on its back at the bottom, to be fallen into, and turning a little.
    if (this.stoop) { this.q.setFromAxisAngle(Y, this.t * 0.03 * way); this.stoop.quaternion.setFromAxisAngle(this.x.set(1, 0, 0), -Math.PI / 2).premultiply(this.q); this.stoop.position.copy(this.x.set(0, 14 * 4.2, 0).applyQuaternion(this.stoop.quaternion).negate()).add(this.s1.set(0, -DEEP * 0.5 + 10, 0)); }
    const D = c.audio.desk; if (D && !this.hum) this.hum = swirl(D); this.hum?.level(0.5 * smoothstep(9000, 600, near));
  }
  /** Only the doorstep is solid. The rest gets out of the way, being used to it. */
  gap(p: V3) { return p.distanceTo(this.door.pos) - 190; }
  dispose() { hush(this.hum); this.hum = null; this.job = null; this.c.world.scene.remove(this.root); this.c.world.fx.remove(this.fx); for (const b of this.bin) b.dispose(); }
}

/** A front door with a step, a lamp, a mat and a bell, and a very little of the wall it was in. Metres, but not for long. */
export function doorway(w: Works) {
  const brick: Rgb = [0.19, 0.075, 0.045], stone: Rgb = [0.42, 0.37, 0.29], green: Rgb = [0.03, 0.12, 0.075], brass: Rgb = [0.62, 0.42, 0.15];
  w.at(0, 0, 0, () => {
    // The wall stops where whoever took it lost interest.
    const r = new Rng(7); for (let y = 0; y < 26; y++) for (let x = -12; x <= 12; x++) { const px = x * 2.2 + (y % 2) * 1.1, py = y * 2.0; if (Math.abs(px) < 8.6 && py < 36) continue; if (Math.hypot(px / 24, (py - 20) / 31) > 0.86 + r.range(-0.12, 0.12)) continue; const k = r.range(0.7, 1.25); w.ink('plaster', [brick[0] * k, brick[1] * k, brick[2] * k]).box(px, py, r.range(-0.12, 0.12), 2.08, 1.86, 2.4); }
    w.ink('plaster', stone); w.box(-8.2, 0, 0.6, 2.4, 34, 3.4); w.box(8.2, 0, 0.6, 2.4, 34, 3.4); w.box(0, 34, 0.6, 21, 3, 4.4); w.box(0, 37, 0.9, 23, 1, 5.4); for (let i = 0; i < 3; i++) w.box(0, -2 - i * 2, 4 + i * 2.6, 22 + i * 5, 2, 8 + i * 5.2);
    w.ink('lamp', [0.95, 0.6, 0.26]).box(0, 27.2, -0.6, 14, 6.4, 0.2); w.ink('wood', green); for (const x of [-4.2, 0, 4.2]) w.box(x, 27, -0.1, 0.4, 6.8, 0.5); w.box(0, 26.6, 0.1, 14, 0.7, 0.8);
    w.ink('wood', green); w.at(-6.9, 0, 0, () => { w.box(6.4, 0, 0, 12.8, 26.6, 0.9); w.ink('wood', [0.02, 0.085, 0.05]); for (const y of [2, 14.5]) for (const x of [1.4, 7]) w.box(x + 2.2, y, 0.3, 4.4, 10, 0.7); w.ink('brass', brass).ball(11.6, 13, 0.9, 0.62, 12); w.box(6.4, 13.3, 0.5, 3.4, 1.1, 0.3); }, -1.05);
    // What shows through the gap.
    const D = 44, k = (z: number) => 0.5 + 0.9 * Math.exp(-(((z + 30) / 15) ** 2)); w.ink('lamp', [1.5, 0.98, 0.42]).box(0, 0, -D, 14, 27, 0.4); w.ink('plaster', brick); for (const x of [-7.6, 7.6]) w.box(x, -0.6, -D / 2 - 1, 0.8, 34.6, D); w.box(0, 34, -D / 2 - 1, 16, 0.8, D); w.box(0, -1, -D / 2 - 1, 16, 0.9, D);
    // A long room, with a red carpet, shelves both sides, green lamps, and somebody at the counter.
    for (let i = 0; i < 11; i++) { const z = -3.2 - i * 3.8, g = k(z); for (let j = 0; j < 2; j++) w.ink('lamp', (i + j) % 2 ? [0.3 * g, 0.24 * g, 0.1 * g] : [0.1 * g, 0.12 * g, 0.05 * g]).box(j ? 5 : -5, 0, z, 4, 0.1, 3.8); w.ink('lamp', [0.6 * g, 0.05 * g, 0.03 * g]).box(0, 0, z, 6, 0.14, 3.8);
      for (const x of [-6.6, 6.6]) for (let y = 0; y < 8; y++) { const c = ([[0.5, 0.16, 0.06], [0.08, 0.26, 0.14], [0.55, 0.36, 0.12], [0.1, 0.16, 0.34], [0.42, 0.24, 0.1]] as const)[r.int(0, 4)]!; w.ink('lamp', [c[0] * g, c[1] * g, c[2] * g]).box(x, 0.7 + y * 3.3, z, 0.9, r.range(1.7, 2.6), r.range(2.2, 3.4)); w.ink('lamp', [0.2 * g, 0.1 * g, 0.035 * g]).box(x, 0.2 + y * 3.3, z, 1.4, 0.4, 3.8); } }
    for (const z of [-10, -20, -31]) { w.ink('wood', green).rod([0, 20, z], [0, 34, z], 0.09, 0.09, 4); w.ink('lamp', [0.06, 0.42, 0.24]).at(0, 19, z, () => w.lathe([[1.9, 0], [1.2, 0.9], [0.2, 1.4]], 12)); w.ink('lamp', [2.8, 2, 1]).ball(0, 18.9, z, 0.7, 8); } w.ink('wood', [0.05, 0.025, 0.012]).box(0, 0, -39, 12, 4.4, 1.6); w.ink('cloth', [0.02, 0.015, 0.02]).at(0.6, 4, -40.6, () => w.lathe([[1.9, 0], [1.7, 3.4], [0.7, 5.4], [0.95, 6.4], [0.8, 7.3], [0.01, 7.8]], 12));
    w.ink('cloth', [0.24, 0.13, 0.06]).box(0, 0, 5.4, 11, 0.4, 5);
    w.ink('brass', brass); w.rod([10.6, 24, 1], [15.5, 25.4, 5.5], 0.32, 0.32, 8); w.at(15.5, 19.4, 5.5, () => PROPS.bell(w), 0, 0, 0, 12); w.ink('cloth', [0.4, 0.05, 0.04]).rod([15.5, 19.6, 5.5], [15.5, 13, 5.5], 0.18, 0.18, 6); w.ball(15.5, 12.6, 5.5, 0.6, 8);
    w.ink('brass', [0.1, 0.09, 0.07]).rod([-9.6, 27, 1.4], [-9.6, 30, 6], 0.3, 0.3, 8); w.at(-9.6, 25.5, 6, () => { w.ink('lamp', [2.6, 1.7, 0.75]).lathe([[0.9, 0], [1.5, 3.2], [0.4, 3.6]], 6); w.ink('wood', [0.05, 0.05, 0.05]).lathe([[1.9, 3.3], [0.6, 4.6], [0.01, 5]], 6); });
  });
}
