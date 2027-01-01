import * as THREE from 'three';
import { Kit } from '../../../render/stationkit';
import { clothOf, head, joint, lantern } from '../../../render/capital/folk';
import type { Feast } from '../../../universe/capital/folk/feasts';
import { PEOPLE_IDS, type PeopleId } from '../../../universe/peoples';
import type { Soul } from '../../places/open';
import { POSE } from '../../towns/inside/two-host';

/** A closed walk over the ground: where one is so many metres along it, and which way that goes. */
export class Route {
  readonly at: number[] = [0]; readonly long: number; constructor(readonly pts: readonly (readonly [number, number])[]) { for (let i = 0; i < pts.length; i++) { const a = pts[i]!, b = pts[(i + 1) % pts.length]!; this.at.push(this.at[i]! + Math.hypot(b[0] - a[0], b[1] - a[1])); } this.long = this.at[pts.length]!; }
  put(s: number, out: { x: number; z: number; dx: number; dz: number }) { s = ((s % this.long) + this.long) % this.long; let i = 0; while (i < this.pts.length - 1 && this.at[i + 1]! < s) i++; const a = this.pts[i]!, b = this.pts[(i + 1) % this.pts.length]!, l = this.at[i + 1]! - this.at[i]! || 1, t = (s - this.at[i]!) / l; out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.dx = (b[0] - a[0]) / l; out.dz = (b[1] - a[1]) / l; return out; }
  /** How far along is nearest to a spot. */
  nearest(x: number, z: number) { let best = 0, d = 1e9; const o = { x: 0, z: 0, dx: 0, dz: 0 }; for (let s = 0; s < this.long; s += 3) { this.put(s, o); const q = Math.hypot(o.x - x, o.z - z); if (q < d) { d = q; best = s; } } return { s: best, d }; }
}
/** Corners taken as people take them, and not as a compass does. */
export const rounded = (pts: readonly (readonly [number, number])[], r = 5): [number, number][] => pts.flatMap((p, i) => { const a = pts[(i + pts.length - 1) % pts.length]!, b = pts[(i + 1) % pts.length]!, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, la / 2.1), rb = Math.min(r, lb / 2.1), A = [p[0] + ((a[0] - p[0]) / la) * ra, p[1] + ((a[1] - p[1]) / la) * ra] as const, B = [p[0] + ((b[0] - p[0]) / lb) * rb, p[1] + ((b[1] - p[1]) / lb) * rb] as const; return [0, 0.25, 0.5, 0.75, 1].map((t): [number, number] => [A[0] * (1 - t) ** 2 + 2 * p[0] * t * (1 - t) + B[0] * t * t, A[1] * (1 - t) ** 2 + 2 * p[1] * t * (1 - t) + B[1] * t * t]); });

const JOINTS = 8, GAP = 1.42, HEAD = 15; /** Which joint has nobody under it. */ export const EMPTY = 3;
interface March { s: Soul; back: number; side: number; kind: 'lamp' | 'drum' | 'dance' | 'legs' | 'child' }
/**
 * A procession: lamps, drums, dancers, and a beast made of cloth with people inside it. It goes round its route for as long as it is lit,
 * slows for corners, and has room in it for one more.
 */
