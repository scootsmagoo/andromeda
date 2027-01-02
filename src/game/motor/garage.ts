import * as THREE from 'three';
import { clamp, smoothstep } from '../../core/math';
import type { PlanetBody } from '../../render/planet';
import { HORNS, PAINTS, coatOf, freshMotor, mendMotor, mendPrice, seedOf, take, tuneOf, type MotorSave, type Owned } from '../../universe/capital/motor/garage';
import { hullOf } from '../../universe/vans';
import type { Ctx, Layer, Sight } from '../field';
import type { Car } from '../pileup';
import { Rover } from '../rover';
import { Engine } from './engine';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V();
/** Seconds of holding L before it asks which, and how long a vehicle takes to come down. */
const HOLD = 0.32, FALL = 3.6;
const mended = new WeakSet<object>();
/** The garage as it is in the save. Everybody who sells, mends, races or bets goes by this one. */
export function motorOf(c: Pick<Ctx, 'bag'>): MotorSave { const x = c.bag<MotorSave>('prime-motor', freshMotor); if (!mended.has(x)) { mendMotor(x); mended.add(x); } return x; }

/** The player's own vehicles, wherever there are streets: L brings whichever was chosen last (the rover, until something else is), L held down asks which. One of them is out at a time. */
export class Garage implements Layer {
  static here: Garage | null = null;
  /** The one that is out, and its papers. */ car: Car | null = null; of: Owned | null = null;
  private down = -1; private drop: { to: V3; fwd: V3; t: number; quiet: boolean } | null = null; private engine: Engine; private kept = 0; private beam: PlanetBody['lamps'][number] = { pos: V(), rgb: [1, 0.9, 0.7], reach: 16 }; private was: object | null = null;
  constructor(private body: PlanetBody, private c: Ctx) { this.engine = new Engine(c.audio); Garage.here = this; Rover.instead = this.instead; Rover.other = this.other; }
  get save() { return motorOf(this.c); }
  /** L went down on foot. */
  private instead = (r: Rover) => { this.rover = r; const x = this.save; if (!x.own.length) return false; this.down = 0; return true; };
  private rover: Rover | null = null;
  private other = () => { const x = this.save; return this.c.city?.traffic ? x.own.find((q) => q.id === x.pick)?.name.replace(/^The /, '') ?? null : null; };

  update(dt: number, c: Ctx) {
    this.c = c; if (c.city !== this.was) { this.was = c.city; this.car = this.of = null; this.drop = null; }
    if (this.down >= 0) { if (!c.input.held('KeyL')) { this.down = -1; const x = this.save, o = x.own.find((q) => q.id === x.pick); if (o) this.call(o); else this.fetch(); } else if ((this.down += dt) > HOLD) { this.down = -1; if (c.free) this.ask(); } }
    this.fall(dt); const k = this.car, o = this.of;
    if (k && o && !c.cars.pile.cars.includes(k)) { if (k.blown || k.hp <= 0) this.lost(o); this.car = this.of = null; }
    const mine = !!k && !!o && c.cars.at === k; this.shine(mine && !!o && o.lamps > 0, k, o);
    if (!k || !o || !mine) { this.engine.run(null); if (k && o && (this.kept -= dt) < 0) { this.kept = 2; this.note(k, o); } return; }
    const v = c.cars.speed; this.engine.run(o.note, v / 60, c.input.held('KeyW', 'Space') ? 1 : 0.2);
    if (c.input.pressed('KeyH') && !c.talk.isOpen) { this.engine.horn(o.horn); }
    if ((this.kept -= dt) < 0) { this.kept = 2; this.note(k, o); }
  }
  /** Writes down how it is holding up. */
  private note(k: Car, o: Owned) { const d = k.dents, hp = Math.max(0, Math.round(k.hp)), q = [d.front, d.rear, d.left, d.right, d.burnt].map((v) => Math.round(clamp(v, 0, 1) * 100)); if (hp === o.hp && q.every((v, i) => v === o.d[i])) return; o.hp = hp; o.d = q; this.c.keep(); if (k.blown || hp <= 0) this.lost(o); }
  private lost(o: Owned) { if (o.hp <= 0 && this.of !== o) return; o.hp = 0; if (this.of === o) this.of = this.car = null; this.c.keep(); this.c.say(`${o.name} is a wreck`, 'It has been towed to your garage. Hold L to have it mended and sent.', true); }

