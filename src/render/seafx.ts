import * as THREE from 'three';
import { FxFollow } from './life-mesh';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

/** Water between something in it and the eye: `uBeamC` and `uScat` from the planet's view. */
const HAZE = /* glsl */ `uniform vec3 uBeamC; uniform vec4 uTorch, uTorchD; uniform mat3 uVW;
  /** What the lamp throws on something small at p, view axes. */
  vec3 torchOn(vec3 p) { vec3 q = p - uVW * uTorch.xyz; float l = max(length(q), 0.3); return vec3(1.0, 0.95, 0.86) * uTorch.w * smoothstep(uTorchD.w, mix(uTorchD.w, 1.0, 0.5), dot(q / l, uVW * uTorchD.xyz)) * exp(-uBeamC * l) / (l * l + 0.5); }`;
const MOTES = 1500, BOX = 13, MOST = 420;

/** What hangs in the water and what goes up through it: specks that catch the light, and bubbles. There is one of these for as long as anybody is in the sea. */
export class SeaFx {
  private motes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private air: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private sky: FxFollow; private root = new THREE.Group();
  private u: Record<string, THREE.IUniform>;
  private cam = new THREE.Vector3(); private drift = new THREE.Vector3(); private o = new THREE.Vector3(1e12, 0, 0); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  // Bubbles, planet axes from `o`.
  private n = 0; private p = new Float32Array(MOST * 3); private v = new Float32Array(MOST * 3); private s = new Float32Array(MOST); private age = new Float32Array(MOST); private life = new Float32Array(MOST); private mud = new Uint8Array(MOST);
  private aP: THREE.InstancedBufferAttribute; private aK: THREE.InstancedBufferAttribute;
  constructor(private world: World, readonly body: PlanetBody) {
    const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
    const U = body.view.under, glow = body.def.flora?.glow ?? 0;
    this.u = { ...body.lit, ...world.pipe.depthUniforms, uBeamC: U.uBeamC, uScat: U.uScat, uTorch: U.uTorch, uTorchD: U.uTorchD, uVW: { value: new THREE.Matrix3() }, uTime: { value: 0 }, uOff: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, uDetail: { value: world.tex.detail }, uSand: { value: new THREE.Color(...body.def.palette.sand) }, uGlow: { value: body.def.type === 'exotic' ? 0.5 + glow : 0.12 } };
    const blend = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    const g = quad(), base = new Float32Array(MOTES * 4);
    for (let i = 0; i < MOTES; i++) base.set([(i * 0.8191725134) % 1, (i * 0.6710436067) % 1, (i * 0.5497004779) % 1, (i * 0.7548776662) % 1], i * 4);
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4));
    g.instanceCount = world.quality === 'low' ? 700 : MOTES;
    this.motes = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...blend, uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec4 aBase; uniform float uTime; uniform vec3 uOff; uniform mat3 uRot; uniform vec2 uRes; varying vec2 vQ; varying vec3 vP; varying vec2 vK;
        void main() {
          float r = aBase.w, t = uTime * (0.25 + 0.4 * r); vec3 s = vec3(sin(t + r * 40.0), sin(t * 0.8 + r * 71.0), cos(t * 1.1 + r * 23.0)) * 0.22;
          vec3 p = mod(aBase.xyz * ${BOX}.0 + uOff + s, ${BOX}.0) - ${(BOX / 2).toFixed(1)}; vec4 v = viewMatrix * vec4(uRot * p, 1.0); float d = length(v.xyz);
          // Most are dust. A few are flakes of something, turning over.
          float flake = step(0.93, r), size = mix(0.0016 + 0.0034 * r * r, 0.006 + 0.008 * fract(r * 57.0), flake), least = -v.z / (projectionMatrix[1][1] * uRes.y) * 1.2, w = max(size, least);
          vK = vec2(min(1.0, size * size / (w * w) * 1.6) * smoothstep(0.5, 0.3, d / ${BOX}.0) * smoothstep(0.2, 0.9, d) * mix(1.0, 0.55 + 0.45 * sin(t * 6.0 + r * 90.0), flake), r);
          vQ = position.xy; vP = v.xyz; float a = r * 60.0 + t * 2.0; vec2 q = position.xy * vec2(1.0, mix(1.0, 0.5, flake)); v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * q * w; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vP; varying vec2 vK; uniform vec2 uRes; uniform vec3 uScat; uniform float uGlow, uTime;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        ${HAZE}
        void main() {
          float r = length(vQ); if (r > 1.0) discard; float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard;
          vec3 up = normalize(-uPC); float a = (1.0 - r * r) * vK.x, f = max(dot(normalize(vP), uSunV), 0.0);
          vec3 c = (sunAt(vP) * (0.05 + 0.2 * f * f) + skyAt(vP, up) * 0.22) * mix(vec3(0.8), uScat * 6.0, 0.45) + torchOn(vP) * 0.05;
          // On some worlds a few of them are alive, and say so when it is dark.
          c += uScat * uGlow * step(0.86, vK.y) * (0.5 + 0.5 * sin(uTime * 1.7 + vK.y * 700.0)) * (1.0 - smoothstep(0.0, 0.6, dot(sunAt(vP), vec3(0.33)))) * 1.6;
          a *= 0.75; gl_FragColor = vec4(c * exp(-uBeamC * length(vP)) * a, a * 0.5);
        }`,
    }));
    const h = quad(), at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    h.setAttribute('aP', (this.aP = at(4))); h.setAttribute('aK', (this.aK = at(2))); h.instanceCount = 0;
    this.air = new THREE.Mesh(h, new THREE.ShaderMaterial({
      ...blend, uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec4 aP; attribute vec2 aK; varying vec2 vQ, vK; varying vec3 vP; varying float vMud; uniform float uTime; uniform vec2 uRes;
        void main() {
          vec4 v = modelViewMatrix * vec4(aP.xyz, 1.0); float w = aP.w, big = smoothstep(0.02, 0.09, w), wob = sin(uTime * 13.0 + aK.y * 50.0) * 0.16 * big;
          float least = -v.z / (projectionMatrix[1][1] * uRes.y) * 1.4; vMud = -aK.y; if (vMud > 0.5) { big = 0.0; wob = 0.0; } vK = vec2(aK.x * min(1.0, w * w / (least * least)), big); w = max(w, least);
          // Small ones are round. Big ones are flat mushrooms with a mind of their own.
          vQ = position.xy; vP = v.xyz; v.xy += position.xy * w * vec2(1.0 + 0.35 * big + wob, 1.0 - 0.3 * big - wob); gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ, vK; varying vec3 vP; varying float vMud; uniform vec2 uRes; uniform vec3 uScat, uSand; uniform sampler2D uDetail;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        ${HAZE}
        void main() {
          float r = length(vQ); if (r > 1.0) discard; float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < -0.02) discard;
          vec3 up = normalize(-uPC), n = vec3(vQ, sqrt(1.0 - r * r)); vec3 E = sunAt(vP), S = skyAt(vP, up), T = torchOn(vP);
          if (vMud > 0.5) {
            float q = texture2D(uDetail, vQ * 0.23 + vMud * 7.0).r, a = smoothstep(1.0, 0.15, r + (q - 0.5) * 0.9) * vK.x * 0.42 * clamp(gap / 0.25, 0.0, 1.0) * smoothstep(0.2, 0.9, -vP.z); vec3 k = exp(-uBeamC * length(vP));
            gl_FragColor = vec4(uSand * (E * 0.2 + S * 0.7 + T * 0.3) * k * a, a * k.g); return;
          }
          float rim = pow(r, 5.0), top = dot(n, uUpV);
          // A mirror turned inside out: bright rim, a window at the top, next to nothing in the middle.
          vec3 c = (E * 0.11 + S * 0.45) * (0.75 * rim + 0.55 * smoothstep(0.55, 0.95, top) + 0.05) * mix(vec3(1.0), uScat * 7.0, 0.35) + (E * 0.5) * smoothstep(0.93, 0.995, dot(n, normalize(uSunV + vec3(0.0, 0.0, 1.0)))) + T * (0.12 * rim + 0.5 * smoothstep(0.95, 1.0, n.z));
          float a = (0.12 + 0.6 * rim + 0.3 * smoothstep(0.6, 1.0, top)) * vK.x * smoothstep(1.0, 0.9, r) * smoothstep(0.12, 0.5, -vP.z); vec3 k = exp(-uBeamC * length(vP));
          gl_FragColor = vec4(c * k * vK.x * smoothstep(1.0, 0.9, r), a * k.g * 0.6);
        }`,
    }));
    this.motes.frustumCulled = this.air.frustumCulled = false; this.motes.renderOrder = 5; this.air.renderOrder = 6;
    // The camera turns after this has been told where it is, so the last of it is worked out as it is drawn.
    this.motes.onBeforeRender = (_r, _s, cam) => {
      const m = (x: number) => ((x % BOX) + BOX) % BOX; body.toLocal(world.camPos, this.cam);
      (this.u.uOff!.value as THREE.Vector3).set(m(this.drift.x - this.cam.x), m(this.drift.y - this.cam.y), m(this.drift.z - this.cam.z));
      (this.u.uRot!.value as THREE.Matrix3).setFromMatrix4(m4.makeRotationFromQuaternion(body.quat)); (this.u.uVW!.value as THREE.Matrix3).setFromMatrix4(cam.matrixWorldInverse);
      (this.motes.material as THREE.ShaderMaterial).uniformsNeedUpdate = true;
    };
    this.air.onBeforeRender = (_r, _s, cam) => { (this.u.uVW!.value as THREE.Matrix3).setFromMatrix4(cam.matrixWorldInverse); this.air.material.uniformsNeedUpdate = true; };
    this.sky = new FxFollow(body.group); this.sky.wet = true;
    this.root.add(this.air); this.sky.add(this.root); world.fx.add(this.motes, this.sky);
  }

  /** Lets some air go at `at`, planet axes: how many, over how wide a ball, how big, and which way they were pushed. */
  bubble(at: THREE.Vector3, n = 1, wide = 0.05, size = 0.02, push?: THREE.Vector3) {
    if (at.length() > this.body.def.radius - 0.05) return;
    if (at.distanceToSquared(this.o) > 400 * 400) { this.n = 0; this.o.copy(at); this.root.position.copy(at); }
    for (let i = 0; i < n; i++) {
      const k = this.n < MOST ? this.n++ : (Math.random() * MOST) | 0, r = () => Math.random() - 0.5;
      this.p[k * 3] = at.x - this.o.x + r() * 2 * wide; this.p[k * 3 + 1] = at.y - this.o.y + r() * 2 * wide; this.p[k * 3 + 2] = at.z - this.o.z + r() * 2 * wide;
      this.v[k * 3] = (push?.x ?? 0) * (0.6 + 0.6 * Math.random()) + r() * 0.5; this.v[k * 3 + 1] = (push?.y ?? 0) * (0.6 + 0.6 * Math.random()) + r() * 0.5; this.v[k * 3 + 2] = (push?.z ?? 0) * (0.6 + 0.6 * Math.random()) + r() * 0.5;
      this.s[k] = size * (0.35 + Math.random() ** 2 * 1.3); this.age[k] = 0; this.mud[k] = 0; this.life[k] = 5 + Math.random() * 9;
    }
  }
  /** Sand off the bottom, or whatever this sea keeps there: hangs, spreads and comes down again. */
  silt(at: THREE.Vector3, n = 10, wide = 0.3) {
    const was = this.n; this.bubble(at, Math.min(n, MOST - this.n), wide, 0.1);
    for (let k = was; k < this.n; k++) { this.mud[k] = 1; this.s[k] = wide * (0.5 + 0.6 * Math.random()); this.life[k] = 2.5 + 3 * Math.random(); for (let i = 0; i < 3; i++) this.v[k * 3 + i]! *= 2.2 * wide + 0.6; }
  }
  get busy() { return this.n > 0; }

  update(dt: number, time: number, under: boolean) {
    this.motes.visible = under; this.air.visible = this.n > 0 && under; this.u.uTime!.value = time % 3600;
    const R = this.body.def.radius, up = this.a, o = this.o;
    this.drift.addScaledVector(up.copy(this.body.toLocal(this.world.camPos, this.cam)).normalize(), -0.05 * dt);
    if (!this.n) return;
    up.copy(o).normalize();
    for (let i = 0; i < this.n; i++) {
      const q = i * 3, mud = this.mud[i]!, s = this.s[i]!, rise = mud ? 0.05 - 0.03 * this.age[i]! : Math.min(0.62, 0.22 + s * 5.5), g = 1 - Math.exp(-dt * 3.2), wob = mud ? 0.02 : 0.12, w = Math.sin(time * 5 + i * 2.4) * wob, z = Math.cos(time * 4.3 + i * 1.7) * wob;
      this.v[q]! += (up.x * rise + w * (1 - Math.abs(up.x)) - this.v[q]!) * g; this.v[q + 1]! += (up.y * rise + z * (1 - Math.abs(up.y)) - this.v[q + 1]!) * g; this.v[q + 2]! += (up.z * rise + (w - z) * 0.7 * (1 - Math.abs(up.z)) - this.v[q + 2]!) * g;
      this.p[q]! += this.v[q]! * dt; this.p[q + 1]! += this.v[q + 1]! * dt; this.p[q + 2]! += this.v[q + 2]! * dt;
      this.age[i]! += dt; this.s[i]! *= 1 + (mud ? 0.5 / (1 + this.age[i]!) : 0.02) * dt;
      const h = this.b.set(this.p[q]! + o.x, this.p[q + 1]! + o.y, this.p[q + 2]! + o.z).length() - R;
      if (h > -0.03 || this.age[i]! > this.life[i]!) {
        const l = --this.n; this.p.copyWithin(q, l * 3, l * 3 + 3); this.v.copyWithin(q, l * 3, l * 3 + 3); this.s[i] = this.s[l]!; this.age[i] = this.age[l]!; this.life[i] = this.life[l]!; this.mud[i] = this.mud[l]!; i--; continue;
      }
      this.aP.setXYZW(i, this.p[q]!, this.p[q + 1]!, this.p[q + 2]!, s); this.aK.setXY(i, Math.min(1, this.age[i]! * 9) * Math.min(1, (this.life[i]! - this.age[i]!) * 1.5), mud ? -1 - (this.life[i]! % 1) : (i * 0.618) % 1);
    }
    this.air.geometry.instanceCount = this.n;
    for (const a of [this.aP, this.aK]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.world.fx.remove(this.motes, this.sky); for (const m of [this.motes, this.air]) { m.geometry.dispose(); m.material.dispose(); } }
}
const m4 = new THREE.Matrix4();