export class Parade {
  s = 0; readonly folk: March[] = []; private parts: THREE.Mesh[] = []; private jaw!: THREE.Mesh; private at = { x: 0, z: 0, dx: 0, dz: 1 }; leap = 0; private bob = 0; on = true; readonly group = new THREE.Group(); private lamps!: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private v = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1); pace = 1.15;
  constructor(readonly route: Route, readonly feast: Feast, add: (o: { who: PeopleId; child?: boolean; i: number }) => Soul, mesh: (k: Kit, at?: THREE.Object3D) => THREE.Mesh, lean: boolean, own: { dispose(): void }[]) {
    const w = feast.who, every = feast.id === 'longtable', who = (i: number) => (every || i % 4 === 3 ? PEOPLE_IDS[(i * 3) % 8]! : w); let n = 0; const join = (kind: March['kind'], back: number, side: number) => { const s = add({ who: who(n), child: kind === 'child', i: n++ }); this.folk.push({ s, back, side, kind }); };
    for (let i = 0; i < (lean ? 2 : 4); i++) join('lamp', i * 2.4, i % 2 ? 1.3 : -1.3); for (let i = 0; i < 3; i++) join('drum', 10.4 + (i === 1 ? 0.9 : 0), (i - 1) * 1.25); for (let i = 0; i < JOINTS; i++) if (i !== EMPTY && !(lean && i % 2)) join('legs', HEAD + 0.4 + i * GAP, 0); for (let i = 0; i < (lean ? 2 : 6); i++) join(i % 3 ? 'dance' : 'child', HEAD + JOINTS * GAP + 2 + i * 1.5, (i % 2 ? 1 : -1) * (0.7 + (i % 3) * 0.4));
    for (let i = 0; i < JOINTS; i++) { const k = new Kit(); joint(k, every ? PEOPLE_IDS[i]! : w, i); this.parts.push(mesh(k, this.group)); } const [h, j] = head(w); this.parts.push(mesh(h, this.group)); this.jaw = mesh(j, this.parts[JOINTS]); this.jaw.position.set(0, 1.55, 0.4);
    const k = new Kit(); k.mat([0.2, 0.12, 0.06]).rod([0, -0.9, 0], [0, 1.15, 0], 0.025, 4); k.rod([0, 1.1, 0], [0, 1.1, 0.5], 0.02, 4); lantern(k, w, 0, 1.1, 0.48, 0.3, 0, 4); const one = mesh(k), L = this.folk.filter((f) => f.kind === 'lamp' || f.kind === 'child').length; this.lamps = new THREE.InstancedMesh(one.geometry, one.material, L + 1); this.lamps.frustumCulled = false; one.removeFromParent(); this.group.add(this.lamps); own.push(this.lamps); void clothOf;
  }
  /** Where the empty place under the beast is. */ slot(out = this.at) { return this.route.put(this.s - HEAD - 0.4 - EMPTY * GAP, out); }
  headAt(out = this.at) { return this.route.put(this.s - HEAD, out); }
  /** Poses, by what one is there for. */
  act(f: March): Soul['act'] { const seed = f.s.seed % 1000; if (f.kind === 'lamp' || f.kind === 'child') return (A, o) => { A.set([0.24, 1.3, -0.36, 1, 0.1, 1.05, -0.3, 1, 0, 0, 0, 0], o); }; if (f.kind === 'drum') return (A, o, t) => { const h = (n: number) => 0.95 + 0.16 * Math.max(0, Math.sin(this.bob * Math.PI * 2 + n)); void t; A.set([0.2, h(0), -0.42, 1, -0.2, h(Math.PI), -0.42, 1, 0, 0.04, 0, 0], o); }; if (f.kind === 'legs') return (A, o, t) => { A.set([0.5, 1.72, -0.1, 1, -0.5, 1.72, -0.1, 1, 0.12 + 0.1 * Math.sin(t * 5), 0.1, 0, 0], o); }; return (A, o, t) => POSE.dance(t, A, o, seed); }
  ready() { for (const f of this.folk) f.s.act = this.act(f); }
  show(v: boolean) { this.on = v; this.group.visible = v; for (const f of this.folk) { f.s.gone = !v; if (!v) f.s.march = 0; } }
  /** `beat`: which of sixteen has just gone, or -1. `carry`: where the player's own lantern is, or null. */
  update(dt: number, t: number, ground: (x: number, z: number) => number, moving: boolean, carry: { x: number; y: number; z: number; a: number } | null) {
    if (!this.on) { let n = 0; if (carry) { this.group.visible = true; for (const p of this.parts) p.visible = false; this.put(n++, carry.x, carry.y, carry.z, carry.a); } this.lamps.count = n; this.lamps.instanceMatrix.needsUpdate = true; return; } for (const p of this.parts) p.visible = true; this.group.visible = true;
    const v = moving ? this.pace : 0; this.s += v * dt; this.bob = (t * this.feast.bpm) / 60; this.leap = Math.max(0, this.leap - dt * 1.3); let n = 0; const a = this.at;
    for (const f of this.folk) { if (f.s.goal || f.s.hp <= 0) { f.s.march = 0; continue; } this.route.put(this.s - f.back, a); const sway = f.kind === 'dance' ? Math.sin(t * 1.3 + f.back) * 0.7 : 0, x = a.x - a.dz * (f.side + sway), z = a.z + a.dx * (f.side + sway); f.s.pos.set(x, ground(x, z), z); f.s.face.set(a.dx, 0, a.dz); f.s.march = v; if ((f.kind === 'lamp' || f.kind === 'child') && n < this.lamps.instanceMatrix.count) this.put(n++, x + a.dx * 0.3 - a.dz * 0.2, f.s.pos.y + (f.kind === 'child' ? 0.85 : 1.25), z + a.dz * 0.3 + a.dx * 0.2, Math.atan2(a.dx, a.dz)); }
    if (carry) this.put(n++, carry.x, carry.y, carry.z, carry.a); this.lamps.count = n; this.lamps.instanceMatrix.needsUpdate = true;
    for (let i = 0; i <= JOINTS; i++) { const h = i === JOINTS, back = h ? HEAD - 1.1 : HEAD + 0.4 + i * GAP; this.route.put(this.s - back, a); const k = h ? -1 : i, wave = Math.sin(t * 2.4 - k * 0.75), x = a.x - a.dz * wave * 0.28, z = a.z + a.dx * wave * 0.28, p = this.parts[i]!; p.position.set(x, ground(x, z) + 0.1 * Math.abs(Math.sin(this.bob * Math.PI - k * 0.35)) + this.leap * (0.55 + 0.3 * Math.sin(k * 0.9 + t * 6)), z); p.rotation.set(0, Math.atan2(a.dx, a.dz) + wave * 0.16, Math.sin(t * 2.4 - k * 0.75 + 1) * 0.1); if (h) { p.rotation.x = -0.25 * this.leap + 0.06 * Math.sin(t * 1.7); p.rotation.y += 0.28 * Math.sin(t * 0.9); this.jaw.rotation.x = 0.12 + 0.3 * Math.max(0, Math.sin(this.bob * Math.PI * 2)) + this.leap * 0.4; } }
  }
  private put(i: number, x: number, y: number, z: number, a: number) { this.lamps.setMatrixAt(i, this.m.compose(this.v.set(x, y, z), this.q.setFromAxisAngle(this.up, a), this.one)); }
}
