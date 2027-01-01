import { SHOTS, type RollId } from './plan';
import { Lamps, type Hue } from './lamps';
import type { Ball, Hit, Sim } from './sim';

/** What the display is showing. `big` lines are twice the size. */
export interface Page { kind: 'say' | 'jackpot' | 'coin' | 'dark' | 'house' | 'owner' | 'hole' | 'jail' | 'lost' | 'saved' | 'tilt' | 'ramp' | 'bonus' | 'top' | 'gems'; a: string; b?: string; secs: number; pri: number }
export type Cut = 'ramp' | 'scoop' | 'lost' | 'owner';
export type Noise = 'bumper' | 'sling' | 'drop' | 'gold' | 'gem' | 'bank' | 'spin' | 'lane' | 'lanes' | 'orbit' | 'ramp' | 'scoop' | 'spit' | 'flip' | 'unflip' | 'knock' | 'clack' | 'launch' | 'drain' | 'saved' | 'jackpot' | 'super' | 'start' | 'done' | 'tilt' | 'warn' | 'jail' | 'dark' | 'relight' | 'over' | 'bonus' | 'extra' | 'owner' | 'last' | 'coin' | 'kick' | 'fell' | 'near';
export interface Host {
  page(p: Page): void; noise(n: Noise, k?: number, x?: number): void; shout(who: string, line: string): void; cut(c: Cut, b: Ball | null): void;
  /** Something said goes on for good. */ keep(what: string): void; forget(what: string): void; has(what: string): boolean;
  /** A game has ended with so many points. */ score(n: number): void; /** The owner has seen it, and the high score is beaten. */ won(): void; shake(k: number): void;
}
/** Who is stuck in here. The number is what the ball is called in the sim. */
export const CAST = { 1: { name: 'Sixpence', css: '#ffb347' }, 2: { name: 'The Colonel', css: '#7dffb0' }, 3: { name: 'Hob', css: '#ff7a9c' }, 9: { name: 'The House', css: '#c8b8ff' } } as const;
export const NAN = 'Nan Tucker', FIRST = 100_000_000;
export const BOARD: readonly [string, number][] = [[NAN, FIRST], ['The Colonel', 62_500_000], ['Sixpence', 31_000_000], ['Hob', 12_750_000], ['Little Grim', 6_000_000]];
export const CHAPTERS = [
  { id: 'dark', name: 'Lights out', what: 'Hit anything to bring the light back', need: 20, secs: 75, hue: 'violet' as Hue }, { id: 'coin', name: 'The coin', what: 'Follow the lit shot', need: 3, secs: 110, hue: 'gold' as Hue }, { id: 'house', name: 'The house ball', what: 'Drain the black ball. Keep yours', need: 2, secs: 110, hue: 'red' as Hue },
] as const;
export const points = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ',');
const LINES = {
  loose: [['Sixpence', 'I’m out! Eleven years! Which way is out?'], ['The Colonel', 'Nobody panic. I have been hit by this bumper before.'], ['Hob', 'Is it still Tuesday?'], ['Sixpence', 'Mind the paint! There isn’t any paint. Mind it anyway.'], ['The Colonel', 'Free at last! Free at l… oh, a slingshot.']],
  bang: [['Sixpence', 'Ow. Sorry. Ow.'], ['The Colonel', 'I had right of way, sir!'], ['Hob', 'Do that again. No, don’t.']], gone: [['Sixpence', 'Save my seat!'], ['The Colonel', 'I meant to do that.'], ['Hob', 'Down I go. Same as ever.']],
  swap: [['Sixpence', 'Oi! That’s my ball you’ve climbed into!'], ['Hob', 'Oh, hello. Budge up.'], ['The Colonel', 'I yield the ball. Under protest.']],
} as const;

