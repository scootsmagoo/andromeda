import * as THREE from 'three';
import { Rng, hash32 } from '../../../core/rng';
import type { Rgb } from '../../../core/math';
import { Plates } from '../../../render/capital/shophall';
import type { PlanetBody } from '../../../render/planet';
import { Seat } from '../../../render/seat';
import { Kit, K } from '../../../render/stationkit';
import { thingMat } from '../../../render/things';
import type { ShopFront } from '../../../render/citystreet';
import { wardAt } from '../../../universe/capital';
import { SIGN_TRADES } from '../../../universe/goods';
import type { Block } from '../../../universe/cityvol';
import type { Act, Ctx, Layer, Sight } from '../../field';
import { hourAt } from '../../steads/kit';
import { enterShop, lookOf, shutWhy, type ShopDef } from '../shop';

/**
 * Shops in ordinary streets. render/citystreet.ts says where it has painted a shop front and what it is called; not quite half of them have a
 * door with a lamp over it, and there is a shop behind that, of the trade on the sign, which is made when somebody goes in. Until then it is
 * an entry in a list: eight doors are drawn, the nearest, and moved about.
 */
export const SHARE = 0.45, POOL = 8; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), NEAR = 60;
/** Whether the `i`th front of a block has a shop behind it, and which. Same every time. */
export function behind(key: number, i: number, f: Pick<ShopFront, 'name' | 'trade'>, ward: ShopDef['ward'] = null): ShopDef | null {
  const h = hash32(key, i, 0x5b0b), T = SIGN_TRADES[f.trade]; if (!T || (h % 1000) / 1000 >= SHARE) return null; const r = new Rng(h), t = T[r.int(0, T.length - 1)]!, late = r.next();
  return { id: `s${key}.${i}`, name: f.name || WORD[t] || 'The Corner Shop', trades: [t, ...T.filter((q) => q !== t)], ward, seed: h, look: { size: r.weighted([['s', 5], ['m', 3]] as const) }, open: late < 0.35 ? undefined : late < 0.7 ? [7, 23] : [17, 9] };
}
const WORD: Record<string, string> = { cafe: 'The Warm Corner', books: 'Pages', hats: 'Hats', tailor: 'Seams', tools: 'Spanners and So On', sweets: 'Sugar', flowers: 'Green Things', bakery: 'Crumb', toys: 'Small Wonders', lamps: 'Bright', chemist: 'Drops', jewels: 'Glitter', optics: 'Look Here', curios: 'Odds', gifts: 'For Somebody' };
interface Spot { def: ShopDef; seat: Seat; door: THREE.Vector3; hour: number }
class Streets implements Layer {
  private by = new Map<number, { list: Spot[]; src: readonly ShopFront[]; n: number }>(); private wait = 0; private pool: THREE.Group[] = []; private near: Spot[] = []; private geo: THREE.BufferGeometry | null = null; private bin: { dispose(): void }[] = []; private root = new THREE.Group(); private plates: Plates | null = null;
  constructor(private body: PlanetBody, private c: Ctx) { body.group.add(this.root); }
  /** For scripts: how many fronts there are in the blocks about, and how many of them open. */ get count() { let fronts = 0, open = 0; for (const b of this.by.values()) { fronts += b.src.length; open += b.list.length; } return { blocks: this.by.size, fronts, open }; }
  get spots() { return [...this.by.values()].flatMap((b) => b.list); }
  private find(o: Block, src: readonly ShopFront[]) {
    const L = this.c.city!.layout, w = wardAt(L, o.face, o.cx, o.cy), list: Spot[] = []; src.forEach((f, i) => { const def = behind(o.key, i, f, w); if (!def) return; const at = (x: number, z: number) => V(...L.at(o, x, z, [0, 0, 0])), u = at(f.x, f.z), out = at(f.x - Math.sin(f.a), f.z + Math.cos(f.a)).sub(u).normalize(), h = Math.max(this.body.heightAt(u), o.ground + f.y), q = new Seat(this.body, u, h, 0).dirLocal(out, V()), seat = new Seat(this.body, u, h, Math.atan2(q.x, q.z)); list.push({ def, seat, door: seat.global(0, 0.1, 1.1, V()), hour: 12 }); }); return list;
  }
  update(dt: number, c: Ctx) {
    this.c = c; this.root.visible = !c.room; if (c.room || (this.wait -= dt) > 0) return; this.wait = 0.4; const L = c.city?.layout, F = (c.city as unknown as { fronts?: Map<number, ShopFront[]> | null })?.fronts; if (!L || !F || !c.feet) { this.near.length = 0; this.show(); return; }
    const d = a.copy(c.near).normalize(), cell = L.toCell(d.x, d.y, d.z), keep = new Set<number>(); let made = false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const o = L.fetch(cell.face, cell.cx + i, cell.cy + j); if (!o || o.ruins?.length) continue; const src = F.get(o.key); keep.add(o.key); if (!src) continue; const had = this.by.get(o.key); if (made || (had && had.src === src && had.n === src.length)) continue; this.by.set(o.key, { src, n: src.length, list: this.find(o, src) }); made = true; }
    for (const k of this.by.keys()) if (!keep.has(k)) this.by.delete(k); const l = this.near; l.length = 0; for (const b of this.by.values()) for (const s of b.list) if (s.door.distanceToSquared(c.near) < NEAR * NEAR) l.push(s); l.sort((p, q) => p.door.distanceToSquared(c.near) - q.door.distanceToSquared(c.near)); if (l.length > POOL) l.length = POOL; for (const s of l) s.hour = hourAt(this.body, a.copy(s.seat.origin).normalize()); this.show();
  }
  private show() {
    if (!this.near.length && !this.pool.length) return; if (!this.pool.length) this.make(); this.pool.forEach((g, i) => { const s = this.near[i]; g.visible = !!s; if (!s) return; if (g.userData.of === s) { this.say(i, s); return; } g.userData.of = s; g.position.copy(s.seat.origin); g.quaternion.copy(s.seat.quat); this.say(i, s); });
  }
  private say(i: number, s: Spot) { const shut = shutWhy(this.c, s.def, s.hour); this.plates!.say(i, s.def.name.toUpperCase(), shut ? 'SHUT' : 'OPEN'); }
  /** A door in a frame, a lamp, a mat; and over it a plate. */
  private make() {
    const k = new Kit(), wood: Rgb = [0.045, 0.12, 0.085], brass: Rgb = [0.56, 0.37, 0.12]; k.mat(wood); for (const s of [-1, 1]) k.box(s * 0.72, 0, 0.16, 0.16, 2.5, 0.3, 0.015); k.box(0, 2.36, 0.16, 1.6, 0.16, 0.34, 0.015); k.box(0, 0.02, 0.1, 1.28, 0.55, 0.08, 0.01); k.glow([1, 0.72, 0.4], 1.5).box(0, 0.62, 0.09, 1.1, 1.66, 0.04); k.mat(wood); for (const s of [-1, 1]) k.box(s * 0.6, 0.55, 0.13, 0.1, 1.8, 0.05); k.box(0, 1.42, 0.13, 1.1, 0.05, 0.05); k.box(0, 2.24, 0.13, 1.28, 0.1, 0.05); k.mat(brass, K.metal).box(0.46, 0.95, 0.19, 0.045, 0.34, 0.05, 0.01); k.box(0, 0.12, 0.15, 1.1, 0.28, 0.01); k.rod([0, 2.5, 0.2], [0, 2.95, 0.62], 0.02, 6); k.glow([1, 0.74, 0.42], 6).at(0, 2.72, 0.62, () => k.lathe([[0, 0], [0.1, 0.05], [0.12, 0.13], [0, 0.17]], 10)); k.mat(brass, K.metal).at(0, 2.84, 0.62, () => k.lathe([[0.2, 0], [0.05, 0.13], [0, 0.14]], 12)); k.mat([0.2, 0.06, 0.04], K.leaf).box(0, 0, 0.85, 1.15, 0.03, 0.6, 0.01);
    this.geo = k.build(); const mat = thingMat(this.c.world, this.body.lit).mat, P = (this.plates = new Plates({ group: new THREE.Group(), own: <T extends { dispose(): void }>(t: T) => { this.bin.push(t); return t; } }, 1, POOL, 1024)); for (let i = 0; i < POOL; i++) P.put([0, 0, 0], 0, 1.5, 0.24, '', [0.03, 0.08, 0.055], [1, 0.86, 0.6], ''); P.build(1); const pm = P.mat!; for (let i = 0; i < POOL; i++) { const g = new THREE.Group(), m = new THREE.Mesh(this.geo, mat), q = new THREE.PlaneGeometry(1.5, 0.26), uv = q.getAttribute('uv') as THREE.BufferAttribute; for (let j = 0; j < 4; j++) uv.setY(j, 1 - (i + 1 - uv.getY(j)) / POOL); this.bin.push(q); const t = new THREE.Mesh(q, pm); t.position.set(0, 2.44, 0.35); g.add(m, t); this.root.add(g); this.pool.push(g); }
  }
  acts(feet: THREE.Vector3): Act[] { for (const s of this.near) if (s.door.distanceToSquared(feet) < 5.3) return [{ key: `shop${s.def.id}`, pos: s.door, reach: 2.3, label: `Go into ${s.def.name}`, off: shutWhy(this.c, s.def, s.hour), do: () => { enterShop(this.c, s.def, { pos: s.door, town: undefined }); } }]; return []; }
  sights(feet: THREE.Vector3): Sight[] { const o: Sight[] = []; for (const s of this.near) { const d = s.door.distanceTo(feet); if (d > 3 && d < 20 && o.length < 3) o.push({ key: `shop${s.def.id}`, pos: s.seat.global(0, 3.1, 0.6, V()), label: s.def.name, sub: shutWhy(this.c, s.def, s.hour) ? 'Shut' : undefined }); } return o; }
  dispose() { for (const q of this.bin) q.dispose(); this.geo?.dispose(); this.root.removeFromParent(); this.by.clear(); }
}
export const streets = (b: PlanetBody, c: Ctx): Layer => new Streets(b, c); void lookOf;
