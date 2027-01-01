import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { cross } from '../../../universe/capital/lowlights/crossings';
import { corner, metropole, wardOf } from '../../../universe/capital';
import type { CityLayout } from '../../../universe/citylayout';
import { STREET } from '../../../universe/capital/lowlights/words';
import { AMBER, CREAM, PINK, RED, TEAL, VIOLET } from '../../../universe/capital/lowlights/forms';
import type { Site } from '../../../universe/sites';
import type { PlanetBody } from '../../../render/planet';
import { thingMat } from '../../../render/things';
import { Kit, K, livery } from '../../../render/stationkit';
import { NeonWall, type Icon, type Neon } from '../../../render/capital/lowlights-neon';
import { FACTIONS } from '../../../universe/civ';
import { OpenPlace, type Soul } from '../../places/open';
import type { WorldLayer } from '../../steads/kit';
import type { Act, Ctx, Layer, Sight } from '../../field';
import { reignOf } from '../reign';
import { low } from './den';
import { Pit } from './voice';
import { TAIL } from './tail';
import { DOES, PATROL, Papers, darkAt, doorway, dressed, newspaper, type Do } from './watch';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();
/** What may be over a crossing: two posts, a wire, and a promise. No two of them the same. */
const OVER: readonly { t: string; icon: Icon; c: Rgb }[] = [{ t: 'The Crooked Mile', icon: 'arrow', c: PINK }, { t: 'Open late', icon: 'moon', c: VIOLET }, { t: 'This way down', icon: 'arrow', c: RED }, { t: 'Songs and soup', icon: 'note', c: AMBER }, { t: 'Nobody’s', icon: 'mask', c: TEAL }, { t: 'Hats minded', icon: 'hat', c: CREAM }, { t: 'The Last Tram', icon: 'lamp', c: AMBER }, { t: 'Dancing, upstairs', icon: 'fan', c: PINK }, { t: 'Fortunes', icon: 'eye', c: VIOLET }, { t: 'Cocktails', icon: 'cup', c: RED }, { t: 'Gloves, singly', icon: 'glove', c: TEAL }, { t: 'Lodgings', icon: 'glass', c: AMBER }];
type Scene = 'choir' | 'row' | 'tout' | 'busker' | 'steps' | 'chess';
const SCENES: readonly Scene[] = ['choir', 'tout', 'row', 'busker', 'steps', 'chess'];
const SAY: Record<Scene, readonly string[]> = {
  choir: ['Straight ahead, straight ahead, and we fell in the POND!', 'We know the right words as well. They’re the wrong ones.', 'Somebody start it higher. I can’t get under it.'], row: ['It was MY taxi!', 'You got in it, and it was a skip!', 'Well, it went downhill, didn’t it?'], tout: ['This door? It’s a cupboard. But it’s a very good cupboard, and there’s a band.', 'Two for one. No, three for one. How many of you are there?'],
  busker: ['I only know the one song, and I’m not allowed to play it. So I play the gaps.', 'Anything in the hat is fine. Not buttons. All right, buttons.'], steps: ['Have you got the time? No, the nice sort.', 'I’m not lost. I know where I am. It’s the rest of it that’s wrong.', 'We’re giving him ten minutes. He’s been in there since spring.'], chess: ['Shh. He’s got a bishop up his sleeve.', 'Your move. It’s been your move since nine.'],
};

