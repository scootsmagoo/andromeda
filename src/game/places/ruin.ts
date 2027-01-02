import * as THREE from 'three';
import { clamp, smoothstep } from '../../core/math';
import { FxFollow, SlowWork } from '../../render/life-mesh';
import type { PlanetBody } from '../../render/planet';
import { Rays } from '../../render/ruinfx';
import { raise, stoneSkin, strike, WARM, COLD, type StoneSkin } from '../../render/ruinstone';
import { Chest, Works } from '../../render/ruinworks';
import { Seat } from '../../render/seat';
import { DOOR, RuinPlan } from '../../universe/ruinplan';
import { PitchLock, WeightLock, type Answer } from '../../universe/ruinpuzzle';
import type { Site } from '../../universe/sites';
import { VaultPlan } from '../../universe/ruinvault';
import { VaultKit } from '../../render/ruinvault';
import type { Act, Ctx, Place } from '../field';
import { Sentinel, type Yard } from '../sentinel';
import { Vault } from './ruinvault';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V();

/** A patch of ground, asked about once and remembered: metres, a point every three. */
export function patchOf(seat: Seat, reach: number) {
  const STEP = 3, N = Math.ceil(reach / STEP), W = N * 2 + 1, h = new Float32Array(W * W);
  return {
    *read(): Generator<void, void> { for (let j = 0; j < W; j++) { for (let i = 0; i < W; i++) h[j * W + i] = seat.ground((i - N) * STEP, (j - N) * STEP); if (j % 3 === 2) yield; } },
    at(x: number, z: number) { const u = clamp(x / STEP + N, 0, W - 1.001), v = clamp(z / STEP + N, 0, W - 1.001), i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, o = j * W + i; return (h[o]! * (1 - p) + h[o + 1]! * p) * (1 - q) + (h[o + W]! * (1 - p) + h[o + W + 1]! * p) * q; },
  };
}
/** How a place would like to lie: with its front down the hill, or whichever way it was drawn if there is no hill. */
export function downhill(body: PlanetBody, site: Site, reach: number): Seat {
  const s = new Seat(body, site.dir, site.h, site.turn), gx = (s.ground(reach, 0) - s.ground(-reach, 0)) / (2 * reach), gz = (s.ground(0, reach) - s.ground(0, -reach)) / (2 * reach);
  return Math.hypot(gx, gz) < 0.02 ? s : new Seat(body, site.dir, site.h, site.turn + Math.atan2(-gx, -gz));
}
/** The colour of the dirt at a spot. */
export function dirtAt(body: PlanetBody, dir: V3): THREE.Color {
  const o = body.terrain!.surface(dir.x, dir.y, dir.z, body.heightAt(dir), 0.98, { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 });
  return new THREE.Color(o.r, o.g, o.b);
}

