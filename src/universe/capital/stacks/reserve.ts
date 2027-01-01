import type { Rng } from '../../../core/rng';
import { Skin, type Block, type SkinId, type Vol } from '../../cityvol';
import type { PlotForm } from '../kit';

/** Belvedere: twelve towers all alike, in a garden, behind a wall. Nobody lives there. Its lamps go on and off in every window at once, by a drum in the porter's office. Pure. */
export const WALL = { half: 80, h: 7, gate: 7 }, TOWER = { half: 7.5, floors: 30, storey: 3.2, base: 5 }, TOP = TOWER.base + TOWER.floors * TOWER.storey;
export const TOWERS: readonly { x: number; z: number }[] = Array.from({ length: 12 }, (_, i) => ({ x: [-57, -19, 19, 57][i % 4]!, z: [-57, -19, 24][Math.floor(i / 4)]! }));
/** The porter's lodge, whose door is on the garden's side; and the grating that comes up from below, behind the last tower. */
export const LODGE = { x: 24, z: 66, hx: 7, hz: 5, h: 5.4 }, GRATE = { x: 38, z: -70 };
/** Which window is lit at a time of the evening: the same in every tower, and the same every night. `f` floor, `c` column of six, `n` which minute of the drum. */
export const lampOn = (f: number, c: number, n: number) => ((f * 7 + c * 13 + ((f * c) % 5) * 3 + (((n % 8) + 8) % 8) * 11) % 17) < 7;
const S = Skin, WHITE = [0.66, 0.65, 0.62] as [number, number, number];
export const reserveForm: PlotForm = (o: Block, rng: Rng) => {
  const seed = rng.seed(), box = (x: number, z: number, hx: number, hz: number, b: number, t: number, skin: SkinId, n = 4, taper = 1, hue = WHITE) => void o.vols.push({ x, z, hx, hz, b, t, n, taper, skin, seed, hue, bare: true } as Vol);
  for (const t of TOWERS) { box(t.x, t.z, TOWER.half + 1.5, TOWER.half + 1.5, 0, TOWER.base, S.Stone); box(t.x, t.z, TOWER.half, TOWER.half, TOWER.base, TOP, S.Solid); box(t.x, t.z, TOWER.half - 1.5, TOWER.half - 1.5, TOP, TOP + 3, S.Stone); box(t.x, t.z, 3.2, 3.2, TOP + 3, TOP + 11, S.Metal, 4, 0.1, [0.3, 0.32, 0.34]); }
  const W = WALL, side = (W.half - W.gate) / 2; for (const s of [-1, 1]) { box(s * W.half, 0, 0.7, W.half, 0, W.h, S.Stone); box(s * (W.gate + side), W.half, side, 0.7, 0, W.h, S.Stone); box(s * (W.gate + 1.4), W.half, 1.6, 1.6, 0, W.h + 5, S.Stone); } box(0, -W.half, W.half, 0.7, 0, W.h, S.Stone);
  box(LODGE.x, LODGE.z, LODGE.hx, LODGE.hz, 0, LODGE.h, S.Stone); box(LODGE.x, LODGE.z, LODGE.hx + 0.6, LODGE.hz + 0.6, LODGE.h, LODGE.h + 0.5, S.Metal);
};
