/** What the Low Lights remember. Plain data in the bag `prime-lowlights`, mended where it lies. */
export interface Pawned { id: string; n: number; /** What it costs to have it back. */ due: number; /** Seconds of play when it is sold to somebody else. */ till: number }
export interface LowSave {
  /** Evenings at The Velvet Ruler. */ nights: number; /** What the company thinks of you, in tips and manners. */ fans: number; /** Shifts worked on the door, and when the last was. */ shifts: number; shiftAt: number; /** Names given to the Inspector. */ names: number;
  /** Cards up the sleeve, a present from the magician. */ sleeve: number; /** Who you were to him: 0 nobody, 1 honest, 2 kind, 3 both. */ magic: number;
  /** The stolen hat: 0 nobody has said, 1 asked to find it, 2 heard who pawned it, 3 heard who has it, 4 in hand, 5 back. */ hat: number;
  /** The one who tells: 0 not asked, 1 asked, 2 found out and thrown out, 3 found out and kept, 4 the wrong one. */ tell: number;
  /** The man in the false moustache: 0 not met, 1 paying, 2 a friend, 3 laughed out. */ mous: number; /** When he last paid. */ mousAt: number;
  /** The glove: 0 not carried, 1 carried. */ glove: number; gloveAt: number; /** How many times it has got there. */ gloves: number;
  /** Crooked Straight: hands won, cheats caught, times caught. */ won: number; caught: number; nicked: number; /** What the underworld thinks, 0 to 100. */ friend: number; pawn: Pawned[];
}
export const freshLow = (): LowSave => ({ nights: 0, fans: 0, shifts: 0, shiftAt: -1e9, names: 0, sleeve: 0, magic: 0, hat: 0, tell: 0, mous: 0, mousAt: -1e9, glove: 0, gloveAt: 0, gloves: 0, won: 0, caught: 0, nicked: 0, friend: 0, pawn: [] });
export function mendLow(x: LowSave): LowSave {
  const f = freshLow() as unknown as Record<string, unknown>, o = x as unknown as Record<string, unknown>, top: Record<string, number> = { hat: 5, tell: 4, mous: 3, glove: 1, magic: 3, sleeve: 9, friend: 100 };
  for (const k of Object.keys(f)) if (k !== 'pawn') { const v = o[k]; o[k] = typeof v === 'number' && Number.isFinite(v) ? (k.endsWith('At') ? v : Math.min(top[k] ?? 1e6, Math.max(0, v))) : f[k]; }
  x.pawn = (Array.isArray(x.pawn) ? x.pawn : []).filter((p) => !!p && typeof p.id === 'string' && Number.isFinite(p.n) && p.n > 0 && Number.isFinite(p.due) && Number.isFinite(p.till)).slice(0, 12); return x;
}
