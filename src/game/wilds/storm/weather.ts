import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { Bolts, Drops, Lamps, type Bolt, type Veil } from '../../../render/wilds/storm-bolts';
import type { Cloud, Palette } from '../../../render/wilds/storm-cloud';
import type { P3, Shape } from '../../../render/wilds/storm-field';
import type { WildCtx } from '../kit';
import { Sounds } from './sound';

type V3 = THREE.Vector3; type Rgb = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Metres from the line within which lightning is caught, and within which it still throws a ship about. */
export const CATCH = 340, SINGE = 950;
/** Metres a second that thunder goes. Slow for the size of the place, or it would be over the hill before anybody heard it. */
const SOUND = 1500;
export type Kind = /** Goes by, to be caught. */ 'free' | /** To the next buoy: caught, it carries the ship along. */ 'ride' | /** Meant for the player. */ 'aimed' | /** Not to be caught by anybody. */ 'show';
export interface Strike { a: V3; b: V3; kind: Kind; t: number; wait: number; hurt: number; thread: Bolt; rgb: Rgb; width: number; done?: (caught: boolean) => void; dead: boolean }
/** Nearest point of a line to `p`, and how far along it is. */
export const along = (a: V3, b: V3, p: V3, out: V3): number => { const d = out.copy(b).sub(a), L = d.lengthSq(), k = L > 1 ? clamp((p.x - a.x) * d.x / L + (p.y - a.y) * d.y / L + (p.z - a.z) * d.z / L, 0, 1) : 0; out.multiplyScalar(k).add(a); return k; };

interface Flick { slot: number; t: number; beats: number[]; power: number; rgb: Rgb }
/** Everything that flashes, bangs or blows in there: what is about to strike, what has, and who is standing in it. */
export class Weather {
  readonly bolts: Bolts; readonly lamps: Lamps; readonly drops: Drops; readonly sounds: Sounds; readonly strikes: Strike[] = [];
  /** Lightning the ship is holding, 0 to 3. */ held = 0; /** How lively it is outside, 0 to 1. */ mood = 1;
  /** What the last flashes throw on things here, and from where (system axes). */ readonly shine = new THREE.Color(); readonly from = V(0, 1, 0);
  /** Metres of thick cloud about, 0 to 1, and how much sun is left. */ thick = 0; sun = 1;
  private flicks: Flick[] = []; private late: { t: number; near: number; size: number }[] = []; private next = 1; private tick = 0; private p = V(); private q = V(); private k: P3 = { x: 0, y: 0, z: 0 }; private hum = 0; private readonly inv: THREE.Quaternion;
  constructor(private c: WildCtx, readonly shape: Shape, readonly cloud: Cloud, readonly pal: Palette, private turn: THREE.Quaternion) {
    this.inv = turn.clone().invert(); const v: Veil = { sky: cloud.sky, turn: this.inv }, w = c.world; this.bolts = new Bolts(w, c.at, v); this.lamps = new Lamps(w, c.at, v); this.drops = new Drops(w, c.at); this.sounds = new Sounds(c.audio);
  }
  get bolt(): Rgb { return this.pal.bolt; }
  /** Local kilometres to system metres, and back. */
  out(p: P3, o = V()): V3 { return o.set(p.x, p.y, p.z).multiplyScalar(1000).applyQuaternion(this.turn).add(this.c.at); }
  into(p: V3, o: P3 = this.k): P3 { const q = this.q.copy(p).sub(this.c.at).applyQuaternion(this.inv); o.x = q.x / 1000; o.y = q.y / 1000; o.z = q.z / 1000; return o; }

