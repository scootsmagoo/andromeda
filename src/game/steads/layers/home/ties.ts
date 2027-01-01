import { Rng, hash32 } from '../../../../core/rng';
import type { PlanetBody } from '../../../../render/planet';
import { ROOM, type Life } from '../../../../universe/dwelling';
import { ARCS, CHAT, RITES, SPEECH, VOTES, bynames, palsOf, riteDue, taleOf, type Arc } from '../../../../universe/dwelling-ties';
import { cultureOf } from '../../../../universe/culture';
import { ITEM } from '../../../../universe/items';
import type { TalkOption, TalkView } from '../../../../ui/talk';
import { V, type OpenPlace, type Soul } from '../../../places/open';
import type { Folk, Haunt, Villager } from '../../folk';
import { belonging, regardOf, regards } from '../../regard';
import { upOn } from '../../roll';
import type { Ctx, Stead } from '../../kit';
import type { HomeLayer } from './index';

type Built = OpenPlace & { stead: Stead };
/** Whoever lives in a place, however its builder keeps them. */
export const folkOf = (p: unknown): readonly Villager[] => { const q = p as { folk?: Folk; crew?: { folk?: Folk } }; return q.folk?.all ?? q.crew?.folk?.all ?? []; };
const child = (s: Soul) => (s.scale ?? 1) < 0.78;
const pick = <T,>(l: readonly T[], n: number) => l[((n % l.length) + l.length) % l.length]!;

/** What people bring up besides their own business: a rite when it is time for one, and two of them in every place who would like to be known better. */
export class Ties {
  private off: () => void; private gathered: Villager[] = []; private until = 0; guests: { v: Villager; at: Haunt }[] = []; private called = -1;
  constructor(private L: HomeLayer, private body: PlanetBody, private c: Ctx) { const f = (t: TalkView) => this.extra(t); c.talk.more.add(f); this.off = () => c.talk.more.delete(f); }
  get C() { return cultureOf(this.body.def); }
  private get life(): Life { return this.L.life; }
  get sum() { return belonging(this.c, this.body).sum; }
  /** The built place whose people are within hail, and the one of them that is being spoken to. */
  private who(name?: string): { p: Built; v: Villager; i: number } | null {
    const M = upOn.get(this.body), c = this.c; if (!M || !c.feet || c.room) return null; let out: { p: Built; v: Villager; i: number } | null = null, near = 4.2;
    for (const { p } of M.values()) { const q = p as Built; if (!q.me || q.far > q.site.radius + 90) continue; folkOf(q).forEach((v, i) => { const s = v.soul; if (s.gone || s.hp <= 0) return; const d = Math.hypot(s.pos.x - q.me.x, s.pos.z - q.me.z) + Math.abs(s.pos.y - q.me.y) * 0.5 - (name && v.name === name ? 2.5 : 0); if (d < near) { near = d; out = { p: q, v, i }; } }); } return out;
  }
  private seen: TalkView | null = null;
  private extra(t: TalkView): TalkOption[] {
    if (t.radio || t === this.seen) return []; const last = t.options[t.options.length - 1]?.label; if (!last || !(last === 'I should go' || last === this.C.bye || (t.options.length > 2 && /^(Goodbye|Bye|Nothing|Never mind)/.test(last)))) return []; const w = this.who(t.name); if (!w) return [];
    const { v, p, i } = w, out: TalkOption[] = [], kid = child(v.soul), L = this.life, r = riteDue(L.rites, this.sum), key = `${p.stead.id}:${i}`;
    if (r && (r.id === 'child') === kid && v.soul.pose !== 'lie') out.push({ label: r.ask, note: r.title, pick: () => this.rite(w, r.id) });
    if (!kid) { const pal = this.pals(p).find((q) => q.i === i), had = L.pals[key]; if (pal && (had || regardOf(this.c, p.stead, this.body).n >= 5)) { const arc = ARCS[pal.arc]!, st = had?.[0] ?? 0, wait = had ? had[1] + this.body.def.day * 0.7 - this.c.deals.p.clock : 0; out.push(st >= arc.scenes.length ? { label: 'Sit with them a while', note: `${v.name} ${arc.end}`, pick: () => this.chat(w, arc) } : { label: 'Sit with them a while', note: wait > 0 ? `Another day, perhaps in ${this.L.span(wait)}` : had ? `${v.name} ${arc.about}` : 'They look as if they would like company', off: wait > 0 ? `Let it rest until tomorrow` : undefined, pick: () => this.scene(w, pal.arc) }); } }
    const dish = Object.keys(L.larder).find((k) => k[0] === 'd' && L.larder[k]! > 0); if (dish && !kid && out.length < 2) { const D = this.C.dishes[+dish.slice(1)]; if (D) out.push({ label: `Share some ${D.name}`, note: 'You made it yourself', pick: () => { L.larder[dish]!--; if (!L.larder[dish]) delete L.larder[dish]; regardOf(this.c, p.stead, this.body).add(3); this.c.keep(); this.c.audio.munch(); this.tell(w, pick(['You made this? Here? With your own hands? It is right. It is actually right.', 'Hm. Hm! No, do not tell me what is in it. I know what is in it. It is how you did it.', 'My mother made it thinner. Do not tell her. It is better.'], hash32(v.soul.seed, Math.floor(this.c.time))), [{ label: 'I am glad you like it', pick: () => this.c.talk.close() }]); } }); }
    return out;
  }
  private pals(p: Built) { const l = folkOf(p).flatMap((v, i) => (child(v.soul) ? [] : [i])); return palsOf(p.stead.seed, l); }
  /** Says it as them, without anything more being put in. */
  tell(w: { v: Villager; p?: Built }, line: string, options: TalkOption[]) { const t: TalkView = { name: w.v.name, title: w.v.trade ? w.v.trade[0]!.toUpperCase() + w.v.trade.slice(1) : 'Neighbour', line, options }; this.seen = t; this.c.talk.open(t); this.seen = null; }

