import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import { K, Kit } from '../../render/stationkit';
import type { CityLayout } from '../../universe/citylayout';
import { ASK, SHARE, type Ask } from '../../universe/enclave-asks';
import { fromKey, kinSave, minded } from '../../universe/enclave-life';
import { endOf, noteOf, type Errand } from '../../universe/favours';
import { ITEM } from '../../universe/items';
import { PEOPLES, type PeopleDef } from '../../universe/peoples';
import { cr } from '../dealings';
import type { Act, Ctx, Sight } from '../field';
import { Ground } from './enclave-ground';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const far = (d: number) => (d < 950 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export interface Live { e: Errand; f: Ask; step: number; spots: THREE.Vector3[]; props: (THREE.Mesh | null)[]; /** The middle of the quarter that asked, planet axes. */ home: THREE.Vector3 }

/** The peoples' favours, under way. They are run for as long as the player is in the same town, whether or not the quarter is up. */
export class KinErrands {
  live: Live[] = [];
  private star = '';
  private geo: THREE.BufferGeometry[] = [];
  constructor(private body: PlanetBody, private c: Ctx, private mat: () => THREE.Material, private changed: () => void) {}
  private get P() { return this.c.deals.p; }
  /** Those that were asked in a quarter that is on this world. */
  sync(L: CityLayout) {
    this.star = this.c.star;
    const mine = this.P.town.open.filter((e) => ASK[e.id] && fromKey(e.at, this.star, this.body.def.id));
    for (const l of [...this.live]) if (!mine.includes(l.e)) this.drop(l);
    for (const e of mine) if (!this.live.some((l) => l.e === e)) { const l = this.set(L, e); if (l) this.live.push(l); }
  }
  clear() { for (const l of [...this.live]) this.drop(l); for (const g of this.geo) g.dispose(); this.geo = []; }
  private drop(l: Live) { for (const m of l.props) m?.removeFromParent(); this.live.splice(this.live.indexOf(l), 1); }

  private set(L: CityLayout, e: Errand): Live | null {
    const f = ASK[e.id]!, q = fromKey(e.at, this.star, this.body.def.id)!, o = L.fetch(q.face, q.cx, q.cy), s = f.steps[e.step];
    if (!o || !s) return null;
    const G = new Ground(L, o, this.body), home = G.point((o.lot[0] + o.lot[1]) / 2, (o.lot[2] + o.lot[3]) / 2), rng = new Rng(hash32(e.seed, e.step, 0x3a5)), l: Live = { e, f, step: e.step, spots: [], props: [], home };
    if (s.do === 'find' || s.do === 'act') {
      l.spots = this.about(L, home, s.n, rng, s.where === 'quarter' ? [16, 150, 15] : [130, 460, 90]);
      const thing = new Kit(); prop(thing, s.what, PEOPLES[f.people], rng); const g = thing.build(); this.geo.push(g);
      l.props = l.spots.map((p, i) => (e.got.includes(i) ? null : this.put(g, p, rng.range(0, TAU))));
    } else if (s.do === 'run') { l.spots = [this.across(L, home, s.far, rng)]; l.props = [this.ring(l.spots[0]!)]; }
    return l;
  }
  private put(g: THREE.BufferGeometry, p: THREE.Vector3, turn: number) {
    const m = new THREE.Mesh(g, this.mat()); m.position.copy(p); m.quaternion.setFromUnitVectors(UP, V().copy(p).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, turn));
    m.castShadow = true; this.body.group.add(m); return m;
  }
  private ring(p: THREE.Vector3) { const k = new Kit(); k.glow([1, 0.55, 0.2], 5).lathe([[1.6, 0.05], [1.75, 0.05], [1.75, 0.1], [1.6, 0.1], [1.6, 0.05]], 40); const g = k.build(); this.geo.push(g); return this.put(g, p, 0); }
  private lay(L: CityLayout, d: THREE.Vector3) { d.normalize(); return d.multiplyScalar(this.body.def.radius + Math.max(this.body.heightAt(d), L.roof(d.x, d.y, d.z))); }
  /** So many places on the pavements, between so near and so far, apart from one another. */
  private about(L: CityLayout, home: THREE.Vector3, n: number, rng: Rng, [near, reach, gap]: readonly [number, number, number]) {
    const u = V().copy(home).normalize(), all = L.walks(u.x, u.y, u.z, reach, 170), out: THREE.Vector3[] = [];
    for (let g = gap; g > 4 && out.length < n; g *= 0.6) for (let i = 0; i < 260 && out.length < n; i++) {
      const w = all.length ? rng.pick(all) : null; if (!w) break;
      const p = this.lay(L, V(...w.dir).multiplyScalar(this.body.def.radius + w.h).addScaledVector(V(...w.along), rng.range(0.1, 0.9) * w.length)), d = p.distanceTo(home);
      if (d > near && d < reach * 1.3 && out.every((q) => q.distanceTo(p) > g)) out.push(p);
    }
    return out;
  }
  private across(L: CityLayout, home: THREE.Vector3, way: number, rng: Rng) {
    const R = this.body.def.radius, u = V().copy(home).normalize(), e = V(0, 1, 0).cross(u).normalize(), n = V().copy(u).cross(e), a0 = rng.range(0, TAU);
    for (const k of [1, 0.8, 0.6, 0.45, 0.3]) for (let i = 0; i < 12; i++) {
      const a = a0 + (i / 12) * TAU, d = u.clone().addScaledVector(e, (Math.cos(a) * way * k) / R).addScaledVector(n, (Math.sin(a) * way * k) / R).normalize(), w = L.walks(d.x, d.y, d.z, 60, 4)[0];
      if (w) return this.lay(L, V(...w.dir).multiplyScalar(R + w.h).addScaledVector(V(...w.along), w.length * 0.5));
    }
    return home.clone();
  }

  // ---- As it goes along

  update(L: CityLayout, at: THREE.Vector3 | null, walking: boolean) {
    const now = this.P.clock;
    for (const l of [...this.live]) {
      const s = l.f.steps[l.step]!, e = l.e;
      if ((s.do === 'run' || s.do === 'act') && s.secs) {
        if (e.by === undefined) e.by = now + s.secs;
        else if (now > e.by) { e.flags.push('late'); this.c.audio.deny(); this.c.read(l.f.title, s.late ?? s.done); this.next(L, l); continue; }
      }
      if (!at) continue;
      if (s.do === 'find') l.spots.forEach((p, i) => { if (walking && !e.got.includes(i) && p.distanceTo(at) < 2.2) this.got(L, l, i); });
      else if (s.do === 'run' && l.spots[0]!.distanceTo(at) < (walking ? 3.5 : 9)) { if (s.secs) e.flags.push('kept'); this.c.audio.confirm(); this.c.read(l.f.title, s.done); this.next(L, l); }
    }
  }
  private got(L: CityLayout, l: Live, i: number) {
    const s = l.f.steps[l.step]!, e = l.e; if (s.do !== 'find' && s.do !== 'act') return;
    e.got.push(i); if (s.do === 'find') { l.props[i]?.removeFromParent(); l.props[i] = null; }
    const n = Math.min(s.n, l.spots.length); this.c.audio.discover();
    if (e.got.length >= n) { if (s.do === 'act' && s.secs) e.flags.push('kept'); this.c.read(l.f.title, s.done); this.next(L, l); }
    else { this.c.say(`${cap(s.what)}: ${e.got.length} of ${n}`, l.f.title); this.changed(); }
  }
  /** On to the next step. Given back: what is said at the very end, if this was it. */
  next(L: CityLayout, l: Live): string | null {
    const e = l.e; this.drop(l); e.step++; e.got = []; e.by = undefined;
    if (e.step < l.f.steps.length) { const n = this.set(L, e); if (n) this.live.push(n); this.changed(); return null; }
    const T = this.P.town, k = kinSave(this.P), said = (k.said[l.f.people] ??= []), share = e.flags.reduce((x, q) => x * (SHARE[q] ?? 1), 1), pay = Math.round(l.f.pay * share);
    T.open = T.open.filter((q) => q !== e); T.done.push(e.id);
    said.push(`${e.id}:done`, ...new Set(e.flags.map((q) => `${e.id}:${q}`)));
    minded(k, l.f.people, e.flags.includes('late') ? l.f.mind / 2 : l.f.mind);
    this.c.deals.earn(pay); this.c.say(`${cr(pay)} received`, l.f.title); this.c.audio.coin(); this.changed();
    return endOf(l.f, e.flags);
  }
  accept(L: CityLayout, f: Ask, at: string, seed: number, town: { name: string; key: string }) {
    const e: Errand = { id: f.id, at, seed: hash32(seed, f.title.length), city: town.name, star: this.c.star, key: town.key, step: 0, got: [], flags: [] };
    this.P.town.open.push(e); this.sync(L); this.c.say(f.title, noteOf(e)); this.changed();
  }

  acts(L: CityLayout): Act[] {
    return this.live.flatMap((l) => { const s = l.f.steps[l.step]!; return s.do !== 'act' ? [] : l.spots.flatMap((p, i) => (l.e.got.includes(i) ? [] : [{ key: `ask:${l.e.id}${i}`, pos: p, reach: 2.4, label: s.label, hold: s.hold, do: () => { this.c.audio.rap('wood', 1, 4); this.got(L, l, i); } }])); });
  }
  /** `seat`: where somebody of a quarter stands, if it is up. */
  sights(feet: THREE.Vector3, seat: (at: string, role: string) => { pos: THREE.Vector3; name: string } | null): Sight[] {
    const out: Sight[] = [];
    for (const l of this.live) {
      const s = l.f.steps[l.step]!, over = (p: THREE.Vector3, h: number) => p.clone().setLength(p.length() + h);
      if (s.do === 'talk' || s.do === 'bring') { const who = seat(l.e.at, s.to === 'giver' ? l.f.from : s.to), p = who?.pos ?? l.home, d = p.distanceTo(feet); if (d > 2.6) out.push({ key: `ask:${l.e.id}`, pos: over(p, who ? 2.3 : 9), label: who?.name ?? l.f.title, sub: `${l.f.title}, ${far(d)}`, job: true, edge: true }); }
      else if (s.do === 'run' || s.do === 'act' || s.do === 'find') l.spots.forEach((p, i) => { const d = p.distanceTo(feet); if (!l.e.got.includes(i)) out.push({ key: `ask:${l.e.id}${i}`, pos: over(p, s.do === 'find' ? 0.8 : 2.4), label: s.do === 'run' ? l.f.title : cap(s.what), sub: far(d), job: true, edge: true }); });
    }
    return out;
  }
  goal(feet: THREE.Vector3): { title: string; step: string } | null {
    const l = this.live.find((q) => q.e.by !== undefined) ?? this.live.filter((q) => q.home.distanceTo(feet) < 900).at(-1); if (!l) return null;
    const s = l.f.steps[l.step]!, left = l.e.by === undefined ? '' : `. ${Math.max(0, Math.ceil(l.e.by - this.P.clock))} seconds left`;
    return { title: l.f.title, step: s.do === 'bring' ? `${s.note}. You have ${this.c.pack.count(s.item)} ${ITEM[s.item]!.name.toLowerCase()}` : `${noteOf(l.e)}${left}` };
  }
}