/** One crossing of the ward: a sign over the road, a doorway with a curtain on the corner, steam, and whoever has got as far as here. */
class Crossing extends OpenPlace {
  protected override most = 9; private neon: NeonWall | null = null; private papers: Papers; private pit: Pit; private n = 0; readonly scene: Scene; dark = 0; private crew: { s: Soul; do: Do | null; night: boolean }[] = []; private label: string; private moved = false;
  constructor(site: Site, body: PlanetBody, c: Ctx, readonly i: number) {
    super(site, body, c, livery(body.def.folk != null ? FACTIONS[body.def.folk] : null)); const r = new Rng(site.seed), k = new Kit(), o = OVER[i % OVER.length]!, w = this.scene = SCENES[i % SCENES.length]!; this.label = o.t; this.pit = new Pit(c); this.papers = new Papers(() => this.mesh(newspaper(), undefined, this.many()), 7);
    // The two roads meet at 0, 0. Kerbs are seven metres out and walls eleven, so there are four metres of pavement to be on.
    const g = this.ground, post = (x: number, z: number, h: number) => k.at(x, g(x, z), z, () => { k.mat([0.06, 0.055, 0.06]).lathe([[0.3, 0], [0.26, 0.3], [0.1, 0.4], [0.07, h]], 10); k.glow(o.c, 3).ball(0, h + 0.1, 0, 0.13, 8); }), C = 8.7, H = 8.4, ZP = 8.3, sgn: Neon[] = [];
    post(-C, ZP, H); post(C, ZP, H); k.mat([0.05, 0.05, 0.05]); const gy = g(0, ZP), sag = (x: number, s: number) => gy + H - s * (1 - (x / C) ** 2); for (const s of [0.5, 3.1]) for (let j = 0; j < 12; j++) { const x0 = -C + (j * 2 * C) / 12, x1 = x0 + (2 * C) / 12; k.rod([x0, sag(x0, s), ZP], [x1, sag(x1, s), ZP], 0.022, 4); } sgn.push({ t: o.t, x: 0, y: gy + H - 1.75, z: ZP, hw: Math.min(5, o.t.length * 0.42), hh: 0.95, a: 0, c: o.c, run: 20, bad: i % 4 === 2 ? 0.5 : 0 }, { icon: o.icon, x: -6.5, y: gy + H - 1.5, z: ZP, hw: 1, hh: 1, a: 0, c: i % 2 ? AMBER : PINK, beat: 0.6, run: 15 }, { icon: o.icon, x: 6.5, y: gy + H - 1.5, z: ZP, hw: 1, hh: 1, a: 0, c: i % 2 ? AMBER : PINK, beat: 0.6, run: 15 });
    // A kiosk of a doorway on one corner, all front, with a stair going down behind the curtain.
    const q = i % 2 ? 1 : -1, dx = q * 15, dz = 10.75, da = Math.PI, dy = g(dx, dz); k.mat([0.1, 0.045, 0.055]).box(dx, dy, dz + 0.35, 2.9, 3.4, 0.5, 0.05); doorway(k, dx, dy, dz, da, i % 3 ? AMBER : PINK, i % 2 ? [0.3, 0.02, 0.05] : [0.16, 0.03, 0.2], 1.5, 2.5); this.S.box({ x: dx, z: dz + 0.35, r: 0, hx: 1.45, hz: 0.3, y0: dy - 1, y1: dy + 3.6 }); this.lamps.push({ x: dx + Math.sin(da) * 1.8, y: dy + 2.6, z: dz + Math.cos(da) * 1.8, c: AMBER, p: 4, r: 9, far: true }, { x: 0, y: gy + 5, z: ZP, c: o.c, p: 7, r: 17, far: true });
    for (const [x, z] of [[-q * 9.5, -9.2], [q * 2.5, 4]] as const) this.fires.push({ x, y: g(x, z), z, size: 0, smoke: 1, steam: true }); k.mat([0.05, 0.05, 0.055]).at(q * 2.5, g(q * 2.5, 4) + 0.02, 4, () => { for (let j = 0; j < 5; j++) k.box(-0.4 + j * 0.2, 0, 0, 0.1, 0.03, 0.9); });
    const who = (x: number, z: number, f: number, act: Do | null, night = true, o2: Partial<Soul> = {}) => { const s = this.add({ ...dressed(r), pos: V(x, g(x, z), z), face: V(Math.sin(f), 0, Math.cos(f)), act, curious: !act, ...o2 }); this.crew.push({ s, do: act, night }); return s; }, p = -q, ox = p * 14, oz = 9;
    who(dx + 1.5, dz - 0.9, da, DOES.guard, true, { cast: 3, cloth: [0.05, 0.05, 0.06] });
    if (w === 'choir') for (let j = 0; j < 4; j++) who(ox + (j - 1.5) * 1.12, oz, Math.PI, DOES.sway); else if (w === 'row') { who(ox, oz, p * -0.6, DOES.argue); who(ox - p * 1.5, oz + 0.3, p * 1.5, DOES.argue); who(ox - p * 0.4, oz + 1.5, Math.PI, DOES.guard); } else if (w === 'tout') { who(dx - 0.6, dz - 2.9, da, DOES.tout); for (let j = 0; j < 3; j++) who(dx - 2.1 - j * 0.95, dz - 0.8, Math.PI / 2, DOES.queue); } else if (w === 'busker') { who(ox, oz + 1.2, Math.PI, DOES.play); who(ox - p * 2, oz - 0.4, p * 0.9, DOES.queue); who(ox + p * 1.3, oz - 0.9, p * -0.6, null); k.mat([0.05, 0.04, 0.05], K.leaf).at(ox, g(ox, oz), oz + 0.1, () => k.lathe([[0.2, 0.1], [0.12, 0.1], [0.12, 0], [0, 0]], 12)); } else { const t = w === 'chess'; if (t) { k.at(ox, g(ox, oz), oz, () => { k.mat([0.15, 0.08, 0.04]).box(0, 0, 0, 0.5, 0.72, 0.5, 0.02); k.mat([0.6, 0.56, 0.46]).box(0, 0.72, 0, 0.6, 0.03, 0.6, 0.01); for (const e of [-1, 1]) k.mat([0.15, 0.08, 0.04]).box(e * 0.95, 0, 0, 0.45, 0.46, 0.45, 0.02); }); who(ox - 0.95, oz, Math.PI / 2, DOES.slump); who(ox + 0.95, oz, -Math.PI / 2, DOES.slump); who(ox, oz + 1.2, Math.PI, DOES.queue); } else { who(ox, oz, p * -2, DOES.queue); who(ox + p * 0.9, oz + 0.7, p * -2.2, null); who(ox + p * 1.9, oz - 0.3, p * -1.7, DOES.read); } }
    who(p * 12, -9.3, 0.6, DOES.hose, false, { cloth: [0.16, 0.15, 0.13] }); who(-p * 11.5, 9.4, 2, DOES.sweep, false, { cloth: [0.16, 0.15, 0.13] });
    this.finish(k); this.later(() => { this.neon = new NeonWall(sgn, this.ground, c.world.lean < 1); this.group.add(this.neon.group); });
  }
  get free() { return !reignOf(this.c).flies('lowlights'); }
  tick(dt: number) {
    const c = this.c; this.dark = darkAt(a.copy(this.site.dir as unknown as THREE.Vector3).applyQuaternion(this.body.quat), this.body.sunDir); const night = this.dark > 0.3; if (this.neon) { this.neon.group.visible = !c.room; this.neon.update(c.time, 0.1 + 0.9 * this.dark * (0.35 + 0.65 * Math.min(1, (this.u.uDim!.value as THREE.Color).r)), this.dark); }
    let hush = false; if (PATROL.on) { this.seat.local(PATROL.at, a); hush = Math.hypot(a.x, a.z) < 42; } if (hush && !this.moved && night && this.far < 50) c.audio.rap('soft', 1, 0.5); this.moved = hush;
    const read: Soul[] = []; for (const q of this.crew) { q.s.gone = q.night !== night; if (q.s.gone) continue; const r = hush && q.night; q.s.act = r ? DOES.read : this.free && q.night && q.do === DOES.queue ? DOES.cheer : q.do; if (q.s.act === DOES.read) read.push(q.s); } this.papers.show(read);
    const want = night && !hush && !c.room ? Math.max(0, 1 - this.far / 40) * (this.scene === 'choir' ? 0.9 : 0.5) : 0; this.pit.vol += (want - this.pit.vol) * Math.min(1, dt * (hush ? 9 : 3)); if (want > 0.02) { this.pit.play(this.scene === 'choir' || this.free ? 'drunk' : this.scene === 'busker' ? 'tango' : 'lounge'); this.pit.tick(dt); } else if (this.pit.vol < 0.02) this.pit.play(null);
  }
  acts(feet: THREE.Vector3): Act[] { if (this.far > 30) return []; this.seat.local(feet, a); let best: Soul | null = null, d = 2.4; for (const q of this.crew) { if (q.s.gone) continue; const e = Math.hypot(q.s.pos.x - a.x, q.s.pos.z - a.z); if (e < d) { d = e; best = q.s; } } if (!best) return []; const s = best, hose = s.act === DOES.hose || s.act === DOES.sweep; return [this.act('say', s.pos.x, s.pos.y, s.pos.z, 2.5, 'Have a word', () => { const L = s.act === DOES.read && PATROL.on ? ['Not now. I am reading.', 'It says here that everything is fine.'] : hose ? STREET.day : this.free ? STREET.free : this.n % 3 === 2 ? STREET.his : SAY[this.scene]; c0(this.c, this.n); this.say({ name: hose ? 'Somebody with a broom' : 'Somebody in the street', title: this.label, at: this.seat.global(s.pos.x, 1, s.pos.z, V()) }, L[this.n++ % L.length]!, [], 'Goodnight'); })]; }
  override dispose() { this.neon?.dispose(); this.pit.dispose(); super.dispose(); }
}
const c0 = (c: Ctx, n: number) => { if (n % 2 === 0) c.audio.blip(); };

