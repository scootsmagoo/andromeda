import { VANS, priceOf, vanSeed, type Van } from '../../vans';

/** What the player owns to drive, what has been done to it, and how they stand with the people of the Motor Mile. Pure; kept in the save as plain data, and mended if it is not. */
export interface Owned {
  id: number; /** Its sort, or 'car' for the ordinary one. */ k: Van | 'car'; /** Which of its kind, 0 to 1: it picks what paint does not say. */ s: number;
  /** Paint and trim, by place in PAINTS. */ a: number; b: number; horn: number; /** What the engine sounds like. */ note: number;
  /** Stages fitted, 0 to 3. */ speed: number; grip: number; lift: number; lamps: number;
  /** 100 as new, 0 a wreck. */ hp: number; /** Knocks: front, rear, left, right, burnt, in hundredths. */ d: number[];
  name: string;
}
export interface MotorSave { own: Owned[]; /** What L brings: an id, or 0 for the rover. */ pick: number; next: number; /** Rungs of the ladder beaten, races run and won, credits on other people's races. */ rung: number; raced: number; won: number; /** Best time round each course, seconds. */ best: Record<string, number>; /** Who has been met, and how they feel about it. */ met: Record<string, number> }
export const ROOM = 6, STAGES = 3;
export const freshMotor = (): MotorSave => ({ own: [], pick: 0, next: 1, rung: 0, raced: 0, won: 0, best: {}, met: {} });

export interface Colour { name: string; rgb: readonly [number, number, number] }
/** In fifteenths, of light as the eye has it. */
export const PAINTS: readonly Colour[] = [
  { name: 'Coal', rgb: [2, 2, 3] }, { name: 'Milk', rgb: [13, 13, 12] }, { name: 'Brake light', rgb: [12, 2, 2] }, { name: 'Harbour', rgb: [2, 5, 10] }, { name: 'Mustard', rgb: [12, 8, 2] }, { name: 'Bottle', rgb: [1, 6, 5] }, { name: 'Plum', rgb: [6, 2, 7] }, { name: 'Peach', rgb: [13, 8, 6] },
  { name: 'Teal', rgb: [2, 9, 9] }, { name: 'Rust, on purpose', rgb: [9, 4, 2] }, { name: 'Gunmetal', rgb: [6, 6, 7] }, { name: 'Brass', rgb: [11, 9, 5] }, { name: 'Sky at four', rgb: [7, 10, 13] }, { name: 'Lime', rgb: [8, 12, 2] }, { name: 'Lipstick', rgb: [13, 3, 7] }, { name: 'Ink', rgb: [1, 2, 6] },
];
export const HORNS = ['Two notes, polite', 'A goose', 'Ship in fog', 'Four bars of a waltz', 'The scream'] as const;
export const NOTES = ['Hum', 'Burble', 'Whine', 'Thunder'] as const;
const pack = (c: readonly number[]) => c[0]! + 16 * c[1]! + 256 * c[2]!;
/** Two colours as the one number a car carries (render/citytraffic.ts unpacks it). Never 0, which is no paint of its own. */
export const coatOf = (a: number, b: number) => 1 + pack(PAINTS[a]!.rgb) + 4096 * pack(PAINTS[b]!.rgb);
export const seedOf = (o: Pick<Owned, 'k' | 's'>) => (o.k === 'car' ? Math.min(0.999, o.s) : vanSeed(o.k, o.s));
/** What an ordinary car costs new. */
const CAR = 2200;
export const worth = (k: Owned['k']) => (k === 'car' ? CAR : priceOf(k));
/** What the next stage of something costs: more on a dearer vehicle, and more each time. */
export const stagePrice = (k: Owned['k'], at: number) => Math.round((90 + worth(k) * 0.06) * (1 + at * 0.9) / 10) * 10;
export const mendPrice = (o: Owned) => (o.hp >= 99.5 && !o.d.some(Boolean) ? 0 : Math.max(20, Math.round((worth(o.k) * 0.16 * (1 - o.hp / 100) + 25) / 5) * 5));
/** What somebody gives for it: half, less what is wrong with it, and something for the parts. */
export const tradeIn = (o: Owned) => Math.round((worth(o.k) * 0.5 * (0.35 + 0.65 * (o.hp / 100)) + (o.speed + o.grip + o.lift + o.lamps) * 60) / 10) * 10;
/** What its parts do, for game/cars.ts. */
export const tuneOf = (o: Owned) => ({ speed: 1 + 0.1 * o.speed, grip: 1 + 0.16 * o.grip, lift: 1 + 0.22 * o.lift });

const KINDS = new Set<string>(['car', ...VANS]), num = (v: unknown, lo: number, hi: number, or = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or), int = (v: unknown, lo: number, hi: number, or = lo) => Math.round(num(v, lo, hi, or));
/** Mended where it lies. */
export function mendMotor(x: MotorSave): MotorSave {
  const own: Owned[] = [], ids = new Set<number>();
  if (Array.isArray(x.own)) for (const q of x.own as unknown[]) {
    const o = q as Owned; if (!o || typeof o !== 'object' || !KINDS.has(o.k) || own.length >= ROOM) continue; let id = int(o.id, 1, 1e6); while (ids.has(id)) id++; ids.add(id);
    own.push({ id, k: o.k, s: num(o.s, 0, 0.999, 0.5), a: int(o.a, 0, PAINTS.length - 1), b: int(o.b, 0, PAINTS.length - 1, 1), horn: int(o.horn, 0, HORNS.length - 1), note: int(o.note, 0, NOTES.length - 1), speed: int(o.speed, 0, STAGES), grip: int(o.grip, 0, STAGES), lift: int(o.lift, 0, STAGES), lamps: int(o.lamps, 0, STAGES), hp: num(o.hp, 0, 100, 100), d: [0, 1, 2, 3, 4].map((i) => int(Array.isArray(o.d) ? o.d[i] : 0, 0, 100)), name: typeof o.name === 'string' && o.name ? o.name.slice(0, 40) : 'Something' });
  }
  x.own = own; x.next = Math.max(int(x.next, 1, 1e6), ...own.map((o) => o.id + 1)); x.pick = own.some((o) => o.id === x.pick) ? x.pick : 0;
  x.rung = int(x.rung, 0, 99); x.raced = int(x.raced, 0, 1e6); x.won = int(x.won, 0, 1e6);
  const rec = (r: unknown, hi: number) => { const out: Record<string, number> = {}; if (r && typeof r === 'object' && !Array.isArray(r)) for (const [k, v] of Object.entries(r).slice(0, 40)) if (typeof v === 'number' && Number.isFinite(v)) out[k.slice(0, 24)] = Math.min(hi, Math.max(0, v)); return out; };
  x.best = rec(x.best, 9999); x.met = rec(x.met, 999); return x;
}
/** Takes one in, if there is room, and makes it the one that L brings. */
export function take(x: MotorSave, o: Omit<Owned, 'id'>): Owned | null { if (x.own.length >= ROOM) return null; const q = { ...o, id: x.next++ }; x.own.push(q); x.pick = q.id; return q; }
