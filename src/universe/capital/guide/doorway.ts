import type { Block } from '../../citylayout';

/** Where somebody is set down who asks for a plot by name, and what they look at, patch metres (+z is the block's own −z). Without a door of its own: inside the edge of its ground, so that what stands at the kerb is behind them. */
export function doorway(o: Pick<Block, 'lot' | 'plot'> | null | undefined, door = o?.plot?.def.door): [x: number, z: number, tx: number, tz: number] { return door ? [door[0], door[1], door[2] ?? 0, door[3] ?? 0] : [0, (o ? -o.lot[2] : 85) - 6.5, 0, 0]; }
/** Whether something there would be between them and what they have come to see. Block metres. */
export function inDoorway(o: Pick<Block, 'lot' | 'plot'>, x: number, z: number, pad = 0): boolean {
  if (!o.plot) return false; const [X, Z, tx, tz] = doorway(o), fx = tx - X, fz = tz - Z, l = Math.hypot(fx, fz) || 1, dx = x - X, dz = -z - Z, on = (dx * fx + dz * fz) / l, off = Math.abs(dx * fz - dz * fx) / l; return on > -6 - pad && on < 17 + pad && off < 3.4 + Math.max(0, on) * 0.16 + pad;
}
