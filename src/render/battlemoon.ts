import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { Beams, emberMesh } from './breakerfx';
import { patchLit } from './lit';
import { Floating, Glints } from './stationkit';
import type { World } from './world';

/** Metres. The command ship stands on the top of it like a tower. */
export const MOON = 11_000;
/** How far below the middle of the ship the skin of the moon is. */
export const SEAT = 210;
/** The dish: which way it looks in the ship's axes, how wide as an angle, and how deep. */
const TILT = 0.52, WIDE = 0.37, DEEP = 1700;
const RIM = MOON * Math.sin(WIDE), LIP = MOON * Math.cos(WIDE), GATHER = LIP + 3400, NODES = 8;
/** Half the width of the trench, and its depth. */
const TRENCH = 190, FLOOR = 330;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const t0 = V(), t1 = V(), qi = new THREE.Quaternion();
const AXIS = V(0, Math.sin(TILT), -Math.cos(TILT)), SIDE = V(1, 0, 0), RISE = V().crossVectors(SIDE, AXIS).negate();

/** One skin for all of it. Coordinates are metres on whichever surface it is, so nothing has to be stretched to fit. */
const PARS = /* glsl */ `
varying vec3 vM; varying float vK; varying vec3 vL; varying float vT;`;
const FRAG = /* glsl */ `
uniform float uCharge, uTime, uAlarm; uniform vec3 uGlow, uAxis;
vec3 gE = vec3(0.0); float gR = 0.6;
float mh(vec2 p) { p = fract(p * vec2(0.1031, 0.1147) + 0.37); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.7); }
void plates(vec2 p, float cell, float px, float k, inout float tone, inout float line) {
  float row = floor(p.y / cell), w = cell * (0.8 + 2.4 * mh(vec2(row, cell * 0.01))); vec2 q = vec2(p.x / w + mh(vec2(row, 7.0 + cell * 0.01)), p.y / cell), id = floor(q), f = fract(q);
  float vis = (1.0 - smoothstep(0.08, 0.42, px / cell)) * k, e = min(min(f.x, 1.0 - f.x) * w, min(f.y, 1.0 - f.y) * cell);
  line = max(line, vis * min(k, 1.0) * (1.0 - smoothstep(cell * 0.004, cell * 0.012 + px * 1.3, e)));
  tone += vis * (0.4 + 0.6 * k) * (mh(id + cell * 0.013) - 0.5);
}
/** Lamps in rows, some districts busier than others. From far off only the busy ones are left, as a glow. */
float lamps(vec2 p, vec2 cell, float px, float busy) {
  vec2 q = p / cell, id = floor(q), f = fract(q) - 0.5; float d = mh(floor(p / (cell * vec2(14.0, 26.0))) + 3.0), on = step(1.0 - busy * smoothstep(0.25, 0.9, d), mh(id + 11.0));
  float w = smoothstep(0.34, 0.26, abs(f.x)) * smoothstep(0.3, 0.2, abs(f.y));
  return mix(on * w, busy * smoothstep(0.35, 0.95, d) * 0.2, smoothstep(0.3, 1.1, px / cell.y));
}`;
const COLOR = /* glsl */ `
{
  float px = max(length(fwidth(vM)) * 0.7, 0.01), tone = 0.0, line = 0.0, lit = 0.0; vec3 base = vec3(0.235, 0.243, 0.258); vec2 p; float R = ${MOON.toFixed(1)};
  if (vK < 0.5) {
    if (dot(normalize(vM), uAxis) > ${Math.cos(WIDE + 0.004).toFixed(6)}) discard;
    float la = asin(clamp(vM.y / length(vM), -1.0, 1.0)) * R, band = (floor(la / 1240.0) + 0.5) * 1240.0;
    if (abs(vM.y) < ${TRENCH.toFixed(1)}) discard;
    p = vec2(atan(vM.x, vM.z) * R * cos(band / R), la);
    plates(p, 2480.0, px, 0.12, tone, line); plates(p.yx * vec2(1.0, 0.7), 1700.0, px, 0.1, tone, line); plates(p, 413.3, px, 0.3, tone, line); plates(p + 77.0, 137.8, px, 0.7, tone, line); plates(p, 31.0, px, 0.7, tone, line);
    // Long seams that go nearly all the way round, and a few deep ones.
    float seam = abs(fract(la / 1240.0 + 0.5) - 0.5) * 1240.0; line = max(line, 0.55 * smoothstep(9.0 + px * 1.1, 4.0, seam) * step(0.35, mh(vec2(floor(la / 1240.0 + 0.5), floor(p.x / 9000.0)))));
    lit = lamps(p, vec2(26.0, 18.0), px, 0.16) + lamps(p + 900.0, vec2(140.0, 110.0), px, 0.05) * 0.8;
    // Great dark bands, as if somebody had started painting it and been called away.
    base *= 1.0 - 0.3 * smoothstep(0.55, 0.7, mh(vec2(floor(p.x / 5200.0), floor(p.y / 1240.0)))); base *= 1.0 - 0.45 * exp(-pow((abs(vM.y) - ${TRENCH.toFixed(1)}) / 260.0, 2.0));
  } else if (vK < 1.5) {
    vec3 q = vM - uAxis * dot(vM, uAxis); float r = length(q), a = atan(q.x, dot(q, vec3(0.0, uAxis.z, -uAxis.y)));
    p = vec2(a * max(floor(r / 520.0) * 520.0 + 260.0, 260.0), r);
    plates(p, 520.0, px, 1.0, tone, line); plates(p, 130.0, px, 0.7, tone, line); plates(p, 32.0, px, 0.5, tone, line); base *= 0.82;
    float rib = abs(fract(a / 6.28318 * ${NODES}.0) - 0.5), k = uCharge * uCharge;
    float run = smoothstep(0.035, 0.0, rib - 0.004) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(r * 0.004 + uTime * 9.0), 3.0));
    gE += uGlow * (run * k * 5.0 + k * 1.6 * exp(-r / 900.0) + k * 0.22);
    lit = lamps(p, vec2(30.0, 22.0), px, 0.07);
  } else {
    // Boxes, and the walls and floor of the trench: whichever way the face looks, up is up.
    p = vL.xy; plates(p, 96.0, px, 0.7, tone, line); plates(p, 24.0, px, 0.7, tone, line); base *= 0.62 + 0.36 * vT;
    lit = lamps(p, vec2(9.0, 7.0), px, 0.34) * step(0.5, vL.z) * (vK > 2.5 ? 1.6 : 1.0);
  }
  diffuseColor.rgb = base * (1.0 + 0.5 * tone) * (1.0 - 0.6 * line); gR = clamp(0.56 + 0.25 * tone + 0.2 * line, 0.3, 0.95);
  vec3 warm = mix(vec3(1.0, 0.78, 0.48), vec3(0.75, 0.88, 1.0), step(0.8, mh(floor(p / 400.0))));
  gE += mix(warm, vec3(1.0, 0.16, 0.08), uAlarm * 0.8) * lit * (1.7 + uAlarm * sin(uTime * 5.0));
}`;

