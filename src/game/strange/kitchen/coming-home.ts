import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../../core/math';
import type { StrangeCtx } from '../kit';
import { AT, HOPS, cell } from './build';
import type { Ida } from './ida';
import type { Props } from './props';
import type { KitchenSound } from './sound';
import { HOMECOMING as W } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Stage { c: StrangeCtx; ida: Ida; props: Props; sound: KitchenSound; /** The line that ends the letter. */ last: string; /** How far open the door is, 0 to 1, and how bright the hall. */ door(k: number): void; clock(on: boolean): void; look(at: V3): void; pan(x: number, z: number): number }
/** She comes in, and sits down, and does what she has been putting off since March. Seventy seconds, and it can be skipped. */
export class Homecoming {
  t = 0; private cues: [number, () => void][]; over = false; readonly at = V(); readonly to = V(); fov = 50; private tapped = 0; private open = 0;
  constructor(private s: Stage) {
    const { c, sound, ida } = s, say = (l: string, words = 4, rise = false) => { c.shout('Ida', l); sound.voice(0.9, s.pan(ida.pos.x, ida.pos.z), words, 172, rise); }, boom = (k: number) => { sound.step(k, -0.7); c.shake(0.12 * k); };
    ida.onStep = () => { sound.step(0.9, s.pan(ida.pos.x, ida.pos.z)); c.shake(0.22); };
    this.cues = ([
      [0.6, () => s.clock(true)], [2.4, () => boom(0.25)], [3.5, () => boom(0.4)], [4.6, () => boom(0.6)], [5.4, () => { sound.creak(1, -0.7); this.open = 5.4; ida.pos.set(-238, 0, 84); ida.yaw = -Math.PI / 2; ida.show(true); }], [8.2, () => say(W.door, 2, true)],
      [15.4, () => say(W.candle, 3, true)], [18.6, () => say(W.tom, 1, true)], [21.4, () => say(W.no, 5)], [24.6, () => { sound.creak(0.7, 0); sound.cat('mew', 0.6, 0); }], [25.6, () => say(W.cat, 6, true)], [31.6, () => c.shout('Ida, reading', `“${s.last}”`)], [31.8, () => sound.voice(0.7, 0, 6, 160)], [36.4, () => say(W.read, 5)], [40, () => say(W.right, 4)],
      [45, () => say(W.fox, 9)], [54.6, () => say(W.move, 3)], [61.2, () => say(W.crusts, 9)], [68.4, () => { sound.creak(0.7, 0); }], [74, () => { sound.wood(0.6, -0.7); }], [75.4, () => { c.shout('Ida, in the hall', W.phone); sound.voice(0.45, -0.7, 8, 176); }], [79.6, () => { c.shout('Ida, in the hall', W.eaten); sound.voice(0.45, -0.7, 3, 180, true); }], [84, () => { this.over = true; }],
    ] as [number, () => void][]).sort((a, b) => a[0] - b[0]);
  }
  skip() { this.over = true; }
  update(dt: number) {
    const { ida, props, sound } = this.s, a = this.t; this.t += dt; const t = this.t; for (const [w, f] of this.cues) if (w > a && w <= t) f();
    if (this.open) this.s.door(smoothstep(this.open, this.open + 2.6, t));
    // From the door to her chair, by way of a look at the window.
    const path: [number, number, number, number][] = [[8.6, -238, 84, -1.571], [11.6, -168, 92, -1.571], [14.4, -96, 124, -1.35], [21.8, -96, 124, -0.7], [24.2, AT.chairI.x, 112, -0.25], [25.8, AT.chairI.x, 104, 0]], back: [number, number, number, number][] = [[67, AT.chairI.x, 104, 0], [68.6, -52, 122, 1.2], [71.6, -140, 104, 1.571], [74.6, -262, 84, 1.571]], P = t < 60 ? path : back; let i = 0; while (i < P.length - 2 && t > P[i + 1]![0]) i++; const p = P[i]!, q = P[i + 1]!, k = clamp((t - p[0]) / (q[0] - p[0]), 0, 1), e = k * k * (3 - 2 * k), was = V().copy(ida.pos); if (t > 5.4) { ida.pos.set(lerp(p[1], q[1], e), 0, lerp(p[2], q[2], e)); ida.yaw = lerp(p[3], q[3], e); ida.speed = dt > 0 ? was.distanceTo(ida.pos) / dt : 0; if (ida.speed > 200) ida.speed = 0; }
    ida.sit = smoothstep(25.4, 27.4, t) * (1 - smoothstep(65, 66.8, t)); ida.lean = 0.55 * smoothstep(28.5, 30.5, t) * (1 - smoothstep(41, 43, t) * 0.4) + 0.62 * smoothstep(46.5, 48.2, t) * (1 - smoothstep(54, 56, t)); ida.lean *= 1 - smoothstep(63, 65, t);
    const hop = [48.4, 49.9, 51.3, 53] as const, H = HOPS.map(([x, z]) => { const c = cell(x, z); return V(c.x, AT.board.y + 0.9, c.z); }), man = props.men[5]!, up = (w: number) => Math.sin(clamp(w, 0, 1) * Math.PI) * 5; let hand = V().copy(H[0]!); if (t < hop[0]) hand.y += 9 * (1 - smoothstep(46.8, hop[0], t)); else if (t < hop[1]) { const w = smoothstep(hop[0] + 0.3, hop[1] - 0.2, t); hand.lerpVectors(H[0]!, H[1]!, w); hand.y += up(w); } else if (t < hop[2]) { const w = smoothstep(hop[1] + 0.25, hop[2] - 0.2, t); hand.lerpVectors(H[1]!, H[2]!, w); hand.y += up(w); } else { hand = V().copy(H[2]!); hand.y += 10 * smoothstep(hop[2] + 0.7, hop[3] + 0.8, t); }
    if (t > hop[0] && t < hop[2] + 0.5) { man.group.position.set(hand.x, hand.y - 0.88, hand.z); man.place(); } for (const [n, w] of [[1, hop[1] - 0.15], [2, hop[2] - 0.15]] as const) if (this.tapped < n && t > w) { this.tapped = n; sound.wood(1, -0.2); this.s.c.shake(0.05); const m = props.men[n - 1]!; m.group.position.set(AT.board.x - 26.5, 75.9 + (n - 1) * 0.92, AT.board.z + 6); m.place(); }
    ida.left.at.copy(hand); ida.left.k = smoothstep(46.2, 48, t) * (1 - smoothstep(53.4, 55.4, t)); ida.right.at.set(AT.letter.x + 3, AT.letter.y + 0.6, AT.letter.z + 9); ida.right.k = smoothstep(28.6, 30.6, t) * (1 - smoothstep(43, 45, t));
    ida.gaze.copy(t < 11 ? V(-60, 100, 60) : t < 19 ? V(AT.candle.x, 112, AT.candle.z) : t < 21.6 ? V(AT.chairT.x, 100, AT.chairT.z) : t < 24.5 ? V(-54, 40, 40) : t < 28 ? V(AT.chairT.x, 62, AT.chairT.z) : t < 43 ? V(AT.letter.x, 75, AT.letter.z + 4) : t < 55 ? V(hand.x, 76, hand.z) : t < 60.4 ? V(AT.chairT.x, 84, AT.chairT.z) : t < 65 ? V(-176, 98, -150) : V(-260, 110, 84)); if (t > 20 && t < 60) this.s.look(ida.head); if (t > 76) ida.show(false);
    // Where we watch from: the top of the table, the size we are.
    const cut = (x: number, y: number, z: number, a2: number, b: number, c2: number, f: number) => { this.at.set(x, y, z); this.to.set(a2, b, c2); this.fov = f; }, d = (s0: number, s1: number) => smoothstep(s0, s1, t);
    if (t < 14.6) cut(-6 + 4 * d(0, 14), 79.5, 12, -200 + 90 * d(9.5, 14.4), 98 + 14 * d(9.5, 14), 86 + 30 * d(9.5, 14.4), 56 - 6 * d(5, 9)); else if (t < 18.5) cut(56, 117, -186, -96, 132, 124, 30); else if (t < 24.4) cut(-34, 78.4, -14, -86, 138, 124, 50); else if (t < 30.6) cut(22 - 4 * d(24.4, 30), 79, -6, AT.chairI.x, 106 - 6 * d(26, 28), 92, 62); else if (t < 43.6) cut(30, 83 + 2 * d(31, 43), 16, lerp(4, AT.chairI.x + 4, d(34, 36.4)), lerp(84, 104, d(34, 36.4)), lerp(60, 88, d(34, 36.4)), 56); else if (t < 54.2) cut(-70 + 3 * d(44, 54), 79.4, 6, -44, 84, 60, 58); else if (t < 60.4) cut(-54, 82, -16, -44, 88, 80, 56 - 6 * d(55, 60)); else if (t < 66) cut(-170, 119, -138, -22, 106, 86, 26); else cut(-20 - 4 * d(66, 80), 80, -10, lerp(-90, -205, d(67, 73)), 100, 88, 54 - 6 * d(74, 84));
  }
}
