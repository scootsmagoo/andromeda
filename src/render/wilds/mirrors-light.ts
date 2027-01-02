import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { overlay, type Over } from '../pipeline';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { REAL_GLSL } from '../sums';
import type { World } from '../world';
import { CAGE, STAR, type Glass } from './mirrors-plan';

/**
 * The light among the mirrors. One small star in the middle, a map of what stands in its way (six small pictures of the cage as the star sees it, one drawn anew each
 * frame), and up to a dozen beams. Everything here is lit by it, the dust shows it, and every mirror is asked in its own shader what it can see.
 */
type V3 = THREE.Vector3;
export const BEAMS = 16;
const F = (n: number) => n.toFixed(1);
export const LIGHT_GLSL = /* glsl */ `
uniform vec3 uCam, uSunD, uSunE, uShip; uniform float uStar, uTime, uSky, uCaged; uniform int uNil; uniform samplerCube uShade, uCube; uniform int uBeamN; uniform vec4 uBA[${BEAMS}], uBB[${BEAMS}], uBC[${BEAMS}];
/** How much of the star can be seen from out here, past the mirrors. */
float seen(vec3 p, float lod) { return uCaged < 0.5 ? 1.0 : mix(1.0, textureLod(uShade, p, lod).r, smoothstep(24500.0, 27000.0, length(p))); }
vec3 beamsOn(vec3 p, vec3 n, float wrap) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${BEAMS} + uNil; i++) {
    if (i >= uBeamN) break;
    vec3 a = uBA[i].xyz, d = uBB[i].xyz - a; float L = max(length(d), 1.0); d /= L; float z = dot(p - a, d); if (z < 30.0 || z > L + 3000.0) continue;
    float R = max(mix(uBA[i].w, uBB[i].w, min(z / L, 1.0)), 1.0), q = length(p - a - d * z) / R; if (q > 1.6) continue;
    c += uBC[i].rgb * (smoothstep(1.06, 0.8, q) + 0.12 * smoothstep(1.6, 1.0, q)) * mix(max(dot(n, -d), 0.0), 1.0, wrap);
  }
  return c;
}
vec3 lightAt(vec3 p, vec3 n) {
  float r = max(length(p), ${F(STAR)}), k = 24000.0 / r; vec3 l = -p / r;
  vec3 c = vec3(1.0, 0.86, 0.62) * (uStar * 4.6 * min(k, 2.5) * max(dot(n, l), 0.0) * seen(p, 1.0));
  c += uSunE * (0.11 * max(dot(n, uSunD), 0.0)) + vec3(0.016, 0.019, 0.03) + vec3(0.05, 0.034, 0.016) * uStar * (0.6 + 0.4 * dot(n, l)) * min(k, 1.5);
  return c + beamsOn(p, n, 0.0) * 1.7;
}
/** What is to be seen from \`p\` looking along \`R\`: the stars, the star, the other mirrors, the beams, and the player going by. \`w\` is how rough the looking glass is, in radians. */
vec3 env(vec3 p, vec3 R, float w) {
  vec3 c = textureLod(uCube, R, clamp(log2(max(w, 1e-4) * 650.0), 0.0, 8.0)).rgb * uSky; float t = -dot(p, R), b = length(cross(p, R));
  if (uCaged > 0.5) {
    float B = -t, C = dot(p, p) - ${F(CAGE * CAGE)}, D = B * B - C;
    if (D > 0.0) {
      float q = sqrt(D), th = C > 0.0 ? -B - q : -B + q, lod = clamp(log2(max(w, 1e-4) * 160.0), 0.0, 6.0);
      if (th > 0.0) { float m = (1.0 - textureLod(uShade, p + R * th, lod).r) * smoothstep(600.0, 3500.0, th); c = mix(c, uStar * (C > 0.0 ? vec3(0.30, 0.17, 0.05) : vec3(0.95, 0.74, 0.46) * (0.45 + 0.75 * textureLod(uShade, (p + R * th).yzx, 3.0).r)), m * 0.85); }
    }
  }
  if (t > 0.0) {
    float W = w * t + 40.0, s = ${F(STAR)}, e = s / (s + W * 0.7); c += vec3(1.0, 0.93, 0.8) * (34.0 * uStar * e * e * smoothstep(s + W, max(s - W, 0.0), b));
    c += mix(vec3(1.0, 0.86, 0.6), vec3(1.0, 0.62, 0.26), smoothstep(0.0, 9000.0, b)) * (uStar * (3.4 * exp(-max(b - s, 0.0) / (1700.0 + W)) + 0.85 * exp(-b / 7500.0)));
  }
  for (int i = 0; i < ${BEAMS} + uNil; i++) {
    if (i >= uBeamN) break;
    vec3 a = uBA[i].xyz, d = uBB[i].xyz - a; float L = max(length(d), 1.0); d /= L; vec3 o = p - a; float k = dot(R, d), den = max(1.0 - k * k, 1e-3), e = dot(R, o), f = dot(d, o), s = max((k * f - e) / den, 0.0), z = clamp(f + k * s, 0.0, L);
    float rb = max(mix(uBA[i].w, uBB[i].w, z / L), 1.0) + w * s, q = length(o + R * s - d * z) / rb; if (s > 60.0) c += uBC[i].rgb * (0.4 * exp(-q * q * 1.6) * smoothstep(0.0, 400.0, s) * min(inversesqrt(den), 2.5));
  }
  vec3 h = uShip - p; float g = dot(h, R); if (g > 4.0) { float q = length(h - R * g), W = 9.0 + w * g; c += vec3(0.75, 0.88, 1.0) * (3.0 * smoothstep(W * 1.4, W * 0.6, q) * min(1.0, 60.0 / W) + 0.35 * exp(-q / (30.0 + W))); }
  return c;
}`;

