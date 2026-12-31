import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../../../core/math';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { Fire, Flash, Morning } from '../../../render/strange/tuesday-fx';
import { makeInside, small } from '../../../render/strange/tuesday-in';
import { makeBurst, smithMat, smithShade, type Burst } from '../../../render/strange/tuesday-kit';
import { KNOWN } from '../../../universe/faces';
import type { Act, Sight } from '../../field';
import type { Quarry, Target } from '../../munitions';
import { Heaven, RealmBase, type StrangeCtx } from '../kit';
import { BEAT, Noise } from './sound';
import { DAY, DROP, Day, LAST, OVER, RED, SOULS, WHO, clockOf, type Being, type Who } from './day';
import { BACK, GLASS, HALF, LOFT, R, ROOMS, SEATS, SPOTS, STAIR, inLoft, roomAt, roomS, solids, stairAt, toFlat, toRound, way, whereIs, type RoomId, type SpotId } from './plan';
import { LORE, PAGES, aim, carrying, page, speak, type Host } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f0 = V(), f1 = V(), f2 = V(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
const E = roomS('engine'), CORE = toRound(E + 1.2, 3, 7.6, V()) as V3;
const CALLED: Record<RoomId, string> = { dock: 'The dock', canteen: 'Canteen', barber: 'Barber', growing: 'Growing room', engine: 'Engine room', radio: 'Radio room', cabin: 'The Wicks’ cabin', steps: 'Stairs to the clock' };
const OUCH = ['Do you mind?', 'That went back where it came from. How very odd.', 'Not before nine, please.', 'You missed. Or it did.', 'I felt a draught.'];
/** Lamps, flat: where, how far they reach, colour. */
const LAMPS: [number, number, number, number, number, number, number][] = [...(['canteen', 'barber', 'growing', 'radio', 'cabin'] as const).flatMap((r) => { const c: [number, number, number] = r === 'growing' ? [4.4, 4.0, 2.7] : r === 'radio' ? [5.0, 2.5, 1.9] : [5.2, 2.9, 1.25]; return [[roomS(r) - 2.8, 2.5, 4.4, 12, ...c], [roomS(r) + 2.8, 2.5, 7.4, 12, ...c]] as [number, number, number, number, number, number, number][]; }), [roomS('canteen') - 4.4, 1, 8.4, 5, 3.2, 1.0, 0.22], [roomS('dock') - 5, 3.4, 5, 9, 2.4, 1.4, 0.6], [roomS('dock') + 5, 3.4, 5, 9, 2.4, 1.4, 0.6], [E - 5.4, 3.2, 2.2, 7, 2.0, 1.1, 0.5], [E + 4.6, 3.2, 2.6, 7, 1.6, 0.9, 0.4], [roomS('steps') + 10.8, LOFT.h + 1.5, -7.6, 7, 2.6, 1.5, 0.7], [roomS('steps') - 4, 3.2, 5, 8, 1.3, 0.9, 0.5], [E - 2.8, 3.6, -1.6, 7, 1.6, 0.5, 0.2]];

/** Four minutes of one morning, over and over, until somebody does something about it. */
export class Merriweather extends RealmBase implements Host {
  readonly door = { pos: toRound(0, 0, 8.4, V()) as V3, face: V(0, 0, -1), reach: 2.4, label: 'Go back to your ship' };
  override sun = { dir: V(0, 1, 0), color: new THREE.Color(8.2, 6.0, 3.6) }; readonly step = 'rock' as const; sub = '';
  day: Day; private phase: 'day' | 'bang' | 'unbang' | 'rewind' | 'last' | 'after' = 'day'; private pt = 0; private skip: { to: number; rate: number } | null = null; private slow = 1; private lift = 0;
  private burst: Burst = makeBurst(); private bulbs: Burst = makeBurst(); private mat: THREE.MeshStandardMaterial; private shade: THREE.MeshDepthMaterial; private bulbMat: THREE.MeshStandardMaterial; private work: Generator<void, THREE.BufferGeometry[]> | null = makeInside(); private built = false;
  private sky: Heaven; private morning: Morning; private fire: Fire; private flash: Flash; private noise: Noise; private crowd: Crowd; private walk: Walkers; private at = {} as Record<Who, Being>; private sat = new Float32Array(WHO.length); private bob = new Float32Array(WHO.length);
  private parts = {} as Record<string, THREE.Mesh>; private boxes = solids(); private open = 0; private cam = { from: V(), q: new THREE.Quaternion(), fov: 64, k: 0 }; private last = { tick: -1, beat: -1, ring: 0, strike: 0 }; private bark = new Map<Who, number>(); private back = 0; private lampNode: THREE.Object3D;

  constructor(private c: StrangeCtx) {
    super(c.world, 'Merriweather'); const w = c.world, over = c.has('over'); this.day = over ? new Day('after') : this.morningOf(); if (over) this.phase = 'after';
    this.mat = this.keep(smithMat(w.self, w.tex.detail, this.burst)); this.shade = this.keep(smithShade(this.burst)); this.bulbMat = this.keep(smithMat(w.self, w.tex.detail, this.bulbs)); this.glow.setRGB(0.2, 0.2, 0.225); this.eye = 0.92;
    this.sky = new Heaven(this, /* glsl */ `
      vec3 c = vec3(0.004, 0.006, 0.013); float a = 0.0; vec3 q = d * 70.0; vec3 i = floor(q), f = fract(q) - 0.5; float h = fract(sin(dot(i, vec3(12.99, 78.23, 37.72))) * 43758.5); c += vec3(0.8, 0.85, 1.0) * smoothstep(0.985, 1.0, h) * smoothstep(0.24, 0.02, length(f)) * 1.6;
      float band = exp(-pow(abs(dot(d, normalize(vec3(0.35, 0.3, 0.9)))) * 3.2, 2.0)); c += vec3(0.07, 0.045, 0.06) * band * (0.4 + 0.6 * sin(d.x * 9.0 + 2.0 * sin(d.y * 7.0)) * sin(d.y * 6.0 + d.z * 5.0));
      float m = max(dot(d, uSun), 0.0); c += vec3(1.0, 0.72, 0.42) * (smoothstep(0.9986, 0.9992, m) * 40.0 + 0.9 * pow(m, 220.0) + 0.12 * pow(m, 12.0));
      vec3 o = normalize(uPl); float e = dot(d, o), l = acos(clamp(e, -1.0, 1.0)), R = 0.62; if (l < R) { float k = l / R, z = sqrt(max(1.0 - k * k, 0.0)); vec3 t = d - o * e; float tl = length(t); vec3 n = normalize(-o * z + (tl > 1e-4 ? t / tl : vec3(0.0)) * k); float lit = max(dot(n, uSun), 0.0), b = sin(n.y * 14.0 + sin(n.x * 5.0 + n.z * 3.0) * 1.3); c = mix(vec3(0.5, 0.27, 0.15), vec3(0.75, 0.55, 0.36), 0.5 + 0.5 * b) * lit * 0.9 + vec3(0.9, 0.5, 0.25) * pow(1.0 - z, 3.0) * lit; } else c += vec3(0.9, 0.5, 0.26) * exp(-(l - R) * 26.0) * 0.35;
      return c;`, { uSun: { value: V(0, 1, 0) }, uPl: { value: V(0, 1, -1) } }, 'uniform vec3 uSun, uPl;');
    const D = w.pipe.depthUniforms; this.morning = this.keep(new Morning(D, R, GLASS, BACK)); this.fire = this.keep(new Fire(D, w.tex.detail, { balls: 130, sparks: 420, cloud: 16, reach: 70, ball: 7, soft: 1.5 })); this.flash = this.keep(new Flash(D, 6)); this.fx.add(this.morning.root, this.fire.mesh, this.flash.mesh); this.fire.mesh.position.copy(CORE); this.flash.mesh.position.copy(CORE); this.noise = new Noise(c.audio);
    this.things();
    for (const s of WHO) KNOWN.set(SOULS[s].seed, { sex: SOULS[s].sex, old: SOULS[s].old });
    const n = WHO.length; this.crowd = new Crowd(w, w.self, this.group, n); this.crowd.ambient.setRGB(0.07, 0.06, 0.05);
    this.walk = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), idle: new Uint8Array(n), act: new Float32Array(n * ACT), gaze: new Float32Array(n * 2) };
    WHO.forEach((s, i) => { const S = SOULS[s]; this.walk.seed[i] = S.seed; this.walk.cast![i] = S.cast; this.walk.uniform!.set(S.coat, i * 3); this.walk.trim!.set(S.trim, i * 3); });
    // Lamps are told where they are once the camera knows where it is.
    const me = this; this.lampNode = new THREE.Object3D(); this.lampNode.updateMatrixWorld = () => me.lamps(); this.group.add(this.lampNode);
    this.place();
  }
  override get ready() { return this.built; }
  get held() { return this.phase === 'bang' || this.phase === 'unbang' || this.phase === 'rewind' || !!this.skip; }

  // ---- What the conversations may ask

  get over() { return this.c.has('over'); }
  has(k: string) { return this.c.has(k); }
  learn(k: string) { if (this.c.has(k)) return; this.c.done(k); const l = LORE.find((q) => q[0] === k); if (l) { this.c.say('Written in your notebook', l[1]); this.c.audio.blip(); } }
  holds(w: 'crank' | 'wheel' | 'cell') { const n = (k: string) => this.day.now.has(k); return w === 'crank' ? n('lent') && !n('swapped') : w === 'wheel' ? (n('swapped') || n('wheelgot')) && !n('fitted') && !this.has('saved') : n('cellgot') && !n('cellback'); }
  give(w: 'crank' | 'wheel' | 'cell', yes: boolean) { if (!yes) return; if (w === 'cell') this.day.mark('cellgot'); this.c.say({ crank: 'You have the barber’s crank', wheel: 'You have the red wheel', cell: 'You have the power cell' }[w], { crank: 'Give it to Bram in the canteen.', wheel: 'It fits the relief valve in the engine room.', cell: 'It goes in the alarm in the engine room.' }[w]); this.c.audio.pick(1); }
  say(t: string, s = '', bad = false) { this.c.say(t, s, bad); }
  bye() { this.c.talk.close(); }
  chime() { this.c.audio.confirm(); }
  /** She lets go of it. From here there is only one way for the morning to go. */
  down() {
    const c = this.c; speakLine(c, 'Ada', 'Keeps the clock', 'He said that. Those words? Then I had better come down, before it boils dry. Do it now. Take my arm. If I look at the clock I shall start to tidy it.', [{ label: 'Take her arm', pick: () => { c.talk.close(); this.day = new Day('final'); this.phase = 'last'; this.last.tick = this.last.beat = -1; const p = toRound(roomS('cabin') + 0.9, 0, 3.6, V()) as V3; c.put(p, this.dirAt(roomS('cabin'), -0.76, 0.65), true); } }]);
  }

  // ---- The shape of it

  private dirAt(s: number, fs: number, fz: number, out = V()) { const a = s / R; return out.set(Math.cos(a) * fs, Math.sin(a) * fs, fz).normalize(); }
  override up(p: V3, out: V3) { const l = Math.hypot(p.x, p.y); return l < 0.05 ? out.set(0, 1, 0) : out.set(-p.x / l, -p.y / l, 0); }
  override height(p: V3) { return R - Math.hypot(p.x, p.y); }
  override setHeight(p: V3, h: number) { const l = Math.hypot(p.x, p.y) || 1, k = (R - h) / l; p.x *= k; p.y *= k; }
  private *near(s: number, reach = 0) { for (const b of this.boxes) if (Math.abs(way(b.s, s)) < b.w / 2 + reach) yield b; }
  override floor(p: V3) {
    const f = toFlat(p, f0), y = f.y; let h = 0; for (const b of this.near(f.x, 0.05)) if (b.y1 > h && b.y1 < y + 0.8 && Math.abs(f.z - b.z) < b.d / 2 + 0.05) h = b.y1;
    const u = way(roomS('steps'), f.x), st = stairAt(u, f.z); if (st > h && st < y + 0.8) h = st; if (inLoft(u, f.z) && y > LOFT.h - 0.8) h = Math.max(h, LOFT.h); return h;
  }
  override ceiling(p: V3) { const f = toFlat(p, f0), y = f.y; let h = 21; for (const b of this.near(f.x)) if (b.y0 > y + 0.3 && b.y0 < h && Math.abs(f.z - b.z) < b.d / 2) h = b.y0; const st = stairAt(way(roomS('steps'), f.x), f.z); if (st > y + 0.8 && st - 0.3 < h) h = st - 0.3; return Math.max(h, 1.95); }
  override collide(p: V3, r: number) {
    const f = toFlat(p, f0), y = f.y, s0 = f.x, z0 = f.z;
    for (let k = 0; k < 2; k++) for (const b of this.near(f.x, r)) {
      if (y + 1.7 < b.y0 || y + 0.75 > b.y1) continue; const ds = way(b.s, f.x), dz = f.z - b.z, os = b.w / 2 + r - Math.abs(ds), oz = b.d / 2 + r - Math.abs(dz); if (os <= 0 || oz <= 0) continue;
      const cs = Math.abs(ds) - b.w / 2, cz = Math.abs(dz) - b.d / 2; if (cs > 0 && cz > 0) { const l = Math.hypot(cs, cz) || 1e-6, o = r - l; if (o <= 0) continue; f.x += (Math.sign(ds) * cs * o) / l; f.z += (Math.sign(dz) * cz * o) / l; } else if (os < oz) f.x += (Math.sign(ds) || 1) * os; else f.z += (Math.sign(dz) || 1) * oz;
    }
    if (this.open < 0.7 && y < 3) { const ds = way(E, f.x), dz = f.z; if (Math.abs(ds) < 1.5 && Math.abs(dz) < 0.12 + r) f.z = (Math.sign(dz) || -1) * (0.12 + r); }
    const u = way(roomS('steps'), f.x), st = stairAt(u, clamp(f.z, STAIR.z0, STAIR.z1)); if (st > y + 0.78 && st < y + 2.05 && f.z < STAIR.z1 + r) f.z = STAIR.z1 + r;
    if (this.phase === 'day' || this.phase === 'after') for (const w of WHO) { const q = this.at[w]; if (!q || q.speed > 0.1 || Math.abs(q.y - y) > 1) continue; const ds = way(q.x, f.x), dz = f.z - q.z, l = Math.hypot(ds, dz); if (l < 0.3 + r && l > 0.01) { f.x += (ds / l) * (0.3 + r - l); f.z += (dz / l) * (0.3 + r - l); } }
    f.z = clamp(f.z, GLASS + 0.2 + r, BACK - 0.2 - r); if (f.x !== s0 || f.z !== z0) toRound(f.x, y, f.z, p);
  }
  override blocked(p: V3) { const f = toFlat(p, f1); if (f.y < 0.12 || f.y > 24 || f.z < GLASS + 0.12 || f.z > BACK - 0.12) return true; for (const b of this.near(f.x)) if (!b.see && f.y > b.y0 && f.y < b.y1 && Math.abs(f.z - b.z) < b.d / 2) return true; return this.open < 0.5 && f.y < 2.9 && Math.abs(way(E, f.x)) < 1.4 && Math.abs(f.z) < 0.1; }

  // ---- Making it

  private things() {
    const add = (k: string, g: THREE.BufferGeometry, m = this.mat) => { const x = new THREE.Mesh(this.keep(g), m); x.matrixAutoUpdate = false; x.castShadow = m === this.mat; x.receiveShadow = true; x.customDepthMaterial = this.shade; x.name = k; this.parts[k] = x; this.group.add(x); return x; };
    for (const k of ['wheel', 'crank', 'crank2', 'cell', 'needle', 'lever', 'blue', 'shards', 'cake', 'flowers', 'pail', 'phono', 'broom'] as const) add(k, small[k === 'crank2' ? 'crank' : k]());
    add('flames', small.flames(), this.bulbMat); add('lights', small.lights(), this.bulbMat); add('doorL', small.door(-1)); add('doorR', small.door(1)); add('hour', small.hand(11.6, 0.85)); add('minute', small.hand(17.6, 0.62)); add('second', small.hand(20.4, 0.09, true)); add('boss', small.boss());
    add('g1', small.gear(4.2, 40)); add('g2', small.gear(2.5, 23)); add('g3', small.gear(6.2, 59, 0.5)); add('g4', small.gear(3.1, 29));
  }
  /** Puts something down at a flat place: turned about its own up by `ry`, and then about its own `x`. */
  private put(k: string, s: number, y: number, z: number, ry = 0, rx = 0, spin = 0) { const m = this.parts[k]!, a = s / R, c = Math.cos(a), n = Math.sin(a), p = toRound(s, y, z, f1); m.matrix.makeRotationFromEuler(e0.set(rx, ry, 0, 'YXZ')); if (spin) m.matrix.multiply(m1.makeRotationY(spin)); m.matrix.premultiply(m0.set(c, -n, 0, p.x, n, c, 0, p.y, 0, 0, 1, p.z, 0, 0, 0, 1)); m.matrixWorldNeedsUpdate = true; }
  private see(k: string, yes: boolean) { this.parts[k]!.visible = yes; }
  private lamps() {
    const L = this.world.self, inv = this.world.camera.matrixWorldInverse, cam = this.world.camPos, d = this.day, lit = this.burst.uLive.value.x, best = LAMPS.map((l) => ({ l, p: toRound(l[0], l[1], l[2], V()) as V3 })).map((q) => ({ ...q, d: q.p.distanceTo(f2.copy(cam).sub(this.pos)) })).sort((a, b) => a.d - b.d).slice(0, 8);
    let n = 0; for (const { l, p } of best) { f2.copy(p).add(this.pos).sub(cam).applyMatrix4(inv); L.uLamp.value[n]!.set(f2.x, f2.y, f2.z, l[3]); L.uLampC.value[n]!.set(l[4], l[5], l[6]).multiplyScalar(lit * 0.9); n++; }
    // The fire in the engine, and what it is thinking of doing.
    const hot = d.pressure, beat = 0.75 + 0.25 * Math.sin(d.T * (3 + hot * 9)); toRound(E + 0.9, 1.3, 4.3, f2); f2.add(this.pos).sub(cam).applyMatrix4(inv); L.uLamp.value[n]!.set(f2.x, f2.y, f2.z, 9 + 26 * this.lift); L.uLampC.value[n]!.set(4.2, 1.25, 0.3).multiplyScalar((0.35 + 1.5 * hot * hot) * beat * (1 + 7 * this.lift)); n++;
    L.uLampN.value = n;
  }

  // ---- The day

  private morningOf(): Day {
    const d = new Day(); if (!this.c.has('saved')) return d;
    // She has been round already.
    for (const k of ['fenTold', 'awake', 'water', 'asked', 'swapped', 'fitted', 'open', 'fixed', 'wheelgot']) d.now.set(k, -1);
    d.tell('odile', [{ t: 0, at: 'pump', pose: 'lever' }, { t: 40, at: 'desk', pose: 'read' }, { t: 206, at: 'p9', pose: 'stand' }]); return d;
  }
  private restart(dark: boolean) { this.day = this.morningOf(); this.phase = 'day'; this.pt = 0; this.skip = null; this.slow = 1; this.lift = 0; this.gravity = 9.2; this.last.tick = this.last.beat = -1; this.c.put(this.door.pos.clone().add(V(0, 0, -1.6)), this.door.face.clone(), dark); this.cam.k = 0; }
  fell() { if (this.over || this.phase === 'last') return false; this.restart(true); this.c.say('The day started again', 'You keep what you have learned.'); return true; }
  /** Sits, and lets it go by. */
  private rest() {
    const c = this.c, d = this.day, T = d.T, opts = ([[60, '8:57'], [90, '8:57 and a half'], [120, '8:58'], [150, '8:58 and a half'], [180, '8:59']] as const).filter(([t]) => t > T + 4).map(([t, l]) => ({ label: `Until ${l}`, pick: () => { c.talk.close(); this.pass(t); } }));
    speakLine(c, 'A bench', clockOf(T), 'You could sit here for a while and let the time go by.', [...opts, { label: this.has('bang') ? 'Until nine o’clock' : 'Until something happens', pick: () => { c.talk.close(); this.pass(this.has('bang') || T > 226 ? 236 : 226); } }, ...(this.has('bang') ? [{ label: 'Start the day again now', pick: () => { c.talk.close(); this.begin('rewind'); } }] : []), { label: 'Get up', pick: () => c.talk.close() }]);
  }
  private pass(to: number) { this.skip = { to, rate: Math.max(12, (to - this.day.T) / 1.7) }; this.noise.whirl(1.7); }
  private begin(p: 'bang' | 'unbang' | 'rewind') {
    this.phase = p; this.pt = 0; this.skip = null; if (p !== 'unbang') this.cam.k = 0; this.c.talk.close();
    if (p === 'bang') { this.noise.bang(); this.c.shake(1); } if (p === 'unbang') this.noise.unbang(2.6); if (p === 'rewind') { this.noise.whirl(3.4); this.back = this.day.T; }
  }

  override update(dt: number, c: StrangeCtx) {
    const t0 = performance.now();
    if (this.work) { while (performance.now() - t0 < 5) { const r = this.work.next(); if (r.done) { for (const g of r.value) { const m = new THREE.Mesh(this.keep(g), this.mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.shade; m.frustumCulled = true; this.group.add(m); this.stay.push(m); } this.work = null; this.built = true; break; } } }
    if (!this.built) return;
    const d0 = this.day, talking = c.talk.isOpen; this.pt += dt;
    if (this.phase === 'day' || this.phase === 'last' || this.phase === 'after') {
      const end = this.phase === 'day' && !d0.fixed ? smoothstep(DAY - 9, DAY - 3, d0.T) : 0; this.slow = lerp(1, 0.3, end); this.lift = end; this.gravity = 9.2 - 7.4 * end;
      const go = talking ? 0 : dt * (this.skip ? this.skip.rate : this.slow);
      const said = d0.run(go); if (this.skip && d0.T >= this.skip.to) this.skip = null; if (!this.skip) for (const s of said) this.hear(s.who, s.line, s.learn, c);
      if (this.phase === 'day' && d0.T >= DAY) { if (d0.fixed) { if (!this.has('saved')) c.done('saved'); this.begin('rewind'); } else { c.done('bang'); this.begin('bang'); } }
      if (this.phase === 'last' && d0.T >= OVER) { c.finish(); this.day = new Day('after'); this.phase = 'after'; c.put(this.door.pos.clone().add(V(0, 0, -2.4)), this.door.face.clone(), true); c.announce('Wednesday', 'Ada is on the bench. She has something for you.', 6); }
      if (this.phase === 'after' && d0.T >= DAY) this.day = new Day('after');
    } else if (this.phase === 'bang') { if (this.pt > 6.4 || (this.pt > 1 && this.has('met') && c.input.pressed('KeyE'))) this.begin('unbang'); }
    else if (this.phase === 'unbang') { if (this.pt > 2.6) this.begin('rewind'); }
    else { const k = clamp(this.pt / 3.4, 0, 1), e = k * k * (3 - 2 * k); d0.T = this.back * (1 - e); if (k >= 1) { const first = this.has('saved') && !this.has('told'); if (first) c.done('told'); this.restart(true); if (!this.has('again')) { c.done('again'); c.announce('8:56, Tuesday', 'Again. You remember it. Nobody else seems to.', 6); } else if (first) c.announce('8:56, Tuesday', 'There was no bang. It is Tuesday all the same.', 6); } }
    this.place(); this.show(dt, c); this.sounds();
    const T = this.day.T; this.sub = this.phase === 'after' ? `Wednesday, ${clockOf(T + 84 * 60, false)}` : T >= DAY ? `Tuesday, ${clockOf(T, false)}` : `Tuesday, ${clockOf(T)}`;
    if (c.free && !this.held && c.input.pressed('KeyT')) this.book();
  }
  private stay: THREE.Mesh[] = [];
  private hear(who: Who, line: string, learn: string | undefined, c: StrangeCtx) { const f = c.feet, q = this.at[who]; if (!f || !q || c.talk.isOpen) return; toRound(q.x, q.y, q.z, f1); const far = f1.distanceTo(f); if (far > (this.phase === 'last' ? 16 : learn ? 11 : 9)) return; c.shout(this.nameOf(who), line); if (learn) { if (learn === 'crank' && !this.has('handle')) return; if ((learn === 'calls' && !this.has('party')) || learn === 'hides' || learn === 'lied') return; this.learn(learn === 'calls' ? 'wife' : learn); if (learn === 'cellman') this.learn('noalarm'); } }
  private nameOf(w: Who) { return w === 'ada' && (this.has('ada') || this.over) ? 'Ada' : SOULS[w].name; }
  private book() { const c = this.c, back = (line: string) => speakLine(c, 'Your notebook', this.sub, line, [...PAGES.flatMap(([t], i) => (page(this, i).length ? [{ label: t, pick: () => back(page(this, i).join(' ')) }] : [])), { label: 'Put it away', pick: () => c.talk.close() }]); back(carrying(this)); }

  /** Where everybody is, and everything they have in their hands. */
  private place() {
    const d = this.day; for (const w of WHO) this.at[w] = d.where(w);
    const T = d.T, plain = d.turn === 'plain', at = this.at, C = roomS('canteen'), K = roomS('cabin'), G = roomS('growing'), n = (k: string) => d.has(k), carry = (k: string, w: Who, up: number, out: number) => { const q = at[w]; this.put(k, q.x + q.fs * out, q.y + up, q.z + q.fz * out, Math.atan2(-q.fs, -q.fz)); };
    // The wheel: on the churn, in a pocket, or where it belongs.
    const fit = n('fitted') || !plain, churned = plain && !n('swapped') && !n('wheelgot'); this.see('wheel', fit || churned); if (fit) { const go = d.now.get('open'), k = go === undefined ? 0 : clamp((T - go) / 1.6, 0, 1), b = n('snapped'); this.put('wheel', E - 2.05, b ? 0.06 : 1.35, 6.02, 0.79, b ? 0 : -Math.PI / 2, plain ? -k * 7 : 0); } else this.put('wheel', C + 3.4, 1.42, 8.3, 0, 0, T < 190 ? T * 5 : 0);
    const onChurn = !plain || n('swapped'); this.see('crank2', onChurn); this.put('crank2', C + 3.4, 1.4, 8.3, 0, 0, T * 5); this.see('crank', plain && !n('lent') && !n('swapped')); this.put('crank', roomS('barber') + 0.42, 0.3, 6.35, 0, 0, 0);
    this.see('cell', d.cell || !plain); this.put('cell', E + 5.8, 1.2, 0.53); const p = d.pressure, a = -2.2 + 4.4 * clamp(p + (plain && T > RED && !d.fixed ? 0.008 * Math.sin(T * 31) : 0), 0, 1.02); this.put('needle', E - 0.9, 1.95, 4.65); this.parts.needle!.matrix.multiply(m1.makeRotationZ(a));
    this.put('lever', E - 4.2, 1.15, 9, 0, d.pumping || !plain ? 0.28 * Math.sin(T * 3.4) : 0.1);
    // The blue pot has about a second to live.
    const fall = clamp((T - DROP) / 0.55, 0, 1), broke = plain && T >= DROP + 0.55; this.see('blue', !broke); this.see('shards', broke); this.put('blue', G - 2.5, 0.86 * (1 - fall * fall), 6.95 - 0.35 * fall, 0, -fall * 1.3); this.put('shards', G - 2.5, 0.01, 6.55);
    const tb = at.tobias, home = T >= 138 && tb.speed === 0 || !plain; if (!plain ? d.turn === 'final' : home) this.put('cake', K, 0.78, 7); else if (T >= 138 && plain) carry('cake', 'tobias', 1.02, 0.42); else this.put('cake', C - 1.6, 0.93, 7.95); this.see('cake', d.turn !== 'after'); this.see('flames', d.turn !== 'after' && (d.turn === 'final' || T > 186)); this.parts.flames!.matrix.copy(this.parts.cake!.matrix);
    const fl = at.linnet.speed === 0; this.see('flowers', plain ? T > 164 : d.turn === 'final'); if (fl) this.put('flowers', K - 0.7, 0.78, 6.6); else carry('flowers', 'linnet', 0.95, 0.36); this.see('pail', plain ? T > 190 : d.turn === 'final'); if (at.bram.speed === 0) this.put('pail', K + 0.8, 0.78, 7.2); else carry('pail', 'bram', 0.95, 0.4);
    if (plain && T < 146) this.put('phono', roomS('radio') + 2.8, 0.86, 8.85, 0.4); else if (at.juno.speed > 0) carry('phono', 'juno', 0.95, 0.42); else this.put('phono', K - 6.4, 0.86, 8, Math.PI / 2);
    const db = at.dobbs; this.put('broom', db.x + 0.42, 0.02, db.z + 0.12 * Math.sin(T * 5), 0, 0.2 * Math.sin(T * 5));
    this.see('lights', true); this.bulbs.uLive.value.x = d.lights ? 1 : 0;
    // Hands. Seen from in here they go the way hands go.
    const day = d.turn === 'after' ? T + 84 * 60 : T, m = 56 + day / 60, s = day % 60, step = this.skip || this.phase === 'rewind' ? s : Math.floor(s) + smoothstep(0, 0.16, s % 1);
    for (const [k, turn, z] of [['hour', (8 + m / 60) / 12, GLASS + 1.0], ['minute', m / 60, GLASS + 1.35], ['second', step / 60, GLASS + 1.7]] as const) { const x = this.parts[k]!; x.matrix.makeRotationZ(-turn * TAU).setPosition(0, 0, z); }
    for (const [k, x, y, z, v] of [['g1', 0, 0, -1.5, 0.1], ['g2', 6.45, 1.2, -1.5, -0.1 * 40 / 23], ['g3', 0, 0, 7.6, -0.05], ['g4', -5.2, -7.5, 7.6, 0.05 * 59 / 29]] as const) this.parts[k]!.matrix.makeRotationZ(day * v).setPosition(x, y, z); for (const k of ['hour', 'minute', 'second', 'g1', 'g2', 'g3', 'g4', 'boss']) this.parts[k]!.matrixWorldNeedsUpdate = true;
    this.put('doorL', E - 0.02 - this.open * 1.36, 0, 0); this.put('doorR', E + 0.02 + this.open * 1.36, 0, 0);
  }
  private show(dt: number, c: StrangeCtx) {
    const d = this.day, T = d.T, w = this.walk, f = c.feet ? toFlat(c.feet, V()) as V3 : null, flow = this.phase === 'rewind' ? -Math.min(this.back / 3.4, 60) : this.phase === 'bang' || this.phase === 'unbang' ? 0 : c.talk.isOpen ? 0 : this.skip ? this.skip.rate : this.slow;
    // Door.
    const by = [...WHO.map((k) => this.at[k]), ...(f && (d.now.has('code') || f.z > 0.2 || !this.boxed(f)) && (d.now.has('code') || f.z > 0.2) ? [f] : [])].some((q) => Math.abs(way(E, q.x)) < 2 && Math.abs(q.z) < 2.3 && q.y < 2); this.open += ((by ? 1 : 0) - this.open) * damp(7, Math.min(dt * Math.max(1, Math.abs(flow)), 0.5));
    // Sun: round once every four minutes, and dawn is wherever you happen to be.
    const day = T / DAY, a = 1.22 + TAU * day, S = this.sun.dir.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, -0.62).normalize(), hush = this.lift; this.sun.color.setRGB(8.2 + 3 * hush, 6.0 - 0.4 * hush, 3.6 - 1.3 * hush); this.sky.u.uSun!.value.copy(S); this.sky.u.uPl!.value.set(Math.cos(a + 2.5) * 0.8, Math.sin(a + 2.5) * 0.8, -0.75); this.sky.follow(this, c.cam, c.time);
    this.glow.setRGB(0.235 - 0.05 * hush, 0.23 - 0.09 * hush, 0.255 - 0.12 * hush);
    // The bang, as a function of how long ago it was. Which way that number is going is nobody's business in here.
    const age = this.phase === 'bang' ? this.pt * (this.pt < 0.25 ? 0.4 : 1) : this.phase === 'unbang' ? 6.4 * Math.max(0, 1 - this.pt / 2.6) ** 1.6 : 0, B = this.burst, go = age > 0 ? 95 * (1 - Math.exp(-age * 0.42)) + 6 * age : 0;
    B.uFrom.value.set(CORE.x, CORE.y, CORE.z, go); B.uHow.value.set(0.3, 0.055, age > 0 ? Math.exp(-age * 0.55) : 0, age > 0 ? 0 : 0.012 * hush ** 3); B.uLive.value.set(age > 0 ? Math.exp(-age * 1.5) : 1 - 0.55 * hush * (0.7 + 0.3 * Math.sin(T * 9)), 0.55 * hush * hush, T % 1000, 1);
    this.bulbs.uLive.value.z = T % 1000; if (age > 0) this.bulbs.uLive.value.x = 0; const inside = age <= 0; for (const m of this.stay) m.castShadow = inside; for (const k in this.parts) { const m = this.parts[k]!; m.castShadow = inside && m.material === this.mat; if (!inside && (k === 'lights' || k === 'flames')) m.visible = false; }
    this.fire.set(age, 1 - Math.exp(-age * 0.8)); const z = Math.exp(-age * 2.6); if (age > 0) this.flash.set(60 + 40 * age, 14 * z, 9 * z, 5 * z); else this.flash.set(2 + 16 * hush, 1.6 * hush ** 3, 0.5 * hush ** 3, 0.12 * hush ** 3);
    this.morning.set(T * 1.0, S, age > 0 ? 0 : 1 + 2.2 * hush, age > 0 ? 0 : 0.028 + 0.02 * hush);
    // People.
    const A = w.act!; A.fill(0); WHO.forEach((k, i) => {
      const q = this.at[k], o = i * 3, s = i * ACT, still = q.speed === 0, H = (rx: number, ry: number, rz: number, lx = -rx, ly = ry, lz = rz, k2 = 1) => { A[s] = rx; A[s + 1] = ry; A[s + 2] = rz; A[s + 3] = 1; A[s + 4] = lx; A[s + 5] = ly; A[s + 6] = lz; A[s + 7] = k2; }, t = T + i * 1.7, sits = still && (q.pose === 'sit' || q.pose === 'sleep'); let fs = q.fs, fz = q.fz;
      this.sat[i] = this.sat[i]! + ((sits ? 1 : 0) - this.sat[i]!) * damp(this.phase === 'rewind' || this.skip ? 60 : 5, dt); const sat = this.sat[i]!; w.idle![i] = q.pose === 'hands' || q.pose === 'call' ? 4 : q.pose === 'read' && still ? 3 : q.pose === 'stand' ? (i % 2 ? 2 : 1) : 0; let gaze = 0, keen = 0;
      if (!still && q.pose === 'carry') H(0.2, 1.08, -0.4); else if (k === 'dobbs') H(0.12, 1.12, -0.38, -0.05, 0.86, -0.4);
      else if (still) switch (q.pose) {
        case 'work': H(0.16 + 0.07 * Math.sin(t * 2.3), 1.06 + 0.05 * Math.sin(t * 3.1), -0.44, -0.15 + 0.05 * Math.cos(t * 1.9), 1.05, -0.42); A[s + 9] = 0.14; break;
        case 'churn': H(0.08 + 0.24 * Math.cos(t * 5), 1.42, -0.62 + 0.24 * Math.sin(t * 5), -0.2, 1.1, -0.5); A[s + 9] = 0.1 + 0.05 * Math.sin(t * 5); break;
        case 'snip': H(0.12 + 0.03 * Math.sin(t * 11), 1.36 + 0.03 * Math.sin(t * 2), -0.5, -0.12, 1.4 + 0.04 * Math.sin(t * 1.3), -0.46); A[s + 9] = 0.1; break;
        case 'reach': H(0.2 + 0.05 * Math.sin(t * 2.6), 1.86 + 0.04 * Math.sin(t * 3.3), -0.32, -0.16, 1.82, -0.34); break;
        case 'call': if (T > 87 && T < 100) H(0.1, 1.56, -0.24, -0.1, 1.56, -0.24); break;
        case 'sweep': H(0.12 + 0.12 * Math.sin(t * 2.4), 1.15, -0.36, -0.06 + 0.12 * Math.sin(t * 2.4), 0.9, -0.42); A[s + 9] = 0.12; break;
        case 'wave': H(0.42 + 0.14 * Math.sin(t * 7), 1.82, -0.18, -0.22, 0.85, 0, 0); break;
        case 'lever': H(0.12, 1.12 + 0.22 * Math.sin(T * 3.4), -0.5, -0.1, 1.12 + 0.22 * Math.sin(T * 3.4), -0.5); A[s + 9] = 0.16 - 0.1 * Math.sin(T * 3.4); break;
        case 'clap': if (T < LAST + 15 && T > LAST + 11) H(0.05 + 0.1 * Math.abs(Math.sin(t * 9)), 1.35, -0.36); break;
        case 'sleep': H(0.24, 0.92, -0.42, -0.2, 0.92, -0.4); A[s + 9] = 0.62 + 0.03 * Math.sin(T * 1.2); break;
        case 'sit': H(0.13, 0.66, -0.36, -0.13, 0.66, -0.36); if (k === 'juno') H(0.2 + 0.03 * Math.sin(t * 6), 0.92, -0.5, -0.18, 1.32, -0.06); break;
        default: }
      if (d.turn === 'final' && T > DAY && T < DAY + 6) keen = 1;
      // They look round at whoever comes up to them.
      if (f && still && !sits && q.pose !== 'reach') { const ds = way(q.x, f.x), dz = f.z - q.z, l = Math.hypot(ds, dz); if (l < 3.4 && l > 0.2 && Math.abs(f.y - q.y) < 1.5) { const g = Math.atan2(fs * dz - fz * ds, fs * ds + fz * dz); if (q.pose === 'stand' || q.pose === 'hands' || q.pose === 'sweep' || (c.talk.isOpen && l < 2.8)) this.bob[i] = this.bob[i]! + (g - this.bob[i]!) * damp(4, dt); else gaze = clamp(-g, -1.1, 1.1), keen = 0.9; } } else if (!still) this.bob[i] = 0; if (!f || !still) this.bob[i] = this.bob[i]! * (1 - damp(2, dt));
      const b = this.bob[i]!, cb = Math.cos(b), sb = Math.sin(b), nx = fs * cb - fz * sb, nz = fs * sb + fz * cb; fs = nx; fz = nz;
      A[s + 8] = sat > 0.01 ? 2 + sat : 0; const back = q.pose === 'sleep' ? 0 : k === 'juno' && d.turn !== 'final' ? 0 : k === 'holt' && T < 100 && d.turn === 'plain' || (k === 'pym' && d.turn === 'after') ? 0.26 : 0.64, off = sat * back, lifted = hush * hush * 0.22 * (0.5 + 0.5 * Math.sin(i * 2.4)); toRound(q.x - q.fs * off, q.y + lifted, q.z - q.fz * off, f1); w.pos.set([f1.x, f1.y, f1.z], o); this.dirAt(q.x, fs, fz, f1); w.dir.set([f1.x, f1.y, f1.z], o); const th = q.x / R; w.up.set([-Math.sin(th), Math.cos(th), 0], o); w.speed[i] = q.speed; w.scale![i] = age > 0.02 ? 0 : 1; w.gaze![i * 2] = gaze; w.gaze![i * 2 + 1] = keen;
    });
    this.crowd.update(dt * flow, T, w, f2.copy(c.cam).sub(this.pos));
  }
  private boxed(f: V3) { return Math.abs(way(E, f.x)) < HALF && f.z > 0; }
  private sounds() {
    const d = this.day, T = d.T, N = this.noise, f = this.c.feet, flat = f ? toFlat(f, V()) : { x: 0, y: 0, z: 0 }, near = (s: number, z: number) => 1 / (1 + (Math.hypot(way(s, flat.x), flat.z - z) / 6) ** 2), hush = this.lift, quiet = this.phase === 'day' || this.phase === 'last' || this.phase === 'after';
    const sec = Math.floor(T); if (sec !== this.last.tick) { this.last.tick = sec; const l = d.turn === 'final' ? smoothstep(225, 239, T) * (T < DAY ? 1 : 0.1) : Math.max(hush, d.fixed ? smoothstep(228, 238, T) : 0); if (this.phase !== 'bang' && this.phase !== 'unbang' && !(d.turn === 'final' && T > DAY && T < DAY + 8)) N.tick(sec, 0.08 + 0.92 * l + 0.2 * near(roomS('steps') + 9, -7)); if (d.turn === 'final' && T > DAY - 0.1 && this.last.strike < 9 && sec >= DAY) { this.last.strike++; N.strike(0.8); } if (quiet && d.turn === 'plain' && d.ringing) N.bell(0.4 + 0.6 * near(E + 5.8, 0.5)); }
    if (quiet && d.ringing) { const r = Math.floor(T * 11); if (r !== this.last.ring && r % 11 < 7) { this.last.ring = r; N.bell((0.12 + 0.88 * near(E + 5.8, 0.5)) * (1 - 0.7 * hush)); } }
    const music = d.turn === 'final' ? (T < LAST + 24 || T > DAY + 26 ? 1 : 0) : d.turn === 'after' ? 0.7 : T > 162 && this.at.juno.speed === 0 ? 1 : 0, b = Math.floor(T / BEAT); if (music && b !== this.last.beat && this.phase !== 'bang' && this.phase !== 'unbang') { this.last.beat = b; if (!this.skip) N.music(b, music * (0.06 + 0.94 * near(roomS('cabin') - 6, 8)), 0.55 + 0.45 * this.slow); }
    if (d.turn === 'plain' && this.phase === 'day' && T >= DROP + 0.5 && T < DROP + 1 && this.last.strike !== -1) { this.last.strike = -1; N.smash(near(roomS('growing') - 2.5, 6.5)); } if (T < 5 && d.turn === 'plain') this.last.strike = 0;
    N.update(d.pressure, near(E, 5), this.phase === 'bang' || this.phase === 'unbang' ? 0 : 1 - 0.93 * hush);
  }
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    if (!(this.phase === 'bang' || this.phase === 'unbang' || this.phase === 'rewind')) return null;
    // Out over the middle, looking up at where it started, and backwards from there as fast as is decent.
    if (this.cam.k === 0) { this.cam.from.copy(pos); this.cam.q.copy(quat); } this.cam.k = Math.min(1, this.cam.k + dt / (this.phase === 'rewind' ? 1.1 : 0.5)); const k = this.cam.k * this.cam.k * (3 - 2 * this.cam.k);
    const age = this.phase === 'bang' ? this.pt : this.phase === 'unbang' ? 6.4 * Math.max(0, 1 - this.pt / 2.6) ** 1.6 : 0, off = 1 - Math.exp(-age * 0.5), eye = f0.set(3.5 + 14 * off, -14.5 - 22 * off, -4.6 - 58 * off), to = f1.set(0, 11 - 9 * off, 4.5 - 3 * off);
    m0.lookAt(eye, to, f2.set(0.25, 1, 0)); q0.setFromRotationMatrix(m0); pos.copy(this.cam.from).lerp(f2.copy(eye).add(this.pos), k); quat.copy(this.cam.q).slerp(q0, k); return lerp(64, 78, k);
  }

  // ---- What there is to do

  acts(feet: V3): Act[] {
    const out: Act[] = [], d = this.day, c = this.c, T = d.T, n = (k: string) => d.has(k), F = toFlat(feet, V()), plain = d.turn === 'plain' && !this.has('saved'), A = (key: string, r: RoomId, u: number, y: number, z: number, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null } = {}) => { const s = roomS(r) + u; if (Math.abs(way(s, F.x)) < 5 && Math.abs(z - F.z) < 5) out.push({ key, pos: toRound(s, y, z, V()) as V3, reach, label, do: fn, ...o }); };
    if (this.held) return out;
    if (!c.talk.isOpen) for (const w of WHO) { const q = this.at[w]; if (Math.abs(way(q.x, F.x)) > 4 || Math.abs(q.y - F.y) > 1.5) continue; const asleep = w === 'odile' && q.pose === 'sleep'; out.push({ key: `who-${w}`, pos: toRound(q.x, q.y, q.z, V()) as V3, reach: 2.3, label: asleep ? 'Wake Odile' : `Talk to ${this.nameOf(w) === SOULS.ada.name ? 'the woman at the clock' : this.nameOf(w)}`, do: () => { if (asleep) { this.learn('asleep'); c.say('Odile does not wake', 'She has been up all night. It would take the alarm.'); c.shout('Odile', 'Four more minutes.'); return; } speak(w, this, (v) => c.talk.open({ ...v, css: '#ffcf8a' })); } }); }
    if (d.turn === 'plain') for (const q of SEATS) if (Math.abs(way(q.s, F.x)) < 4 && Math.abs(q.z - F.z) < 4 && F.y < 2) out.push({ key: `seat${q.s}`, pos: toRound(q.s, 0, q.z, V()) as V3, reach: 1.7, label: 'Sit down and let time pass', do: () => this.rest() });
    // At the engine room door.
    if (F.z < 0.4 && !d.now.has('code')) A('door', 'engine', 1.7, 0, -0.5, 2.6, 'Enter the door code', () => { d.mark('code'); c.audio.confirm(); c.audio.gear(); c.say('4419', 'The engine room is open.'); }, { off: this.has('code') ? null : this.has('saved') || this.over ? null : 'You do not know it. Fen uses this door at 8:57' });
    if (d.turn === 'plain' && F.z > 0) {
      const fit = n('fitted'); if (plain) {
        A('valve', 'engine', -2.3, 0, 5.8, 1.9, n('snapped') ? 'Look at the valve' : n('open') ? 'Look at the valve' : fit ? 'Turn the valve' : this.holds('wheel') ? 'Fit the red wheel' : 'Look at the valve', () => {
          if (n('snapped')) return c.say('The wheel has broken off', 'It turns the other way. Start the day again and try left.'); if (n('open')) return c.say('The valve is open', d.fixed ? 'The needle is falling.' : !n('water') ? 'The needle still climbs. The engine has no cooling water.' : 'The needle still climbs. Somebody has to work the pump.');
          if (fit) return this.turnIt(); if (this.holds('wheel')) { this.learn('wheel'); d.mark('fitted'); c.audio.close(0.5); c.say('The wheel fits', 'Now turn the valve.'); return; } this.learn('wheel'); c.say('Relief valve', 'There is a square peg where the wheel should be. It cannot be turned by hand.'); });
        A('dial', 'engine', -0.9, 0, 4.3, 1.5, 'Look at the dial', () => c.say('Engine pressure', d.fixed ? 'The needle is falling. The engine is safe.' : T < RED ? 'The needle is climbing. It will be in the red at 8:58:30.' : 'The needle is in the red and still climbing.', T >= RED && !d.fixed));
        A('pipe', 'engine', -3, 0, 9.9, 1.9, 'Look at the water pipe', () => { this.learn('dry'); c.say('Cooling water', n('water') ? 'The pipe is cold. Water is running through it.' : 'The pipe is hot and dry. A label says FROM THE GROWING ROOM.'); });
        A('alarm', 'engine', 5.6, 0, 1.0, 1.9, this.holds('cell') ? 'Put the power cell back' : 'Look at the alarm', () => { if (this.holds('cell')) { d.mark('cellback'); c.audio.close(0.5); c.audio.confirm(); c.say('The alarm works again', 'It rings when the needle is in the red.'); return; } if (d.cell) c.say('Alarm', T < TAKE ? 'It has its power cell. It should ring when the needle is in the red. It did not ring at nine.' : 'It has its power cell. It rings when the needle is in the red.'); else { this.learn('noalarm'); c.say('Alarm', 'The power cell is missing. It cannot ring.', true); } });
      }
      const li = this.at.linnet, gone = roomAt(li.x).room !== 'growing' || li.z < 0; if (plain && !n('water')) A('tap', 'growing', 5.7, 0, 9.6, 1.9, 'Turn the engine’s water back on', () => { d.mark('water'); this.learn('dry'); c.audio.grind(0.5, 0.8); c.say('The engine has its cooling water back', ''); }, { hold: 0.7, off: n('asked') ? 'Linnet is doing it' : gone ? null : 'Linnet will not let you while she is here' });
      if (plain && !n('swapped') && !n('wheelgot')) A('churn', 'canteen', 3.4, 0, 7.5, 1.9, T > 186 ? 'Take the red wheel' : 'Look at the churn', () => { this.learn('wheelman'); if (T > 186) { d.mark('wheelgot'); this.give('wheel', true); } else c.say('Ice cream churn', 'It is being turned with a red wheel. The wheel says RELIEF VALVE.'); });
      const jn = this.at.juno, out2 = roomAt(jn.x).room !== 'radio' || jn.z < 0 || (T > 147 && jn.speed > 0); if (T > 36 || this.has('hid')) A('drawer', 'radio', 2.8, 0, 8.1, 1.8, 'Open the drawer', () => { this.learn('hid'); this.learn('left'); c.read('From the yard', 'To all stations with a Type Nine engine.\n\nThe wheel on the relief valve has a left-hand thread. Turn it LEFT to open. Turned right, it will break off.\n\nWe are sorry for the trouble. We have written to everybody.'); }, { off: out2 ? null : 'Juno is watching. She leaves at 8:58:30' });
      if (d.lights && T > 116 && plain) A('bulbs', 'cabin', 6.2, 0, 7.4, 2.4, 'Look at what runs the lights', () => { this.learn('cellman'); this.learn('noalarm'); c.say('Party lights', 'They run off a power cell. ENGINE ROOM ALARM is stamped on it.'); });
    }
    A('wallclock', 'cabin', -1.85, 0, 0.9, 1.4, 'Look at the picture and the clocks', () => c.say('Two people, the same age', 'A baker, and a young woman in a blue coat with her ear to a clock. “A. and T. Wick, their first year aboard.”'));
    A('board', 'dock', 4.2, 0, 9.6, 1.9, 'Read the board', () => c.say('Ferry', this.over ? 'Wednesday, 10:00. Arrived. Departed.' : 'Wednesday, 10:00. On time.'));
    return out;
  }
  private turnIt() {
    const c = this.c, d = this.day; speakLine(c, 'Relief valve', 'Engine room', this.has('left') ? 'The yard’s notice says it opens to the left.' : 'It is stiff, and it could go either way. If you are wrong it may break.', [
      { label: 'Turn it left', pick: () => { c.talk.close(); d.mark('open'); c.audio.grind(0.8, 1); c.say('The valve is open', !d.has('water') ? 'The needle still climbs. The engine has no cooling water.' : !d.awake ? 'The needle still climbs. Somebody has to work the pump.' : 'Steam goes up through the roof. The needle stops.'); } },
      { label: 'Turn it right', pick: () => { c.talk.close(); d.mark('snapped'); c.audio.rap('metal', 1, 0.7); c.shake(0.3); c.say('The wheel broke off', 'It turns the other way. You will have to start the day again.', true); } }, { label: 'Leave it', pick: () => c.talk.close() }]);
  }
  sights(feet: V3): Sight[] {
    const out: Sight[] = []; if (this.held) return out; const F = toFlat(feet, V()), [, to] = aim(this), who = to && WHO.includes(to as Who) ? (to as Who) : null;
    for (const w of WHO) { const q = this.at[w], p = toRound(q.x, q.y + (q.pose === 'sit' || q.pose === 'sleep' ? 1.75 : 2.05), q.z, V()) as V3, l = p.distanceTo(feet), job = w === who; if (job || (l < 7.5 && Math.abs(q.y - F.y) < 3)) out.push({ key: `n-${w}`, pos: p, label: this.nameOf(w), job, edge: job }); }
    const here = roomAt(F.x).room; for (const r of ROOMS) { const s = roomS(r); if (r === here && F.z > -2) continue; const p = toRound(s, r === 'engine' ? 5.4 : 4.3, r === 'steps' ? -3 : 0, V()) as V3, l = p.distanceTo(feet); if (l < 24) out.push({ key: `r-${r}`, pos: p, label: CALLED[r] }); }
    if (to && !who) { const q = whereIs(to as SpotId); out.push({ key: 'job', pos: toRound(q.x, q.y + 1.7, q.z, V()) as V3, label: CALLED[SPOTS[to as SpotId].room], job: true, edge: true }); }
    return out;
  }
  prompts(): [string, string][] { return this.phase === 'bang' && this.has('met') ? [['E', 'Go on']] : this.held ? [] : [['T', 'Notebook']]; }
  goal() { if (this.phase === 'bang' || this.phase === 'unbang' || this.phase === 'rewind') return null; return { title: this.over ? 'Wednesday' : 'The same Tuesday', step: aim(this)[0] }; }
  /** Shots in here go back to where they came from. It has had a lot of practice. */
  private marks = new Map<Who, Target>();
  private target(w: Who): Target { let t = this.marks.get(w); if (!t) { const me = this; t = { key: SOULS[w], mid: V(), r: 0.9, dead: false, soul: true, blow() { const now = performance.now(); if (now - (me.bark.get(w) ?? -1e9) < 2500) return; me.bark.set(w, now); me.c.shout(me.nameOf(w), w === 'dobbs' ? 'I HAVE BEEN SHOT. I HAVE NOT BEEN SHOT.' : w === 'ada' ? 'It will not take, dear. Nothing does, in here.' : OUCH[(w.length * 7 + Math.floor(me.day.T)) % OUCH.length]!); if (!me.shot) { me.shot = true; me.c.say('Shots do nothing here', 'The day puts them back where they came from.'); } } }; this.marks.set(w, t); } const q = this.at[w]; toRound(q.x, q.y + 0.95, q.z, t.mid); return t; }
  private shot = false;
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best: { d: number; head: boolean; t: Target } | null = null; if (this.held) return null; for (const w of WHO) { const t = this.target(w), k = clamp(f0.copy(t.mid).sub(from).dot(dir), 0, max), p = f1.copy(from).addScaledVector(dir, k).sub(t.mid), up = this.up(t.mid, f2), h = clamp(p.dot(up), -0.8, 0.75); p.addScaledVector(up, -h); if (p.length() < 0.36 && (!best || k < best.d)) best = { d: Math.max(0, k - 0.3), head: false, t }; } return best; },
    near: (at, r, out) => { if (!this.held) for (const w of WHO) { const t = this.target(w); if (t.mid.distanceTo(at) < r + 0.6) out.push(t); } },
  };
  override dispose() { this.noise.dispose(); this.crowd.dispose(); super.dispose(); }
}
const e0 = new THREE.Euler(), TAKE = 78;
const speakLine = (c: StrangeCtx, name: string, title: string, line: string, options: { label: string; pick(): void }[]) => c.talk.open({ name, title, line, css: '#ffcf8a', options });
