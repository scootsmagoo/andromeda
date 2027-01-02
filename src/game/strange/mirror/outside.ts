import * as THREE from 'three';
import { damp, smoothstep } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { Echo } from '../../../render/strange/mirror-look';
import type { Outside, StrangeCtx } from '../kit';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), b = V(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
/** Nothing else is drawn on this layer. */
const LAYER = 5, SIZE = 512;
/** Seconds behind that the reflection is, and how wide the planet looks in it, radians. Things are nearer in there than they ought to be, the ship as well. */
const LATE = 0.45, WIDE = 0.15;

const FRAG = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform samplerCube uCube; uniform sampler2D uShip; uniform mat4 uShipVP; uniform vec3 uN, uX, uY, uSun, uSunC, uDay, uWorld, uLow, uHigh, uHaze; uniform vec4 uTouch; uniform float uT, uShipOn, uR;
  varying vec3 vW; varying vec2 vQ;
  float h31(vec3 p) { vec3 q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
  float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float dots(vec3 d, float n, float few) { vec3 p = d * n, c = floor(p); float s = h31(c + 7.0); if (s > few) return 0.0; vec3 o = vec3(h31(c + 1.0), h31(c + 2.0), h31(c + 3.0)) * 0.6 - 0.3; float l = length(fract(p) - 0.5 - o); return smoothstep(0.12, 0.02, l) * (0.25 + fract(s * 517.0)); }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 v = normalize(vW), n = dot(uN, v) > 0.0 ? -uN : uN; float r = length(vQ);
    // Not quite still: a slow breath, and rings from wherever a ship has come close.
    vec2 w = vec2(sin(vQ.y * 5.0 + uT * 0.31) + sin(vQ.x * 9.0 - uT * 0.23), sin(vQ.x * 6.0 - uT * 0.27) + sin(vQ.y * 8.0 + uT * 0.19)) * 0.0011;
    vec2 td = vQ - uTouch.xy; float tl = max(length(td), 0.0005), wave = (sin(tl * 330.0 - uT * 6.0) + 0.6 * sin(tl * 505.0 - uT * 8.3)) * exp(-tl * 9.0) * uTouch.z; w += td / tl * wave * 0.007;
    vec3 m = normalize(n + uX * w.x + uY * w.y), d = reflect(v, m);
    vec3 c = textureCube(uCube, d).rgb; c = c * (1.0 + 60.0 * dot(c, vec3(0.3333))) * 2.0 + vec3(0.85, 0.93, 1.0) * (dots(d, 60.0, 0.05) * 3.0 + dots(d, 130.0, 0.07) * 1.4);
    // Its own silver, so faint that it shows only against nothing at all.
    float f = pow(1.0 - clamp(abs(dot(v, n)), 0.0, 1.0), 3.0); c = c * vec3(0.94, 1.0, 1.0) + vec3(0.003, 0.006, 0.007) * (0.75 + 0.5 * smoothstep(0.2, 1.0, r)) + vec3(0.03, 0.05, 0.055) * f;
    // The sun, and the world it shines on.
    float s = max(dot(d, uSun), 0.0); c += uSunC * (smoothstep(0.99990, 0.99996, s) * 30.0 + pow(s, 1800.0) * 0.9 + pow(s, 90.0) * 0.035);
    float k = dot(d, uWorld), ca = ${Math.cos(WIDE).toFixed(6)}, sa = ${Math.sin(WIDE).toFixed(6)};
    if (k > ca - 0.004) {
      vec3 o = (d - uWorld * k) / sa; float q = length(o);
      if (q < 1.0) { vec3 g = o - uWorld * sqrt(max(0.0, 1.0 - q * q)); float l = dot(g, uDay), day = smoothstep(-0.12, 0.35, l) * max(l + 0.12, 0.0), tx = vn(g * 3.0 + vec3(0.0, uT * 0.002, 0.0)) * 0.55 + vn(g * 7.0) * 0.3 + vn(g * 17.0) * 0.15, cl = smoothstep(0.5, 0.72, vn(g * vec3(4.0, 9.0, 4.0) + 5.0) * 0.6 + vn(g * vec3(11.0, 23.0, 11.0)) * 0.4);
        vec3 land = mix(uLow, uHigh, smoothstep(0.38, 0.62, tx)); land = mix(land, vec3(0.8), cl * 0.7); float rim = pow(q, 7.0); c = land * day * 2.3 + uHaze * rim * (day * 1.8 + 0.01); c = mix(c, c + vec3(0.002, 0.003, 0.004), 1.0); }
      else c += uHaze * exp(-(q - 1.0) * 38.0) * 0.35 * smoothstep(-0.3, 0.6, dot(normalize(o), uDay));
    }
    // Whoever is looking, coming the other way.
    if (uShipOn > 0.5) { vec4 p = uShipVP * vec4(reflect(d, n), 1.0); if (p.w > 0.0) { vec2 u = p.xy / p.w * 0.5 + 0.5; if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) { vec4 t = texture2D(uShip, u); c = mix(c, t.rgb * vec3(1.9, 2.0, 2.0), clamp(t.a, 0.0, 1.0)); } } }
    // No frame: only where light goes round the edge of it.
    float px = max(fwidth(r), 1e-5), e = (1.0 - r) / px, hue = atan(vQ.y, vQ.x); c += (0.55 + 0.45 * cos(hue * 2.0 + vec3(0.0, 2.1, 4.2) + f * 6.0)) * vec3(0.8, 1.0, 1.0) * smoothstep(2.4, 0.6, e) * (0.02 + 0.10 * pow(max(0.5 + 0.5 * cos(hue - 0.9), 0.0), 6.0));
    if (r > 1.0) discard;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
  }`;

/** A perfect mirror with nothing round it and nothing behind it. From the side it is not there. */
export class Mirror implements Outside {
  readonly enter = 'Fly into the mirror'; readonly door: { pos: V3; reach: number };
  private mesh: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>; private n = V(); private x = V(); private y = V(); private R: number;
  private target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: true }); private eye = new THREE.PerspectiveCamera(20, 1, 1, 1e6); private echo: Echo; private was: { t: number; p: V3; q: THREE.Quaternion }[] = [];
  private roll = 0; private quirk = 0; private next = 9; private side = 0; private lights: THREE.Light[] = []; private calm = 0;
  readonly ready = true;
  constructor(private c: StrangeCtx, private at: V3) {
    const R = this.R = c.def.size * 0.8, w = c.world, planet = w.nearest;
    // Turned to face whoever is coming, and off by enough that it is not a coincidence.
    const to = V().copy(c.craft.pos).sub(at); if (to.lengthSq() < 1) to.set(0, 0, 1); to.normalize(); const s = (hash32(0x3177, 5) & 1) * 2 - 1;
    this.x.copy(UP).cross(to); if (this.x.lengthSq() < 0.01) this.x.set(1, 0, 0); this.x.normalize(); this.y.copy(to).cross(this.x).normalize(); this.n.copy(to).addScaledVector(this.x, 0.13 * s).addScaledVector(this.y, 0.05).normalize();
    this.x.copy(UP).cross(this.n).normalize(); this.y.copy(this.n).cross(this.x).normalize(); this.door = { pos: at.clone(), reach: R + 700 };
    const back = a.copy(to).negate().reflect(this.n).normalize(), world = back.clone().addScaledVector(this.x, 0.11 * s).addScaledVector(this.y, 0.075).normalize(), P = planet.def.palette, tint = (q: readonly number[]) => new THREE.Vector3(q[0], q[1], q[2]), sun = V().copy(w.star.group.position).add(w.camPos).sub(at).normalize();
    // It is lit from wherever it looks best: from the side the sun is on, and a little from the front.
    const day = sun.clone().addScaledVector(world, -sun.dot(world)); if (day.lengthSq() < 0.05) day.copy(this.x); day.normalize().addScaledVector(world, -0.42).normalize();
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fragmentShader: FRAG, vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vW; varying vec2 vQ; void main() { vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w;\n#include <logdepthbuf_vertex>\n}',
      uniforms: { uCube: { value: w.sky.cube.texture }, uShip: { value: this.target.texture }, uShipVP: { value: new THREE.Matrix4() }, uShipOn: { value: 0 }, uN: { value: this.n }, uX: { value: this.x }, uY: { value: this.y }, uSun: { value: sun }, uSunC: { value: new THREE.Vector3(...(w.sys.star.color as [number, number, number])) }, uDay: { value: day }, uWorld: { value: world }, uLow: { value: new THREE.Vector3(0.02, 0.12, 0.16) }, uHigh: { value: tint(P.rock).multiplyScalar(0.7).add(new THREE.Vector3(0.08, 0.1, 0.07)) }, uHaze: { value: new THREE.Vector3(0.35, 0.7, 1) }, uTouch: { value: new THREE.Vector4() }, uT: { value: 0 }, uR: { value: R } },
    });
    this.mesh = new THREE.Mesh(new THREE.CircleGeometry(1.004, 160), mat); this.mesh.scale.setScalar(R); this.mesh.quaternion.setFromRotationMatrix(m4.makeBasis(this.x, this.y, this.n)); this.mesh.frustumCulled = false; w.scene.add(this.mesh);
    this.echo = new Echo(() => this.c.craft.group, LAYER); this.echo.on = false; w.scene.add(this.echo); this.eye.layers.set(LAYER); this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false;
    w.scene.traverse((o) => { if (o instanceof THREE.Light) { this.lights.push(o); o.layers.enable(LAYER); } });
  }
  update(dt: number, c: StrangeCtx) {
    const w = c.world, u = this.mesh.material.uniforms, p = c.craft.pos; this.mesh.position.copy(this.at).sub(w.camPos); u.uT!.value = c.time % 3600;
    this.was.push({ t: c.time, p: p.clone(), q: c.craft.quat.clone() }); while (this.was.length > 2 && this.was[1]!.t < c.time - LATE) this.was.shift();
    // Rings on it, where the ship is about to be.
    const h = b.copy(p).sub(this.at).dot(this.n), lx = b.dot(this.x) / this.R, ly = b.dot(this.y) / this.R, in_ = Math.hypot(lx, ly) < 1, T = u.uTouch!.value as THREE.Vector4; T.x += (lx - T.x) * damp(6, dt); T.y += (ly - T.y) * damp(6, dt); T.z += ((in_ ? smoothstep(900, 60, Math.abs(h)) : 0) - T.z) * damp(3, dt);
    // Through it: it takes them in, key or no key.
    const s = Math.sign(h) || 1; if (this.side && s !== this.side && in_ && Math.abs(h) < 2500 && dt > 0) c.input.fake('KeyL', true); this.side = s;
    // Once in a while it does something they did not do.
    this.next -= dt; if (this.next < 0) { this.next = 14 + (hash32(Math.floor(c.time), 9) % 9); this.quirk = 1; } this.calm = Math.max(0, this.quirk -= dt / 3.2); const k = this.calm > 0 ? 1 - this.calm : 0; this.roll = c.has('over') ? Math.sin(k * Math.PI * 4) * 0.35 * Math.sin(k * Math.PI) : smoothstep(0, 1, k) * Math.PI * 2;
    this.reflect(h, in_);
  }
  /** Draws the ship by itself, as it was a moment ago and the other way round, for the mirror to look up. */
  private reflect(h: number, _in: boolean) {
    const { c, eye, n } = this, w = c.world, u = this.mesh.material.uniforms, g = c.craft.group, old = this.was[0]!, r = Math.max(c.craft.radius, 4); u.uShipOn!.value = 0; if (!g || h * s0(a.copy(w.camPos).sub(this.at).dot(n)) <= 0) return;
    const at = a.copy(old.p).sub(this.at), side = at.dot(n); at.addScaledVector(n, -2 * side).add(this.at).sub(w.camPos); const d = at.length(), NEAR = Math.max(1, (0.6 * Math.pow(120 / Math.max(d, 1), 0.36) * d) / r); if (d < r * 1.2) return;
    // Bigger than it should be until they are nearly at it, so that it can be seen coming from miles off. Behind a mirror everything is there, with its left on its right.
    const M = m4.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, 0, 0, 0, 0, 1).setPosition(at).scale(b.setScalar(NEAR));
    q0.copy(old.q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), this.roll)); g.updateMatrixWorld(true);
    this.echo.turn.copy(M).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q0)).multiply(new THREE.Matrix4().copy(g.matrixWorld).invert()); this.echo.on = true; this.echo.sync();
    const R = w.renderer; eye.fov = Math.min(100, (2 * Math.atan((r * NEAR * 1.35) / d) * 180) / Math.PI); eye.near = Math.max(1, d - r * NEAR * 2); eye.far = d + r * NEAR * 2; eye.updateProjectionMatrix(); eye.matrixWorld.lookAt(V(), at, UP); eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); (u.uShipVP!.value as THREE.Matrix4).multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    const was = R.getRenderTarget(), auto = R.shadowMap.autoUpdate, own = w.scene.matrixWorldAutoUpdate, col = R.getClearColor(new THREE.Color()), al = R.getClearAlpha();
    R.shadowMap.autoUpdate = false; w.scene.matrixWorldAutoUpdate = false; R.setClearColor(0, 0); R.setRenderTarget(this.target); R.clear(); R.render(w.scene, eye); R.setRenderTarget(was); R.setClearColor(col, al); R.shadowMap.autoUpdate = auto; w.scene.matrixWorldAutoUpdate = own; this.echo.on = false; u.uShipOn!.value = 1;
  }
  dispose() {
    this.c.world.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.target.dispose(); this.echo.dispose(); for (const l of this.lights) l.layers.disable(LAYER); this.c.input.fake('KeyL', false);
  }
}
const s0 = (v: number) => (v >= 0 ? 1 : -1);
