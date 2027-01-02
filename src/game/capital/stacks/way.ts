import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { clockTop } from '../../../render/capital/stacks-way';
import { lampLight } from '../../../render/openkit';
import type { PlanetBody } from '../../../render/planet';
import { Kit, Signs } from '../../../render/stationkit';
import { CLOCK } from '../../../universe/capital/stacks/way';
import type { Act, Sight } from '../../field';
import { V } from '../../places/open';
import { PlotPlace, type Ctx, type PlotStead } from '../kit';
import { under, wallDown } from './under';

/** The Way Down: a clock tower up to its chin in paving, with its face at the height of a door. */
const FACE = { x: CLOCK.x, y: 0, z: CLOCK.z + CLOCK.half };
export class WayDown extends PlotPlace {
  private hands: THREE.Group[] = []; private up = false; private toll = 20; private signs = new Signs(512, 256);
  constructor(stead: PlotStead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); this.most = 16; const r = new Rng(hash32(stead.seed, 3)), k = new Kit(); this.u.uSign!.value = this.signs.tex; this.bin.push(this.signs);
    this.later(() => { clockTop(k, r, this.signs, this.lamps); lampLight(k, this.lamps, 0.012); this.mesh(k); }); this.later(() => { for (const [l, w] of [[1.7, 0.16], [2.5, 0.1]] as const) { const q = new Kit(); q.mat([0.03, 0.03, 0.035]).box(0, -0.3, 0, w, l + 0.3, 0.05); lampLight(q, [], 0.03); const g = new THREE.Group(); g.position.set(FACE.x, CLOCK.face + 2.6, FACE.z + 0.34); this.group.add(g); this.mesh(q, g, this.many()); this.hands.push(g); }
      const P: readonly [number, number, string, string, Rgb][] = [[-9, 9, 'Sexton Mabb', 'Sweeps the stairs', [0.14, 0.12, 0.1]], [13, 24, 'A woman with an umbrella', 'Waiting for the weather', [0.1, 0.16, 0.26]]]; for (const [x, z, , , cl] of P) this.add({ pos: V(x, 0, z), face: V(0, 0, 1), seed: r.seed(), cloth: cl }); for (let i = 0; i < 9; i++) { const s = this.add({ pos: V(r.range(-50, 50), 0, r.range(-4, 62)), seed: r.seed(), cloth: r.pick([[0.3, 0.1, 0.07], [0.1, 0.16, 0.24], [0.3, 0.26, 0.18]] as Rgb[]), pace: 1.3 }); this.walkers2.push(s); } this.lights(); this.clear([{ x: 0, z: 0, r: 72 }]); this.up = true; });
  }
  private walkers2: ReturnType<WayDown['add']>[] = [];
  tick(dt: number) { if (!this.up) return; const t = this.hour; if (this.hands[0]) { this.hands[0].rotation.z = -(t / 12) * Math.PI * 2; this.hands[1]!.rotation.z = -(t % 1) * Math.PI * 2; } if (this.c.room || this.far > 120) return; if ((this.toll -= dt) < 0) { this.toll = 50 + Math.random() * 40; const d = this.me.distanceTo(V(FACE.x, 0, FACE.z)); this.c.audio.chime(43, 0.5 * Math.max(0, 1 - d / 90), 4); } for (const s of this.walkers2) if (!s.goal && Math.random() < dt * 0.25) s.goal = V((Math.random() - 0.5) * 90, 0, Math.random() * 60); }
  acts(): Act[] {
    if (!this.up || this.far > 110 || this.c.room) return []; const me = this.me, out: Act[] = []; if (me.y < 3 && Math.hypot(me.x - FACE.x, me.z - FACE.z) < 6) out.push(this.act('in', FACE.x, 0, FACE.z + 0.8, 3.8, 'Open the clock and go down', () => { this.c.audio.groan(0.5); this.c.enter(under(this.c, this, 'clock'), this.site); }));
    if (Math.hypot(me.x + 9, me.z - 9) < 4 && me.y < 2) out.push(this.act('mabb', -9, 0, 9, 2.8, 'Talk to Sexton Mabb', () => this.say({ name: 'Sexton Mabb', title: 'Sweeps the stairs' }, wallDown(this.c) ? 'They come up now, in ones and twos, and stand there with their faces tipped back. I have put out a bench.' : 'It is a door, if you push on the six. There is a whole town under there, with its lamps lit. They built on top of it in one summer. I sweep the stairs. It is a good deal of stairs.', [{ label: 'Is it safe?', pick: () => this.say({ name: 'Sexton Mabb', title: 'Sweeps the stairs' }, 'The stairs are. Below that there is a river with somebody in it, two wardens with guns by a wall, and the landlady. Be civil to all four.', []) }]))); return out;
  }
  sights(): Sight[] { if (!this.up || this.far > 150 || this.c.room) return []; const me = this.me, out: Sight[] = []; if (Math.hypot(me.x - FACE.x, me.z - FACE.z) > 5) out.push({ key: `${this.site.id}door`, pos: this.seat.global(FACE.x, 5, FACE.z, V()), label: 'The way down', sub: 'Through the clock face' }); return out; }
}
export default (s: PlotStead, body: PlanetBody, c: Ctx) => new WayDown(s, body, c);
