import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { Plume, type Vent } from '../render/plume';
import type { PlanetBody } from '../render/planet';
import type { Block, CityLayout } from '../universe/citylayout';
import { ITEM } from '../universe/items';
import type { FitKind } from '../universe/streetplan';
import type { Act, Ctx, Layer } from './field';
import { things, type Thing } from './kerbside';

/**
 * What E does to the things on a pavement. They were always there; now the bench can be sat on, the bin has something in it,
 * the hydrant goes off, and helping yourself to somebody's crate in front of them is noticed.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), d3: Vec3 = [0, 0, 0];
const VERB: Partial<Record<FitKind, string>> = { bench: 'Sit down', bin: 'Look in the bin', kiosk: 'Buy hot food, 4 credits', cart: 'Buy hot food, 4 credits', hydrant: 'Open the hydrant', pool: 'Throw a coin in', bikes: 'Ring a bell', piece: 'Make a move', crates: 'Steal a crate', barrels: 'Steal a barrel', swing: 'Use the swing' };
const REACH: Partial<Record<FitKind, number>> = { kiosk: 2.2, cart: 1.9, pool: 1.6, bikes: 1.7, swing: 2.0, crates: 1.4, barrels: 1.4 };
export interface Town { layout: CityLayout; purse(): number; pay(n: number): void; /** Somebody who could see the player, and what they are called. */ witness(reach: number): { line(said: string): void } | null }

