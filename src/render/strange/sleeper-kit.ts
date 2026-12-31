import * as THREE from 'three';
import { TAU, lerp, smoothstep, type Rgb } from '../../core/math';
import { hash32, Rng } from '../../core/rng';
import { Hulk } from '../hulkkit';
import { sdfMesh, smin } from '../life-mesh';
import { patchLit, type LitUniforms } from '../lit';
import { NOISE_GLSL } from '../shaders/common';
import { heavens, shade, type View } from './sleeper-shape';

/** What dreams are made of: one stuff for everything solid, water, paper, and the people in it. */
type V3 = THREE.Vector3; type P3 = readonly [number, number, number];
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * Kinds, by the names `Hulk` has for them: paint is plaster, rust stone, timber boards, brass gilt, glass glazed tile, lamp light, cloth cloth,
 * clean china, skin paper with crayon on it.
 */
export function dreamMat(lit: LitUniforms, detail: THREE.Texture, time: THREE.IUniform, instanced = false): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), lit, {
    key: `dream${instanced ? 'i' : ''}`, uniforms: { uDetail: { value: detail }, uT: time }, vertPars: `attribute vec2 aSk; varying vec3 vP, vN; varying vec2 vSk; ${instanced ? 'attribute vec3 aDye; varying vec3 vDye;' : ''}`, vertBegin: `vP = position; vN = objectNormal; vSk = aSk; ${instanced ? 'vDye = aDye;' : ''}`,
    fragPars: /* glsl */ `varying vec3 vP, vN; varying vec2 vSk; uniform sampler2D uDetail; uniform float uT; ${instanced ? 'varying vec3 vDye;' : ''} float dR = 0.85, dM = 0.0, dSky = 1.0; vec3 dG = vec3(0.0), dH = vec3(0.0);
      vec3 skyZ(vec3 p, vec3 n) { return skyAt(p, n) * dSky; } vec3 lampZ(vec3 p, vec3 n) { return lampAt(p, n) * (0.35 + 0.65 * dSky); }
      #define skyAt skyZ
      #define lampAt lampZ`,
    color: /* glsl */ `{
      float k = floor(vSk.x + 0.5); dSky = vSk.y; vec3 n = normalize(vN), an = abs(n), c = diffuseColor.rgb; vec2 q = an.y > 0.7 ? vP.xz : an.x > an.z ? vP.zy : vP.xy; float far = length(vViewPosition), near = smoothstep(30.0, 8.0, far);
      ${instanced ? 'c = mix(vDye, c, step(0.02, abs(c.r - c.g) + abs(c.g - c.b))); ' : ''}
      vec3 d0 = texture2D(uDetail, q / 6.1).rgb, d1 = texture2D(uDetail, q / 1.3 + 0.3).rgb; float h = 0.0;
      if (k < 0.5) { c *= 0.80 + 0.28 * d0.r + 0.14 * d1.g; h = d1.r * 0.012 + d0.r * 0.03; dR = 0.92; }
      else if (k < 1.5) { vec3 d2 = texture2D(uDetail, q / 0.33).rgb; c *= 0.55 + 0.55 * d0.r + 0.3 * d1.r; c = mix(c, c * vec3(0.72, 0.85, 0.7), smoothstep(0.5, 0.7, d0.g) * 0.7); h = d1.r * 0.05 + d2.r * 0.012; dR = 0.95; }
      else if (k < 2.5) { float w = 0.16, row = floor(q.x / w), g = fract(q.x / w), off = fract(sin(row * 91.7) * 437.5), but = abs(fract(q.y / 2.6 + off) - 0.5) * 2.6, wx = fwidth(q.x / w), wy = fwidth(q.y), gap = max(smoothstep(0.06 + wx, 0.015, min(g, 1.0 - g)) * 0.06 / (0.06 + wx * 0.7), smoothstep(0.012 + wy, 0.004, 1.3 - but) * 0.012 / (0.012 + wy)) * near; float gr = texture2D(uDetail, vec2(q.x / 0.17 + off, q.y / 2.1)).r; c *= (0.6 + 0.5 * gr + 0.24 * (off - 0.5)) * (1.0 - 0.7 * gap); h = gr * 0.006 - gap * 0.02; dR = 0.42 + 0.3 * gr; }
      else if (k < 3.5) { c *= 0.75 + 0.35 * d1.r; dM = 0.85; dR = 0.24 + 0.2 * d1.g; }
      else if (k < 4.5) { vec2 t = q / 0.2, f = fract(t), e = min(f, 1.0 - f); float gr = smoothstep(0.05, 0.02, min(e.x, e.y)) * near, id = fract(sin(dot(floor(t), vec2(12.9, 78.2))) * 437.5); c = mix(c * (0.82 + 0.3 * id), vec3(0.32, 0.33, 0.3), gr * 0.8); h = -gr * 0.008 + d1.r * 0.004; dR = mix(0.16, 0.9, gr); }
      else if (k < 5.5) { dG = c; c *= 0.2; dR = 0.6; }
      else if (k < 6.5) { float s = near * sin(q.x * 260.0) * sin(q.y * 260.0); c *= 0.78 + 0.3 * d1.r + 0.06 * s; h = d1.r * 0.02; dR = 0.96; }
      else if (k < 7.5) { c *= 0.92 + 0.12 * d0.r; dR = 0.22; }
      else { float cr = texture2D(uDetail, q / 0.21).r; c *= 0.86 + 0.2 * d1.r; c = mix(c, c * 0.93, smoothstep(0.45, 0.6, cr) * near); h = d1.r * 0.02 + cr * 0.002; dR = 0.95; dG += c * 0.03; }
      diffuseColor.rgb = c; dH = vec3(h);
    }`,
    normal: /* glsl */ `{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), hx = dFdx(dH.x), hy = dFdy(dH.x); vec3 g = sign(det) * (hx * r1 + hy * r2); float l = abs(det); if (l > 1e-9) normal = normalize(l * normal - g * smoothstep(40.0, 6.0, length(vViewPosition))); }`,
    rough: 'roughnessFactor = dR;', emissive: 'totalEmissiveRadiance += dG;',
  });
}
/** Hulk with metalness of its own, and shade worked out from what stands round it. `roof` pieces take shade but do not cast it. */
export class Block extends Hulk {
  /** A thing with its own points, already made: colours and kinds as given. */
  graft(g: THREE.BufferGeometry, m: THREE.Matrix4, c: Rgb | ((x: number, y: number, z: number) => Rgb), kind: keyof typeof KIND) {
    const P = g.attributes.position!, N = g.attributes.normal!, I = g.index!, at = this.count, nm = new THREE.Matrix3().getNormalMatrix(m), p = v(), q = v();
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const k = typeof c === 'function' ? c(p.x, p.y, p.z) : c; p.applyMatrix4(m); q.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.p.push(p.x, p.y, p.z); this.n.push(q.x, q.y, q.z); this.c.push(k[0], k[1], k[2]); this.k.push(KIND[kind]); }
    for (let i = 0; i < I.count; i++) this.i.push(I.getX(i) + at);
  }
  skin() { return { pos: Float32Array.from(this.p), nrm: Float32Array.from(this.n), idx: Uint32Array.from(this.i) }; }
}
const KIND = { paint: 0, rust: 1, timber: 2, brass: 3, glass: 4, lamp: 5, cloth: 6, clean: 7, skin: 8 } as const;
/** Builds them all, each shaded by all that are not `open`. `least` is how dark the darkest corner is. */
export function* finish(blocks: Block[], open: readonly Block[], centre: P3, r: number, least = 0.12, ways = 14): Generator<void, THREE.BufferGeometry[]> {
  const skins = blocks.map((b) => b.skin()); yield;
  const o = yield* shade(skins.filter((_, i) => !open.includes(blocks[i]!)), skins, [], heavens(ways, 300, r, v(...centre), 1.35) as View[], 0.05, Math.max(0.06, r * 0.004));
  const out: THREE.BufferGeometry[] = []; for (let i = 0; i < blocks.length; i++) { const s = o[i]!, k = new Float32Array(s.length / 2); for (let j = 0; j < k.length; j++) k[j] = open.includes(blocks[i]!) ? 1 : least + (1 - least) * s[j * 2 + 1]!; out.push(blocks[i]!.build(k)); yield; }
  return out;
}

