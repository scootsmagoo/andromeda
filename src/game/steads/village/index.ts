import { damp } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { Puff } from '../../../render/crashfx';
import type { Glints } from '../../../render/stationkit';
import { GAMES, type Game } from '../../../universe/village-games';
import { ITEM } from '../../../universe/items';
import { WAY_NOTE } from '../../../universe/village-plan';
import type { TalkOption } from '../../../ui/talk';
import type { Act, Sight } from '../../field';
import type { Blow } from '../../munitions';
import type { Soul } from '../../places/open';
import { Folk, type Haunt } from '../folk';
import { V, type SteadMaker } from '../kit';
import { openMarket } from '../market';
import { worldKey } from '../regard';
import { Feast } from './feast';
import { Errand, JOBS, type At, type Host, type Job } from './jobs';
import { Cast, fill, type Person } from './people';
import { VillageGround } from './place';

/** What one village remembers of somebody: who has met them, which day each job was last done, which gifts they have had, and the day they were last here. */
interface Mind { m: number[]; j: Record<string, number>; g: number; d: number; b?: number }
const mend = (q: Partial<Mind> | undefined): Mind => ({ m: Array.isArray(q?.m) ? q.m.filter((n) => Number.isInteger(n)).slice(0, 40) : [], j: q?.j && typeof q.j === 'object' ? q.j : {}, g: Number(q?.g) || 0, d: Number.isFinite(q?.d) ? q!.d! : -1, b: Number(q?.b) || 0 });
/** Given when somebody is a Regular, a Friend, and Family. */
const GIFTS: readonly (readonly [number, string, number, string])[] = [[25, 'blanket', 1, 'You keep coming back, and you have nothing to sit on. I made this. Well, we made it. Everybody did a corner.'], [50, 'songbox', 1, 'It plays the song. You know the one. It gets the third verse wrong, but so do we.'], [80, 'pearl', 2, 'This was my grandmother’s. Don’t. I have talked to her about it. You’re family, and family gets things it can’t refuse.']];

