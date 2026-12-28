import * as THREE from 'three';
import { clamp, lerp, saturate, smoothstep, TAU, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { Hollow, skin, type Shape } from '../universe/hollow';
import type { SurfaceSample } from '../universe/terrain';
import { patchLit } from './lit';
import type { Seat } from './seat';
import type { World } from './world';

/**
 * The way in, from outside. Either rock standing up out of the hillside with a hole in its face, or a hole in the ground with
 * rock round it. The ground itself cannot be dug, so the first lies on top of it and goes round a corner, and the second is
 * painted, with some care, on something flat.
 */
export interface Mouth { kind: 'face' | 'sink'; rock: Hollow; /** Where somebody has gone in, and where they stand when they come out. */ inside: THREE.Vector3; outside: THREE.Vector3; /** Metres from `inside` that count. */ reach: number; pit: number; group: THREE.Group; glow: { value: number }; dispose(): void }

const cap = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { const ux = bx - ax, uy = by - ay, uz = bz - az, t = saturate(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(x - ax - ux * t, y - ay - uy * t, z - az - uz * t); };
const smax = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

/** Seat metres. +Z is downhill, and that is where the way in looks. */
export function* mouthOf(world: World, seat: Seat, seed: number, hue: Rgb): Generator<void, Mouth> {
  const r = new Rng(hash32(seed, 0x3007)), N = new Noise(hash32(seed, 7)), body = seat.body, W = 30, step = 1.5, n = Math.round((W * 2) / step) + 1, H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) H[i + j * n] = seat.ground(i * step - W, j * step - W); if (j % 4 === 0) yield; }
  const ground = (x: number, z: number) => { const u = clamp((x + W) / step, 0, n - 1.001), v = clamp((z + W) / step, 0, n - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, o = i + j * n; return lerp(lerp(H[o]!, H[o + 1]!, p), lerp(H[o + n]!, H[o + n + 1]!, p), q); };
  const slope = (ground(0, -8) - ground(0, 8)) / 16, sink = slope < 0.16 ? r.chance(0.6) : slope < 0.3 && r.chance(0.2), pit = r.range(2.7, 3.4), side = r.chance(0.5) ? 1 : -1;
  let shape: Shape, lo: [number, number, number], hi: [number, number, number]; const gmin = Math.min(...H), g0 = ground(0, 0);
  if (sink) {
    const lumps = Array.from({ length: 17 }, (_, i) => { const a = (i / 17) * TAU + r.range(-0.12, 0.12), big = r.range(0.75, 1.5), q = pit + big * r.range(0.45, 0.8), x = Math.cos(a) * q, z = Math.sin(a) * q; return { x, z, y: ground(x, z) + big * r.range(-0.25, 0.15), r: big * (a > 1.1 && a < 2.05 ? 0.42 : 1), t: r.range(0.55, 1.1) }; });
    for (let i = 0; i < 7; i++) { const a = r.range(0, TAU), q = pit + r.range(2.6, 5.5), x = Math.cos(a) * q, z = Math.sin(a) * q, k = r.range(0.4, 1.2); lumps.push({ x, z, y: ground(x, z) - k * 0.2, r: k, t: r.range(0.6, 1) }); }
    lo = [-10, gmin - 1, -10]; hi = [10, g0 + 5, 10];
    shape = { at: (x, y, z) => { let d = 9; for (const l of lumps) d = Math.min(d, (Math.hypot((x - l.x) / 1.05, (y - l.y) / l.t, z - l.z) - l.r) * 0.75); d += N.get(x * 0.9, y * 0.9, z * 0.9) * 0.28 + N.get(x * 2.3, y * 2.3, z * 2.3) * 0.1; return Math.max(d, -(Math.hypot(x, z) - pit * 0.97)); } };
  } else {
    // A lump of the hill's bones with a crooked passage in it.
    const g = (z: number, x = 0) => ground(x, z), zf = 5.6, blobs = Array.from({ length: 8 }, () => { const a = r.range(0, TAU), q = r.range(3.5, 9), x = Math.cos(a) * q * 1.15, z = -4 + Math.sin(a) * q * 0.8, k = r.range(2, 4.4); return { x, z: Math.min(z, 3.4), y: ground(x, z) + k * r.range(-0.1, 0.35), r: k }; });
    const y0 = g(zf) + 0.1, y1 = g(0.5) + 0.12, y2 = g(-3.6, side * 0.7) + 0.12, y3 = g(-5.4, side * 4) + 0.12, y4 = g(-5.4, side * 7) + 0.1, top = r.range(6.2, 8), wide = r.range(2.15, 2.5);
    lo = [-15, gmin - 1, -16]; hi = [15, Math.max(g0, g(-6)) + 12, 11];
    shape = { at: (x, y, z) => {
      const h = ground(x, z), wob = N.get(x * 0.23, y * 0.23, z * 0.23) * 1.5 + N.get(x * 0.62, y * 0.62, z * 0.62) * 0.75 + (0.5 - Math.abs(N.get(x * 1.1, y * 1.5, z * 1.1))) * 0.55 + N.get(x * 2.6, y * 2.6, z * 2.6) * 0.14;
      let d = (Math.hypot(x / 8.6, (y - g(-4) - 0.5) / top, (z + 3.6) / 7.4) - 1) * 6.4; for (const b of blobs) d = -smax(-d, -(Math.hypot(x - b.x, y - b.y, z - b.z) - b.r) * 0.9, 1.6); d += wob * 0.85;
      // Strata, and a brow over the way in.
      d += 0.22 * Math.sin((y + x * 0.16 + N.get(x * 0.2, 0, z * 0.2) * 2) * 2.7) * smoothstep(0.5, 2, y - h); d = -smax(-d, -(cap(x, y, z, -3.6, y0 + 3.7, 2.7, 3.6, y0 + 3.9, 2.7) - 1.15 - N.get(x * 0.7, y, z) * 0.5), 1.4);
      let hole = Math.min(cap(x, y * 0.94, z, 0, (y0 + wide * 0.72) * 0.94, zf + 3, 0, (y1 + wide * 0.72) * 0.94, 0.5) - wide - 0.55 * smoothstep(1, 6, z), cap(x, y * 0.94, z, 0, (y1 + wide * 0.72) * 0.94, 0.5, side * 0.7, (y2 + wide * 0.7) * 0.94, -3.6) - wide * 0.96, cap(x, y * 0.94, z, side * 0.7, (y2 + wide * 0.7) * 0.94, -3.6, side * 4, (y3 + wide * 0.66) * 0.94, -5.4) - wide * 0.92, cap(x, y * 0.94, z, side * 4, (y3 + wide * 0.66) * 0.94, -5.4, side * 7, (y4 + wide * 0.6) * 0.94, -5.4) - wide * 0.85);
      hole += N.get(x * 0.8, y * 0.8, z * 0.8) * 0.3; hole = smax(hole, h + 0.12 - y, 0.3);
      return smax(d, -hole, 0.4);
    } };
  }
  const rock = new Hollow(lo, hi, sink ? 0.33 : 0.5, true); yield* rock.fill(shape); const patches = yield* skin(rock, 40);
  // Coloured as the ground does it, a steep bit and a flat bit, with whatever lies on ledges here.
  const S: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 }, tone = (s: number): Rgb => { const d = seat.global(0, 0, 0, new THREE.Vector3()).normalize(); body.terrain!.surface(d.x, d.y, d.z, seat.h, s, S); return [S.r, S.g, S.b]; }, steep = tone(1.2), flat = tone(0.05), sq = (c: Rgb) => new THREE.Color().setRGB(c[0], c[1], c[2]);
  const glow = { value: 1 }, U = { uDetail: { value: world.tex.detail }, uSteep: { value: sq(steep) }, uFlat: { value: sq(flat) }, uHue: { value: sq(hue) }, uGlow: glow };
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0 }), body.lit, {
    key: 'cave-mouth', uniforms: U, vertPars: 'attribute vec2 aM; varying vec2 vM; varying vec3 vP, vLN;', vertBegin: 'vM = aM; vP = position; vLN = normal;',
    fragPars: `uniform sampler2D uDetail; uniform vec3 uSteep, uFlat, uHue; uniform float uGlow; uniform mat4 modelViewMatrix; varying vec2 vM; varying vec3 vP, vLN; vec3 gN;
      vec3 triN(vec3 p, float s, vec3 w, out float h) { p /= s; vec4 a = texture2D(uDetail, p.zy), b = texture2D(uDetail, p.xz), c = texture2D(uDetail, p.xy); h = a.r * w.x + b.r * w.y + c.r * w.z; return vec3(0.0, a.b - 0.5, a.g - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z; }`,
    color: `{ vec3 ln = normalize(vLN), w = pow(abs(ln), vec3(4.0)); w /= w.x + w.y + w.z; float h0, h1, h2; vec3 n0 = triN(vP, 0.8, w, h0), n1 = triN(vP, 2.9, w, h1), n2 = triN(vP, 11.0, w, h2);
      gN = normalize(ln - (n0 * 0.9 + n1 * 2.1 + n2 * 1.3)); float lie = smoothstep(0.5, 0.78, ln.y + (h1 - 0.5) * 0.5) * vM.x; vec3 c = mix(uSteep, uFlat, lie); c *= mix(0.62, 1.2, smoothstep(0.3, 0.62, h1)) * mix(0.8, 1.15, h0) * mix(0.8, 1.2, h2);
      float cr = smoothstep(0.025, 0.0, abs(h1 - 0.47 + (h0 - 0.5) * 0.08)) * (1.0 - lie); c *= 1.0 - 0.7 * cr; diffuseColor.rgb = c * vM.x; }`,
    normal: 'normal = normalize(mat3(modelViewMatrix) * gN);', gloss: '0.4 * vM.x', emissive: 'totalEmissiveRadiance += uHue * vM.y * uGlow * (0.5 + 0.5 * max(gN.y + 0.5, 0.0));',
  });
  const group = new THREE.Group(), owned: { dispose(): void }[] = [mat]; group.quaternion.copy(seat.quat); group.position.copy(seat.origin);
  // The way out of the hole into daylight, metres: how dark each bit of wall is.
  const y1 = ground(0, 0.5), deep = (x: number, y: number, z: number) => { if (sink) return 0; const far = z > 0.5 ? Math.max(0, 4.6 - z) : 4.1 + Math.hypot(x, z - 0.5); const inn = Math.hypot(x - (z < -2 ? clamp(x, side > 0 ? 0 : -7, side > 0 ? 7 : 0) : 0), 0) < 3.6 && y < y1 + 4.4 && z < 5 && z > -9 && Math.abs(rock.at(x, y, z)) < 1 && over(x, y, z); return inn ? far : 0; };
  const over = (x: number, y: number, z: number) => { for (let q = 0.7; q < 5.5; q += 0.45) if (rock.at(x, y + q, z) < 0) return true; return false; };
  for (const p of patches) {
    const c = p.pos.length / 3, M = new Float32Array(c * 2);
    for (let i = 0; i < c; i++) {
      const x = p.pos[i * 3]!, y = p.pos[i * 3 + 1]!, z = p.pos[i * 3 + 2]!, a = p.nrm[i * 3]!, b = p.nrm[i * 3 + 1]!, d = p.nrm[i * 3 + 2]!; let ao = 1; for (const q of [0.5, 1.2, 2.6]) ao -= Math.max(0, q - rock.at(x + a * q, y + b * q, z + d * q)) / q * 0.24;
      const g = y - ground(x, z), k = deep(x + a * 0.4, y + b * 0.4, z + d * 0.4); ao *= 0.6 + 0.4 * smoothstep(-0.1, 0.9, g); M[i * 2] = saturate(ao) * (sink ? 1 : Math.exp(-k * 0.42)); M[i * 2 + 1] = sink ? 0 : 0.03 * smoothstep(5.5, 9.5, k);
      // Bent the way the planet is.
      if (i % 300 === 299) yield;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3)); geo.setAttribute('aM', new THREE.BufferAttribute(M, 2)); geo.setIndex(new THREE.BufferAttribute(p.idx, 1)); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; group.add(m); owned.push(geo);
  }
  if (sink) {
    // Not a hole: a picture of one that knows where you are standing.
    const R = 26, S2 = 9, pos: number[] = [], idx: number[] = []; for (let j = 0; j <= S2; j++) for (let i = 0; i <= R; i++) { const a = (i / R) * TAU, q = (j / S2) * (pit + 0.9), x = Math.cos(a) * q, z = Math.sin(a) * q; pos.push(x, seat.ground(x, z) + 0.07, z); }
    for (let j = 0; j < S2; j++) for (let i = 0; i < R; i++) { const a = j * (R + 1) + i, b = a + R + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const hole = patchLit(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), body.lit, {
      key: 'cave-pit', uniforms: { ...U, uPit: { value: new THREE.Vector2(pit, g0) }, uCam: { value: new THREE.Vector3() } }, vertPars: 'varying vec3 vP, vEye; varying float vOn;', vertBegin: 'vP = position; vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;',
      fragPars: 'uniform sampler2D uDetail; uniform vec3 uSteep, uFlat, uHue; uniform float uGlow; uniform vec2 uPit; uniform mat4 modelViewMatrix; varying vec3 vP, vEye; vec3 gN; vec3 gE;',
      color: `{ vec3 d = normalize(vP - vEye), p = vP; float t = 0.0, a = 0.0, R = uPit.x; bool hit = false; gE = vec3(0.0);
        // March down until there is wall: a crooked one, wider below.
        for (int i = 0; i < 26; i++) { float dn = max(0.0, uPit.y - p.y); a = atan(p.z, p.x); float wall = R * (0.97 + 0.1 * smoothstep(0.0, 6.0, dn)) + 0.34 * sin(a * 3.0 + dn * 0.9) * smoothstep(0.0, 2.0, dn) + (texture2D(uDetail, vec2(a * 0.65, p.y * 0.17)).r - 0.5) * 1.1 * smoothstep(0.0, 0.8, dn), s = min(wall - length(p.xz), 13.0 - dn); if (s < 0.03) { hit = true; break; } float side = length(d.xz); p += d * max(s / max(side + 0.25, 0.4), 0.05) * 0.8; }
        float dn = uPit.y - p.y, k = exp(-max(dn, 0.0) * 0.34); vec4 q = texture2D(uDetail, vec2(a * 1.3, p.y * 0.31)), q2 = texture2D(uDetail, vec2(a * 4.0, p.y * 0.95)); gN = normalize(vec3(-p.x, 0.25, -p.z) / R + vec3(q.g - 0.5, (q.b - 0.5), q.g - 0.5) * 1.6 + vec3(q2.g - 0.5, (q2.b - 0.5) * 1.5, q2.b - 0.5)); if (dn > 12.8) gN = vec3(0.0, 1.0, 0.0);
        diffuseColor.rgb = uSteep * (0.45 + 0.8 * q.r) * (0.7 + 0.6 * q2.r) * k * smoothstep(-0.2, 0.7, dn + 0.35); gE = uHue * uGlow * 0.05 * (1.0 - k) * (0.4 + 0.9 * q.r) * exp(-max(0.0, 12.0 - dn) * 0.22); if (length(vP.xz) > R * 1.02) diffuseColor.rgb = uSteep * 0.3; }`,
      normal: 'normal = normalize(mat3(modelViewMatrix) * gN);', gloss: '0.0', emissive: 'totalEmissiveRadiance += gE;',
    });
    const m = new THREE.Mesh(geo, hole); m.receiveShadow = true; group.add(m); owned.push(geo, hole);
  }
  const at = (x: number, z: number) => new THREE.Vector3(x, seat.ground(x, z) + 0.1, z);
  return { kind: sink ? 'sink' : 'face', rock, pit, group, glow, inside: sink ? at(0, 0) : at(side * 0.7, -3.4), outside: sink ? at(0.4, pit + 3.6) : at(0, 7.4), reach: sink ? pit * 0.8 : 1.9, dispose: () => { for (const o of owned) o.dispose(); } };
}
