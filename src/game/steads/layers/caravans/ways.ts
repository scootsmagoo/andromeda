import * as THREE from 'three';
import type { Rgb } from '../../../../core/math';
import { hash32 } from '../../../../core/rng';
import { MARK_LAMP, markKit, yardKit, type Paint } from '../../../../render/steads/economy-kit';
import { lampLight } from '../../../../render/openkit';
import { SlowWork } from '../../../../render/life-mesh';
import { pave, roadMaterial } from '../../../../render/outskirts-road';
import type { PlanetBody } from '../../../../render/planet';
import { Seat } from '../../../../render/seat';
import { Kit } from '../../../../render/stationkit';
import type { Home } from '../../../../universe/economy';
import { PACE, along, nearest, type Track } from '../../../../universe/economy-routes';
import type { Leg } from '../../../../universe/outskirts';
import type { Ctx } from '../../../field';
import { V } from '../../../places/open';
import type { Tracks } from '../../economy';

/** What the caravans have left on the country: the path itself, something every so often to say that it is the path, and a yard at each end of it. Laid a stretch at a time round the player, and taken up again behind them. */
type V3 = THREE.Vector3;
const LONG = 240, STEP = 6, SIGHT = 620, a = V(), b = V(), o = { p: V(), on: V() }, m4 = new THREE.Matrix4(), ONE = V(1, 1, 1);
interface Stretch { key: string; track: Track; k: number; mesh: THREE.Mesh | null; mark: V3 | null; turn: THREE.Quaternion; gone: boolean; plots: { pos: V3; r: number }[] }
export interface Yard { key: string; home: Home; tracks: Track[]; seat: Seat; mesh: THREE.Mesh | null; boxes: { x: number; z: number; hx: number; hz: number; h: number }[]; lamps: V3[]; board: V3; mast: V3 | null; gone: boolean }

