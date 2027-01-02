import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { MILE, TOWER } from '../../../universe/capital/palace/forms';
import { steadfast, turnout, type Fate } from '../../../universe/capital/palace/rules';
import type { Act, Ctx, Sight } from '../../field';
import type { Quarry, Target } from '../../munitions';
import { applause, crash, ding, ping, puff, roar, thud } from '../../strange/office/sound';
import type { Him } from '../../strange/parade/him';
import type { Reign } from '../reign';
import { HUSH, voiced } from '../../hush';
import { TASK } from '../guide/ways';
import { STRUTT } from './him';
import { B, F, UP, type Throne } from './throne';

/**
 * How it ends, both ways. Whoever tells the story over the whole city starts these and hears about them; what happens in them happens here.
 *
 *   beginCoup(c)         everybody goes up the Mile: the crowd, the guard, the climb, the several of him, and what is to become of him
 *   beginCoronation(c)   the player at his right hand while he straightens the galaxy, a part at a time, with one last moment not to
 *
 * Either can be called from anywhere, at any time, in any state: if the player is not at the palace yet it waits, and begins when they come
 * to the foot of the tower (`awaited()` says which is waiting). They return false only if the reign is over already or one of them is on.
 *   onFinale(f)          f(what, c) at every turn of it; returns the way to stop hearing. `what`, in order:
 *     coup:        'coup' 'line' 'through' 'climb' 'top' 'found' then one of 'pendulum' 'blinds' 'guide' 'usurped' and last 'end'
 *     coronation:  'coronation' 'part1' ... 'part4' 'last' then 'refused' (and on with 'found') or 'straight' and last 'end'
 *     either:      'broken' if the player went away from it; it can be begun again
 *   finaleNow()          the one that is on, or null: `stage`, `people` (how many came), `stand` (how many of 24 guards will)
 *   EXTRA.coup, .climb, .part   more lines for the crowd, for him over the loudspeaker, and for what each part of the galaxy was: push to them
 * It ends in `Reign.over`: 'free' (palaceOf(c).fate says what became of him), 'usurped' or 'straight'. What the guard does goes by `Reign.loose`
 * and `Reign.moon`. The palace dresses itself for all three afterwards (throne.ts, mile.ts).
 */
export type Turn = 'coup' | 'line' | 'through' | 'climb' | 'top' | 'found' | Fate | 'usurped' | 'coronation' | 'part1' | 'part2' | 'part3' | 'part4' | 'last' | 'refused' | 'straight' | 'broken' | 'end';
const ears = new Set<(what: Turn, c: Ctx) => void>(); let up: Throne | null = null, waiting: 'coup' | 'coronation' | null = null;
export function onFinale(f: (what: Turn, c: Ctx) => void) { ears.add(f); return () => void ears.delete(f); }
export const finaleNow = (): Finale | null => up?.finale ?? null; export const awaited = () => waiting; HUSH.on = () => !!up?.finale;
export const EXTRA: { coup: string[]; climb: string[]; part: string[] } = { coup: [], climb: [], part: [] };
/** The tower says when it is there, and when it is not. */
export const towerUp = (T: Throne | null) => { up = T; };
/** Whether the player is somewhere on his doorstep or upstairs. */
const near = (T: Throne) => T.far < 420 && !!T.c.feet && !T.c.room && T.ready;
function begin(what: 'coup' | 'coronation', c: Ctx, R: Reign): boolean { if (R.end || up?.finale) return false; waiting = what; if (up && near(up)) tryStart(up); else c.announce(what === 'coup' ? 'To the Straight Mile' : 'The Paramount is waiting', what === 'coup' ? 'They are gathering under his balcony' : 'Go to the palace', 5); return true; }
export const beginCoup = (c: Ctx, R: Reign = reign(c)) => begin('coup', c, R);
export const beginCoronation = (c: Ctx, R: Reign = reign(c)) => begin('coronation', c, R);
/** Asked for before, and never gone to: it waits again, and nothing is said about it. */ export const stillWaiting = (what: 'coup' | 'coronation') => { if (!up?.finale) waiting ??= what; };
export const callOff = () => { waiting = null; };
/** Asked every frame by the tower. */
export function tryStart(T: Throne) { if ((waiting === 'coup' && T.reign.side === 'regime') || (waiting === 'coronation' && T.reign.side === 'rising')) waiting = null; /* Gone over to the others since. */ if (!waiting || T.finale || !near(T) || T.riding || T.c.talk.isOpen) return; const w = waiting; waiting = null; T.finale = new Finale(T, w); }
import { reignOf as reign } from '../reign';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), GUARDS = 24, SGT = { name: 'Sergeant Amity Groat', title: 'Guard of the Straight Mile' }, LISLE = { name: 'Perpetua Lisle', title: 'Guide' };
type Stage = 'march' | 'line' | 'open' | 'up' | 'top' | 'face' | 'fall' | 'walk' | 'table' | 'balcony' | 'over';
const CHANT: readonly string[] = ['Is there room? THERE IS ROOM!', 'Four hundred floors! Four hundred floors!', 'Give us back our corners!', 'We only want to go round the other way!', 'My boy went for a walk! Where is he?', 'Lean! Everybody LEAN!'];
const OVER: readonly string[] = ['Hello? Is it on? CITIZENS! Go home! I can see every one of you! I can see that you have come with SOUP!', 'You in the lift. Yes. I know that you are in it, it is the only thing that is moving. We could come to an arrangement. Do you like hats?', 'All right. All right. You may have the left side. Of everything. I never use it.', 'Listen. Nobody is angry. I am not angry. I have written something down, but it is quite small.'];
/** The galaxy in five parts, as he would have it, and who was in it. The player may have met some of them. */
const PARTS: readonly { name: string; what: string; who: string; him: string }[] = [
  { name: 'The Lantern Shoals', what: 'Forty-one worlds, in a row', who: 'A ferrywoman called Ines Mallow kept a light at the end of it, for anybody who was late. There is no end to it now that one could be late at.', him: 'Look at that! Look how it goes! Like a comb!' },
  { name: 'The Drift', what: 'Two hundred and six worlds, in rows', who: 'They had four hundred languages there, and a word, in most of them, for somebody who comes back a different way. The language is straight now. It has nine words, and they are all “yes”.', him: 'Do you hear it? That is the sound of nobody arguing! I have wanted to hear it since I was six!' },
  { name: 'The Orchard Worlds', what: 'Eighty worlds, in order of size', who: 'You ate something there once, standing up, out of somebody’s hand, and the juice ran down your sleeve. They have been moved so that there is somewhere to put the queue.', him: 'My people will go there. There is ROOM there now. Well, there will be. Everybody is being asked to budge up. Do not ask me where to. I sign it, I do not read it.' },
  { name: 'The Long Quiet', what: 'Nobody has counted how many', who: 'They had a choir there that was known for coming in late. It comes in on time now. The man at the table who used to hum has stopped humming.', him: 'It is for the best. Everybody says so. Say so. ...Say so!' },
  { name: 'The Bend', what: 'One world', who: 'A street that goes round a corner. A shop on the corner that sold curtains, and had one blind in the window with every slat of it a different width. The light came in very nicely.', him: 'Not that one. I mean, yes. That one too. It is only a place. I was born there. It was on a bend. It has to be all of them, or it is not straight, is it? It is only MOSTLY. You do it. I shall look at the ceiling.' },
];

