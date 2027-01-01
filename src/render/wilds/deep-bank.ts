import * as THREE from 'three';
import { DEPTH_GLSL, FULLSCREEN_VERT, NOISE_GLSL } from '../shaders/common';
import type { World } from '../world';
import { LAY, SMOOTH } from './deep-sky';

type V3 = THREE.Vector3;
const BANK = /* glsl */ `
precision highp float; varying vec2 vUv;
uniform mat4 uInvProj; uniform mat3 uCamRot; uniform vec3 uAt, uShip, uSun, uSunE, uRoll, uSpark; uniform float uR, uK, uT, uFlash; uniform int uSteps; uniform highp sampler3D uVol;
${DEPTH_GLSL}
${NOISE_GLSL}
// Camera at nought, straight axes. Lobes of it stand out from the ball, and there is a clear place round the ship.
float thick(vec3 p, bool fine) {
  vec3 q = (p - uAt) / uR; float r = length(q), big = textureLod(uVol, q * 0.62 + uRoll, 0.0).r, d = big * 0.75 + (fine ? textureLod(uVol, q * 2.1 + uRoll * 2.3 + vec3(0.0, uT * 0.012, 0.0), 0.0).r : 0.55) * 0.5 - 0.47;
  d = d - smoothstep(0.35, 1.0, r) * 0.75 + 0.16; return clamp(d * 4.0, 0.0, 1.0) * smoothstep(130.0, 480.0, length(p - uShip) + 260.0 * (big - 0.55));
}
void main() {
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, nearNdc, 1.0); vec3 vd = normalize(v.xyz / v.w), rd = normalize(uCamRot * vd); float dist = viewDepth(vUv) / -vd.z;
  float b = dot(rd, uAt), D = b * b - dot(uAt, uAt) + uR * uR * 1.08; gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); if (D <= 0.0) return; D = sqrt(D);
  float t = max(b - D, 0.0), end = min(b + D, dist); if (end <= t) return; float ds = (end - t) / float(uSteps); t += ds * ign(gl_FragCoord.xy); vec3 L = vec3(0.0); float T = 1.0, c = dot(rd, uSun), ph = 0.45 + 0.35 / pow(max(1.36 - 1.2 * c, 0.05), 1.5);
  for (int i = 0; i < uSteps + uNil; i++) {
    vec3 p = rd * (t + float(i) * ds); float d = thick(p, true); if (d < 0.004) continue;
    float od = thick(p + uSun * uR * 0.16, false) + thick(p + uSun * uR * 0.42, false) * 1.6, lit = exp(-od * 1.9) * 0.85 + 0.15 * exp(-od * 0.4); vec3 e = p - uShip;
    vec3 S = uSunE * (lit * ph * 0.2 * (1.0 - 0.45 * exp(-d * 4.0)) * 1.45 + 0.012) + vec3(0.05, 0.06, 0.08) + uSpark * uFlash * 1.6 / (1.0 + dot(e, e) * 9e-6);
    float st = exp(-d * ds * 0.013 * uK); L += T * (1.0 - st) * S; T *= st; if (T < 0.015) break;
  }
  gl_FragColor = vec4(L, T);
}`;
/** One bank of cloud, anywhere there is a sky to hang it in: drawn small, and laid over the picture by its depth. */
export class Bank {
  readonly at = new THREE.Vector3(); readonly ship = new THREE.Vector3(); size = 100; /** How thick, 0 to 1. */ k = 0; flash = 0;
  private mesh: THREE.Mesh; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam = new THREE.Camera(); private quad: THREE.Mesh; private m: [THREE.ShaderMaterial, THREE.ShaderMaterial, THREE.ShaderMaterial]; private scale: number;
  constructor(private world: World) {
    const u = <T>(value: T) => ({ value }), D = world.pipe.depthUniforms, depth = { uDepth: D.uDepth, uLogFar: D.uLogFar }, o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, n = world.nearest;
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o); this.scale = { least: 0.25, low: 0.34, medium: 0.42, high: 0.5 }[world.tier];
    const mat = (f: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: f, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.m = [mat(BANK, { ...depth, uInvProj: u(new THREE.Matrix4()), uCamRot: u(new THREE.Matrix3()), uAt: u(new THREE.Vector3()), uShip: u(new THREE.Vector3()), uSun: u(n.sunDir.clone()), uSunE: u(n.sunE.clone().lerp(new THREE.Color(1, 1, 1).multiplyScalar((n.sunE.r + n.sunE.g + n.sunE.b) / 3), 0.45)), uRoll: u(new THREE.Vector3(Math.random(), Math.random(), Math.random())), uSpark: u(new THREE.Color(0.6, 0.7, 1)), uR: u(1), uK: u(0), uT: u(0), uFlash: u(0), uSteps: u({ least: 14, low: 18, medium: 28, high: 38 }[world.tier]), uNil: u(0), uVol: u(world.tex.volume) }), mat(SMOOTH, { ...depth, uSky: u(this.a.texture), uTexel: u(new THREE.Vector2()) }), mat(LAY, { ...depth, uSky: u(this.b.texture), uTexel: u(new THREE.Vector2()) })];
    Object.assign(this.m[2], { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m[0]); this.quad.frustumCulled = false; this.scene.add(this.quad); this.mesh = new THREE.Mesh(this.quad.geometry, this.m[2]); this.mesh.frustumCulled = false; this.mesh.renderOrder = -990; this.mesh.onBeforeRender = (r, _s, c) => this.draw(r as THREE.WebGLRenderer, c as THREE.PerspectiveCamera); this.mesh.visible = false; world.fx.add(this.mesh);
    void world.pipe.warm.ahead(this.scene, this.cam, this.quad, [[this.m[0], this.a], [this.m[1], this.b]]).then(() => { this.mesh.visible = true; });
  }
  private draw(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    const u = this.m[0].uniforms, S = this.world.pipe.size, w = Math.max(2, Math.ceil(S.x * this.scale)), h = Math.max(2, Math.ceil(S.y * this.scale)); if (this.a.width !== w || this.a.height !== h) { this.a.setSize(w, h); this.b.setSize(w, h); }
    u.uInvProj!.value = cam.projectionMatrixInverse; (u.uCamRot!.value as THREE.Matrix3).setFromMatrix4(cam.matrixWorld); (u.uAt!.value as V3).copy(this.at).sub(this.world.camPos); (u.uShip!.value as V3).copy(this.ship).sub(this.world.camPos); u.uR!.value = this.size; u.uK!.value = this.k; u.uT!.value = this.world.time; u.uFlash!.value = this.flash;
    for (const m of [this.m[1], this.m[2]]) (m.uniforms.uTexel!.value as THREE.Vector2).set(1 / w, 1 / h);
    const was = r.getRenderTarget(); for (const [m, t] of [[this.m[0], this.a], [this.m[1], this.b]] as const) { this.quad.material = m; r.setRenderTarget(t); r.render(this.scene, this.cam); } r.setRenderTarget(was);
  }
  dispose() { this.world.fx.remove(this.mesh); this.a.dispose(); this.b.dispose(); this.quad.geometry.dispose(); for (const m of this.m) m.dispose(); }
}
