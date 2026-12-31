import { spend } from '../../core/spare';
import { distLy } from '../../universe/galaxy';
import { WILD, wildKey, wildsNear, type WildDef, type WildId, type WildSave, type WildSpot } from '../../universe/wilds';
import type { StarRef } from '../../universe/types';

/** One wild thing, as the lists have it. The common ones are many: `been`, `over` and `gear` are of its kind, wherever it was. */
export interface WildPlace {
  def: WildDef; key: string; /** What this one is called. */ name: string; star: StarRef; /** Light years off, or 0 in this system. */ ly: number;
  been: boolean; over: boolean; /** Its gear is the player's. */ gear: boolean; /** What has been kept of it: a best time, a high score. */ best: [string, number][];
}
export interface AlmanacHooks { star(): StarRef; home(): StarRef; save(): WildSave; /** What is in this system. */ spots(): readonly WildSpot[]; /** Whether there is such a thing yet. */ there(id: WildId): boolean }

/** Where the nearest of everything wild is. Worked out a crumb at a time after arriving anywhere, so that a list of it opens at once. */
export class Almanac {
  private away = new Map<WildId, { star: StarRef; spot: WildSpot }>(); private job: ReturnType<typeof wildsNear> | null = null; private asked = new Set<WildId>();
  onNews: () => void = () => {};
  constructor(private on: AlmanacHooks) {}
  settle() { this.away.clear(); this.asked.clear(); this.job = null; }
  get looking() { return !!this.job; }
  /** Every frame. Costs nothing once it has been round. */
  work(ms = 1.2) {
    if (!this.job) {
      const have = new Set(this.on.spots().map((s) => s.def.id)), want = WILD.map((d) => d.id).filter((id) => !this.asked.has(id) && !have.has(id) && this.on.there(id)); if (!want.length) return;
      for (const id of want) this.asked.add(id); this.job = wildsNear(this.on.star(), this.on.home(), want);
    }
    const job = this.job; if (spend(ms, () => { const n = job.next(); if (n.value) this.away.set(n.value.spot.def.id, n.value); return !!n.done; })) { this.job = null; this.onNews(); }
  }
  /** The nearest that is in some other system, if it has been found yet. */
  known(id: WildId) { const a = this.away.get(id); return a ? { star: a.star, key: wildKey(id, a.spot.planet) } : null; }
  private place(spot: WildSpot, star: StarRef, ly: number): WildPlace {
    const s = this.on.save()[spot.def.id] ?? []; return { def: spot.def, key: wildKey(spot.def.id, spot.planet), name: spot.name, star, ly, been: s.includes('been'), over: s.includes('over'), gear: s.includes('gear'), best: records(s) };
  }
  /** Everything wild in this system, then the nearest of every other kind. */
  list(): WildPlace[] {
    const me = this.on.star();
    return [...this.on.spots().map((s) => this.place(s, me, 0)), ...[...this.away.values()].filter((a) => this.on.there(a.spot.def.id)).map((a) => this.place(a.spot, a.star, distLy(a.star.pos, me.pos))).sort((a, b) => a.ly - b.ly)];
  }
  /** One row for each kind there is, the nearest, for whoever counts them. */
  kinds(): WildPlace[] { const out = new Map<WildId, WildPlace>(); for (const p of this.list()) if (!out.has(p.def.id)) out.set(p.def.id, p); return [...out.values()]; }
}
/** Numbers kept among the words: `lap=61.3`. */
export const records = (words: readonly string[]): [string, number][] => words.flatMap((w) => { const m = /^([^=:]+)=(-?[\d.]+)$/.exec(w); return m && Number.isFinite(+m[2]!) ? [[m[1]!, +m[2]!] as [string, number]] : []; });
/** What a record is called and what it comes to. Anything that sounds like a length of time is one; the rest are scores. */
export function record(what: string, n: number): { name: string; value: string } {
  const plain = what.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').toLowerCase().replace(/^best /, ''), timed = /time|lap|run|race|sec|fast|ride|escape|clear/.test(plain);
  const m = Math.floor(n / 60), s = n - m * 60;
  return { name: `Best ${plain === 'secs' || plain === 'seconds' ? 'time' : plain === 'score' || plain === 'high' ? 'score' : plain}`, value: timed ? `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`.replace(/^(\d+):60\.0$/, (_, q: string) => `${+q + 1}:00.0`) : Math.round(n).toLocaleString('en-US') };
}
/** What somebody has heard, and about which of them: ones nobody has been to, and the nearest of those. `n` is anything that goes up. */
export function wildsay(all: readonly WildPlace[], n: number): { place: WildPlace; line: string } | null {
  const seen = new Set<WildId>(), l = all.filter((p) => !p.been && !seen.has(p.def.id) && !!seen.add(p.def.id)).slice(0, 5); if (!l.length) return null;
  const place = l[Math.abs(Math.floor(n)) % l.length]!; return { place, line: `${place.def.rumour} ${place.ly ? `They say it is near ${place.star.name}.` : 'It is in this system.'}` };
}
/** A name as somebody would type it: "belt", "the big table", "whale song". */
export function whichWild(said: string): WildId | null {
  const plain = (t: string) => t.toLowerCase().replace(/^the /, ''), s = plain(said.trim()); if (!s) return null; const hit = (f: (d: WildDef) => boolean) => WILD.find(f)?.id ?? null;
  return hit((d) => d.id === s) ?? hit((d) => plain(d.name) === s || plain(d.gear.name) === s) ?? (s.length > 2 ? hit((d) => d.id.startsWith(s)) ?? hit((d) => plain(d.name).includes(s) || plain(d.gear.name).includes(s)) : null);
}
