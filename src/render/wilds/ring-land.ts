import * as THREE from 'three';
import { HALF, R, near } from '../../game/wilds/ring/plan';
import type { World } from '../world';
import { LOG_F, LOG_V, RING_GLSL, type RingLight } from './ring-light';

const VERT = /* glsl */ `${LOG_V}
${RING_GLSL}
attribute vec4 aTile; attribute float aFar; uniform float uGrid; varying vec3 vP; varying vec2 vS; varying float vH, vDth;
void main() {
  vec2 g = position.xy; // whole numbers, 0 to the size of the grid
  vec2 q = aTile.xy + g / uGrid * aTile.zw; float s0 = q.x * RR, away = length(vec3(near0(s0), q.y - uEye.z, uEye.y));
  // Toward the edge of its reach each patch turns into the coarser one beside it.
  float k = smoothstep(1.52, 1.92, away / aFar); g -= fract(g * 0.5) * 2.0 * k; q = aTile.xy + g / uGrid * aTile.zw;
  float h = groundH(lieAt(q.x, q.y)); vH = h; float w = level(q.x, q.y);
  vP = placeAt(q.x, max(h, w), q.y); vS = vec2(q.x * RR, q.y); vDth = q.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
  #include <logdepthbuf_vertex>
}`;
/** How high the water stands, which is not always the same everywhere. */
export const LEVEL_GLSL = /* glsl */ `
float surge(float a) { if (uSurge.y < 0.5) return 0.0; float e = a - uSurge.x; e = (e - 6.2831853 * floor(e / 6.2831853 + 0.5)) / uSurge.z; return uSurge.y * exp(-e * e * (e < 0.0 ? 60.0 : 0.9)); }
float level(float dth, float z) { float a = dth + uTurn.y; return uWave.x * cos(a - uWave.y) + uWave.z * sin(a * 9.0 - uTurn.z * 0.9) * (0.4 + 0.6 * sin(a * 23.0 + uTurn.z * 0.5)) + uWave.w * z / HALFW + surge(a); }
float near0(float s) { float e = s - uEye.x, C = 6.2831853 * RR; return e - C * floor(e / C + 0.5); }
`;
/** The colour of the ground, wherever it is seen from. `x` metres along from the frame and across; `px` how many of them there are to a dot. */
export const PAINT_GLSL = /* glsl */ `
const vec3 GRASS = vec3(0.058, 0.115, 0.022), DRY = vec3(0.23, 0.19, 0.075), WOOD = vec3(0.018, 0.046, 0.014), ROCK = vec3(0.135, 0.118, 0.1), SNOW = vec3(0.78, 0.82, 0.88), SAND = vec3(0.46, 0.37, 0.23);
vec3 fields(vec2 s, float px, out float edge) {
  // Strips and squares, no two farmers agreeing which way is straight.
  vec2 big = floor(s / 2048.0); float t = floor(hash21(big + 3.7) * 4.0) * 0.41 - 0.6; vec2 r = mat2(cos(t), -sin(t), sin(t), cos(t)) * s; float w = hash21(big) > 0.5 ? 190.0 : 260.0; vec2 c = r / vec2(w, w * 2.1); c.x += hash21(vec2(floor(c.y), 5.0) + big) * 0.8; vec2 id = floor(c), e = abs(fract(c) - 0.5); float h = hash21(id + big * 7.0);
  vec3 k = h < 0.24 ? vec3(0.34, 0.25, 0.055) : h < 0.42 ? vec3(0.075, 0.15, 0.022) : h < 0.56 ? vec3(0.15, 0.2, 0.035) : h < 0.68 ? vec3(0.16, 0.085, 0.045) : h < 0.8 ? vec3(0.42, 0.35, 0.05) : h < 0.87 ? vec3(0.15, 0.1, 0.17) : vec3(0.05, 0.1, 0.03);
  edge = max(smoothstep(0.5 - 7.0 / w - px / w, 0.5 - 3.0 / w, e.x), smoothstep(0.5 - 3.5 / w - px / w * 0.5, 0.5 - 1.5 / w, e.y)) * (1.0 - smoothstep(20.0, 90.0, px)); float row = 0.5 + 0.5 * sin(r.x * 1.1); return k * (0.84 + 0.32 * hash21(id * 1.7)) * mix(1.0, 0.72 + 0.4 * row, 1.0 - smoothstep(0.6, 1.8, px));
}
void ground(vec2 s, vec4 A, vec4 B, float px, out vec3 col, out vec3 bump, out float wet, out float lights) {
  vec4 d1 = texture2D(uDet, s / 2048.0), d2 = texture2D(uDet, s / 256.0), d3 = texture2D(uDet, s / 32.0), d4 = texture2D(uDet, s / 4.0); float n1 = d1.r - 0.5, n2 = d2.r - 0.5, n3 = d3.r - 0.5, n4 = d4.r - 0.5, h = A.r, steep = length(A.gb);
  float near1 = 1.0 - smoothstep(8.0, 60.0, px), near2 = 1.0 - smoothstep(0.8, 6.0, px), rock = smoothstep(0.42, 0.72, steep + n1 * 0.5 + n2 * 0.35 * near1), snow = smoothstep(1750.0, 2250.0, h + n1 * 900.0 + n2 * 300.0 - steep * 420.0);
  // Every stretch of it has a colour of its own.
  float tone = B.r + n1 * 0.55; col = mix(DRY, GRASS, smoothstep(0.12, 0.6, tone)); col = mix(col, vec3(0.03, 0.1, 0.035), smoothstep(0.62, 1.05, tone) * 0.7); col = mix(col, vec3(0.17, 0.11, 0.07), smoothstep(900.0, 1700.0, h + n1 * 700.0) * 0.75); col *= 1.0 + n1 * 0.7 + n2 * 0.5 * near1 + n3 * 0.5 * near2;
  float woods = smoothstep(0.35, 0.6, B.g + n2 * 0.5 * near1 + n1 * 0.25); vec3 leaf = mix(WOOD, vec3(0.05, 0.075, 0.012), smoothstep(0.7, 0.2, B.r)); leaf = mix(leaf, vec3(0.2, 0.075, 0.015), smoothstep(0.62, 0.7, texture2D(uDet, s / 32768.0).r + n1 * 0.2) * 0.8); col = mix(col, leaf * (1.0 + n2 * 1.6 * near1 + n3 * 1.8 * near2), woods * (1.0 - rock * 0.7));
  float edge; vec3 fld = fields(s, px, edge); float fk = smoothstep(0.35, 0.55, B.a + n1 * 0.3); col = mix(col, mix(fld * (1.0 + n3 * 0.4 * near2), WOOD * 1.3, edge * 0.85), fk * (1.0 - rock));
  col = mix(col, ROCK * (1.0 + n1 * 0.8 + n2 * 0.9 * near1 + n3 * 0.7 * near2), rock); col = mix(col, SAND * (1.0 + n2 * 0.4 * near1), (1.0 - smoothstep(5.0, 17.0, h + n2 * 9.0 * near1)) * (1.0 - rock) * (1.0 - B.b)); col = mix(col, SNOW, snow * (1.0 - rock * 0.6));
  // Streets. The houses stand on them by themselves when anybody is near enough to see.
  float tw = smoothstep(0.1, 0.45, B.b + n2 * 0.4 * near1); vec2 c = s / 64.0, g = abs(fract(c) - 0.5); float lane = smoothstep(0.38, 0.44, max(g.x, g.y)); vec3 brick = mix(vec3(0.26, 0.12, 0.07), vec3(0.33, 0.26, 0.19), hash21(floor(c * 2.0))); col = mix(col, mix(mix(vec3(0.07, 0.11, 0.035), brick, 0.3 + 0.35 * smoothstep(3.0, 20.0, px)), vec3(0.24, 0.21, 0.17), lane * (1.0 - smoothstep(6.0, 30.0, px)) + 0.2), tw * 0.9);
  // A lamp at every other door, and from further off, all of them at once.
  vec2 cell = floor(s / 32.0), at = fract(s / 32.0) - 0.5 - (vec2(hash21(cell), hash21(cell + 9.0)) - 0.5) * 0.6; float on = step(0.45, hash21(cell + 4.0)); lights = tw * mix(on * 26.0 * exp(-dot(at, at) * 90.0), 0.62, smoothstep(5.0, 26.0, px)); lights += fk * step(0.985, hash21(floor(s / 128.0))) * mix(60.0 * exp(-dot(fract(s / 128.0) - 0.5, fract(s / 128.0) - 0.5) * 900.0), 0.2, smoothstep(5.0, 30.0, px));
  bump = vec3(d1.gb - 0.5, 0.0) * (0.35 + 0.9 * rock) + vec3(d2.gb - 0.5, 0.0) * near1 * (0.28 + 1.0 * rock + 0.7 * woods) + vec3(d3.gb - 0.5, 0.0) * near2 * (0.3 + 0.6 * rock + 0.8 * woods) + vec3(d4.gb - 0.5, 0.0) * 0.4 * (1.0 - smoothstep(0.1, 0.8, px)); bump *= 1.0 - 0.6 * snow; wet = 0.0;
}
/** Ground or water, lit. \`p\` frame axes, \`eye\` toward whoever is looking. */
vec3 landLook(vec3 p, vec2 s, float dth, vec3 eye, float px) {
  vec2 uv = lieAt(dth, s.y); vec4 A = texture2D(uLieA, uv), B = texture2D(uLieB, uv); float h = A.r, w = level(dth, s.y), day = dayAt(p); vec3 al, up; axesAt(dth, al, up); vec3 way = sunWay(p, day, dth), sun = sunHere(p, day); vec3 c;
  if (h > w) {
    vec3 col, bump; float wet, lights; ground(s, A, B, px, col, bump, wet, lights); vec3 n = normalize(up - al * (A.g * 1.35 + bump.x) + vec3(0.0, 0.0, 1.0) * (A.b * 1.35 - bump.y)); float open = mix(0.42, 1.12, A.a), nl = max(dot(n, way), 0.0);
    c = col * (sun * 0.3183 * nl * smoothstep(0.0, 0.42, A.a + 0.12) + skyHere(day, dot(n, up)) * open); c += vec3(1.0, 0.52, 0.18) * lights * 1.5 * (1.0 - smoothstep(0.05, 0.5, day));
    float line = 1.0 - smoothstep(0.0, 5.0, h - w); c *= 1.0 - 0.4 * line * (1.0 - smoothstep(4.0, 30.0, px));
  } else {
    float deep = w - h, t = uTurn.z, fine = 1.0 - smoothstep(2.0, 40.0, px); vec2 k1 = texture2D(uDet, s / 512.0 + vec2(t * 0.006, t * 0.004)).gb - 0.5, k2 = texture2D(uDet, s / 128.0 - vec2(t * 0.013, -t * 0.011)).gb - 0.5, k3 = texture2D(uDet, s / 16.0 + vec2(t * 0.05, t * 0.03)).gb - 0.5, k = k1 * 0.12 + k2 * 0.12 * fine + k3 * 0.1 * (1.0 - smoothstep(0.2, 3.0, px));
    vec3 n = normalize(up + al * k.x + vec3(0.0, 0.0, 1.0) * k.y); float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, eye), 0.0), 5.0), rough = 90.0 / (1.0 + px * 0.03); vec3 body = mix(vec3(0.09, 0.3, 0.27), vec3(0.008, 0.055, 0.09), smoothstep(2.0, 46.0, deep)); body = mix(body, SAND * 0.8, exp(-deep * 0.22) * 0.6);
    // The sun in it where it really is, not where it pretends to be.
    vec3 hv = normalize(normalize(uSunF - p) + eye); float gl = pow(max(dot(n, hv), 0.0), rough * 4.0) * rough * 0.05; c = body * (sun * 0.3183 * 0.9 + skyHere(day, 1.0)) + skyHere(day, 1.0) * fr * 1.5 + sun * gl * (0.05 + fr);
    float surf = (1.0 - smoothstep(0.5, 9.0, deep + (texture2D(uDet, s / 64.0 + vec2(0.0, t * 0.01)).r - 0.5) * 9.0 + 2.5 * sin(t * 0.7 + s.x * 0.01 + s.y * 0.013))) * (1.0 - smoothstep(6.0, 60.0, px)); surf += smoothstep(9.0, 40.0, uWave.z) * smoothstep(0.42, 0.72, texture2D(uDet, mat2(0.8, 0.6, -0.6, 0.8) * s / 777.0 + t * 0.013).r * (0.35 + 1.3 * texture2D(uDet, mat2(0.28, 0.96, -0.96, 0.28) * s / 6100.0).r)) * 0.55 * (1.0 - smoothstep(90.0, 500.0, px)); { float w = surge(roundAt(p) + uTurn.y); surf += smoothstep(14.0, 90.0, w) * smoothstep(0.3, 0.6, texture2D(uDet, s / 300.0 + vec2(t * 0.25, 0.0)).r) * 0.25 * (0.4 + 1.2 * texture2D(uDet, mat2(0.6, 0.8, -0.8, 0.6) * s / 1900.0).r) * 2.0; } c = mix(c, vec3(0.75, 0.82, 0.86) * (sun * 0.25 + skyHere(day, 1.0)), clamp(surf, 0.0, 0.85));
  }
  return c;
}`;
const FRAG = /* glsl */ `${LOG_F}
${RING_GLSL}
${LEVEL_GLSL}
${PAINT_GLSL}
varying vec3 vP; varying vec2 vS; varying float vH, vDth;
void main() {
  #include <logdepthbuf_fragment>
  vec3 e = uEye - vP; float l = max(length(e), 0.1), px = length(fwidth(vS)) * 0.6;
  gl_FragColor = vec4(max(landLook(vP, vS, vDth, e / l, px), vec3(0.0)), 1.0);
}`;

