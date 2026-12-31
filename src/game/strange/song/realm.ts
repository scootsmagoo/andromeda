import * as THREE from 'three';
import { clamp, damp, hsl, lerp, mixRgb, saturate, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { SEAT, bell, bourdon, crook, facing, gong, hush, lift, maestro, peal, rosin, scenery, tamber, viola } from '../../../render/strange/song-cast';
import { Hills, Moon, Ropes, SKY, SKY_PARS, Shaft, Shore, Walls } from '../../../render/strange/song-land';
import { Cords, FX, Flowers, Plates, Ripples, Slabs, Specks, TINT, glow, makeBeat, stuff, type Cord, type Slab } from '../../../render/strange/song-look';
import { follow } from '../../../render/strange/song-out';
import type { Act, Sight } from '../../field';
import type { Quarry, Target } from '../../munitions';
import type { Walker } from '../../walker';
import { Heaven, RealmBase, type StrangeCtx } from '../kit';
import { Band } from './band';
import { DAWN, ended } from './endings';
import { ARCS, DEEP, DIRS, ISLE, ISLES, LIFT, LOFT, LOW, PADS, PIPES, SEA, SINGERS, STRANDS, along, fromLow, ground, heaves, open, push, ray, sea, since, there, top, until, wall, type P3, type State, type Stood } from './plan';
import { ENDS, FINALE, KEYS, PARTS, STOP, chordAt, footnote, type End, type Ev, type Move, type Part } from './score';
import { BOURDON, CHOIR, HOW, MAESTRO, NAMES, NOTE, PEAL, ROSIN, SCORE, SHOT, TAMBER, type Who } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v = (p: P3, up = 0) => V(p.x, p.y + up, p.z), v0 = V(), v1 = V(), v2 = V(), m0 = new THREE.Matrix4();
/** The word in the save that says a part is back, and what they are called. */
const BACK: Record<Part, string> = { bell: 'bell', drum: 'drums', bass: 'basses', string: 'strings', choir: 'choir' };
/** The seven notes, and the colour of each. */
export const HUES: readonly Rgb[] = [hsl(0.99, 0.85, 0.6), hsl(0.07, 0.95, 0.56), hsl(0.135, 0.95, 0.55), hsl(0.36, 0.7, 0.5), hsl(0.5, 0.85, 0.5), hsl(0.62, 0.9, 0.62), hsl(0.8, 0.8, 0.62)];
interface Lamp { p: V3; c: Rgb; r: number; part: Part | 'moon' | 'on'; needs?: string }
interface One { who: Who; mesh: THREE.Mesh; at: V3; yaw: number; tall: number; part: Part | 'moon'; hop: number }
const GONGS = ['perch0', 'perch1', 'perch2'] as const, LIMIT = 0.42;

/** Inside it. There is ground where there is sound, and not otherwise. */
export class Hall extends RealmBase {
  override gravity = 6.6; readonly step = null; override eye = 1.05; override sun = { dir: V(-0.5, 0.62, 0.42).normalize(), color: new THREE.Color(0, 0, 0) };
  readonly beat = makeBeat(); readonly have = new Set<Part>(); readonly band: Band; readonly state: State;
  private work: Generator<void> | null; private c: StrangeCtx;
  private slabs!: Slabs; private hills!: Hills; private ropes!: Ropes; private walls!: Walls; private shore!: Shore; private moon!: Moon; private sky!: Heaven; private rings!: Ripples; private flowers!: Flowers; private motes!: Specks; private halo!: { mesh: THREE.Mesh; k: { value: number } };
  private folk: One[] = []; private gongs: THREE.Mesh[] = []; private swing = [0, 0, 0, 0]; private bell!: THREE.Mesh; private plate!: THREE.Mesh; private shafts: Shaft[] = []; private day = { value: 0 }; private lamps: Lamp[] = [];
  private stood: Stood = { kind: 'none', i: 0, t: 0 }; private safe = v(ISLE.pier); private loose = new Set<number>(); private steps = 0; private hooked: Walker | null = null; private hit = 0;
  private carry: { from: V3; to: V3; mid: V3; t: number; secs: number; face: V3 | null; then?: () => void } | null = null;
  private ran = [0, 1, 2].map(() => ({ lo: 1, hi: 0 }));
  /** The one that lives in the silence. */
  private hush = { mesh: null as THREE.Group | null, eyes: null as THREE.Mesh | null, stars: null as THREE.Mesh | null, at: V(-14, ISLE.floor.y, 14), mid: V(0, -999, 0), yaw: 0, size: 0, mood: 'away' as 'away' | 'stalk' | 'follow' | 'listen' | 'heard' | 'home', shut: 0, eaten: 0, t: 0, fidget: 0, bend: 0 };
  private act: 'play' | 'write' | 'last' = 'play'; private own: number[] = []; private end: End | null = null; private still = 0; private orbit = 0; private flash: Record<Part, number> = { bell: 0, drum: 0, bass: 0, string: 0, choir: 0 }; private hue = V(...TINT[0]!); private talks = new Map<Who, number>();
  constructor(c: StrangeCtx) {
    super(c.world, c.def.name); this.c = c; for (const p of PARTS) if (c.has(BACK[p])) this.have.add(p);
    this.band = new Band(this.have, () => c.audio); this.band.onEv = (e) => this.picture(e); this.band.onStop = () => this.stopped();
    this.state = { beat: 0, ever: false, has: (w) => c.has(w), strand: [0, 0, 0, 0, 0], heaves: [0, 0, 0, 0], woken: 0, lift: 0, sea: 0, time: 0 }; for (let i = 0; i < 3; i++) if (c.has(`string${i}`)) (this.state.strand as number[])[i] = 1;
    if (c.has('over')) { this.end = ended(c) ?? 'home'; this.finished(this.end, this.tune()); }
    c.audio.aside = 1; this.work = this.build();
  }

  // ---- Making it

  override get ready() { return !this.work; }
  get held() { return !!this.work || !!this.carry || this.act !== 'play'; }
  get door() { const back = this.c.has('bell'), p = back ? ISLE.podium : ISLE.pier; return { pos: V(p.x + (back ? 0 : 1.5), p.y, p.z + (back ? 11 : 3.6)), face: V(back ? 0 : -0.06, 0, -1).normalize(), reach: 2.4 }; }
  private *build(): Generator<void> {
    const w = this.world, B = this.beat, add = <T extends { mesh: THREE.Object3D; dispose(): void }>(q: T, where: THREE.Object3D) => { where.add(q.mesh); this.keep(q); return q; };
    const mat = this.keep(stuff(w.self, B)), two = this.keep(stuff(w.self, B, THREE.DoubleSide)), solid = (g: THREE.BufferGeometry, m = mat, cast = true) => { const o = new THREE.Mesh(this.keep(g), m); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; return o; }; yield;
    this.sky = new Heaven(this, SKY, { uCh: B.uCh, uSw: B.uSw, uDay: this.day, uEnd: B.uEnd, uOwn: B.uOwn, uTint: { value: TINT.map((t) => V(...t)) }, uMoon: { value: V(0.05, 0.42, -1).normalize() } }, SKY_PARS); yield;
    const all = solid(scenery()); all.castShadow = false; this.group.add(all); yield;
    this.moon = add(new Moon(w, B), this.group); this.hills = add(new Hills(w, B), this.group); yield;
    this.ropes = add(new Ropes(w, B), this.group); this.shore = add(new Shore(w, B), this.group); yield;
    this.slabs = new Slabs(w, B, PADS.map((p, i): Slab => ({ ...p, tint: p.kind === 'rest' ? mixRgb(TINT[PARTS.indexOf(p.part)]!, [1, 0.95, 0.8], 0.5) : TINT[PARTS.indexOf(p.part)]!, shape: p.kind === 'rest' ? 'stone' : p.kind, rest: p.kind === 'rest', seed: ((i * 0.618) % 1) }))); this.keep(this.slabs); this.group.add(...this.slabs.solid); this.fx.add(this.slabs.ghost); yield;
    this.walls = add(new Walls(w, B), this.fx); this.rings = add(new Ripples(w, B), this.fx); yield;
    // Flowers for the end: thick on the isles, thin on everything that comes up out of the dark.
    const r = new Rng(0xf10), field: { x: number; y: number; z: number; s: number; tint: Rgb }[] = [], some = (): Rgb => { const t = r.next(); return t < 0.3 ? TINT[3]! : t < 0.5 ? TINT[4]! : t < 0.65 ? TINT[2]! : t < 0.85 ? TINT[0]! : TINT[1]!; };
    for (const q of ISLES) { if (q.id === 'floor' || q.id === 'skin') continue; const n = Math.round(q.r * q.r * 1.1 + 20); for (let i = 0; i < Math.min(n, 700); i++) { const a = r.next() * 6.2832, d = q.r * (q.id === 'podium' ? Math.sqrt(r.range(0.4, 0.97)) : Math.sqrt(r.range(0.3, 0.97))); field.push({ x: q.x + Math.sin(a) * d, y: q.y, z: q.z + Math.cos(a) * d, s: r.range(0.7, 1.7), tint: some() }); } }
    for (let i = 0; i < 4200; i++) { const a = r.next() * 6.2832, d = Math.sqrt(r.range(0.004, 0.62)) * SEA.r; field.push({ x: Math.sin(a) * d, y: 1000, z: Math.cos(a) * d, s: r.range(2.2, 7), tint: some() }); }
    this.flowers = add(new Flowers(w, B, 260, SEA.y, field), this.group); yield;
    this.house(r); yield;
    // Four plates of sand, one over each place they went to, and strings from one side of the dark to the other.
    const over = ([['skin', 1, 40, 15], ['shore', 2, 46, 17], ['bridge', 3, 34, 15], ['loft', 4, 62, 20]] as const).map(([id, part, y, rad], i) => { const q = id === 'shore' ? LOW : ISLE[id], at = V(q.x, q.y + y, q.z), quat = new THREE.Quaternion().setFromRotationMatrix(m0.lookAt(V(at.x, 0, at.z), V(0, -14, 0), V(0, 1, 0))); return { p: [at.x, at.y, at.z] as [number, number, number], r: rad, quat, tint: TINT[part]!, part, seed: 0.17 + i * 0.23 }; }); add(new Plates(w, B, over, 0.5), this.fx);
    const cords: Cord[] = []; for (let i = 0; i < 110; i++) { const part = i % 5, y = r.range(70, 330), z = -r.range(150, 560), slope = r.range(-60, 60); cords.push({ a: [-900, y + slope, z + 200], b: [900, y - slope, z + 200], way: [0, 1, 0], amp: r.range(8, 46), n: r.int(3, 11), rate: r.range(0.6, 1.5), phase: r.next() * 6.28, tint: TINT[part]!, part }); } add(new Cords(w, B, cords, { seg: 120, wide: 0.22, gain: 0.32 }), this.fx); yield;
    // Whoever is there.
    const put = (who: Who, g: THREE.BufferGeometry, at: V3, to: P3, tall: number, part: One['part']) => { const mesh = solid(g); mesh.position.copy(at); const yaw = Math.atan2(to.x - at.x, to.z - at.z); mesh.rotation.y = yaw; this.group.add(mesh); this.folk.push({ who, mesh, at, yaw, tall, part, hop: 0 }); };
    const from = (id: keyof typeof ISLE, back: number, side: number) => { const q = ISLE[id], l = Math.hypot(q.x, q.z), ux = q.x / l, uz = q.z / l; return V(q.x - ux * back - uz * side, q.y, q.z - uz * back + ux * side); };
    put('maestro', maestro(), V(2.4, 0, -8.2), { x: 0, y: 0, z: 0 }, 2.3, 'moon'); put('peal', peal(), V(1.0, ISLE.pier.y, 63.4), this.door.pos, 1.5, 'bell'); yield;
    put('tamber', tamber(), from('skin', 13, 4), ISLE.podium, 1.7, 'drum'); put('bourdon', bourdon(), from('shore', -1.5, 3), ISLE.podium, 3.3, 'bass'); put('rosin', rosin(), from('scroll', 3.5, 5.5), ISLE.podium, 2.2, 'string'); yield;
    const g = this.keep(gong()); GONGS.forEach((id) => { const q = ISLE[id], a = facing(id), o = solid(g); o.position.set(q.x - Math.sin(a) * 1.7, q.y + 5.35, q.z - Math.cos(a) * 1.7); o.rotation.y = a; this.group.add(o); this.gongs.push(o); });
    const p = ISLE.pier, k = solid(crook()); k.position.set(p.x - 3.6, p.y, p.z - 1.6); this.group.add(k); this.bell = solid(bell()); this.bell.position.set(p.x - 2.4, p.y + 2.75, p.z - 1.6); this.group.add(this.bell);
    this.plate = solid(lift()); this.group.add(this.plate); const vi = solid(viola()); vi.position.set(SEAT.x, SEAT.y + 0.5, SEAT.z - 0.02); vi.rotation.y = 0.06; this.group.add(vi); yield;
    const h = hush(), H = new THREE.Group(); H.add(solid(h.body, two)); this.hush.eyes = solid(h.eyes, mat, false); this.hush.stars = solid(h.stars, mat, false); H.add(this.hush.eyes, this.hush.stars); this.group.add(H); this.hush.mesh = H; yield;
    const shaft = (at: P3, r0: number, r1: number, tall: number, tint: Rgb) => { const s = add(new Shaft(w, B, r0, r1, tall, tint), this.fx); s.mesh.position.set(at.x, at.y, at.z); this.shafts.push(s); return s; };
    shaft(SEAT, 3.4, 1.2, 70, [0.75, 0.85, 1]); SINGERS.forEach((q) => shaft({ x: q.x, y: q.y + 9.6, z: q.z }, 0.5, 6, 60, TINT[4]!)); shaft(ISLE.floor, LIFT, LIFT * 0.8, 100, [0.4, 0.5, 0.75]); shaft({ x: 0, y: 0.2, z: -9.4 }, 1.1, 3.2, 40, [1, 0.9, 0.7]);
    this.halo = this.warning(); this.light();
    const H0 = this.hush; if (this.c.has('hush')) { H0.mood = 'home'; H0.size = 1; } if (this.band.whole) { this.beat.uWave.value = 600; this.day.value = 1; this.shore.up.value = 1; this.shore.mesh.visible = true; }
    if (this.have.size) this.band.begin(0);
  }
  /** The house: tier on tier of small lights that anybody would take for stars. */
  private house(r: Rng) {
    const L: ConstructorParameters<typeof Specks>[2][number][] = []; for (let t = 0; t < 30; t++) { const R = 350 + t * 9.5, y = -34 + t * 7.6 + (t > 14 ? 26 : 0), n = Math.round(R * 1.25); for (let i = 0; i < n; i++) { const a = ((i + r.range(-0.42, 0.42)) / n) * 6.2832 + t * 0.01; if (Math.cos(a) > 0.5 || i % 60 < 3 || r.chance(0.12)) continue; L.push({ p: [Math.sin(a) * R, y + r.range(-1.3, 1.3), -Math.cos(a) * R], s: r.range(1.1, 2.6), c: mixRgb([0.62, 0.55, 0.5], TINT[r.int(0, 4)]!, 0.25), part: 5, up: r.range(5, 11) }); } }
    for (const s of STRANDS) { const p = { x: 0, y: 0, z: 0 }; for (let i = 0; i <= 110; i++) { along(s, i / 110, p); L.push({ p: [p.x, p.y, p.z], s: 0.13, c: [0.7, 0.45, 0.12], part: 3 }); } }
    const q = new Specks(this.world, this.beat, L); this.keep(q); this.fx.add(q.mesh);
    const M: typeof L = []; for (let i = 0; i < 1500; i++) M.push({ p: [r.range(0, 90), r.range(0, 90), r.range(0, 90)], s: r.range(0.02, 0.07), c: mixRgb([0.6, 0.62, 0.7], TINT[i % 5]!, 0.35), part: i % 6 }); this.motes = new Specks(this.world, this.beat, M, 90); this.keep(this.motes); this.fx.add(this.motes.mesh);
  }
  /** A ring at the feet that runs out as the music does. */
  private warning() {
    const k = { value: 0 }, g = this.keep(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2)), m = this.keep(glow(this.world, this.beat, 'varying vec2 vQ; varying vec3 vV; void main() { vQ = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }', `varying vec2 vQ; uniform float uK; ${FX}\nvoid main() { if (uK <= 0.0 || gap() < -0.25) discard; float r = length(vQ), a = r > 0.01 ? atan(vQ.x, vQ.y) / 6.2831853 + 0.5 : 0.0, w = (1.0 - smoothstep(0.02, 0.06, abs(r - 0.85))) * step(a, uK), o = (1.0 - smoothstep(0.0, 0.02, abs(r - 0.85))) * 0.3; gl_FragColor = vec4(mix(vec3(1.0, 0.25, 0.15), vec3(1.0, 0.9, 0.7), uK) * (w * 1.8 + o), 0.0); }`, { uK: k })), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; this.fx.add(mesh); return { mesh, k };
  }
  private light() {
    const L = this.lamps, on = (p: V3, c: Rgb, r: number, part: Lamp['part'], needs?: string) => L.push({ p, c, r, part, needs }), k = (c: Rgb, n: number): Rgb => [c[0] * n, c[1] * n, c[2] * n];
    on(v(ISLE.pier, 3.6).add(V(-1, 0, 0)), k([0.75, 0.85, 1], 7), 22, 'on'); on(V(0.4, 3.4, -8), k([1, 0.78, 0.45], 9), 20, 'on'); on(V(-7, 5, 5), k(TINT[0]!, 9), 30, 'bell', 'bell'); on(V(6, 4, 5), k([1, 0.7, 0.45], 7), 26, 'moon');
    on(v(ISLE.skin, 9), k(TINT[1]!, 60), 46, 'drum', 'bell'); GONGS.forEach((id, i) => on(v(ISLE[id], 3.2), k([1, 0.45, 0.16], 22), 18, 'drum', `gong${i}`)); on(v(ISLE.skin, 3).add(V(9, 0, 2)), k([1, 0.5, 0.25], 14), 24, 'on');
    PIPES.forEach((p, i) => { const q = fromLow(p.x, p.z); on(V(q.x, LOW.y + p.y + 5, q.z), k(TINT[2]!, 34), 42, 'bass', `pipe${i}`); }); on(V(LOW.x, LOW.y + 26, LOW.z), k([0.2, 0.7, 0.8], 90), 70, 'bass', 'drums'); on(v(ISLE.shore, 4), k([0.5, 0.9, 0.9], 10), 24, 'on');
    on(v(ISLE.scroll, 6), k(TINT[3]!, 26), 34, 'on'); on(v(ISLE.bridge, 8), k(TINT[3]!, 36), 40, 'on'); on(v(ISLE.half, 5), k(TINT[3]!, 14), 24, 'string', 'strings');
    SINGERS.forEach((q, i) => on(v(q, 12).add(V(0, 0, 6)), k(TINT[4]!, 34), 40, i === 2 ? 'choir' : 'moon', i === 2 ? undefined : `voice${i}`)); { const a = ray(DIRS.choir - 62, 21), b = ray(DIRS.choir + 62, 21), d = ray(DIRS.choir, 12); on(V(LOFT.x + a.x, LOFT.y + 15, LOFT.z + a.z), k([1, 0.6, 0.45], 170), 52, 'moon'); on(V(LOFT.x + b.x, LOFT.y + 15, LOFT.z + b.z), k([0.7, 0.55, 1], 170), 52, 'moon'); on(V(LOFT.x + d.x, LOFT.y + 24, LOFT.z + d.z), k([1, 0.85, 0.8], 130), 60, 'moon'); }
    on(V(SEAT.x, SEAT.y + 6, SEAT.z), k([0.8, 0.88, 1], 26), 26, 'on'); on(v(ISLE.floor, 9), k([0.45, 0.55, 0.8], 34), 60, 'on');
  }
  private shine() {
    const L = this.world.self, cam = this.world.camera.matrixWorldInverse, b = this.beat, near = this.lamps.filter((q) => !q.needs || this.c.has(q.needs) || this.band.whole).map((q) => ({ q, d: v0.copy(q.p).add(this.pos).sub(this.world.camPos).length() - q.r * 0.5 })).sort((x, y) => x.d - y.d).slice(0, 10);
    near.forEach(({ q }, i) => { v0.copy(q.p).add(this.pos).sub(this.world.camPos).applyMatrix4(cam); L.uLamp.value[i]!.set(v0.x, v0.y, v0.z, q.r); const k = q.part === 'on' ? 0.55 + 0.45 * b.uAir.value : q.part === 'moon' ? 0.12 + 0.88 * b.uAir.value : 0.1 + 0.4 * b.uSw.value[PARTS.indexOf(q.part)]! + 0.9 * b.uCh.value[PARTS.indexOf(q.part)]!; L.uLampC.value[i]!.set(q.c[0] * k, q.c[1] * k, q.c[2] * k); }); L.uLampN.value = near.length;
  }

  // ---- The ground

  override floor(p: V3) { return ground(p, this.state); }
  override collide(p: V3, r: number) { push(p, r, this.state, this.loose); for (const o of this.folk) { const dx = p.x - o.at.x, dz = p.z - o.at.z, d = Math.hypot(dx, dz), R = r + 0.45; if (d < R && d > 1e-3 && Math.abs(p.y - o.at.y) < 1.6) { const k = Math.min(R - d, 0.4) / d; p.x += dx * k; p.z += dz * k; } } }
  override blocked(p: V3) {
    for (const q of ISLES) if (p.y < q.y + 0.2 && p.y > q.y - (q.r * 0.5 + 1) && Math.hypot(p.x - q.x, p.z - q.z) < q.r * (1 - 0.8 * saturate((q.y - p.y) / (q.r * 0.6))) && !(q.id === 'podium' && Math.hypot(p.x, p.z) < LIFT)) return true;
    const dx = p.x - LOW.x, dz = p.z - LOW.z; if (dx * dx + dz * dz < LOW.r * LOW.r && p.y < LOW.y + 14 && p.y > LOW.y - 20) { const q = v1.copy(p); q.y += 0.6; if (ground(q, this.state) > p.y - 0.2 && ground(q, this.state) < p.y + 0.8) return true; push(q.copy(p), 0.1, this.state, NONE); if (q.distanceToSquared(p) > 1e-6) return true; }
    return this.state.sea > 0.5 && p.y < sea(p.x, p.z, this.state.time) + 0.3;
  }

  // ---- What happens

  /** Every note is a ring of its own colour from wherever it is played. */
  private picture(e: Ev) {
    const i = PARTS.indexOf(e.part), T = TINT[i]!, now = this.beat.uT.value, add = (p: P3, r: number, k: number, up = 0.12) => this.rings.add(p.x, p.y + up, p.z, r, T, k * (0.4 + e.vel), now); if (this.act === 'last' && e.v === 'gong') { add({ x: 0, y: 0.4, z: 0 }, 260, 1.2); return; }
    if (e.part === 'bell' && e.lead) add(ISLE.podium, 13, 0.28); else if (e.part === 'drum' && e.v !== 'wood') { add(ISLE.skin, 15, e.v === 'thud' ? 0.9 : 0.4); if (e.v === 'thud') GONGS.forEach((g, j) => this.c.has(`gong${j}`) && add(ISLE[g], 5, 0.4)); }
    else if (e.v === 'pipe' && e.d > 2) PIPES.forEach((p, j) => { if (!this.c.has(`pipe${j}`)) return; const q = fromLow(p.x, p.z); add({ x: q.x, y: LOW.y + p.y, z: q.z }, 7, 0.6); }); else if (e.v === 'bow' && e.lead) add(ISLE.bridge, 13, 0.4); else if (e.v === 'ah' && e.lead) SINGERS.forEach((q, j) => this.c.has(`voice${j}`) && add(q, 7, 0.45));
    for (const o of this.folk) if (o.part === e.part && (e.lead || e.v === 'thud' || e.v === 'pipe')) o.hop = Math.max(o.hop, 0.6 + 0.4 * e.vel);
  }
  private stopped() {
    const c = this.c; if (this.hush.mood === 'listen') { this.heard(); return; }
    if (!c.has('stop')) { c.done('stop'); c.say('The music has stopped', 'So has the ground it made. It starts again in a few seconds. Stones with an arc on them hold through the stop.'); }
  }
  /** The state of the feet, and everything that goes by them. */
  private tread(dt: number, c: StrangeCtx) {
    const w = c.walker!, p = w.pos, S = this.state, sp = Math.hypot(w.vel.x, w.vel.z), now = this.beat.uT.value;
    if (this.hooked !== w) { this.hooked = w; w.onStep = () => this.footfall(); w.onLand = (k) => this.landed(k * 16); w.onJump = () => { this.footfall(2); }; }
    w.fuel = Math.min(w.fuel, LIMIT); if (w.grounded) ground(p, S, this.stood); const K = this.stood.kind;
    if (this.hit > 0) { w.push(V(0, this.hit, 0)); this.hit = 0; }
    if (w.grounded && (K === 'isle' || K === 'low' || K === 'pipe' || K === 'sea' || (K === 'pad' && PADS[this.stood.i]!.kind === 'rest')) && !(K === 'isle' && ISLES[this.stood.i]!.id === 'loft' && this.hush.mood === 'stalk')) { this.safe.copy(p); if (K === 'low') this.safe.y += 0.3; }
    // Strings: the player is the bow.
    const e = S.strand as number[]; for (let i = 0; i < 3; i++) {
      if (c.has(`string${i}`)) { e[i] = 1; continue; } const on = w.grounded && K === 'strand' && this.stood.i === i, R = this.ran[i]!; if (e[i]! <= 0) { R.lo = 1; R.hi = 0; continue; }
      e[i] = on ? (sp > 2.2 ? Math.min(1, e[i]! + dt * 1.4) : e[i]! - dt / 2.4) : Math.max(0, e[i]! - dt / 9); if (on) { R.lo = Math.min(R.lo, this.stood.t); R.hi = Math.max(R.hi, this.stood.t); }
      const off = w.grounded && K === 'isle' && R.hi - R.lo > 0.88 && ['scroll', 'bridge'].includes(ISLES[this.stood.i]!.id); if ((on && R.lo < 0.07 && R.hi > 0.94) || off) this.crossed(i);
    }
    const air = this.band.going ? (S.ever ? 1 : this.band.sounding ? 1 : Math.max(0, 1 - (this.band.at - STOP) / 0.8)) : 0; e[3] = e[4] = c.has('strings') ? air : 0;
    // Down, when nothing is holding it up.
    const down = c.has('choir') && !c.has('hush') && this.band.going && !this.band.sounding, inn = Math.hypot(p.x, p.z) < LIFT - 0.3; if (S.lift < 0 || (down && inn && w.grounded && p.y > -1)) { if (p.y > -20 && S.lift < -40 && !this.carry) S.lift = 0; else if (!this.carry) { const was = S.lift; S.lift = Math.max(ISLE.floor.y + 0.05, S.lift - dt * Math.min(12.5, 1.2 + -S.lift * 0.9)); if (was > ISLE.floor.y + 0.1 && S.lift <= ISLE.floor.y + 0.1) { this.rings.add(0, ISLE.floor.y + 0.1, 0, 30, [0.7, 0.8, 1], 1, now); if (this.hush.mood === 'away') { this.hush.mood = 'follow'; this.hush.at.set(-13, ISLE.floor.y, 15); } } } }
    // Off the edge of everything.
    if (!this.carry && this.act === 'play' && p.y < this.safe.y - 7 && w.vel.y < 0 && !w.grounded && ground(p, S) < p.y - 34) this.ride(this.safe.clone(), null, true);
    if (sp < 0.4 && w.grounded) this.still += dt; else this.still = 0;
    // How long there is left, at the feet, for anybody standing on something that will go.
    const goes = w.grounded && ((K === 'pad' && PADS[this.stood.i]!.kind !== 'rest') || (K === 'strand' && this.stood.i > 2)) && !S.ever, left = this.band.left; this.halo.mesh.visible = goes && left < 5 && left > 0; this.halo.k.value = saturate(left / 5); if (this.halo.mesh.visible) this.halo.mesh.position.set(p.x, p.y + 0.07, p.z);
  }
  private footfall(n = 1) {
    const c = this.c, w = c.walker; if (!w || !w.grounded && n === 1) return; const p = w.pos, now = this.beat.uT.value, K = this.stood.kind, m = footnote(this.band.move, this.band.beat, this.steps++), hue = HUES[(this.steps * 2) % 7]!, tint = this.end && this.band.whole ? mixRgb(DAWN[this.end], hue, 0.4) : mixRgb(hue, [1, 1, 1], this.have.size > 3 ? 0.1 : 0.7 - this.have.size * 0.16);
    const strand = K === 'strand', pad = K === 'pad' ? PADS[this.stood.i]! : null, voice = strand ? 'bow' : K === 'low' ? 'pipe' : pad?.part === 'drum' ? 'wood' : K === 'isle' && ISLES[this.stood.i]!.id === 'skin' ? 'skin' : 'box'; this.band.play(voice, voice === 'pipe' ? m - 24 : voice === 'skin' ? m - 24 : m, voice === 'bow' ? 0.9 : voice === 'pipe' ? 0.22 : 0.5, strand ? 0.5 : 0.7);
    this.rings.add(p.x, p.y + 0.06, p.z, strand ? 3.4 : 1.7 * n, tint, 0.8, now);
    if (!strand && (!pad || pad.kind === 'rest') && K !== 'none' && K !== 'lift' && !(K === 'isle' && ISLES[this.stood.i]!.id === 'skin')) { const side = this.steps % 2 ? 0.17 : -0.17, f = w.facing; for (let i = 0; i < (n > 1 ? 4 : 1); i++) { const a = i * 1.7 + this.steps, far = i ? 0.45 : 0; this.flowers.add(p.x + f.z * side + Math.sin(a) * far, p.y, p.z - f.x * side + Math.cos(a) * far, 0.75 + 0.35 * ((this.steps * 0.618) % 1), tint, now); } }
  }
  private landed(v: number) {
    const w = this.c.walker!, p = w.pos, now = this.beat.uT.value; ground(p, this.state, this.stood);
    if (this.stood.kind === 'isle' && ISLES[this.stood.i]!.id === 'skin') { const up = this.c.input.held('Space') ? Math.min(12.6, v * 1.3 + 2.6) : v * 0.5; if (v > 3) { this.band.play('thud', 38, Math.min(1, v / 9)); this.flash.drum = Math.max(this.flash.drum, Math.min(1, v / 10)); this.rings.add(p.x, p.y + 0.1, p.z, 4 + v, TINT[1]!, 1.1, now); } if (up > 2.4) this.hit = up; const o = this.folk.find((q) => q.who === 'tamber'); if (o) o.hop = 1; return; }
    chordAt(this.band.move, this.band.beat).forEach((m, i) => this.band.play('box', m + 12, 0.25, 0.8, 0, i * 0.03)); this.rings.add(p.x, p.y + 0.08, p.z, 2.4 + v * 0.3, [0.8, 0.85, 1], 0.8, now);
  }
  /** Carried through the dark on the last phrase, or the next one. */
  private ride(to: V3, face: V3 | null, fell = false, then?: () => void) {
    const p = this.c.walker!.pos, far = p.distanceTo(to), mid = p.clone().lerp(to, 0.5); mid.y = Math.max(p.y, to.y) + (fell ? 5 : 6 + far * 0.18); this.carry = { from: p.clone(), to, mid, t: 0, secs: fell ? clamp(1.1 + far / 45, 1.2, 2.4) : clamp(1.6 + far / 38, 2, 5.2), face, then };
    chordAt(this.band.move, this.band.beat).forEach((m, i) => { this.band.play('pluck', m + 12, 0.7, 1, 0, i * 0.09); this.band.play('pluck', m + 24, 0.5, 1, 0, 0.36 + i * 0.09); });
  }
  private carried(dt: number, w: Walker) {
    const q = this.carry!, was = q.t; q.t = Math.min(1, q.t + dt / q.secs); const t = smoothstep(0, 1, q.t), a = (1 - t) * (1 - t), b = 2 * t * (1 - t), d = t * t; w.pos.set(q.from.x * a + q.mid.x * b + q.to.x * d, q.from.y * a + q.mid.y * b + q.to.y * d, q.from.z * a + q.mid.z * b + q.to.z * d); w.vel.set(0, 0, 0);
    if (Math.floor(was * q.secs * 9) !== Math.floor(q.t * q.secs * 9)) this.rings.add(w.pos.x, w.pos.y - 0.1, w.pos.z, 2.2, mixRgb(HUES[Math.floor(q.t * 20) % 7]!, [1, 1, 1], 0.4), 0.9, this.beat.uT.value);
    if (q.t >= 1) { this.carry = null; w.pos.copy(q.to); w.pos.y += 0.04; q.then?.(); }
  }
  private home(then?: () => void) { this.ride(V(0, 0, 6.4), null, false, then); }
  /** Somebody is back. */
  private bring(part: Part, title: string, sub: string) {
    const c = this.c; c.done(BACK[part]); this.have.add(part); this.band.again(); this.flash[part] = 2.4; const q = { bell: ISLE.pier, drum: ISLE.skin, bass: LOW, string: ISLE.bridge, choir: LOFT }[part], now = this.beat.uT.value; for (let i = 0; i < 4; i++) this.rings.add(q.x, q.y + 1 + i * 2.5, q.z, 40 + i * 34, TINT[PARTS.indexOf(part)]!, 1.7 - i * 0.25, now + i * 0.16);
    this.band.play('gong', 38, 0.9, 6); [62, 66, 69, 74, 78].forEach((m, i) => this.band.play(part === 'choir' ? 'ah' : part === 'string' ? 'bow' : 'chime', m, 0.8, 2.4, 0, 0.1 + i * 0.12)); c.announce(title, sub, 5.5); c.shake(0.35);
  }
  private gong(i: number) {
    const c = this.c, q = ISLE[GONGS[i]!], now = this.beat.uT.value; this.swing[i] = 1; this.band.play('gong', 38 + [0, 5, 7][i]!, 1, 6, -0.4); this.flash.drum = 1.4; for (let k = 0; k < 3; k++) this.rings.add(q.x, q.y + 2.8, q.z, 12 + k * 9, TINT[1]!, 1.5 - k * 0.35, now + k * 0.14);
    if (c.has(`gong${i}`) || !c.has('bell')) return; c.done(`gong${i}`); const n = this.count('gong'); if (n < 3) c.say(`${n} of 3 gongs rung`, 'The others hang from the red frames round the drum.'); else if (!c.has('drums')) this.bring('drum', 'The drums are back', 'There are stones on the beat now, to the right of the podium');
  }
  private pipe(i: number) { const c = this.c, w = PIPES[i]!, q = fromLow(w.x, w.z), now = this.beat.uT.value; this.band.play('pipe', [38, 33, 26][i]! + 12, 1, 3.4, 0.4); this.flash.bass = 1.6; for (let k = 0; k < 3; k++) this.rings.add(q.x, LOW.y + w.y + 0.2, q.z, 14 + k * 14, TINT[2]!, 1.6 - k * 0.4, now + k * 0.2); if (c.has(`pipe${i}`)) return; c.done(`pipe${i}`); const n = this.count('pipe'); if (n < 3) c.say(`${n} of 3 pipes open`, 'The next hill comes up higher now. Look for the pipe with a hill beside it.'); else if (!c.has('basses')) this.bring('bass', 'The basses are back', 'There are hills on the way to the strings now, ahead and to the left of the podium'); }
  private pluck(i: number) { (this.state.strand as number[])[i] = 1; Object.assign(this.ran[i]!, { lo: 1, hi: 0 }); this.flash.string = 1; [50, 57, 62, 69].forEach((m, k) => this.band.play('pluck', m + i * 2, 0.8, 1.6, -0.2, k * 0.05)); if (!this.c.has('ran')) { this.c.done('ran'); this.c.say('The string is sounding', 'Run along it now. It goes silent if you stop.'); } }
  private crossed(i: number) { const c = this.c; if (c.has(`string${i}`)) return; c.done(`string${i}`); (this.state.strand as number[])[i] = 1; this.flash.string = 1.8; [62, 66, 69, 74].forEach((m, k) => this.band.play('bow', m + i * 2, 1, 2.2, -0.2, k * 0.1)); const n = this.count('string'); if (n < 3) c.say(`${n} of 3 strings sounding`, 'That one holds by itself now. Set the next one going from either end.'); else if (!c.has('strings')) this.bring('string', 'The strings are back', 'They reach from the podium to the choir now, ahead and to the right, while they are playing'); }
  private voice(i: number) { const c = this.c, q = SINGERS[i]!, now = this.beat.uT.value; [[57, 62], [64, 69], [74, 78]][i]!.forEach((m, k) => this.band.play('ah', m, 1, 3.4, 0.1, k * 0.25)); this.flash.choir = 1.8; for (let k = 0; k < 4; k++) this.rings.add(q.x, q.y + 1 + k * 3, q.z, 12 + k * 6, TINT[4]!, 1.3, now + k * 0.12); if (c.has(`voice${i}`)) return; c.done(`voice${i}`); const n = this.count('voice'); if (n < 3) c.say(`${n} of 3 voices singing`, 'The next one stands further in. White dots on the floor show where a wall will open next.'); else if (!c.has('choir')) { this.hush.mood = 'away'; this.bring('choir', 'The choir is back', 'That is everybody. Go and tell the composer'); } }
  private count(w: string) { return [0, 1, 2].filter((i) => this.c.has(`${w}${i}`)).length; }

  // ---- The one in the silence

  private stalk(dt: number, c: StrangeCtx) {
    const H = this.hush, w = c.walker!, p = w.pos, sp = Math.hypot(w.vel.x, w.vel.z), go = (to: P3, pace: number, near: number) => { const dx = to.x - H.at.x, dz = to.z - H.at.z, d = Math.hypot(dx, dz); if (d > 0.05) { const a = Math.atan2(dx, dz); H.yaw += Math.atan2(Math.sin(a - H.yaw), Math.cos(a - H.yaw)) * damp(5, dt); } if (d > near) { const k = Math.min(pace * dt, d - near) / d; H.at.x += dx * k; H.at.z += dz * k; H.bend = Math.min(1, H.bend + dt * 4); } else H.bend = Math.max(0, H.bend - dt * 3); return d; };
    let size = 0, shut = 0; H.t += dt; const now = this.beat.uT.value;
    if (H.mood === 'away' || H.mood === 'stalk') {
      const inn = c.has('strings') && !c.has('choir') && Math.hypot(p.x - LOFT.x, p.z - LOFT.z) < 28.5 && p.y > LOFT.y - 3, on = inn && this.band.going && !this.band.sounding;
      if (on && H.mood === 'away') { H.mood = 'stalk'; const a = Math.atan2(p.x - LOFT.x, p.z - LOFT.z) + 2.4; H.at.set(LOFT.x + Math.sin(a) * 20, LOFT.y, LOFT.z + Math.cos(a) * 20); H.size = 0; H.fidget = 0; if (!c.has('met')) { c.done('met'); c.say('Something is in here with you', 'It follows footsteps. Stand still until the music starts again.', true); } }
      if (!on && H.mood === 'stalk') H.mood = 'away';
      if (H.mood === 'stalk') { size = 1; if (sp > 1.1) { H.fidget += dt; if (H.fidget > 0.35 && go(p, 8.5, 0) < 2.3 && !this.carry) { this.gulp(p, 1); const out = ray(DIRS.choir, 158 - 32, LOFT.y); this.ride(V(out.x, out.y, out.z), null, true); c.say('It ate the note you were standing on', 'Stand still while the music is stopped, and it cannot tell where you are.'); H.mood = 'away'; } } else { H.fidget = 0; go(p, 0, 99); } }
    } else if (H.mood === 'follow') {
      size = 1; const L = this.flowers.own; let best = -1, bd = 60; for (let i = 0; i < L.length; i++) { const f = L[i]!; if (f.gone || f.y > -90 || now - f.born < 0.7 || now - f.born > 70) continue; const d = Math.hypot(f.x - H.at.x, f.z - H.at.z) + (now - f.born) * -0.25; if (d < bd) { bd = d; best = i; } }
      if (best >= 0) { if (go(L[best]!, 5.4, 0.7) < 1.25) { this.flowers.pick(best, now); this.gulp(L[best]!, 0.4); H.eaten++; } } else go(p, 1.6, 6.5);
      const near = Math.hypot(H.at.x - SEAT.x, H.at.z - SEAT.z), me = Math.hypot(p.x - SEAT.x, p.z - SEAT.z);
      if (near < 12 && me < 9 && H.eaten > 2) { H.mood = 'listen'; H.t = 0; this.still = 0; c.done('sat'); c.say('It has found the chair', 'The music will play from the beginning. Stand still, and let it listen until it stops.'); this.band.go('coming'); this.band.begin(0); }
    } else if (H.mood === 'listen') {
      size = 1; const at = { x: SEAT.x + 1.9, z: SEAT.z + 1.2, y: 0 }; const d = go(at, 3, 0.1); if (d < 0.4) { const a = Math.atan2(-H.at.x, -H.at.z); H.yaw += Math.atan2(Math.sin(a - H.yaw), Math.cos(a - H.yaw)) * damp(2, dt); } const t = this.band.at; shut = this.band.sounding ? smoothstep(3, 7, t) : 0;
      if (this.band.sounding && t > 2 && sp > 1) { if ((H.fidget += dt) > 0.7) { H.fidget = 0; c.say('It heard you move', 'The music has started again. Stand still until it stops.'); this.band.begin(0); shut = 0; } } else H.fidget = Math.max(0, H.fidget - dt);
    } else if (H.mood === 'heard') { size = 1; const a = Math.atan2(p.x - H.at.x, p.z - H.at.z); H.yaw += Math.atan2(Math.sin(a - H.yaw), Math.cos(a - H.yaw)) * damp(2.5, dt); H.bend = Math.max(0, H.bend - dt * 3); }
    else { size = 1; if (p.y > -60 && !this.carry) H.at.set(-4.6, 0, -7.4); H.yaw += (0.75 - H.yaw) * damp(3, dt); shut = this.band.whole ? 0.85 : this.band.sounding ? 0.5 : 0; H.bend = 0; }
    H.size += (size - H.size) * damp(size ? 5 : 9, dt); H.shut += (shut - H.shut) * damp(4, dt); const M = H.mesh!, walk = H.bend, k = H.size * 0.92, b = this.band.beat * 6.2832; M.visible = H.size > 0.02; H.mid.copy(H.at); H.mid.y += H.size > 0.5 ? 1.5 : -900; M.position.copy(H.at); M.position.y += Math.abs(Math.sin(H.t * 7)) * 0.16 * walk; M.rotation.set(0.1 * walk + 0.05 * H.shut * Math.sin(b / 4), H.yaw, 0.045 * Math.sin(b / 4) * (H.shut + 0.2) + 0.05 * walk * Math.sin(H.t * 7)); M.scale.set(k * (1 + 0.012 * Math.sin(H.t * 2)), k * (1 - 0.05 * walk * Math.cos(H.t * 14)), k);
    H.eyes!.scale.set(1, 1, 1); const s = Math.max(0.04, 1 - H.shut), blink = (H.t % 4.7) < 0.14 ? 0.1 : 1; H.eyes!.scale.y = s * blink; H.eyes!.position.y = 2.03 * (1 - s * blink); const full = H.mood === 'home' || H.mood === 'heard' ? 1 : H.mood === 'listen' ? smoothstep(2, 25, this.band.at) : Math.min(0.3, H.eaten * 0.03); H.stars!.visible = full > 0.01; H.stars!.scale.setScalar(0.94 + 0.075 * full);
  }
  private gulp(p: P3, k: number) { this.rings.add(p.x, p.y + 0.2, p.z, 3, [0.35, 0.4, 0.9], k + 0.4, this.beat.uT.value); this.band.play('skin', 45, 0.6 * k + 0.2, 0.4); this.band.play('box', 62, 0.35, 0.4, 0, 0.08); this.band.play('box', 57, 0.3, 0.4, 0, 0.16); }
  private heard() { const c = this.c, H = this.hush; H.mood = 'heard'; H.t = 0; c.done('hush'); this.flash.bell = 1; c.announce('It has listened to the stop', 'It wants to know what comes next. So does everybody', 6); }

  // ---- The last page

  private tune(): number[] { const k = this.c.has('mine') ? [0, 1, 2, 3, 4, 5, 6].map((i) => KEYS.findIndex((_, n) => this.c.has(`n${i}${n}`))) : []; return k.length === 7 && k.every((x) => x >= 0) ? k : [4, 0, 1, 2, 4, 1, 0]; }
  private store(own: readonly number[]) { const c = this.c; for (let i = 0; i < 7; i++) for (let n = 0; n < 7; n++) if (c.has(`n${i}${n}`)) c.undo(`n${i}${n}`); own.forEach((n, i) => c.done(`n${i}${n}`)); c.done('mine'); }
  private finished(e: End, own: readonly number[]) { this.state.ever = true; (this.state as { sea: number }).sea = 1; this.band.whole = true; this.paint(e, own); }
  private paint(e: End, own: readonly number[]) { this.beat.uEnd.value.set(e === 'home' ? 1 : 0, e === 'away' ? 1 : 0, e === 'again' ? 1 : 0, e === 'yours' ? 1 : 0); own.forEach((n, i) => this.beat.uOwn.value[i]!.set(...HUES[n]!)); }
  private perform(e: End, own: readonly number[]) {
    const c = this.c; c.talk.close(); for (const q of ENDS) if (c.has(`end-${q}`)) c.undo(`end-${q}`); c.done(`end-${e}`); if (e === 'yours') this.store(own); this.end = e; this.act = 'last'; this.state.ever = false; this.state.sea = 0; this.band.whole = false; this.beat.uWave.value = -100; this.day.value = 0; this.shore.up.value = 0; this.shore.mesh.visible = false; this.paint(e, own);
    c.put(V(0, 0, -6.6), V(0, 0, -1)); this.safe.set(0, 0, -6.6); this.band.perform(e, own); c.dark();
  }
  private playing(dt: number, c: StrangeCtx) {
    const t = this.band.last ? this.band.at : FINALE, B = this.beat; B.uWave.value = t < 32 ? -100 : (t - 32) * 30; this.state.sea = smoothstep(29, 33, t); this.shore.mesh.visible = t > 29; this.shore.up.value = smoothstep(29, 37, t); this.day.value = smoothstep(26, 42, t);
    const at: [number, Part, P3][] = [[4, 'bell', ISLE.pier], [8, 'drum', ISLE.skin], [12, 'string', ISLE.bridge], [16, 'choir', LOFT], [20, 'bass', LOW]]; for (const [b, part, q] of at) if (t >= b && t - dt * 1.2 - 0.02 < b) { this.flash[part] = 2.2; for (let i = 0; i < 3; i++) this.rings.add(q.x, q.y + 1 + i * 4, q.z, 40 + i * 30, TINT[PARTS.indexOf(part)]!, 1.5, B.uT.value + i * 0.15); }
    if (t >= 32 && t - dt * 1.2 - 0.02 < 32) { c.shake(0.5); for (const p of PARTS) this.flash[p] = 1.6; for (let i = 0; i < 6; i++) this.rings.add(0, 1 + i * 5, 0, 330, mixRgb(DAWN[this.end!], [1, 1, 1], 0.3), 1.6, B.uT.value + i * 0.35); }
    // Then all of it at once, a beat at a time, in every colour there is.
    const beat = Math.floor(t); if (t >= 33 && t < 48 && beat !== Math.floor(t - dt * 1.2)) { const all: readonly P3[] = [ISLE.podium, ISLE.skin, ISLE.scroll, LOFT, LOW, ISLE.bridge, ISLE.pier]; for (let i = 0; i < 3; i++) { const q = all[(beat * 3 + i * 2) % 7]!, h = HUES[(beat + i * 2) % 7]!; this.rings.add(q.x, q.y + 2 + i * 3, q.z, 46 + i * 18, h, 1.7, B.uT.value + i * 0.12); } this.flash[PARTS[beat % 5]!] = 1.5; }
    if (t >= FINALE || (!this.band.last && this.act === 'last')) { this.act = 'play'; this.finished(this.end!, this.tune()); B.uWave.value = 600; this.day.value = 1; this.shore.up.value = 1; this.band.again(); const first = !c.has('over'); c.finish(); if (!first) c.announce('The Unfinished Song', 'Finished another way', 4); }
  }
  private write(c: StrangeCtx) {
    const now = this.beat.uT.value; for (let i = 0; i < 7; i++) if (c.input.pressed(`Digit${i + 1}`, `Numpad${i + 1}`) && this.own.length < 7) { const k = this.own.length; this.own.push(i); this.band.play('chime', KEYS[i]!, 0.9, 1.6); this.flowers.add(-3 + k, 1.6 + i * 0.22, -11.2, 2.6, HUES[i]!, now); this.rings.add(-3 + k, 1.6 + i * 0.22, -11.2, 2, HUES[i]!, 1.2, now); this.wrote.push(now); }
    if (c.input.pressed('Backspace') && this.own.length) { this.own.pop(); this.wrote.pop(); let last = -1; this.flowers.own.forEach((f, i) => { if (!f.gone && f.z === -11.2 && (last < 0 || f.born >= this.flowers.own[last]!.born)) last = i; }); if (last >= 0) this.flowers.pick(last, now); }
    if (this.own.length === 7 && now - this.wrote[6]! > 1.1) { const own = [...this.own]; this.perform('yours', own); }
  }
  private wrote: number[] = [];
  private choose() {
    const c = this.c, again = c.has('over'), o = (label: string, note: string, e: End) => ({ label, note, pick: () => { if (e !== 'yours') return this.perform(e, this.tune()); c.talk.close(); this.own = []; this.wrote = []; this.act = 'write'; c.put(V(0, 0, -6.6), V(0, 0, -1)); this.band.going = false; } });
    c.talk.open({ name: 'The last page', title: 'one viola part, blank', line: again ? 'It has an ending now. It could have another. How does it go this time?' : 'Everybody is in their place, with one bar to go. Everybody is looking at you. How does it end?', options: [o('It comes home', 'Warm and settled. The last note is the one it always wanted.', 'home'), o('It goes on without us', 'Bright and strange. It climbs, and does not come down.', 'away'), o('It comes round again', 'Quiet. The end turns out to be the beginning.', 'again'), o('Write your own', 'Play seven notes with the keys 1 to 7.', 'yours'), { label: 'Not yet', pick: () => c.talk.close() }] });
  }

  // ---- Talk

  private say(who: Who, line: string, options: { label: string; note?: string; pick(): void }[] = [], bye = 'I should go') { const c = this.c, [name, title] = NAMES[who]; c.talk.open({ name, title, line, css: `rgb(${TINT[({ peal: 0, tamber: 1, bourdon: 2, rosin: 3, altos: 4, maestro: 0 } as const)[who]]!.map((x) => Math.round(255 * Math.sqrt(x))).join(' ')})`, options: [...options, { label: bye, pick: () => c.talk.close() }] }); const o = this.folk.find((f) => f.who === who); if (o) o.hop = 1; const m = { peal: 81, tamber: 45, bourdon: 40, rosin: 69, altos: 66, maestro: 74 }[who]; this.band.play(who === 'rosin' ? 'pluck' : who === 'altos' ? 'ah' : who === 'bourdon' ? 'pipe' : who === 'tamber' ? 'skin' : 'chime', m, 0.4, 0.7); }
  private talk(who: Who) {
    const c = this.c, over = this.band.whole, back = { label: 'Take me back to the podium', pick: () => { c.talk.close(); this.home(); } }, ask = (label: string, line: string) => ({ label, pick: () => this.say(who, line, [], 'Thank you') }), has = (w: string) => c.has(w);
    if (who === 'peal') return this.say(who, over ? PEAL.over : has('bell') ? PEAL.after : PEAL.before, [ask('How do I get about in here?', PEAL.how), ask('Why does it stop?', PEAL.stop), ...(has('bell') ? [back] : [])]);
    if (who === 'tamber') return this.say(who, over ? TAMBER.over : has('drums') ? TAMBER.done : TAMBER.hello, [...(has('drums') ? [] : [ask('How do I get up there?', TAMBER.bounce)]), back]);
    if (who === 'bourdon') return this.say(who, over ? BOURDON.over : has('basses') ? BOURDON.done : BOURDON.hello, [...(has('basses') ? [] : [ask('How do I wake them?', BOURDON.how)]), back]);
    if (who === 'rosin') return this.say(who, over ? ROSIN.over : has('strings') ? ROSIN.done : ROSIN.hello, [...(has('strings') ? [] : [ask('How do I do that?', ROSIN.how)]), back]);
    if (who === 'altos') return this.say(who, over ? CHOIR.over : has('choir') ? CHOIR.done : CHOIR.hello, [...(has('choir') ? [] : [ask('How do I get past the walls?', CHOIR.how), ask('What is it that comes?', CHOIR.what)]), back]);
    const line = over ? HOW[this.end ?? 'home']! : has('hush') ? MAESTRO.hush : has('choir') ? MAESTRO.choir : has('strings') ? MAESTRO.strings : has('basses') ? MAESTRO.basses : has('drums') ? MAESTRO.drums : has('spoke') ? MAESTRO.bells : MAESTRO.hello; if (has('bell')) c.done('spoke');
    this.say(who, line, over ? [ask('Are you sorry it is over?', MAESTRO.over), ask('What would Tam have said?', MAESTRO.tam), { label: 'Could it end another way?', pick: () => this.say(who, MAESTRO.other, [{ label: 'Open the last page', pick: () => this.choose() }], 'Not now') }] : [ask('Why did you stop?', MAESTRO.why), ask('Where is everybody?', has('choir') ? MAESTRO.choir : has('spoke') ? `${MAESTRO.parts} ${has('strings') ? MAESTRO.strings : has('basses') ? MAESTRO.basses : has('drums') ? MAESTRO.drums : MAESTRO.bells}` : MAESTRO.parts), ...(has('hush') ? [ask('What is it?', MAESTRO.what), { label: 'Open the last page', pick: () => this.choose() }] : [])]);
    this.talks.set(who, 1);
  }

  // ---- Every frame

  override update(dt: number, c: StrangeCtx) {
    this.c = c; c.audio.aside = 1;
    if (this.work) { const t = performance.now(); while (performance.now() - t < 7) if (this.work.next().done) { this.work = null; break; } if (this.work) return; }
    const B = this.beat, S = this.state, D = this.band, w = c.walker;
    if (w) {
      const p = w.pos, near = (q: P3, r: number) => Math.hypot(p.x - q.x, p.z - q.z) < r; let mv: Move = 'coming'; if (!this.band.whole) { if (this.hush.mood === 'listen') mv = 'coming'; else if (p.y < -50) mv = 'quiet'; else if (near(ISLE.skin, 48)) mv = 'feet'; else if (near(LOW, LOW.r + 9)) mv = 'low'; else if (near(LOFT, 44)) mv = 'breath'; else if (near(ISLE.scroll, 14) || near(ISLE.bridge, 20) || (this.stood.kind === 'strand' && this.stood.i < 3)) mv = 'long'; } else mv = (['coming', 'long', 'breath', 'low'] as const)[Math.floor(D.beat / 32) % 4]!; D.go(mv);
      const deep = this.hush.mood === 'listen' ? 0.25 * (1 - smoothstep(0, 10, D.at)) : smoothstep(-15, -85, p.y); D.far(1 - 0.65 * deep, 1 - 0.8 * deep);
    }
    D.update(dt); for (const p of PARTS) this.flash[p] *= Math.exp(-dt * 1.3);
    follow(B, { dt, time: c.time, at: D.last ? D.at % 32 : D.at, level: PARTS.map((p) => D.level[p] + this.flash[p]), on: D.sounding || (!D.going && Math.max(...PARTS.map((p) => this.flash[p])) > 0.1), ever: D.whole });
    S.beat = D.going ? D.beat : 31; S.time = B.uT.value; S.woken = this.count('pipe'); S.heaves = heaves(S.beat, D.going ? S.woken : -1, S.ever); this.hills.h.value = S.heaves as number[];
    if (w) { if (this.carry) this.carried(dt, w); else this.tread(dt, c); this.stalk(dt, c); if (this.act === 'write') this.write(c); else if (this.act === 'last') this.playing(dt, c); }
    this.show(dt, c);
  }
  private show(dt: number, c: StrangeCtx) {
    const S = this.state, D = this.band, B = this.beat, now = B.uT.value, end = this.act === 'last' ? D.at : 0, fly = this.end === 'away' && end > 33 ? Math.sin(saturate((end - 33) / 16) * Math.PI) : 0;
    PADS.forEach((p, i) => { const on = c.has(p.needs), l = !on ? 0 : D.going ? there(p, S.beat, S.ever || end > 24) : p.kind === 'rest' ? 1 : 0, s = since(p, S.beat), hit = D.going && (D.sounding || S.ever) ? Math.exp(-Math.min(s, 40) * 1.5) : 0, u = until(p, S.beat), soon = D.going && u < 2 ? 1 - u / 2 : 0; this.slabs.set(i, l, hit, soon, top(p, S.beat) + fly * (16 + 9 * Math.sin(i * 2.1 + now * 1.4)), on ? 1 : 0.0); }); this.slabs.flush();
    this.ropes.on.value = S.strand as number[]; const bar = Math.floor(Math.min(D.at, 27.9) / 4), sing = D.going && c.has('strings'), clear = S.ever || c.has('choir'); for (let r = 0; r < 3; r++) for (let a = 0; a < ARCS; a++) this.walls.set(r, a, sing ? wall(r, a, S.beat, clear) : 0, sing && !clear && open(r, a, (bar + 1) % 7) && !open(r, a, bar) && D.sounding ? 1 : 0); this.walls.flush();
    this.flowers.own.forEach((f, i) => { if (f.gone || now - f.born > 74) return; const dx = f.x - LOW.x, dz = f.z - LOW.z; if (dx * dx + dz * dz < LOW.r * LOW.r && Math.abs(f.y - LOW.y) < 13) { const y = ground({ x: f.x, y: f.y + 3.5, z: f.z }, S); if (y > DEEP && Math.abs(y - f.y) < 4) this.flowers.lift(i, y); } });
    this.rings.flush(); this.flowers.flush(); this.toLocal(c.cam, v0); this.motes.follow(v0); this.sky.follow(this, c.cam, c.time);
    // The people in it.
    for (const o of this.folk) { o.hop = Math.max(0, o.hop - dt * 1.9); const h = Math.sin(o.hop * Math.PI), m = o.mesh, p = c.feet, near = p && p.distanceTo(o.at) < 9, to = near ? Math.atan2(p.x - o.at.x, p.z - o.at.z) : o.yaw; m.rotation.y += Math.atan2(Math.sin(to - m.rotation.y), Math.cos(to - m.rotation.y)) * damp(3, dt); const heavy = o.who === 'bourdon' || o.who === 'maestro'; m.position.set(o.at.x, o.at.y + (heavy ? 0 : h * 0.22), o.at.z); m.scale.set(1 + 0.05 * h * (heavy ? 0.5 : 1), 1 - 0.07 * h * (heavy ? 0.5 : 1) + (heavy ? 0 : 0.03 * h), 1 + 0.05 * h * (heavy ? 0.5 : 1)); m.rotation.z = 0.05 * Math.sin((D.beat * Math.PI) / 2 + o.at.x) * (D.sounding ? 1 : 0); }
    this.swing = this.swing.map((s) => Math.max(0, s - dt * 0.28)); this.gongs.forEach((g, i) => { const s = this.swing[i]!; g.rotation.x = 0.34 * s * s * Math.cos((1 - s) * 40); g.rotation.order = 'YXZ'; }); this.bell.rotation.z = 0.5 * this.swing[3]! ** 2 * Math.cos((1 - this.swing[3]!) * 34);
    this.plate.position.y = S.lift; const deep = c.feet ? smoothstep(-40, -90, c.feet.y) : 0, listen = this.hush.mood === 'listen' ? 1 : 0; this.shafts[0]!.k.value = deep * (0.15 - 0.09 * listen); [0, 1, 2].forEach((i) => { this.shafts[1 + i]!.k.value = c.has(`voice${i}`) ? 0.05 + 0.18 * B.uCh.value[4]! : 0; }); this.shafts[4]!.k.value = deep * (c.has('hush') ? 0.35 : 0.12); this.shafts[5]!.k.value = this.act === 'write' || (c.has('hush') && !S.ever && this.act === 'play') ? 0.13 + 0.03 * Math.sin(now * 2) : 0;
    // The moon does the lighting, and goes out when the music does.
    const lead = { coming: 0, feet: 1, low: 2, long: 3, breath: 4, quiet: 0 }[D.move], T = this.end && (S.ever || end > 28) ? DAWN[this.end] : mixRgb(TINT[lead]!, [0.8, 0.86, 1], 0.45), k = damp(1.2, dt), day = this.day.value; this.hue.x += (T[0] - this.hue.x) * k; this.hue.y += (T[1] - this.hue.y) * k; this.hue.z += (T[2] - this.hue.z) * k; this.moon.hue.value.copy(this.hue); this.moon.ever.value = S.ever || end ? 1 : 0; const n = this.have.size, air = B.uAir.value, up = 1 - deep; this.moon.lit.value += ((D.going ? 0.5 + 0.1 * n : 0.05) * up - this.moon.lit.value) * damp(1.5, dt);
    const sun = (D.going ? (0.5 + 0.34 * n) * (0.1 + 0.9 * air) : 0.14) * (1 + 0.8 * day) * up; this.sun.color.setRGB(this.hue.x * sun, this.hue.y * sun, this.hue.z * sun); const g = 0.013 + 0.004 * n * air + 0.012 * deep; this.glow.setRGB(g * 0.85 + day * (0.028 + 0.05 * this.hue.x), g * 0.95 + day * (0.03 + 0.045 * this.hue.y), g * 1.35 + day * (0.055 + 0.05 * this.hue.z)); this.eye = lerp(1.05, 0.9, day); this.shine();
  }

  // ---- Seeing it

  private look(pos: V3, quat: THREE.Quaternion, at: V3, to: V3) { m0.lookAt(at, to, UP); this.toWorld(at, pos); quat.setFromRotationMatrix(m0).premultiply(this.quat); }
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    if (this.act === 'last') { const t = clamp(this.band.last ? this.band.at : FINALE, 0, FINALE); SHOTS.at(t, v1, v2); this.look(pos, quat, v1, v2); return 62; }
    if (this.act === 'write') { this.look(pos, quat, v1.set(0, 2.5, -4.6), v2.set(0, 2.3, -12)); return 60; }
    if (this.hush.mood === 'listen' && this.still > 1.6 && this.band.sounding && this.band.at > 3) { this.orbit = Math.min(1, this.orbit + dt / 3); const a = 2.5 + this.band.at * 0.045, k = smoothstep(0, 1, this.orbit), H = this.hush.at; v1.set(H.x + Math.sin(a) * 6.4, H.y + 1.5 + this.band.at * 0.06, H.z + Math.cos(a) * 6.4); this.toLocal(pos, v0); const f = v2.set(0, 0, -1).applyQuaternion(quat).multiplyScalar(6).add(v0); v0.lerp(v1, k); f.lerp(V(H.x - 0.6, H.y + 2.0, H.z - 0.4), k); this.look(pos, quat, v0.clone(), f); return 56; }
    this.orbit = 0; return null;
  }

  // ---- What the game asks

  acts(feet: V3): Act[] {
    const c = this.c, out: Act[] = [], has = (w: string) => c.has(w), A = (key: string, pos: V3, reach: number, label: string, fn: () => void, hold?: number) => { if (pos.distanceToSquared(feet) < (reach + 2) ** 2) out.push({ key: `song/${key}`, pos, reach, label, do: fn, hold }); }; if (this.held) return out;
    const p = ISLE.pier; A('bell', V(p.x - 2.4, p.y, p.z - 1.6), 2.6, 'Ring the bell', () => this.ring());
    for (const o of this.folk) A(o.who, o.at, 2.6, `Talk to ${NAMES[o.who][0]}`, () => this.talk(o.who));
    if (!this.band.whole) A('altos', v(ray(DIRS.choir, 158 - 32, LOFT.y)), 3, 'Talk to the choir', () => this.talk('altos'));
    A('desk', V(0, 0, -9.0), 2.3, has('hush') ? 'Open the last page' : 'Read the score', () => { if (has('hush')) this.choose(); else c.read(...SCORE); });
    const back = (w: string, key: string, pos: V3, reach = 3) => { if (has(w)) A(`${key}-home`, pos, reach, 'Ride the tune back to the podium', () => this.home()); };
    GONGS.forEach((id, i) => { const q = v(ISLE[id]); if (!has(`gong${i}`)) A(`gong${i}`, q, 4.4, 'Strike the gong', () => this.gong(i)); else back('drums', `gong${i}`, q, 4); });
    PIPES.forEach((w, i) => { const q = fromLow(w.x, w.z), at = V(q.x, LOW.y + w.y, q.z); if (Math.abs(feet.y - at.y) > 1.5) return; if (!has(`pipe${i}`)) A(`pipe${i}`, at, 3.4, 'Open the pipe', () => this.pipe(i)); else back('basses', `pipe${i}`, at, 3.2); });
    if (!has('strings')) for (let i = 0; i < 3; i++) if (!has(`string${i}`) && this.state.strand[i]! < 0.5) for (const [k, q] of [['a', STRANDS[i]!.a], ['b', STRANDS[i]!.b]] as const) A(`string${i}${k}`, v(q), 2.4, 'Set the string going', () => this.pluck(i)); back('strings', 'bridge', v(ISLE.bridge), 6);
    SINGERS.forEach((q, i) => { if (!has(`voice${i}`)) { if (has('strings')) A(`voice${i}`, v(q), 4, `Sing with the ${['altos', 'tenors', 'sopranos'][i]!}`, () => this.voice(i), 1.4); } else back('choir', `voice${i}`, v(q), 4); });
    if (feet.y < -90) { if (has('hush')) A('up', V(0, ISLE.floor.y, 0), 4.5, 'Go back up together', () => this.rise()); else A('up', V(0, ISLE.floor.y, 0), 3, 'Go back up', () => this.rise()); A('note', V(SEAT.x, SEAT.y, SEAT.z), 1.9, 'Read what is on the chair', () => c.read(...NOTE)); if (this.hush.mood === 'heard') A('up2', this.hush.at.clone(), 3.4, 'Go back up together', () => this.rise()); }
    if (feet.y > -20) for (const [w, a, to, name] of [['drums', DIRS.stones, v(ISLE.skin).add(V(7, 0, 0)), 'the drums'], ['basses', DIRS.low, v(ISLE.shore), 'the low country'], ['strings', DIRS.long, v(ISLE.scroll), 'the long strings'], ['choir', DIRS.choir, v(ray(DIRS.choir, 158 - 32, LOFT.y)), 'the choir']] as const) if (has(w)) A(`to-${w}`, v(ray(a + 9, 11.4)), 1.7, `Ride the tune to ${name}`, () => this.ride(to.clone(), null));
    return out;
  }
  private ring() { const c = this.c, now = this.beat.uT.value, p = this.bell.position; this.swing[3] = 1; this.flash.bell = 1.6; this.band.play('chime', 69, 1, 4); this.band.play('chime', 57, 0.8, 4); this.band.play('gong', 57, 0.3, 4); for (let i = 0; i < 4; i++) this.rings.add(p.x, p.y - 1.5, p.z, 8 + i * 11, TINT[0]!, 1.8 - i * 0.35, now + i * 0.13); if (c.has('bell')) return; c.done('bell'); this.have.add('bell'); this.band.begin(0); c.announce('The bells are back', 'Notes make ground. Follow them to the podium', 5); }
  private rise() { const H = this.hush, with_ = this.c.has('hush'); this.state.lift = 0; this.ride(V(0, 0, 6.4), null, false, () => { if (with_) H.mood = 'home'; }); this.carry!.mid.set(0, -30, 3); this.carry!.secs = 5; if (!with_) { H.mood = 'away'; H.size = 0; } }
  sights(feet: V3): Sight[] {
    const c = this.c, out: Sight[] = [], has = (w: string) => c.has(w), job = (key: string, pos: V3, label: string) => out.push({ key: `song/${key}`, pos, label, job: true, edge: true }), near = (q: P3, r: number) => Math.hypot(q.x - feet.x, q.z - feet.z) < r; if (this.act !== 'play' || this.work) return out;
    for (const o of this.folk) if (o.at.distanceTo(feet) < 14) out.push({ key: `song/n-${o.who}`, pos: v(o.at, o.tall + 0.25), label: NAMES[o.who][0], sub: NAMES[o.who][1] });
    if (feet.y < -60) { if (!has('hush') && this.hush.mood !== 'listen') job('chair', V(SEAT.x, SEAT.y + 1.7, SEAT.z), 'The empty chair'); else if (has('hush')) job('up', V(0, ISLE.floor.y + 2, 0), 'The way up'); return out; }
    if (!has('bell')) job('bell', V(this.bell.position.x, this.bell.position.y + 0.5, this.bell.position.z), 'The first bell');
    else if (!has('spoke')) job('vane', V(2.4, 3.2, -8.2), 'The composer');
    else if (!has('drums')) { if (near(ISLE.skin, 45)) GONGS.forEach((id, i) => { if (!has(`gong${i}`)) job(`g${i}`, v(ISLE[id], 6.4), 'Gong'); }); else job('drums', v(ISLE.skin, 8), 'The drums'); }
    else if (!has('basses')) { if (near(LOW, LOW.r + 6)) { const i = [0, 1, 2].find((q) => !has(`pipe${q}`))!, q = fromLow(PIPES[i]!.x, PIPES[i]!.z); job(`p${i}`, V(q.x, LOW.y + PIPES[i]!.y + 8, q.z), 'Sleeping pipe'); } else job('low', v(ISLE.shore, 5), 'The low country'); }
    else if (!has('strings')) { if (near(ISLE.scroll, 14) || near(ISLE.bridge, 14)) STRANDS.slice(0, 3).forEach((s, i) => { if (!has(`string${i}`)) job(`s${i}`, v(near(ISLE.scroll, 30) ? s.a : s.b, 1.6), 'Silent string'); }); else job('long', v(ISLE.scroll, 9), 'The long strings'); }
    else if (!has('choir')) { const i = [0, 1, 2].find((q) => !has(`voice${q}`))!; if (near(LOFT, 40)) job(`v${i}`, v(SINGERS[i]!, 12 + i), ['The altos', 'The tenors', 'The sopranos'][i]!); else job('loft', v(LOFT, 14), 'The choir'); }
    else if (!has('hush')) job('mid', V(0, 1.6, 0), 'Where the silence goes'); else if (!has('over')) job('page', V(0, 2.5, -9.4), 'The last page');
    return out;
  }
  goal(): { title: string; step: string } | null {
    const c = this.c, has = (w: string) => c.has(w), g = (title: string, step: string) => ({ title, step }), f = c.feet; if (this.act === 'last') return null; if (this.act === 'write') return g('Write the ending', `Play seven notes with the keys 1 to 7. ${this.own.length} of 7. Backspace takes one back`);
    if (!has('bell')) return g('It is silent, and there is no ground', 'Ring the bell at the edge of the platform');
    if (!has('drums')) return !has('spoke') ? g('Follow the notes', 'Walk on the lit stones to the podium, and talk to the composer') : g('Bring back the drums', f && Math.hypot(f.x - ISLE.skin.x, f.z - ISLE.skin.z) < 48 ? `Strike the three gongs round the drum. ${this.count('gong')} of 3. Hold Space on the drum skin to bounce higher` : 'Follow the lit stones to the left of the podium');
    if (!has('basses')) return g('Bring back the basses', f && Math.hypot(f.x - LOW.x, f.z - LOW.z) < LOW.r + 6 ? `Open the three pipes. ${this.count('pipe')} of 3. Wait by the pipe for the hill to rise, then step across` : 'Cross the stones to the right of the podium. They light on the beat');
    if (!has('strings')) return g('Bring back the strings', f && (Math.hypot(f.x - ISLE.scroll.x, f.z - ISLE.scroll.z) < 130 && Math.hypot(f.x, f.z) > 62) ? `Press E at the end of a string, then run the whole way along it. ${this.count('string')} of 3` : 'Cross the rising stones ahead and to the left of the podium');
    if (!has('choir')) return g('Bring back the choir', f && Math.hypot(f.x - LOFT.x, f.z - LOFT.z) < 42 ? `Go in through the gaps and sing with each singer. ${this.count('voice')} of 3. Stand still when the music stops` : 'Run along the golden string ahead and to the right of the podium while the music plays');
    if (!has('hush')) return f && f.y < -60 ? (this.hush.mood === 'listen' ? g('Let it listen', this.band.sounding ? 'Stand still until the music stops' : 'Wait') : g('Bring it to the empty chair', 'It eats the flowers your feet leave. Walk to the chair and it will follow')) : g('Find out where the music goes', this.state.lift < -1 ? 'You are going down' : 'Stand in the middle of the podium when the music stops');
    if (f && f.y < -60) return g('It wants to hear the end', 'Go back up from the middle of the floor');
    if (!has('over')) return g('Finish the song', 'Open the last page, on the desk at the front of the podium');
    return g('It is finished', 'Walk where you like. The last page on the desk can end it another way');
  }
  prompts(): [string, string][] { return this.act === 'write' ? [['1 to 7', 'Play a note'], ['Backspace', 'Take one back']] : []; }
  get sub() { return this.act !== 'play' ? 'The last page' : this.band.whole ? 'Finished' : { coming: 'First movement', feet: 'The drums', low: 'The low country', long: 'The long strings', breath: 'The choir', quiet: 'The silence' }[this.band.move]; }
  fell() { this.ride(this.safe.clone(), null, true); return true; }

  // ---- Being shot at. Everything in here takes it for a note

  private marks: Target[] | null = null; private shots = 0;
  private targets(): Target[] {
    if (this.marks) return this.marks; if (this.work) return []; const c = this.c, L: Target[] = [], add = (key: string, mid: V3, r: number, fn: () => void) => { let last = -9; L.push({ key: { key }, mid, r, dead: false, blow: () => { if (c.time - last < 0.25) return; last = c.time; fn(); } }); };
    GONGS.forEach((id, i) => add(id, this.gongs[i]!.position.clone().add(V(0, -2.55, 0)), 2.1, () => this.gong(i))); add('bell', this.bell.position.clone().add(V(0, -0.8, 0)), 0.95, () => this.ring());
    PIPES.forEach((w, i) => { const q = fromLow(w.x, w.z); add(`pipe${i}`, V(q.x, LOW.y + w.y + 5, q.z), 1.6, () => { this.band.play('pipe', 50 + i * 5, 0.7, 1.2); this.flash.bass = 0.8; }); });
    const huff = (who: Who | 'hush', at: V3, m: number, part: number) => { const n = this.shots++; this.band.play(who === 'hush' ? 'skin' : 'chime', m, 0.7, 0.8); this.rings.add(at.x, at.y + 1, at.z, 4, TINT[part]!, 1.4, this.beat.uT.value); if (n % 4 === 0) { const lines = SHOT[who]; if (who === 'hush') c.say(lines[(n >> 2) % 2]!, ''); else c.shout(NAMES[who][0], lines[(n >> 2) % 2]!); } };
    for (const o of this.folk) add(o.who, o.at.clone().add(V(0, o.tall * 0.55, 0)), o.tall * 0.42, () => { o.hop = 1; huff(o.who, o.at, o.who === 'bourdon' ? 45 : 70, Math.max(0, PARTS.indexOf(o.part as Part))); });
    L.push({ key: { key: 'hush' }, mid: this.hush.mid, r: 1.5, dead: false, blow: () => { if (this.hush.size > 0.5) { this.gulp(this.hush.at, 0.5); huff('hush', this.hush.at, 45, 0); } } }); SINGERS.forEach((q, i) => add(`singer${i}`, v(q, 6), 2.6, () => { this.band.play('ah', 66 + i * 4, 0.9, 1.4); this.flash.choir = 0.8; })); return (this.marks = L);
  }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best: ReturnType<Quarry['line']> = null; for (const t of this.targets()) { v0.copy(t.mid).sub(from); const b = v0.dot(dir), d2 = v0.lengthSq() - b * b; if (b < 0 || d2 > t.r * t.r) continue; const d = b - Math.sqrt(t.r * t.r - d2); if (d < max && (!best || d < best.d)) best = { d: Math.max(0, d), head: false, t }; } return best; },
    near: (at, r, out) => { for (const t of this.targets()) if (t.mid.distanceTo(at) < r + t.r) out.push(t); },
    noise: (at, loud) => { if (loud > 30) { this.rings.add(at.x, at.y, at.z, 5, [1, 0.9, 0.8], 0.6, this.beat.uT.value); this.band.play('box', footnote(this.band.move, this.band.beat, this.shots++) + 12, 0.4, 0.6); } },
  };
  override dispose() { this.c.audio.aside = 0; this.band.dispose(); super.dispose(); }
}
const UP = V(0, 1, 0), NONE = new Set<number>();