/** What counts, what for, and what happens next. Knows the table through `Sim` and tells everybody else through `Host`. */
export class Rules {
  phase: 'idle' | 'lane' | 'play' | 'bonus' | 'over' = 'idle';
  score = 0; ball = 1; extra = 0; mult = 1; bonus = 0; saver = 0; time = 0;
  readonly lane = [false, false, false]; readonly gold = [false, false]; readonly gem = [false, false, false]; cells = 0; kick = true;
  /** The chapter being played, what has been done of it, and seconds left. */ chapter = -1; count = [0, 0, 0]; left = 0; private coinAt = 1; private coinWas = -1;
  /** Three pirates loose. */ jail = false; private jack = 0; private jacks = 0;
  /** The owner has come back: which of the six are done, and whether only the last one is left. */ owner = false; hit = [false, false, false, false, false, false]; last = false; /** Seconds since the owner came, for whoever draws them. */ ownerT = 0; beaten = false;
  /** How many balls of the player's are still to come out by themselves. */ private due: { t: number; who: number; go: 'lane' | 'hole' }[] = [];
  private combo = 0; private comboT = 0; private bankT = 0; private galleryT = 0; private hold = 0; private said = 0; private houseT = 0; private fresh = true; private nan = 0; private gems = 0; private spun = 0; private warned = 0; private tiltT = 0; private jumped = false; private skill = 0; tilted = false; private auto = 0; private endT = 0;
  constructor(readonly sim: Sim, readonly lamps: Lamps, private host: Host, private rng: () => number, /** The score to beat. */ public top = FIRST, /** Nobody is playing: no words, no shouting, nothing kept. */ public demo = false) {}
  /** What was done of a chapter, or of the owner’s six, is not lost with the ball, nor with the game. */
  private recall() { const H = this.host; CHAPTERS.forEach((c, i) => { let n = 0; if (i && !H.has(c.id)) while (n < c.need - 1 && H.has(`${c.id}${n + 1}`)) n++; this.count[i] = n; }); for (let i = 0; i < 6; i++) this.hit[i] = H.has(`shot${i}`); }
  private mark(i: number) { this.host.keep(`${CHAPTERS[i]!.id}${this.count[i]}`); }
  get done() { return CHAPTERS.filter((c) => this.host.has(c.id)).length; }
  get mine() { return this.sim.balls.find((b) => b.who === 0) ?? null; }
  get bankDown() { return this.sim.down.every(Boolean); }
  /** The hole does something now. */ get scoopLit() { return this.chapter < 0 && !this.jail && !this.owner && (this.bankDown || this.done === 3); }
  private page(kind: Page['kind'], a: string, b?: string, secs = 1.6, pri = 1) { this.host.page({ kind, a, b, secs, pri }); }
  private say(l: readonly (readonly [string, string])[], gap = 5) { if (this.demo || this.time - this.said < gap) return; this.said = this.time; const [w, t] = l[Math.floor(this.rng() * l.length)]!; this.host.shout(w, t); }
  private tell(who: string, line: string) { if (!this.demo) { this.said = this.time; this.host.shout(who, line); } }
  add(n: number, why = '') { if (this.tilted) return; this.score += n; if (why) this.page('say', why, points(n), 1.1, 1); if (!this.demo && !this.beaten && !this.owner && this.score > this.top) { this.beat(); } }
  private beat() { this.beaten = true; this.page('top', 'New high score', points(this.score), 3.5, 5); this.host.noise('super'); this.lamps.show('spin', 3, 0, 0, 'gold'); this.host.keep('top'); this.tell(NAN, 'That’s my score you’re standing on, dear.'); this.host.won(); }

