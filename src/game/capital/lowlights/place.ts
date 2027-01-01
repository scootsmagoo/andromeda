import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { Kit } from '../../../render/stationkit';
import { NeonWall, type Neon } from '../../../render/capital/lowlights-neon';
import { STREET } from '../../../universe/capital/lowlights/words';
import type { LOWLIGHTS } from '../../../universe/capital/lowlights/names';
import type { Act, Ctx, Sight } from '../../field';
import type { Soul } from '../../places/open';
import { PlotPlace, type PlotStead } from '../kit';
import { enter, low, type Make } from './den';
import { Pit, type Tune } from './voice';
import { DOES, PATROL, Papers, darkAt, doorway, dressed, newspaper, type Do } from './watch';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();
export interface DoorAt { room: keyof typeof LOWLIGHTS; label: string; sub: string; make: Make; x: number; z: number; a: number; c: Rgb; drape?: Rgb; w?: number }
/** Somebody in the street: where, and when. `says` is a line, or something longer that they do. */
export interface Who { name: string; title?: string; x: number; z: number; a: number; act?: Do; pose?: Soul['pose']; when: 'night' | 'day' | 'both'; /** Gets a newspaper out when the car comes by. */ shy?: boolean; cloth?: Rgb; trim?: Rgb; cast?: number; hat?: number; says?: readonly string[] | ((p: LowPlace) => void); /** Up and down between here and there. */ to?: [number, number]; /** Not if the ward is free of him, or only if it is. */ only?: 'his' | 'free' }
export interface Spec { neon: Neon[]; doors: DoorAt[]; who: Who[]; vents: readonly (readonly [number, number])[]; lamps?: readonly { x: number; y: number; z: number; c: Rgb; p: number; r: number }[]; tune: Tune; build?(k: Kit, p: LowPlace, r: Rng): void }