  // ---- Friends

  private scene(w: { p: Built; v: Villager; i: number }, arc: number) {
    const A = ARCS[arc]!, key = `${w.p.stead.id}:${w.i}`, L = this.life, was = L.pals[key], st = was?.[0] ?? 0, S = A.scenes[st]!;
    this.tell(w, S.line, S.say.map(([label, back, kind], n) => ({ label, pick: () => {
      const warm = A.heart && st === A.scenes.length - 1 ? n === 0 : !!was?.[4]; L.pals[key] = [st + 1, Math.round(this.c.deals.p.clock), w.v.name, arc, ...(warm ? [1 as const] : [])] as Life['pals'][string]; regardOf(this.c, w.p.stead, this.body).add(kind === 2 ? 3 : 2); this.c.keep(); this.c.audio.blip();
      const end = () => { this.c.talk.close(); if (S.gift && ITEM[S.gift]) { this.c.pack.add(S.gift, 1); this.c.audio.discover(); this.c.say(ITEM[S.gift]!.name, `From ${w.v.name}`); } if (st + 1 === A.scenes.length) { this.c.audio.chime(67, 0.8, 3); this.c.announce(warm ? `${w.v.name} and you` : `${w.v.name} is a friend`, warm ? 'They will be on your porch of an evening' : `${w.v.name} ${A.end}`, 5); } else if (!st) this.c.say(`You know ${w.v.name} a little now`, 'There is always more another day'); };
      this.tell(w, back, [{ label: 'Until tomorrow', pick: end }]);
    } })));
  }
  private chat(w: { p?: Built; v: Villager; i: number }, arc: Arc | null) {
    const n = Math.floor(this.c.deals.p.clock / 40) + w.i, l = arc ? (n % 3 ? pick(CHAT, n) : pick(arc.letters, n)) : pick(CHAT, n), nm = this.life.name; this.tell(w, nm && n % 4 === 1 ? `${nm}! ${l}` : l, [{ label: 'Tell them about your day', pick: () => { this.tell(w, pick(['And then what? No, wait. Let me sit down first.', 'You say that as if it were ordinary. It is why I come.', 'Well! And there I was, thinking about turnips.', 'I do not believe a word. Tell it again.'], n), [{ label: 'And how was yours?', pick: () => this.tell(w, pick(this.C.saying, n), [{ label: 'True', pick: () => this.c.talk.close() }]) }, { label: 'Sit quietly', pick: () => this.c.talk.close() }]); } }, { label: 'Sit quietly', pick: () => this.c.talk.close() }]);
  }