  start() {
    this.sim.clear(); this.sim.down.fill(this.done < 3 && !this.demo); this.score = 0; this.ball = 1; this.extra = 0; this.beaten = false; this.cells = 0; this.gems = 0; this.nan = 0; this.owner = false; this.last = false; this.jail = false; this.chapter = -1; this.recall();
    if (!this.demo) { this.host.noise('coin'); this.tell(NAN, this.host.has('over') ? 'Back again? I’ve had a little practice since.' : 'A hundred million, that is. Take your time, dear. I have.'); } this.next();
  }
  private next() {
    this.sim.clear(); this.due = []; this.tilted = false; this.sim.dead = false; this.sim.shut = false; this.warned = 0; this.mult = 1; this.bonus = 0; this.kick = true; this.lane.fill(false); this.saver = 0; this.fresh = true; this.hold = 0; this.phase = 'lane'; this.sim.add(0);
    this.page('say', `Ball ${this.ball}`, this.demo ? 'Demonstration' : 'Hold space, let go', 2.4, 3); this.lamps.show('up', 0.9);
  }
  flipped() { const l = this.lane, a = l[0]!; l[0] = l[1]!; l[1] = l[2]!; l[2] = a; }
  /** Somebody has leaned on the machine. */
  nudge(dx: number) {
    if (this.phase !== 'play' || this.tilted) return; this.sim.nudge(dx, -850); this.host.shake(0.5); this.tiltT += 1; this.host.noise('near');
    if (this.tiltT > 2.6) { this.tilted = true; this.sim.dead = true; this.kick = false; this.saver = 0; this.lamps.general = 0; this.page('tilt', 'Tilt', undefined, 3, 9); this.host.noise('tilt'); this.tell(NAN, 'Now then. You broke it. It’ll be all right in a minute.'); }
    else if (this.tiltT > 1.3) { this.warned++; this.page('tilt', 'Careful', 'It will tilt', 1.3, 6); this.host.noise('warn'); }
  }
  get shotLit(): boolean[] {
    return SHOTS.map((s, i) => (this.owner ? (this.last ? i === 3 : !this.hit[i]) : this.chapter === 1 ? i === this.coinAt : this.jail ? s.id === 'rampL' || s.id === 'rampR' || (i === 3 && this.jacks >= 3) : i === 3 ? this.scoopLit : i === 2 ? !this.bankDown && this.chapter < 0 : false));
  }
  on(h: Hit) {
    const H = this.host, L = this.lamps;
    switch (h.t) {
      case 'flip': if (h.on) { this.flipped(); H.noise('flip', 1, h.id === 1 ? 1 : -1); } else H.noise('unflip'); return;
      case 'knock': H.noise('knock', Math.min(1, h.v / 5000), h.b.x / 2800); return;
      case 'clack': H.noise('clack', Math.min(1, h.v / 4000)); if (h.b.who === 9 || h.o.who === 9) { this.add(50_000); const o = h.b.who === 9 ? h.b : h.o; o.vz += 900; } else this.say(LINES.bang, 9); return;
      case 'fell': H.noise('fell'); return;
      case 'drain': return this.drained(h.b);
    }
    if (this.tilted) { if (h.t === 'scoop') this.hold = 0.8; return; }
    switch (h.t) {
      case 'bumper': this.add(5000 * this.mult); L.hit(`bump${h.id}`, 2.6); H.noise('bumper', h.id, h.b.x / 2800); H.shake(0.12); this.lit(1); break;
      case 'sling': if (h.id === 2) { this.kick = false; L.show('up', 0.5, 0, 0, 'green'); H.noise('kick'); this.page('saved', 'Kicked back', undefined, 1.2, 3); break; } this.add(1000); L.hit(`sling${h.id}`, 2.4); H.noise('sling', h.id, h.id ? 0.5 : -0.5); H.shake(0.08); this.lit(1); break;
      case 'drop': this.add(25_000); L.hit(`drop${h.id}`, 2); H.noise('drop', h.id); H.shake(0.1); this.lit(1); this.shot(2, h.b); if (this.bankDown) { this.add(250_000); this.bankT = this.owner ? 0.6 : 0; if (this.chapter < 0 && !this.owner && !this.jail) { this.page('say', 'Scoop is lit', this.done === 3 ? 'The owner' : CHAPTERS[this.nextChapter()]!.name, 2, 3); H.noise('bank'); L.show('out', 0.8, 380, -1270, 'white'); } } break;
      case 'gold': this.gold[h.id] = true; this.add(20_000); L.hit(`gold${h.id}`, 2); H.noise('gold', h.id); this.lit(1); if (this.gold.every(Boolean)) { this.gold.fill(false); this.saver = Math.max(this.saver, 10); this.add(150_000, 'Ball saver on'); } break;
      case 'gem': if (!this.gem[h.id]) { this.gem[h.id] = true; this.add(150_000); } else this.add(20_000); L.hit(`gem${h.id}`, 2.4); H.noise('gem', h.id); this.lit(1); if (this.gem.every(Boolean)) this.allGems(); break;
      case 'roll': this.rolled(h.id, h.v, h.b); break;
      case 'rampIn': H.noise('spin', 0.3); break;
      case 'rampBack': H.noise('near'); break;
      case 'ramp': this.ramp(h.id, h.b); break;
      case 'rampOut': if (h.id === 1) { this.galleryT = 13; this.sim.shut = false; this.gem.fill(false); this.page('gems', 'The gallery', 'Hit all three', 2, 2); } break;
      case 'scoop': this.scooped(h.b); break;
      case 'out': if (h.b.who === 0 && this.phase === 'lane') { this.phase = 'play'; if (this.fresh) { this.saver = this.ball === 1 ? 24 : 18; this.fresh = false; this.skill = 2.6; this.jumped = false; } } break;
    }
  }
  /** Chapter two: every knock lets some light in. */
  private lit(n: number) { if (this.chapter !== 0) return; this.count[0]! += n; this.host.noise('relight', Math.min(1, this.count[0]! / CHAPTERS[0].need)); this.add(60_000); if (this.count[0]! >= CHAPTERS[0].need) this.finished(); }
  private rolled(id: RollId, v: number, b: Ball) {
    const H = this.host, L = this.lamps;
    if (id === 'spinL' || id === 'spinR') { this.spun = Math.min(14, 3 + v / 900); this.add(3000 * Math.round(this.spun)); H.noise('spin', Math.min(1, v / 9000)); this.lit(1); return; }
    if (id === 'orbitL' || id === 'orbitR') { if (b.lane) return; const i = id === 'orbitL' ? 0 : 5; this.chain(75_000, i ? 'Right loop' : 'Left loop'); H.noise('orbit'); L.show('spin', 0.7, 0, -3200, 'green'); this.shot(i, b); this.lit(2); return; }
    const k = ['laneA', 'laneB', 'laneC'].indexOf(id);
    if (k >= 0) {
      if (b.vz < 0) return; const first = !this.lane[k]; this.lane[k] = true; this.add(first ? 20_000 : 5000); L.hit(`lane${k}`, 1.8); H.noise('lane', k); this.lit(1);
      if (this.skill > 0 && k === 1 && !this.jumped) { this.jumped = true; this.add(500_000, 'Skill shot'); H.noise('bank'); }
      if (this.lane.every(Boolean)) { this.lane.fill(false); this.mult = Math.min(5, this.mult + 1); this.kick = true; this.add(150_000); this.page('say', `Bonus x${this.mult}`, 'Kickback on', 1.6, 2); H.noise('lanes'); L.show('down', 0.8, 0, 0, 'gold'); } return;
    }
    const q = ['outL', 'inL', 'inR', 'outR'].indexOf(id); if (q >= 0) { this.add(q % 3 ? 5000 : 50_000); L.hit(`low${q}`, 1.6); H.noise(q % 3 ? 'lane' : 'near', 3); }
  }
  private chain(n: number, why: string) { this.combo = this.comboT > 0 ? Math.min(6, this.combo + 1) : 1; this.comboT = 5; this.bonus += 10_000; this.add(n * this.combo, this.combo > 1 ? `${this.combo}x combo` : why); }
  private ramp(id: number, b: Ball) {
    const H = this.host; this.chain(120_000, id ? 'Right ramp' : 'Left ramp'); H.noise('ramp', this.combo / 6); this.lamps.show('up', 0.7, 0, 0, 'cyan'); if (b.who === 0) H.cut('ramp', b); const was = this.jail, busy = this.owner || this.chapter >= 0; this.shot(id ? 4 : 1, b); this.lit(2);
    if (!was && !busy && !this.jail) { this.cells++; if (this.cells >= 3) this.breakOut(); else this.page('jail', this.cells === 2 ? 'One lock left' : 'A lock is off', 'Shoot the ramps', 1.8, 2); }
  }
  private breakOut() {
    this.cells = 0; this.jail = true; this.jack = 500_000; this.jacks = 0; this.saver = Math.max(this.saver, 16); this.due.push({ t: 0.6, who: 1, go: 'lane' }, { t: 2, who: 2, go: 'lane' }); this.page('jail', 'Jailbreak', 'Ramps are jackpots', 3, 5); this.host.noise('jail'); this.lamps.show('strobe', 1.6, 0, 0, 'cyan'); this.host.shake(0.6); this.say(LINES.loose, 0);
  }
  private allGems() { this.gem.fill(false); this.galleryT = 0; this.sim.shut = true; this.gems++; this.lamps.show('rain', 1.6, 0, 0); if (this.gems === 1) { this.extra++; this.add(1_000_000); this.page('gems', 'Extra ball', undefined, 2.6, 5); this.host.noise('extra'); } else { this.add(1_500_000, 'All three gems'); this.host.noise('super'); } }
  /** One of the six has been made. */
  private shot(i: number, b: Ball) {
    if (b.who === 9) return; const H = this.host;
    if (this.owner) {
      if (this.last) return; if (this.hit[i]) return; this.hit[i] = true; this.host.keep(`shot${i}`); const n = this.hit.filter(Boolean).length; this.add(6_000_000); this.saver = Math.max(this.saver, 15); this.page('jackpot', points(6_000_000), n < 6 ? `${6 - n} to go` : 'Now the scoop', 2, 6); H.noise('jackpot', n / 6); H.shake(0.8); this.lamps.show('out', 0.9, SHOTS[i]!.at[0], SHOTS[i]!.at[1], 'gold');
      if (n === 6) { this.last = true; this.saver = Math.max(this.saver, 25); this.tell(NAN, 'One more. In the hole, dear. Don’t rush it. Well, rush it a bit.'); H.noise('last'); } return;
    }
    if (this.chapter === 1 && i === this.coinAt) {
      this.count[1]!++; this.add(500_000 * this.count[1]!, 'You nearly had it'); H.noise('coin'); this.lamps.show('out', 0.7, SHOTS[i]!.at[0], SHOTS[i]!.at[1], 'gold'); this.left = Math.max(this.left, 40); this.saver = Math.max(this.saver, 10); this.mark(1); if (this.count[1]! >= CHAPTERS[1].need) this.finished(); else this.roll(); return;
    }
    if (this.jail && (i === 1 || i === 4)) { this.jacks++; this.add(this.jack); this.page('jackpot', points(this.jack), this.jacks >= 3 ? 'Super in the scoop' : 'Jackpot', 1.8, 4); H.noise('jackpot', Math.min(1, this.jacks / 5)); this.jack += 250_000; H.shake(0.5); this.lamps.show('strobe', 0.8, 0, 0, 'pink'); }
  }
  /** The coin rolls on to another shot, never the one it was at. */
  private roll() { const from = [0, 1, 3, 4, 5].filter((i) => i !== this.coinAt && i !== this.coinWas); this.coinWas = this.coinAt; this.coinAt = from[Math.floor(this.rng() * from.length)]!; this.page('coin', `To the ${SHOTS[this.coinAt]!.name}`, `${CHAPTERS[1].need - this.count[1]!} to go`, 1.8, 3); }
  private nextChapter() { const i = CHAPTERS.findIndex((c) => !this.host.has(c.id)); return i < 0 ? 0 : i; }
  private scooped(b: Ball) {
    const H = this.host; if (b.who === 9) { this.hold = 0.8; return; } this.add(50_000); this.bonus += 5000; H.noise('scoop'); this.lamps.hit('scoop', 3); this.hold = 0.9;
    if (this.owner && this.last) return this.finale(b); const before = this.owner || (this.chapter === 1 && this.coinAt === 3); this.shot(3, b); if (before) return void (this.hold = 0.8);
    if (this.jail) { if (this.jacks >= 3) { this.jacks = 0; this.add(2_500_000); this.page('jackpot', points(2_500_000), 'Super jackpot', 2.4, 6); H.noise('super'); H.shake(1); this.lamps.show('rain', 1.5); } return; }
    if (this.chapter >= 0) { this.left += 10; this.add(100_000, 'Ten seconds more'); return; }
    if (!this.scoopLit) { this.page('hole', 'Nobody home', 'Drop four targets', 1.4, 2); return; }
    H.cut('scoop', b); this.hold = 3.4; if (this.done === 3) return this.comeBack(); const i = (this.chapter = this.nextChapter()), c = CHAPTERS[i]!; this.sim.down.fill(false); this.left = c.secs; this.saver = Math.max(this.saver, 25); H.noise('start', i);
    this.page((['dark', 'coin', 'house'] as const)[i]!, c.name, c.what, 3.6, 7);
    if (i === 1) { this.coinAt = [1, 4][Math.floor(this.rng() * 2)]!; this.coinWas = -1; this.tell(NAN, 'Somebody put a coin in, years ago, and walked off. It’s still rolling.'); }
    else if (i === 0) { this.lamps.general = 0; this.tell(NAN, 'Oh, the lights. They do that. Give it a good thump.'); H.noise('dark'); } else { this.houseT = 3; this.tell('The House', 'My turn.'); }
  }
  private finished() {
    const c = CHAPTERS[this.chapter]!, i = this.chapter; this.host.keep(c.id); this.chapter = -1; /* Half the way to the next one is a present. */ this.sim.down[0] = this.sim.down[3] = true; this.lamps.general = 1; this.add(3_000_000); this.saver = Math.max(this.saver, 8); this.page('jackpot', c.name, 'Done. 3,000,000', 3, 7); this.host.noise('done'); this.lamps.show('rain', 2.2); this.host.shake(0.6);
    if (i === 2) this.tell(NAN, 'Oh, all right, that was me. I’ve been the ball in here for sixty years. You do get lonely.'); else if (i === 1) this.tell(NAN, 'Caught it! Now whose coin was it, I wonder? They never said they’d finished.');
    if (this.done === 3) { this.sim.down.fill(true); this.page('say', 'Scoop is lit', 'For the owner', 3, 7); this.tell(NAN, 'Hush. Do you hear that? Somebody’s coming back.'); }
  }
  private failed() { const c = this.chapter; this.chapter = -1; this.lamps.general = 1; this.sim.down.fill(true); for (const b of [...this.sim.balls]) if (b.who === 9) this.sim.drop(b); this.page('say', 'Out of time', c >= 0 ? 'Scoop to go on' : '', 2, 4); this.host.noise('near'); }
  /** The one who put the coin in has come to finish the game. */
  private comeBack() {
    this.owner = true; this.last = this.hit.every(Boolean); this.ownerT = 0; this.sim.down.fill(false); this.saver = 45; this.hold = 5.5; this.lamps.general = 1; this.host.cut('owner', null); this.page('owner', 'The owner', this.last ? 'One shot: the scoop' : 'Every shot, once each', 5.5, 8); this.host.noise('owner'); this.host.shake(1.2);
    this.due.push({ t: 6.6, who: 1, go: 'lane' }, { t: 8, who: 2, go: 'lane' }, { t: 9.4, who: 3, go: 'lane' });
  }
  private finale(b: Ball) {
    this.owner = false; this.last = false; this.hit.fill(false); this.hold = 7; for (const [i, c] of CHAPTERS.entries()) { this.host.forget(c.id); for (let n = 1; n <= CHAPTERS[i]!.need; n++) this.host.forget(`${c.id}${n}`); } for (let i = 0; i < 6; i++) this.host.forget(`shot${i}`); this.count = [0, 0, 0]; this.saver = 20;
    // Whoever finishes the game has the high score: that is what it was for.
    const prize = Math.max(50_000_000, Math.ceil((this.top + 5_000_000 - this.score) / 1e6) * 1e6); this.score += prize; this.page('top', 'Game complete', points(prize), 7, 9); this.host.noise('super'); this.lamps.show('spin', 5, 0, 0, 'gold'); this.lamps.show('rain', 6); this.host.shake(1.4); this.host.cut('owner', b);
    for (const o of [...this.sim.balls]) if (o !== b) this.sim.drop(o); this.due = []; this.beaten = true; this.host.keep('top'); this.tell(NAN, 'They’re clapping. Look at that. Sixty years, and they’re clapping. Well played, dear.'); this.host.won();
  }
  private drained(b: Ball) {
    const S = this.sim, H = this.host; S.drop(b);
    if (b.who === 9) { if (this.chapter === 2) { this.count[2]!++; this.mark(2); this.saver = Math.max(this.saver, 10); this.add(750_000); H.noise('jackpot', 0.5); if (this.count[2]! >= CHAPTERS[2].need) this.finished(); else { this.page('house', `${CHAPTERS[2].need - this.count[2]!} to go`, 'It is coming back', 2, 4); this.houseT = 2; } } return; }
    if ((this.saver > 0 || (this.owner && this.ownerT < 45)) && !this.tilted) { H.noise('saved'); this.page('saved', b.who ? 'Again' : 'Ball saved', undefined, 1.5, 4); this.due.push({ t: 0.7, who: b.who, go: 'lane' }); if (b.who === 0) this.lamps.hit('again', 2); return; }
    const rest = S.balls.filter((o) => o.who !== 9);
    if (b.who === 0 && (rest.length || this.due.some((d) => d.who > 0 && d.who < 9))) { const o = rest[0]; if (o) o.who = 0; else this.due.find((d) => d.who > 0 && d.who < 9)!.who = 0; H.noise('drain'); this.say(LINES.swap, 2); }
    else if (b.who) { H.noise('drain', 0.4); this.say(LINES.gone, 4); }
    if (S.balls.filter((o) => o.who !== 9).length + this.due.filter((d) => d.who !== 9).length <= 1 && this.jail) { this.jail = false; this.page('say', 'Locked up again', undefined, 1.4, 2); }
    if (!S.balls.some((o) => o.who === 0) && !this.due.some((d) => d.who === 0)) this.lose();
  }
  private lose() {
    for (const o of [...this.sim.balls]) this.sim.drop(o); this.due = []; if (this.chapter >= 0) { this.chapter = -1; this.sim.down.fill(true); } if (this.owner) this.sim.down.fill(true); this.owner = false; this.last = false; this.jail = false; this.lamps.general = 1; this.phase = 'bonus'; this.endT = this.demo ? 1.4 : 3.4; const n = this.tilted ? 0 : (this.bonus + 50_000) * this.mult; this.tilted = false; this.score += n; this.host.noise('drain'); if (!this.demo && !this.beaten && this.score > this.top) this.beat();
    this.page('lost', n ? points(n) : 'No bonus', n ? `Bonus x${this.mult}` : undefined, 3, 8); this.host.cut('lost', null); this.lamps.show('down', 1.4, 0, 0, 'red'); if (n) this.host.noise('bonus');
  }
  /** Leaves the table at once: whatever was being played is over. */
  stop() { this.sim.clear(); this.due = []; this.owner = this.jail = false; this.last = false; this.chapter = -1; this.phase = 'idle'; this.lamps.general = 1; this.sim.dead = false; }
  /** Cuts short whatever is being shown while the ball waits. */
  hurry() { if (this.hold > 0.7 && !this.last) this.hold = 0.7; if (this.phase === 'bonus') this.endT = Math.min(this.endT, 0.2); }

