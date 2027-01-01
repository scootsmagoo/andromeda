import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import { Floating } from '../../../render/stationkit';
import { Sledges } from '../../../render/wilds/express-sledge';
import type { Foe } from '../../combat';
import type { WildCtx } from '../kit';
import type { Night } from './run';

const V = () => new THREE.Vector3(), a = V(), b = V(), d = V(), up = V(), right = V(), t = V(), q0 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
export const SIDE = 79;
/** One of them, as the train sees it: metres back from the front of the engine, across, and up. */
interface Sled { foe: Foe; big: boolean; z: number; x: number; y: number; vz: number; vx: number; vy: number; /** Where it would like to be. */ gz: number; gx: number; gy: number; plan: number; gun: number; burst: number; roll: number; k: number; /** Gone over, and out of it. */ spin: number; mood: 'come' | 'pace' | 'swoop' | 'over' }

/** The Small Hours: people who rob trains between one and four in the morning, on sledges with rockets on. Every one of them is called after the time. */
export const NAMES = ['Half Past', 'Ten To', 'Quarter Of', 'Gone Two', 'Nearly Three', 'Five And Twenty', 'Just After', 'Late Again'] as const;
export class Gang {
  readonly list: Sled[]; readonly foes: Foe[]; private look: Sledges; private group: Floating; private fx: Floating; private anchor = V(); out = 0; /** Falls, for whoever keeps count. */ downed: ((big: boolean) => void) | null = null; private n = 0;
  constructor(private c: WildCtx, private night: Night, readonly size = 6) {
    this.look = new Sledges(c.world, size + 1); this.group = new Floating(c.world, this.anchor); this.fx = new Floating(c.world, this.anchor); c.world.scene.add(this.group); c.world.fx.add(this.fx); this.group.add(this.look.solid); this.fx.add(this.look.glow);
    this.list = Array.from({ length: size + 1 }, (_, i) => { const big = i === size; return { big, z: 0, x: 0, y: 0, vz: 0, vx: 0, vy: 0, gz: 0, gx: 0, gy: 0, plan: 0, gun: 1, burst: 0, roll: 0, k: 0, spin: 0, mood: 'over' as const, foe: { id: `wild:express-sled${i}`, name: big ? 'Mother Midnight' : NAMES[i % NAMES.length]!, kind: big ? 'Armoured sledge' : 'Rocket sledge', pos: V(), vel: V(), radius: big ? 34 : 17, side: SIDE, hull: 0, hullMax: big ? 420 : 32, shield: 0, shieldMax: big ? 60 : 0, hostile: true } }; }); this.foes = this.list.map((o) => o.foe);
  }
  /** Comes up from behind, or up from under the rails. */
  raise(big: boolean, near: number) { const o = this.list.find((q) => q.big === big && q.foe.hull <= 0 && q.k <= 0); if (!o) return false; const s = this.n++ % 2 ? 1 : -1; o.foe.hull = o.foe.hullMax; o.foe.shield = o.foe.shieldMax; o.z = near + 1500 + 300 * Math.random(); o.x = s * (170 + 130 * Math.random()); o.y = -160 + 400 * Math.random(); o.vz = -420; o.vx = o.vy = 0; o.mood = 'come'; o.plan = 2.4; o.gz = near + (big ? 320 : 120); o.gx = s * (big ? 210 : 130); o.gy = 60; o.k = 0.01; o.spin = 0; o.gun = 2.4; return true; }
  recall() { for (const o of this.list) { o.foe.hull = 0; o.k = 0; } this.flush(); }
  struck(id: string, damage: number, at: THREE.Vector3) {
    const o = this.list.find((q) => q.foe.id === id); if (!o || o.foe.hull <= 0) return false; const f = o.foe, s = Math.min(f.shield, damage); f.shield -= s; f.hull = Math.max(0, f.hull - (damage - s)); this.c.ord.hullHit(at, f.vel, o.big ? 1.4 : 1);
    if (f.hull <= 0) { o.mood = 'over'; o.spin = 1; o.vz += 120; o.vy += 50 + 60 * Math.random(); o.vx += Math.sign(o.x) * 90; o.plan = o.big ? 2.6 : 1.1; this.c.ord.blast(f.pos, f.vel, o.big ? 30 : 12, 0.8); this.downed?.(o.big); } else if (o.mood === 'pace' && Math.random() < 0.35) o.plan = 0; return true;
  }
  /** `hot` 0.5 to 1: how much they mean it. */
  update(dt: number, hot: number, flying: boolean) {
    const N = this.night, c = this.c, me = c.me, w = N.where(me.pos, { s: 0, x: 0, y: 0, far: 0, back: 0 }); this.out = 0; let firing = 0; for (const o of this.list) if (o.burst > 0) firing++;
    for (const o of this.list) {
      if (o.k <= 0) continue; const f = o.foe; o.k = Math.min(1, o.k + dt * 2);
      if (o.mood === 'over') { o.plan -= dt; o.spin += dt * 7; o.vz += 260 * dt; o.z += o.vz * dt; o.x += o.vx * dt; o.y += o.vy * dt; this.place(o); if (o.plan <= 0) { c.ord.explode(f.pos.clone(), f.vel, o.big ? 46 : 15); o.k = 0; } continue; }
      this.out++; o.plan -= dt; o.gun -= dt; const dz = o.z - w.back, near = Math.hypot(dz, o.x - w.x, o.y - w.y);
      if (o.plan <= 0) { const r = Math.random(); if (o.mood !== 'swoop' && r < (o.big ? 0.3 : 0.5)) { o.mood = 'swoop'; o.plan = 2.6 + Math.random(); } else { o.mood = 'pace'; o.plan = 1.8 + 2.4 * Math.random(); const back = clamp(w.back, 400, N.long - 200), s = Math.random() < 0.3 ? -Math.sign(o.x || 1) : Math.sign(o.x || 1); o.gz = back + (Math.random() - 0.35) * 520 + (o.big ? 160 : 0); o.gx = s * (80 + 210 * Math.random() + (o.big ? 80 : 0)); o.gy = Math.random() < 0.25 ? -46 : 10 + 190 * Math.random(); } }
      if (o.mood === 'swoop') { o.gz = w.back + (w.back > o.z ? 110 : 250); o.gx = w.x + Math.sign(o.x - w.x || 1) * 70; o.gy = w.y + 30; }
      // Round the train, not through it: over the top or underneath if what they want is on the far side.
      let gy = o.gy; if (o.z > -60 && o.z < N.long + 60 && Math.sign(o.gx) !== Math.sign(o.x) && Math.abs(o.x) < 130) gy = o.y > 20 ? 150 : -70; const ax = (o.gx - o.x) * 1.5 - o.vx * 1.9, ay = (gy - o.y) * 1.7 - o.vy * 2, az = (o.gz - o.z) * 0.85 - o.vz * 1.5, lim = o.big ? 190 : 330; let gx = clamp(ax, -lim, lim), gY = clamp(ay, -lim, lim); if (o.z > -60 && o.z < N.long + 60 && Math.abs(o.x) < 62 && o.y > -36 && o.y < 112) { if (o.y > 84) gY += 500; else if (o.y < -14) gY -= 500; else gx += Math.sign(o.x || 1) * 700; }
      for (const q of this.list) if (q !== o && q.k > 0 && Math.abs(q.z - o.z) < 60 && Math.abs(q.x - o.x) < 50 && Math.abs(q.y - o.y) < 40) gx += Math.sign(o.x - q.x || o.gx) * 220;
      o.vx += gx * dt; o.vy += gY * dt; o.vz += clamp(az, -lim, lim) * dt; o.z += o.vz * dt; o.x += o.vx * dt; o.y += o.vy * dt; const tun = N.line.tunnels.some((k) => { const u = N.line.away(k.s, N.head - o.z); return Math.abs(u) < k.len / 2 + 700; }); if (tun) { const r = Math.hypot(o.x, o.y - 32); if (r > 130) { const k = damp(6, dt) * (1 - 130 / r); o.x -= o.x * k; o.y -= (o.y - 32) * k; } } if (!N.line.by.k && o.y < 110) o.y += (110 - o.y) * damp(2, dt);
      o.roll += (clamp(gx / 300, -1, 1) - o.roll) * damp(4, dt); this.place(o);
      // Shooting: one or two of them at once, in short bursts, and not through the carriages.
      if (flying && o.gun <= 0 && near < 1500 && near > 60) { if (o.burst <= 0 && firing < (hot > 0.8 ? 2 : 1)) { o.burst = o.big ? 7 : 4; firing++; } if (o.burst > 0) { o.burst--; o.gun = o.burst > 0 ? 0.13 : (o.big ? 1.5 : 2.3) / hot + Math.random(); a.copy(me.vel).sub(f.vel); b.copy(me.pos).addScaledVector(a, near / 950).sub(f.pos).normalize(); if (N.wall(d.copy(f.pos).addScaledVector(b, 30), b, near - 50) >= near - 60) { d.randomDirection().multiplyScalar(0.018 + 0.012 * (1 - hot)); c.ord.fire({ by: f.id, side: SIDE, kind: o.big ? 'cannon' : 'pulse', css: '#ff9a3c', pos: a.copy(f.pos).addScaledVector(b, o.big ? 36 : 18).clone(), vel: f.vel.clone(), dir: b.add(d).normalize().clone(), damage: (o.big ? 4.6 : 2.6) * hot, range: 1900, speed: 950 }); } } else o.gun = 0.5; }
      if (o.big && f.shield < f.shieldMax && f.hull > 0) f.shield = Math.min(f.shieldMax, f.shield + dt * 3);
    }
    this.flush();
  }
  private place(o: Sled) { const N = this.night, s = N.head - o.z; N.spot(s, o.x, o.y, o.foe.pos); N.dir(s, t); N.up(s, up); right.crossVectors(t, up); o.foe.vel.copy(t).multiplyScalar(N.speed - o.vz).addScaledVector(right, o.vx).addScaledVector(up, o.vy); }
  private flush() {
    const c = this.c, L = this.look; this.anchor.copy(c.cam); L.begin(c.time); for (const o of this.list) { if (o.k <= 0) continue; const s = this.night.head - o.z; this.night.turn(s, q0); q0.multiply(o.spin ? T.setFromAxisAngle(AX.set(0.5, 0.3, 1).normalize(), o.spin) : T.setFromEuler(E.set(clamp(o.vy / 700, -0.4, 0.4), clamp(-o.vx / 600, -0.5, 0.5), -o.roll * 0.8, 'YXZ'))); m4.compose(a.copy(o.foe.pos).sub(this.anchor), q0, b.set(1, 1, 1)); L.put(m4, o.big, o.mood === 'over' ? 0.9 : 0.8 * (1 - o.foe.hull / o.foe.hullMax) ** 2, clamp(0.5 - o.vz / 300, 0.15, 1)); } L.flush();
  }
  dispose() { this.look.dispose(); this.group.removeFromParent(); this.fx.removeFromParent(); }
}
const T = new THREE.Quaternion(), E = new THREE.Euler(), AX = V();