  /** Lightning now. Returns the bolt. */
  hit(a: V3, b: V3, o: { width?: number; power?: number; rgb?: Rgb; arms?: number; jag?: number; life?: number; hold?: boolean; quiet?: boolean; size?: number } = {}): Bolt {
    const at = this.c.at, rgb = o.rgb ?? this.bolt, s = this.bolts.add({ a: a.clone().sub(at), b: b.clone().sub(at), width: o.width ?? 16, rgb, arms: o.arms ?? 1, jag: o.jag ?? 1, power: o.power ?? 5, life: o.life ?? 0.9, hold: o.hold, grow: 0.07 });
    if (!o.quiet) { this.flash(a, b, 5 * (o.size ?? 1), 3.2, rgb); along(a, b, this.c.here, this.p); this.boom(this.p.distanceTo(this.c.here), o.size ?? 1); } return s;
  }
  /** Lights the cloud from inside along a line. `reach` km. The first of the lights is kept for the heart. */
  flash(a: V3, b: V3, power: number, reach: number, rgb: Rgb = this.bolt, beats?: number[]) {
    let slot = 1; for (; slot < 6 && this.flicks.some((f) => f.slot === slot); slot++); if (slot > 5) { const f = this.flicks.shift()!; slot = f.slot; }
    const F = this.cloud.flashes[slot]!; F.reach = reach; const p = this.into(a); F.a.set(p.x, p.y, p.z); this.into(b); F.b.set(p.x, p.y, p.z); if (!beats) { beats = [0]; for (let i = 0, t = 0; i < 2 + Math.random() * 3; i++) beats.push((t += 0.05 + Math.random() * 0.17)); } this.flicks.push({ slot, t: 0, beats, power, rgb });
  }
  /** The sound of it gets here when it gets here. */
  boom(far: number, size = 1) { if (far < 60e3) this.late.push({ t: Math.min(far / SOUND, 16), near: clamp(1 - far / 9000, 0, 1) ** 1.6, size: size * clamp(1.15 - far / 60e3, 0, 1) }); }
  /** Lays a shimmer where it is going to strike. */
  warn(a: V3, b: V3, wait: number, kind: Kind, o: { hurt?: number; rgb?: Rgb; width?: number; done?: (caught: boolean) => void } = {}): Strike {
    const at = this.c.at, rgb = o.rgb ?? this.bolt, s: Strike = { a: a.clone(), b: b.clone(), kind, t: 0, wait, hurt: o.hurt ?? 0, rgb, width: o.width ?? 20, done: o.done, dead: false, thread: this.bolts.add({ a: a.clone().sub(at), b: b.clone().sub(at), width: 7, rgb, thread: true, power: 1.7 }) }; this.strikes.push(s); return s;
  }
  drop(s: Strike) { s.dead = true; this.bolts.stop(s.thread); }
  /** The one the player might want: the soonest that is near enough to get to. */
  get best(): Strike | null { let o: Strike | null = null, bd = 7000; for (const s of this.strikes) if (!s.dead && s.kind !== 'show') { along(s.a, s.b, this.c.here, this.p); const d = this.p.distanceTo(this.c.here) + (s.kind === 'ride' ? -2500 : 0); if (d < bd) { bd = d; o = s; } } return o; }
  /** `caught` is told of the ones the player was on when they went. */
  update(dt: number, caught: (s: Strike) => void, near: (s: Strike, far: number, at: V3) => void) {
    const c = this.c, here = c.here; let hum = 0;
    for (const s of this.strikes) {
      if (s.dead) continue; s.t += dt; const k = clamp(s.t / s.wait, 0, 1); s.thread.k = k * k; along(s.a, s.b, here, this.p); const d = this.p.distanceTo(here); hum = Math.max(hum, k * clamp(1.3 - d / 2600, 0, 1));
      if (s.t < s.wait) continue;
      this.drop(s); this.hit(s.a, s.b, { width: s.width, power: 6, rgb: s.rgb, size: 1.15 }); const at = this.p.clone(); along(s.a, s.b, here, at); const got = d < CATCH && s.kind !== 'show'; if (got) caught(s); else if (d < 5000) near(s, d, at); s.done?.(got);
    }
    for (let i = this.strikes.length - 1; i >= 0; i--) if (this.strikes[i]!.dead) this.strikes.splice(i, 1);
    this.hum += (hum - this.hum) * Math.min(1, dt * 6); if ((this.tick -= dt) < 0 && hum > 0.25) { this.sounds.taut(hum); this.tick = 0.26 - hum * 0.18; }
    for (let i = this.late.length - 1; i >= 0; i--) if ((this.late[i]!.t -= dt) <= 0) { const l = this.late.splice(i, 1)[0]!; this.sounds.thunder(l.near, l.size); if (l.near > 0.3) c.shake(l.near * 0.55 * Math.min(1.4, l.size)); }
    this.ambient(dt); this.glow(dt); this.bolts.update(dt, c.time);
  }
  /** A storm that is only frightening where one is looking would be a poor one, but it may as well mostly be there. */
  private ambient(dt: number) {
    if ((this.next -= dt * (0.25 + 0.75 * this.mood)) > 0) return; const c = this.c, far = c.far; this.next = (0.35 + Math.random() * 1.3) * (far > 80e3 ? 0.8 : 1);
    let x = 0, y = 0, z = 0; const me = this.into(c.here, { x: 0, y: 0, z: 0 }), f = V(0, 0, -1).applyQuaternion(c.flight.quat).applyQuaternion(this.inv);
    for (let i = 0; i < 8; i++) { if (far > 75e3 || i > 4) { const a = Math.random() * 6.283, r = 12 + Math.random() * 38; x = Math.cos(a) * r; z = Math.sin(a) * r; y = -9 + Math.random() * 24; } else { const d = 7 + Math.random() * 22, s = d * 0.75; x = me.x + f.x * d + (Math.random() - 0.5) * s; y = me.y + f.y * d + (Math.random() - 0.4) * s * 0.7; z = me.z + f.z * d + (Math.random() - 0.5) * s; } this.k.x = x; this.k.y = y; this.k.z = z; const q = this.shape.depth(this.k); if (q > 0.6 && q < 5) break; }
    const a = this.out({ x, y, z }), L = 3 + Math.random() * 7, b = this.out({ x: x + (Math.random() - 0.5) * L, y: y - Math.random() * L * 0.7, z: z + (Math.random() - 0.5) * L }), d = a.distanceTo(c.here), near = clamp(1.4 - d / 40e3, 0.35, 1);
    // Some of it can be seen for what it is.
    if (Math.random() < 0.45 && d > 5000) { this.bolts.add({ a: a.clone().sub(c.at), b: b.clone().sub(c.at), width: 26, rgb: this.bolt, power: 5, arms: 1.1, life: 0.8 }); }
    this.flash(a, b, (5 + Math.random() * 8) * (0.4 + 0.6 * this.mood) * (far > 70e3 ? 1.7 : 1), 3.4 + Math.random() * 3.2); if (Math.random() < 0.8) this.boom(d, 0.5 + 0.5 * near);
  }
  /** What the lights are doing this moment. */
  private glow(dt: number) {
    const C = this.cloud, here = this.into(this.c.here, { x: 0, y: 0, z: 0 }), dark = Math.exp(-dt * 9); this.shine.multiplyScalar(dark); let top = this.steady ? 1 : 0;
    if (!this.steady) { const F = C.flashes[0]!; F.r = F.g = F.bl = 0; F.a.set(0, 1.5, 0); F.b.set(0, 1.5, 0); }
    for (let i = this.flicks.length - 1; i >= 0; i--) {
      const f = this.flicks[i]!, F = C.flashes[f.slot]!; f.t += dt; let v = 0; f.beats.forEach((t, n) => { if (f.t >= t) v = Math.max(v, Math.exp(-(f.t - t) * 12) * (n === 0 ? 1 : 0.85 - n * 0.09)); });
      if (f.t > f.beats[f.beats.length - 1]! + 0.5) { v = 0; this.flicks.splice(i, 1); } { const s = V(here.x, here.y, here.z), n = V(); along(F.a, F.b, s, n); v *= clamp(n.distanceTo(s) / F.reach, 0.05, 1) ** 0.6; } F.r = f.rgb[0] * v * f.power; F.g = f.rgb[1] * v * f.power; F.bl = f.rgb[2] * v * f.power; if (v > 0) top = Math.max(top, f.slot + 1);
      const dx = (F.a.x + F.b.x) / 2 - here.x, dy = (F.a.y + F.b.y) / 2 - here.y, dz = (F.a.z + F.b.z) / 2 - here.z, l = Math.hypot(dx, dy, dz) / F.reach, k = v * f.power * Math.exp(-l * 1.1) / (0.12 + l * l) * 0.3; if (k > this.shine.r + this.shine.g + this.shine.b) { this.shine.setRGB(f.rgb[0] * k, f.rgb[1] * k, f.rgb[2] * k); this.from.set(dx, dy + 1e-3, dz).normalize().applyQuaternion(this.turn); }
    }
    C.lit = top;
  }
  /** The first light is on all the time: something is burning in the eye. */ steady = false;
  lamp0(at: P3, power: number, reach: number, rgb: Rgb) { const F = this.cloud.flashes[0]!; F.a.set(at.x, at.y, at.z); F.b.copy(F.a); F.reach = reach; F.r = rgb[0] * power; F.g = rgb[1] * power; F.bl = rgb[2] * power; this.steady = power > 0; }
  bed(heart: number, rate: number, wind: number) { this.sounds.tend(wind, this.thick, this.hum, heart, rate); }
  clear() { for (const s of this.strikes) this.drop(s); this.strikes.length = 0; }
  dispose() { this.bolts.dispose(); this.lamps.dispose(); this.drops.dispose(); this.sounds.dispose(); }
}