export class Streetwise implements Layer {
  private plans = new Map<number, Thing[]>(); private near: { t: Thing; pos: V3; r: number }[] = []; private wait = 0; private spouts: { plume: Plume; vent: Vent; at: V3; till: number }[] = []; private n = 0; private toys = new Set<number>();
  constructor(private body: PlanetBody, private c: Ctx) {}
  private place(L: CityLayout, o: Block, x: number, z: number, up = 0) { L.at(o, x, z, d3); const p = V(...d3); return p.setLength(this.body.def.radius + this.body.heightAt(p) + up); }
  update(dt: number, c: Ctx) {
    for (const s of this.spouts) { s.plume.update(c.time); if (c.time < s.till - 2.5) { const up = s.at.clone().normalize(), w = c.walker; c.touch.loose.gust(s.at, 1.2, up.clone().multiplyScalar(dt * 60)); if (w && c.feet && c.feet.distanceTo(s.at) < 0.9 && w.grounded) { w.push(up.multiplyScalar(Math.sqrt(2 * w.on.gravity * 5))); c.audio.whoosh(0.8); } } }
    this.spouts = this.spouts.filter((s) => { if (c.time < s.till + 3) return true; s.plume.dispose(); return false; });
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.35; this.near.length = 0;
    const T = c.touch.town(), feet = c.feet;
    if (!T || !feet || c.room) return;
    if (this.plans.size > 40) this.plans.clear();
    T.layout.around(feet.x, feet.y, feet.z, 7, (o) => {
      let l = this.plans.get(o.key); if (!l) { this.plans.set(o.key, (l = things(T.layout, o))); this.toy(T.layout, o, l); }
      for (const t of l) { if (!VERB[t.f.k]) continue; const pos = this.place(T.layout, o, t.f.x, t.f.z), r = (REACH[t.f.k] ?? 1.35) + Math.min(t.f.hx, t.f.k === 'pool' ? 9 : 1.2) * 0.75; if (pos.distanceTo(feet) < r + 3) this.near.push({ t, pos, r }); }
    });
  }
  /** Something left on the grass, for kicking. */
  private toy(L: CityLayout, o: Block, l: Thing[]) {
    if (this.toys.has(o.key)) return;
    this.toys.add(o.key); const r = new Rng(hash32(o.key, 0x70f)), S = this.c.touch.loose, green = o.kind === 'park' || l.some((t) => t.f.k === 'swing');
    const put = (k: 'ball' | 'cup' | 'tin' | 'crate', x: number, z: number) => S.set(k, this.place(L, o, x, z), { owner: this, look: r.int(0, 3), turn: r.range(0, 6), id: k === 'crate' ? hash32(o.key, 0xc7a) : undefined, table: k === 'crate' ? 'crate' : undefined, seed: o.key });
    if (green || r.chance(0.25)) { const t = l.find((q) => q.f.k === 'swing' || q.f.k === 'bench'); if (t) put('ball', t.f.x + Math.sin(t.f.a) * -1.6 + 0.8, t.f.z + Math.cos(t.f.a) * 1.6); }
    for (const t of l) if (t.f.k === 'bench' && r.chance(0.3)) put(r.chance(0.6) ? 'cup' : 'tin', t.f.x + Math.cos(t.f.a) * (t.f.hx + 0.25), t.f.z + Math.sin(t.f.a) * (t.f.hx + 0.25));
  }
  acts(feet: V3): Act[] {
    if (this.c.touch.seat) return [];
    const c = this.c, out: Act[] = [];
    for (const q of this.near) { if (q.pos.distanceTo(feet) > q.r) continue; const k = q.t.f.k; if (k === 'hydrant' && this.spouts.some((s) => s.at.distanceTo(q.pos) < 1)) continue; if ((k === 'crates' || k === 'barrels' || k === 'bin') && c.touch.touched.taken(hash32(q.t.id, 0xb1))) continue; out.push({ key: `street${q.t.id}`, pos: q.pos, reach: q.r, label: VERB[k]!, do: () => this.use(q.t, q.pos) }); }
    return out;
  }
  private use(t: Thing, pos: V3) {
    const c = this.c, T = c.touch.town(), k = t.f.k, id = hash32(t.id, 0xb1), r = new Rng(id), n = this.n++, up = pos.clone().normalize();
    if (!T) return;
    if (k === 'bench') {
      // It looks along its front, and so does whoever sits on it.
      const f = this.place(T.layout, t.o, t.f.x - Math.sin(t.f.a) * 2, t.f.z + Math.cos(t.f.a) * 2).sub(pos); f.addScaledVector(up, -f.dot(up)).normalize();
      c.touch.sit(pos.clone().addScaledVector(f, 0.12), f);
    } else if (k === 'bin') {
      c.touch.touched.take(id); c.audio.rap('metal', 0.7, 3);
      const x = r.next(), at = pos.clone().addScaledVector(up, 1.15);
      if (x < 0.42) { for (let i = 0; i < 3; i++) c.touch.loose.toss(i ? 'tin' : 'cup', at, up.clone().multiplyScalar(2.4).add(V(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1))), { owner: this, look: i }); c.say('Nothing useful in the bin', ''); }
      else if (x < 0.62) { const m = r.int(3, 18); c.deals.earn(m); c.audio.coin(); c.say(`Found ${m} credits in the bin`, ''); }
      else if (x < 0.76) { const got = r.pick(['circuit', 'wiring', 'patch', 'log']); c.pack.add(got, 1); c.touch.pop({ items: [{ id: got, n: 1 }] }, at, up); c.say(`Found in the bin: ${ITEM[got]!.name.toLowerCase()}`, ''); }
      else c.say('Nothing useful in the bin', '');
    } else if (k === 'kiosk' || k === 'cart') {
      if (T.purse() < 4) return c.say('You cannot afford this', 'It costs 4 credits.', true);
      T.pay(4); c.audio.coin(); c.audio.munch(); const K = c.armed.kit; K.hull = Math.min(100, K.hull + 15); c.say('Repaired a little', '');
    } else if (k === 'hydrant') {
      const v: Vent = { x: 0, y: 0.4, z: 0, speed: Math.sqrt(2 * this.body.def.gravity * 6), wide: 0.34, from: c.time, last: 7 };
      this.spouts.push({ plume: new Plume(c.world, this.body, pos, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), up), [v], { air: true }), vent: v, at: pos.clone(), till: c.time + 9.5 });
      c.audio.spout(1, 0.7); T.witness(9)?.line('That is for fires. Is there a fire?');
    } else if (k === 'pool') {
      if (T.purse() < 1) return c.say('You have no credits to throw in', '', true);
      T.pay(1); c.audio.coin(); c.audio.splash(0.2);
      if (n % 9 === 8) { c.deals.earn(40); c.say('Found 40 credits in the water', ''); }
    } else if (k === 'bikes') { c.audio.coin(); }
    else if (k === 'piece') { c.audio.rap('stone', 0.6, 3); }
    else if (k === 'swing') { const w = c.walker; if (w) { w.push(up.clone().multiplyScalar(Math.sqrt(2 * w.on.gravity * 1.8)).addScaledVector(w.facing, 5)); c.audio.whoosh(0.4); } }
    else {
      c.touch.touched.take(id);
      const who = T.witness(14);
      if (!who) { c.touch.pop(c.loot({ seed: id, tier: 1 }, 'crate', 5, k === 'crates' ? 'Somebody’s crate' : 'Somebody’s barrel'), pos.clone().addScaledVector(up, 1), up); return; }
      c.touch.caught(who, k === 'crates' ? 'That is my crate' : 'That is my barrel');
    }
  }
  dispose() { for (const s of this.spouts) s.plume.dispose(); this.spouts = []; this.c.touch.loose.clear(this); }
}
