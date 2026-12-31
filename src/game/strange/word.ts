import { distLy } from '../../universe/galaxy';
import { PARADE, STRANGE, paradeStar, strangeKey, strangeStars, type StrangeDef, type StrangeId, type StrangeSave } from '../../universe/strange';
import type { StarRef } from '../../universe/types';

/** One of the nine, as the lists have it. */
export interface Odd {
  def: StrangeDef; key: string; star: StarRef; /** Light years off, or 0 in this system. */ ly: number;
  /** Seen from close by, or gone into. */ been: boolean; /** Put right. */ over: boolean; /** Its power is the player's. */ gift: boolean;
}
export function odds(save: StrangeSave, here: StarRef, home: StarRef): Odd[] {
  const at = strangeStars(home);
  return STRANGE.map((def) => { const star = at.get(def.id)!, s = save[def.id] ?? []; return { def, key: strangeKey(def.id), star, ly: star.seed === here.seed ? 0 : distLy(star.pos, here.pos), been: s.includes('been'), over: s.includes('over'), gift: s.includes('gift') }; });
}
/** The Grand Parade, as the lists have it. */
export function rally(save: StrangeSave, here: StarRef): Odd { const star = paradeStar(), s = save.parade ?? []; return { def: PARADE, key: strangeKey('parade'), star, ly: star.seed === here.seed ? 0 : distLy(star.pos, here.pos), been: s.includes('been'), over: s.includes('over'), gift: false }; }
/** What somebody has heard, and about which of them: the ones nobody has been to first, and the nearest of those. `n` is anything that goes up. */
export function hearsay(all: readonly Odd[], n: number): { odd: Odd; line: string } | null {
  const l = all.filter((o) => !o.been).sort((a, b) => a.ly - b.ly || a.def.ly - b.def.ly).slice(0, 3); if (!l.length) return null;
  const odd = l[Math.abs(Math.floor(n)) % l.length]!; return { odd, line: `${odd.def.rumour} ${odd.ly ? `They say it is near ${odd.star.name}.` : 'It is in this system.'}` };
}
/** A name as somebody would type it: "kitchen", "the long animal", "yawn". */
export function whichOdd(said: string, names: Record<StrangeId, string>): StrangeId | null {
  const s = said.trim().toLowerCase().replace(/^the /, ''); if (!s) return null;
  const hit = (f: (d: StrangeDef) => boolean) => STRANGE.find(f)?.id ?? null, plain = (t: string) => t.toLowerCase().replace(/^the /, '');
  return hit((d) => d.id === s) ?? hit((d) => plain(d.name) === s || plain(names[d.id]) === s) ?? (s.length > 2 ? hit((d) => d.id.startsWith(s)) ?? hit((d) => plain(d.name).includes(s) || plain(names[d.id]).includes(s)) : null);
}
