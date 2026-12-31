import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { bake, type Lamp } from '../../../render/strange/house-bake';
import { houseMat, shine, type Shine } from '../../../render/strange/house-kit';
import { farDoors, linen, passage, shutDoors, turnOfStair } from '../../../render/strange/house-rooms';
import { leaf } from '../../../render/strange/house-things';
import type { Act } from '../../field';
import { bend, carry, floorOf, PASS, tunnel, UP, type Pass } from './ground';
import { DECK, FLOORS, H, out, type Box } from './plan';
import type { House, Space } from './realm';
import { CORNER, DOOR_X, LINEN, linenPlan, SHAFT, stairPlan, TURN_UP, VOID } from './rooms';
import { Solid } from './solid';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v3 = (p: readonly number[]) => V(p[0], p[1], p[2]), t0 = V(), m0 = new THREE.Matrix4();
interface Mouth { space: Space; at: V3; into: V3; up: number; pass: number; side: 0 | 1; frame: THREE.Matrix4; leaves: THREE.Mesh[]; box: Box; loose: Box[]; open: number; heard: boolean }
/** At the end of a floor's bridge. */ const bridge = (k: number) => ({ space: 'hall' as Space, at: v3(out(k, [14.8, DECK - H, H])), into: v3(out(k, [0, 0, 1])), up: k });
const ENDS = [[bridge(0), bridge(3)], [bridge(1), bridge(5)], [bridge(2), { space: 'stair' as Space, at: V(DOOR_X, 0, SHAFT), into: V(0, 0, 1), up: 0 }], [bridge(4), { space: 'linen' as Space, at: V(0, 0, 0), into: V(0, 0, -1), up: 0 }]] as const;
/** Doors that open on to the same few metres from two different places, and the rooms that do not fit in the house. */
export class Doors {
  private passes: Pass[]; private there: THREE.Matrix4[] = []; private mouths: Mouth[] = []; private way!: THREE.Mesh; private far!: THREE.Mesh; built = false; private laps = 0;
  readonly solids: Record<Space, Solid>; readonly groups: Record<Space, THREE.Group>; private bends = [bend(0, 4, V(LINEN.half, 0, LINEN.at)), bend(4, 3, V(LINEN.half, LINEN.high, LINEN.at))]; private shines: Shine[] = [];
  constructor(readonly h: House) {
    this.bends.forEach((b) => (b.open = true)); this.passes = ENDS.map(([a, b], i) => ({ from: a.at, into: a.into, fromUp: a.up, to: b.at, onto: b.into, toUp: b.up, long: PASS.long, open: true, key: `p${i}` })); this.there = this.passes.map(carry);
    const [s, l] = [ENDS[2][1], ENDS[3][1]]; this.solids = { hall: h.solid, stair: new Solid([...stairPlan(), ...tunnel(s.at, s.into, 0)]), linen: new Solid([...linenPlan(), ...tunnel(l.at, l.into, 0)]) };
    this.groups = { hall: h.hall, stair: new THREE.Group(), linen: new THREE.Group() }; for (const k of ['stair', 'linen'] as const) { this.groups[k].visible = false; h.group.add(this.groups[k]); }
  }
  /** Boxes of the passages behind the walls of the hall. */
  static boxes() { return ENDS.flat().filter((e) => e.space === 'hall').flatMap((e) => tunnel(e.at, e.into, e.up)); }
  *make(): Generator<void, void> {
    const h = this.h, warm = shine(), w = h.c.world; warm.uFill.value.setRGB(0.5, 0.36, 0.24); warm.uBaked.value = 0; const M = h.keep(houseMat(w.self, h.tile, warm, false)), half = PASS.wide / 2; this.shines.push(warm);
    this.way = new THREE.Mesh(h.keep(passage(PASS.long, PASS.wide, PASS.tall)), M); this.far = new THREE.Mesh(h.keep(farDoors(PASS.long, PASS.wide, PASS.tall)), M); for (const q of [this.way, this.far]) { q.matrixAutoUpdate = false; q.visible = false; q.frustumCulled = false; h.group.add(q); } yield;
    const L = h.geo((J) => leaf(J, half, PASS.tall)), door = shine(); door.uFill.value.setRGB(0.3, 0.25, 0.2); door.uBaked.value = 0; const D = h.keep(houseMat(w.self, h.tile, door, 'real'));
    ENDS.forEach((pair, i) => pair.forEach((e, side) => {
      const u = UP[e.up]!, frame = new THREE.Matrix4().makeBasis(u.clone().cross(e.into), u.clone(), e.into.clone()).setPosition(e.at), leaves = [0, 1].map(() => { const q = new THREE.Mesh(L, D); q.matrixAutoUpdate = false; q.castShadow = q.receiveShadow = true; this.groups[e.space].add(q); return q; });
      const c = [V(-half, 0, 0.02), V(half, PASS.tall, 0.3)].map((p) => p.applyMatrix4(frame)), box: Box = { a: [Math.min(c[0]!.x, c[1]!.x), Math.min(c[0]!.y, c[1]!.y), Math.min(c[0]!.z, c[1]!.z)], b: [Math.max(c[0]!.x, c[1]!.x), Math.max(c[0]!.y, c[1]!.y), Math.max(c[0]!.z, c[1]!.z)], slight: true }, loose = this.solids[e.space].loose; loose.push(box);
      this.mouths.push({ space: e.space, at: e.at, into: e.into, up: e.up, pass: i, side: side as 0 | 1, frame, leaves, box, loose, open: 0, heard: false });
    })); this.swing(true); yield;
  }
  /** The two rooms. Nobody can be in them for the first few seconds, so they are made while people talk. */
  *rooms(): Generator<void, void> {
    const h = this.h, w = h.c.world;
    { const s = shine(); s.uFill.value.setRGB(0.05, 0.075, 0.085); s.uLamps.value.setRGB(1.3, 0.72, 0.34); s.uFog.value = 34; s.uFogC.value.setRGB(0.004, 0.009, 0.011); this.shines.push(s); const M = h.keep(houseMat(w.self, h.tile, s, false)), g = h.keep(turnOfStair()); yield; const shut = h.keep(shutDoors()), lamps: Lamp[] = []; yield;
      for (let t = -1; t <= 1; t++) CORNER.forEach(([x, z], i) => lamps.push({ p: [x * (SHAFT - 0.5), t * TURN_UP + i * 3 + 2.5, z * (SHAFT - 0.5)], k: 1.5, r: 12 }));
      yield* bake(g, this.solids.stair, [], lamps); yield* bake(shut, this.solids.stair, [], lamps); for (let t = -3; t <= 3; t++) { const q = new THREE.Mesh(g, M); q.position.y = t * TURN_UP; q.frustumCulled = false; this.groups.stair.add(q); if (t) { const d = new THREE.Mesh(shut, M); d.position.y = t * TURN_UP; this.groups.stair.add(d); } } }
    { const s = shine(); s.uFill.value.setRGB(0.24, 0.27, 0.32); s.uLamps.value.setRGB(1.1, 0.75, 0.45); s.uWin.value[0]!.setRGB(1.0, 1.15, 1.25); s.uFog.value = 190; s.uFogC.value.setRGB(0.5, 0.62, 0.72); this.shines.push(s); const g = h.keep(yield* linen()), Y = LINEN.high; yield* bake(g, this.solids.linen, [{ p: [0, 11.5, LINEN.long], n: [0, 0, -1], r: 8.5 }], [...([[-9, 10], [8, 24], [-8, 38], [7, 60]] as const).map(([x, z]): Lamp => ({ p: [x, Y - 3.35, z], k: 1.6, r: 14 })), { p: [LINEN.chest[0] + 2.4, Y - 1.7, LINEN.chest[1]], k: 0.9, r: 7 }], 5.5);
      const q = new THREE.Mesh(g, h.keep(houseMat(w.self, h.tile, s, false))); q.receiveShadow = true; this.groups.linen.add(q); }
    this.built = true;
  }
  /** Why a door will not open, or nothing. */
  private lock(m: Mouth): string | null {
    const has = this.h.c.has; if (m.pass === 0) return has('bolt0') ? null : m.side ? 'bolt' : 'It is bolted on the other side'; if (m.pass === 1) return has('bolt1') ? null : m.side ? 'bolt' : 'It is bolted on the other side';
    if (m.pass === 3 && !has('lkey') && !m.side) return 'It is locked. Hespera on the Yellow floor has the key'; return this.built ? null : 'It is stiff. Give it a moment';
  }
  private depth(m: Mouth, p: V3) { return t0.copy(p).sub(m.at).dot(m.into); }
  private near(m: Mouth, p: V3) { const d = this.depth(m, p); return { d, off: Math.hypot(t0.length() ** 2 - d * d > 0 ? Math.sqrt(t0.length() ** 2 - d * d) : 0) }; }
  update(dt: number): void {
    const h = this.h, w = h.c.walker, G = h.ground; let show: Mouth | null = null;
    if (w && this.mouths.length) {
      for (const m of this.mouths) {
        const { d, off } = this.near(m, w.pos), here = m.space === h.where && m.up === G.down && off < 3.4, want = here && !this.lock(m) && ((d > -2.9 && d <= 0.3) || (d > 0 && d < 3.7 && off < 1.4)); if (want && !m.heard && m.open < 0.1) { h.sound.hit('door'); m.heard = true; } if (!want && m.open === 0) m.heard = false;
        m.open = clamp(m.open + (want ? dt : -dt) * 2.4, 0, 1); if (m.space === h.where && (m.open > 0 || (off < 1.6 && d > 0 && d < 8.4))) show = m;
        // Half way along it stops being here and is there.
        if (here && off < 1.5 && d > PASS.long / 2 && d < PASS.long + 0.5) { this.cross(m); return this.update(0); }
      }
    }
    this.way.visible = this.far.visible = !!show; if (show) for (const q of [this.way, this.far]) { q.matrix.copy(show.frame); q.matrixWorldNeedsUpdate = true; } this.swing();
    if (h.where === 'stair' && w) {
      // The bottom of the stair is the top of it.
      let j = 0; if (w.pos.y >= 6) j = -TURN_UP; else if (w.pos.y < -6) j = TURN_UP; if (j) { w.pos.y += j; this.slip(w).y += j; }
      const v = w.vel.y; if (v < -15) w.vel.y = -15; this.laps = !w.grounded && v < -5 && Math.hypot(w.pos.x, w.pos.z) < VOID + 1 ? this.laps - v * dt : 0; if (this.laps > TURN_UP * 3.6) { this.laps = 0; const c = CORNER[1], m = (VOID + SHAFT) / 2; h.c.put(V(c[0] * m, 3, c[1] * m), V(-c[0], 0, 0), true); h.c.say('Three times round', 'You have passed the same landing three times. The man on it caught your sleeve.'); }
    }
  }
  private slip(w: object) { return (w as { safe: V3 }).safe; }
  private cross(m: Mouth) {
    const h = this.h, w = h.c.walker!, M = m.side ? m0.copy(this.there[m.pass]!).invert() : m0.copy(this.there[m.pass]!), q = new THREE.Quaternion().setFromRotationMatrix(M), to = ENDS[m.pass]![m.side ? 0 : 1]!, u = UP[h.ground.down]!.clone().applyQuaternion(q);
    w.pos.applyMatrix4(M); this.slip(w).applyMatrix4(M); for (const v of [w.vel, w.look, w.facing]) v.applyQuaternion(q); h.go(to.space); h.ground.set(floorOf(u)); m.open = 0; if (to.space === 'stair' && !h.c.has('stairs')) { h.c.done('stairs'); h.c.say('The back stairs', 'They go down, and they do not stop.'); } if (to.space === 'linen' && !h.c.has('cupboard')) { h.c.done('cupboard'); h.c.say('The linen cupboard', 'The chest is a long way in. It is on the ceiling.'); }
  }
  /** What a room needs when somebody comes into it. */
  bendsOf(s: Space) { return s === 'hall' ? null : s === 'linen' ? this.bends : []; }
  private swing(all = false) {
    for (const m of this.mouths) { if (!all && m.space !== this.h.where) continue; const a = smoothstep(0, 1, m.open) * 1.5, half = PASS.wide / 2; m.leaves.forEach((q, i) => { q.matrix.copy(m.frame).multiply(m0.makeRotationY(i ? Math.PI + a : -a).setPosition(i ? half : -half, 0, 0.08)); q.matrixWorldNeedsUpdate = true; }); const at = m.loose.indexOf(m.box); if (m.open > 0.45 && at >= 0) m.loose.splice(at, 1); else if (m.open <= 0.45 && at < 0) m.loose.push(m.box); }
  }
  /** Middle of the way in from a floor's bridge. */
  mouth(k: number) { return this.mouths.find((m) => m.space === 'hall' && m.up === k)?.at ?? V(); }
  /** The way back out of a room. */
  exit(s: Space) { return this.mouths.find((m) => m.space === s)!.at; }
  acts(feet: V3, o: Act[]) {
    const { h } = this; for (const m of this.mouths) { if (m.space !== h.where || m.up !== h.ground.down || m.at.distanceTo(feet) > 4) continue; const l = this.lock(m); if (!l) continue; o.push({ key: `door${m.pass}${m.side}`, pos: m.at.clone().addScaledVector(m.into, -0.4), reach: 2.1, label: l === 'bolt' ? 'Draw the bolt' : 'Open the door', off: l === 'bolt' ? null : l, do: () => { h.c.done(`bolt${m.pass}`); h.sound.hit('chink'); h.c.audio.confirm(); h.c.say('The door is open', `It comes out on the ${FLOORS[ENDS[m.pass]![0].up]!.name}.`); } }); }
    if (h.where === 'linen') { const [x, z] = LINEN.chest; if (!h.c.has('cloth')) o.push({ key: 'chest', pos: V(x, LINEN.high, z), reach: 3, label: 'Open the chest', do: () => { h.c.done('cloth'); h.c.audio.confirm(); h.c.say('The big tablecloth', h.c.has('parcel') ? 'It smells of lavender and has six ends.' : 'It smells of lavender. The table still needs its crank, from the man on the Yellow floor’s stairs.'); } }); }
  }
}
