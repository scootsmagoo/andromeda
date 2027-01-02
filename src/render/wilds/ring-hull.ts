import * as THREE from 'three';
import { globe } from '../ball';
import { TAU } from '../../core/math';
import { ENGINE, FALLS, FAN, HALF, R, RIM, SHADES, SHADE_HALF, SHADE_R, SUN_R, THICK, WALL, bore } from '../../game/wilds/ring/plan';
import { Rng } from '../../core/rng';
import { Mold } from './deep-skin';
import type { Skins } from './ring-skin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f = (x: number) => x.toFixed(4);
const STEEL = [0.17, 0.165, 0.16] as const, DARK = [0.045, 0.048, 0.055] as const, BRASS = [0.42, 0.27, 0.1] as const, RUST = [0.24, 0.1, 0.045] as const;
type Rgb = [number, number, number]; const c = (x: readonly number[], k = 1): Rgb => [x[0]! * k, x[1]! * k, x[2]! * k];

/** What the great walls are made of: plates, ledges, lit windows, and streaks where it has run down. */
const PLATES = /* glsl */ `
  { float s = (dth + uTurn.y) * RR, h = RR - rr; bool under = rr > RR + 500.0 && abs(n.z) < 0.6; vec2 g = under ? vec2(s, vP.z) : vec2(s, h); vec2 fw = max(fwidth(g), vec2(1e-3)); if (fw.x > 1e5) fw.x = 100.0;
    // A gap in the wall, where the water goes.
    ${FALLS.map((q) => `if (h > -14.0 && h < 9000.0 && ${q.side > 0 ? '-vP.z' : 'vP.z'} > HALFW - 60.0 && abs(s - ${f(q.th * R)} + 6.2831853 * RR * floor((${f(q.th * R)} - s) / (6.2831853 * RR) + 0.5)) < ${f(q.w)}) discard;`).join('\n')}
    g += vec2(0.0, 17.0); float a = grid(g / 1200.0, 0.02, fw / 1200.0), b = grid(g / 300.0 + 0.3, 0.018, fw / 300.0), t = grid(g / 60.0, 0.03, fw / 60.0); vec2 id = floor(g / 300.0 + 0.3), id2 = floor(g / 1200.0); float k = hash21(id), k2 = hash21(id2);
    col *= 0.82 + 0.24 * k2 + 0.16 * (k - 0.5); col *= 1.0 - 0.6 * a - 0.35 * b - 0.18 * t; if (k > 0.93) col = mix(col, vec3(0.16, 0.1, 0.065), 0.45);
    float run_ = textureLod(uDet, vec2(s / 900.0, h / 9000.0), 1.0).r; col *= 0.75 + 0.5 * run_; gloss = 0.05;
    if (!under && abs(n.y) < 0.7 && h > 0.0) { float led = smoothstep(0.93, 0.97, fract(h / 620.0)); col = mix(col, col * 1.7, led); }
    // On the inside it has been lived with: pale stone, buttresses, and gardens along every ledge.
    if (rr < RR && abs(vP.z) < HALFW + 30.0) { float shelf = h / 620.0, k0 = fract(shelf), n1 = textureLod(uDet, g / 2600.0, 1.0).r, n2 = textureLod(uDet, g / 420.0, 1.0).r, pier = smoothstep(0.34, 0.4, abs(fract(s / 1550.0) - 0.5)); vec3 stone = mix(vec3(0.5, 0.42, 0.31), vec3(0.34, 0.31, 0.28), n1); col = stone * (1.0 - 0.3 * a - 0.22 * b - 0.12 * t) * (0.8 + 0.4 * n2) * (0.78 + 0.34 * pier); float arch_ = length(vec2((fract(s / 310.0) - 0.5) * 310.0, max(0.0, (k0 * 620.0) - 250.0))); col *= 1.0 - 0.6 * (1.0 - smoothstep(92.0, 98.0 + fw.x, arch_)) * step(k0 * 620.0, 340.0) * step(30.0, k0 * 620.0) * (1.0 - pier) * (1.0 - smoothstep(20.0, 120.0, fw.x));
      float gard = smoothstep(0.78, 0.98, k0 + (n2 - 0.5) * 0.35) + smoothstep(0.3, 0.0, k0 + n1 * 0.45) * smoothstep(0.45, 0.6, n1) * 0.9; col = mix(col, vec3(0.045, 0.095, 0.02) * (0.6 + n2), clamp(gard, 0.0, 1.0) * 0.85); float wet = smoothstep(0.965, 0.985, hash21(vec2(floor(s / 180.0), 3.0))) * smoothstep(0.5, 0.2, abs(fract(s / 180.0) - 0.5) * 2.2); col = mix(col, vec3(0.5, 0.62, 0.7), wet * 0.7 * smoothstep(4700.0, 4200.0, h)); gloss = 0.0; }
    // Somebody lives in there.
    vec2 w = g / vec2(42.0, 34.0), wi = floor(w), wf = abs(fract(w) - 0.5); float block = smoothstep(0.8, 0.84, hash21(floor(g / vec2(840.0, 170.0)))), far = clamp(max(fw.x / 42.0, fw.y / 34.0) * 1.2, 0.0, 1.0), lit = step(0.55, hash21(wi)) * step(wf.x, 0.22) * step(wf.y, 0.2);
    own += vec3(1.0, 0.62, 0.28) * block * mix(lit * 2.2, 0.05, far) * (0.35 + 0.65 * (1.0 - day)); float str = under ? step(0.985, abs(fract(vP.z / 6350.0) - 0.5) * 2.0) : 0.0; own += vec3(0.3, 0.75, 1.0) * str * step(0.8, fract(s / 2400.0 - uTurn.z * 0.05)) * 1.4;
  }`;