export class Finale {
  readonly c: Ctx; readonly R: Reign; stage: Stage; readonly people: number; readonly stand: number; walking = 0;
  private t = 0; private stageT = 0; private front = 112; private push = 0; private rowdy = 0; private chant = 5; private down = new Set<number>(); private aside = 0; private shots = 1.2; private fight = false; private stops = 0; private fakes: { h: Him; who: string; line: string; real: boolean; out: boolean; asked: number }[] = []; private part = 0; private rolling = -1; private refused = false; private reset = 0; private gone = 0; private ended = false; private line: [number, number, number, number][] = []; private walkT = 0; private drawn = 1e9; private tellAsked = false;
  constructor(readonly T: Throne, readonly kind: 'coup' | 'coronation') {
    const c = (this.c = voiced(T.c)), R = (this.R = T.reign), moons = ([0, 1, 2] as const).filter((i) => R.moon(i) !== 0).length, loose = R.loose.length; this.people = turnout(loose, moons); this.stand = steadfast(GUARDS, loose, moons); this.stage = kind === 'coup' ? 'march' : 'table'; if (T.S_.wedge && kind === 'coup') this.stand = Math.max(3, this.stand - 4); if (kind === 'coup' && R.did('garrison.mutiny')) { this.stand = Math.max(3, this.stand - 5); T.soonest.push({ t: 9, f: () => c.shout(SGT.name, 'Third file? Where is the third file? All of them? With a COLD?') }); } for (const s of T.queue_) s.gone = true;
    if (kind === 'coup') { this.tell('coup'); this.muster(); this.ranks(0); T.him.root.visible = false; if (T.me.y < 60 && T.me.z < 96) T.put(0, T.yard(126) + 0.1, 126, 0, 0); c.announce('The Straight Mile', `${this.people} people have come, and they are not in rows`, 6); roar(T.d, 0.7); T.mark = this.quarry; }
    else { this.tell('coronation'); T.him.bearing = 'proud'; T.him.root.position.set(-5.2, F, UP.table.z); T.him.root.rotation.y = Math.PI / 2; this.reset = 0; T.table.done.value.fill(0); c.announce('The day of the long rule', T.me.y > F - 40 ? 'He is at the table' : 'Take the lift up. He is at the table', 6); }
  }
  private tell(w: Turn) { for (const f of ears) f(w, this.c); } private go(s: Stage) { this.stage = s; this.stageT = 0; const g = this.goal(); if (g) this.T.soonest.push({ t: 2.4, f: () => { if (this.stage === s) this.c.say(g); } }); }

