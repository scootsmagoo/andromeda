import * as THREE from 'three';
import { TAU, clamp, smoothstep, type Rgb } from '../../../core/math';
import { glowMat } from '../../../render/strange/office-kit';
import { PROPS } from '../../../render/strange/office-props';
import type { Act, Sight } from '../../field';
import { CREAM, DARKWOOD, GOLD, HALL, HALT, ISLES, ISLE_IDS, LINE, RAIL, RING, TUBES, WOOD, mouth, towers, type IsleId } from './plan';
import type { Where } from './quest';
import type { Office, Part } from './realm';
import { hush, pipe, puff, thud, whistle, ping, type Hum } from './sound';
import { Stage } from './stage';
import { MOSS } from './words';

type V3 = THREE.Vector3; type P3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** Metres from the engine to the open platform at the very back, where people stand; how long each coach is; metres a second. */
const TAIL = 46.5, COACH = 13.2, FAST = 25, COACHES = 3;

/** How people get about: brass tubes, a lost train, and the shelves that both of them go between. */
export class Transit implements Part {
  private cars: THREE.Mesh[] = []; private at = 0; private speed = 0; private aim: number | null = null; private wait = 0; private aboard = false; private hum: Hum | null = null; private chuff = 0; private steam: { mesh: THREE.Points; at: Float32Array; age: Float32Array; next: number } | null = null; private mini: THREE.Mesh | null = null; private stopsAt = new Map<string, number>(); private last: IsleId | 'hall' = 'hall'; private tick = 0;
  /** One lantern, in whichever coach they are. */ private lantern = { x: 0, y: -999, z: 0, r: 7, rgb: [15, 10, 4.6] as Rgb, dark: true, first: 30 };
  constructor(private o: Office) {}
  *build(): Generator<void> {
    const o = this.o; o.lamps.push(this.lantern); for (const h of HALT) this.stopsAt.set(h.id, LINE.near(h.at) + TAIL); this.at = this.stopsAt.get('hall')! - 260;
    // Shelves, without end. Four walls each, and the shader fills them.
    let s = o.stage(); for (const t of towers()) { const a = t.x - t.w / 2, b = t.x + t.w / 2, c = t.z - t.d / 2, d = t.z + t.d / 2; s.dye('shelf', CREAM); s.quad([a, t.low, d], [b, t.low, d], [b, t.top, d], [a, t.top, d], 900); s.quad([b, t.low, d], [b, t.low, c], [b, t.top, c], [b, t.top, d], 900); s.quad([a, t.low, c], [a, t.low, d], [a, t.top, d], [a, t.top, c], 900); s.quad([b, t.low, c], [a, t.low, c], [a, t.top, c], [b, t.top, c], 900); s.dye('wood', DARKWOOD, 0.8).quad([a, t.top, d], [b, t.top, d], [b, t.top, c], [a, t.top, c], 900); } o.mesh(s, { shade: false }); yield;
    s = o.stage(); for (const id of ISLE_IDS) this.isle(s, id); this.ring(s); o.mesh(s); yield;
    // Rails, sleepers, and legs that go down as far as they have to.
    s = o.stage(); const p = V(), d = V(), x = V(), N = Math.floor(LINE.len / 1.5), rail = (k: number): P3[] => Array.from({ length: Math.floor(LINE.len / 5) + 1 }, (_, i) => { const q = (i / Math.floor(LINE.len / 5)) * LINE.len; LINE.pos(q, p); LINE.dir(q, d); x.crossVectors(UP, d).normalize(); return [p.x + x.x * k, p.y - 0.06, p.z + x.z * k]; });
    s.dye('wood', [0.11, 0.06, 0.035]); for (let i = 0; i < N; i++) { LINE.pos(i * 1.5, p); LINE.dir(i * 1.5, d); x.crossVectors(UP, d).normalize(); s.bar([p.x - x.x * 1.25, p.y - 0.2, p.z - x.z * 1.25], [p.x + x.x * 1.25, p.y - 0.2, p.z + x.z * 1.25], 0.24, 0.14); if (i % 400 === 399) yield; }
    s.dye('brass', [0.34, 0.3, 0.26]); for (const k of [-0.75, 0.75]) { const r = rail(k); for (let i = 0; i + 1 < r.length; i++) s.bar(r[i]!, r[i + 1]!, 0.08, 0.13); } s.dye('wood', [0.09, 0.05, 0.03]); for (const k of [-0.9, 0.9]) { const r = rail(k); for (let i = 0; i + 1 < r.length; i++) s.bar([r[i]![0], r[i]![1] - 0.5, r[i]![2]], [r[i + 1]![0], r[i + 1]![1] - 0.5, r[i + 1]![2]], 0.2, 0.5); }
    for (let q = 6; q < LINE.len; q += 21) { LINE.pos(q, p); LINE.dir(q, d); x.crossVectors(UP, d).normalize(); if (p.z > -70) continue; for (const k of [-1, 1]) s.bar([p.x + x.x * k, p.y - 0.7, p.z + x.z * k], [p.x + x.x * k * 4.5, p.y - 60, p.z + x.z * k * 4.5], 0.34, 0.34); for (let h = 8; h < 58; h += 12) { const w = 1 + (h / 60) * 3.5; s.bar([p.x - x.x * w, p.y - h, p.z - x.z * w], [p.x + x.x * w, p.y - h, p.z + x.z * w], 0.2, 0.2); } if (Math.floor(q / 21) % 2) { s.dye('brass', GOLD, 0.6).rod([p.x + x.x * 1.6, p.y - 0.4, p.z + x.z * 1.6], [p.x + x.x * 1.6, p.y + 2.8, p.z + x.z * 1.6], 0.05, 0.04, 6); s.dye('lamp', [1.3, 0.9, 0.45]).ball(p.x + x.x * 1.6, p.y + 2.95, p.z + x.z * 1.6, 0.17, 8); s.glow(p.x + x.x * 1.6, p.y + 2.95, p.z + x.z * 1.6, 9, [7, 4.8, 2.4]); s.dye('wood', [0.09, 0.05, 0.03]); } } o.mesh(s, { shade: false }); yield;
    yield* this.tubes(); yield* this.train(); this.halls();
    o.folk.add({ who: 'moss', at: V(4.6, 0, -58.6), turn: 0.4, cast: 6, cloth: [0.05, 0.12, 0.08], trim: [0.55, 0.4, 0.14], talk: () => o.play('moss', MOSS, (w) => { if (w === 'c5') this.clue('c5'); if (w === 'ride') this.board('hall'); }) });
  }
  clue(k: 'c1' | 'c2' | 'c3' | 'c4' | 'c5') { if (this.o.has(k)) return; this.o.c.done(k); this.o.c.say('Something about the clerk’s name', 'It is on the note by the long drawer, up the ladder in the hall.'); }

