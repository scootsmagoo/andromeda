import type { Rgb } from '../../../core/math';
import { ROUND, STEP, route, spot, whereIs, wrap, type P, type SpotId } from './plan';

/**
 * Four minutes of a Tuesday. Everybody aboard goes by a list of when to be where, and where they are is worked out from the time alone,
 * so the day can be run on, held, or run backwards. Telling somebody something tears up the rest of their list and writes another.
 */
export const DAY = 240, RED = 150, TAKEN = 78, LIT = 116, DROP = 100, HID = 36;
export type Who = 'ada' | 'tobias' | 'bram' | 'odile' | 'fen' | 'silas' | 'holt' | 'juno' | 'linnet' | 'pym' | 'dobbs';
export type Pose = 'stand' | 'work' | 'sit' | 'sleep' | 'carry' | 'churn' | 'snip' | 'reach' | 'call' | 'hands' | 'read' | 'sweep' | 'wave' | 'lever' | 'clap';
/** `cast` and `coat` as in crowd.ts. */
export interface Soul { name: string; title: string; seed: number; sex: 'male' | 'female'; old?: boolean; cast: number; coat: Rgb; trim: Rgb }
export const SOULS: Record<Who, Soul> = {
  ada: { name: 'The woman at the clock', title: 'Keeps the clock', seed: 0x7a01, sex: 'female', old: true, cast: 0, coat: [0.055, 0.1, 0.17], trim: [0.5, 0.34, 0.1] },
  tobias: { name: 'Tobias', title: 'Bakes', seed: 0x7a02, sex: 'male', cast: 0, coat: [0.55, 0.52, 0.45], trim: [0.42, 0.14, 0.06] },
  bram: { name: 'Bram', title: 'Cooks', seed: 0x7a13, sex: 'male', cast: 1, coat: [0.4, 0.16, 0.09], trim: [0.6, 0.55, 0.45] },
  odile: { name: 'Odile', title: 'Engineer', seed: 0x7a04, sex: 'female', cast: 1, coat: [0.1, 0.16, 0.2], trim: [0.5, 0.3, 0.05] },
  fen: { name: 'Fen', title: 'Apprentice engineer', seed: 0x7a05, sex: 'male', cast: 1, coat: [0.2, 0.26, 0.12], trim: [0.55, 0.36, 0.08] },
  silas: { name: 'Silas', title: 'Barber', seed: 0x7a16, sex: 'male', old: true, cast: 0, coat: [0.5, 0.5, 0.52], trim: [0.4, 0.06, 0.06] },
  holt: { name: 'Captain Holt', title: 'In charge', seed: 0x7a07, sex: 'female', old: true, cast: 6, coat: [0.06, 0.07, 0.15], trim: [0.55, 0.4, 0.12] },
  juno: { name: 'Juno', title: 'Radio', seed: 0x7a18, sex: 'female', cast: 0, coat: [0.36, 0.2, 0.36], trim: [0.55, 0.45, 0.2] },
  linnet: { name: 'Linnet', title: 'Grows things', seed: 0x7a09, sex: 'female', cast: 0, coat: [0.14, 0.3, 0.15], trim: [0.5, 0.42, 0.25] },
  pym: { name: 'Mr Pym', title: 'Waiting for the ferry', seed: 0x7a1a, sex: 'male', old: true, cast: 0, coat: [0.24, 0.18, 0.11], trim: [0.12, 0.12, 0.12] },
  dobbs: { name: 'Dobbs', title: 'Sweeps', seed: 0x7a0b, sex: 'male', cast: 5, coat: [0.5, 0.38, 0.16], trim: [0.3, 0.1, 0.05] },
};
export const WHO = Object.keys(SOULS) as Who[];
/** One line of somebody's list. Words are said so many seconds after it begins; hearing some of them teaches the player something. */
export interface Beat { t: number; at: SpotId; pose: Pose; pace?: number; say?: readonly (readonly [number, string, string?])[] }
interface Leg { t0: number; pts: P[]; upto: number[]; long: number; pace: number; f: number; pose: Pose; way: Pose }
export interface Said { t: number; who: Who; line: string; learn?: string; heard?: boolean }
export interface Being { x: number; y: number; z: number; /** Facing, flat: along the street, and across it. */ fs: number; fz: number; speed: number; pose: Pose }

