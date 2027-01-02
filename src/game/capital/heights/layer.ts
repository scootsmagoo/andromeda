import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { AndroidPose } from '../../../render/android';
import type { PlanetBody } from '../../../render/planet';
import { Works, put } from '../../../render/civic/live';
import { Sea } from '../../../render/capital/heights-fx';
import { livery } from '../../../render/stationkit';
import { CityLayout } from '../../../universe/citylayout';
import { STALKS, UP, tray } from '../../../universe/capital/heights/forms';
import { plotSpot } from '../../../universe/capital/heights/addresses';
import { carY, lineOver, type Line } from '../../../universe/capital/heights/line';
import { clues } from '../../../universe/capital/heights/book';
import type { Site } from '../../../universe/sites';
import type { Act, Ctx, Layer, Sight } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';
import { hourAt } from '../../steads/kit';
import { OpenPlace, type Soul } from '../../places/open';
import { Seat } from '../../../render/seat';
import { Dial } from '../../../ui/dial';
import { letFlats } from './homes';
import { BRASS, CSS, DARK, Glazing, K, Kit, LIT, LIVERY, RED, TAU, V, WOOD, bookOf, forget, knows, learn, reward, type Opt } from './base';
import { glass } from '../../../render/civic/live';

type V3 = THREE.Vector3;
const TOP = 17, STOP = 2.6, RINGS = 11, CLOUD = 104;
const skies = new WeakMap<PlanetBody, Sky>();
/** What hangs in the air over the ward just now, if anything does. */
export const skyOf = (b: PlanetBody) => skies.get(b) ?? null;

