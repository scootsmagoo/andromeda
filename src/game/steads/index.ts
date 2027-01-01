import * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import { WORD, GROUP, progress, type Spot } from '../../universe/finder';
import { STEAD, STEAD_KINDS, type Stead, type SteadKind } from '../../universe/steads';
import { spotKey, type Act, type Ctx, type Layer, type LayerMaker, type Place, type Sight } from '../field';
import type { Quarry } from '../munitions';
import { asSite, type SteadMaker, type WorldLayer } from './kit';
import { rollOf, upOn } from './roll';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V();
const KINDS = import.meta.glob<{ default: SteadMaker }>('./*/index.ts'), ALL = import.meta.glob<{ default: WorldLayer }>('./layers/*/index.ts');
/** Kinds somebody has built. The others are not on any list. */
export const BUILT = (k: SteadKind) => !!KINDS[`./${k}/index.ts`];
const DROP = 420, MARKS = 3, NOTICE = 9000;

/** What is asked of the ground many times a frame, and by everybody who walks on it. */
type Often = 'acts' | 'sights' | 'collide' | 'floor' | 'ceiling' | 'blocked';
/** Several layers or places as one: what each of them has to say, put together. */
abstract class Many implements Layer {
  protected abstract all(): readonly Layer[];
  abstract update(dt: number, c: Ctx): void; abstract dispose(): void;
  /** Those that have anything to say to each question. Most have nothing to say to most, and are not asked. */
  private say: { of: readonly Layer[]; by: Record<Often, Layer[]> } | null = null;
  private by(k: Often) { const l = this.all(); if (this.say?.of !== l) { const q = (w: Often) => l.filter((x) => !!x[w]); this.say = { of: l, by: { acts: q('acts'), sights: q('sights'), collide: q('collide'), floor: q('floor'), ceiling: q('ceiling'), blocked: q('blocked') } }; } return this.say.by[k]; }
  acts(f: V3): Act[] { const o: Act[] = []; for (const l of this.by('acts')) { const q = l.acts!(f); if (q.length) o.push(...q); } return o; }
  sights(f: V3): Sight[] { const o: Sight[] = []; for (const l of this.by('sights')) { const q = l.sights!(f); if (q.length) o.push(...q); } return o; }
  collide(p: V3, r: number) { const a = this.by('collide'); for (let i = 0; i < a.length; i++) a[i]!.collide!(p, r); }
  floor(p: V3) { let f = -Infinity; const a = this.by('floor'); for (let i = 0; i < a.length; i++) { const h = a[i]!.floor!(p); if (h > f) f = h; } return f; }
  ceiling(p: V3) { let f = Infinity; const a = this.by('ceiling'); for (let i = 0; i < a.length; i++) { const h = a[i]!.ceiling!(p); if (h < f) f = h; } return f; }
  blocked(p: V3) { const a = this.by('blocked'); for (let i = 0; i < a.length; i++) if (a[i]!.blocked!(p)) return true; return false; }
  scan(f: V3) { return [...this.all()].map((l) => l.scan?.(f) ?? null).filter(Boolean).join('. ') || null; }
  prompts(): [string, string][] { const o: [string, string][] = []; for (const l of this.all()) { const q = l.prompts?.(); if (q) o.push(...q); } return o; }
  goal(): ReturnType<NonNullable<Layer['goal']>> { for (const l of this.all()) { const g = l.goal?.(); if (g) return g; } return null; }
  get indoors() { for (const l of this.all()) if (l.indoors) return true; return false; }
  get amid() { for (const l of this.all()) if (l.amid) return true; return false; }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best = null as ReturnType<Quarry['line']>; for (const l of this.all()) best = l.quarry?.line(from, dir, best ? best.d : max) ?? best; return best; },
    near: (at, r, out) => { for (const l of this.all()) l.quarry?.near(at, r, out); },
    noise: (at, loud) => { for (const l of this.all()) l.quarry?.noise?.(at, loud); },
  };
}

