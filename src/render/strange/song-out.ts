import * as THREE from 'three';
import { TAU, damp, mixRgb, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { Clay, Cords, MADE, Plates, Specks, TINT, makeBeat, stuff, type Beat, type Cord } from './song-look';

/** Lets the picture follow the band: quick for the light, slower for the swing, and dead still in the stop. */
export function follow(b: Beat, o: { dt: number; time: number; at: number; level: readonly number[]; on: boolean; ever: boolean }) {
  b.uT.value = o.time % 7200; b.uB.value = o.at; b.uAir.value += ((o.on ? 1 : 0) - b.uAir.value) * damp(o.on ? 9 : 4.5, o.dt);
  o.level.forEach((l, i) => { const c = b.uCh.value, s = b.uSw.value; c[i] = c[i]! + (l * (o.on ? 1 : 0.0) - c[i]!) * damp(o.on ? 16 : 5, o.dt); s[i] = s[i]! + ((o.on ? (l > 0.02 ? 0.4 + 0.6 * Math.min(1, l) : 0.12) : 0) - s[i]!) * damp(o.on ? 2.4 : 3.6, o.dt); });
}

const LOBES = 5, HALF = 2150;
/**
 * A standing wave as long as a city: strings by the thousand between two points of light, swinging in five parts, with a plate of
 * singing sand across each place where nothing moves. Metres, its own axes: it lies along x.
 */
export class Wave {
  readonly beat = makeBeat(); private group: Floating; private fx: Floating; private bin: { dispose(): void }[] = [];
  constructor(private world: World, readonly at: THREE.Vector3, readonly quat: THREE.Quaternion, tints: readonly Rgb[]) {
    this.group = new Floating(world, at); this.fx = new Floating(world, at); this.group.quaternion.copy(quat); this.fx.quaternion.copy(quat); world.scene.add(this.group); world.fx.add(this.fx);
    const r = new Rng(0x5049), cords: Cord[] = [], specks: ConstructorParameters<typeof Specks>[2][number][] = [], waist = (i: number) => 70 + 26 * (i % 3);
    // Each part has its own way of dividing the string. The strings themselves have the five lobes that can be seen from the next world along.
    const sorts: [part: number, n: number, count: number, amp: number][] = [[4, LOBES, 520, 0.52], [3, LOBES, 640, 0.92], [2, LOBES, 420, 1.2], [1, LOBES * 2, 360, 0.5], [0, LOBES * 3, 300, 0.34], [4, LOBES * 4, 160, 0.2]];
    for (const [part, n, count, amp] of sorts) for (let i = 0; i < count; i++) {
      const a = r.next() * TAU, w = waist(i) * (0.4 + 0.6 * r.next()), c = Math.cos(a), s = Math.sin(a), tw = a + r.range(-0.5, 0.5), k = Math.sqrt(r.range(0.5, 1));
      cords.push({ a: [-HALF, c * w * 0.8, s * w * 0.8], b: [HALF, Math.cos(tw) * w * 0.8, Math.sin(tw) * w * 0.8], way: [0, c, s], amp: 560 * amp * k, n, rate: r.range(0.75, 1.35) * (part === 2 ? 0.6 : 1), phase: r.next() * TAU, tint: mixRgb(tints[part]!, [1, 0.95, 0.9], r.next() * 0.16), part });
    }
    const C = new Cords(world, this.beat, cords, { seg: 110, wide: 1.1, gain: 0.27 }); this.fx.add(C.mesh); this.bin.push(C);
    const face = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), plates = Array.from({ length: LOBES + 1 }, (_, i) => ({ p: [-HALF + (2 * HALF * i) / LOBES, 0, 0] as [number, number, number], r: i === 0 || i === LOBES ? 250 : 470 - 60 * Math.abs(i - 2.5), quat: face, tint: tints[[0, 3, 4, 4, 3, 0][i]!]!, part: [0, 3, 4, 2, 1, 0][i]!, seed: 0.13 + i * 0.171 }));
    const P = new Plates(world, this.beat, plates, 0.85); this.fx.add(P.mesh); this.bin.push(P);
    for (let i = 0; i < 9000; i++) { const x = r.range(-1, 1), a = r.next() * TAU, env = Math.abs(Math.sin((x + 1) * 0.5 * Math.PI * LOBES)), d = 40 + env * 620 * r.range(0.8, 1.25) + 260 * r.next() ** 6; specks.push({ p: [x * HALF, Math.cos(a) * d, Math.sin(a) * d], s: r.range(1.2, 4.2), c: mixRgb(tints[r.int(0, 4)]!, [1, 1, 1], 0.4), part: r.int(0, 4) }); }
    const S = new Specks(world, this.beat, specks); this.fx.add(S.mesh); this.bin.push(S);
    // Something for the plates to be stretched on: hoops of black lacquer and brass, with a peg for every string that wants one.
    const k = new Clay(); for (const q of plates) k.at(q.p[0], 0, 0, () => {
      k.of({ col: [0.02, 0.018, 0.024], kind: MADE.wood }).at(0, 0, 0, () => k.turn([[q.r + 6, -24], [q.r + 34, -28], [q.r + 44, 0], [q.r + 34, 28], [q.r + 6, 24], [q.r + 2, 0], [q.r + 6, -24]], 96), 0, 0, Math.PI / 2);
      k.of({ col: [0.62, 0.4, 0.15], kind: MADE.brass }); for (const s of [-1, 1]) k.at(s * 27, 0, 0, () => k.hoop(q.r + 21, 4, 120, 8), Math.PI / 2);
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.at(0, Math.cos(a) * (q.r + 40), Math.sin(a) * (q.r + 40), () => { k.of({ col: [0.62, 0.4, 0.15], kind: MADE.brass }).turn([[0, 0], [7, 0], [7, 14], [4, 18], [4, 34], [11, 40], [12, 52], [0, 60]], 10); if (i % 3 === 0) k.of({ col: [0.02, 0.02, 0.02], glow: [q.tint[0] * 5, q.tint[1] * 5, q.tint[2] * 5], part: q.part }).at(0, 66, 0, () => k.ball(8, 10, 8)); }, 0, a, 0); }
    });
    const g = k.build(), m = stuff(world.lit, this.beat), mesh = new THREE.Mesh(g, m); this.group.add(mesh); this.bin.push(g, m);
  }
  dispose() { this.world.scene.remove(this.group); this.world.fx.remove(this.fx); for (const b of this.bin) b.dispose(); }
}
export { TINT };