/** The cable car, the course over the roofs and the morning cloud: everything between the towers that belongs to none of them. Laid out from the Hanging Terraces. */
export class Sky extends OpenPlace {
  readonly w: Works; readonly sea: Sea; private ends: [V3, V3]; private feet: [V3, V3]; private from: [V3, V3]; readonly long: number; private line: Line; way = 0; v = 0; private cab: THREE.Mesh | null = null; private glassy: THREE.Mesh | null = null; private man: Soul | null = null; private swing = 0; private swv = 0; ride: Car | null = null; private at = V();
  private rings: V3[] = []; private hoops: THREE.Mesh | null = null; private next = -1; private clock = 0; private nextU = { value: -1 }; private start = V(); private dial: Dial | null = null;
  constructor(body: PlanetBody, c: Ctx, private L: CityLayout, o: { dir: V3; h: number; turn: number }, stalks: { dir: V3; h: number; turn: number }, hotel: { dir: V3; h: number; turn: number }) {
    super({ id: 'heights-sky', seed: 77, name: '', tier: 1, kind: 'outpost', dir: o.dir, h: o.h, turn: o.turn, aloft: true } as unknown as Site, body, c, livery(null)); this.most = 2; this.w = new Works(body, c.city as never, c.world.tex.detail); this.bin.push(this.w); this.sea = new Sea(this.group, this.w, CLOUD, body.def.radius, c.world.least ? 3 : c.world.thrifty ? 5 : 8);
    const S2 = new Seat(body, stalks.dir, stalks.h, stalks.turn), S3 = new Seat(body, hotel.dir, hotel.h, hotel.turn), A = tray('cable'), B = STALKS.cable, a = V(A.x, A.y, A.z), b = this.seat.local(S2.global(B.x, B.y, B.z, V()), V()), d = V().subVectors(b, a).setY(0).normalize();
    this.feet = [a.clone().addScaledVector(d, A.r - 2.2), b.clone().addScaledVector(d, 2.2 - B.r)]; this.ends = [a.clone().addScaledVector(d, A.r + 1.9), b.clone().addScaledVector(d, -B.r - 1.9)]; this.from = [d.clone(), d.clone().negate()]; this.long = this.ends[0].distanceTo(this.ends[1]); for (const e of this.ends) e.y += 0.06;
    { const [e0, e1] = this.ends, p = V(), g = V(); this.line = lineOver(e0.y, e1.y, (t) => { let top = -1e9; for (const s of [-3, 0, 3]) { p.lerpVectors(e0, e1, t); this.seat.global(p.x - d.z * s, 0, p.z + d.x * s, g).normalize(); top = Math.max(top, L.roof(g.x, g.y, g.z) - o.h); } return top; }); }
    this.start.copy(this.seat.local(S3.global(UP.B.x - 15, UP.Y, UP.B.z + 16, V()), V())); const fin = this.seat.local(S2.global(0, 0.5, 52, V()), V()); this.course(fin);
    const k = new Kit(); this.later(() => { // Two cables each way, and an arm at either end that holds them off.
      k.mat([0.06, 0.06, 0.065]); for (const s of [-0.5, 0.5]) { const q = (t: number) => { const p = this.along(t, V()); return [p.x - d.z * s, p.y + 5.4, p.z + d.x * s] as [number, number, number]; }; for (let i = 0; i < 40; i++) k.rod(q(i / 40), q((i + 1) / 40), 0.05, 4); } { const m = this.along(this.line.at, V()), f = Math.max(0, this.line.foot); for (const s of [-3.4, 3.4]) { k.mat([0.1, 0.24, 0.2]).rod([m.x - d.z * s * 1.3, f, m.z + d.x * s * 1.3], [m.x - d.z * s, m.y + 6.2, m.z + d.x * s], 0.3, 8); k.glow(LIT, 5).ball(m.x - d.z * s, m.y + 6.6, m.z + d.x * s, 0.24, 9); } k.mat(BRASS).rod([m.x + d.z * 3.4, m.y + 6, m.z - d.x * 3.4], [m.x - d.z * 3.4, m.y + 6, m.z + d.x * 3.4], 0.2, 8); } for (const i of [0, 1] as const) { const e = this.ends[i], f = this.feet[i], n = this.from[i]; k.mat(BRASS); for (const s of [-2.2, 2.2]) { const p: [number, number, number] = [f.x - n.z * s, f.y, f.z + n.x * s]; k.rod(p, [p[0], p[1] + 6, p[2]], 0.16, 8); k.rod([p[0], p[1] + 6, p[2]], [e.x - n.z * s * 0.3, e.y + 5.7, e.z + n.x * s * 0.3], 0.12, 7); this.S.box({ x: p[0], z: p[2], r: 0, hx: 0.2, hz: 0.2, y0: f.y, y1: f.y + 6 }); } k.glow(LIT, 5).ball(f.x - n.z * 2.2, f.y + 6.3, f.z + n.x * 2.2, 0.2, 9); k.glow(LIT, 5).ball(f.x + n.z * 2.2, f.y + 6.3, f.z - n.x * 2.2, 0.2, 9); this.lamps.push({ x: f.x, y: f.y + 5, z: f.z, c: LIT, p: 6, r: 12 }); } }); this.finish(k);
    this.later(() => { const q = new Kit(), g = new Glazing(), X = 1.5, Z = 2.1, H = 2.5; q.mat([0.1, 0.24, 0.2]).box(0, -0.12, 0, X * 2 + 0.2, 0.14, Z * 2 + 0.2, 0.05); q.mat(WOOD).box(0, 0.02, 0, X * 2, 0.03, Z * 2); q.mat([0.1, 0.24, 0.2]).box(0, 0.03, 0, 0.01, 0.01, 0.01); for (const s of [-1, 1]) { q.mat([0.1, 0.24, 0.2]).box(s * X, 0, 0, 0.1, 0.8, Z * 2, 0.02); q.box(0, 0, s * Z, X * 2, 0.8, 0.1, 0.02); q.mat(BRASS).box(s * X, 0.8, 0, 0.14, 0.05, Z * 2 + 0.1); q.box(0, 0.8, s * Z, X * 2 + 0.1, 0.05, 0.14); for (const e of [-1, 1]) q.box(s * X, 0.8, e * Z, 0.1, H - 0.8, 0.1); q.mat(RED, K.leaf).box(s * (X - 0.3), 0.4, 0, 0.5, 0.12, Z * 1.5, 0.04); g.quad([s * X, 0.8, -Z], [s * X, 0.8, Z], [s * X, H, Z], [s * X, H, -Z], 0.5, 0.9); g.quad([-X, 0.8, s * Z], [X, 0.8, s * Z], [X, H, s * Z], [-X, H, s * Z], 0.5, 0.9); } q.mat([0.1, 0.24, 0.2]).box(0, H, 0, X * 2 + 0.5, 0.16, Z * 2 + 0.5, 0.06); q.box(0, H + 0.16, 0, X * 1.5, 0.14, Z * 1.5, 0.06); q.glow(LIT, 3.4).box(0, H - 0.04, 0, 1.6, 0.03, 0.3); q.glow([0.3, 0.9, 0.6], 4).ball(0, 0.5, Z + 0.1, 0.09, 8); q.mat(BRASS).rod([0, H + 0.2, 0], [0.5, H + 1.2, 0], 0.08, 7); q.rod([0.5, H + 1.2, 0], [0, 5.3, 0], 0.08, 7); q.box(0, 5.2, 0, 1.3, 0.24, 0.5, 0.05); q.rod([-0.5, 0.9, Z - 0.4], [-0.5, 1.2, Z - 0.3], 0.03, 6); q.mat(DARK).ball(-0.5, 1.25, Z - 0.28, 0.07, 8); this.cab = this.mesh(q, undefined, this.many()); this.glassy = new THREE.Mesh(g.build(), glass(this.w, [0.55, 0.75, 0.75], [0.05, 0.034, 0.016], 1e6, 0.06)); this.glassy.renderOrder = 4; this.bin.push(this.glassy.geometry); this.cab.add(this.glassy); });
    this.later(() => { this.man = this.add({ pos: V(), face: V(0, 0, 1), seed: 31337, cloth: LIVERY, trim: BRASS, cast: 1, hat: 1 }); });
    this.later(() => { const p: number[] = [], q: number[] = [], ix: number[] = []; this.rings.forEach((R, i) => { const to = this.rings[i + 1] ?? fin, pr = i ? this.rings[i - 1]! : this.start, n = V().subVectors(to, pr).setY(0).normalize(), s = V(-n.z, 0, n.x), N = 30; for (let j = 0; j <= N; j++) { const t = (j / N) * TAU; for (const r of [3.5, 4.5]) { p.push(R.x + s.x * Math.cos(t) * r, R.y + Math.sin(t) * r, R.z + s.z * Math.cos(t) * r); q.push(i, r > 4 ? 1 : 0, j / N); } if (j < N) { const o2 = p.length / 3 - 2; ix.push(o2, o2 + 1, o2 + 2, o2 + 1, o2 + 3, o2 + 2); } } }); const geo = this.w.own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); geo.setIndex(ix); geo.boundingSphere = new THREE.Sphere(V(), 1600);
      const m = this.w.shader(`attribute vec3 aQ; varying vec3 vQ; void main() { vQ = aQ; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`, `uniform float uNext; varying vec3 vQ; void main() {\n#include <logdepthbuf_fragment>\nfloat d = vQ.x - uNext; if (d < -0.5 || d > 2.5) discard; float e = smoothstep(0.0, 0.3, vQ.y) * smoothstep(1.0, 0.7, vQ.y), run = 0.55 + 0.45 * step(0.5, fract(vQ.z * 10.0 - uTime * 0.8)); vec3 c = (d < 0.5 ? vec3(1.0, 0.55, 0.16) * 1.9 * run : vec3(0.5, 0.3, 0.14) * 0.5) * e * (0.7 + 0.5 * uNight); gl_FragColor = vec4(c, e * 0.2); }`, { u: { uNext: this.nextU }, add: true }); this.hoops = put(this.group, geo, m, 6); this.hoops.visible = false; });
  }
  /** Where the floor of the car is, `t` of the way over. */
  along(t: number, o: V3) { const [a, b] = this.ends; o.lerpVectors(a, b, t); o.y = carY(this.line, a.y, b.y, t); return o; }
  get side() { return this.way < 0.5 ? 0 : 1; }
  /** Rings from the restaurant down to real roofs and along them. */
  private course(fin: V3) {
    const S = this.start, n = V().subVectors(fin, S).setY(0), s = V(-n.z, 0, n.x).normalize(), r = new Rng(404), p = V(), g = V(); for (let i = 0; i < RINGS; i++) this.later(() => { const t = (i + 1) / (RINGS + 0.6), want = i < 2 ? 190 - i * 60 : 62 - i * 2; let best: { k: number; p: V3 } | null = null; for (let j = 0; j < 90; j++) { p.copy(S).addScaledVector(n, t + r.range(-0.2, 0.2) / RINGS).addScaledVector(s, r.range(-64, 64)); this.seat.global(p.x, 0, p.z, g).normalize(); const raw = this.L.roof(g.x, g.y, g.z) - (this.site as { h: number }).h, top = Number.isFinite(raw) ? raw : 0; let edge = 0; for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) { const q = this.seat.global(p.x + dx, 0, p.z + dz, V()).normalize(); const e = this.L.roof(q.x, q.y, q.z) - (this.site as { h: number }).h; edge = Math.max(edge, Math.abs((Number.isFinite(e) ? e : 0) - top)); } const y = i < 2 ? want : top + 3.4, bad = i < 2 ? Math.max(0, top + 12 - want) * 5 : Math.abs(top - want) + Math.min(edge, 30) * 1.5 + (top < 8 ? 60 : 0); if (!best || bad < best.k) best = { k: bad, p: V(p.x, y, p.z) }; } this.rings.push(best!.p); }); this.later(() => { this.rings.push(V(fin.x, fin.y + 3, fin.z)); });
  }
  get course0() { return this.rings; }
  /** The run is on: from now, or from the first step off the roof. */
  run() { this.next = 0; this.clock = 0; this.nextU.value = 0; this.c.talk.close(); this.c.audio.chime(74, 0.8, 0.6); this.c.say('Go through the rings', 'Step off the roof. Space uses the pack, and each ring refills it. The last ring is at the foot of the Stalks'); }
  get running() { return this.next >= 0; }
  private stop() { this.next = -1; this.dial?.hide(); if (this.hoops) this.hoops.visible = false; }
  private race(dt: number) {
    const c = this.c; if (!c.feet || c.room || this.ride) { this.stop(); c.say('The run is off', 'It starts at the board on the restaurant roof'); return; } const M = this.me, S = this.start; if (this.clock > 0 || Math.hypot(M.x - S.x, M.z - S.z) > 4 || M.y < S.y - 1) this.clock += dt; const R = this.rings[this.next]!; if (Math.hypot(M.x - R.x, M.y + 0.9 - R.y, M.z - R.z) < (this.next === this.rings.length - 1 ? 7 : 5.4)) { this.next++; this.nextU.value = this.next; if (c.walker) c.walker.fuel = 1; c.audio.chime(72 + this.next * 2, 0.8, 0.5); } (this.dial ??= new Dial()).show({ name: `${this.clock.toFixed(1)} s`, sub: `Ring ${Math.min(this.next + 1, this.rings.length)} of ${this.rings.length}`, at: this.next / this.rings.length, zone: [0.97, 1] });
    if (this.next >= this.rings.length) { const t = Math.round(this.clock * 10) / 10, b = bookOf(c), was = b.best.run; if (was === undefined || t < was) { b.best.run = t; c.keep(); } const first = was === undefined, n = reward(c, t < 75 ? 320 : 180, first || t < (was ?? 0) ? 1 : 2); this.stop(); c.announce(t < 75 ? 'The Marshal has lost her record' : 'You came down all of it', `${t} s. ${was !== undefined ? `Your best is ${Math.min(was, t)} s. ` : 'The record is 75 s. '}${n} cr`); } else if (this.clock > 300) { this.stop(); c.say('The run is off', 'Nobody waits longer than five minutes'); }
  }
  tick(dt: number) {
    const c = this.c, sun = V().copy(this.site.dir).applyQuaternion(this.body.quat).dot(this.body.sunDir), N = clamp(0.5 - sun * 4, 0, 1), h = this.hour; this.w.u.uTime.value = c.time % 3600; this.w.u.uNight.value = N; const am = clamp((h - 4.2) / 0.8, 0, 1) * clamp((9.8 - h) / 1.4, 0, 1); this.sea.update(am * clamp((1700 - this.far) / 500, 0, 1), this.me.x, this.me.z);
    if (this.running) { if (this.hoops) this.hoops.visible = true; this.race(dt); }
    const C = this.cab; if (!C) return; if (!this.ride && this.v) this.v = 0; this.along(this.way, this.at); const a = this.ride ? this.ride.acc : 0; this.swv += (-a * 0.05 - this.swing * 3 - this.swv * 0.7) * dt; this.swing = clamp(this.swing + this.swv * dt, -0.3, 0.3); const f = this.from[0]; C.position.copy(this.at).addScaledVector(V(0, 5.3, 0), 1); C.rotation.set(this.swing, Math.atan2(f.x, f.z), 0, 'YXZ'); C.position.add(V(0, -5.3, 0).applyEuler(C.rotation)); C.visible = this.far < 1800;
    const m = this.man; if (m) { const gone = bookOf(c).k.includes('tram:gone'); m.gone = gone || !!this.ride; if (!this.ride) { const s = this.side, F = this.feet[s], n = this.from[s]; m.pos.set(F.x - n.z * 1.3, F.y, F.z + n.x * 1.3); m.face.copy(n).negate(); } }
  }
  /** Hours of the day here. */ private get hour() { return hourAt(this.body, this.site.dir); }
  acts(): Act[] {
    const c = this.c, M = this.me, o: Act[] = [], spot = (key: string, p: V3, reach: number, label: string, pick: () => void): Act => ({ key: `${this.site.id}/${key}`, pos: this.seat.global(p.x, p.y + 0.9, p.z, V()), reach, label, do: pick }); if (!this.cab || this.ride) return o;
    if (this.hoops && M.distanceTo(this.start) < 4) o.push(spot('run', this.start, 2.6, this.running ? 'Start the run again' : 'Start the run over the roofs', () => this.run())); const s = this.side; for (const i of [0, 1] as const) { const F = this.feet[i]; if (M.distanceTo(F) > 7) continue; if (i !== s) { o.push(spot('call', F, 3, 'Call the cable car', () => { this.way = i; c.audio.rap('metal', 0.5, 0.8); c.say('It was nearer than it looked', 'Get in at the front of the platform')})); continue; } o.push(spot('cab', F, 2.6, this.man && !this.man.gone ? 'Get into the cable car' : 'Drive the cable car', () => (this.man && !this.man.gone ? this.peregrine() : this.go(true)))); } return o;
  }
  sights(): Sight[] { const o: Sight[] = []; if (this.running) { const R = this.rings[this.next]; if (R) o.push({ key: 'hts/ring', pos: this.seat.global(R.x, R.y, R.z, V()), label: 'Ring', sub: undefined } as Sight); } return o; }
  go(mine: boolean) { const c = this.c, m = new Car(this, mine, this.side); this.ride = m; if (!c.ride(m)) { this.ride = null; return; } c.talk.close(); c.audio.rap('metal', 0.6, 0.6); if (mine) c.say('The handle is yours', 'W goes, S brakes. Stop inside the bright part at the other end'); }
  private peregrine(): void {
    const c = this.c, N = 'Peregrine Loft-Hale', T = 'Conductor of the cable car', b = bookOf(c), say = (line: string, options: Opt[], bye = 'I should go') => c.talk.open({ name: N, title: T, css: CSS, line, options: [...options, { label: bye, pick: () => c.talk.close() }] }), driven = b.k.includes('tram:taught');
    say(driven ? 'You stopped it on the line. I watched your hand. You did not once look at yourself in the glass. ... There is nobody here who needs a cable car to have me in it, is there?' : 'Mind the gap! I am allowed to say that. Father owns the bank, and the cable, and the gap. I wanted to drive a tram. A real one, with wet people in it. He said that this was a tram for people like us.', [
      { label: 'Ride across', pick: () => this.go(false) }, { label: 'Ask to drive', note: 'W goes, S brakes', pick: () => say('Oh, yes. Please. I will say when to slow down. I have always wanted to say when to slow down.', [{ label: 'Take the handle', pick: () => this.go(true) }]) },
      ...(knows(c, 'widow:ask') && !knows(c, 'tell:tram') ? [{ label: 'Ask about Ambrose Tell, a gardener', pick: () => { learn(c, 'tell:tram'); say(`From up here one sees where the vans go. That one did not go to the spaceport. It went to Pier Nine, out by the salt, where the Ministry has a house with a wall round it, for people who are waiting for a ship. He was at a window. He has put a rose in a boot. He waved it at me. He had given me one for the cab, that morning. I have pressed it. I did not know what else one does. ... I have got as far as “clues”, in my head. It is a horrible word.${clues(b).length >= 3 ? ' I think you have enough to tell her.' : ''}`, [{ label: 'Ask something else', pick: () => this.peregrine() }]); } }] : []),
      ...(driven ? [{ label: 'Tell him that the tram depot is hiring', pick: () => { say('Are they? Do they ask for a letter? I have only got letters from people who are afraid of Father. ... No. I shall just go and stand there with my hat on. That is how the others did it. Here, have the handle. And this. It is a ring. It has never opened anything.', [{ label: 'Wish him luck', pick: () => { learn(c, 'tram:gone'); forget(c, 'tram:taught'); c.talk.close(); reward(c, 350, 1); c.announce('The cable car is yours to drive', 'Peregrine Loft-Hale has gone to be a tram driver. The ring fetched 350 cr', 6); } }], ''); } }] : [])]);
  }
  landing(i: 0 | 1) { const f = this.feet[i]; return this.seat.global(f.x, f.y + 0.06, f.z, V()); }
  /** It has come to the other end, or to this one again. */
  arrived(car: Car, bump: number, secs: number) {
    const c = this.c, b = bookOf(c); this.way = car.to; this.v = 0; this.ride = null; c.dismount(); if (!car.mine) return; const t = Math.round(secs * 10) / 10, soft = bump < 1.6, was = b.best.car; if (!soft) { c.shake(0.5); c.audio.rap('metal', 1, 0.6); c.say('You have hit the buffer', `At ${bump.toFixed(1)} metres a second. Slow down sooner`); return; } if (was === undefined || t < was) { b.best.car = t; c.keep(); } const teach = !b.k.includes('tram:gone') && learn(c, 'tram:taught'); c.audio.confirm(); c.say(`Stopped on the line, in ${t} s`, teach ? 'Peregrine would like a word' : was !== undefined ? `Your best is ${Math.min(was, t)} s` : undefined);
  }
  dispose() { this.dial?.dispose(); skies.delete(this.body); super.dispose(); }
}

