import * as THREE from 'three';
import { hsl } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { patchLit, type LitUniforms } from './lit';
import type { Soup } from './streetkit';

/**
 * Whatever a world has instead of cats. It sits on walls, steps, boxes and roof edges as if it had bought them, looks at whoever comes near,
 * and is gone over the edge before they can touch it. Every world has its own cut: ears, legs, tail, coat, but one look.
 */
export interface Perch { at: THREE.Vector3; out: THREE.Vector3; up: THREE.Vector3; /** Metres over the paving. */ h: number; id: number }
const MOST = 14, SEES = 7, SHY = 2.7, REACH = 90;

/** Where a tile's soup left room for somebody small. */
export function perches(soup: Soup, anchor: THREE.Vector3, key: number): Perch[] {
  const up = anchor.clone().normalize();
  // A third of them are taken at any time; the rest are only good places.
  return soup.perches.flatMap((p, i) => { const id = hash32(key, i, 0xca7); return id % 3 ? [] : [{ at: new THREE.Vector3(...p.at).add(anchor), out: new THREE.Vector3(...p.out), up, h: p.h, id }]; });
}

/** The beast itself in metres, facing z: body, head, ears, legs, tail. Weights in aLimb: x tail (0 to 1 along it), y head, z legs (sign says which pair). */
export function beast(seed: number): THREE.BufferGeometry {
  const r = new Rng(hash32(seed, 0xbea57)), pos: number[] = [], nor: number[] = [], col: number[] = [], limb: number[] = [], idx: number[] = [];
  const long = r.range(0.85, 1.25), leg = r.range(0.85, 1.35), ear = r.range(0.5, 1.7), legs = r.chance(0.25) ? 3 : 2, tails = r.chance(0.2) ? 2 : 1, h = r.next(), coat = hsl(r.chance(0.7) ? r.range(0.03, 0.12) : h, r.range(0.05, 0.4), r.range(0.05, 0.4)), pale = hsl(0.1, 0.2, 0.6), eye = r.pick([[1, 0.75, 0.15], [0.4, 1, 0.5], [0.5, 0.8, 1]] as const);
  const lump = (x: number, y: number, z: number, a: number, b: number, c: number, C: readonly number[], w: (vx: number, vy: number, vz: number) => [number, number, number], n = 6, m = 4) => { const at = pos.length / 3; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const t = (j / m) * Math.PI, u = (i / n) * 6.2832, X = Math.sin(t) * Math.cos(u), Y = Math.sin(t) * Math.sin(u), Z = Math.cos(t); pos.push(x + X * a, y + Y * b, z + Z * c); nor.push(X / a, Y / b, Z / c); const k = Y < -0.4 ? 1.35 : 1; col.push(C[0]! * k, C[1]! * k, C[2]! * k); limb.push(...w(x + X * a, y + Y * b, z + Z * c)); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = at + j * n + i, q = at + j * n + ((i + 1) % n); idx.push(p, p + n, q, q, p + n, q + n); } };
  const none = (): [number, number, number] => [0, 0, 0], H = 0.2 * leg;
  lump(0, H + 0.03, 0.09 * long, 0.075, 0.085, 0.13, coat, none); lump(0, H + 0.02, -0.09 * long, 0.08, 0.09, 0.13, coat, none);
  lump(0, H + 0.14, 0.25 * long, 0.062, 0.058, 0.068, coat, () => [0, 1, 0]); lump(0, H + 0.12, 0.31 * long, 0.03, 0.026, 0.035, pale, () => [0, 1, 0], 5, 3);
  for (const s of [-1, 1]) { lump(s * 0.038, H + 0.2, 0.235 * long, 0.018, 0.05 * ear + 0.02, 0.012, coat, () => [0, 1, 0], 4, 3); lump(s * 0.027, H + 0.155, 0.305 * long, 0.011, 0.011, 0.008, [eye[0] * 6, eye[1] * 6, eye[2] * 6], () => [0, 1, 0], 4, 2); }
  for (let k = 0; k < legs; k++) for (const s of [-1, 1]) { const z = (k / (legs - 1) - 0.5) * 0.3 * long; lump(s * 0.045, H * 0.48, z, 0.019, H * 0.52, 0.022, k ? coat : pale, (_x, y) => [0, 0, Math.max(0, 1 - y / H) * s * (k % 2 ? 1 : -1)], 4, 3); }
  for (let q = 0; q < tails; q++) for (let j = 0; j < 5; j++) { const t = (j + 0.5) / 5; lump((q - (tails - 1) / 2) * 0.05 * t, H + 0.07 + t * 0.03, -0.2 * long - t * 0.3, 0.02 - 0.006 * t, 0.02 - 0.006 * t, 0.045, j === 4 ? pale : coat, (_x, _y, z) => [Math.min(1, Math.max(0, (-0.2 * long - z) / 0.33)), 0, 0], 4, 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aLimb', new THREE.Float32BufferAttribute(limb, 3)); g.setIndex(idx); return g;
}

interface One { perch: Perch; mood: 'sit' | 'spring' | 'run' | 'gone'; t: number; look: number; pos: THREE.Vector3; way: THREE.Vector3; seed: number }
export class Prowlers {
  readonly mesh: THREE.InstancedMesh;
  private readonly pose: THREE.InstancedBufferAttribute;
  private here: One[] = [];
  /** Those that ran, and when they may be back. */
  private away = new Map<number, number>();
  private clock = { value: 0 };
  private M = new THREE.Matrix4(); private X = new THREE.Vector3(); private to = new THREE.Vector3(); private S = new THREE.Vector3();
  constructor(lit: LitUniforms, seed: number, private readonly size = 0.95 + (hash32(seed, 0xca) % 100) / 220) {
    const g = beast(seed); this.pose = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); g.setAttribute('aPose', this.pose);
    // aPose: turn of the head, how far it has sat down, pace of its legs, a number of its own.
    const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9 }), lit, {
      key: 'prowler', uniforms: { uPaw: this.clock }, vertPars: 'uniform float uPaw; attribute vec3 aTint; attribute vec3 aLimb; attribute vec4 aPose; varying vec3 vTint;',
      vertBegin: `vTint = aTint; { float t = uPaw + aPose.w * 40.0, sat = aPose.y;
        // Sitting is the back end going down; the head stays where it was.
        float back = smoothstep(0.12, -0.12, position.z) * (1.0 - aLimb.x); transformed.y -= sat * 0.1 * max(back, aLimb.x) * step(0.0, 1.0 - abs(aLimb.z)); transformed.y = max(transformed.y, 0.012); transformed.z += sat * 0.07 * back;
        transformed.x += aLimb.x * aLimb.x * (0.16 * sin(t * 1.3) + 0.06 * sin(t * 3.1)) ; transformed.y += aLimb.x * aLimb.x * (mix(0.26, 0.05, sat) + 0.04 * sin(t * 0.9));
        transformed.z += aLimb.z * 0.13 * sin(uPaw * 21.0) * aPose.z; transformed.y += aPose.z * 0.025 * sin(uPaw * 42.0) * (1.0 - abs(aLimb.z));
        float a = aPose.x * aLimb.y, c = cos(a), s = sin(a); vec2 h = transformed.xz - vec2(0.0, 0.2); h = mix(h, vec2(h.x * c + h.y * s, h.y * c - h.x * s), aLimb.y); transformed.xz = h + vec2(0.0, 0.2); }`,
      fragPars: 'varying vec3 vTint;', color: 'diffuseColor.rgb = min(vTint, vec3(0.8));', emissive: '{ float n = 1.0 - smoothstep(-0.05, 0.12, dot(normalize(-vViewPosition - uPC), uSunV)); totalEmissiveRadiance += max(vTint - 1.0, 0.0) * (0.03 + 0.2 * n) + min(vTint, vec3(0.8)) * vec3(1.0, 0.66, 0.34) * 0.2 * n; }',
    });
    this.mesh = new THREE.InstancedMesh(g, mat, MOST); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.visible = false;
  }
  get count() { return this.here.length; }
  /** Who is about: the perches nearest `f`, called when the streets round the player have changed. Those already in view stay as they are. */
  settle(all: Iterable<Perch>, f: THREE.Vector3, now: number) {
    const near: { p: Perch; d: number }[] = []; for (const p of all) { const d = p.at.distanceToSquared(f); if (d < REACH * REACH && (this.away.get(p.id) ?? 0) <= now) near.push({ p, d }); }
    near.sort((a, b) => a.d - b.d);
    this.here = this.here.filter((o) => o.mood !== 'gone' && o.pos.distanceToSquared(f) < REACH * REACH * 1.5 && (o.mood !== 'sit' || near.some((q) => q.p.id === o.perch.id)));
    for (const { p, d } of near) { if (this.here.length >= MOST) break; if (this.here.some((o) => o.perch.id === p.id)) continue; if (d < 12 * 12 && this.away.has(p.id)) continue; this.away.delete(p.id); this.here.push({ perch: p, mood: 'sit', t: 0, look: 0, pos: p.at.clone(), way: p.out.clone(), seed: (p.id % 1000) / 1000 }); }
  }
  /** `f` is the player and everything else in the planet's own axes. */
  update(dt: number, now: number, f: THREE.Vector3) {
    this.clock.value = now % 3600; let n = 0; const { X, to, M, S } = this;
    for (const o of this.here) {
      if (o.mood === 'gone') continue;
      const { up } = o.perch; to.copy(f).sub(o.pos); const high = to.dot(up); to.addScaledVector(up, -high); const d = to.length(); let sat = 1, pace = 0, lift = 0;
      if (o.mood === 'sit') {
        X.crossVectors(up, o.way); const want = d < SEES && Math.abs(high) < 6 ? Math.atan2(to.dot(X), to.dot(o.way)) : 0.6 * Math.sin(now * 0.23 + o.seed * 40); o.look += (Math.max(-1.5, Math.min(1.5, want)) - o.look) * Math.min(1, dt * 5);
        if (d < SHY && high < 2.6 && high > -1.6) {
          // Off along the wall, whichever way is not towards them.
          o.mood = 'spring'; o.t = 0; const along = X.dot(to) > 0 ? -1 : 1; o.way.multiplyScalar(0.45).addScaledVector(X, along).normalize(); this.away.set(o.perch.id, now + 90);
        }
      } else {
        o.t += dt; pace = 1; sat = 0; o.look *= Math.max(0, 1 - dt * 6); const fall = Math.sqrt(Math.max(0.05, o.perch.h) / 4.9);
        if (o.mood === 'spring') { lift = 1.4 * o.t - 4.9 * o.t * o.t; o.pos.addScaledVector(o.way, dt * 3.2); if (lift < -o.perch.h || o.t > fall + 0.6) { o.pos.addScaledVector(up, -o.perch.h); o.mood = 'run'; o.t = 0; lift = 0; } }
        else { o.pos.addScaledVector(o.way, dt * 6.5); if (o.t > 3.2) { o.mood = 'gone'; continue; } }
      }
      // It squeezes out of sight at the end of its run.
      const k = this.size * (o.mood === 'run' ? Math.min(1, (3.2 - o.t) * 2.5) : 1); X.crossVectors(up, o.way).normalize(); M.makeBasis(X, up, to.crossVectors(X, up)).scale(S.set(k, k, k)); M.setPosition(S.copy(o.pos).addScaledVector(up, lift)); this.mesh.setMatrixAt(n, M); this.pose.setXYZW(n, o.look, sat, pace, o.seed); n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.pose.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
