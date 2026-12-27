import * as THREE from 'three';
import { SlowWork, sdfMesh, smin, type Sdf } from './life-mesh';
import { patchLit, type LitUniforms } from './lit';

/** What people have with them in the street: a dog at heel, something with strings. */
const cap = (x: number, y: number, z: number, a: readonly number[], b: readonly number[], ra: number, rb = ra) => {
  const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], px = x - a[0]!, py = y - a[1]!, pz = z - a[2]!, t = Math.min(1, Math.max(0, (px * u[0]! + py * u[1]! + pz * u[2]!) / (u[0]! ** 2 + u[1]! ** 2 + u[2]! ** 2)));
  return Math.hypot(px - u[0]! * t, py - u[1]! * t, pz - u[2]! * t) - ra - (rb - ra) * t;
};
/** Nose toward -z, half a metre at the shoulder. */
const dog: Sdf = (x, y, z) => {
  const X = Math.abs(x);
  let d = smin(cap(x, y, z, [0, 0.44, -0.2], [0, 0.46, 0.22], 0.115, 0.092), cap(x, y, z, [0, 0.5, -0.26], [0, 0.63, -0.36], 0.07, 0.062), 0.05);
  d = smin(d, smin(cap(x, y, z, [0, 0.67, -0.38], [0, 0.65, -0.44], 0.072), cap(x, y, z, [0, 0.64, -0.45], [0, 0.62, -0.55], 0.042, 0.03), 0.03), 0.03);
  d = smin(d, cap(X, y, z, [0.045, 0.71, -0.35], [0.066, 0.79, -0.34], 0.024, 0.01), 0.015);
  d = smin(d, cap(x, y, z, [0, 0.5, 0.3], [0, 0.66, 0.46], 0.026, 0.014), 0.03);
  for (const l of [-0.21, 0.22]) d = smin(d, cap(X, y, z, [0.065, 0.4, l], [0.07, 0.03, l - 0.01], 0.042, 0.024), 0.03);
  return d;
};
/** Body at the origin, strings toward -z, neck along -x. */
const lute: Sdf = (x, y, z) => {
  const egg = Math.max(smin(Math.hypot(x - 0.1, y) - 0.17, Math.hypot(x + 0.09, y) - 0.125, 0.06), Math.abs(z) - 0.045);
  return Math.min(egg, cap(x, y, z, [-0.18, 0, -0.045], [-0.6, 0, -0.045], 0.024), cap(x, y, z, [-0.6, 0, -0.04], [-0.72, 0, -0.02], 0.034, 0.028));
};
const PETS = 14, LUTES = 6;
const m = new THREE.Matrix4(), X = new THREE.Vector3(), Z = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3();

export class Props {
  private work = new SlowWork();
  private pets: { mesh: THREE.InstancedMesh; gait: THREE.InstancedBufferAttribute } | null = null;
  private lutes: THREE.InstancedMesh | null = null;
  private mats: THREE.Material[] = [];
  private time = { value: 0 };
  private n = 0;
  private l = 0;
  private dead = false;
  /** Origin of the crowd these go with, in the same axes as the points given. */
  readonly anchor = new THREE.Vector3();

