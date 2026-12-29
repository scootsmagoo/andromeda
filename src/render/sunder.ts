import * as THREE from 'three';
import { TAU, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { ATLAS, Beams, Fires, GLOW, skyMesh } from './breakerfx';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { SCARS, scarFireGlsl } from './shaders/scar';
import { Floating, Glints } from './stationkit';
import type { World } from './world';

/** The end of a world, in three parts: the burning of it, the going of it, and what is left floating about for good. */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const t0 = V();
const ball = () => V().randomDirection();

/** Light where the beam goes in, a front that runs all the way round, and then the cracks. */
export class Burn {
  private sky: Floating;
  private time = { value: 0 };
  private u = { uAim: { value: new THREE.Vector4(0, 1, 0, 0.06) }, uSince: { value: -1 }, uBurn: { value: 0 }, uReach: { value: 0 }, uHot: { value: 0 } };
  private trash: { dispose(): void }[] = [];
  private fires: Fires; private lights: Glints;
  private seeds: THREE.Vector3[];
  private next = 0;
  constructor(private world: World, readonly body: PlanetBody, at: THREE.Vector3, ember: THREE.Color) {
    const deep = world.pipe.depthUniforms, e = { value: ember }, R = body.def.radius, l = body.toLocal(at, V()).normalize();
    this.u.uAim.value.set(l.x, l.y, l.z, 0.05);
    this.seeds = [l, ...Array.from({ length: SCARS - 1 }, (_, i) => l.clone().addScaledVector(ball(), 0.75 + i * 0.5).normalize())];
    this.sky = new Floating(world, body.pos);
    const m = skyMesh(R * 1.012 + 2500, !!body.def.atmosphere, deep, { uTime: this.time, uEmber: e, ...this.u });
    const cr = new THREE.Mesh(new THREE.SphereGeometry(R * 1.003 + 1200, 160, 100), new THREE.ShaderMaterial({
      ...GLOW, side: THREE.FrontSide, uniforms: { ...deep, uTime: this.time, uEmber: e, ...this.u },
      vertexShader: 'varying vec3 vP, vD; void main() { vD = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP, vD; uniform vec4 uAim; uniform float uReach, uHot;
        ${ATLAS}
        ${scarFireGlsl}
        float vein(vec3 p, float w) { float n = vnoise(p + 0.8 * (vfbm(p * 1.7, 3) - 0.5)); return exp(-pow((n - 0.5) / w, 2.0)); }
        void main() {
          float t = length(vP); if (sceneAt(vP / t) < t * 0.985) discard;
          vec3 p = normalize(vD); float a = 2.0 * asin(clamp(distance(p, uAim.xyz) * 0.5, 0.0, 1.0)), rag = vfbm(p * 5.0, 3), on = smoothstep(0.0, 0.35, uReach * 3.6 - a - rag * 0.7);
          if (on <= 0.0) discard;
          float big = vein(p * 3.1 + 4.0, 0.012 + 0.05 * uHot * uHot), mid = vein(p * 8.3 + 9.0, 0.022 + 0.03 * uHot) * 0.7, fine = vein(p * 23.0, 0.05) * 0.4;
          float heat = on * (big * 1.8 + mid * smoothstep(0.1, 0.7, uReach) + fine * smoothstep(0.3, 1.0, uReach)) * (0.5 + 1.1 * uHot) + uHot * uHot * uHot * 0.5 * on;
          gl_FragColor = vec4(scarFire(heat) * smoothstep(0.03, 0.4, heat) * 2.6, 0.0);
        }`,
    }));
    cr.frustumCulled = false; cr.renderOrder = 1;
    this.fires = new Fires(40, deep, this.time, e); this.lights = new Glints(4, deep, this.time);
    this.sky.add(m, cr, this.fires.mesh, this.lights.mesh);
    this.trash.push(m.geometry, m.material, cr.geometry, cr.material, this.fires.mesh.geometry, this.fires.mesh.material, this.lights);
    world.fx.add(this.sky);
  }
  /** `t` runs 0 to 1 from the beam touching to the end of it. */
  update(dt: number, time: number, t: number, power: number) {
    const R = this.body.def.radius, u = this.u, z = 0.03 + 0.1 * t, a = u.uAim.value;
    this.time.value = time % 3600; this.sky.quaternion.copy(this.body.quat);
    a.w = z; u.uSince.value = t * 24; u.uBurn.value = power * (0.7 + t); u.uReach.value = saturate(t * 1.25 - 0.06); u.uHot.value = smoothstep(0.25, 1, t);
    if (!this.body.giant) this.body.scars = this.seeds.slice(0, 1 + Math.floor(t * SCARS)).map((s, i) => ({ dir: s.toArray() as [number, number, number], size: 0.03 + 0.2 * saturate(t * 1.3 - i * 0.25), heat: 1.6 }));
    if (dt > 0 && (this.next -= dt) < 0) {
      this.next = 0.42 - 0.34 * t;
      const at = t0.set(a.x, a.y, a.z).clone().addScaledVector(ball(), 0.15 + 1.6 * t).normalize();
      this.fires.add(at.clone().multiplyScalar(R * 1.01), at.multiplyScalar(R * 0.016), R * (0.05 + 0.1 * t) * (0.6 + Math.random()), 2.4 + 2 * Math.random(), 1.5);
    }
    this.fires.update(dt);
    this.lights.reset();
    this.lights.add(a.x * R * 1.01, a.y * R * 1.01, a.z * R * 1.01, R * (0.5 + 0.7 * t), 30 * power, 34 * power, 26 * power);
    this.lights.flush();
  }
  dispose() { this.world.fx.remove(this.sky); for (const t of this.trash) t.dispose(); }
}

/** A very large bang. `size` is how big the thing was. */
export class Burst {
  age = 0;
  private at: THREE.Vector3;
  private group: Floating; private time = { value: 0 };
  private fires: Fires; private lights: Glints;
  private trash: { dispose(): void }[] = [];
  readonly long: number;
  constructor(private world: World, at: THREE.Vector3, readonly size: number, ember: THREE.Color, private grand: boolean) {
    this.at = at.clone(); this.long = grand ? 26 : 12;
    const deep = world.pipe.depthUniforms, e = { value: ember }, s = size, big = grand ? 34 : 18;
    this.group = new Floating(world, this.at);
    this.fires = new Fires(64, deep, this.time, e); this.lights = new Glints(4, deep, this.time);
    this.group.add(this.fires.mesh, this.lights.mesh);
    this.trash.push(this.fires.mesh.geometry, this.fires.mesh.material, this.lights);
    world.fx.add(this.group);
    for (let i = 0; i < big; i++) { const d = ball(), k = i / big; this.fires.add(d.clone().multiplyScalar(s * (i ? 0.2 + 0.75 * k : 0)), d.multiplyScalar(s * (0.02 + 0.1 * Math.random() * (1 - k * 0.5))), s * (i ? 0.45 + 0.65 * Math.random() : 1.7), i ? 7 + 9 * Math.random() * (grand ? 1.4 : 0.7) : 5, 1.9 + 0.6 * Math.random()); }
    // Bits that got away.
    for (let i = 0; i < (grand ? 20 : 10); i++) { const d = ball(); this.fires.add(d.clone().multiplyScalar(s * 0.9), d.multiplyScalar(s * (0.12 + 0.16 * Math.random())), s * (0.05 + 0.1 * Math.random()), 7 + 8 * Math.random(), 2.2); }
    this.fires.add(V(), null, s * 7.5, 13, 1.3, true);
    if (grand) this.fires.add(V(), null, s * 3.4, 21, 0.8, true);
  }
  get done() { return this.age > this.long; }
  update(dt: number, time: number) {
    this.age += dt; this.time.value = time % 3600;
    this.fires.update(dt);
    const k = Math.exp(-this.age * (this.grand ? 0.45 : 0.9));
    this.lights.reset();
    if (k > 0.005) this.lights.add(0, 0, 0, this.size * (3 + 3 * k), 60 * k, 46 * k, 30 * k);
    this.lights.flush();
  }
  dispose() { this.world.fx.remove(this.group); for (const t of this.trash) t.dispose(); }
}

/** One broken piece: a scrap of the old ground on the outside, rock through the middle, and whatever was underneath on the inside. */
function shard(seed: number, detail: number): THREE.BufferGeometry {
  const rng = new Rng(seed), g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position'), cuts = Array.from({ length: detail ? 11 : 4 }, () => ({ n: V(rng.gauss(), rng.gauss(), rng.gauss() - 0.7).normalize(), d: rng.range(0.42, 0.8) })), v = V(), kind: number[] = [];
  const wob = (q: THREE.Vector3) => { const h = hash32(Math.round(q.x * 999) + seed, Math.round(q.y * 999), Math.round(q.z * 999)) / 4294967296; return 0.93 + 0.12 * h; };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); v.multiplyScalar(wob(v));
    for (const c of cuts) { const over = v.dot(c.n) - c.d; if (over > 0) v.addScaledVector(c.n, -over); }
    v.z *= 0.72; p.setXYZ(i, v.x, v.y, v.z);
  }
  // Facets, so that it looks broken and not melted.
  g.computeVertexNormals();
  for (let i = 0; i < p.count; i++) kind.push(p.getZ(i));
  g.setAttribute('aIn', new THREE.Float32BufferAttribute(kind, 1)); g.deleteAttribute('uv');
  return g;
}

/** The debris field round what used to be a world. Pieces drift out from the middle over the first minutes and then hang there, turning. */
export class Rubble {
  private group: Floating; private fx: Floating;
  private u; private time = { value: 0 }; private dustT = { value: 0 };
  private trash: { dispose(): void }[] = [];
  /** The big ones, for flying round: direction, distance and size. */
  private big: { p: THREE.Vector3; d: number; s: number }[] = [];
  private small: THREE.Mesh[] = [];
  private out = 1;
  readonly R: number;
  constructor(private world: World, readonly body: PlanetBody, private at: number) {
    const d = body.def, r = d.rubble!, R = (this.R = r.radius), rng = new Rng(d.seed ^ 0xb17), deep = world.pipe.depthUniforms;
    this.u = { uTime: this.time, uOut: { value: 1 }, uHeat: { value: 0 }, uRock: { value: new THREE.Color(...r.rock) }, uCrust: { value: new THREE.Color(...r.crust) }, uR: { value: R } };
    const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0 }), world.lit, {
      key: 'rubble', uniforms: this.u,
      vertPars: /* glsl */ `
        attribute vec4 aP, aQ, aS; attribute float aIn; uniform float uTime, uOut; varying float vIn, vTone; varying vec3 vO;
        vec3 rTurn(vec3 v) { float a = uTime * aQ.w + aS.w * 6.283, c = cos(a), s = sin(a); vec3 k = aQ.xyz; v = v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); vec3 z = normalize(aP.xyz), x = normalize(cross(vec3(0.31, 0.9, 0.2), z)); return mat3(x, cross(z, x), z) * v; }`,
      vertNormal: 'objectNormal = normalize(rTurn(objectNormal / aS.xyz));',
      vertBegin: /* glsl */ `
        vIn = aIn; vTone = aS.w; vO = position * aP.w * aS.xyz; float far = length(aP.xyz);
        transformed = rTurn(position * aS.xyz) * aP.w * (0.35 + 0.65 * uOut) + aP.xyz * mix(0.3, 1.0, uOut);`,
      fragPars: /* glsl */ `
        varying float vIn, vTone; varying vec3 vO; uniform vec3 uRock, uCrust; uniform float uHeat, uR; vec3 gE = vec3(0.0);
        ${scarFireGlsl}
        float rh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float rn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rh(i), rh(i + vec3(1, 0, 0)), f.x), mix(rh(i + vec3(0, 1, 0)), rh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rh(i + vec3(0, 0, 1)), rh(i + vec3(1, 0, 1)), f.x), mix(rh(i + vec3(0, 1, 1)), rh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`,
      color: /* glsl */ `
        {
          vec3 q = vO / uR * 60.0; float n = rn(q) * 0.55 + rn(q * 3.7) * 0.3 + rn(q * 13.0) * 0.15, lay = rn(vec3(vIn * 34.0 + n * 3.0, vTone * 40.0, 1.0));
          float top = smoothstep(0.36, 0.44, vIn + (n - 0.5) * 0.12);
          diffuseColor.rgb = mix(uRock * (0.55 + 0.6 * lay) * (0.7 + 0.6 * n), uCrust * (0.75 + 0.5 * n), top) * (0.7 + 0.5 * vTone);
          float vein = 1.0 - smoothstep(0.0, 0.05 + 0.1 * uHeat, abs(rn(q * 2.1 + 7.0) - 0.5)), deep = smoothstep(0.15, -0.5, vIn);
          gE = scarFire((vein * 0.8 + deep * 0.9 * n) * deep * (0.12 + 1.5 * uHeat)) * (1.0 + 1.5 * uHeat);
        }`,
      emissive: 'totalEmissiveRadiance += gE;',
    });
    this.group = new Floating(world, body.pos); this.fx = new Floating(world, body.pos);
    const lay = (geo: THREE.BufferGeometry, n: number, lo: number, hi: number, keep: boolean) => {
      const g = new THREE.InstancedBufferGeometry(); g.setIndex(geo.index); for (const k of ['position', 'normal', 'aIn']) g.setAttribute(k, geo.getAttribute(k));
      const P = new Float32Array(n * 4), Q = new Float32Array(n * 4), S = new Float32Array(n * 4), v = V();
      for (let i = 0; i < n; i++) {
        const y = rng.range(-1, 1), a = rng.next() * TAU, h = Math.sqrt(1 - y * y), s = R * lo * (hi / lo) ** (rng.next() ** 1.7), far = Math.min(R * (0.2 + 0.76 * Math.sqrt(rng.next())), R - s * 1.1);
        v.set(Math.sin(a) * h, y * 0.8, Math.cos(a) * h).multiplyScalar(far); P.set([v.x, v.y, v.z, s], i * 4);
        const k = V(rng.gauss(), rng.gauss(), rng.gauss()).normalize(); Q.set([k.x, k.y, k.z, rng.range(-1, 1) * 0.012 * (0.02 / (s / R + 0.004)) ** 0.7], i * 4); S.set([rng.range(0.75, 1.25), rng.range(0.7, 1.2), rng.range(0.6, 1.1), rng.next()], i * 4);
        if (keep) this.big.push({ p: v.clone(), d: far, s });
      }
      for (const [k, b] of [['aP', P], ['aQ', Q], ['aS', S]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(b, 4));
      g.instanceCount = n;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; this.group.add(m); this.trash.push(g, geo);
      return m;
    };
    for (let i = 0; i < 4; i++) lay(shard(d.seed + i * 77, 4), 85, 0.016, 0.105, true);
    for (let i = 0; i < 3; i++) this.small.push(lay(shard(d.seed + 900 + i * 31, 1), 900, 0.0011, 0.013, false));
    const dust = new THREE.Mesh(new THREE.SphereGeometry(R * 1.35, 48, 32), new THREE.ShaderMaterial({
      ...GLOW, side: THREE.BackSide, uniforms: { ...deep, uTime: this.dustT, uEmber: { value: new THREE.Color(1, 0.42, 0.14) }, uHeat: this.u.uHeat, uOut: this.u.uOut, uTint: { value: new THREE.Color(...r.rock).lerp(new THREE.Color(...r.crust), 0.4) }, uSunD: { value: body.sunDir }, uSunE: { value: body.sunE }, uC: { value: this.fx.position }, uR: { value: R * 1.35 } },
      vertexShader: 'varying vec3 vP, vC; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; vC = modelViewMatrix[3].xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP, vC; uniform float uHeat, uOut, uR; uniform vec3 uTint, uSunE;
        ${ATLAS}
        void main() {
          vec3 d = normalize(vP); float D = sceneAt(d), b = dot(d, vC), c = dot(vC, vC) - uR * uR, q = b * b - c; if (q <= 0.0) discard; q = sqrt(q);
          float n = max(b - q, 0.0), f = min(b + q, D); if (f <= n) discard;
          float sum = 0.0, hot = 0.0, st = (f - n) / 7.0;
          for (int i = 0; i < 7; i++) { vec3 p = (d * (n + (float(i) + 0.5) * st) - vC) / uR; float r = length(p), w = smoothstep(1.0, 0.45, r) * (0.25 + 1.5 * pow(vfbm(p * 3.3 + 11.0, 3), 2.0)); sum += w; hot += w * exp(-r * 4.5); }
          sum *= st / uR; hot *= st / uR;
          gl_FragColor = vec4(uTint * uSunE * sum * (0.009 + 0.05 * uHeat) + uEmber * (hot * (0.03 + 1.3 * uHeat) + sum * uHeat * uHeat * 0.7), 0.0);
        }`,
    }));
    dust.frustumCulled = false; dust.renderOrder = -1;
    this.fx.add(dust);
    this.trash.push(mat, dust.geometry, dust.material);
    world.scene.add(this.group); world.fx.add(this.fx);
  }
  /** `clock` is the save's, so that how far it has got is the same after a reload. */
  update(clock: number, time: number, cam: THREE.Vector3) {
    const age = Math.max(0, clock - this.at), d = cam.distanceTo(this.body.pos) / this.R;
    this.time.value = this.dustT.value = time % 36000;
    this.out = this.u.uOut.value = 1 - Math.exp(-age / 16);
    this.u.uHeat.value = 0.05 + 0.95 * Math.exp(-age / 45) + 0.18 * Math.exp(-age / 900);
    this.group.visible = this.fx.visible = d < 700;
    for (const m of this.small) m.visible = d < 60;
  }
  /** Keeps a ship out of the big pieces. Returns true on a knock. */
  keepOut(pos: THREE.Vector3, vel: THREE.Vector3, r: number): boolean {
    const l = t0.copy(pos).sub(this.body.pos), far = l.length();
    if (far > this.R * 1.2) return false;
    let hit = false;
    for (const b of this.big) {
      const k = 0.3 + 0.7 * this.out, dx = l.x - b.p.x * k, dy = l.y - b.p.y * k, dz = l.z - b.p.z * k, need = b.s * 0.62 + r, q = dx * dx + dy * dy + dz * dz;
      if (q > need * need || q < 1) continue;
      const s = Math.sqrt(q), n = V(dx / s, dy / s, dz / s), into = vel.dot(n);
      if (into < 0) { vel.addScaledVector(n, -into * 1.2); hit ||= into < -40; }
      pos.addScaledVector(n, Math.min(need - s, 400));
    }
    return hit;
  }
  /** Metres to the nearest big piece, roughly: for how fast it is wise to go. */
  gap(p: THREE.Vector3) {
    const l = V().copy(p).sub(this.body.pos), k = 0.3 + 0.7 * this.out;
    if (l.length() > this.R * 1.6) return l.length() - this.R;
    let best = Infinity;
    for (const b of this.big) best = Math.min(best, Math.hypot(l.x - b.p.x * k, l.y - b.p.y * k, l.z - b.p.z * k) - b.s * 0.7);
    return Math.max(best, 0);
  }
  dispose() { this.world.scene.remove(this.group); this.world.fx.remove(this.fx); for (const t of this.trash) t.dispose(); }
}