  // ---- Rites

  private over(w: { p: Built; v: Villager }, id: (typeof RITES)[number]['id'], n = 5) { const L = this.life, R = RITES.find((q) => q.id === id)!; if (!L.rites.includes(id)) L.rites.push(id); regardOf(this.c, w.p.stead, this.body).add(n); this.c.keep(); this.c.audio.chime(72, 0.8, 3); this.c.announce(R.title, R.after, 5); this.L.changed(); }
  private rite(w: { p: Built; v: Villager; i: number }, id: string) {
    const C = this.C, L = this.life, c = this.c, shut = () => c.talk.close(), seed = hash32(C.seed, 0x417e);
    if (id === 'custom') {
      const ways = [C.manner, 'You leave your left boot at the door and take it with you when you go.', 'You say the name of the house before you sit down in it.'], order = [0, 1, 2].map((i) => (i + seed) % 3);
      this.tell(w, `Nobody has asked me that before. They mostly just do it wrong. Well, there is one thing, and everybody knows it. ${C.manner} There. Now say it back to me, and I will see if you were listening.`, order.map((i) => ({ label: ways[i]!, pick: () => (i ? this.tell(w, 'No. Who told you that? That is the next valley. They are like that there.', [{ label: 'Let me try again', pick: () => this.rite(w, id) }]) : this.tell(w, `That is it. Now you are somebody who knows. People will see it on you, though they will not know what it is. ${C.thanks}`, [{ label: 'Thank you for telling me', pick: () => { shut(); this.over(w, 'custom'); } }])) })));
    } else if (id === 'name') {
      const N = bynames(C, seed); this.tell(w, 'To your face? Nothing. But one has to call you something, when you are not there, and there are three that have got about. You may as well say which one you will answer to.', N.map((n) => ({ label: n, pick: () => this.tell(w, `${n}. Yes. I had money on that one. I will tell the others. You will never find out who started it.`, [{ label: 'I like it', pick: () => { shut(); L.name = n; this.over(w, 'name'); } }]) })));
    } else if (id === 'child') {
      this.tell(w, `Fish? No. Nobody will show me. They say I will only fall in. ${L.name ? `${L.name}, will you?` : 'Will you?'}`, [{ label: 'Hold it like this, in both hands', pick: () => this.tell(w, 'Like this? It is heavier than it looks. Now what? Do I shout?', [{ label: 'Now you wait', pick: () => this.tell(w, 'I am waiting. I am still waiting. How long is waiting? Oh! Oh, it moved! Do I pull?', [{ label: 'Not yet', pick: () => this.tell(w, 'Not yet? It is moving! It is going down! Now?', [{ label: 'Now!', pick: () => this.tell(w, 'I have got it! I have got it! It is enormous! It is as long as my hand! Can I put it back? I want to do it again.', [{ label: 'That is the whole secret', pick: () => { shut(); c.audio.splash(0.5); this.over(w, 'child', 7); } }]) }, { label: 'Not yet', pick: () => this.tell(w, 'It has gone. But I felt it. I felt it pull! Again!', [{ label: 'Again, then', pick: () => this.rite(w, id) }]) }]) }, { label: 'Pull!', pick: () => this.tell(w, 'Oh. There was nothing on it. It was looking, though. I saw it look.', [{ label: 'Again. This time we wait longer', pick: () => this.rite(w, id) }]) }]) }, { label: 'Yes, shout', pick: () => this.tell(w, 'AAAH! Ha! There is not a fish for a mile now. Do it properly.', [{ label: 'Properly, then', pick: () => this.rite(w, id) }]) }]) }, { label: 'Not today', pick: shut }]);
    } else if (id === 'seat') {
      this.tell(w, 'That one? By the wall? It was old Marrow’s, and then it was nobody’s for nine years. People hang their coats on it. We have been talking, and it is silly to have a chair like that and somebody like you, and not put the one in the other. We have cut your name in the back. It is spelled the way we say it.', [{ label: 'Sit down in it', pick: () => this.tell(w, 'There. Nobody is looking. Everybody is looking, but they are being very good about it. There is a second one the same for your house, so that you do not get homesick in either direction.', [{ label: 'I do not know what to say', pick: () => { shut(); if (L.home && !L.home.f.some((q) => q.k === 'own')) { L.home.f.push({ k: 'own', x: 1.4, z: ROOM.d + 1.2, r: 0 }); } this.over(w, 'seat'); } }]) }]);
    } else if (id === 'wedding') {
      this.tell(w, `Two of ours, this very day, and the one who was going to speak has lost their voice, their notes and their nerve. We thought of you. You have been everywhere. You must have something to say. It is only three things. They all stand in a ring and look at you. ${C.oath} I should not have said that part.`, [{ label: 'I will do it', pick: () => { shut(); this.wedding(w); } }, { label: 'Not today', pick: shut }]);
    } else if (id === 'council') {
      this.tell(w, `There is money for one thing by your road, and there are three things, and it has been six against six since the spring. ${L.name ? `${L.name} lives` : 'You live'} here as much as anybody. So the seventh hand is yours. Everybody has agreed on that. It is the only thing they have agreed on. What is it to be?`, VOTES.map((q, i) => ({ label: q.label, note: q.note, pick: () => this.tell(w, q.say, [{ label: 'Then it is settled', pick: () => { shut(); L.vote = i; this.over(w, 'council', 8); this.L.rebuild(); } }]) })));
    } else if (id === 'tale') { this.tell(w, `The one about you? You are not supposed to hear it. Well. Sit down. ${this.tale()}`, [{ label: 'That is not quite how it was', pick: () => this.tell(w, 'No. But it is how it is going to have been.', [{ label: 'Good', pick: () => { shut(); L.tunes += 0; this.over(w, 'tale', 8); } }]) }]); }
  }
  tale(told = this.life.rites.includes('tale') ? 1 + (Math.floor(this.c.deals.p.clock / this.body.def.day) % 3) : 0) { const L = this.life, c = this.c; return taleOf(this.C, L.name ?? 'the stranger', { worlds: Object.keys(regards(c)).length + 2, fish: this.L.fishKnown, cooked: L.cooked.length, won: L.won, wed: L.rites.includes('wedding'), taught: L.rites.includes('child'), friends: Object.values(L.pals).filter((p) => p[0] > 2).map((p) => p[2]) }, told); }
  /** Everybody within reach comes and stands in a ring. Two of them stand in the middle. */
  private wedding(w: { p: Built; v: Villager; i: number }) {
    const p = w.p, me = p.me, c = this.c, grown = folkOf(p).filter((v) => !v.soul.gone && v.soul.hp > 0 && v !== w.v), near = [...grown].sort((a, b) => Math.hypot(a.soul.pos.x - me.x, a.soul.pos.z - me.z) - Math.hypot(b.soul.pos.x - me.x, b.soul.pos.z - me.z)).slice(0, 13), two = near.filter((v) => !child(v.soul)).slice(0, 2); if (two.length < 2) { c.say('Everybody is asleep', 'Ask again in the morning.'); return; }
    const l = p.seat.dirLocal(c.walker!.look, V()), m = Math.hypot(l.x, l.z) || 1, fx = l.x / m, fz = l.z / m, mx = me.x + fx * 3.6, mz = me.z + fz * 3.6, y = (x: number, z: number) => Math.max(p.ground(x, z), p.S.floor(x, me.y + 0.6, z)), put = (v: Villager, x: number, z: number, fxx: number, fzz: number, act?: Soul['act']) => { v.stay = { x, z, y: y(x, z), r: Math.atan2(fxx - x, fzz - z), act }; this.gathered.push(v); };
    two.forEach((v, i) => { const s = i ? 0.55 : -0.55; put(v, mx - fz * s, mz + fx * s, me.x, me.z); }); let n = 0; for (const v of [w.v, ...near.filter((q) => !two.includes(q))]) { const a = Math.atan2(fx, fz) - 1.9 + (n / 12) * 3.8, x = mx + Math.sin(a) * 2.6, z = mz + Math.cos(a) * 2.6; n++; if (!p.S.inside(x, me.y + 0.8, z)) put(v, x, z, mx, mz); }
    this.until = 90; c.say('They are coming', 'Wait for them where you stand.'); let warm = 0; const say = (i: number) => { if (i >= 3) { c.talk.close(); this.until = 14; this.cheer(); this.over(w, 'wedding', 8); c.say(warm >= 7 ? 'There is not a dry eye' : 'They cheer', warm >= 7 ? 'Somebody is writing it down.' : 'And then everybody eats.'); return; } const q = SPEECH[i]!; this.tell({ v: i ? w.v : two[0]! }, ['They are all here. It goes quiet. A dog sits down.', 'They laugh. Somebody at the back asks what you said, and is told.', 'You could hear a hat drop.'][i]!, q.map(([label, said, k]) => ({ label, pick: () => { warm += k; c.talk.close(); c.shout(this.life.name ?? 'You', said); this.queue = { t: 3.4, f: () => say(i + 1) }; } }))); }; let waited = 7; const begin = () => { if (waited < 30 && this.gathered.filter((v) => v.at === v.stay).length < this.gathered.length * 0.7) { waited += 2; this.queue = { t: 2, f: begin }; } else say(0); }; this.queue = { t: 7, f: begin };
  }
  private queue: { t: number; f: () => void } | null = null;
  private cheer() { for (const v of this.gathered) if (v.stay) v.stay = { ...v.stay, act: (A, o, t, s) => { const k = Math.sin(t * 9 + (s.seed % 7)); A[o] = 0.3; A[o + 1] = 1.75 + k * 0.14; A[o + 2] = -0.15; A[o + 3] = 1; A[o + 4] = -0.3; A[o + 5] = 1.75 - k * 0.14; A[o + 6] = -0.15; A[o + 7] = 1; } }; }

