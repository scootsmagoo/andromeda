import type * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../../core/math';
import type { Beast } from '../../../render/strange/animal-body';
import type { Outdoors, Spray } from '../../../render/strange/animal-shows';
import type { StrangeCtx } from '../kit';
import type { Voice } from './voice';

/** The end of it, as seen from behind its eye. Taken out, it goes down to the clouds and up through the ring of a world with its child beside it; eased, it goes along the ring, low and slow. */
export interface Finale { t: number; draw: boolean }
export const FINALE = 70;
interface Stage { out: Outdoors; spray: Spray; calf: Beast; voice: Voice; glass: THREE.Vector3; joy(k: number): void; flash(k: number): void; scare(): void }
type Key = readonly [number, number, number, number];
/** Where the world is, in its own radii, at a time: right, up, ahead. */
const DIVE: readonly Key[] = [[0, 1.5, -1.2, 6.4], [18, 1.2, -0.9, 5.4], [30, 0.5, -1.1, 3], [38, 0.1, -1.32, 1.1], [43, -0.1, -1.22, 0.5], [47.5, -0.35, -1.42, -0.3], [53, -0.2, -2.1, 0.5], [60, 0.5, -2.3, 1.9], [70, 1.1, -2, 3.4]], GLIDE: readonly Key[] = [[0, 1.5, -1.2, 6.4], [18, 1.4, -1, 5.2], [32, 1.5, -0.72, 3], [44, 1.55, -0.56, 1.7], [56, 1.7, -0.62, 1.4], [70, 1.5, -1.2, 3.2]];
const at = (K: readonly Key[], t: number, o: THREE.Vector3) => { let i = 1; while (i < K.length - 1 && t > K[i]![0]) i++; const a = K[i - 1]!, b = K[i]!, p = K[i - 2] ?? a, n = K[i + 1] ?? b, h = b[0] - a[0], f = clamp((t - a[0]) / h, 0, 1), f2 = f * f, f3 = f2 * f; const g = (k: 1 | 2 | 3) => { const m0 = p === a ? 0 : ((b[k] - p[k]) / (b[0] - p[0])) * h, m1 = n === b ? 0 : ((n[k] - a[k]) / (n[0] - a[0])) * h; return a[k] * (2 * f3 - 3 * f2 + 1) + m0 * (f3 - 2 * f2 + f) + b[k] * (3 * f2 - 2 * f3) + m1 * (f3 - f2); }; return o.set(g(1), g(2), g(3)); };

export function runFinale(q: Finale, dt: number, c: StrangeCtx, S: Stage) {
  const t = q.t, was = t - dt, now = (x: number) => was < x && t >= x, D = q.draw; at(D ? DIVE : GLIDE, t, S.out.planet);
  if (now(2.5)) S.voice.sing(D ? 1 : 0.6, true); if (now(11.5)) { c.shake(D ? 0.8 : 0.35); S.flash(D ? 1 : 0.5); S.scare(); c.say('It has held the long note', ''); } if (now(20)) { S.voice.sing(0.8, true, true); c.say('Something answers', ''); }
  if (now(35) && D) c.say('Hold on', 'It is going to jump.'); if (now(37)) S.voice.sing(D ? 1 : 0.6, true); if (D && now(46)) { c.shake(1.3); S.flash(1.4); c.audio.boom(1.6, 0.9); S.scare(); } if (D && now(48.5)) { c.shake(0.7); S.flash(0.8); } if (now(54)) S.voice.sing(0.8, true, true);
  S.joy(smoothstep(10, 14, t) * (D ? 1 : 0.6) * smoothstep(70, 66, t));
  const rush = D ? smoothstep(33, 45, t) * smoothstep(58, 50, t) : smoothstep(36, 46, t) * smoothstep(64, 56, t) * 0.35, burst = D ? smoothstep(44, 46, t) * smoothstep(53, 49, t) : 0; spin += dt * (0.05 + 0.6 * rush); S.spray.set(clamp(rush * 0.3 + burst * 1.2, 0, 1.4), spin, 0.4 + 3 * rush); if (D && t > 34 && t < 52) c.shake(0.16 * rush * dt * 30 * 0.2 + burst * 0.02);
  // The small one: a light a long way off, then alongside, then showing off.
  const B = S.calf, come = smoothstep(19, 31, t), play = smoothstep(50, 56, t); B.group.visible = t > 18.5; if (!B.group.visible) return;
  const z = lerp(4200, 330, come) + 40 * Math.sin(t * 0.5) + 60 * play, x = lerp(-900, D ? -96 : -84, come) + 26 * Math.sin(t * 0.37) + play * 150 * smoothstep(0, 1, (t - 52) / 12), y = lerp(700, 34, come) + 22 * Math.sin(t * 0.6) + 60 * Math.sin(play * Math.PI) - (D ? 26 * burst : 0), head = lerp(Math.PI, 0.25, smoothstep(25, 33, t)), wide = 1;
  const px = S.glass.x + x, py = S.glass.y + y, pz = S.glass.z + z, st = t * lerp(1.7, 2.6, rush); B.at.forEach((p, i) => { const u = i / (B.at.length - 1), l = u * B.long * wide, bend = head + 0.5 * Math.sin(t * 0.45 - u * 2.2) + play * 0.9 * Math.sin(t * 0.8 - u * 3); if (i === 0) p.set(px, py, pz); else { const o = B.at[i - 1]!, d = (B.long * wide) / (B.at.length - 1); p.set(o.x - Math.sin(bend) * d, o.y - Math.sin(0.25 * Math.sin(st * 0.5 - u * 2)) * d, o.z - Math.cos(bend) * d); } void l; }); B.at.forEach((p, i) => { const u = i / (B.at.length - 1); p.y += Math.sin(st - u * 9.5) * (2 + 30 * u * Math.sqrt(u)); });
  B.flap = st; B.settle(t, (u) => 0.5 * Math.sin(t * 0.5 - u * 3) + play * 2 * Math.sin((t - 50) * 0.5 - u)); const m = B.mood; m.glow = 0.8 + 0.8 * come; m.joy = 0.5 + 0.4 * play; m.wide = 1; m.jaw = 0.1 + 0.12 * Math.max(0, Math.sin(t * 0.9)); m.pulse = smoothstep(20, 21, t); m.front = ((t - 20) * 2600) % 19000; m.blink = Math.max(0, 1 - Math.abs(((t * 0.21) % 1) - 0.5) * 40);
}
let spin = 0;
