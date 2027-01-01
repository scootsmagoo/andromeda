import * as THREE from 'three';
import { spend } from '../../../../core/spare';
import { hash32 } from '../../../../core/rng';
import { mouthOf, type Mouth } from '../../../../render/cave-mouth';
import type { PlanetBody } from '../../../../render/planet';
import { Seat } from '../../../../render/seat';
import { UnderKit } from '../../../../render/steads/underland';
import { UnderLife } from '../../../../render/steads/underland-life';
import { AIR } from '../../../../render/steads/underland-look';
import { GROUP, WORD, type Spot } from '../../../../universe/finder';
import { explorable } from '../../../../universe/sites';
import { grotAt, grotCells, type Grot, type Small } from '../../../../universe/underhollow';
import { countryOf } from '../../../countryside';
import { spotKey, type Act, type Ctx, type Layer, type Sight } from '../../../field';
import type { WorldLayer } from '../../kit';
import { worldKey } from '../../regard';
import { rollOf } from '../../roll';
import { GrotRoom, type Kept } from './room';
import { WORDS } from './words';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V();

/** The way into one of them, while somebody is near it: the same sort of hole as any cave has. */
class Way {
  private seat: Seat; mouth: Mouth | null = null; private dig: Generator<void, Mouth> | null; kit: UnderKit; life: UnderLife; private armed = false; room: GrotRoom | null = null; readonly cost = { enter: 0 };
  constructor(readonly site: Grot, private body: PlanetBody, private c: Ctx, private kept: Kept) { this.seat = new Seat(body, site.dir, site.h, site.turn); this.dig = mouthOf(c.world, this.seat, site.seed, AIR[site.sort].hue); const seed = hash32(site.seed, 0x0dee); this.kit = new UnderKit(site.sort, seed); this.life = new UnderLife(c.world, site.sort, seed); }
  get ready() { return !!this.mouth && this.kit.fine; }
  update(c: Ctx) {
    this.c = c; if (c.room) return; spend(3, () => { if (this.dig) { const r = this.dig.next(); if (r.done) { this.mouth = r.value; this.body.group.add(r.value.group); this.dig = null; } return false; } return this.kit.step() && this.life.step(); });
    const m = this.mouth, feet = c.feet; if (!m) return; m.glow.value = 0.8 + 0.3 * Math.sin(c.time * 0.8); if (!feet) return; const p = this.seat.local(feet, a), far = Math.hypot(p.x - m.inside.x, p.z - m.inside.z); if (far > m.reach + 1.6) this.armed = true; if (this.armed && this.ready && far < m.reach && Math.abs(p.y - m.inside.y) < 1.6) this.enter();
  }
  enter() { const { c, mouth: m, seat } = this; if (!m || !this.ready || c.room || !c.walker) return; const t = performance.now(), w = c.walker, o = m.outside; this.armed = false; while (!this.life.step()); w.pos.copy(seat.global(o.x, seat.ground(o.x, o.z) + 0.05, o.z, V())); w.vel.set(0, 0, 0); c.audio.land(0.3); this.room = new GrotRoom(c, this.site, this.kit, this.life, this.kept); c.enter(this.room, this.site); this.cost.enter = performance.now() - t; }
  acts(feet: V3): Act[] { const m = this.mouth; if (!m || this.seat.local(feet, a).distanceTo(m.inside) > 9) return []; const sink = m.kind === 'sink', at = sink ? m.inside : m.inside.clone().lerp(m.outside, 0.45); return [{ key: `in${this.site.id}`, pos: this.seat.global(at.x, at.y, at.z, V()), reach: sink ? m.pit + 2 : 3.6, label: sink ? 'Climb down' : 'Go in', off: this.ready ? null : 'Too dark to see the way yet. Wait a moment', do: () => this.enter() }]; }
  private near(p: V3) { const R = this.mouth?.rock; if (!R) return null; const l = this.seat.local(p, a); return l.x > R.min[0] && l.x < R.max[0] && l.z > R.min[2] && l.z < R.max[2] && l.y < R.max[1] + 3 && l.y > R.min[1] ? l : null; }
  collide(p: V3, r: number) { const l = this.near(p); if (!l) return; const x = l.x, y = l.y, z = l.z; this.mouth!.rock.push(l, r); if (Math.abs(l.x - x) + Math.abs(l.z - z) + Math.abs(l.y - y) > 1e-5) this.seat.global(l.x, l.y, l.z, p); }
  floor(p: V3) { const l = this.near(p), f = l && this.mouth!.rock.floor(l.x, l.y, l.z, 12); return f === null ? -Infinity : f + this.site.h; }
  ceiling(p: V3) { const l = this.near(p); if (!l) return Infinity; const f = this.mouth!.rock.ceiling(l.x, l.y, l.z, 9); return Number.isFinite(f) && f < l.y + 9 ? f + this.site.h : Infinity; }
  blocked(p: V3) { const l = this.near(p); return !!l && this.mouth!.rock.at(l.x, l.y, l.z) < 0; }
  dispose() { if (this.mouth) { this.body.group.remove(this.mouth.group); this.mouth.dispose(); } this.kit.dispose(); this.life.dispose(); }
}

