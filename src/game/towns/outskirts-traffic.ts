import * as THREE from 'three';
import { clamp, lerp, type Rgb } from '../../core/math';
import { hash32 } from '../../core/rng';
import type { AndroidPose } from '../../render/android';
import { K, Kit } from '../../render/stationkit';
import type { PlanetBody } from '../../render/planet';
import { ITEM } from '../../universe/items';
import { STEP, type Country, type Leg, type Lot } from '../../universe/outskirts';
import { WHEELS } from '../countryside';
import type { Act, Ctx } from '../field';
import { lookQuat } from '../flight';
import type { Footing } from '../footing';
import type { Blow, Quarry, Target } from '../munitions';
import type { Mount, Reins } from '../ride';
import { nameOf } from './outskirts-lot';

/** A few people on their way somewhere: haulers with somebody else's boxes, a bus between the towns, a farmer's pickup. They keep to the right, brake for whatever is on the road, stop for anybody who stands in it, and will take a passenger. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), X = V(), m4 = new THREE.Matrix4();

type Sort = 'hauler' | 'pickup' | 'bus';
/** Half its width and length, how high it is, and where the bed behind the cab lies: from its back end to `cab`, `bed` metres up. */
const FORM: Record<Sort, { hw: number; hl: number; h: number; cab: number; bed: number; axles: readonly number[]; fast: number; load: string }> = {
  hauler: { hw: 1.35, hl: 5, h: 3.5, cab: 2.1, bed: 1.25, axles: [3.5, -1.6, -3.4], fast: 15, load: 'Boxes for somebody else' }, pickup: { hw: 1.12, hl: 2.7, h: 2.15, cab: 0.1, bed: 0.98, axles: [1.7, -1.6], fast: 18, load: 'Feed, wire, a door' }, bus: { hw: 1.4, hl: 5.3, h: 3.45, cab: -5.3, bed: 3.4, axles: [3.4, -3], fast: 14, load: 'People' },
};
const WHEEL = 0.56, MOST = 5, FAR = 1500, NEAR = 520;

