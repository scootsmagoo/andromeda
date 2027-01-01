import * as THREE from 'three';
import { Rng, hash32 } from '../../../../core/rng';
import type { Rgb } from '../../../../core/math';
import type { HallDeck } from '../../../../render/inside-two-deck';
import type { PlanetBody } from '../../../../render/planet';
import { Board, css, fit } from '../../../../render/steads/nightlife-room';
import { cultureOf, type Culture } from '../../../../universe/culture';
import { properName } from '../../../../universe/names';
import { HOUSE_MOST, VENUES, clockWords, mendMark, placeOf, seasonOf, SEASON, table, th, type Mark, type Night, type Venue } from '../../../../universe/nightlife';
import { PEOPLE_IDS, type PeopleId } from '../../../../universe/peoples';
import type { Stead } from '../../../../universe/steads';
import type { TalkOption } from '../../../../ui/talk';
import type { Ctx } from '../../../field';
import type { Guest } from '../../../people';
import type { Host, Pose } from '../../../towns/inside/two-host';
import { regardOf } from '../../regard';

/** What is written down about all of them together: a mark for each, the titles won, and whatever one number a place needs for itself. */
export interface NightSave { v: Record<string, Mark>; t: Venue[]; x: Record<string, number>; /** Clothes won and not put away for good. */ w: string[] }
export function nightSave(c: Ctx): NightSave {
  const b = c.bag<NightSave>('nightlife', () => ({ v: {}, t: [], x: {}, w: [] })), obj = (o: unknown) => !!o && typeof o === 'object' && !Array.isArray(o);
  if (!obj(b.v)) b.v = {}; if (!obj(b.x)) b.x = {}; if (!Array.isArray(b.t)) b.t = []; if (!Array.isArray(b.w)) b.w = []; return b;
}
const clamp1 = (n: number) => Math.max(0, Math.min(1, n));
/** Something to hum: notes off the game's own desk, for rooms with a band. Silence costs nothing. */
export class Band {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null;
  constructor(private c: Ctx) {}
  get now() { return this.c.audio.desk?.ctx.currentTime ?? 0; }
  note(midi: number, at: number, len: number, vol: number, type: OscillatorType = 'triangle', cut = 1800, hall = 0.3, slide = 1) {
    const d = this.c.audio.desk; if (!d || vol < 0.002) return; const { ctx, out } = d, t = Math.max(ctx.currentTime, at), o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), h = ctx.createGain(), hz = 440 * 2 ** ((midi - 69) / 12);
    o.type = type; o.frequency.setValueAtTime(hz * slide, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(hz, t + Math.min(0.09, len * 0.5)); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.35), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + len); h.gain.value = hall;
    o.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.keep(o, t, len, [f, g, h]);
  }
  hit(at: number, len: number, vol: number, cut: number, kind: BiquadFilterType = 'highpass') {
    const d = this.c.audio.desk; if (!d || vol < 0.002) return; const { ctx, out } = d, t = Math.max(ctx.currentTime, at); if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const q = this.noise.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = this.noise; f.type = kind; f.frequency.value = cut; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(out); this.keep(s, t, len, [f, g]);
  }
  /** What a full house sounds like when it likes something, 0 to 1. */
  roar(k: number) { const t = this.now; for (let i = 0; i < 4; i++) this.hit(t + i * 0.07, 0.5 + 0.45 * k, 0.05 + 0.09 * k, 500 + i * 320, 'bandpass'); for (let i = 0; i < 12 * k; i++) this.hit(t + 0.15 + Math.random() * 1.3, 0.03, 0.05 * k, 1500 + Math.random() * 1200, 'bandpass'); }
  private keep(o: AudioScheduledSourceNode, t: number, len: number, own: AudioNode[]) { this.live.add(o); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of own) n.disconnect(); }; o.start(t); o.stop(t + len + 0.05); }
  dispose() { for (const o of this.live) try { o.stop(); } catch { /* it never started */ } this.live.clear(); }
}