/** The dust, and the star shining through the gaps in the cage. Steps are even in angle as the star sees it, which makes the falling off of the light come out by itself. */
const DUST = /* glsl */ `
precision highp float; varying vec2 vUv;
${DEPTH_GLSL}
${NOISE_GLSL}
uniform vec2 uTan; uniform mat3 uRot; uniform vec3 uCam; uniform samplerCube uShade; uniform highp sampler3D uVol; uniform int uSteps; uniform float uStar, uTime, uLod;
#define OUT 66000.0
void main() {
  vec3 vd = vec3((vUv * 2.0 - 1.0) * uTan, -1.0); float vl = length(vd); vec3 rd = uRot * (vd / vl); float D = viewDepth(vUv) * vl, tc = -dot(uCam, rd), b2 = max(dot(uCam, uCam) - tc * tc, 0.0), b = max(sqrt(b2), 260.0), h = OUT * OUT - b2;
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); if (h <= 0.0) return; h = sqrt(h); float t0 = max(tc - h, 0.0), t1 = min(tc + h, D); if (t1 <= t0) return;
  float p0 = atan(t0 - tc, b), p1 = atan(t1 - tc, b), dp = (p1 - p0) / float(uSteps), jit = ign(gl_FragCoord.xy), sum = 0.0, all = 0.0, near = 0.0;
  for (int i = 0; i < uSteps + uNil; i++) {
    float t = tc + b * tan(clamp(p0 + dp * (float(i) + jit), -1.5705, 1.5705)); vec3 p = uCam + rd * t; float r = max(length(p), 1.0), o = smoothstep(18500.0, 25000.0, r), v = textureLod(uShade, p, uLod).r;
    float n = textureLod(uVol, p * 0.000021 + vec3(0.0, uTime * 0.0006, 0.0), 0.0).r * 0.6 + textureLod(uVol, p * 0.000083, 0.0).b * 0.4;
    // Swept clean inside by so much light; thickest just beyond the mirrors, then thin.
    float dens = mix(0.07, 1.0, o) * (0.25 + 1.6 * smoothstep(0.3, 0.75, n)) * smoothstep(OUT, 34000.0, r), mu = dot(p / r, -rd), g = 1.35 - 1.1 * mu, ph = 0.24 + 0.42 / (g * sqrt(g));
    sum += dens * ph * mix(1.0, v, o); all += dens * ph; near += dens * (1.0 - o);
  }
  // The gaps show better than they ought to: a little more black in the shade, a little more light in the light.
  float k = sum / max(all, 1e-4), con = mix(k, k * k * k * k * 3.4, 0.9), L = all * con * dp * 9500.0 / b * uStar;
  vec3 c = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.93, 0.8), clamp(L * 0.55, 0.0, 1.0)) * (0.25 + 0.75 * smoothstep(0.0, 0.4, L)) * (L / (1.0 + 0.2 * L)) * 0.95;
  gl_FragColor = vec4(c, 1.0);
}`;
const LAY = /* glsl */ `varying vec2 vUv; uniform sampler2D uColor, uDust; uniform vec2 uPx; ${REAL_GLSL} void main() { vec2 o = uPx * 0.75; vec3 d = (texture2D(uDust, vUv + o).rgb + texture2D(uDust, vUv - o).rgb + texture2D(uDust, vUv + vec2(o.x, -o.y)).rgb + texture2D(uDust, vUv + vec2(-o.x, o.y)).rgb) * 0.25; gl_FragColor = vec4(real(texture2D(uColor, vUv).rgb + d), 1.0); }`;