  // ---- The Mile
  /** Everybody who has come, in no kind of order, from the front of them back. */
  private muster() { const r = new Rng(0xc0), L = this.line; L.length = 0; for (let i = 0; i < this.people; i++) { const back = r.next() ** 1.35 * 92; L.push([r.range(-27, 27), 0, back, Math.PI + r.range(-0.3, 0.3)]); } this.lay(true); }
  /** Puts them down with the first of them at `front`; on the ground there, whatever it does. */
  private lay(now = false) { if (!now && Math.abs(this.front - this.drawn) < 0.12) return; this.drawn = this.front; const T = this.T; T.public.place(this.line.map(([x, , z, q]) => { const Z = this.front + z; return [x, T.yard(Z), Z, q] as const; }), 9); }
  private ranks(dt: number) { // The guard, across the top of the steps: those who have thought again stand aside, the rest close up.
    const L = this.T.guards.list; for (let i = 0; i < Math.min(GUARDS, L.length); i++) { const g = L[i]!, away = i < this.aside, n = GUARDS - this.aside, j = i - this.aside, x = away ? (i % 2 ? 1 : -1) * (33 + (i >> 1) * 1.3) : (j - (n - 1) / 2) * Math.min(1.9, 30 / Math.max(1, n)), z = away ? 72 : 78.2 - this.push * 5; const k = dt ? damp(1.6, dt) : 1; g.x += (x - g.x) * k; g.z += (z - g.z) * k; g.y = TOWER.STEP; g.ry += ((away ? Math.PI * (i % 2 ? 1.5 : 0.5) : Math.PI) - g.ry) * k; }
    this.T.guards.stroll ??= new Float32Array(L.length);
  }
  private get left() { let n = 0; for (let i = this.aside; i < GUARDS; i++) if (!this.down.has(i)) n++; return n; }
  /** Whoever is still across the door can be shot at. They sit down when it has gone on long enough, and hold whatever it was. */
  private keys = Array.from({ length: GUARDS }, (_, i) => ({ i, hp: 42 })); private marks = new Map<number, Target>();
  private markOf(i: number): Target { let t = this.marks.get(i); const k = this.keys[i]!, F_ = this, g = this.T.guards.list[i]!; if (!t) { const mid = V(); this.marks.set(i, (t = { key: k, mid, r: 0.6, foe: true, get dead() { return k.hp <= 0; }, blow(q) { if (k.hp <= 0) return; k.hp -= q.damage; F_.rouse(); if (k.hp <= 0) { F_.down.add(i); F_.T.guards.fell(i, V(0, 0, -1), 1.2, 0, false); } } })); } this.T.seat.global(g.x, g.y + 1, g.z, t.mid); return t; }
  private quarry: Quarry = {
    line: (from, dir, max) => { if (this.stage !== 'march' && this.stage !== 'line') return null; let best: ReturnType<Quarry['line']> = null; for (let i = this.aside; i < GUARDS; i++) { if (this.down.has(i)) continue; const t = this.markOf(i), k = a.copy(t.mid).sub(from).dot(dir); if (k < 0 || k > (best?.d ?? max)) continue; b.copy(from).addScaledVector(dir, k); const h = b.length() - t.mid.length(), s = Math.sqrt(Math.max(0, b.distanceToSquared(t.mid) - h * h)); if (Math.abs(h) < 1 && s < 0.42) best = { d: k, head: h > 0.65, t }; } return best; },
    near: (at, r, out) => { if (this.stage !== 'march' && this.stage !== 'line') return; for (let i = this.aside; i < GUARDS; i++) if (!this.down.has(i)) { const t = this.markOf(i); if (t.mid.distanceTo(at) < r + 0.6) out.push(t); } },
  };
  heard(_at: V3, _loud: number) {} private rouse() { if (this.fight) return; this.fight = true; this.T.S_.way = 'arms'; const go = GUARDS - this.stand; if (go > this.aside) { this.aside = go; this.c.shout(SGT.name, `That is it! ${go} of us are going over there, to look at a wall!`); } this.c.say('The guard is shooting back', 'Keep behind something. They sit down when they have had enough'); }

  private mile(dt: number) {
    const T = this.T, c = this.c, m = T.me; if (T.riding) return; const lead = clamp(m.z + 9, 86, 122); if (this.stage === 'march') { const d = lead - this.front; this.walking += ((Math.abs(d) > 0.6 ? 1 : 0) - this.walking) * damp(3, dt); this.front += clamp(d, -2.2 * dt, 2.2 * dt); if (m.z < 101) { this.go('line'); this.tell('line'); c.shout(SGT.name, 'That is far enough! All of you! ...How many of you ARE there?'); } } else { this.walking *= 1 - damp(3, dt); this.front += (Math.max(85.5, 88 - this.push * 9) - this.front) * damp(1.2, dt); } this.lay(); this.ranks(dt);
    T.cheer += ((this.rowdy > 0 ? 0.95 : 0.3) - T.cheer) * damp(1.4, dt); this.rowdy -= dt; if ((this.chant -= dt) < 0 && !c.talk.isOpen) { this.chant = 7 + Math.random() * 5; const L = [...CHANT, ...EXTRA.coup]; c.shout('The crowd', L[Math.floor(Math.random() * L.length)]!); this.rowdy = 2.4; roar(T.d, 0.45); }
    if (this.fight) { if ((this.shots -= dt) < 0 && m.y < 30 && m.z < 210) { const n = this.left; this.shots = 0.95 + Math.random() * 0.7; if (n) { puff(T.d, 2600, 0.35, 0.12); ping(T.d, 900, 0.15, 0.14, 'sawtooth'); const hit = Math.random() < clamp(0.72 - (m.z - 80) / 190, 0.15, 0.7); if (hit) { c.hurt(3 + Math.min(7, n * 0.45)); c.shake(0.3); } } } if (c.armed.kit.hull < 16) this.carried(); if (!this.left) this.through('arms'); }
  }
  private carried() { const T = this.T, c = this.c; this.fight = false; this.shots = 4; c.hurt(-60); c.armed.kit.hull = Math.max(c.armed.kit.hull, 70); T.put(-20, T.yard(150) + 0.1, 150, 0, 0); this.front = 112; this.go('march'); this.push = 0; c.say('They carried you back', 'Somebody gave you soup. The guard has not moved.', true); }
  private through(way: 'word' | 'weight' | 'arms') { if (this.stage !== 'line' && this.stage !== 'march') return; const T = this.T, c = this.c; T.S_.way = way; c.keep(); this.fight = false; this.aside = GUARDS; this.rowdy = 9; this.go('open'); this.tell('through'); roar(T.d, 1); applause(T.d, 4); c.announce('The doors of the palace', way === 'word' ? 'They have put it to the vote, and stood aside' : way === 'weight' ? 'There were simply more of us' : 'The guard has sat down', 5); }
  private sergeant(): void {
    const T = this.T, S = T.S_, say = (l: string, o: { label: string; note?: string; pick(): void }[] = [], bye: string | null = 'Step back') => { this.c.audio.blip(); this.c.talk.open({ ...SGT, line: l, options: [...o, ...(bye ? [{ label: bye, pick: () => this.c.talk.close() }] : [])] }); }, n = this.stand, yes = () => { this.c.talk.close(); this.through('word'); };
    if (n <= 9) return say(`I make it ${n} who would stand in your way, and twenty-four when I counted this morning. I have asked them, and they have asked me. Nineteen years I have been looking at the back of a head. I should like to see what it is looking at.`, [{ label: 'Then stand aside', pick: yes }], null);
    const won = (l: string) => () => say(l, [{ label: 'Go in', pick: yes }], null), no = (l: string) => () => say(l, [], 'Step back');
    say(`${GUARDS - n} of them would sooner be with you lot. The other ${n} believe it. All of it. I cannot order somebody not to believe a thing. You would have to show them.`, [
      { label: 'Point up', note: S.wedge ? 'The weight is not in the middle' : 'The weight hangs in the middle, as it always has', pick: S.wedge ? won('Up where? ...Oh. Oh, that is not straight. Lads. Lads, look up. It is not straight. It has never been... I have got a bad neck from this, and it is not STRAIGHT.') : no('I see a weight on a line. It is dead straight. You are not helping yourself.') },
      { label: 'Ask them what he said on the balcony', note: S.line > 10 ? 'They heard it too' : 'He only said what he always says', pick: S.line > 10 ? won('That. Yes. We heard that. We were told that it was the loudspeakers. Every one of us went home and did not say a word about it, and not one of us slept. All right. All right.') : no('He said chins up. It is what he says. It did not change anybody’s life.') },
      { label: 'Fall in beside her', note: this.R.did('palace.guard') ? 'You have marched with them' : 'They do not know you', pick: this.R.did('palace.guard') ? won('That is one of ours. That is our third file, that is! Who is going to shoot at the third file? No. I thought not. By the left, then, and out of the way!') : no('That is not how we stand. You have never done this. Out of the line, before somebody trips on you.') },
    ]);
  }

