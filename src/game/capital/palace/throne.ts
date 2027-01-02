import { fools } from '../disguise';
import { gratings } from '../stacks/ways';
import * as THREE from 'three';
import { damp, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Public, StarTable, bob, emblem, thread } from '../../../render/capital/palace-kit';
import { Legion } from '../../../render/legion';
import type { PlanetBody } from '../../../render/planet';
import { K, Kit } from '../../../render/stationkit';
import { FLIGHT, TOWER } from '../../../universe/capital/palace/forms';
import { passage, watchAt, type PalaceSave } from '../../../universe/capital/palace/rules';
import type { Act, Sight } from '../../field';
import type { Soul } from '../../places/open';
import { asSite } from '../../steads/kit';
import { Sit } from '../../steads/layers/home/sit';
import { applause, ding, puff, roar, thud } from '../../strange/office/sound';
import type { Him } from '../../strange/parade/him';
import { PlotPlace, type Ctx, type PlotStead } from '../kit';
import { onReign } from '../reign';
import { Cast, away, heed, palaceOf } from './cast';
import { towerUp, tryStart, type Finale } from './finale';
import { STRUTT, aftermath, audience } from './him';
import { below, home, state } from './rooms';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GILT: Rgb = [0.5, 0.34, 0.11], INK: Rgb = [0.03, 0.029, 0.032], STONE: Rgb = [0.56, 0.52, 0.45], RED: Rgb = [0.3, 0.012, 0.016], a = V(), b = V();
/** Where the court's middle is, seen from here, and its floor. */ const COURT = { z: 190, y: 5.7 };
export const F = TOWER.FLOOR, B = TOWER.BALCONY;
/** Where the lifts start and stop, and where things are in the hall on top: his chair to the north, the window over the Mile to the south. */
export const UP = { lift: V(20, TOWER.HOUSE + 2, 21), top: V(20, F, 21), low: V(-20, TOWER.HOUSE + 2, -21), back: V(-20, F, -21), chair: V(0, F + 1.2, -15.5), spot: V(0, F, -7), table: V(0, F, 7), rule: V(5.4, F, 7), home: V(25.4, F, -14) } as const;
/** What he says to the Mile, and what it is for. */
const SPEECH: readonly string[] = ['Citizens! Look at you! No, do not look at yourselves, look at ME!', 'I have been up here for eleven minutes! It feels like a reign!', 'They ask, when will there be more room? I say, when there are fewer of THEM!', 'The line in this road is the straightest line in the galaxy! Somebody stepped on it on Tuesday! We have his shoes!', 'Chins up! Higher! I can see everybody’s chin from here! It is like a beach!'];
/** What the stand-in does with what he was given: see rooms.ts. */
export const LINES: readonly (readonly [string, string])[] = [['', ''], ['I am not him. My name is Norbert Quill. I used to make pastry. He is in the bath.', 'Nobody cheered. Then somebody at the back shouted for pastry, and it went all the way down the Mile.'], ['There is enough room. I have seen the plans. There are four hundred empty floors in this tower, and he keeps hats in them.', 'Forty thousand people looked up, all at once, and counted windows.'], ['You can go home. Everybody can just go home.', 'And they did. It took him until Thursday to get them back.']];

/** One of the lifts, which is a brass ring with no roof. */
class Lift extends Sit { going = true; stuck() { return this.going ? 'The lift is moving' : null; } }

/** The Plumb Line from the street to the roof of the world: what hangs in it, who stands about in it, and him. */
export class Throne extends PlotPlace {
  readonly S_: PalaceSave; readonly cast: Cast; readonly him: Him; readonly stand: Him; readonly table = new StarTable(3.4); readonly public: Public; readonly guards: Legion; readonly post: { x: number; y: number; z: number; ry: number }[]; finale: Finale | null = null;
  private line: THREE.Mesh; private weight = new THREE.Group(); private rope: THREE.Group = new THREE.Group(); /** How far out of true the line hangs, how hard it swings along the Mile, and how much of it has been let down. */ readonly hang = { lean: 0, swing: 0, drop: 0, t: 0, hold: false };
  private glow = { value: 1 }; private clock = { value: 0 }; private regalia: THREE.Mesh | null = null; private stall: THREE.Mesh | null = null; private car: THREE.Group; private lift: { s: Lift; t: number; up: boolean; from: V3; to: V3; secs: number; then?: () => void; mid?: (k: number) => boolean } | null = null;
  private off: () => void; private said = -1; private clap = 0; cheer = 0; private sulk = 0; private was: string | null | undefined; private souls_: Record<string, Soul> = {}; private told = 0;
  constructor(s: PlotStead, body: PlanetBody, c: Ctx) {
    super(away(s), body, c); this.S_ = palaceOf(c); this.most = 14; (this.u.uDim!.value as THREE.Color).setScalar(1);
    this.cast = new Cast(c.world, body.lit, this.group); this.him = this.cast.add(UP.chair.x, UP.chair.y, UP.chair.z + 1.7, 0); this.stand = this.cast.add(0, B.y, B.z - 2.6, 0, 1.12); this.him.root.visible = this.stand.root.visible = false;
    const u = { k: this.glow, t: this.clock }; this.line = thread(TOWER.BOB.crown - F, -6, [1, 0.5, 0.2], 0.45, u); this.rope.position.y = F; this.rope.add(this.line); this.floating.add(this.rope); this.weight.position.y = F; this.group.add(this.weight);
    this.table.points.position.set(UP.table.x, F + 1.9, UP.table.z); this.floating.add(this.table.points);
    this.public = new Public(body.lit, c.world.tex.detail, 1500, c.world.pipe.depthUniforms); this.group.add(this.public.mesh);
    this.post = [...[-1, 1].flatMap((q) => Array.from({ length: 12 }, (_, i) => ({ x: q * (7 + i * 3.3), y: TOWER.STEP, z: 76, ry: Math.PI }))), ...[-1, 1].flatMap((q) => [{ x: q * 5.4, y: F, z: -12.5, ry: Math.PI }, { x: q * 10.5, y: F, z: -12.5, ry: Math.PI }, { x: q * 4.2, y: TOWER.STEP, z: 49, ry: Math.PI }])];
    this.guards = new Legion(c.world, this.group, { cohorts: [], sentries: this.post, round: null }, new THREE.Vector4(0, 0, 0, 0), [1, 0.95, 0.9]); this.car = new THREE.Group(); this.build(); towerUp(this); this.off = onReign(() => { this.told = 0; }); this.hang.lean = this.S_.wedge ? 1 : 0;
  }
  get site_() { return asSite(this.stead); } /** Who is in the line for the balcony. */ get queue_() { return Object.entries(this.souls_).filter(([k]) => k !== 'top').map(([, v]) => v); } /** How the weight is hanging. */ get swingAt() { return this.weight.rotation; } readonly does: PlotPlace['act'] = (...a) => this.act(...a); face(x: number, z: number) { const w = this.c.walker; if (w) w.turnTo(this.seat.global(x, this.me.y, z, V()).sub(w.pos).normalize(), 0); }

