import * as THREE from 'three';
import { smoothstep } from '../core/math';
import type { Hull } from './hulls';
import type { Ordnance } from './ordnance';
import { hullMaterial, type HullUniforms } from './stationkit';
import type { Ship } from './traffic';
import type { World } from './world';

/**
 * The end of anything bigger than a fighter. The real hull, cut across, drifts apart in pieces with the
 * cuts still burning. Big ones take a few seconds to go, with fires walking the length of them first.
 */

const PIECES = 24;
interface Yarn { mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; cut: THREE.InstancedBufferAttribute; n: number; shared: string[] }
interface Piece { z0: number; z1: number; mid: THREE.Vector3; pos: THREE.Vector3; vel: THREE.Vector3; at: THREE.Quaternion; axis: THREE.Vector3; w: number }
interface Wreck { yarn: Yarn; pieces: Piece[]; pos: THREE.Vector3; vel: THREE.Vector3; at: THREE.Quaternion; body: { pos: THREE.Vector3; quat: THREE.Quaternion } | null; q0: THREE.Quaternion; t: number; /** When it parts, and when it is gone. */ snap: number; end: number; parted: boolean; radius: number; seed: number; fire: number; /** Going round before it goes up: seconds of it, and about what. */ spin: number; axis: THREE.Vector3; trail: number }
interface Source { key: string; mesh: THREE.InstancedMesh; low: THREE.InstancedMesh; hull: Hull }

const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
const rnd = (x: number, y: number) => x + (y - x) * Math.random();

export class Wrecks {
  private yarns = new Map<string, Yarn>();
  private list: Wreck[] = [];
  constructor(private world: World, private group: THREE.Object3D) {}