/** The shell: the ball, the dish, its lip, and the trench round the middle. Kinds as in the skin: 0 ball, 1 dish, 3 trench. */
function shell(): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], K: number[] = [], L: number[] = [], I: number[] = [];
  const put = (p: THREE.Vector3, n: THREE.Vector3, k: number, l: readonly [number, number, number] = [0, 0, 0]) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); K.push(k); L.push(...l); return P.length / 3 - 1; };
  const grid = (nu: number, nv: number, at: (u: number, v: number) => number, flip = false) => {
    const ids: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) ids.push(at(i / nu, j / nv));
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = ids[j * w + i]!, b = ids[j * w + i + 1]!, c = ids[(j + 1) * w + i]!, d = ids[(j + 1) * w + i + 1]!; if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
  };
  const on = (u: number, s: number) => V(Math.sin(u * TAU), 0, Math.cos(u * TAU)).multiplyScalar(s);
  for (const up of [1, -1]) grid(256, 96, (u, v) => {
    const la = Math.asin(TRENCH / MOON) + v * (Math.PI / 2 - Math.asin(TRENCH / MOON)), n = on(u, Math.cos(la)).setY(Math.sin(la) * up);
    return put(n.clone().multiplyScalar(MOON), n, 0);
  }, up > 0);
  // The trench: two walls and a floor.
  const edge = Math.sqrt(MOON ** 2 - TRENCH ** 2), low = edge - FLOOR, round = MOON * TAU;
  for (const up of [1, -1]) grid(256, 1, (u, v) => put(on(u, edge - v * FLOOR).setY(TRENCH * up), V(0, -up, 0), 3, [u * round, v * FLOOR, 1]), up < 0);
  grid(256, 1, (u, v) => put(on(u, low).setY((v - 0.5) * 2 * TRENCH), on(u, 1), 3, [u * round, (v - 0.5) * 2 * TRENCH, 0]), true);
  // The dish.
  grid(128, 40, (u, v) => {
    const r = v * RIM * 1.012, a = u * TAU, out = V().addScaledVector(SIDE, Math.sin(a)).addScaledVector(RISE, Math.cos(a)), h = LIP - DEEP * (1 - (r / RIM) ** 2);
    return put(out.clone().multiplyScalar(r).addScaledVector(AXIS, h), AXIS.clone().addScaledVector(out, (-2 * DEEP * r) / RIM ** 2).normalize(), 1);
  }, true);
  // Its lip.
  grid(128, 10, (u, v) => {
    const a = u * TAU, b = v * TAU, out = V().addScaledVector(SIDE, Math.sin(a)).addScaledVector(RISE, Math.cos(a)), n = out.clone().multiplyScalar(Math.cos(b)).addScaledVector(AXIS, Math.sin(b));
    return put(out.multiplyScalar(RIM).addScaledVector(AXIS, LIP).addScaledVector(n, 150), n, 3, [a * RIM, b * 150, 0]);
  }, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 3));
  g.setIndex(I);
  return g;
}