/** What ruins and shrines have in common: a seat, stone going up a slice at a time, lamps, a skin, and rays. */
export abstract class OldStone implements Place {
  readonly seat: Seat;
  readonly skin: StoneSkin;
  readonly rays: Rays;
  protected root = new THREE.Group();
  private sky: FxFollow;
  protected work = new SlowWork();
  protected lamps: { pos: V3; rgb: readonly [number, number, number]; reach: number }[] = [];
  protected bare: { pos: V3; r: number }[] = [];
  readonly dirt: THREE.Color;
  /** Colour dust is seen in just now. */
  protected haze: [number, number, number] = [0, 0, 0];
  protected time = 0; protected night = 0;
  /** Feet, seat metres, while somebody is about on foot and not under the ground. */
  protected feet: V3 | null = null;
  constructor(readonly site: Site, readonly body: PlanetBody, protected c: Ctx, seat: Seat) {
    this.seat = seat;
    this.dirt = dirtAt(body, site.dir);
    this.skin = stoneSkin(c.world, body.lit, body.def.type, this.dirt);
    this.rays = new Rays(c.world);
    this.root.position.copy(seat.origin); this.root.quaternion.copy(seat.quat);
    body.group.add(this.root);
    this.sky = new FxFollow(body.group);
    this.rays.mesh.position.copy(seat.origin); this.rays.mesh.quaternion.copy(seat.quat);
    this.sky.add(this.rays.mesh); c.world.fx.add(this.sky);
  }
  protected light(x: number, y: number, z: number, p: number, reach: number, cold = false) { const k = cold ? COLD : WARM, l = { pos: this.seat.global(x, y, z, V()), rgb: [k[0] * p, k[1] * p, k[2] * p] as const, reach }; this.lamps.push(l); this.body.lamps.push(l); return l; }
  protected clear(x: number, z: number, r: number) { const q = { pos: this.seat.global(x, 0, z, V()), r }; this.bare.push(q); this.body.cleared = [...this.body.cleared, q]; }
  /** The start of a frame. False if nobody could possibly care. */
  protected begin(dt: number, c: Ctx): boolean {
    this.time += dt;
    const near = this.seat.local(c.near, b), far = Math.hypot(near.x, near.z);
    this.work.run(far < 130 ? 5 : 2.2);
    const up = a.copy(this.site.dir).applyQuaternion(this.body.quat).dot(this.body.sunDir);
    this.night = 1 - smoothstep(-0.1, 0.2, up);
    this.skin.gain.value = 0.75 + 3.6 * (1 - this.night);
    // Feet in a room are measured in the room's metres and mean nothing here.
    this.feet = c.feet && !c.room ? this.seat.local(c.feet, V()) : null;
    const l = 0.05 + 0.75 * (1 - this.night); this.haze = [(this.dirt.r * 0.8 + 0.08) * l, (this.dirt.g * 0.8 + 0.08) * l, (this.dirt.b * 0.8 + 0.08) * l];
    this.rays.begin();
    return !c.room && far < 420;
  }
  /** 0 to 1: how loud something at a spot is from here. */
  protected near(x: number, z: number, reach = 60) { const p = this.feet; return p ? clamp(1 - Math.hypot(p.x - x, p.z - z) / reach, 0, 1) : 0; }
  protected at(x: number, y: number, z: number) { return this.seat.global(x, y, z, V()); }
  abstract update(dt: number, c: Ctx): void;
  dispose() {
    const L = this.body.lamps; for (const l of this.lamps) { const i = L.indexOf(l); if (i >= 0) L.splice(i, 1); }
    if (this.bare.length) this.body.cleared = this.body.cleared.filter((q) => !this.bare.includes(q));
    this.body.group.remove(this.root); this.c.world.fx.remove(this.sky);
    strike(this.root); this.rays.dispose(); this.skin.dispose();
  }
}

/** What each lock plays, low to high. */
const SCALE = [50, 53, 57, 60, 62, 65, 69] as const;
export const noteOf = (p: number) => SCALE[Math.round(clamp(p, 0, 1) * (SCALE.length - 1))]!;