  // ---- Who drops in

  /** The places that stand on this world now, by id. */
  get up() { return upOn.get(this.body); }
  private urge = 2;
  /** Of an evening one or two of them walk over, the one the player is fondest of first, and go home again when it is late. */
  update(dt: number) {
    if (this.queue && !this.c.talk.isOpen && (this.queue.t -= dt) < 0) { const f = this.queue.f; this.queue = null; f(); }
    if (this.until > 0 && !this.c.talk.isOpen && (this.until -= dt) <= 0) { for (const v of this.gathered) v.stay = null; this.gathered = []; }
    const H = this.L.place, h = H?.mine1; if (!H || !h || !H.built) { if (this.guests.length) this.send(); return; } const hour = H.hour, evening = hour > 17.2 && hour < 22.6, day = Math.floor(this.c.time / this.body.def.day);
    if (!evening || H.far > 190) { if (this.guests.length) this.send(); return; } if (this.guests.length) { // Somebody who was being watched as they set out may get along faster once nobody is looking.
      if ((this.urge -= dt) < 0) { this.urge = 2; const P = upOn.get(this.body)?.get(H.stead.id)?.p as Built | undefined; if (P) this.guests.forEach((g, n) => { if (g.v.at !== g.at && g.v.stay === g.at) this.along(P, g.v, g.at, n); }); } return; }
    if (this.called === day) return; const P = upOn.get(this.body)?.get(H.stead.id)?.p as Built | undefined, all = P && folkOf(P); if (!P || !all?.length) return; this.called = day;
    const r = new Rng(hash32(H.stead.seed, day, 0x9e57)), L = this.life, fond = Object.entries(L.pals).filter(([k, p]) => k.startsWith(`${H.stead.id}:`) && p[0] > 2).sort((a, b) => (b[1][4] ?? 0) - (a[1][4] ?? 0) || b[1][0] - a[1][0]).map(([k]) => +k.split(':')[1]!), others = all.map((_, i) => i).filter((i) => !fond.includes(i) && !child(all[i]!.soul) && all[i]!.soul.hp > 0), who = [...fond.slice(0, 2)]; while (who.length < 2 && others.length && (!who.length || r.chance(0.6))) who.push(others.splice(r.int(0, others.length - 1), 1)[0]!);
    const spots = this.seats(); who.slice(0, spots.length).forEach((i, n) => { const v = all[i]!, s = spots[n]!, g = H.spot(s.x, s.y, s.z), l = P.seat.local(g, V()), f = P.seat.dirLocal(H.seat.dirGlobal(V(Math.sin(s.r), 0, Math.cos(s.r)), V()), V()), at: Haunt = { x: l.x, y: l.y, z: l.z, r: Math.atan2(f.x, f.z), pose: s.sit ? 'chair' : 'stand' }; v.stay = at; this.guests.push({ v, at }); this.along(P, v, at, n); });
    if (this.guests.length && H.far < 60) { const n = this.guests.map((g) => g.v.name); this.c.say(`${n.join(' and ')} ${n.length > 1 ? 'are' : 'is'} coming over`, 'They will be on your porch'); }
  }
  /** Houses stand a good walk out. Whoever is coming a long way is already most of it along, if nobody is looking there. */
  private along(P: Built, v: Villager, at: Haunt, n: number) {
    const s = v.soul, dx = s.pos.x - at.x, dz = s.pos.z - at.z, d = Math.hypot(dx, dz), to = 42 + n * 4; if (d < to + 15) return; const x = at.x + (dx / d) * to, z = at.z + (dz / d) * to, W = this.c.walker, f = W && P.seat.dirLocal(W.look, V());
    if (P.me && f) for (const q of [s.pos, { x, z }]) { const ax = q.x - P.me.x, az = q.z - P.me.z, m = Math.hypot(ax, az) || 1; if (m < 90 && (ax * f.x + az * f.z) / m > 0.2 && !this.L.place?.indoors) return; }
    const H = this.L.place!, step = (px: number, pz: number, floor: boolean) => { const q = P.seat.local(H.spot(px, 0, pz), V()); return { x: q.x, y: floor ? q.y : P.ground(q.x, q.z), z: q.z }; };
    // By the gate and up the step, and not back round by the lanes.
    s.pos.set(x, P.ground(x, z), z); s.goal = null; s.gone = false; s.pose = 'stand'; s.act = null; v.at = null; v.to = at; v.wait = 0; v.way = [step(0, 9, false), step(0, 5.6, true), at];
  }
  /** A bench or a chair on the porch if there is one free, or leaning on the rail. */
  private seats() { const h = this.L.place!.mine1!, out: { x: number; y: number; z: number; r: number; sit: boolean }[] = []; for (const p of h.f) if (p.z > ROOM.d && (p.k === 'bench' || p.k === 'chair') && out.length < 1) for (const u of p.k === 'bench' ? [-0.4] : [0]) out.push({ x: p.x + Math.cos(p.r) * u + Math.sin(p.r) * 0.05, y: 0, z: p.z - Math.sin(p.r) * u + Math.cos(p.r) * 0.05, r: p.r, sit: true }); const rail = [[-1.9, 1.1], [3.3, -1.1], [-3, 1.3]] as const; for (const [x, r] of rail) if (!h.f.some((p) => p.z > ROOM.d && Math.hypot(p.x - x, p.z - (ROOM.d + 1.75)) < 0.8)) out.push({ x, y: 0, z: ROOM.d + 1.75, r, sit: false }); return out; }
  private send() { for (const g of this.guests) if (g.v.stay === g.at) g.v.stay = null; this.guests = []; }
  greet(v: Villager) {
    const c = this.c, L = this.life, i = 1, w = { v, i }, d = Object.keys(L.larder).find((k) => k[0] === 'd' && L.larder[k]! > 0), D = d ? this.C.dishes[+d.slice(1)] : null, pal = Object.values(L.pals).find((p) => p[2] === v.name), hi = pal?.[4] ? pick(['There you are. I saved you the good side.', 'I lit the lane on the way. You can see it from here, if you lean on me a little.', 'You have been out in the wind. Sit down. You do not have to say anything.'], Math.floor(c.time / this.body.def.day)) : pick(CHAT, hash32(v.soul.seed, Math.floor(c.time / this.body.def.day)));
    this.tell(w, hi, [...(D && d ? [{ label: `Give them some ${D.name}`, pick: () => { L.larder[d]!--; if (!L.larder[d]) delete L.larder[d]; c.keep(); c.audio.munch(); const s = this.L.place?.stead; if (s) regardOf(c, s, this.body).add(3); this.tell(w, 'Now that is how an evening ought to go.', [{ label: 'Sit together', pick: () => c.talk.close() }]); } }] : []), { label: `A game of ${this.C.game.name}?`, pick: () => this.L.game(v.name) }, { label: 'Play something together', pick: () => { c.talk.close(); this.L.music(); } }, { label: 'How are things?', pick: () => this.chat(w, pal ? ARCS[pal[3]] ?? null : null) }, { label: 'Stay as long as you like', pick: () => c.talk.close() }]);
  }
  /** How many people are about, within so many metres. */
  near(r: number) { let n = 0; for (const { p } of upOn.get(this.body)?.values() ?? []) { const q = p as Built; if (q.me && q.far < q.site.radius + r) for (const v of folkOf(q)) { const s = v.soul; if (!s.gone && s.hp > 0 && Math.hypot(s.pos.x - q.me.x, s.pos.z - q.me.z) < r) n++; } } return n; }
  private ring: Villager[] = [];
  /** Somebody is playing: a few of them come and stand about, and clap when it gets going. Or go back to what they were doing. */
  listen(on: boolean) {
    for (const v of this.ring) v.stay = null; this.ring = []; if (!on || this.guests.length || this.gathered.length) return; for (const { p } of upOn.get(this.body)?.values() ?? []) { const q = p as Built; if (!q.me || q.far > q.site.radius + 20) continue; const M = q.me, l = folkOf(q).filter((v) => !v.soul.gone && v.soul.hp > 0 && v.soul.pose !== 'lie' && !v.stay && Math.hypot(v.soul.pos.x - M.x, v.soul.pos.z - M.z) < 24).sort((a, b) => Math.hypot(a.soul.pos.x - M.x, a.soul.pos.z - M.z) - Math.hypot(b.soul.pos.x - M.x, b.soul.pos.z - M.z)).slice(0, 5), f = q.seat.dirLocal(this.c.walker!.look, V()), base = Math.atan2(f.x, f.z);
      l.forEach((v, i) => { const a = base + (i - (l.length - 1) / 2) * 0.55, x = M.x + Math.sin(a) * 3, z = M.z + Math.cos(a) * 3; if (q.S.inside(x, M.y + 0.8, z)) return; v.stay = { x, z, y: Math.max(q.ground(x, z), q.S.floor(x, M.y + 0.6, z)), r: a + Math.PI, act: (A, o, t, s) => { const k = Math.abs(Math.sin(t * 5.8 + (s.seed % 5) * 0.05)) * 0.16; A[o] = 0.04 + k; A[o + 1] = 1.2; A[o + 2] = -0.34; A[o + 3] = 1; A[o + 4] = -0.04 - k; A[o + 5] = 1.2; A[o + 6] = -0.34; A[o + 7] = 1; A[o + 10] = Math.sin(t * 2.9) * 0.12; } }; this.ring.push(v); }); return; }
  }
  /** Where somebody is, at about the height of their chest, planet axes. */
  where(v: Villager, o: ReturnType<typeof V>) { for (const { p } of upOn.get(this.body)?.values() ?? []) { const q = p as Built; if (folkOf(q).includes(v)) return q.seat.global(v.soul.pos.x, v.soul.pos.y + 1, v.soul.pos.z, o); } return null; }
  dispose() { this.off(); this.listen(false); this.send(); for (const v of this.gathered) v.stay = null; }
}