/** The steads of one world: fetches their makers, puts up the ones within reach, and takes them down again. */
class Steads extends Many {
  private makers = new Map<SteadKind, SteadMaker | null>(); private up = new Map<string, { s: Stead; p: Place }>(); private wait = 0; private high = 1e9; private gone = false; private c: Ctx;
  constructor(private body: PlanetBody, c: Ctx) { super(); this.c = c; upOn.set(body, this.up); }
  private stood: readonly Layer[] = []; protected all() { return this.stood; } /** Something went up or came down. */ private count() { this.stood = [...this.up.values()].map((u) => u.p); }
  private get R() { return this.body.def.radius; }
  private near(s: Stead, p: V3) { return s.dir.distanceTo(a.copy(p).normalize()) * this.R; }
  update(dt: number, c: Ctx) {
    this.c = c; if ((this.wait -= dt) <= 0) { this.wait = 0.4; this.look(c); } for (const u of this.up.values()) u.p.update(dt, c);
  }
  private look(c: Ctx) {
    const b = this.body, roll = rollOf(b); if (!roll.all) { const end = performance.now() + 2; while (performance.now() < end && !roll.step()); if (!roll.all) { this.wait = 0.02; return; } }
    this.high = c.near.length() - this.R - Math.max(0, b.heightAt(a.copy(c.near).normalize())); let began = false;
    for (const s of roll.near(c.near)) {
      const K = STEAD[s.kind], d = this.near(s, c.near) - K.radius; if (d > 6500) break; if (this.up.has(s.id)) continue;
      if (d < K.reach + 2500 && !this.makers.has(s.kind)) { this.makers.set(s.kind, null); void KINDS[`./${s.kind}/index.ts`]?.().then((m) => { if (!this.gone) this.makers.set(s.kind, m.default); }); }
      const make = this.makers.get(s.kind); if (began || !make || d > K.reach || this.high > Math.max(1200, K.reach)) continue; began = true; this.up.set(s.id, { s, p: make(s, b, c) }); this.count();
    }
    for (const [id, { s, p }] of this.up) if (this.near(s, c.near) - s.radius > STEAD[s.kind].reach + DROP || this.high > Math.max(1200, STEAD[s.kind].reach) + 900) { c.touch.loose.clear(p); p.dispose(); this.up.delete(id); this.count(); }
  }
  /** The ones within a few kilometres, by name once seen. */
  sights(feet: V3): Sight[] {
    const c = this.c, out = super.sights(feet), b = this.body; if (this.high > 3000) return out; let n = 0; const u = a.copy(feet).normalize(), town = !!b.terrain?.cityAt(u.x, u.y, u.z, 1);
    for (const s of rollOf(b).near(c.near)) {
      const d = this.near(s, feet); if (n >= MARKS || d > NOTICE || (town && d > 900)) break; if (!BUILT(s.kind) || d < s.radius) continue; n++; const q = asSite(s); if (d < s.radius + 400 && !c.has(q, 'seen')) c.done(q, 'seen');
      const seen = c.has(q, 'seen'), W = WORD[s.kind], over = progress(s.kind, c.deals.p.field.sites[`${c.star}/${b.def.id}/${s.id}`]) === 'over'; out.push({ key: spotKey(b.def.id, s.id), pos: V().copy(s.dir).multiplyScalar(this.R + s.h + 12 + d * 0.014), css: GROUP[W.group].css, icon: s.kind, label: seen ? s.name : d < 4500 ? W.one : s.hint, sub: `${seen ? `${W.one}${over ? ', done' : ''}, ` : ''}${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}` });
    }
    return out;
  }
  scan(feet: V3) { let n = 0; const c = this.c; for (const s of rollOf(this.body).near(c.near)) { if (this.near(s, feet) > 12e3) break; if (BUILT(s.kind) && !c.has(asSite(s), 'seen')) { c.done(asSite(s), 'seen'); n++; } } return [n ? `${n === 1 ? 'One more place' : `${n} more places`} on your map` : '', super.scan(feet) ?? ''].filter(Boolean).join('. ') || null; }
  listed(): readonly Spot[] { return this.high < 30e3 ? rollOf(this.body).near(this.c.near).filter((s) => BUILT(s.kind)).slice(0, 8) as Spot[] : []; }
  dispose() { this.gone = true; for (const { p } of this.up.values()) { this.c.touch.loose.clear(p); p.dispose(); } this.up.clear(); this.count(); }
}
/** Whatever goes on all over a world, fetched when somebody is on one that has it. */
class Everywhere extends Many {
  private on: Layer[] = []; private gone = false;
  constructor(body: PlanetBody, c: Ctx) { super(); for (const k of Object.keys(ALL).sort()) void ALL[k]!().then((m) => { if (!this.gone && m.default.suits(body.def)) this.on = [...this.on, m.default.make(body, c)]; }); }
  protected all() { return this.on; }
  update(dt: number, c: Ctx) { for (const l of this.on) l.update(dt, c); }
  listed(): readonly Spot[] { return this.on.flatMap((l) => l.listed?.() ?? []); }
  dispose() { this.gone = true; for (const l of this.on) l.dispose(); this.on = []; }
}
export const STEAD_LAYERS: readonly LayerMaker[] = [(b, c) => new Steads(b, c), (b, c) => new Everywhere(b, c)];
export const BUILT_KINDS = STEAD_KINDS.filter(BUILT);