/** One of the surveyors' great houses: something to climb, a door that would like to be asked nicely, and what is behind it. */
export class Ruin extends OldStone {
  plan: RuinPlan | null = null;
  works: Works | null = null;
  coffers: Chest[] = [];
  vault: VaultKit | null = null;
  /** The one that sits by the door like a piece of the furniture. */
  sentry: Sentinel | null = null;
  /** Something of theirs has left its box since we got here. */
  private robbed = false;
  private ground: (x: number, z: number) => number = () => 0;
  private hum = 3; private hint = 6; private swing = 0; private met = false; private pinned = V();
  constructor(site: Site, body: PlanetBody, c: Ctx) {
    super(site, body, c, downhill(body, site, 36));
    this.clear(0, -8, 47);
    this.work.add(this.raising());
  }
  private *raising(): Generator<void, void> {
    const g = patchOf(this.seat, 84);
    yield* g.read();
    this.ground = (x, z) => g.at(x, z);
    const p = new RuinPlan(this.site.seed, this.site.name, this.site.tier, this.ground), c = this.c, s = this.site;
    yield;
    const stone = yield* raise(this.skin, s.seed, p.pieces, this.ground, { mounds: p.mounds, dry: (x, z) => p.indoors(x, z) });
    yield;
    const w = new Works(this.skin, p);
    if (c.has(s, 'opened')) { p.lock.finish(); w.settle(); w.open = 1; p.doorSolid.off = true; }
    yield;
    p.coffers.forEach((q, i) => { const k = new Chest(this.skin, s.seed + i, q); if (c.has(s, `coffer${i}`)) k.already(); this.coffers.push(k); this.root.add(k.group); });
    for (const l of p.lamps) this.light(l.x, l.y, l.z, l.p, l.r, l.cold);
    this.root.add(stone, w.group);
    this.rays.floor = (x, y, z) => Math.max(this.ground(x, z), p.stone.floor(x, y, z));
    if (s.tier > 1) {
      const yard: Yard = { stone: p.stone, rays: this.rays, skin: this.skin, floor: (x, y, z) => Math.max(this.ground(x, z), p.drift(x, z), p.stone.floor(x, y, z)), haze: () => this.haze, to: (q, o) => this.seat.global(q.x, q.y, q.z, o), from: (q, o) => this.seat.local(q, o), dirTo: (d, o) => this.seat.dirGlobal(d, o), dirFrom: (d, o) => this.seat.dirLocal(d, o) };
      const g = new Sentinel((s.tier - 1) as 1 | 2, s.seed ^ 0x55, yard, { x: p.sentry.x, y: p.sentry.y, z: p.sentry.z, yaw: p.sentry.r }, 44, 45);
      g.onWake = () => c.say('The guard machine is awake', this.robbed ? 'It noticed that you took something.' : 'Shoot its eye while it winds up, or the light on its back.');
      g.onDeath = () => { c.done(s, 'sentry'); c.say('Guard machine destroyed', 'Search it for parts.'); };
      if (c.has(s, 'sentry')) g.bury();
      this.sentry = g; this.root.add(g.body.group);
    }
    this.works = w; this.plan = p;
    yield;
    // What is below is got ready while they are still thinking about the door.
    const k = new VaultKit(c.world, this.body.def.type, this.dirt, new VaultPlan(s.seed, s.tier));
    this.vault = k;
    yield* k.build();
  }
  get ready() { return !!this.plan; }
  get quarry() { return this.sentry ?? undefined; }
  /** Highest thing to stand on, seat metres. */
  under(x: number, y: number, z: number) { const p = this.plan!; return Math.max(p.drift(x, z), p.stone.floor(x, y, z)); }