const PLAIN: Record<Exclude<Who, 'dobbs'>, Beat[]> = {
  ada: [{ t: 0, at: 'clock', pose: 'hands' }, { t: 60, at: 'glass', pose: 'work', say: [[4, 'Tap, tap. There you are.', 'tap']] }, { t: 84, at: 'rail', pose: 'hands', say: [[9, 'He calls up every morning.'], [13, 'Every morning I do not answer.', 'hides']] }, { t: 112, at: 'clock', pose: 'hands' }, { t: 214, at: 'glass', pose: 'reach', say: [[14, 'Now then. Gently.']] }],
  tobias: [{ t: 0, at: 'cake', pose: 'work', say: [[6, 'Thirty-two candles. I have counted them twice.'], [30, 'Nobody is to tell her. If anybody asks, it is a pie.']] }, { t: 58, at: 'foot', pose: 'call', say: [[31, 'Ada? Are you up there, love?'], [38, 'She will have gone to see to something. She always is seeing to something.', 'calls']] }, { t: 104, at: 'cake', pose: 'work' }, { t: 138, at: 'p2', pose: 'work', say: [[44, 'There. Nobody breathe on it.'], [86, 'Where is she? It is nearly nine.']] }],
  bram: [{ t: 0, at: 'churn', pose: 'churn', say: [[10, 'If I stop it is soup. If I do not stop it is ice cream.'], [22, 'Lovely wheel, this. I asked Silas for his crank first, and he would not part with it.', 'wheelman'], [90, 'Nearly. It is thinking about it.']] }, { t: 190, at: 'p5', pose: 'carry', pace: 2.1, say: [[36, 'Ice cream. It is ice cream. I am as surprised as you are.']] }],
  odile: [{ t: 0, at: 'desk', pose: 'sleep', say: [[18, 'Mm. Four more minutes.'], [94, 'Not the little spring. The other little spring.']] }],
  fen: [{ t: 0, at: 'ladder', pose: 'reach', say: [[12, 'That is the last bulb. Now they only want something to run on.']] }, { t: 30, at: 'engineDoor', pose: 'work', pace: 1.7, say: [[33, 'Four, four, one, nine. Easy.', 'code']] }, { t: 68, at: 'alarm', pose: 'work', pace: 2, say: [[10, 'One cell. The alarm will not miss it before nine.', 'cellman']] }, { t: 82, at: 'ladder', pose: 'reach', pace: 2.1, say: [[34, 'And there was light. Do not ask me how.']] }, { t: 200, at: 'p6', pose: 'stand' }],
  silas: [{ t: 0, at: 'snip', pose: 'snip', say: [[4, 'Up we go, Captain. There. Now I can see what I am doing.'], [40, 'Hold still. An ear is not a thing I can put back.'], [84, 'Down we come. You are a new woman.', 'crank']] }, { t: 96, at: 'sweep', pose: 'sweep' }, { t: 172, at: 'p7', pose: 'stand', say: [[34, 'I would have brought a comb.']] }],
  holt: [{ t: 0, at: 'chair', pose: 'sit', say: [[14, 'Friends. No. Colleagues. No. Everybody.'], [24, 'Everybody, thirty-two years ago a very small person began to take things to pieces.'], [52, 'Is it too long? It is one page. It is one side of one page.']] }, { t: 92, at: 'askJuno', pose: 'hands', pace: 1.9, say: [[35, 'Anything from the yard, Juno?'], [43, 'Good. I should hate to be interrupted by work.']] }, { t: 142, at: 'p3', pose: 'read' }],
  juno: [{ t: 0, at: 'set', pose: 'sit', say: [[26, 'Oh no. Not today. Yards never write to say well done.']] }, { t: 32, at: 'drawer', pose: 'work', say: [[4, 'In the drawer. It can be bad news tomorrow.', 'hid']] }, { t: 44, at: 'set', pose: 'sit', say: [[86, 'Nothing, Captain. Quiet as anything.', 'lied']] }, { t: 146, at: 'phono', pose: 'work', pace: 1.8 }],
  linnet: [{ t: 0, at: 'pots', pose: 'work', say: [[8, 'Come on, you lot. Nine o’clock. I promised her.'], [100, 'Blast and botheration! Not the blue one.', 'pot']] }, { t: 112, at: 'bench', pose: 'work' }, { t: 164, at: 'p1', pose: 'carry', pace: 1.8 }],
  pym: [{ t: 0, at: 'dockWindow', pose: 'wave' }, { t: 9, at: 'dockBench', pose: 'sit' }, { t: 48, at: 'dockBoard', pose: 'hands', say: [[9, 'Wednesday. It says Wednesday. Well, it is bound to come.']] }, { t: 76, at: 'dockBench', pose: 'sit' }, { t: 196, at: 'p8', pose: 'stand', say: [[2, 'Cake, the Captain said. One does not like to arrive with a suitcase.']] }],
};
/** The one that ends it: everybody is there, and somebody comes in who has not been to one of these for a long while. */
export const LAST = 200, OVER = 296;
const FINAL: Record<Exclude<Who, 'dobbs'>, Beat[]> = {
  ada: [{ t: LAST, at: 'door', pose: 'hands', say: [[27, 'I know you are. So was I.'], [52, 'I am thirty years late.']] }, { t: LAST + 54, at: 'meet', pose: 'hands', pace: 0.8, say: [[14, 'It was all Tuesday.']] }],
  tobias: [{ t: LAST, at: 'host', pose: 'stand', say: [[3, 'Is that her? Quiet, everybody. Quiet!'], [33, 'You tapped it. The clock on the wall, as you came in. Twice.'], [46, 'You are late.'], [59, 'Then the cake will be dry. Sit down. You will have to tell me all of it.'], [73, 'Then we will start with Wednesday.']] }],
  fen: [{ t: LAST, at: 'p6', pose: 'clap', say: [[12, 'Surprise!'], [16, 'Oh. It is only the lady from the clock.']] }],
  holt: [{ t: LAST, at: 'p3', pose: 'hands', say: [[21, 'Come in, come in. There is plenty. We are waiting for Ada.']] }],
  bram: [{ t: LAST, at: 'p5', pose: 'stand' }], silas: [{ t: LAST, at: 'p7', pose: 'stand', say: [[80, 'I do not mind saying it. I have something in both my eyes.']] }], juno: [{ t: LAST, at: 'phono', pose: 'stand' }], linnet: [{ t: LAST, at: 'p1', pose: 'stand' }], pym: [{ t: LAST, at: 'p8', pose: 'stand' }], odile: [{ t: LAST, at: 'p9', pose: 'stand' }],
};
/** The day after. It goes round as well, but only so that they have something to do. */
const AFTER: Record<Exclude<Who, 'dobbs'>, Beat[]> = {
  ada: [{ t: 0, at: 'dockBench', pose: 'sit' }], tobias: [{ t: 0, at: 'cake', pose: 'work' }, { t: 80, at: 'dockWindow', pose: 'hands', say: [[24, 'I have brought you a bun. There is a candle in it. I had spares.']] }, { t: 190, at: 'cake', pose: 'work' }],
  bram: [{ t: 0, at: 'churn', pose: 'churn' }], odile: [{ t: 0, at: 'pump', pose: 'lever' }, { t: 90, at: 'desk', pose: 'read' }, { t: 200, at: 'pump', pose: 'lever' }],
  fen: [{ t: 0, at: 'alarm', pose: 'work' }, { t: 120, at: 'askJuno', pose: 'read' }, { t: 206, at: 'alarm', pose: 'work' }], silas: [{ t: 0, at: 'snip', pose: 'snip' }], holt: [{ t: 0, at: 'seat', pose: 'sit' }],
  juno: [{ t: 0, at: 'set', pose: 'sit' }], linnet: [{ t: 0, at: 'pots', pose: 'work' }, { t: 90, at: 'garden', pose: 'work' }, { t: 200, at: 'pots', pose: 'work' }], pym: [{ t: 0, at: 'chair', pose: 'sit' }],
};
const legOf = (from: P, b: Beat): Leg => {
  const pts = route(from, b.at), upto = [0]; for (let i = 1; i < pts.length; i++) upto.push(upto[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y, pts[i]!.z - pts[i - 1]!.z));
  return { t0: b.t, pts, upto, long: upto[upto.length - 1]!, pace: b.pace ?? 1.75, f: spot(b.at).f, pose: b.pose, way: b.pose === 'carry' || (b.at === 'p2' && b.pose === 'work') || b.at === 'phono' ? 'carry' : 'stand' };
};

