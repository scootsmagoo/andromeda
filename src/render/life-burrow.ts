import * as THREE from 'three';
import { TAU, damp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import type { Life } from './life';
import { Species, awake, vp, vq, vx, vy, vz, type BodyCall, type Coat, type Swarm } from './life-core';
import { bone, egg, smin, tangents, type Cell, type P3, type SdfJob } from './life-mesh';
import { SKIN_BEGIN, rot2 } from './life-skin';

interface PeeperShape { eyes: number; stalk: number; belly: number }
function peeperJob(s: PeeperShape, cell: number): SdfJob {
  const top = 0.72;
  const eyes: P3[] = s.eyes === 1 ? [[0, top + s.stalk, 0.09]] : [[-0.13, top + s.stalk, 0.08], [0.13, top + s.stalk * 0.9, 0.08]];
  const er = s.eyes === 1 ? 0.125 : 0.088;
  const eye = (x: number, y: number, z: number) => Math.min(...eyes.map((e) => Math.hypot(x - e[0], y - e[1], z - e[2]) - er));
  return {
    sdf: (x, y, z) => {
      const ax = Math.abs(x);
      let d = egg(x, y - 0.34, z, 0.25 * s.belly, 0.27, 0.235 * s.belly);
      d = smin(d, egg(x, y - 0.58, z - 0.015, 0.155, 0.22, 0.15), 0.14);
      for (const e of eyes) {
        d = smin(d, bone(x, y, z, [e[0] * 0.6, 0.66, 0], [e[0], e[1] - 0.02, e[2] - 0.05], 0.06, 0.05), 0.07);
        // Lids cup the eye from behind and above.
        d = smin(d, Math.max(Math.hypot(x - e[0], y - e[1], z - e[2]) - er * 1.16, z - e[2] - er * 0.32 + (y - e[1]) * -0.75), 0.02);
      }
      d = smin(d, egg(ax - 0.12, y - 0.035, z - 0.09, 0.075, 0.045, 0.13), 0.06);
      // Folded forelimbs, held as if waiting for a bus that is not coming.
      d = smin(d, bone(ax, y, z, [0.17, 0.52, 0.04], [0.175, 0.37, 0.16], 0.036, 0.027), 0.04);
      d = smin(d, bone(ax, y, z, [0.175, 0.37, 0.16], [0.06, 0.4, 0.25], 0.027, 0.024), 0.02);
      return Math.min(d, eye(x, y, z));
    },
    min: [-0.36, -0.03, -0.34], max: [0.36, top + s.stalk + er * 1.4, 0.36], cell: [cell, cell, cell],
    attrs: {
      // Direction across the eyeball, and how much this vertex is eye.
      aEye: {
        size: 3, at(x, y, z, out) {
          let best = eyes[0]!;
          for (const e of eyes) if (Math.hypot(x - e[0], y - e[1]) < Math.hypot(x - best[0], y - best[1])) best = e;
          out[0] = (x - best[0]) / er;
          out[1] = (y - best[1]) / er;
          out[2] = eye(x, y, z) < 0.004 ? 1 : 0;
        },
      },
    },
  };
}

const PEEPER_VERT = /* glsl */ `
  attribute vec3 aEye; attribute vec4 aPose; uniform float uTime;
  varying vec3 vOP; varying vec3 vON; varying vec4 vX;
  ${rot2}
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n;
    float t = uTime + aPose.x * 37.0;
    vX = vec4(aEye, smoothstep(0.965, 0.985, sin(t * 0.77) * 0.5 + 0.5 + 0.02 * sin(t * 5.1)));
    float br = sin(t * 1.9) * 0.018; float b = smoothstep(0.75, 0.2, p.y);
    p.xz *= 1.0 + br * b + aPose.y * 0.22 * b; p.y *= 1.0 - aPose.y * 0.2;
    // Head tilt: curiosity, or the look of it.
    float k = smoothstep(0.35, 0.95, p.y);
    float a = aPose.z * k; p.xy = rt(p.xy - vec2(0.0, 0.45), a) + vec2(0.0, 0.45); n.xy = rt(n.xy, a);
    p.x += sin(t * 0.9 + p.y * 2.0) * 0.012 * k;
  }`;
const PEEPER_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float spots = smoothstep(0.54, 0.62, sk3.r + (sk1.r - 0.5) * 0.25);
    vec3 c = mix(uCA, uCB, spots * smoothstep(-0.6, 0.4, -vOP.z * 2.0 + sN.y * 0.5));
    c = mix(c, uCC, smoothstep(0.35, 0.85, sN.z) * smoothstep(0.7, 0.4, vOP.y + (sk3.r - 0.5) * 0.3) * 0.65);
    c = mix(c, uCB * 0.5, smoothstep(0.1, 0.0, vOP.y) * 0.6);
    c *= 0.4 + 0.6 * sk1.r + 0.65 * sk2.r;
    skEye = step(0.5, vX.z) * (1.0 - vX.w);
    vec2 q = vX.xy; float r = length(q);
    float ang = atan(q.y, q.x);
    vec3 iris = mix(uGlowC, uGlowC * uGlowC * 0.4, smoothstep(0.25, 0.62, r)) * (0.55 + 0.45 * sin(ang * 41.0 + sk1.r * 6.0)) * 0.7;
    float slot = max(abs(q.x) / 0.36, abs(q.y) / 0.13); slot = smoothstep(1.05, 0.9, pow(pow(abs(q.x) / 0.36, 3.0) + pow(abs(q.y) / 0.14, 3.0), 0.333));
    vec3 ey = mix(iris, vec3(0.02, 0.014, 0.01), smoothstep(0.56, 0.66, r));
    ey = mix(ey, vec3(0.003), slot);
    diffuseColor.rgb = mix(c, ey, skEye);
  }`;

export class Peepers extends Species {
  readonly size = 400;
  readonly range = 520;
  private list: { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; h: number; s: number; ph: number; head: number; hide: number; calm: number; hop: number; p: THREE.Vector3; /** Knocked out of its hole: which way, how it turns, and for how long. */ fly?: { v: THREE.Vector3; roll: number; t: number } }[] = [];
  private swarm: Swarm | null = null;
  /** How far down is out of sight, all but the top of an eye. */
  private sink: number;
  constructor(life: Life, rng: Rng, coat: Coat, salt: number) {
    super(life, 'burrower', rng.pick(['Has never seen anything like you. Is taking notes.', 'Believes that if it cannot see you, that was the plan.', 'Stares. This is the whole behaviour.', 'Colonial. Holds grudges in rotation.']), 'day', salt);
    this.voice = 0.45;
    const s: PeeperShape = { eyes: rng.chance(0.35) ? 1 : 2, stalk: rng.range(0.12, 0.34), belly: rng.range(0.85, 1.15) };
    this.sink = 0.73 + s.stalk;
    const mat = life.skin('peeper', PEEPER_VERT, PEEPER_COLOR, coat, 1.9, new THREE.Vector4(), {});
    life.grow(peeperJob(s, 0.03), (g) => (this.swarm = life.swarm(g, mat, 70, life.depthMat('peeper', PEEPER_VERT, {}), false)), () => this.within(this.range * 1.1, this.closest / this.range + 0.05));
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.6)) return;
    const mid = this.life.site(c.dir);
    if (mid.slope > 0.4 || mid.urban > 0.05 || (this.life.lush && mid.green < 0.15)) return;
    const [e, n] = tangents(c.dir), R = this.life.R;
    const cx = rng.range(-120, 120), cz = rng.range(-120, 120);
    const count = rng.int(6, 13);
    for (let i = 0; i < count; i++) {
      const o = c.dir.clone().multiplyScalar(R).addScaledVector(e, cx + rng.gauss() * 4).addScaledVector(n, cz + rng.gauss() * 4).normalize();
      const h = this.life.height(o);
      if (this.life.body.def.ocean && h < 2) return;
      this.list.push({ key: c.key, o, e, n, h, s: rng.range(0.75, 1.2) * (rng.chance(0.2) ? 0.6 : 1), ph: rng.next(), head: rng.range(0, TAU), hide: 0, calm: 0, hop: 0, p: o.clone().multiplyScalar(R + h) });
    }
  }
  protected drop(key: string) {
    this.list = this.list.filter((p) => p.key !== key);
  }
  update(dt: number, time: number, f: THREE.Vector3) {
    const asleep = awake('day', this.life.mu) < 0.4;
    let i = 0;
    this.closest = 1e9;
    if (this.list.some((c) => c.fly && c.fly.t > 40)) this.list = this.list.filter((c) => !(c.fly && c.fly.t > 40));
    for (const c of this.list) {
      const d = c.p.distanceTo(f);
      this.closest = Math.min(this.closest, d);
      if (!this.swarm || (asleep && c.hide > 0.99)) continue;
      const k = smoothstep(this.range, this.range * 0.75, d);
      if (k <= 0 || i >= 70) continue;
      // Everyone turns to look. Get close and they are suddenly not here.
      if (c.fly) {
        const q = c.fly, g = Math.max(2, this.life.body.def.gravity); q.t += dt; vy.copy(c.p).normalize();
        if (q.v.lengthSq() > 0.01) {
          q.v.addScaledVector(vy, -g * dt); c.p.addScaledVector(q.v, dt); q.roll += q.v.length() * dt * 1.6;
          const gone = c.p.length() - this.life.R - this.life.height(vq.copy(c.p).normalize());
          if (gone < 0.12) { c.p.addScaledVector(vy, 0.12 - gone); const down = q.v.dot(vy); q.v.addScaledVector(vy, -down * 1.3).multiplyScalar(down < -1 ? 0.6 : 1 - damp(5, dt)); if (q.v.length() < 0.6) { q.v.set(0, 0, 0); q.roll = (Math.floor(q.roll / Math.PI) + 0.5) * Math.PI; } }
        }
        vz.copy(c.e).multiplyScalar(Math.sin(c.head)).addScaledVector(c.n, Math.cos(c.head)); vx.copy(vy).cross(vz).normalize(); vz.copy(vx).cross(vy);
        vy.applyAxisAngle(vx, q.roll); vz.applyAxisAngle(vx, q.roll);
        vp.copy(c.p).addScaledVector(vy, -0.45 * c.s).addScaledVector(vq.copy(c.p).normalize(), 0.2 - Math.max(0, q.t - 34) * 0.12);
        this.life.put(this.swarm, i++, c.s * k, c.ph, 0.2, 0, 0); continue;
      }
      vq.copy(f).sub(c.p);
      const th = Math.atan2(vq.dot(c.e), vq.dot(c.n)) + (d > 45 ? Math.sin(time * 0.13 + c.ph * 50) * 1.8 : 0);
      const da = (((th - c.head + Math.PI) % TAU) + TAU) % TAU - Math.PI;
      c.head += da * damp(1.2 + c.ph * 2.5, dt);
      if (d < 4.2 + c.ph * 2.2) c.calm = 2.5 + c.ph * 5;
      else c.calm -= dt;
      c.hide += ((c.calm > 0 || asleep ? 1 : 0) - c.hide) * damp(c.calm > 0 ? 11 : 1.6, dt);
      const hop = d < 60 && c.hide < 0.05 ? Math.max(0, Math.sin(time * 5.5 + c.ph * 9)) * smoothstep(0.93, 1, Math.sin(time * 0.37 + c.ph * 71)) * 0.22 : 0;
      vy.copy(c.o);
      vp.copy(c.p).addScaledVector(vy, (hop - c.hide * this.sink) * c.s);
      vz.copy(c.e).multiplyScalar(Math.sin(c.head)).addScaledVector(c.n, Math.cos(c.head));
      vx.copy(vy).cross(vz).normalize();
      vz.copy(vx).cross(vy);
      this.life.put(this.swarm, i++, c.s * k, c.ph, c.hide, Math.sin(time * 0.21 + c.ph * 33) * 0.3 * (d < 30 ? 1 : 0.4), 0);
    }
    if (this.swarm) this.life.flush(this.swarm, i);
  }
  bodies(cb: BodyCall) {
    for (const c of this.list) if (c.hide < 0.4 && c.p.distanceTo(this.life.player.p) < 120) cb(vq.copy(c.p).addScaledVector(c.o, 0.4 * c.s), null, 0, 0.27 * c.s, (damage, dir) => {
      const down = damage > 5; c.calm = 6;
      for (const q of this.list) if (q !== c && q.p.distanceTo(c.p) < 25) q.calm = 4 + q.ph * 6;
      if (down) { const v = dir.clone().multiplyScalar(Math.min(14, 2 + damage * 0.16)).addScaledVector(c.o, 2 + Math.min(5, damage * 0.06)); if (c.fly) { c.fly.v.add(v); c.fly.t = Math.min(c.fly.t, 5); } else { c.p.addScaledVector(c.o, 0.4 * c.s); c.fly = { v, roll: 0, t: 0 }; } }
      return { name: this.name, size: 0.4 * c.s, down };
    }, c);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const c of this.list) if (!c.fly) cb(c.p);
  }
}

