import type { WardKit } from './kit';
/** The wards somebody has built, by folder. Each is fetched once. */
const KITS = import.meta.glob<{ default: WardKit }>('./*/index.ts'), got = new Map<string, WardKit | null>();
export const WARDS_BUILT = Object.keys(KITS).map((k) => k.split('/')[1]!).sort((a, b) => +(a === 'rising') - +(b === 'rising')); // The long story last: whatever somebody is in the middle of in a ward has the line at the top first.
/** What a folder has in it, or null while it is on its way. */
export function kitOf(w: string): WardKit | null { const had = got.get(w); if (had !== undefined) return had; got.set(w, null); void KITS[`./${w}/index.ts`]?.().then((m) => got.set(w, m.default)); return null; }
export const fetchKits = () => Promise.all(WARDS_BUILT.map(async (w) => { const m = (await KITS[`./${w}/index.ts`]!()).default; got.set(w, m); return m; }));
