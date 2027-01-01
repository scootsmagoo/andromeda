import { beastPortrait } from '../render/beastphoto';
import type { World } from '../render/world';
import { BLANKETS, MOST, type BeastSave } from '../universe/beasts';
import { decodeAddress } from '../universe/galaxy';
import { generateSystem } from '../universe/system';
import type { Dealings } from './dealings';
import type { Pack } from './pack';
import { ranchHere } from './ranch';

/** What a carrier asks for fetching something that would rather not be fetched. */
export const FETCH = 180;
/** Pieces of tack, by what they are in the pack. */
export const PIECES = { saddle: 'saddle', bags: 'panniers', lamp: 'beastlamp' } as const;
export type Piece = keyof typeof PIECES;

/** The page's side of the beasts: whatever can be done about them from a chair. Works with nobody on any world at all. */
export class Stall {
  constructor(private world: World, private d: Dealings, private pack: Pack, private star: () => string) {}
  readonly most = MOST;
  get list() { return this.d.p.beasts.list; }
  get known() { return this.d.p.beasts.known; }
  portrait(b: BeastSave) { return beastPortrait(this.world, b); }
  /** Where it is, for somebody who has forgotten. */
  where(b: BeastSave): string {
    const r = ranchHere(), a = b.at;
    if (a.in === 'ship') return 'In the hold';
    const s = decodeAddress(a.star), sys = a.star === this.star() ? this.world.sys : s && generateSystem(s), w = sys?.planets.find((p) => p.id === a.planet)?.name ?? 'an unknown world';
    if (r?.riding(b)) return 'You are riding it';
    return a.home ? `In the paddock on ${w}` : r?.pets.has(b.id) ? (b.follow ? 'With you' : 'Waiting near by') : `Waiting on ${w}`;
  }
  /** Out of the hold, onto whatever is outside. */
  whyNotOut(b: BeastSave): string | null { const r = ranchHere(); return b.hp <= 0.25 ? 'It is still healing' : !r ? 'Land on a planet first' : r.whyNotOut(b); }
  out(b: BeastSave) { ranchHere()?.letOut(b); }
  far(b: BeastSave) { return b.at.in === 'world' && !ranchHere()?.pets.has(b.id); }
  whyNotFetch() { return this.d.p.credits < FETCH ? `You need ${FETCH} credits` : null; }
  fetch(b: BeastSave) { this.d.earn(-FETCH); b.at = { in: 'ship' }; }
  /** Into the paddock, if there is one in walking distance, and out again. */
  whyNotHome(b: BeastSave): string | null { const r = ranchHere(); return !r?.yarded ? 'Go to your house or to one of your colonies. The paddock is beside it' : r.unfit(b); }
  home(b: BeastSave, on: boolean) { ranchHere()?.stable1(b, on); this.d.earn(0); }
  rename(b: BeastSave, n: string) { b.name = n.trim().slice(0, 18) || b.name; this.d.earn(0); }
  has(p: Piece | 'blanket') { return this.pack.count(p === 'blanket' ? 'blanket' : PIECES[p]) > 0; }
  /** On from the pack, or off and back into it. */
  fit(b: BeastSave, p: Piece) { const t = b.tack; if (t[p]) { t[p] = false; this.pack.add(PIECES[p]); } else if (this.pack.take(PIECES[p])) t[p] = true; this.redress(b); }
  /** Any colour, as often as you like: it is the same blanket, and it has five sides. */
  blanket(b: BeastSave, n: number) { const t = b.tack; if (n < 0) { if (t.blanket >= 0) { t.blanket = -1; this.pack.add('blanket'); } } else if (t.blanket >= 0 || this.pack.take('blanket')) t.blanket = n % BLANKETS.length; this.redress(b); }
  private redress(b: BeastSave) { ranchHere()?.redress(b); this.d.earn(0); }
  /** Back to where it came from, with its things left behind. */
  free(b: BeastSave) { const t = b.tack; for (const p of Object.keys(PIECES) as Piece[]) if (t[p]) this.pack.add(PIECES[p]); if (t.blanket >= 0) this.pack.add('blanket'); ranchHere()?.part(b); const l = this.list, i = l.indexOf(b); if (i >= 0) l.splice(i, 1); this.d.earn(0); }
}
