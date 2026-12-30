import * as THREE from 'three';
import type { Rgb } from '../core/math';
import { FxFollow } from './life-mesh';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

/** What sort of light one of them is. */
const K = { halo: 0, wash: 1, spot: 2, bolt: 3 } as const;
const MOST = 72, CONES = 5;

/**
 * The light police bring with them, though there are no lamps in it: halos round their beacons, red and blue on the walls and paving round
 * about, searchlights with a beam to them, and shots. All of it is added over a finished picture, by where that picture says things are.
 */
export class PoliceFx {
  private sky: FxFollow;
  private root = new THREE.Group();
  private g = new THREE.InstancedBufferGeometry(); private cone = new THREE.InstancedBufferGeometry();
  private a: THREE.InstancedBufferAttribute[]; private b: THREE.InstancedBufferAttribute[];
  private flat: THREE.ShaderMaterial; private tint: THREE.ShaderMaterial; private beam: THREE.ShaderMaterial;
  private n = 0; private m = 0;
  private lights: THREE.Mesh; private shine: THREE.Mesh; private beams: THREE.Mesh;

  constructor(private world: World, body: PlanetBody) {
    const at = (g: THREE.InstancedBufferGeometry, name: string, room: number) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute(name, q); return q; };
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.g.instanceCount = 0;
    this.a = ['iA', 'iB', 'iC'].map((k) => at(this.g, k, MOST));
    const p: number[] = [], idx: number[] = [], N = 28;
    for (let i = 0; i <= N; i++) for (const t of [0, 1]) p.push(Math.cos((i / N) * 6.28319), Math.sin((i / N) * 6.28319), t);
    for (let i = 0; i < N; i++) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    this.cone.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.cone.setIndex(idx); this.cone.instanceCount = 0;
    this.b = ['iA', 'iB', 'iC'].map((k) => at(this.cone, k, CONES));
    const uniforms = { ...body.lit, ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail } }, how = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
    this.flat = new THREE.ShaderMaterial({
      ...how, uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec3 vRay, vAt, vDir; flat varying vec4 vC; flat varying vec2 vKR; varying float vZ, vSeen;
        ${DEPTH_GLSL}
        void main() {
          vec3 c = (modelViewMatrix * vec4(iA.xyz, 1.0)).xyz; float r = iA.w, kind = iC.w;
          #ifdef ON
          bool here = kind > 0.5 && kind < 2.5;
          #else
          bool here = kind < 0.5 || kind > 2.5;
          #endif
          if (!here) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vQ = position.xy; vAt = c; vC = vec4(iC.rgb, iB.w); vKR = vec2(kind, r); vSeen = 1.0; vDir = mat3(modelViewMatrix) * iB.xyz; vZ = -c.z;
          vec2 P = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
          if (kind < 0.5) {
            // Seen or not seen, all of it at once, by whether its middle is.
            vec2 uv = c.xy * P / -c.z * 0.5 + 0.5; if (c.z > -0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vSeen = 0.0; for (int i = 0; i < 5; i++) { vec2 o = vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0) * 0.12 * P / -c.z * 0.5; vSeen += step(-0.35, viewDepth(clamp(uv + o, 0.001, 0.999)) + c.z) * 0.2; }
            c.xy += position.xy * r * (1.0 + -c.z * 0.006); gl_Position = projectionMatrix * vec4(c, 1.0); vRay = c;
          } else if (kind > 2.5) {
            vec3 d = vDir, v = normalize(c), s = normalize(cross(d, v)); c += d * (position.y * 0.5) + s * position.x * max(r, -c.z * 0.0012); gl_Position = projectionMatrix * vec4(c, 1.0); vRay = c; vZ = -c.z;
          } else {
            // Whatever part of the screen the ball it can reach might be in.
            vec2 n = position.xy, m = vec2(0.0), h = vec2(1.0);
            if (kind > 1.5) c += vDir * r * 0.5;
            float R = kind > 1.5 ? r * 0.62 : r; if (c.z > R) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            if (-c.z > R + 0.4) { float z0 = -c.z - R, z1 = -c.z + R; vec2 lo = min((c.xy - R) / z0, (c.xy - R) / z1) * P, hi = max((c.xy + R) / z0, (c.xy + R) / z1) * P; lo = clamp(lo, -1.0, 1.0); hi = clamp(hi, -1.0, 1.0); m = (lo + hi) * 0.5; h = (hi - lo) * 0.5; }
            vec2 ndc = m + n * h; vRay = vec3(ndc / P, -1.0); gl_Position = vec4(ndc, 0.0, 1.0);
          }
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vRay, vAt, vDir; flat varying vec4 vC; flat varying vec2 vKR; varying float vZ, vSeen; uniform vec2 uRes; uniform sampler2D uDetail;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float depth = viewDepth(gl_FragCoord.xy / uRes), kind = vKR.x;
          if (kind < 0.5) { float r = length(vQ); if (r > 1.0 || vSeen < 0.01) discard; float a = exp(-r * r * 9.0) * 0.9 + 0.35 * pow(1.0 - r, 3.0) + 0.5 * exp(-abs(vQ.y) * 26.0) * pow(1.0 - r, 2.0); gl_FragColor = vec4(vC.rgb * a * vSeen * smoothstep(1.0, 0.85, r), 0.0); return; }
          if (kind > 2.5) { if (depth < vZ) discard; float a = smoothstep(1.0, 0.0, abs(vQ.x)), l = smoothstep(-1.0, 0.8, vQ.y) * smoothstep(1.0, 0.9, vQ.y); gl_FragColor = vec4((vC.rgb * a + vec3(1.0) * pow(a, 6.0) * max(max(vC.r, vC.g), vC.b) * 0.7) * mix(1.0, l, vC.a), 0.0); return; }
          vec3 P = vRay * depth, to = vAt - P; float l = length(to), r = vKR.y; if (depth > 900.0) discard;
          vec3 n = normalize(cross(dFdx(P), dFdy(P))); to /= max(l, 0.05); float f = max(0.0, 1.0 - l / r); if (f <= 0.0) discard;
          vec3 d = texture2D(uDetail, P.xy * 0.02 + P.z * 0.03).rgb; float face = max(0.0, dot(n, to));
          if (kind < 1.5) { gl_FragColor = vec4(vC.rgb * f * f * (0.12 + 0.88 * face) / (1.0 + l * l * 0.05), 0.0); return; }
          // A round of light with a hard edge to it, a little brighter there, as a lens will.
          float k = dot(normalize(vDir), -to), e = (k - vC.a) / (1.0 - vC.a); if (e <= 0.0) discard;
          gl_FragColor = vec4(vC.rgb * smoothstep(0.0, 0.12, e) * (0.8 + 0.35 * smoothstep(0.35, 0.05, e)) * (0.25 + 0.75 * face) * smoothstep(0.0, 0.25, f), 0.0);
        }`,
    });
    // Light on a thing is the thing's own colour, brighter. What is there already is the best guess at that colour there is.
    this.tint = this.flat.clone(); this.tint.uniforms = uniforms; this.tint.defines = { ON: 1 }; this.tint.blendSrc = THREE.DstColorFactor;
    this.beam = new THREE.ShaderMaterial({
      ...how, uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 iA, iB, iC; varying vec3 vP, vN; varying float vT; flat varying vec3 vC;
        void main() {
          vec3 d = iB.xyz, e = normalize(abs(d.y) > 0.9 ? cross(d, vec3(1.0, 0.0, 0.0)) : cross(d, vec3(0.0, 1.0, 0.0))), f = cross(d, e), out1 = e * position.x + f * position.y; float t = position.z, r = mix(0.12, iB.w, t);
          vec4 v = modelViewMatrix * vec4(iA.xyz + d * (t * iA.w) + out1 * r, 1.0); vP = v.xyz; vT = t; vC = iC.rgb; vN = mat3(modelViewMatrix) * normalize(out1 * iA.w - d * iB.w); gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN; varying float vT; flat varying vec3 vC; uniform vec2 uRes; uniform sampler2D uDetail;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard;
          float edge = pow(abs(dot(normalize(vN), normalize(vP))), 2.2), n = texture2D(uDetail, gl_FragCoord.xy / uRes * 0.7 + vT * 0.9).r;
          vec3 q = vP - uPC; float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q));
          gl_FragColor = vec4(vC * edge * pow(1.0 - vT, 1.6) * (0.65 + 0.7 * n) * mix(0.3, 1.0, night) * smoothstep(0.0, 3.0, gap) * smoothstep(0.5, 4.0, -vP.z), 0.0);
        }`,
    });
    this.lights = new THREE.Mesh(this.g, this.flat); this.shine = new THREE.Mesh(this.g, this.tint); this.beams = new THREE.Mesh(this.cone, this.beam);
    for (const o of [this.shine, this.beams, this.lights]) { o.frustumCulled = false; o.renderOrder = 5; this.root.add(o); }
    this.sky = new FxFollow(body.group); this.sky.add(this.root); world.fx.add(this.sky);
  }
  begin(at: THREE.Vector3) { this.root.position.copy(at); this.n = this.m = 0; }
  private add(kind: number, p: THREE.Vector3, r: number, dx: number, dy: number, dz: number, w: number, c: Rgb, k: number) {
    if (this.n >= MOST) return;
    const i = this.n++, o = this.root.position;
    this.a[0]!.setXYZW(i, p.x - o.x, p.y - o.y, p.z - o.z, r); this.a[1]!.setXYZW(i, dx, dy, dz, w); this.a[2]!.setXYZW(i, c[0] * k, c[1] * k, c[2] * k, kind);
  }
  /** Round a lamp: how far across, and how bright. Planet axes, all of these. */
  halo(p: THREE.Vector3, r: number, c: Rgb, k: number) { this.add(K.halo, p, r, 0, 0, 0, 0, c, k); }
  /** On whatever stands within `r` of a lamp. */
  wash(p: THREE.Vector3, r: number, c: Rgb, k: number) { this.add(K.wash, p, r, 0, 0, 0, 0, c, k); }
  /** Where a searchlight falls, `reach` metres at most, `wide` half its angle; and the beam of it, as far as `len`. */
  search(p: THREE.Vector3, d: THREE.Vector3, reach: number, len: number, wide: number, c: Rgb, k: number, haze = 0.05) {
    this.add(K.spot, p, reach, d.x, d.y, d.z, Math.cos(wide), c, k);
    if (this.m >= CONES || !haze) return;
    const i = this.m++, o = this.root.position;
    this.b[0]!.setXYZW(i, p.x - o.x, p.y - o.y, p.z - o.z, len); this.b[1]!.setXYZW(i, d.x, d.y, d.z, Math.tan(wide) * len); this.b[2]!.setXYZW(i, c[0] * k * haze, c[1] * k * haze, c[2] * k * haze, 0);
  }
  /** A streak from one place to another, `thick` metres; `tail` 1 fades toward the first of them. */
  bolt(a: THREE.Vector3, b: THREE.Vector3, thick: number, c: Rgb, k: number, tail = 1) { mid.copy(a).add(b).multiplyScalar(0.5); this.add(K.bolt, mid, thick, b.x - a.x, b.y - a.y, b.z - a.z, tail, c, k); }
  end() {
    this.g.instanceCount = this.n; this.cone.instanceCount = this.m; this.lights.visible = this.shine.visible = this.n > 0; this.beams.visible = this.m > 0;
    if (this.n) for (const q of this.a) q.needsUpdate = true;
    if (this.m) for (const q of this.b) q.needsUpdate = true;
  }
  dispose() { this.world.fx.remove(this.sky); this.g.dispose(); this.cone.dispose(); this.flat.dispose(); this.tint.dispose(); this.beam.dispose(); }
}
const mid = new THREE.Vector3();
