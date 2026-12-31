import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { PROPS } from '../../../render/strange/office-props';
import type { Act, Sight } from '../../field';
import type { Quarry, Target } from '../../munitions';
import { CREAM, DARKWOOD, GOLD, ISLES, WOOD } from './plan';
import { caught } from './quest';
import type { Office, Part } from './realm';
import { ping, puff, rustle, tune } from './sound';
import { CORIN, LETTER, WORDS, type Lost } from './words';

type V3 = THREE.Vector3; type P3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), I = ISLES.words, C = I.at, UP = V(0, 1, 0);
interface Bird { w: Lost; g: THREE.Group; wings: THREE.Mesh[]; pos: V3; vel: V3; perch: number; /** Seconds until it thinks again. */ wait: number; state: 'fly' | 'land' | 'sit'; seed: number }
/** A cage as big as a railway station, for the words that nobody uses. They come down if nobody chases them. */
export class Aviary implements Part {
  private birds: Bird[] = []; private flock: { mesh: THREE.InstancedMesh; side: number }[] = []; private perches: V3[] = []; private sign: THREE.Mesh[] = []; private made = -1; private gaps: string[] = []; private marks: Target[] = [];
  constructor(private o: Office) {}
  *build(): Generator<void> {
    const o = this.o, s = o.stage(), r = new Rng(0xb12d), R = I.hx;
    s.set(C.x, C.y, C.z, () => {
      // A parquet floor, in rings, and a path in from the tube to the train.
      for (let k = 0; k < 7; k++) { const a = (k / 7) * R, b = ((k + 1) / 7) * R; s.dye('wood', k % 2 ? [0.25, 0.13, 0.055] : [0.17, 0.08, 0.035]).at(0, 0.012, 0, () => s.lathe([[b, 0], [Math.max(0.01, a), 0]], 48)); } s.dye('brass', GOLD).at(0, 0.02, 0, () => s.lathe([[R * 0.43 + 0.1, 0], [R * 0.43, 0.012], [R * 0.43 - 0.1, 0]], 60));
      // The cage: twenty four ribs, hoops, and a crown with a finial that nobody has been able to dust.
      const rib = (a: number, v: number): P3 => { const y = v < 0.42 ? (v / 0.42) * 15 : 15 + Math.sin(((v - 0.42) / 0.58) * Math.PI * 0.5) * 17, q = v < 0.42 ? R - 0.6 : (R - 0.6) * Math.cos(((v - 0.42) / 0.58) * Math.PI * 0.5) + 0.8; return [Math.cos(a) * q, y, Math.sin(a) * q]; }; s.dye('brass', GOLD, 1.3);
      const open = (a: number) => { const p = rib(a, 0), t = Math.hypot(C.x + p[0] - I.tube.x, C.z + p[2] - I.tube.z), u = Math.hypot(C.x + p[0] - I.stop.x, C.z + p[2] - I.stop.z); return Math.min(t - 1, u) < 3.4; };
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, big = i % 2 === 0, gate = open(a); let was: P3 | null = null; for (let j = 0; j <= 15; j++) { const v = j / 15, q = rib(a, v); if (was && !(gate && v < 0.2) && (big || v < 0.72)) s.rod(was, q, big ? 0.12 : 0.05, big ? 0.12 : 0.05, big ? 6 : 5, false); was = q; } }
      for (const v of [0.18, 0.42, 0.62, 0.8, 0.93]) { for (let i = 0; i < 48; i++) s.rod(rib((i / 48) * TAU, v), rib(((i + 1) / 48) * TAU, v), 0.09, 0.09, 5, false); } for (let i = 0; i < 12; i++) { const p = rib((i / 12) * TAU + 0.2, 0.42); s.glow(p[0] * 0.86, p[1] - 1, p[2] * 0.86, 15, [11, 7.6, 4], true); } s.at(0, 32, 0, () => s.lathe([[1.4, 0], [1.2, 0.6], [0.4, 1], [0.35, 2], [0.8, 2.6], [0.3, 3.4], [0.001, 4.6]], 20));
      for (let i = 0; i < 48; i++) { const a = ((i + 0.5) / 48) * TAU; if (!open(a) && !open(a - 0.07) && !open(a + 0.07)) { const p = rib(a, 0); s.set(p[0], 0, p[2], () => s.wall(0, 0, 0, 3.7, 12, 0.3), Math.PI / 2 - a); } }
      // In the middle, a tree made out of shelves and lamp brackets, with books in it instead of leaves.
      s.dye('wood', DARKWOOD, 1.7).lathe([[3.1, 0], [2.4, 0.5], [1.25, 1.2], [0.9, 3], [0.7, 7], [0.5, 12]], 16); s.post(0, 0, 0, 1.5, 9); const tips: P3[] = []; for (let i = 0; i < 17; i++) { const a = i * 2.4, y = 3.4 + i * 0.55, l = 7.8 - i * 0.28, m: P3 = [Math.cos(a) * l * 0.55, y + 1.3, Math.sin(a) * l * 0.55], e: P3 = [Math.cos(a + 0.18) * l, y + 1.9 + 0.5 * Math.sin(i), Math.sin(a + 0.18) * l]; s.dye('wood', DARKWOOD, 1.7).rod([0, y - 0.4, 0], m, 0.2, 0.12, 7); s.rod(m, e, 0.12, 0.05, 7); tips.push(e); s.dye('wood', WOOD, 1.2).at(e[0], e[1], e[2], () => s.box(0, 0, 0, 1.5, 0.05, 0.5), -a); const n = r.int(3, 7); for (let k = 0; k < n; k++) s.at(e[0], e[1] + 0.05, e[2], () => { s.dye('cloth', ([[0.28, 0.05, 0.04], [0.05, 0.12, 0.2], [0.07, 0.17, 0.09], [0.4, 0.27, 0.09]] as Rgb[])[k % 4]!).box(-0.55 + k * 0.15, 0, 0, 0.12, r.range(0.32, 0.5), 0.36, 2); }, -a, 0, 0); s.dye('brass', GOLD).rod([m[0], m[1], m[2]], [m[0], m[1] - 1, m[2]], 0.012, 0.012, 4, false); s.dye('lamp', [1.25, 0.9, 0.5]).ball(m[0], m[1] - 1.1, m[2], 0.13, 8); if (i % 2 === 0) s.glow(m[0], m[1] - 1.1, m[2], 11, [10, 7, 3.8]); }
      for (const t of tips.slice(3)) this.perches.push(V(C.x + t[0], C.y + t[1] + 0.62, C.z + t[2]));
      // Perches, low enough to walk up to.
      for (let i = 0; i < 14; i++) { const a = i * 2.39996 + 0.7, d = 10 + (i % 4) * 4.1, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 1.15 + (i % 3) * 0.2; if (Math.hypot(C.x + x - I.tube.x, C.z + z - I.tube.z) < 6) continue; s.dye('brass', GOLD).at(x, 0, z, () => { s.lathe([[0.001, 0.04], [0.26, 0.04], [0.3, 0]], 16); s.rod([0, 0, 0], [0, h, 0], 0.03, 0.022, 7); s.rod([-0.42, h, 0], [0.42, h, 0], 0.024, 0.024, 7); s.ball(-0.42, h, 0, 0.04, 7); s.ball(0.42, h, 0, 0.04, 7); }, a); s.post(x, 0, z, 0.14, h); if (i % 3 === 0) s.hanging(x + 1.2, 5.2, z + 0.6, 22, 0.9, [0.06, 0.14, 0.3]); this.perches.unshift(V(C.x + x, C.y + h + 0.1, C.z + z)); }
      // Drifts of paper against the bars. Small words, mostly: "the".
      for (let i = 0; i < 420; i++) { const a = r.range(0, TAU), d = R - 1.4 - r.next() ** 2 * 9, k = r.range(0.4, 0.62); s.dye('paper', [k, k * 0.92, k * 0.76]).at(Math.cos(a) * d, 0.02 + r.next() * 0.24 * smoothstep(R - 6, R - 1, d), Math.sin(a) * d, () => s.quad([-0.13, 0, 0.09], [0.13, 0, 0.09], [0.13, 0.03, -0.09], [-0.13, 0, -0.09], 2), r.range(0, TAU), r.range(-0.5, 0.5)); }
    });
    // Corin's desk: a letter, one line from the end.
    const dx = I.tube.x + 7, dz = I.tube.z - 9; s.set(dx, C.y, dz, () => { s.dye('wood', WOOD, 1.5).solid(0, 0.72, 0, 1.9, 0.07, 0.95, 0.6); for (const x of [-0.7, 0.7]) s.box(x, 0, 0, 0.36, 0.72, 0.8); s.wall(0, 0, 0, 1.9, 0.78, 0.95); s.banker(-0.65, 0.79, 0.05, 0.3); s.dye('paper', CREAM).box(0.1, 0.795, 0.08, 0.32, 0.006, 0.44); s.dye('paper', CREAM, 0.8); for (let i = 0; i < 40; i++) s.at(0.1 + Math.sin(i * 9) * 1.5, 0.03, 0.9 + Math.cos(i * 5) * 0.8, () => s.ball(0, 0, 0, 0.055, 6)); s.at(0.1, 0, -0.9, () => PROPS.chair(s), 0); }, 2.5); s.glow(dx, C.y + 2.6, dz, 8, [8, 5.6, 3]); o.mesh(s); yield;
    // The words. One big sheet with all of them on it, folded twelve ways.
    const W = 1024, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, row = H / 13; g.fillStyle = '#efe6cf'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b1a22'; g.textAlign = 'center'; WORDS.forEach((w, i) => { g.font = `${row * 0.6}px Georgia, serif`; g.fillText(w.word, W / 2, row * (i + 0.7), W * 0.86); g.fillStyle = 'rgba(40,40,70,0.25)'; g.fillRect(W * 0.04, row * (i + 0.94), W * 0.92, 2); g.fillStyle = '#1b1a22'; }); g.font = `${row * 0.2}px Georgia, serif`; g.fillStyle = 'rgba(30,30,50,0.7)'; for (let k = 0; k < 4; k++) g.fillText('the and of a to in it is was for on as but at by or an be if so no up my we he do go me us', W / 2, row * (12.2 + k * 0.23), W * 0.95);
    const tex = o.keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = o.keep(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); mat.color.setRGB(0.62, 0.58, 0.5); const dull = o.keep(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); dull.color.setRGB(0.3, 0.27, 0.22);
    const wing = (i: number, side: number, k = 1) => { const q = o.keep(new THREE.BufferGeometry()), u0 = 0.5, u1 = side < 0 ? 0.02 : 0.98, v0 = 1 - (i + 0.98) / 13, v1 = 1 - (i + 0.02) / 13, x = side * 0.62 * k; q.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.17 * k, x, 0, -0.06 * k, x * 1.08, 0, 0.13 * k, 0, 0, 0.2 * k, 0, 0, -0.17 * k, x, 0, -0.06 * k], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v1, u1, v1, u1, v0, u0, v0, u0, v1, u1, v1], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); return q; };
    WORDS.forEach((w, i) => { const gr = new THREE.Group(), wings = [-1, 1].map((q) => { const m = new THREE.Mesh(wing(i, q), mat); gr.add(m); return m; }); const b = o.stage(); b.dye('paper', [0.62, 0.56, 0.43]); b.at(0, -0.015, 0, () => { b.rod([0, 0, -0.32], [0, -0.03, 0.1], 0.012, 0.05, 5); b.rod([0, -0.03, 0.1], [0, 0.07, 0.3], 0.05, 0.028, 5); b.rod([0, 0.07, 0.3], [0, 0.05, 0.42], 0.022, 0.003, 5); }); o.mesh(b, { move: true, parent: gr, shade: false }); o.group.add(gr); const a = (i / 12) * TAU; this.birds.push({ w, g: gr, wings, pos: V(C.x + Math.cos(a) * 12, C.y + 9 + (i % 5) * 1.5, C.z + Math.sin(a) * 12), vel: V(-Math.sin(a) * 4, 0, Math.cos(a) * 4), perch: -1, wait: 1 + i * 1.3, state: 'fly', seed: i * 1.7 }); });
    for (const side of [-1, 1]) { const m = o.keep(new THREE.InstancedMesh(wing(12, side, 0.62), dull, 110)); m.frustumCulled = false; o.group.add(m); this.flock.push({ mesh: m, side }); }
    // And the word from over the door, a letter at a time.
    for (const ch of 'WELCOME') { const m = o.sign(0.9, 1, (q, w, h) => { q.fillStyle = '#ffd27a'; q.strokeStyle = '#5a3a10'; q.lineWidth = 4; q.textAlign = 'center'; q.font = `bold ${h * 0.92}px Georgia, serif`; q.fillText(ch, w / 2, h * 0.84); q.strokeText(ch, w / 2, h * 0.84); }, { clear: true, k: 1.4 }); m.visible = false; m.material.side = THREE.DoubleSide; this.sign.push(m); }
    o.folk.add({ who: 'corin', at: V(dx - 1.6, C.y, dz + 0.6), turn: 2.4, cast: 2, cloth: [0.07, 0.11, 0.24], trim: [0.5, 0.52, 0.6], talk: () => this.chat() });
    for (const b of this.birds) this.marks.push({ key: b, mid: b.pos, r: 0.5, dead: false, soul: true, blow: () => this.scare(b) });
  }
  private get c() { return this.o.c; }
  private got(b: Bird) { return this.c.has(`w-${b.w.id}`); }
  private chat() {
    const c = this.c, h = (w: string) => c.has(w), s = !h('words') ? 'first' : h('word') ? 'after' : caught(this.o.book) >= 3 ? 'ready' : 'busy';
    this.o.play('corin', CORIN[s], (w) => { if (w === 'words') { c.done('words'); c.say('Catch three words', 'Walk up to them when they perch. They fly off if you run.'); } if (w === 'letter') { this.gaps = []; this.write(); } if (w === 'c2') this.o.transit.clue('c2'); });
  }
  /** The letter, as far as they have got. Three gaps, and whatever has been caught to put in them. */
  private write() {
    const n = this.gaps.length, mine = WORDS.filter((w) => this.c.has(`w-${w.id}`) && !this.gaps.includes(w.word.toLowerCase())), so = `${LETTER[0]} ${LETTER[1]} ${this.gaps[0] ?? '…'}${n > 0 ? `${LETTER[2]} ${this.gaps[1] ?? '…'}` : ''}${n > 1 ? `${LETTER[3]} ${this.gaps[2] ?? '…'}` : ''}`;
    if (n < 3) { this.o.say('corin', `“${so}” What goes there?`, mine.slice(0, 7).map((w) => ({ label: w.word, note: w.what.split('.')[0]! + '.', pick: () => { rustle(this.o.d); this.gaps.push(w.word.toLowerCase()); this.write(); } })), null); return; }
    this.o.say('corin', `“${so}${LETTER[4]}” Oh. It does not even make sense. It is exactly what I meant.`, [{ label: 'Send it', pick: () => { this.c.talk.close(); this.finish(); } }, { label: 'Let us try that again', pick: () => { this.gaps = []; this.write(); } }], null);
  }
  private finish() { this.made = 0; for (const b of this.birds) this.scare(b); tune(this.o.d, 0.05, 0.36, 9); this.o.busy = 4; }
  private catch(b: Bird) { const c = this.c, had = caught(this.o.book); c.done(`w-${b.w.id}`); this.scare(b); for (const [i, n] of [880, 1109, 1319].entries()) ping(this.o.d, n, 0.08, 0.9, 'triangle', i * 0.07); this.o.page(b.w.word, b.w.what); if (had < 3 && !c.has('word')) { const n = had + 1; if (n === 3) c.say('That is three', 'Take them to Corin Vale. You may catch the others too, if you like.'); } }
  private scare(b: Bird) { if (b.state !== 'fly') { puff(this.o.d, 2600, 0.12, 0.22); b.vel.set(Math.sin(b.seed * 9) * 4, 6, Math.cos(b.seed * 9) * 4); } b.state = 'fly'; b.perch = -1; b.wait = 7 + Math.random() * 6; }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = V(); private x = V(); private one = V(1, 1, 1); private near = false;
  update(dt: number, f: V3 | null) {
    if (!f || Math.hypot(f.x - C.x, f.z - C.z) > 150 || f.y > 200) { this.near = false; return; } const t = this.o.time, fast = this.c.walker && (this.c.walker.vel.length() > 5.8), v = this.v; if (!this.near) { this.near = true; }
    for (const b of this.birds) {
      b.wait -= dt; const d = f.distanceTo(b.pos), low = this.perches.length - 14; void low;
      if (b.state !== 'fly' && d < 9 && fast) this.scare(b);
      if (b.state === 'fly') {
        const a = b.seed, h = 7 + 5 * Math.sin(t * 0.13 + a * 2), w = t * 0.24 + a, rr = 13 + 7 * Math.sin(t * 0.1 + a * 3); v.set(C.x + Math.cos(w) * rr, C.y + h, C.z + Math.sin(w) * rr).sub(b.pos); b.vel.addScaledVector(v, dt * 0.7).multiplyScalar(Math.exp(-dt * 0.8)); if (b.vel.length() > 7) b.vel.setLength(7);
        if (b.wait < 0) { // The low ones near whoever is waiting are the ones they fancy.
          const free = this.perches.map((p, i) => ({ i, p })).filter((p) => p.p.y < C.y + 2.4 && !this.birds.some((q) => q.perch === p.i) && f.distanceTo(p.p) > 5); if (free.length) { free.sort((p, q) => Math.abs(p.p.distanceTo(f) - 10) - Math.abs(q.p.distanceTo(f) - 10)); b.perch = free[Math.floor(Math.random() * Math.min(4, free.length))]!.i; b.state = 'land'; } else b.wait = 3; }
      } else if (b.state === 'land') { const p = this.perches[b.perch]!; v.copy(p).sub(b.pos); const l = v.length(); if (l < 0.12) { b.state = 'sit'; b.vel.set(0, 0, 0); b.wait = 16 + Math.random() * 12; rustle(this.o.d, 0.03); } else { b.vel.lerp(v.multiplyScalar(Math.min(5, l * 1.6 + 0.3) / l), damp(4, dt)); } }
      else { b.pos.lerp(this.perches[b.perch]!, damp(10, dt)); if (b.wait < 0) this.scare(b); }
      b.pos.addScaledVector(b.vel, dt); const g = b.g; g.position.copy(b.pos); let yaw = Math.atan2(b.vel.x, b.vel.z); if (b.state === 'sit') yaw = Math.atan2(f.x - b.pos.x, f.z - b.pos.z) + (d > 8 ? Math.sin(t * 0.7 + b.seed) * 0.8 : 0); g.rotation.y += Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)) * damp(6, dt); g.rotation.x = b.state === 'sit' ? -0.25 : clamp(-b.vel.y * 0.1, -0.6, 0.6);
      const flap = b.state === 'sit' ? 0.5 + 0.09 * Math.sin(t * 2 + b.seed) : 0.75 * Math.sin(t * (11 + (b.seed % 3)) + b.seed) + 0.15; b.wings[0]!.rotation.set(b.state === 'sit' ? 1.1 : 0, 0, -flap * (b.state === 'sit' ? 0.35 : 1)); b.wings[1]!.rotation.set(b.state === 'sit' ? 1.1 : 0, 0, flap * (b.state === 'sit' ? 0.35 : 1));
    }
    // The small words go about in a crowd, as they do.
    for (const { mesh, side } of this.flock) { for (let i = 0; i < 110; i++) { const s = i * 0.37, w = t * (0.3 + (i % 5) * 0.012) + s * 0.21, rr = 15 + 5 * Math.sin(t * 0.21 + s) + (i % 7) * 0.5, y = 17 + 5 * Math.sin(t * 0.17 + s * 0.5) + (i % 9) * 0.4; v.set(C.x + Math.cos(w) * rr, C.y + y, C.z + Math.sin(w) * rr); this.q.setFromAxisAngle(UP, -w).multiply(this.q2.setFromAxisAngle(AXZ, side * 0.8 * Math.sin(t * 13 + s * 5))); mesh.setMatrixAt(i, this.m.compose(v, this.q, this.one)); } mesh.instanceMatrix.needsUpdate = true; }
    if (this.made >= 0) { this.made += dt; const at = this.o.folk.body('corin')!.at, u = this.made; this.sign.forEach((m, i) => { m.visible = true; const k = smoothstep(i * 0.3, i * 0.3 + 2.4, u), a = i * 1.2 + (1 - k) * 5, r = (1 - k) * 12, up = u > 8 ? (u - 8) ** 2 * 2 : 0; const side = V(I.at.x - at.x, 0, I.at.z - at.z).normalize(), x = V().crossVectors(UP, side); m.position.set(at.x, C.y + 3.4 + (1 - k) * 14 + up + 0.06 * Math.sin(t * 2 + i), at.z).addScaledVector(side, 1.2).addScaledVector(x, (i - 3) * 0.82).add(this.x.set(Math.cos(a) * r, 0, Math.sin(a) * r)); m.lookAt(V(f.x, m.position.y, f.z).add(this.o.group.position)); m.rotation.y += (1 - k) * 9; }); if (u > 4.6 && !this.c.has('word')) { this.c.done('word'); this.c.audio.discover(); this.c.announce('The word over the door', 'Take it to the clerk', 5); } if (u > 11) { this.made = -1; for (const m of this.sign) m.visible = false; } }
  }
  private q2 = new THREE.Quaternion();
  acts(f: V3): Act[] { if (!this.c.has('words') || Math.hypot(f.x - C.x, f.z - C.z) > 40 || Math.abs(f.y - C.y) > 9) return []; return this.birds.filter((b) => b.state === 'sit' && !this.got(b) && b.pos.distanceTo(f) < 4).map((b) => ({ key: `bird-${b.w.id}`, pos: V(b.pos.x, C.y, b.pos.z), reach: 2.5, label: `Catch the word “${b.w.word}”`, do: () => this.catch(b) })); }
  sights(f: V3): Sight[] { if (!this.c.has('words') || Math.hypot(f.x - C.x, f.z - C.z) > 32) return []; return this.birds.filter((b) => b.state === 'sit' && b.pos.distanceTo(f) < 22 && b.pos.y < C.y + 2.6).map((b) => ({ key: `w-${b.w.id}`, pos: V(b.pos.x, b.pos.y + 0.75, b.pos.z), label: b.w.word, sub: this.got(b) ? 'You have this one' : 'Walk, do not run', css: '#bcd8ff' })); }
  mark(k: string): V3 | null { if (k !== 'bird') return null; const f = this.c.feet; if (!f) return null; const s = this.birds.filter((b) => b.state === 'sit' && !this.got(b)).sort((a, b) => a.pos.distanceTo(f) - b.pos.distanceTo(f))[0]; return s ? V(s.pos.x, s.pos.y + 0.5, s.pos.z) : null; }
  quarry: Quarry = { line: (from, dir, max) => { let best: ReturnType<Quarry['line']> = null; for (const t of this.marks) { const d = this.x.copy(t.mid).sub(from).dot(dir); if (d < 0 || d > (best?.d ?? max)) continue; if (this.x.copy(from).addScaledVector(dir, d).distanceTo(t.mid) < t.r) best = { d, head: false, t }; } return best; }, near: (at, r, out) => { for (const t of this.marks) if (t.mid.distanceTo(at) < r) out.push(t); }, noise: (at, loud) => { for (const b of this.birds) if (b.pos.distanceTo(at) < 10 + loud * 20) this.scare(b); } };
}
const AXZ = V(0, 0, 1);
