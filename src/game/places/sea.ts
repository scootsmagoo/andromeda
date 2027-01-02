import * as THREE from 'three';
import { SlowWork } from '../../render/life-mesh';
import type { PlanetBody } from '../../render/planet';
import type { Livery } from '../../render/stationkit';
import type { Look } from '../../render/openkit';
import { Growth, growMat, rockGeo, seaLook, seaRockMat, settle, strew, type RockUniforms, type SeaLook, type Sown } from '../../render/seakit';
import { Bulk, type P3 } from '../../universe/bulk';
import { clamp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { optics } from '../../render/undersea';
import type { Rock } from '../../universe/rock';
import type { Site } from '../../universe/sites';
import { seaFx } from '../diving';
import type { Ctx } from '../field';
import type { Blow, Quarry, Target } from '../munitions';
import { OpenPlace, V, type V3 } from './open';

const a = V(), b = V();
/** A light the way something living in this water would have made it: of the colour that gets furthest, and more of it where nothing does. */
export function suited(body: PlanetBody, c: Rgb): Rgb {
  const o = body.def.ocean; if (!o || body.def.type !== 'exotic') return [...c]; const T = optics(o).beam.map((q) => Math.exp(-q * 22)), m = Math.max(...T), l = Math.max(...c) * clamp(0.42 / m, 1, 2.6); return c.map((v, i) => v * 0.3 + l * 0.7 * (T[i]! / m)) as Rgb;
}
/** What the things that live in a place may ask of it. */
export interface Swimmer { readonly wet: boolean; readonly pace: number; readonly heart: V3; readonly now: number; readonly over: boolean; readonly drift: V3; throw(d: V3, hard: number): void; bubble(p: P3, n?: number, wide?: number, size?: number, push?: V3): void }
/** What every place under the sea has in common: things solid from all sides, rock and coral, and somewhere to be put back to by the tide if all else fails. */
export abstract class SeaPlace extends OpenPlace implements Swimmer {
  readonly B: Bulk = new Bulk();
  readonly water: SeaLook & { name: string };
  /** Height of the surface, patch metres. */ readonly top: number;
  protected slow = new SlowWork();
  protected rocks: RockUniforms; protected rockMat: THREE.Material; protected liveMat: THREE.Material; protected growth: Growth[] = [];
  /** The player is in the water here, and how fast they are going. */ wet = false; pace = 0;
  private good = V(0, 0, 1e6); private stuck = 0; private greeted = false; protected hail = '';
  constructor(site: Site, body: PlanetBody, c: Ctx, L: Livery, look: Partial<Look> = {}, o: { grown?: number; shine?: number; /** Added to what everything that grows gives off by itself. */ own?: number; /** Its lights take after the water. */ suit?: boolean } = {}) {
    super(site, body, c, L, look);
    this.top = -site.h; this.water = seaLook(body.def.type, site.seed); if (o.suit) this.water = { ...this.water, live: this.water.live.map((q) => suited(body, q)) };
    const r = seaRockMat(body.lit, c.world.tex.detail, this.water, o); this.rocks = r.u; this.rockMat = r.mat; this.liveMat = growMat(body.lit, this.rocks, c.world.tex.detail, 0.12 + this.water.glow * 0.8 + (o.own ?? 0));
    this.bin.push(this.rockMat, this.liveMat);
  }
  /** One rock and what grows on it. */
  protected rock(k: Rock, r: Rng, live: number, cell = 0.42, low = -1e9) {
    const self = this, far = () => Math.hypot((k.x0 + k.x1) / 2 - this.me.x, (k.z0 + k.z1) / 2 - this.me.z);
    this.slow.add((function* (): Generator<void, void> {
      const g = yield* rockGeo(k, cell); if (self.gone) { g.dispose(); return; }
      self.mesh(g, undefined, self.rockMat);
      const got = strew(k, r, live, low); yield;
      self.sown.push(...got.map((q) => settle(r, self.water, q.at, q.n)));
    })(), far);
  }
  protected sown: Sown[] = [];
  /** Plants everything sown so far, once the rocks it grows on are there. */
  protected plant(seed: number) { const self = this; this.slow.add((function* (): Generator<void, void> { yield; if (!self.gone && self.sown.length) { self.growth.push(new Growth(self.group, self.liveMat, self.sown, seed)); self.sown = []; } })(), () => 1e9); }
  override get ready() { return super.ready && this.slow.idle; }

  override update(dt: number, c: Ctx) {
    if (super.ready) this.slow.run(this.far < 260 ? 6 : 3);
    this.rocks.uTime.value = c.time % 3600;
    const w = c.room ? null : c.walker; this.wet = !!w && !!c.feet && w.swimming; this.pace = w ? w.vel.length() : 0;
    super.update(dt, c);
    // Everything that grows is small, and water is not clear.
    const see = this.far < 230; for (const g of this.growth) g.visible = see;
    if (this.wet && w && !c.riding) this.loosen(dt, w.pos);
    if (!this.greeted && this.wet && this.far < this.site.radius && this.me.y < this.top - 2) { this.greeted = true; c.found(this.site, this.hail); }
  }
  /** Nobody stays inside a rock. Where they last had room, they have room again. */
  private loosen(dt: number, p: V3) {
    if (this.far > this.B.reach + 4) { this.stuck = 0; return; }
    const m = this.me;
    if (this.B.fits(m.x, m.y, m.z, 0.2)) { this.stuck = 0; this.good.copy(m); return; }
    if ((this.stuck += dt) < 1.2) return;
    this.stuck = 0; if (this.good.z < 1e5) this.seat.global(this.good.x, this.good.y, this.good.z, p); else p.setLength(p.length() + 3);
  }
  bubble(p: P3, n = 6, wide = 0.2, size = 0.02, push?: V3) { seaFx?.bubble(this.seat.global(p.x, p.y, p.z, V()), n, wide, size, push ? this.seat.dirGlobal(push, V()) : undefined); }
  /** Where the middle of the player is, patch metres. */
  get heart(): V3 { return V(this.me.x, this.me.y + 1.05, this.me.z); }
  get now() { return this.t; }
  get over() { return this.gone; }
  /** Which way the player is going, patch axes. */
  get drift(): V3 { return this.c.walker ? this.seat.dirLocal(this.c.walker.vel, V()) : V(); }
  protected gap(p: P3) { return Math.hypot(p.x - this.me.x, p.y - this.me.y - 1.05, p.z - this.me.z); }
  /** Throws the player, patch axes. */
  throw(d: V3, hard: number) { const w = this.c.walker; if (w) w.vel.add(this.seat.dirGlobal(V().copy(d).setLength(hard), V())); }

  override collide(p: V3, r: number) {
    this.seat.local(p, a); if (Math.hypot(a.x, a.z) > this.B.reach + 2) return;
    if (this.B.shove(a, Math.min(r, 0.38))) this.seat.global(a.x, a.y, a.z, p);
  }
  override floor(p: V3) { this.seat.local(p, a); return Math.hypot(a.x, a.z) > this.B.reach + 2 ? -Infinity : this.B.floor(a.x, a.y, a.z) + this.site.h; }
  override ceiling(p: V3) { this.seat.local(p, a); return Math.hypot(a.x, a.z) > this.B.reach + 2 ? Infinity : this.B.ceiling(a.x, a.y, a.z) + this.site.h; }
  override blocked(p: V3) { this.seat.local(p, a); return Math.hypot(a.x, a.z) < this.B.reach + 2 && this.B.dist(a.x, a.y, a.z) < 0.16; }

  override dispose() { super.dispose(); this.slow.clear(); for (const g of this.growth) g.dispose(); }
}

/** A thing with a skin that can be shot, given in patch metres, as weapons want it. */
export function preyOf(o: { place: SeaPlace; dead(): boolean; ray(from: V3, dir: V3, max: number): { t: number; head: boolean } | null; near(p: V3): number; mid(): V3; r: number; blow(q: Blow, at: V3, head: boolean): void }): Quarry {
  const key = {}, S = o.place.seat, target = (head: boolean): Target => ({ key, r: o.r, get dead() { return o.dead(); }, foe: true, mid: S.global(o.mid().x, o.mid().y, o.mid().z, V()), blow: (q) => o.blow(q, S.local(q.at, V()), head) });
  return {
    line: (from, dir, max) => { if (o.dead()) return null; const h = o.ray(S.local(from, V()), S.dirLocal(dir, V()), max); return h ? { d: h.t, head: h.head, t: target(h.head) } : null; },
    near: (at, r, out) => { if (!o.dead() && o.near(S.local(at, b)) < r) out.push(target(false)); },
  };
}
