import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Works } from '../../../render/strange/office-kit';
import type { Office } from './realm';

type V3 = THREE.Vector3; type P3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GREY: Rgb = [0.26, 0.29, 0.34], PALE: Rgb = [0.62, 0.62, 0.6], INK: Rgb = [0.025, 0.028, 0.04], GOLD: Rgb = [0.66, 0.45, 0.16], COAT: Rgb = [0.03, 0.11, 0.075];
const LINKS = 15;
/**
 * The clerk: a heron, or what a heron would come to if it had stood at one counter since before there were counters. Green eyeshade,
 * waistcoat, sleeve garters, and a pair of spectacles that have been mended with string. Looks along +z.
 */
export class Clerk {
  readonly root = new THREE.Group(); private head = new THREE.Group(); private links: THREE.InstancedMesh; private wings: THREE.Group[] = []; private aim = V(0, 2.4, 2); private tip = V(0, 3.1, 0.7); private blink = 2; private lids: THREE.Mesh; private t = 0; private body = new THREE.Group();
  /** 0 bent over the book, 1 standing straight. */ tall = 0; /** Who has their attention. */ look: V3 | null = null; /** Seconds since the stamp came down. */ hit = 9; onHit: (() => void) | null = null; private struck = true;
  constructor(private o: Office) {
    const legs = new Works(); legs.ink('wood', [0.34, 0.26, 0.12]); for (const s of [-1, 1]) { legs.rod([s * 0.17, 0, 0.04], [s * 0.15, 0.62, -0.05], 0.028, 0.032, 8); legs.ball(s * 0.15, 0.62, -0.05, 0.055, 8); legs.rod([s * 0.15, 0.62, -0.05], [s * 0.19, 1.4, 0], 0.034, 0.06, 8); for (const a of [-0.5, 0, 0.5, 3.1]) legs.rod([s * 0.17, 0.02, 0.04], [s * 0.17 + Math.sin(a) * 0.3, 0.015, 0.04 + Math.cos(a) * 0.3], 0.022, 0.008, 6); }
    o.mesh(legs, { move: true, parent: this.root });
    const b = new Works(); b.at(0, 1.72, 0, () => {
      // Waistcoat in front, grey plumage behind, and a tail that has to be moved out of the way of drawers.
      b.ink('cloth', GREY).sheet(28, 16, (i, j) => { const a = (i / 28) * TAU, v = (j / 16) * Math.PI, y = -Math.cos(v), r = Math.sin(v) ** 0.8; return [Math.cos(a) * r * 0.4, y * 0.62, Math.sin(a) * r * 0.46 - 0.05]; }, () => false, true);
      b.ink('cloth', COAT).sheet(16, 12, (i, j) => { const a = 0.22 + (i / 16) * (Math.PI - 0.44), v = 0.62 + (j / 12) * 1.85, y = -Math.cos(v), r = Math.sin(v) ** 0.8, fold = 1.045 + 0.012 * Math.sin(i * 1.7 + j); return [Math.cos(a) * r * 0.4 * fold, y * 0.62, Math.sin(a) * r * 0.46 * fold - 0.05]; }, () => false, true);
      b.ink('paper', PALE).sheet(6, 8, (i, j) => { const v = 1.9 + (j / 8) * 0.75, y = -Math.cos(v), r = Math.sin(v) ** 0.8, u = (i / 6 - 0.5) * 0.34 * (j / 8), a = Math.PI / 2 - u * 2; return [Math.cos(a) * r * 0.425, y * 0.62, Math.sin(a) * r * 0.49 - 0.045]; }, () => false, true);
      b.ink('brass', GOLD); for (let i = 0; i < 5; i++) { const v = 1 + i * 0.2; b.ball(0.03, -Math.cos(v) * 0.62, Math.sin(v) ** 0.8 * 0.48 - 0.04, 0.02, 8); } for (let i = 0; i < 9; i++) { const u = i / 8; b.ball(-0.28 + u * 0.3, -0.05 - Math.sin(u * 3.1) * 0.07, 0.36 + u * 0.07, 0.009, 5); }
      b.ink('cloth', INK); b.at(0, 0.44, 0.3, () => { b.ball(0, 0, 0.05, 0.035, 8); for (const s of [-1, 1]) b.at(s * 0.07, 0, 0.04, () => b.lathe([[0.001, -0.07], [0.05, -0.05], [0.02, 0.05], [0.001, 0.06]], 8), 0, 0, s * 1.57); });
      b.ink('cloth', [0.2, 0.23, 0.29]); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 0.9; feather(b, [Math.sin(a) * 0.2, -0.3, -0.36], [Math.sin(a) * 0.42, -0.86 - 0.1 * Math.cos(a * 3), -0.66], 0.1); } b.ink('cloth', PALE); for (let i = 0; i < 7; i++) feather(b, [(i / 6 - 0.5) * 0.26, 0.42, 0.3], [(i / 6 - 0.5) * 0.36, 0.02 - 0.06 * (i % 2), 0.5], 0.05);
    }, 0, 0.28); o.mesh(b, { move: true, parent: this.body }); this.root.add(this.body);
    for (const s of [-1, 1]) { const g = new THREE.Group(), w = new Works(); w.ink('cloth', GREY).at(0, 0, 0, () => { w.rod([0, 0, 0], [s * 0.13, -0.5, 0.06], 0.13, 0.09, 12); w.ball(0, 0, 0, 0.14, 12); w.ball(s * 0.13, -0.5, 0.06, 0.09, 10); w.rod([s * 0.13, -0.5, 0.06], [s * 0.02, -0.52, 0.56], 0.085, 0.055, 10); }); w.ink('brass', [0.5, 0.06, 0.05]).at(s * 0.075, -0.29, 0.035, () => w.lathe([[0.118, -0.03], [0.128, 0], [0.114, 0.03]], 14), 0, -0.12, s * 0.25);
      for (let i = 0; i < 8; i++) { const u = i / 7; w.ink('cloth', i % 2 ? [0.17, 0.19, 0.25] : [0.21, 0.24, 0.3]); feather(w, [s * (0.12 - 0.05 * u), -0.52, 0.08 + u * 0.44], [s * (0.18 - 0.08 * u), -0.95 + 0.16 * u, -0.1 + u * 0.42], 0.075); } w.ink('cloth', [0.1, 0.11, 0.15]); for (let i = 0; i < 3; i++) feather(w, [s * 0.02, -0.52, 0.54], [s * (0.05 - i * 0.05), -0.57 + i * 0.012, 0.78 - Math.abs(i - 1) * 0.04], 0.03);
      if (s > 0) { w.ink('wood', [0.22, 0.09, 0.03]).lathe([[0.001, 0]], 3); w.at(0.01, -0.62, 0.72, () => { w.ink('wood', [0.24, 0.08, 0.03]).lathe([[0.001, 0.2], [0.03, 0.185], [0.024, 0.12], [0.016, 0.06], [0.05, 0.035], [0.055, 0]], 12); w.ink('cloth', INK).lathe([[0.055, 0], [0.055, -0.02], [0.001, -0.02]], 12); }); } else { w.ink('paper', PALE); feather(w, [-0.02, -0.62, 0.7], [-0.13, -0.24, 0.6], 0.035); w.ink('brass', GOLD).rod([-0.01, -0.66, 0.71], [-0.02, -0.6, 0.7], 0.004, 0.008, 5); }
      o.mesh(w, { move: true, parent: g }); g.position.set(s * 0.33, 2.02, 0.12); this.body.add(g); this.wings.push(g); }
    const k = new Works(); k.ink('cloth', PALE).ball(0, 0, 0, 1, 12); this.links = this.keepMany(k, LINKS);
    const h = new Works(); h.ink('cloth', PALE).at(0, 0, 0, () => { h.at(0, 0, 0, () => h.ball(0, 0, 0, 0.135, 18, 0.86), 0, 0, 0); h.rod([0, -0.012, 0.03], [0, -0.03, 0.17], 0.115, 0.062, 14); }); h.ink('cloth', INK); for (const s of [-1, 1]) { h.sheet(8, 2, (i, j) => { const u = i / 8; return [s * (0.128 - 0.055 * u ** 2 + 0.004) * Math.cos((j / 2 - 0.5) * 0.4), 0.052 + (j / 2 - 0.5) * 0.05 * (1.1 - u * 0.6), 0.1 - u * 0.25]; }); feather(h, [s * 0.03, 0.06, -0.11], [s * 0.07, -0.02, -0.62], 0.02); feather(h, [s * 0.05, 0.05, -0.1], [s * 0.13, -0.1, -0.5], 0.016); }
    // The beak, upper and lower, with a drip on the end of it in winter.
    h.ink('wood', [0.55, 0.36, 0.09]).at(0, -0.028, 0.14, () => h.lathe([[0.056, 0], [0.043, 0.16], [0.02, 0.44], [0.003, 0.62]], 12), 0, Math.PI / 2 + 0.03); h.ink('wood', INK).rod([-0.03, -0.036, 0.2], [-0.004, -0.045, 0.68], 0.003, 0.002, 4); h.rod([0.03, -0.036, 0.2], [0.004, -0.045, 0.68], 0.003, 0.002, 4);
    h.ink('lamp', [0.95, 0.7, 0.24]); for (const s of [-1, 1]) h.at(s * 0.098, 0.022, 0.075, () => h.ball(0, 0, 0, 0.034, 12)); h.ink('paper', [0.004, 0.004, 0.006]); for (const s of [-1, 1]) h.ball(s * 0.118, 0.023, 0.088, 0.018, 10);
    h.ink('brass', GOLD); for (const s of [-1, 1]) ring(h, [s * 0.135, 0.015, 0.1], 0.062, s * 1.0); h.rod([-0.09, 0.035, 0.15], [0.09, 0.035, 0.15], 0.006, 0.006, 5); h.ink('cloth', PALE).ball(0, 0.036, 0.15, 0.012, 6);
    // Eyeshade: a band, and a peak of green glass that puts the whole face in lamplight.
    h.ink('wood', INK).at(0, 0.052, 0, () => h.lathe([[0.132, -0.014], [0.14, 0], [0.13, 0.018]], 20)); h.ink('glass', [0.05, 0.36, 0.16]).sheet(14, 4, (i, j) => { const a = 0.35 + (i / 14) * (Math.PI - 0.7), v = j / 4; return [Math.cos(a) * (0.137 + 0.09 * v), 0.056 - 0.03 * v * v + 0.02 * v, Math.sin(a) * (0.137 + 0.17 * v)]; });
    o.mesh(h, { move: true, parent: this.head }); const l = new Works(); l.ink('cloth', GREY); for (const s of [-1, 1]) l.ball(s * 0.1, 0.022, 0.076, 0.039, 10); this.lids = o.mesh(l, { move: true, parent: this.head }); this.lids.visible = false; this.head.scale.setScalar(1.5); this.root.add(this.head);
    o.group.add(this.root); this.update(0);
  }
  private keepMany(w: Works, n: number) { const m = this.o.many(w, n); this.o.group.remove(m); this.root.add(m); m.castShadow = true; return m; }
  /** Down comes the stamp. */ stamp(then: () => void) { this.hit = 0; this.struck = false; this.onHit = then; }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private a = V(); private b = V(); private c = V(); private e = V();
  update(dt: number) {
    this.t += dt; const t = this.t, look = this.look ? this.root.worldToLocal(this.e.copy(this.look).add(this.o.group.position)) : null, busy = !look, k = damp(4, dt); this.hit += dt;
    // Head: down over the book, or up and over the counter at whoever it is, first with one eye and then the other.
    const peer = look ? clamp(look.x * 0.22, -0.7, 0.7) : 0.35 * Math.sin(t * 0.5), hi = lerp(2.72, 3.3, this.tall) + 0.04 * Math.sin(t * 1.1); this.a.set(busy ? -0.25 + 0.18 * Math.sin(t * 0.7) : peer * 0.6, busy ? hi - 0.62 : hi, busy ? 0.86 : lerp(0.82, 0.5, this.tall)); this.tip.lerp(this.a, dt ? k : 1);
    this.b.copy(look ?? this.c.set(-0.3 + 0.3 * Math.sin(t * 0.7), 1.1, 1.5)); if (look) this.b.y += 1.3; this.aim.lerp(this.b, dt ? damp(5, dt) : 1); this.head.position.copy(this.tip); const tilt = look ? 0.3 * Math.sin(Math.floor(t / 3.4) * 2.4) : 0; this.head.quaternion.setFromRotationMatrix(this.m.lookAt(this.aim, this.tip, V(Math.sin(tilt), Math.cos(tilt), 0)));
    if ((this.blink -= dt) < 0) this.blink = 2 + 4 * Math.abs(Math.sin(t * 7.7)); this.lids.visible = this.blink < 0.14;
    // The neck: an S, that has more or less in it.
    const p0: P3 = [0, 2.14, 0.17], h = this.tip; for (let i = 0; i < LINKS; i++) { const u = i / (LINKS - 1), v = 1 - u, bow = (1 - this.tall * 0.55) * (busy ? 0.8 : 1), x = lerp(p0[0], h.x, u), y = v * v * p0[1] + 2 * v * u * (h.y + 0.05) + u * u * (h.y - 0.03), z = lerp(p0[2], h.z - 0.13, u) + bow * (0.3 * Math.sin(u * Math.PI * 2) - 0.12 * Math.sin(u * Math.PI)), r = lerp(0.2, 0.092, smoothstep(0, 0.55, u)) * (1 + 0.03 * Math.sin(i * 2.1)); this.links.setMatrixAt(i, this.m.compose(this.c.set(x, y, z), this.q.identity(), this.a.set(r, r * 1.12, r))); } this.links.instanceMatrix.needsUpdate = true;
    const H = this.hit, up = H < 0.45 ? smoothstep(0, 0.4, H) : H < 0.56 ? 1 - smoothstep(0.45, 0.55, H) * 1.35 : -0.35 * smoothstep(1.2, 0.6, H); this.wings[1]!.rotation.set(-0.22 - up * 1.15 + 0.03 * Math.sin(t * 1.3), 0, 0.05); this.wings[0]!.rotation.set(busy ? -0.3 + 0.05 * Math.sin(t * 6) : -0.15, 0, busy ? 0.08 * Math.sin(t * 1.9) : -0.04); if (!this.struck && H > 0.53) { this.struck = true; this.onHit?.(); this.onHit = null; }
    this.body.rotation.x = 0.02 * Math.sin(t * 1.1); this.body.position.y = 0.01 * Math.sin(t * 1.1);
  }
}
/** A flat blade from `a` to `b`, pointed at the end. */
function feather(w: Works, a: P3, b: P3, r: number) { const N = 5; const up = Math.abs(b[1] - a[1]) > Math.abs(b[2] - a[2]); w.sheet(2, N, (i, j) => { const u = j / N, wide = r * Math.sin(Math.min(1, u * 1.15 + 0.22) * Math.PI) ** 0.6 * (1 - u * 0.3), x = lerp(a[0], b[0], u) + (i - 1) * wide, bow = (i === 1 ? 0.25 : 0) * r; return [x, lerp(a[1], b[1], u) + (up ? 0 : bow), lerp(a[2], b[2], u) + (up ? bow : 0)]; }); }
function ring(w: Works, at: P3, r: number, turn: number) { w.at(at[0], at[1], at[2], () => { const N = 16; for (let i = 0; i < N; i++) { const a = (i / N) * TAU, b = ((i + 1) / N) * TAU; w.rod([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], 0.006, 0.006, 5, false); } }, turn); }