  // ---- Building
  private build() {
    const w = new Kit(); this.later(() => { bob(w); const m = this.mesh(w, this.weight); m.position.y = TOWER.BOB.tip - F; m.frustumCulled = false; });
    this.later(() => { const k = new Kit(); k.mat(GILT, K.metal).lathe([[0, -0.12], [1.5, -0.12], [1.5, 0], [0, 0]], 24); for (let i = 0; i < 10; i++) { const q = (i / 10) * 6.2832; k.rod([Math.cos(q) * 1.42, 0, Math.sin(q) * 1.42], [Math.cos(q) * 1.42, 1.05, Math.sin(q) * 1.42], 0.022, 5); } k.at(0, 1.05, 0, () => k.lathe([[1.39, 0], [1.46, 0.03], [1.39, 0.06]], 24)); k.glow([1, 0.7, 0.4], 2).lathe([[1.5, -0.1], [1.53, -0.06], [1.5, -0.02]], 24); this.mesh(k, this.car); this.car.visible = false; this.group.add(this.car); });
    const k = new Kit(), L = this.lamps, S = this.S, lamp = (x: number, y: number, z: number, p = 7, r = 14, c: Rgb = [1, 0.72, 0.42]) => L.push({ x, y, z, c, p, r });
    this.later(() => this.hall(k, lamp)); this.later(() => this.street(k, lamp)); void S; this.finish(k, 0.02);
    this.later(() => { // What is his, and goes when he does.
      const r = new Kit(); for (const q of [-1, 1]) { r.mat(RED, K.leaf).quad([q * 17.5 - 1.9, 8, TOWER.FRONT - 0.35], [q * 17.5 + 1.9, 8, TOWER.FRONT - 0.35], [q * 17.5 + 1.9, 33, TOWER.FRONT - 0.35], [q * 17.5 - 1.9, 33, TOWER.FRONT - 0.35]); } emblem(r, 0, 28, TOWER.FRONT - 0.1, 5.4, 1.6); emblem(r, 0, F + 14.6, -TOWER.HZ + 0.9, 3.3, 1.2);
      r.at(0, F + 0.03, -7, () => { r.mat(GILT, K.metal).lathe([[0.62, 0], [0.7, 0.015]], 32); }); this.regalia = this.mesh(r); this.regalia.visible = this.reign.his;
      const t = new Kit(); t.mat([0.3, 0.2, 0.12], K.leaf).box(0, 0, 0, 3.4, 0.9, 0.9, 0.03); for (const q of [-1, 1]) t.rod([q * 1.6, 0.9, -0.4], [q * 1.6, 2.7, -0.4], 0.05, 6); t.mat([0.24, 0.3, 0.33], K.leaf).quad([-1.9, 2.6, 0.7], [1.9, 2.6, 0.7], [1.9, 2.95, -0.6], [-1.9, 2.95, -0.6]); t.quad([-1.9, 2.95, -0.6], [1.9, 2.95, -0.6], [1.9, 2.6, 0.7], [-1.9, 2.6, 0.7]);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) t.mat([[0.5, 0.44, 0.32], [0.2, 0.3, 0.36], [0.42, 0.18, 0.1]][j] as Rgb, K.leaf).at(-1.1 + j * 1.1, 2.3 - i * 0.14, -0.36, () => t.box(0, 0, 0, 0.9, 0.02, 0.1), 0, 0.5, (j === 1 ? 0.04 : -0.03) * ((i % 3) - 1)); this.stall = this.mesh(t); this.stall.position.set(30, TOWER.STEP, 66); this.stall.visible = false;
    });
    this.later(() => this.folk()); this.later(() => this.dress());
  }
  /** The hall on top: glass all round, one chair, one table, and a great deal of floor to walk across while somebody watches. */
  private hall(k: Kit, lamp: (x: number, y: number, z: number, p?: number, r?: number, c?: Rgb) => void) {
    const S = this.S, hx = TOWER.HX + 2, hz = TOWER.HZ + 1, H = TOWER.ROOF - F; /* Honed, not polished: under a whole sky a shine comes out in patches. */ k.mat([0.062, 0.058, 0.062], K.leaf).sheet([-hx, F + 0.02, hz], [hx * 2, 0, 0], [0, 0, -hz * 2], 2); k.mat([0.3, 0.2, 0.07], K.leaf); for (let x = 6; x < hx; x += 4.5) for (const q of [-1, 1]) k.quad([q * x - 0.04, F + 0.028, hz], [q * x + 0.04, F + 0.028, hz], [q * x + 0.04, F + 0.028, -hz], [q * x - 0.04, F + 0.028, -hz]); S.slab({ x: 0, z: 0, r: 0, hx: hx + 3, hz: hz + 4, y: F + 0.02 }); S.lid({ x: 0, z: 0, r: 0, hx: 60, hz: 30, y: TOWER.ROOF });
    // Pale strips to the chair, and across the room to the window.
    k.mat([0.42, 0.39, 0.34], K.tile); k.sheet([-1.5, F + 0.035, hz - 1], [3, 0, 0], [0, 0, -2 * hz + 11], 2); k.mat(GILT, K.metal); for (const q of [-1, 1]) k.box(q * 1.62, F + 0.02, 5, 0.08, 0.02, 2 * hz - 12);
    for (const q of [-1, 1]) { // Mullions and a low sill, north and south; the walls of the two arms, east and west.
      for (let i = 0; i <= 9; i++) { k.mat(INK, K.metal).box(-hx + (i * hx * 2) / 9, F, q * hz, 0.22, H, 0.5); } k.mat(GILT, K.metal).box(0, F + 6.4, q * hz, hx * 2, 0.14, 0.3); if (q < 0) { k.box(0, F, q * hz, hx * 2, 0.5, 0.6, 0.05); S.box({ x: 0, z: q * hz, r: 0, hx, hz: 0.3, y0: F, y1: F + H }); } else for (const e of [-1, 1]) { const w = (hx - 1.8) / 2, x = e * (1.8 + w); k.box(x, F, q * hz, w * 2, 0.5, 0.6, 0.05); S.box({ x, z: q * hz, r: 0, hx: w, hz: 0.3, y0: F, y1: F + H }); }
      k.mat(STONE, K.wall).box(q * (hx + 0.3), F, 0, 0.6, H, hz * 2, 0.02); S.box({ x: q * (hx + 0.3), z: 0, r: 0, hx: 0.4, hz, y0: F, y1: F + H }); k.mat(INK, K.metal); for (let i = 0; i < 7; i++) k.box(q * (hx - 0.2), F, -hz + 3.4 + i * 7.4, 0.5, H, 0.8, 0.04); k.glow([1, 0.66, 0.36], 1.7); for (let i = 0; i < 6; i++) k.box(q * (hx - 0.05), F + 2.4, -hz + 7.1 + i * 7.4, 0.1, 9, 0.16); for (let i = 0; i < 3; i++) lamp(q * (hx - 2), F + 6, -14 + i * 14, 11, 17);
    }
    // Out through the glass on the south side, a step longer than anybody needs, with the Mile under it.
    { const z1 = hz + 9.5, m = (hz + z1) / 2; k.mat([0.42, 0.39, 0.34], K.tile).box(0, F - 0.5, m, 3.2, 0.52, z1 - hz, 0.04); S.slab({ x: 0, z: m, r: 0, hx: 1.6, hz: (z1 - hz) / 2 + 0.4, y: F + 0.02 }); k.mat(GILT, K.metal); const bar = (x0: number, z0: number, x2: number, z2: number) => { k.bar([x0, F + 0.95, z0], [x2, F + 0.95, z2], 0.07, 0.05); k.rod([x0, F + 0.5, z0], [x2, F + 0.5, z2], 0.018, 5); const n = Math.max(2, Math.round(Math.hypot(x2 - x0, z2 - z0) / 1.1)); for (let i = 0; i <= n; i++) k.rod([x0 + ((x2 - x0) * i) / n, F, z0 + ((z2 - z0) * i) / n], [x0 + ((x2 - x0) * i) / n, F + 0.95, z0 + ((z2 - z0) * i) / n], 0.025, 5); }; for (const e of [-1, 1]) { bar(e * 1.5, hz, e * 1.5, z1 - 0.1); S.box({ x: e * 1.6, z: m, r: 0, hx: 0.12, hz: (z1 - hz) / 2, y0: F, y1: F + 1.1 }); } bar(-1.5, z1 - 0.1, 1.5, z1 - 0.1); S.box({ x: 0, z: z1, r: 0, hx: 1.7, hz: 0.14, y0: F, y1: F + 1.1 }); k.glow([1, 0.7, 0.4], 3).box(0, F - 0.3, z1 + 0.02, 3.2, 0.08, 0.06); }
    k.mat([0.1, 0.095, 0.1], K.wall).sheet([-hx, F + H - 0.05, -hz], [hx * 2, 0, 0], [0, 0, hz * 2], 3); k.mat(INK, K.metal); for (let i = 0; i < 7; i++) k.box(-hx + 3 + i * 8.7, F + H - 1.1, 0, 0.5, 1, hz * 2, 0.04);
    // A hundred small weights on lines, over the strip: all of them dead still.
    for (let i = 0; i < 9; i++) for (const q of [-1, 1]) { const z = -16 + i * 4.6, y = F + 6.5; k.mat(INK, K.metal).rod([q * 3.6, y + 0.6, z], [q * 3.6, F + H - 1, z], 0.012, 4); k.mat(GILT, K.metal).at(q * 3.6, y, z, () => k.lathe([[0.01, 0], [0.16, 0.42], [0.13, 0.56], [0.03, 0.62]], 12)); k.glow([1, 0.72, 0.4], 5).ball(q * 3.6, y + 0.72, z, 0.07, 8); if (i % 2) lamp(q * 3.6, y, z, 5, 11); }
    // The chair: a back nine metres high, and a seat nobody has ever been comfortable in.
    const c = UP.chair; for (let i = 0; i < 4; i++) { const y = F + i * 0.3, h = 5 - i * 0.55; k.mat(i % 2 ? STONE : [0.4, 0.37, 0.32], K.tile).box(0, y, c.z + 0.6, h * 2, 0.3, h * 1.5, 0.02); S.box({ x: 0, z: c.z + 0.6, r: 0, hx: h, hz: h * 0.75, y0: y, y1: y + 0.3, top: true }); }
    k.mat(INK, K.metal).box(0, c.y, c.z - 1, 2.2, 9, 0.35, 0.03); k.mat(GILT, K.metal); for (const q of [-1, 1]) { k.box(q * 1.16, c.y, c.z - 1, 0.1, 9.3, 0.45); k.mat(INK, K.metal).box(q * 0.72, c.y + 0.5, c.z - 0.35, 0.16, 0.62, 1.2, 0.02); k.mat(GILT, K.metal); } k.mat(RED, K.leaf).box(0, c.y + 0.42, c.z - 0.4, 1.24, 0.1, 1, 0.02); k.mat(INK, K.metal).box(0, c.y, c.z - 0.4, 1.2, 0.42, 1, 0.02); S.box({ x: 0, z: c.z - 0.6, r: 0, hx: 1.2, hz: 0.75, y0: c.y, y1: c.y + 9 }); lamp(0, F + 9, c.z + 5, 16, 18);
    // The table with the galaxy over it, and the long rule that lies across it.
    const t = UP.table; k.at(0, F, t.z, () => { k.mat(INK, K.metal).lathe([[0.9, 0], [0.7, 0.3], [0.7, 0.8], [3.9, 1.0], [4, 1.12], [0, 1.12]], 40); k.mat(GILT, K.metal).lathe([[4, 1.02], [4.06, 1.07], [4, 1.13]], 40); }); S.box({ x: 0, z: t.z, r: 0, hx: 3.6, hz: 3.6, y0: F, y1: F + 1.1 }); S.box({ x: 0, z: t.z, r: 0.785, hx: 3.6, hz: 3.6, y0: F, y1: F + 1.1 });
    // A door in the east wall for him, and only for him. It has a cat flap.
    k.mat(INK, K.metal).box(hx - 0.1, F, UP.home.z, 0.3, 3, 1.9, 0.02); k.mat([0.3, 0.19, 0.1], K.leaf).box(hx - 0.25, F, UP.home.z, 0.1, 2.7, 1.5); k.mat(GILT, K.metal).ball(hx - 0.35, F + 1.1, UP.home.z + 0.55, 0.06, 8); for (const p of [UP.top, UP.back]) { k.at(p.x, F + 0.03, p.z, () => { k.mat(GILT, K.metal).lathe([[1.5, 0], [1.62, 0.02]], 28); }); }
    // And on the roof of the house, far below, the two landings the lifts go from.
    for (const p of [UP.lift, UP.low]) { const y = p.y; k.at(p.x, y, p.z, () => { k.mat([0.3, 0.28, 0.25], K.tile).lathe([[2.4, 0], [2.2, 0.05], [0, 0.05]], 28); k.mat(GILT, K.metal).lathe([[1.5, 0.05], [1.62, 0.08]], 28); for (const q of [-1, 1]) { k.rod([q * 2.2, 0, 0], [q * 2.2, 2.6, 0], 0.06, 6); k.glow([1, 0.7, 0.4], 4).ball(q * 2.2, 2.7, 0, 0.14, 10); k.mat(GILT, K.metal); } }); lamp(p.x, y + 2.6, p.z, 8, 13); }
  }
  /** The front of the house: doors, rails, and the balcony. */
  private street(k: Kit, lamp: (x: number, y: number, z: number, p?: number, r?: number, c?: Rgb) => void) {
    const S = this.S, y = TOWER.STEP, z = 39.3; for (const x of [-9.6, 0, 9.6]) { k.mat([0.06, 0.05, 0.045], K.metal).box(x, y, z + 0.1, 5.2, 8.8, 0.5, 0.05); k.glow([1, 0.72, 0.42], x ? 0.9 : 1.6).box(x, y + 0.2, z + 0.34, 3.8, 7.8, 0.1); k.mat([0.2, 0.11, 0.05], K.leaf); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) k.box(x + q * 0.98, y + 0.3 + i * 1.9, z + 0.42, 1.7, 1.7, 0.08, 0.02); lamp(x, y + 6, z + 5, 9, 15); }
    // The balcony: doors with red curtains, a parapet one can lean on, and the box he stands on, which is not mentioned.
    const Y = B.y, fz = TOWER.FRONT - 1; k.mat([0.05, 0.045, 0.045], K.metal).box(0, Y, 40.1, 6, 9.4, 0.4, 0.04); k.glow([1, 0.5, 0.25], 1.1).box(0, Y + 0.1, 40.4, 5, 8.6, 0.06); k.mat(RED, K.leaf); for (const q of [-1, 1]) for (let i = 0; i < 5; i++) k.box(q * (1.1 + i * 0.36), Y + 0.1, 40.5 + (i % 2) * 0.1, 0.34, 8.5, 0.12, 0.04); void fz;
    k.mat(STONE, K.wall); k.box(0, Y, B.z - 0.3, B.hx * 2, 0.16, 0.5); k.box(0, Y + 0.95, B.z - 0.3, B.hx * 2, 0.18, 0.6, 0.03); for (let i = 0; i <= 22; i++) k.at(-B.hx + 0.3 + i * ((B.hx * 2 - 0.6) / 22), Y + 0.16, B.z - 0.3, () => k.box(0, 0, 0, 0.16, 0.8, 0.16, 0.03)); for (const q of [-1, 1]) { k.box(q * (B.hx - 0.3), Y, 46, 0.5, 1.13, 11.6, 0.03); S.box({ x: q * (B.hx - 0.3), z: 46, r: 0, hx: 0.3, hz: 6, y0: Y, y1: Y + 1.15 }); } S.box({ x: 0, z: B.z - 0.3, r: 0, hx: B.hx, hz: 0.3, y0: Y, y1: Y + 1.15 }); S.slab({ x: 0, z: 46, r: 0, hx: B.hx, hz: 6, y: Y + 0.01 }); k.mat([0.3, 0.2, 0.1], K.leaf).box(0, Y, B.z - 2.6, 1.1, 0.3, 0.9, 0.02); for (const q of [-1, 1]) lamp(q * 6, Y + 4, 47, 12, 15);
    // At the foot, lights that go up the stone, and on the left the small door that things are delivered to.
    for (const q of [-1, 1]) { k.mat(INK, K.metal).box(q * 50, y, 54.5, 3, 0.6, 1.2, 0.05); k.glow([1, 0.8, 0.5], 7).box(q * 50, y + 0.6, 54.5, 2.6, 0.05, 0.8); lamp(q * 50, y + 3, 56, 14, 22); } k.mat([0.09, 0.085, 0.09], K.metal).box(-81, y, -20, 1.4, 3.6, 3.2, 0.03); k.mat([0.22, 0.2, 0.17], K.metal).box(-81.72, y + 0.05, -20, 0.1, 2.7, 1.9, 0.02); k.glow([1, 0.75, 0.45], 4).box(-81.8, y + 3, -20, 0.1, 0.16, 1.2); lamp(-84, y + 3, -20, 7, 12); S.box({ x: -81, z: -20, r: 0, hx: 0.7, hz: 1.6, y0: y, y1: y + 3.6 });
    for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { const X = q * 3, zz = 52 + i * 7; k.mat(GILT, K.metal).at(X, y, zz, () => k.lathe([[0.18, 0], [0.16, 0.04], [0.03, 0.08], [0.03, 0.95], [0.05, 1]], 8)); if (i) { k.mat(RED, K.leaf); let p: [number, number, number] = [X, y + 0.92, zz - 7]; for (let j = 1; j <= 7; j++) { const n: [number, number, number] = [X, y + 0.92 - Math.sin((j / 7) * Math.PI) * 0.32, zz - 7 + j]; k.rod(p, n, 0.03, 4); p = n; } } }
  }
  private folk() {
    const y = TOWER.STEP, one = (id: string, x: number, Y: number, z: number, o: Partial<Soul> = {}) => { this.souls_[id] = this.add({ pos: V(x, Y, z), seed: 900 + Object.keys(this.souls_).length * 77, ...o }); };
    one('usher', 6.4, y, 46, { cloth: [0.3, 0.27, 0.2], trim: RED, face: V(0, 0, 1) }); one('list', 17.4, UP.lift.y + 0.05, 18, { cloth: INK, trim: GILT, face: V(0, 0, 1), hat: 1 }); one('top', 16.6, F + 0.03, 19, { cloth: INK, trim: GILT, face: V(0, 0, -1), hat: 1 });
    const r = new Rng(77); for (let i = 0; i < 7; i++) one(`q${i}`, -1 + (i % 2) * 1.4, y, 58 + i * 2.1, { cloth: [r.range(0.05, 0.35), r.range(0.05, 0.25), r.range(0.05, 0.25)], face: V(0, 0, -1) });
  }

  // ---- What it looks like, going by how things stand
  /** Called when anything changes that shows from outside. */
  dress() {
    const R = this.reign, end = R.end, his = R.his, on = !!this.finale; this.was = end; if (this.regalia) this.regalia.visible = his; if (this.stall) this.stall.visible = end === 'free' && this.S_.fate === 'blinds'; if (on) return;
    const H = this.him.root; H.visible = true; this.him.cap.visible = his; if (end === 'free') { H.position.set(30, TOWER.STEP, 64.7); if (this.S_.fate === 'blinds') H.position.z = 65; H.rotation.y = 0; this.him.bearing = 'lost'; } else if (end === 'usurped') { H.position.set(4.6, F, -13); this.him.bearing = 'lost'; } else { H.position.copy(UP.chair).add(V(0, 0, 1.7)); this.him.bearing = 'proud'; }
    for (let i = 0; i < this.guards.list.length; i++) { const g = this.guards.list[i]!, p = this.post[i]!; g.x = p.x; g.z = p.z; g.ry = p.ry; g.y = end === 'free' ? -400 : p.y; } this.guards.revive();
    const r = new Rng(0x9a1ace), L: [number, number, number, number][] = [], put = (x: number, z: number, t: number) => L.push([x, this.yard(z), z, t]);
    if (end === 'straight') for (let i = 0; i < 1040; i++) put(((i % 26) - 12.5) * 2.1, 102 + Math.floor(i / 26) * 3, Math.PI); else if (end === 'free') for (let i = 0; i < 620; i++) { const g = Math.floor(i / 5) * 0.7, t = r.range(0, 6.28); put(Math.sin(g * 9.1) * r.range(6, 40) + Math.cos(t) * 1.3, 104 + ((g * 13.7) % 132) + Math.sin(t) * 1.3, t + Math.PI); } else for (let i = 0; i < Math.round(60 + 340 * (R.grip('palace') / 100)); i++) { const x = r.range(-38, 38); if (Math.abs(x) < 4) continue; put(x, 106 + r.next() ** 1.5 * 74, Math.PI + r.range(-0.16, 0.16)); }
    this.public.place(L, 5, end === 'straight'); this.public.mesh.visible = true; this.public.mesh.position.set(0, 0, 0);
  }

  /** How high one stands at the foot of the tower, `z` down the Mile: his platform, the street, the steps up to the court, and the court. */
  yard(z: number) { const Z = z - COURT.z; return z < 77.5 ? TOWER.STEP : z < 83.5 ? TOWER.STEP - Math.ceil((z - 77.5) / 0.5) * 0.3 : Math.max(Z > -FLIGHT.from ? COURT.y : COURT.y - Math.ceil((-Z - FLIGHT.from) / FLIGHT.run) * FLIGHT.rise, this.ground(0, Math.round(Math.min(z, 110) * 2) / 2)); }

  // ---- Getting about in it
  /** Puts the player on their feet somewhere in the patch. */
  put(x: number, y: number, z: number, tx: number, tz: number, up = 0) { const w = this.c.walker; if (!w) return; w.pos.copy(this.seat.global(x, y, z, V())); w.vel.set(0, 0, 0); w.turnTo(this.seat.global(tx, y, tz, V()).sub(w.pos).normalize(), up); }
  /** Up the gap or down it, standing in a brass ring with no roof. `mid` is asked all the way, from 0 to 1, whether it may go on. */
  ride(from: V3, to: V3, o: { secs?: number; then?: () => void; mid?: (k: number) => boolean } = {}) {
    if (this.lift || !this.c.walker) return; const at = this.seat.global(from.x, from.y + 0.05, from.z, V()), s = new Lift(this.body, { at, face: this.seat.global(from.x * 0.2, from.y, from.z + 30, V()).sub(at), off: this.seat.global(to.x, to.y + 0.06, to.z, V()), name: 'The lift', parting: 'Step out', stand: true, eyes: true, eye: 1.64, fov: () => 68, gone: () => { const l = this.lift; this.lift = null; if (l?.t !== undefined && l.t >= 1) l.then?.(); } });
    this.lift = { s, t: 0, up: to.y > from.y, from: from.clone(), to: to.clone(), secs: o.secs ?? 17, then: o.then, mid: o.mid }; if (!this.c.ride(s)) { this.lift = null; this.put(to.x, to.y + 0.1, to.z, 0, 0); o.then?.(); return; } ding(this.d); puff(this.d, 300, 0.5, 2.4, 0, 'lowpass', 700);
  }
  get riding() { return !!this.lift; }
  get d() { return this.c.audio.desk; }
  private lifting(dt: number) {
    const l = this.lift; this.car.visible = !!l; if (!l) return; if (l.t < 1 && !this.c.talk.isOpen && (l.mid?.(l.t) ?? true)) l.t = Math.min(1, l.t + dt / l.secs); const e = smoothstep(0, 1, l.t); a.lerpVectors(l.from, l.to, e); this.car.position.copy(a); this.seat.global(a.x, a.y + 0.05, a.z, l.s.o.at); l.s.pos.copy(l.s.o.at);
    if (Math.floor(e * 9) !== Math.floor(smoothstep(0, 1, Math.max(0, l.t - dt / l.secs)) * 9)) puff(this.d, 700, 0.12, 0.5); if (l.t >= 1) { l.s.going = false; ding(this.d); this.c.dismount(); }
  }

  // ---- Every frame
  tick(dt: number) {
    const c = this.c, R = this.reign, t = c.time, end = R.end, W = watchAt(t), hang = this.hang; this.clock.value = t % 3600; const day = this.body.sunDir.dot(b.copy(this.stead.dir).applyQuaternion(this.body.quat)), night = smoothstep(0.25, -0.12, day); this.glow.value = 0.35 + 0.75 * night;
    if (this.was !== undefined && this.was !== end && !this.finale) this.dress(); if (!this.told) { this.told = 1; if (this.was !== undefined && !this.finale) this.dress(); }
    if (this.regalia && end && !R.his) this.regalia.visible = false; /* The moment that it is over, not once everybody has gone home. */
    // The one honest thing in the building: it hangs straight, whatever the building does.
    hang.lean += ((this.S_.wedge && end !== 'straight' ? 1 : 0) - hang.lean) * damp(0.5, dt); if (!hang.hold) hang.swing += ((end === 'free' ? 1 : 0) - hang.swing) * damp(0.2, dt); hang.t += dt; for (const g of [this.weight, this.rope]) { g.rotation.z = -0.0043 * hang.lean + 0.0002 * Math.sin(t * 0.31); g.rotation.x = 0.0155 * hang.swing * Math.sin(hang.t * 0.24); } this.weight.position.y = this.rope.position.y = F - hang.drop; this.line.visible = hang.drop < 1;
    this.table.update(t, 0.55 + 0.5 * night); this.table.points.visible = this.me.y > F - 300 || this.far > 400;
    const key = 0.12 + 0.95 * Math.max(0, day); this.guards.key(key, key * 0.97, key * 0.93); this.seat.local(c.cam, a); this.public.mesh.visible = this.far < 900 && this.me.y < 900; if (this.far < 700) { b.copy(this.me); this.guards.update(t, b); }
    tryStart(this); this.lifting(dt); if (this.finale) { this.finale.update(dt); this.cast.update(dt, t); this.public.mood(t, this.cheer, this.finale?.walking ?? 0); return; }
    // The balcony, at its hours. It is not always him, and as a rule it is never him.
    const sp = R.his && end !== 'straight' ? W.speech : -1, B_ = this.stand, out = sp >= 0; B_.root.visible = out && this.far < 1500; if (out) { B_.root.position.set(0, B.y + 0.3, B.z - 2.6 - 3.4 * (1 - smoothstep(0, 3, sp)) - 3.4 * smoothstep(58, 61, sp)); B_.root.position.y = B.y + (B_.root.position.z > B.z - 3.1 ? 0.3 : 0); B_.bearing = sp > 2 && sp < 58 ? 'speak' : 'proud'; B_.wind = 0.45; const n = Math.floor(sp / 11.5); if (n !== this.said && sp > 2 && n < 5) { this.said = n; this.speak(n, sp); } } else this.said = -1;
    this.clap = Math.max(0, this.clap - dt); const want = end === 'straight' ? 0 : end === 'free' ? 0.12 : out ? (this.clap > 0 ? 1 : 0.25) : 0.02; this.cheer += (want - this.cheer) * damp(1.6, dt); this.public.mood(t, this.cheer);
    // Himself. He stands at the window, he comes back, and he looks round when somebody is there.
    if (this.me.y > F - 40 || end === 'free') { const H = this.him, r = H.root, d = Math.hypot(this.me.x - r.position.x, this.me.z - r.position.z); if (c.talk.isOpen && this.sulk <= 0) { H.talking = 0.2; } if (end === 'free') { heed(H, d < 12 ? this.me.x : r.position.x, d < 12 ? this.me.z : 200, damp(2, dt)); } else if (d < 26) heed(H, this.me.x, this.me.z, damp(3, dt)); this.sulk -= dt; }
    this.cast.update(dt, t);
  }
  private speak(n: number, sp: number) {
    const c = this.c, S = this.S_; if (this.far > 420 || this.me.y > 300) return; const own = S.line > 0 && S.line < 4 && n === 2 ? LINES[S.line]! : null, say = own ? own[0] : SPEECH[(n + Math.floor(c.time / 240)) % SPEECH.length]!; c.shout(STRUTT.name, say); this.stand.talking = 6; void sp;
    if (own) { S.line += 10; c.keep(); const k = this.reign.do('palace.understudy'); this.reign.sway('palace', k > 1 ? -6 : -16, 'The Paramount said something true from his own balcony.'); this.clap = 0; setTimeoutSafe(this, 5, () => { c.announce('That was not the Paramount', own[1], 6); c.deals.earn(k > 1 ? 150 : 600); applause(this.d, 4); this.clap = 8; }); return; } this.clap = 5; roar(this.d, 0.25); applause(this.d, 2.5);
  }
  readonly soonest: { t: number; f: () => void }[] = [];
  override update(dt: number, c: Ctx) { for (let i = this.soonest.length; i--;) { const q = this.soonest[i]!; if ((q.t -= dt) <= 0) { this.soonest.splice(i, 1); q.f(); } } super.update(dt, c); }

  // ---- What one can do
  private go(make: (c: Ctx, T: Throne) => Parameters<Ctx['enter']>[0]) { this.c.enter(make(this.c, this), this.site); }
  /** Out of a room, and then somewhere in the tower. */
  from(f: () => void) { this.c.leave(); this.soonest.push({ t: 0.05, f }); }
  tour() { this.go(state); } under() { this.go(below); }
  acts(feet: V3): Act[] {
    if (this.far > 130) return []; const l = this.seat.local(feet, a), x = l.x, y = l.y, z = l.z, out: Act[] = [], R = this.reign, end = R.end; if (this.finale) return this.finale.acts(l); out.push(...gratings(this, 'palace', { label: 'Go in by the coal hatch, to the kitchens', do: () => this.under() })); const near = (p: V3, r: number) => Math.hypot(p.x - x, p.z - z) < r && Math.abs(p.y - y) < 3;
    if (y < 8) {
      if (Math.abs(x) < 16 && z > 36 && z < 46) out.push(this.act('tour', Math.round(x / 9.6) * 9.6, TOWER.STEP, 40.6, 4, end === 'straight' ? 'Go in' : 'Go in, on the tour', () => this.tour()));
      if (x < -76 && Math.abs(z + 20) < 8) out.push(this.act('back', -82.4, TOWER.STEP, -20, 3.4, 'Go in by the kitchen door', () => this.kitchen()));
      const u = this.souls_; if (u.usher && near(u.usher.pos, 2.6)) out.push(this.act('usher', u.usher.pos.x, y, u.usher.pos.z, 2.6, 'Talk to the usher', () => this.usher())); for (let i = 0; i < 7; i++) { const q = u[`q${i}`]; if (q && near(q.pos, 2)) { out.push(this.act(`q${i}`, q.pos.x, y, q.pos.z, 2, 'Talk', () => this.queue(i, q))); break; } }
      if (end === 'free' && near(this.him.root.position, 4)) out.push(this.act('cass', this.him.root.position.x, y, this.him.root.position.z, 4, 'Talk to Cassius Strutt', () => aftermath(this.room(false))));
    } else if (y < F - 100) { if (near(UP.lift, 3.4)) out.push(this.act('up', UP.lift.x, y, UP.lift.z, 3.2, 'Take the lift up', () => this.ascend())); if (near(UP.low, 3.4)) out.push(this.act('up2', UP.low.x, y, UP.low.z, 3.2, 'Take the service lift up', () => this.ride(UP.low, UP.back))); if (near(UP.lift, 12)) out.push(this.act('down', 14, y, 14, 3, 'Go down through the house', () => this.put(0, TOWER.STEP + 0.1, 44, 0, 90))); }
    else {
      if (near(UP.top, 2.6)) out.push(this.act('dn', UP.top.x, y, UP.top.z, 2.4, 'Take the lift down', () => this.descend())); if (near(UP.back, 2.6)) out.push(this.act('dn2', UP.back.x, y, UP.back.z, 2.4, 'Take the service lift down', () => this.ride(UP.back, UP.low, { then: () => this.put(-79, TOWER.STEP + 0.1, -14, -90, 0) }))); if (near(UP.home, 3.2)) out.push(this.act('home', UP.home.x + 1.4, y, UP.home.z, 3.2, end === 'free' || end === 'usurped' ? 'Look at his rooms' : 'Slip through his private door', () => this.go(home)));
      if (end !== 'free' && near(this.him.root.position, 6.5)) out.push(this.act('him', this.him.root.position.x, y, this.him.root.position.z, 6.5, end === 'usurped' ? 'Talk to your adviser on blinds' : 'Speak to the Paramount', () => this.meet()));
      if ((end === 'free' || end === 'usurped') && Math.hypot(x, z - UP.chair.z - 1) < 3.4) out.push(this.act('sit', 0, y, UP.chair.z + 0.8, 3.4, 'Sit in the chair', () => this.sit())); if (z > 32.5 || (z < -21 && Math.abs(x) < 15)) out.push(this.act('look', x, y, z, 2, z > 0 ? 'Lean on the rail' : 'Look north', () => this.view(x, z)));
    } return out;
  }
  sights(feet: V3): Sight[] { if (this.far > 420 || this.c.room) return []; const l = this.seat.local(feet, b), s = (key: string, x: number, y: number, z: number, label: string, sub: string) => ({ key: `palace${key}`, pos: this.seat.global(x, y, z, V()), label, sub }); if (this.finale) return this.finale.sights(); if (l.y > 200) return []; const o: Sight[] = []; if (l.y < 8 && this.far < 200 && l.z > 46) o.push(s('tour', 0, 8, 41, 'The palace', 'Tours go in here')); if (l.y < 8 && l.x < -50) o.push(s('back', -83, 5.6, -20, 'Kitchen door', 'Deliveries')); return o; }
  private kitchen() { const S = this.S_, R = this.reign; if (S.key || R.end || S.coat || fools(this.c, 1)) { if (S.coat && !S.key) this.c.say('They look at the coat and not at you', 'Nobody stops the guard at the kitchen door.'); return this.under(); } this.say({ name: 'Somebody behind the door', title: 'Kitchens', at: null }, 'Deliveries? Carrots? If it is carrots they have to be the straight ones. If it is not carrots, who is it?', [{ label: 'Say it is carrots', note: 'They will look', pick: () => { this.c.talk.close(); const h = this.hour; if (h < 6 || h > 20 || this.S_.met % 2) { this.c.say('A hand comes out, feels for carrots and lets you in'); this.under(); } else this.say({ name: 'Somebody behind the door', title: 'Kitchens' }, 'These are not carrots. This is a person. Come back after dark, when it is Ivo on the door. Ivo has never been sure what a carrot is.', []); } }, { label: 'Say that you have heard about the soup', note: 'There is no soup. Soup is against the law.', pick: () => { this.c.talk.close(); this.c.say('A long silence, and then a bolt is drawn'); this.under(); } }]); }
  private usher() {
    const u = { name: 'Percival Stroud', title: 'Usher, Balcony Side', at: this.souls_.usher!.pos }, W = watchAt(this.c.time), R = this.reign, his = R.his; this.c.audio.blip(); if (R.end === 'straight') return this.say(u, 'Good day. Everything is as it should be. I have been asked not to say anything else, and there is nobody left to ask who by.', []); if (!his) return this.say(u, R.end === 'free' ? 'In you go, it is open. There is no line. I have been telling people there is no line, and they have formed one to hear it.' : 'In you go. It is your house. I have kept the rope up, people feel lost without it.', []);
    this.say(u, `Keep to the right of the rope. Tours go in when you like. He comes out on the balcony ${W.speech >= 0 ? 'now. That is him. Chins up' : `in about ${Math.max(1, Math.round(W.until / 60))} ${W.until < 90 ? 'minute' : 'minutes'}`}.`, [{ label: 'How do I get to see him?', pick: () => this.say(u, 'There is a lift at the end of the tour. There is a man with a list at the lift. Get on the list: the Ministry of Angles stamps people, and the guard can go up because nobody looks at the guard. Or he asks for you, which he has done twice. One of them was a dog.', []) }, { label: 'What are they queuing for?', pick: () => this.say(u, 'To stand under the balcony. You stand for a minute and you look up, and you are given a card to say that you were moved. Some of them do it every day. It is warm by the wall.', []) }]);
  }
  private queue(i: number, q: Soul) { const end = this.reign.end, L = end === 'free' ? ['I come and stand here anyway. It is a good queue. We have got to know each other.', 'They let me in, and I sat in his chair. It is a dreadful chair.', 'My cousin is up there on the weight. You buy a ticket. It goes ever so far.'] : end === 'straight' ? ['I am perfectly all right.', 'It is very tidy now. Have you noticed how tidy it is?', 'I had a brother. I am sure that I had.'] : this.S_.wedge ? ['Does that look straight to you? Do not point. Do not look where I am looking.', 'My eyes have gone. That is what it is. I have told my wife that it is my eyes.', 'It is a shade to the left. I have not said so. You did not hear me not say so.'] : ['I have been moved fourteen times. I have all the cards.', 'You hold your place by leaning. But you must not be seen leaning.', 'The one in the week is better than the one at weekends. I did not say there are two.', 'I only came to ask for my bicycle back.', 'It is the same speech. It is a great comfort. One always knows how it will end.', 'Is that weight safe? I expect it is. I expect somebody has looked at it.', 'I like to see it from here. It is the only thing I know of that does not pretend.']; this.c.audio.blip(); this.say({ name: ['Bettina Coe', 'Arlo Finch', 'Mr Osgood', 'Tansy Wicks', 'Old Meredith', 'Joss Pemberton', 'Hester Blount'][i]!, title: 'In the queue', at: q.pos }, L[i % L.length]!, []); }
  private ascend() {
    const S = this.S_, R = this.reign, p = passage(S, R.side, R.s.rank), free = !R.his, u = { name: 'Lieutenant Ferris Ode', title: 'The list', at: this.souls_.list!.pos }; if (free || R.end) return this.ride(UP.lift, UP.top); this.c.audio.blip();
    if (p) return this.say(u, { rank: 'I know who you are. I have been told to know. Go up, and mind the gap. It is two kilometres deep.', asked: 'That is his own hand. He has crossed the t twice. Up you go. Nobody has ever shown me one of these, I am going to tell my mother.', papers: 'Form 90, Permit to Approach, Upright. Stamped. And stamped. And that is the stamp from Window 4, I thought that was a story. Up you go.', coat: 'Guard of the Straight Mile. Right. Is that your coat? Of course it is your coat. It would be a very serious thing to ask.' }[p], [{ label: 'Step into the lift', pick: () => { this.c.talk.close(); this.ride(UP.lift, UP.top, { then: () => this.arrive(false) }); } }]);
    this.say(u, 'Name? You are not on the list. I can tell without looking, because there is nobody on the list.', [{ label: 'How does one get on it?', pick: () => this.say(u, 'With papers from the Ministry of Angles, half way down the Mile. Or in a coat like this one. The sergeant in the Court of Attention is always a man short.', []) }, { label: 'Say nothing, and look at the emptiness of the list', note: 'He has been here a long time', pick: () => this.say(u, 'It is a good list. I rule the lines myself. Listen. Nobody has used this lift since the spring. If you were to go up while I was counting them, I would have to begin again. One. Two.', [{ label: 'Step into the lift', pick: () => { this.c.talk.close(); this.ride(UP.lift, UP.top, { then: () => this.arrive(true) }); } }]) }]);
  }
  private bold = true; private arrive(bold: boolean) { this.bold = bold; if (!this.S_.met) this.c.announce('The Level', 'He is over there, by the chair. He has seen you', 4); }
  private descend() { this.ride(UP.top, UP.lift, { then: () => this.put(0, TOWER.STEP + 0.1, 46, 0, 90) }); }
  room(bold: boolean) { return { c: this.c, R: this.reign, S: this.S_, bold, feel: (m: string) => { this.him.bearing = m === 'lost' ? 'lost' : m === 'cross' ? 'speak' : 'proud'; this.him.talking = 3.5; }, out: (why: string) => { thud(this.d, 0.8); this.put(0, TOWER.STEP + 0.1, 60, 0, 100); this.c.shake(0.5); this.c.say('You are put out on the steps', why, true); } }; }
  private meet() {
    const c = this.c, R = this.reign, end = R.end; if (end === 'usurped') return this.say({ ...STRUTT, name: 'Cassius Strutt', title: 'Adviser on blinds', at: this.him.root.position }, ['You are sitting on it wrong. One sits on the front part. The back part is for show. I had eleven years of that chair and I never found out what it was for.', 'You have left the curtains open. They can see you. They can see you are only... I used to think about that a good deal.', 'I have made a list of people who did not clap. You need not do anything with it. It is only that I have always made one.'][Math.floor(c.time / 40) % 3]!, [{ label: 'Take his list, and throw it away', pick: () => { c.talk.close(); this.say({ ...STRUTT, name: 'Cassius Strutt', title: 'Adviser on blinds' }, 'Oh. Can one do that? I did not know that one could do that.', []); } }]);
    if (end === 'straight') return this.say({ ...STRUTT, at: this.him.root.position }, ['It is done, and it is quiet. Listen! Nothing. I do not hear anybody disagreeing. I do not hear anybody. Say something. Not that.', 'I looked at the map this morning. Every line is straight. I could not find the place where I was born. It was on a bend.', 'You are standing a little to the left.'][Math.floor(c.time / 40) % 3]!, [{ label: 'Move a little to the right', pick: () => c.talk.close() }], 'Say nothing');
    audience(this.room(this.bold)); this.bold = false;
  }
  private sit() { const p = UP.chair; this.c.ride(new Sit(this.body, { at: this.seat.global(0, p.y + 0.5, p.z - 0.3, V()), face: this.seat.global(0, p.y, 90, V()).sub(this.seat.global(0, p.y, 0, V())), off: this.seat.global(0, F + 0.1, p.z + 6, V()), name: 'The chair', parting: 'Get up', eye: 0.78 })); this.c.say(this.reign.end === 'usurped' ? 'The chair' : 'It is a dreadful chair', this.reign.end === 'usurped' ? 'It is exactly as comfortable as it looks.' : ''); }
  private view(x: number, z: number) { const q = Math.sign(z); this.c.ride(new Sit(this.body, { at: this.seat.global(x, F + 0.03, q > 0 ? 35.1 : -24.6, V()), face: this.seat.global(x, F, q * 90, V()).sub(this.seat.global(x, F, 0, V())), off: this.seat.global(x, F + 0.1, q > 0 ? 33.5 : -21, V()), name: 'The window', parting: 'Step back', stand: true, eyes: true, eye: 1.66, pitch: q > 0 ? -0.95 : -0.1 })); }
  protected override heard(at: V3, loud: number) { this.finale?.heard(at, loud); }
  set mark(q: NonNullable<PlotPlace['quarry']> | null) { this.hits = q; }
  override dispose() { this.finale?.leave(); towerUp(null); this.off(); this.finale?.stop(); this.finale = null; this.cast.dispose(); this.table.dispose(); this.public.dispose(); this.guards.dispose(); this.line.geometry.dispose(); (this.line.material as THREE.Material).dispose(); super.dispose(); }
}
/** Something a few seconds from now, if the place is still there. */
export const setTimeoutSafe = (T: Throne, secs: number, f: () => void) => { T.soonest.push({ t: secs, f }); };