/** The land and the water, all the way round: patches that get smaller toward the eye. */
export class Land {
  readonly mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private m: THREE.ShaderMaterial; private tile: THREE.InstancedBufferAttribute; private far: THREE.InstancedBufferAttribute; private n = 0; private most = 420; private reach: number; private deep: number;
  private cone = new THREE.Frustum(); private mat = new THREE.Matrix4(); private ball = new THREE.Sphere();
  constructor(private world: World, private L: RingLight) {
    const N = world.tier === 'least' ? 16 : world.tier === 'low' ? 20 : world.tier === 'medium' ? 22 : 30, p: number[] = [], ix: number[] = []; this.reach = { least: 1.5, low: 1.7, medium: 1.95, high: 2.6 }[world.tier]; this.deep = world.tier === 'least' ? 5 : 6;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) p.push(i, j, 0); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * (N + 1) + i; ix.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2); }
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.tile = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4); this.far = new THREE.InstancedBufferAttribute(new Float32Array(this.most), 1); for (const x of [this.tile, this.far]) x.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTile', this.tile); g.setAttribute('aFar', this.far); g.instanceCount = 0;
    this.m = new THREE.ShaderMaterial({ vertexShader: VERT.replace('void main()', `${LEVEL_GLSL}\nvoid main()`), fragmentShader: FRAG, uniforms: { ...L.u, uGrid: { value: N } }, side: THREE.DoubleSide }); this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false;
  }
  /** Which patches, for an eye that is there. */
  update(modelView: THREE.Matrix4, projection: THREE.Matrix4) {
    this.cone.setFromProjectionMatrix(this.mat.multiplyMatrices(projection, modelView), this.world.camera.coordinateSystem, this.world.renderer.capabilities.reversedDepthBuffer); this.n = 0; const W = 26, w = (Math.PI * 2) / W, first = Math.round(-this.L.th0 / w);
    for (let i = 0; i < W; i++) this.split(near((first + i) * w + near(this.L.th0 * 0)) , -HALF, w, HALF * 2, 0);
    this.g.instanceCount = this.n; for (const x of [this.tile, this.far]) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * x.itemSize); x.needsUpdate = true; }
  }
  private split(th: number, z: number, w: number, d: number, lvl: number) {
    const e = this.L.eye, s = R * th, l = R * w, mid = near(th + w / 2 - e.x / R) * R, dx = Math.max(0, Math.abs(mid) - l / 2), dz = Math.max(0, Math.abs(z + d / 2 - e.z) - d / 2), away = Math.hypot(dx, dz, e.y); void s;
    if (lvl < this.deep && away < d * this.reach) { for (let k = 0; k < 4; k++) this.split(th + (k & 1 ? w / 2 : 0), z + (k >> 1 ? d / 2 : 0), w / 2, d / 2, lvl + 1); return; }
    if (this.n >= this.most) return; const a = th + w / 2, r = R - 1500; this.ball.center.set(r * Math.sin(a), R - r * Math.cos(a), z + d / 2); this.ball.radius = Math.hypot(l, d) / 2 + 3200; if (!this.cone.intersectsSphere(this.ball)) return;
    const o = this.n++ * 4, t = this.tile.array as Float32Array; t[o] = th; t[o + 1] = z; t[o + 2] = w; t[o + 3] = d; (this.far.array as Float32Array)[o / 4] = d * this.reach;
  }
  get count() { return this.n; }
  dispose() { this.g.dispose(); this.m.dispose(); }
}