  // ---- Going up
  private climb() { const T = this.T; this.go('up'); this.tell('climb'); this.stops = 0; T.put(UP.lift.x - 1, UP.lift.y + 0.2, UP.lift.z, 0, 90); const L = [...OVER, ...EXTRA.climb]; T.soonest.push({ t: 0.2, f: () => T.ride(UP.lift, UP.top, { secs: 22, mid: (k) => { const n = k > 0.8 ? 4 : k > 0.58 ? 3 : k > 0.36 ? 2 : k > 0.14 ? 1 : 0; if (n > this.stops) { this.stops = n; ding(T.d); this.c.talk.open({ ...STRUTT, title: 'Over the loudspeaker', radio: true, line: L[(n - 1) % L.length]!, options: [{ label: ['It is good soup', 'Not your kind of hat', 'We would like the rest of it too', 'How many names are on it?'][n - 1]!, pick: () => { this.c.talk.close(); if (n === 4) this.c.shout(STRUTT.name, '...One does not count it.'); } }, { label: 'Say nothing', pick: () => this.c.talk.close() }] }); return false; } return true; }, then: () => this.top() }) }); }
  private top() {
    const T = this.T, r = new Rng((this.c.time * 9) | 0), W = [{ who: 'Norbert Quill', line: 'My mother? She was a GENERAL! She was born in the saddle! Of a general!' }, { who: 'Len Tasker', line: 'MY MOTHER was the finest woman who ever... had me! She was very tall! It is not in the notes!' }, { who: 'Aurelio Finch', line: 'How DARE you! I had no mother! I had a PARADE!' }, { who: 'him', line: 'She made blinds. Out of what was left over. They were never quite even, and she... why are you asking me that? What has that got to do with anything?' }];
    this.go('top'); this.tell('top'); const at = [[-8, -10], [-3, -13], [3, -13], [8, -10]], order = [0, 1, 2, 3].sort(() => r.next() - 0.5); this.fakes = order.map((o, i) => { const h = i ? T.cast.add(0, 0, 0, 0) : T.him, [x, z] = at[i]!; h.root.visible = true; h.cap.visible = true; h.bearing = 'proud'; h.root.position.set(x!, F, z!); h.root.rotation.y = 0; return { h, who: W[o]!.who, line: W[o]!.line, real: o === 3, out: false, asked: 0 }; });
    this.c.announce('The Level', 'Four of him. All of them say that it is them', 5); this.c.shout(STRUTT.name, 'It is ME you want! No, ME! Do not listen to him! Or him!');
  }
  private which(q: Finale['fakes'][number]) {
    const c = this.c, i = this.fakes.indexOf(q), say = (l: string, o: { label: string; note?: string; pick(): void }[]) => { q.h.talking = 4; c.audio.blip(); c.talk.open({ ...STRUTT, title: ['On the left', 'Next to the chair', 'On the other side of the chair', 'On the right'][i]!, line: l, options: [...o, { label: 'Look at the others', pick: () => c.talk.close() }] }); };
    const accuse = { label: 'You are Cassius Strutt', note: 'If you are sure', pick: () => { c.talk.close(); if (q.real) return this.found(q); q.out = true; q.h.cap.visible = false; q.h.bearing = 'lost'; thud(this.T.d, 0.4); c.talk.open({ name: q.who, title: 'Not him', line: { 'Norbert Quill': 'No. No, I am Norbert. Oh, that is good to say. May I sit down? I do pastry.', 'Len Tasker': 'Len. Just Len. Sorry about the voice. I cannot find the other one.', 'Aurelio Finch': 'HOW DARE... no. It is no good. Aurelio. My wife is in that crowd of yours. Is she cross?' }[q.who] ?? '', options: [{ label: 'Stand over there, and keep out of it', pick: () => c.talk.close() }] }); } };
    say(['I am the Paramount! Look at the chin! Measure it!', 'I am the REAL one! They are all me, but I am me the MOST!', 'Obviously it is me! Would anybody else stand like this on PURPOSE?', 'You know me! Everybody knows me! Ask me anything! Not that!'][i]!, [{ label: 'Ask him for his speech', pick: () => say('Citizens! Look at you! No, do not look at yourselves, look at ME!', [accuse]) }, { label: 'Ask him about his mother', pick: () => { this.tellAsked = true; say(q.line, [accuse]); } }, { label: 'Ask him how many hats he has', pick: () => say(q.real ? 'Two hundred and NINE. There was a theft.' : ['Forty? Forty-one! I am wearing one!', 'A great many! In rows!', 'All of them!', 'One does not count hats! One HAS them!'][i]!, [accuse]) }, accuse]); void this.tellAsked;
  }
  private found(q: Finale['fakes'][number]) {
    const T = this.T; this.go('face'); this.tell('found'); for (const o of this.fakes) if (!o.real) { o.h.cap.visible = false; o.h.bearing = 'lost'; o.out = true; } const h = (this.real = q.h); h.bearing = 'lost'; h.root.position.set(0, F, -4); { /* In front of whoever found him, and not behind a pillar: this is what they came for. */ T.put(0.5, F + 0.1, -0.6, 0, -4, -0.12); } ping(T.d, 196, 0.3, 2.2, 'triangle'); this.face();
  }
  private real: Him | null = null;
  /** Him, by himself, which he is not used to. */
  private face() {
    const c = this.c, h = this.real!, say = (l: string, o: { label: string; note?: string; pick(): void }[], feel: 'lost' | 'speak' | 'proud' = 'lost') => { h.bearing = feel; h.talking = 5; c.talk.open({ ...STRUTT, title: 'By himself', line: l, options: o }); };
    const ways = () => say('Well? What happens now? I have never been at this end of it. Do I stand somewhere?', [
      { label: 'Show him the window, and the people', note: 'They would like to see him. All of them', pick: () => { c.talk.close(); this.pendulum(); } },
      { label: 'Tell him to take off the hat, and go home', note: 'By the front door, through all of them, on foot', pick: () => say('Home? I do not... it is a shop, now. No. It is not anything. I had it straightened. Could I have the workshop things? The saw. It is only a small saw.', [{ label: 'He may have the saw', pick: () => { c.talk.close(); this.walkOut(); } }]) },
      { label: 'Call Mrs Lisle', note: 'Somebody will have to show people round', pick: () => { c.talk.open({ ...LISLE, line: 'I should like him to do the tour. The whole of it, every day, with the ends of the sentences. I have written them out. I have been writing them out for nine years. Here is your badge, Mr Strutt. It says “Trainee”.', options: [{ label: 'Give him the badge', pick: () => { c.talk.close(); this.guide(); } }] }); } },
      { label: 'Look at the chair', note: 'It is empty', pick: () => say('You are looking at the chair. I know that look. I had it. It is very comfortable. No. It is not, it is agony, but they look at you. Every one of them looks at you. Go on. I shall not tell anybody. Who would I tell?', [{ label: 'Sit in it', note: 'It would all be yours. It would all still be here', pick: () => { c.talk.close(); this.usurp(); } }, { label: 'Look away from it', pick: () => ways() }]) },
    ]);
    say(this.refused ? 'You put it DOWN. You put down the rule. Nobody puts down the... it was only one more. It was only mine. Give it to me. I shall do it. Why are my hands doing that?' : 'Yes. It is me. It was the blinds, was it not? I ought to have said that she was a general. ...Is that them? Down there? It sounds like weather.', [
      { label: 'Ask him about the lists', pick: () => say('There was not room. You saw it. You came through it. I had eight hundred and eleven thousand million people, and one galaxy, and it was FULL. Of other people. What was I to do, count my own floors?', [{ label: 'There were four hundred empty floors under you', pick: () => say('...They had hats in them.', [{ label: 'Say nothing', pick: ways }]) }], 'speak') },
      { label: 'Ask him whether he is sorry', pick: () => say('I do not know how one tells. I feel very small, and I want somebody to have been kind to me. Is that it? ...No. No, I see. That is still about me.', [{ label: 'That is still about you', pick: ways }]) },
      { label: 'There is nothing to ask', pick: ways },
    ]);
  }