  /** The top of one shelf, with a department on it. */
  private isle(s: Stage, id: IsleId) {
    const q = ISLES[id], { x, y, z } = q.at, n = q.round ? 12 : 4, P: [number, number][] = q.round ? Array.from({ length: 12 }, (_, i): [number, number] => [x + Math.cos((i / 12) * TAU + 0.26) * q.hx * 1.035, z + Math.sin((i / 12) * TAU + 0.26) * q.hx * 1.035]) : [[x + q.hx, z + q.hz], [x - q.hx, z + q.hz], [x - q.hx, z - q.hz], [x + q.hx, z - q.hz]];
    for (let i = 0; i < n; i++) { const a = P[i]!, b = P[(i + 1) % n]!; s.dye('shelf', CREAM).quad([b[0], -420, b[1]], [a[0], -420, a[1]], [a[0], y - 1.2, a[1]], [b[0], y - 1.2, b[1]], 900); const k = 1.02, f = (u: readonly [number, number]): readonly [number, number] => [x + (u[0] - x) * k, z + (u[1] - z) * k], A = f(a), B = f(b); s.dye('wood', DARKWOOD, 1.4).quad([B[0], y - 1.3, B[1]], [A[0], y - 1.3, A[1]], [A[0], y, A[1]], [B[0], y, B[1]], 3); s.dye('brass', GOLD).bar([B[0], y - 0.1, B[1]], [A[0], y - 0.1, A[1]], 0.14, 0.14); }
    if (q.round) s.ground.drum(x, y - 5, z, q.hx * 1.0, 5); else s.ground.box(x, y - 5, z, q.hx * 2, id === 'gloves' ? 4.9 : 5, q.hz * 2);
    // Where the tube comes down, and where the train stops.
    const t = q.tube; if (id !== 'lake') { s.dye('brass', GOLD).at(t.x, y, t.z, () => { s.lathe([[1.25, 0], [1.3, 0.1], [1.05, 0.16], [0.95, 0.2]], 24); s.lathe([[0.001, 0.05], [1.1, 0.05]], 24); }); } else s.dye('brass', GOLD).at(t.x, y, t.z, () => s.lathe([[1.25, 0.1], [1.3, 0.3], [0.95, 0.4]], 24)); s.glow(t.x, y + 4, t.z, 13, [12, 8, 4.2]);
    const st = q.stop, side = Math.abs(st.x - x) / q.hx > Math.abs(st.z - z) / q.hz; s.dye('wood', [0.16, 0.085, 0.045]); const dx = side ? Math.sign(st.x - x) : 0, dz = side ? 0 : Math.sign(st.z - z); s.solid(st.x - dx * 1.9, y - 0.25, st.z - dz * 1.9, side ? 4.2 : 16, 0.3, side ? 16 : 4.2, 1.6); s.dye('lamp', [0.7, 0.55, 0.25]).box(st.x - dx * 0.05, y + 0.05, st.z - dz * 0.05, side ? 0.16 : 16, 0.012, side ? 16 : 0.16, 2);
    for (const k of [-6, 6]) { const lx = st.x - (side ? dx * 1 : k), lz = st.z - (side ? k : dz * 1); s.dye('brass', GOLD, 0.7).rod([lx, y, lz], [lx, y + 3.2, lz], 0.06, 0.045, 8); s.dye('glass', [0.05, 0.3, 0.15]).at(lx, y + 3.2, lz, () => s.lathe([[0.42, 0], [0.3, 0.2], [0.05, 0.34]], 16)); s.dye('lamp', [1.4, 1, 0.5]).ball(lx, y + 3.2, lz, 0.12, 8); s.glow(lx, y + 3.1, lz, 13, [13, 8.6, 4.4]); s.post(lx, y, lz, 0.1, 3); }
  }
  /** Behind the counter: five mouths, in a ring, and the edge of everything. */
  private ring(s: Stage) {
    s.dye('wood', DARKWOOD, 1.3).at(RING.x, 0, RING.z, () => s.lathe([[4.5, 0], [4.5, 0.14], [0.001, 0.15]], 40)); s.ground.drum(RING.x, 0, RING.z, 4.5, 0.14); s.dye('brass', GOLD).at(RING.x, 0.14, RING.z, () => { s.lathe([[4.42, 0.005], [4.3, 0.02], [4.2, 0.005]], 40); s.lathe([[0.9, 0], [0.85, 0.9], [1.05, 1], [0.001, 1.06]], 28); s.ball(0, 1.25, 0, 0.24, 14); }); s.post(RING.x, 0, RING.z, 1, 1.2); s.glow(RING.x, 3.2, RING.z, 9, [10, 7, 3.6]);
    ISLE_IDS.forEach((_, i) => { const m = mouth(i); s.dye('brass', GOLD).at(m.x, 0.14, m.z, () => { s.lathe([[0.95, 0], [0.98, 0.14], [0.78, 0.22], [0.72, 0.3]], 24); s.lathe([[0.001, 0.04], [0.9, 0.04]], 24); }); });
    const N = HALL.north; s.rail([-14.8, 0, N + 0.6], [-13.4, 0, N + 0.6]); s.rail([-13.4, 0, N + 0.6], [-4.6, 0, N + 0.6]); s.rail([9.6, 0, N + 0.6], [14.8, 0, N + 0.6]); s.dye('lamp', [0.7, 0.55, 0.25]).box(2.5, 0.03, N + 0.35, 14, 0.012, 0.16, 2);
    // The far siding, which is on a table: trains of thought.
    s.set(11.4, 0, -57, () => { s.dye('wood', WOOD, 1.2); for (const [x, z] of [[-1.3, -0.8], [1.3, -0.8], [-1.3, 0.8], [1.3, 0.8]] as const) s.rod([x, 0, z], [x, 0.82, z], 0.05, 0.07, 8); s.box(0, 0.82, 0, 3, 0.07, 2, 1); s.wall(0, 0, 0, 3, 0.9, 2); s.dye('brass', [0.36, 0.32, 0.27]); for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, b = ((i + 1) / 40) * TAU; for (const r of [0.86, 1]) s.rod([Math.cos(a) * r * 1.3, 0.9, Math.sin(a) * r * 0.8], [Math.cos(b) * r * 1.3, 0.9, Math.sin(b) * r * 0.8], 0.007, 0.007, 4, false); } s.dye('cloth', [0.07, 0.13, 0.05]).ball(-0.1, 0.89, 0, 0.42, 16, 0.4); s.glow(0, 2.4, 0, 6, [6, 4.2, 2.2], true); });
  }
  private *tubes() {
    const o = this.o, s = o.stage(), p = V(), d = V(), q = new THREE.Quaternion(), e = new THREE.Euler(); s.dye('brass', GOLD); for (const id of ISLE_IDS) { const w = TUBES[id]; for (let k = 1.6; k < w.len - 1; k += k < 14 || k > w.len - 14 ? 2.4 : 7.5) { w.pos(k, p); w.dir(k, d); e.setFromQuaternion(q.setFromUnitVectors(UP, d), 'YXZ'); s.at(p.x, p.y, p.z, () => s.lathe([[0.74, -0.09], [0.84, -0.06], [0.84, 0.06], [0.74, 0.09]], 16), e.y, e.x, e.z); } yield; } o.mesh(s, { shade: false });
    const mat = o.keep(glowMat({ uT: o.air.uT }, 'varying vec3 vN, vE; varying vec2 vQ;', 'vQ = uv; vN = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(position, 1.0); vE = v.xyz; gl_Position = projectionMatrix * v;', 'varying vec3 vN, vE; varying vec2 vQ; uniform float uT;', 'float d = length(vE), f = 1.0 - abs(dot(normalize(vN), vE / max(d, 0.01))); f *= f; float run = smoothstep(0.985, 1.0, fract(vQ.x * 3.0 - uT * 0.16)); gl_FragColor = vec4((vec3(0.1, 0.26, 0.17) * f + vec3(0.5, 0.34, 0.16) * f * f * 0.35 + vec3(1.0, 0.7, 0.35) * run * 0.6) * exp(-d * 0.004), 1.0);'));
    for (const id of ISLE_IDS) { const w = TUBES[id], c = new THREE.CatmullRomCurve3([...w.pts], false, 'centripetal'), m = new THREE.Mesh(o.keep(new THREE.TubeGeometry(c, 130, 0.72, 14)), mat); m.renderOrder = 3; m.frustumCulled = false; o.fx.add(m); yield; }
  }
  private *train() {
    const o = this.o; const s = o.stage(); PROPS.engine(s); this.cars.push(o.mesh(s, { move: true })); yield; for (let i = 0; i < COACHES; i++) { const w = o.stage(); PROPS.coach(w, ([[0.23, 0.04, 0.035], [0.05, 0.12, 0.08], [0.24, 0.13, 0.04]] as Rgb[])[i]!); this.cars.push(o.mesh(w, { move: true })); yield; } for (const c of this.cars) c.frustumCulled = false;
    const n = 90, g = o.keep(new THREE.BufferGeometry()), at = new Float32Array(n * 3).fill(-9999), age = new Float32Array(n).fill(1); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aA', new THREE.BufferAttribute(age, 1)); const m = new THREE.Points(g, o.keep(glowMat({}, 'attribute float aA; varying float vA;', 'vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp((500.0 + 1900.0 * aA) / max(-v.z, 1.0), 1.0, 260.0); vA = aA;', 'varying float vA;', 'float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard; gl_FragColor = vec4(vec3(0.5, 0.42, 0.32) * (1.0 - r) * (1.0 - r) * (1.0 - vA) * 0.2, 1.0);'))); m.frustumCulled = false; o.fx.add(m); this.steam = { mesh: m, at, age, next: 0 };
    const t = o.stage(); t.at(0, 0, 0, () => PROPS.engine(t), 0, 0, 0, 0.022); t.at(0, 0, -0.26, () => PROPS.coach(t), 0, 0, 0, 0.022); this.mini = o.mesh(t, { move: true, shade: false });
  }
  /** Where each tube goes, written over it. */
  private halls() {
    const o = this.o, plate = (t: string, x: number, y: number, z: number, turn: number, w = 1.7) => { const m = o.sign(w, 0.36, (g, W, H) => { g.fillStyle = '#123324'; g.fillRect(0, 0, W, H); g.strokeStyle = '#c9983e'; g.lineWidth = 5; g.strokeRect(4, 4, W - 8, H - 8); g.fillStyle = '#ffe2a6'; g.textAlign = 'center'; g.font = `${H * 0.56}px Georgia, serif`; g.fillText(t, W / 2, H * 0.68); }, { k: 0.9 }); m.position.set(x, y, z); m.rotation.y = turn; const b = new THREE.Mesh(m.geometry, m.material); b.position.set(x - Math.sin(turn) * 0.02, y, z - Math.cos(turn) * 0.02); b.rotation.y = turn + Math.PI; o.group.add(b); };
    ISLE_IDS.forEach((id, i) => { const m = mouth(i), a = Math.atan2(RING.x - m.x, RING.z - m.z); plate(ISLES[id].label, m.x + Math.sin(a) * 0.86, 2.5, m.z + Math.cos(a) * 0.86, a); }); for (const id of ISLE_IDS) { const t = ISLES[id].tube, f = ISLES[id].face, a = Math.atan2(f.x, f.z); plate('The hall', t.x + Math.sin(a) * 0.9, t.y + 2.6, t.z + Math.cos(a) * 0.9, a); }
  }
  // ---- Going somewhere

  /** The way out of here, for the goal: a tube. */
  gate(from: Where): V3 { const id = ISLE_IDS.find((q) => q === from); return id ? ISLES[id].tube.clone().setY(ISLES[id].tube.y + 2.2) : V(RING.x, 2.6, RING.z); }
  acts(f: V3): Act[] {
    const out: Act[] = []; if (f.y > 2000) return out; ISLE_IDS.forEach((id, i) => { const m = mouth(i), t = ISLES[id].tube; if (Math.abs(f.x - m.x) < 5 && Math.abs(f.z - m.z) < 5 && Math.abs(f.y) < 3) out.push({ key: `tube-${id}`, pos: V(m.x, 0.14, m.z), reach: 1.75, label: `Take the tube to ${ISLES[id].label}`, do: () => this.shoot(id, true) }); if (t.distanceTo(f) < 5) out.push({ key: 'tube-back', pos: t, reach: 2.4, label: 'Take the tube to the hall', do: () => this.shoot(id, false) }); });
    for (const h of HALT) { const p = h.id === 'hall' ? V(0, 0, -60.4) : h.at.clone().setX(h.at.x).setY(h.at.y); if (p.distanceTo(f) < 9) out.push({ key: `train-${h.id}`, pos: this.edge(h.id, f), reach: 4, label: 'Take the train', do: () => this.board(h.id) }); } return out;
  }
  private edge(id: IsleId | 'hall', f: V3): V3 { if (id === 'hall') return V(clamp(f.x, -4, 8), 0, -61); const q = ISLES[id], side = Math.abs(q.stop.x - q.at.x) / q.hx > Math.abs(q.stop.z - q.at.z) / q.hz; return side ? V(q.stop.x, q.stop.y, clamp(f.z, q.stop.z - 7, q.stop.z + 7)) : V(clamp(f.x, q.stop.x - 7, q.stop.x + 7), q.stop.y, q.stop.z); }
  sights(f: V3): Sight[] { if (Math.abs(f.y) > 4 || Math.hypot(f.x - RING.x, f.z - RING.z) > 22) return []; return [{ key: 'platform', pos: V(2, 2.4, -61), label: 'Trains', sub: 'Calls everywhere' }, ...(Math.hypot(f.x - RING.x, f.z - RING.z) > 6 ? [{ key: 'tubes', pos: V(RING.x, 3, RING.z), label: 'Brass tubes', sub: 'To the departments' }] : [])]; }

  /** Up the pipe. Undignified, and very quick. */
  shoot(id: IsleId, out: boolean) {
    const o = this.o, w = TUBES[id], T = 5.6, a = V(), d = V(), isle = ISLES[id]; puff(o.d, 700, 0.8, 0.5, 0, 'bandpass', 2600); const D = o.d; hush(this.hum); this.hum = D ? pipe(D) : null; this.hum?.level(0.5); const along = (t: number) => { const u = clamp(t / T, 0, 1), k = u * u * (3 - 2 * u); return (out ? k : 1 - k) * w.len; };
    o.ride = { t: 0, floor: 'fly', step(_dt, f) { w.pos(along(this.t), f); f.y -= 0.9; return this.t < T; }, cam(p, l) { const s = out ? 1 : -1, q = along(this.t - 0.1), near = Math.min(1, this.t * 1.6); w.pos(clamp(q - s * 3.2 * near, 0, w.len), p); w.dir(q, d).multiplyScalar(s); w.pos(clamp(q + s * 9, 0, w.len), l); a.crossVectors(d, UP); p.y += 0.28; if (this.t > T - 0.7) l.lerp(p.clone().add(out ? isle.face : V(0.5, 0, 0.9)), smoothstep(T - 0.7, T, this.t) * 0.4); return 78 + 22 * Math.sin(Math.min(1, this.t / T) * Math.PI); }, over: () => { hush(this.hum); this.hum = null; thud(o.d, 0.5); puff(o.d, 1800, 0.6, 0.6, 0, 'bandpass', 400); this.pop(id, out); } };
  }
  private pop(id: IsleId, out: boolean) { const o = this.o, q = ISLES[id], i = ISLE_IDS.indexOf(id), m = mouth(i); if (out) { o.go(q.tube.clone().addScaledVector(q.face.clone().normalize(), 2).setY(q.tube.y + (id === 'gloves' ? 0.05 : 0)), q.face); o.c.announce(q.label, '', 3); } else o.go(V(m.x + (RING.x - m.x) * 0.45, 0.14, m.z + (RING.z - m.z) * 0.45), V(0.7, 0, 1)); }

  /** The next train is always just coming in. */
  board(from: IsleId | 'hall') {
    const o = this.o, to = this.stopsAt.get(from)!, L = LINE.len; let gap = (((to - this.at) % L) + L) % L; if (gap > 120) { this.at = to - 95; gap = 95; this.speed = FAST; } this.aim = to; this.aboard = true; this.last = from; whistle(o.d); const w = o.c.walker!, a = w.pos.clone(), seat = V(), v = V(); let on = 0, clock = 0;
    const me = this; o.ride = { t: 0, floor: 'stand', get keys(): [string, string][] { return me.aim === null && on >= 1 ? [['E', me.last === from && clock < 1.5 ? 'Stay on board' : 'Get off here']] : on >= 1 ? [['Mouse', 'Look about']] : [['Wait', 'The train is coming in']]; }, step(dt, f) {
      me.seat(seat); if (me.aim === null && on < 1) { on = Math.min(1, on + dt / 0.8); if (on === 1) { me.wait = 1.2; clock = 0; } } if (on < 1) { f.lerpVectors(a, seat, smoothstep(0, 1, on)); f.y += Math.sin(on * Math.PI) * 0.35; return true; } clock += dt; f.copy(seat);
      if (me.aim === null) { const here = me.last; if (o.c.input.pressed('KeyE') && clock > 1.5) { me.aboard = false; v.copy(here === 'hall' ? V(0, 0, -59.6) : ISLES[here].stop); if (here !== 'hall') { const c = ISLES[here].at; v.addScaledVector(V(c.x - v.x, 0, c.z - v.z).normalize(), 1.6); } f.copy(v); return false; } } return true; }, over: () => { const here = this.last, c = here === 'hall' ? V(0, 0, 1) : V(ISLES[here].at.x - v.x, 0, ISLES[here].at.z - v.z).normalize(); o.go(v.clone(), c); ping(o.d, 700, 0.1, 0.3); } };
  }
  private p = V(); private q = V(); private r = V(); private m = new THREE.Matrix4();
  private seat(out: V3) { const k = this.at - TAIL; LINE.pos(k, out); out.y += RAIL + 0.04; return out; }
  update(dt: number, f: V3 | null) {
    const L = LINE.len; this.tick += dt; if (this.aboard) { this.seat(this.p); this.lantern.x = this.p.x; this.lantern.y = this.p.y + 2.3; this.lantern.z = this.p.z; } else this.lantern.y = -999;
    if (this.aim !== null) { const gap = (((this.aim - this.at) % L) + L) % L, stop = gap > L - 3 ? 0 : gap, top = Math.min(FAST, Math.sqrt(Math.max(0, stop) * 2 * 4.2) + 0.25); this.speed = Math.min(top, this.speed + dt * 5); if (stop < 0.12) { this.at = this.aim; this.speed = 0; this.aim = null; this.wait = this.aboard ? 6 : 3; puff(this.o.d, 1500, 0.5, 1.1, 0, 'bandpass', 500); if (this.aboard) { const n = HALT.find((h) => this.stopsAt.get(h.id) === this.at || Math.abs(((this.stopsAt.get(h.id)! - this.at) % L + L) % L) < 0.5); if (n) { this.last = n.id; this.o.c.say(n.id === 'hall' ? 'The hall' : ISLES[n.id].label, 'The train will wait a moment.'); } } } }
    else if ((this.wait -= dt) <= 0) { const i = HALT.findIndex((h) => h.id === this.last), order = ['hall', 'gloves', 'tempers', 'lake', 'causes', 'words'] as const, n = order[(order.indexOf(HALT[i]!.id) + 1) % order.length]!; this.aim = this.stopsAt.get(n)!; if (!this.aboard) this.last = n; if (f && this.near(f) < 90) whistle(this.o.d, 0.03); }
    this.at = (this.at + this.speed * dt) % L; if (this.aim !== null && !this.aboard && this.speed === 0) this.speed = 0.1;
    this.cars.forEach((c, i) => { const k = i === 0 ? this.at - 1 : this.at - 1 - 11.6 - (i - 1) * COACH - 1.2, a = i === 0 ? 3.4 : 4.4; LINE.pos(k + a, this.p); LINE.pos(k - a, this.q); c.position.addVectors(this.p, this.q).multiplyScalar(0.5); this.r.subVectors(this.p, this.q).normalize(); c.quaternion.setFromRotationMatrix(this.m.lookAt(this.r, V0, UP)); c.position.y += 0.015 * Math.sin(this.at * 1.3 + i); });
    // Steam, and the noise that goes with it.
    const S = this.steam!; if ((this.chuff += this.speed * dt) > 2.4) { this.chuff = 0; LINE.pos(this.at + 3.6, this.p); S.at.set([this.p.x, this.p.y + 4.4, this.p.z], S.next * 3); S.age[S.next] = 0; S.next = (S.next + 1) % S.age.length; const d = f ? this.p.distanceTo(f) : 999; if (d < 130) puff(this.o.d, 420, 0.32 * Math.max(0, 1 - d / 130) ** 2 * (this.aboard ? 0.7 : 1), 0.14); } for (let i = 0; i < S.age.length; i++) if (S.age[i]! < 1) { S.age[i] = Math.min(1, S.age[i]! + dt * 0.22); S.at[i * 3 + 1]! += dt * 1.6; } (S.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = (S.mesh.geometry.attributes.aA as THREE.BufferAttribute).needsUpdate = true;
    if (this.mini) { const a = -this.tick * 0.5; this.mini.position.set(11.4 + Math.cos(a) * 1.21, 0.9, -57 + Math.sin(a) * 0.745); this.mini.rotation.y = Math.atan2(Math.sin(a) * 1.21, -Math.cos(a) * 0.745) ; }
  }
  private near(f: V3) { LINE.pos(this.at, this.p); return this.p.distanceTo(f); }
  dispose() { hush(this.hum); }
}
const V0 = V();