/** Flat water that knows what is over it. `env` is the body of `vec3 env(vec3 d)`: what is seen that way. */
export function waterMat(env: string, uniforms: Record<string, THREE.IUniform>, o: { deep: Rgb; chop: number; clear?: number; pars?: string }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { uDeep: { value: new THREE.Color(...o.deep) }, uChop: { value: o.chop }, uClear: { value: o.clear ?? 0 }, ...uniforms }, transparent: true, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vW, vV;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform vec3 uEye;\nvoid main() { vW = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz + uEye; vV = w.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: `uniform sampler2D uDetail; uniform float uT, uChop, uClear; uniform vec3 uDeep; varying vec3 vW, vV;\n#include <common>\n#include <logdepthbuf_pars_fragment>\n${o.pars ?? ''}\nvec3 env(vec3 d) { ${env} }
      void main() {\n#include <logdepthbuf_fragment>
        float far = length(vV); vec2 a = texture2D(uDetail, vW.xz / 7.3 + uT * vec2(0.021, 0.013)).gb - 0.5, b = texture2D(uDetail, vW.xz / 2.1 - uT * vec2(0.03, -0.024)).gb - 0.5, c = texture2D(uDetail, vW.xz / 31.0 + uT * 0.004).gb - 0.5; vec2 s = (a * 0.6 + b * 0.5 * smoothstep(60.0, 10.0, far) + c * 0.5) * uChop;
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), V = -vV / max(far, 0.01), R = reflect(-V, n); R.y = abs(R.y); float f = 0.03 + 0.97 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0); vec3 col = mix(uDeep * (0.8 + 0.6 * a.x + 0.5 * c.y), env(normalize(R)), f);
        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0 - uClear * (1.0 - f)); }`,
  });
}

