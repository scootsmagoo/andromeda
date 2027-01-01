import * as THREE from 'three';
import { saturate, smoothstep } from '../../../../core/math';
import { hash32 } from '../../../../core/rng';
import type { PlanetBody } from '../../../../render/planet';
import { ITEM } from '../../../../universe/items';
import { yearAt } from '../../../../universe/economy';
import { GATHERED, PRESSED, type PlantKind } from '../../../../universe/plants';
import { blank, verdureOf } from '../../../../universe/verdure';
import type { PlanetDef } from '../../../../universe/types';
import type { Act, Ctx, Layer } from '../../../field';
import type { WorldLayer } from '../../kit';
import { mendPressed, type Pressed } from '../../../../ui/pressed';
import { Blow } from './blow';
import { Notes } from './voice';

/**
 * What the plants of src/universe/plants.ts do besides stand there: who treads on them, what time of year it is, which of them have
 * something to pick, and the odd ones that ring, spit or fold up. The plants themselves are instances in the cells `PlanetBody` keeps; this looks
 * through those near the feet a few times a second, and keeps nothing but a list of the nearest.
 */
type V3 = THREE.Vector3;
interface Spot { id: number; kind: PlantKind; pos: V3; mesh: THREE.InstancedMesh; i: number; s: number; d: number; full: boolean }
const V = () => new THREE.Vector3(), a = V(), b = V(), REACH = 12;
/** Nobody else reads these: whose turn to be looked at, and when each bell last rang. */
const interesting = (k: PlantKind) => !!(k.pick || k.press || k.trick);
class Flora implements Layer {
  private c: Ctx; private look = 0; private near: Spot[] = []; private seen = new WeakMap<THREE.Object3D, THREE.InstancedMesh[]>(); private rung = new Map<number, number>(); private notes: Notes; private book: Pressed; private told = new Set<string>(); private blow: Blow; private tread = { pos: V(), r: 0.4 }; private others = Array.from({ length: 4 }, () => ({ pos: V(), r: 0.4 })); private tick = 0; private lay = blank(); private gust = 0; private bare = new Set<number>(); private bared = -1; private fresh = 0;
  constructor(private body: PlanetBody, c: Ctx) { this.c = c; this.notes = new Notes(c.audio); this.book = mendPressed(c.bag<Pressed>('pressed', () => ({}))); this.blow = new Blow(body); }
  private get on() { return (this.body.growth?.lush ?? 0) > 0; }
  update(dt: number, c: Ctx) {
    this.c = c; const B = this.body, G = B.growth; if (!G || !this.on) { this.near.length = 0; if (B.treads.length) B.treads.length = 0; return; }
    this.feet(c); if ((this.tick -= dt) < 0) { this.tick = 2; this.turn(c); }
    const at = c.feet, low = !!at && !c.room; this.blow.update(dt, c, low, this.lay); if (!low) { this.near.length = 0; return; }
    if ((this.look -= dt) < 0) { this.look = 0.22; this.search(at); a.copy(at).normalize(); const h = B.heightAt(a); verdureOf(B.terrain!).at(a.x, a.y, a.z, h, 1, B.terrain!.surface(a.x, a.y, a.z, h, 1, S), this.lay); }
    this.tricks(dt, c, at);
  }
  /** Everybody the grass gets out of the way of: the player, or what they ride, and the nearest few animals. */
  private feet(c: Ctx) {
    const T = this.body.treads; T.length = 0; if (c.room) return; const at = c.riding ? c.riding.pos : c.feet; if (at) { this.tread.pos.copy(at); this.tread.r = c.riding ? 1.35 : 0.4; T.push(this.tread); }
    let n = 0; for (const q of c.life?.close ?? []) { if (n > 3) break; if (q.w.d > 22) continue; const o = this.others[n++]!; o.pos.copy(q.w.p); o.r = Math.min(2.2, 0.28 * q.w.s + 0.15); T.push(o); }
  }
  /** Leaves: green in spring, turning in autumn, drab in winter, and hardly any of it near the equator. */
  private turn(c: Ctx) {
    const d = this.body.def, u = this.body.growth!.season.value; if (d.type !== 'terran' && d.type !== 'ocean' && d.type !== 'exotic') { u.w = 0; return; }
    const y = a.copy(c.near).normalize().y, t = yearAt(d, y, c.deals.p.clock), m = Math.min(1, Math.abs(y) * 1.7), fall = smoothstep(0.46, 0.6, t) * (1 - smoothstep(0.74, 0.8, t)), cold = smoothstep(0.74, 0.8, t) * (1 - smoothstep(0.96, 1, t)), fresh = smoothstep(0.02, 0.1, t) * (1 - smoothstep(0.2, 0.3, t)), k = fall + cold + fresh;
    if (k < 0.01) { u.w = 0; return; } const X = d.type === 'exotic'; u.x = ((X ? 1.9 : 2.3) * fall + 1.35 * cold + 1.05 * fresh) / k; u.y = ((X ? 0.5 : 0.95) * fall + 1.15 * cold + 1.3 * fresh) / k; u.z = ((X ? 1.5 : 0.16) * fall + 0.85 * cold + 0.35 * fresh) / k; u.w = m * (0.85 * fall + 0.6 * cold + 0.22 * fresh);
  }
  private meshes(g: THREE.Object3D): THREE.InstancedMesh[] {
    let l = this.seen.get(g); if (l) return l; l = []; if (this.fresh-- <= 0) return l;
    for (const m of g.children as THREE.InstancedMesh[]) { const k = (m.userData.kit as { kind?: PlantKind } | undefined)?.kind; if (!k || !interesting(k)) continue; l.push(m); if (k.pick || k.trick === 'burst') this.flag(m, g.position); }
    this.seen.set(g, l); return l;
  }
  /** Shows which of them have been picked: see `verdant`, which reads a tint below nought as that. */
  private flag(m: THREE.InstancedMesh, o: V3) { const A = m.instanceMatrix.array, T = m.instanceColor!; let n = 0; for (let i = 0, N = A.length / 16; i < N; i++) { const e = i * 16, full = !this.bare.has(this.id(A[e + 12]! + o.x, A[e + 13]! + o.y, A[e + 14]! + o.z)), r = T.array[i * 3]!; if (full === r < 0) { T.array[i * 3] = -r; n++; } } if (n) T.needsUpdate = true; }
  private id(x: number, y: number, z: number) { return hash32(Math.round(x * 4), Math.round(y * 4), Math.round(z * 4)); }
  private search(at: V3) {
    const N = this.near, R = this.body.def.radius; N.length = 0; this.fresh = 2;
    // What has been picked and has not grown back. Looked up afresh now and then, and every square with it.
    if (this.c.time > this.bared + 30 || this.bared < 0) { this.bared = this.c.time; this.bare.clear(); for (const [id] of this.c.deals.p.field.picked ?? []) if (this.c.touch.touched.grown(id) < 1) this.bare.add(id); this.seen = new WeakMap(); }
    /* Cells are hung from the datum, whatever the ground does. */ b.copy(at).setLength(R); for (const g of this.body.group.children) {
      if (!g.userData.scatter || Math.abs(g.position.x - b.x) > 130 || Math.abs(g.position.y - b.y) > 130 || Math.abs(g.position.z - b.z) > 130) continue; const o = g.position;
      for (const m of this.meshes(g)) {
        if (!m.visible) continue; const A = m.instanceMatrix.array, x = at.x - o.x, y = at.y - o.y, z = at.z - o.z, kind = (m.userData.kit as { kind: PlantKind }).kind, far = kind.trick ? REACH : 3;
        for (let i = 0, e = 0; i < m.count; i++, e += 16) {
          const dx = A[e + 12]! - x; if (dx > far || dx < -far) continue; const dy = A[e + 13]! - y; if (dy > far || dy < -far) continue; const dz = A[e + 14]! - z; if (dz > far || dz < -far) continue; const s = Math.hypot(A[e]!, A[e + 1]!, A[e + 2]!); if (s < 0.01) continue;
          const pos = V().set(A[e + 12]! + o.x, A[e + 13]! + o.y, A[e + 14]! + o.z); N.push({ id: this.id(pos.x, pos.y, pos.z), kind, pos, mesh: m, i, s, d: Math.sqrt(dx * dx + dy * dy + dz * dz), full: m.instanceColor!.array[i * 3]! > 0 }); if (N.length > 120) return;
        }
      }
    }
  }
  private tricks(dt: number, c: Ctx, at: V3) {
    const v = c.riding ? c.riding.speed : c.walker?.vel.length() ?? 0; this.gust -= dt; const wind = this.gust < 0; if (wind) this.gust = 1.4 + 2.6 * Math.random();
    let breeze = Math.floor(Math.random() * 9);
    for (const p of this.near) {
      if (!p.kind.trick) continue; p.d = p.pos.distanceTo(at); const last = this.rung.get(p.id) ?? -99, near = p.d < 0.9 + 0.5 * p.s;
      switch (p.kind.trick) {
        // Brushed past, or one of the nearest nine when the wind gets up.
        case 'chime': if ((near && v > 0.6 && c.time > last + 0.8) || (wind && breeze-- === 0 && c.time > last + 3)) { this.rung.set(p.id, c.time); this.notes.bell(p.id % 10, (near ? 1 : 0.35) * saturate(1.15 - p.d / REACH)); } break;
        case 'shy': if (p.d < 1.7 && c.time > last + 6) { this.rung.set(p.id, c.time); this.notes.rustle(0.5); } else if (p.d < 2.4 && last > 0) this.rung.set(p.id, Math.max(last, c.time - 5)); break;
        case 'glow': if (p.d < 1.5 && c.time > last + 5) { this.rung.set(p.id, c.time); this.notes.glow(p.id % 5, 0.5); } break;
        // Walk up to it and it can be picked. Running past sets it off, and so does treading on it.
        case 'burst': if (p.full && (p.d < 0.45 || (v > 6 && p.d < (c.riding ? 2.6 : 1.7)))) this.burst(p, c); break;
      }
    }
    if (this.rung.size > 160) for (const [id, t] of this.rung) if (c.time > t + 20) this.rung.delete(id);
  }
  private burst(p: Spot, c: Ctx) {
    this.gone(p); a.copy(p.pos).normalize(); this.blow.burst(b.copy(p.pos).addScaledVector(a, 0.55 * p.s), a); this.notes.pop(1); if (this.told.has('burst')) return; this.told.add('burst'); c.say('The pod went off', 'Walk up to one without running and you can pick its seeds.');
  }
  private gone(p: Spot) { this.c.touch.touched.pick(p.id); this.bare.add(p.id); p.full = false; const T = p.mesh.instanceColor!; T.array[p.i * 3] = -Math.abs(T.array[p.i * 3]!); T.needsUpdate = true; }
  acts(feet: V3): Act[] {
    const o: Act[] = []; for (const p of this.near) {
      if (p.pos.distanceToSquared(feet) > 6) continue; const k = p.kind, at = (h: number) => p.pos.clone().addScaledVector(a.copy(p.pos).normalize(), h * p.s), tall = k.slot === 'tree';
      if (k.pick && p.full) o.push({ key: `pick${p.id}`, pos: at(tall ? 1 : 0.4), reach: tall ? 2.6 : 1.9, label: k.pick.act, hold: 0.45, do: () => this.pick(p) });
      else if (k.press && !this.book[k.id]) o.push({ key: `press${k.id}`, pos: at(0.25), reach: 1.6, label: `Press a ${k.name.toLowerCase()} for the book`, hold: 0.45, do: () => this.press(k) });
    } return o;
  }
  private pick(p: Spot) {
    const c = this.c, k = p.kind, P = k.pick!, n = P.lo + (hash32(p.id, Math.round(c.time)) % (P.hi - P.lo + 1)), g = GATHERED.find((q) => q.id === P.item), first = !c.pack.count(P.item) && !this.told.has(P.item); if (!p.full) return;
    this.told.add(P.item); this.gone(p); c.pack.add(P.item, n); c.audio.rap('soft', 0.5, 2); c.touch.pop({ items: [{ id: P.item, n }] }, p.pos.clone().addScaledVector(a.copy(p.pos).normalize(), 0.5 * p.s), a.clone()); if (k.press && !this.book[k.id]) this.press(k, true);
    c.say(`${ITEM[P.item]?.name ?? P.item} x${n}`, first && g ? `Tastes of ${g.taste}.${g.eat ? ' You can eat it from the Pack page.' : ''}` : '');
  }
  private press(k: PlantKind, quiet = false) {
    const c = this.c, B = this.book; if (B[k.id]) return; B[k.id] = this.body.def.name.slice(0, 40); c.keep(); const n = PRESSED.filter((q) => B[q.id]).length; if (!quiet) c.audio.rap('soft', 0.4, 1);
    c.say(`${k.name} pressed`, n === PRESSED.length ? 'That is every flower there is a page for. The book is full.' : `${n} of ${PRESSED.length} in the book of pressed flowers, on the Pack page.`); this.look = 0;
  }
  scan(_feet: V3): string | null {
    if (!this.on) return null; const w = new Set<string>(); for (const p of this.near) if (p.d < REACH && (p.kind.pick || p.kind.trick)) w.add(p.kind.name.toLowerCase()); return w.size ? `Growing here: ${[...w].slice(0, 4).join(', ')}` : null;
  }
  dispose() { this.body.treads.length = 0; this.notes.dispose(); this.blow.dispose(); this.near.length = 0; }
}
const S = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 };
const layer: WorldLayer = { suits: (d: PlanetDef) => !!d.atmosphere, make: (body, c) => new Flora(body, c) };
export default layer;