  // ---- What becomes of him
  private finish(how: 'free' | 'usurped' | 'straight', fate: Fate | null, title: string, sub: string) { if (this.ended) return; this.ended = true; const T = this.T, c = this.c; T.S_.fate = fate; c.keep(); this.R.over(how); this.tell('end'); this.go('over'); c.announce(title, sub, 9); }
  /** Down among them, looking up. */
  private below(x = 7, z = 118) { const T = this.T; this.front = 90; this.muster(); this.aside = GUARDS; for (const g of T.guards.list) g.y = -500; T.put(x, T.yard(z) + 0.1, z, 0, 0, 0.42); }
  /** He steps back on to the sill, and explains, and his cape is caught by the hook it has always been too near. */
  private pendulum() {
    const T = this.T, c = this.c, h = this.real!; this.tell('pendulum'); this.go('fall'); T.S_.fate = 'pendulum'; for (const q of this.fakes) if (!q.real) q.h.root.visible = false; h.bearing = 'speak'; h.root.position.set(0, F + 0.95, 35.2); h.root.rotation.y = Math.PI; c.shout(STRUTT.name, 'They will want me back! They will be up here by Monday! You will see! Watch me! I am going to address th...');
    T.soonest.push({ t: 4.6, f: () => { crash(T.d, 0.3); puff(T.d, 900, 0.7, 1.8, 0, 'bandpass', 300); c.say('His cape has caught on something', 'It is the weight'); T.put(7, T.yard(118) + 0.1, 118, 0, 0); this.below(); T.hang.hold = true; T.hang.t = -Math.PI / 2 / 0.24 - 1.2; h.root.visible = true; h.bearing = 'lost'; h.wind = 1; this.riding = h; this.gone = 0; roar(T.d, 1); } });
  }
  private riding: Him | null = null;
  private swinging(dt: number) { const T = this.T, h = this.riding; if (!h) return; this.gone += dt; const g = this.gone; T.hang.swing = 2.35 * smoothstep(0, 9, g) * (g > 26 ? 1 : 1); T.cheer += (1 - T.cheer) * damp(1, dt); // Sat on the shoulder of it, holding on to the line, with the cape over his head.
    const p = V(0, TOWER.BOB.belly + 22 - F, TOWER.BOB.r * 0.62); p.applyEuler(T.swingAt); h.root.position.set(p.x, p.y + F, p.z); h.root.rotation.y = 0; h.root.scale.setScalar(3.1); if (Math.floor(g / 6.5) !== Math.floor((g - dt) / 6.5)) c_shout(this.c, Math.floor(g / 6.5)); if (Math.floor(g / 3.6) !== Math.floor((g - dt) / 3.6)) { roar(T.d, 0.6); applause(T.d, 2); } if (g > 23) { h.root.scale.setScalar(1.06); this.riding = null; T.hang.hold = false; this.finish('free', 'pendulum', 'The Straight Mile is free', 'He went out over it and back for forty minutes, and everybody waved'); } }
  /** Down the steps, and down the middle of them, with a small saw. */
  private walkOut() { const T = this.T, h = this.real!; this.tell('blinds'); T.S_.fate = 'blinds'; for (const q of this.fakes) q.h.root.visible = q.real; this.below(2.5, 86); /* In the way they leave him, with people down both sides of it. */ this.line = this.line.map(([x, y, z]) => { const k = x < 0 ? -1 : 1; return [k * (3.2 + Math.abs(x) * 0.88), y, z, k > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5]; }); this.front = 66; this.lay(true); h.cap.visible = false; h.bearing = 'lost'; h.wind = 0.06; h.root.position.set(0, TOWER.STEP, 47); h.root.rotation.y = 0; this.walkT = 0; this.go('walk'); T.face(0, 50); this.c.say('Nobody says anything', 'He comes out by the front door'); thud(T.d, 0.5); }
  private strolling(dt: number) { const T = this.T, h = this.real!, r = h.root; this.walkT += dt; T.cheer *= 1 - damp(2, dt); const z = (r.position.z += dt * 2.5); r.position.y = T.yard(z); r.position.y += Math.abs(Math.sin(this.walkT * 5)) * 0.03; if (Math.floor(this.walkT * 1.6) !== Math.floor((this.walkT - dt) * 1.6)) thud(T.d, 0.12); const S = [[6, 'Somebody near the front', 'That is him? He is quite short.'], [13, 'Clemency Ross', 'You had my street. Forty-one, the corner.'], [14.5, STRUTT.name, 'Yes. I... yes.'], [21, 'Somebody further back', 'Mind the step, love.'], [22.5, STRUTT.name, 'There is no step.'], [24, 'Somebody further back', 'No. There is not.']] as const; for (const [at, who, l] of S) if (this.walkT >= at && this.walkT - dt < at) this.c.shout(who, l); if (this.walkT > 30) this.finish('free', 'blinds', 'The Straight Mile is free', 'He walked the whole length of it, and it took him all day'); }
  private guide() { const T = this.T; this.tell('guide'); this.go('fall'); T.S_.fate = 'guide'; const h = this.real!; h.cap.visible = false; for (const q of this.fakes) q.h.root.visible = q.real; this.c.shout(STRUTT.name, 'Welcome to the... to the palace. On your left is a chair. I used to shout from it.'); T.soonest.push({ t: 3.5, f: () => this.c.shout(LISLE.name, 'And at whom, Mr Strutt?') }, { t: 7, f: () => this.c.shout(STRUTT.name, 'At... at everybody. Do I read them all out? It is four hours.') }, { t: 10.5, f: () => { this.below(); T.cheer = 1; roar(T.d, 1); applause(T.d, 5); this.finish('free', 'guide', 'The Straight Mile is free', 'Tours on the hour. The guide is new, and is being corrected'); } }); }
  private usurp() { const T = this.T, c = this.c, h = this.real!; this.tell('usurped'); this.go('fall'); for (const q of this.fakes) q.h.root.visible = q.real; h.root.position.set(4.6, F, -13); h.bearing = 'proud'; h.cap.visible = false; ping(T.d, 98, 0.6, 3, 'triangle'); T.put(0, UP.chair.y + 0.1, UP.chair.z + 1.2, 0, 90); c.shout(STRUTT.name, 'There. You see? You see how they all go quiet?'); T.soonest.push({ t: 4, f: () => { c.shout(SGT.name, 'Chins... chins up, everybody. I suppose.'); T.cheer = 0; } }, { t: 8, f: () => this.finish('usurped', null, 'You are the Paramount', 'The lists are on the table. They are waiting for you to say what is to be done with them') }); }