class Village extends VillageGround implements Host {
  folk!: Folk; cast!: Cast; quick = 0; private was = V(); private mind: Mind; private job: Errand | null = null; private offers: { job: Job; who: Person }[] = []; private offered = -1; private hailed = false; private friend: Person | null = null; private glow: At[] = []; private chat = new Map<number, number>(); private hurtful = 0; private sound = 3; private beat = 0; private note = 0; private feast!: Feast; private rang = -1; private petted = 0;
  protected settle() {
    const L = this.plan, lean = this.c.world.lean, many = lean ? 17 : this.rng.int(21, 27); this.most = lean ? 12 : this.c.world.quality === 'high' ? 24 : 18; this.folk = new Folk(this, this.stead.seed, { at: L.nodes, to: L.to }); this.cast = new Cast(this.folk, this.stead.seed, this.culture, this.herd, { people: this.stead.people, slots: (n) => this.slots(n), houses: L.houses, mid: { ...L.mid, r: 0 }, midR: L.midR, ground: this.ground, many });
    for (const p of this.cast.all) { p.soul.onHurt = (b) => this.harmed(p, b); if (this.has(`lost${p.i}`)) { p.soul.gone = true; p.soul.hp = 0; } } this.feast = new Feast(this); this.was.copy(this.me);
  }
  // ---- What it knows
  private book() { return this.c.bag<Record<string, Mind>>('village', () => ({})); }
  private get id() { return `${worldKey(this.c, this.body)}/${this.stead.id}`; }
  constructor(...a: ConstructorParameters<typeof VillageGround>) { super(...a); this.mind = mend(this.book()[this.id]); }
  private save() { const b = this.book(); delete b[this.id]; b[this.id] = this.mind; const k = Object.keys(b); if (k.length > 160) delete b[k[0]!]; this.c.keep(); }
  /** Days as they are counted here, from one midnight to the next. */
  get day() { return Math.round(this.c.time / this.body.def.day - this.hour / 24); }
  get hurt() { return this.hurtful > 0; }
  level(x: number, z: number) { const g = this.ground(x, z), M = this.plan.mid; return M.y - g > 0.4 && Math.hypot(x - M.x, z - M.z) < 16 ? M.y : g; }
  lampAt(s: At | null) { if (s) this.glow.push({ ...s }); else this.glow = []; }
  puff(x: number, y: number, z: number, kind: number, n: number) { for (let i = 0; i < n; i++) this.puffs?.put(kind as 0, x, y, z, (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 1.6, (Math.random() - 0.5) * 1.6, kind === 1 ? 0.4 : 1, 1); }
  protected override twinkle(g: Glints, k: number) { super.twinkle(g, k); const c = this.W.P.lamp; for (const s of this.glow) g.add(s.x, s.y, s.z, 1.5, c[0] * k * 1.6, c[1] * k * 1.6, c[2] * k * 1.6, 0); this.feast?.twinkle(g, k); }
  // ---- Talk
  tell(p: Person, line: string, options: TalkOption[] = [], bye: string | null = 'Goodbye') { this.friend = p; const s = p.soul; s.face.set(this.me.x - s.pos.x, 0, this.me.z - s.pos.z).normalize(); this.say({ name: p.name, title: p.title, at: s.pos }, line, options, bye ?? ''); }
  private knows(p: Person) { return this.mind.m.includes(p.i); }
  talk(p: Person) {
    const C = this.culture, c = this.c, first = !this.knows(p), n = (this.chat.get(p.i) ?? hash32(this.stead.seed, p.i, this.day) % 5) + 1, out: TalkOption[] = []; this.chat.set(p.i, n); if (first) { this.mind.m.push(p.i); this.save(); this.regard.add(1); } const again = () => this.talk(p);
    const own = this.job?.stage.talk?.[p.i]; if (own) out.push({ label: own.label, pick: own.fn });
    const gift = GIFTS.findIndex(([at], i) => this.regard.n >= at && !(this.mind.g & (1 << i))); if (gift >= 0 && !p.child) { const [, id, k, line] = GIFTS[gift]!; this.mind.g |= 1 << gift; this.save(); c.pack.add(id, k); c.audio.discover(); c.say(`${ITEM[id]!.name}${k > 1 ? ` ×${k}` : ''}`, `From everybody in ${this.stead.name}`); this.tell(p, line, [{ label: 'Thank you', pick: () => this.tell(p, C.thanks) }]); return; }
    const offer = !this.job && this.offers.find((o) => o.who === p); if (offer) out.push({ label: 'Do you need a hand?', note: offer.job.title, pick: () => this.offer(offer) });
    if (p.kind === 'merchant') out.push({ label: 'What have you got?', pick: () => { c.talk.close(); openMarket(c, this.stead, this.body); } });
    if (p.kind === 'innkeeper') { out.push({ label: 'Something to eat', pick: () => this.menu(p) }, { label: 'A bed for the night', note: this.regard.n >= 50 ? 'Nothing, for you' : '20 credits', off: this.regard.n < 50 && c.deals.p.credits < 20 ? 'You cannot afford it' : undefined, pick: () => this.sleep(true) }); const d = this.feast.until(); out.push({ label: `When is ${C.feast.name}?`, pick: () => this.tell(p, d === 0 ? `Today! From sundown, in the middle. ${C.feast.what}` : `${d === 1 ? 'Tomorrow, at sundown' : `In ${d} days, at sundown`}. ${C.feast.what} You should stay for it.`, [{ label: 'Something else', pick: again }]) }); }
    if (this.feast.on && !p.child) out.push({ label: `Happy ${C.feast.name}`, pick: () => this.tell(p, this.feast.word(p), [{ label: 'Something else', pick: again }]) });
    out.push({ label: 'How are you?', pick: () => this.tell(p, this.cast.how(p, n), [{ label: 'And the work?', pick: () => this.tell(p, this.cast.job(p, n), [{ label: 'Something else', pick: again }]) }, { label: 'Something else', pick: again }]) });
    if (p.kin.length) { const k = p.kin[n % p.kin.length]!, q = this.cast.all[k.who]!; out.push({ label: 'Have you family here?', pick: () => this.tell(p, p.child ? `${q.name}. That’s ${k.what}. ${q.child ? 'They snore.' : 'They’re all right.'}` : `The ${p.family} lot. ${q.name}, that’s ${k.what}. ${q.child ? 'If you see them up something, tell them to come down from it.' : 'You’ll know them by the noise.'}`, [{ label: 'Something else', pick: again }]) }); }
    const M = this.cast.matter(p); if (M && !first) { const q = this.cast.all[p.rival!]!; out.push({ label: `What is it with you and ${q.name}?`, pick: () => this.tell(p, this.mind.j.peace !== undefined && (this.mind.b ?? 0) ? `Oh, that. That’s mended. We shell beans now. They still get it wrong about ${M.what}.` : M.says, [{ label: 'Something else', pick: again }]) }); }
    if (!p.child) out.push({ label: 'Tell me about this place', pick: () => this.tell(p, n % 3 === 0 && this.offers.length && !this.job ? `If you want something to do, ${this.offers[0]!.who.name} was looking for a pair of hands. ${this.offers[0]!.who.title}. You can’t miss them, they’ll tell you.` : this.cast.about(p, n), [{ label: 'Something else', pick: again }]) });
    c.audio.blip(); this.tell(p, this.greet(p, first, n), out.slice(0, 8), p.child ? 'Bye' : 'I should go');
  }
  private greet(p: Person, first: boolean, n: number) {
    const C = this.culture, r = this.regard.n, late = this.hour > 21 || this.hour < 5; if (this.hurt) return 'You. Everybody saw what you did. Say what you want and go.'; if (p.child) return first ? 'Are you a robot? Are you a real one? I’m going to tell everybody I saw you first.' : ['You came back! I said you would. Nobody believed me.', 'I can hold my breath for a hundred. Do you want to see? I’m not going to.', 'Did you bring me anything? I’m only asking.'][n % 3]!;
    if (first) return `${C.hello} ${p.name}. ${p.name} ${p.family}. ${['You’re the one off the ship. We heard it. The hens heard it.', 'We don’t get many through. We get some through twice, which I take as a compliment.', 'Mind the step, mind the dog, and don’t mind me.', 'You’ll want the inn. Everybody wants the inn. I want the inn.'][p.i % 4]}`;
    if (this.mind.d >= 0 && this.away > 1 && !this.chat.has(-p.i - 1)) { this.chat.set(-p.i - 1, 1); return `Well! ${this.away} days. I said to ${this.cast.all[(p.i + 1) % this.cast.all.length]!.name}, they’ve been eaten. And here you are, and I owe them a drink.`; }
    if (late) return 'It’s late. I’m only up because I’m up. What is it?'; if (r >= 80) return ['There you are. Have you eaten? Sit. You haven’t eaten.', 'Your chair’s where you left it.'][n % 2]!; if (r >= 50) return ['Oh, it’s only you. Good.', `${C.hello} I was just saying something about you. It was nice. Mostly.`][n % 2]!; return [C.hello, 'You again. I mean that kindly.', 'Still here? It gets you like that. I came for a week.'][n % 3]!;
  }
  private away = 0;
  private menu(p: Person) { const c = this.c, k = this.culture.dishes; this.tell(p, 'It’s all on the board. The board’s wrong, but it’s all on it.', [...k.map((d, i) => ({ label: d.name[0]!.toUpperCase() + d.name.slice(1), note: `${d.what}. ${5 + i * 2} credits`, off: c.deals.p.credits < 5 + i * 2 ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-5 - i * 2); c.audio.munch(); c.armed.kit.hull = Math.min(100, c.armed.kit.hull + 35); this.regard.add(0.5); c.say(d.name[0]!.toUpperCase() + d.name.slice(1), 'You feel put back together'); this.tell(p, ['Well? ... That face. I’ll take that face.', 'Don’t ask what’s in it. You asked with your eyebrows. Don’t.', 'You left one bite. Somebody’s told you our ways.'][i % 3]!, [{ label: 'Something else', pick: () => this.talk(p) }]); } })), { label: 'Something else', pick: () => this.talk(p) }]); }
  /** Until the sun is up, or until it is evening: whichever is next. */
  private sleep(pay: boolean) { const c = this.c, h = this.hour, to = h > 7 && h < 15 ? 18 : 7, hrs = (to - h + 24) % 24 || 24; if (pay && this.regard.n < 50) c.deals.earn(-20); c.talk.close(); this.regard.add(1); c.armed.kit.hull = 100; c.rest((hrs / 24) * this.body.def.day); c.audio.chime(64, 0.8, 3); c.announce(to === 7 ? 'Morning' : 'Evening', `${this.stead.name}. You slept well`, 4); }
  // ---- Across the table
  private play(stake = 0) {
    const name = this.culture.game.name, G = GAMES[name] as unknown as Game<object> | undefined, seat = this.slots('gamerival')[0], c = this.c; if (!G || !seat) return; const foe = [...this.cast.all].filter((p) => !p.child && p.soul.hp > 0 && !p.soul.gone).sort((a, b) => d(a) - d(b))[0]; function d(p: Person) { return Math.hypot(p.soul.pos.x - seat!.x, p.soul.pos.z - seat!.z); } if (!foe) { c.say('Nobody is up to play with', 'Come back in the morning.'); return; }
    if (!foe.soul.goal && foe.kind !== 'innkeeper') { foe.stay = { ...seat, pose: 'chair' }; } const over = () => { foe.stay = null; c.talk.close(); }, s = G.fresh(this.rng), at = { name: foe.name, title: `${name}${stake ? `, for ${stake} credits` : ''}`, at: this.slots('game')[0] ? V(this.me.x, this.me.y, this.me.z) : null };
    const turn = (said: string) => { const end = G.over(s); if (end !== null) { if (end > 0) { c.audio.confirm(); if (stake) c.deals.earn(stake); } else if (end < 0) { c.audio.deny(); if (stake) c.deals.earn(-stake); } this.regard.add(end > 0 ? 1.5 : 1); this.say(at, `${said} ${G.show(s)} ${end > 0 ? ['You win. Beginners always do. It’s the only thing wrong with them.', 'Yours. I’d shake your hand, but I want to see what was in it.'][this.rng.int(0, 1)] : end < 0 ? ['Mine, I think. You were thinking about it. Never think about it.', 'Mine. Don’t feel bad. I’ve been losing to my mother for thirty years to get this good.'][this.rng.int(0, 1)] : 'Nobody’s. We’ll have to be friends, then.'}`, [{ label: 'Again', pick: () => { this.play(stake); } }, { label: 'That is enough for now', pick: over }], ''); return; } this.say(at, `${said} ${G.show(s)}`.trim(), [...G.moves(s).map((m) => ({ label: m.label, note: m.note, pick: () => { c.audio.rap('wood', 0.7, 0.5); turn(G.play(s, m.id, this.rng)); } })), { label: 'I give up', pick: over }], ''); };
    if (stake < 0) return; this.say(at, `${name}. ${this.culture.game.what[0]!.toUpperCase()}${this.culture.game.what.slice(1)}. Shall I tell you how it goes?`, [{ label: 'Tell me how it goes', pick: () => this.say(at, G.how, [{ label: 'Then let us play', pick: () => turn('') }], '') }, { label: 'For nothing', pick: () => { stake = 0; turn(''); } }, { label: 'For 20 credits', off: c.deals.p.credits < 20 ? 'You cannot afford it' : undefined, pick: () => { stake = 20; at.title = `${name}, for 20 credits`; turn(''); } }], 'Another time');
  }
  // ---- Work
  private stock() {
    const t = this.day * 3 + Math.floor(this.hour / 8); if (this.offered === t || this.job) return; this.offered = t; this.offers = []; const r = new Rng(hash32(this.stead.seed, t, 0x10b)), l = JOBS.filter((j) => (this.mind.j[j.id] ?? -99) < this.day - 1 && (!j.when || (this.hour >= j.when[0] && this.hour < j.when[1])) && (j.fits?.(this) ?? true)); while (l.length && this.offers.length < 3) { const job = l.splice(r.int(0, l.length - 1), 1)[0]!, free = this.cast.all.filter((p) => p.kind === job.from && p.soul.hp > 0 && !this.offers.some((o) => o.who === p)); if (free.length) this.offers.push({ job, who: free[r.int(0, free.length - 1)]! }); }
  }
  private offer(o: { job: Job; who: Person }) { const q = (s: string) => fill(s, this.culture, this.herd); this.tell(o.who, q(o.job.ask), [{ label: o.job.yes, note: o.job.pay ? `About ${o.job.pay} credits` : undefined, pick: () => { this.c.talk.close(); this.start(o); } }], 'Not just now'); }
  start(o: { job: Job; who: Person }) { this.job = new Errand(this, o.job, o.who, hash32(this.stead.seed, this.day, o.job.id.length), (e, pay, good) => { this.job = null; this.offers = this.offers.filter((q) => q !== o); this.mind.j[e.job.id] = this.day; if (e.job.id === 'peace') this.mind.b = 1; this.save(); const c = this.c; if (pay) { c.deals.earn(pay); c.audio.coin(); } else c.pack.add('idol', 1); c.audio.confirm(); c.say(e.job.title, pay ? `Done. ${pay} credits` : 'Done. One very good stone'); this.regard.add(good); this.done('helped'); }); this.c.say(o.job.title, typeof this.job.stage.step === 'string' ? this.job.stage.step : this.job.stage.step()); }
  /** For looking at: takes on a job by name. */
  take(id: string) { const job = JOBS.find((j) => j.id === id)!, who = this.cast.find(job.from) ?? this.cast.all[0]!; this.job?.close(); this.start({ job, who }); return this.job; }
  goal() { if (this.feast?.step && this.far < 260) return { title: this.culture.feast.name, step: this.feast.step }; const e = this.job; return e && this.far < 420 ? { title: e.job.title, step: typeof e.stage.step === 'string' ? e.stage.step : e.stage.step() } : null; }
  // ---- Somebody has been hurt
  private harmed(p: Person, _b: Blow) { this.hurtful = 90; this.regard.add(p.soul.hp <= 0 ? -40 : -15); if (this.stead.town) this.c.deals.regard(this.stead.town.faction, -6); if (p.soul.hp <= 0) { this.done(`lost${p.i}`); this.c.say(`${p.name} is dead`, 'Nobody here will forget it.', true); } else this.c.shout(p.name, 'What was that for? Get inside! Everybody!'); this.scatter(); if (this.job) { this.job.close(); this.job = null; this.c.say('Nobody wants your help now', 'Come back when they have calmed down.', true); } }
  private scatter() { for (const p of this.cast.all) { const h = this.plan.houses[p.house]!.front; p.stay = { x: h.x, y: h.y ?? this.ground(h.x, h.z), z: h.z, in: true }; p.soul.pace = 3.6; } }
  protected override heard(at: { x: number; y: number; z: number }, loud: number) { if (!this.built || this.far > 220 || loud < 0.5) return; const p = this.seat.local(at as never, V()); this.beasts.scare(p.x, p.z, 40); }
  // ---- Every frame
  tick(dt: number) {
    this.around(dt); if (!this.built) return; const c = this.c, M = this.me, far = this.far, v = Math.hypot(M.x - this.was.x, M.z - this.was.z) / Math.max(1e-3, dt); this.quick += ((v > 20 ? 0 : v) - this.quick) * damp(8, dt); this.was.copy(M); if (far > 900) return;
    this.folk.update(dt); this.beasts.update(dt, this.t, M, this.quick, far < 190); if (this.hurtful > 0 && (this.hurtful -= dt) <= 0) for (const p of this.cast.all) { p.stay = null; p.soul.pace = p.child ? 1.9 : 1.3; } this.stock();
    if (this.job) { this.job.stage.tick?.(dt); if (this.job && far > 420) { this.job.close(); this.job = null; c.say('You left it half done', 'They will ask somebody else. Or you, tomorrow.', true); } } this.feast.update(dt);
    if (this.talking && c.talk.isOpen && c.feet && Math.hypot(M.x - this.talking.x, M.z - this.talking.z) > 6) { c.talk.close(); this.talking = null; } if (this.friend && !c.talk.isOpen) this.friend = null; if (this.friend) { const s = this.friend.soul; if (s.goal) s.goal.copy(s.pos); this.friend.wait = 4; }
    if (far < 130 && c.feet) { c.found(this.site, WAY_NOTE[this.way]); if (this.mind.d !== this.day) { this.away = this.mind.d < 0 ? 0 : this.day - this.mind.d; this.mind.d = this.day; this.save(); } if (!this.hailed && !this.hurt) { const p = this.cast.all.find((q) => !q.soul.gone && q.soul.pose !== 'lie' && Math.hypot(q.soul.pos.x - M.x, q.soul.pos.z - M.z) < 17); if (p) { this.hailed = true; const k = this.knows(p); c.announce(this.stead.name, WAY_NOTE[this.way], 5); c.shout(p.name, p.child ? 'Somebody’s here! Somebody’s here! They’ve got a whole metal head!' : this.feast.on ? `${this.culture.hello} You’ve come on the right night. It’s ${this.culture.feast.name}!` : k ? 'Look who it is! Come and say hello.' : `${this.culture.hello} The inn’s the big one. Come and talk, we don’t bite before supper.`); } } }
    if (far < 120) this.hum(dt);
  }
  /** Smith, bell, hens, and the band of an evening. */
  private hum(dt: number) {
    const A = this.c.audio, M = this.me, near = (x: number, z: number, r: number) => Math.max(0, 1 - Math.hypot(x - M.x, z - M.z) / r), h = Math.floor(this.hour); if (this.rang !== h) { if (this.rang >= 0 && h >= 6 && h <= 22) { const b = this.slots('bell')[0]; if (b) { const q = 0.25 + 0.75 * near(b.x, b.z, 120); for (let i = 0; i < ((h + 11) % 12) + 1 && i < 12; i++) setTimeout(() => { if (!this.gone) A.chime(52, q * 0.8, 3); }, i * 1500); } } this.rang = h; }
    for (const p of this.cast.all) { if (p.kind !== 'smith' || p.soul.goal || !p.soul.act || p.soul.pose !== 'work') continue; const t = ((p.soul.t ?? 0) * 1.3) % 1; if (t > 0.7 && t - dt * 1.3 <= 0.7) { const q = near(p.soul.pos.x, p.soul.pos.z, 60); if (q > 0.04) { A.rap('metal', q * 0.55, 0.7); const s = this.slots('anvil')[0]; if (s && q > 0.5) this.puff(s.x, s.y + 0.95, s.z, Puff.Spark, 3); } } }
    if ((this.sound -= dt) < 0) { this.sound = 4 + Math.random() * 9; const b = this.beasts.nearest(M.x, M.z, 40); if (b) A.steed(b.kind === 'herd' ? 'call' : 'grumble', near(b.x, b.z, 40) * 0.6, b.kind === 'herd' ? 0.6 : 0.12, b.i); }
    const P = this.cast.find('player'); if (P && P.soul.hp > 0 && !P.soul.goal && !P.soul.gone && P.soul.act && (this.hour > 17 || this.feast.on)) { const q = near(P.soul.pos.x, P.soul.pos.z, 55) * (c2(this) ? 1 : 0.7); if ((this.beat -= dt) < 0) { const S = [0, 2, 3, 5, 7, 9, 10], i = this.note++, k = hash32(this.culture.seed, (i >> 4) % 4, i % 16), step = this.feast.on ? 0.21 : 0.3; this.beat = k % 5 === 0 ? step * 2 : step; const deg = ((i % 16 === 15 ? 0 : k % 8) + ((i >> 2) % 4) * 2) % 14, m = 57 + (this.culture.seed % 7) + S[deg % 7]! + 12 * Math.floor(deg / 7); if (q > 0.03) this.pluck(m, q * 0.8); if (i % 4 === 0 && q > 0.03) this.pluck(45 + (this.culture.seed % 7) + [0, 5, 7, 0][(i >> 4) % 4]!, q * 0.6); } }
  }
  /** One note on whatever this world has one of in every house. */
  private pluck(m: number, k: number) { const d = this.c.audio.desk; if (!d) return; const { ctx, out, hall } = d, t = ctx.currentTime + 0.01, f = 440 * 2 ** ((m - 69) / 12), w = this.culture.music, blown = /flute|whistle|horn|squeeze/.test(w), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), L = ctx.createBiquadFilter(); o.type = blown ? (/squeeze|horn/.test(w) ? 'sawtooth' : 'sine') : /string/.test(w) ? 'sawtooth' : 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * (/drum/.test(w) ? 1.5 : 2.003); L.type = 'lowpass'; L.frequency.setValueAtTime(blown ? 1500 : 3200, t); L.frequency.exponentialRampToValueAtTime(blown ? 1100 : 500, t + 0.5); const len = blown ? 0.32 : 0.75; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.055 * k, t + (blown ? 0.05 : 0.006)); g.gain.exponentialRampToValueAtTime(0.0004, t + len); const g2 = ctx.createGain(); g2.gain.value = 0.35; o.connect(L); o2.connect(g2).connect(L); L.connect(g); g.connect(out); g.connect(hall); o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05); o.onended = () => g.disconnect(); }
  acts(_f: unknown): Act[] {
    if (!this.built || this.far > 190 || !this.c.feet) return []; const out: Act[] = [], M = this.me, close = (p: At, r: number) => Math.abs(p.x - M.x) < r && Math.abs(p.z - M.z) < r && Math.abs(p.y - M.y) < 3.4;
    this.job?.stage.acts?.forEach((a, i) => { if (close(a.at, a.reach ?? 2.6) && (a.when?.() ?? true)) out.push(this.act(`job${i}`, a.at.x, a.at.y, a.at.z, a.reach ?? 2.6, a.label, a.fn, { hold: a.hold })); }); this.feast.acts(out, close, (k, a, r, l, fn, hold) => this.act(k, a.x, a.y, a.z, r, l, fn, { hold }));
    for (const p of this.cast.all) { const s = p.soul; if (s.gone || s.hp <= 0 || !close(s.pos, 2.5)) continue; const bed = s.pose === 'lie'; if (this.job?.job.id === 'seek' && p.child && p.stay) continue; out.push(this.act(`t${p.i}`, s.pos.x, s.pos.y + 1, s.pos.z, 2.5, bed ? `${p.name} is asleep` : `Talk to ${this.knows(p) ? p.name : p.child ? 'the child' : `the ${p.title.toLowerCase()}`}`.replace(/the keeps the (\w+)/, (_x, w: string) => `whoever keeps the ${w}`).replace('the retired', 'the old one'), () => this.talk(p), { off: bed ? 'Let them sleep' : null })); }
    const game = this.slots('game')[0]; if (game && close(game, 2)) out.push(this.act('game', game.x, game.y + 0.9, game.z, 2, `Play ${this.culture.game.name}`, () => this.play())); const bed = this.slots('guestbed')[0]; if (bed && close(bed, 2)) out.push(this.act('bed', bed.x, bed.y + 0.3, bed.z, 2, this.regard.n >= 50 ? 'Sleep' : 'Sleep, for 20 credits', () => this.sleep(true), { hold: 0.8, off: this.regard.n < 50 && this.c.deals.p.credits < 20 ? 'You need 20 credits' : null }));
    const w = this.slots('wares')[0]; if (w && close(w, 2)) out.push(this.act('wares', w.x, w.y + 0.9, w.z, 2, `Look at the ${this.culture.craft.name}`, () => { const m = this.cast.find('maker'), C = this.culture; if (!this.has('wares')) { this.done('wares'); this.regard.add(1); } if (m && !m.soul.gone) this.tell(m, `${C.craft.name[0]!.toUpperCase()}${C.craft.name.slice(1)}. ${C.craft.what[0]!.toUpperCase()}${C.craft.what.slice(1)}. That one took me a month, and that one took me an afternoon, and you’ll never guess which one people want.`); else this.c.say(C.craft.name[0]!.toUpperCase() + C.craft.name.slice(1), C.craft.what); }));
    const b = this.beasts.nearest(M.x, M.z, 1.9); if (b && b.kind !== 'hen' && !b.after && !out.length) out.push(this.act(`pet${b.kind}${b.i}`, b.x, b.y + 0.6, b.z, 2.1, `Stroke ${b.name}`, () => { b.glad = 2.4; b.goal = null; b.wait = 4; if (b.kind === 'pet') this.c.audio.purr(); else this.c.audio.steed('happy', 0.9, 0.6); if (this.petted++ < 3) this.regard.add(0.3); }));
    return out;
  }
  sights(_f: unknown): Sight[] {
    if (!this.built || this.far > 420 || !this.c.feet) return []; const out: Sight[] = [], M = this.me, at = (p: At, up: number) => this.seat.global(p.x, p.y + up, p.z, V()); const marks = this.feast.marks() ?? this.job?.stage.marks ?? [];
    marks.forEach((m, i) => { const d = Math.hypot(m.at.x - M.x, m.at.z - M.z); out.push({ key: `village${i}`, pos: at(m.at, 2.1), label: m.label, sub: `${Math.round(d)} m`, css: 'var(--gold)', job: true, edge: true }); });
    if (!this.job && !this.feast.marks() && this.far < 130) for (const o of this.offers) if (!o.who.soul.gone && o.who.soul.pose !== 'lie') out.push({ key: `offer${o.who.i}`, pos: at(o.who.soul.pos, 2.2), label: this.knows(o.who) ? o.who.name : o.who.title, sub: 'Could use a hand', css: 'var(--gold)' }); return out;
  }
  override dispose() { this.job?.close(); this.job = null; super.dispose(); }
  // ---- For the feast
  hasFeast() { return this.has(`feast${this.day % 97}`); } keepFeast() { this.done(`feast${this.day % 97}`); } kindle(f: { x: number; y: number; z: number; size: number; smoke: number }) { f.size = 1.3; f.smoke = 0.3; if (!this.fires.includes(f)) this.fires.push(f); } stirFeast(_on: boolean) { if (this.far < 260) this.c.announce(this.culture.feast.name, `Tonight, in the middle of ${this.stead.name}`, 5); }
  say2(name: string, line: string, o: TalkOption[]) { this.say({ name, title: this.culture.feast.name, at: V(this.me.x, this.me.y, this.me.z) }, line, o, 'Never mind'); }
  haunt(x: number, z: number, r: number, act: Soul['act']): Haunt { return { x, y: this.level(x, z), z, r, act }; }
}
const c2 = (v: Village) => !!v.within(v.me.x, v.me.y, v.me.z);
export type { Village };
const make: SteadMaker = (s, b, c) => new Village(s, b, c);
export default make;