/** The far end of a shot that took the short way: it comes out of nothing, some way off, and carries on. */
export class Arrival {
  private sky: Floating; private time = { value: 0 }; private beams: Beams; private lights: Glints;
  private at = V();
  constructor(private world: World, private ember: THREE.Color) {
    const deep = world.pipe.depthUniforms;
    this.beams = new Beams(1, deep, this.time, { value: ember }); this.lights = new Glints(2, deep, this.time);
    this.sky = new Floating(world, this.at);
    this.beams.mesh.renderOrder = 3;
    this.sky.add(this.beams.mesh, this.lights.mesh);
    world.fx.add(this.sky);
  }
  /** `from` is where it comes out and `to` where it lands. */
  update(time: number, from: THREE.Vector3, to: THREE.Vector3, power: number, reach: number) {
    this.time.value = time % 3600; this.at.copy(to);
    const a = V().copy(from).sub(to), L = a.length(), e = this.ember, g = power * (3 + 24 * reach), w = L * 0.0022;
    this.beams.reset(); this.lights.reset();
    if (power > 0) { this.beams.add(a, V(), w, power, reach, 4.7); this.lights.add(a.x, a.y, a.z, w * 26, e.r * g + g * 0.3, e.g * g + g * 0.3, e.b * g + g * 0.3); }
    this.beams.flush(); this.lights.flush();
  }
  dispose() { this.world.fx.remove(this.sky); this.beams.mesh.geometry.dispose(); this.beams.mesh.material.dispose(); this.lights.dispose(); }
}