/** What stands about on it: blocks on the skin, thickest round the foot of the tower, along the trench and round the dish. */
function blocks(): { m: THREE.Matrix4; tone: number }[] {
  const rng = new Rng(0xd5), out: { m: THREE.Matrix4; tone: number }[] = [], q = new THREE.Quaternion(), turn = new THREE.Quaternion(), UP = V(0, 1, 0), c = Math.cos(WIDE + 0.03);
  const stand = (d: THREE.Vector3, w: number, h: number, l: number, spin = rng.pick([0, 1, 2]) * Math.PI / 4) => {
    d.normalize();
    if (d.dot(AXIS) > c || Math.abs(d.y) * MOON < TRENCH + 30) return;
    q.setFromUnitVectors(UP, d).multiply(turn.setFromAxisAngle(UP, spin));
    out.push({ m: new THREE.Matrix4().compose(d.clone().multiplyScalar(MOON + h * 0.42), q, V(w, h, l)), tone: rng.next() });
  };
  for (let i = 0; i < 2500; i++) {
    // Low close to the tower, and nothing at all in front of the hangar.
    const r = 420 + 5200 * rng.next() ** 1.4, a = rng.range(0, TAU), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(x) < 360 && z < 1000 && z > -4200) continue;
    if (Math.abs(x) < 420 && Math.abs(z) < 1050) continue;
    const h = rng.range(8, 42) * (rng.chance(0.06) ? 3 : 1) * smoothstep(300, 1800, r + 200);
    stand(V(x, Math.sqrt(MOON ** 2 - r * r), z), rng.range(30, 150), Math.max(h, 9), rng.range(30, 150));
  }
  for (let i = 0; i < 1500; i++) { const u = rng.next() * TAU, s = rng.chance(0.5) ? 1 : -1, off = TRENCH + 60 + 500 * rng.next() ** 2; stand(V(Math.sin(u) * MOON, s * off, Math.cos(u) * MOON), rng.range(40, 190), rng.range(20, 90), rng.range(40, 120), 0); }
  for (let i = 0; i < 700; i++) { const a = rng.next() * TAU, w = WIDE + 0.035 + 0.06 * rng.next() ** 2; stand(AXIS.clone().multiplyScalar(Math.cos(w)).addScaledVector(SIDE, Math.sin(a) * Math.sin(w)).addScaledVector(RISE, Math.cos(a) * Math.sin(w)), rng.range(60, 220), rng.range(30, 130), rng.range(60, 220)); }
  for (let i = 0; i < 2600; i++) { const y = rng.range(-1, 1), a = rng.next() * TAU, r = Math.sqrt(1 - y * y), big = rng.chance(0.3); if (y > 0.86) continue; stand(V(Math.sin(a) * r, y, Math.cos(a) * r), rng.range(70, big ? 520 : 170), rng.range(10, big ? 30 : 60), rng.range(70, big ? 520 : 170)); }
  return out;
}

