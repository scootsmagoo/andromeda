import * as THREE from 'three';
import { Rng, hash32 } from '../../../core/rng';
import { smallCrate } from '../../../render/steads/harbour-fx';
import { outOf } from '../../../universe/solids';
import type { Act, Sight } from '../../field';
import { Folk, type Day, type Haunt, type Lanes, type Villager } from '../folk';
import { openMarket } from '../market';
import type { Port } from './index';
import { boatsAt, clock, passagesFrom, portsOf, shipsAt } from './office';

export interface Opt { label: string; note?: string; off?: string; pick(): void }
/** Who somebody is, in a word, for over their name. */
const TITLE: Record<string, string> = { master: 'Harbourmaster', publican: 'Keeps the tavern', sell: 'Fishmonger', shop: 'Buying supper', docker: 'Docker', craneman: 'Crane driver', foreman: 'Foreman of the quay', netwife: 'Mends nets', mender: 'Mends nets', gutwife: 'Runs the gutting tables', wright: 'Shipwright', caulker: 'Caulker', storeman: 'Keeps the warehouse', keeper: 'Keeper of the light', captain: 'Captain, retired', band: 'Musician', child: 'Seven and a half', porter: 'Porter' };
const WORDS: Record<string, string> = { '#c8402a': 'red', '#e0a63a': 'yellow', '#2f7f8f': 'teal', '#28508f': 'blue', '#5f8a3a': 'green', '#7a3f7f': 'purple', '#efe6d2': 'white', '#d9784a': 'orange', '#3fae9a': 'sea green', '#d86f8f': 'pink', '#8a5a34': 'brown', '#1f3a4a': 'navy' };
export const colourWord = (h: string) => WORDS[h.toLowerCase()] ?? 'painted';

