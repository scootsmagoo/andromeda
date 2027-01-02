import * as THREE from 'three';
import { TAU, clamp, smoothstep, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { mineralMat } from '../../render/mineral';
import { Plume, type Vent } from '../../render/plume';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { Sprig, sprigUniforms } from '../../render/sprig';
import { itemGeo, thingMat } from '../../render/things';
import type { Site } from '../../universe/sites';
import type { PlanetType } from '../../universe/types';
import { Box } from '../box';
import type { Act, Ctx, Place } from '../field';
import { litter } from '../loose';

/**
 * Hot ground: terraces round a big vent, half a dozen small ones, and two pools the colour of a parrot. Everything goes off to
 * a timetable of its own, with a few seconds of muttering first. Standing on one when it does is the quickest way up there is.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), N = 128, W = 41, STEP = (2 * W) / N;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => { const k = clamp(t, 0, 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
interface Look { crust: Rgb; edge: Rgb; pool: readonly Rgb[]; glow: number; hot: string; item: string; steam: Rgb }
const WARM: Look = { crust: [0.62, 0.55, 0.42], edge: [0.55, 0.27, 0.08], pool: [[0.01, 0.07, 0.26], [0.01, 0.2, 0.32], [0.05, 0.36, 0.2], [0.5, 0.42, 0.05], [0.55, 0.2, 0.02], [0.3, 0.07, 0.02]], glow: 0.02, hot: 'This water is scalding. Get out of it.', item: 'sulphur', steam: [0.92, 0.95, 1] };
const LOOK: Partial<Record<PlanetType, Look>> = {
  ice: { crust: [0.62, 0.72, 0.8], edge: [0.3, 0.52, 0.7], pool: [[0.005, 0.03, 0.14], [0.01, 0.1, 0.3], [0.04, 0.26, 0.42], [0.2, 0.5, 0.6], [0.5, 0.66, 0.72], [0.6, 0.7, 0.78]], glow: 0.05, hot: 'This water is cold enough to hurt you. Get out of it.', item: 'frost', steam: [0.85, 0.93, 1] },
  molten: { crust: [0.1, 0.082, 0.075], edge: [0.34, 0.2, 0.03], pool: [[1, 0.42, 0.06], [1, 0.3, 0.03], [0.85, 0.16, 0.01], [0.3, 0.05, 0.01], [0.42, 0.27, 0.03], [0.16, 0.11, 0.05]], glow: 2.4, hot: 'This is lava. Get out of it.', item: 'sulphur', steam: [0.75, 0.68, 0.55] },
  desert: { ...WARM, crust: [0.66, 0.5, 0.34], edge: [0.56, 0.2, 0.05] },
  exotic: { ...WARM, crust: [0.5, 0.42, 0.55], edge: [0.45, 0.1, 0.4], pool: [[0.12, 0.01, 0.3], [0.05, 0.1, 0.45], [0.02, 0.4, 0.42], [0.2, 0.55, 0.2], [0.6, 0.45, 0.1], [0.5, 0.1, 0.35]], glow: 0.12, item: 'lumen' },
  barren: { ...WARM, crust: [0.5, 0.47, 0.44], edge: [0.42, 0.24, 0.12] },
};
/** How high a spout goes, metres: a small world lets it go a good deal higher. */
export const spoutHeight = (gravity: number, main: boolean) => (main ? 27 : 10) * clamp((9.8 / gravity) ** 0.45, 0.75, 2.6);
/** Seconds until a vent next goes off, or since it did if it is going now (then negative). Pure: the timetable is the site's. */
export function spoutAt(seed: number, i: number, time: number): { from: number; last: number; every: number } {
  const r = new Rng(hash32(seed, i, 0x6e7)), every = i ? r.range(17, 38) : r.range(30, 40), last = i ? r.range(2.6, 4) : 5.5, off = r.range(0, every);
  return { from: Math.floor((time + off) / every) * every - off, last, every };
}
interface Mouth extends Vent { main: boolean; muttered: number; roared: number }

export class Geysers implements Place {
  private seat: Seat; private group = new THREE.Group(); private h = new Float32Array((N + 1) ** 2); private look: Look; private mouths: Mouth[] = []; private pools: { x: number; z: number; r: number; y: number }[] = [];
  private u = sprigUniforms(); private mat: THREE.Material; private trash: THREE.BufferGeometry[] = []; private plume: Plume; private box: Box; private gem: THREE.Mesh; private lamps: PlanetBody['lamps'] = []; private clear: { pos: V3; r: number };
  private flung = 0; private fell = 0; private scald = 0; private told = false; private seed: number;
  constructor(readonly site: Site, private body: PlanetBody, private c: Ctx) {
    const s = this.seat = new Seat(body, site.dir, site.h, site.turn), r = new Rng(site.seed), L = this.look = LOOK[body.def.type] ?? WARM, g = body.def.gravity, k = new Sprig();
    this.seed = site.seed;
    this.clear = { pos: s.origin.clone(), r: 36 }; body.cleared = [...body.cleared, this.clear];
    this.group.position.copy(s.origin); this.group.quaternion.copy(s.quat); body.group.add(this.group);
    // Where everything is.
    const spots: { x: number; z: number; r: number; tall: number }[] = [{ x: 0, z: 0, r: 17, tall: 4.4 }];
    for (let i = 0; i < 5; i++) { const a = i * 1.18 + r.range(-0.2, 0.2) + 0.5, q = r.range(20, 31); spots.push({ x: Math.cos(a) * q, z: Math.sin(a) * q, r: r.range(4, 6.5), tall: r.range(0.7, 1.5) }); }
    for (let i = 0; i < 2; i++) { const a = 0.5 + 5 * 1.18 + 0.15 + i * 0.62, q = 19 + i * 8; this.pools.push({ x: Math.cos(a) * q, z: Math.sin(a) * q, r: i ? 4.2 : 6.6, y: 0 }); }
    const w = Array.from({ length: 9 }, (_, i) => ({ a: r.range(0, TAU), f: 0.16 + i * 0.11, p: r.range(0, TAU), k: 1 / (1 + i * 0.7) })), wob = (x: number, z: number) => w.reduce((n, q) => n + Math.sin((x * Math.cos(q.a) + z * Math.sin(q.a)) * q.f * 2 + q.p) * q.k, 0) * 0.3;
    for (const p of this.pools) p.y = s.ground(p.x, p.z) + 0.42;
    const wet = new Float32Array(this.h.length), col: Rgb[] = [], TREAD = 0.42;
    const rgb = (list: readonly Rgb[], f: number): Rgb => { const q = clamp(f, 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(q)); return mix(list[i]!, list[i + 1]!, q - i); };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const o = j * (N + 1) + i, x = i * STEP - W, z = j * STEP - W, d0 = Math.hypot(x, z), G = s.ground(x, z), n = wob(x, z), out = smoothstep(27 + n * 5, 40, d0);
      let y = 0.24 * (1 - out) - out * 0.5, c: Rgb = mix(L.crust, L.edge, smoothstep(0.1, 0.9, 0.35 + n * 0.45 + d0 / 60) * (L.glow > 1 ? 0.45 : 1)), wt = 0;
      for (const [m, q] of spots.entries()) {
        const d = Math.hypot(x - q.x, z - q.z) + n * (m ? 0.5 : 1.9), f = clamp(1 - d / q.r, 0, 1);
        if (f <= 0) continue;
        // Steps, each with a lip that holds water back: flat, then a rim, then down to the next.
        const lift = q.tall * f ** (m ? 1.2 : 1.35), t = lift / TREAD, st = Math.floor(t), e = t - st, y1 = (st + smoothstep(0.0, 0.34, e)) * TREAD + Math.exp(-(((e - 0.36) / 0.09) ** 2)) * 0.075;
        if (y1 + 0.24 > y) { y = y1 + 0.24 * (1 - out); const pond = smoothstep(0.42, 0.56, e) * (f < 0.93 ? 1 : 0) * smoothstep(0.02, 0.12, f); c = mix(mix(L.crust, [0.86, 0.84, 0.78], (body.def.type === 'molten' ? 0 : 0.5) * smoothstep(0.1, 0.4, e)), L.edge, (1 - smoothstep(0, 0.35, e)) * 0.75); if (pond > 0) c = mix(c, L.pool[1 + ((st + m) % 3 === 0 ? 1 : 0)]!, pond * 0.82); wt = pond; }
      }
      for (const p of this.pools) {
        const d = Math.hypot(x - p.x, z - p.z) + n * 0.55, f = d / p.r;
        if (f > 1.9) continue;
        const py = p.y - G; if (f < 1) { y = py - 0.05; wt = 1 - smoothstep(0.82, 1, f); } else { y = Math.max(y * smoothstep(1, 1.9, f), py * (1 - smoothstep(1.02, 1.7, f)) + 0.05 * Math.exp(-(((f - 1.06) / 0.05) ** 2)) + 0.2 * smoothstep(1.3, 1.9, f)); }
        // Hottest and bluest in the middle; what lives round the edge comes in colours.
        c = f < 1.32 ? rgb(L.pool, f / 1.32 + n * 0.04) : mix(L.pool[5]!, c, smoothstep(1.32, 1.9, f));
        // It runs over, on one side, and leaves a mark.
      }
      this.h[o] = G + y; wet[o] = wt; col.push(c);
    }
    const y = (i: number, j: number) => this.h[j * (N + 1) + i]!;
    k.sheet(N, N, (i, j) => { const o = j * (N + 1) + i, x = i * STEP - W, z = j * STEP - W, pool = this.pools.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 1.1); return { p: [x, y(i, j) - this.sag(x, z), z], c: col[o]!, glow: wet[o]! * (pool ? 1 : 0.25) * L.glow, sway: wet[o]! }; });
    this.mat = mineralMat(c.world, body.lit, { u: this.u });
    const crust = new THREE.Mesh(this.keep(k.build()), this.mat); crust.receiveShadow = crust.castShadow = true; this.group.add(crust);
    // The mouths themselves: a collar of old mineral round a hole that goes down further than anybody has looked.
    const v = new Sprig();
    spots.forEach((q, m) => {
      const top = this.level(q.x, q.z), R = m ? 0.62 : 1.35, tall = m ? 0.38 : 0.8;
      v.at(q.x, top - this.sag(q.x, q.z) - 0.08, q.z, () => {
        v.sheet(26, 9, (i, j) => { const a = (i / 26) * TAU, f = j / 9, b = 1 + 0.13 * Math.sin(a * 5 + m) + 0.07 * Math.sin(a * 11 + m * 2), rad = f < 0.55 ? R * (1.95 - f * 1.5) * b : R * (1.12 - (f - 0.55) * 0.75) * b, hh = !j ? -1.5 : f < 0.55 ? tall * Math.sin((f / 0.55) * Math.PI * 0.5) * (1 + 0.2 * Math.sin(a * 5 + m)) - 0.35 * (1 - f / 0.55) : tall * (1 - (f - 0.55) * 4.4); return { p: [Math.cos(a) * rad, hh, Math.sin(a) * rad], c: f > 0.66 ? mix(L.edge, [0.01, 0.01, 0.012], (f - 0.66) * 4) : mix(L.crust, L.edge, 0.25 + 0.5 * Math.sin(a * 5 + m) ** 2 * f), glow: L.glow > 1 && f > 0.8 ? 6 : 0, sway: 0 }; });
      });
      const H = spoutHeight(g, !m), t = spoutAt(site.seed, m, c.time);
      this.mouths.push({ x: q.x, y: top + tall * 0.4 - this.sag(q.x, q.z), z: q.z, speed: Math.sqrt(2 * g * H), wide: m ? 0.55 : 1.15, from: t.from, last: t.last, main: !m, muttered: 0, roared: t.from });
    });
    const col2 = new THREE.Mesh(this.keep(v.build()), this.mat); col2.castShadow = col2.receiveShadow = true; this.group.add(col2);
    this.plume = new Plume(c.world, body, s.origin, s.quat, this.mouths, { tint: L.steam, air: !!body.def.atmosphere });
    // Something for whoever climbs up between times.
    const gem = this.gem = new THREE.Mesh(itemGeo('lumen'), thingMat(c.world, body.lit).mat); gem.scale.setScalar(2.3); gem.position.set(1.95, this.level(1.95, 1.2) - 0.05, 1.2); gem.visible = !c.has(site, 'gem'); gem.castShadow = true; this.group.add(gem);
    const a = r.range(0, TAU), bx = Math.cos(a) * 34, bz = Math.sin(a) * 34;
    this.box = new Box(c.world, body.lit, this.group, 'crate', { at: [bx, this.level(bx, bz) - this.sag(bx, bz) - 0.03, bz], turn: r.range(0, 6), seed: site.seed ^ 0x77, tier: site.tier, name: 'Surveyor’s crate', open: c.has(site, 'box'), done: () => c.done(site, 'box') });
    for (const p of this.pools) this.lamps.push({ pos: s.global(p.x, p.y + 1.2, p.z, V()), rgb: L.glow > 1 ? [5, 1.6, 0.3] : [0.1, 0.42, 0.5], reach: p.r * 2.6 });
    litter(c.touch.loose, this, site.seed, 9, (i) => { const q = new Rng(hash32(site.seed, i, 0x51)), b = q.range(0, TAU), d = q.range(17, 36), x = Math.cos(b) * d, z = Math.sin(b) * d; return this.pools.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 1.3) ? null : s.global(x, this.level(x, z), z, V()); }, ['rock', 'rock', 'rock', 'bone', 'tin'], { tint: undefined });
  }
  private keep(g: THREE.BufferGeometry) { this.trash.push(g); return g; }
  /** The seat is flat and the world is not. */
  private sag(x: number, z: number) { return (x * x + z * z) / (2 * this.seat.level); }
  /** Top of the crust, patch metres. */
  private level(x: number, z: number) {
    const a = clamp((x + W) / STEP, 0, N - 0.001), b = clamp((z + W) / STEP, 0, N - 0.001), i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, h = this.h, o = j * (N + 1) + i;
    return (h[o]! * (1 - u) + h[o + 1]! * u) * (1 - w) + (h[o + N + 1]! * (1 - u) + h[o + N + 2]! * u) * w;
  }
  floor(p: V3) {
    const q = this.seat.local(p, D); if (Math.abs(q.x) > W || Math.abs(q.z) > W) return -Infinity;
    // Up the collar of a mouth, and down inside it.
    let f = this.level(q.x, q.z); for (const m of this.mouths) { const R = m.main ? 1.35 : 0.62, d = Math.hypot(q.x - m.x, q.z - m.z) / R, tall = m.main ? 0.8 : 0.38; if (d < 2) { const k = (1.98 - d) / 1.5 / 0.55, top = m.y + this.sag(q.x, q.z) - tall * 0.4 - 0.08; f = Math.max(f, top + (d > 1.12 ? tall * Math.sin(clamp(k, 0, 1) * Math.PI * 0.5) - 0.35 * (1 - k) : tall * clamp(1 - (1.12 - d) / 0.35, 0, 1))); } }
    return f + this.site.h;
  }
  /** The crust is as solid from the side as from above: a camera behind somebody on the rim stays out of it. */
  blocked(p: V3) { return p.length() - this.body.def.radius < this.floor(p) - 0.04; }
  collide(p: V3, r: number) { const l = this.seat.local(p, V()), y = l.y; if (l.lengthSq() > 2500) return; const x = l.x, z = l.z; this.box.collide(l, r); if (l.x !== x || l.z !== z) this.seat.global(l.x, y, l.z, p); }
  update(dt: number, c: Ctx) {
    const t = this.u.uTime.value = c.time % 36_000, s = this.seat, me = s.local(c.near, V()), near = 1 / (1 + Math.max(0, me.length() - 10) / 40);
    this.box.update(dt, c);
    for (const l of this.lamps) if (!this.body.lamps.includes(l)) this.body.lamps.push(l);
    if (!c.room && me.length() < 30 && c.feet) c.found(this.site, 'Hot ground, going off like clockwork');
    for (const [i, m] of this.mouths.entries()) {
      const q = spoutAt(this.seed, i, t); m.from = q.from; m.last = q.last;
      const to = q.from + q.every - t, d = Math.hypot(me.x - m.x, me.z - m.z), loud = c.room ? 0 : (m.main ? 1 : 0.55) / (1 + d / (m.main ? 26 : 12));
      if (to < 3 && m.muttered !== q.from) { m.muttered = q.from; c.audio.spout(0, loud); }
      if (m.roared !== q.from) { m.roared = q.from; if (t - q.from < 1) { c.audio.spout(1, loud); if (m.main && d < 40) c.shake(0.5 * near); } }
      const since = t - q.from;
      if (since > m.last * 0.7 || c.room) continue;
      const at = s.global(m.x, m.y, m.z, V()), up = at.clone().normalize();
      c.touch.loose.gust(at, m.main ? 2.6 : 1.5, up.clone().multiplyScalar(m.speed * dt * 9));
      const w = c.walker;
      if (!w || !c.feet || d > (m.main ? 2 : 1.25) || me.y - m.y > 4 || this.flung > 0) continue;
      // Up you go.
      const v = m.speed * (m.main ? 1.12 : 1.05); w.vel.multiplyScalar(0.5).addScaledVector(up, v); w.grounded = false; w.fuel = 1; this.flung = 2.5; this.fell = 0; c.hurt(5); c.shake(0.9); c.audio.whoosh(1);
      if (!this.told) { this.told = true; c.say('A geyser threw you up', 'Hold Space to use your jetpack before you land.'); }
    }
    // What came after going up.
    this.flung -= dt;
    const w = c.walker;
    if (w && this.flung > -20) { const vy = w.vel.dot(D.copy(w.pos).normalize()); if (!w.grounded) this.fell = Math.max(this.fell * 0.9, -vy); else if (this.flung < 2) { if (this.fell > 12) { c.hurt((this.fell - 11) * 4); c.shake(0.8); w.shove(V(), 0.6); } this.flung = -99; } }
    if (w && c.feet && !c.room && (this.scald -= dt) <= 0) for (const p of this.pools) if (Math.hypot(me.x - p.x, me.z - p.z) < p.r * 0.95 && me.y < p.y + 0.4) { this.scald = 0.6; c.hurt(6); c.audio.splash(0.5); if (this.dipped !== p) { this.dipped = p; c.say('This pool hurts you', this.look.hot, true); } }
    this.plume.update(t);
  }
  private dipped: object | null = null;
  acts(feet: V3): Act[] {
    const c = this.c, s = this.seat, out = feet.distanceTo(s.origin) < 45 ? this.box.acts((p, o) => s.global(p.x, p.y + this.sag(p.x, p.z), p.z, o)) : [];
    if (this.gem.visible) out.push({ key: 'gem', pos: s.global(this.gem.position.x, this.gem.position.y, this.gem.position.z, V()), reach: 1.7, label: 'Prise the crystal out of the rim', hold: 1.5, do: () => {
      this.gem.visible = false; c.done(this.site, 'gem'); const items = [{ id: 'lumen', n: 1 + this.site.tier }, { id: this.look.item, n: 4 + this.site.tier * 2 }];
      c.say('Crystal taken', c.pack.loot({ items, credits: 0, arm: null })); c.audio.confirm(); c.touch.pop({ items }, s.global(this.gem.position.x, this.gem.position.y + 0.3, this.gem.position.z, V()), feet.clone().normalize());
    } });
    return out;
  }
  get quarry() { return this.box.quarry; }
  scan(feet: V3) { if (feet.distanceTo(this.seat.origin) > 70) return null; const q = spoutAt(this.seed, 0, this.c.time); return `The big geyser erupts in ${Math.max(1, Math.round(q.from + q.every - this.c.time))} seconds`; }
  dispose() {
    this.box.dispose(); this.plume.dispose(); this.group.removeFromParent(); this.mat.dispose(); for (const g of this.trash) g.dispose();
    this.body.cleared = this.body.cleared.filter((q) => q !== this.clear); for (const l of this.lamps) { const i = this.body.lamps.indexOf(l); if (i >= 0) this.body.lamps.splice(i, 1); } this.c.touch.loose.clear(this, this.c.near);
  }
}