  // ---- The other way
  private offer() {
    const T = this.T, c = this.c, P = PARTS[this.part]!, say = (l: string, o: { label: string; note?: string; pick(): void }[]) => { T.him.talking = 5; T.him.bearing = this.part > 3 ? 'lost' : 'speak'; c.audio.blip(); c.talk.open({ ...STRUTT, title: 'At the table', line: l, options: o }); };
    if (!this.reset) { this.reset = 1; return say('There you are! Stand there. No, there, on my right, where everybody will be able to see who is NOT in the middle. Look at it! All of it, loose! Wandering about! Have you ever seen anything so much in need of a RULER? You take that end. We lay it across, and we lean.', [{ label: 'Take the other end', note: 'Hold E at the table to straighten a part', pick: () => c.talk.close() }, { label: 'Put it down', note: 'It is not too late', pick: () => this.refuse() }]); }
    say(P.him, [{ label: 'Take the other end of the rule', pick: () => c.talk.close() }, { label: 'Put it down', note: this.part > 3 ? 'This is the last one' : 'What has been done stays done', pick: () => this.refuse() }]);
  }
  private refuse() { const T = this.T, c = this.c; c.talk.close(); this.refused = true; this.tell('refused'); crash(T.d, 0.25); thud(T.d, 0.9); this.rolling = -1; this.fakes = [{ h: T.him, who: 'him', line: '', real: true, out: false, asked: 0 }]; this.muster(); this.front = 124; this.lay(true); c.announce('You have put down the rule', 'A long way down, somebody has seen that the stars have stopped moving', 5); T.soonest.push({ t: 2.6, f: () => this.found(this.fakes[0]!) }); this.go('face'); }
  private straighten() {
    const T = this.T, c = this.c, P = PARTS[this.part]!, n = this.part; if (this.rolling >= 0) return; this.rolling = n; thud(T.d, 0.9); ping(T.d, 130.8 * 2 ** (n / 12), 0.3, 3, 'triangle'); puff(T.d, 200, 0.4, 2.6, 0, 'lowpass', 90); c.announce(P.name, P.what, 4); this.tell(n < 4 ? (`part${n + 1}` as Turn) : 'straight');
    T.soonest.push({ t: 4.2, f: () => { c.read(P.name, EXTRA.part[n] ?? P.who); } }, { t: 4.6, f: () => { this.part++; this.rolling = -1; if (this.part === 4) { this.tell('last'); this.offer(); } else if (this.part > 4) this.balcony(); else { T.him.talking = 4; c.shout(STRUTT.name, PARTS[this.part]!.him); } } });
  }
  private balcony() {
    const T = this.T, c = this.c; this.go('balcony'); c.announce('It is straight', 'All of it', 5); const L: [number, number, number, number][] = []; for (let i = 0; i < 1040; i++) { const z = 102 + Math.floor(i / 26) * 3; L.push([((i % 26) - 12.5) * 2.1, T.yard(z), z, Math.PI]); } T.public.place(L, 5, true); T.cheer = 0;
    T.soonest.push({ t: 3.2, f: () => { T.put(3.4, B.y + 0.1, B.z - 2.4, 0, 200); T.him.root.position.set(0, B.y + 0.3, B.z - 2.6); T.him.root.rotation.y = 0; T.him.bearing = 'speak'; c.shout(STRUTT.name, 'CITIZENS! It is DONE! There is ROOM!'); T.him.talking = 4; } }, { t: 9, f: () => { c.shout(STRUTT.name, '...They are not clapping. Why are they not clapping? They are all looking at me! They are all looking at me exactly the same!'); T.him.bearing = 'proud'; } }, { t: 16, f: () => { c.shout(STRUTT.name, 'Say something. You. You say something.'); T.him.bearing = 'lost'; } }, { t: 21, f: () => this.finish('straight', null, 'Everything is straight', 'There is a great deal of room') });
  }