/** A battle station the size of a small moon, bolted to the bottom of a command ship. */
export class BattleMoon {
  /** Middle of the ball, system space. */
  readonly centre = V();
  readonly quat = new THREE.Quaternion();
  /** How full the dish is, 0 to 1. */
  charge = 0;
  /** The shot: where it lands in system space, how much of it there is, and how far along the way it has got, 0 to 1. */
  shot: { to: THREE.Vector3; power: number; reach: number; /** It leaves for somewhere else at the end of that. */ away?: boolean } | null = null;
  alarm = 0;
  private group: Floating;
  private fx: Floating;
  private time = { value: 0 };
  private u = { uCharge: { value: 0 }, uTime: this.time, uAlarm: { value: 0 }, uGlow: { value: new THREE.Color(0.25, 1, 0.42) }, uAxis: { value: AXIS } };
  private heat = { value: 1 };
  private beams: Beams; private lights: Glints; private ember: ReturnType<typeof emberMesh>;
  private fine: THREE.InstancedMesh;
  private trash: { dispose(): void }[] = [];
  private nodes: THREE.Vector3[] = [];

  constructor(private world: World, private ship: { pos: THREE.Vector3; quat: THREE.Quaternion; /** The camera is somewhere under the skin. */ deep?: boolean }) {
    const lit = world.lit, mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.32 }), lit, {
      key: 'battlemoon', uniforms: this.u,
      vertPars: `attribute float aK; attribute vec3 aL;\n#ifdef USE_INSTANCING\nattribute float aT;\n#endif\n${PARS}`,
      vertBegin: /* glsl */ `
        vK = aK; vL = aL; vT = 0.5;
        #ifdef USE_INSTANCING
          vM = (instanceMatrix * vec4(position, 1.0)).xyz; vT = aT; vec3 sz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), an = abs(normal);
          vL = an.y > 0.5 ? vec3(position.xz * sz.xz, 0.0) : an.x > 0.5 ? vec3(position.zy * sz.zy, 1.0) : vec3(position.xy * sz.xy, 1.0); vL.xy += aT * 900.0;
        #else
          vM = position;
        #endif`,
      fragPars: PARS + FRAG, color: COLOR, rough: 'roughnessFactor = gR;', emissive: 'totalEmissiveRadiance += gE;',
    });
    const g = shell(), ball = new THREE.Mesh(g, mat);
    ball.frustumCulled = false;
    const list = blocks(), box = new THREE.BoxGeometry(1, 1, 1), n = box.getAttribute('position').count;
    box.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(n).fill(2), 1)); box.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    box.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(list.map((b) => b.tone)), 1));
    this.fine = new THREE.InstancedMesh(box, mat, list.length);
    list.forEach((b, i) => this.fine.setMatrixAt(i, b.m));
    this.fine.frustumCulled = false;
    this.group = new Floating(world, this.centre); this.fx = new Floating(world, this.centre);
    this.group.add(ball, this.fine);
    for (let i = 0; i < NODES; i++) { const a = ((i + 0.5) / NODES) * TAU; this.nodes.push(V().addScaledVector(SIDE, Math.sin(a) * RIM).addScaledVector(RISE, Math.cos(a) * RIM).addScaledVector(AXIS, LIP + 170)); }
    const deep = world.pipe.depthUniforms, em = { value: this.u.uGlow.value };
    this.beams = new Beams(NODES + 2, deep, this.time, em);
    this.lights = new Glints(NODES * 2 + 24, deep, this.time);
    this.ember = emberMesh(420, { uTime: this.time, uEmber: em, uHeat: this.heat });
    this.ember.position.copy(AXIS).multiplyScalar(GATHER);
    this.group.add(this.ember);
    this.beams.mesh.renderOrder = 3;
    this.fx.add(this.beams.mesh, this.lights.mesh);
    this.trash.push(mat, g, box, this.fine, this.beams.mesh.geometry, this.beams.mesh.material, this.lights, this.ember.geometry, this.ember.material as THREE.Material);
    world.scene.add(this.group);
    world.fx.add(this.fx);
    this.follow();
  }
  /** Where the ship is, the moon is. */
  follow() {
    this.quat.copy(this.ship.quat);
    this.centre.set(0, -MOON - SEAT, 0).applyQuaternion(this.quat).add(this.ship.pos);
  }
  /** Metres from a point to the skin; less than nothing inside. */
  gap(p: THREE.Vector3) { return p.distanceTo(this.centre) - MOON; }
  /** The way the dish looks, system space. */
  aim(out = V()) { return out.copy(AXIS).applyQuaternion(this.quat); }
  /** Where the shot gathers. */
  muzzle(out = V()) { return out.copy(AXIS).multiplyScalar(GATHER).applyQuaternion(this.quat).add(this.centre); }
  /** How the ship has to lie for the dish to face along `d`: the shortest way there from how she lies now, so that it never hunts. */
  static heading(d: THREE.Vector3, now: THREE.Quaternion, out: THREE.Quaternion) {
    return out.setFromUnitVectors(t0.copy(AXIS).applyQuaternion(now).normalize(), t1.copy(d).normalize()).multiply(now).normalize();
  }

  update(dt: number, time: number, cam: THREE.Vector3) {
    this.time.value = time % 3600;
    this.follow();
    this.group.quaternion.copy(this.quat); this.fx.quaternion.copy(this.quat);
    const d = cam.distanceTo(this.centre), c = this.charge, s = this.shot, T = this.time.value, G = this.u.uGlow.value;
    this.fine.visible = d < 90e3; this.group.visible = this.fx.visible = !this.ship.deep;
    this.u.uCharge.value += (Math.max(c, s ? s.power : 0) - this.u.uCharge.value) * (dt ? 1 - Math.exp(-dt * 5) : 1);
    this.u.uAlarm.value += (this.alarm - this.u.uAlarm.value) * (1 - Math.exp(-dt * 2));
    this.beams.reset(); this.lights.reset();
    const F = V().copy(AXIS).multiplyScalar(GATHER), gather = smoothstep(0.45, 1, c), power = s?.power ?? 0, beat = 1 + 0.08 * Math.sin(T * 9) * Math.sin(T * 23);
    this.nodes.forEach((p, i) => {
      const k = smoothstep((i / NODES) * 0.4, (i / NODES) * 0.4 + 0.12, c);
      if (k > 0) this.beams.add(p, F, 26 + 60 * power, (0.25 + 0.55 * gather) * k * beat + power * 0.9, k, i + 0.3);
      const g = 0.4 + 16 * k * (0.3 + 0.7 * gather) + 14 * power;
      this.lights.add(p.x, p.y, p.z, 520 + 900 * k, G.r * g, G.g * g, G.b * g, c + power > 0.01 ? 0 : 1.1 + i / 9);
    });
    this.ember.visible = gather + power > 0.02;
    this.ember.scale.setScalar(Math.max(0.05, gather * (0.8 + 0.25 * Math.sin(T * 31)) + power * 0.9)); this.heat.value = 1 + power;
    if (gather + power > 0.02) { const g = 14 * gather * gather + 34 * power; this.lights.add(F.x, F.y, F.z, 4200 + 5200 * power, G.r * g + power * 6, G.g * g + power * 6, G.b * g + power * 6); }
    if (s && s.power > 0) {
      const to = V().copy(s.to).sub(this.centre).applyQuaternion(qi.copy(this.quat).invert());
      this.beams.add(F, to, 250 * (0.4 + 0.6 * s.power) * clamp(1 + to.length() / 3e6, 1, 1.6), s.power * beat, s.reach, 9.1);
      if (s.away && s.reach >= 1) { const g = 30 * s.power; this.lights.add(to.x, to.y, to.z, 16e3, G.r * g + g * 0.3, G.g * g + g * 0.3, G.b * g + g * 0.3); }
    }
    // Riding lights round the waist and one on each pole, for anybody who has not noticed.
    if (d < 1.2e6) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = MOON + 120; this.lights.add(Math.sin(a) * r, 0, Math.cos(a) * r, 260, 5, i % 2 ? 0.7 : 5, i % 2 ? 0.4 : 5.4, 1.05 + i * 0.07); }
    this.lights.flush(); this.beams.flush();
  }
  dispose() {
    this.world.scene.remove(this.group); this.world.fx.remove(this.fx);
    for (const t of this.trash) t.dispose();
  }
}
