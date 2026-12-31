import * as THREE from 'three';
import { damp, lerp, smoothstep } from '../../../core/math';
import { Floating } from '../../../render/stationkit';
import type { Ship } from '../../../render/traffic';
import { Rift } from '../../../render/wilds/kraken-rift';
import { Arms, gloomUniforms } from '../../../render/wilds/kraken-skin';
import { cast, lift } from '../../strange/spell';
import type { Gear, GearCtx, GearWork } from '../kit';
import { ALONG, Arm, JOINTS, type Coil } from './arm';
import { Voice } from './sound';

/** The long arm: a hole in the dark next to whoever it is, and an arm out of it. Small ones are squeezed and thrown; what is too big to pick up is beaten on. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), LONG = 1500, THICK = 36, REACH = 6500, BIG = 150;
const a = V(), b = V(), q0 = new THREE.Quaternion();
/** Damage: each squeeze, letting go of it, each blow. */ const SQUEEZE = 46, THROW = 190, SLAM = 165;

class Work implements GearWork {
  private t = 0; private home: V3; private root: Floating; private rift: Rift; private skin: Arms; private arm = new Arm(LONG, THICK, 3); private gloom; private voice: Voice; private coil: Coil = { at: V(), axis: V(0, 0, 1), r: 40, joints: 15, pitch: 9 };
  private at = V(); private vel = V(); private side = V(); private phase: 'open' | 'reach' | 'hold' | 'swing' | 'slam' | 'go' = 'open'; private pt = 0; private bites = 0; private spin = V(1, 0.4, 0.2).normalize(); private big: boolean; private ship: Ship | null; private hold = V(); private flung = 0; private away = V(); private struck = false;
  constructor(private c: GearCtx, private f: NonNullable<GearCtx['foe']>) {
    const w = c.world, me = c.flight.pos; this.ship = c.traffic?.contacts.find((o) => o.id === f.id) as Ship | undefined ?? null; this.big = !this.ship || f.radius > BIG || this.ship.held;
    a.copy(f.pos).sub(me).normalize(); b.set(1, 0, 0).applyQuaternion(c.flight.quat); this.side.copy(b).multiplyScalar(this.reach * 0.62).addScaledVector(V(0, 1, 0).applyQuaternion(c.flight.quat), this.reach * 0.5).addScaledVector(a, this.reach * 0.3);
    this.home = V().copy(f.pos); this.gloom = gloomUniforms(w.tex.volume); this.gloom.uWound.value = 0; this.gloom.uWarm.value.setRGB(0, 0, 0); this.gloom.uDim.value.setRGB(0, 0, 0);
    this.root = new Floating(w, this.home); this.rift = new Rift(w.tex.volume); this.skin = new Arms(w.lit, this.gloom, 1, JOINTS, 128, 18, { nerve: [1, 0.36, 0.16], nerveK: 1.3 }, w.least ? 40 : 76, 7); this.root.add(this.rift.mesh, this.skin.mesh, this.skin.cups!); w.scene.add(this.root); this.voice = new Voice(c.audio);
    this.arm.out = 0; this.arm.root.copy(this.side); this.voice.creak(1.6); this.voice.wind(1); this.follow(0); this.draw(0);
  }
  private get reach() { return this.big ? Math.min(this.f.radius, 900) + 620 : 780; }
  private next(p: Work['phase']) { this.phase = p; this.pt = 0; }
  private follow(dt: number) { this.at.copy(this.f.pos).sub(this.home); if (dt > 0) this.vel.copy(this.f.vel); }
  /** Puts the ship where the arm has it. */
  private move(p: V3) { const s = this.ship!; a.copy(p).add(this.home); if (s.body) s.body.toLocal(a, s.p); else s.p.copy(a); s.pos.copy(a); s.v.set(0, 0, 0); s.vel.copy(this.away); this.at.copy(p); }
  private hit(n: number) { if (this.f.hull > 0) this.c.harm(this.f, n, b.copy(this.f.pos).addScaledVector(a.copy(this.arm.root).sub(this.at).normalize(), Math.min(this.f.radius, 900) * 0.8).clone()); }
  step(dt: number, c: GearCtx): boolean {
    const was = this.pt, A = this.arm, f = this.f, gone = f.hull <= 0 || !!this.ship?.dead; this.t += dt; this.pt += dt; const t = this.pt; if (this.t > 14 || !c.flying) return false; if (!gone && !this.flung) this.follow(dt);
    if (gone && this.phase !== 'go' && this.phase !== 'open') this.next('go'); A.snake = 0.6; A.coil = null; let glow = 0;
    switch (this.phase) {
      case 'open': A.root.copy(this.at).add(this.side); A.dir.copy(this.side).normalize().negate(); A.lay(); if (t > 0.75) { this.next('reach'); this.voice.whip(0.8); } break;
      case 'reach': {
        // The hole keeps up with whoever it is after until it has them.
        a.copy(this.at).add(this.side); A.root.lerp(a, damp(6, dt)); A.dir.copy(this.at).sub(A.root).normalize(); A.out = Math.min(1, 0.12 + t * 2); A.pull = 70; A.want.copy(this.at); glow = 0.5; if (this.big) { if (t > 0.5) this.next('slam'); } else if (t > 0.35 && (A.tip.distanceTo(this.at) < f.radius + 90 || t > 0.8)) { this.next('hold'); cast(this.ship!); this.hold.copy(this.at); this.away.copy(this.vel); this.voice.slap(0.8); this.voice.creak(1.4); c.shake(0.3); c.combat.say(`It has the ${f.name}`, '', 'good'); } break;
      }
      case 'hold': {
        A.out = 1; A.pull = 70; this.away.multiplyScalar(Math.exp(-3 * dt)); this.hold.addScaledVector(this.away, dt); a.set(Math.sin(t * 23), Math.sin(t * 29), Math.sin(t * 19)).multiplyScalar(3); this.wrap(1 - 0.22 * smoothstep(0, 0.2, (t % 0.55) - 0.3)); this.move(b.copy(this.hold).add(a)); glow = 0.3 + 0.3 * Math.sin(t * 11.4);
        if (Math.floor(t / 0.55) > Math.floor(was / 0.55)) { this.bites++; this.voice.creak(1.3); this.voice.snap(); this.hit(SQUEEZE); } if (this.bites >= 4) { this.next('swing'); this.voice.wind(1); this.away.copy(this.hold).sub(this.c.flight.pos.clone().sub(this.home)).normalize().multiplyScalar(0.5).addScaledVector(b.copy(this.hold).sub(A.root).normalize(), 1).normalize(); } break;
      }
      case 'swing': {
        // Back past the hole, and then let go on the way through.
        glow = 1; A.pull = 130; const k = t < 0.95 ? -smoothstep(0, 0.95, t) : lerp(-1, 1.1, smoothstep(0.95, 1.28, t)); this.wrap(0.85); b.copy(A.root).addScaledVector(this.away, k * 950).lerp(this.hold, t < 0.95 ? 1 - smoothstep(0, 0.6, t) : 0); this.turn(dt * 4); const v = a.copy(this.away); this.move(b.clone()); this.away.copy(v);
        if (t > 1.3) { this.flung = 0.001; this.away.multiplyScalar(1500); this.voice.whip(1.2); this.voice.slap(); c.shake(0.8); this.next('go'); this.hit(THROW); } break;
      }
      case 'slam': {
        // Up, and down. Three times.
        A.out = 1; const k = (t % 1.05) / 1.05, n = Math.floor(t / 1.05), r = Math.min(f.radius, 900); a.copy(A.root).sub(this.at).normalize(); b.crossVectors(a, V(0.3, 1, 0.2)).normalize(); if (k < 0.62) { A.pull = 40; glow = k / 0.62; A.want.copy(this.at).addScaledVector(a, r + 260).addScaledVector(b, n & 1 ? -900 : 900); this.struck = false; } else { A.pull = 170; glow = 1; A.want.copy(this.at).addScaledVector(a, r * 0.75); if (!this.struck && k > 0.8) { this.struck = true; this.voice.slap(); this.voice.whip(0.6); c.shake(0.7); this.hit(SLAM); } }
        if (n >= 3) this.next('go'); break;
      }
      case 'go': A.pull = 14; A.want.copy(A.root).addScaledVector(A.dir, 200); if (t > 0.3) A.out = Math.max(0.02, 1 - (t - 0.3) / 1); if (was < 0.3 && t >= 0.3) this.voice.creak(1); break;
    }
    if (this.flung && !gone) { this.flung += dt; this.turn(dt * 5); const v = b.copy(this.away); this.move(this.at.clone().addScaledVector(v, dt)); this.away.copy(v).multiplyScalar(Math.exp(-0.5 * dt)); if (this.flung > 2.2) this.letGo(); } else if (gone && this.flung) this.letGo();
    A.ease(dt, { anger: 0.5, glow }); this.draw(dt); return this.phase !== 'go' || t < 1.9 || this.flung > 0;
  }
  private wrap(k: number) { const C = this.coil; C.at.copy(this.at); C.axis.set(0, 0, 1).applyQuaternion(this.ship!.at); C.r = Math.max(26, this.f.radius * 0.62) * k + 12; this.arm.coil = C; }
  private turn(by: number) { const s = this.ship!; s.own.premultiply(q0.setFromAxisAngle(this.spin, by)); s.at.premultiply(q0); }
  private letGo() { if (this.ship) lift(this.ship); this.flung = 0; }
  private draw(dt: number) {
    const w = this.c.world, A = this.arm, G = this.gloom, R = this.rift, open = smoothstep(0, 0.6, this.t) * (this.phase === 'go' ? 1 - smoothstep(1.1, 1.75, this.pt) : 1); G.uT.value = R.u.uT.value = (this.c.time % 3600) + 0; G.uCamN.value.copy(w.camPos).sub(this.home); G.uSunN.value.copy(w.nearest.sunDir);
    R.u.uOpen.value = open; R.mesh.position.copy(A.root); R.mesh.scale.setScalar(175); R.mesh.quaternion.setFromUnitVectors(a.set(0, 0, 1), A.dir); if (A.out > 0.05) A.step(dt, this.t);
    const on = A.out > 0.05; for (let j = 0; j < JOINTS; j++) { const o = j * 3; this.skin.set(0, j, A.p[o]!, A.p[o + 1]!, A.p[o + 2]!, on ? A.r[j]! : 0, A.up[o]!, A.up[o + 1]!, A.up[o + 2]!, ALONG[j]! * LONG * 2.4); } this.skin.mood(0, A.anger, 0, 0, A.hurt, A.glow); this.skin.send(); this.skin.mesh.visible = this.skin.cups!.visible = on; this.root.updateMatrixWorld();
  }
  left() { return Math.max(0, 1 - this.t / 7.5); }
  end() { this.letGo(); this.root.removeFromParent(); this.rift.dispose(); this.skin.dispose(); setTimeout(() => this.voice.dispose(), 2500); }
}

const gear: Gear = { start(c) {
  const f = c.foe; if (!f || f.hull <= 0) return 'Put somebody in the sights first'; if (f.pos.distanceTo(c.flight.pos) - f.radius > REACH) return 'Too far away for it to reach'; return new Work(c, f);
} };
export default gear;
