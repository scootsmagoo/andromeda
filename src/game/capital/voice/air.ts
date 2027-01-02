import { AIR, SHOW } from '../../../render/capital/insignia-pics';
import { broadcast, type OnScreen } from '../../../render/capital/voice-pics';
import type { WardId } from '../../../universe/capital';
import { WARD_IDS } from '../../../universe/capital/kit';
import { SLUGS, unpack, type Clip } from '../../../universe/capital/voice/cut';
import { SAYS, type Round, type Speech } from '../../../universe/capital/voice/games';
import { moodOf, onAir, type Mood, type Now } from '../../../universe/capital/voice/programme';
import { freshVoice, mendVoice, type VoiceSave } from '../../../universe/capital/voice/save';
import type { Ctx } from '../../field';
import { reignOf, type Reign } from '../reign';

/**
 * What is on, for everybody who wants to know: the screens in the street, the monitors, the wireless and the people who make it. One for a
 * game. What the player has done to it runs for a while and is then put right, or not, depending on who holds the ward.
 *   airOf(c).now       the programme; `.seized` while the transmitter is out of his hands; `.screen()` for `broadcast` in voice-pics
 */
const mended = new WeakSet<object>(), all = new WeakMap<object, Air>();
/** How long things stay as the player has left them, seconds of play. */
export const RUNS = { cut: 1500, seize: 1200, page: 2400, quote: 900, sky: 900 } as const;
export class Air {
  readonly R: Reign; /** Somebody on the air this minute. */ live: OnScreen['live'] = null; round: Round | null = null; speech: Speech | null = null; /** The player is holding the transmitter just now. */ mast = false;
  private out: OnScreen | null = null; private at = -1;
  constructor(readonly c: Ctx) { this.R = reignOf(c); }
  get s(): VoiceSave { const b = this.c.bag<VoiceSave>('prime-voice', freshVoice); if (!mended.has(b)) { mendVoice(b); mended.add(b); } return b; }
  get clock() { return this.c.deals.p.clock; }
  get grip() { return this.R.grip('voice'); }
  get mood(): Mood { return moodOf(this.grip, this.R.end); }
  get now(): Now { return onAir(this.clock, this.mood); }
  get cut(): Clip[] { return this.s.ct > this.clock ? unpack(this.s.c) : []; }
  get seized() { return this.mast || (this.s.s > 0 && this.s.st > this.clock); }
  get page(): string[] { const s = this.s; if (s.pt > this.clock && s.p.length === 3) return s.p.map((i) => SLUGS[i]?.t ?? ''); return this.R.end === 'straight' ? ['IT IS QUITE STRAIGHT', 'NOTHING HAPPENED', 'NOTHING IS PLANNED'] : this.mood === 'free' ? ['LEAN', 'WHAT THE OTHER PAPER SAID, AND WHY', 'FOUND: A BEND'] : ['ALL IS WELL', 'HE WAVED', 'EVERYONE AGREES, SAYS EVERYONE']; }
  says() { return SAYS.map((l, i) => l[this.s.w[i] ?? 0] ?? l[0]!); }
  has(k: string) { return this.s.k.includes(k); }
  /** Whether anybody can stop following his page: the button has been mended, or there is no him. */ get left() { return this.has('left') || this.R.end === 'free'; }
  know(k: string) { if (!this.has(k)) { this.s.k.push(k); this.c.keep(); } }
  count(k: string, by = 0) { const n = (this.s.n[k] ?? 0) + by; if (by) { this.s.n[k] = n; this.c.keep(); } return n; }
  /** What is on a screen this moment. */
  screen(): OnScreen {
    if (this.out && this.at === this.c.time) return this.out; const s = this.s, now = this.now, k = this.clock; this.at = this.c.time;
    const mode: OnScreen['mode'] = this.seized ? (['tapes', 'tapes', 'own', 'quiet'] as const)[s.s]! : this.speech ? 'speech' : this.live ? 'live' : this.cut.length && (now.show === 'news' || now.show === 'weather' || now.show === 'cook') ? 'cut' : 'show';
    return (this.out = { now, mood: this.mood, his: this.R.flies('voice') && !this.seized, mode, cut: this.cut, live: this.live, ills: this.speech ? [...this.speech.up.keys()] : [], tall: this.speech?.tall, says: this.says(), sky: s.wt > k ? s.we : 0, quote: s.qt > k ? s.q : '', round: this.round });
  }
  /** Something has been done: the first time it counts for what it says, and after that for less. Other wards hear about it too. */
  deed(key: string, sway: number, why: string, others: Partial<Record<WardId, number>> = {}): boolean { const n = this.R.do(key); this.R.sway('voice', n === 1 ? sway : sway * (n === 2 ? 0.4 : 0.15), why); for (const [w, by] of Object.entries(others)) this.R.sway(w as WardId, n === 1 ? by : by * 0.25); return n === 1; }
  everywhere(by: number, not: WardId = 'voice') { return Object.fromEntries(WARD_IDS.filter((w) => w !== not).map((w) => [w, by])) as Partial<Record<WardId, number>>; }
}
export function airOf(c: Ctx): Air { let a = all.get(c); if (!a) all.set(c, (a = new Air(c))); return a; }
/** Puts the programme on the screens in the street, for as long as somebody is on the planet. */
export function onScreens(a: Air) { const f: NonNullable<typeof AIR.paint> = (g, w, h, t, n) => { const s = a.screen(); if (n !== SHOW.his && !a.seized) return false; /* His own little channel still has its turns, when nothing is going on. */ if (s.mode === 'show' && s.his && Math.floor(t / 45) % 4 === 3) return false; broadcast(g, w, h, t, s); return true; }; AIR.paint = f; return () => { if (AIR.paint === f) AIR.paint = null; }; }