/** Where the last performance is watched from: beat, where from, and what at. */
class Shots {
  private p: THREE.CatmullRomCurve3; private q: THREE.CatmullRomCurve3; constructor(private L: readonly (readonly [number, readonly [number, number, number], readonly [number, number, number]])[]) { this.p = new THREE.CatmullRomCurve3(L.map((s) => V(...s[1])), false, 'centripetal'); this.q = new THREE.CatmullRomCurve3(L.map((s) => V(...s[2])), false, 'centripetal'); }
  at(t: number, from: V3, to: V3) { const L = this.L; let i = 0; while (i < L.length - 2 && L[i + 1]![0] <= t) i++; const k = saturate((t - L[i]![0]) / (L[i + 1]![0] - L[i]![0])), u = (i + k) / (L.length - 1); this.p.getPoint(u, from); this.q.getPoint(u, to); }
}
const SHOTS = new Shots([[0, [-3.6, 2.2, -2.6], [1, 1.9, -9]], [4, [-3, 5, 15], [0, 4, -20]], [8, [-52, 21, 36], [-100, 8, -14]], [12, [-64, 34, -36], [-72, 14, -130]], [16, [-4, 46, -66], [78, 32, -136]], [20, [54, 40, -10], [120, 0, -16]], [24, [38, 24, 48], [0, 2, -6]], [28, [9, 7, 16], [0, 3, -10]], [32, [0, 9, 26], [0, 14, -60]], [38, [0, 58, 118], [0, 6, -40]], [44, [-26, 74, 176], [0, 48, -140]], [50, [-34, 60, 150], [0, 40, -120]]]);
