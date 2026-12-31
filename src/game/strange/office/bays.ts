import * as THREE from 'three';
import { TAU, damp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { glowMat, type Lamp } from '../../../render/strange/office-kit';
import { PROPS } from '../../../render/strange/office-props';
import { BAY, BAYS, CREAM, DARKWOOD, GOLD, GREEN, WOOD } from './plan';
import { EIGHT, type Away } from './quest';
import type { Office } from './realm';
import { Stage } from './stage';

type P3 = readonly [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), W2 = BAY.w / 2, D = BAY.d, H = BAY.h;
const LIGHT: Record<Away, Rgb> = { kitchen: [30, 20, 9], orchard: [15, 21, 11], animal: [10, 17, 22], house: [20, 14, 24], tuesday: [28, 14, 7], song: [25, 11, 18], sleeper: [10, 13, 26], mirror: [15, 23, 22] };
interface Bay { id: Away; frame: THREE.Group; walls: THREE.Mesh; full: Float32Array; stuff: THREE.Mesh; sheet: THREE.Mesh; lamp: Lamp; k: number; want: number; move: ((t: number, k: number) => void) | null; fx: THREE.Object3D | null; /** What moves. */ more: THREE.Object3D[] }

/** Eight alcoves, one for each. A dust sheet over something that is not there yet; and then what came back, with its own light on. */
export class Bays {
  readonly list: Bay[] = [];
  constructor(private o: Office) {}
  /** From the middle of a bay's floor, looking out of it along +z, to the hall. */
  static frame(id: Away) { const b = BAYS[id]; return { x: b.side * (15 + D / 2), z: b.z, turn: b.side > 0 ? -Math.PI / 2 : Math.PI / 2 }; }
  *build(): Generator<void> {
    for (const id of EIGHT) {
      const F = Bays.frame(id), on = this.o.book.has(`in-${id}`), frame = new THREE.Group(); frame.position.set(F.x, 0, F.z); frame.rotation.y = F.turn; this.o.group.add(frame);
      const s = new Stage(this.o.ground), lamp: Lamp = { x: 0, y: H - 3.4, z: 1.2, r: 17, rgb: LIGHT[id], dark: true }; s.lamps.push(lamp, { x: 0, y: 2.6, z: D / 2 - 1.2, r: 8, rgb: [LIGHT[id][0] * 0.35, LIGHT[id][1] * 0.35, LIGHT[id][2] * 0.35], dark: true });
      s.dye('plaster', [0.13, 0.115, 0.09]).quad([-W2, 0, -D / 2], [W2, 0, -D / 2], [W2, H, -D / 2], [-W2, H, -D / 2], 1.2); s.dye('shelf', CREAM); s.quad([-W2, 0, D / 2], [-W2, 0, -D / 2], [-W2, H, -D / 2], [-W2, H, D / 2], 1.2); s.quad([W2, 0, -D / 2], [W2, 0, D / 2], [W2, H, D / 2], [W2, H, -D / 2], 1.2); s.dye('plaster', [0.13, 0.115, 0.09]); s.quad([-W2, H, -D / 2], [W2, H, -D / 2], [W2, H, D / 2], [-W2, H, D / 2], 1.2);
      s.dye('wood', [0.17, 0.09, 0.045]).quad([-W2, 0.02, D / 2], [W2, 0.02, D / 2], [W2, 0.02, -D / 2], [-W2, 0.02, -D / 2], 1); s.dye('wood', DARKWOOD); s.box(0, 0, -D / 2 + 0.06, W2 * 2, 1.3, 0.12, 1.3); for (const x of [-1, 1]) s.box(x * (W2 - 0.06), 0, 0, 0.12, 1.3, D, 1.3); s.dye('brass', GOLD).box(0, 1.3, -D / 2 + 0.08, W2 * 2, 0.06, 0.16);
      const walls = this.o.mesh(s, { parent: frame, lamps: s.lamps, shade: false }); this.o.lamps.splice(-s.lamps.length); const full = (walls.geometry.attributes.aLm!.array as Float32Array).slice();
      const c = new Stage(this.o.ground); c.lamps.push(...s.lamps); const had = frame.children.length, move = SHOW[id](c, this.o, frame), more = frame.children.slice(had), stuff = this.o.mesh(c, { parent: frame, lamps: c.lamps }); this.o.lamps.splice(-c.lamps.length); stuff.visible = on; for (const q of more) q.visible = on;
      const d = new Stage(this.o.ground), r = new Rng(id.length * 91 + id.charCodeAt(0)); shroud(d, r); const sheet = this.o.mesh(d, { parent: frame, move: true }); sheet.visible = !on;
      // Nobody walks into what is in there, covered or not.
      const g = this.o.ground, at = V(0, 0, -1.4).applyAxisAngle(V(0, 1, 0), F.turn); g.box(F.x + at.x, 0, F.z + at.z, 7.6, 5, 5, F.turn);
      const w = V(lamp.x, lamp.y, lamp.z).applyAxisAngle(V(0, 1, 0), F.turn), real: Lamp = { x: F.x + w.x, y: w.y, z: F.z + w.z, r: 15, rgb: on ? LIGHT[id] : [0, 0, 0], dark: true }; this.o.lamps.push(real);
      const fx = GLOW[id]?.(this.o) ?? null; if (fx) { const hold = new THREE.Group(); hold.position.copy(frame.position); hold.rotation.copy(frame.rotation); hold.add(fx); this.o.fx.add(hold); fx.visible = on; }
      const bay: Bay = { id, frame, walls, full, stuff, sheet, lamp: real, k: on ? 1 : 0, want: on ? 1 : 0, move, fx, more }; this.list.push(bay); this.dim(bay); yield;
    }
  }
  private dim(b: Bay) { const a = b.walls.geometry.attributes.aLm as THREE.BufferAttribute, q = a.array as Float32Array, k = 0.035 + 0.965 * b.k; for (let i = 0; i < q.length; i++) q[i] = b.full[i]! * k; a.needsUpdate = true; const c = LIGHT[b.id]; b.lamp.rgb = [c[0] * b.k, c[1] * b.k, c[2] * b.k]; }
  /** On comes the light. */
  light(id: Away) { const b = this.list.find((q) => q.id === id); if (b) b.want = 1; }
  update(dt: number, t: number) {
    for (const b of this.list) {
      if (b.k < b.want) { b.k = Math.min(1, b.k + dt * 0.4); this.dim(b); const u = b.k; b.stuff.visible = u > 0.12; for (const q of b.more) q.visible = b.stuff.visible; if (b.fx) b.fx.visible = u > 0.5; b.stuff.scale.setScalar(0.86 + 0.14 * smoothstep(0.1, 0.9, u)); b.sheet.position.y = 14 * smoothstep(0, 0.7, u) ** 2; b.sheet.scale.set(1 - 0.5 * u, 1 + u * 0.5, 1 - 0.5 * u); b.sheet.rotation.y = u * 1.5; b.sheet.visible = u < 0.7; }
      if (b.k > 0) b.move?.(t, b.k);
    }
  }
  /** Gone to be something smaller. */
  empty(b: Bay) { if (!b.stuff.visible && !b.move) return; b.stuff.visible = false; b.move = null; if (b.fx) b.fx.visible = false; for (const q of b.more) q.visible = false; }
  /** How strongly they are lit, for when it all goes somewhere else. */
  all(k: number, dt: number) { for (const b of this.list) if (b.want && Math.abs(b.k - k) > 0.002) { b.k += (k - b.k) * damp(2, dt); this.dim(b); } }
}

/** A dust sheet, over a shape that somebody left room for. */
function shroud(s: Stage, r: Rng) {
  const bumps = Array.from({ length: 5 }, () => ({ x: r.range(-2.2, 2.2), z: r.range(-2.4, 0.2), h: r.range(1.4, 5.2), w: r.range(0.9, 1.9) })), N = 34, M = 24; s.dye('cloth', [0.36, 0.34, 0.3]);
  s.sheet(N, M, (i, j) => { const x = (i / N - 0.5) * 8.4, z = (j / M - 0.5) * 6 - 1.2; let h = 0.05; for (const b of bumps) h = Math.max(h, b.h * smoothstep(b.w * 1.7, b.w * 0.35, Math.hypot(x - b.x, (z - b.z) * 1.1))); const e = Math.max(Math.abs(x) / 4.2, Math.abs(z + 1.2) / 3); return [x * (1 - 0.04 * h), h * smoothstep(1, 0.72, e) + 0.05 + 0.05 * Math.sin(x * 4.1) * Math.sin(z * 3.3) + 0.09 * smoothstep(0.75, 1, e) * Math.sin((x + z) * 6), z * (1 - 0.04 * h)]; }, () => false, true);
}
const leg = (s: Stage, x: number, z: number, h: number, r: number) => s.at(x, 0, z, () => s.lathe([[r * 0.6, 0], [r * 0.85, h * 0.05], [r * 0.55, h * 0.1], [r * 0.7, h * 0.5], [r, h * 0.82], [r * 0.7, h * 0.86], [r * 1.05, h * 0.9], [r * 1.05, h]], 18));

type Move = ((t: number, k: number) => void) | null;
const SHOW: Record<Away, (s: Stage, o: Office, g: THREE.Group) => Move> = {
  kitchen(s) {
    // A table, from underneath.
    s.dye('wood', [0.34, 0.17, 0.07]); for (const [x, z] of [[-3.6, 1.4], [3.6, 1.4], [-3.6, -3.2], [3.6, -3.2]] as const) leg(s, x, z, 7, 0.42); s.box(0, 6.5, -0.9, 8, 0.7, 5.2); s.box(0, 7.2, -0.9, 9, 0.3, 6.2);
    for (let i = 0; i < 18; i++) for (let j = 0; j < 4; j++) { s.dye('cloth', (i + j) % 2 ? [0.62, 0.55, 0.42] : [0.46, 0.05, 0.04]).box(-4.33 + i * 0.51, 7.42 - (j + 1) * 0.5, 2.28 + 0.06 * Math.sin(i * 1.3), 0.51, 0.5, 0.05, 2); }
    s.dye('wood', [0.42, 0.24, 0.1]); s.at(-0.8, 0, 1.4, () => { for (const [x, z] of [[-1.1, 0], [1.1, 0], [-1.1, -2.2], [1.1, -2.2]] as const) s.rod([x, 0, z], [x * 0.9, 4.2, z * 0.95], 0.15, 0.2, 10); s.box(0, 4.2, -1.1, 2.7, 0.3, 2.7); s.rod([-1.1, 1.6, 0], [1.1, 1.6, 0], 0.1, 0.1, 8); }, 0.3);
    s.at(2.6, 7.5, 0.6, () => PROPS.teapot(s, [0.1, 0.2, 0.3]), 0.6, 0, 0, 7); s.at(-2.2, 7.5, 0.9, () => { s.dye('paper', CREAM).lathe([[0.3, 0], [0.62, 0.5], [0.7, 1], [0.66, 1], [0.5, 0.4], [0.001, 0.2]], 22); }); s.at(1.4, 0, 1.6, () => s.dye('cloth', [0.5, 0.34, 0.1]).ball(0, 0.35, 0, 0.35, 14)); return null;
  },
  orchard(s, o, g) {
    const r = new Rng(12), tips: P3[] = [], grow = (a: P3, d: THREE.Vector3, l: number, w: number, n: number) => { const b = V(...a).addScaledVector(d, l), e: P3 = [b.x, b.y, b.z]; s.dye('wood', [0.2, 0.12, 0.06]).rod(a, e, w, w * 0.66, 8); s.ball(...e, w * 0.66, 6); if (!n) { tips.push(e); return; } for (let i = 0; i < (n > 2 ? 3 : 2); i++) { const q = d.clone().applyAxisAngle(V(r.range(-1, 1), 0.2, r.range(-1, 1)).normalize(), r.range(0.45, 0.85)); q.y = Math.max(q.y, 0.1); q.z = q.z * 0.8; grow(e, q.normalize(), l * r.range(0.62, 0.8), w * 0.62, n - 1); } };
    grow([0, 0, -1.8], V(0.06, 1, 0).normalize(), 2.9, 0.42, 4); s.dye('cloth', [0.1, 0.22, 0.06]); for (const t of tips) for (let i = 0; i < 5; i++) { const q = V(r.range(-1, 1), r.range(-0.6, 1), r.range(-1, 1)).multiplyScalar(0.75); s.at(t[0] + q.x, t[1] + q.y, t[2] + q.z, () => s.sheet(2, 2, (a, b) => [(a - 1) * 0.2 * (b === 1 ? 1 : 0.15), 0.04 * a, (b - 1) * 0.32]), r.range(0, 6), r.range(-0.8, 0.8)); }
    s.dye('wood', [0.4, 0.24, 0.11]); for (const x of [-0.32, 0.32]) s.rod([2.6 + x, 0, 0.6], [1.5 + x * 0.6, 5.2, -1.2], 0.06, 0.05, 6); for (let i = 1; i < 12; i++) { const u = i / 12; s.rod([2.6 - 0.32 - 1.1 * u + 0.13 * u, 5.2 * u, 0.6 - 1.8 * u], [2.6 + 0.32 - 1.1 * u - 0.13 * u, 5.2 * u, 0.6 - 1.8 * u], 0.035, 0.035, 5); } s.dye('cloth', [0.09, 0.13, 0.045]).sheet(16, 12, (i, j) => { const x = (i / 16 - 0.5) * 8.4, z = (j / 12 - 0.5) * 6 - 1.2, d = Math.hypot(x / 4.2, (z + 1.2) / 3); return [x, 0.5 * (1 - Math.min(1, d) ** 2) + 0.03 * Math.sin(x * 5) * Math.sin(z * 6), z]; }, () => false, true);
    const w: THREE.Mesh[] = []; for (let i = 0; i < 9; i++) { const t = tips[(i * 5) % tips.length]!, k = new Stage(o.ground), c: Rgb = ([[0.1, 0.24, 0.42], [0.42, 0.2, 0.08], [0.16, 0.32, 0.12], [0.5, 0.46, 0.4], [0.36, 0.1, 0.2]] as Rgb[])[i % 5]!; k.dye('lamp', c, 0.28).ball(0, 0, 0, 0.3, 16); k.dye('plaster', c, 1.8).ball(0, 0, 0, 0.32, 18); if (i % 3 === 0) k.dye('paper', CREAM).at(0, 0, 0, () => k.lathe([[0.42, 0], [0.62, 0.01], [0.42, 0.012]], 24), 0, 0.4, 0.2); const m = o.mesh(k, { move: true, parent: g }); m.position.set(t[0], t[1] - 0.6, t[2] + 0.25); w.push(m); } return (t, k) => { for (const [i, m] of w.entries()) { m.visible = k > 0.3 + i * 0.05; m.rotation.y = t * (0.3 + i * 0.05); } };
  },
  animal(s, o, g) {
    // In a basket, and too long for it: it goes round twice.
    s.dye('wood', [0.4, 0.25, 0.12]); s.at(0, 0, -1.3, () => { for (let k = 0; k < 7; k++) s.lathe([[3.3 + 0.05 * k, k * 0.17], [3.42 + 0.05 * k, k * 0.17 + 0.085], [3.3 + 0.05 * k, k * 0.17 + 0.17]], 44); }); s.dye('cloth', [0.3, 0.06, 0.06]).at(0, 0.35, -1.3, () => s.ball(0, 0, 0, 3.2, 26, 0.2));
    const b = new Stage(o.ground), N = 90, skin: Rgb = [0.13, 0.26, 0.36], at = (u: number): P3 => { const a = u * TAU * 1.55 + 0.6, r = 2.35 - u * 0.8; return [Math.cos(a) * r, 0.9 + u * 1.25, Math.sin(a) * r * 0.86]; }; b.dye('cloth', skin).sheet(N, 18, (i, j) => { const u = i / N, p = at(u), q = at(Math.min(1, u + 0.01)), f = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), x = V(0, 1, 0).cross(f).normalize(), y = f.clone().cross(x), a = (j / 18) * TAU, w = 0.12 + 0.86 * Math.sin(Math.min(1, u * 1.25) * 1.57) * (1 - 0.35 * smoothstep(0.85, 1, u)), c = Math.cos(a) * w * (1 + 0.04 * Math.sin(u * 90)), h = Math.sin(a) * w; return [p[0] + x.x * c + y.x * h, p[1] + x.y * c + y.y * h, p[2] + x.z * c + y.z * h]; });
    const e = at(1); b.at(e[0] + 0.15, e[1] + 0.05, e[2] + 0.4, () => { b.dye('cloth', skin); b.ball(0, 0, 0, 0.86, 22, 0.8); b.ball(0.1, -0.16, 0.85, 0.52, 18, 0.72); for (const x of [-1, 1]) { b.dye('cloth', [0.08, 0.17, 0.25]); b.at(x * 0.66, 0.35, -0.1, () => b.ball(0, -0.45, 0.05, 0.5, 14, 1.25), 0, 0, x * 0.5); b.dye('paper', [0.01, 0.012, 0.02]); for (let i = 0; i < 7; i++) { const u = i / 7 - 0.5; b.rod([x * 0.42 + u * 0.36, 0.26 - 0.4 * (0.25 - u * u), 0.68], [x * 0.42 + (u + 1 / 7) * 0.36, 0.26 - 0.4 * (0.25 - (u + 1 / 7) ** 2), 0.68], 0.025, 0.025, 5); } } b.ball(0.12, 0.02, 1.35, 0.14, 10); }); const m = o.mesh(b, { move: true, parent: g }); m.position.set(0, 0, -1.3); return (t, k) => { m.visible = k > 0.15; const q = 1 + 0.018 * Math.sin(t * 1.1); m.scale.set(q, 1 + 0.035 * Math.sin(t * 1.1), q); };
  },
  house(s) {
    const steps = (n: number) => { for (let i = 0; i < n; i++) { s.dye('wood', [0.36, 0.2, 0.09]).box(0, i * 0.32, -i * 0.36, 1.7, 0.32, 0.4, 2); s.dye('cloth', [0.36, 0.05, 0.05]).box(0, i * 0.32 + 0.3, -i * 0.36 + 0.02, 0.9, 0.03, 0.4, 2); } s.dye('wood', DARKWOOD); for (const x of [-0.85, 0.85]) { s.rod([x, 1, 0.1], [x, 1 + n * 0.32, -n * 0.36], 0.05, 0.05, 6); for (let i = 0; i < n; i += 2) s.rod([x, i * 0.32, -i * 0.36], [x, i * 0.32 + 1, -i * 0.36], 0.025, 0.025, 5); } };
    const door = () => { s.dye('wood', [0.13, 0.2, 0.3]).box(0, 0, 0, 1.2, 2.3, 0.12); s.dye('brass', GOLD).ball(0.45, 1.1, 0.12, 0.07, 8); s.dye('wood', CREAM, 0.7); s.box(-0.7, 0, 0, 0.16, 2.4, 0.2); s.box(0.7, 0, 0, 0.16, 2.4, 0.2); s.box(0, 2.35, 0, 1.6, 0.16, 0.22); s.dye('lamp', [0.8, 0.55, 0.25]).box(0, 2.6, 0, 1.1, 0.4, 0.06); };
    s.at(-2.4, 0, 1.6, () => steps(12)); s.at(-2.4, 3.9, -3.6, door); s.at(W2 - 0.2, 3, -0.4, () => steps(9), Math.PI / 2, 0, Math.PI / 2); s.at(1.6, H - 0.1, -0.5, () => steps(10), Math.PI, Math.PI); s.at(1.6, H - 0.1, 1.6, door, 0, 0, Math.PI); s.at(W2 - 0.1, 7.4, 1.6, door, -Math.PI / 2, 0, Math.PI / 2); s.at(0.8, 0, -2.6, () => { PROPS.chair(s); PROPS.lamp(s, [0.3, 0.12, 0.34]); }, 0.4, 0, 0, 1.6); s.at(1.2, 6.4, -D / 2 + 0.1, () => { s.dye('wood', DARKWOOD).box(0, 0, 0, 1.5, 0.12, 1); PROPS.teapot(s); }, 0, Math.PI / 2, 0, 1.3); return null;
  },
  tuesday(s, o, g) {
    s.dye('brass', GOLD).at(0, 6.4, -3.9, () => s.lathe([[3.5, -0.2], [3.7, 0.1], [3.4, 0.3], [3.2, 0.3]], 56), 0, Math.PI / 2); s.dye('paper', [0.72, 0.64, 0.48]).at(0, 6.4, -3.8, () => s.lathe([[0.001, 0.1], [3.3, 0.1]], 56), 0, Math.PI / 2); s.dye('paper', [0.03, 0.025, 0.03]); for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, big = i % 5 === 0; s.at(Math.sin(a) * 2.95, 6.4 + Math.cos(a) * 2.95, -3.66, () => s.box(0, -0.2, 0, big ? 0.16 : 0.05, big ? 0.55 : 0.25, 0.03), 0, 0, -a); }
    const r = new Rng(3); for (let i = 0; i < 60; i++) { const k = r.range(0.5, 0.75); s.dye('paper', [k, k * 0.92, k * 0.75]).at(r.range(-3.6, 3.6), 0.03 + (i % 9) * 0.035, r.range(-3.4, 1.2), () => { s.box(0, 0, 0, 0.8, 0.015, 1.05, 2); s.dye('paper', [0.5, 0.06, 0.03]).box(0, 0.016, -0.36, 0.8, 0.004, 0.24, 2); }, r.range(0, 6)); } for (let i = 0; i < 16; i++) s.dye('paper', [0.6, 0.54, 0.42]).at(2.9 - (i % 2) * 0.05, 0.3 + i * 0.12, -2.6, () => s.box(0, 0, 0, 1.1, 0.11, 1.3, 2), i * 0.13);
    const hand = (l: number, w: number, z: number) => { const k = new Stage(o.ground); k.dye('paper', [0.03, 0.025, 0.03]).box(0, -0.4, 0, w, l + 0.4, 0.03, 2); k.ball(0, 0, 0.02, w, 10); const m = o.mesh(k, { move: true, parent: g }); m.position.set(0, 6.4, z); return m; }, a = hand(1.9, 0.2, -3.6), b = hand(2.7, 0.13, -3.55), c = hand(2.9, 0.04, -3.5); return (t, k) => { for (const m of [a, b, c]) m.visible = k > 0.15; const q = Math.floor(t), e = q + smoothstep(0, 0.18, t - q); c.rotation.z = (-e / 60) * TAU; b.rotation.z = (-(t + 1000) / 3600) * TAU; a.rotation.z = (-(t + 30000) / 43200) * TAU; };
  },
  song(s) {
    s.dye('wood', WOOD).box(0, 0, -2.6, 6.6, 1.3, 2.6); s.dye('paper', CREAM).box(0, 1.3, -1.6, 4.8, 0.1, 0.55); s.dye('paper', [0.03, 0.025, 0.03]); for (let i = 0; i < 30; i++) if (i % 7 !== 2 && i % 7 !== 6) s.box(-2.32 + i * 0.16, 1.4, -1.72, 0.09, 0.06, 0.32, 2);
    for (let i = 0; i < 17; i++) { const u = Math.abs(i - 8) / 8, h = 8.6 - 4.6 * u + (i % 2) * 0.5; s.dye('brass', GOLD).at(-3 + i * 0.375, 1.4, -3.1 + (i % 2) * 0.24, () => s.lathe([[0.05, 0], [0.16, 0.5], [0.165, h], [0.15, h], [0.15, h - 0.2]], 14)); s.dye('paper', [0.02, 0.02, 0.02]).box(-3 + i * 0.375, 2.0, -2.95 + (i % 2) * 0.24, 0.14, 0.14, 0.02, 2); } s.at(2.9, 0, 0.4, () => PROPS.horn(s), -0.4, 0, 0, 3.2); return null;
  },
  sleeper(s, o, g) {
    // A bed, and in it a range of hills.
    s.dye('wood', DARKWOOD); s.box(0, 0.5, -0.9, 7.4, 0.5, 5.8); s.box(-3.8, 0, -0.9, 0.35, 4.6, 6); s.box(3.8, 0, -0.9, 0.35, 2.6, 6); for (const x of [-3.8, 3.8]) for (const z of [-3.8, 2]) s.at(x, x < 0 ? 4.6 : 2.6, z, () => s.ball(0, 0.15, 0, 0.3, 12)); s.dye('cloth', [0.62, 0.6, 0.56]); s.at(-2.6, 1.6, -0.9, () => s.ball(0, 0, 0, 1.3, 20, 0.42), 0, 0, 0.12); s.at(-2.5, 1.5, 0.7, () => s.ball(0, 0, 0, 1.1, 20, 0.42)); s.dye('cloth', [0.12, 0.07, 0.04]).at(-2.4, 2.1, -0.8, () => s.ball(0, 0, 0, 0.75, 18, 0.8));
    const b = new Stage(o.ground), N = 46, M = 30; for (let q = 0; q < 1; q++) b.dye('cloth', [0.13, 0.17, 0.36]).sheet(N, M, (i, j) => { const u = i / N, v = j / M, x = -1.9 + u * 5.6, z = (v - 0.5) * 6.2 - 0.9, d = (v - 0.5 - 0.06 * Math.sin(u * 7)) * 6.2, h = 1.7 * Math.exp(-d * d * 0.55) * (0.75 + 0.35 * Math.sin(u * 5.4 + 0.6)) * smoothstep(1.05, 0.8, u), edge = smoothstep(0.42, 0.5, Math.abs(v - 0.5)); return [x, 1.25 + h + 0.05 * Math.sin(x * 5 + z * 2) * Math.sin(z * 4) - edge * 1.1, z]; }, () => false, true); for (let i = 0; i < 20; i++) b.dye('cloth', [0.36, 0.33, 0.24]).at(-1.7 + (i % 5) * 1.15, 0, 0, () => {}); const m = o.mesh(b, { move: true, parent: g });
    s.at(3, 7.6, -3.4, () => { s.dye('lamp', [0.6, 0.62, 0.8]).sheet(18, 8, (i, j) => { const a = -1.9 + (i / 18) * 3.8, w = Math.sin((i / 18) * Math.PI) * 0.55, u = j / 8 - 0.5; return [Math.cos(a) * (1.1 - w * (u + 0.5)), Math.sin(a) * 1.1, u * u * -0.2]; }); }); return (t, k) => { m.visible = k > 0.15; m.scale.y = 1 + 0.03 * Math.sin(t * 0.8); };
  },
  mirror(s) { s.dye('wood', DARKWOOD).box(0, 0, -2, 5.4, 0.35, 1.2); s.at(3.1, 0, 0.2, () => { s.dye('wood', WOOD).lathe([[0.45, 0], [0.4, 0.1], [0.06, 0.2], [0.05, 3.1], [0.09, 3.2]], 14); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; s.rod([0, 2.7, 0], [Math.cos(a) * 0.4, 3, Math.sin(a) * 0.4], 0.035, 0.03, 6); } s.at(0.05, 3.16, 0, () => PROPS.hat(s), 0, 0, 0.16, 2.2); }); s.at(-3, 0, 0.3, () => PROPS.umbrella(s, [0.05, 0.05, 0.06]), 0, 0, 0, 1.9); return null; },
};
const GLOW: Partial<Record<Away, (o: Office) => THREE.Object3D>> = {
  // A sheet of nothing much, that has somebody else's lamp in it.
  mirror(o) { const g = o.keep(new THREE.PlaneGeometry(4.8, 8, 1, 1)), m = o.keep(glowMat({ uT: o.air.uT, uDet: { value: o.w.tex.detail } }, 'varying vec2 vQ; varying vec3 vE;', 'vQ = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vE = v.xyz; gl_Position = projectionMatrix * v;', 'varying vec2 vQ; varying vec3 vE; uniform float uT; uniform sampler2D uDet;', 'vec3 d = normalize(vE); vec2 q = vQ * vec2(1.2, 2.0) + d.xy * 1.6; float n = texture2D(uDet, q * 0.4 + uT * 0.004).r, sh = smoothstep(0.1, 0.0, abs(fract(q.x * 0.7 - q.y * 0.25) - 0.5) - 0.06), e = min(min(vQ.x, 1.0 - vQ.x) * 4.8, min(vQ.y, 1.0 - vQ.y) * 8.0); vec3 c = mix(vec3(0.05, 0.13, 0.13), vec3(0.34, 0.5, 0.46), n) * 0.5 + sh * vec3(0.2, 0.26, 0.24); c += vec3(1.0, 0.75, 0.42) * smoothstep(0.35, 0.0, length((vQ - vec2(0.5 + d.x * 0.5, 0.66 - d.y * 0.4)) * vec2(1.0, 1.7))) * 0.8; gl_FragColor = vec4(c * smoothstep(0.0, 0.03, e) + vec3(0.5, 0.7, 0.66) * smoothstep(0.06, 0.0, e), 1.0);')); const q = new THREE.Mesh(g, m); q.position.set(0, 4.4, -2); return q; },
  // The tune goes up out of the pipes as motes.
  song(o) { const n = 60, p = Array.from({ length: n * 3 }, (_, i) => Math.abs((Math.sin(i * 91.7) * 4375.5) % 1)), g = o.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = o.keep(glowMat({ uT: o.air.uT }, 'uniform float uT; varying float vF;', 'float f = fract(position.y + uT * (0.03 + 0.05 * position.z)); vec3 q = vec3((position.x - 0.5) * 6.4 + sin(uT * 0.7 + position.z * 20.0) * 0.4, 5.0 + f * 6.6, -2.8 + 2.0 * f + 0.5 * cos(uT * 0.5 + position.x * 20.0)); vec4 v = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(90.0 / max(-v.z, 1.0), 2.0, 16.0); vF = sin(f * 3.14159);', 'varying float vF;', 'float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.45, 0.75) * (1.0 - r) * (1.0 - r) * 3.0 * vF, 1.0);')); const q = new THREE.Points(g, m); q.frustumCulled = false; return q; },
};
void GREEN;