/** What holds it all in: the shell and its ribs, the walls at either edge. */
export function shell(S: Skins): THREE.Mesh {
  const m = new Mold(), N = 384, y0 = HALF, y1 = HALF + WALL, prof: [number, number][] = [[R + 5, y0], [R - RIM + 200, y0], [R - RIM, y0 + 160], [R - RIM, y1 - 160], [R - RIM + 200, y1], [R - 900, y1], [R - 700, y1 + 260], [R + 300, y1 + 260], [R + THICK, y1 - 300], [R + THICK + 260, y1 * 0.66], [R + THICK + 260, -y1 * 0.66], [R + THICK, -y1 + 300], [R + 300, -y1 - 260], [R - 700, -y1 - 260], [R - 900, -y1], [R - RIM + 200, -y1], [R - RIM, -y1 + 160], [R - RIM, -y0 - 160], [R - RIM + 200, -y0], [R + 5, -y0]];
  m.paint(c(STEEL));
  for (let k = 0; k + 1 < prof.length; k++) {
    const [r0, a0] = prof[k]!, [r1, a1] = prof[k + 1]!, dr = r1 - r0, da = a1 - a0, l = Math.hypot(dr, da), nr = -da / l, ny = dr / l, at = m.count;
    for (let i = 0; i <= N; i++) { const t = (i / N) * TAU, x = Math.cos(t), z = Math.sin(t); m.vert(x * r0, a0, z * r0, -x * nr, -ny, -z * nr); m.vert(x * r1, a1, z * r1, -x * nr, -ny, -z * nr); }
    for (let i = 0; i < N; i++) { const o = at + i * 2; m.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  }
  const mesh = new THREE.Mesh(m.done(), S.make({ paint: `n = dot(n, e) < 0.0 ? -n : n;\n${PLATES}`, both: true })); mesh.frustumCulled = false; return mesh;
}
/** Great ribs under it, one after another, and pipes along between them; and posts either side of each waterfall. */
export function ribs(S: Skins): THREE.InstancedMesh {
  const m = new Mold(), W = HALF * 2 + 1500; m.paint(c(STEEL, 0.8)); m.at(0, 0, 0, () => { m.box(700, 560, W); m.paint(c(DARK)); m.at(0, 430, 0, () => m.box(300, 420, W * 0.94)); for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) m.at(0, 100, z * W * 0.92, () => { m.paint(c(RUST)); m.box(1500, 640, 520); m.paint([1, 0.5, 0.16], 1.4); m.at(760, 100, 0, () => m.box(20, 60, 200)); m.at(-760, 100, 0, () => m.box(20, 60, 200)); }); m.paint(c(BRASS, 0.7)); for (const z of [-7600, -2600, 2600, 7600]) m.at(0, 300, z, () => m.box(6600, 190, 190)); });
  const N = 96, mesh = new THREE.InstancedMesh(m.done(), S.make({ bend: '#ifdef USE_INSTANCING\np = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;\n#endif' }), N), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) { const t = (i / N) * TAU, x = V(-Math.sin(t), 0, Math.cos(t)), y = V(Math.cos(t), 0, Math.sin(t)), z = V().crossVectors(x, y); q.setFromRotationMatrix(M.makeBasis(x, y, z)); M.compose(y.multiplyScalar(R + THICK + 330), q, V(1, 1, 1)); mesh.setMatrixAt(i, M); }
  mesh.frustumCulled = false; return mesh;
}
/** Three shades, going round between the sun and the land: gold on the side toward the sun, and on the other the dark. */
export function shades(S: Skins): THREE.Mesh {
  const m = new Mold(), high = 6600;
  for (let k = 0; k < SHADES; k++) {
    const mid = (k / SHADES) * TAU, N = 48; for (const side of [0, 1]) { const r = SHADE_R + side * 90; m.paint(side ? [0.022, 0.026, 0.036] : [0.2, 0.125, 0.045]); m.net(N, 12, (u, v, o) => { const a = mid + (u * 2 - 1) * SHADE_HALF, y = (v * 2 - 1) * high; o.set(Math.cos(a) * r, y, Math.sin(a) * r); }, undefined, !side); }
    for (const e of [-1, 1]) { m.paint(c(BRASS)); const a = mid + e * SHADE_HALF; m.at(Math.cos(a) * SHADE_R, 0, Math.sin(a) * SHADE_R, () => m.box(420, high * 2 + 700, 420), -a); const pts = [...Array(17)].map((_, i) => { const b = mid + ((i / 16) * 2 - 1) * SHADE_HALF; return V(Math.cos(b) * SHADE_R, e * high, Math.sin(b) * SHADE_R); }); m.rope(pts, () => 210, 6, 2); }
    m.paint([0.4, 0.75, 1], 1.3); for (let i = 0; i <= 12; i++) for (const y of [-1, 1]) { const a = mid + ((i / 12) * 2 - 1) * SHADE_HALF; m.at(Math.cos(a) * (SHADE_R + 260), y * high, Math.sin(a) * (SHADE_R + 260), () => m.box(90, 90, 90)); }
  }
  const mesh = new THREE.Mesh(m.done(), S.make({ both: true, paint: `{ vec2 g = vec2(atan(vM.z, vM.x) * ${f(SHADE_R)}, vM.y); vec2 fw = max(fwidth(g), vec2(1e-3)); if (fw.x > 1e4) fw.x = 50.0; float q = grid(g / 900.0, 0.03, fw / 900.0), q2 = grid(g / 150.0, 0.03, fw / 150.0); if (vC.a < 0.5) { col *= 1.0 - 0.5 * q - 0.25 * q2; col *= 0.75 + 0.5 * hash21(floor(g / 900.0)); } day = 1.0; amb = 0.5; gloss = 0.03; }` })); mesh.frustumCulled = false; return mesh;
}

