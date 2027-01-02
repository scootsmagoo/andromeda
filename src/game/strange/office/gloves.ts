import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { glowMat, type Works } from '../../../render/strange/office-kit';
import type { Act, Sight } from '../../field';
import { DARKWOOD, GOLD, HIDES, ISLES, bend, canyon } from './plan';
import type { Office, Part } from './realm';
import { applause, ping, puff, rustle } from './sound';
import { THIMM } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), I = ISLES.gloves, UP = V(0, 1, 0), RED: Rgb = [0.55, 0.04, 0.035];
/** A glove with one finger out: wrist at the origin, pointing along +z, palm down. */
function glove(w: Works, c: Rgb, wool = false, n = 10) {
  const m = n > 8 ? 6 : 4, k = n > 8 ? 5 : 4;
  w.ink('cloth', c); w.at(0, 0, 0.16, () => w.lathe([[0.001, -0.07], [0.045, -0.06], [0.055, 0], [0.05, 0.05], [0.001, 0.065]], n), 0, 1.57); w.at(0, 0, 0, () => { w.lathe([[0.048, -0.06], [0.05, 0.0], [0.042, 0.04], [0.052, 0.12]], n); }, 0, 1.57); w.ink('cloth', wool ? [c[0] * 0.6, c[1], c[2]] : [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55]).at(0, 0, -0.06, () => w.lathe([[0.053, -0.02], [0.056, 0.02], [0.044, 0.02]], n), 0, 1.57); w.ink('cloth', c);
  w.rod([-0.03, 0.005, 0.21], [-0.036, 0.012, 0.36], 0.017, 0.014, m); w.ball(-0.036, 0.012, 0.36, 0.0145, m); for (let i = 0; i < 3; i++) { const x = -0.006 + i * 0.021; w.rod([x, 0.01, 0.21], [x, -0.012, 0.265], 0.016, 0.015, k); w.rod([x, -0.012, 0.265], [x, -0.045, 0.225], 0.015, 0.012, k); } w.rod([-0.045, -0.01, 0.12], [-0.078, -0.03, 0.2], 0.018, 0.013, m);
}
/** A canyon, and every glove that was ever dropped. They all know where the other one is. */
export class Gloves implements Part {
  private all!: THREE.InstancedMesh; private seat: { p: V3; n: V3; q: THREE.Quaternion; s: number; lag: number }[] = []; private turn = 0; private n = 0; private red!: THREE.Mesh; private mine!: THREE.Mesh; private at = 0; private hop = 1; private from = V(); private joy = 0; private spark!: THREE.Points; private seen = false; private clap = 0;
  constructor(private o: Office) {}
  private spot(i: number) { const [x, z] = HIDES[i]!; return V(I.at.x + x, canyon(x, z), I.at.z + z); }
  *build(): Generator<void> {
    const o = this.o, s = o.stage(), hx = I.hx, hz = I.hz, nx = 76, nz = 90;
    // Leather, sand and felt, in layers. The ground is made of what gloves are made of.
    const col: Rgb[] = [[0.34, 0.17, 0.08], [0.42, 0.24, 0.12], [0.27, 0.11, 0.06], [0.48, 0.31, 0.17], [0.3, 0.14, 0.09]]; for (let j = 0; j < nz; j += 15) { for (let i = 0; i < nx; i += 19) { const c = col[(i / 19 + j / 15) % 1]!; s.dye('plaster', c); s.sheet(19, 15, (a, b) => { const x = -hx + ((i + a) / nx) * hx * 2, z = -hz + ((j + b) / nz) * hz * 2; return [I.at.x + x, canyon(x, z) + 0.02, I.at.z + z]; }, () => false, true); } yield; }
    // Coloured by height, a layer at a time.
    for (let i = 0; i < s.count; i++) { const y = s.p[i * 3 + 1]!, k = col[Math.abs(Math.floor(y * 1.15 + 0.35 * Math.sin(s.p[i * 3 + 2]! * 0.21))) % col.length]!, up = s.n[i * 3 + 1]!, d = lerp(0.72, 1, up); s.c[i * 3] = k[0] * d; s.c[i * 3 + 1] = k[1] * d; s.c[i * 3 + 2] = k[2] * d; }
    const lampAt = (x: number, z: number, arm = 0.9) => { const y = canyon(x, z); s.dye('brass', GOLD, 0.7).rod([I.at.x + x, y, I.at.z + z], [I.at.x + x, y + 2.9, I.at.z + z], 0.05, 0.035, 6); s.dye('glass', [0.05, 0.3, 0.15]).at(I.at.x + x, y + 2.9, I.at.z + z, () => s.lathe([[0.45, 0], [0.32, 0.2], [0.05, 0.34]], 16)); s.dye('lamp', [1.4, 0.95, 0.5]).ball(I.at.x + x, y + 2.92, I.at.z + z, 0.13, 8); s.glow(I.at.x + x, y + 2.8, I.at.z + z, 15, [20, 13, 6.4]); void arm; };
    for (const z of [30, 14, -2, -17, -32, -44]) lampAt(bend(z) + (z % 4 ? 2.7 : -2.7), z); for (const [x, z] of [[bend(14) + 9, 18], [bend(-12) - 8.6, -8], [bend(22) - 8.4, 22], [bend(-30) + 8.6, -28], [22, 6], [-22, -24], [-20, 30], [20, -40]] as const) lampAt(x, z); yield;
    // Washing lines from rim to rim, pegged with the ones that are still damp.
    const r = new Rng(0x910e); for (const z of [24, 8, -6, -22, -36]) { const a = V(I.at.x + bend(z) - 10.5, 12.6, I.at.z + z), b = V(I.at.x + bend(z) + 10.5, 12.6, I.at.z + z + r.range(-3, 3)); s.dye('wood', DARKWOOD, 1.5); for (const p of [a, b]) s.rod([p.x, p.y - 0.6, p.z], [p.x, p.y + 2.2, p.z], 0.09, 0.07, 7); let was: [number, number, number] | null = null; for (let i = 0; i <= 14; i++) { const u = i / 14, q: [number, number, number] = [lerp(a.x, b.x, u), a.y + 2 - Math.sin(u * Math.PI) * 1.5, lerp(a.z, b.z, u)]; if (was) { s.dye('cloth', [0.4, 0.36, 0.28]).rod(was, q, 0.014, 0.014, 4, false); } was = q; if (i && i < 14) { const c = HUES[r.int(0, HUES.length - 1)]!; s.at(q[0], q[1] - 0.05, q[2], () => glove(s, c), r.range(-0.5, 0.5), 1.57, 0, 1.9); } } }
    // Mrs Thimm's table: a lamp, a tray, and pairs.
    const tx = -158.5, tz = -164.5; s.set(tx, 0, tz, () => { s.dye('wood', DARKWOOD, 1.7).solid(0, 0.74, 0, 2.2, 0.08, 1.1); for (const [x, z] of [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]] as const) s.rod([x, 0, z], [x, 0.74, z], 0.05, 0.04, 6); s.wall(0, 0, 0, 2.2, 0.8, 1.1); s.banker(0.7, 0.82, 0, 0.4); for (let i = 0; i < 6; i++) for (const q of [-0.09, 0.09]) s.at(-0.85 + i * 0.25, 0.86, q * 1.3 - 0.05, () => glove(s, HUES[(i * 3) % HUES.length]!), 0, 0, 0, 0.95); }, 0.2); s.glow(tx, 3, tz + 0.6, 10, [15, 10, 5.4]); s.hanging(tx + 0.6, 4.4, tz - 0.4, 50); o.mesh(s, { shade: true }); yield;
    // The gloves themselves.
    const g = o.stage(); glove(g, [1, 1, 1], false, 6); const N = 1500; this.all = o.many(g, N, { shade: false }); const c = new THREE.Color(); let n = 0, tries = 0; while (n < N && tries++ < 60000) { const z = r.range(-49, 43), wall = r.chance(0.72), side = r.chance(0.5) ? 1 : -1, x = bend(z) + side * (wall ? (r.chance(0.55) ? r.range(3.8, 5.4) : r.range(7.9, 9.8)) : r.range(1.8, 14)), e = 0.12, y = canyon(x, z); if (Math.abs(x) > hx - 1) continue; const nm = V(canyon(x - e, z) - canyon(x + e, z), 2 * e, canyon(x, z - e) - canyon(x, z + e)).normalize(); if (wall && nm.y > 0.75) continue; if (Math.hypot(I.at.x + x - I.tube.x, I.at.z + z - I.tube.z) < 4) continue; this.seat.push({ p: V(I.at.x + x, y, I.at.z + z).addScaledVector(nm, 0.02), n: nm, q: new THREE.Quaternion().setFromUnitVectors(UP, nm).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r.range(0, TAU))), s: r.range(1.7, 3) * (wall ? 1 : 0.85), lag: r.range(1.6, 5) }); const h = HUES[r.int(0, HUES.length - 1)]!, k = r.range(0.7, 1.25); this.all.setColorAt(n, c.setRGB(h[0] * k, h[1] * k, h[2] * k)); n++; } this.all.count = this.n = n; this.all.instanceColor!.needsUpdate = true; for (let i = 0; i < n; i++) this.set(i, this.seat[i]!); this.all.computeBoundingSphere(); this.all.frustumCulled = true; yield;
    for (const who of ['red', 'mine'] as const) { const w = o.stage(); glove(w, RED, true); w.ink('paper', [0.7, 0.6, 0.4]).at(0, 0.055, 0.02, () => w.lathe([[0.001, 0.01], [0.018, 0.008], [0.02, 0]], 10)); this[who] = o.mesh(w, { move: true }); this[who].scale.setScalar(2); } this.mine.visible = false;
    const pg = o.keep(new THREE.BufferGeometry()), P = new Float32Array(240 * 4); for (let i = 0; i < 240; i++) P.set([r.next(), r.next(), r.next(), r.next()], i * 4); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(720), 3)); pg.setAttribute('aR', new THREE.BufferAttribute(P, 4)); this.spark = new THREE.Points(pg, o.keep(glowMat({ uA: { value: 9 } }, 'attribute vec4 aR; uniform float uA; varying float vA;', 'float a = aR.x * 6.28318; vec3 p = vec3(cos(a) * aR.y * uA * 2.2, uA * (1.0 + 3.0 * aR.z) - uA * uA * 0.5, sin(a) * aR.y * uA * 2.2); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(60.0 / max(-v.z, 1.0), 1.0, 14.0); vA = max(0.0, 1.0 - uA / (2.0 + 2.0 * aR.w));', 'varying float vA;', 'float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.6, 0.8, 0.35) * vA * (1.0 - r), 1.0);'))); this.spark.frustumCulled = false; this.spark.visible = false; o.fx.add(this.spark);
    o.folk.add({ who: 'thimm', at: V(tx - 0.4, 0, tz - 1.4), turn: 1.2, cast: 0, cloth: [0.28, 0.07, 0.08], trim: [0.55, 0.45, 0.3], scale: 0.96, talk: () => this.chat() });
  }
  private get c() { return this.o.c; }
  private chat() { const h = (w: string) => this.c.has(w), s = !h('glove') ? 'first' : !h('paired') ? 'busy' : !h('stamp') ? 'won' : 'after'; this.o.play('thimm', THIMM[s], (w) => { if (w === 'glove') { this.c.done('glove'); this.c.say('A red glove', 'Look at the walls of the canyon. The other gloves point the way.'); } if (w === 'stamp') { this.c.done('stamp'); this.o.transit.clue('c1'); this.c.audio.discover(); this.c.announce('The office stamp', 'Take it to the clerk', 5); } }); if (s === 'after') this.o.transit.clue('c1'); }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private z = V(); private x = V(); private y = V(); private sc = V();
  private set(i: number, g: Gloves['seat'][number]) { this.all.setMatrixAt(i, this.m.compose(g.p, g.q, this.sc.setScalar(g.s))); }
  private mate(out: V3) { const to = this.spot(this.at); if (this.hop >= 1) return out.copy(to); out.lerpVectors(this.from, to, this.hop); out.y = canyon(out.x - I.at.x, out.z - I.at.z) + Math.abs(Math.sin(this.hop * 28)) * 0.9; return out; }
  update(dt: number, f: V3 | null) {
    if (f) this.all.count = f.y > 1000 ? 0 : Math.hypot(f.x - I.at.x, f.z - I.at.z) > 95 ? this.n >> 2 : this.n;
    if (!f || Math.abs(f.x - I.at.x) > 110 || Math.abs(f.z - I.at.z) > 130 || f.y > 90) return; const has = this.c.has('glove'), done = this.c.has('paired'), p = this.mate(V()), t = this.o.time; this.joy += dt;
    if (!done) {
      this.red.position.copy(p); this.red.position.y += 0.16 + (this.hop >= 1 ? 0.04 * Math.sin(t * 9) : 0); if (this.hop < 1) this.red.rotation.set(-0.4, Math.atan2(this.spot(this.at).x - this.from.x, this.spot(this.at).z - this.from.z), 0); else this.red.rotation.set(-0.9, Math.atan2(f.x - p.x, f.z - p.z) + Math.sin(t * 1.7) * 0.4, 0);
      if (this.hop < 1) { this.hop = Math.min(1, this.hop + dt / 5); if (Math.random() < dt * 5) rustle(this.o.d, 0.05); }
      else if (has && this.at < HIDES.length - 1 && f.distanceTo(p) < 4.6) { this.from.copy(p); this.at++; this.hop = 0; ping(this.o.d, 1320, 0.08, 0.2); ping(this.o.d, 1760, 0.06, 0.2, 'sine', 0.08); this.c.say('It ran away', this.at === HIDES.length - 1 ? 'It has nowhere left to go but the far end. Follow the pointing.' : 'It is only nerves. Follow the pointing.'); }
    } else { const h = this.spot(2); this.red.position.set(h.x - 0.13, h.y + 0.9 + 0.06 * Math.sin(t * 1.6), h.z); this.mine.position.set(h.x + 0.13, this.red.position.y, h.z); this.red.rotation.set(-1.5, 0, 0.15); this.mine.rotation.set(-1.5, 0, -0.15); this.mine.visible = true; this.mine.scale.set(-2, 2, 2); }
    // An eighth of them each frame. They were never in a hurry.
    const n = this.n, step = Math.ceil(n / 6), a = this.turn, e = Math.min(n, a + step), cheer = done && this.joy < 9; for (let i = a; i < e; i++) {
      const g = this.seat[i]!; if (!has) { if (this.seen) continue; } else { const d = this.z.copy(p).sub(g.p), l = d.length(); d.divideScalar(Math.max(l, 0.1)); if (done) d.set(Math.sin(i), cheer ? 2 + 2 * Math.sin(t * 12 + i) : 0.5, Math.cos(i * 1.7)).normalize(); this.y.copy(g.n).addScaledVector(d, -g.n.dot(d)); if (this.y.lengthSq() < 1e-3) this.y.set(0, 1, 0); this.y.normalize(); d.addScaledVector(g.n, 0.35 - Math.min(0, d.dot(g.n))).normalize(); this.y.addScaledVector(d, -this.y.dot(d)).normalize(); this.x.crossVectors(this.y, d); this.q.setFromRotationMatrix(this.m.makeBasis(this.x, this.y, d)); g.q.slerp(this.q, damp(cheer ? 14 : g.lag * smoothstep(75, 22, f.distanceTo(g.p)), dt * 6)); }
      this.set(i, g);
    } this.turn = e >= n ? 0 : e; if (e >= n) this.seen = true; this.all.instanceMatrix.needsUpdate = true;
    if (done && this.joy < 9 && (this.clap -= dt) < 0) { this.clap = 2.5; applause(this.o.d, 3); } const u = (this.spark.material as THREE.ShaderMaterial).uniforms.uA!; this.spark.visible = done && this.joy < 4; u.value = this.joy; this.spark.position.copy(this.red.position); void clamp;
  }
  private pair() { const c = this.c; c.done('paired'); this.joy = 0; for (const [i, n] of [523, 659, 784, 1047].entries()) ping(this.o.d, n, 0.13, 2.2, 'triangle', i * 0.14); puff(this.o.d, 900, 0.3, 0.4); c.announce('A pair', 'Go back to Mrs Thimm', 5); }
  acts(f: V3): Act[] { if (!this.c.has('glove') || this.c.has('paired') || this.at < HIDES.length - 1 || this.hop < 1) return []; const p = this.spot(this.at); return p.distanceTo(f) < 6 ? [{ key: 'pair', pos: p, reach: 2.8, label: 'Put the two gloves together', do: () => this.pair() }] : []; }
  sights(f: V3): Sight[] { if (!this.c.has('glove') || this.c.has('paired')) return []; const p = this.mate(V()); return p.distanceTo(f) < 13 ? [{ key: 'mate', pos: V(p.x, p.y + 0.8, p.z), label: 'The other red glove', sub: 'Shy', css: '#ff8a7a' }] : []; }
  /** No marker on the shy one: the gloves are the marker. But the canyon itself, for whoever is not in it. */
  mark(k: string): V3 | null { if (k !== 'mate') return null; const f = this.c.feet; if (f && Math.abs(f.x - I.at.x - bend(f.z - I.at.z)) < 4 && f.z - I.at.z < 32) return null; return V(I.at.x + bend(26), 2.4, I.at.z + 26); }
}
const HUES: Rgb[] = [[0.42, 0.24, 0.1], [0.16, 0.08, 0.04], [0.5, 0.42, 0.3], [0.08, 0.13, 0.2], [0.34, 0.06, 0.06], [0.07, 0.17, 0.1], [0.6, 0.55, 0.45], [0.09, 0.08, 0.08], [0.5, 0.32, 0.08], [0.24, 0.1, 0.22], [0.12, 0.26, 0.28], [0.55, 0.28, 0.2]];

