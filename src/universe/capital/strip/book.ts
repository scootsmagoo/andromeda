/** What is remembered of the player on The Level Strip: who they owe, what the house thinks of them, and how far they have got with robbing it. */
export type Prep = 'plans' | 'suit' | 'wheel' | 'power'; export const PREPS: readonly Prep[] = ['plans', 'suit', 'wheel', 'power'];
export interface Book {
  /** Shift of the clock the next three belong to; won less staked at the Golden Mean and elsewhere. */ s: number; net: number; /** Ever staked: what comps are worked out on. */ staked: number; spent: number; /** Most ever up in a shift. */ best: number;
  /** How far the house has gone: 0 nothing, 1 a minder, 2 a room, 3 invited upstairs, 4 spoken to. */ eye: number; /** Shown the door until this clock. */ out: number;
  /** Owed to Uncle Tenpenny, and when it falls due. */ owe: number; due: number; /** How often he has sent somebody. */ sent: number;
  /** The slant: 0 nothing seen, 1 something rolled, 2 been below, 3 everybody knows. */ slant: number;
  /** The job: 0 not heard of, 1 in, 2 the night itself, 3 done; what is ready; how it went last. */ job: number; ready: Prep[]; way: string; took: number; /** Clock it was last done. */ at: number;
  /** For the other side: 0 no, 1 asked, 2 knows who; who has been spoken to. */ watch: number; clues: string[];
  /** Hands won and lost against each face, and what else people bear in mind. */ faces: Record<string, [number, number]>; rides: number; seen: string[];
}
export const SHIFT = 1800;
export const freshBook = (): Book => ({ s: 0, net: 0, staked: 0, spent: 0, best: 0, eye: 0, out: 0, owe: 0, due: 0, sent: 0, slant: 0, job: 0, ready: [], way: '', took: 0, at: 0, watch: 0, clues: [], faces: {}, rides: 0, seen: [] });
/** Mended where it lies. */
export function mendBook(b: Book): Book {
  const o = b as unknown as Record<string, unknown>, f = freshBook() as unknown as Record<string, unknown>;
  for (const k of Object.keys(f)) { const d = f[k], v = o[k]; if (typeof d === 'number') { if (typeof v !== 'number' || !Number.isFinite(v)) o[k] = d; } else if (typeof d === 'string') { if (typeof v !== 'string') o[k] = d; } else if (Array.isArray(d)) { o[k] = Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))].slice(0, 60) : []; } else { const q: Record<string, [number, number]> = {}; if (v && typeof v === 'object' && !Array.isArray(v)) for (const [n, p] of Object.entries(v).slice(0, 20)) if (Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'number' && Number.isFinite(x))) q[n] = p as [number, number]; o[k] = q; } }
  b.ready = b.ready.filter((p) => PREPS.includes(p)); for (const k of ['staked', 'spent', 'owe', 'eye', 'slant', 'job', 'watch', 'sent', 'rides'] as const) b[k] = Math.max(0, b[k]); b.job = Math.min(3, Math.round(b.job)); b.slant = Math.min(3, Math.round(b.slant)); b.eye = Math.min(4, Math.round(b.eye)); b.watch = Math.min(2, Math.round(b.watch)); return b;
}
/** A new shift, a new leaf. */ export const leaf = (b: Book, clock: number) => { const s = Math.floor(clock / SHIFT); if (b.s !== s) { b.s = s; b.net = 0; } return b; };
/** What being this far up gets one. Each comes once until the next is due. */
export const EYES = [0, 1500, 4000, 9000, 22000] as const;
export const eyeFor = (net: number) => { let e = 0; for (let i = 1; i < EYES.length; i++) if (net >= EYES[i]!) e = i; return e; };
/** One comp for every hundred staked. */ export const comps = (b: Book) => Math.max(0, Math.floor(b.staked / 100) - b.spent);
/** Ten in the hundred for every ten minutes after it was due, and never more than three times what it was. */
export const LOANS = [{ n: 500, back: 600 }, { n: 2000, back: 2500 }, { n: 8000, back: 10500 }] as const; export const LOAN_TIME = 1500;
export const owed = (b: Book, clock: number) => (b.owe <= 0 ? 0 : Math.min(b.owe * 3, Math.round(b.owe * (1 + 0.1 * Math.max(0, Math.ceil((clock - b.due) / 600))))));
/** What is in the vault this time: four bags, full the first time, thin until he has sent some more round. */
export const BAG = 3500, FILL = 3600; export const bagOf = (b: Book, clock: number) => (b.at ? (clock - b.at < FILL ? 250 : 900) : BAG);