/** Words in crayon, chalk or paint, on a card of its own. */
export function sign(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const cardMat = (lit: LitUniforms, map: THREE.Texture, glow = 0) => { const m = patchLit(new THREE.MeshStandardMaterial({ map, roughness: 0.95, transparent: true, side: THREE.DoubleSide }), lit, { key: `dream-card${glow ? 'g' : ''}`, emissive: glow ? `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};` : '' }); return m; };

// ---- People of the dream

const cap = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb = ra) => { const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az, t = Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz || 1))); return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t); };
const col = (rows: readonly P3[], x: number, y: number, z: number) => { let i = 1; while (i < rows.length - 1 && y > rows[i]![0]) i++; const a = rows[i - 1]!, b = rows[i]!, t = smoothstep(a[0], b[0], y), rx = lerp(a[1], b[1], t), rz = lerp(a[2], b[2], t); return Math.max((Math.hypot(x / rx, z / rz) - 1) * Math.min(rx, rz) * 0.9, rows[0]![0] - y, y - rows[rows.length - 1]![0]); };
type Paint = (x: number, y: number, z: number) => Rgb;
/** Grows a figure and colours it in. Feet at 0, facing -z. */
export function* figure(f: (x: number, y: number, z: number) => number, box: readonly [P3, P3], cell: number, paint: Paint, kind: (x: number, y: number, z: number) => number): Generator<void, THREE.BufferGeometry> {
  const g = yield* sdfMesh({ sdf: f, min: box[0], max: box[1], cell: [cell, cell, cell] }), P = g.attributes.position!, N = g.attributes.normal!, c = new Float32Array(P.count * 3), k = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), q = paint(x, y, z); c.set(q, i * 3); k[i * 2] = kind(x, y, z); let a = 1; for (const [dx, dy, dz] of [[0, 0, 0]] as const) { const e = 0.22, d = f(x + N.getX(i) * e + dx, y + N.getY(i) * e + dy, z + N.getZ(i) * e + dz); a = Math.min(a, 0.35 + 0.65 * Math.max(0, Math.min(1, d / e))); } k[i * 2 + 1] = a; if (i % 400 === 0) yield; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aSk', new THREE.BufferAttribute(k, 2)); return g;
}
/** Somebody tall in a long coat, with a hat on and the collar up, a case in one hand and a lamp in the other. There is a dark place where the face is. */
export const COAT = { tall: 2.72, lamp: v(-0.5, 1.02, -0.34) };
export const coat = () => {
  const rows: P3[] = [[0.13, 0.36, 0.3], [0.7, 0.29, 0.24], [1.25, 0.225, 0.175], [1.5, 0.235, 0.175], [1.95, 0.29, 0.19], [2.16, 0.24, 0.16], [2.28, 0.1, 0.1]];
  const f = (x: number, y: number, z: number) => {
    const a = Math.atan2(x, z); let d = col(rows, x, y, z) - 0.018 * Math.sin(a * 9 + Math.sin(y * 3) * 0.8) * smoothstep(1.3, 0.3, y);
    d = Math.max(d, -(0.012 - Math.abs(x) + 0.03 * smoothstep(0.9, 0.2, y)) - (z > 0 ? 1 : 0)); // Open a little down the front.
    d = smin(d, cap(x, y, z, 0.24, 2.05, 0, 0.37, 1.5, 0.03, 0.105, 0.085), 0.06); d = smin(d, cap(x, y, z, 0.37, 1.5, 0.03, 0.4, 1.02, -0.04, 0.085, 0.075), 0.03);
    d = smin(d, cap(x, y, z, -0.24, 2.05, 0, -0.38, 1.6, -0.02, 0.105, 0.085), 0.06); d = smin(d, cap(x, y, z, -0.38, 1.6, -0.02, -0.48, 1.34, -0.3, 0.085, 0.072), 0.03);
    d = Math.min(d, cap(x, y, z, 0.405, 0.98, -0.045, 0.41, 0.9, -0.05, 0.045), cap(x, y, z, -0.49, 1.31, -0.34, -0.5, 1.26, -0.37, 0.045));
    const col2 = Math.max(Math.abs(Math.hypot(x, z * 1.05 + 0.02) - 0.135 - 0.03 * (y - 2.2)) - 0.016, 2.14 - y, y - 2.4 - 0.06 * smoothstep(0.05, -0.1, z)); d = smin(d, col2, 0.02);
    d = smin(d, Math.hypot(x / 0.1, (y - 2.42) / 0.135, z / 0.112) * 0.1 - 0.1, 0.01);
    const hy = y - 2.5 - 0.12 * x * x; d = Math.min(d, Math.max(Math.hypot(x, z) - 0.245, Math.abs(hy) - 0.012) , Math.max(Math.hypot(x, z * 0.92) - 0.125 + 0.03 * (y - 2.5), 2.5 - y, y - 2.68 + 0.05 * Math.exp(-x * x * 90)));
    d = Math.min(d, cap(Math.abs(x) - 0.1, y, z, 0, 0.35, 0, 0, 0.09, 0, 0.055), Math.max(cap(Math.abs(x) - 0.1, y, z, 0, 0.05, 0.03, 0, 0.05, -0.15, 0.06), -y));
    const bx = Math.max(Math.abs(x - 0.41) - 0.085, Math.abs(y - 0.63) - 0.2, Math.abs(z + 0.04) - 0.29); d = Math.min(d, bx, cap(x, y, z, 0.41, 0.86, -0.13, 0.41, 0.86, 0.05, 0.016));
    return d;
  };
  const paint: Paint = (x, y, z) => { if (x > 0.3 && y < 0.88 && y > 0.4) return Math.abs(Math.abs(z + 0.04) - 0.17) < 0.022 ? [0.13, 0.085, 0.04] : [0.2, 0.085, 0.045]; if (y > 2.27 && y < 2.52 && Math.hypot(x, z) < 0.13) return [0.006, 0.006, 0.01]; if (y > 2.47) return Math.abs(y - 2.535) < 0.03 && Math.hypot(x, z) < 0.16 ? [0.09, 0.03, 0.03] : [0.022, 0.022, 0.03]; if (y < 0.13) return [0.02, 0.015, 0.012]; if ((x > 0.39 && y < 1.0 && y > 0.86) || (x < -0.47 && y < 1.36)) return [0.05, 0.032, 0.025]; const frost = smoothstep(1.95, 2.15, y) * 0.35; return [0.032 + frost * 0.16, 0.036 + frost * 0.18, 0.055 + frost * 0.22]; };
  return figure(f, [[-0.7, -0.02, -0.55], [0.62, 2.78, 0.42]], 0.028, paint, () => 6);
};
/** The lamp the coat carries. */
export const lantern = (h: Hulk) => { h.mat('brass', [0.35, 0.24, 0.1]).lathe([[0.01, 0.2], [0.05, 0.19], [0.085, 0.15], [0.085, 0.135]], 8); h.lathe([[0.085, -0.13], [0.09, -0.115], [0.07, -0.1], [0.01, -0.1]], 8); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; h.rod([Math.cos(a) * 0.078, -0.12, Math.sin(a) * 0.078], [Math.cos(a) * 0.078, 0.14, Math.sin(a) * 0.078], 0.006, 0.006, 4); } h.mat('lamp', [3.4, 1.9, 0.75]).ball(0, 0.01, 0, 0.055, 10, 1.3); };

