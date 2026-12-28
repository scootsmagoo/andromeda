import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import { FxFollow, tangents } from '../render/life-mesh';
import type { PlanetBody } from '../render/planet';
import { Glints } from '../render/stationkit';
import { drawProbe, drawSatellite, itemGeo, thingGeo, thingMat, tintMat, lump } from '../render/things';
import { ITEM } from '../universe/items';
import type { PlanetType } from '../universe/types';
import { Box } from './box';
import { Cells } from './cells';
import type { Act, Ctx, Layer, Sight } from './field';

/**
 * What people, and some other things, have dropped. One every hundred metres or so of open ground, the same for everybody until
 * somebody picks it up. Small ones go in the pack when they are walked over; the rest want E.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), UP = V(0, 1, 0);
type Kind = 'tins' | 'toolbox' | 'crate' | 'probe' | 'satellite' | `item:${string}`;
const BAG: readonly (readonly [Kind, number, Partial<Record<PlanetType, number>>?])[] = [
  ['tins', 2.2], ['toolbox', 1.5], ['crate', 1.6], ['probe', 0.7, { barren: 1.4, ice: 1.2, molten: 1.2 }], ['satellite', 0.4, { barren: 0.9 }],
  ['item:log', 2.2], ['item:shard', 1.8], ['item:powercell', 0.8], ['item:patch', 0.8], ['item:fuelcan', 0.9], ['item:chart', 0.25],
  ['item:egg', 0, { terran: 1.8, ocean: 1.8, exotic: 1.8, desert: 0.8 }], ['item:frost', 0, { ice: 2.4 }], ['item:sulphur', 0, { molten: 2.2 }], ['item:lumen', 0.12, { exotic: 0.8, barren: 0.4 }],
];
const NAME: Record<string, string> = { tins: 'Supply tins', toolbox: 'Tool box', crate: 'Lost crate', probe: 'Old probe', satellite: 'Fallen satellite' };
export const findName = (k: string) => NAME[k] ?? ITEM[k.slice(5)]?.name ?? k;
/** Which sort of thing a cell has, or none. Pure, so that it can be counted. */
export function findKind(seed: number, type: PlanetType): Kind | null { const r = new Rng(seed); return r.chance(0.86) ? r.weighted(BAG.map(([k, w, t]) => [k, t?.[type] ?? w] as const)) : null; }
export const FIND_CELL = 112;

