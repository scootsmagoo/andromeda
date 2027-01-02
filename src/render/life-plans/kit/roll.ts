import { clamp } from '../../../core/math';
import type { Life } from '../../life';
import type { Beastie, Herd } from '../../life-ground';

/** Somebody going along as a ball or a wheel: map metres a second, how far round it has gone, and how long it has been at it. */
export interface Rolling { on: boolean; vx: number; vz: number; a: number; t: number; /** Off the ground, and how fast up. */ air: number; up: number; /** Seconds until it cares to again. */ rest: number; /** What it has just run into, 0 to 1, for whoever makes the noise. */ hit: number }
export const unrolled = (rest = 0): Rolling => ({ on: false, vx: 0, vz: 0, a: 0, t: 0, air: 0, up: 0, rest, hit: 0 });
/** One step of it: the hill pulls, the grass holds, the player's boot counts. `r` metres from the middle to the rim. Returns its speed. */
export function roll(q: Rolling, h: Herd, w: Beastie, life: Life, dt: number, r: number, drag = 0.35): number {
  const g = Math.max(2, life.body.def.gravity), me = life.player.p; q.t += dt; q.hit = Math.max(0, q.hit - dt * 3);
  if (q.air > 0 || q.up > 0) { q.up -= g * dt; q.air += q.up * dt; if (q.air <= 0) { q.air = 0; if (q.up < -1.5) { q.hit = Math.min(1, -q.up / 6); life.dust(w.p, r * 0.5); q.up *= -0.35; } else q.up = 0; } }
  else { q.vx -= w.ge * g * 0.7 * dt; q.vz -= w.gn * g * 0.7 * dt; const v = Math.hypot(q.vx, q.vz), k = v > 1e-3 ? Math.max(0, 1 - ((0.16 * g * drag + drag * 0.1 * v) * dt) / v) : 0; q.vx *= k; q.vz *= k; }
  if (w.d < 4) { const dx = w.x - h.x(me), dz = w.z - h.z(me), d = Math.hypot(dx, dz) || 1, near = r + 0.5; if (d < near) { const v = clamp(life.player.speed, 0, 9) * 1.25 + 0.6, out = (q.vx * dx + q.vz * dz) / d; if (out < v) { q.vx += (dx / d) * (v - out); q.vz += (dz / d) * (v - out); q.hit = clamp((v - out) / 6, 0.1, 1); if (v > 4) q.up = v * 0.2, q.air = 0.02; } w.x += (dx / d) * (near - d); w.z += (dz / d) * (near - d); } }
  const sea = life.sea && w.h0 < 0.1; if (sea) { q.vx *= -0.4; q.vz *= -0.4; w.x += q.vx * dt * 4; w.z += q.vz * dt * 4; }
  const v = Math.hypot(q.vx, q.vz); w.x += q.vx * dt; w.z += q.vz * dt; if (v > 0.3) w.head = Math.atan2(q.vx, q.vz); q.a += (v / r) * dt; w.v = 0; w.want = 0; w.lift = q.air; return v;
}
/** Two of them meeting: what each had goes to the other. */
export function knock(a: Rolling, wa: Beastie, b: Rolling, wb: Beastie, r: number): boolean {
  const dx = wb.x - wa.x, dz = wb.z - wa.z, d = Math.hypot(dx, dz) || 1; if (d > r) return false; const nx = dx / d, nz = dz / d, v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz, k = (r - d) / 2; wa.x -= nx * k; wa.z -= nz * k; wb.x += nx * k; wb.z += nz * k;
  if (v <= 0) return false; a.vx -= nx * v * 0.94; a.vz -= nz * v * 0.94; b.vx += nx * v * 0.94; b.vz += nz * v * 0.94; if (v > 0.5) { a.hit = b.hit = Math.min(1, v / 5); b.on = true; b.t = 0; } return v > 0.5;
}