  constructor(private root: THREE.Object3D, lit: LitUniforms) {
    const pet = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.85 }), lit, {
      key: 'streetpet', uniforms: { uTime: this.time },
      vertPars: `attribute float aLeg; attribute vec4 aGait; uniform float uTime; varying vec3 vO; varying float vS;
        void trot(inout vec3 p, inout vec3 n) {
          float go = smoothstep(0.05, 0.5, aGait.x), t = uTime * (7.0 + 2.0 * aGait.x) + aGait.y * 40.0, side = sign(p.x), hind = step(0.0, p.z);
          if (aLeg > 0.0) { float a = sin(t + 3.14159 * abs(hind - step(0.0, side))) * 0.55 * go * aLeg; vec2 q = vec2(p.y - 0.42, p.z - (hind * 0.43 - 0.21)); float c = cos(a), s = sin(a); p.yz = vec2(c * q.x - s * q.y + 0.42, s * q.x + c * q.y + hind * 0.43 - 0.21); }
          p.y += 0.012 * sin(t * 2.0) * go; p.x += smoothstep(0.3, 0.46, p.z) * sin(uTime * 9.0 + aGait.y * 30.0) * 0.07;
        }`,
      vertNormal: 'vec3 rp = position; trot(rp, objectNormal); vO = position; vS = aGait.y;', vertBegin: 'transformed = rp;',
      fragPars: 'varying vec3 vO; varying float vS;',
      color: `{ vec3 a = vS < 0.3 ? vec3(0.2, 0.12, 0.06) : vS < 0.55 ? vec3(0.05, 0.045, 0.045) : vS < 0.8 ? vec3(0.42, 0.33, 0.22) : vec3(0.3, 0.31, 0.32);
        float pale = smoothstep(0.42, 0.34, vO.y) * 0.5 + smoothstep(-0.47, -0.53, vO.z) * 0.3; diffuseColor.rgb = mix(a, vec3(0.45, 0.4, 0.33), pale);
        float eye = 1.0 - smoothstep(0.009, 0.013, length(vec3(abs(vO.x) - 0.045, vO.y - 0.685, vO.z + 0.435))), nose = smoothstep(-0.575, -0.585, vO.z), band = 1.0 - smoothstep(0.012, 0.018, abs(vO.y - 0.57 + (vO.z + 0.31) * 0.6)) ; band *= step(vO.z, -0.22);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.5, 0.06, 0.04), band), vec3(0.01), max(eye, nose)); }`,
    }), wood = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.35 }), lit, {
      key: 'streetlute', vertPars: 'varying vec3 vO;', vertBegin: 'vO = position;', fragPars: 'varying vec3 vO;',
      color: '{ float hole = smoothstep(0.045, 0.04, length(vO.xy)) * step(vO.z, -0.03), neck = step(vO.x, -0.2), rim = smoothstep(0.03, 0.0, abs(vO.z)); diffuseColor.rgb = mix(mix(vec3(0.42, 0.2, 0.07), vec3(0.16, 0.06, 0.025), max(rim, neck)), vec3(0.01), hole); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6), step(vO.z, -0.04) * step(abs(fract(vO.y * 90.0) - 0.5), 0.1) * step(abs(vO.y), 0.022) * step(vO.x, 0.12)); }',
    });
    this.mats.push(pet, wood);
    const self = this, make = (g: THREE.BufferGeometry, mat: THREE.Material, n: number) => { const q = new THREE.InstancedMesh(g, mat, n); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(q); return q; };
    this.work.add((function* () {
      const a = yield* sdfMesh({ sdf: dog, min: [-0.14, -0.02, -0.62], max: [0.14, 0.84, 0.54], cell: [0.026, 0.03, 0.03], attrs: { aLeg: { size: 1, at: (_x, y, _z, o) => { o[0] = Math.min(1, Math.max(0, (0.4 - y) / 0.08)); } } } });
      const b = yield* sdfMesh({ sdf: lute, min: [-0.78, -0.2, -0.09], max: [0.3, 0.2, 0.07], cell: [0.026, 0.024, 0.022] });
      if (self.dead) return;
      const gait = new THREE.InstancedBufferAttribute(new Float32Array(PETS * 4), 4).setUsage(THREE.DynamicDrawUsage);
      a.setAttribute('aGait', gait);
      const mesh = make(a, pet, PETS);
      // Its shadow stands still, which nobody has ever noticed.
      self.pets = { mesh, gait };
      self.lutes = make(b, wood, LUTES);
    })());
  }
  begin(time: number) { this.time.value = time % 3600; this.n = this.l = 0; this.work.run(2); }
  private place(at: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, k: number) {
    Y.copy(up); Z.copy(dir).negate(); X.copy(Y).cross(Z).normalize(); Z.copy(X).cross(Y);
    return m.makeBasis(X, Y, Z).scale(P.setScalar(k)).setPosition(P.copy(at).sub(this.anchor));
  }
  pet(at: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, speed: number, seed: number, k: number) {
    if (!this.pets || this.n >= PETS) return;
    this.pets.mesh.setMatrixAt(this.n, this.place(at, dir, up, k * (0.75 + 0.5 * ((seed * 7) % 1))));
    this.pets.gait.setXYZW(this.n++, speed, seed, 0, 0);
  }
  /** In front of somebody `tall` metres high, held across the body. */
  lute(at: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, tall: number) {
    if (!this.lutes || this.l >= LUTES) return;
    this.place(at, dir, up, 1);
    m.multiply(HOLD.makeRotationZ(-0.42).setPosition(0.02, 1.04 * tall, -0.2));
    this.lutes.setMatrixAt(this.l++, m);
  }
  end() {
    if (this.pets) { this.pets.mesh.count = this.n; this.pets.mesh.visible = this.n > 0; this.pets.mesh.instanceMatrix.needsUpdate = this.pets.gait.needsUpdate = true; }
    if (this.lutes) { this.lutes.count = this.l; this.lutes.visible = this.l > 0; this.lutes.instanceMatrix.needsUpdate = true; }
  }
  dispose() {
    this.dead = true;
    this.work.clear();
    for (const q of [this.pets?.mesh, this.lutes]) if (q) { this.root.remove(q); q.geometry.dispose(); q.dispose(); }
    for (const q of this.mats) q.dispose();
  }
}
const HOLD = new THREE.Matrix4();
