import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { Vec3 } from '../core/math';
import { distLy, starDensity, starsNear } from '../universe/galaxy';
import type { PlanetDef, StarRef, SystemDef } from '../universe/types';
import { NOISE_GLSL } from './shaders/common';
import { GALAXY_MAP_FRAG, SKY_FRAG, SKY_VERT } from './shaders/galaxy';
import { FULLSCREEN_VERT } from './shaders/common';
import type { SharedTextures } from './textures';
import type { QualitySpec } from './pipeline';

const LOGV_PARS = '#include <common>\n#include <logdepthbuf_pars_vertex>';
const LOGV = '\n#include <logdepthbuf_vertex>\n';
const LOGF_PARS = '#include <common>\n#include <logdepthbuf_pars_fragment>';
const LOGF = '\n#include <logdepthbuf_fragment>\n';

/** Draws the galaxy's structure into a texture once. */
export function bakeGalaxyMap(renderer: THREE.WebGLRenderer, size: number): THREE.Texture {
  const t = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const m = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: GALAXY_MAP_FRAG, depthTest: false });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  q.frustumCulled = false;
  const s = new THREE.Scene();
  s.add(q);
  renderer.setRenderTarget(t);
  renderer.render(s, new THREE.Camera());
  renderer.setRenderTarget(null);
  m.dispose();
  return t.texture;
}

/** The night sky: the real galaxy model seen from here, baked to a cube, plus true nearby stars. */
export class Sky {
  readonly cube: THREE.WebGLCubeRenderTarget;
  readonly box: THREE.Mesh;
  readonly points: THREE.Points;
  private bakeScene = new THREE.Scene();
  private bakeMat: THREE.ShaderMaterial;
  private cam: THREE.CubeCamera;
  readonly brightness = { value: 1 };

  constructor(private renderer: THREE.WebGLRenderer, readonly gal: THREE.Texture, tex: SharedTextures, spec: QualitySpec) {
    this.cube = new THREE.WebGLCubeRenderTarget(spec.sky, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.bakeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: { uGal: { value: gal }, uVol: { value: tex.volume }, uEye: { value: new THREE.Vector3() }, uSteps: { value: spec.skySteps } },
    });
    const bake = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.bakeMat);
    bake.frustumCulled = false;
    this.bakeScene.add(bake);
    this.cam = new THREE.CubeCamera(0.1, 10, this.cube);

    this.box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p; }',
      fragmentShader: 'varying vec3 vDir; uniform samplerCube uCube; uniform float uB; void main() { gl_FragColor = vec4(textureCube(uCube, vDir).rgb * uB, 1.0); }',
      uniforms: { uCube: { value: this.cube.texture }, uB: this.brightness }, side: THREE.BackSide, depthTest: false, depthWrite: false,
    }));
    this.box.frustumCulled = false;
    this.box.renderOrder = -100;

    this.points = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      vertexShader: `${LOGV_PARS}
        attribute vec4 aStar; varying vec3 vC; uniform float uPx, uB;
        void main() {
          vec4 mv = viewMatrix * vec4(position, 0.0); mv.w = 1.0;
          gl_Position = projectionMatrix * mv; ${LOGV}
          float b = aStar.w;
          float s = clamp(1.6 + sqrt(b) * 1.5, 1.8, 5.5);
          gl_PointSize = s * uPx;
          vC = aStar.rgb * b * uB * 6.0 / (s * s) * 2.2;
        }`,
      fragmentShader: `${LOGF_PARS}
        varying vec3 vC;
        void main() { vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; if (d > 1.0) discard; float g = exp(-d * 4.5); gl_FragColor = vec4(vC * g, 1.0); ${LOGF} }`,
      uniforms: { uPx: { value: 1 }, uB: this.brightness }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = -99;
  }

  setPixelRatio(px: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.uPx!.value = px;
  }

  /** Rebuild for a new place in the galaxy. Position in light years. */
  moveTo(p: Vec3, exclude?: StarRef) {
    (this.bakeMat.uniforms.uEye!.value as THREE.Vector3).set(p[0] / 1000, p[1] / 1000, p[2] / 1000);
    this.cam.update(this.renderer, this.bakeScene);
    this.renderer.setRenderTarget(null);

    const pos: number[] = [], col: number[] = [];
    const add = (dx: number, dy: number, dz: number, c: readonly number[], b: number) => {
      const l = 5e12 / Math.hypot(dx, dy, dz);
      pos.push(dx * l, dy * l, dz * l);
      const w = 0.35;
      col.push(c[0]! * (1 - w) + w, c[1]! * (1 - w) + w, c[2]! * (1 - w) + w, b);
    };
    // Actual neighbours, where they actually are. What you chart is what you see.
    const dens = starDensity(p[0], p[1], p[2]);
    const radius = Math.min(75, Math.max(20, Math.cbrt(9000 / (4.2 * Math.max(dens, 1e-6)))));
    for (const s of starsNear(p, radius)) {
      if (exclude && s.seed === exclude.seed) continue;
      const d = Math.max(distLy(s.pos, p), 0.05);
      const flux = (s.lum / (d * d)) * 60;
      if (flux < 0.0012) continue;
      add(s.pos[0] - p[0], s.pos[1] - p[1], s.pos[2] - p[2], s.color, Math.min(9, 0.05 + Math.pow(flux, 0.45) * 0.55));
    }
    // Bright giants further out, drawn from the same density field.
    const rng = new Rng((Math.abs(p[0] * 31 + p[2] * 17) | 0) + 5);
    const max = Math.max(dens, 1e-5);
    let made = 0;
    for (let i = 0; i < 60000 && made < 7500; i++) {
      const r = 60 + 6000 * Math.pow(rng.next(), 1.6);
      const y = rng.range(-1, 1), a = rng.range(0, 6.2832), h = Math.sqrt(1 - y * y);
      const dx = Math.cos(a) * h * r, dy = y * r, dz = Math.sin(a) * h * r;
      if (rng.next() * max * 1.3 > starDensity(p[0] + dx, p[1] + dy, p[2] + dz)) continue;
      const warm = rng.next();
      add(dx, dy, dz, warm < 0.4 ? [1, 0.72, 0.45] : warm < 0.7 ? [1, 0.93, 0.82] : [0.66, 0.78, 1], 0.03 + 0.55 * Math.pow(rng.next(), 7));
      made++;
    }
    const g = this.points.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aStar', new THREE.Float32BufferAttribute(col, 4));
  }
}

