import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import { Fire } from '../../../render/capital/launch-fire';
import { SEATS, SHIP, promenade, settler } from '../../../render/capital/launch-ship';
import type { PlanetBody } from '../../../render/planet';
import { openMaterial } from '../../../render/openkit';
import { Seat } from '../../../render/seat';
import { Kit, hullUniforms, livery } from '../../../render/stationkit';
import { PAD } from '../../../universe/capital/launch/forms';
import { COUNT, GONE, PERIOD, SHUT, SIREN, poseAt, type Pose, type Stage } from '../../../universe/capital/launch/timetable';
import type { Ctx, Layer, Sight } from '../../field';
import { rollOf } from '../../steads/roll';
import { Ascent } from './ascent';
import { nextLaunch, port, tell, type Next } from './hook';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();
export interface Aloft { mount: Ascent; /** Off the line, metres, and how far it leans for it. */ x: number; z: number; /** Seconds of ascent, once the engines are out as well. */ s: number }

/** How high the pad stands. The gantry may be built before the port has settled, and has to come to the same height by itself. */
export const padBase = (S: Seat) => { let top = -1e9; for (let i = 0; i < 24; i++) top = Math.max(top, S.ground(PAD.x + Math.cos(i) * 24, PAD.z + Math.sin(i) * 24)); return top + PAD.top; };
/** The ships themselves, and what goes with them: there all the time anybody is on or over Venar Prime, so that one can be seen going up from the other end of the city, and from orbit. */
export class Port implements Layer {
  static here: Port | null = null; seat: Seat | null = null; next!: Next; private ship = new THREE.Group(); private hull: THREE.Mesh | null = null; cabin: THREE.Group | null = null; private fire: Fire | null = null; private bin: { dispose(): void }[] = []; private pose: Pose = poseAt(-999, false); private was: Stage | null = null; private heard = 0; private glare: PlanetBody['lamps'] = []; private blaze: PlanetBody['lamps'][number] = { pos: V(), rgb: [0, 0, 0], reach: 700 }; private u: ReturnType<typeof hullUniforms> | null = null; private counted = 99; /** Somebody of ours is on it. */ rider: Aloft | null = null; /** Patch metres to the player. */ far = 1e9; base = 0; private gap = V(); private n = 0;
  constructor(readonly body: PlanetBody, public c: Ctx) { Port.here = this; port.board = () => this.board(false); this.next = nextLaunch(c); }
  /** Once the plots are known: everything is measured from the pad. */
  private settle(c: Ctx) {
    const s = rollOf(this.body).all?.find((q) => q.id === 'swardgantry'); if (!s) { rollOf(this.body).step(); return; }
    this.seat = new Seat(this.body, s.dir, s.h, s.turn); this.base = padBase(this.seat);
    const k = new Kit(), L = livery(null), u = (this.u = hullUniforms(c.world.tex.detail, { ...L, patch: 0.06 }, null)), mat = openMaterial(this.body.lit, u, { value: new THREE.Vector4(0, 0, 0, 0) }); settler(k, c.world.thrifty ? 36 : 56); const g = k.build(); this.hull = new THREE.Mesh(g, mat); this.hull.castShadow = this.hull.receiveShadow = true; this.ship.add(this.hull); this.bin.push(g, mat);
    const q = new Kit(); promenade(q); const cg = q.build(), cm = new THREE.Mesh(cg, mat); this.cabin = new THREE.Group(); this.cabin.add(cm); this.cabin.visible = false; this.cabin.position.set(SHIP.cabin, SHIP.deck, 0); this.cabin.rotation.y = Math.PI / 2; this.ship.add(this.cabin); this.bin.push(cg);
    for (const i of [0, 1, 2]) { const n = new Kit(); if (i === 2) { n.mat([0.02, 0.02, 0.025]).box(0, -0.36, 0.03, 0.74, 0.74, 0.03, 0.01); n.mat([0.55, 0.36, 0.12]).box(0, -0.4, 0.05, 0.82, 0.82, 0.03, 0.02); n.glow([0.5, 1, 0.7], 0.7); for (const e of [-1, 1]) { n.box(e * 0.1, -0.1, 0.005, 0.008, 0.2, 0.01); n.box(0, e * 0.1, 0.005, 0.2, 0.008, 0.01); } } else n.glow([1, 0.6, 0.2], 2.5).box(0, i ? -0.006 : -0.33, 0, i ? 0.66 : 0.012, i ? 0.012 : 0.66, 0.01); const ng = n.build(), m = new THREE.Mesh(ng, mat); m.visible = false; const at = new THREE.Group(); at.position.set(SEATS[4]![0], 0.02, SEATS[4]![1] + 1.15); at.add(m); this.cabin.add(at); this.cross.push(m); this.bin.push(ng); }
    this.body.group.add(this.ship); this.fire = new Fire(c.world, this.body, this.seat.global(PAD.x, this.base, PAD.z, V()), this.seat.quat);
  }
  /** The foot of the ship, patch metres, for whoever stands about and looks. */ readonly foot = V(); get up() { return this.pose.h; } get burn() { return this.pose.burn; } get on() { return this.pose.on; } get lean() { return this.pose.tip; } get clock() { return -this.next.wait; }
  /** Turns the ship’s own axes into the planet’s. */ readonly quat = new THREE.Quaternion();
  spot(x: number, y: number, z: number, out: V3): V3 { return out.set(x, y, z).applyQuaternion(this.quat).add(this.ship.position); }
  update(dt: number, c: Ctx) {
    this.c = c; if (!this.seat) { this.settle(c); if (!this.seat) return; } const S = this.seat, R = this.rider; if (!R && --this.n < 0) { this.n = 12; this.next = nextLaunch(c); } const N = this.next; N.wait = N.at - c.time; const s = -N.wait;
    if (!R) { const due = nextLaunch(c); if (due.n !== N.n || due.home !== N.home) this.next = due; else this.next.stage = due.stage; }
    const P = poseAt(R ? Math.min(s, GONE) : -this.next.wait, this.next.home, this.pose), t = this.next.home ? this.next.wait : -this.next.wait; if (R) { R.s = s; if (s > GONE) { P.burn = Math.max(0, 1 - (s - GONE) * 1.5); P.h += Math.min(900, (s - GONE) * 24); P.x += (s - GONE) * 60; P.tip += Math.min(0.5, (s - GONE) * 0.012); } P.on = true; }
    const ox = R ? R.x : 0, oz = R ? R.z : 0; this.foot.set(PAD.x + P.x + ox, this.base + P.h, PAD.z + oz); this.ship.visible = P.on && !(c.room && c.room !== null); S.global(this.foot.x, this.foot.y, this.foot.z, this.ship.position); this.quat.copy(S.quat).multiply(QZ.setFromAxisAngle(Z, -P.tip - ox * 0.0016)).multiply(QX.setFromAxisAngle(X, oz * 0.0016)); this.ship.quaternion.copy(this.quat);
    if (this.hull) this.hull.visible = !(R && R.mount.inside); if (this.cabin) this.cabin.visible = !!(R && R.mount.inside);
    const dim = clamp(1.5 * (0.6 / c.world.pipe.exposure) ** 1.45, 0.16, 1.6); if (this.u) { (this.u.uDim!.value as THREE.Color).setScalar(dim); this.u.uTime!.value = c.time % 3600; }
    this.fire!.update(Math.min(t, 400), this.next.home ? -1 : 1, FOOT.set(P.x + ox, P.h, oz), P.tip, P.burn, c.time, dim); S.local(c.near, a); this.gap.copy(a).sub(this.foot); this.far = Math.hypot(a.x - PAD.x, a.z - PAD.z); this.light(P, dim); this.sound(dt, P);
    const st = this.next.stage; if (st !== this.was) { if (this.was && ((st === 'away' && !this.next.home) || (this.was === 'landing' && st !== 'empty'))) { tell({ ...this.next }); if (this.far < 2600 && !c.room) { c.audio.boom(200, clamp(1 - this.far / 2600, 0.15, 1)); } } this.words(st); this.was = st; }
    R?.mount.after(dt); this.tender?.after(dt); const q = R?.mount.needles ?? null; this.cross.forEach((m, i) => { m.visible = !!q && !!R?.mount.inside; if (q) m.position.set(i ? 0 : clamp(q[0], -1, 1) * 0.3, 1 + (i ? clamp(q[1], -1, 1) * 0.3 : 0), i < 2 ? -0.02 : 0); });
  }
  /** It lights what is round it, for as long as that is anywhere near. */
  private light(P: Pose, dim: number) {
    const B = this.body, lit = P.burn > 0.02 && P.h < 1500; if (!lit) { if (B.lamps === this.glare) B.lamps = []; return; } if (B.lamps !== this.glare) this.glare = [this.blaze, ...B.lamps.slice(0, 9)], B.lamps = this.glare; B.dim = dim;
    this.seat!.global(this.foot.x, this.foot.y + 8 - Math.min(30, P.h * 0.5), this.foot.z, this.blaze.pos); const k = P.burn * (1700 + P.h * 9) * (0.9 + 0.1 * Math.sin(this.c.time * 27)); this.blaze.rgb = [k, k * 0.52, k * 0.2]; this.blaze.reach = 420 + P.h * 1.3;
  }
  private sound(dt: number, P: Pose) {
    const c = this.c, d = this.gap.length(), near = this.rider ? 0.8 : clamp(1.05 - d / 2400, 0, 1) * (c.room ? 0.35 : 1), t = -this.next.wait; if (near <= 0) return;
    if (P.burn > 0.05 && P.on) { const k = P.burn * near ** 2; c.shake(Math.min(0.5, k * (this.rider ? 0.32 : 1.1)) * dt * 5); if ((this.heard -= dt) < 0) { this.heard = 2.6; c.audio.rumble(60, clamp(near * P.burn * 1.1, 0, 1), 'roar'); } } else this.heard = 0;
    if (!this.next.home && t > COUNT && t < 0) { const n = Math.ceil(-t); if (n !== this.counted) { this.counted = n; if (near > 0.5) c.audio.chime(n > 3 ? 72 : 79, near * 0.8, n === 1 ? 1.2 : 0.3); } } else this.counted = 99;
  }
  /** What the loudspeakers say. */
  private words(st: Stage) {
    const c = this.c, N = this.next; if (this.far > 700 && !this.rider) return; const say = (l: string) => c.shout('The loudspeakers', l); if (c.talk.isOpen || c.room) return;
    if (st === 'siren') { c.audio.siren(1); say(`The ${N.ship} for ${N.bound.name}. The ${N.ship} for ${N.bound.name}. Will those who are going please be gone.`); } else if (st === 'shut') say('Doors closed. Please stand behind the fence. The fence is where you think it is.'); else if (st === 'count') c.audio.siren(0.8);
    else if (st === 'raising' && !N.home) say(`Now rising: the ${N.ship}, for ${N.bound.name}. Room for eight thousand.`); else if (st === 'landing') { c.audio.siren(1); say(`The ${N.ship} is coming home. Please stand behind the fence, and then do not.`); }
  }
  /** Takes a seat on the next one. `pilot`: in the left-hand chair. */
  board(pilot: boolean): boolean {
    const c = this.c, N = (this.next = nextLaunch(c)), s = -N.wait; if (this.rider || N.home || !this.seat) return false; if (!(s > SIREN - 140 && s < SHUT + 6)) return false; const m = new Ascent(this, pilot), R: Aloft = { mount: m, x: 0, z: 0, s }; this.rider = R; if (!c.ride(m)) { this.rider = null; return false; } return true;
  }
  /** The ship goes on without them, and they come down in the tender. */ release() { this.tender = this.rider?.mount ?? null; this.rider = null; this.next = nextLaunch(this.c); } private tender: Ascent | null = null; private cross: THREE.Mesh[] = [];
  /** The rider is off it, one way or another. */ done() { this.rider = this.tender = null; this.next = nextLaunch(this.c); }
  sights(): Sight[] { return []; }
  listed() { return []; }
  dispose() { if (Port.here === this) { Port.here = null; port.board = null; } if (this.body.lamps === this.glare) this.body.lamps = []; this.fire?.dispose(); this.ship.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
const Z = V(0, 0, 1), X = V(1, 0, 0), QZ = new THREE.Quaternion(), QX = new THREE.Quaternion(), FOOT = V(); void damp; void PERIOD;
