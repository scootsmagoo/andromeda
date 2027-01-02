/** What the Permitted Gardens remember of the player: one bag in the save, mended if it is not as it should be. */
export interface Garden {
  /** Who is along this evening, or ''. */ along: string; /** What has been ridden or won, and how often. */ n: Record<string, number>; /** Things said or found once. */ seen: string[];
  /** What the crowd calls the player, and which of three tunes is theirs. */ name: string; song: number; /** How far up the ladder of the Level Field, 0 to 5. */ rung: number;
  /** Osric Ham: 0 a stranger, 1 has asked, 2 knows how to fall, 3 has lost. */ osric: number; /** The crooked bed: 0 not seen, 1 seen, 2 on the way, 3 let out. */ bed: number; /** Seconds of play when it was let out. */ grew: number;
  /** The hands of the big clock are wedged. */ clock: boolean; /** Smiles: 0 not asked, 1 to 6 on the round, 7 handed in. */ smiles: number; /** Beasts: the lost calf, 0 not asked, 1 looking, 2 home. */ calf: number; /** The small boy, 0 lost, 1 found. */ boy: number;
}
export const freshGarden = (): Garden => ({ along: '', n: {}, seen: [], name: '', song: 0, rung: 0, osric: 0, bed: 0, grew: -1, clock: false, smiles: 0, calf: 0, boy: 0 });
export function mendGarden(x: Garden): Garden {
  const n = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo), s = (v: unknown, most: number) => (typeof v === 'string' ? v.slice(0, most) : ''), o = (typeof x.n === 'object' && x.n !== null && !Array.isArray(x.n) ? x.n : {}) as Record<string, unknown>;
  x.n = {}; for (const k of Object.keys(o).slice(0, 80)) { const v = Math.round(n(o[k], 0, 1e6)); if (v) x.n[k] = v; } x.seen = Array.isArray(x.seen) ? x.seen.filter((q) => typeof q === 'string').slice(-80) : [];
  x.along = s(x.along, 20); x.name = s(x.name, 32); x.song = Math.round(n(x.song, 0, 2)); x.rung = Math.round(n(x.rung, 0, 5)); x.osric = Math.round(n(x.osric, 0, 3)); x.bed = Math.round(n(x.bed, 0, 3)); x.grew = x.bed === 3 ? n(x.grew, 0, 1e12) : -1; x.clock = x.clock === true; x.smiles = Math.round(n(x.smiles, 0, 7)); x.calf = Math.round(n(x.calf, 0, 2)); x.boy = Math.round(n(x.boy, 0, 1)); return x;
}
/** How far the crooked garden has got, metres from the glasshouse, so many seconds after it was let out: in no hurry, and then everywhere. */
export const crept = (secs: number) => (secs < 0 ? 0 : Math.min(1100, 6 + 2.4 * secs + 0.02 * secs * secs));