  update(dt: number, c: Ctx) {
    const here = this.begin(dt, c), p = this.plan, w = this.works;
    if (!p || !w || !here) { this.rays.end(dt, this.time); return; }
    const f = this.feet, near = this.near(0, 0, 60), s = this.site;
    if (f && !this.met && Math.hypot(f.x, f.z) < 46) { this.met = true; c.found(s, 'left by the surveyors'); c.audio.drone(38, 0.8, 9); }
    const L = p.lock;
    let hands: V3 | null = null;
    if (L instanceof WeightLock && L.held >= 0) {
      if (!f || Math.hypot(f.x, f.z - 5) > 21) { const i = L.held; L.held = -1; if (f) { c.say('Too heavy to carry that far', 'It is back where you found it.'); c.audio.thump(0.7, 4); } void i; }
      else if (c.walker) { const d = this.seat.dirLocal(c.walker.facing, a); hands = V(f.x + d.x * 0.62, f.y + 0.85, f.z + d.z * 0.62); }
    }
    w.update(dt, this.time, this.rays, hands, this.night, near);
    // The door on its way down.
    if (L.done && w.open < 1) {
      if (w.open === 0) this.swing += dt;
      if (this.swing > 0.9) {
        if (w.open === 0) c.audio.grind(Math.max(0.25, this.near(0, DOOR.z, 70)), 3.6);
        w.open = Math.min(1, w.open + dt / 3.6);
        if (this.near(0, DOOR.z, 30) > 0.2) c.shake(dt * 0.35);
        for (const e of [-1, 1]) if (Math.random() < dt * 26) this.rays.puff(1, e * 1.5, p.Y + DOOR.up + 0.1, DOOR.z + 0.5, 0.7, this.haze, { up: 0.6, size: 0.7 });
        if (w.open === 1) { p.doorSolid.off = true; this.rays.puff(14, 0, p.Y + DOOR.up + 0.2, DOOR.z + 0.6, 1.8, this.haze, { size: 1.1, up: 0.9 }); c.audio.thump(1, 9); c.shake(0.4); c.done(s, 'opened'); c.announce(s.name, 'The way down is open', 4); }
      }
    }
    for (const k of this.coffers) k.update(dt, this.time, this.rays, this.skin.gain.value);
    const g = this.sentry;
    if (g) { if (g.state === 'sleep' && this.robbed && f && Math.hypot(f.x, f.z) < 40) g.wake(); g.update(dt, c, f, this.time, 58); }
    this.shine(near);
    this.sing(dt, c, near);
    this.rays.end(dt, this.time);
  }
  /** Lamps with haloes, motes over the stone, and light from the top of it that can be seen from a long way off. */
  private shine(near: number) {
    const p = this.plan!, r = this.rays, t = this.time, G = this.skin.gain.value, n = this.night;
    for (const l of p.lamps) if (!l.cold) r.glow(l.x, l.y - 0.3, l.z, 0.85 + 0.9 * n, WARM, (0.2 + 0.05 * Math.sin(t * 7.3 + l.x) * Math.sin(t * 3.1 + l.z)) * G);
    const k = p.crown; r.beam(k.x, k.y, k.z, k.x, k.y + 34 + 5 * Math.sin(t * 0.23), k.z, 0.34, COLD, (0.05 + 0.13 * n) * (0.8 + 0.2 * Math.sin(t * 0.7)) * G); r.glow(k.x, k.y, k.z, 2.4, COLD, (0.1 + 0.16 * n) * G);
    if (this.works!.open >= 1) r.glow(0, p.Y + 1.7, DOOR.z - 6.1, 2.6, COLD, 0.22 * G);
    const f = this.feet;
    if (f && near > 0.1 && n > 0.25 && Math.random() < 0.12 * n) { const A = Math.random() * 6.28, d = 3 + Math.random() * 12, x = f.x + Math.cos(A) * d, z = f.z + Math.sin(A) * d; if (Math.hypot(x, z) < 58) r.mote(x, Math.max(this.ground(x, z), p.stone.floor(x, f.y + 4, z)) + 0.2 + Math.random() * 1.5, z, 0.1, 0.22, 0.06, 4 + Math.random() * 3, 0.07, COLD, 0.7 * n); }
  }
  private sing(dt: number, c: Ctx, near: number) {
    if ((this.hum -= dt) < 0) { this.hum = 8 + Math.random() * 5; if (near > 0.05) c.audio.drone(noteOf(Math.random() * 0.4) - 12, near * (0.3 + 0.5 * this.night), 7); }
    const p = this.plan!, L = p.lock;
    // It hums what it would like to hear.
    if (L instanceof PitchLock && !L.done && this.near(0, DOOR.z, 26) > 0 && (this.hint -= dt) < 0) { this.hint = 15; this.play(c, 0.5); }
  }
  private queue: ReturnType<typeof setTimeout>[] = [];
  private play(c: Ctx, near: number) { const L = this.plan!.lock as PitchLock; L.want.forEach((w, i) => this.queue.push(setTimeout(() => c.audio.chime(noteOf(w / 4), near, 0.7), i * 620))); }

  private touch(i: number) {
    const p = this.plan!, w = this.works!, L = p.lock, c = this.c, it = L.items()[i]!, r: Answer = L.use(i), x = it.x, z = it.z, y = p.Y + 1.3, G = this.skin.gain.value;
    if (r.how === 'wrong') { w.wrong = 0; c.audio.deny(); c.audio.chime(44, 0.8, 0.5); return; }
    if (r.how === 'nothing') { c.audio.deny(); return; }
    if (r.how === 'turn') { c.audio.grind(0.45, 0.45); if (L.kind === 'beam') c.audio.chime(noteOf(r.pitch ?? 0.3) + 12, 0.35, 0.5); this.rays.puff(2, x, p.Y + 0.4, z, 0.5, this.haze, { size: 0.4, a: 0.2 }); }
    if (r.how === 'lift') c.audio.grind(0.25, 0.3);
    if (r.how === 'set') { c.audio.thump(0.8, 5); c.audio.chime(noteOf(r.pitch ?? 0), 0.5); this.rays.puff(3, x, p.Y + 0.5, z, 0.5, this.haze, { size: 0.4, a: 0.2 }); }
    if (r.how === 'note' || (r.how === 'done' && L.kind === 'pitch')) { w.right = 0.6; c.audio.chime(noteOf(r.pitch ?? 0), 1); this.rays.ring(x, p.Y + 0.05, z, 1.6, COLD, G); for (let k = 0; k < 8; k++) this.rays.mote(x, y, z, Math.random() - 0.5, 0.8 + Math.random(), Math.random() - 0.5, 1.1, 0.1, COLD, G); }
    if (r.how === 'done') this.solved();
  }
  private solved() {
    const c = this.c, w = this.works!;
    w.right = 0; this.swing = 0;
    [0.2, 0.45, 0.7, 1].forEach((n, i) => this.queue.push(setTimeout(() => c.audio.chime(noteOf(n), 0.9, 1.3), 180 + i * 150)));
  }