export type Turn = 'plain' | 'final' | 'after';
export class Day {
  /** Seconds since four minutes to nine. */
  T = 0;
  /** What has happened today, and when. */
  readonly now = new Map<string, number>();
  said: Said[] = [];
  private legs = {} as Record<Who, Leg[]>;
  constructor(readonly turn: Turn = 'plain') {
    const lists = turn === 'final' ? FINAL : turn === 'after' ? AFTER : PLAIN; if (turn === 'final') this.T = LAST;
    for (const w of WHO) { this.legs[w] = []; if (w !== 'dobbs') this.list(w, lists[w], whereIs(turn === 'final' && w === 'ada' ? 'foot' : lists[w][0]!.at)); }
  }
  private list(w: Who, beats: readonly Beat[], from: P) {
    const L = this.legs[w];
    for (const b of beats) {
      const l = L.length ? L[L.length - 1]! : null, at = l ? this.on(l, b.t) : null, leg = legOf(at ? { x: at.x, y: at.y, z: at.z } : from, b); L.push(leg);
      for (const [dt, line, learn] of b.say ?? []) this.said.push({ t: b.t + dt, who: w, line, learn });
    }
    this.said.sort((a, b) => a.t - b.t);
  }
  /** Tears up what somebody was going to do from now on. */
  tell(w: Who, beats: readonly Beat[]) {
    const at = this.where(w); this.legs[w] = this.legs[w].filter((l) => l.t0 < this.T); this.said = this.said.filter((s) => s.who !== w || s.t <= this.T);
    this.list(w, beats, at);
  }
  private on(l: Leg, t: number): Being {
    const d = Math.max(0, t - l.t0) * l.pace;
    if (d >= l.long) { const e = l.pts[l.pts.length - 1]!; return { x: wrap(e.x), y: e.y, z: e.z, fs: Math.cos(l.f), fz: Math.sin(l.f), speed: 0, pose: l.pose }; }
    let i = 1; while (i < l.upto.length - 1 && d > l.upto[i]!) i++;
    const a = l.pts[i - 1]!, b = l.pts[i]!, n = l.upto[i]! - l.upto[i - 1]!, k = (d - l.upto[i - 1]!) / n, x = b.x - a.x, z = b.z - a.z, f = Math.hypot(x, z) || 1;
    return { x: wrap(a.x + x * k), y: a.y + (b.y - a.y) * k, z: a.z + z * k, fs: x / f, fz: z / f, speed: l.pace, pose: l.way };
  }
  where(w: Who, t = this.T): Being {
    // Once round the station every four minutes, brush in hand, whatever happens.
    if (w === 'dobbs') return { x: wrap(STEP * 0.6 + (t / DAY) * ROUND), y: 0, z: -5.4 + 0.25 * Math.sin((t / DAY) * Math.PI * 16), fs: 1, fz: 0, speed: ROUND / DAY, pose: 'sweep' };
    const L = this.legs[w]; let l = L[0]!; for (const q of L) if (q.t0 <= t) l = q; return this.on(l, t);
  }
  has(e: string) { const t = this.now.get(e); return t !== undefined && t <= this.T; }
  mark(e: string) { if (!this.now.has(e)) this.now.set(e, this.T); }