  // ---- Every frame, and what the tower asks it
  update(dt: number) {
    this.t += dt; this.stageT += dt; const T = this.T, s = this.stage; /* Nobody stops them in the street with a parcel. */ TASK.at = this.c.time;
    // Walked off, flown off, or sent for the taxi. Up at the top a ship may be waiting at the window, so it has to be a good way.
    if (!this.ended && (Math.hypot(T.me.x, T.me.z) > 520 || (T.me.y > F + 900))) return this.broken();
    if (s === 'march' || s === 'line') this.mile(dt); else if (this.kind === 'coup' && (s === 'open' || s === 'up')) { this.ranks(dt); T.cheer += (0.9 - T.cheer) * damp(1, dt); } if (s === 'walk') this.strolling(dt); this.swinging(dt);
    if (s === 'top' || s === 'face') { const m = T.me; for (const q of this.fakes) if (!q.out || q.real) { const r = q.h.root, k = Math.atan2(m.x - r.position.x, m.z - r.position.z); r.rotation.y += Math.atan2(Math.sin(k - r.rotation.y), Math.cos(k - r.rotation.y)) * damp(3, dt); } if (s === 'face' && this.real && !this.c.talk.isOpen && this.stageT > 3 && !this.refusedWait) { /* He waits to be spoken to. */ } }
    if (s === 'table') { const v = T.table.done.value; for (let i = 0; i < 5; i++) { const to = i < this.part || (i === this.rolling && this.stageT > 0) ? 1 : 0; v[i] = v[i]! + (to - v[i]!) * damp(0.9, dt); } }
    if (this.refused) { const v = T.table.done.value; for (let i = 0; i < 5; i++) v[i] = v[i]! + (0.12 - v[i]!) * damp(0.35, dt); } if (s === 'over' && this.stageT > 7) this.stop(true);
  }
  private refusedWait = false;
  /** The tower is being put away, with all this still going on in it. */
  leave() { if (!this.ended) this.broken(); else this.stop(); }
  private broken() { this.tell('broken'); this.c.talk.close(); const down = this.kind === 'coronation' && this.stage === 'face'; /* The rule has been put down, and he is still up there: from now on it is the city's day. */ if (down) this.c.say('They have heard that you put it down', 'They are gathering under his balcony. Go back to the Straight Mile'); else if (this.kind === 'coup') this.c.say('They have gone home for today', 'They will come again when you go back to the Straight Mile'); else this.c.say('The Paramount is waiting', 'He will not begin without you. Go back to the palace'); waiting = down ? 'coup' : this.kind; this.stop(true); }
  acts(l: V3): Act[] {
    const T = this.T, s = this.stage, out: Act[] = [], A = T.does, lift = (p: V3, to: V3, k: string, label: string, then?: () => void) => { if (Math.hypot(l.x - p.x, l.z - p.z) < 3 && Math.abs(l.y - p.y) < 3) out.push(A(k, p.x, p.y, p.z, 3, label, () => T.ride(p, to, { then }))); };
    if (s === 'line') { if (Math.abs(l.x) < 26 && l.z < 92 && l.z > 76 && l.y < 6) { const x = clamp(l.x, -14, 14); /* The middle of the line is hers, both sides of it are for pushing: one key, so never both at once. */ if (!this.fight && Math.abs(l.x) < 5) out.push(A('sgt', x, l.y, 79, 13, 'Talk to the sergeant', () => this.sergeant())); else out.push(A('push', x, l.y, 79.5, 13, `Lead them forward (${Math.round(this.push * 100)}%)`, () => { this.push = Math.min(1, this.push + 0.14 + (0.2 * (this.people / 1000)) * (1.3 - this.left / GUARDS)); this.rowdy = 2.5; roar(T.d, 0.8); this.c.shake(0.35); thud(T.d, 0.7); const go = Math.min(GUARDS, Math.round((GUARDS - this.stand) * Math.min(1, this.push * 1.6) + this.stand * Math.max(0, this.push - 0.7) * 3.4)); if (go > this.aside) { this.c.shout(SGT.name, ['Hold! HOLD! Oh, they are heavy!', 'Mind his foot! Mind everybody’s feet!', 'Is that my AUNT?'][Math.min(2, Math.floor(this.push * 3))]!); this.aside = go; } if (this.push >= 1) this.through('weight'); }, { hold: 1.1 })); } }
    if (s === 'open' && Math.abs(l.x) < 18 && l.z < 60 && l.y < 8) out.push(A('in', 0, TOWER.STEP, 41, 16, 'Go in, and up', () => this.climb())); if (s === 'up' && !T.riding && l.y < F - 100) lift(UP.lift, UP.top, 'up', 'Take the lift up', () => this.top());
    if (s === 'top') for (const q of this.fakes) { const r = q.h.root.position; if (!q.out && Math.hypot(r.x - l.x, r.z - l.z) < 3) { out.push(A(`w${r.x}`, r.x, l.y, r.z, 3, 'Talk to this one', () => this.which(q))); break; } }
    if (s === 'face' && this.real && Math.hypot(l.x, l.z + 4) < 7) out.push(A('face', 0, l.y, -4, 7, 'Talk to him', () => this.face()));
    if (this.kind === 'coronation') { if (s === 'table') { const t = UP.table, d = Math.hypot(l.x - t.x, l.z - t.z); if (l.y > F - 40 && d < 7.6 && this.rolling < 0) { if (!this.reset) out.push(A('offer', t.x, l.y, t.z, 8, 'Stand at his right hand', () => this.offer())); else { out.push(A('pull', t.x, l.y, t.z, 8, `Straighten ${PARTS[this.part]?.name ?? 'it'}`, () => this.straighten(), { hold: 2.2 })); const h = T.him.root.position; if (Math.hypot(h.x - l.x, h.z - l.z) < 2.8) out.push(A('hm', h.x, l.y, h.z, 2.8, 'Put the rule down', () => this.refuse())); } } } lift(UP.lift, UP.top, 'upc', 'Take the lift up'); }
    if (l.y < 8 && Math.abs(l.x) < 14 && l.z < 50 && this.kind === 'coronation' && s === 'table') out.push(A('inc', 0, TOWER.STEP, 41, 14, 'Go in, to the lift', () => T.put(UP.lift.x - 2, UP.lift.y + 0.2, UP.lift.z, UP.lift.x, UP.lift.z))); return out;
  }
  private mk(key: string, x: number, y: number, z: number, label: string, sub?: string): Sight { return { key: `palf${key}`, pos: this.T.seat.global(x, y, z, V()), label, sub: sub ?? '' }; }
  sights(): Sight[] { const s = this.stage; if (s === 'march') return [this.mk('door', 0, 9, 78, 'The steps', 'Walk, and they will walk with you')]; if (s === 'line' && !this.fight) return [this.mk('sgt', 0, 4.4, 79, 'The sergeant', `${this.left} guards across the door`), this.mk('psh', 13, 4.4, 79, 'The end of the line', 'Push here')]; if (s === 'open') return [this.mk('in', 0, 8, 41, 'The doors', 'Open')]; if (this.kind === 'coronation' && s === 'table') return this.T.me.y > F - 40 ? [this.mk('tb', 0, F + 3.4, UP.table.z, 'The table')] : [this.mk('in', 0, 8, 41, 'The palace', 'He is at the top')]; return []; }
  /** What there is to do now. */
  goal(): string | null { const s = this.stage, t = { march: 'Lead them up to the steps', line: 'Get past the guard: talk to the sergeant in the middle, push at either side, or fight', open: 'Go in, and up', up: 'Up', top: 'Find out which of them is him', face: 'Decide what is to become of him', table: this.reset ? 'Hold E at the table, or put the rule down' : 'Stand at his right hand' } as Partial<Record<Stage, string>>; return t[s] ?? null; }
  /** Over, or called off. */
  stop(dress = false) { const T = this.T; if (T.finale !== this) return; T.finale = null; T.mark = null; for (const q of this.fakes) if (q.h !== T.him) q.h.root.visible = false; T.him.root.scale.setScalar(1.06); T.him.root.rotation.x = 0; T.him.wind = 0.1; T.hang.hold = false; T.guards.stroll = null; for (const s of T.queue_) s.gone = false; if (dress) T.dress(); }
}
const SWING = ['HEEELP! No! Not help! ATTENTION!', 'Stop it! Stop it swinging! That is an ORDER! It is not STOPPING!', 'I can see round the CORNER! There is a CORNER!'], c_shout = (c: Ctx, n: number) => c.shout(STRUTT.name, SWING[n % SWING.length]!);
void MILE; type V3 = THREE.Vector3;
