import * as THREE from 'three';
import { clamp } from '../core/math';
import { patchLit } from './lit';
import { nearDepth } from './sidearms';
import { DEPTH_GLSL } from './shaders/common';
import type { World } from './world';

/** The wrist cutter: what is strapped to the arm, and what comes out of it. */

/** The beam by how good the lens is: the core, and the air round it. */
export const BEAMS: readonly (readonly [THREE.Color, THREE.Color])[] = [
  [new THREE.Color(1, 0.72, 0.36), new THREE.Color(1, 0.27, 0.04)], [new THREE.Color(1, 0.95, 0.62), new THREE.Color(1, 0.62, 0.08)],
  [new THREE.Color(0.75, 1, 0.98), new THREE.Color(0.08, 0.72, 1)], [new THREE.Color(1, 0.86, 1), new THREE.Color(0.66, 0.18, 1)],
];

/** Hangs on a hand bone: limbs run down their own -Y, and the back of the right hand is +X. */
export class WristTool extends THREE.Group {
  /** Where the light comes out. */
  readonly tip = new THREE.Object3D();
  private eye: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private heat: THREE.MeshStandardMaterial;
  constructor(private world: World, near: boolean) {
    super();
    const mat = (hex: number, rough: number, metal: number) => { const m = patchLit(new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, emissive: hex, emissiveIntensity: near ? 0.05 : 0 }), world.self, { key: near ? 'wristn' : 'wrist' }); if (near) nearDepth(m); return m; };
    const dark = mat(0x26272c, 0.5, 0.7), steel = mat(0x9a9ca2, 0.32, 0.9), cream = mat(0xd9d2c2, 0.55, 0.05), fins = (this.heat = mat(0x8a5a34, 0.4, 0.9));
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = !near; o.frustumCulled = false; this.add(o); return o; };
    // A cuff, a housing on the back of it, a barrel along the hand, and fins that get hot.
    const cuff = new THREE.TorusGeometry(0.0375, 0.0085, 8, 22); cuff.scale(1, 0.86, 2.1);
    put(cuff, dark, 0, 0.022, 0, Math.PI / 2);
    // The housing: a loaf, lower at the front, with a dark lid and a stripe.
    const loaf = new THREE.CapsuleGeometry(0.0175, 0.034, 5, 14); loaf.scale(0.82, 1, 1.1);
    put(loaf, cream, 0.047, 0.022, 0); const lid = new THREE.CapsuleGeometry(0.0095, 0.024, 4, 10); lid.scale(0.6, 1, 1.1); put(lid, dark, 0.0595, 0.024, 0);
    const band = new THREE.TorusGeometry(0.0172, 0.0022, 6, 18); band.scale(0.86, 1.13, 1.4); put(band, fins, 0.047, 0.004, 0, Math.PI / 2);
    put(new THREE.CylinderGeometry(0.0115, 0.0135, 0.075, 14), steel, 0.053, -0.035, 0);
    for (let i = 0; i < 4; i++) put(new THREE.CylinderGeometry(0.0185, 0.0185, 0.0035, 14), fins, 0.053, -0.018 - i * 0.0095, 0);
    put(new THREE.CylinderGeometry(0.0155, 0.0125, 0.013, 14), dark, 0.053, -0.073, 0);
    const lens = new THREE.MeshBasicMaterial({ color: 0x000000 });
    if (near) nearDepth(lens);
    this.eye = put(new THREE.SphereGeometry(0.0105, 12, 8), lens, 0.053, -0.078, 0) as never;
    this.tip.position.set(0.053, -0.088, 0); this.add(this.tip);
  }
  /** `on` 0 to 1 for the light, `heat` 0 to 1 for the fins. */
  glow(level: number, on: number, heat: number) {
    const eye = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 1.4);
    this.eye.material.color.copy(BEAMS[level]![1]).multiplyScalar((0.7 + 9 * on) * eye);
    this.heat.emissive.setRGB(1, 0.16 + 0.3 * heat, 0.02 + 0.1 * heat); this.heat.emissiveIntensity = 3.2 * heat * heat * eye;
  }
  dispose() { this.removeFromParent(); this.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
}