/** One place, tonight: what it remembers, its table, its regulars, and what there is to win. */
export class Club {
  readonly cu: Culture; readonly rng: Rng; readonly names: string[]; readonly band: Band; readonly D; private save: NightSave; private board: Board | null = null; private chat = [0, 0, 0]; private first: boolean;
  constructor(readonly c: Ctx, readonly night: Night, readonly body: PlanetBody, readonly id: string) {
    this.cu = cultureOf(body.def); this.rng = new Rng(hash32(night.seed, 0xc10b)); this.D = VENUES[night.venue]; this.band = new Band(c); const r = new Rng(hash32(night.seed, 0x4a3e)); this.names = Array.from({ length: 7 }, () => properName(r)); this.save = nightSave(c);
    const m = (this.save.v[id] = mendMark(this.save.v[id])); this.first = !m.n; m.n++; this.roll(); this.regard.add(0.6); c.keep();
  }
  get m(): Mark { return this.save.v[this.id]!; }
  get clock() { return this.c.deals.p.clock; }
  get light(): Rgb { return this.D.light as unknown as Rgb; }
  get regard() { return regardOf(this.c, { id: `night${this.night.key}`, name: this.night.name } as Stead, this.body); }
  /** One number of its own that lasts, by a short name. */
  num(k: string, d = 0) { const v = this.save.x[`${this.id}${k}`]; return typeof v === 'number' && Number.isFinite(v) ? v : d; }
  set(k: string, v: number) { this.save.x[`${this.id}${k}`] = v; this.c.keep(); }
  /** What the player is called here, once they are called anything. */
  get title() { return this.save.t.includes(this.night.venue) ? `you who are called ${this.D.title}` : 'you'; }
  private roll() { const m = this.m, s = seasonOf(this.clock); if (m.s !== s) { m.s = s; m.p = 0; } }
  rows() { this.roll(); return table(this.night.seed, this.names, this.clock, this.m); }
  get place() { return placeOf(this.rows()); }
  /** A go is over. Points go on the table, and money is somebody else's business. */
  score(points: number, how: 1 | 0 | -1, best = points) {
    const was = this.place, m = this.m; m.p += Math.max(0, Math.round(points)); m.l = how; m.b = Math.max(m.b, Math.round(best)); const now = this.place; m.r = Math.min(m.r, now); if (how > 0) this.regard.add(1.2); this.c.keep(); this.draw();
    if (points > 0 && now < was) this.c.say(`${th(now)} on the table`, `${m.p} ${this.D.unit} this season at ${this.night.name}`);
    if (this.due('scarf') || this.due('title')) this.c.say('You have won something', 'Read the table on the wall to collect it');
  }
  /** Money won against the house, which has to have an end to it. What is over the top is not paid. */
  purse(n: number): number { const s = seasonOf(this.clock), k = this.num('hs', -1) === s ? this.num('hw') : 0, pay = Math.min(n, HOUSE_MOST - k); if (this.num('hs', -1) !== s) this.save.x[`${this.id}hs`] = s; this.set('hw', k + pay); return pay; }
  get houseDry() { return this.num('hs', -1) === seasonOf(this.clock) && this.num('hw') >= HOUSE_MOST; }
  /** Winnings of a contest: small, and smaller each time in one season, so that it is the table one comes back for. */
  prize(n: number): number { const s = seasonOf(this.clock), k = this.num('ps', -1) === s ? this.num('pn') : 0; this.save.x[`${this.id}ps`] = s; this.set('pn', k + 1); const pay = Math.round(n / (1 + k * 0.5)); this.c.deals.earn(pay); this.c.audio.coin(); return pay; }