/** Inside the cable car, with or without a hand on the handle. */
export class Car implements Mount {
  readonly id = 'cablecar'; readonly name = 'Cable car'; readonly carried = true; readonly pos = V(); acc = 0; private yaw = 0; private pitch = -0.12; private out = false; private secs = 0; private done = false; readonly to: 0 | 1; private dial: Dial | null = null; private cam = V();
  constructor(private s: Sky, readonly mine: boolean, readonly side: 0 | 1) { this.to = side ? 0 : 1; s.v = 0; this.place(); }
  get speed() { return Math.abs(this.s.v); }
  private place() { const p = this.s.along(this.s.way, V()); this.s.seat.global(p.x, p.y + 0.06, p.z, this.pos); }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) {
    if (this.done || dt <= 0) return; const S = this.s, L = S.long, left = (this.to ? 1 - S.way : S.way) * L; this.secs += dt; this.yaw += k.yaw; this.pitch = clamp(this.pitch + k.pitch, -1.2, 1);
    let a: number; if (this.mine) a = k.go > 0 ? 2.6 * (1 - S.v / TOP) : k.go < 0 ? -3.4 : -0.16; else { const want = Math.min(11, Math.sqrt(Math.max(0, 2 * 1.3 * (left - 0.4))) + 0.25); a = clamp((want - S.v) * 2, -3, 1.6); } this.acc += ((this.to ? 1 : -1) * a - this.acc) * damp(6, dt); S.v = Math.max(0, S.v + a * dt); S.way = clamp(S.way + ((this.to ? 1 : -1) * S.v * dt) / L, 0, 1); this.place();
    if (this.mine) (this.dial ??= new Dial()).show({ name: `${Math.round(S.v * 3.6)} km/h`, sub: left < 90 ? 'Brake now: S' : 'W goes, S brakes', at: clamp(1 - left / 120, 0, 1), zone: [1 - STOP / 120 - 0.015, 1] });
    if (left < 0.25 || (left < STOP && S.v < 0.15 && this.secs > 4)) { this.done = true; this.dial?.hide(); S.arrived(this, S.v, this.secs); } void c;
  }
  private look(o: V3) { const d = this.s.along(this.to ? Math.min(1, this.s.way + 0.01) : Math.max(0, this.s.way - 0.01), V()).sub(this.s.along(this.s.way, V())); if (d.lengthSq() < 1e-6) d.subVectors(this.s.along(this.to, V()), this.s.along(1 - this.to, V())); d.setY(0).normalize(); const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(d.x * c + d.z * s, 0, d.z * c - d.x * s); }
  view(out?: boolean) { this.out = out ?? !this.out; return this.out; }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing) { const up = V().copy(this.pos).normalize(), f = this.s.seat.dirGlobal(this.look(V()), V()), cp = Math.cos(this.pitch), d = V().copy(f).multiplyScalar(cp).addScaledVector(up, Math.sin(this.pitch)).normalize(); this.cam.copy(this.pos).addScaledVector(up, this.out ? 4 : 1.66).addScaledVector(d, this.out ? -12 : 0); lookQuat(d, up, quat); pos.copy(this.cam).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  fov() { return 72; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { const up = V().copy(this.pos).normalize(); lookQuat(this.s.seat.dirGlobal(this.look(V()), V()), up, quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.speed = 0; pose.grounded = true; pose.vy = 0; return this.out; }
  off() { const t = this.done ? this.to : this.s.side; return this.s.landing(t); }
  stuck() { return this.done || this.s.v < 0.1 && (this.s.way < 0.01 || this.s.way > 0.99) ? null : 'It is a long way down'; }
  taken(by: boolean) { if (!by) { this.dial?.dispose(); this.dial = null; if (!this.done) { this.done = true; this.s.way = this.s.side; this.s.v = 0; this.s.ride = null; } } }
  prompts(): [string, string][] { return this.mine ? [['W S', 'Go and brake'], ['V', 'Look from outside']] : [['V', 'Look from outside']]; }
  gauges() { return null; }
}

class Ward implements Layer {
  private sky: Sky | null = null; private mid: V3 | null = null; private spots: ReturnType<typeof plotSpot>[] = []; private L: CityLayout | null = null;
  constructor(private body: PlanetBody, c: Ctx) { letFlats(c, body); const T = body.terrain; if (!T) return; const L = (this.L = new CityLayout(T, 'iron')); this.spots = ['terraces', 'stalks', 'hotel'].map((id) => plotSpot(T, L, id)); this.mid = this.spots[0]?.dir ?? null; }
  update(dt: number, c: Ctx) { const [t, s, h] = this.spots; if (!this.mid || !t || !s || !h || !this.L) return; const R = this.body.def.radius, l = c.near.length(), d = this.mid.distanceTo(V().copy(c.near).divideScalar(l)) * R, out = l - R > 2500 || d > 1900; if (out) { if (this.sky && !this.sky.ride) { this.sky.dispose(); this.sky = null; } return; } if (!this.sky) { if (d > 1700) return; this.sky = new Sky(this.body, c, this.L, t, s, h); skies.set(this.body, this.sky); return; } this.sky.update(dt, c); }
  acts() { return this.sky?.acts() ?? []; } sights() { return this.sky?.sights() ?? []; } collide(p: V3, r: number) { this.sky?.collide?.(p, r); }
  dispose() { this.sky?.dispose(); this.sky = null; }
}
export const layer = (body: PlanetBody, c: Ctx): Layer => new Ward(body, c);