export class Ways {
  private on = new Map<string, Stretch>(); readonly yards = new Map<string, Yard>(); private work = new SlowWork(); private mat: THREE.MeshStandardMaterial; private marks: THREE.InstancedMesh; private sort: number; private wait = 0; private dirty = false; private plots: PlanetBody['cleared'] = []; private rest = 0;
  /** Tracks near enough to matter, and where along them. */ near: { t: Track; d: number; s: number }[] = [];
  constructor(private body: PlanetBody, private c: Ctx, private T: Tracks, private iron: THREE.Material, private whole: (k: Kit) => THREE.BufferGeometry, private paint: Paint) {
    this.mat = roadMaterial(body, c.world.tex.detail, { value: 0 }); this.sort = hash32(body.def.seed, 0x3a7) % 3; const k = markKit(this.sort, paint, this.rock()); lampLight(k, [{ x: 0, y: MARK_LAMP[this.sort]!, z: -0.45, c: [1, 0.62, 0.3], p: 1.1, r: 3 } as never], 0.004);
    this.marks = new THREE.InstancedMesh(whole(k), iron, 30); this.marks.count = 0; this.marks.frustumCulled = false; this.marks.castShadow = this.marks.receiveShadow = true; body.group.add(this.marks);
  }
  private rock(): Rgb { const r = this.body.def.palette.rock; return [r[0] * 0.75 + 0.03, r[1] * 0.75 + 0.03, r[2] * 0.75 + 0.03]; }
  private get R() { return this.body.def.radius; }
  /** A point on a track, on the ground, planet axes. */
  spot(t: Track, s: number, out: V3) { along(t, s, o); return out.copy(o.p).setLength(this.R + this.body.heightAt(o.p)); }
  update(dt: number, high: number) {
    this.work.run(2.2); if ((this.wait -= dt) > 0) return; this.wait = 0.5; const c = this.c, u = a.copy(c.near).normalize(), R = this.R; this.near.length = 0; if (high < 2500) for (const t of this.T.list) { if (Math.min(u.distanceTo(b.copy(t.at[0]!)), u.distanceTo(b.copy(t.at[t.at.length - 1]!))) * R > t.metres + 9000) continue; const q = nearest(t, u, R); if (q.d < 7000) this.near.push({ t, ...q }); }
    const want = new Set<string>(), yard = new Map<string, { home: Home; t: Track; end: 0 | 1 }[]>();
    for (const { t, d, s } of this.near) {
      if (!PACE[t.train].air && d < SIGHT && high < 500) for (let k = Math.max(0, Math.floor((s - SIGHT) / LONG)); k <= Math.floor(Math.min(t.metres - 20, s + SIGHT) / LONG); k++) { const key = `${t.id}:${k}`; want.add(key); if (!this.on.has(key)) this.lay(t, k, key); }
      for (const end of [0, 1] as const) { const g = end ? t.at[t.at.length - 1]! : t.at[0]!, far = b.copy(g).distanceTo(u) * R; if (far < 1300 && high < 900) { const home = end ? t.b : t.a, key = home.gate ? home.id : `${home.id}/${t.id}`; yard.set(key, [...(yard.get(key) ?? []), { home, t, end }]); } }
    }
    for (const [k, s] of this.on) if (!want.has(k)) { s.gone = true; if (s.mesh) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); } this.on.delete(k); this.dirty = true; }
    for (const [k, l] of yard) if (!this.yards.has(k)) this.build(k, l); for (const [k, y] of this.yards) if (!yard.has(k)) { const g = y.home; if (b.copy(g.dir as V3).normalize().distanceTo(u) * R < 2600) continue; y.gone = true; if (y.mesh) { y.mesh.removeFromParent(); y.mesh.geometry.dispose(); } this.yards.delete(k); this.dirty = true; }
    // What grows there is told seldom, as it takes it some time to hear.
    this.rest -= 0.5; if (this.dirty && this.rest <= 0 && this.work.idle) { this.dirty = false; this.rest = 2; this.post(); const was = this.plots; this.plots = [...[...this.on.values()].flatMap((q) => q.plots), ...[...this.yards.values()].flatMap((y) => [{ pos: y.seat.global(7, 0, 2, V()), r: 7 }, { pos: y.seat.global(3, 0, -5, V()), r: 7 }, ...(y.mast ? [{ pos: y.seat.global(13, 0, -3, V()), r: 4 }] : [])])]; this.body.cleared = [...this.body.cleared.filter((q) => !was.includes(q)), ...this.plots]; }
  }
  private post() { const M = this.marks, l = [...this.on.values()].filter((q) => q.mark).slice(0, 30); M.position.copy(this.c.near); l.forEach((q, i) => M.setMatrixAt(i, m4.compose(a.copy(q.mark!).sub(M.position), q.turn, ONE))); M.count = l.length; M.instanceMatrix.needsUpdate = true; }
  private lay(t: Track, k: number, key: string) {
    const S: Stretch = { key, track: t, k, mesh: null, mark: null, turn: new THREE.Quaternion(), gone: false, plots: [] }; this.on.set(key, S); const { body: B, R } = this, T = B.terrain!, self = this;
    this.work.add((function* () {
      const s0 = k * LONG, s1 = Math.min(t.metres, s0 + LONG), n = Math.max(3, Math.round((s1 - s0) / STEP)), dir: V3[] = [], on: V3[] = [], side: V3[] = [], bed: number[] = [], out: V3[] = [];
      for (let i = -2; i <= n + 2; i++) { const s = s0 + (i / n) * (s1 - s0), w = Math.sin(s / 23 + (t.seed % 7)) * 0.7 + Math.sin(s / 9.1) * 0.25; along(t, s, o); const x = V().crossVectors(o.p, o.on).normalize(), d = o.p.clone().multiplyScalar(R).addScaledVector(x, w * Math.min(1, s / 30, (t.metres - s) / 30)).normalize(), h = T.height(d.x, d.y, d.z); out.push(d); bed.push(h); if (i % 8 === 7) yield; }
      const deck: number[] = [], beds: number[] = []; for (let i = 2; i <= n + 2; i++) { const d = out[i]!, f = V().copy(out[i + 1]!).sub(out[i - 1]!).normalize(); dir.push(d); on.push(f); side.push(V().crossVectors(f, d).normalize()); beds.push(bed[i]!); const even = (bed[i - 2]! + bed[i - 1]! * 2 + bed[i]! * 2 + bed[i + 1]! * 2 + bed[i + 2]!) / 8; deck.push(Math.min(bed[i]! + 0.7, Math.max(bed[i]! + 0.05, even + 0.03))); }
      if (S.gone) return; const mid = V().copy(dir[dir.length >> 1]!).multiplyScalar(R + beds[beds.length >> 1]!), leg = { road: { id: t.id, half: t.train === 'haulers' ? 2 : 1.25, towns: [null, null], name: '' }, k, dir, deck, bed: beds, on, side, stops: [false, false], mid, reach: LONG * 0.6 } as unknown as Leg, g = yield* pave(leg, B); if (S.gone) return g.dispose();
      S.mesh = new THREE.Mesh(g, self.mat); S.mesh.position.copy(mid); S.mesh.receiveShadow = true; B.group.add(S.mesh);
      // A mark at the start of every stretch but the first, on whichever side is higher.
      if (k > 0 || t.metres < LONG) { const e = hash32(t.seed, k) % 2 ? 1 : -1, i = 0, p = V().copy(dir[i]!).multiplyScalar(R).addScaledVector(side[i]!, e * (leg.road.half + 1.6)).normalize(); S.mark = p.multiplyScalar(R + T.height(p.x, p.y, p.z)); S.turn.setFromRotationMatrix(m4.makeBasis(a.copy(side[i]!).negate(), dir[i]!, on[i]!)); }
      for (let i = 0; i < dir.length; i += 2) S.plots.push({ pos: V().copy(dir[i]!).multiplyScalar(R + beds[i]!), r: leg.road.half + 2.2 }); self.dirty = true;
    })(), () => this.spot(t, k * LONG + 120, a).distanceTo(this.c.near));
  }
  private build(key: string, list: { home: Home; t: Track; end: 0 | 1 }[]) {
    const { home } = list[0]!, B = this.body, first = list.find((q) => !PACE[q.t.train].air) ?? list[0]!; along(first.t, first.end ? first.t.metres : 0, o); const dir = o.p.clone(), on = o.on.clone().multiplyScalar(first.end ? -1 : 1), h = B.terrain!.height(dir.x, dir.y, dir.z), flat = new Seat(B, dir, h), w = flat.dirLocal(on, V()), seat = new Seat(B, dir, h, Math.atan2(w.x, w.z)), air = list.some((q) => PACE[q.t.train].air), Y: Yard = { key, home, tracks: list.map((q) => q.t), seat, mesh: null, boxes: [], lamps: [], board: V(), mast: null, gone: false }; this.yards.set(key, Y); const self = this;
    this.work.add((function* () {
      const cls = self.T.E.makes(home)[0]?.cls ?? 'food', q = yardKit(hash32(home.seed, 0x7a), self.paint, !!B.def.atmosphere, air, cls); yield; const P = q.k.pos, memo = new Map<number, number>(), g = (x: number, z: number) => { const k = Math.round(x * 2) * 4096 + Math.round(z * 2); let v = memo.get(k); if (v === undefined) memo.set(k, (v = seat.ground(Math.round(x * 2) / 2, Math.round(z * 2) / 2))); return v; }, high = g(13, -3), rise = (x: number, z: number) => (x > 10.2 ? high : g(x, z));
      // Everything stands on the ground there is, and not on the ground there ought to be.
      for (let i = 0; i < q.k.nv; i++) { P[i * 3 + 1]! += rise(P[i * 3]!, P[i * 3 + 2]!); if (i % 500 === 499) yield; } if (Y.gone) return; lampLight(q.k, q.lamps.map(([x, y, z]) => ({ x: x - 0.25, y: y + rise(x, z), z, c: [1, 0.66, 0.34], p: 1.5, r: 8 }) as never), 0.006); yield;
      Y.mesh = new THREE.Mesh(self.whole(q.k), self.iron); Y.mesh.castShadow = Y.mesh.receiveShadow = true; Y.mesh.position.copy(seat.origin); Y.mesh.quaternion.copy(seat.quat); B.group.add(Y.mesh); Y.boxes = q.boxes.map((x) => ({ ...x, h: x.h + rise(x.x, x.z) })); Y.lamps = q.lamps.map(([x, y, z]) => seat.global(x, y + rise(x, z), z, V())); seat.global(q.board[0], q.board[1] + rise(q.board[0], q.board[2]), q.board[2], Y.board); if (air) Y.mast = seat.global(11.2, high + 1.2, -3, V()); self.dirty = true;
    })(), () => 50);
  }
  /** Every lamp out there, for after dark. */
  lit(put: (p: V3) => void) { for (const s of this.on.values()) if (s.mark) put(a.copy(s.mark).setLength(s.mark.length() + MARK_LAMP[this.sort]! + 0.05).addScaledVector(b.set(0, 0, 1).applyQuaternion(s.turn), -0.3)); for (const y of this.yards.values()) for (const l of y.lamps) put(l); }
  collide(p: V3, r: number) {
    for (const s of this.on.values()) if (s.mark && s.mark.distanceToSquared(p) < 4) { const up = b.copy(p).normalize(); a.copy(p).sub(s.mark); const h = a.dot(up); a.addScaledVector(up, -h); const d = a.length(), R = r + 0.5; if (h < 2.2 && d < R && d > 1e-4) p.addScaledVector(a, (R - d) / d); }
    for (const y of this.yards.values()) { if (y.seat.origin.distanceToSquared(p) > 484) continue; y.seat.local(p, a); let hit = false; for (const q of y.boxes) { if (a.y > q.h) continue; const dx = q.hx + r - Math.abs(a.x - q.x), dz = q.hz + r - Math.abs(a.z - q.z); if (dx <= 0 || dz <= 0) continue; hit = true; if (dx < dz) a.x += dx * (a.x < q.x ? -1 : 1); else a.z += dz * (a.z < q.z ? -1 : 1); } if (hit) p.copy(y.seat.global(a.x, a.y, a.z, b)); }
  }
  hide(on: boolean) { this.marks.visible = on; for (const s of this.on.values()) if (s.mesh) s.mesh.visible = on; for (const y of this.yards.values()) if (y.mesh) y.mesh.visible = on; }
  dispose() { this.work.clear(); for (const s of this.on.values()) { s.gone = true; s.mesh?.removeFromParent(); s.mesh?.geometry.dispose(); } for (const y of this.yards.values()) { y.gone = true; y.mesh?.removeFromParent(); y.mesh?.geometry.dispose(); } this.marks.removeFromParent(); this.marks.geometry.dispose(); this.marks.dispose(); this.mat.dispose(); const was = this.plots; this.body.cleared = this.body.cleared.filter((q) => !was.includes(q)); }
}