  // ---- What there is to win
  private won(w: string) { return this.save.w.includes(`${this.night.venue}${w}`); }
  private due(w: 'scarf' | 'title') { const p = this.place, m = this.m; return !this.won(w) && (w === 'scarf' ? p <= 3 && m.p >= 40 : p === 1 && m.p >= 90); }
  private take(w: 'scarf' | 'title') { this.save.w.push(`${this.night.venue}${w}`); if (w === 'title' && !this.save.t.includes(this.night.venue)) this.save.t.push(this.night.venue); this.regard.add(w === 'title' ? 12 : 5); this.c.audio.discover(); this.c.keep(); }
  private wear(what: 'scarf' | 'coat') { const l = this.light, k = what === 'scarf' ? 0.62 : 0.3, t = [l[0] * k, l[1] * k, l[2] * k] as const, T = this.c.deals.p.town; T[what] = t; this.c.armed.dress(T.scarf, T.coat); this.c.keep(); this.c.audio.confirm(); }
  /** The table on the wall, in words, and the prizes under it. */
  read(h: Host) {
    const R = this.rows(), m = this.m, left = (this.m.s + 1) * SEASON - this.clock, p = placeOf(R), unit = this.D.unit, o: TalkOption[] = [], ahead = p > 1 ? R[p - 2]! : null, again = () => this.read(h);
    if (this.due('scarf')) o.push({ label: 'Take the scarf', note: 'For a place in the first three', pick: () => { this.take('scarf'); this.wear('scarf'); this.c.announce('The scarf of the house', `${this.night.name} gives one to the first three`); this.c.talk.close(); } });
    if (this.due('title')) o.push({ label: 'Take the title', note: `${this.D.trophy[0]!.toUpperCase()}${this.D.trophy.slice(1)}, and a coat`, pick: () => { this.take('title'); this.wear('coat'); this.c.announce(`You are ${this.D.title}`, `First at ${this.night.name}. ${this.D.trophy[0]!.toUpperCase()}${this.D.trophy.slice(1)} is yours`, 7); this.c.talk.close(); } });
    if (this.won('scarf')) o.push({ label: 'Put on the scarf of the house', pick: () => { this.wear('scarf'); again(); } });
    if (this.won('title')) o.push({ label: 'Put on the winner’s coat', pick: () => { this.wear('coat'); again(); } });
    o.push(h.bye('Done'));
    h.ask(this.night.name, `Season ends in ${clockWords(left)}`, `You are ${th(p)} of ${R.length} with ${m.p} ${unit}.${ahead ? ` ${ahead.name} is next above you with ${ahead.pts}.` : ` ${R[1]!.name} is behind you with ${R[1]!.pts}.`} ${this.won('scarf') ? '' : `The first three with 40 or more get a scarf. `}${this.won('title') ? '' : `Whoever is first with 90 or more gets ${this.D.trophy}, a coat and a title.`}`, o, css(this.light));
  }
  /** Hangs the table up, 2.4 by 2.7 metres, and makes it something to press E at. */
  hang(d: HallDeck, h: Host, x: number, y: number, z: number, a: number) {
    d.k.at(x, y, z, () => { d.k.mat(h.T.dark).box(0, -1.45, -0.06, 2.62, 2.9, 0.1, 0.03); d.k.mat(h.T.metal); for (const s of [-1, 1]) { d.k.box(s * 1.3, -1.45, 0, 0.06, 2.9, 0.1); d.k.box(0, s * 1.45 - 0.03, 0, 2.66, 0.06, 0.1); } }, a); d.bulb(x + Math.sin(a) * 1.4, y + 1.6, z + Math.cos(a) * 1.4, [1, 0.85, 0.6], 1.6, 2.2, true);
    this.board = new Board(d, x + Math.sin(a) * 0.01, y, z + Math.cos(a) * 0.01, a, 2.44, 2.76); this.draw(); h.spot('table', [x + Math.sin(a) * 1, Math.max(0, y - 1.7), z + Math.cos(a) * 1], 'Read the table', () => this.read(h), { reach: 1.9 }); h.mark('table', [x, y + 1.9, z], 'The table', this.night.name, 24);
  }
  draw() {
    const R = this.rows(), l = this.light; this.board?.show(R.map((r) => r.name + r.pts).join(), (g, W, H) => {
      g.fillStyle = '#0e0c10'; g.fillRect(0, 0, W, H); g.fillStyle = css(l); g.textAlign = 'center'; fit(g, this.night.name, W / 2, H * 0.085, H * 0.075, W * 0.9, 700); g.fillRect(W * 0.07, H * 0.15, W * 0.86, 3);
      R.forEach((r, i) => { const y = H * (0.215 + i * 0.096); if (r.you) { g.fillStyle = css(l, 0.16); g.fillRect(W * 0.04, y - H * 0.044, W * 0.92, H * 0.088); } g.fillStyle = r.you ? '#ffffff' : i === 0 ? css(l, 1.1) : '#c9c0b4'; g.textAlign = 'left'; fit(g, `${i + 1}`, W * 0.08, y, H * 0.052, 60); fit(g, r.name, W * 0.19, y, H * 0.055, W * 0.55); g.textAlign = 'right'; fit(g, `${r.pts}`, W * 0.92, y, H * 0.055, W * 0.2); });
    });
  }