/** Everybody with business on the quays, and what they have to say for themselves. */
export class Crew {
  readonly by = new Map<string, Villager>(); folk: Folk | null = null; private key = new Map<Villager, string>(); private loads: { m: THREE.Mesh; v: Villager; out: boolean; n: number }[] = []; private hush = 5; private said = new Map<string, number>(); private tag = 0; /** The hour a moment ago. When it has jumped, somebody slept, and nobody is to be seen hurrying to where they have been for hours. */ private was = 0;
  constructor(readonly p: Port) {}
  /** Lanes first, which takes a while, and then the people to go along them. */
  *settle(): Generator<void, void> {
    const p = this.p, S = p.S, at: { x: number; z: number }[] = [], to: number[][] = [], g = (x: number, z: number) => p.ground(x, z), add = (x: number, z: number) => { at.push({ x, z }); to.push([]); return at.length - 1; }, tie = (a: number, b: number) => { to[a]!.push(b); to[b]!.push(a); };
    const back = Math.min(...p.plan.pads.map((q) => q.z - (q.round ? q.hx : q.hz))), rows = new Map<string, number>(), step = 6.2;
    for (let j = 0; back + 2 + j * step < 90; j++) { const z = back + 2 + j * step; for (let i = -14; i <= 14; i++) { const x = i * 5.75; if (!p.plan.padAt(x, z) || S.shove(x, g(x, z) + 0.1, z, 0.5)) continue; const n = add(x, z); rows.set(`${i},${j}`, n); for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, -1]] as const) { const m = rows.get(`${i + a},${j + b}`); if (m !== undefined && Math.abs(g(x, z) - g(at[m]!.x, at[m]!.z)) < 1.2 && S.clear(x, z, at[m]!.x, at[m]!.z, 0.4, g)) tie(n, m); } } yield; }
    const join = (x: number, z: number, reach = 11) => { const n = add(x, z); for (let i = 0; i < n; i++) if (Math.hypot(at[i]!.x - x, at[i]!.z - z) < reach && S.clear(x, z, at[i]!.x, at[i]!.z, 0.35, g)) tie(n, i); return n; };
    const inside: Partial<Record<string, string[]>> = { tavern: ['barman', 'bar', 'hearth', 'band', 'seat'], office: ['master', 'desk', 'board'], loft: ['bench', 'sailmaker'], store: ['storeman', 'scene', 'hatch'], shed: ['wright'] };
    for (const b of p.plan.blds) { const l = inside[b.use]; if (!l) continue; const [ox, oz] = outOf(b, 0, b.d / 2 + 1.9), [ix, iz] = outOf(b, 0, b.d / 2 - 1.3), o = join(ox, oz), i = add(ix, iz); tie(o, i); for (const n of l) for (const q of p.all(n)) tie(i, add(q.x, q.z)); yield; }
    this.people({ at, to });
  }
  private people(L: Lanes) {
    const p = this.p, f = (this.folk = new Folk(p, p.stead.seed, L)), houses = p.plan.blds.filter((b) => b.use === 'house'), r = p.rng; let hn = 0;
    const H = (n: string, i = 0, pose: Haunt['pose'] = 'stand', turn = 0): Haunt => { const s = p.spot(n, i), low = s.y - p.ground(s.x, s.z); return { x: s.x, z: s.z, r: s.r + turn, pose, ...(Math.abs(low) > 0.05 ? { y: s.y } : {}) }; };
    const home = (): Haunt => { const b = houses[hn++ % Math.max(1, houses.length)]!, [x, z] = outOf(b, 0, b.d / 2 + 1); return { x, z, in: true }; };
    const put = (key: string, work: Haunt, eve: Haunt, up: number, bed: number, o: Parameters<Folk['join']>[3] = {}, at?: Haunt) => { const day: Day = { home: at ?? home(), work, eve, up, bed }, v = f.join(day, key, p.stead.people, { ...o, onHurt: () => { p.regard.add(-8); p.voice.cry(1, 3); p.c.shout(v.name, `${p.culture.oath} What was that for?`); } }); this.by.set(key, v); this.key.set(v, key); return v; };
    const bar = H('barman'), seats = p.all('seat').length, seat = (i: number) => H('seat', i % seats, 'chair');
    put('publican', bar, bar, 8, 2, {}, { ...bar, in: true }); put('master', H('master'), seat(0), 5.5, 22); put('captain', H('quaybench', 0, 'chair'), { ...H('hearth'), pose: 'stand' }, 6.2, 23.4, { trim: [0.5, 0.4, 0.1] });
    put('foreman', H('foreman'), seat(1), 5.4, 22.5); put('craneman', H('craneman', 0, 'work'), seat(3), 5.6, 21.8); for (let i = 0; i < 4; i++) put(`docker${i}`, { x: p.spot('load', 0).x + i * 1.6, z: p.spot('load', 0).z - 3.2, r: 0, pose: i % 2 ? 'stand' : 'work' }, seat(4 + i), 5.2 + i * 0.15, 22.6 + i * 0.4);
    put('gutwife', H('gutwife', 0, 'work'), H('quaybench', 2, 'chair'), 3.8, 20); put('netwife', H('netwife'), H('outbench', 0, 'chair'), 5.6, 20.5); for (let i = 0; i < 2; i++) put(`mender${i}`, H('mender', i, 'sit'), H('outbench', 1 + i, 'chair'), 6 + i * 0.3, 20.2); put('wright', H('wright', 0, 'work'), H('bar'), 6, 21.5); put('caulker', H('caulker', 0, 'kneel'), seat(8), 6.3, 22); put('storeman', H('storeman'), H('outbench', 3, 'chair'), 5.8, 20.8);
    for (let i = 0; i < 4; i++) put(`sell${i}`, H('stall', [0, 2, 5, 7][i]!, i % 2 ? 'wave' : 'stand'), H('quaybench', 4 + i, 'chair'), 3.1, 15.4 + i * 0.3); for (let i = 0; i < 3; i++) put(`shop${i}`, H('shopper', [1, 4, 6][i]!), H('quaybench', 1 + i * 2, 'chair'), 4.2 + i * 0.4, 14 + i * 2);
    put('porter', { x: p.town!.hose.x - 10.5, z: p.town!.hose.z + 0.2, r: Math.PI / 2, pose: 'work' }, seat(7), 4, 21); put('keeper', H('keeper'), H('keeper'), 14.5, 7.5, {}, { ...H('lightdoor'), in: true }); put('band', H('quaybench', 6, 'chair'), H('band', 0, 'work'), 8.5, 24);
    for (let i = 0; i < 2; i++) put(`child${i}`, { x: -12 + i * 4, z: 2 + i * 2, pose: 'stand' }, { x: 2 + i * 2, z: 7, pose: 'sit' }, 6.4, 19.6, { child: true, hp: 1e9 });
    if (p.culture && !p.c.world.thrifty) for (const k of ['docker0', 'docker1']) { const m = p.thing(smallCrate(p.paints.paint[k === 'docker0' ? 0 : 1], p.paints.wood)); m.visible = false; this.loads.push({ m, v: this.by.get(k)!, out: false, n: 0 }); } void r;
  }
  /** Whoever has the hose, while it is running. */
  hosing() { const v = this.by.get('porter'); return v && v.at === v.day.work && !v.soul.gone ? { ...v.soul.pos, r: Math.atan2(v.soul.face.x, v.soul.face.z) } : null; }
  name(key: string) { return this.by.get(key)?.name ?? 'somebody'; }
  /** Whether they are there to be spoken to, and where that would be. */
  up(key: string) { const v = this.by.get(key); return !!v && !v.soul.gone && v.soul.hp > 0; }

  tick(dt: number) {
    const f = this.folk, p = this.p; if (!f) return; const h = p.hour, leap = Math.abs(((h - this.was + 36) % 24) - 12); if (leap > 0.6) (f as unknown as { settled: boolean }).settled = false; this.was = h; f.update(dt);
    // Two of the dockers really do carry things from one end to the other, which keeps the other two in countenance.
    for (const l of this.loads) { const s = l.v.soul, on = l.v.at === l.v.day.work && !p.quay?.loading; if (on && !s.goal && (l.n -= dt) < 0) { l.out = !l.out; l.n = 1.4; const i = l.v === this.by.get('docker0') ? 0 : 1, q = l.out ? p.spot('sling', i) : l.v.day.work; s.goal = new THREE.Vector3(q.x + (l.out ? (i ? -1.9 : 1.9) : 0), 0, q.z); } l.m.visible = on && l.out && !s.gone && p.far < 200; if (l.m.visible) { l.m.position.set(s.pos.x + s.face.x * 0.42, s.pos.y + 0.78, s.pos.z + s.face.z * 0.42); l.m.rotation.y = Math.atan2(s.face.x, s.face.z); } }
    for (let i = 0; i < 2; i++) { const v = this.by.get(`child${i}`)!, s = v.soul; if (v.at !== v.day.work || s.goal || s.gone) continue; if ((v.wait -= dt) > 0) continue; v.wait = i ? 0.4 : 1.2; const a = (this.tag += 1.9), lead = this.by.get('child0')!.soul.pos; s.goal = i ? lead.clone().setY(0) : new THREE.Vector3(Math.sin(a) * 9 - 2, 0, 2.6 + Math.cos(a * 1.7) * 2.6); }
    const po = this.by.get('porter')!; if (po.at === po.day.work && h > 11 && h < 13 && !po.soul.goal && (po.wait -= dt) < 0) { po.wait = 3; const q = p.town!.hose; po.soul.goal = new THREE.Vector3(q.x - 9 + (((h - 11) * 9) % 18), 0, q.z + 0.3); po.soul.pose = 'work'; } if (h > 11 && h < 13) po.soul.face.set(Math.sin(p.hour * 90), 0, Math.cos(p.hour * 90) * 0.6);
    // Somebody always speaks first.
    if (p.c.feet && !p.c.room && !p.c.talk.isOpen && (this.hush -= dt) < 0) { const v = f.nearest(p.me.x, p.me.z, 6.5); if (!v) { this.hush = 1; return; } const k = this.key.get(v)!; if ((this.said.get(k) ?? -1e9) > p.c.time - 400) { this.hush = 2; return; } this.said.set(k, p.c.time); this.hush = 17; v.soul.face.set(p.me.x - v.soul.pos.x, 0, p.me.z - v.soul.pos.z).normalize(); p.c.shout(v.name, this.call(k)); p.voice.cry(0.35, hash32(v.soul.seed, 1) % 60); }
  }

  acts(out: Act[]) { const v = this.folk?.nearest(this.p.me.x, this.p.me.z, 2.3); if (!v) return; const k = this.key.get(v)!; /* Nobody chats with somebody who is working, but the one they are working for. */ if (this.p.quay?.busy && !this.p.quay.boss(k)) return; const s = v.soul.pos; out.push(this.p.e(`talk-${k}`, s, 2.9, `Talk to ${v.name}`, () => this.talk(k))); }
  sights(_out: Sight[]) { /* Faces do for the rest. */ }
  private sort(k: string) { return k.replace(/\d+$/, ''); }
  title(k: string) { return TITLE[this.sort(k)] ?? ''; }

  /** What somebody calls out to a person going past. */
  private call(k: string): string {
    const p = this.p, C = p.culture, n = p.regard.n, s = this.sort(k), pick = (...l: string[]) => l[hash32(p.stead.seed, k.length, p.day) % l.length]!, buy = p.paints && C.staple.name;
    const own = p.tales?.call(k) ?? p.quay?.call(k); if (own) return own; if (n >= 50 && hash32(p.day, k.length) % 2) return pick('There you are. We kept you a place.', 'Look who the tide brought back.', 'Morning, neighbour. Any time of day.');
    switch (s) {
      case 'sell': return pick('Fresh this morning! Ask it yourself!', `Cheaper than ${buy}, and it listens better!`, 'Two for the price of two! You won’t see that again!', 'Don’t look at its eye, look at its price!'); case 'shop': return pick('Don’t buy from the end stall. I’m married to it.', 'I only came out for one fish.'); case 'docker': return pick('Mind your toes!', 'Behind you. Behind you. Thank you.', 'If it’s heavy it’s ours.'); case 'foreman': return pick('You there, with the arms. Want an hour’s work?', 'Lift with the knees, swear with the mouth!'); case 'craneman': return pick('Stand out from under!', 'I can put that crate on your hat. I have done it for money.');
      case 'netwife': case 'mender': return pick('Step over, not through!', 'You have hands. I need hands.'); case 'gutwife': return pick('Stand upwind, or stand here and be useful!', 'It’s only the smell. You stop noticing in a year or nine.'); case 'wright': case 'caulker': return pick('Don’t lean on her, she’s wet.', 'Another month, and she’ll be a month late.'); case 'storeman': return pick('Count your crates, they say. I do nothing else.', 'If you’re here to carry something out, you’re the second one.'); case 'keeper': return pick('Two hundred steps. I counted them once and never again.', 'Come to see the light, or to get out of the wind?'); case 'captain': return pick('You walk like somebody with their own ship.', 'Sit, if you’re stopping. I don’t look up for people who stand.'); case 'band': return pick('I know four songs, and that one’s coming round again.'); case 'child': return pick('You’re it!', 'Is that your real face?', 'We found a boot. It had a foot-shaped hole in it.'); case 'porter': return pick('Mind, I’m hosing.', 'Don’t slip. Nobody will help, they’ll only laugh.'); case 'publican': return pick('Shut the door, you’re letting the weather in.', 'Sit anywhere. Not there.'); case 'master': return pick('If you’ve anything to declare, now would be quicker than later.');
    } return C.hello;
  }
  talk(k: string) {
    const p = this.p, v = this.by.get(k); if (!v) return; const C = p.culture, r = p.regard, s = this.sort(k), o: Opt[] = [], who = { name: v.name, title: this.title(k), at: v.soul.pos }, tell = (line: string, more: Opt[] = []) => p.tell(who, line, [...more, { label: 'About something else', pick: () => this.talk(k) }]), ask = (label: string, line: string, more: Opt[] = []) => o.push({ label, pick: () => tell(line, more) });
    v.soul.face.set(p.me.x - v.soul.pos.x, 0, p.me.z - v.soul.pos.z).normalize(); const own = [...(p.tales?.offers(k) ?? []), ...(p.quay?.offers(k) ?? [])]; o.push(...own);
    const seed = hash32(p.stead.seed, v.soul.seed), say = <T,>(...l: T[]): T => l[(seed + p.day) % l.length]!, ports = portsOf(p.c, p.stead), far = ports[seed % Math.max(1, ports.length)], hello = r.n >= 25 ? say(C.hello, `${C.hello} You’re getting to be a fixture.`) : C.hello;
    let line = hello;
    switch (s) {
      case 'master': line = say(`${p.stead.name}. Three piers, twelve berths, one working stamp. What do you need?`, 'Sit. No, not on the charts.'); o.push({ label: 'What is sailing?', pick: () => this.board() }); ask('Who pays for all this?', `Everything that crosses the quay leaves a little of itself behind in my ledger. ${C.staple.name[0]!.toUpperCase() + C.staple.name.slice(1)}, mostly. ${far ? `${far.name} says we charge too much. ${far.name} has no lighthouse.` : ''}`); break;
      case 'publican': line = say(`Welcome to ${p.town!.names.tavern}. The bed in the cupboard is clean and the stew is honest.`, `${C.hello} Hang it up, whatever it is, and sit near the fire.`); this.bar(o, tell); break;
      case 'sell': line = say('You look like a person with a pan.', `Landed before light. ${C.oath} Smell it! No, don’t.`); o.push({ label: 'See the stall', pick: () => { p.shut(); openMarket(p.c, p.stead, p.body); } }); ask('What is good today?', `${C.dishes[0]!.name}, if you can wait: ${C.dishes[0]!.what}. If you can’t, eat it standing up like the rest of us.`); ask('When do you start?', 'When it is still yesterday. By eleven there is nothing left but the smell, and then the porter comes and hoses that off.'); break;
      case 'shop': line = say(`Supper for six. There are four of us, but ${C.minder.name} sends people.`, 'I’m not haggling, I’m grieving. Watch.'); ask('What do you cook?', `${C.dishes[1]!.name}. It’s ${C.dishes[1]!.what}. My mother’s was better. Everybody’s mother’s was better.`); break;
      case 'docker': line = say('Break’s over when I say. Or when the foreman does.', 'It isn’t the lifting. It’s the putting down where he wants it.'); ask('Is it always this busy?', `When the market stops, the cargo starts. When the cargo stops, ${p.town!.names.tavern} starts. I couldn’t tell you when that stops.`); ask('Play anything?', `${C.game.name}. ${C.game.what[0]!.toUpperCase() + C.game.what.slice(1)}. I owe the wright a door.`); break;
      case 'foreman': line = say('Red goes on red. You’d be surprised how long the training takes.', 'Ships don’t wait. I do, and it makes me short with people.').replace('Red goes on red', 'Paint goes on the same paint'); break;
      case 'craneman': line = 'She swings where I look. So don’t talk to me while I’m looking.'; ask('Have you ever dropped one?', `Once. Forty crates of ${C.staple.name}, on a Tuesday. People came out with spoons.`); break;
      case 'netwife': case 'mender': line = say('A net is a lot of holes that agree with each other. These ones have fallen out.', 'Knot, pull, knot. It gets into your sleep.'); ask('What tears them?', 'Rocks. Teeth. Once, an anchor nobody has claimed. And something off the point that goes through as if it wasn’t there, always the one night of the year.'); break;
      case 'gutwife': line = say('Knife, belly, bucket. There, now you know the trade.', 'Don’t touch the ones with the lamps on. They’re not dead, they’re waiting.'); break;
      case 'wright': line = say('She’s forty feet of good intentions. Come back in spring.', 'Every boat wants to be a tree again. My job’s to talk it out of that.'); ask('Who is she for?', `A widow in ${far?.name ?? 'the next port'}. Her last one came home without her husband, and she says she’ll give the next one a chance to do better.`); break;
      case 'caulker': line = 'Oakum, pitch, mallet. If it’s quiet, I’ve hit my thumb.'; ask('Will she float?', 'They all float. It’s how long that people get picky about.'); break;
      case 'storeman': line = say('One hundred and twelve crates in. One hundred and nine on the shelf. I can count. That’s what’s wrong.', 'Nothing leaves here without my say. So I’d like to know who’s doing my voice.'); break;
      case 'keeper': line = p.lit ? say('Lit at dusk, doused at dawn. In between I read the same book.', 'Up you go, if you like. It’s all the one stair; you can’t get lost, only tired.') : 'She’s out. My knees won’t do the stair twice in a night, and there are boats out there.'; ask('Is it lonely?', 'The light says hello to somebody forty miles off every eleven seconds. I’ve known worse company, and married one.'); break;
      case 'captain': line = say('Thirty-one years at sea. I miss the quiet and nothing else.', 'I watch them come in. Somebody has to have an opinion about it.'); ask('Why did you stop?', 'I ran out of places I hadn’t been. All but the one, and my legs went before my nerve did.'); break;
      case 'band': line = `This is a ${C.music}. It was in tune when my grandfather sat on it.`; ask('Play something', `That one’s called ‘${say('The Cook Went Overboard', 'Low Water', 'Two Left Boots', 'She Said She’d Write')}’. There are nineteen verses. I’ll stop you at four.`); o[o.length - 1]!.pick = ((w) => () => { p.voice.tune(1, p.day, p.stead.seed, C.music); w(); })(o[o.length - 1]!.pick); break;
      case 'child': line = say('I’m going to be a captain. Or a gull.', 'The old lamp room’s haunted. I’ve never been. That’s how I know.'); ask('What do you know?', `${C.tale} And there’s a hole under the warehouse. Everybody my size knows that.`); break;
      case 'porter': line = 'They bring the sea in every morning, and every noon I give it back.'; break;
    }
    if (o.length < 5 && s !== 'publican' && s !== 'master') ask('Any advice?', `${say(...C.saying)} And another thing. ${C.manner}`);
    p.tell(who, line, o, C.bye.replace(/\.$/, '') === '' ? 'Goodbye' : 'I should go');
  }
  /** Supper, a bed, and what people are saying. */
  private bar(o: Opt[], tell: (l: string, m?: Opt[]) => void) {
    const p = this.p, c = p.c, C = p.culture, D = c.deals, pay = (n: number, fn: () => void) => () => { if (D.p.credits < n) { c.audio.deny(); return tell('That’s not enough, but the water is free and so is the chair.'); } D.earn(-n); c.audio.coin(); fn(); }, food = C.dishes.find((d) => d.kind === 'stew' || d.kind === 'grill') ?? C.dishes[0]!, drink = C.dishes.find((d) => d.kind === 'drink'), dn = drink?.name ?? 'something hot';
    o.push({ label: `Eat: ${food.name}`, note: '8 cr', pick: pay(8, () => { c.armed.kit.hull = Math.min(100, c.armed.kit.hull + 45); tell(`${food.name[0]!.toUpperCase() + food.name.slice(1)}. It’s ${food.what}. Mind the bowl, it has outlived three owners.`); }) });
    o.push({ label: `Drink: ${dn}`, note: '4 cr', pick: pay(4, () => { c.armed.kit.hull = Math.min(100, c.armed.kit.hull + 10); p.tales?.cup(); tell(`${drink ? `It’s ${drink.what}.` : 'It’s hot. I won’t go further than that.'} Take one out to the old captain while you’re at it, they’re always dry. Most people on the bench are.`); }) });
    o.push({ label: 'A round for the house', note: '40 cr', off: p.night ? undefined : 'Come back when there is a house to buy it for', pick: pay(40, () => { p.regard.add(p.fresh('round') ? 3 : 0.3); p.voice.cry(1, 7); p.voice.cry(0.8, 12); p.voice.cry(0.7, 20); tell('You’ve made friends. They’ll have forgotten your name by morning, but not your face.'); }) });
    o.push({ label: 'What are people saying?', pick: () => tell(this.rumour()) }); o.push({ label: 'A bed until morning', note: '12 cr', pick: pay(12, () => { p.shut(); this.sleep(); }) });
  }
  /** Nine: throw as often as one dares, nearest nine without going over it. Whoever holds the bank stands on seven. */
  dice() {
    const p = this.p, c = p.c, r = new Rng(hash32(p.stead.seed, Math.floor(c.time * 7))), G = p.culture.game.name, bank = this.name('docker3'), who = { name: bank, title: `Holds the bank at ${G}`, at: p.who('docker3')?.soul.pos ?? null }, BET = 10, d = () => r.int(1, 6); let you = 0;
    const end = (line: string, win: number) => { if (win) { c.deals.earn(win); c.audio.coin(); } else c.audio.deny(); p.tell(who, line, [{ label: 'Again', note: `${BET} cr`, pick: () => this.dice() }], 'That is enough'); }, turn = (): void => { const n = d(); you += n; p.voice.slap(0.5); p.c.audio.blip(); if (you > 9) return end(`${n}. That makes ${you}, and ${you} is a swim. Mine, thank you.`, 0); if (you === 9) return end(`${n}. Nine! On the nose. Take it, take it, don’t look at me.`, BET * 3); p.tell(who, `${n}. That makes ${you}.`, [{ label: 'Throw again', pick: turn }, { label: `Stay on ${you}`, pick: stay }], ''); };
    const stay = () => { let b = 0; const l: number[] = []; while (b < 7) { const n = d(); b += n; l.push(n); } const how = l.join(', '); if (b > 9 || b < you) end(`${how}. ${b > 9 ? `${b}. Overboard` : `${b}, and you have ${you}`}. That’s yours, and I hope it itches.`, BET * 2); else if (b === you) end(`${how}. ${b} each. Nobody wins, and the house says that’s the best kind.`, BET); else end(`${how}. ${b} to your ${you}. It’s not luck. Well, it is, but it’s mine.`, 0); };
    p.tell(who, `${G}, the way we play it: throw as often as you like, and whoever is nearest nine has it. Over nine and you’re in the water. Nine exactly pays double.`, [{ label: 'Throw', note: `${BET} cr`, off: c.deals.p.credits < BET ? 'Not enough credits' : undefined, pick: () => { c.deals.earn(-BET); turn(); } }], 'Only watching');
  }
  sleep() { const p = this.p, day = Math.abs(p.body.def.day) / 24, h = (6.4 - p.hour + 24) % 24; p.c.rest(Math.min(h < 0.5 ? 24 : h, 24) * day); p.c.armed.kit.hull = 100; p.c.say('You slept', 'The gulls saw to it that you stopped.'); }
  /** Something true, somewhere on this world. */
  rumour(): string {
    const p = this.p, all = p.c.steads().filter((s) => s.id !== p.stead.id), t = p.tales?.rumour(); if (t && p.day % 2 === 0) return t; if (!all.length) return 'Nothing. It’s been a dull week, and I thank the minder of it.'; const s = all[hash32(p.stead.seed, Math.floor(p.c.time / 90)) % Math.min(14, all.length)]!, km = Math.round((s.dir.distanceTo(p.stead.dir) * p.body.def.radius) / 1e3); p.c.done(s as never, 'seen');
    const what: Partial<Record<string, string>> = { village: 'They’ve a good well and a bad temper there, they say.', harbour: 'Their fish is smaller, but there is more of it.', lostcity: 'Nobody lives there. People come back from it talking quietly.', delve: 'Somebody heard digging under it. Nobody was digging.', underland: 'There’s a country under the ground, they say, with its own weather.', marvel: 'You wouldn’t believe me, so I won’t say. Go and look.', lair: 'Something big sleeps there. It’s a light sleeper.', husk: 'They’ve been dead a long time, and they get about.', outland: 'They keep to themselves, and it suits everybody.' };
    return `${s.name}, about ${km} km from here. ${what[s.kind] ?? 'That’s all I have.'} I’ve put it on your chart.`;
  }
  /** What is chalked up on the long wall. */
  board() {
    const p = this.p, c = p.c, all = passagesFrom(c, p.stead, p.body), ships = shipsAt(c, p.stead, p.body), R = p.body.def.radius; c.audio.blip(); p.seat.global(0, 0, 0, new THREE.Vector3()); void R;
    const o: Opt[] = all.filter((q) => q.book).slice(0, 4).map((q) => ({ label: q.to.id === p.stead.id ? 'A trip out and back' : `Passage to ${q.to.name}`, note: `${q.when ? `Leaves ${q.when}` : clock(q.hour)}, ${q.fare} cr`, off: q.off ?? undefined, pick: () => { p.shut(); q.book!(); } }));
    const boats = boatsAt(c, p.stead, p.body); if (boats.length) o.push({ label: 'I want a boat of my own', note: 'Hire for the day, or buy', pick: () => { c.audio.blip(); p.tell({ name: this.by.get('master')!.name, title: 'Harbourmaster', at: null }, 'You can hire one for the day or have one for good. They float, all of them. I check.', boats.map((q) => ({ label: q.label, note: q.note, off: q.off, pick: () => { p.shut(); q.take(); } }))); } });
    o.push({ label: 'Read the whole board', pick: () => { p.shut(); c.read(`Passages from ${p.stead.name}`, [all.length ? all.map((q) => `${clock(q.hour)}, ${q.to.id === p.stead.id ? 'out and back' : `${q.to.name}, ${q.km} km`}, by the ${q.ship}`).join('. ') + '.' : 'Nothing sails from here today.', ships.length ? ships.map((s) => `The ${s.name}, ${s.sort}: ${s.note}`).join('. ') + '.' : ''].filter(Boolean).join(' ')); } });
    for (const q of all) c.done(q.to as never, 'seen'); const first = all[0]; p.tell({ name: this.by.get('master')!.name, title: 'Harbourmaster', at: null }, first ? first.to.id === p.stead.id ? `Next out is the ${first.ship}, ${clock(first.hour)}. She goes out to look at the sea and comes home again. People pay for that.` : `Next out is the ${first.ship}, ${clock(first.hour)}, for ${first.to.name}. It’s ${first.km} km, and the captain is nearly sober.` : 'Nothing sails today. Look again tomorrow, or buy a boat.', o);
  }
}