/** Whatever is lying about or wants seeing to. */
function prop(k: Kit, what: string, P: PeopleDef, r: Rng) {
  const c = P.cloth[0]!, c2 = P.cloth[1]!, w = P.walls[1]!, l = P.light[0]!;
  if (/lantern/.test(what)) { k.mat(c, K.paint).lathe([[0.05, 0], [0.16, 0.05], [0.19, 0.17], [0.15, 0.3], [0.05, 0.34], [0, 0.34]], 14); k.glow(l, 0.7).lathe([[0.194, 0.13], [0.194, 0.2]], 14); k.mat([0.05, 0.05, 0.05]).rod([0, 0.34, 0], [0, 0.42, 0], 0.012, 5); }
  else if (/kite/.test(what)) { k.mat(c, K.leaf); for (const s of [1, -1]) k.at(0, 0.08, 0, () => { const q: [number, number, number][] = [[-0.34, 0, 0.1], [0, 0.05, 0.4], [0.32, 0.02, 0.05], [0.02, 0, -0.42]]; if (s < 0) q.reverse(); k.quad(q[0]!, q[1]!, q[2]!, q[3]!); }); k.mat([0.3, 0.2, 0.1]).rod([0, 0.13, 0.4], [0.02, 0.08, -0.42], 0.01, 4); k.rod([-0.34, 0.09, 0.1], [0.32, 0.11, 0.05], 0.01, 4); }
  else if (/moth/.test(what)) { k.mat([0.2, 0.18, 0.26], K.leaf).rod([0, 0.9, -0.07], [0, 0.9, 0.08], 0.022, 6, 0.014); k.mat([0.08, 0.08, 0.1]).rod([0, 0, 0], [0, 0.86, 0], 0.02, 6); for (const e of [-1, 1]) { k.glow(l, 1.4); k.tri([0, 0.91, 0.06], [e * 0.2, 0.98, 0.12], [e * 0.13, 0.93, -0.1]); k.tri([e * 0.13, 0.93, -0.1], [e * 0.2, 0.98, 0.12], [0, 0.91, 0.06]); } }
  else if (/candle/.test(what)) { k.mat([0.6, 0.45, 0.2], K.tile).lathe([[0.1, 0], [0.09, 0.2], [0, 0.2]], 12); k.glow(l, 9).ball(0, 0.27, 0, 0.028, 6, 0.055); }
  else if (/hearth/.test(what)) { k.mat(w, K.wall).lathe([[0.55, 0], [0.5, 0.4], [0.42, 0.42], [0.36, 0.25], [0, 0.22]], 8, { flat: true }); for (let i = 0; i < 7; i++) k.mat([0.03, 0.028, 0.026], K.wall, i).ball(r.range(-0.22, 0.22), 0.28, r.range(-0.22, 0.22), 0.09, 6); }
  else if (/lamp/.test(what)) { k.mat([0.2, 0.21, 0.22], K.metal).rod([0, 0, 0], [0, 2.6, 0], 0.06, 8, 0.045); k.mat(c2, K.paint).box(0, 0, 0, 0.3, 1, 0.24, 0.03); k.mat([0.06, 0.07, 0.08], K.glass).ball(0, 2.7, 0, 0.17, 10); }
  else if (/bell/.test(what)) { for (const e of [-1, 1]) k.mat(w, K.wall).box(e * 0.8, 0, 0, 0.3, 2.3, 0.4, 0.05); k.box(0, 2.3, 0, 2.1, 0.25, 0.5, 0.05); k.mat([0.5, 0.28, 0.09], K.metal).at(0, 1.25, 0, () => k.lathe([[0.42, 0], [0.38, 0.12], [0.27, 0.5], [0.2, 0.75], [0, 0.82]], 22)); k.mat([0.1, 0.1, 0.1]).rod([0, 2, 0], [0, 2.32, 0], 0.03, 6); k.ball(0, 1.24, 0, 0.09, 8); }
  else if (/scale/.test(what)) { k.mat(w, K.wall).box(0, 0, 0, 0.7, 0.8, 0.5, 0.03); k.mat([0.5, 0.3, 0.08], K.metal).rod([0, 0.8, 0], [0, 1.25, 0], 0.016, 6); k.rod([-0.26, 1.2, 0], [0.26, 1.24, 0], 0.011, 5); for (const e of [-1, 1]) k.at(e * 0.26, 0.95, 0, () => k.lathe([[0.12, 0.03], [0.05, 0], [0, 0]], 12)); }
  else if (/root/.test(what)) for (let i = 0; i < 5; i++) { const a = i * 1.26 + r.range(-0.2, 0.2), q = r.range(0.6, 0.95); k.mat([0.17, 0.12, 0.07], K.wall, i).rod([0, 0.28, 0], [Math.cos(a) * q * 0.5, 0.24, Math.sin(a) * q * 0.5], 0.09, 7, 0.07); k.rod([Math.cos(a) * q * 0.5, 0.24, Math.sin(a) * q * 0.5], [Math.cos(a) * q, 0, Math.sin(a) * q], 0.07, 7, 0.03); }
  else { k.mat(w, K.tile).lathe([[0.5, 0], [0.5, 1.1], [0.42, 1.2], [0, 1.2]], 6, { flat: true }); k.mat([0.01, 0.01, 0.01], K.wall).rod([0.1, 0.25, 0.44], [-0.06, 0.6, 0.45], 0.016, 4); k.rod([-0.06, 0.6, 0.45], [0.09, 1, 0.44], 0.014, 4); }
}