const billboardV = `${LOGV_PARS}
varying vec2 vP; uniform float uSize;
void main() { vP = position.xy; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv; ${LOGV} }`;

/** The system's star, neutron star or black hole. */
export class StarBody {
  readonly group = new THREE.Group();
  /** Added over the finished frame. */
  readonly fx = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private spin: THREE.Object3D | null = null;

  constructor(readonly sys: SystemDef, sky: THREE.Texture) {
    const s = sys.star, R = sys.starRadius;
    const col = new THREE.Color(...s.color);
    if (s.kind === 'blackhole') {
      const S = 15;
      const m = new THREE.ShaderMaterial({
        vertexShader: `${LOGV_PARS}
          varying vec3 vW; uniform float uSize;
          void main() {
            vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            // Face the camera, not the screen, so the hole never looks squashed.
            vec3 f = normalize(-mv.xyz), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
            mv.xyz += (r * position.x + u * position.y) * uSize;
            vW = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; ${LOGV} }`,
        fragmentShader: `${LOGF_PARS}
          varying vec3 vW; uniform vec3 uCenter, uAxis; uniform float uRs, uTime; uniform samplerCube uCube;
          ${NOISE_GLSL}
          void main() {
            vec3 ro = -uCenter / uRs, rd = normalize(vW);
            const float B = ${S.toFixed(1)};
            float b = dot(ro, rd), c = dot(ro, ro) - B * B, d = b * b - c;
            if (d < 0.0) discard;
            float imp = sqrt(max(dot(ro, ro) - b * b, 0.0));
            vec3 p = ro + rd * max(-b - sqrt(d), 0.0), v = rd;
            vec3 hv = cross(p, v); float h2 = dot(hv, hv);
            vec3 col = vec3(0.0); float T = 1.0; bool hole = false;
            vec3 ax = normalize(uAxis), e1 = normalize(cross(ax, vec3(0.31, 0.2, 0.9))), e2 = cross(ax, e1);
            float side = dot(p, ax);
            for (int i = 0; i < 150; i++) {
              float r2 = dot(p, p), r = sqrt(r2);
              if (r < 1.0) { hole = true; break; }
              if (r > B + 0.5 && dot(p, v) > 0.0) break;
              float dt = clamp(r * 0.075, 0.03, 0.6);
              vec3 a = -1.5 * h2 * p / (r2 * r2 * r);
              v += a * dt; vec3 np = p + v * dt;
              float ns = dot(np, ax);
              if (ns * side < 0.0) {
                vec3 q = mix(p, np, side / (side - ns));
                float rr = length(q);
                if (rr > 2.6 && rr < 10.5) {
                  float th = atan(dot(q, e2), dot(q, e1));
                  float w = uTime * 1.6 / pow(rr, 1.5);
                  float sp = th * 2.0 + w * 6.0 + log(rr) * 7.0;
                  vec3 np3 = vec3(cos(th - w * 5.0) * rr, sin(th - w * 5.0) * rr, rr * 2.4);
                  float n = vfbm(np3 * vec3(0.7, 0.7, 1.6), 5);
                  float f = smoothstep(2.6, 3.3, rr) * smoothstep(10.5, 5.0, rr) * (0.25 + 1.5 * n * n) * (0.85 + 0.15 * sin(sp));
                  vec3 tang = normalize(cross(ax, q));
                  float beam = pow(1.0 / (1.0 + 0.52 * dot(tang, normalize(v)) * sqrt(2.2 / rr) * 1.5), 3.0);
                  vec3 hot = mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.86, 0.7), smoothstep(8.0, 2.8, rr) * 0.8 + 0.2 * beam);
                  float al = clamp(f * 1.6, 0.0, 0.95);
                  col += T * hot * f * beam * 9.0 * pow(3.0 / rr, 1.4);
                  T *= 1.0 - al;
                }
              }
              side = ns; p = np;
              // Photon ring glow.
              col += T * vec3(1.0, 0.7, 0.45) * 0.012 * exp(-pow((r - 1.5) * 5.0, 2.0));
            }
            float edge = smoothstep(B, B * 0.72, imp);
            vec3 dir = normalize(mix(rd, normalize(v), edge));
            if (!hole) col += T * textureCube(uCube, dir).rgb;
            gl_FragColor = vec4(col, smoothstep(B, B * 0.9, imp)); ${LOGF}
          }`,
        uniforms: { uSize: { value: R * S * 1.05 }, uRs: { value: R }, uCenter: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(0.28, 1, 0.16).normalize() }, uTime: { value: 0 }, uCube: { value: sky } },
        transparent: true, side: THREE.DoubleSide,
      });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
      q.frustumCulled = false;
      this.group.add(q);
      this.mats.push(m);
      return;
    }
    const hot = s.kind === 'neutron' || s.kind === 'whitedwarf';
    const surface = new THREE.ShaderMaterial({
      vertexShader: `${LOGV_PARS}\nvarying vec3 vN; varying vec3 vV; varying vec3 vO; void main() { vO = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -normalize(mv.xyz); gl_Position = projectionMatrix * mv; ${LOGV} }`,
      fragmentShader: `${LOGF_PARS}
        varying vec3 vN; varying vec3 vV; varying vec3 vO; uniform vec3 uCol; uniform float uTime, uHot;
        ${NOISE_GLSL}
        void main() {
          vec3 p = normalize(vO);
          float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
          float w = vfbm(p * 5.0 + uTime * 0.01, 4);
          float cells = vfbm(p * 46.0 + w * 3.0 + uTime * 0.03, 4);
          float fil = 1.0 - abs(2.0 * vfbm(p * 9.0 + w * 2.0 - uTime * 0.012, 5) - 1.0);
          float spot = smoothstep(0.66, 0.78, vfbm(p * 3.1 + 7.0, 4)) * (1.0 - uHot);
          float i = (0.5 + 0.7 * cells + 0.55 * pow(fil, 5.0)) * (1.0 - spot * 0.75);
          float limb = 0.32 + 0.68 * pow(mu, 0.55);
          vec3 c = mix(uCol * uCol, uCol, clamp(i * limb, 0.0, 1.0));
          gl_FragColor = vec4(c * i * limb * mix(34.0, 90.0, uHot), 1.0); ${LOGF}
        }`,
      uniforms: { uCol: { value: col }, uTime: { value: 0 }, uHot: { value: hot ? 1 : 0 } },
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), surface);
    this.group.add(ball);
    const corona = new THREE.ShaderMaterial({
      vertexShader: billboardV,
      fragmentShader: `${LOGF_PARS}
        varying vec2 vP; uniform vec3 uCol; uniform float uTime, uK;
        ${NOISE_GLSL}
        void main() {
          float r = length(vP) * uK; if (r < 0.985) discard;
          float a = atan(vP.y, vP.x);
          float st = vfbm(vec3(cos(a) * 2.6, sin(a) * 2.6, r * 0.22 - uTime * 0.02), 4);
          float g = 1.25 * exp(-(r - 1.0) * 2.6) * (0.5 + st) + 0.16 / (r * r) * (0.45 + 1.1 * st) + 0.02 / r;
          g *= smoothstep(uK, uK * 0.35, r);
          gl_FragColor = vec4(uCol * g * 5.0, 1.0); ${LOGF}
        }`,
      uniforms: { uCol: { value: col }, uTime: { value: 0 }, uSize: { value: R * 9 }, uK: { value: 9 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const cor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), corona);
    cor.frustumCulled = false;
    this.group.add(cor);
    this.mats.push(surface, corona);
    if (s.kind === 'neutron') {
      // Lighthouse beams.
      const L = R * 260;
      const g = new THREE.CylinderGeometry(R * 9, R * 0.35, L, 48, 1, true);
      g.translate(0, L / 2, 0);
      const beam = new THREE.ShaderMaterial({
        vertexShader: `${LOGV_PARS}\nvarying float vH; varying float vF; void main() { vH = position.y / ${L.toFixed(1)}; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; ${LOGV} }`,
        fragmentShader: `${LOGF_PARS}\nvarying float vH; varying float vF; void main() { gl_FragColor = vec4(vec3(0.45, 0.68, 1.0) * pow(vF, 2.0) * pow(1.0 - vH, 2.6) * 1.8, 1.0); ${LOGF} }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const spin = new THREE.Group();
      const tilt = new THREE.Group();
      tilt.rotation.z = 0.55;
      const a = new THREE.Mesh(g, beam), b = new THREE.Mesh(g, beam);
      b.rotation.x = Math.PI;
      a.frustumCulled = b.frustumCulled = false;
      tilt.add(a, b);
      spin.add(tilt);
      this.group.add(spin);
      this.spin = spin;
    }
  }

  update(cam: THREE.Vector3, time: number) {
    this.group.position.copy(cam).negate();
    for (const m of this.mats) {
      if (m.uniforms.uTime) m.uniforms.uTime.value = time % 3600;
      if (m.uniforms.uCenter) (m.uniforms.uCenter.value as THREE.Vector3).copy(this.group.position);
    }
    if (this.spin) this.spin.rotation.y = time * 2.4;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    for (const m of this.mats) m.dispose();
  }
}

/** Cloud tops of a giant: sheared bands, eddies and a few long-lived storms. */
export function giantMaterial(def: PlanetDef): THREE.ShaderMaterial {
  const rng = new Rng(def.seed ^ 0x77);
  const ice = def.type === 'icegiant';
  const bands = def.bands.map((c) => new THREE.Color(...c));
  const storms = Array.from({ length: 5 }, () => {
    const lat = rng.range(-0.6, 0.6), a = rng.range(0, 6.28), h = Math.sqrt(1 - lat * lat);
    return new THREE.Vector4(Math.cos(a) * h, lat, Math.sin(a) * h, rng.range(0.04, 0.14));
  });
  return new THREE.ShaderMaterial({
    vertexShader: `${LOGV_PARS}\nvarying vec3 vO; varying vec3 vN; void main() { vO = position; vN = normalize(mat3(modelMatrix) * position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${LOGV} }`,
    fragmentShader: `${LOGF_PARS}
      varying vec3 vO; varying vec3 vN;
      uniform vec3 uB[4]; uniform vec4 uS[5]; uniform vec3 uSunW, uSunE, uPole; uniform float uTime, uFreq, uSeed, uSoft, uRingA, uRingB;
      ${NOISE_GLSL}
      vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
      void main() {
        vec3 p = normalize(vO);
        float swirl = 0.0;
        for (int i = 0; i < 5; i++) {
          vec3 c = uS[i].xyz; float r = uS[i].w; vec3 d = p - c; d.y *= 1.8;
          float k = exp(-dot(d, d) / (r * r));
          float ang = k * 5.0;
          vec3 ax = c; p = mix(p, p * cos(ang) + cross(ax, p) * sin(ang) + ax * dot(ax, p) * (1.0 - cos(ang)), step(0.002, k));
          swirl += k;
        }
        float lat = p.y;
        // Neighbouring belts drift at different speeds.
        float jet = sin(lat * uFreq * 1.7 + uSeed);
        vec3 q = rotY(p, jet * 0.35 + uTime * 0.0006 * jet);
        vec3 n1 = vec3(vfbm(q * vec3(3.0, 9.0, 3.0) + uSeed, 5), vfbm(q * vec3(3.0, 9.0, 3.0) + uSeed + 31.0, 5), 0.0);
        float turb = vfbm(q * vec3(9.0, 34.0, 9.0) + n1 * 5.0 + uSeed, 6);
        float l = lat + (n1.x - 0.5) * 0.10 * uSoft + (turb - 0.5) * 0.05 * uSoft;
        float b = 0.5 + 0.5 * sin(l * uFreq + uSeed), b2 = 0.5 + 0.5 * sin(l * uFreq * 2.63 + 1.7 + uSeed);
        vec3 c = mix(uB[0], uB[1], smoothstep(0.25, 0.75, b));
        c = mix(c, uB[2], smoothstep(0.55, 0.95, b2) * 0.75);
        c = mix(c, uB[3], smoothstep(0.62, 0.95, b * (0.6 + turb * 0.8)) * 0.65);
        c = mix(c, mix(uB[2], uB[1], turb), clamp(swirl, 0.0, 1.0) * 0.75);
        c *= 0.78 + 0.44 * turb;
        c = mix(c, uB[3] * 0.8, smoothstep(0.72, 0.98, abs(lat)) * 0.55);
        float mu = dot(vN, uSunW);
        float day = smoothstep(-0.06, 0.2, mu) * max(mu, 0.0) + 0.02 * smoothstep(-0.2, 0.1, mu);
        // Shadow the rings throw on the clouds.
        if (uRingB > 0.0) {
          float k = -dot(vN, uPole) / dot(uSunW, uPole);
          if (k > 0.0) { float r = length(vN + uSunW * k); if (r > uRingA && r < uRingB) day *= 0.3 + 0.35 * vnoise(vec3(r * 60.0, 1.0, 2.0)); }
        }
        gl_FragColor = vec4(c * 0.3183 * (uSunE * day + 0.012), 1.0); ${LOGF}
      }`,
    uniforms: {
      uB: { value: bands }, uS: { value: storms }, uSunW: { value: new THREE.Vector3() }, uSunE: { value: new THREE.Color() }, uPole: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 },
      uFreq: { value: ice ? rng.range(5, 9) : rng.range(13, 24) }, uSeed: { value: rng.range(0, 60) }, uSoft: { value: ice ? 0.5 : 1 },
      uRingA: { value: def.ring ? def.ring.inner / def.radius : 0 }, uRingB: { value: def.ring ? def.ring.outer / def.radius : 0 },
    },
  });
}

export function ringMesh(def: PlanetDef): THREE.Mesh {
  const r = def.ring!;
  const g = new THREE.RingGeometry(r.inner, r.outer, 256, 8);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    vertexShader: `${LOGV_PARS}\nvarying vec3 vO; varying vec3 vW; void main() { vO = position; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); ${LOGV} }`,
    fragmentShader: `${LOGF_PARS}
      varying vec3 vO; varying vec3 vW;
      uniform vec3 uA, uB, uSunW, uSunE, uCenter; uniform float uIn, uOut, uSeed, uPR;
      ${NOISE_GLSL}
      void main() {
        float r = length(vO.xz), k = (r - uIn) / (uOut - uIn);
        float px = fwidth(k);
        float n = vnoise(vec3(k * 26.0, uSeed, 1.0)) * 0.55 + vnoise(vec3(k * 90.0, uSeed, 4.0)) * 0.3 * (1.0 - smoothstep(0.003, 0.02, px)) + vnoise(vec3(k * 420.0, uSeed, 9.0)) * 0.22 * (1.0 - smoothstep(0.0006, 0.004, px));
        float gap = smoothstep(0.012, 0.03, abs(k - 0.62)) * (0.35 + 0.65 * smoothstep(0.006, 0.016, abs(k - 0.86)));
        float a = smoothstep(0.0, 0.05, k) * smoothstep(1.0, 0.93, k) * gap * smoothstep(0.12, 0.62, n);
        vec3 rel = vW - uCenter;
        // The planet's shadow across the rings.
        float along = dot(rel, uSunW); vec3 off = rel - uSunW * along;
        float sh = along < 0.0 ? smoothstep(uPR * 0.985, uPR * 1.015, length(off)) : 1.0;
        vec3 vd = normalize(vW);
        float fwd = pow(max(dot(vd, uSunW), 0.0), 8.0);
        vec3 c = mix(uB, uA, smoothstep(0.2, 0.8, n)) * uSunE * (0.115 + 0.5 * fwd) * sh + 0.002;
        gl_FragColor = vec4(c, a * 0.92); ${LOGF}
      }`,
    uniforms: {
      uA: { value: new THREE.Color(...r.color) }, uB: { value: new THREE.Color(...r.alt) }, uSunW: { value: new THREE.Vector3() }, uSunE: { value: new THREE.Color() }, uCenter: { value: new THREE.Vector3() },
      uIn: { value: r.inner }, uOut: { value: r.outer }, uSeed: { value: r.seed }, uPR: { value: def.radius },
    },
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