/** A police car at a walking pace, with two lamps, a stripe of his emblem and no noise in it at all. */
function carKit(): Kit {
  const k = new Kit(), body: Rgb = [0.05, 0.05, 0.06]; k.mat(body).loft([[[-0.95, 0.35, 2.5], [0.95, 0.35, 2.5], [0.95, 0.75, 2.5], [-0.95, 0.75, 2.5]], [[-1.05, 0.3, 1.5], [1.05, 0.3, 1.5], [1.05, 1.0, 1.5], [-1.05, 1.0, 1.5]], [[-1.05, 0.3, -2.2], [1.05, 0.3, -2.2], [1.05, 1.05, -2.2], [-1.05, 1.05, -2.2]], [[-0.95, 0.4, -2.6], [0.95, 0.4, -2.6], [0.95, 0.9, -2.6], [-0.95, 0.9, -2.6]]], { caps: true });
  k.mat([0.03, 0.035, 0.045], K.glass).box(0, 1.0, -0.35, 1.72, 0.62, 2.3, 0.16); k.mat(body).box(0, 1.6, -0.45, 1.6, 0.09, 1.8, 0.04); k.glow([1, 0.07, 0.05], 5).box(0, 1.7, -0.3, 1.1, 0.12, 0.22, 0.03); for (const s of [-1, 1]) { k.glow([1, 0.9, 0.7], 8).box(s * 0.66, 0.55, 2.5, 0.36, 0.14, 0.05, 0.02); k.glow([1, 0.05, 0.04], 3).box(s * 0.7, 0.7, -2.6, 0.3, 0.1, 0.04); k.mat([0.5, 0.06, 0.05]).box(s * 1.055, 0.72, -0.3, 0.02, 0.1, 3.4); k.mat([0.5, 0.36, 0.14]); for (let i = 0; i < 2; i++) for (const e of [-1, 1]) k.bar([s * 1.065, 0.62 + i * 0.1, 0.2 + e * 0.16], [s * 1.065, 0.74 + i * 0.1, 0.2], 0.025); k.mat([0.02, 0.02, 0.02]).box(s * 0.8, 0.05, 1.4, 0.3, 0.34, 0.9, 0.1); k.box(s * 0.8, 0.05, -1.6, 0.3, 0.34, 0.9, 0.1); } return k;
}