  update(dt: number) {
    this.time += dt; const S = this.sim, H = this.host; this.tiltT = Math.max(0, this.tiltT - dt * 0.45); this.comboT -= dt; if (this.owner) this.ownerT += dt; if (this.spun > 0) this.spun = Math.max(0, this.spun - dt * 5);
    if (this.phase === 'play' && !S.balls.some((b) => b.held)) { this.saver = Math.max(0, this.saver - dt); this.skill -= dt; }
    S.kickback = this.kick && this.phase === 'play' && !this.tilted;
    for (const d of [...this.due]) { d.t -= dt; if (d.t > 0 || S.waiting) continue; this.due.splice(this.due.indexOf(d), 1); if (d.go === 'lane') { S.add(d.who); if (d.who || this.phase === 'play') this.auto = 0.35; } else { const b = S.add(d.who, 0, 0); S.spit(b); H.noise('spit'); } }
    if (this.auto > 0 && (this.auto -= dt) <= 0) { if (S.waiting) { S.plunge(0.62 + 0.38 * this.rng()); H.noise('launch', 0.8); } }
    else if (this.auto <= 0 && this.phase === 'play' && S.waiting) this.auto = 0.5;
    const held = S.balls.find((b) => b.held); if (held && (this.hold -= dt) <= 0) { S.spit(held); H.noise('spit'); H.shake(0.3); }
    if (this.galleryT > 0 && (this.galleryT -= dt) <= 0) S.shut = true;
    if (this.bankT > 0 && (this.bankT -= dt) <= 0) S.down.fill(false);
    if (this.chapter >= 0 && !held) {
      if ((this.left -= dt) <= 0) this.failed(); else if (this.chapter === 0) this.lamps.general = 0.75 * (this.count[0]! / CHAPTERS[0].need) ** 1.5;
      if (this.chapter === 2 && !S.balls.some((b) => b.who === 9) && (this.houseT -= dt) <= 0) { const b = S.add(9, 0, 0); S.spit(b); H.noise('spit'); }
    }
    if (this.phase === 'bonus' && (this.endT -= dt) <= 0) {
      if (this.extra > 0) { this.extra--; this.next(); this.page('gems', 'Same player', 'Shoots again', 2, 4); } else if (++this.ball > 3) { this.phase = 'over'; this.page(this.beaten ? 'top' : 'say', 'Game over', points(this.score), 5, 7); H.noise('over'); if (!this.demo) { H.score(this.score); if (!this.beaten) this.tell(NAN, this.score > this.top * 0.5 ? 'Ooh, that was close. I had to sit down.' : 'Hard luck, dear. Again?'); } } else this.next();
    }
    if (!this.demo && this.phase === 'play') { const m = [0.25, 0.5, 0.8][this.nan]; if (m && this.score > this.top * m) { this.nan++; this.say([[NAN, ['Not bad. I was that good when I was nine.', 'Halfway! I’ve put the kettle on.', 'You’re making me nervous. I don’t get nervous.'][this.nan - 1]!]], 1); } }
    this.shine();
  }
  private shine() {
    const L = this.lamps, t = this.time, blink = (hz: number, o = 0) => (Math.sin((t * hz + o) * 6.283) > -0.2 ? 1 : 0.08), lit = this.shotLit, dim = this.chapter === 0 || this.tilted ? 0.05 : 0.16, idle = this.phase === 'idle' || this.phase === 'over';
    const hue: Hue | null = this.owner ? (['gold', 'pink', 'cyan', 'white', 'violet', 'green'] as const)[Math.floor(t * 3) % 6]! : this.chapter === 1 ? 'gold' : this.jail ? 'pink' : null;
    lit.forEach((on, i) => { L.set(`shot${i}`, on ? blink(2.2) : dim, on ? hue : null); L.set(`jack${i}`, (this.owner && !this.hit[i]) || (this.jail && on) ? blink(4) : this.owner ? 0.9 : dim * 0.6, this.owner && this.hit[i] ? 'green' : null); for (let k = 0; k < 3; k++) L.set(`run${i}${k}`, on ? (Math.floor(t * 9) % 4 === 3 - k ? 1 : 0.12) : dim * 0.5, on ? hue : null); });
    for (let i = 0; i < 3; i++) { L.set(`lane${i}`, this.lane[i] ? 1 : this.skill > 0 || this.phase === 'lane' ? (i === 1 ? blink(3) : dim) : dim); L.set(`cell${i}`, this.cells > i || this.jail ? 1 : i === this.cells && !this.owner && this.chapter < 0 ? blink(1) * 0.6 : dim); L.set(`gem${i}`, this.gem[i] ? 1 : this.galleryT > 0 ? blink(3, i / 3) : 0.1); }
    CHAPTERS.forEach((c, i) => L.set(`chap${i}`, this.host.has(c.id) ? 1 : this.chapter === i ? blink(3) : this.scoopLit && this.nextChapter() === i ? blink(1.2) : dim));
    L.set('owner', this.owner ? 1.3 : this.done === 3 ? blink(2) : dim); for (let i = 0; i < 4; i++) L.set(`drop${i}`, this.sim.down[i] ? 1 : dim); for (let i = 0; i < 2; i++) L.set(`gold${i}`, this.gold[i] ? 1 : dim * 1.5);
    for (let i = 0; i < 4; i++) L.set(`mult${i}`, this.mult > i + 1 ? 1 : dim); L.set('kick', this.kick ? 1 : dim * 0.6); L.set('again', this.saver > 0 ? blink(this.saver < 4 ? 5 : 2) : this.extra ? 1 : dim); L.set('low0', this.kick ? 0.8 : dim); L.set('low1', dim * 2); L.set('low2', dim * 2); L.set('low3', dim);
    for (let i = 0; i < 24; i++) L.set(`ring${i}`, idle ? (Math.floor(t * 8 + i) % 4 ? 0.12 : 1) : this.chapter >= 0 ? (i / 24 < this.left / CHAPTERS[this.chapter]!.secs ? 0.9 : 0.06) : Math.floor(t * 3 + i) % 6 ? 0.12 : 0.6);
    L.set('scoop', lit[3] ? 1.2 * blink(2.2) : 0.35, hue); L.wash = this.owner ? 'violet' : this.jail ? 'cyan' : this.chapter === 2 ? 'red' : this.chapter === 1 ? 'gold' : this.chapter === 0 ? 'violet' : 'white';
  }
  /** For the corner of the screen: what is going on, and what to do about it. */
  goal(): { title: string; step: string } {
    if (this.phase === 'over' || this.phase === 'idle') return { title: 'The Big Table', step: 'Press L to play' }; if (this.phase === 'lane') return { title: `Ball ${this.ball} of 3`, step: 'Hold Space to pull the plunger back, then let go' };
    if (this.owner) return this.last ? { title: 'The owner', step: 'One last shot: into the scoop' } : { title: 'The owner', step: `Hit every flashing arrow once. ${this.hit.filter((x) => !x).length} to go` };
    if (this.chapter >= 0) { const c = CHAPTERS[this.chapter]!, n = Math.max(0, c.need - this.count[this.chapter]!); return { title: c.name, step: this.chapter === 1 ? `Follow the coin: shoot the ${SHOTS[this.coinAt]!.name}. ${n} to go` : `${c.what}. ${n} to go` }; }
    if (this.jail) return { title: 'Jailbreak', step: this.jacks >= 3 ? 'Super jackpot in the scoop' : 'Shoot either ramp for a jackpot' };
    if (this.scoopLit) return { title: this.done === 3 ? 'The owner is coming' : 'Next chapter', step: 'Shoot the ball into the scoop, in the middle' };
    return { title: 'Light the scoop', step: `Knock down the targets in the middle. ${this.sim.down.filter((d) => !d).length} to go` };
  }
  get spinning() { return this.spun; }
}