/** All of them on a world, as far as anybody is near enough to care. */
export class Hollows implements Layer {
  /** For tools/underland.mjs. */ static last: Hollows | null = null; static force: Small | null = null;
  private known = new Map<string, Grot | null>(); private wait = 0; up: Way | null = null; private close: Grot[] = []; private high = 1e9; private c: Ctx;
  constructor(readonly body: PlanetBody, c: Ctx) { this.c = c; Hollows.last = this; }
  private metres(s: Grot, p: V3) { return s.dir.distanceTo(a.copy(p).normalize()) * this.body.def.radius; }
  update(dt: number, c: Ctx) {
    this.c = c; if (!c.room && (this.wait -= dt) <= 0) this.look(c); this.up?.update(c);
  }
  private look(c: Ctx) {
    this.wait = 0.5; const b = this.body, R = b.def.radius, roll = rollOf(b); this.high = c.near.length() - R - Math.max(0, b.heightAt(a.copy(c.near).normalize())); if (this.high > 3000) { this.close = []; this.drop(); return; } if (!roll.all) return;
    // One square at a time: working one out is the better part of a millisecond or two.
    const ids = grotCells(R, c.near); for (const id of ids) if (!this.known.has(id)) { if (this.known.size > 300) this.known.clear(); this.known.set(id, grotAt(countryOf(b), roll.all, id)); this.wait = 0.05; return; } this.close = ids.map((id) => this.known.get(id)).filter((s): s is Grot => !!s).sort((x, y) => x.dir.distanceToSquared(a.copy(c.near).normalize()) - y.dir.distanceToSquared(a));
    const s = this.close[0]; if (this.up && this.metres(this.up.site, c.near) > 700) this.drop(); if (s && !this.up && this.metres(s, c.near) < 420 && this.high < 400) this.raise(Hollows.force ? { ...s, sort: Hollows.force } : s);
  }
  private drop() { this.up?.dispose(); this.up = null; }
  raise(s: Grot) { this.drop(); this.up = new Way(s, this.body, this.c, this.kept(s)); }
  /** A number for each, in one bag for the world. */
  private kept(s: Grot): Kept { const c = this.c, B = c.bag<Record<string, number>>('grots', () => ({})), k = `${worldKey(c, this.body)}/${s.id}`; return { get: () => { const n = B[k]; return typeof n === 'number' && Number.isInteger(n) ? n & 7 : 0; }, set: (n) => { B[k] = n; c.keep(); } }; }
  acts(f: V3) { return this.up?.acts(f) ?? []; }
  collide(p: V3, r: number) { this.up?.collide(p, r); } floor(p: V3) { return this.up?.floor(p) ?? -Infinity; } ceiling(p: V3) { return this.up?.ceiling(p) ?? Infinity; } blocked(p: V3) { return this.up?.blocked(p) ?? false; }
  sights(feet: V3): Sight[] {
    const c = this.c, b = this.body, out: Sight[] = []; if (this.high > 1500) return out; const u = a.copy(feet).normalize(); if (b.terrain?.cityAt(u.x, u.y, u.z, 1)) return out;
    for (const s of this.close.slice(0, 2)) { const d = this.metres(s, feet); if (d > 2600 || d < 9) continue; if (d < s.radius + 150 && !c.has(s, 'seen')) c.done(s, 'seen'); const seen = c.has(s, 'seen'), W = WORD.cave, over = c.has(s, 'hoard'); out.push({ key: spotKey(b.def.id, s.id), pos: V().copy(s.dir).multiplyScalar(b.def.radius + s.h + 6 + d * 0.012), css: GROUP[W.group].css, icon: seen || d < 900 ? 'cave' : undefined, label: seen ? s.name : d < 900 ? W.one : s.hint, sub: `${seen ? `${W.one}${over ? ', done' : ''}, ` : ''}${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}`, edge: d < 1200 }); } return out;
  }
  listed(): readonly Spot[] { return this.high < 30e3 ? this.close.slice(0, 4) : []; }
  scan(feet: V3) { const s = this.close[0]; return s && this.metres(s, feet) < 300 ? `${s.name}. ${WORDS[s.sort].air}` : null; }
  dispose() { this.drop(); if (Hollows.last === this) Hollows.last = null; }
}
export default { suits: (d) => explorable(d), make: (b, c) => new Hollows(b, c) } satisfies WorldLayer;