  /** Everything about it, put onto a car that stands for it. */
  dress(k: Car, o: Owned) { k.label = o.name; k.coat = coatOf(o.a, o.b); k.tune = tuneOf(o); k.hp = Math.max(8, o.hp); k.keys = [['H', 'Horn']]; const [f, r, l, e, n] = o.d as [number, number, number, number, number]; Object.assign(k.dents, { front: f / 100, rear: r / 100, left: l / 100, right: e / 100, burnt: n / 100 }); }
  /** After something has been done to it while it stands there. */
  redo(o: Owned) { if (this.of === o && this.car) this.dress(this.car, o); this.c.keep(); }

  /** Brings one down beside the player, or to a place. */
  call(o: Owned, at?: { pos: V3; fwd: V3 }, quiet = false): boolean {
    const c = this.c, w = c.walker; if (!w?.on.body || !c.feet) return false; const x = this.save; x.pick = o.id;
    if (!c.city?.traffic) { c.say(`${o.name} only comes where there are streets`, 'Here the rover is the better idea.'); x.pick = 0; c.keep(); this.fetch(); x.pick = o.id; return false; }
    if (this.of === o && this.car && this.car.pos.distanceTo(c.feet) < 20) { c.say(`${o.name} is right here`, 'Press E beside it to get in.'); return true; }
    if (o.hp <= 0) { this.ask(); return false; }
    const spot = at ?? this.clearing(); if (!spot) { c.say(`No room for ${o.name} here`, 'Walk to a street or an open square and press L again.', true); return false; }
    this.away(); const k = c.cars.bring(w.on, c.city, spot.pos, spot.fwd, seedOf(o)); this.dress(k, o); this.car = k; this.of = o; k.on = 1;
    this.drop = { to: spot.pos.clone(), fwd: spot.fwd.clone(), t: 0, quiet }; if (!quiet) { c.say(`${o.name} is on its way`, 'Press E beside it to get in. Hold L to choose another.'); c.audio.whoosh(0.5); } c.keep(); return true;
  }
  /** Takes whichever is out off the street again. */
  away() { const k = this.car; if (k && this.of) { this.note(k, this.of); if (k !== this.c.cars.at && this.c.cars.pile.cars.includes(k)) this.c.cars.send(k); } this.car = this.of = null; this.drop = null; }
  private fall(dt: number) {
    const D = this.drop, k = this.car; if (!D || !k) return; if (this.c.cars.at === k || !this.c.cars.pile.cars.includes(k)) { this.drop = null; return; }
    D.t += dt; const t = Math.min(1, D.t / FALL), e = 1 - (1 - t) ** 2.6, P = this.c.cars.pile.patch, up = a.copy(D.to).normalize(), h = (1 - e) * 46, p = b.copy(D.to).addScaledVector(up, h).addScaledVector(D.fwd, -(1 - e) * 60), q = k.body; k.pos.copy(p); k.fwd.copy(D.fwd);
    const o = P.to(p, V()), f = P.dir(D.fwd, V()); q.kin = true; q.place(o.x, o.y + hullOf(k.seed).mid, o.z); q.face(f.x, f.z); q.vx = q.vy = q.vz = 0; q.awake = true; k.nose = -0.16 * (1 - smoothstep(0.4, 1, t));
    if (t >= 1) { q.kin = false; q.upright = true; q.wake(); k.nose = 0; k.on = 0; this.drop = null; this.c.audio.land(0.5); }
  }
  /** Somewhere near with room for it, in front if possible. Planet axes. */
  clearing(): { pos: V3; fwd: V3 } | null {
    const c = this.c, w = c.walker; if (!w || !c.feet) return null; const on = w.on, up = V().copy(c.feet).normalize(), F = V().copy(w.facing).addScaledVector(up, -w.facing.dot(up)).normalize(), X = V().crossVectors(F, up), R = this.body.def.radius, h0 = on.height(c.feet);
    for (const r of [7, 10, 14, 19, 26]) for (let i = 0; i < 11; i++) {
      const t = ((i + 1) >> 1) * (i & 1 ? 0.55 : -0.55), p = V().copy(c.feet).addScaledVector(F, Math.cos(t) * r).addScaledVector(X, Math.sin(t) * r), f = on.floor(p.clone().addScaledVector(up, 1)); if (Math.abs(f - h0) > 1.6) continue; p.setLength(R + f + 0.1);
      let free = true; for (const q of [0, 2.6, -2.6, 5, -5]) for (const y of [0.9, 4, 12]) { const z = V().copy(p).addScaledVector(X, q * 0.9).addScaledVector(up, y); if (on.blocked(z) || on.ceiling?.(z) < f + 12) free = false; const m = z.clone(); on.collide(m, 1.2); if (m.distanceToSquared(z) > 0.01) free = false; }
      if (!free) continue; for (const k of c.cars.pile.cars) if (k.pos.distanceToSquared(p) < 30) free = false; c.city?.traffic?.each(p, 5.5, c.time, 1, () => { free = false; });
      if (free) return { pos: p, fwd: V().copy(X) };
    }
    return null;
  }
  /** The rover, as if nobody had been asked. */
  private fetch() { this.rover?.call(); }