/** Nose towards +z, on its wheels, ground at nought. */
export function vehicle(kind: Sort, paint: Rgb, trim: Rgb): Kit {
  const k = new Kit(), F = FORM[kind], dark: Rgb = [0.05, 0.05, 0.055], steel: Rgb = [0.3, 0.3, 0.3], glass: Rgb = [0.02, 0.03, 0.035], { hw, hl } = F, lamps = (z: number, y: number) => { for (const e of [-1, 1]) { k.glow([1, 0.93, 0.78], 5).box(e * (hw - 0.3), y, z + 0.02, 0.32, 0.17, 0.06); k.glow([1, 0.08, 0.04], 3).box(e * (hw - 0.22), y + 0.06, -hl - 0.02, 0.24, 0.14, 0.05); } };
  k.mat(dark, K.metal, 1).box(0, 0.52, 0, hw * 1.5, 0.3, hl * 1.92, 0.03); for (const z of F.axles) k.mat(steel, K.metal, 2).at(0, WHEEL, z, () => k.lathe([[0.09, -hw * 0.86], [0.09, hw * 0.86]], 8), 0, 0, Math.PI / 2);
  // A cab, rounded where it meets the wind.
  const cab = (z0: number, z1: number, y0: number, h: number, slope: number) => { k.fine = 1.3; k.mat(paint, K.hull, 3).loft([[0, 0, 0], [h * 0.46, 0, 0], [h * 0.94, slope, 0.09], [h, slope + 0.1, 0.2]].map(([y, s, i]): [number, number, number][] => [[-hw + i!, y0 + y!, z1 - s!], [hw - i!, y0 + y!, z1 - s!], [hw - i!, y0 + y!, z0], [-hw + i!, y0 + y!, z0]]), { crease: 0.25, caps: true }); k.fine = 1; k.at(0, y0 + h * 0.7, z1 - slope * 0.5, () => k.mat(glass, K.glass).box(0, -h * 0.2, 0.02, hw * 1.72, h * 0.4, 0.06, 0.02), 0, -Math.atan2(slope, h * 0.48)); for (const e of [-1, 1]) { k.mat(glass, K.glass).box(e * (hw - 0.03), y0 + h * 0.52, (z0 + z1) / 2 - slope * 0.2, 0.06, h * 0.32, (z1 - z0) * 0.56, 0.02); k.mat(dark).box(e * (hw + 0.14), y0 + h * 0.52, z1 - 0.5, 0.2, 0.36, 0.1, 0.02); } k.mat(trim, K.metal, 1).box(0, y0 + h * 0.4, z1 + 0.02, hw * 1.96, 0.1, 0.06, 0.01); k.mat(dark, K.radiator).box(0, y0 + 0.08, z1 + 0.01, hw * 1.1, h * 0.26, 0.05, 0.01); k.glow([1, 0.72, 0.4], 0.5).box(0, y0 + h * 0.985, z0 + 0.4, hw, 0.02, 0.2); };
  if (kind === 'hauler') { cab(2.2, 5, 0.78, 2.5, 0.55); k.mat(steel, K.deck, 1).box(0, 1.08, -1.45, hw * 2, 0.17, 7, 0.02); k.mat([0.5, 0.33, 0.04], K.hazard).box(0, 1.02, -5, hw * 2, 0.2, 0.05); lamps(5, 0.92); k.mat(dark, K.metal).rod([hw - 0.25, 1.2, 2], [hw - 0.25, 3.9, 2], 0.09, 8); }
  if (kind === 'pickup') { cab(0, 1.35, 0.62, 1.5, 0.5); k.mat(paint, K.hull, 2).box(0, 0.66, 2, hw * 1.94, 0.62, 1.4, 0.12); lamps(2.68, 0.88); k.mat(steel, K.deck, 2).box(0, 0.86, -1.35, hw * 1.9, 0.12, 2.6, 0.02); for (const e of [-1, 1]) k.mat(paint, K.hull, 4).box(e * (hw - 0.08), 0.75, -1.35, 0.12, 0.72, 2.66, 0.03); k.box(0, 0.75, -hl + 0.06, hw * 1.9, 0.72, 0.1, 0.03); k.mat([0.32, 0.22, 0.12], K.leaf, 5).box(-0.35, 0.98, -1.9, 0.9, 0.55, 0.7, 0.04); k.mat([0.4, 0.34, 0.2], K.leaf, 2).ball(0.45, 1.2, -1.2, 0.36, 9, 0.26); k.ball(0.35, 1.2, -2, 0.36, 9, 0.24); }
  if (kind === 'bus') { k.fine = 1.3; k.mat(paint, K.hull, 3).loft([[0.6, 0], [2.6, 0], [3.2, 0.12], [3.42, 0.42]].map(([y, i]): [number, number, number][] => [[-hw + i!, y!, hl - i! * 0.8], [hw - i!, y!, hl - i! * 0.8], [hw - i!, y!, -hl + i! * 0.6], [-hw + i!, y!, -hl + i! * 0.6]]), { crease: 0.3, caps: true }); k.fine = 1; for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { k.mat(dark, K.metal).box(e * hw, 1.62, -4.2 + i * 1.5, 0.04, 1.02, 1.26, 0.03); k.glow([1, 0.8, 0.5], 0.75).box(e * (hw + 0.02), 1.7, -4.2 + i * 1.5, 0.03, 0.86, 1.1); } k.mat(glass, K.glass).box(0, 1.55, hl, hw * 1.7, 1.25, 0.06, 0.03); k.mat(trim, K.metal, 2).box(0, 1.2, 0, hw * 2.03, 0.16, hl * 2.01, 0.02); k.glow([1, 0.7, 0.3], 1.6).box(0, 2.95, hl - 0.05, 1.5, 0.22, 0.05); lamps(hl, 0.85); }
  return k;
}
/** Boxes on the back of a hauler, in whatever colours boxes come in. */
function cargo(k: Kit, seed: number) { let z = -4.6; for (let i = 0; i < 3; i++) { const l = 1.6 + (hash32(seed, i) % 12) / 10, h = 1.1 + (hash32(seed, i, 2) % 9) / 10; if (z + l > 1.7) break; if (hash32(seed, i, 3) % 5) k.mat(([[0.32, 0.11, 0.05], [0.08, 0.2, 0.24], [0.36, 0.28, 0.1], [0.2, 0.22, 0.2]] as Rgb[])[hash32(seed, i, 4) % 4]!, K.box, i).box(0, 1.25, z + l / 2, 2.5, h, l - 0.1, 0.03); z += l; } }