/** One of the five plots: signs and the road they shine in, doors, steam, and people who have somewhere to be at night and nowhere by day. */
export class LowPlace extends PlotPlace {
  protected override most = 14; private neon: NeonWall | null = null; private pit: Pit; private crew: { w: Who; s: Soul; n: number; shy: boolean }[] = []; private papers: Papers; dark = 0; private lastFree: boolean;
  constructor(s: PlotStead, b: PlanetBody, c: Ctx, readonly spec: Spec) {
    super(s, b, c); this.pit = new Pit(c); this.lastFree = !this.his; const k = new Kit(), r = new Rng(hash32(s.seed, 0x10)), lean = c.world.lean < 1; this.papers = new Papers(() => this.mesh(newspaper(), undefined, this.many()), 8);
    for (const d of spec.doors) { doorway(k, d.x, this.ground(d.x, d.z), d.z, d.a, d.c, d.drape, d.w); const ox = d.x + Math.sin(d.a) * 1.9, oz = d.z + Math.cos(d.a) * 1.9; this.lamps.push({ x: ox, y: 2.9, z: oz, c: d.c, p: 5, r: 9, far: true }); }
    for (const l of spec.lamps ?? []) this.lamps.push({ ...l, far: true }); spec.build?.(k, this, r); this.finish(k); this.later(() => { this.neon = new NeonWall(spec.neon, this.ground, lean); this.group.add(this.neon.group); });
    for (const [x, z] of spec.vents) this.fires.push({ x, y: this.ground(x, z), z, size: 0, smoke: 1.1, steam: true });
    spec.who.forEach((w, i) => { const q = dressed(new Rng(hash32(s.seed, 0x77, i))); const soul = this.add({ ...q, pos: V(w.x, this.ground(w.x, w.z), w.z), face: V(Math.sin(w.a), 0, Math.cos(w.a)), act: w.act ?? null, pose: w.pose ?? 'stand', curious: !w.act, ...(w.cloth ? { cloth: w.cloth } : {}), ...(w.trim ? { trim: w.trim } : {}), ...(w.cast !== undefined ? { cast: w.cast } : {}), hat: w.hat ?? 0, pace: 1.1 }); this.crew.push({ w, s: soul, n: 0, shy: false }); });
  }
  get free() { return !this.his; }
  /** Whether the car is near enough for it to be a good time to read. */
  private watched = false;
  tick(dt: number) {
    const c = this.c; this.dark = darkAt(a.copy(this.stead.dir).applyQuaternion(this.body.quat), this.body.sunDir); const night = this.dark > 0.3, open = !c.room;
    if (this.neon) { this.neon.group.visible = open; this.neon.update(c.time, 0.12 + 0.95 * this.dark * (0.35 + 0.65 * Math.min(1, (this.u.uDim!.value as THREE.Color).r)), this.dark); } if (!open || this.far > 420) { this.pit.vol = 0; return; }
    this.watched = false; if (PATROL.on && this.his) { this.seat.local(PATROL.at, a); this.watched = Math.hypot(a.x - this.me.x, a.z - this.me.z) < 60 && Math.hypot(a.x, a.z) < 150; }
    if (this.lastFree !== this.free) this.lastFree = this.free;
    const readers: Soul[] = []; for (const q of this.crew) {
      const w = q.w, s = q.s, on = (w.when === 'both' || (w.when === 'night') === night) && (!w.only || (w.only === 'free') === this.free); if (on !== !s.gone) s.gone = !on; if (!on) continue;
      q.shy = !!w.shy && this.watched && Math.hypot(s.pos.x - this.me.x, s.pos.z - this.me.z) < 45; if (q.shy) { s.act = DOES.read; s.goal = null; readers.push(s); } else if (s.act === DOES.read && w.act !== DOES.read) s.act = w.act ?? null; if (w.act === DOES.read && !q.shy) readers.push(s);
      if (w.to && !q.shy && !s.goal) { const h = Math.hypot(s.pos.x - w.x, s.pos.z - w.z) < 1; s.goal = h ? V(w.to[0], this.ground(w.to[0], w.to[1]), w.to[1]) : V(w.x, this.ground(w.x, w.z), w.z); }
    }
    this.papers.show(readers);
    // Music leaks out of the nearest door, and stops when everybody is reading.
    let near = 99; for (const d of this.spec.doors) near = Math.min(near, Math.hypot(d.x - this.me.x, d.z - this.me.z)); const vol = night && !this.watched ? Math.max(0, 1 - near / 46) * 0.5 : 0; this.pit.vol += (vol - this.pit.vol) * Math.min(1, dt * 3); if (vol > 0.02) { this.pit.play(this.free && this.spec.tune === 'lounge' ? 'wrong' : this.spec.tune); this.pit.tick(dt); } else if (this.pit.vol < 0.02) this.pit.play(null);
  }
  acts(feet: THREE.Vector3): Act[] {
    if (this.far > 130) return []; this.seat.local(feet, a); const o: Act[] = [], x = a.x, z = a.z;
    for (const d of this.spec.doors) { const dx = d.x + Math.sin(d.a) * 1.3, dz = d.z + Math.cos(d.a) * 1.3; if (Math.hypot(dx - x, dz - z) < 6) o.push({ ...this.act(`door${d.room}`, dx, this.ground(dx, dz), dz, 2.6, d.label, () => this.go(d)), first: true }); }
    let best: (typeof this.crew)[number] | null = null, bd = 2.5; for (const q of this.crew) { if (q.s.gone || q.s.hp <= 0 || !q.w.says) continue; const e = Math.hypot(q.s.pos.x - x, q.s.pos.z - z); if (e < bd) { bd = e; best = q; } }
    if (best) { const q = best, s = q.s; o.push(this.act(`who${this.crew.indexOf(q)}`, s.pos.x, s.pos.y, s.pos.z, 2.6, `Talk to ${q.w.name.replace(/^(A|An|The|Somebody|Two) /, (m) => m.toLowerCase())}`, () => this.chat(q))); } return o;
  }
  private chat(q: (typeof this.crew)[number]) { const w = q.w; if (q.shy) return this.say({ name: w.name, title: 'Reading', at: this.seat.global(q.s.pos.x, 1, q.s.pos.z, V()) }, ['Not now. I am reading.', 'It says here that everything is fine.', 'Turn a page. TURN A PAGE.'][q.n++ % 3]!, [], 'Sorry'); if (typeof w.says === 'function') return w.says(this); const L = w.says ?? STREET.his; this.c.audio.blip(); this.say({ name: w.name, title: w.title ?? 'In the street', at: this.seat.global(q.s.pos.x, 1, q.s.pos.z, V()) }, L[q.n++ % L.length]!, [], 'Goodnight'); }
  go(d: DoorAt) { const p = this.seat.global(d.x + Math.sin(d.a) * 1.6, 0, d.z + Math.cos(d.a) * 1.6, V()); if (!enter(this.c, d.room, d.make, p, this.body.heightAt(a.copy(p).normalize()))) this.c.say('You are indoors already', 'Go outside first', true); }
  sights(feet: THREE.Vector3): Sight[] { if (this.far > 160) return []; const o: Sight[] = []; for (const d of this.spec.doors) { const p = this.seat.global(d.x, 4.2, d.z, V()), e = p.distanceTo(feet); if (e > 7 && e < 95) o.push({ key: `low${d.room}`, pos: p, label: d.label.replace(/^Go (into|up to|down to) /, '').replace(/^./, (m) => m.toUpperCase()), sub: d.sub }); } return o; }
  /** What the ward's save says, for whoever stands at the door. */ get low() { return low(this.c); }
  override dispose() { this.neon?.dispose(); this.pit.dispose(); super.dispose(); }
}