interface Find { id: number; kind: Kind; pos: V3; group: THREE.Group; box: Box | null; r: number; done: boolean; to(p: V3, out: V3): V3 }
export class Finds implements Layer {
  private cells: Cells<Find>; private glints: Glints; private fx: FxFollow; private time = { value: 0 }; private n = -1; private told = 0; private at = V();
  constructor(private body: PlanetBody, private c: Ctx) {
    this.cells = new Cells(body.def.radius, FIND_CELL, hash32(body.def.seed, 0xf1d5), 230, (d, s) => this.make(d, s), (f) => { f.box?.dispose(); f.group.removeFromParent(); c.touch.loose.clear(f, c.near); });
    this.glints = new Glints(48, c.world.pipe.depthUniforms, this.time); this.fx = new FxFollow(body.group); this.fx.add(this.glints.mesh); c.world.fx.add(this.fx);
  }
  private make(mid: V3, seed: number): Find | null {
    const { body, c } = this, d = body.def, T = body.terrain!, kind = findKind(seed, d.type), r = new Rng(seed ^ 0x5bd1), [e, f] = tangents(mid), R = d.radius;
    const dir = mid.clone().multiplyScalar(R).addScaledVector(e, r.range(-0.4, 0.4) * FIND_CELL).addScaledVector(f, r.range(-0.4, 0.4) * FIND_CELL).normalize(), h = body.heightAt(dir), id = seed >>> 0;
    if (!kind || c.touch.touched.taken(id) || (d.ocean && h < 1.5) || (d.type === 'molten' && h < 9) || T.cityAt(dir.x, dir.y, dir.z, 1.15)) return null;
    // Which way the ground tips, so that things lie on it.
    const hx = body.heightAt(D.copy(dir).multiplyScalar(R).addScaledVector(e, 1).normalize()) - h, hz = body.heightAt(D.copy(dir).multiplyScalar(R).addScaledVector(f, 1).normalize()) - h;
    if (Math.hypot(hx, hz) > 0.6) return null;
    const n = dir.clone().addScaledVector(e, -hx).addScaledVector(f, -hz).normalize(), g = new THREE.Group(), pos = dir.clone().setLength(R + h), M = thingMat(c.world, body.lit).mat;
    g.position.copy(pos); g.quaternion.setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r.range(0, 6.28)));
    const find: Find = { id, kind, pos, group: g, box: null, r: 0, done: false, to: (p, out) => out.copy(p).applyQuaternion(g.quaternion).add(g.position) };
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material = M) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    if (kind === 'toolbox' || kind === 'crate') find.box = new Box(c.world, body.lit, g, kind, { at: [0, kind === 'crate' ? -0.07 : 0, 0], tilt: kind === 'crate' ? [r.range(-0.1, 0.1), r.range(-0.12, 0.12)] : undefined, seed: id >>> 1, name: findName(kind), locked: kind === 'crate' && r.chance(0.35), tier: 1, done: () => { find.done = true; this.n = -1; c.touch.touched.take(id); } });
    else if (kind === 'probe' || kind === 'satellite') {
      mesh(thingGeo(kind, kind === 'probe' ? drawProbe : (k) => drawSatellite(k, new Rng(5)))); find.r = kind === 'probe' ? 0.75 : 1.15;
      // It did not arrive gently: dirt thrown up on the far side.
      if (kind === 'satellite') { const s = T.surface(dir.x, dir.y, dir.z, h, 1, { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0 } as never), m = tintMat(c.world, body.lit, [s.r * 0.8, s.g * 0.8, s.b * 0.8]); for (let i = 0; i < 5; i++) { const q = mesh(thingGeo(`dirt${i % 3}`, (k) => { k.mat([0.5, 0.5, 0.5], 0); lump(k, 1, 60 + i, { rough: 0.2, sq: [1, 0.42, 0.7] }); }), m); const a = i * 1.1 - 2.2; q.position.set(Math.cos(a) * 2.1, -0.08, Math.sin(a) * 1.8); q.scale.setScalar(0.5 + (i % 3) * 0.2); q.rotation.y = -a + 1.5; } }
    } else if (kind === 'tins') {
      const q = mesh(itemGeo(r.chance(0.5) ? 'fuelcan' : 'patch')); q.scale.setScalar(1.15); q.rotation.set(0, 1, r.chance(0.5) ? 1.45 : 0); q.position.y = q.rotation.z ? 0.09 : 0;
      for (let i = 0; i < 4; i++) { const a = r.range(0, 6.28), l = r.range(0.35, 0.9), p = pos.clone().addScaledVector(e, Math.cos(a) * l).addScaledVector(f, Math.sin(a) * l); p.setLength(R + body.heightAt(D.copy(p).normalize())); c.touch.loose.set('tin', p, { owner: find, look: i, turn: a }); }
    } else { const q = mesh(itemGeo(kind.slice(5))); q.scale.setScalar(1.35); q.rotation.set(r.range(-0.2, 0.2), 0, r.range(-0.25, 0.25)); }
    body.group.add(g);
    return find;
  }
  private walk(f: Find): boolean { return !f.done && f.kind.startsWith('item:'); }
  private take(f: Find) {
    const c = this.c;
    f.done = true; this.n = -1; c.touch.touched.take(f.id);
    if (f.kind.startsWith('item:')) { const id = f.kind.slice(5); c.pack.add(id, 1); c.touch.gather(id, f.pos); f.group.visible = false; c.say(ITEM[id]!.name, ITEM[id]!.note); return; }
    if (f.kind === 'tins') { const r = new Rng(f.id), id = r.chance(0.5) ? 'fuelcan' : 'patch', items = [{ id, n: 1 }]; if (r.chance(0.3)) items.push({ id: 'charge', n: 1 }); c.say('Supply tins', c.pack.loot({ items, credits: 0, arm: null })); c.touch.pop({ items }, f.pos, f.pos.clone().normalize()); f.group.visible = false; return; }
    const l = c.loot({ seed: f.id, tier: 1 }, f.kind === 'satellite' ? 'wreck' : 'locker', 3, findName(f.kind));
    c.touch.pop(l, f.to(V(0, 1.2, 0.3), V()), f.pos.clone().normalize());
  }
  update(dt: number, c: Ctx) {
    this.time.value = c.time;
    const low = c.near.length() - this.body.def.radius - Math.max(0, this.body.heightAt(D.copy(c.near).normalize())) < 260;
    this.cells.update(dt, low && !c.room ? c.near : null);
    this.told -= dt;
    let n = 0;
    for (const f of this.cells) { n += f.done ? 0 : 1; f.box?.update(dt, c); if (this.walk(f) && c.free && c.feet && !c.room && c.feet.distanceTo(f.pos) < 1.05) this.take(f); }
    if (n === this.n) return;
    this.n = n; this.glints.reset();
    for (const f of this.cells) { if (f.done) continue; if (!this.glints.n) { this.at.copy(f.pos); this.glints.mesh.position.copy(f.pos); } D.copy(f.pos).normalize(); const y = f.r ? 1.9 : f.box ? 0.85 : 0.34, p = V().copy(f.pos).addScaledVector(D, y).sub(this.at), t = ITEM[f.kind.slice(5)]?.tint ?? [1, 0.8, 0.5], m = 1.5 / Math.max(...t); this.glints.add(p.x, p.y, p.z, 0.42, t[0] * m, t[1] * m, t[2] * m, 1 + (f.id % 97) / 97); }
    this.glints.flush();
  }
  acts(feet: V3): Act[] {
    const out: Act[] = [];
    for (const f of this.cells) {
      if (f.done || f.pos.distanceTo(feet) > 4) continue;
      if (f.box) out.push(...f.box.acts(f.to));
      else if (f.r) out.push({ key: `find${f.id}`, pos: f.pos, reach: 2.7, label: `Strip the ${findName(f.kind).toLowerCase()}`, hold: f.kind === 'satellite' ? 2.2 : 1.6, do: () => this.take(f) });
      else out.push({ key: `find${f.id}`, pos: f.pos, reach: 1.9, label: `Pick up ${f.kind === 'tins' ? 'the supply tins' : findName(f.kind).toLowerCase()}`, do: () => this.take(f) });
    }
    return out;
  }
  collide(p: V3, r: number) {
    for (const f of this.cells) {
      if (Math.abs(p.x - f.pos.x) > 3 || Math.abs(p.y - f.pos.y) > 3 || Math.abs(p.z - f.pos.z) > 3) continue;
      if (f.box) { const q = f.group.quaternion, l = V().copy(p).sub(f.pos).applyQuaternion(q.clone().invert()), y = l.y; f.box.collide(l, r); l.y = y; const len = p.length(); f.to(l, p); p.setLength(len); }
      else if (f.r) { D.copy(p).sub(f.pos); const u = V().copy(p).normalize(), y = D.dot(u); D.addScaledVector(u, -y); const d = D.length(); if (d < f.r + r && d > 1e-3 && y < 1.4) { const len = p.length(); p.addScaledVector(D, (f.r + r) / d - 1).setLength(len); } }
    }
  }
  readonly quarry = { line: (a: V3, b: V3, m: number) => { let best = null as ReturnType<Box['quarry']['line']>; for (const f of this.cells) if (f.box && !f.done) { const h = f.box.quarry.line(a, b, best?.d ?? m); if (h) best = h; } return best; }, near: (a: V3, r: number, out: never[]) => { for (const f of this.cells) if (f.box && !f.done) f.box.quarry.near(a, r, out); } };
  scan(feet: V3) { const l = [...this.cells].filter((f) => !f.done && f.pos.distanceTo(feet) < 220).sort((a, b) => a.pos.distanceTo(feet) - b.pos.distanceTo(feet)); if (!l.length) return null; this.told = 40; return l.length === 1 ? `Something dropped, ${Math.round(l[0]!.pos.distanceTo(feet) / 10) * 10} m off` : `${l.length} things somebody dropped`; }
  sights(feet: V3): Sight[] { if (this.told <= 0) return []; return [...this.cells].filter((f) => !f.done).map((f) => ({ f, d: f.pos.distanceTo(feet) })).filter((q) => q.d > 3 && q.d < 240).sort((a, b) => a.d - b.d).slice(0, 4).map(({ f, d }) => ({ key: `find${f.id}`, pos: V().copy(f.pos).setLength(f.pos.length() + 0.9 + d * 0.012), label: findName(f.kind), sub: `${Math.round(d)} m` })); }
  dispose() { this.cells.clear(); this.glints.dispose(); this.fx.removeFromParent(); }
}