/** Guests: people as they looked from under the table. `sort` 0 a gown, 1 a tail coat, 2 an old one with a stick, 3 somebody wide. Their faces have been left blank. */
export const guest = (sort: number) => {
  const T = [2.02, 2.2, 1.86, 1.95][sort]!, gown = sort === 0 || sort === 3, wide = sort === 3 ? 1.35 : sort === 2 ? 1.05 : 1;
  const rows: P3[] = gown ? [[0.0, 0.52 * wide, 0.5], [0.35, 0.36 * wide, 0.34], [0.95, 0.175 * wide, 0.155], [1.12, 0.135 * wide, 0.115], [1.42, 0.17 * wide, 0.12], [1.56, 0.15 * wide, 0.085], [1.63, 0.055, 0.055]] : [[0.62, 0.19 * wide, 0.16], [1.0, 0.165 * wide, 0.14], [1.2, 0.15 * wide, 0.125], [1.5, 0.21 * wide, 0.135], [1.66, 0.18 * wide, 0.1], [1.75, 0.06, 0.06]];
  const top = rows[rows.length - 1]![0], hy = top + 0.21, sh = top - 0.13, sx = gown ? 0.155 * wide : 0.2 * wide;
  const f = (x: number, y: number, z: number) => {
    const a = Math.atan2(x, z); let d = col(rows, x, y, z) - (gown ? 0.022 * Math.sin(a * 11) * smoothstep(1.0, 0.1, y) : 0);
    if (!gown) { d = Math.min(d, cap(Math.abs(x), y, z, 0.085, 0.85, 0, 0.1, 0.06, 0, 0.085, 0.06), Math.max(cap(Math.abs(x) - 0.1, y, z, 0, 0.035, 0.03, 0, 0.035, -0.16, 0.05), -y)); d = Math.min(d, Math.max(Math.abs(Math.hypot(x, z * 1.3) - 0.2) - 0.012, -z, y - 0.8, 0.36 - y + Math.abs(Math.abs(x) - 0.09) * 1.2)); }
    if (gown) d = Math.max(d, -y);
    // One arm across, holding a glass; the other down, or on the stick.
    d = smin(d, cap(x, y, z, sx, sh, 0, sx + 0.09, sh - 0.3, 0.02, 0.055, 0.045), 0.04); d = smin(d, cap(x, y, z, sx + 0.09, sh - 0.3, 0.02, sx - 0.03, sh - 0.22, -0.24, 0.043, 0.032), 0.02); d = smin(d, cap(x, y, z, -sx, sh, 0, -sx - 0.075, sh - 0.32, 0.03, 0.055, 0.044), 0.04); d = smin(d, cap(x, y, z, -sx - 0.075, sh - 0.32, 0.03, -sx - 0.04, sh - 0.62, sort === 2 ? -0.16 : -0.03, 0.042, 0.032), 0.02);
    d = Math.min(d, Math.hypot(x - sx + 0.035, y - sh + 0.2, z + 0.27) - 0.04, Math.hypot(x + sx + 0.04, y - sh + 0.66, z + (sort === 2 ? 0.17 : 0.035)) - 0.042);
    if (sort === 2) d = Math.min(d, cap(x, y, z, -sx - 0.04, sh - 0.62, -0.19, -sx - 0.05, 0.0, -0.22, 0.014));
    d = Math.min(d, Math.max(Math.hypot(x - sx + 0.03, z + 0.3) - 0.032, Math.abs(y - sh + 0.09) - 0.045), cap(x, y, z, sx - 0.03, sh - 0.13, -0.3, sx - 0.03, sh - 0.21, -0.3, 0.008));
    d = smin(d, cap(x, y, z, 0, top - 0.04, 0, 0, hy - 0.08, 0, 0.052, 0.048), 0.02); d = smin(d, Math.hypot(x / 0.088, (y - hy) / 0.125, z / 0.1) * 0.088 - 0.088, 0.015);
    // Hair, by sort.
    const bun = gown ? Math.min(Math.hypot(x, y - hy - 0.05, z - 0.13) - 0.075, Math.max(Math.hypot(x / 0.1, (y - hy - 0.02) / 0.135, (z - 0.012) / 0.112) * 0.1 - 0.1, -(z + 0.03 + (y - hy) * 0.35))) : Math.max(Math.hypot(x / 0.096, (y - hy - 0.016) / 0.128, (z - 0.012) / 0.108) * 0.096 - 0.096, -(z + 0.02 + (y - hy) * 0.45), hy - 0.07 - y); d = Math.min(d, bun);
    return d;
  };
  const paint: Paint = (x, y, z) => {
    const r = Math.hypot(x / 0.096, (y - hy - 0.016) / 0.128, (z - 0.012) / 0.108); if (y > hy - 0.12 && Math.hypot(x, z) < 0.24) { const face = z < -0.03 - (y - hy) * 0.35 && r < 1.12; return face ? [0.62, 0.585, 0.52] : (gown ? z > -0.03 - (y - hy) * 0.35 : z > -0.02 - (y - hy) * 0.45 && y > hy - 0.075) ? (sort === 2 ? [0.42, 0.40, 0.385] : [0.075, 0.035, 0.018]) : [0.5, 0.4, 0.32]; }
    if (y > top - 0.06 && Math.hypot(x, z) < 0.075) return [0.5, 0.4, 0.32]; if (Math.hypot(x - sx + 0.03, z + 0.3) < 0.045 && y > sh - 0.22) return [0.7, 0.46, 0.14]; if (Math.hypot(x - sx + 0.035, y - sh + 0.2, z + 0.27) < 0.055 || Math.hypot(x + sx + 0.04, y - sh + 0.66, z + 0.035) < 0.06) return [0.5, 0.4, 0.32];
    if (!gown) { if (z < -0.06 && Math.abs(x) < 0.055 * smoothstep(1.05, 1.6, y) + 0.004 && y > 1.1 && y < top) return [0.62, 0.57, 0.5]; if (y < 0.1) return [0.03, 0.02, 0.016]; }
    // Grey is what the dye takes.
    const g = gown && Math.abs(y - 1.12) < 0.03 ? 0.6 : 0.3; return [g, g, g];
  };
  return { tall: T, face: hy, geo: figure(f, [[-0.78, -0.02, -0.62], [0.78, hy + 0.24, 0.6]], 0.03, paint, (x, y) => (y > hy - 0.13 && Math.hypot(x) < 0.12 ? 8 : 6)) };
};