  /** Which one shall it be. */
  ask() {
    const c = this.c, x = this.save, shut = () => c.talk.close(), streets = !!c.city?.traffic;
    c.talk.open({ name: 'Your garage', title: 'by radio', radio: true, line: 'Which one shall we send? It will be the one L brings from now on.', options: [
      ...x.own.map((o) => { const cost = o.hp <= 0 ? mendPrice(o) + 60 : 0, out = this.of === o && this.car; return { label: o.name, note: o.hp <= 0 ? `Wrecked. Mend and send for ${cost} credits` : `${PAINTS[o.a]!.name}, ${o.hp >= 95 ? 'in good order' : o.hp >= 60 ? 'knocked about' : 'badly damaged'}${out ? ', out on the street' : ''}`, off: !streets ? 'Only where there are streets' : c.deals.p.credits < cost ? `Needs ${cost} credits` : undefined, pick: () => { shut(); if (cost) { c.deals.earn(-cost); o.hp = 100; o.d = [0, 0, 0, 0, 0]; c.audio.coin(); } this.call(o); } }; }),
      { label: 'The rover', note: 'From the ship, for country without roads', pick: () => { shut(); x.pick = 0; c.keep(); this.fetch(); } }, { label: 'None of them just now', pick: shut }] });
  }
  /** Buys, wins or is given one. */
  gain(o: Omit<Owned, 'id'>): Owned | null { const q = take(this.save, o); if (q) this.c.keep(); return q; }
  lose(o: Owned) { if (this.of === o) this.away(); const x = this.save; x.own = x.own.filter((q) => q !== o); if (x.pick === o.id) x.pick = x.own[0]?.id ?? 0; this.c.keep(); }
  horn(k: number) { this.engine.horn(k % HORNS.length); }
  listen(k: number | null) { this.engine.run(k, 0.25, 0.7); }

  /** Better lamps really do light the road. */
  private shine(on: boolean, k: Car | null, o: Owned | null) {
    const L = this.body.lamps, i = L.indexOf(this.beam); if (!on || !k || !o) { if (i >= 0) L.splice(i, 1); return; } const up = a.copy(k.pos).normalize(), dark = b.copy(up).applyQuaternion(this.body.quat).dot(this.body.sunDir) < 0.1; if (!dark) { if (i >= 0) L.splice(i, 1); return; }
    const p = 0.5 + 0.35 * o.lamps; this.beam.rgb = [p, p * 0.92, p * 0.74]; this.beam.reach = 12 + 5 * o.lamps; this.beam.pos.copy(k.pos).addScaledVector(k.fwd, 7 + o.lamps * 2).addScaledVector(up, 1.6); if (i < 0) L.push(this.beam);
  }
  sights(feet: V3): Sight[] { const k = this.car, o = this.of; if (!k || !o || this.c.cars.at === k) return []; const d = k.pos.distanceTo(feet); if (d < 9 || d > 900) return []; return [{ key: 'motor-mine', pos: a.copy(k.pos).addScaledVector(b.copy(k.pos).normalize(), 3).clone(), label: o.name, sub: `${Math.round(d / 5) * 5} m`, css: '#ffd27a' }]; }
  dispose() { this.shine(false, null, null); this.engine.hush(); if (Garage.here === this) Garage.here = null; if (Rover.instead === this.instead) Rover.instead = null; if (Rover.other === this.other) Rover.other = () => null; if (this.car && this.of) this.note(this.car, this.of); }
}