/** The streets between the plots. It is there on the whole planet, and asleep unless the player is in the ward or next to it. */
class Streets implements Layer {
  private up = new Map<number, Crossing>(); private wait = 0; private spots: { dir: THREE.Vector3; h: number; turn: number; i: number }[] | null = null; private near = V(); private car: THREE.Mesh | null = null; private carGeo: THREE.BufferGeometry | null = null; private leg = -1; private along = 0; private lamp: PlanetBody['lamps'][number]; private inside = false; private tailer: Tailer | null = null; private heard = false;
  constructor(private body: PlanetBody) { this.lamp = { pos: V(), rgb: [2.4, 1.5, 1.1], reach: 15 }; }
  private plan(L: CityLayout) { const M = metropole(L); if (!M) return (this.spots = []); const [x, y] = corner(M, 'lowlights'); return (this.spots = cross(L, M.face, x, y).map((q, i) => { const dir = V(...q.dir); return { dir, h: this.body.heightAt(dir), turn: q.turn, i }; })); }
  update(dt: number, c: Ctx) {
    for (const q of this.up.values()) q.update(dt, c); if (this.tailer) this.tailer.update(dt, c);
    const L = c.city?.layout; if ((this.wait -= dt) < 0) { this.wait = 0.7; this.near.copy(c.near); this.inside = !!L && !L.empty && (wardOf(L, this.near) === 'lowlights' || this.up.size > 0); if (!this.inside || !L) { if (!L) this.clear(); } else { const S = this.spots ?? this.plan(L), R = this.near.length(); for (const [i, q] of this.up) if (S[i]!.dir.angleTo(this.near) * R > 190) { q.dispose(); this.up.delete(i); } const most = c.world.lean < 1 ? 1 : 2; if (this.up.size < most && !c.room) { let best = -1, bd = 125; S.forEach((s, i) => { const e = s.dir.angleTo(this.near) * R; if (e < bd && !this.up.has(i)) { bd = e; best = i; } }); if (best >= 0) { const s = S[best]!; this.up.set(best, new Crossing({ id: `lowx${best}`, kind: 'outpost', seed: hash32(0x10e, best), name: OVER[best % OVER.length]!.t, hint: '', radius: 24, tier: 1, dir: s.dir, h: s.h, turn: s.turn } as unknown as Site, this.body, c, best)); } } } }
    this.patrol(dt, c); this.follow(c); this.dry(); if (!this.inside) return;
    // The ward is always a little wet after dark. Nobody has ever found out who does it.
    const d = darkAt(a.copy(c.near).normalize().applyQuaternion(this.body.quat), this.body.sunDir), W = this.body.lit.uWx.value; if (0.72 * d > W.x) W.x = this.wetted = 0.72 * d;
  }
  /** Round the block that the player is on, never faster than a man can fold a newspaper. */
  private patrol(dt: number, c: Ctx) {
    const on = this.inside && reignOf(c).flies('lowlights') && reignOf(c).his && !c.room && !!this.spots?.length; if (!on) { PATROL.on = false; if (this.car) this.car.visible = false; this.off(); return; } const S = this.spots!, R = this.near.length();
    if (!this.car) { this.carGeo = carKit().build(); this.car = new THREE.Mesh(this.carGeo, carMat(c, this.body)); this.car.castShadow = true; this.body.group.add(this.car); }
    const N = 8, xy = (i: number) => [i % N, Math.floor(i / N)] as const, id = (x: number, y: number) => y * N + x; if (this.leg < 0 || S[this.leg]!.dir.angleTo(c.near) * R > 420) { let best = 0, bd = 1e9; S.forEach((s, i) => { const e = Math.abs(s.dir.angleTo(c.near) * R - 150); if (e < bd) { bd = e; best = i; } }); this.leg = best; this.to = -1; this.along = 0; }
    if (this.to < 0) { const [x, y] = xy(this.leg), opts = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([p, q]) => [x + p, y + q] as const).filter(([p, q]) => p >= 0 && q >= 0 && p < N && q < N && id(p, q) !== this.from); opts.sort((p, q) => S[id(...p)]!.dir.angleTo(c.near) - S[id(...q)]!.dir.angleTo(c.near)); this.to = id(...(opts[Math.random() < 0.72 ? 0 : Math.min(1, opts.length - 1)] ?? [x, y])); this.along = 0; }
    const A = S[this.leg]!.dir, B = S[this.to]!.dir, len = Math.max(1, A.angleTo(B) * R); this.along += (dt * 4.6) / len; if (this.along >= 1) { this.from = this.leg; this.leg = this.to; this.to = -1; this.along = 0; return; }
    b.copy(B).sub(A); a.copy(A).lerp(B, this.along).normalize(); b.addScaledVector(a, -b.dot(a)).normalize(); const side = V().crossVectors(b, a).multiplyScalar(3.1 / R), up = a.add(side).normalize().clone(), h = this.body.heightAt(up); this.car.visible = true; this.car.position.copy(up).multiplyScalar(this.body.def.radius + h + 0.06); q0.makeBasis(V().crossVectors(up, b).normalize(), up, b); this.car.quaternion.setFromRotationMatrix(q0); PATROL.at.copy(this.car.position); PATROL.on = true;
    const e = this.car.position.distanceTo(c.near), L = this.body.lamps; this.lamp.pos.copy(this.car.position).addScaledVector(b, 5).addScaledVector(up, 1.4); if (e < 170 && !L.includes(this.lamp)) L.push(this.lamp); else if (e >= 190) this.off(); if (e < 34 && !this.heard) { this.heard = true; c.say('A police car', 'Everybody has found something to read'); } else if (e > 120) this.heard = false;
  }
  /** Takes back only what was put there, and only if the weather has not written over it since. */
  private dry() { const W = this.body.lit.uWx.value; if (this.wetted && W.x === this.wetted) W.x = 0; this.wetted = 0; } private wetted = 0;
  private to = -1; private from = -1; private off() { const L = this.body.lamps, i = L.indexOf(this.lamp); if (i >= 0) L.splice(i, 1); }
  /** The man in the moustache, when there is something to follow. */
  private follow(c: Ctx) { const s = low(c); if (!s.glove || !this.inside || !c.feet || c.room) { if (this.tailer && !c.room) { this.tailer.dispose(); this.tailer = null; TAIL.on = false; } return; } if (!this.tailer && c.walker) { const u = a.copy(c.feet).normalize().clone(); this.tailer = new Tailer({ id: 'lowtail', kind: 'outpost', seed: 4471, name: 'The man behind you', hint: '', radius: 20, tier: 1, dir: u, h: c.feet.length() - this.body.def.radius, turn: 0 } as unknown as Site, this.body, c); } }
  acts(feet: THREE.Vector3): Act[] { const o: Act[] = []; if (!this.up.size && !this.tailer) return o; for (const q of this.up.values()) o.push(...q.acts(feet)); if (this.tailer) o.push(...this.tailer.acts()); return o; }
  sights(feet: THREE.Vector3): Sight[] { if (!this.tailer) return []; return this.tailer.sights(feet); }
  collide(p: THREE.Vector3, r: number) { for (const q of this.up.values()) q.collide(p, r); }
  private clear() { for (const q of this.up.values()) q.dispose(); this.up.clear(); this.tailer?.dispose(); this.tailer = null; TAIL.on = false; }
  dispose() { this.clear(); this.off(); this.dry(); PATROL.on = false; if (this.car) { this.car.removeFromParent(); this.carGeo?.dispose(); this.car = null; } }
}
const q0 = new THREE.Matrix4();
const carMat = (c: Ctx, body: PlanetBody) => thingMat(c.world, body.lit).mat;

