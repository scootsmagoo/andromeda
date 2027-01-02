import * as THREE from 'three';
import { K } from '../stationkit';
import { thingGeo, thingMat } from '../things';
import { GOOD, PATTERN, type Good } from '../../universe/goods';
import type { World } from '../world';
import { drawings, whenDrawn } from './goods-late';
import type { Rgb } from '../../core/math';

/** Bones by number, as in android.ts `B`, and how high each rests. The android faces -z; goods are drawn facing +z. */
const HEAD = 4, CHEST = 2, HAND = 12;
/** What is worn that has a shape of its own: hats, glasses, wings, whatever is in the left hand. Coats, scarves and paint are the skin's business (`figured`). */
interface Hang { bone: number; at: readonly [number, number, number]; ry?: number; rx?: number; s?: number | readonly [number, number, number]; /** Stays upright whatever the arm does. */ up?: true; /** Turns as they go. */ spin?: 'y' | 'z' }
const HAT: Hang = { bone: HEAD, at: [0, 0.128, 0.012], ry: Math.PI, rx: 0.1, s: [0.97, 1, 1.1] };
const BY: Record<string, Hang> = {
  bobble: { ...HAT, at: [0, 0.108, 0.014] }, widehat: { ...HAT, at: [0, 0.122, 0.014] }, flowerhat: { ...HAT, at: [0, 0.126, 0.014] }, fez: { ...HAT, at: [0, 0.15, 0.03], rx: 0.2, s: 0.88 }, crown: { ...HAT, at: [0, 0.135, 0.012] },
  monocle: { bone: HEAD, at: [0.034, 0.045, -0.104], ry: Math.PI, s: 0.88 }, specs: { bone: HEAD, at: [0, 0.046, -0.112], ry: Math.PI, s: [1.02, 1.05, 1] }, shades: { bone: HEAD, at: [0, 0.045, -0.112], ry: Math.PI, s: [1, 1.1, 1] },
  moustache: { bone: HEAD, at: [0, -0.022, -0.11], ry: Math.PI, s: 1.05 }, halfmask: { bone: HEAD, at: [0, 0.046, -0.07], ry: Math.PI, s: [1.06, 1, 1.05] },
  cape: { bone: CHEST, at: [0, -0.41, 0.07], ry: Math.PI, s: [1.0, 1.1, 1.45] }, wings: { bone: CHEST, at: [0, -0.06, 0.15], ry: Math.PI }, rucksack: { bone: CHEST, at: [0, -0.2, 0.32], s: 0.92 }, bigkey: { bone: CHEST, at: [0, -0.03, 0.42], spin: 'z' },
  parrot: { bone: CHEST, at: [0.155, 0.262, 0.01], ry: Math.PI - 0.25, s: 1.05 }, epaulette: { bone: CHEST, at: [0.13, 0.255, 0.012], ry: 0, s: 0.95 },
  umbrella: { bone: HAND, at: [0, -0.07, -0.01], up: true, s: [1.05, 1.5, 1.05] }, balloon: { bone: HAND, at: [0, -0.07, 0], up: true }, cane: { bone: HAND, at: [0, -0.07, 0], up: true }, lantern: { bone: HAND, at: [0, -0.27, 0], up: true },
};
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
/** In the hand some things are larger than on the shelf, or open. */
function held(g: Good, { drawGood, umbrella }: NonNullable<ReturnType<typeof drawings>>) {
  return thingGeo(`worn:${g.id}`, (k) => { const t: Rgb = [...g.tint], u: Rgb = [...g.two];
    if (g.shape === 'umbrella') k.at(0, -0.1, 0, () => { umbrella(k, t, u, true, g.glow); });
    else if (g.shape === 'balloon') { k.mat([0.6, 0.56, 0.48], K.leaf).rod([0, 0, 0], [0.01, 0.75, 0.01], 0.0022, 3); k.at(0.01, 0.72, 0.01, () => drawGood(k, g)); }
    else if (g.shape === 'cane') k.at(0, -0.72, 0, () => drawGood(k, g), 0, 0, 0, 0.86);
    else drawGood(k, g); });
}
interface Piece { m: THREE.Mesh; h: Hang; bone: THREE.Bone; was: number }
export class Attire {
  private list: Piece[] = []; private ids = ''; private blade: Piece | null = null;
  constructor(private world: World, private bones: readonly THREE.Bone[], private root: THREE.Object3D) {}
  /** Which goods, by id. Whatever has no shape of its own is left to the skin. */
  set(ids: readonly string[]) {
    const key = ids.join(); if (key === this.ids) return; this.ids = key; this.clear(); const D = drawings(); if (!D) { if (ids.length) whenDrawn(() => { if (this.ids === key) { this.ids = ''; this.set(ids); } }); return; } const { SHAPE, drawGood } = D, mat = thingMat(this.world, this.world.self).mat;
    for (const id of ids) {
      const g = GOOD[id]; if (!g || !('wear' in g.does) || !SHAPE[g.shape]) continue; const w = g.does.wear; if (w === 'coat' || w === 'neck' || w === 'paint') continue; const h = BY[g.shape] ?? (w === 'hat' ? HAT : null); if (!h) continue; const bone = this.bones[h.bone]!;
      const m = new THREE.Mesh(w === 'hand' ? held(g, D) : thingGeo(`item:${id}`, (k) => drawGood(k, g)), mat); m.castShadow = m.receiveShadow = true; m.position.set(...h.at); m.rotation.set(h.rx ?? 0, h.ry ?? 0, 0, 'YXZ'); if (h.s) { if (typeof h.s === 'number') m.scale.setScalar(h.s); else m.scale.set(...h.s); }
      if (g.shape === 'propeller') this.turning(bone, mat); bone.add(m); this.list.push({ m, h, bone, was: 0 });
    }
  }
  /** A propeller of its own, over the one that is drawn standing still. */
  private turning(bone: THREE.Bone, mat: THREE.Material) { const m = new THREE.Mesh(thingGeo('worn:blade', (k) => { k.mat([0.75, 0.6, 0.05], K.metal); for (const s of [-1, 1]) k.at(0, 0, 0, () => k.box(s * 0.06, 0, 0, 0.11, 0.004, 0.026, 0.001), 0.4, s * 0.25); }), mat); m.position.set(0, 0.31, 0.03); bone.add(m); this.blade = { m, h: HAT, bone, was: 0 }; }
  /** After the bones have been put where they go. `speed` over the ground. */
  update(dt: number, t: number, speed: number) {
    if (this.blade) this.blade.m.rotation.y += dt * (1.2 + speed * 7);
    for (const p of this.list) { const h = p.h;
      if (h.spin === 'z') p.m.rotation.z = Math.floor(t * 2.5) * 0.35 + Math.min(1, (t * 2.5 % 1) * 4) * 0.35;
      // Whatever hangs from a hand, or stands up in it, goes by the ground and not by the wrist.
      if (h.up) { p.bone.updateWorldMatrix(true, false); p.bone.getWorldQuaternion(q).invert(); this.root.getWorldQuaternion(q2); p.m.quaternion.copy(q).multiply(q2).multiply(q.setFromAxisAngle(Y, Math.PI)); p.m.rotateZ(Math.sin(t * 1.7) * 0.03); p.m.rotateX(-0.05 - Math.min(0.16, speed * 0.02)); }
    }
  }
  private clear() { for (const p of this.list) p.m.removeFromParent(); this.blade?.m.removeFromParent(); this.blade = null; this.list.length = 0; }
  dispose() { this.clear(); this.ids = ''; }
}