  acts(feet: V3): Act[] {
    const p = this.plan, w = this.works, f = this.feet, c = this.c, out: Act[] = [];
    if (!p || !w || !f || feet.distanceToSquared(this.seat.origin) > 90 * 90) return out;
    const L = p.lock;
    if (!L.done) {
      L.items().forEach((it, i) => { if (Math.abs(it.x - f.x) + Math.abs(it.z - f.z) < 5) out.push({ key: `lock${i}`, pos: this.at(it.x, p.Y, it.z), reach: 2.05, label: it.label, do: () => this.touch(i) }); });
      const s = p.socket, at = this.at(s.x, s.y, s.z + 0.5);
      if (c.pack.count('keystone')) out.push({ key: 'key', pos: at, reach: 1.7, label: 'Fit a keystone', hold: 1.2, do: () => { if (!c.pack.take('keystone')) return; L.finish(); c.audio.chime(62, 1); c.say('The door is unlocked', 'The keystone was used up.'); this.solved(); } });
      else if (L instanceof PitchLock) out.push({ key: 'listen', pos: this.at(0, s.y, DOOR.z + 0.9), reach: 2, label: 'Listen at the door', do: () => { this.play(c, 1); this.hint = 15; } });
    }
    this.coffers.forEach((k, i) => { if (!k.open) out.push({ key: `coffer${i}`, pos: this.at(k.at.x, k.at.y, k.at.z), reach: 2.2, label: 'Open the coffer', hold: 0.7, do: () => { k.open = true; c.done(this.site, `coffer${i}`); c.audio.grind(0.6, 0.8); c.loot(this.site, 'relic', 40 + i, 'From the coffer'); } }); });
    if (w.open >= 1) out.push({ key: 'down', pos: this.at(p.down.x, p.down.y, p.down.z), reach: 2.1, label: 'Go down', off: this.vault?.ready ? null : 'The way down is still opening. Wait a moment', do: () => this.descend() });
    const g = this.sentry;
    if (g?.dead && !c.has(this.site, 'sentryloot')) out.push({ key: 'sentry', pos: this.at(g.pose.x, g.pose.y - 0.6, g.pose.z), reach: 3, label: 'Search the machine', hold: 0.8, do: () => { c.done(this.site, 'sentryloot'); c.loot(this.site, 'wreck', 61, 'From the machine'); } });
    return out;
  }
  private descend() { const c = this.c; c.audio.grind(0.4, 1.2); c.audio.drone(33, 0.9, 10); c.enter(new Vault(this.vault!, this.site, c, () => { this.robbed = true; }), this.site); }

  // ---- Solid

  private in(p: V3): V3 | null { return this.plan && p.distanceToSquared(this.seat.origin) < 105 * 105 ? this.seat.local(p, a) : null; }
  collide(p: V3, r: number) {
    const l = this.in(p); if (!l) return;
    const y = l.y; this.pinned.copy(l);
    const hit = this.plan!.stone.collide(this.pinned, r); if (this.sentry?.push(this.pinned, r) || hit) this.seat.global(this.pinned.x, y, this.pinned.z, p);
  }
  floor(p: V3) { const l = this.in(p); return l ? this.site.h + this.under(l.x, l.y, l.z) : -Infinity; }
  ceiling(p: V3) { const l = this.in(p); return l ? this.site.h + this.plan!.stone.ceiling(l.x, l.y, l.z) : Infinity; }
  blocked(p: V3) { const l = this.in(p); return !!l && (this.plan!.stone.blocked(l.x, l.y, l.z, 0.12) || l.y < this.plan!.drift(l.x, l.z)); }

  override dispose() {
    this.queue.forEach(clearTimeout);
    super.dispose();
    this.works?.dispose(); this.sentry?.dispose(); this.vault?.dispose(); for (const k of this.coffers) k.dispose();
  }
}
export const ruin = (site: Site, body: PlanetBody, c: Ctx): Place => new Ruin(site, body, c);