const HELLO = ['Is anything the matter? You were standing in the road. In my experience that is either trouble or poetry.', 'Forty minutes I have been driving with nobody to say a word to. Go on. Say anything.', 'You are not a rock. That is the first thing today that has not been a rock.', 'I brake for androids. Well, I do now.'];
const ROAD = ['It goes to where the other people are. They are not better, but there are more of them.', 'Straight on until it stops, then I turn round. It is the same road back, but it looks completely different.', 'I have driven this one nine hundred times. There is a stone, about halfway. We nod.'];

/** One of them. Where it is on its road says everything: which stretch, how far along, which way. */
class Wagon implements Mount {
  readonly id = 'wagon'; readonly pos = V(); readonly fwd = V(0, 0, 1); readonly up = V(0, 1, 0); readonly q = new THREE.Quaternion(); readonly vel = V(); v = 0; off1 = 0; held = 0; stopped = 0; scared = 0; spin = 0; rode = false; mesh: THREE.Mesh | null = null; private look = { yaw: 0, pitch: 0.2 }; dead = false; fare = 0; key = {}; past = 0; called = 0; stop: { id: string; t: number } | null = null; tipped = false;
  constructor(private W: Traffic, readonly kind: Sort, readonly seed: number, public leg: Leg, public i: number, public way: 1 | -1) { this.v = FORM[kind].fast * 0.8; }
  get F() { return FORM[this.kind]; } get name() { return this.kind === 'bus' ? 'Bus' : this.kind === 'hauler' ? 'Hauler' : 'Pickup'; } get speed() { return this.v; }
  /** Sits it on the road where it says it is. */
  place(R: number) {
    const l = this.leg, n = l.dir.length - 1, f = clamp(this.i, 0, n), i = Math.min(n - 1, Math.floor(f)), t = f - i, h = lerp(l.deck[i]!, l.deck[i + 1]!, t) + 0.05, x = this.way * l.road.half * 0.5 + this.off1;
    a.copy(l.side[i]!).lerp(l.side[i + 1]!, t).normalize(); this.up.copy(l.dir[i]!).lerp(l.dir[i + 1]!, t).normalize(); this.pos.copy(this.up).multiplyScalar(R + h).addScaledVector(a, x);
    this.fwd.copy(l.on[i]!).lerp(l.on[i + 1]!, t).normalize().addScaledVector(this.up, (l.deck[i + 1]! - l.deck[i]!) / Math.max(1, l.dir[i]!.distanceTo(l.dir[i + 1]!) * R)).normalize().multiplyScalar(this.way);
    X.crossVectors(this.up, this.fwd).normalize(); b.crossVectors(this.fwd, X); this.q.setFromRotationMatrix(m4.makeBasis(X, b, this.fwd));
  }
  // ---- With somebody in the other seat
  taken(by: boolean) { this.rode = by; if (by) this.look.yaw = 0; }
  drive(_dt: number, k: Reins) { this.look.yaw -= k.yaw; this.look.pitch = clamp(this.look.pitch - k.pitch, -0.6, 1.1); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) { const f = V().copy(this.fwd).applyAxisAngle(this.up, this.look.yaw), r = V().crossVectors(f, this.up).normalize(); f.applyAxisAngle(r, -this.look.pitch); const mid = V().copy(this.pos).addScaledVector(this.up, this.F.h * 0.85), eye = V(), most = this.F.hl + 6; let d = most; for (; d > 1; d -= 0.7) { eye.copy(mid).addScaledVector(f, -d).addScaledVector(this.up, 1.4); if (!on.blocked(eye)) break; } const low = this.W.body.def.radius + this.W.body.heightAt(b.copy(eye).normalize()) + 0.7; if (eye.length() < low) eye.setLength(low); lookQuat(V().copy(mid).addScaledVector(f, 10).sub(eye), this.up, quat); pos.copy(eye).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { lookQuat(this.fwd, this.up, quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.sit = 1; return false; }
  off(on: Footing) { X.crossVectors(this.up, this.fwd).normalize(); const p = V().copy(this.pos).addScaledVector(X, -(this.F.hw + 0.9)); on.setHeight(p, Math.max(on.floor(p), this.W.body.heightAt(b.copy(p).normalize())) + 0.05); return p; }
  prompts(): [string, string][] { return [['E', 'Get off here']]; }
}

export class Traffic {
  readonly list: Wagon[] = []; private wait = 1; private n = 0; private forms = new Map<string, THREE.BufferGeometry>(); private wheels: THREE.InstancedMesh | null = null; private q1 = new THREE.Quaternion(); private at = V(); private s1 = V(1, 1, 1); private talking: Wagon | null = null;
  /** `whole` finishes a kit off the way the rest of the countryside does. */
  constructor(readonly body: PlanetBody, private c: Ctx, private country: Country, private iron: THREE.Material, private whole: (k: Kit) => THREE.BufferGeometry, private paint: Rgb, private trim: Rgb) { WHEELS.body = body; WHEELS.list = this.list; }

  update(dt: number, legs: readonly Leg[], lots: readonly Lot[], high: number) {
    const c = this.c, R = this.body.def.radius, shown = !c.room; if ((this.wait -= dt) <= 0) { this.wait = 1.5; if (high < 400 && !c.room) this.people(legs); }
    for (const w of [...this.list]) { this.drive(w, Math.min(dt, 0.1), lots, R); const d = w.pos.distanceTo(c.near); if (w.dead || (!w.rode && d > FAR + 500) || high > 1500) { this.drop(w); continue; } if (w.mesh) { w.mesh.visible = shown && d < 1600; w.mesh.position.copy(w.pos); w.mesh.quaternion.copy(w.q); } }
    const M = this.wheels; if (M) { let k = 0; if (shown) for (const w of this.list) for (const z of w.F.axles) for (const e of [-1, 1]) { if (k >= M.instanceMatrix.count) break; a.set(e * (w.F.hw - 0.17), WHEEL, z).applyQuaternion(w.q).add(w.pos); this.q1.setFromAxisAngle(b.set(1, 0, 0), w.spin).premultiply(w.q); M.setMatrixAt(k++, m4.compose(this.at.copy(a).sub(M.position), this.q1, this.s1)); } M.count = k; M.instanceMatrix.needsUpdate = true; }
    if (this.talking && (!c.talk.isOpen || (c.feet && c.feet.distanceTo(this.talking.pos) > 11))) { if (c.talk.isOpen) c.talk.close(); this.talking = null; }
  }
  /** Keeps a few about. They come from beyond where one can see, never out of nowhere. */
  private people(legs: readonly Leg[]) {
    const c = this.c, near = legs.filter((l) => l.mid.distanceTo(c.near) < l.reach + 300); if (!near.length || this.list.length >= MOST) return;
    const paved = near.some((l) => l.road.towns[1]), dusk = b.copy(c.near).normalize().applyQuaternion(this.body.quat).dot(this.body.sunDir) < -0.1, want = Math.max(1, (paved ? 4 : 2) - (dusk ? 1 : 0)); if (this.list.length >= want) return;
    const pool: { leg: Leg; i: number }[] = [], R = this.body.def.radius; for (const l of legs) { const d = l.mid.distanceTo(c.near); if (d - l.reach > FAR || d + l.reach < NEAR) continue; for (let i = 12; i < l.dir.length - 12; i += 24) { const q = a.copy(l.dir[i]!).multiplyScalar(R + l.deck[i]!).distanceTo(c.near); if (q > NEAR + 40 && q < FAR - 200) pool.push({ leg: l, i }); } } if (!pool.length) return;
    const seed = hash32(this.body.def.seed, Math.floor(c.deals.p.clock / 30), ++this.n), { leg, i } = pool[seed % pool.length]!, me = b.copy(c.near).sub(a.copy(leg.dir[i]!).multiplyScalar(R + leg.deck[i]!)), way = me.dot(leg.on[i]!) > 0 ? 1 : -1, r = (seed >>> 8) % 10, kind: Sort = leg.road.towns[1] ? (r < 5 ? 'hauler' : r < 8 ? 'pickup' : 'bus') : r < 6 ? 'pickup' : 'hauler';
    if (this.list.some((w) => w.leg === leg && w.way === way)) return; const w = new Wagon(this, kind, seed, leg, i, way); w.place(this.body.def.radius); this.dress(w); this.list.push(w);
  }
  /** Three shapes, three colours of each at most, and all wheels in one go. */
  private dress(w: Wagon) {
    const tone = w.seed % 3, id = `${w.kind}${tone}`; let g = this.forms.get(id); const paints: Rgb[] = [this.paint, [0.34, 0.32, 0.28], [0.1, 0.2, 0.22]];
    if (!g) { const k = vehicle(w.kind, paints[tone]!, this.trim); if (w.kind === 'hauler') cargo(k, hash32(tone, this.body.def.seed)); this.forms.set(id, (g = this.whole(k))); }
    const m = (w.mesh = new THREE.Mesh(g, this.iron)); m.castShadow = m.receiveShadow = true; m.position.copy(w.pos); this.body.group.add(m);
    if (!this.wheels) { const k = new Kit(); k.at(0, 0, 0, () => { k.mat([0.035, 0.034, 0.034], K.radiator, 1).lathe([[0.3, -0.16], [WHEEL, -0.16], [WHEEL, 0.16], [0.3, 0.16]], 16, { crease: 0.4 }); k.mat([0.4, 0.39, 0.37], K.metal, 2).lathe([[0, -0.13], [0.3, -0.1], [0.3, 0.1], [0, 0.13]], 7, { flat: true }); }, 0, 0, Math.PI / 2); const M = (this.wheels = new THREE.InstancedMesh(this.whole(k), this.iron, MOST * 6)); M.frustumCulled = false; M.castShadow = true; M.position.copy(w.pos); this.body.group.add(M); }
  }
  private drop(w: Wagon) { if (w.rode) this.c.dismount(); if (this.talking === w) { this.c.talk.close(); this.talking = null; } if (w.mesh) this.body.group.remove(w.mesh); const i = this.list.indexOf(w); if (i >= 0) this.list.splice(i, 1); }

  /** How far ahead of it something is, in its lane, or Infinity. */
  private gap(w: Wagon, p: V3, r: number, wide = 0.35) { a.copy(p).sub(w.pos); const z = a.dot(w.fwd), y = a.dot(w.up); if (z < 0 || y > 3.4 || y < -2.4) return Infinity; X.crossVectors(w.up, w.fwd); return Math.abs(a.dot(X)) < w.F.hw + r + wide ? z - w.F.hl - r : Infinity; }
  private drive(w: Wagon, dt: number, lots: readonly Lot[], R: number) {
    const c = this.c, F = w.F; w.vel.copy(w.fwd).multiplyScalar(w.v); let room = Infinity, who: 'player' | 'thing' | null = null; const see = (d: number, k: 'player' | 'thing') => { if (d < room) { room = d; who = k; } };
    if (dt <= 0) return; const near = w.pos.distanceToSquared(c.near) < 160 * 160;
    if (near && !w.rode) { if (c.riding && c.riding !== w) see(this.gap(w, c.riding.pos, 1.7), 'player'); else if (c.feet) see(this.gap(w, c.feet, 0.4, 0.5), 'player'); }
    if (near) { for (const k of c.cars.left) if (k.planet === this.body) see(this.gap(w, k.pos, 1.9), 'thing'); if (c.parked) see(this.gap(w, c.parked, c.craft.radius * 0.8), 'thing'); for (const { w: q } of c.life?.close ?? []) if (q.hide < 0.6) see(this.gap(w, q.p, q.s * 0.8), 'thing'); }
    for (const o of this.list) if (o !== w) see(this.gap(w, o.pos, o.way === w.way ? o.F.hl : 1.6), 'thing');
    // Slower into bends, and at the ends of the road.
    const l = w.leg, n = l.dir.length - 1, i = clamp(Math.round(w.i), 1, n - 1), bend = 1 - l.on[i]!.dot(l.on[clamp(i + w.way * 5, 0, n)]!), ends = (w.way > 0 ? l.stops[1] : l.stops[0]) ? Math.max(0, (w.way > 0 ? n - w.i : w.i) * STEP - 12) : Infinity; let want = F.fast * (l.road.towns[1] ? 1 : 0.8) * clamp(1 - bend * 3.2, 0.35, 1) * (w.scared > 0 ? 1.7 : 1); w.scared -= dt;
    if (w.kind === 'bus' && !w.scared) for (const s of lots) if (s.kind === 'stop' && s.road === l.road.id && w.stop?.id !== s.id) { const d = this.gap(w, a.copy(s.dir).multiplyScalar(w.pos.length()), s.back + 1, 4); if (d < 60) want = Math.min(want, Math.max(0, d) * 0.4 + 0.5); if (d < 3 && w.v < 2) w.stop = { id: s.id, t: 12 }; }
    if (w.stop && w.stop.t > 0) { w.stop.t -= dt; want = 0; } if (this.talking === w) want = 0;
    if (room < 46) want = Math.min(want, Math.sqrt(Math.max(0, room - 2.6) * 2 * 4.2)); if (ends < 40) want = Math.min(want, Math.sqrt(ends * 5));
    w.v += clamp(want - w.v, -7.5 * dt, 2.6 * dt); if (w.v < 0.05 && want < 0.1) w.v = 0;
    // Held up: a word on the horn, and then round it, if it is a thing and not a person.
    if (room < 9 && w.v < 1.5) { w.held += dt; if (who === 'thing' && w.held > 1.6 && w.past <= 0 && w.called < c.time) { w.called = c.time + 9; c.audio.horn((w.seed % 97) / 97, clamp(1 - w.pos.distanceTo(c.near) / 90, 0, 1), true); } if (who === 'thing' && w.held > 4) w.past = 5; } else w.held = Math.max(0, w.held - dt); w.past -= dt;
    const shift = w.past > 0 ? -w.way * (l.road.half + 0.6) : 0; w.off1 += clamp(shift - w.off1, -1.7 * dt, 1.7 * dt); if (w.past > 0 && Math.abs(w.off1) > 1.6) w.v = Math.max(w.v, 3.4);
    w.stopped = w.v < 0.4 ? w.stopped + dt : 0; w.spin += (w.v * dt) / WHEEL; const step = w.v * dt; w.i += (w.way * step) / STEP;
    if (w.i < 0 || w.i > n) { const k = l.k + w.way, on = this.country.leg(l.road, k); if (on) { const over = w.i < 0 ? -w.i : w.i - n; w.leg = on; w.i = w.way > 0 ? over : on.dir.length - 1 - over; } else { // End of the road: into town, or round and back again.
        w.i = clamp(w.i, 0, n); if (w.rode) { c.dismount(); c.say('End of the road', w.way > 0 ? l.road.towns[1]?.name ?? l.road.name : l.road.towns[0].name); } if (w.pos.distanceTo(c.near) > 260) { w.dead = true; return; } w.way = w.way > 0 ? -1 : 1; w.v = 0; } }
    else if (ends < 1 && w.v < 0.6) { w.way = w.way > 0 ? -1 : 1; w.i += w.way * 2.4; }
    w.place(R);
    // Whoever was standing on the back goes along, and whoever was in front did not get out of the way.
    const p = c.walker; if (!p || !c.feet || c.riding || !near) return; a.copy(p.pos).sub(w.pos).applyQuaternion(this.q1.copy(w.q).invert()); const { hw, hl } = F;
    if (Math.abs(a.x) < hw + 0.15 && Math.abs(a.z) < hl + 0.1 && a.y > this.top(w, a.z) - 0.35 && a.y < this.top(w, a.z) + 0.5) p.pos.addScaledVector(w.fwd, step);
    else if (w.v > 4 && a.z > hl - 0.6 && a.z < hl + 0.75 && Math.abs(a.x) < hw + 0.3 && a.y < 1.8 && a.y > -1.2) { c.hurt(w.v * 2.2); c.shove(V().copy(w.fwd).multiplyScalar(0.9).addScaledVector(w.up, 0.5).normalize(), w.v * 0.8); c.audio.crash(3, 1, true); w.v *= 0.4; w.stop = { id: '', t: 6 }; c.shout(nameOf(w.seed), 'I did not see you. I am so sorry. Are you in one piece?'); }
    if (w.v > 9 && Math.abs(a.z) < 3 && Math.abs(a.x) < 9 && w.called < c.time) { w.called = c.time + 4; c.audio.whoosh(0.7); }
  }
  /** What can be stood on: the bed behind, the roof in front. */
  private top(w: Wagon, z: number) { return z < w.F.cab ? w.F.bed : w.F.h - 0.15; }

  // ---- For feet, wheels, eyes and bullets
  private *by(p: V3, r: number): Generator<Wagon> { for (const w of this.list) if (w.pos.distanceToSquared(p) < (w.F.hl + r + 1) ** 2) { a.copy(p).sub(w.pos).applyQuaternion(this.q1.copy(w.q).invert()); yield w; } }
  collide(p: V3, r: number) { for (const w of this.by(p, r)) { if (w.rode) continue; const { hw, hl } = w.F, y = a.y, low = this.top(w, a.z) - 0.3; if (y > low || y < -1.9) continue; const dx = hw + r - Math.abs(a.x), dz = hl + r - Math.abs(a.z); if (dx <= 0 || dz <= 0) { continue; } if (dx < dz) a.x += dx * (a.x < 0 ? -1 : 1); else a.z += dz * (a.z < 0 ? -1 : 1); p.copy(a.applyQuaternion(w.q).add(w.pos)); } }
  /** The head of somebody on foot is above the bed when their feet are beside it, so feet decide. */
  floor(p: V3) { let f = -Infinity; for (const w of this.by(p, 0)) if (!w.rode && Math.abs(a.x) < w.F.hw && Math.abs(a.z) < w.F.hl) { const t = this.top(w, a.z); if (a.y > t - 0.55) f = Math.max(f, p.length() + (t - a.y) - this.body.def.radius); } return f; }
  blocked(p: V3) { for (const w of this.by(p, 0)) if (!w.rode && Math.abs(a.x) < w.F.hw && Math.abs(a.z) < w.F.hl && a.y > 0.2 && a.y < this.top(w, a.z)) return true; return false; }
  private marks = new WeakMap<Wagon, Target>();
  private target(w: Wagon): Target { let t = this.marks.get(w); if (!t) { const mid = V(); this.marks.set(w, (t = { key: w.key, get mid() { return mid.copy(w.pos).addScaledVector(w.up, 1.6); }, r: 2, dead: false, meek: true, blow: (_: Blow) => { if (w.scared <= 0) { this.c.shout(nameOf(w.seed), 'Not the paint!'); if (w.leg.road.towns[0]) this.c.law.report('assault', w.pos); } w.scared = 14; w.stop = null; w.past = 0; if (this.talking === w) { this.c.talk.close(); this.talking = null; } } })); } return t; }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best: ReturnType<Quarry['line']> = null; for (const w of this.list) { this.q1.copy(w.q).invert(); const o = a.copy(from).sub(w.pos).applyQuaternion(this.q1), d = b.copy(dir).applyQuaternion(this.q1), { hw, hl, h } = w.F; let t0 = 0, t1 = best ? best.d : max; for (const [q, e, lo, hi] of [[o.x, d.x, -hw, hw], [o.y, d.y, 0.3, h], [o.z, d.z, -hl, hl]] as const) { if (Math.abs(e) < 1e-6) { if (q < lo || q > hi) t1 = -1; continue; } const u = (lo - q) / e, v = (hi - q) / e; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t1 > t0) best = { d: t0, head: false, t: this.target(w) }; } return best; },
    near: (at, r, out) => { for (const w of this.list) if (w.pos.distanceTo(at) < r + 3) out.push(this.target(w)); }, noise: () => { /* It is noisy enough in there. */ },
  };
  acts(feet: V3): Act[] {
    const out: Act[] = []; if (this.talking) return out; for (const w of this.list) { if (w.v > 0.6 || w.scared > 0 || w.rode) continue; X.crossVectors(w.up, w.fwd).normalize(); /* from either door, or from where one stopped it */ for (const e of [-1, 1, 0]) { const p = V().copy(w.pos).addScaledVector(w.fwd, w.F.hl * (e ? 0.7 : 1)).addScaledVector(X, e * w.F.hw).addScaledVector(w.up, 1.3); if (p.distanceTo(feet) < (e ? 3.6 : 4.2)) { out.push({ key: `wagon${w.seed}${e}`, pos: p, reach: e ? 3.6 : 4.2, label: 'Talk to the driver', do: () => this.chat(w) }); break; } } } return out;
  }
  private chat(w: Wagon, line?: string) {
    const c = this.c, D = c.deals, r = w.leg.road, to = w.way > 0 ? r.towns[1]?.name ?? 'the end of the road' : r.towns[0].name, name = nameOf(w.seed), goods = (w.kind === 'pickup' ? [['berry', 12], ['patch', 55]] : [['fuelcan', 36], ['patch', 58], ['powercell', 66]]) as [string, number][]; this.talking = w; c.audio.blip();
    const near = c.around(6000).find((s) => !c.has(s, 'seen') && s.h > 0), fare = w.kind === 'bus' ? 8 : 0;
    c.talk.open({ name, title: `${w.kind === 'bus' ? 'Bus driver' : w.kind === 'hauler' ? 'Haulier' : 'Farmer'}, on the way to ${to}`, line: line ?? HELLO[w.seed % HELLO.length]!, options: [
      { label: `Ride along to ${to}`, note: fare ? `${fare} credits. You can get off anywhere` : 'You can get off anywhere', off: fare && D.p.credits < fare ? 'You cannot afford it' : undefined, pick: () => { if (fare) D.earn(-fare); c.talk.close(); this.talking = null; if (c.ride(w)) c.say(`On the way to ${to}`, 'Look round as you like. Press E to get off.'); } },
      { label: 'Where does this road go?', pick: () => this.chat(w, ROAD[(w.seed >>> 4) % ROAD.length]!) },
      ...(near && !w.tipped ? [{ label: 'Seen anything out here?', pick: () => { w.tipped = true; c.done(near, 'seen'); c.audio.discover(); this.chat(w, `There is ${near.name}. One can see it from the cab, if one is not looking at the road. I have marked it for you.`); } }] : []),
      ...goods.map(([id, cost]) => ({ label: `Buy ${ITEM[id]!.name.toLowerCase()}`, note: `${cost} credits. You have ${c.pack.count(id)}`, off: D.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { D.earn(-cost); c.pack.add(id, 1); c.audio.confirm(); this.chat(w, 'It was going to somebody else. They will manage.'); } })),
      { label: 'Safe journey', pick: () => { c.talk.close(); this.talking = null; } }] });
  }
  /** Lamps after dark, seen from a long way off, and what they throw on the road in front. */
  lamps(put: (p: V3, s: number, r: number, g: number, b: number) => void, k: number) {
    const dark = b.copy(this.c.near).normalize().applyQuaternion(this.body.quat).dot(this.body.sunDir) < 0.04; if (!dark) k *= 0.3; let n = 0;
    for (const w of this.list) {
      const { hw, hl } = w.F; X.crossVectors(w.up, w.fwd); for (const e of [-1, 1]) { a.copy(w.pos).addScaledVector(w.fwd, hl + 0.1).addScaledVector(X, e * (hw - 0.3)).addScaledVector(w.up, 0.98); put(a, dark ? 1.9 : 0.9, 2.6 * k, 2.3 * k, 1.8 * k); a.copy(w.pos).addScaledVector(w.fwd, -hl - 0.1).addScaledVector(X, e * (hw - 0.22)).addScaledVector(w.up, 0.98); const on = w.v < 1 || w.held > 0 ? 1.7 : 1; put(a, (dark ? 0.9 : 0.6) * on, 1.5 * k, 0.1 * k, 0.05 * k); }
      if (dark && n < MOST && w.pos.distanceToSquared(this.c.near) < 1.6e5 && !this.c.room) { const P = (this.pool ??= this.beam()); a.copy(w.pos).addScaledVector(w.fwd, hl + 6.4).addScaledVector(w.up, 0.1).sub(P.position); P.setMatrixAt(n++, m4.compose(a, w.q, this.s1)); }
    }
    if (this.pool) { this.pool.count = n; this.pool.visible = n > 0; this.pool.instanceMatrix.needsUpdate = true; this.pool.material.opacity = clamp(k * 0.16, 0, 0.3); }
  }
  /** What the headlamps do to the road: a long patch of light that goes along in front. */
  private pool: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private beam() {
    const n = 64, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, z = j / (n - 1), wide = 0.32 + 0.62 * z, one = (o: number) => Math.exp(-(((x - o * (0.22 + 0.12 * z)) / (wide * 0.42)) ** 2)), v = Math.min(1, z * 7) * (1 - z) ** 1.3 * (one(-1) + one(1)) * 0.8 * Math.max(0, 1 - x ** 6), k = (j * n + i) * 4; d[k] = d[k + 1] = d[k + 2] = 255 * Math.min(1, v); d[k + 3] = 255; }
    const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-3.6, 0, -6, 3.6, 0, -6, 3.6, 0, 8, -3.6, 0, 8], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffe2b0, map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), MOST); m.frustumCulled = false; m.position.copy(this.c.near); this.body.group.add(m); return m;
  }
  /** Nobody on the road any more, for now. */
  rest() { for (const w of [...this.list]) this.drop(w); if (this.wheels) this.wheels.count = 0; if (this.pool) { this.pool.removeFromParent(); this.pool.geometry.dispose(); this.pool.material.map!.dispose(); this.pool.material.dispose(); this.pool.dispose(); this.pool = null; } }
  dispose() { this.rest(); if (this.wheels) { this.body.group.remove(this.wheels); this.wheels.dispose(); this.wheels = null; } if (WHEELS.body === this.body) { WHEELS.body = null; WHEELS.list = []; } }
}