/** What the skin is told about cloth and paint: for hull, coat and scarf a second colour and how it is figured; for the hull its own colour, how metallic and how polished. */
export const figures = () => ({ uHull: { value: new THREE.Vector4() }, uHullB: { value: new THREE.Vector4() }, uHullK: { value: new THREE.Vector2() }, uCoatB: { value: new THREE.Vector4() }, uScarfB: { value: new THREE.Vector4() } });
export function figured(u: ReturnType<typeof figures>, ids: readonly string[]) {
  for (const v of [u.uHull, u.uHullB, u.uCoatB, u.uScarfB]) v.value.set(0, 0, 0, 0);
  for (const id of ids) { const g = GOOD[id], d = g?.does; if (!g || !d || !('wear' in d)) continue; const n = PATTERN[d.pattern ?? 'plain'], b = g.two;
    if (d.wear === 'coat') u.uCoatB.value.set(b[0], b[1], b[2], n); else if (d.wear === 'neck') u.uScarfB.value.set(b[0], b[1], b[2], n);
    else if (d.wear === 'paint' && (d.metal ?? 0) >= 0) { u.uHull.value.set(g.tint[0], g.tint[1], g.tint[2], 1); u.uHullB.value.set(b[0], b[1], b[2], n); u.uHullK.value.set((d.metal ?? 0) * 0.6, d.gloss ?? 0.5); } }
}
export const FIGURE_PARS = /* glsl */ `
  uniform vec4 uHull, uHullB, uCoatB, uScarfB; uniform vec2 uHullK;
  // How much of the second colour there is at a place on the body, metres: 1 stripes, 2 checks, 3 stars, 4 waves, 5 flames. Fades out before it can shimmer.
  float figure(vec3 p, float kind, float s, float px) {
    if (kind < 0.5) return 0.0; vec2 q = vec2(atan(p.x, -p.z) * 0.15, p.y) * s; float w = max(px * s * 1.2, 0.02), f;
    if (kind < 1.5) { f = smoothstep(0.10 + w, 0.10, abs(fract(q.x) - 0.5)); return mix(f, 0.2, smoothstep(0.25, 0.8, w)); }
    if (kind < 2.5) { vec2 c = smoothstep(vec2(-w), vec2(w), sin(q * 3.14159)); f = c.x + c.y - 2.0 * c.x * c.y; return mix(f, 0.5, smoothstep(0.4, 1.2, w)); }
    if (kind < 3.5) { vec2 i = floor(q), d = fract(q) - 0.5; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), a = atan(d.y, d.x), r = length(d - vec2(h - 0.5, fract(h * 17.0) - 0.5) * 0.4); return step(0.35, h) * smoothstep(w, 0.0, r - (0.10 + 0.12 * fract(h * 7.0))); }
    if (kind < 4.5) { f = sin(q.y * 6.2832 + 1.6 * sin(q.x * 3.0)); return smoothstep(-w, w, f - 0.35); }
    float t = p.y * 2.0 - 1.1 + 0.25 * sin(q.x * 6.0) + 0.16 * sin(q.x * 15.0 + 1.7); return smoothstep(0.09, -0.09, t - 0.35 * abs(fract(q.x * 1.4) - 0.5));
  }`;
