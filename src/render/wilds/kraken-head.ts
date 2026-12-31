import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { patchLit, type LitUniforms } from '../lit';
import { BUMP, CUTTLE, belong, type Gloom } from './kraken-skin';

/**
 * The one all the arms belong to, and what it is keeping warm. It looks along +Z, with its beak in the ring its arms grow from and a mantle nearly
 * three kilometres long behind. A smaller one is the same thing with `size` turned down.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where the eyes sit, how big they are, and which way each looks when it looks at nothing. */
export const EYE = { r: 235, at: (s: number) => V(s * 385, 575, 690), out: (s: number) => V(s * 0.3, 0.26, 0.92).normalize() } as const;
export const CROWN = 8, EGG = 300;
/** Where arm `i` grows, and which way it sets off. None of them in front of its eyes. */
export const socket = (i: number, at: V3, dir: V3) => { const a = (0.25 + 0.152 + (0.696 * i) / (CROWN - 1)) * TAU; at.set(Math.cos(a) * 400, Math.sin(a) * 380, 820); return dir.set(Math.cos(a) * 0.75, Math.sin(a) * 0.72, 0.7).normalize(); };

/** Slices from inside the mouth, out over the face and back to the end: where, half width, half height, how far up. */
const CUT: readonly (readonly [z: number, w: number, h: number, y: number])[] = [[620, 60, 60, 0], [760, 170, 165, 0], [930, 265, 255, 0], [1010, 370, 355, 0], [960, 500, 470, 0], [800, 620, 560, 5], [520, 700, 590, 20], [200, 650, 545, 30], [-120, 560, 500, 40], [-380, 600, 545, 60], [-800, 850, 780, 110], [-1350, 985, 905, 165], [-1850, 940, 860, 190], [-2300, 730, 660, 195], [-2650, 430, 380, 185], [-2850, 190, 165, 170], [-2930, 12, 12, 160]];
const cr = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function shape(fine: number): THREE.BufferGeometry {
  const W = 44 * fine | 0, sub = 5 * fine | 0, H = (CUT.length - 1) * sub, P: number[] = [], F: number[] = [], I: number[] = [], slice = (f: number, k: 0 | 1 | 2 | 3) => { const i = Math.min(CUT.length - 2, Math.floor(f)), at = (j: number) => CUT[clamp(j, 0, CUT.length - 1)]![k]; return cr(at(i - 1), at(i), at(i + 1), at(i + 2), f - i); };
  for (let j = 0; j <= H; j++) {
    const f = j / sub, z = slice(f, 0), w = Math.max(4, slice(f, 1)), h = Math.max(4, slice(f, 2)), y = slice(f, 3);
    for (let i = 0; i <= W; i++) {
      const a = (i / W) * TAU, c = Math.cos(a), s = Math.sin(a); let x0 = c * w, y0 = y + s * h * (s < 0 ? 0.86 : 1);
      // Hoods over the eyes, a crease behind them, and folds down the back.
      if (f > 4) for (const e of [-1, 1]) { const d = Math.hypot(x0 - e * 385, y0 - 600, z - 500), k = Math.exp(-((d / 270) ** 2)) * 190; x0 += e * k * 0.35; y0 += k; }
      const fold = f > 9 ? Math.sin(a * 9 + z * 0.0012) * 16 * smoothstep(9, 11, f) * smoothstep(16, 13, f) : 0; P.push(x0 + c * fold, y0 + s * fold, z); F.push(0, smoothstep(9, 11, f) * smoothstep(16, 14, f), f < 3 ? 1 - f / 3 : 0);
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + W + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  // A frill down each side of it, which never keeps still.
  const n = 44 * fine | 0; for (const e of [-1, 1]) for (const side of [1, -1]) { const o = P.length / 3; for (let j = 0; j <= n; j++) { const t = j / n, z = lerp(-380, -2820, t); const w = Math.max(4, slice(Math.min(16, 8.9 + t * 6.9), 1)), out = 380 * Math.sin(Math.PI * Math.min(1, t * 1.06 + 0.02)) ** 0.7 + 10; for (let k = 0; k <= 3; k++) { P.push(e * (w * 0.93 + (out * k) / 3), 130 + 60 * t + side * (3 - k) * 4, z); F.push((k / 3) * e, 0, 0); } } for (let j = 0; j < n; j++) for (let k = 0; k < 3; k++) { const a = o + j * 4 + k, b = a + 4; if (e * side > 0) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 3)); g.setIndex(I); g.computeVertexNormals();
  // The seam down one side is one skin.
  const N = g.getAttribute('normal') as THREE.BufferAttribute; for (let j = 0; j <= H; j++) { const a = j * (W + 1), b = a + W, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
/** Half a beak: a hook of horn. */
function horn(up: number): THREE.BufferGeometry {
  const P: number[] = [], I: number[] = [], n = 14, m = 16; for (let j = 0; j <= n; j++) { const t = j / n, z = lerp(-120, up > 0 ? 330 : 270, t), r = 205 * (1 - t) ** 0.62 + 3, y = up * (30 + 60 * (1 - t)) - up * 150 * t * t * (up > 0 ? 1 : 0.35); for (let i = 0; i <= m; i++) { const a = (i / m) * TAU, s = Math.sin(a), c = Math.cos(a), ridge = 1 + 0.16 * Math.exp(-(((s * up - 1) / 0.12) ** 2)); P.push(c * r * 0.92, y + s * r * (s * up > 0 ? 0.78 * ridge : 0.22), z); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

export class Beast {
  readonly group = new THREE.Group(); private made: { dispose(): void }[] = []; private jaws: THREE.Mesh[] = []; readonly eyes: { mesh: THREE.Mesh; at: V3; u: { uGaze: { value: V3 }; uPupil: { value: number }; uLid: { value: number }; uEyeHurt: { value: number }; uIris: { value: THREE.Color } } }[] = [];
  /** Angry, pale, glad, struck; and a blow about to fall. */ readonly mood = new THREE.Vector4(0, 0, 0, 0); readonly u;
  /** 0 shut to 1 agape. */ gape = 0;
  constructor(lit: LitUniforms, gloom: Gloom, readonly size = 1, fine = 1) {
    this.u = { ...gloom, uMoodH: { value: this.mood }, uLitH: { value: 0 }, uBeat: { value: 0 }, uPuff: { value: 0 }, uNerve: { value: new THREE.Color(1, 0.36, 0.16) }, uNerveK: { value: 0.8 }, uInward: { value: 1 }, uDull: { value: 0 }, uGlad: { value: 1 } }; const keep = <T extends { dispose(): void }>(q: T) => { this.made.push(q); return q; };
    const skin = keep(belong(patchLit(new THREE.MeshStandardMaterial({ roughness: 0.4 }), lit, {
      key: 'kraken-head', uniforms: this.u, vertPars: 'attribute vec3 aF; uniform float uT, uBeat, uPuff; varying vec3 vB, vF; varying float vUnder;',
      vertBegin: /* glsl */ `vB = position; vF = aF; vUnder = -normal.y; { float w = sin(uT * (2.4 + 3.0 * uPuff) + position.z / 210.0); transformed.y += aF.x * aF.x * w * 85.0; transformed.x += aF.x * w * 22.0; float puff = aF.y * (0.035 * sin(uT * 0.55) + 0.05 * uBeat + 0.11 * uPuff); transformed.xy += vec2(position.x, position.y - 150.0) * puff; }`,
      fragPars: `varying vec3 vB, vF; varying float vUnder; uniform vec4 uMoodH; uniform float uLitH;\n${CUTTLE}`,
      color: 'cuttle(vB + vec3(0.0, 0.0, 300.0), 1500.0 - vB.z, vUnder * 0.7, uMoodH, uLitH, 0.37, 2.1); { float fr = abs(vF.x); sGlow += mix(uNerve, vec3(1.0, 0.1, 0.05), uMoodH.x) * smoothstep(0.55, 1.0, fr) * 0.5 * (1.0 - uMoodH.y) * uNerveK; sBase = mix(sBase, vec3(0.2, 0.01, 0.015), vF.z); sGlow = mix(sGlow, vec3(1.6, 0.18, 0.05) * (0.25 + uMoodH.x), vF.z * vF.z); } diffuseColor.rgb = sBase;',
      rough: 'roughnessFactor = sRough;', normal: BUMP, emissive: 'totalEmissiveRadiance += sGlow;',
    }), gloom)), body = keep(shape(fine)), mesh = new THREE.Mesh(body, skin); mesh.frustumCulled = false; this.group.add(mesh);
    const bone = keep(belong(patchLit(new THREE.MeshStandardMaterial({ color: 0x1b1214, roughness: 0.28 }), lit, { key: 'kraken-horn', uniforms: gloom, vertPars: 'varying vec3 vB;', vertBegin: 'vB = position;', fragPars: 'varying vec3 vB;', color: '{ float n = texture(uVol, vec3(vB.xy / 300.0, vB.z / 1400.0)).r, tip = smoothstep(40.0, 330.0, vB.z); diffuseColor.rgb = mix(vec3(0.035, 0.02, 0.022), vec3(0.32, 0.2, 0.13), tip * 0.8) * (0.6 + 0.8 * n); }' }), gloom));
    for (const s of [1, -1]) { const m = new THREE.Mesh(keep(horn(s)), bone); m.position.set(0, 0, 860); m.frustumCulled = false; this.jaws.push(m); this.group.add(m); }
    const ball = keep(new THREE.SphereGeometry(EYE.r, 40 * fine | 0, 28 * fine | 0));
    for (const s of [1, -1]) {
      const u = { uGaze: { value: V(0, 0, 1) }, uPupil: { value: 0.4 }, uLid: { value: 0 }, uEyeHurt: { value: 0 }, uIris: { value: new THREE.Color(1, 0.62, 0.16) } }, m = keep(belong(patchLit(new THREE.MeshStandardMaterial({ roughness: 0.1 }), lit, {
        key: 'kraken-eye', uniforms: { ...this.u, ...u }, vertPars: 'varying vec3 vE;', vertBegin: 'vE = normalize(position);', fragPars: `varying vec3 vE; uniform vec3 uGaze, uIris; uniform float uPupil, uLid, uEyeHurt; uniform vec4 uMoodH; uniform float uLitH; float gLid;\n${CUTTLE}`,
        color: /* glsl */ `{
          vec3 n = normalize(vE), g = normalize(uGaze), rt = normalize(cross(vec3(0.0, 1.0, 0.0), g)), up = cross(g, rt); vec2 q = vec2(dot(n, rt), dot(n, up)); float fr = dot(n, g), r = length(q), ang = atan(q.y, q.x + 1e-5), px = fwidth(r) + 1e-4; if (fr < 0.0) r = 2.0;
          float fib = texture(uVol, vec3(ang * 1.9, r * 0.9, 0.2)).r * 0.6 + texture(uVol, vec3(ang * 5.0, r * 2.0, 0.7)).g * 0.4, iris = 1.0 - smoothstep(0.6 - px, 0.6 + px, r);
          vec3 white = mix(vec3(0.12, 0.05, 0.075), vec3(0.4, 0.17, 0.17), texture(uVol, n * 1.3).r); vec3 ring = mix(uIris * 0.5, uIris, smoothstep(0.3, 0.72, fib)) * (0.5 + 0.9 * smoothstep(0.6, 0.2, r)); ring = mix(ring, vec3(0.05, 0.02, 0.02), smoothstep(0.5, 0.6, r));
          // A pupil shaped like a wave, that goes to a slit in the light and to a pool in the dark.
          vec2 w = q / 0.44; float mid = 0.3 * cos(w.x * 5.2) * (1.0 - uPupil * 0.8) - 0.05, half_ = mix(0.1, 0.85, uPupil) * sqrt(max(1.0 - w.x * w.x, 0.0)), pup = smoothstep(px * 3.0, -px * 3.0, abs(w.y - mid) - half_) * step(abs(w.x), 1.0) * step(0.0, fr);
          vec3 c = mix(white, ring, iris), e = ring * iris * (0.55 + 1.3 * uMoodH.x + 0.4 * uMoodH.z) * (0.4 + 0.9 * fib); c = mix(c, vec3(0.004), pup); e *= 1.0 - pup; e += uIris * exp(-pow((r - 0.62) / 0.03, 2.0)) * 0.35 * step(0.0, fr);
          c = mix(c, vec3(0.55, 0.5, 0.55), uEyeHurt * 0.8); e *= 1.0 - 0.85 * uEyeHurt;
          // The lids are skin, and close from above and below on a slant.
          float open = mix(0.86, -0.12, uLid), y = n.y + n.x * 0.1 * sign(uGaze.x + 1e-4); gLid = smoothstep(-0.012, 0.012, max(y - open, -y - open * 0.86) + 0.05 * (1.0 - n.z)); gLid = max(gLid, smoothstep(0.3, 0.2, n.z));
          cuttle(vE * ${EYE.r.toFixed(1)}, vE.y * 300.0, 0.0, uMoodH, uLitH, 0.6, 1.1); float lip = exp(-pow((max(y - open, -y - open * 0.86)) / 0.05, 2.0)); diffuseColor.rgb = mix(c, sBase * (1.0 + lip), gLid); sGlow = mix(e, sGlow, gLid); sRough = mix(0.07, sRough, gLid); sH *= gLid; }`,
        rough: 'roughnessFactor = sRough;', normal: `if (gLid > 0.01) ${BUMP}`, emissive: 'totalEmissiveRadiance += sGlow;',
      }), gloom)), at = EYE.at(s), mesh = new THREE.Mesh(ball, m); mesh.position.copy(at); mesh.quaternion.setFromUnitVectors(V(0, 0, 1), EYE.out(s)); mesh.frustumCulled = false; this.group.add(mesh); this.eyes.push({ mesh, at, u });
    }
    this.group.scale.setScalar(size);
  }
  /** Turns an eye towards a point given in its own axes (as `group` children are placed), as far as an eye turns. */
  private q = new THREE.Quaternion(); private g = V();
  look(i: 0 | 1, to: V3, k: number) { const e = this.eyes[i]!; this.g.copy(to).sub(e.at).applyQuaternion(this.q.copy(e.mesh.quaternion).invert()); if (this.g.lengthSq() < 1) return; this.g.normalize(); if (this.g.z < 0.62) { const s = Math.hypot(this.g.x, this.g.y) || 1, w = Math.sqrt(1 - 0.62 * 0.62) / s; this.g.set(this.g.x * w, this.g.y * w, 0.62); } e.u.uGaze.value.lerp(this.g, k).normalize(); }
  update() { this.jaws[0]!.rotation.x = -0.55 * this.gape; this.jaws[1]!.rotation.x = 0.7 * this.gape; const z = 830 + 60 * this.gape; for (const j of this.jaws) j.position.z = z; }
  dispose() { this.group.removeFromParent(); for (const m of this.made) m.dispose(); }
}

/** An egg with somebody in it. */
export class Egg {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>; readonly u = { uHeat: { value: 0.15 }, uKick: { value: 0 }, uCrack: { value: 0 } };
  constructor(lit: LitUniforms, gloom: Gloom) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(EGG, 56, 40), belong(patchLit(new THREE.MeshStandardMaterial({ roughness: 0.22 }), lit, {
      key: 'kraken-egg', uniforms: { ...gloom, ...this.u }, vertPars: 'uniform float uT, uKick; varying vec3 vE;', vertBegin: 'vE = normalize(position); transformed += normal * (6.0 * sin(uT * 1.3 + vE.y * 4.0) + 26.0 * uKick * max(dot(vE, normalize(vec3(sin(uT * 0.4), 0.5, cos(uT * 0.4)))), 0.0));',
      fragPars: /* glsl */ `varying vec3 vE; uniform float uHeat, uKick, uCrack; vec3 eGlow;
        float blob(vec2 p, vec2 c, float r) { return length(p - c) - r; }`,
      color: /* glsl */ `{
        vec3 v = normalize(vViewPosition), nn = normalize(vNormal); vec3 a = normalize(cross(v, vec3(0.0, 1.0, 0.001))), b = cross(a, v); vec2 q = vec2(dot(nn, a), dot(nn, b)); float th = uT * 0.17, cs = cos(th), sn = sin(th); q = mat2(cs, -sn, sn, cs) * q; float mu = max(dot(nn, v), 0.0);
        // Somebody small, curled up, with its arms round its own nose.
        float d = min(blob(q, vec2(-0.12, 0.12), 0.27 + 0.02 * uKick), blob(q * vec2(1.0, 1.15), vec2(0.13, -0.02), 0.19));
        for (int i = 0; i < 5; i++) { float t = float(i), ph = 0.8 + t * 0.28, wag = 0.05 * sin(uT * (1.1 + 0.2 * t) + t * 2.0) * (1.0 + 2.0 * uKick), r = length(q - vec2(0.1, -0.05)), an = atan(q.y + 0.05, q.x - 0.1), path = 0.24 + 0.055 * t + wag * sin(an * 3.0); float on = smoothstep(-2.6 + 0.3 * t, -2.2 + 0.3 * t, an) * smoothstep(1.0, 0.5, an); d = min(d, mix(1.0, abs(r - path) - 0.026 * (1.2 - 0.1 * t), on)); }
        float body = smoothstep(0.045, -0.045, d), eye = smoothstep(0.05, 0.02, length(q - vec2(0.12, 0.06))); vec4 n = texture(uVol, vE * 1.1), m = texture(uVol, vE * 3.7 + n.rgb * 0.3); float vein = 1.0 - smoothstep(0.0, 0.05, abs(n.b * 0.6 + m.b * 0.4 - 0.5));
        vec3 fire = mix(vec3(0.75, 0.12, 0.05), vec3(1.0, 0.5, 0.13), clamp(uHeat, 0.0, 1.0)); fire = mix(fire, vec3(1.0, 0.86, 0.55), clamp(uHeat - 1.0, 0.0, 1.0));
        float in_ = pow(mu, 1.3) * (0.75 + 0.45 * m.r); eGlow = fire * (0.12 + 1.5 * uHeat) * (in_ * (1.0 - 0.86 * body) + 0.3 * vein * mu + 0.16 * (1.0 - mu)) + vec3(1.0, 0.8, 0.5) * eye * body * 0.25 * uHeat;
        float crack = 1.0 - smoothstep(0.0, 0.02 + 0.1 * uCrack, abs(texture(uVol, vE * 0.9 + 0.4).r * 0.6 + m.g * 0.4 - 0.5)); eGlow += vec3(1.0, 0.85, 0.6) * crack * uCrack * 9.0;
        diffuseColor.rgb = mix(vec3(0.24, 0.07, 0.06), vec3(0.42, 0.18, 0.13), m.r) * (0.5 + 0.5 * vein); }`,
      emissive: 'totalEmissiveRadiance += eGlow;',
    }), gloom)); this.mesh.frustumCulled = false;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
