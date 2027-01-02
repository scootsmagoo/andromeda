import { WEAR_GLSL } from './wear';
import * as THREE from 'three';
import { dirToFace } from '../universe/cubesphere';
import { STYLE, gridSize } from '../universe/citylayout';
import { CUTS, WEAVE } from '../universe/capital/skyline/shape';
import type { LitUniforms } from './lit';

/**
 * Cities as the ground shader draws them: asphalt and paving underfoot, painted blocks beyond the reach
 * of real buildings, and webs of light from orbit. Follows the same grid and hashes as universe/citylayout.ts.
 */
export type CityPaint = {
  /** Low and high block heights, parks in 256, and 1 for peoples who lay their world out with a ruler. */
  uCityH: { value: THREE.Vector4 };
  /** Local cities: unit direction and radius in metres. */
  uCitySites: { value: THREE.Vector4[] };
  /** Their plans: landmark column with 8192 times its cube face, row, bend of ordinary heights, height of the towers. Then landmark height, air ceiling, share of gardens. */
  uCityPlan: { value: THREE.Vector4[] };
  uCityLand: { value: THREE.Vector3[] };
  uCityLight: { value: THREE.Color };
  uCityTone: { value: THREE.Color };
  /** What each part of Venar Prime does to the plan: universe/capital/skyline/shape.ts. First the wards as they lie on the ground, then the flavours of ordinary districts; a column each, by rows: height, giants, core, mount; parks, level, green, bright; walls; glow. */
  uBook: { value: THREE.DataTexture };
  /** First block of the Metropole, its face (-1: this is not Venar Prime), and how much higher than 560 metres giants go. */
  uPrime: { value: THREE.Vector4 };
  /** Middle of the greatest cluster of towers, and the column of blocks the Straight Mile runs down, or -1. */
  uKnot: { value: THREE.Vector4 };
  /** Roofs and walls of whole districts, from above. */
  uWeave: { value: THREE.Color[] };
};
const blank = () => { const t = new THREE.DataTexture(new Float32Array(BOOK * 16), BOOK, 4, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
/** Wards, then flavours. */
export const BOOK = 24;
const paints = new WeakMap<LitUniforms, CityPaint>();

/** The city uniforms that belong to a planet's light. Set them once its people are known. */
export function cityPaint(lit: LitUniforms): CityPaint {
  let p = paints.get(lit);
  if (!p) {
    p = {
      uCityH: { value: new THREE.Vector4(...STYLE.clean.world, STYLE.clean.park, 0) },
      uCitySites: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
      uCityPlan: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
      uCityLand: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
      uCityLight: { value: new THREE.Color(1, 0.72, 0.42) },
      uCityTone: { value: new THREE.Color(0.2, 0.19, 0.18) },
      uBook: { value: blank() }, uPrime: { value: new THREE.Vector4(0, 0, -1, 1950) }, uKnot: { value: new THREE.Vector4(0, 0, 1, -1) }, uWeave: { value: WEAVE.clean.map((c) => new THREE.Color(...c)) },
    };
    paints.set(lit, p);
  }
  return p;
}

interface Address { m: number[] }
const addresses = new WeakMap<THREE.Object3D, Address>();
const worlds = new WeakMap<THREE.Object3D, boolean>();

/** Works out which patch of the grid a terrain chunk covers and hands it over in the normal matrix. */
export function chunkAddress(mesh: THREE.Object3D, g: THREE.BufferGeometry, R: number) {
  let a = addresses.get(mesh);
  if (!a) {
    // The same buffer again under a name that lets the shader read its fourth number.
    g.setAttribute('aUrb', g.getAttribute('normal')!);
    const p = mesh.position, l = p.length(), f = dirToFace(p.x / l, p.y / l, p.z / l), U = (f.u + 1) / 2, V = (f.v + 1) / 2;
    // A chunk's middle is an odd multiple of half its size, which gives its level away.
    let level = 0;
    while (level < 24 && (Math.abs(((U * 2 ** level) % 1) - 0.5) > 1e-4 || Math.abs(((V * 2 ** level) % 1) - 0.5) > 1e-4)) level++;
    const n = 2 ** level, N = gridSize(R), x = (Math.floor(U * n) / n) * N, y = (Math.floor(V * n) / n) * N;
    a = { m: [Math.floor(x), Math.floor(y), f.face, x - Math.floor(x), y - Math.floor(y), N / n / 64, N, 0, 0] };
    addresses.set(mesh, a);
    const planet = mesh.parent;
    if (planet && !worlds.has(planet)) {
      // City worlds are built over from edge to edge, which shows on the biggest chunks. Those are always the first made.
      for (const c of planet.children.slice(0, 12)) {
        const w = (c as THREE.Mesh).geometry?.getAttribute('normal');
        if (!w || w.count < 4225 || ((c as THREE.Mesh).geometry.boundingSphere?.radius ?? 0) < R * 0.4) continue;
        let all = true;
        for (let i = 0; i < 4225 && all; i += 7) all = w.getW(i) > 0.99;
        worlds.set(planet, all);
        break;
      }
    }
  }
  a.m[7] = mesh.parent && worlds.get(mesh.parent) ? 1 : 0;
  (mesh as THREE.Mesh).normalMatrix.fromArray(a.m);
}

export const CITY_VERT_PARS = /* glsl */ `
attribute vec4 aUrb; uniform float uPR; uniform vec3 uSunV;
varying vec3 vCell; varying vec2 vCellM; varying vec3 vSunC; varying vec3 vDirP;
vec3 cityFace(int f, vec3 q) { // q: 1, a, b
  if (f == 0) return vec3(q.x, q.z, -q.y);
  if (f == 1) return vec3(-q.x, q.z, q.y);
  if (f == 2) return vec3(q.y, q.x, -q.z);
  if (f == 3) return vec3(q.y, -q.x, q.z);
  if (f == 4) return vec3(q.y, q.z, q.x);
  return vec3(-q.y, q.z, -q.x);
}
`;
export const CITY_VERT = /* glsl */ `
{
  // Grid position from the vertex number, which is exact where a direction would not be.
  int vi = gl_VertexID; ivec2 ij = ivec2(vi % 65, vi / 65);
  if (vi >= 4225) { int e = (vi - 4225) / 65, i = (vi - 4225) % 65; ij = e == 0 ? ivec2(i, 0) : e == 1 ? ivec2(64, i) : e == 2 ? ivec2(64 - i, 64) : ivec2(0, 64 - i); }
  vCell = vec3(normalMatrix[1].xy + vec2(ij) * normalMatrix[1].z, max(aUrb.w, 0.0));
  vec2 t = tan(((normalMatrix[0].xy + vCell.xy) * 2.0 / normalMatrix[2].x - 1.0) * 0.7853981634);
  int fc = int(normalMatrix[0].z + 0.5);
  float D = 1.0 + dot(t, t), s = inversesqrt(D);
  vDirP = cityFace(fc, vec3(1.0, t)) * s;
  // Block size in metres and the two street directions.
  float k = uPR * 1.5707963268 / normalMatrix[2].x;
  vCellM = k * (1.0 + t * t) * sqrt(1.0 + t.yx * t.yx) / D;
  vec3 eu = normalize(cityFace(fc, vec3(0.0, 1.0, 0.0)) * D - cityFace(fc, vec3(1.0, t)) * t.x);
  vec3 ev = normalize(cityFace(fc, vec3(0.0, 0.0, 1.0)) * D - cityFace(fc, vec3(1.0, t)) * t.y);
  mat3 mv = mat3(modelViewMatrix);
  vSunC = vec3(dot(uSunV, mv * eu), dot(uSunV, mv * ev), dot(uSunV, mv * vDirP));
}
`;

export const CITY_GLSL = /* glsl */ `
uint chash(int a, int b, int c, int d) {
  uint h = (uint(a) * 0x9e3779b1u) ^ (uint(b) * 0x85ebca77u) ^ (uint(c) * 0xc2b2ae3du) ^ (uint(d) * 0x27d4eb2fu);
  h ^= h >> 15; h *= 0x85ebca6bu; h ^= h >> 13; h *= 0xc2b2ae35u; return h ^ (h >> 16);
}
float cbyte(uint h, int s) { return float((h >> uint(s)) & 255u) / 255.0; }
`;

export const CITY_FRAG = /* glsl */ `
${CITY_GLSL}
uniform mat3 normalMatrix;
uniform vec4 uCityH; uniform vec4 uCitySites[6]; uniform vec4 uCityPlan[6]; uniform vec3 uCityLand[6]; uniform vec3 uCityLight, uCityTone; uniform highp sampler2D uBook; uniform vec4 uPrime, uKnot; uniform vec3 uWeave[4];
varying vec3 vCell; varying vec2 vCellM; varying vec3 vSunC; varying vec3 vDirP;
/** Share of a pixel fp wide that a stripe of half width w covers, d from its middle. */
float cstripe(float d, float w, float fp) { return clamp((min(d + fp * 0.5, w) - max(d - fp * 0.5, -w)) / fp, 0.0, 1.0); }
float clattice(vec3 p, int o) {
  vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); ivec3 q = ivec3(i);
  #define CL(I, J, K) cbyte(chash(q.x + I, q.y + J, q.z + K, o), 3)
  return mix(mix(mix(CL(0,0,0), CL(1,0,0), f.x), mix(CL(0,1,0), CL(1,1,0), f.x), f.y), mix(mix(CL(0,0,1), CL(1,0,1), f.x), mix(CL(0,1,1), CL(1,1,1), f.x), f.y), f.z);
}
#if TOWNS
float cRaw;
float cityMetro() {
  vec3 p = vDirP * (uPR / 52000.0);
  cRaw = clattice(p + 64.0, 77) * 0.62 + clattice(p * 3.0 + 64.0, 78) * 0.38; return smoothstep(0.28, 0.72, cRaw);
}
int cFace, cN;
vec2 cityHub(ivec2 id, float m) {
  ivec2 b = id >> 5; uint h = chash(cFace + 8, b.x, b.y, cN);
  vec2 p = vec2(b * 32 + 8 + ivec2(int(h & 15u), int((h >> 4) & 15u)));
  float s = smoothstep(0.24, 0.62, m * 0.7 + cbyte(h, 12) * 0.42);
  return max(vec2(0.0), 1.0 - length(vec2(id) + 0.5 - p) / (float(5u + ((h >> 8) & 3u)) * vec2(1.0, 2.2))) * s;
}
/** Which column of the book a block goes by. Only on Venar Prime. */
int cPart(ivec2 id) {
  ivec2 w = id - ivec2(uPrime.xy); if (cFace == int(uPrime.z) && min(w.x, w.y) >= 0 && max(w.x, w.y) < 32) return (w.x >> 3) + (w.y >> 3) * 4;
  float b = cbyte(chash(cFace + 140, id.x >> 5, id.y >> 5, cN), 0); return 16 + ${CUTS.map((c) => `int(step(${c}, b))`).join(' + ')};
}
vec4 cBook(int part, int row) { return texelFetch(uBook, ivec2(part, row), 0); }
/** Giants as the part has them: shaped() in skyline/shape.ts. */
float cShaped(ivec2 id, float hub) { if (uPrime.z < 0.0) return hub; vec4 k = cBook(cPart(id), 0); return max(hub * k.y, k.z * max(0.0, 1.0 - length(vec2(id & 7) - 3.5) / 4.6)); }
/** Which of four sorts of roof a district has: weaveAt() there. And how near the edges of everything it is part of, as light. */
int cWeave(ivec2 id, vec2 f, vec2 M, vec2 fa, out float lines, out float tell) {
  ivec2 D = id >> 5; vec2 q = (vec2(id) + f) / 32.0; lines = 0.0; int sort = 0;
  for (int k = 5; k >= 1; k--) {
    ivec2 c = D >> k; uint h = chash(cFace + 150, c.x, c.y, k); float s = float(1 << k); vec2 x = q - vec2(c << k), d = min(x, s - x) * 32.0 * M, w = max(vec2(22.0 + 7.0 * float(k)), fa * 0.42);
    lines = max(lines, max(cstripe(d.x, w.x, fa.x), cstripe(d.y, w.y, fa.y)) * (0.25 + 0.15 * float(k)));
    if (k > 1 && (k == 5 || (h & 255u) >= 96u)) continue;
    int n = k > 1 ? 2 : 1, across = ((h >> 8) & 1u) == 1u ? 1 : 0, i = ((across == 1 ? D.x - (c.x << k) : D.y - (c.y << k)) << n) >> k;
    uint g = chash(cFace + 151, c.x * 4 + i, c.y, k); sort = int((g >> 5) & 3u); tell = cbyte(g, 8);
    // Between the strips, thinner.
    float t = s / float(1 << n), y = across == 1 ? x.x : x.y, e = abs(y - t * floor(y / t + 0.5)) * 32.0 * (across == 1 ? M.x : M.y), fe = across == 1 ? fa.x : fa.y; lines = max(lines, 0.3 * cstripe(e, max(19.0, fe * 0.3), fe)); break;
  }
  return sort;
}
/** Neighbourhoods in staggered rows, 0 low to 1 high. */
float cityWard(ivec2 id) {
  int r = id.y >> 2; return cbyte(chash(cFace + 95, (id.x + int(chash(cFace + 94, r, 0, 8) & 3u)) >> 2, r, 9), 0);
}
/** The town this pixel belongs to: landmark block, height bend, towers; landmark height, air ceiling, share of gardens. */
bool cWorld; ivec2 cMark; vec4 cPlan; vec3 cLand;
/** Roof line of a block, and in y what is open: 1 parks, 2 squares. */
vec2 cityRoof(ivec2 id, float dens, float hub) {
  uint h = chash(cFace, id.x, id.y, cN); float r = cbyte(h, 0), t = cbyte(h, 24), open = float((h >> 8) & 255u), w = cityWard(id), own = (0.55 + 0.9 * r) * (0.6 + 0.8 * w);
  ivec2 mk = cMark; float land = cLand.x, bend = cPlan.z;
  if (cWorld) { uint b = chash(cFace + 8, id.x >> 5, id.y >> 5, cN); mk = (id >> 5) * 32 + 8 + ivec2(int(b & 15u), int((b >> 4) & 15u)); land = 800.0 + 650.0 * cbyte(b, 20); }
  if (id == mk) return vec2(land, 0.0);
  if (id == mk + ivec2(0, 1)) return vec2(0.0, 2.0);
  // Venar Prime goes by the book.
  float parks = uCityH.z, heap = 0.0; bool solo = cbyte(h, 16) > 0.965;
  if (cWorld) own *= (0.8 + 0.45 * cbyte(chash(cFace + 120, id.x >> 5, id.y >> 5, cN), 24)) * (solo ? 2.4 : 1.0);
  if (uPrime.z >= 0.0 && cWorld) {
    int pt = cPart(id); vec4 k = cBook(pt, 0), l = cBook(pt, 1); vec2 o = vec2(id & 7) - 3.5; float bend_ = 0.8 + 0.45 * cbyte(chash(cFace + 120, id.x >> 5, id.y >> 5, cN), 24);
    parks = l.x; hub = max(hub * k.y, k.z * max(0.0, 1.0 - length(o) / 4.6)); own = mix((0.55 + 0.9 * r) * (0.6 + 0.8 * w), 1.0, l.y) * bend_ * k.x * (solo && l.y < 0.5 ? 2.4 : 1.0); heap = k.w * (0.82 + 0.3 * r) * max(0.0, 1.0 - max(abs(o.x), abs(o.y)) / 4.1);
  }
  if (hub > 0.3 && cbyte(h, 16) < 0.4 + hub * 0.6) return vec2(560.0 + uPrime.w * pow(hub, 1.2) * (0.5 + 0.5 * r), 0.0);
  if (open < parks + 9.0) return vec2(0.0, open < parks ? 1.0 : 2.0);
  if (cWorld) return vec2(mix(uCityH.x, uCityH.y, pow(dens, 1.7)) * own + heap, 0.0);
  float c = smoothstep(0.62, 0.93, dens), H = mix(uCityH.x, uCityH.x + (uCityH.y - uCityH.x) * bend, pow(dens, 1.4)) * own * (solo ? 1.9 : 1.0);
  H += cPlan.w * (c * c * (0.12 + 0.88 * t * t) + (w > 0.88 ? 0.42 * t * smoothstep(0.18, 0.4, dens) * (1.0 - c) : 0.0));
  return vec2(cLand.y > 0.0 ? min(H, cLand.y * sqrt(dens)) : H, 0.0);
}
/** Whether houses here stand in grass. */
bool cityLawn(ivec2 id, float dens, float H) {
  float w = cityWard(id), g = cbyte(chash(cFace + 120, id.x >> 5, id.y >> 5, cN), 16); if (uPrime.z >= 0.0) { float o = cBook(cPart(id), 1).z; if (o >= 0.0) g = o; }
  if (dens + 0.35 * w < (cWorld ? 0.15 : 0.42)) return true;
  if (cWorld ? dens > 0.62 : smoothstep(0.62, 0.93, dens) > 0.3 || H > 95.0) return false;
  return w < (cWorld ? 0.06 + 0.32 * g * g : cLand.z);
}
vec2 croad(ivec2 i) { return mix(mix(vec2(7.0), vec2(13.0), vec2(equal(i & 7, ivec2(0)))), vec2(19.0), vec2(equal(i & 31, ivec2(0)))); }
vec2 cwalk(ivec2 i) { return mix(mix(vec2(4.0), vec2(6.0), vec2(equal(i & 7, ivec2(0)))), vec2(7.0), vec2(equal(i & 31, ivec2(0)))); }
/** Distances to the nearest and second nearest of scattered centres. */
vec3 cvoro(vec3 p) {
  vec3 i = floor(p), f = p - i; vec2 d = vec2(9.0); float id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    ivec3 q = ivec3(i) + ivec3(x, y, z); uint h = chash(q.x, q.y, q.z, 5);
    vec3 o = vec3(x, y, z) + 0.15 + 0.7 * vec3(cbyte(h, 0), cbyte(h, 8), cbyte(h, 16)) - f; float l = dot(o, o);
    if (l < d.x) { d.y = d.x; d.x = l; id = cbyte(h, 24); } else if (l < d.y) d.y = l;
  }
  return vec3(sqrt(d), id);
}

${WEAR_GLSL}
void cityGround(inout vec3 base, inout float ao, vec4 dt, float vd) {
  gPave = 0.0; gGloss = 0.9; gCityE = vec3(0.0);
  vec2 P = vCell.xy, M = vCellM, fa = max((abs(dFdx(P)) + abs(dFdy(P))) * M, vec2(0.004));
  float fp = 0.5 * (max(fa.x, fa.y) + sqrt(fa.x * fa.y));
  bool world = normalMatrix[2].y > 0.5;
  cFace = int(normalMatrix[0].z + 0.5); cN = int(normalMatrix[2].x + 0.5);
  ivec2 id = ivec2(floor(P)) + ivec2(normalMatrix[0].xy); vec2 f = P - floor(P);
  float urb = world ? 1.0 : vCell.z, dens = urb * 0.4;
  cWorld = world; cMark = ivec2(-9); cPlan = vec4(0.0, 0.0, 1.0, 0.0); cLand = vec3(0.0);
  if (!world) for (int i = 0; i < 6; i++) {
    float t = distance(vDirP, uCitySites[i].xyz) * uPR / max(uCitySites[i].w, 1.0);
    if (t < 1.0 && uCitySites[i].w > 1.0) {
      float fray = 1.0 + 0.6 * cbyte(chash(cFace + 90, id.x >> 3, id.y >> 3, 5), 0) * cbyte(chash(cFace + 91, id.x >> 2, id.y >> 2, 6), 0) + 0.24 * cbyte(chash(cFace + 92, id.x >> 1, id.y >> 1, 7), 0);
      urb = 1.0 - smoothstep(0.7, 1.0, t * fray); dens = 1.0 - t;
      cPlan = uCityPlan[i]; cLand = uCityLand[i]; int col = int(cPlan.x + 0.5); if (col / 8192 == cFace) cMark = ivec2(col % 8192, int(cPlan.y + 0.5));
    }
  }
  if (urb < 0.004) return;
  uint h = chash(cFace, id.x, id.y, cN); float r = cbyte(h, 0);
  float m = world ? cityMetro() : 0.5, hub = 0.0;
  if (world) { vec2 hh = cityHub(id, m); hub = cShaped(id, hh.x); dens = clamp(0.1 + 0.42 * m + 0.6 * hh.y * hh.y, 0.0, 1.0); }
  vec2 roof = cityRoof(id, dens, hub);
  float up = vSunC.z, night = 1.0 - smoothstep(-0.05, 0.11, up);

  // Streets.
  ivec2 ln = id + ivec2(step(0.5, f)); vec2 dl = min(f, 1.0 - f) * M, rw = croad(ln), ww = cwalk(ln);
  vec2 far = smoothstep(0.35, 1.2, fa / M);
  vec2 rc = mix(vec2(cstripe(dl.x, rw.x, fa.x), cstripe(dl.y, rw.y, fa.y)), 16.0 / M, far);
  vec2 wc = mix(vec2(cstripe(dl.x, rw.x + ww.x, fa.x), cstripe(dl.y, rw.y + ww.y, fa.y)), 25.0 / M, far);
  float road = 1.0 - (1.0 - rc.x) * (1.0 - rc.y), pave = 1.0 - (1.0 - wc.x) * (1.0 - wc.y), lot = 1.0 - pave;
  // The edge of town: streets thin out, plots stay wild until somebody builds.
  float edge = smoothstep(0.12, 0.4, urb + (dt.w - 0.5) * 0.3), taken = smoothstep(0.2 + 0.66 * r, 0.24 + 0.66 * r, urb);
  float painted = smoothstep(2200.0, 4200.0, vd), close = 1.0 - smoothstep(0.25, 0.7, fp);

  vec3 tone = uCityTone * (0.75 + 0.5 * cbyte(h, 24));
  vec3 plot = mix(vec3(0.19, 0.185, 0.178), tone, 0.35) * (0.72 + 0.56 * dt.z);
  vec3 grass = vec3(0.036, 0.062, 0.018) * (0.6 + 0.8 * dt.y) * mix(vec3(1.0), vec3(1.25, 1.05, 0.8), dt.z);
  vec2 g = f * M;
  if (roof.y == 1.0) {
    // Park: lawns, a ring path and two that cross.
    vec2 c = g - M * 0.5; float ring = abs(length(c) - min(M.x, M.y) * 0.24), dg = min(abs(c.x * 0.8 + c.y * 0.6 + sin(c.y * 0.07) * 6.0), abs(c.x * 0.6 - c.y * 0.8 + sin(c.x * 0.06) * 7.0));
    float path = max(cstripe(ring, 1.8, fp), cstripe(dg, 1.5, fp));
    plot = mix(grass, vec3(0.21, 0.175, 0.125) * (0.7 + 0.6 * dt.y), path);
  } else if (roof.y == 2.0) {
    vec2 c = g - M * 0.5; float l = length(c);
    float q = mix(0.5, step(0.5, fract((atan(c.y, c.x) / 6.2832) * 24.0 + floor(l / 6.0) * 0.5)), close * step(l, min(M.x, M.y) * 0.36));
    plot = mix(vec3(0.2, 0.185, 0.165), vec3(0.13, 0.125, 0.125), q) * (0.8 + 0.4 * dt.z);
  }
  else if (cityLawn(id, dens, roof.x)) {
    // Suburbs and garden quarters: grass between the houses, worn along the fences.
    plot = mix(grass * 1.15, vec3(0.16, 0.135, 0.1), 0.55 * smoothstep(0.62, 0.8, dt.w * 0.6 + dt.x * 0.4));
  }
  // What part of the world this is, and the sort of roof it goes in for.
  int part = world && uPrime.z >= 0.0 ? cPart(id) : -1, sort = 0; float lines = 0.0, tell = 0.5; vec3 hue = uCityTone;
  if (part >= 0) hue = mix(hue, cBook(part, 2).rgb, 0.7);
  if (world && painted > 0.0) { sort = cWeave(id, f, M, fa, lines, tell); hue = mix(hue, uWeave[sort] * (0.75 + 0.75 * tell), mix(0.3, 0.9, smoothstep(40.0, 500.0, fp))); }
  // Rooftops, for ground too far away to have buildings on it.
  vec2 lg = g / max(M * 0.25, vec2(1.0)); ivec2 li = ivec2(floor(lg)); uint lh = chash(id.x * 4 + li.x, id.y * 4 + li.y, cFace, 91);
  float lodL = 1.0 - smoothstep(12.0, 40.0, fp), lodC = 1.0 - smoothstep(60.0, 190.0, fp);
  vec3 tops = mix(hue, vec3(0.24, 0.24, 0.25), world ? 0.12 : 0.35) * mix(1.0, 0.45 + 1.1 * cbyte(h, 24), 0.85 * lodC) * mix(1.0, 0.55 + 0.9 * cbyte(lh, 0), lodL);
  vec2 gap = abs(fract(lg) - 0.5); tops *= 1.0 - 0.5 * lodL * smoothstep(0.4, 0.47, max(gap.x, gap.y));
  // Walls and shade between them make a real town darker than its roofs.
  tops *= mix(world ? 1.0 : 0.8, world ? 0.72 : 0.52, lodC);
  if (roof.y > 0.5) tops = mix(mix(tops, grass * 1.3, 0.6), plot, lodC); 
  plot = mix(plot, tops, painted);

  vec3 asphalt = vec3(0.066, 0.065, 0.067) * (0.62 + 0.76 * dt.y) * (0.75 + 0.5 * dt.w);
  asphalt = mix(asphalt, asphalt * 0.62, smoothstep(0.6, 0.72, dt.w) * 0.6);
  vec3 slab = mix(vec3(0.27, 0.262, 0.25), uCityTone, 0.25) * (0.78 + 0.44 * dt.y) * (0.82 + 0.36 * dt.z);
  if (close > 0.0) {
    vec2 j = abs(fract(g / 1.25) - 0.5) * 1.25; float joint = max(cstripe(0.625 - j.x, 0.012, fa.x), cstripe(0.625 - j.y, 0.012, fa.y));
    slab *= 1.0 - 0.45 * joint * close; if (roof.y != 1.0) plot *= 1.0 - 0.3 * joint * close;
    slab *= 0.93 + 0.14 * cbyte(chash(int(floor(g.x / 1.25)), int(floor(g.y / 1.25)), id.x, id.y), 0) * close;
    if (fp < 0.35) { vec3 s0 = slab, p0 = plot, a0 = asphalt; cityWear(g, dl, rw, ww, h, dt, fa, fp, roof.y < 0.5 && !cityLawn(id, dens, roof.x), slab, plot, asphalt); float k = 1.0 - smoothstep(0.2, 0.35, fp); slab = mix(s0, slab, k); plot = mix(p0, plot, k); asphalt = mix(a0, asphalt, k); }
    // Kerbs and gutters.
    vec2 kb = vec2(cstripe(dl.x - rw.x - 0.14, 0.14, fa.x) * step(rw.y, dl.y), cstripe(dl.y - rw.y - 0.14, 0.14, fa.y) * step(rw.x, dl.x));
    slab = mix(slab, vec3(0.36, 0.35, 0.335), max(kb.x, kb.y) * close * 0.8);
    asphalt *= 1.0 - 0.35 * close * max(smoothstep(0.9, 0.0, rw.x - dl.x) * step(rw.y, dl.y), smoothstep(0.9, 0.0, rw.y - dl.y) * step(rw.x, dl.x));
    // Paint: centre lines, lanes, crossings. x runs across the carriageway, y along it.
    float mark = 0.0;
    for (int i = 0; i < 2; i++) {
      vec2 q = i == 0 ? dl.xy : dl.yx, w = i == 0 ? rw.xy : rw.yx, fq = i == 0 ? fa.xy : fa.yx;
      if (q.x > w.x || q.y < w.y) continue;
      float s = q.y - w.y, body = smoothstep(5.6, 5.7, s);
      float dash = step(fract(s / 9.0), 0.45);
      float c = w.x > 8.0 ? cstripe(q.x - 0.22, 0.07, fq.x) : cstripe(q.x, 0.07, fq.x) * dash;
      if (w.x > 8.0) c = max(c, cstripe(q.x - w.x * 0.36, 0.07, fq.x) * dash);
      if (w.x > 8.0) c = max(c, cstripe(q.x - w.x * 0.68, 0.07, fq.x) * dash);
      c = max(c * body, cstripe(s - 5.0, 0.2, fq.y));
      c = max(c, cstripe(s - 2.4, 1.5, fq.y) * step(q.x, w.x - 0.6) * cstripe(abs(fract(q.x / 1.1) - 0.5) * 1.1, 0.27, fq.x));
      mark = max(mark, c);
    }
    asphalt = mix(asphalt, vec3(0.42, 0.41, 0.38), mark * close * (0.35 + 0.65 * smoothstep(0.35, 0.55, dt.x * 0.5 + dt.y * 0.5)) * 0.75);
  }
  vec3 col = mix(plot, slab, pave); col = mix(col, asphalt, road);
  float cover = mix(max(pave, 0.0) * edge, 1.0, taken);

  // Shadows of the blocks up-sun, coarse but at every distance the real ones do not reach.
  float hs = length(vSunC.xy), dim = 0.0;
  float own = lot * roof.x * painted;
  if (up > 0.0 && hs > 0.02 && fp < 220.0) {
    vec2 sd = vSunC.xy / hs; float te = up / hs;
    for (int i = 0; i < 4; i++) {
      float L = i == 0 ? 22.0 : i == 1 ? 60.0 : i == 2 ? 150.0 : 380.0;
      vec2 q = P + sd * L / M; ivec2 i2 = ivec2(floor(q)); vec2 f2 = min(q - floor(q), 1.0 - q + floor(q)) * M; i2 += ivec2(normalMatrix[0].xy);
      vec2 hb = world ? cityHub(i2, m) : vec2(0.0);
      vec2 r2 = cityRoof(i2, world ? clamp(0.1 + 0.42 * m + 0.6 * hb.y * hb.y, 0.0, 1.0) : dens, hb.x);
      float in2 = smoothstep(9.0, 15.0, min(f2.x, f2.y));
      dim = max(dim, in2 * smoothstep(-2.0, 10.0 + L * 0.08, r2.x - own - L * te) * (i == 3 ? 0.8 : 1.0));
    }
    dim *= 1.0 - smoothstep(120.0, 220.0, fp);
  }
  dim = mix(dim, 0.3, smoothstep(120.0, 220.0, fp)) * smoothstep(90.0, 220.0, vd) * (world ? 1.0 : taken);
  // Canyon floors see little sky.
  ao = mix(ao, 1.0 - 0.45 * (1.0 - lot * painted) * smoothstep(10.0, 90.0, roof.x) * smoothstep(300.0, 60.0, fp), cover);
  col *= 1.0 - 0.72 * dim;

  // Broad patterns: wealth, old rings of growth, and the highways between them.
  float alt = length(uPC) - uPR, orbit = world ? smoothstep(50.0, 260.0, fp) * smoothstep(5000.0, 22000.0, alt) : 0.0, veins = 0.0, rings = 0.0; vec3 vo = vec3(0.0);
  bool ruled = uCityH.w > 0.5; float mile = 0.0;
  if (uKnot.w >= 0.0 && cFace == int(uPrime.z)) { float d = abs(float(id.x) + f.x - uKnot.w) * M.x; mile = cstripe(d, max(40.0, fa.x * 0.5), fa.x); }
  if (ruled && world) {
    // The great avenues, pale with paving and glass, and the towns between them each with its own weather of money.
    float far_ = smoothstep(20.0, 160.0, fp) * painted * smoothstep(1500.0, 16000.0, alt); col *= mix(1.0, (0.62 + 0.75 * cRaw) * (0.8 + 0.4 * cbyte(chash(cFace + 71, id.x >> 5, id.y >> 5, 4), 16)), far_);
    // Too far off for shadows, high ground and low still differ, and here and there a cluster of towers has the sun on it.
    uint b4 = chash(cFace + 72, id.x >> 2, id.y >> 2, 5), b16 = chash(cFace + 73, id.x >> 4, id.y >> 4, 6);
    float n4 = 1.0 - smoothstep(250.0, 800.0, fp), n16 = 1.0 - smoothstep(1000.0, 3200.0, fp), up4 = cbyte(b4, 0), up16 = cbyte(b16, 0);
    // Whole districts of one colour side by side are fields. Roofs differ less the more of them go into one pixel, and what is left to see is streets.
    col = mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(1.0, 0.99, 1.04), 0.34 * far_);
    col *= mix(1.0, mix(1.0, 0.74 + 0.52 * up4, n4) * mix(1.0, 0.82 + 0.36 * up16, n16) * 1.3, far_);
    vec2 e8 = abs(fract((vec2(id) + f) / 8.0 + 0.5) - 0.5) * 8.0 * M, e32 = abs(fract((vec2(id) + f) / 32.0 + 0.5) - 0.5) * 32.0 * M;
    float s8 = max(cstripe(e8.x, max(30.0, fa.x * 0.45), fa.x), cstripe(e8.y, max(30.0, fa.y * 0.45), fa.y)) * (1.0 - smoothstep(160.0, 520.0, fp)), s32 = max(cstripe(e32.x, max(60.0, fa.x * 0.5), fa.x), cstripe(e32.y, max(60.0, fa.y * 0.5), fa.y)) * (1.0 - smoothstep(700.0, 2200.0, fp));
    col *= 1.0 - far_ * max(0.45 * s8, 0.6 * s32);
    col += vec3(0.52, 0.47, 0.4) * far_ * (0.8 * n4 * smoothstep(0.93, 1.0, up4) * (1.0 - 0.5 * n4 * cbyte(b4, 8)) + 0.55 * n16 * smoothstep(0.9, 1.0, up16) + 0.5 * hub) * (0.35 + 0.65 * m);
    col = mix(col, vec3(0.6, 0.55, 0.46), (0.6 * lines + 0.75 * mile) * far_);
  }
  if (orbit > 0.0 && !ruled) {
    vo = cvoro(vDirP * (uPR / 62000.0) + 128.0 + 0.12 * (dt.w - 0.5));
    float px = fp / 62000.0, e = vo.y - vo.x;
    veins = max(cstripe(e, 0.012, max(px * 2.0, 0.006)), 0.35 * cstripe(e, 0.05, max(px * 2.0, 0.03)));
    float k = vo.x * 9.0, rg = abs(fract(k) - 0.5) / 9.0;
    rings = cstripe(rg, 0.0065, max(px, 0.004)) * (1.0 - smoothstep(0.25, 0.62, vo.x)) * step(0.3, vo.z);
    rings = mix(rings, 0.12, smoothstep(0.03, 0.09, px)); veins = mix(veins, 0.08, smoothstep(0.05, 0.2, px));
    col *= mix(1.0, (0.45 + 1.1 * cRaw * cRaw * 1.6) * (1.0 - 0.4 * veins) * (1.0 + 0.5 * rings), orbit);
  }
  base = mix(base, col, cover);
  gPave = cover * (roof.y == 1.0 ? 1.0 - 0.8 * lot * (1.0 - painted) : 1.0);
  gGloss = mix(0.88, 0.7, road * (0.4 + 0.6 * dt.w));

  // Light thrown back by the walls around.
  gCityE = col * uSunE * max(up, 0.0) * 0.02 * cover * (1.0 - painted);
  if (night <= 0.0) return;
  vec3 lamp = mix(vec3(1.0, 0.6, 0.27), uCityLight, 0.35);
  // Lamps along the pavements, at the fractions the lamp posts use.
  vec2 a = (f - 0.14) / 0.12, kk = clamp(floor(a + 0.5), 0.0, 6.0), al = (a - kk) * 0.12 * M;
  vec2 lat = dl - rw + 1.2;
  vec2 pool = exp(-(vec2(lat.x * lat.x, lat.y * lat.y) + vec2(al.y * al.y, al.x * al.x)) / 62.0);
  float pools = mix(max(pool.x, pool.y), 0.42 * pave, smoothstep(5.0, 18.0, fp));
  // Courts and back lanes get what comes over the roofs.
  pools = max(pools, 0.1 * lot * (1.0 - far.x));
  float bright = world ? 0.35 + 1.1 * m : 0.8;
  vec3 e = col * lamp * pools * 2.6 * smoothstep(0.1, 0.4, urb);

  // Seen from above: arteries, then blocks, districts and whole regions as each becomes too small to see.
  vec2 q8 = (vec2(id) + f) / 8.0, d8 = abs(q8 - floor(q8 + 0.5)) * 8.0 * M, q32 = q8 / 4.0, d32 = abs(q32 - floor(q32 + 0.5)) * 32.0 * M;
  ivec2 l8 = ivec2(floor(q8 + 0.5)), l32 = ivec2(floor(q32 + 0.5)), at32 = ivec2(floor(q32));
  vec2 v8 = vec2(cbyte(chash(cFace + 60, l8.x, at32.y, 1), 0), cbyte(chash(cFace + 60, l8.y, at32.x, 2), 0));
  vec2 v32 = vec2(cbyte(chash(cFace + 60, l32.x, at32.y, 3), 0), cbyte(chash(cFace + 60, l32.y, at32.x, 4), 0));
  vec2 a8 = mix(vec2(cstripe(d8.x, 13.0, fa.x), cstripe(d8.y, 13.0, fa.y)), 26.0 / (8.0 * M), smoothstep(0.3, 1.0, fa / (8.0 * M)));
  vec2 a32 = mix(vec2(cstripe(d32.x, 19.0, fa.x), cstripe(d32.y, 19.0, fa.y)), 38.0 / (32.0 * M), smoothstep(0.2, 0.8, fa / (32.0 * M)));
  float high = smoothstep(500.0, 3500.0, vd);
  float net = 0.07 * pave + (dot(a8, 0.12 + 0.7 * v8 * v8) + dot(a32, 0.16 + 0.9 * v32 * v32)) * mix(0.38, 2.0, smoothstep(9000.0, 90000.0, alt));
  // Windows and roof signs: hashed at the finest scale a pixel can hold, each with the same mean.
  ivec2 wi = ivec2(floor(f * 12.0)); float s0 = cbyte(chash(id.x * 12 + wi.x, id.y * 12 + wi.y, cFace, 17), 0), s1 = cbyte(h, 16);
  uint dh = chash(cFace + 70, id.x >> 2, id.y >> 2, 3), Dh = chash(cFace + 71, id.x >> 5, id.y >> 5, 4);
  float glint = mix(1.0, 29.0 * pow(s0, 28.0), 1.0 - smoothstep(5.0, 16.0, fp)) * mix(1.0, 9.0 * pow(cbyte(lh, 8), 8.0), smoothstep(5.0, 16.0, fp) * (1.0 - smoothstep(24.0, 70.0, fp))) * mix(1.0, 0.12 + 5.3 * pow(s1, 5.0), 1.0 - smoothstep(70.0, 260.0, fp))
    * mix(1.0, 0.7 + 0.9 * cbyte(dh, 0) * cbyte(dh, 0), 1.0 - smoothstep(300.0, 1100.0, fp)) * mix(1.0, 0.75 + 0.5 * cbyte(Dh, 0), 1.0 - smoothstep(2500.0, 9000.0, fp));
  float body = lot * (0.03 + 0.4 * dens * dens + 0.8 * hub) * glint * (roof.y > 0.5 ? mix(1.0, 0.08, lodC) : 1.0);
  // Roads burn sodium gold, windows run whiter.
  vec3 gold = mix(vec3(1.0, 0.5, 0.17), uCityLight, 0.18), pale = mix(vec3(1.0, 0.8, 0.56), mix(vec3(0.8, 0.92, 1.0), uCityLight, 0.5), clamp(0.1 + 0.7 * hub + 0.5 * (cbyte(Dh, 8) - 0.5), 0.0, 0.8));
  if (part >= 0) { vec4 g1 = cBook(part, 3); float k_ = 1.0 - smoothstep(2500.0, 9000.0, fp); pale = mix(pale, g1.rgb * 1.1, (0.75 - 0.35 * smoothstep(60.0, 400.0, fp)) * k_); gold = mix(gold, g1.rgb, 0.3 * k_); body *= mix(1.2, cBook(part, 1).w, k_); }
  vec3 web = gold * net + pale * body * mix(0.42, 0.95, smoothstep(15000.0, 120000.0, alt));
  float M2 = cRaw * cRaw * cRaw * cRaw * 4.4;
  if (ruled && world) {
    // Laid out with a ruler: towns as strips of brighter and dimmer light, and between them avenues that can be followed from one horizon to the other.
    float d = length(vDirP - uKnot.xyz) * uPR, near_ = exp(-d / 26000.0), k = smoothstep(20.0, 160.0, fp) * smoothstep(5000.0, 40000.0, alt);
    web *= mix(1.0, (0.28 + 0.62 * M2 + 1.2 * near_) * (0.25 + 1.5 * tell * tell), k);
    web += gold * lines * k * (0.16 + 0.6 * M2 + 1.6 * near_) * (0.5 + 0.5 * tell) + mix(gold, pale, 0.5) * k * (1.5 * exp(-d * d / 2.2e7) + 0.5 * exp(-d / 9000.0));
    web += vec3(1.0, 0.8, 0.52) * mile * smoothstep(1500.0, 16000.0, alt) * (0.55 + 1.9 * exp(-d / 150000.0));
  } else if (orbit > 0.0) {
    // From orbit the great roads and ring towns carry the picture, with the ordinary glow as a faint ground.
    vec3 v2 = cvoro(vDirP * (uPR / 230000.0) + 140.0 + 0.1 * (dt.w - 0.5)); float p2 = fp / 230000.0;
    float trunk = max(cstripe(v2.y - v2.x, 0.0045, max(p2 * 2.0, 0.004)), 0.22 * cstripe(v2.y - v2.x, 0.03, max(p2 * 2.0, 0.03)));
    float k = v2.x * 16.0, halo = cstripe(abs(fract(k) - 0.5) / 16.0, 0.0032, max(p2, 0.003)) * (1.0 - smoothstep(0.12, 0.34, v2.x)) * step(0.45, v2.z), core = exp(-v2.x * v2.x * 150.0) * v2.z;
    // Broken up so that no ring closes and no road is evenly lit.
    float arc = smoothstep(0.35, 0.7, clattice(vDirP * (uPR / 30000.0) + 90.0, 79));
    vec3 w = (0.1 + M2) * web * 0.75 + gold * ((veins * 0.55 + rings * 0.35 * vo.z) * (0.12 + 0.9 * M2) * (0.4 + arc) + trunk * (0.3 + 0.7 * arc) + halo * 0.5 * arc) + pale * core * 0.7 * (0.3 + M2);
    w += pale * 1.2 * mix(0.2, 1.0, smoothstep(20000.0, 120000.0, alt)) * exp(-length(vDirP - uKnot.xyz) * uPR / 14000.0); web = mix(web, w, orbit);
  }
  // Along the ground one sees walls and not the street between them.
  if (world) { float flat_ = clamp(alt / max(vd, 1.0), 0.0, 1.0); web *= mix(mix(0.16, 0.7, smoothstep(0.05, 0.6, flat_)), 1.0, smoothstep(6000.0, 50000.0, alt)); }
  // The eye opens for the dark side seen from space as it does in a night street, so its lights must keep pace.
  float boost = mix(1.0, 6.5, smoothstep(0.02, 0.35, alt / uPR));
  e = mix(e, web * bright * 0.6 * taken * boost, high);
  gCityE += e * night;
}
#endif
`;
