import * as THREE from 'three';
import { TAU, clamp, lerp, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { SIZE, type Prop, type PropKind } from '../universe/openplan';
import type { Lamp, Spark } from './colonykit';
import type { LitUniforms } from './lit';
import { K, Kit, hullMaterial, type HullUniforms, type Prof } from './stationkit';

/** What people put up in a hurry a long way from home, and what the weather has done to it since. */

type P3 = [number, number, number];

// ---- The material

/** What has settled on everything: colour, and how much. */
export interface Cover { rgb: Rgb; k: number }
/** `aTorn`: x how close to a tear (over 1 is gone), y soot, z rot, w how much sky gets in. Left off, all is whole and in the open. */
export function openMaterial(lit: LitUniforms, u: HullUniforms, cover: THREE.IUniform, heat: THREE.IUniform = { value: 0 }, rip: THREE.IUniform = { value: new THREE.Vector4(0, 0, 0, 0) }): THREE.MeshStandardMaterial {
  const mat = hullMaterial(lit, u, 'open'), base = mat.onBeforeCompile.bind(mat), own = { uCover: cover, uHeat: heat, uRip: rip };
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (s, r) => {
    base(s, r);
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTorn; varying vec4 vTorn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTorn = aTorn;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', /* glsl */ `varying vec4 vTorn; uniform vec4 uCover, uRip; uniform float uHeat;
      void main() {
        float rim = 9.0;
        float torn = uRip.w > 0.0 ? max(vTorn.x, 1.0 - (length((vLP - uRip.xyz) * vec3(1.0, 0.8, 1.0)) - uRip.w) / 1.8) : vTorn.x;
        if (torn > 0.001 || vTorn.z > 0.001) {
          vec2 tq = vLP.xy * 0.7 + vLP.zz * vec2(0.55, -0.4);
          float bite = texture2D(uDetail, tq / 3.4).r * 0.62 + texture2D(uDetail, tq / 0.8).g * 0.38;
          rim = min(1.0 - torn + (bite - 0.5) * 0.9, vTorn.z > 0.001 ? (texture2D(uDetail, tq / 5.0 + 0.4).r * 0.6 + bite * 0.4 - 0.2 - vTorn.z * 0.5) * 4.0 : 9.0);
          if (rim < 0.0) discard;
        }`)
      .replace('gSky = gSun = 1.0;', 'gSun = 1.0; gSky = vTorn.w;')
      .replace('diffuseColor.rgb = base;', /* glsl */ `
        if (gKind != 3.0) {
          vec2 mq = vLP.xz + vLP.y * vec2(0.83, -0.61); float mott = texture2D(uDetail, mq / 2.7).r, fine = texture2D(uDetail, mq / 0.63).r;
          float sootK = clamp(vTorn.y * (0.55 + 0.9 * mott) + smoothstep(0.35, 0.0, rim) * 0.6 + (uRip.w > 0.0 ? smoothstep(uRip.w + 9.0, uRip.w + 1.0, length(vLP - uRip.xyz) + mott * 4.0 - 2.0) : 0.0), 0.0, 1.0);
          base = mix(base, vec3(0.022, 0.02, 0.019), sootK * 0.9); gRough = mix(gRough, 0.93, sootK); gMetal *= 1.0 - sootK;
          if (!gl_FrontFacing && vTorn.w < 0.99) { base *= 0.4; gRough = 0.8; gSky *= 0.3; }
          float up = gl_FrontFacing ? smoothstep(0.35, 0.8, vLN.y) : 0.0, lie = smoothstep(0.78 - uCover.w * 0.75, 1.0 - uCover.w * 0.7, mott * 0.65 + fine * 0.35 + 0.12) * up * smoothstep(0.35, 0.9, vTorn.w);
          float film = uCover.w * 0.35 * (0.4 + 0.6 * mott) * vTorn.w * (gl_FrontFacing ? 1.0 : 0.3);
          base = mix(base, uCover.rgb * (0.8 + 0.4 * fine), max(lie * 0.95, film * 0.6)); gRough = mix(gRough, 0.94, max(lie, film * 0.5)); gMetal *= 1.0 - lie;
          if (uWx.x + uWx.z > 0.0) { float out_ = smoothstep(0.35, 0.9, vTorn.w); base *= 1.0 - 0.3 * uWx.x * out_; gRough = mix(gRough, 0.32, uWx.x * 0.7 * out_ * (0.35 + 0.65 * up)); float sn = uWx.z * up * out_ * smoothstep(1.0 - uWx.z, 1.3 - uWx.z, 0.35 + mott * 0.6 + fine * 0.25); base = mix(base, uWxCoat * (0.9 + 0.2 * fine), sn); gRough = mix(gRough, 0.9, sn); gMetal *= 1.0 - sn; }
          float ember = uHeat * (exp(-rim * 15.0) * (0.35 + 0.9 * fine) + sootK * smoothstep(0.62, 0.8, fine) * smoothstep(0.5, 0.75, texture2D(uDetail, mq.yx / 1.9).r) * 0.1) * (0.75 + 0.25 * sin(uTime * 3.1 + vLP.x * 2.0 + vLP.z * 1.7));
          gEmit += vec3(1.0, 0.2, 0.03) * ember * 5.0 + vec3(1.0, 0.6, 0.2) * ember * ember * 3.0;
        }
        diffuseColor.rgb = base;`)
      // A sliver of a far crate now and then works out as no number at all, and the bloom makes a black star of it.
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (!(gl_FragColor.r + gl_FragColor.g + gl_FragColor.b < 6e4)) gl_FragColor.rgb = vec3(0.02);');
  };
  mat.customProgramCacheKey = () => 'open-torn';
  return mat;
}

// ---- Drawing helpers

/** A soft sheet over a grid, seen from both sides. */
export function cloth(k: Kit, nu: number, nv: number, f: (u: number, v: number) => P3) {
  const at = k.nv, e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e));
    const x: P3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y: P3 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    k.vert(...p, x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0], u * 2, v * 2);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at + j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1; k.face(a, b, c); k.face(a, c, d); }
}
const guy = (k: Kit, a: P3, b: P3) => { k.mat([0.32, 0.28, 0.2]).rod(a, b, 0.012, 3); k.mat([0.2, 0.2, 0.2]).rod([b[0], b[1] - 0.3, b[2]], [b[0] + (b[0] - a[0]) * 0.04, b[1] + 0.12, b[2] + (b[2] - a[2]) * 0.04], 0.018, 4); };

/** Colours one lot of people brought with them. */
export interface Look { cloth: Rgb[]; paint: Rgb[]; trim: Rgb; steel: Rgb; dark: Rgb; light: Rgb; /** Ground, for whatever is made of it. */ earth: Rgb; rock: Rgb; /** 0 new to 1 been here for years. */ worn: number }
const CLOTHS: readonly Rgb[][] = [[[0.3, 0.22, 0.12], [0.2, 0.14, 0.08], [0.34, 0.13, 0.06]], [[0.12, 0.16, 0.1], [0.2, 0.2, 0.12], [0.08, 0.1, 0.08]], [[0.1, 0.15, 0.2], [0.24, 0.24, 0.23], [0.3, 0.16, 0.05]], [[0.26, 0.07, 0.05], [0.12, 0.1, 0.1], [0.3, 0.26, 0.2]], [[0.36, 0.33, 0.27], [0.08, 0.17, 0.17], [0.33, 0.22, 0.05]], [[0.17, 0.1, 0.18], [0.28, 0.2, 0.15], [0.09, 0.09, 0.12]]];
const PAINTS: readonly Rgb[] = [[0.24, 0.085, 0.05], [0.075, 0.115, 0.15], [0.26, 0.21, 0.12], [0.12, 0.15, 0.12], [0.27, 0.265, 0.25], [0.15, 0.08, 0.055], [0.3, 0.16, 0.03], [0.09, 0.095, 0.1]];
export function lookOf(seed: number, earth: Rgb, rock: Rgb, o: Partial<Look> = {}): Look {
  const r = new Rng(seed ^ 0x100c), c = r.pick(CLOTHS), i = r.int(0, PAINTS.length - 1);
  return { cloth: c.map((q) => { const v = r.range(0.85, 1.2); return [q[0] * v, q[1] * v, q[2] * v] as Rgb; }), paint: [PAINTS[i]!, PAINTS[(i + 3) % PAINTS.length]!, PAINTS[(i + 5) % PAINTS.length]!], trim: r.pick([[0.42, 0.16, 0.03], [0.38, 0.3, 0.05], [0.3, 0.05, 0.03], [0.08, 0.25, 0.27]] as Rgb[]), steel: [0.24, 0.235, 0.23], dark: [0.05, 0.05, 0.055], light: [1, 0.72, 0.4], earth, rock, worn: r.range(0.2, 0.8), ...o };
}

export interface Draw { k: Kit; rng: Rng; L: Look; lamps: Lamp[]; sparks: Spark[]; p: Prop; /** Height of the ground here, over the prop's own middle. */ g(x: number, z: number): number; /** Where the floor of a building is, over the same. */ floor: number; power: boolean; stretch: number }
const WARM: Rgb = [1, 0.7, 0.38], COOL: Rgb = [0.75, 0.9, 1], WOOD: Rgb = [0.2, 0.125, 0.07];

function bulb(d: Draw, x: number, y: number, z: number, o: { c?: Rgb; p?: number; r?: number; s?: number; far?: boolean } = {}) {
  const c = o.c ?? d.L.light, p = o.p ?? 2.2;
  d.k.glow(c, 7).ball(x, y, z, o.s ?? 0.07, 8);
  d.lamps.push({ x, y: y - 0.1, z, c, p, r: o.r ?? 7, far: o.far ?? true });
  d.sparks.push({ x, y, z, s: 0.5, c: [c[0] * 1.4, c[1] * 1.4, c[2] * 1.4], k: 0 });
}
/** A box with rims, a lid and something to hold it by. */
function box(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, col: Rgb, L: Look, seed: number, lid = 0) {
  k.mat(col, K.metal, seed).box(x, y + 0.04, z, w - 0.05, h - 0.06, d - 0.05, 0.02);
  k.mat(L.steel, K.metal, seed + 1);
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(x + s * (w / 2 - 0.035), y, z + t * (d / 2 - 0.035), 0.07, h, 0.07, 0.012);
  for (const t of [-1, 1]) { k.box(x, y, z + t * (d / 2 - 0.03), w - 0.1, 0.06, 0.05); k.box(x, y + h * 0.45, z + t * (d / 2 - 0.02), w - 0.12, 0.05, 0.04); }
  k.at(x, y + h - 0.02, z - d / 2, () => { k.mat(col, K.metal, seed + 2).box(0, 0, d / 2, w, 0.07, d, 0.02); k.mat(L.dark).box(0, -0.06, d + 0.005, 0.16, 0.1, 0.03, 0.01); }, 0, -lid);
  k.mat(L.dark); for (const s of [-1, 1]) k.box(x + s * (w / 2 + 0.01), y + h * 0.62, z, 0.03, 0.04, 0.2, 0.01);
}
const barrel = (k: Kit, x: number, y: number, z: number, col: Rgb, seed: number) => k.at(x, y, z, () => { k.mat(col, K.metal, seed).lathe([[0, 0], [0.29, 0], [0.3, 0.03], [0.285, 0.05], [0.285, 0.29], [0.3, 0.3], [0.3, 0.33], [0.285, 0.34], [0.285, 0.58], [0.3, 0.59], [0.3, 0.62], [0.285, 0.63], [0.285, 0.87], [0.3, 0.88], [0.3, 0.92], [0.27, 0.9], [0, 0.9]], 14, { crease: 0.4 }); });
const sack = (k: Kit, x: number, y: number, z: number, col: Rgb, r: number, ry: number) => k.at(x, y, z, () => { k.mat(col, K.leaf); cloth(k, 10, 6, (u, v) => { const a = u * TAU, b = v * Math.PI, e = 0.75, c = Math.cos(a), s = Math.sin(a), q = Math.sin(b); return [Math.sign(c) * Math.pow(Math.abs(c), e) * q * r * 1.5, r * 0.62 - Math.cos(b) * r * 0.62, -Math.sign(s) * Math.pow(Math.abs(s), e) * q * r]; }); }, ry);

/** One thing, standing on the ground at 0 0 0 and looking along +z. */
const MAKE: Record<PropKind, (d: Draw) => void> = {
  fire({ k, rng, L, lamps }) {
    k.mat([0.03, 0.028, 0.026], K.leaf).at(0, 0.03, 0, () => k.lathe([[0.85, -0.05], [0.6, 0.03], [0, 0.05]], 14));
    k.mat(L.rock, K.leaf);
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + rng.range(-0.1, 0.1), r = rng.range(0.11, 0.18); k.at(Math.cos(a) * 0.72, r * 0.45, Math.sin(a) * 0.72, () => k.ball(0, 0, 0, r, 7, r * 0.8), rng.range(0, 6), rng.range(-0.4, 0.4)); }
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + rng.range(-0.3, 0.3); k.mat([0.05, 0.035, 0.028], K.leaf).rod([Math.cos(a) * 0.52, 0.06, Math.sin(a) * 0.52], [Math.cos(a) * -0.06, 0.4 + rng.next() * 0.14, Math.sin(a) * -0.06], 0.05, 6, 0.035, true); }
    k.glow([1, 0.26, 0.05], 2.4).lathe([[0.34, 0.05], [0.2, 0.13], [0, 0.16]], 9);
    // A pot, because somebody is always hoping.
    k.mat(L.dark).rod([-0.62, 0, 0.1], [-0.55, 1.05, 0.05], 0.02, 5); k.rod([0.62, 0, -0.1], [0.55, 1.05, -0.05], 0.02, 5); k.rod([-0.6, 1.02, 0.05], [0.6, 1.02, -0.05], 0.018, 5);
    k.rod([0, 0.86, 0], [0, 1.02, 0], 0.008, 4); k.mat([0.07, 0.07, 0.075]).at(0, 0.66, 0, () => k.lathe([[0, 0], [0.13, 0.01], [0.155, 0.08], [0.14, 0.2], [0.15, 0.21], [0.12, 0.2], [0, 0.17]], 12));
    lamps.push({ x: 0, y: 0.75, z: 0, c: [1, 0.48, 0.16], p: 11, r: 15, far: true });
  },
  heater({ k, L, lamps, sparks }) {
    k.mat(L.paint[1]!, K.metal, 1).lathe([[0, 0], [0.4, 0], [0.42, 0.05], [0.36, 0.1], [0.36, 0.3], [0.4, 0.33]], 14);
    for (let i = 0; i < 5; i++) k.glow([1, 0.3, 0.07], 5).at(0, 0.38 + i * 0.12, 0, () => k.lathe([[0.27, 0], [0.31, 0.03], [0.27, 0.06], [0.24, 0.03], [0.27, 0]], 16));
    k.mat(L.steel); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.rod([Math.cos(a) * 0.38, 0.3, Math.sin(a) * 0.38], [Math.cos(a) * 0.38, 1.02, Math.sin(a) * 0.38], 0.014, 5); }
    k.mat(L.dark).at(0, 1, 0, () => k.lathe([[0, 0], [0.42, 0], [0.42, 0.04], [0.2, 0.14], [0, 0.15]], 14));
    lamps.push({ x: 0, y: 0.8, z: 0, c: [1, 0.42, 0.14], p: 8, r: 13, far: true }); sparks.push({ x: 0, y: 0.65, z: 0, s: 1.1, c: [1.2, 0.4, 0.1], k: 0 });
  },
  bench({ k, rng, L }) {
    if (rng.chance(0.5)) { k.mat(rng.chance(0.5) ? WOOD : L.paint[0]!, K.metal, 3).box(0, 0.38, 0, 1.8, 0.07, 0.36, 0.015); k.mat(L.steel); for (const s of [-1, 1]) k.box(s * 0.65, -0.25, 0, 0.1, 0.63, 0.3, 0.02); }
    else for (const [x, c] of [[-0.55, 0], [0.5, 1]] as const) box(k, x, -0.05, rng.range(-0.05, 0.05), 0.75, 0.5, 0.42, L.paint[c]!, L, rng.next() * 9);
  },
  ridge(d) {
    const { k, L, rng, g } = d, [w, l] = SIZE.ridge, H = 1.72, c = rng.pick(L.cloth), open = rng.range(0.25, 0.75);
    // Two sides that sag, a back, and a front with a flap thrown back.
    for (const s of [-1, 1]) { k.mat(c, K.leaf, 1); cloth(k, 7, 8, (u, v) => { const z = lerp(-l, l, v) * s, e = 4 * v * (1 - v); return [s * lerp(0.02, w + 0.1, u) * 1, lerp(H - e * 0.07, Math.min(0.02, g(s * w, z)) - 0.05, u) - 0.09 * Math.sin(u * Math.PI) - 0.05 * e * Math.sin(u * Math.PI), z]; }); }
    k.mat([c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], K.leaf); k.tri([w, -0.1, -l + 0.02], [-w, -0.1, -l + 0.02], [0, H - 0.02, -l + 0.02]);
    for (const s of [-1, 1]) cloth(k, 4, 5, (u, v) => { const o = s < 0 ? open : 0.04; return [s * lerp(w * (1 - v), Math.max(0.03, w * o * (1 - v)), u), lerp(-0.08, H - 0.03, v), l - 0.02 + u * o * 0.25 * (1 - v)]; });
    k.mat(L.steel); for (const s of [-1, 1]) k.rod([0, -0.1, s * (l - 0.05)], [0, H + 0.1, s * (l - 0.05)], 0.022, 6);
    k.mat(L.dark).bar([0, H, -l], [0, H, l], 0.035);
    for (const s of [-1, 1]) { guy(k, [0, H, s * l], [0, g(0, s * (l + 1.2)), s * (l + 1.2)]); for (const t of [-0.6, 0.6]) guy(k, [s * w * 0.75, H * 0.26, t * l], [s * (w + 0.65), g(s * (w + 0.65), t * l), t * l]); }
    k.mat(L.cloth[1]!, K.leaf).box(rng.range(-0.3, 0.3), 0.02, -0.1, 0.62, 0.09, 1.9, 0.03); sack(k, 0.2, 0.05, -1.35, L.cloth[2]!, 0.2, 0.4);
    if (d.power && rng.chance(0.5)) bulb(d, 0, H - 0.25, 0.5, { p: 1.1, r: 4.5, s: 0.045, far: false });
  },
  dome(d) {
    const { k, L, rng, g } = d, R = SIZE.dome[0], H = 1.5, c = rng.pick(L.cloth), gap = 0.36, prof = (v: number): [number, number] => [R * Math.cos(v * Math.PI * 0.5) ** 0.8, H * Math.sin(v * Math.PI * 0.5) ** 0.9];
    k.mat(c, K.leaf, 2); cloth(k, 26, 8, (u, v) => { const a = Math.PI / 2 + gap + u * (TAU - gap * 2), [r, y] = prof(v), s = 1 - 0.035 * Math.abs(Math.sin(a * 3)) * Math.sin(v * Math.PI); return [Math.cos(a) * r * s, v ? y : Math.min(0, g(Math.cos(a) * r, Math.sin(a) * r)) - 0.08, Math.sin(a) * r * s]; });
    k.mat(L.cloth[1]!, K.leaf); cloth(k, 6, 6, (u, v) => { const a = Math.PI / 2 - gap + u * gap * 2, [r, y] = prof(lerp(0.52, 0.98, v)); return [Math.cos(a) * r, y, Math.sin(a) * r + 0.01]; });
    k.mat(L.steel); for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + gap + (i / 5) * (TAU - gap * 2); let q: P3 | null = null; for (let j = 0; j <= 7; j++) { const [r, y] = prof(j / 7), p: P3 = [Math.cos(a) * (r + 0.02), y + 0.01, Math.sin(a) * (r + 0.02)]; if (q) k.rod(q, p, 0.02, 5); q = p; } }
    k.mat(L.cloth[2]!, K.leaf).box(-0.35, 0.02, -0.4, 0.65, 0.1, 1.85, 0.03);
    if (d.power) bulb(d, 0.2, 1.05, -0.2, { p: 1.2, r: 4.5, s: 0.05, far: false });
  },
  marquee(d) {
    const { k, L, rng, g } = d, [w, l] = SIZE.marquee, E = 2.1, H = 3.1, c = L.cloth[0]!, c2 = L.cloth[1]!;
    const roof = (x: number, z: number) => { const u = Math.abs(x) / w, v = Math.abs(z) / l; return lerp(H, E, Math.pow(u, 0.86)) - 0.16 * Math.sin(u * Math.PI) * (1 - v * v) - 0.1 * (1 - Math.abs(Math.cos(v * Math.PI))) * (1 - u); };
    k.mat(c, K.leaf, 3); for (const s of [-1, 1]) cloth(k, 8, 14, (u, v) => { const x = s * u * (w + 0.14), z = s * lerp(-l - 0.12, l + 0.45, s > 0 ? v : 1 - v); return [x, roof(x, clamp(z, -l, l)), s > 0 ? z : -z]; });
    // A valance along the eaves, in the other colour.
    k.mat(c2, K.leaf); for (const s of [-1, 1]) cloth(k, 22, 1, (u, v) => [s * (w + 0.14), E - v * (0.24 + 0.05 * Math.cos(u * 22 * Math.PI)), lerp(-l - 0.1, l + 0.42, u)]);
    k.mat([c[0] * 0.85, c[1] * 0.85, c[2] * 0.85], K.leaf, 4);
    for (const s of [-1, 1]) cloth(k, 16, 5, (u, v) => { const z = lerp(-l, l, u); return [s * (w - 0.1 + 0.05 * Math.sin(u * 26) * (1 - v)), lerp(Math.min(-0.05, g(s * w, z) - 0.08), E + 0.02, v), z]; });
    cloth(k, 14, 6, (u, v) => { const x = lerp(-w, w, u); return [x, lerp(Math.min(-0.05, g(x, -l) - 0.08), roof(x, -l) - 0.02, v), -l + 0.12 + 0.05 * Math.sin(u * 21) * (1 - v)]; });
    k.mat(L.steel); for (const s of [-1, 1]) { for (const z of [-l, -l / 3, l / 3, l]) k.rod([s * w, Math.min(-0.1, g(s * w, z)), z], [s * w, E, z], 0.035, 6); for (const z of [-l, 0, l]) guy(k, [s * (w + 0.1), E, z], [s * (w + 1.5), g(s * (w + 1.5), z), z]); }
    for (const z of [-l + 0.2, l - 0.1]) k.rod([0, -0.1, z], [0, H + 0.02, z], 0.045, 8); k.bar([0, H - 0.05, -l], [0, H - 0.05, l], 0.06);
    // Curtains tied back either side of the way in.
    k.mat(c2, K.leaf); for (const s of [-1, 1]) cloth(k, 7, 6, (u, v) => { const n = 1 - 0.55 * Math.sin(Math.min(1, v * 1.6) * Math.PI * 0.5) * (v < 0.6 ? 1 : (1 - v) / 0.4 * 0.9 + 0.1); return [s * (w - u * 0.95 * n), lerp(-0.05, E + 0.1, v), l - 0.05 + 0.07 * Math.sin(u * 14)]; });
    // Rugs, a couple of chairs that were somebody else's.
    k.mat(rng.pick([[0.24, 0.05, 0.04], [0.06, 0.1, 0.17], [0.2, 0.13, 0.04]] as Rgb[]), K.leaf, 6).box(0.1, 0.015, 0.4, 3.2, 0.02, 3.6);
    k.mat(L.paint[2]!, K.metal, 5); const cx = rng.range(-0.4, 0.4); k.box(cx, 0.42, -1.6, 0.72, 0.1, 0.62, 0.03); k.box(cx, 0.5, -1.94, 0.76, 0.85, 0.09, 0.03); for (const s of [-1, 1]) { k.box(cx + s * 0.37, 0.05, -1.62, 0.08, 0.72, 0.62, 0.02); }
    bulb(d, 0, H - 0.55, -0.6, { p: 4.5, r: 8.5 }); bulb(d, 0, H - 0.7, l - 0.4, { p: 2.5, r: 8 });
  },
  lean(d) {
    const { k, L, rng, g } = d, [w] = SIZE.lean, c = rng.pick(L.cloth), dz = 2.3;
    k.mat(c, K.leaf, 5); cloth(k, 10, 7, (u, v) => { const x = lerp(-w, w, u), z = lerp(-0.7, dz, v); return [x, lerp(0, 2.02, Math.pow(v, 0.62)) + (v < 0.01 ? g(x, z) - 0.06 : 0.02) - 0.14 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI), z]; });
    k.mat(WOOD, K.leaf); for (const s of [-1, 1]) { k.rod([s * w, g(s * w, dz) - 0.2, dz], [s * w, 2.12, dz - 0.03], 0.04, 6); guy(k, [s * w, 2.05, dz], [s * (w + 0.5), g(s * (w + 0.5), dz + 1.3), dz + 1.3]); }
    k.rod([-w, 2.04, dz], [w, 2.04, dz], 0.03, 6);
    k.mat(L.cloth[2]!, K.leaf).box(0.6, 0.02, 0.75, 0.62, 0.08, 1.8, 0.03); box(k, -0.9, 0, 0.35, 0.7, 0.5, 0.45, rng.pick(L.paint), L, 4);
    if (d.power && rng.chance(0.6)) bulb(d, 0, 1.75, dz - 0.4, { p: 1.4, r: 5, s: 0.045 });
  },
  hab(d) {
    const { k, L, rng, g } = d, [w, l] = SIZE.hab, H = 2.5, c = rng.pick([L.paint[2]!, L.paint[0]!, [0.4, 0.38, 0.34] as Rgb]), lo = Math.min(-0.1, g(w, l), g(-w, l), g(w, -l), g(-w, -l)) - 0.1;
    const arc = (t: number, r = 1): [number, number] => [Math.cos(t * Math.PI) * w * r, Math.pow(Math.sin(t * Math.PI), 0.72) * H * r];
    k.mat(c, K.box, rng.next() * 9); cloth(k, 18, 1, (u, v) => { const [x, y] = arc(u); return [x, y || lo, lerp(-l, l, v)]; });
    k.mat(L.steel); for (const z of [-l, -l / 3, l / 3, l]) { let q: P3 | null = null; for (let i = 0; i <= 14; i++) { const [x, y] = arc(i / 14, 1.015), p: P3 = [x, i % 14 ? y : lo, z]; if (q) k.bar(q, p, 0.09, 0.09); q = p; } }
    for (const s of [-1, 1]) { k.mat([c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], K.wall, 4); for (let i = 0; i < 14; i++) { const [a, b] = arc(i / 14), [e, f] = arc((i + 1) / 14); if (s > 0) k.quad([a, lo, l], [a, b, l], [e, f, l], [e, lo, l]); else k.quad([a, lo, -l], [e, lo, -l], [e, f, -l], [a, b, -l]); } }
    k.mat(L.dark).box(0, 0, l, 1.06, 2.02, 0.1, 0.03); k.mat(L.trim, K.metal, 2).box(0, 0.05, l + 0.02, 0.9, 1.9, 0.09, 0.03); k.mat(L.steel).box(0.3, 0.95, l + 0.08, 0.05, 0.2, 0.05, 0.01);
    k.mat(L.steel, K.deck).box(0, lo, l + 0.55, 1.2, -lo + 0.02, 1);
    for (const s of [-1, 1]) for (const z of [-1.2, 0.9]) { const [x, y] = arc(s > 0 ? 0.13 : 0.87, 1.01); k.at(x, y, z, () => { k.mat(L.dark).box(0, -0.25, 0, 0.08, 0.5, 0.74, 0.02); if (d.power) k.glow(L.light, 1.6); else k.mat(L.dark, K.glass); k.box(s * 0.025, -0.18, 0, 0.06, 0.36, 0.6); }); }
    if (d.power) bulb(d, 0, 2.25, l + 0.18, { p: 2.2, r: 7 });
    k.mat(L.steel).at(rng.range(-0.4, 0.4), H - 0.05, -l * 0.5, () => { k.lathe([[0.12, 0], [0.12, 0.5], [0.2, 0.52], [0, 0.66]], 10); });
  },
  stack({ k, rng, L }) {
    const n = rng.int(0, 2), c = () => rng.pick(L.paint);
    box(k, -0.66, -0.1, 0, 1.24, 0.84, 1.2, c(), L, 1); box(k, 0.64, -0.1, 0.06, 1.18, 0.84, 1.1, c(), L, 2);
    if (n > 0) k.at(-0.4, 0.74, 0, () => box(k, 0, 0, 0, 1.1, 0.6, 0.9, c(), L, 3), rng.range(-0.3, 0.3)); if (n > 1) k.at(0.7, 0.74, 0, () => box(k, 0, 0, 0, 0.7, 0.42, 0.55, c(), L, 4), rng.range(-0.6, 0.6)); else sack(k, 0.72, 0.72, 0.1, L.cloth[1]!, 0.27, rng.next() * 3);
    if (rng.chance(0.4)) { k.mat(L.cloth[2]!, K.leaf); cloth(k, 8, 6, (u, v) => { const x = lerp(-1.3, 0.1, u), z = lerp(-0.75, 0.75, v), e = Math.max(0, Math.abs(z) - 0.5) + Math.max(0, -x - 1.05); return [x, (n > 0 && x > -1 && Math.abs(z) < 0.5 ? 1.38 : 0.8) - e * 1.5, z]; }); }
  },
  crate({ k, L, rng, p }) { const c = p.n % 2 ? L.trim : L.paint[0]!; box(k, 0, 0, 0, 1.18, 0.6, 0.76, c, L, rng.next() * 9); k.mat(L.dark).box(0, 0.3, 0.385, 0.26, 0.16, 0.03, 0.01); k.glow([0.3, 0.9, 1], 1.8).box(0, 0.4, 0.402, 0.16, 0.02, 0.01); },
  barrels({ k, rng, L }) { const c = rng.pick(L.paint); barrel(k, -0.4, -0.02, 0.1, c, 1); barrel(k, 0.28, -0.02, 0.3, rng.chance(0.6) ? c : L.trim, 2); if (rng.chance(0.7)) barrel(k, 0.12, -0.02, -0.36, L.paint[1]!, 3); if (rng.chance(0.35)) k.at(-0.3, 0.3, -0.62, () => barrel(k, 0, -0.45, 0, c, 4), 0.3, 0, Math.PI / 2); },
  barrier({ k, rng, L, g }) {
    const kind = rng.int(0, 2), [w] = SIZE.barrier;
    if (kind === 0) for (let r = 0; r < 4; r++) for (let i = 0; i < 5 - (r % 2); i++) sack(k, lerp(-w + 0.28, w - 0.28, (i + (r % 2) * 0.5) / 4), r * 0.235 + (r ? 0 : g(lerp(-w, w, i / 4), 0) * 0.6) - 0.03, rng.range(-0.04, 0.04), rng.chance(0.2) ? L.cloth[1]! : [L.earth[0] * 0.5 + 0.12, L.earth[1] * 0.5 + 0.1, L.earth[2] * 0.5 + 0.07], 0.23, rng.range(-0.12, 0.12));
    else if (kind === 1) { k.mat(L.paint[0]!, K.metal, 2).loft([-w, w].map((x) => [[x, -0.3, 0.3], [x, 0.12, 0.3], [x, 0.34, 0.14], [x, 1.02, 0.1], [x, 1.02, -0.1], [x, 0.34, -0.14], [x, 0.12, -0.3], [x, -0.3, -0.3]] as P3[]), { crease: 0.2 }); k.mat([0.5, 0.3, 0.03], K.hazard).box(0, 0.78, 0, w * 1.96, 0.16, 0.24); }
    else { k.mat(L.steel, K.hull, rng.next() * 9); k.fine = 2.2; k.at(0, -0.1, 0, () => { k.box(-0.62, 0, 0, 1.4, 1.12, 0.09, 0.03); k.at(0.66, 0, 0.05, () => k.box(0, 0, 0, 1.3, 1.02, 0.08, 0.03), 0, 0, -0.05); }, 0, -0.1); k.fine = 1; k.mat(L.dark); for (const s of [-1, 0, 1]) k.bar([s * 1.05, 0.85, -0.1], [s * 1.05, g(s, -0.85) - 0.1, -0.85], 0.07); }
  },
  scrapwall({ k, rng, L, g }) {
    const [w] = SIZE.scrapwall; k.fine = 2;
    let x = -w; while (x < w - 0.3) { const s = Math.min(rng.range(0.75, 1.5), w - x), h = rng.range(1.75, 2.5); k.mat(rng.pick([...L.paint, L.steel, L.steel]), rng.pick([K.hull, K.hull, K.box, K.metal]), rng.next() * 9); k.at(x + s / 2, Math.min(g(x, 0), 0) - 0.15, rng.range(-0.05, 0.05), () => k.box(0, 0, 0, s + 0.08, h, 0.07, 0.015), rng.range(-0.04, 0.04), rng.range(-0.05, 0.05), rng.range(-0.035, 0.035)); x += s; }
    k.fine = 1; k.mat(L.dark); for (const u of [-w + 0.1, 0, w - 0.1]) { k.bar([u, g(u, 0) - 0.3, -0.1], [u, 2.35, -0.1], 0.1); k.bar([u, 1.7, -0.12], [u, g(u, -1.1) - 0.1, -1.1], 0.07); } k.bar([-w, 1.55, -0.14], [w, 1.5, -0.14], 0.08);
    if (rng.chance(0.5)) for (let i = 0; i < 7; i++) { const a = lerp(-w, w, (i + 0.5) / 7); k.rod([a, 2.1, -0.05], [a + rng.range(-0.1, 0.1), rng.range(2.6, 2.95), 0.12], 0.018, 4, 0.004); }
  },
  tower(d) {
    const { k, L, g } = d, h = 4, w = 1.25;
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.mat(L.steel).truss([s * (w + 0.18), g(s * w, t * w) - 0.3, t * (w + 0.18)], [s * w, h, t * w], 0.2, 0.045);
    k.mat(L.dark); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q, i, l) => [q, l[(i + 1) % 4]!] as const)) { k.rod([a![0]! * 1.4, 0.5, a![1]! * 1.4], [b[0]! * w, 3.6, b[1]! * w], 0.022, 4); k.rod([b[0]! * 1.4, 0.5, b[1]! * 1.4], [a![0]! * w, 3.6, a![1]! * w], 0.022, 4); }
    k.mat(WOOD, K.deck).box(0, h - 0.12, 0, 3, 0.12, 3, 0.02);
    k.fine = 2; for (const [x, z, a, b, i] of [[0, -1.46, 3, 0.07, 0], [-1.46, 0, 0.07, 3, 1], [1.46, 0, 0.07, 3, 2]] as const) k.mat(L.paint[i]!, K.hull, i + 2).box(x, h, z, a, 1.02, b, 0.02); k.fine = 1;
    k.mat(L.steel); for (const s of [-1, 1]) for (const t of [-1, 1]) k.rod([s * 1.38, h, t * 1.38], [s * 1.38, h + 2.35, t * 1.38], 0.035, 5);
    k.mat(L.cloth[0]!, K.leaf); cloth(k, 8, 8, (u, v) => [lerp(-1.75, 1.75, u), h + 2.62 - 0.35 * (Math.abs(u - 0.5) + Math.abs(v - 0.5)) * 1.4 - 0.12 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), lerp(1.75, -1.75, v)]);
    k.mat(L.steel); for (const s of [-0.24, 0.24]) k.rod([s, g(0, 1.9) - 0.1, 2], [s, h + 0.7, 1.5], 0.022, 5); for (let i = 0; i < 13; i++) { const t = (i + 0.5) / 13; k.rod([-0.24, lerp(0, h + 0.4, t), lerp(2, 1.52, t)], [0.24, lerp(0, h + 0.4, t), lerp(2, 1.52, t)], 0.015, 4); }
    k.at(0.9, h + 1.05, -1.4, () => { k.mat(L.dark).at(0, 0, 0, () => k.lathe([[0, -0.18], [0.12, -0.16], [0.2, 0.12], [0.22, 0.13], [0.19, 0.11]], 14), 0, -Math.PI / 2 - 0.35); k.glow(COOL, 9).at(0, -0.02, -0.08, () => k.lathe([[0.18, 0], [0, 0.01]], 14), 0, -Math.PI / 2 - 0.35); });
    d.lamps.push({ x: 0.9, y: h + 0.9, z: -2, c: COOL, p: 6, r: 16, far: true }); d.sparks.push({ x: 0.9, y: h + 1, z: -1.6, s: 1.8, c: [1.6, 1.9, 2.1], k: 0 }); bulb(d, 0, h + 2.1, 0, { p: 1.5, r: 5, s: 0.045, far: false });
  },
  table({ k, rng, L }) {
    k.mat(WOOD, K.metal, 5).box(0, 0.74, 0, 2, 0.06, 1, 0.015); k.mat(L.steel); for (const s of [-1, 1]) { k.bar([s * 0.85, 0, -0.4], [s * 0.7, 0.75, 0.4], 0.05); k.bar([s * 0.85, 0, 0.4], [s * 0.7, 0.75, -0.4], 0.05); }
    k.mat([0.42, 0.39, 0.3], K.leaf).at(-0.2, 0.802, 0.02, () => k.box(0, 0, 0, 0.9, 0.006, 0.62), 0.12); k.glow([0.2, 0.8, 1], 0.9).at(0.62, 0.86, -0.1, () => k.box(0, 0, 0, 0.42, 0.28, 0.02), -0.4, -0.35); k.mat(L.dark).at(0.62, 0.8, -0.13, () => k.box(0, 0, 0, 0.48, 0.34, 0.02), -0.4, -0.35);
    for (let i = 0; i < 4; i++) k.mat(rng.pick([...L.paint, [0.35, 0.33, 0.3] as Rgb])).at(rng.range(-0.85, 0.35), 0.8, rng.range(-0.4, 0.4), () => k.lathe([[0, 0], [0.04, 0], [0.045, 0.09], [0.037, 0.088], [0.034, 0.02], [0, 0.02]], 9));
  },
  rack({ k, L, g }) {
    k.mat(L.steel); for (const s of [-1, 1]) { k.bar([s * 0.85, g(s, -0.2) - 0.1, -0.28], [s * 0.85, 1.35, 0], 0.05); k.bar([s * 0.85, g(s, 0.2) - 0.1, 0.28], [s * 0.85, 1.35, 0], 0.05); } k.bar([-0.9, 1.2, 0.04], [0.9, 1.2, 0.04], 0.05); k.bar([-0.9, 0.25, 0.2], [0.9, 0.25, 0.2], 0.05);
    for (let i = 0; i < 4; i++) { const x = -0.6 + i * 0.4; k.mat(L.dark).at(x, 0.28, 0.22, () => { k.box(0, 0, 0, 0.05, 0.42, 0.12, 0.015); k.box(0, 0.4, 0.01, 0.06, 0.34, 0.09, 0.015); k.rod([0, 0.72, 0.01], [0, 1.15, 0.01], 0.016, 6); k.mat(L.trim).box(0, 0.5, 0.06, 0.03, 0.12, 0.05); }, 0, -0.16); }
  },
  mast(d) {
    const { k, L, g } = d, H = 9;
    k.mat(L.steel).truss([0, g(0, 0) - 0.3, 0], [0, H, 0], 0.34, 0.035); k.mat(L.dark); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4, x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.2; k.rod([0, H * 0.72, 0], [x, g(x, z), z], 0.01, 3); }
    k.mat(L.paint[2]!).box(0, 0.6, 0.3, 0.5, 0.7, 0.28, 0.03); k.glow([0.3, 1, 0.5], 2).box(0.12, 1.1, 0.445, 0.05, 0.05, 0.01);
    for (const [y, r] of [[H * 0.8, 0.2], [H * 0.62, 0.6]] as const) k.at(0.24, y, 0, () => { k.mat([0.4, 0.39, 0.37]).lathe([[0, -0.05], [r * 0.4, 0.02], [r + 0.12, 0.2], [r + 0.13, 0.21], [r * 0.4, 0.04], [0, -0.02]], 14); }, d.p.seed % 6, 0, -1.35);
    k.mat(L.dark); for (const s of [-1, 1]) k.rod([s * 0.5, H - 0.6, 0], [s * 0.5, H + 0.7, 0], 0.014, 4); k.rod([-0.5, H - 0.3, 0], [0.5, H - 0.3, 0], 0.02, 4); k.rod([0, H, 0], [0, H + 1.4, 0], 0.012, 4);
    d.sparks.push({ x: 0, y: H + 1.42, z: 0, s: 1.6, c: [2.4, 0.2, 0.1], k: 1.3 });
    // The horn that wakes everybody up.
    k.mat(L.trim).at(0, 3.3, 0.2, () => k.lathe([[0.05, 0], [0.07, 0.16], [0.2, 0.38], [0.21, 0.38], [0.06, 0.15], [0, 0.1]], 12), 0, Math.PI / 2 - 0.1);
  },
  genny({ k, L, rng, sparks, power }) {
    k.mat(L.dark).box(0, -0.1, 0, 2, 0.2, 1.1, 0.03); k.mat(L.trim, K.metal, 3).box(-0.2, 0.1, 0, 1.4, 0.82, 0.95, 0.05); k.mat(L.dark, K.radiator); k.fine = 6; k.box(-0.2, 0.24, 0, 1.0, 0.5, 0.97); k.fine = 1;
    k.mat(L.steel).at(0.74, 0.1, 0, () => k.lathe([[0, 0], [0.3, 0], [0.3, 0.72], [0.2, 0.82], [0, 0.84]], 14)); k.rod([-0.6, 0.9, 0.2], [-0.6, 1.35, 0.2], 0.05, 8); k.rod([-0.6, 1.35, 0.2], [-0.75, 1.5, 0.2], 0.05, 8);
    k.mat(L.dark); let q: P3 = [0.2, 0.15, 0.5]; for (let i = 1; i < 7; i++) { const p: P3 = [q[0] + rng.range(-0.1, 0.5), 0.03, 0.5 + i * 0.25]; k.rod(q, p, 0.022, 5); q = p; }
    k.glow(power ? [0.3, 1, 0.4] : [1, 0.15, 0.06], 3).box(-0.5, 0.75, 0.482, 0.07, 0.05, 0.01); if (power) sparks.push({ x: -0.5, y: 0.78, z: 0.5, s: 0.25, c: [0.3, 1.2, 0.4], k: 0 });
  },
  strongbox({ k, L, sparks }) {
    k.mat([0.13, 0.135, 0.15], K.metal, 7).box(0, 0, 0, 1, 0.7, 0.72, 0.06); k.mat(L.trim, K.metal, 2); for (const s of [-1, 1]) k.box(s * 0.34, -0.01, 0, 0.09, 0.73, 0.75, 0.02);
    k.mat(L.steel).at(0, 0.38, 0.36, () => k.lathe([[0.16, 0], [0.16, 0.05], [0.12, 0.07], [0, 0.07]], 16), 0, Math.PI / 2); k.bar([-0.12, 0.38, 0.45], [0.12, 0.38, 0.45], 0.03); k.bar([0, 0.26, 0.45], [0, 0.5, 0.45], 0.03);
    k.glow([1, 0.25, 0.08], 3).box(0.24, 0.55, 0.365, 0.07, 0.04, 0.01); sparks.push({ x: 0.24, y: 0.57, z: 0.4, s: 0.3, c: [1.4, 0.35, 0.1], k: 1.2 });
  },
  cage({ k, L, g }) {
    const w = 1.05, h = 2.15; k.mat(L.dark, K.deck).box(0, Math.min(0, g(0, 0)) - 0.15, 0, w * 2 + 0.1, 0.2, w * 2 + 0.1, 0.03); k.mat(L.dark).box(0, h, 0, w * 2 + 0.1, 0.07, w * 2 + 0.1, 0.02);
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * w, 0, t * w, 0.1, h, 0.1, 0.02);
    k.mat(L.steel); for (let i = 1; i < 9; i++) { const x = lerp(-w, w, i / 9); k.rod([x, 0, -w], [x, h, -w], 0.018, 5); for (const s of [-1, 1]) k.rod([s * w, 0, x], [s * w, h, x], 0.018, 5); if (Math.abs(i - 4.5) > 2) k.rod([x, 0, w], [x, h, w], 0.018, 5); } for (const s of [-1, 1]) k.box(s * w, 1.05, 0, 0.05, 0.06, w * 2);
  },
  skiff() { /* Drawn from the real thing: see `hullOn`. */ },
  rover(d) {
    const { k, L, rng, g, sparks } = d, c = L.paint[1]!, wheel = (x: number, z: number) => k.at(x, Math.max(-0.2, Math.min(0.2, g(x, z))) + 0.46, z, () => { k.mat([0.03, 0.03, 0.032], K.leaf).lathe([[0.2, -0.17], [0.42, -0.17], [0.47, -0.1], [0.47, 0.1], [0.42, 0.17], [0.2, 0.17]], 18, { crease: 0.3 }); k.mat(L.steel).lathe([[0, -0.13], [0.22, -0.15], [0.22, 0.15], [0, 0.13]], 10); }, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) for (const z of [-1.75, 0, 1.75]) wheel(s * 1.12, z);
    k.fine = 2; k.mat(c, K.hull, 3).loft([[-2.45, 0.8, 0.55, 0.95], [-2.2, 0.95, 0.5, 1.2], [0.4, 0.95, 0.5, 1.25], [1.6, 0.92, 0.5, 1.1], [2.4, 0.75, 0.62, 0.92]].map(([z, w, a, b]) => [[-w!, a!, z!], [w!, a!, z!], [w!, b!, z!], [-w!, b!, z!]] as P3[]), { crease: 0.3 });
    k.mat(c, K.hull, 4).loft([[-0.5, 0.9, 1.22, 2], [0.55, 0.88, 1.22, 2], [1.35, 0.82, 1.15, 1.22]].map(([z, w, a, b]) => [[-w!, a!, z!], [w!, a!, z!], [w! * 0.86, b!, z!], [-w! * 0.86, b!, z!]] as P3[]), { crease: 0.3 }); k.fine = 1;
    k.mat(L.dark, K.glass).quad([-0.7, 1.32, 1.24], [0.7, 1.32, 1.24], [0.68, 1.9, 0.66], [-0.68, 1.9, 0.66]); for (const s of [-1, 1]) k.at(s * 0.86, 1.4, 0.05, () => k.box(0, 0, 0, 0.06, 0.45, 0.85, 0.02), 0, 0, s * 0.16);
    k.mat(L.steel); for (const s of [-1, 1]) { k.rod([s * 0.92, 1.2, -0.6], [s * 0.92, 1.55, -0.6], 0.025, 5); k.rod([s * 0.92, 1.55, -0.6], [s * 0.88, 1.5, -2.3], 0.025, 5); k.rod([s * 0.88, 1.5, -2.3], [s * 0.88, 1.1, -2.3], 0.025, 5); }
    box(k, -0.3, 1.2, -1.4, 0.9, 0.55, 0.8, rng.pick(L.paint), L, 3); sack(k, 0.5, 1.18, -1.7, L.cloth[1]!, 0.26, 0.5);
    for (const s of [-1, 1]) { k.mat(L.dark).box(s * 0.62, 0.72, 2.36, 0.26, 0.18, 0.12, 0.03); if (d.power) { k.glow([1, 0.9, 0.7], 5).box(s * 0.62, 0.76, 2.425, 0.18, 0.1, 0.01); sparks.push({ x: s * 0.62, y: 0.81, z: 2.5, s: 0.8, c: [1.3, 1.1, 0.8], k: 0 }); } }
  },
  lamp(d) { const { k, L, g } = d; k.mat(L.steel).rod([0, g(0, 0) - 0.3, 0], [0, 3.05, 0], 0.035, 6); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([0, 0.6, 0], [Math.cos(a) * 0.5, g(Math.cos(a) * 0.5, Math.sin(a) * 0.5), Math.sin(a) * 0.5], 0.02, 4); } k.mat(L.dark).at(0, 3, 0, () => k.lathe([[0.17, 0], [0.12, 0.1], [0.04, 0.14], [0, 0.15]], 10)); if (d.power) bulb(d, 0, 2.97, 0, { p: 4, r: 9.5, s: 0.09 }); },
  sacks({ k, rng, L }) { for (let i = 0; i < 5; i++) sack(k, (i % 3 - 1) * 0.46 + (i > 2 ? 0.24 : 0), i > 2 ? 0.26 : -0.02, rng.range(-0.15, 0.15), i % 2 ? L.cloth[1]! : [0.26, 0.21, 0.13], rng.range(0.22, 0.28), rng.range(-0.5, 0.5)); },
  line({ k, rng, L, g }) {
    const [w] = SIZE.line; k.mat(WOOD, K.leaf); for (const s of [-1, 1]) k.rod([s * w, g(s * w, 0) - 0.2, 0], [s * w, 1.95, 0], 0.035, 5);
    const y = (x: number) => 1.88 - 0.16 * (1 - (x / w) ** 2); let q: P3 | null = null; k.mat(L.dark); for (let i = 0; i <= 10; i++) { const x = lerp(-w, w, i / 10), p: P3 = [x, y(x), 0]; if (q) k.rod(q, p, 0.008, 3); q = p; }
    let x = -w + 0.35; while (x < w - 0.6) { const s = rng.range(0.35, 0.75), h = rng.range(0.45, 0.95), z = rng.range(0.05, 0.16), x0 = x; k.mat(rng.pick([...L.cloth, [0.42, 0.4, 0.36] as Rgb]), K.leaf, x); cloth(k, 5, 5, (u, v) => [x0 + u * s, y(x0 + u * s) - v * h, Math.sin(u * 9 + x0) * 0.03 * v + z * v * v]); x += s + rng.range(0.08, 0.3); }
  },
  bedroll({ k, L, rng }) { const c = rng.pick(L.cloth); k.mat(c, K.leaf); cloth(k, 6, 8, (u, v) => [lerp(-0.42, 0.42, u), 0.02 + 0.11 * Math.pow(Math.sin(u * Math.PI), 0.4) * (0.85 + 0.15 * Math.sin(v * 9)), lerp(0.95, -0.7, v)]); k.at(0, 0.09, -0.82, () => k.lathe([[0, -0.4], [0.12, -0.4], [0.13, 0], [0.12, 0.4], [0, 0.4]], 10), 0, 0, Math.PI / 2); },

  // ---- Outposts
  hut(d) { building(d, true); },
  shed(d) { building(d, false); },
  dish({ k, L, g }) {
    // The foot of it. What turns is `dishHead`.
    k.mat([0.27, 0.26, 0.245], K.wall, 2).lathe([[1.5, Math.min(g(1.4, 0), g(-1.4, 0), g(0, 1.4), g(0, -1.4)) - 0.3], [1.5, 0.22], [0, 0.22]], 20); k.mat(L.steel, K.metal, 3).at(0, 0.22, 0, () => k.lathe([[0.85, 0], [0.62, 0.25], [0.46, 0.5], [0.42, 2.3], [0.62, 2.45], [0.62, 2.6], [0, 2.6]], 18, { crease: 0.4 }));
    k.mat(L.trim).box(0, 0.8, 0.46, 0.5, 0.75, 0.22, 0.03); k.mat(L.dark); k.rod([0.45, 0.4, 0.2], [0.3, 0.1, 2.1], 0.05, 6);
  },
  panel({ k, L, g }) {
    const [w] = SIZE.panel; k.mat(L.steel); for (const s of [-1, 1]) { k.rod([s * 1.4, g(s * 1.4, 0) - 0.3, 0], [s * 1.4, 1.1, 0], 0.06, 6); k.bar([s * 1.4, 0.68, 0.82], [s * 1.4, 1.72, -0.72], 0.06); }
    k.at(0, 1.22, 0.05, () => { k.mat([0.02, 0.03, 0.08], K.solar, 1); k.fine = 3.4; k.box(0, 0, 0, w * 2, 0.05, 2.05, 0.01); k.fine = 1; k.mat(L.steel); for (const s of [-1, 1]) { k.box(0, -0.02, s * 1.03, w * 2 + 0.06, 0.08, 0.05); k.box(s * (w + 0.01), -0.02, 0, 0.05, 0.08, 2.08); } k.box(0, -0.02, 0, 0.05, 0.08, 2.05); }, 0, 0.6);
  },
  antenna(d) {
    const { k, L, g } = d, H = 15.5; k.mat(L.steel).truss([0, g(0, 0) - 0.3, 0], [0, H * 0.55, 0], 0.6, 0.05); k.truss([0, H * 0.55, 0], [0, H, 0], 0.36, 0.035); k.mat([0.27, 0.26, 0.245], K.wall).box(0, g(0, 0) - 0.3, 0, 1.3, 0.55, 1.3, 0.03);
    k.mat(L.dark); for (let i = 0; i < 3; i++) for (const y of [H * 0.5, H * 0.85]) { const a = (i / 3) * TAU, r = y * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r; k.rod([0, y, 0], [x, g(x, z), z], 0.012, 3); }
    for (let i = 0; i < 4; i++) k.mat([0.4, 0.4, 0.38]).at(0, H * (0.6 + i * 0.1), 0, () => { k.box(0, 0, 0.32, 0.18, 0.7, 0.1, 0.02); }, i * 1.7); k.mat(L.dark).rod([0, H, 0], [0, H + 1.8, 0], 0.014, 4); for (const y of [0.4, 0.8]) for (const s of [-1, 1]) k.rod([0, H - y, 0], [s * 0.7, H - y + 0.1, 0], 0.012, 4);
    d.sparks.push({ x: 0, y: H + 1.8, z: 0, s: 2.2, c: d.power ? [2.6, 0.25, 0.1] : [0.4, 0.04, 0.02], k: 1.6 });
  },
  tank({ k, L, g, rng }) { const c = rng.pick([L.paint[2]!, [0.4, 0.39, 0.36] as Rgb]); k.mat(L.dark); for (const z of [-1.3, 1.3]) k.box(0, Math.min(g(1, z), g(-1, z)) - 0.2, z, 1.7, 0.95, 0.25, 0.03); k.mat(c, K.hull, 5); k.fine = 2; k.at(0, 1.45, 0, () => k.lathe([[0, -2.35], [0.6, -2.28], [0.98, -2], [1.06, -1.7], [1.06, 1.7], [0.98, 2], [0.6, 2.28], [0, 2.35]], 22), 0, Math.PI / 2); k.fine = 1; k.mat(L.trim, K.metal); for (const z of [-0.9, 0.9]) k.at(0, 1.45, z, () => k.lathe([[1.075, -0.08], [1.09, 0], [1.075, 0.08]], 22), 0, Math.PI / 2); k.mat(L.steel).rod([0, 2.4, 0], [0, 2.75, 0], 0.09, 8, 0.09, true); k.rod([0.5, 0.6, 2.1], [0.5, 0.1, 2.6], 0.05, 6); },
  store({ k, L, power, sparks }) { k.mat(L.steel, K.box, 3).box(0, -0.15, 0, 2.55, 1.6, 1.05, 0.03); k.mat(L.trim, K.metal, 2).box(0, 1.42, 0.04, 2.65, 0.08, 1.2, 0.02); for (const s of [-1, 1]) { k.mat(L.paint[2]!, K.metal, 4).box(s * 0.6, 0.08, 0.53, 1.12, 1.26, 0.05, 0.02); k.mat(L.dark).box(s * 0.12, 0.62, 0.575, 0.04, 0.26, 0.05, 0.01); } k.glow(power ? [0.3, 1, 0.45] : [1, 0.16, 0.05], 3).box(0.8, 1.2, 0.56, 0.18, 0.05, 0.01); if (power) sparks.push({ x: 0.8, y: 1.22, z: 0.6, s: 0.35, c: [0.4, 1.4, 0.6], k: 0 }); },
  breaker({ k, L, p }) { k.mat([0.32, 0.31, 0.28], K.metal, 1).box(0, 0, 0, 0.62, 1.55, 0.4, 0.02); k.mat(L.dark).box(0, 0.7, 0.2, 0.44, 0.62, 0.03, 0.01); const c: Rgb = ([[0.5, 0.08, 0.04], [0.08, 0.2, 0.42], [0.45, 0.32, 0.04]] as Rgb[])[p.n]!; k.mat(c, K.metal, 1).box(0, 1.4, 0.205, 0.5, 0.09, 0.03, 0.01); k.box(0, 0.2, 0.205, 0.5, 0.05, 0.02); },
  crank({ k, L, g, lamps, sparks }) { k.mat(L.steel).box(0, g(0, 0) - 0.2, 0, 0.3, 1.1, 0.3, 0.03); k.mat(L.trim, K.metal, 2).at(0, 0.95, 0.03, () => k.box(0, 0, 0, 0.72, 0.4, 0.2, 0.03), 0, -0.5); k.glow([0.2, 0.9, 1], 1.6).at(-0.08, 1.05, 0.115, () => k.box(0, 0, 0, 0.42, 0.22, 0.02), 0, -0.5); k.mat(L.dark).at(0.25, 1.05, 0.15, () => { k.rod([0, 0, 0], [0, 0, 0.16], 0.02, 6); k.box(0, -0.03, 0.17, 0.05, 0.16, 0.05, 0.015); }, 0, -0.5); lamps.push({ x: 0, y: 1.3, z: 0.5, c: [0.3, 0.8, 1], p: 0.7, r: 3.5 }); sparks.push({ x: 0, y: 1.2, z: 0.15, s: 0.4, c: [0.2, 0.7, 0.9], k: 0 }); },
  desk({ k, L, rng, power }) {
    k.mat(L.paint[2]!, K.metal, 6).box(0, 0.7, 0, 2.2, 0.06, 0.84, 0.015); k.mat(L.steel); for (const s of [-1, 1]) k.box(s * 0.98, 0, 0, 0.08, 0.7, 0.75, 0.01); k.mat(L.paint[1]!, K.metal).box(0.65, 0.1, 0, 0.6, 0.6, 0.7, 0.02);
    for (const [x, w, c] of [[-0.55, 0.72, [0.2, 0.85, 0.6]], [0.3, 0.55, [0.25, 0.7, 1]]] as [number, number, Rgb][]) k.at(x, 0.78, -0.2, () => { k.mat(L.dark).box(0, 0, 0, w, 0.5, 0.07, 0.015); if (power) k.glow(c, 1.1); else k.mat([0.02, 0.025, 0.03], K.glass); k.box(0, 0.05, 0.03, w - 0.08, 0.4, 0.02); }, x < 0 ? 0.25 : -0.2, -0.12);
    k.mat(L.dark).box(-0.4, 0.76, 0.18, 0.55, 0.03, 0.2, 0.01); for (let i = 0; i < 3; i++) k.mat(i ? [0.4, 0.38, 0.33] : L.trim).at(rng.range(0.5, 0.95), 0.76, rng.range(-0.1, 0.3), () => k.lathe([[0, 0], [0.04, 0], [0.045, 0.09], [0.037, 0.088], [0.034, 0.02], [0, 0.02]], 9));
    k.mat(L.cloth[1]!, K.leaf).box(-0.4, 0.42, 0.85, 0.5, 0.09, 0.5, 0.03); k.box(-0.4, 0.5, 1.08, 0.5, 0.55, 0.07, 0.03); k.mat(L.steel).rod([-0.4, 0, 0.85], [-0.4, 0.42, 0.85], 0.04, 6);
  },
  locker({ k, L, p }) { k.mat(L.paint[p.n % 3]!, K.metal, p.n + 2).box(0, 0, 0, 0.88, 1.95, 0.58, 0.02); k.mat(L.dark); for (const y of [1.55, 1.65, 1.75]) k.box(0, y, 0.285, 0.4, 0.025, 0.02); k.box(0.3, 0.95, 0.3, 0.04, 0.2, 0.05, 0.01); k.box(0, 0.05, 0.288, 0.8, 0.01, 0.01); },
  vane({ k, L, g }) { k.mat(L.steel).rod([0, g(0, 0) - 0.2, 0], [0, 4.6, 0], 0.03, 6); k.mat([0.42, 0.41, 0.38]).box(0, 1.2, 0.12, 0.36, 0.5, 0.2, 0.02); k.at(0, 2.2, 0, () => { for (let i = 0; i < 5; i++) k.at(0, i * 0.09, 0, () => k.lathe([[0, 0], [0.16, 0], [0.13, 0.05], [0, 0.05]], 12)); }); k.mat(L.dark); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.rod([0, 4.6, 0], [Math.cos(a) * 0.3, 4.62, Math.sin(a) * 0.3], 0.01, 4); k.ball(Math.cos(a) * 0.32, 4.62, Math.sin(a) * 0.32, 0.06, 8); } k.box(0, 4.2, 0.15, 0.02, 0.2, 0.36); },
  cradle({ k, L, sparks }) { k.mat(L.steel, K.metal, 2).box(0, 0, 0, 1, 0.5, 0.65, 0.03); k.mat(L.dark).box(0, 0.5, 0, 0.7, 0.12, 0.5, 0.02); for (const s of [-1, 1]) k.box(s * 0.28, 0.5, 0, 0.06, 0.4, 0.46, 0.015); k.glow([1, 0.6, 0.1], 2).box(0.35, 0.4, 0.33, 0.1, 0.04, 0.01); sparks.push({ x: 0.35, y: 0.42, z: 0.35, s: 0.3, c: [1.2, 0.7, 0.1], k: 0 }); },
};

/** Four walls, a floor, a roof and a doorway in the front, for getting out of the weather. */
function building(d: Draw, big: boolean) {
  const { k, L, g, floor: y, rng } = d, [w, l, h] = SIZE[big ? 'hut' : 'shed'], t = 0.14, door = 0.72, skin = big ? L.paint[2]! : L.paint[0]!, inn: Rgb = [0.34, 0.33, 0.3];
  let lo = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) lo = Math.min(lo, g(a * w, b * l)); lo -= 0.5;
  k.mat([0.27, 0.26, 0.245], K.wall, 3).box(0, lo, 0, w * 2 + 0.1, y - lo - 0.03, l * 2 + 0.1, 0.03); k.mat([0.2, 0.2, 0.205], K.tile).sheet([-w + t, y, l - t], [w * 2 - t * 2, 0, 0], [0, 0, -l * 2 + t * 2], 0.9);
  const wall = (x0: number, z0: number, x1: number, z1: number, y0 = y, y1 = y + h) => { const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0); k.at((x0 + x1) / 2, 0, (z0 + z1) / 2, () => { k.mat(skin, big ? K.hull : K.box, 5); k.fine = 2; k.box(0, y0, 0.03, len, y1 - y0, t * 2 - 0.06, 0.015); k.fine = 1; k.mat(inn, K.wall, 6); k.fine = 1.6; k.sheet([len / 2, y0, -t], [-len, 0, 0], [0, y1 - y0, 0], 0.8); k.fine = 1; }, ry); };
  // Each wall faces out along its own +z.
  wall(-w, l - t, -door, l - t); wall(door, l - t, w, l - t); wall(-door, l - t, door, l - t, y + 2.25); wall(w, -l + t, -w, -l + t); wall(w - t, l, w - t, -l); wall(-w + t, -l, -w + t, l);
  k.mat(L.dark); for (const s of [-1, 1]) k.box(s * (door + 0.05), y, l - t, 0.1, 2.3, t * 2 + 0.12, 0.02); k.box(0, y + 2.22, l - t, door * 2 + 0.2, 0.1, t * 2 + 0.12, 0.02);
  // The door itself, slid aside.
  k.mat(L.trim, K.metal, 3).box(-door * 2 - 0.1, y + 0.03, l + 0.05, door * 2, 2.15, 0.07, 0.02); k.mat(L.steel).box(-door, y + 2.3, l + 0.06, door * 4 + 0.2, 0.08, 0.1, 0.02);
  const f = g(0, l + 1.1); k.mat(L.steel, K.deck).quad([-door - 0.25, f - 0.02, l + 1.15], [door + 0.25, f - 0.02, l + 1.15], [door + 0.25, y, l - 0.02], [-door - 0.25, y, l - 0.02]); k.mat(L.dark); for (const s of [-1, 1]) k.bar([s * (door + 0.27), f - 0.04, l + 1.15], [s * (door + 0.27), y, l], 0.07);
  // Lid, eaves, and what lives up there.
  k.mat(L.steel, K.box, 4); k.at(0, y + h, 0, () => k.box(0, -0.02, 0, w * 2 + 0.4, 0.16, l * 2 + 0.4, 0.04)); k.mat([0.3, 0.29, 0.27], K.wall, 7).quad([-w + t, y + h - 0.03, -l + t], [w - t, y + h - 0.03, -l + t], [w - t, y + h - 0.03, l - t], [-w + t, y + h - 0.03, l - t]);
  if (!big) { k.mat(L.steel); k.box(1.2, y, -l + 0.45, 0.8, 0.9, 0.5, 0.02); box(k, 1.15, y, 0.4, 0.8, 0.55, 0.6, L.paint[1]!, L, 5); bulb2(d, 0, y + h - 0.35, 0, 1.4); return; }
  k.mat(L.dark, K.radiator); k.fine = 4; k.box(-1.6, y + h + 0.12, -1.4, 1.7, 0.75, 1.5, 0.04); k.fine = 1; k.mat(L.steel).rod([1.8, y + h, -2.6], [1.8, y + h + 2.6, -2.6], 0.03, 5); k.rod([1.2, y + h + 2.1, -2.6], [2.4, y + h + 2.1, -2.6], 0.015, 4);
  for (const [x, z, ry] of [[w, -1.2, Math.PI / 2], [w, 1.9, Math.PI / 2], [-w, 2.6, -Math.PI / 2], [-1.9, l, 0], [2.1, l, 0]] as const) if (!(x === -1.9)) k.at(x, y + 1.35, z, () => { k.mat(L.dark).box(0, 0, 0.02, 1.15, 0.8, 0.1, 0.03); if (d.power) k.glow([1, 0.8, 0.52], 1.5); else k.mat([0.02, 0.025, 0.03], K.glass); k.box(0, 0.07, 0.05, 1, 0.66, 0.05); k.mat(L.dark); k.box(0, 0.07, 0.075, 0.04, 0.66, 0.02); }, ry);
  // Shelves, a stove, somebody's boots, and the pipe out through the roof.
  k.mat(L.steel); for (const v of [0.55, 1.05, 1.55]) k.box(-1.35, y + v, -l + 0.42, 2.3, 0.04, 0.45); for (const s of [-1, 1]) k.box(-1.35 + s * 1.12, y, -l + 0.42, 0.05, 1.9, 0.45); for (let i = 0; i < 11; i++) { const c = rng.pick([...L.paint, L.trim, [0.4, 0.38, 0.33] as Rgb]); k.mat(c, K.metal, i).box(-2.3 + (i % 4) * 0.55 + rng.range(-0.08, 0.08), y + 0.59 + (i % 3) * 0.5, -l + 0.42, rng.range(0.18, 0.4), rng.range(0.14, 0.36), 0.3, 0.015); }
  k.mat(L.dark).at(-2.6, y, 2.6, () => { k.lathe([[0, 0], [0.34, 0], [0.34, 0.75], [0.12, 0.85], [0.1, h - 0.85 + 0.9], [0.1, h + 0.9]], 12); }); k.mat([0.14, 0.09, 0.05], K.leaf); for (const s of [0, 0.2]) k.box(1.15 + s, y, l - 0.55, 0.13, 0.28, 0.26, 0.04);
  k.mat(rng.pick([[0.24, 0.07, 0.05], [0.07, 0.12, 0.18], [0.22, 0.16, 0.05]] as Rgb[]), K.leaf, 5).box(0.1, y + 0.005, 0.3, 2.2, 0.015, 2.6);
  bulb2(d, 0, y + h - 0.3, 1.3, 3.6); bulb2(d, 0.6, y + h - 0.3, -2.2, 3); if (d.power) bulb(d, 0, y + 2.75, l + 0.2, { p: 3, r: 8.5, s: 0.08 });
}
/** A ceiling light, on or not. */
function bulb2(d: Draw, x: number, y: number, z: number, p: number) {
  d.k.mat(d.L.steel).box(x, y + 0.08, z, 0.9, 0.05, 0.24, 0.015); if (!d.power) { d.k.mat([0.3, 0.3, 0.28]).box(x, y + 0.03, z, 0.8, 0.05, 0.14); return; }
  d.k.glow([1, 0.9, 0.72], 6).box(x, y + 0.03, z, 0.8, 0.05, 0.14); d.lamps.push({ x, y: y - 0.05, z, c: [1, 0.86, 0.64], p, r: 8, far: false });
}

export function drawProp(d: Draw) { MAKE[d.p.k](d); }

/** The part of a dish that turns, about its own top bearing: +z is where it listens. */
export function dishHead(L: Look, tilt = 0.6): Kit {
  const k = new Kit(), R = 2.6;
  k.mat(L.steel, K.metal, 1).lathe([[0, 0], [0.5, 0], [0.5, 0.3], [0, 0.3]], 14); for (const s of [-1, 1]) k.box(s * 0.62, 0.05, 0, 0.16, 1.25, 0.5, 0.03); k.mat(L.trim, K.metal, 2).box(0, 0.3, -0.4, 0.8, 0.6, 0.5, 0.04);
  k.at(0, 1.1, 0, () => {
    const prof: Prof[] = Array.from({ length: 9 }, (_, i) => { const r = (i / 8) * R; return [r, r * r * 0.13 + 0.25] as Prof; });
    k.fine = 1.5; k.mat([0.5, 0.49, 0.46], K.wall, 3).lathe(prof, 30, { crease: 1 }); k.fine = 1; k.mat(L.steel); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; let q: P3 | null = null; for (let j = 0; j <= 4; j++) { const r = 0.2 + (j / 4) * (R - 0.25), p: P3 = [Math.cos(a) * r, r * r * 0.13 + 0.16, Math.sin(a) * r]; if (q) k.rod(q, p, 0.03, 4); q = p; } }
    k.at(0, R * R * 0.13 + 0.25, 0, () => k.lathe([[R, -0.03], [R + 0.05, 0], [R, 0.03]], 30)); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; k.rod([Math.cos(a) * R * 0.8, 0.8, Math.sin(a) * R * 0.8], [0, 2.35, 0], 0.025, 5); } k.mat(L.dark).at(0, 2.2, 0, () => k.lathe([[0, 0], [0.16, 0.02], [0.2, 0.3], [0, 0.36]], 12)); k.mat(L.dark).rod([-0.62, 0, 0], [0.62, 0, 0], 0.1, 10); k.box(0, -0.3, 0, 0.5, 0.6, 0.5, 0.04);
  }, 0, Math.PI / 2 - tilt);
  return k;
}

/** Light from the lamps about the place onto everything in it: `from` on. */
export function lampLight(k: Kit, lamps: readonly Lamp[], base = 0.012, from = 0, to = k.nv) {
  k.bake((x, y, z, nx, ny, nz, o) => {
    let r = base, g = base * 0.9, b = base * 0.85;
    for (const l of lamps) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * f * f) / (1 + d2 * 0.2); r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2]; }
    o[0] = r; o[1] = g; o[2] = b;
  }, from, to);
}
export { WARM, COOL, box as drawBox, barrel as drawBarrel, sack as drawSack, bulb };
