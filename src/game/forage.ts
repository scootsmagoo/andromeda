import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import { tangents } from '../render/life-mesh';
import type { PlanetBody } from '../render/planet';
import { drawPlant, sprigMat, sprigUniforms, type PlantKind } from '../render/sprig';
import { itemGeo, thingMat } from '../render/things';
import { ITEM } from '../universe/items';
import { Cells } from './cells';
import type { Act, Ctx, Layer, Sight } from './field';

/**
 * Things that grow back: lamp berries, reeds for fibre, vines with something round on them, and resin out of the trees that are
 * there already. Picking one shows, and it takes a quarter of an hour of play to be worth picking again.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), UP = V(0, 1, 0);
const SAY: Record<PlantKind, { name: string; act: string; id: string; lo: number; hi: number }> = {
  berry: { name: 'Lamp berries', act: 'Pick the lamp berries', id: 'berry', lo: 2, hi: 5 }, reed: { name: 'Rope reeds', act: 'Cut the reeds', id: 'fibre', lo: 3, hi: 6 }, vine: { name: 'Gourd vine', act: '', id: 'fibre', lo: 1, hi: 1 },
};
interface Plant { id: number; kind: PlantKind; pos: V3; group: THREE.Group; crop: THREE.Mesh; full: boolean }
interface Knot { id: number; pos: V3; mesh: THREE.Mesh; full: boolean }
export const PLANT_CELL = 64;
/** Kept for good, for each colour of leaf: there are three sorts and three of each. */
const geos = new Map<string, ReturnType<typeof drawPlant>>();
export class Forage implements Layer {
  private cells: Cells<Plant>; private u = sprigUniforms(); private mat: THREE.MeshStandardMaterial; private knots = new Map<number, Knot>(); private look = 0; private told = 0; private fed = 0;
  constructor(private body: PlanetBody, private c: Ctx) {
    this.mat = sprigMat(body.lit, this.u);
    this.cells = new Cells(body.def.radius, PLANT_CELL, hash32(body.def.seed, 0x9a4f), 150, (d, s) => this.make(d, s), (p) => { p.group.removeFromParent(); c.touch.loose.clear(p, c.near); });
  }
  private make(mid: V3, seed: number): Plant | null {
    const { body, c } = this, d = body.def, F = d.flora, T = body.terrain!, r = new Rng(seed), [e, f] = tangents(mid), R = d.radius;
    if (!F || !d.atmosphere || !r.chance(0.8)) return null;
    const dir = mid.clone().multiplyScalar(R).addScaledVector(e, r.range(-0.42, 0.42) * PLANT_CELL).addScaledVector(f, r.range(-0.42, 0.42) * PLANT_CELL).normalize(), h = body.heightAt(dir);
    if ((d.ocean && h < 1.2) || T.cityAt(dir.x, dir.y, dir.z, 1.08)) return null;
    const s = T.surface(dir.x, dir.y, dir.z, h, 0.98, { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0 } as never);
    if (s.green < 0.12) return null;
    const kind = r.weighted([['berry', 3], ['reed', d.ocean && h < 14 ? 5 : 2], ['vine', 2.2]] as const), n = r.int(0, 2), key = `${kind}${n}${F.leaf.map((x) => x.toFixed(2))}`;
    let g = geos.get(key); if (!g) geos.set(key, (g = drawPlant(kind, 11 + n * 7, F.leaf)));
    const group = new THREE.Group(), crop = new THREE.Mesh(g.crop, this.mat), rest = new THREE.Mesh(g.rest, this.mat), pos = dir.clone().setLength(R + h - 0.02), id = seed >>> 0;
    for (const m of [crop, rest]) { m.castShadow = m.receiveShadow = true; group.add(m); }
    group.position.copy(pos); group.quaternion.setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r.range(0, 6.28))); group.scale.setScalar(r.range(0.85, 1.25));
    body.group.add(group);
    const p: Plant = { id, kind, pos, group, crop, full: true };
    this.show(p);
    // What is on a vine is only sitting on it. X, and then it is a question of what to throw it at.
    if (kind === 'vine' && p.full) for (let i = 0; i < 2 + (n & 1); i++) { const a = i * 2.2 + n, q = pos.clone().addScaledVector(e, Math.cos(a) * 0.75).addScaledVector(f, Math.sin(a) * 0.75); q.setLength(R + body.heightAt(D.copy(q).normalize())); c.touch.loose.set('gourd', q, { owner: p, look: hash32(seed, i), turn: a, scale: r.range(0.85, 1.35), onGrab: (t) => { t.o.onGrab = undefined; t.o.owner = undefined; c.touch.touched.pick(id); } }); }
    return p;
  }
  private show(p: Plant) { const g = this.c.touch.touched.grown(p.id); p.full = g >= 1; p.crop.visible = g > 0.25; p.crop.scale.setScalar(p.full ? 1 : 0.35 + 0.5 * g); }
  private pick(p: Plant) {
    const c = this.c, S = SAY[p.kind], n = new Rng(hash32(p.id, Math.round(c.time))).int(S.lo, S.hi);
    c.touch.touched.pick(p.id); this.show(p); c.pack.add(S.id, n); c.audio.rap('soft', 0.5, 2);
    c.say(`${ITEM[S.id]!.name} x${n}`, S.id === 'berry' && !this.fed ? 'E again to eat one. They light you up, and the jets like them.' : ITEM[S.id]!.note);
    c.touch.pop({ items: [{ id: S.id, n }] }, V().copy(p.pos).addScaledVector(D.copy(p.pos).normalize(), 0.8), D.clone());
    this.fed = c.time;
  }
  /** Finds trees near the player that somebody could lean on, and gives one in ten a reason. */
  private tap(at: V3) {
    const seen = new Set<number>(), M = new THREE.Matrix4(), q = V(), up = at.clone().normalize();
    for (const g of this.body.group.children) {
      if (!g.userData.scatter || g.position.distanceTo(at) > 420) continue;
      for (const m of g.children as THREE.InstancedMesh[]) {
        const k = m.userData.kit as { near: THREE.BufferGeometry; height: number; shadow: boolean } | undefined;
        if (!k?.shadow || k.height < 3 || !m.isInstancedMesh) continue;
        for (let i = 0; i < m.count; i++) {
          const a = m.instanceMatrix.array, o = i * 16; q.set(a[o + 12]!, a[o + 13]!, a[o + 14]!).add(g.position);
          if (Math.abs(q.x - at.x) > 60 || Math.abs(q.y - at.y) > 60 || Math.abs(q.z - at.z) > 60) continue;
          const id = hash32(Math.round(q.x), Math.round(q.y), Math.round(q.z)); if (id % 9) continue;
          seen.add(id); if (this.knots.has(id)) continue;
          // How thick the trunk is at chest height, and where its bark is on one side. Off the model, since every sort is different.
          m.getMatrixAt(i, M); const s = V().setFromMatrixScale(M).y, p = k.near.getAttribute('position'), y = 1.25 / s, side = (id % 628) / 100, w = V(Math.cos(side), 0, Math.sin(side)); let far = 0;
          for (let j = 0; j < p.count; j++) if (Math.abs(p.getY(j) - y) < 0.5 / s && Math.hypot(p.getX(j), p.getZ(j)) * s < 0.75) far = Math.max(far, p.getX(j) * w.x + p.getZ(j) * w.z);
          if (far <= 0.02) continue;
          const mesh = new THREE.Mesh(itemGeo('resin'), thingMat(this.c.world, this.body.lit).mat); mesh.position.set(w.x * far * 0.94, y, w.z * far * 0.94).applyMatrix4(M).add(g.position); mesh.quaternion.setFromUnitVectors(UP, up); mesh.scale.setScalar(1.7); this.body.group.add(mesh);
          this.knots.set(id, { id, pos: mesh.position.clone(), mesh, full: true });
        }
      }
    }
    for (const [id, k] of this.knots) if (!seen.has(id)) { k.mesh.removeFromParent(); this.knots.delete(id); } else { const g = this.c.touch.touched.grown(id); k.full = g >= 1; k.mesh.scale.setScalar(k.full ? 1.7 : 0.35 + g); }
  }
  update(dt: number, c: Ctx) {
    this.u.uTime.value = c.time; this.told -= dt;
    const low = c.near.length() - this.body.def.radius - Math.max(0, this.body.heightAt(D.copy(c.near).normalize())) < 160 && !c.room;
    this.cells.update(dt, low ? c.near : null);
    if ((this.look -= dt) > 0) return;
    this.look = 1.6;
    if (low && c.feet && this.body.def.flora?.trees) this.tap(c.feet); 
    for (const p of this.cells) this.show(p);
  }
  acts(feet: V3): Act[] {
    const out: Act[] = [], c = this.c;
    for (const p of this.cells) {
      if (p.pos.distanceTo(feet) > 2.4 || p.kind === 'vine') continue;
      if (p.full) out.push({ key: `plant${p.id}`, pos: p.pos, reach: 1.9, label: SAY[p.kind].act, do: () => this.pick(p) });
      else if (p.kind === 'berry' && c.pack.count('berry') > 0) out.push({ key: `eat${p.id}`, pos: p.pos, reach: 1.9, label: 'Eat a lamp berry', do: () => { c.touch.berry(); } });
    }
    for (const k of this.knots.values()) if (k.full && k.pos.distanceTo(feet) < 2.4) out.push({ key: `resin${k.id}`, pos: k.pos, reach: 2.2, label: 'Work the resin loose', hold: 1.1, do: () => { const n = 1 + (k.id >> 5) % 3; c.touch.touched.pick(k.id); this.look = 0; c.pack.add('resin', n); c.say(`Amber resin x${n}`, ITEM.resin!.note); c.touch.pop({ items: [{ id: 'resin', n }] }, k.pos, D.copy(feet).sub(k.pos).normalize().clone()); } });
    return out;
  }
  scan(feet: V3) {
    const l = [...this.cells].filter((p) => p.full && p.pos.distanceTo(feet) < 150), n = [...this.knots.values()].filter((k) => k.full).length, words = (['berry', 'reed', 'vine'] as const).filter((k) => l.some((p) => p.kind === k)).map((k) => ({ berry: 'lamp berries, good to eat', reed: 'reeds, for fibre', vine: 'gourds, good to throw' })[k]);
    if (n) words.push(`resin on ${n === 1 ? 'a tree' : `${n} trees`}`);
    if (!words.length) return null;
    this.told = 30; return `Growing here: ${words.join('; ')}`;
  }
  sights(feet: V3): Sight[] {
    if (this.told <= 0) return [];
    return [...[...this.cells].filter((p) => p.full).map((p) => ({ key: `plant${p.id}`, pos: p.pos, label: SAY[p.kind].name })), ...[...this.knots.values()].filter((k) => k.full).map((k) => ({ key: `resin${k.id}`, pos: k.pos, label: 'Resin' }))].map((q) => ({ q, d: q.pos.distanceTo(feet) })).filter((x) => x.d > 3 && x.d < 90).sort((a, b) => a.d - b.d).slice(0, 5).map(({ q, d }) => ({ ...q, pos: V().copy(q.pos).setLength(q.pos.length() + 1.3), sub: `${Math.round(d)} m` }));
  }
  dispose() { this.cells.clear(); for (const k of this.knots.values()) k.mesh.removeFromParent(); this.knots.clear(); this.mat.dispose(); }
}