  // ---- Regulars: three of the seven on the table, who are always here
  regular(h: Host, i: 0 | 1 | 2, o: { at: readonly [number, number, number]; to: readonly [number, number]; pose?: Pose; kin?: PeopleId | number; extra?: () => TalkOption[] }): Guest {
    const g = h.person({ id: `reg${i}`, name: this.names[4 + i]!, note: 'Regular', kin: o.kin ?? this.kinFor(i), at: o.at, to: o.to, pose: o.pose, meet: () => { const ex = o.extra?.() ?? [], line = this.remember(i); if (!ex.length) { this.c.audio.blip(); this.c.read(g.name, line); } else h.ask(g.name, 'Regular', line, [...ex, h.bye('So long')], css(this.light)); } }); return g;
  }
  kinFor(i: number): PeopleId | number { const r = new Rng(hash32(this.night.seed, 0x6b1, i)); return r.chance(0.45) ? r.pick(PEOPLE_IDS) : r.int(0, 4); }
  remember(i: number): string {
    const m = this.m, me = this.rows().find((r) => r.name === this.names[4 + i])!, cu = this.cu, k = this.chat[i]!++, gap = me.pts - m.p, n = m.n, out: string[] = [];
    if (this.first) out.push([`${cu.hello} You will be new. I am here most nights. It is this or go home.`, `That chair is mine. That one is also mine. Sit anywhere else, and welcome.`, `First time? Watch one before you try one. Nobody does, and I have stopped minding.`][i]!);
    else {
      if (this.save.t.includes(this.night.venue) && k === 0) out.push([`Look who it is. ${this.D.title[0]!.toUpperCase()}${this.D.title.slice(1)}, in person, and taking up one chair like anybody else.`, `I told my sister I know you. Say something to me so that it is true.`, `I had money on somebody else that night. I have forgiven you, mostly.`][i]!);
      if (m.l > 0) out.push([`You won, last time I looked. I went home and did not mention it.`, `That last go of yours was good. I have described it to people. I come out of it quite well.`, `They were still talking about your last one yesterday. I let them.`][i]!); else if (m.l < 0) out.push([`Last time did not go your way. It happens to everybody, and it was very funny.`, `You lost the last one. I have lost four hundred. You get better at the walk home.`, `I saw the last one. You were looking at your feet. Your feet know where they are.`][i]!);
      out.push(n < 4 ? `Back again. That is ${n} times. ${['At five they stop checking your pockets.', 'It gets worse from here.', 'People have moved into town for less.'][i]}` : `${n} times, now. ${['I have been counting, it is what I do instead of winning.', 'You could have learnt an instrument.', 'They will have to put your name on a chair.'][i]}`);
    }
    if (m.p > 0) out.push(gap > 0 ? `${gap} ${gap === 1 ? 'point' : 'points'} between us, and I am on the right side of it. Don’t hurry.` : gap === 0 ? `Level, you and me. I don’t like it. I shall have to do something.` : `You have gone past me on the table. I knew somebody would. I had hoped for somebody older.`);
    out.push(HABIT[this.night.venue][i]!, `“${cu.saying[i % cu.saying.length]}” My mother said that. She was talking about this place.`); return out[k % out.length]!;
  }
  dispose() { this.band.dispose(); }
}
const HABIT: Record<Venue, readonly [string, string, string]> = {
  ring: ['They lean before they go. All of them. Watch the shoulder, not the face.', 'I was in there once. Eleven seconds. I have had longer sneezes.', 'The big ones are easy to move once they have started moving. It is the small ones who stand still.'],
  casino: ['The lantern has no memory. I do, which is the trouble.', 'I play the pegs because nobody can say I played them badly.', 'No cut for the house, and look at the price of the drinks. I respect it.'],
  theatre: ['I have seen this forty times. The moon fell on somebody in the spring. Best night they ever had.', 'Sit at the front and they will have you up there. I sat at the front. I was a tree for three weeks.', 'They ask you what was said earlier. That is the whole of acting, as far as I can see.'],
  track: ['Ease off before the bend, not in it. Everybody knows that and nobody does it.', 'Sit in behind somebody and let them push the air for you. Then be ungrateful.', 'It is the third lap. The first two are for the people in the cheap seats.'],
  club: ['Don’t look at your feet. Look where your feet are about to be.', 'I only come for the bass. My knees come for the bass. I come to look after my knees.', 'Miss one and keep going. The floor forgives. The floor is the only one here who does.'],
  museum: ['There is a case for everybody who ever landed. Mine has a hat in it. It is not my hat.', 'The guard goes round the same way every time. I have told him. He says the building likes it.', 'People are always stealing things from here. They bring most of them back. Nobody else wants them either.'],
  kitchen: ['The one on the left likes it hot. The one on the right likes it over with.', 'Taste it before they do. You would be amazed how few.', 'I was a judge until the business with the soup.'],
  market: ['Never offer what you want to keep. And never say what you want.', 'I came down here for a lamp wick in the spring. I have a boat now. I still have no wick.', 'Everybody down here wants one thing. Find out who wants yours.'],
  auction: ['Watch the one who is not bidding. They are waiting for you to do their work.', 'I bought a genuine one here once. I did not notice until years after.', 'Look at the back before you look at the front. They only paint the front.'],
  zoo: ['That one looks at me as if I owe it something. I expect I do.', 'They used to have a seventh cage. They say nobody left it open.', 'The keeper sings to them at night. He thinks that we don’t know.'],
};
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export { clamp1 };
/** A room that can take the player in hand for a while: see `Room.busy` and `Room.camera` in field.ts. */
export type Live = Host & { busy?: boolean; unseen?: boolean; keys?(): [string, string][]; camera?(pos: THREE.Vector3, quat: THREE.Quaternion, dt: number): number | null };
/** What a room is, once somebody writes it. */
export type Make = (d: HallDeck, h: Live, C: Club) => Generator<void, void>;
const m4 = new THREE.Matrix4(), va = V(), vb = V();
/** Puts the camera at one point of a room, looking at another. `k` is how much of the way there it goes this time. */
export function film(c: Ctx, pos: THREE.Vector3, quat: THREE.Quaternion, from: THREE.Vector3, to: THREE.Vector3) { const on = c.walker!.on; va.copy(from).applyQuaternion(on.quat).add(on.pos); vb.copy(to).applyQuaternion(on.quat).add(on.pos); pos.copy(va); quat.setFromRotationMatrix(m4.lookAt(va, vb, UP.set(0, 1, 0).applyQuaternion(on.quat))); }
const UP = V(0, 1, 0);
/** Sets the player down in a room, facing a point of it. */
export function plant(c: Ctx, x: number, y: number, z: number, tx: number, tz: number, pitch = 0) { const w = c.walker; if (!w) return; w.pos.set(x, y, z); w.vel.set(0, 0, 0); const d = V(tx - x, 0, tz - z); if (d.lengthSq() > 1e-6) w.turnTo(d.normalize(), pitch); }
