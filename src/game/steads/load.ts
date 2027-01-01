/** What of a world's own goods the player is carrying, and in what. In the save under `trade`, with each world's ledger. Nothing but sums here, so that the hold can be asked about it before anybody has been near a market. */
export interface Lot { n: number; paid: number; /** For when it is carried off to where nobody has heard of it. */ name: string; base: number; /** The world it is from. */ from: string }
/** By `world seed:ware`. */
export type Load = Record<string, Lot>;
export type Bin = 'back' | 'beast' | 'rover' | 'ship' | 'boat';
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export function mendLoad(raw: unknown): Load { const o: Load = {}; for (const [k, v] of Object.entries(obj(raw) ? raw : {})) if (obj(v) && num(v.n) && v.n > 0 && num(v.paid) && num(v.base)) o[k] = { n: Math.floor(v.n), paid: v.paid, base: v.base, name: typeof v.name === 'string' ? v.name : 'Goods', from: typeof v.from === 'string' ? v.from : 'another world' }; return o; }
export const weight = (l: Load | undefined) => { let n = 0; for (const k in l) n += num(l[k]?.n) ? l[k]!.n : 0; return n; };
/** Units of the ship's hold taken up by it. */
export function shipLoad(life: Record<string, unknown> | undefined): number { const t = life?.trade, l = obj(t) && obj(t.load) ? t.load.ship : null; return obj(l) ? weight(l as unknown as Load) : 0; }