const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
/** Six ways to look, as graphics cards count them: right, up and ahead for each side of the box. */
const SIDES: [number[], number[], number[]][] = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];
const TIERS = { least: [14, 0.25, 128, 260], low: [20, 0.34, 128, 700], medium: [38, 0.45, 256, 1700], high: [60, 0.5, 512, 2800] } as const;

export class Light {
  readonly u: Record<string, THREE.IUniform>; n = 0; readonly beams: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly motes: THREE.Mesh | null = null;
  private A: THREE.Vector4[]; private B: THREE.Vector4[]; private C: THREE.Vector4[]; private cube: THREE.WebGLCubeRenderTarget | null = null; private cast: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null; private stage = new THREE.Scene(); private eye = new THREE.Camera(); private side = 0; private trash: { dispose(): void }[] = [];
  private dust: THREE.ShaderMaterial | null = null; private lay: THREE.ShaderMaterial | null = null; private rt: THREE.WebGLRenderTarget | null = null; private m = new THREE.Matrix4();
  /** `caged`: with the thousand round it, and their shade, and the dust. Without, just the beams and what is lit by them. */
  constructor(private world: World, private at: V3, caged: boolean) {
    const u = <T,>(value: T) => ({ value }), many = () => Array.from({ length: BEAMS }, () => new THREE.Vector4()), T = TIERS[world.tier], depth = world.pipe.depthUniforms; this.A = many(); this.B = many(); this.C = many();
    if (caged) this.cube = new THREE.WebGLCubeRenderTarget(T[2], { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.u = { uCam: u(new THREE.Vector3()), uSunD: u(at.clone().normalize().negate()), uSunE: world.lit.uSunE, uShip: u(new THREE.Vector3(1e7, 0, 0)), uStar: u(1), uTime: u(0), uSky: world.sky.brightness, uCaged: u(caged ? 1 : 0), uNil: u(0), uShade: u(this.cube?.texture ?? world.sky.cube.texture), uCube: u(world.sky.cube.texture), uBeamN: u(0), uBA: u(this.A), uBB: u(this.B), uBC: u(this.C) };
    this.beams = this.shafts(); this.trash.push(this.beams.geometry, this.beams.material);
    if (!caged) return;
    this.motes = this.specks(T[3]); this.trash.push(this.motes.geometry, this.motes.material as THREE.Material, this.cube!);
    const tan = u(new THREE.Vector2(1, 1));
    this.dust = overlay(DUST, { uDepth: depth.uDepth, uLogFar: depth.uLogFar, uNil: u(0), uTan: tan, uRot: u(new THREE.Matrix3()), uCam: this.u.uCam!, uShade: this.u.uShade!, uVol: u(world.tex.volume), uSteps: u(T[0]), uStar: this.u.uStar!, uTime: this.u.uTime!, uLod: u(T[2] === 128 ? 0.6 : T[2] === 256 ? 1.3 : 2) });
    this.lay = overlay(LAY, { uColor: u(null), uDust: u(null), uPx: u(new THREE.Vector2()) }); this.trash.push(this.dust, this.lay); world.pipe.over.add(this.draw);
  }
  /** Everything that throws a shadow, by reference: the places never change, and `turn` is written to every frame by whoever turns them. */
  shade(glass: readonly Glass[], turn: THREE.InstancedBufferAttribute, spot: THREE.InstancedBufferAttribute) {
    const g = new THREE.InstancedBufferGeometry(), v: number[] = [0, 0, 0], ix: number[] = []; for (let i = 0; i < 6; i++) { const w = (i / 6) * Math.PI * 2; v.push(Math.cos(w), Math.sin(w), 0); ix.push(0, i + 1, ((i + 1) % 6) + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.setAttribute('aP', spot); g.setAttribute('aN', turn); g.instanceCount = glass.length;
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() } }, vertexShader: `attribute vec4 aP, aN; uniform vec3 uR, uU, uF; ${TURN_GLSL} void main() { vec3 x, y; axes(aN, x, y); vec3 p = aP.xyz + (x * position.x + y * position.y) * aP.w; gl_Position = vec4(dot(p, uR), dot(p, uU), 0.5 * dot(p, uF), dot(p, uF)); }`, fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' });
    this.cast = new THREE.Mesh(g, mat); this.cast.frustumCulled = false; this.stage.add(this.cast); this.stage.background = new THREE.Color(1, 1, 1); this.trash.push(g, mat); const cast = this.cast; this.cast = null;
    void this.world.pipe.warm.ahead(this.stage, this.eye, cast, [[mat, this.cube]]).then(() => { if (!this.trash.length) return; this.cast = cast; for (let i = 0; i < 6; i++) this.look(); });
  }
  /** One side of the box. */
  private look() {
    if (!this.cast || !this.cube) return; const r = this.world.renderer, s = SIDES[this.side]!, m = this.cast.material.uniforms, old = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), auto = r.autoClear;
    m.uR!.value.set(...s[0]); m.uU!.value.set(...s[1]); m.uF!.value.set(...s[2]); r.setRenderTarget(this.cube, this.side); r.setClearColor(0xffffff, 1); r.autoClear = true; r.render(this.stage, this.eye); r.setRenderTarget(old); r.setClearColor(col, al); r.autoClear = auto; this.side = (this.side + 1) % 6;
  }
  reset() { this.n = 0; }
  /** A beam from one place to another, own axes. `c` is its colour and how strong it is; `hard` how much it looks like a solid thing. */
  add(a: V3, b: V3, ra: number, rb: number, r: number, g: number, bl: number, hard = 1) { if (this.n >= BEAMS || r + g + bl < 0.002) return; const i = this.n++; this.A[i]!.set(a.x, a.y, a.z, ra); this.B[i]!.set(b.x, b.y, b.z, rb); this.C[i]!.set(r, g, bl, hard); }
  /** Where the eye is, for whoever is about to be drawn. */
  readonly sync = () => { this.u.uCam!.value.copy(this.world.camPos).sub(this.at); };
  /** After the beams are in. */
  flush(time: number, ship: V3 | null) { const u = this.u; this.sync(); u.uTime!.value = time % 3600; u.uBeamN!.value = this.n; if (ship) u.uShip!.value.copy(ship).sub(this.at); this.beams.visible = this.n > 0; this.beams.geometry.instanceCount = this.n; this.look(); if (this.world.tier === 'high') this.look(); }
  private shafts() {
    const g = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(2, 2, 1); g.setAttribute('position', box.getAttribute('position')); g.setIndex(box.index); box.dispose(); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(BEAMS).map((_, i) => i), 1)); const depth = this.world.pipe.depthUniforms;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, side: THREE.BackSide, uniforms: { ...depth, uCam: this.u.uCam!, uTime: this.u.uTime!, uBA: this.u.uBA!, uBB: this.u.uBB!, uBC: this.u.uBC!, uNil: this.u.uNil!, uVol: { value: this.world.tex.volume }, uTaps: { value: this.world.quality === 'low' ? 2 : 4 } },
      vertexShader: /* glsl */ `attribute float aI; uniform vec4 uBA[${BEAMS}], uBB[${BEAMS}], uBC[${BEAMS}]; uniform vec3 uCam; varying float vW; varying vec3 vP, vX, vY, vZ, vO; varying vec4 vC; varying vec3 vR;
        void main() { int i = int(aI + 0.5); vec3 a = uBA[i].xyz, d = uBB[i].xyz - a; float L = max(length(d), 1.0); d /= L; vec3 x = normalize(abs(d.y) < 0.9 ? cross(vec3(0.0, 1.0, 0.0), d) : cross(vec3(1.0, 0.0, 0.0), d)), y = cross(d, x); float w = max(uBA[i].w, uBB[i].w) * 1.5;
          vec3 p = a + (x * position.x + y * position.y) * w + d * ((position.z + 0.5) * L); vP = p; vX = x; vY = y; vZ = d; vO = uCam - a; vR = vec3(uBA[i].w, uBB[i].w, L); vC = uBC[i]; vec4 q = modelViewMatrix * vec4(p, 1.0); vW = -q.z; gl_Position = projectionMatrix * q; }`,
      fragmentShader: /* glsl */ `varying float vW; varying vec3 vP, vX, vY, vZ, vO, vR; varying vec4 vC; uniform vec3 uCam; uniform float uTime; uniform int uNil, uTaps; uniform vec2 uRes; uniform highp sampler3D uVol;
        ${DEPTH_GLSL}
        void main() {
          vec3 rd = vP - uCam; float far = length(rd); rd /= max(far, 1e-3); mat3 M = mat3(vX, vY, vZ); vec3 o = vO * M, d = rd * M; float L = vR.z, k = (vR.y - vR.x) / L, w = 1.4, r0 = vR.x * w, kk = k * w;
          // Where the line of sight goes into the cone, and out.
          float R0 = r0 + kk * o.z, A = dot(d.xy, d.xy) - kk * kk * d.z * d.z, B = dot(o.xy, d.xy) - kk * R0 * d.z, C = dot(o.xy, o.xy) - R0 * R0, t0, t1;
          if (abs(A) < 1e-7) { if (C > 0.0) discard; t0 = 0.0; t1 = far; } else { float q = B * B - A * C; if (q < 0.0) discard; q = sqrt(q); t0 = (-B - q) / A; t1 = (-B + q) / A; if (A < 0.0) { if (C < 0.0) { t0 = 0.0; t1 = far; } else discard; } }
          float za = -o.z / (abs(d.z) < 1e-6 ? 1e-6 : d.z), zb = (L - o.z) / (abs(d.z) < 1e-6 ? 1e-6 : d.z); t0 = max(max(t0, min(za, zb)), 0.0); t1 = min(t1, max(za, zb));
          t1 = min(t1, viewDepth(gl_FragCoord.xy / uRes) * far / max(vW, 1e-3)); if (t1 <= t0) discard;
          float s = 0.0, n = float(uTaps), R = 1.0;
          for (int i = 0; i < uTaps + uNil; i++) {
            float f = (float(i) + 0.5) / n; vec3 p = o + d * mix(t0, t1, f); R = max(vR.x + k * p.z, 1.0); vec2 c = p.xy / R; float q = length(c);
            // Threads that run the whole length of it, dust drifting through, and a brighter skin.
            float th = textureLod(uVol, vec3(c * 0.42, 0.37 + uTime * 0.002), 0.0).b, st = textureLod(uVol, vec3(c * 1.7, uTime * 0.004), 0.0).r, du = textureLod(uVol, (p + vec3(0.0, 0.0, -uTime * 60.0)) * vec3(0.00021, 0.00021, 0.00009), 0.0).r;
            s += (smoothstep(1.03, 0.9, q) * (0.35 + 0.65 * q * q) + 0.10 * smoothstep(1.4, 0.95, q)) * (0.6 + 0.7 * smoothstep(0.3, 0.7, th) + 0.55 * smoothstep(0.42, 0.72, st)) * (0.55 + 0.9 * du) * smoothstep(0.0, R * 0.25, p.z + 1.0);
          }
          float ch = (t1 - t0) / R, mu = dot(-d, vec3(0.0, 0.0, 1.0)), I = 2.1 * s / n * (1.0 - exp(-ch * 0.62)) * (0.75 + 0.9 * max(mu, 0.0) * max(mu, 0.0)); vec3 c = vC.rgb * I * (1.0 - 0.72 * smoothstep(1.0, 0.55, length(o.xy) / max(R0, 1.0)) * step(0.0, o.z) * step(o.z, L)); float l = dot(c, vec3(0.34));
          // The brightest of it goes white.
          gl_FragColor = vec4(mix(c, vec3(l), clamp((l - 0.8) * 0.16 * vC.w, 0.0, 0.7)) * (0.5 + 0.5 * vC.w), 0.0);
        }` }));
    m.frustumCulled = false; m.renderOrder = 4; m.onBeforeRender = this.sync; return m;
  }
  /** Dust near the ship: gold in the light, nothing out of it. */
  private specks(n: number) {
    const r = new Rng(0x90d), g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < n; i++) s.set([r.next(), r.next(), r.next(), r.next()], i * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; const depth = this.world.pipe.depthUniforms;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: { ...depth, ...this.u, uFold: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `attribute vec4 aS; uniform vec3 uFold; uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying float vW; ${LIGHT_GLSL}
        void main() { float S = aS.w < 0.6 ? 1050.0 : 4200.0; vec3 q = fract(aS.xyz - uFold * (4200.0 / S)) - 0.5, p = uCam + q * S; float r = max(length(p), 1.0), e = uStar * smoothstep(60000.0, 20000.0, r); vec3 v = (modelViewMatrix * vec4(p, 1.0)).xyz; float far = max(-v.z, 1.0), pix = 2.0 * far / (projectionMatrix[1][1] * uRes.y), z = (0.5 + 1.6 * fract(aS.w * 7.3)) * (S > 1100.0 ? 3.0 : 1.0), w = max(z, pix);
          vC = (vec3(1.0, 0.76, 0.42) * 1.5 * e * seen(p, 1.0) + beamsOn(p, vec3(0.0), 1.0) * 1.6) * min(z * z / (w * w) * 3.0, 1.0) * smoothstep(0.5, 0.35, max(max(abs(q.x), abs(q.y)), abs(q.z))) * (0.6 + 0.4 * sin(uTime * 3.0 + aS.x * 40.0));
          vQ = position.xy; vW = far; gl_Position = v.z > -2.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v.xy + position.xy * w, v.z, 1.0); }`,
      fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float r = dot(vQ, vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vW) discard; gl_FragColor = vec4(vC * (1.0 - r), 0.0); }` }));
    m.frustumCulled = false; m.renderOrder = 5; const f = (m.material as THREE.ShaderMaterial).uniforms.uFold!.value as V3; m.onBeforeRender = () => { this.sync(); const p = this.world.camPos, w = (v: number) => (((v / 4200) % 1) + 1) % 1; f.set(w(p.x), w(p.y), w(p.z)); }; return m;
  }
  private draw: Over = (at, to, pass, camera) => {
    this.sync(); const c = this.u.uCam!.value as V3; if (!this.dust || !this.lay || c.lengthSq() > 9e10) return false; const k = TIERS[this.world.tier][1], w = Math.max(8, Math.round(to.width * k)), h = Math.max(8, Math.round(to.height * k));
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
    const e = camera.projectionMatrixInverse.elements, u = this.dust.uniforms; u.uTan!.value.set(e[0]!, e[5]!); u.uRot!.value.setFromMatrix4(this.m.makeRotationFromQuaternion(camera.quaternion)); pass(this.dust, this.rt); this.lay.uniforms.uColor!.value = at; this.lay.uniforms.uDust!.value = this.rt.texture; this.lay.uniforms.uPx!.value.set(1 / w, 1 / h); pass(this.lay, to); return true;
  };
  dispose() { this.world.pipe.over.delete(this.draw); this.rt?.dispose(); for (const t of this.trash) t.dispose(); this.trash.length = 0; }
}
/** The same two directions as `basis` in the plan. */
export const TURN_GLSL = /* glsl */ `void axes(vec4 n, out vec3 x, out vec3 y) { x = normalize(cross(abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), n.xyz)); y = cross(n.xyz, x); float c = cos(n.w * 6.2831853), s = sin(n.w * 6.2831853); vec3 a = x; x = x * c + y * s; y = y * c - a * s; }`;
