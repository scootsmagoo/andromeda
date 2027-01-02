/** What the street remembers of the player. Numbers by a word, and lists of what has been found. */
export interface OldSave { /** Boxes opened in the records, papers in hand, phrases of the tune, doors found. */ boxes: string[]; papers: string[]; tune: string[]; seen: string[]; n: Record<string, number> }
export const freshOld = (): OldSave => ({ boxes: [], papers: [], tune: [], seen: [], n: {} });
export function mendOld(x: OldSave): OldSave {
  const words = (v: unknown, most: number) => (Array.isArray(v) ? [...new Set(v.filter((q): q is string => typeof q === 'string' && q.length > 0).map((q) => q.slice(0, 20)))].slice(0, most) : []), n: Record<string, number> = {};
  if (x.n && typeof x.n === 'object' && !Array.isArray(x.n)) for (const [k, v] of Object.entries(x.n).slice(0, 60)) if (typeof v === 'number' && Number.isFinite(v)) n[k.slice(0, 16)] = v;
  x.boxes = words(x.boxes, 30); x.papers = words(x.papers, 12); x.tune = words(x.tune, 4); x.seen = words(x.seen, 140); x.n = n; return x;
}
/** How things stand at the last bend: as they were, saved (and how), or straightened. */
export const BEND = { open: 0, saved: 1, straight: 2 } as const;