/** He keeps fifteen metres behind, and looks into a window whenever one turns round. There is not always a window. */
class Tailer extends OpenPlace {
  protected override most = 1; private man: Soul; private papers: Papers; private seen = 0;
  constructor(site: Site, body: PlanetBody, c: Ctx) { super(site, body, c, livery(null)); const r = new Rng(4471), w = c.walker!, back = this.seat.dirLocal(w.look, V()).multiplyScalar(-17); this.papers = new Papers(() => this.mesh(newspaper(), undefined, this.many()), 1); this.man = this.add({ ...dressed(r), cast: 4, hat: 0, cloth: [0.2, 0.18, 0.15], pos: V(back.x, this.ground(back.x, back.z), back.z), face: V(0, 0, 1), curious: false }); TAIL.on = true; TAIL.busy = 0; }
  tick(dt: number) {
    const m = this.man, d = Math.hypot(m.pos.x - this.me.x, m.pos.z - this.me.z), w = this.c.walker; TAIL.far = d; TAIL.busy = Math.max(0, TAIL.busy - dt); if (!w) return; const l = this.seat.dirLocal(w.look, V()), look = ((m.pos.x - this.me.x) * l.x + (m.pos.z - this.me.z) * l.z) / Math.max(0.1, d) > 0.75 && d < 30; this.seen += ((look ? 1 : 0) - this.seen) * Math.min(1, dt * 5);
    if (TAIL.busy > 0) { m.goal = null; m.act = (A, o, t) => { A.set([0.06, 1.56 + 0.02 * Math.sin(t * 9), -0.2, 1, -0.06, 1.56, -0.2, 1, 0, 0.1, 0, 0], o); }; m.face.set(m.pos.x - this.me.x, 0, m.pos.z - this.me.z).normalize(); this.papers.show([]); return; }
    if (this.seen > 0.5 || d < 11) { m.goal = null; m.act = DOES.read; m.face.set(l.z, 0, -l.x).normalize(); this.papers.show([m]); } else { m.act = null; this.papers.show([]); if (d > 15 && d < 75) { m.pace = d > 26 ? 3.4 : 1.7; m.goal = V(this.me.x, this.me.y, this.me.z); } else m.goal = null; } if (d > 75 && m.goal) m.goal = null;
  }
  acts(): Act[] { const m = this.man; return TAIL.busy > 0 ? [] : [this.act('tail', m.pos.x, m.pos.y, m.pos.z, 2.6, 'Say something to the man behind you', () => this.say({ name: 'The man behind you', title: 'Is reading', at: this.seat.global(m.pos.x, 1, m.pos.z, V()) }, 'I am not behind you. I am ahead of the man behind me.', [{ label: 'Your moustache is upside down', note: 'He will have to see to it', pick: () => { TAIL.busy = 55; this.c.talk.close(); this.c.shout('The man behind you', 'Is it? Oh no. Is it? Don’t look. DON’T LOOK.'); this.c.say('He is busy with his moustache', 'You have about a minute to get indoors'); } }, { label: 'Nice evening', pick: () => this.say({ name: 'The man behind you', title: 'Writes that down', at: null }, '“Nice... evening.” Is that E, V, E? Thank you.', [], 'Goodnight') }]))]; }
  sights(feet: THREE.Vector3): Sight[] { const m = this.man, p = this.seat.global(m.pos.x, m.pos.y + 2.1, m.pos.z, V()); return p.distanceTo(feet) < 45 ? [{ key: 'lowtail', pos: p, label: 'The man behind you', sub: TAIL.busy > 0 ? 'Seeing to his moustache' : this.seen > 0.5 ? 'Reading' : undefined }] : []; }
}
const layer: WorldLayer = { suits: (d) => !!d.prime, make: (body) => new Streets(body) };
export default layer;
