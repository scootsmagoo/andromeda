import * as THREE from 'three';
import { Rng, hash32 } from '../../../../core/rng';
import { K, Kit } from '../../../../render/stationkit';
import { itemGeo, thingGeo, thingMat } from '../../../../render/things';
import { cat, dog, hen, moth, wing } from '../../../../render/capital/shopgoods';
import type { Rgb } from '../../../../core/math';
import type { PlanetBody } from '../../../../render/planet';
import { freshBag, mendBag, type HomeBag } from '../../../../universe/dwelling';
import { GOOD, GOODS, type Good } from '../../../../universe/goods';
import type { TalkOption, TalkView } from '../../../../ui/talk';
import type { Act, Ctx, Layer } from '../../../field';
import { gone, stagedBy, wardrobe, type Stage, type Wardrobe } from '../../../wares';
import type { WorldLayer } from '../../kit';
import { Album } from '../home/album';
import { note } from '../home/music';
/** The list of presents is not itself somebody to give presents to. */ const PACK = 'You look through your pack.';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), b = V(), d = V(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
/** The animal that is out, and who has been given what. */
interface More extends Wardrobe { pet?: string; /** By name: what, and how often. */ gave?: Record<string, [id: string, n: number]> }
/** Somewhere flat to put things: the street about the player's feet, or the floor of a room. Own metres, +y up, +z the way they face. */
interface Floor { root: THREE.Group; room: unknown }
/** A tune for a box, in half tones over its lowest note; -99 is a rest. Two beats to a bar. */
const TUNES: readonly { beat: number; low: number; n: readonly number[] }[] = [
  { beat: 0.46, low: 72, n: [4, 7, 12, -99, 11, 7, 4, -99, 5, 9, 12, -99, 11, 7, 2, -99, 4, 7, 12, 14, 16, 14, 12, -99, 9, 11, 7, 5, 4, 2, 0, -99] },
  { beat: 0.19, low: 72, n: [0, 4, 7, 4, 12, -99, 7, -99, 5, 9, 12, 9, 11, -99, 7, -99, 0, 4, 7, 4, 12, 11, 9, 7, 5, 4, 2, 4, 0, -99, 0, -99, 7, 9, 11, 12, 14, -99, 11, -99, 12, 7, 4, 7, 0, -99, 0, -99] },
  { beat: 0.3, low: 67, n: [0, -99, 0, 0, 5, -99, 5, -99, 7, -99, 7, 7, 10, -99, 5, -99, 9, -99, 9, 7, 5, -99, 7, -99, 2, -99, 1, -99, 0, -99, -99, -99] },
  { beat: 0.42, low: 69, n: [0, 3, 7, -99, 5, 3, 7, -99, 10, 8, 7, 5, 7, -99, 3, -99, 0, 3, 7, -99, 12, 10, 7, -99, 8, 7, 5, 3, 2, 3, 0, -99] },
];
/** Round, and soft at the edge: one small picture, kept. */
let dot_: THREE.DataTexture | null = null;
function dot() { if (dot_) return dot_; const n = 32, D = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const q = Math.hypot((i % n) + 0.5 - n / 2, Math.floor(i / n) + 0.5 - n / 2) / (n / 2), k = Math.max(0, 1 - q), v = Math.round(255 * Math.min(1, k * k * 1.6)); D.fill(v, i * 4, i * 4 + 4); } dot_ = new THREE.DataTexture(D, n, n); dot_.magFilter = dot_.minFilter = THREE.LinearFilter; dot_.needsUpdate = true; return dot_; }
/** Sparks that somebody paid for: up in one go, out in a ball or a ring, and down. */
class Sparks {
  readonly pts: THREE.Points; private p: Float32Array; private v: Float32Array; private c: Float32Array; private k: Float32Array; private life: Float32Array; private at = 0; busy = 0;
  constructor(readonly n: number, size: number) { const g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3).fill(1e6); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.k = new Float32Array(n * 3); this.life = new Float32Array(n); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); this.pts = new THREE.Points(g, new THREE.PointsMaterial({ map: dot(), size, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.pts.frustumCulled = false; }
  put(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: Rgb, life: number) { const i = this.at = (this.at + 1) % this.n; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.k.set(c, i * 3); this.life[i] = life; this.busy = Math.max(this.busy, life); }
  step(dt: number, fall: number, drag: number) { if (this.busy <= 0) return; this.busy -= dt; const D = Math.exp(-dt * drag); for (let i = 0; i < this.n; i++) { const o = i * 3; if (this.life[i]! <= 0) { if (this.p[o]! < 1e5) { this.p[o] = 1e6; this.c[o] = this.c[o + 1] = this.c[o + 2] = 0; } continue; } this.life[i]! -= dt; for (let j = 0; j < 3; j++) { this.v[o + j]! *= D; if (j === 1) this.v[o + 1]! -= fall * dt; this.p[o + j]! += this.v[o + j]! * dt; } const f = Math.min(1, Math.max(0, this.life[i]!) * 1.4); for (let j = 0; j < 3; j++) this.c[o + j] = this.k[o + j]! * f * f; } const g = this.pts.geometry; (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true; (g.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true; }
  dispose() { this.pts.removeFromParent(); this.pts.geometry.dispose(); (this.pts.material as THREE.Material).dispose(); }
}
/** One thing that is out on the ground. */
interface Out { id: string; f: Floor; m: THREE.Mesh | null; t: number; pos: V3; dir: number; step(o: Out, dt: number): boolean; end?(): void; still?: boolean }
const PETS = { cat: { h: 0.14, z: [-0.09, 0.09], x: 0.045, r: 0.013, body: cat }, dog: { h: 0.2, z: [-0.14, 0, 0.14], x: 0.06, r: 0.019, body: dog }, hen: { h: 0.09, z: [0], x: 0.03, r: 0.006, body: hen }, moth: { h: 0, z: [], x: 0, r: 0, body: moth } } as const;
/** An animal that goes where the player goes: a body, legs that step, and a mind for little else. */
class Pet {
  readonly g = new THREE.Group(); private legs: THREE.Mesh[] = []; private tail: THREE.Mesh | null = null; readonly pos = V(); readonly face = V(0, 0, 1); private gait = 0; private still = 0; private say = 20; readonly kind: keyof typeof PETS; private hop = 0;
  constructor(readonly good: Good, mat: THREE.Material) {
    this.kind = (good.does as { pet: keyof typeof PETS }).pet; const P = PETS[this.kind], t = [...good.tint] as Rgb, u = [...good.two] as Rgb, mesh = (n: string, f: (k: Kit) => void) => { const m = new THREE.Mesh(thingGeo(`pet:${good.id}:${n}`, f), mat); m.castShadow = true; return m; };
    this.g.add(mesh('body', (k) => P.body(k, t, u, good.glow ?? 0))); for (const z of P.z) for (const s of [-1, 1]) { const l = mesh('leg', (k) => { k.mat(this.kind === 'hen' ? u : t, K.metal).rod([0, 0, 0], [0, -P.h + 0.004, 0], P.r, 7, P.r * 0.85); k.ball(0, -P.h + P.r, 0.008, P.r * 1.25, 7, P.r); }); l.position.set(s * P.x, P.h + 0.015, z); l.userData.o = (z > 0 ? 0 : Math.PI) + (s > 0 ? Math.PI : 0) + (z === 0 && P.z.length > 1 ? Math.PI : 0); this.g.add(l); this.legs.push(l); }
    if (this.kind === 'moth') for (const s of [-1, 1]) { const w = mesh(`w${s}`, (k) => wing(k, t, u, s)); w.userData.s = s; this.g.add(w); this.legs.push(w); } else if (this.kind !== 'hen') { const l = this.kind === 'cat' ? 0.17 : 0.12; this.tail = mesh('tail', (k) => { k.mat(t, K.metal).rod([0, 0, 0], [0, l * 0.7, -l * 0.3], 0.012, 7, 0.01); k.rod([0, l * 0.7, -l * 0.3], [0.01, l * 1.3, -l * 0.25], 0.01, 7, 0.006); }); this.tail.position.set(0, this.kind === 'cat' ? 0.19 : 0.27, this.kind === 'cat' ? -0.14 : -0.2); this.g.add(this.tail); }
  }
  /** `feet` and `look` in the floor's axes, whose up is `up`; `h` puts a point on the ground. */
  step(dt: number, t: number, feet: V3, look: V3, up: V3, h: (p: V3) => void, c: Ctx) {
    const fly = this.kind === 'moth'; d.copy(look).cross(up).normalize(); a.copy(feet).addScaledVector(d, 0.75 + (fly ? 0.1 * Math.sin(t) : 0)).addScaledVector(look, fly ? 0.5 * Math.sin(t * 0.6) : -0.35); const far = a.distanceTo(this.pos); if (far > 22) { this.pos.copy(a); } b.copy(a).sub(this.pos); b.addScaledVector(up, -b.dot(up)); const l = b.length(), v = l < (this.gait ? 0.25 : 0.9) ? 0 : Math.min(7.5, 0.6 + l * 1.7);
    if (v && l > 1e-3) { b.multiplyScalar(1 / l); this.pos.addScaledVector(b, Math.min(l, v * dt)); this.face.lerp(b, Math.min(1, dt * 7)); this.still = 0; } else this.still += dt; this.face.addScaledVector(up, -this.face.dot(up)); if (this.face.lengthSq() < 1e-4) this.face.copy(look); this.face.normalize(); h(this.pos); this.gait = v;
    this.g.position.copy(this.pos); d.copy(up).cross(this.face).normalize(); m4.makeBasis(d, up, this.face); this.g.quaternion.setFromRotationMatrix(m4); this.hop = Math.max(0, this.hop - dt * 2); const lift = fly ? 1.55 + 0.12 * Math.sin(t * 2.1) : Math.abs(Math.sin(t * v * 3)) * 0.012 * Math.min(1, v) + Math.sin(this.hop * Math.PI) * 0.16; this.g.position.addScaledVector(up, lift);
    const w = t * (4 + v * 5); if (fly) for (const m of this.legs) m.rotation.z = (m.userData.s as number) * (0.35 + 0.6 * Math.sin(t * 24)); else for (const m of this.legs) m.rotation.x = v ? Math.sin(w + (m.userData.o as number)) * Math.min(0.75, 0.25 + v * 0.12) : m.rotation.x * 0.85;
    if (this.tail) this.tail.rotation.z = Math.sin(t * (this.kind === 'dog' ? 11 : 1.6)) * (this.kind === 'dog' ? 0.5 : 0.3); if (this.kind === 'hen' && !v) this.g.rotateX(Math.max(0, Math.sin(t * 1.3) - 0.75) * 1.6);
    if ((this.say -= dt) < 0) { this.say = 25 + 30 * ((t * 7.3) % 1); this.voice(c, 0.35); }
  }
  voice(c: Ctx, near: number) { if (this.kind === 'cat') c.audio.mew(this.good.price); else if (this.kind === 'dog') c.audio.rap('drum', near, 0.9); else if (this.kind === 'hen') { c.audio.rap('china', near, 0.4); c.audio.rap('china', near, 0.3); } else c.audio.chime(96, near * 0.5); }
  stroke(c: Ctx) { this.hop = 1; if (this.kind === 'cat') c.audio.purr(); else this.voice(c, 1); c.say(this.good.name, { cat: 'It purrs at a fixed pitch. It means it all the same.', dog: 'It leans on your leg. It is heavier than it looks.', hen: 'It looks at you with one eye, then checks with the other.', moth: 'It settles on your finger for as long as you hold still.' }[this.kind]); }
  dispose() { this.g.removeFromParent(); }
}

/** What has been bought in a shop and is now being used: clockwork, fireworks, music boxes, pets, presents. On every world, in every room. */
class Wares implements Layer, Stage {
  private outs: Out[] = []; private floors = new Set<Floor>(); private pet: Pet | null = null; private petIn: unknown = null; private off: (() => void)[]; private soon: string[] = []; private album: Album; private tune: { i: number; t: number; n: number } | null = null; private wait = 0;
  constructor(private body: PlanetBody, private c: Ctx) { this.off = [stagedBy(c, this), (() => { const f = (t: TalkView) => this.gifts(t); c.talk.more.add(f); return () => void c.talk.more.delete(f); })()]; this.album = new Album(c, () => { const g = c.bag<HomeBag>('home', freshBag); mendBag(g); return g; }, () => undefined); }
  private get bag() { return wardrobe(this.c) as More; }
  // ---- Stage
  can(id: string): string | null { const e = GOOD[id]!.does; if (this.soon.length > 3) return 'You have enough in hand'; if ('toy' in e && (e.toy === 'rocket' || e.toy === 'fountain' || e.toy === 'glider') && this.c.room) return 'Take it outside first'; return null; }
  out(id: string): string | null {
    const g = GOOD[id]!, e = g.does; if ('pet' in e) { const B = this.bag; if (B.pet === id) { delete B.pet; this.c.keep(); return `${g.name}: back in its box`; } B.pet = id; this.c.keep(); return `${g.name} is coming with you`; }
    this.soon.push(id); return 'toy' in e ? { beetle: 'Wound up', marcher: 'Wound up', bubbles: 'You blow', rocket: 'The fuse is lit. Stand back', fountain: 'The fuse is lit. Stand back', crackers: 'The fuse is lit', tune: 'You open the lid', glider: 'You throw it', top: 'Off it goes', camera: 'Hold still: the picture is taken when you close this page' }[e.toy] : null;
  }
  /** Flat ground at the player's feet, the way they look, for something to happen on. */
  private ground(): Floor | null {
    const c = this.c, w = c.walker; if (!w || !c.feet) return null; const root = new THREE.Group(), up = c.room ? UP : d.copy(c.feet).normalize(); a.copy(w.look); a.addScaledVector(up, -a.dot(up)); if (a.lengthSq() < 1e-6) a.set(0, 0, 1).addScaledVector(up, -up.z); a.normalize(); b.copy(up).cross(a).normalize(); m4.makeBasis(b, up, a); root.quaternion.setFromRotationMatrix(m4); root.position.copy(c.feet); (c.room ? c.room.deck.group : this.body.group).add(root); const f = { root, room: c.room }; this.floors.add(f); return f;
  }
  private start(id: string) {
    const g = GOOD[id], e = g?.does, c = this.c; if (!g || !e || !('toy' in e)) return; if (e.toy === 'camera') { c.audio.tink('pistol' as never, 1, 0); this.album.take('With the box camera', this.body.def.name); c.say('Photographed', 'It hangs in your house, if you have one'); return; } if (e.toy === 'tune') { this.tune = { i: e.n ?? 0, t: 0, n: 0 }; c.say(g.name, 'It plays twice through'); return; }
    const f = this.ground(); if (!f) return; const mesh = () => { const m = new THREE.Mesh(itemGeo(id), thingMat(c.world, f.room ? c.world.self : this.body.lit).mat); m.castShadow = true; f.root.add(m); return m; }, o: Out = { id, f, m: null, t: 0, pos: V(0.15, 0, 0.9), dir: 0, step: () => true }, near = () => { const p = this.local(f); return p ? Math.max(0, 1 - p.distanceTo(o.pos) / 16) : 0; };
    if (e.toy === 'beetle') { o.m = mesh(); o.step = (o, dt) => { const v = 0.34 * Math.min(1, Math.max(0, (34 - o.t) / 6)); o.still = v <= 0; o.dir += dt * 0.16 * v * 3; o.pos.x += Math.sin(o.dir) * v * dt; o.pos.z += Math.cos(o.dir) * v * dt; o.m!.rotation.set(0, o.dir + Math.sin(o.t * 16) * 0.09 * (v ? 1 : 0), 0); if (v && Math.floor(o.t * 9) !== Math.floor((o.t - dt) * 9)) c.audio.rap('metal', near() * 0.4, 0.12); return o.t < 240; }; }
    else if (e.toy === 'marcher') { o.m = mesh(); o.m.scale.setScalar(1.3); let fell = 0; o.step = (o, dt) => { if (o.t > 24 || fell) { if (!fell) c.audio.rap('metal', near(), 0.7); fell = Math.min(1, fell + dt * 3); o.still = true; o.m!.rotation.x = fell * fell * 1.5; return o.t < 240; } o.pos.z += 0.36 * dt; const s = Math.sin(o.t * 9); o.m!.rotation.z = s * 0.1; o.pos.y = Math.abs(s) * 0.006; if (Math.floor(o.t * 2.9) !== Math.floor((o.t - dt) * 2.9)) c.audio.rap('metal', near() * 0.5, 0.25); return true; }; }
    else if (e.toy === 'top') { o.m = mesh(); o.m.scale.setScalar(1.2); o.step = (o, dt) => { const k = Math.max(0, 1 - o.t / 45); o.still = k <= 0; o.m!.rotation.set(Math.sin(o.t * 5) * 0.5 * (1 - k) ** 3 + (k ? 0 : 1.2), o.m!.rotation.y + dt * 30 * Math.sqrt(k), 0); o.pos.x += Math.cos(o.t * 0.5) * 0.05 * dt * k; if (k > 0.05 && Math.floor(o.t / 1.6) !== Math.floor((o.t - dt) / 1.6)) c.audio.drone(69, near() * 0.3, 2); return o.t < 200; }; }
    else if (e.toy === 'glider') { o.m = mesh(); o.m.scale.setScalar(1.5); c.audio.whoosh(0.3); o.pos.set(0.2, 1.5, 0.5); let vy = 1.2, v = 7; o.step = (o, dt) => { if (o.pos.y <= 0.02) { o.still = true; o.pos.y = 0.02; o.m!.rotation.set(0, o.dir, 0); return o.t < 240; } v += (4.2 - v) * dt; vy += (-0.55 + Math.sin(o.t * 2) * 0.5 - vy) * dt * 1.3; o.dir += Math.sin(o.t * 0.9) * dt * 0.35; o.pos.x += Math.sin(o.dir) * v * dt; o.pos.z += Math.cos(o.dir) * v * dt; o.pos.y += vy * dt; o.m!.rotation.set(-vy * 0.25, o.dir, Math.sin(o.t * 0.9) * -0.4, 'YXZ'); return true; }; }
    else if (e.toy === 'bubbles') { const n = 46, mat = new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), I = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), mat, n); I.frustumCulled = false; f.root.add(I); const r = new Rng(hash32(Math.floor(c.time * 60), 3)), S = Array.from({ length: n }, (_, i) => ({ t0: i * 0.11, x: r.range(-0.1, 0.1), vx: r.range(-0.35, 0.35), vy: r.range(0.12, 0.5), vz: r.range(0.5, 1.5), s: r.range(0.018, 0.075), w: r.range(1, 3), end: r.range(5, 13) })); c.audio.bubbles(6, 0.7); o.step = (o) => { for (let i = 0; i < n; i++) { const s = S[i]!, t = o.t - s.t0, k = t < 0 || t > s.end ? 0 : s.s * Math.min(1, t * 5); const z = (1 - Math.exp(-t * 0.7)) / 0.7; a.set(s.x + s.vx * t * 0.5 + 0.08 * Math.sin(t * s.w), 1.5 + s.vy * t * 0.8 + 0.05 * Math.sin(t * s.w * 1.3), 0.35 + s.vz * z); I.setMatrixAt(i, m4.makeScale(k, k, k).setPosition(a)); } I.instanceMatrix.needsUpdate = true; return o.t < 18; }; o.end = () => { I.removeFromParent(); I.geometry.dispose(); mat.dispose(); I.dispose(); }; }
    else this.fire(o, g, e.toy, e.n ?? 0, mesh, near);
    if (o.m) o.m.position.copy(o.pos); this.outs.push(o); if (this.outs.length > 8) this.drop(this.outs[0]!);
  }
  private fire(o: Out, g: Good, toy: string, n: number, mesh: () => THREE.Mesh, near: () => number) {
    const c = this.c, S = new Sparks(toy === 'rocket' ? 620 : 260, toy === 'rocket' ? 0.55 : 0.07); o.f.root.add(S.pts); o.pos.set(0, 0, toy === 'crackers' ? 1.6 : 3.2); o.end = () => S.dispose(); const r = Math.random, own: Rgb[] = [[[5, 0.7, 0.35], [6, 3.4, 0.6]], [[6, 3.4, 0.7], [6, 2.6, 0.3]], [[0.4, 3.2, 5], [0.7, 5, 1.6]]][n % 3]! as Rgb[]; c.audio.fuse(1, 0.4); let owed = 0;
    if (toy !== 'rocket') { o.m = mesh(); if (toy === 'crackers') o.m.rotation.x = Math.PI / 2; let k = 0; o.step = (o, dt) => { if (toy === 'fountain') { const on = o.t > 1 && o.t < 16; owed += on ? dt * 150 : 0; while (owed > 1) { owed--; const s = 0.55 * Math.sqrt(r()), w = r() * 6.283; S.put(o.pos.x, 0.2, o.pos.z, Math.cos(w) * s, 3.6 + r() * 2.2, Math.sin(w) * s, r() < 0.2 ? [5, 3.4, 1.6] : [4, 4.2, 5], 0.7 + r() * 0.7); } if (on && Math.floor(o.t * 5) !== Math.floor((o.t - dt) * 5)) c.audio.spout(0.9, near() * 0.25); } else if (o.t > 1 && k < 40 && o.t > 1 + k * 0.085) { k++; c.audio.rap('wood', Math.max(0.2, near()), 1); c.audio.snap(near() * 0.7, 0.4); for (let i = 0; i < 6; i++) S.put(o.pos.x + (r() - 0.5) * 0.5, 0.05 + r() * 0.15, o.pos.z + (r() - 0.5) * 0.5, (r() - 0.5) * 5, r() * 4, (r() - 0.5) * 5, [6, 3, 1], 0.16 + r() * 0.2); } S.step(dt, 7, 0.3); if (o.t > 17) o.m!.visible = false; return o.t < 19; }; return; }
    // Up in a second and a half, a breath, and out.
    o.m = mesh(); let burst = false; o.step = (o, dt) => {
      const t = o.t - 1.3, up = 1.9, top = 62; if (t > 0 && t < up) { const y = top * (1 - (1 - t / up) ** 2); if (o.m!.visible && t < 0.1) { c.audio.whoosh(0.9); } o.pos.y = y; for (let i = 0; i < 3; i++) S.put(o.pos.x + (r() - 0.5) * 0.3, y - r() * 1.5, o.pos.z, (r() - 0.5) * 1.5, -6 * r(), (r() - 0.5) * 1.5, [3, 1.6, 0.6], 0.3 + r() * 0.5); }
      if (t >= up && !burst) { burst = true; o.m!.visible = false; c.audio.boom(0.35, 0.6); const N = n === 1 ? 240 : 190; for (let ring = 0; ring < (n === 2 ? 2 : 1); ring++) for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, w = i * 2.39996, s = Math.sqrt(1 - y * y), v = (n === 2 ? (ring ? 13 : 26) : n === 1 ? 17 : 27) * (0.94 + r() * 0.12); if (n === 2) S.put(o.pos.x, top, o.pos.z, Math.cos(w) * v, 2.4 * Math.sin(w * 3) + (ring ? 4 : 0), Math.sin(w) * v, own[ring]!, 2.6 + r() * 0.5); else S.put(o.pos.x, top, o.pos.z, Math.cos(w) * s * v, y * v + 2, Math.sin(w) * s * v, own[i % 2]!, n === 1 ? 3.6 + r() * 1.4 : 2.1 + r() * 0.7); } }
      S.step(dt, burst ? (n === 1 ? 5 : 3) : 2, burst ? 1.25 : 0.5); return t < up + 6;
    }; void g;
  }
  private local(f: Floor): V3 | null { const c = this.c; if (!c.feet || f.room !== c.room) return null; return a.copy(c.feet).sub(f.root.position).applyQuaternion(q.copy(f.root.quaternion).invert()); }
  private drop(o: Out) { const i = this.outs.indexOf(o); if (i >= 0) this.outs.splice(i, 1); o.end?.(); o.m?.removeFromParent(); o.f.root.removeFromParent(); this.floors.delete(o.f); }
  acts(feet: V3): Act[] { return this.near(feet); }
  private near(feet: V3): Act[] {
    const l: Act[] = []; for (const o of this.outs) { if (!o.m || !o.still) continue; const p = V().copy(o.pos).applyQuaternion(o.f.root.quaternion).add(o.f.root.position); if (p.distanceToSquared(feet) < 9) l.push({ key: `ware${o.id}`, pos: p, reach: 1.5, label: `Pick up the ${GOOD[o.id]!.name.toLowerCase()}`, do: () => { this.c.audio.pocket(); this.drop(o); } }); }
    if (this.pet && this.pet.g.visible && this.pet.pos.distanceToSquared(feet) < 3) { const p = this.pet; l.push({ key: 'warepet', pos: p.pos.clone(), reach: 1.05, label: `Stroke the ${p.good.name.toLowerCase()}`, do: () => p.stroke(this.c) }); } return l;
  }
  update(dt: number, c: Ctx) {
    this.c = c; if (c.free && c.walker && this.soon.length && (this.wait -= dt) <= 0) { this.start(this.soon.shift()!); this.wait = 0.5; }
    for (let i = this.outs.length - 1; i >= 0; i--) { const o = this.outs[i]!; if (o.f.room && o.f.room !== c.room) { this.drop(o); continue; } o.t += dt; if (!o.step(o, dt)) this.drop(o); else o.m?.position.copy(o.pos); }
    const T = this.tune; if (T) { const S = TUNES[T.i % 4]!; T.t += dt; while (T.t > T.n * S.beat * (1 + 0.25 * (T.n > S.n.length * 1.7 ? (T.n / S.n.length - 1.7) : 0))) { const x = S.n[T.n % S.n.length]!; if (x > -50) note(c, 'glass', S.low + x, 0.55); if (++T.n >= S.n.length * 2) { this.tune = null; break; } } }
    this.walkPet(dt);
  }
  /** Which tune is in the air, if any: 0 lullaby, 1 polka, 2 march, 3 the river song. */ get playing() { return this.tune?.i ?? null; }
  private walkPet(dt: number) {
    const c = this.c, id = this.bag.pet, g = id ? GOOD[id] : undefined, want = g && 'pet' in g.does && (c.deals.p.pack[g.id] ?? 0) > 0 && c.walker && c.feet && !c.riding ? g : null, room = c.room;
    if (!want || (this.pet && (this.pet.good !== want || this.petIn !== room))) { this.pet?.dispose(); this.pet = null; } if (!want || !c.feet || !c.walker) return;
    if (!this.pet) { this.pet = new Pet(want, thingMat(c.world, room ? c.world.self : this.body.lit).mat); this.petIn = room; (room ? room.deck.group : this.body.group).add(this.pet.g); a.copy(c.walker.look); this.pet.pos.copy(c.feet).addScaledVector(a, -1); }
    const up = room ? UP : d.copy(c.feet).normalize().clone(), feet = c.feet, R = this.body.def.radius; a.copy(c.walker.look).addScaledVector(up, -c.walker.look.dot(up)).normalize();
    this.pet.step(Math.min(dt, 0.1), c.time, feet, b.copy(a).clone(), up, (p) => { if (room) { p.y = room.deck.floor(p.x, feet.y + 0.2, p.z) ?? feet.y; return; } const h = feet.length() - R, g2 = this.body.heightAt(d.copy(p).normalize()); p.setLength(R + (Math.abs(g2 - h) < 2.5 && !c.city ? g2 : h)); }, c);
  }
  // ---- Presents
  /** In with whatever else there is to say to somebody: something out of the pack, and what became of the last one. */
  private gifts(t: TalkView): TalkOption[] {
    if (t.radio || t.line === PACK || t.css === '#ffcf8a' || !t.name || !t.title || !/bye|nothing|nowhere|leave|looking|should go|today|good (day|evening)|thank|i see/i.test(t.options[t.options.length - 1]?.label ?? '')) return []; const c = this.c, P = c.deals.p.pack, B = this.bag, had = B.gave?.[t.name], l = GOODS.filter((g) => P[g.id]! > 0 && !('item' in g.does) && !('arm' in g.does)); const o: TalkOption[] = [], say = (line: string) => c.talk.open({ name: t.name, title: t.title, css: t.css, line, options: [{ label: 'Goodbye', pick: () => c.talk.close() }] });
    if (had && GOOD[had[0]]) { const g = GOOD[had[0]]!; o.push({ label: `Ask about the ${g.name.toLowerCase()}`, pick: () => say('wear' in g.does ? `I have it on when nobody is looking. Then I look.` : 'eat' in g.does ? 'I shared it. Mostly. I shared the paper.' : 'read' in g.does ? 'I am on page nine. I have been on page nine before, but this time I mean it.' : 'pet' in g.does ? 'It sleeps on my feet. I have not moved since Tuesday.' : 'It is on the shelf by the door, where I see it when I go and when I come back.') }); }
    if (l.length) o.push({ label: 'Give them something', pick: () => c.talk.open({ name: t.name, title: t.title, css: t.css, line: PACK, options: [...l.slice(0, 7).map((g) => ({ label: g.name, note: g.note, pick: () => { if (!(P[g.id]! -= 1)) delete P[g.id]; gone(c, g.id); const G = (B.gave ??= {}), n = (G[t.name]?.[1] ?? 0) + 1, k = Object.keys(G); G[t.name] = [g.id, n]; if (k.length > 60) delete G[k[0]!]; c.keep(); c.deals.earn(0); c.audio.discover(); c.say('Given', `${t.name} will remember it`); say(n > 2 ? `Another one? People will talk. Let them. ${g.talk.length < 60 ? '' : 'Thank you.'}` : g.price > 120 ? 'I cannot take this. I am taking it. Thank you.' : 'For me? Nobody has given me anything since the lift was new. Thank you.'); } })), { label: 'Nothing after all', pick: () => c.talk.open(t) }] }) }); return o;
  }
  dispose() { for (const o of [...this.outs]) this.drop(o); this.pet?.dispose(); this.pet = null; for (const f of this.off) f(); }
}
export default { suits: () => true, make: (b, c) => new Wares(b, c) } satisfies WorldLayer;