/** The sun, and the old brass collar round it that somebody once turned it by. */
export class Sun {
  readonly ball: THREE.Mesh; readonly cage: THREE.Mesh; readonly halo: THREE.Mesh; readonly loops: THREE.Mesh; /** How rough a day it is having. */ readonly hot = { value: 0 }; /** Rings on the collar that a line can be made fast to, sun's own axes. */ readonly eyes: V3[] = [];
  /** Where its great arches of fire are, sun's own axes. */ readonly arches: V3[] = []; private k = { value: 0 };
  constructor(S: Skins) {
    const u = { uHot: this.hot, uCaught: this.k };
    this.ball = new THREE.Mesh(globe(SUN_R, 24), S.make({ pars: 'uniform float uHot;', uniforms: { uHot: this.hot }, paint: /* glsl */ `{ vec3 q = normalize(vM); float t = uTurn.z; float a = vnoise(q * 7.0 + vec3(0.0, t * 0.05, 0.0)), b = vnoise(q * 21.0 + a * 3.0 - vec3(t * 0.11, 0.0, 0.0)), g = vnoise(q * 70.0 + b * 2.0 + vec3(0.0, 0.0, t * 0.3)); float k = a * 0.4 + b * 0.35 + g * 0.25, m = max(dot(n, e), 0.0); own = mix(vec3(9.0, 3.6, 0.8), vec3(24.0, 19.0, 12.0), smoothstep(0.28, 0.66, k)) * (0.42 + 0.58 * m) * (1.0 + 0.3 * uHot); own += vec3(9.0, 2.6, 0.5) * pow(1.0 - m, 3.0); own *= 1.0 - 0.75 * smoothstep(0.3, 0.2, a); own *= mix(0.16, 1.0, smoothstep(2500.0, 16000.0, l)); col = vec3(0.0); }` }));
    { const g = this.ball.geometry, n = g.attributes.position!.count; g.setAttribute('aCol', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); }
    const m = new Mold(), Q = SUN_R * 1.42; m.paint(c(BRASS)); const hoop = (r: number, w: number, ry: number, rx: number) => m.at(0, 0, 0, () => m.net(96, 8, (u, v, o) => { const a = u * TAU, b = v * TAU, q = r + Math.cos(b) * w; o.set(Math.cos(a) * q, Math.sin(b) * w * 1.7, Math.sin(a) * q); }, undefined, true), ry, rx);
    hoop(Q, 95, 0, 0); hoop(Q * 1.03, 60, 0.4, Math.PI / 2); hoop(Q * 1.03, 60, 0.4 + Math.PI / 2, Math.PI / 2);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, p = V(Math.cos(a) * (Q + 330), 0, Math.sin(a) * (Q + 330)); this.eyes.push(p); m.at(p.x, 0, p.z, () => { m.paint(c(BRASS, 1.2)); m.net(24, 6, (u, v, o) => { const x = u * TAU, b = v * TAU, q = 210 + Math.cos(b) * 42; o.set(Math.cos(x) * q, Math.sin(x) * q, Math.sin(b) * 42); }, undefined, true); m.paint([0.4, 0.8, 1], 1.6); m.at(0, 270, 0, () => m.box(50, 50, 50)); }, -a); }
    this.cage = new THREE.Mesh(m.done(), S.make({ paint: 'gloss = 0.5; day = 1.0; amb = 1.4; own += col * vec3(2.4, 1.3, 0.5) * max(dot(n, normalize(uSunF - vP)), 0.0);' }));
    const q = new THREE.PlaneGeometry(2, 2); this.halo = new THREE.Mesh(q, S.glow(`vQ = position.xy; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float far = length(v.xyz); vFar = far; v.xy += position.xy * ${f(SUN_R * 7)}; v.xyz *= 1.0 - ${f(SUN_R * 1.02)} / max(far, ${f(SUN_R * 1.5)}); gl_Position = projectionMatrix * v;`, `float r = length(vQ) * 7.0, a = atan(vQ.y, vQ.x), k = max(r - 0.98, 0.0), e = exp(-k * 3.2) * 1.3 + 0.085 / (0.35 + k * k) * smoothstep(7.0, 3.0, r); float ray = vnoise(vec3(cos(a) * 3.0, sin(a) * 3.0, uTurn.z * 0.05 + r * 0.12)); c = (vec3(1.0, 0.62, 0.28) * e * (0.6 + 0.8 * ray) + vec3(1.0, 0.8, 0.55) * exp(-k * 9.0) * 1.6) * smoothstep(0.55, 0.98, r) * (1.0 + uHot) * mix(0.3, 1.0, smoothstep(${f(SUN_R * 1.3)}, ${f(SUN_R * 3.5)}, vFar));`, u, 'varying vec2 vQ; varying float vFar; uniform float uHot, uCaught;')); this.halo.frustumCulled = false;
    // Arches of fire, that stand on it for a while and go.
    const g = new Rng(0x5077), pos: number[] = [], qv: number[] = [], ix: number[] = []; for (let i = 0; i < 7; i++) { const d = i ? V(g.range(-1, 1), g.range(-0.5, 0.5), g.range(-1, 1)).normalize() : V(0.8, 0.15, 0.58).normalize(), t = V(0, 1, 0).cross(d).normalize().applyAxisAngle(d, g.range(-1, 1)), hi = g.range(900, 1700), w = g.range(600, 1100), o = pos.length / 3, w2 = V().crossVectors(d, t); this.arches.push(d.clone().multiplyScalar(SUN_R + hi)); for (let j = 0; j <= 40; j++) { const a = (j / 40) * Math.PI, p = V().copy(d).multiplyScalar(SUN_R * 0.97 + Math.sin(a) * hi).addScaledVector(t, Math.cos(a) * w); for (const s of [-1, 1]) for (const k of [0, 1]) { const b = p.clone().addScaledVector(k ? w2 : V().copy(d).multiplyScalar(Math.sin(a)).addScaledVector(t, Math.cos(a)).normalize(), s * 190); pos.push(b.x, b.y, b.z); qv.push(j / 40, s, i); } } for (let j = 0; j < 40; j++) for (const k of [0, 1]) { const b = o + j * 4 + k; ix.push(b, b + 2, b + 4, b + 4, b + 2, b + 6); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('aQ', new THREE.Float32BufferAttribute(qv, 3)); lg.setIndex(ix); this.loops = new THREE.Mesh(lg, S.glow('vQ3 = aQ; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);', 'float e = 1.0 - abs(vQ3.y), n = vnoise(vec3(vQ3.x * 14.0 - uTurn.z * 0.6, vQ3.y * 1.6, vQ3.z * 9.0 + uTurn.z * 0.2)), n2 = vnoise(vec3(vQ3.x * 40.0 - uTurn.z * 1.4, vQ3.y * 4.0, vQ3.z)); c = mix(vec3(3.2, 0.7, 0.12), vec3(5.0, 3.0, 1.2), smoothstep(0.4, 0.9, n * e)) * e * e * smoothstep(0.25, 0.7, n * 0.7 + n2 * 0.4) * (1.0 + uHot);', u, 'varying vec3 vQ3; uniform float uHot;', 'attribute vec3 aQ;')); this.loops.frustumCulled = false;
  }
  dispose() { for (const m of [this.ball, this.cage, this.halo, this.loops]) m.geometry.dispose(); }
}

/** One of the old engines: a tube somebody could fly a town through. Its axes are those in plan.ts: x up toward the sun, y out, z the way it blows. */
export class Works {
  readonly group = new THREE.Group(); readonly fans: THREE.Mesh[] = []; readonly plume: THREE.Mesh; readonly ring: THREE.Mesh; /** 0 stopped to 1 at full blast. */ readonly on = { value: 0 }; private geos: THREE.BufferGeometry[] = [];
  constructor(S: Skins, body: THREE.BufferGeometry, mat: THREE.Material, fan: { g: THREE.BufferGeometry; m: THREE.Material } | null, spots: readonly number[], fx: THREE.Group) {
    this.group.add(new THREE.Mesh(body, mat)); if (fan) for (const z of spots) { const m = new THREE.Mesh(fan.g, fan.m); m.position.z = z; this.group.add(m); this.fans.push(m); }
    const L = 15000, g = new THREE.CylinderGeometry(1, 1, 1, 40, 40, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); this.geos.push(g); const u = { uOn: this.on };
    this.plume = new THREE.Mesh(g, S.glow(`float z = position.z; vZ = z; vA = position.xy; float r = mix(${f(bore(ENGINE.long / 2) * 0.96)}, 1500.0, z) * (1.0 + 0.05 * sin(z * 70.0 - uTurn.z * 40.0) * z); vec4 v = modelViewMatrix * vec4(position.xy * r, ${f(ENGINE.long * 0.36)} + z * ${f(L)} * (0.25 + 0.75 * uOn), 1.0); vV = v.xyz; vN = normalMatrix * vec3(position.xy, 0.0); gl_Position = projectionMatrix * v;`, 'float f = abs(dot(normalize(vN + 1e-5), normalize(vV + 1e-5))), n = vnoise(vec3(vA * 2.0, vZ * 14.0 - uTurn.z * 6.0)), n2 = vnoise(vec3(vA * 5.0, vZ * 50.0 - uTurn.z * 16.0)); float k = f * f * (0.4 + 0.9 * n * n2 * 2.0) * (1.0 - vZ) * (1.0 - vZ); float dia = 0.5 + 0.5 * cos(vZ * 60.0); c = mix(vec3(0.18, 0.45, 1.6), vec3(1.0, 1.6, 2.4), dia * (1.0 - vZ)) * k * uOn * 1.5;', u, 'varying float vZ; varying vec2 vA; varying vec3 vV, vN; uniform float uOn;')); this.plume.frustumCulled = false; this.plume.visible = false; fx.add(this.plume);
    const rg = new THREE.TorusGeometry(ENGINE.bore * 1.02, 16, 6, 48); this.geos.push(rg); this.ring = new THREE.Mesh(rg, S.glow('vZ = 0.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);', 'c = mix(vec3(0.9, 0.16, 0.05) * (0.35 + 0.35 * sin(uTurn.z * 2.0)), vec3(0.4, 1.1, 2.0), uOn) * 1.3 + vZ;', u, 'varying float vZ; uniform float uOn;')); fx.add(this.ring);
  }
  dispose() { for (const g of this.geos) g.dispose(); }
}
export function worksBody(): Mold {
  const m = new Mold(), H = ENGINE.long / 2, O = ENGINE.wide, prof: [number, number, Rgb][] = []; const P = (r: number, z: number, k: Rgb = c(STEEL)) => prof.push([r, z, k]);
  // Round the outside from the nozzle to the mouth, and back down the middle.
  P(bore(H), H, c(DARK)); P(bore(H) + 60, H + 60, c(BRASS)); P(O * 0.86, H - 300, c(BRASS)); P(O * 0.84, H * 0.7); P(O, H * 0.66, c(RUST)); P(O, H * 0.56, c(RUST)); P(O * 0.92, H * 0.5); P(O * 0.92, -H * 0.4); P(O * 1.04, -H * 0.46, c(BRASS)); P(O * 1.04, -H * 0.62, c(BRASS)); P(O * 0.95, -H * 0.68); P(O * 0.98, -H * 0.95, c(RUST)); P(bore(H) + 90, -H - 50, c(BRASS)); P(bore(H), -H, c(DARK));
  const wall = (pts: typeof prof, seg: number) => { for (let i = 0; i + 1 < pts.length; i++) { const [r0, z0, k] = pts[i]!, [r1, z1] = pts[i + 1]!, l = Math.hypot(r1 - r0, z1 - z0) || 1, nr = -(z1 - z0) / l, nz = (r1 - r0) / l, at = m.count; m.paint(k); for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, x = Math.cos(a), y = Math.sin(a); m.vert(x * r0, y * r0, z0, x * nr, y * nr, nz); m.vert(x * r1, y * r1, z1, x * nr, y * nr, nz); } for (let j = 0; j < seg; j++) { const o = at + j * 2; m.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } } };
  wall(prof, 56); const inner: typeof prof = []; for (let i = 0; i <= 40; i++) { const z = -H + (i / 40) * ENGINE.long, k = i % 4 === 0 ? c(BRASS, 0.7) : i % 2 ? c(DARK, 1.6) : c(RUST, 0.7); inner.push([bore(z) - (i % 4 === 0 && i > 3 && i < 37 ? 14 : 0), z, k]); } wall(inner, 48);
  // Lamps down the inside, so that it can be seen how fast one is going.
  m.paint([1, 0.55, 0.2], 2.2 - 1); for (let i = 1; i < 30; i++) for (let k = 0; k < 6; k++) { const z = -H + (i / 30) * ENGINE.long, a = (k / 6) * TAU + (i % 2) * 0.52, r = bore(z) - 6; m.at(Math.cos(a) * r, Math.sin(a) * r, z, () => m.box(10, 10, 44), 0, 0, a); }
  // What holds it to the wall, and what somebody has put on the top of it since.
  for (const z of [-0.62, -0.2, 0.2, 0.62]) for (const x of [-520, 520]) { m.paint(c(STEEL, 0.8)); m.bar(V(x, -O * 0.7, z * H), V(x * 1.7, -1900, z * H * 1.1), 120, 6); }
  const g = new Rng(0x3a11); for (let i = 0; i < 150; i++) { const a = g.range(-2.2, 2.2), z = g.range(-0.92, 0.86) * H; if (Math.abs(a) < 0.35 && Math.abs(z - 300) < 520) continue; const w = g.range(40, 200), h = g.range(30, 170); m.paint(g.chance(0.12) ? c(RUST, 1.3) : c(STEEL, g.range(0.5, 1.25))); m.at(Math.cos(a) * O * 0.94, Math.sin(a) * O * 0.94, z, () => { m.box(h, w, g.range(50, 330)); if (g.chance(0.4)) { m.paint([1, 0.6, 0.25], 1.5); m.at(h / 2 + 4, 0, 0, () => m.box(8, 14, 14)); } }, 0, 0, a); }
  // The socket in the top, for the one that wants a part.
  m.paint(c(BRASS)); m.at(O * 0.92, 0, 300, () => m.at(0, 0, 0, () => m.net(40, 8, (u, v, o) => { const a = u * TAU, b = v * TAU, q = 210 + Math.cos(b) * 60; o.set(Math.cos(a) * q, Math.sin(b) * 90, Math.sin(a) * q); }, undefined, true), 0, 0, Math.PI / 2));
  return m;
}
/** One of the three great fans in the middle one. */
export function fanBlade(): Mold {
  const m = new Mold(), B = ENGINE.bore; m.paint(c(BRASS, 0.8)); m.net(24, 8, (u, v, o) => { const a = u * TAU, b = (v - 0.5) * Math.PI; o.set(Math.cos(a) * 58 * Math.cos(b), Math.sin(a) * 58 * Math.cos(b), Math.sin(b) * 90); }, undefined, false);
  for (let k = 0; k < FAN.blades; k++) { const w = (TAU / FAN.blades) * FAN.fill; m.paint(c(STEEL, 1.5)); for (const s of [-1, 1]) m.net(6, 8, (u, v, o) => { const a = (k / FAN.blades) * TAU + (u - 0.5) * w, r = 44 + v * (B - 60); o.set(Math.cos(a) * r, Math.sin(a) * r, (u - 0.5) * 70 + s * 9); }, (_u, v) => { m.paint(v > 0.86 ? [0.9, 0.62, 0.08] : c(STEEL, 1.4)); }, s < 0); m.paint([1, 0.42, 0.1], 1.7); const a = (k / FAN.blades) * TAU + w * 0.5; m.at(Math.cos(a) * B * 0.62, Math.sin(a) * B * 0.62, 36, () => m.box(B * 0.62, 7, 9), 0, 0, a); }
  return m;
}