  // ---- The engine

  /** Whether the alarm has its power cell in it. */
  get cell() { return this.has('cellback') || this.T < TAKEN || (this.now.has('fenTold') && !this.has('taken')); }
  get awake() { return this.has('awake'); }
  /** Somebody at the pump. */
  get pumping() { const t = this.now.get('awake'); return t !== undefined && this.T > t + 5; }
  get ringing() { return this.cell && this.T >= RED && !this.has('fixed') && this.turn === 'plain'; }
  get fixed() { return this.has('fixed'); }
  /** The needle: 0 cold, 0.62 where the red begins, 1 the end of it. */
  get pressure() { const p = (t: number) => 0.3 + 0.32 * (t / RED) + 0.38 * Math.max(0, (t - RED) / (DAY - RED)) ** 1.3, f = this.now.get('fixed'); if (this.turn !== 'plain') return 0.25; return f === undefined ? p(this.T) : Math.max(0.24, p(f) - (this.T - f) * 0.05); }
  get lights() { return this.turn === 'plain' ? this.T >= LIT && !this.has('fenTold') && !this.has('cellback') && !this.has('dark') : true; }

  /** On by so much. Returns what got said on the way. */
  run(dt: number): Said[] {
    const a = this.T; this.T += dt; const out = this.said.filter((s) => s.t > a && s.t <= this.T);
    if (this.turn !== 'plain') return out;
    if (this.ringing && !this.now.has('awake')) this.rouse();
    const asked = this.now.get('asked'); if (asked !== undefined && this.T >= asked + 8) this.mark('water');
    if (this.has('open') && this.has('water') && this.pumping) this.mark('fixed');
    return out;
  }
  rouse() {
    this.mark('awake'); const t = this.T;
    this.tell('odile', [{ t, at: 'pump', pose: 'lever', pace: 2.4, say: [[0.6, 'What? I am awake. Why is it red?'], [6, 'I have the pump! Somebody see to that valve!']] }, { t: Math.max(t + 20, 206), at: 'p9', pose: 'stand', pace: 2.2 }]);
  }
}
/** Four minutes to nine and on, as anybody would say it. */
export const clockOf = (T: number, seconds = true) => { const s = Math.max(0, Math.floor(T)) + 8 * 3600 + 56 * 60, h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h}:${String(m).padStart(2, '0')}${seconds ? `:${String(x).padStart(2, '0')}` : ''}`; };