/** One beam at a time, and there is only ever one. */
export class CutterFx {
  /** 0 to 1; how well it is going; which lens; and where it ends, in the axes of `space`. */
  on = 0; flow = 0; level = 0;
  readonly end = new THREE.Vector3();
  space: THREE.Object3D | null = null;
  /** Fills in where it begins, camera at the origin. False if there is no arm to see. */
  from: (out: THREE.Vector3) => boolean = () => false;
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private u = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uCore: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, uK: { value: new THREE.Vector4() } };
  constructor(private world: World) {
    const g = new THREE.BufferGeometry();
    // Three cards: the beam, a flare where it starts, a blaze where it lands.
    const at: number[] = [], ix: number[] = [];
    for (let k = 0; k < 3; k++) { at.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        uniform vec3 uA, uB; uniform vec4 uK; varying vec3 vP; varying vec2 vQ; flat varying float vS; varying float vL;
        void main() {
          vec3 a = (viewMatrix * vec4(uA, 1.0)).xyz, b = (viewMatrix * vec4(uB, 1.0)).xyz; vS = position.z; vQ = position.xy; vL = distance(a, b);
          if (position.z < 0.5) {
            vec3 m = mix(a, b, position.y * 0.5 + 0.5), d = normalize(b - a), s = normalize(cross(d, m)); float w = max(0.085 + 0.05 * uK.y, -m.z * 0.004);
            vP = m + s * position.x * w;
          } else {
            vec3 c = position.z < 1.5 ? a : b; float r = position.z < 1.5 ? 0.06 : 0.5 + 0.3 * uK.y; r = max(r, -c.z * 0.012);
            vP = c + vec3(position.xy * r, 0.0) - normalize(c) * (position.z < 1.5 ? 0.0 : 0.12);
          }
          gl_Position = projectionMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying vec2 vQ; flat varying float vS; varying float vL; uniform vec2 uRes; uniform vec3 uCore, uAir; uniform vec4 uK; uniform sampler2D uDetail;
        ${DEPTH_GLSL}
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z, on = uK.x, flow = uK.y, t = uK.z; vec3 c;
          if (vS < 0.5) {
            if (gap < 0.0) discard;
            float y = (vQ.y * 0.5 + 0.5) * vL, n = texture2D(uDetail, vec2(y * 0.09 - t * 2.6, 0.3 + t * 0.7)).r, x = abs(vQ.x + (n - 0.5) * 0.12);
            float core = smoothstep(0.17 + 0.05 * flow, 0.05, x), air = exp(-x * 4.6) * (1.0 - smoothstep(0.6, 1.0, abs(vQ.x)));
            // Beads running out along it, quicker when it is going well.
            float bead = pow(0.5 + 0.5 * sin(y * 5.0 - t * (34.0 + 30.0 * flow)), 6.0);
            c = uCore * core * (5.0 + 5.0 * bead * (0.4 + flow)) + uAir * air * (1.0 + 1.2 * n + 1.1 * bead * flow);
            c *= smoothstep(0.0, 0.05, vQ.y * 0.5 + 0.5);
          } else {
            float r = length(vQ); if (r > 1.0) discard;
            float a = atan(vQ.y, vQ.x), n = texture2D(uDetail, vec2(a * 0.3 + t * 0.9, t * 1.7 + r * 0.1)).r, soft = vS < 1.5 ? 1.0 : smoothstep(-0.25, 0.12, gap);
            float glow = pow(1.0 - r, 3.0), rays = pow(max(0.0, 1.0 - r), 2.0) * smoothstep(0.45, 0.8, n);
            c = (uCore * glow * (vS < 1.5 ? 2.6 : 5.0) + uAir * (glow * 1.6 + rays * 2.2)) * soft;
          }
          gl_FragColor = vec4(c * on * uK.w, 0.0);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5;
    this.mesh.onBeforeRender = () => this.aim();
    world.fx.add(this.mesh);
  }
  /** As late as can be, when arms and worlds have stopped moving for this picture. */
  private aim() {
    const u = this.u, ok = this.from(u.uA.value) && !!this.space;
    if (this.space) u.uB.value.copy(this.end).applyMatrix4(this.space.matrixWorld);
    const [core, air] = BEAMS[this.level] ?? BEAMS[0]!;
    u.uCore.value.copy(core); u.uAir.value.copy(air);
    u.uK.value.set(ok ? this.on * (0.88 + 0.12 * Math.sin(this.world.time * 71)) : 0, this.flow, this.world.time % 300, clamp(0.5 / Math.max(this.world.pipe.exposure, 0.05), 0.22, 1.5));
    this.mesh.material.uniformsNeedUpdate = true;
  }
  update() { this.mesh.visible = this.on > 0.01; }
  dispose() { this.world.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
