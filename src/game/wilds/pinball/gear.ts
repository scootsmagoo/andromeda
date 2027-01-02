import * as THREE from 'three';
import { DEPTH_GLSL } from '../../../render/shaders/common';
import type { Ship } from '../../../render/traffic';
import { Floating } from '../../../render/stationkit';
import type { Body } from '../../../render/ordnance';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { PinSound } from './sound';

const LAST = 10, SPEED = 420, V = () => new THREE.Vector3(), d = V(), e = V(), w = V(), q = new THREE.Quaternion();
interface Thrown { s: Body; v: THREE.Vector3; t: number }

/** A pinball bumper with the ship for a middle. What hits it goes back where it came from, faster. */
class Bumper implements GearWork {
  private t = LAST; private flash = 0; private at = V(); private thrown: Thrown[] = []; private sound: PinSound; private ding = 0; private n = 0;
  private u; private mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; private r: number; private hang: Floating;
  constructor(private c: GearCtx) {
    this.sound = new PinSound(c.audio); this.r = Math.max(14, c.me.radius * 1.25); this.at.set(0, 0, -1);
    this.u = { ...c.world.pipe.depthUniforms, uT: { value: 0 }, uK: { value: 0 }, uHit: { value: new THREE.Vector4(0, 0, -1, 0) } };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec3 vO, vN, vV; void main() { vO = position; vN = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `varying vec3 vO, vN, vV; uniform vec2 uRes; uniform float uT, uK; uniform vec4 uHit; ${DEPTH_GLSL}
        void main() { float mu = abs(dot(normalize(vN), normalize(vV))), rim = pow(1.0 - mu, 3.0), y = vO.y, a = atan(vO.z, vO.x), band = smoothstep(0.17, 0.15, abs(y)), edge = smoothstep(0.035, 0.0, abs(abs(y) - 0.17)), run = step(fract(a * 3.8197 - uT * 2.0), 0.5), hid = step(viewDepth(gl_FragCoord.xy / uRes) + 0.5, -vV.z);
          float wave = acos(clamp(dot(normalize(vO), uHit.xyz), -1.0, 1.0)), ring = exp(-pow((wave - (1.0 - uHit.w) * 3.4) * 5.0, 2.0)) * uHit.w;
          vec3 c = vec3(1.0, 0.12, 0.06) * rim * rim * 0.8 + mix(vec3(1.0, 0.75, 0.3), vec3(1.0, 0.1, 0.05), run) * band * (0.12 + 0.5 * rim) + vec3(1.0, 0.85, 0.6) * edge * 0.45 + vec3(1.0, 0.8, 0.5) * ring * 1.6 + vec3(1.0, 0.4, 0.2) * uHit.w * uHit.w * 0.25;
          gl_FragColor = vec4(c * uK * (1.0 - hid), 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.hang = new Floating(c.world, c.flight.pos); this.hang.add(this.mesh); c.world.fx.add(this.hang); this.sound.make('launch', 0.5);
  }
  left() { return this.t / LAST; }
  private bang(p: THREE.Vector3, hard = 1) {
    d.copy(p).sub(this.c.here); if (d.lengthSq() < 1e-3) d.set(0, 0, -1); this.at.copy(d).normalize(); this.flash = 1; if (this.ding <= 0) { this.ding = 0.06; this.sound.make('bumper', this.n++ % 3); this.c.shake(0.15 * hard); }
  }
  /** Nothing gets through. It goes back to whoever is most nearly behind it. */
  ward(damage: number, from: THREE.Vector3) {
    this.bang(from); const c = this.c, me = c.here; e.copy(from).sub(me).normalize(); let best: Foe | null = null, score = -9; for (const f of c.foes) { d.copy(f.pos).sub(me); const l = d.length(); if (l > 9000 || f.hull <= 0) continue; const s = d.dot(e) / l - l / 9000; if (s > score) { score = s; best = f; } }
    if (best) { const p = V().copy(me).addScaledVector(d.copy(best.pos).sub(me).normalize(), this.r + 2), l = best.pos.distanceTo(p), t = l / 1500, dir = V().copy(best.pos).addScaledVector(best.vel, t).sub(p).normalize(); c.ord.fire({ by: 'player', side: c.me.side, kind: 'cannon', pos: p, vel: V(), dir, damage: Math.max(14, damage * 1.6), range: 9500, speed: 1500, css: '#ffb347', turn: 1.6, target: best }); }
    return 0;
  }
  step(dt: number, c: GearCtx) {
    this.t -= dt; this.ding -= dt; this.flash = Math.max(0, this.flash - dt * 2.2); const T = this.t, R = this.r;
    if (c.traffic) for (const s of c.traffic.ships) if (!s.dead && !s.hidden && s.here > 0.5) this.meet(s); for (const f of c.foes) this.meet(f);
    for (const h of this.thrown) { h.t -= dt; const s = h.s as Partial<Ship> & Body; w.copy(h.v).multiplyScalar(Math.min(1, h.t * 1.5)); if (s.p && s.v) { q.identity(); if (s.body) q.copy(s.body.quat).invert(); d.copy(w).applyQuaternion(q); s.p.addScaledVector(d, dt); s.v.copy(d); } else { s.pos.addScaledVector(w, dt); s.vel.copy(w); } } if (this.thrown.some((h) => h.t <= 0)) this.thrown = this.thrown.filter((h) => h.t > 0);
    const g = this.u; g.uT.value = LAST - T; g.uK.value = Math.min(1, (LAST - T) * 4) * (T < 2 ? 0.35 + 0.65 * Math.abs(Math.sin(T * 9)) : 1); g.uHit.value.set(this.at.x, this.at.y, this.at.z, this.flash); d.copy(this.at).applyQuaternion(q.copy(c.flight.quat).invert()); g.uHit.value.set(d.x, d.y, d.z, this.flash);
    this.mesh.quaternion.copy(c.flight.quat); this.mesh.scale.setScalar(R * (1 + 0.12 * this.flash)); return T > 0;
  }
  private meet(s: Body) {
    const c = this.c; if (s.id === c.me.id || s.radius > 150) return; d.copy(s.pos).sub(c.here); const l = d.length(); if (l > s.radius + this.r + 4 + Math.max(0, -w.copy(s.vel).sub(c.flight.vel).dot(d) / Math.max(l, 1)) * c.dt || this.thrown.some((h) => h.s === s && h.t > 0.6)) return; if (l < 1e-3) d.set(0, 0, 1); d.normalize(); const v = V().copy(d).multiplyScalar(SPEED + c.flight.vel.length()); this.thrown = this.thrown.filter((h) => h.s !== s); this.thrown.push({ s, v, t: 1.6 }); w.copy(c.here).addScaledVector(d, this.r); this.bang(w, 2); c.ord.hullHit(V().copy(w), V().copy(c.flight.vel), 3);
    const foe = c.foes.find((f) => f === s); if (foe) c.harm(foe, 45, V().copy(w));
  }
  end() { this.c.world.fx.remove(this.hang); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.sound.dispose(); }
}
const gear: Gear = { start: (c) => new Bumper(c) };
export default gear;