  /** Makes the material and shader for one kind of ship ahead of time. */
  ready(f: Source, u: HullUniforms): Yarn {
    let y = this.yarns.get(f.key);
    if (y) return y;
    const src = f.mesh.geometry, g = new THREE.BufferGeometry(), shared: string[] = [];
    for (const [k, v] of Object.entries(src.attributes)) if (k !== 'aInst') { g.setAttribute(k, v); shared.push(k); }
    g.setIndex(src.index);
    const at = () => new THREE.InstancedBufferAttribute(new Float32Array(PIECES * 4), 4).setUsage(THREE.DynamicDrawUsage), inst = at(), cut = at();
    g.setAttribute('aInst', inst);
    g.setAttribute('aCut', cut);
    const mat = hullMaterial(this.world.lit, u, 'ship'), base = mat.onBeforeCompile.bind(mat);
    mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (s, r) => {
      base(s, r);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCut; varying vec4 vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', /* glsl */ `varying vec4 vCut;
        void main() {
          // Torn along the plating, then eaten away. vCut: from, to, heat, how far gone.
          float cs = ${(f.hull.radius * 0.2).toFixed(2)}, tear = (texture2D(uDetail, vLP.xy / (cs * 6.0)).r - 0.5) * cs * 2.2 + (texture2D(uDetail, vLP.xy / cs).g - 0.5) * cs * 0.5, cz = vLP.z + tear;
          if (cz < vCut.x || cz > vCut.y) discard;
          float rot = texture2D(uDetail, vLP.zy / (cs * 7.0) + 0.3).r * 0.65 + texture2D(uDetail, vLP.xz / (cs * 1.7)).r * 0.35, left = rot - 0.22 - vCut.w * 0.62;
          if (left < 0.0) discard;
          float rim = min(min(cz - vCut.x, vCut.y - cz) / cs, vCut.w > 0.0 ? left * 7.0 : 9.0);`)
        .replace('#include <lights_physical_fragment>', /* glsl */ `
          float ember = (exp(-rim * 9.0) * 2.2 + exp(-rim * 2.0) * 0.35) * vCut.z, soot = smoothstep(0.0, 1.0, rim);
          diffuseColor.rgb *= 0.35 + 0.5 * soot;
          if (!gl_FrontFacing) { diffuseColor.rgb = vec3(0.03); totalEmissiveRadiance = vec3(0.0); ember = ember * 1.2 + vCut.z * 0.5 * smoothstep(0.45, 0.7, texture2D(uDetail, vLP.yz / cs).r) * exp(-rim * 0.7); }
          totalEmissiveRadiance += vec3(1.0, 0.2, 0.03) * ember * 4.0 + vec3(1.0, 0.6, 0.25) * ember * ember * 2.2;
          #include <lights_physical_fragment>`);
    };
    mat.customProgramCacheKey = () => `wreck-${f.key}`;
    const mesh = new THREE.InstancedMesh(g, mat, PIECES);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.onBeforeRender = f.mesh.onBeforeRender;
    this.group.add(mesh);
    y = { mesh, inst, cut, n: 0, shared };
    this.yarns.set(f.key, y);
    return y;
  }

  /** `spin`: seconds a small ship tumbles, trailing fire, before it comes apart. */
  add(s: Ship, f: Source, u: HullUniforms, ord: Ordnance | null, spin = 0) {
    if (this.list.length >= 12) this.list.shift();
    const yarn = this.ready(f, u), L = s.half.z, large = s.radius > 200, cuts = large ? [-L * rnd(0.18, 0.4), L * rnd(0.12, 0.34)] : [L * rnd(-0.2, 0.2)], ends = [-1e5, ...cuts, 1e5];
    const pieces = ends.slice(1).map((z1, i): Piece => {
      const z0 = ends[i]!, mid = new THREE.Vector3(0, 0, (Math.max(z0, -L) + Math.min(z1, L)) / 2);
      return { z0, z1, mid, pos: new THREE.Vector3(), vel: new THREE.Vector3(), at: new THREE.Quaternion(), axis: new THREE.Vector3().randomDirection().setZ(0).normalize(), w: rnd(0.5, 1) * (large ? 0.05 : 0.5) };
    });
    const w: Wreck = { yarn, pieces, pos: s.pos.clone(), vel: s.vel.clone(), at: s.at.clone(), body: s.body, q0: new THREE.Quaternion().copy(s.body?.quat ?? s.at), t: 0, snap: large ? 3.6 : spin || 0.05, end: large ? 26 : 9 + spin, parted: false, radius: s.radius, seed: (s.seed % 997) / 997, fire: 0, spin, trail: 0,
      // Mostly a roll, with enough of everything else in it to be frightening.
      axis: new THREE.Vector3(rnd(-0.5, 0.5), rnd(-0.5, 0.5), Math.random() < 0.5 ? 1 : -1).normalize() };
    this.list.push(w);
    if (!ord) return;
    if (spin) { ord.blast(this.on(w, L, 0.6, a).clone(), w.vel, s.radius * 0.35, 0.6); w.vel.multiplyScalar(0.9).addScaledVector(b.randomDirection(), 22); return; }
    ord.blast(w.pos, w.vel, s.radius * (large ? 0.1 : 0.5), 0.8);
    if (!large) return;
    // Fires walk the length of it, faster and faster.
    for (let i = 0; i < 17; i++) {
      const wait = 3.5 * Math.pow((i + 0.5) / 17, 0.62), at = this.on(w, L, rnd(-0.85, 0.85), a);
      ord.later(wait, at, w.vel, (p, v) => ord.blast(p, v, s.radius * rnd(0.05, 0.12), 0.65));
    }
  }
  /** A place on the skin, more or less: `k` along the keel from -1 to 1. */
  private on(w: Wreck, L: number, k: number, out: THREE.Vector3) {
    const h = Math.random() * 6.2832, r = w.radius * 0.11 * (1 - 0.5 * k * k);
    return out.set(Math.cos(h) * r * 1.4, Math.sin(h) * r, k * L).applyQuaternion(w.at).add(w.pos);
  }

  update(dt: number, ord: Ordnance | null) {
    if (dt <= 0) return;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i]!, large = w.radius > 200;
      w.t += dt;
      if (w.t > w.end) { this.list.splice(i, 1); continue; }
      // Low over a world it goes round with it.
      if (w.body) {
        q.copy(w.body.quat).multiply(w.q0.invert());
        w.q0.copy(w.body.quat);
        const C = w.body.pos, all = [w, ...(w.parted ? w.pieces : [])];
        for (const o of all) { o.pos.sub(C).applyQuaternion(q).add(C); o.vel.applyQuaternion(q); o.at.premultiply(q); }
      }
      w.pos.addScaledVector(w.vel, dt);
      if (!w.parted && w.spin) {
        const u = w.t / w.spin;
        w.at.multiply(q.setFromAxisAngle(w.axis, dt * (3 + 7 * u))).normalize();
        w.trail += dt;
        if (ord && w.trail > 0.028) {
          w.trail = 0;
          for (const k of [0.75, -0.2]) { b.set(0, w.radius * 0.16, w.radius * 0.7 * k).applyQuaternion(w.at).add(w.pos); ord.puff(b, w.vel, a.randomDirection().multiplyScalar(7), k > 0 ? 1.25 : 0.8, w.radius * 0.1, w.radius * (0.3 + 0.3 * u), 1.1, 0.85); }
          if (Math.random() < 0.16) ord.hullHit(b, w.vel, 1.3);
        }
      }
      if (!w.parted && w.t > w.snap) {
        w.parted = true;
        for (const p of w.pieces) {
          p.at.copy(w.at);
          p.pos.copy(p.mid).applyQuaternion(w.at);
          p.vel.copy(p.pos).multiplyScalar(large ? 0.085 : 0.55).add(a.randomDirection().multiplyScalar(large ? 7 : 6)).add(w.vel);
          p.pos.add(w.pos);
          p.axis.applyQuaternion(w.at);
        }
        if (large) ord?.reactor(w.pos, w.vel, w.radius * 0.62); else ord?.explode(w.pos, w.vel, w.radius * 0.7);
      }
      if (!w.parted) continue;
      w.fire -= dt;
      const lick = w.fire < 0 && w.t < w.end * 0.6;
      if (lick) w.fire = large ? 0.05 : 0.07;
      w.pieces.forEach((p, k) => {
        p.pos.addScaledVector(p.vel, dt);
        p.at.premultiply(q.setFromAxisAngle(p.axis, p.w * dt));
        if (!lick || !ord || Math.random() < 0.4) return;
        // Flames at the torn ends.
        const z = k === 0 ? p.z1 : k === w.pieces.length - 1 ? p.z0 : Math.random() < 0.5 ? p.z0 : p.z1, r = w.radius * (large ? 0.09 : 0.16);
        b.set(rnd(-r, r), rnd(-r, r) * 0.7, z).sub(p.mid).applyQuaternion(p.at).add(p.pos);
        ord.puff(b, p.vel, a.randomDirection().multiplyScalar(r * 0.3), 1.15 * (1 - w.t / w.end), r * 0.25, r * 0.95, large ? 2.2 : 0.9, 0.8);
        if (large && Math.random() < 0.035) ord.blast(b, p.vel, w.radius * rnd(0.03, 0.08), 0.5);
      });
    }
  }

  /** Lines the pieces up for this frame. `origin` is where the group hangs. */
  draw(origin: THREE.Vector3) {
    for (const y of this.yarns.values()) y.n = 0;
    for (const w of this.list) {
      const y = w.yarn, gone = smoothstep(0.62, 1, w.t / w.end), heat = w.parted ? Math.max(0, 1.35 - (w.t - w.snap) / (w.end * 0.75)) : 0;
      const put = (z0: number, z1: number) => {
        if (y.n >= PIECES) return;
        // Lights stutter, then go out for good.
        const lights = w.parted ? 0 : Math.sin(w.t * 31) + Math.sin(w.t * 47) > w.t * 0.5 - 0.6 ? 0.8 : 0.05;
        y.mesh.setMatrixAt(y.n, m);
        y.inst.setXYZW(y.n, w.parted ? 0 : lights * 0.6, lights, w.seed, 0);
        y.cut.setXYZW(y.n++, z0, z1, heat, gone);
      };
      if (!w.parted) { m.compose(a.copy(w.pos).sub(origin), w.at, one); put(-1e5, 1e5); }
      else for (const p of w.pieces) { b.copy(p.mid).applyQuaternion(p.at).negate().add(p.pos).sub(origin); m.compose(b, p.at, one); put(p.z0, p.z1); }
    }
    for (const y of this.yarns.values()) {
      y.mesh.count = y.n;
      if (y.n) y.mesh.instanceMatrix.needsUpdate = y.inst.needsUpdate = y.cut.needsUpdate = true;
    }
  }
  dispose() {
    for (const y of this.yarns.values()) {
      // The hull's own buffers belong to the living ships.
      for (const k of y.shared) y.mesh.geometry.deleteAttribute(k);
      y.mesh.geometry.setIndex(null);
      y.mesh.geometry.dispose();
      (y.mesh.material as THREE.Material).dispose();
      this.group.remove(y.mesh);
      y.mesh.dispose();
    }
    this.yarns.clear();
    this.list.length = 0;
  }
}