/** Lights that hang in the air of a room, with a soft edge: `aA` place and size, `aC` colour. One draw. */
export function haloes(depth: Record<string, THREE.IUniform>, max: number) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); g.setAttribute('aA', A); g.setAttribute('aC', C); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ uniforms: { ...depth }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'attribute vec4 aA; attribute vec3 aC; varying vec2 vQ; varying vec3 vC; varying float vZ, vR; void main() { vec4 q = modelViewMatrix * vec4(aA.xyz, 1.0); vQ = position.xy; vZ = -q.z; vR = aA.w; vC = aC * smoothstep(0.2, 1.2, -q.z) * (0.15 + 0.85 * smoothstep(0.8, 3.5, -q.z / max(aA.w, 0.01))); q.xy += position.xy * aA.w; gl_Position = q.z > -0.15 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * q; }',
    fragmentShader: 'uniform highp sampler2D uDepth; uniform float uLogFar; uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying float vZ, vR; void main() { float r = length(vQ); if (r > 1.0) discard; float d = exp2(texture2D(uDepth, gl_FragCoord.xy / uRes).r * uLogFar) - 1.0; gl_FragColor = vec4(vC * (exp(-r * r * 40.0) * 1.2 + exp(-r * 5.5) * 0.45 * (1.0 - r)) * clamp((d - vZ) / max(vR * 0.5, 0.01) + 0.8, 0.0, 1.0), 1.0); }' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, set(list: readonly { p: V3; s: number; c: Rgb }[]) { const n = Math.min(max, list.length); for (let i = 0; i < n; i++) { const l = list[i]!; A.setXYZW(i, l.p.x, l.p.y, l.p.z, l.s); C.setXYZ(i, l.c[0], l.c[1], l.c[2]); } A.needsUpdate = C.needsUpdate = true; g.instanceCount = n; }, dispose() { g.dispose(); m.dispose(); } };
}
/** Beams, fog and dust of a scene are drawn as slabs of light with a soft depth: a box from `a` to `b`, thickness `w`. */
export function beam(depth: Record<string, THREE.IUniform>, frag = 'return smoothstep(0.0, 0.15, u.y) * (1.0 - u.y);'): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const mat = new THREE.ShaderMaterial({ uniforms: { ...depth, uA: { value: v() }, uB: { value: v(0, 0, 1) }, uW: { value: new THREE.Vector2(0.1, 1) }, uC: { value: new THREE.Color(1, 1, 1) }, uT: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'uniform vec3 uA, uB; uniform vec2 uW; varying vec2 vU; varying float vZ; void main() { vec4 a = modelViewMatrix * vec4(uA, 1.0), b = modelViewMatrix * vec4(uB, 1.0); float t = position.y * 0.5 + 0.5; vec4 p = mix(a, b, t); vec3 s = cross(normalize(b.xyz - a.xyz), p.xyz); float l = length(s); s = l > 0.001 ? s / l : vec3(1.0, 0.0, 0.0); p.xyz += s * position.x * mix(uW.x, uW.y, t); vU = vec2(position.x, t); vZ = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform highp sampler2D uDepth; uniform float uLogFar, uT; uniform vec2 uRes; uniform vec3 uC; varying vec2 vU; varying float vZ; float body(vec2 u) { ${frag} } void main() { float d = exp2(texture2D(uDepth, gl_FragCoord.xy / uRes).r * uLogFar) - 1.0, e = 1.0 - vU.x * vU.x; gl_FragColor = vec4(uC * e * e * body(vU) * clamp((d - vZ) / 0.6, 0.0, 1.0) * smoothstep(0.5, 8.0, vZ), 1.0); }` });
  const g = new THREE.PlaneGeometry(2, 2, 1, 12); const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; return { mesh, mat };
}
export { NOISE_GLSL, hash32, Rng };