/** A shell of nothing much, travelling outward, after which nobody's engines work. */
export class Pulse {
  r = 0;
  private sky: Floating; private mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  constructor(private world: World, centre: THREE.Vector3, private from: number, readonly most: number) {
    this.r = from;
    this.sky = new Floating(world, centre);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
      ...GLOW, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, uTime: { value: 0 }, uK: { value: 1 } },
      vertexShader: 'varying vec3 vP, vD, vN; void main() { vD = position; vN = normalMatrix * position; vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP, vD, vN; uniform float uTime, uK;
        ${ATLAS}
        void main() {
          float t = length(vP); vec3 d = vP / t; if (sceneAt(d) < t) discard;
          float rim = pow(1.0 - abs(dot(d, normalize(vN))), 3.5), n = vnoise(vD * 9.0 + uTime * 2.0), arc = exp(-pow((vnoise(vD * 14.0 - uTime * 3.0) - 0.5) / 0.018, 2.0)) * smoothstep(0.45, 0.75, n);
          gl_FragColor = vec4((vec3(0.35, 0.75, 1.0) * rim * 2.6 + vec3(0.7, 0.9, 1.0) * arc * 2.2) * uK, 0.0);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
    this.sky.add(this.mesh); world.fx.add(this.sky);
  }
  get done() { return this.r >= this.most; }
  update(dt: number, time: number) {
    this.r = Math.min(this.most, this.r + dt * 15e3);
    const u = this.mesh.material.uniforms; u.uTime!.value = time % 3600; u.uK!.value = 1 - smoothstep(0.55, 1, (this.r - this.from) / (this.most - this.from));
    this.mesh.scale.setScalar(this.r);
  }
  dispose() { this.world.fx.remove(this.sky); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
