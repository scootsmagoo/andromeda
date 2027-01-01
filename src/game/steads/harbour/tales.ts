import { damp } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { badNight, lostAt, markOf, theftAt, type Lost, type Theft } from '../../../universe/harbourtales';
import { find } from '../../../universe/harbourplan';
import { PIERS, type Stead } from '../../../universe/steads';
import type { Act, Sight } from '../../field';
import { worldKey } from '../regard';
import { capBag, lay } from '../layers/captainsmap';
import { Cellar } from './cellar';
import { portsOf, seaKm } from './office';
import type { Opt } from './people';
import type { Port } from './index';

/** A parcel under way from one port to another. */
export interface Mail { w: string; to: string; name: string; from: string; pay: number; /** Under the floor, not over the counter. */ q?: boolean }
const first = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** What takes longer than a shift: who is at the cargo, the light on a bad night, the ship that did not come in, letters, and an old captain's map. */
export class Tales {
  readonly theft: Theft; readonly lost: Lost; /** The lamp, on a night it has given out: glass, oil (three strokes), and the match. */ private soot = true; private oil = 0; private shut = false; private told = -1;
  /** The ship: how much of her there is, and where. */ private g = { k: 0, x: 0, z: 230, near: false, tied: false, t: 0 }; private man: ReturnType<Port['add']> | null = null; private steer = false; private drink = false; private heard = new Set<string>();
  constructor(readonly p: Port) { this.theft = theftAt(p.stead.seed); this.lost = lostAt(p.stead.seed); this.reset(); }
  private has(w: string) { return this.p.hasWord(w); } private done(w: string) { this.p.doneWord(w); }
  private reset() { const s = this.p.plan.side; Object.assign(this.g, { k: 0, x: -s * 12, z: 226, near: false, tied: false, t: 0 }); }
  /** A hook for whoever pushes the story on from elsewhere. */ private note(t: string, s = '') { this.p.c.say(t, s); this.p.c.audio.discover(); }
  get lead() { return this.has('lore') || this.has('bottle'); }
  private get mail() { return this.p.c.bag<{ m?: Mail | null }>('harbourmail', () => ({})); }
  private get parcel(): Mail | null { const m = this.mail.m; return m && typeof m === 'object' && typeof m.to === 'string' && typeof m.pay === 'number' ? m : null; }
  private get wanted() { return this.has('case') && !this.has('thief'); }
  cup() { this.drink = true; }
  bottle() { const p = this.p; this.done('bottle'); this.note('Not a fish: a bottle', 'There is a page in it.'); p.c.read('A page from a bottle', `The ${this.lost.ship}, off ${p.stead.name}, the third night of wind.\n\nWe can hear the bell and we cannot see the light. The light is out. I have ${this.lost.hands} hands aboard and every one of them is looking at me. If anybody reads this: we waited for the light as long as we could. We are waiting still.\n\n${this.lost.master}, master.`); }

  call(k: string): string | null {
    const p = this.p; if (!p.lit && (k === 'keeper' || k === 'foreman' || k === 'captain')) return 'The light’s out! Who’s seeing to the light?'; if (k === 'captain' && capBag(p.c)?.got && capBag(p.c)!.from === p.stead.id) return 'You’ve been. I can tell. You’ve got the sand on you.'; if (k === 'storeman' && !this.has('case')) return 'Three crates short. Again! I know how to count!'; if (k.startsWith('child') && this.wanted && !this.has('c3')) return 'I know something you don’t know!'; return null;
  }
  rumour(): string | null { const L = this.lost; if (!this.lead) return `There’s a stone on the quay with the ${L.ship} at the top of it. Read it some time, and then ask the keeper why we never let the light go out.`; if (!this.has('ghost')) return `They say if you’re up at the lamp in the small hours, and point it out past the piers, something out there turns to look.`; return capBag(this.p.c) ? null : 'The old captain on the bench has a map in their coat. They’ll show it to anybody who brings a drink out. Nobody ever does.'; }

  offers(k: string): Opt[] {
    const p = this.p, c = p.c, o: Opt[] = [], at = p.who(k)?.soul.pos ?? null, who = { name: p.crew!.name(k), title: p.crew!.title(k), at }, say = (l: string, more: Opt[] = [], bye?: string) => p.tell(who, l, more, bye), T = this.theft, name = (q: string) => p.crew!.name(q);
    if (k === 'storeman') {
      if (!this.has('case')) o.push({ label: 'Who is taking the crates?', pick: () => say(`If I knew that, I’d have my crates. It’s somebody with a reason to be on the quay at night: ${T.suspects.map((s) => name(s.key)).join(', ').replace(/, ([^,]*)$/, ' or $1')}. Look at the floor in here, look at the rope they left by the water steps, and ask the children. They see everything; they’re short.`, [{ label: 'I’ll find out', pick: () => { this.done('case'); p.shut(); this.note('Who is at the cargo?', 'Look round the warehouse floor first.'); } }], 'It’s not my cargo') });
      else if (!this.has('thief')) { const n = ['c1', 'c2', 'c3'].filter((w) => this.has(w)).length; o.push({ label: 'I know who it is', note: `${n} of 3 signs found`, off: n ? undefined : 'You have nothing to go on yet', pick: () => say('Say it quietly.', T.suspects.map((s) => ({ label: name(s.key), note: p.crew!.title(s.key), pick: () => this.accuse(s.key) })), 'Not yet') }); }
      if (this.parcel?.q && this.parcel.to === p.stead.id && this.parcel.w === worldKey(c, p.body)) o.push({ label: 'I have something for under your floor', pick: () => this.deliver(who) });
    }
    if (this.wanted) { const s = T.suspects.find((q) => q.key === k); if (s) o.push({ label: 'Look them over', note: 'quietly', pick: () => { this.heard.add(k); say(`You watch ${who.name} for a while without seeming to. ${first(markOf(0, s.marks[0]))}. ${first(markOf(1, s.marks[1]))}. ${first(markOf(2, s.marks[2]))}.`, [{ label: 'Where were you last night?', pick: () => say(['In bed. Ask anybody. Well, don’t ask anybody.', `At ${p.town!.names.tavern}, losing.`, 'Out for the air. There’s a lot of it, and I wasn’t getting any of it at home.', 'Where I always am. Who’s asking? Oh. You are.'][hash32(k.length, p.stead.seed) % 4]!) }]); } }); if (k.startsWith('child') && !this.has('c3')) o.push({ label: 'What did you see?', pick: () => { this.done('c3'); say(`Somebody going down a hole with a crate! They were ${T.want[2] ? 'whistling' : 'humming'}. Not loud. Like when you don’t know you’re doing it.`); } }); }
    if (k === 'keeper') { if (!p.lit) o.push({ label: 'I’ll see to the light', pick: () => say('Good. Soot off the glass, oil up from the tank, three strokes, and mind the gallery door: with that open you could strike matches till morning.', [], 'On my way') }); else if (this.lead && !this.has('ghost')) o.push({ label: `Ask about the ${this.lost.ship}`, pick: () => say(`My ${this.lost.years > 60 ? 'grandfather' : 'father'} had the watch. He went down for a drink and the lamp went out, and he never said so to anybody but me. She’s still out there, looking for it. If you ever had the lamp at night, and the nerve, you could point it out past the piers and bring her in. I never had the one of them.`) }); }
    if (k === 'captain') this.captain(o, say);
    if (k === 'master') {
      const m = this.parcel; if (m && !m.q && m.to === p.stead.id && m.w === worldKey(c, p.body)) o.push({ label: `Hand over the post from ${m.from}`, pick: () => this.deliver(who) });
      else if (!m) { const q = portsOf(c, p.stead)[p.day % 3]; if (q) { const km = seaKm(p.stead, q, p.body.def.radius), pay = 40 + Math.min(260, Math.round(km * 0.5)); o.push({ label: 'Anything to carry?', note: `${pay} cr`, pick: () => say(`A bag of post for ${q.name}, ${km} km off. The packet left without it. Give it to whoever has my job there, and don’t read the postcards.`, [{ label: 'I’ll take it', pick: () => { this.mail.m = { w: worldKey(c, p.body), to: q.id, name: q.name, from: p.stead.name, pay }; c.done(q as never, 'seen'); c.keep(); p.shut(); this.note(`Post for ${q.name}`, 'Give it to the harbourmaster there.'); } }], 'Not going that way') }); } }
      else if (m.w === worldKey(c, p.body)) o.push({ label: `Where is ${m.name}?`, pick: () => { const q = c.steads().find((x) => x.id === m.to); say(q ? `${seaKm(p.stead, q, p.body.def.radius)} km along the coast. It’s on your chart. Ships go, and so, I’m told, do you.` : 'If I knew that I would send a better messenger.'); } });
    }
    return o;
  }
  private deliver(who: { name: string; title: string; at: unknown }) { const p = this.p, m = this.parcel; if (!m) return; this.mail.m = null; p.c.keep(); p.c.deals.earn(m.pay); p.c.audio.coin(); p.regard.add(4); p.tell(who as never, m.q ? 'Under the floor with it. You were never here, and neither was I, and it’s a pity, because I’d have liked to thank you.' : `From ${m.from}! Still dry, too. ${p.culture.thanks}`, [], p.culture.bye.replace(/\.$/, '')); }

  // ---- Who is at the cargo
  private accuse(key: string) {
    const p = this.p, T = this.theft, n = p.crew!.name(key); if (key !== T.thief) { p.regard.add(-2); p.c.audio.deny(); const s = T.suspects.find((q) => q.key === key)!, bad = [0, 1, 2].find((i) => s.marks[i] !== T.want[i])!; return p.tell({ name: p.crew!.name('storeman'), title: 'Keeps the warehouse', at: p.who('storeman')?.soul.pos }, `${n}? No. I had that one turn out their pockets while you were talking, and now I have to stand them a drink. ${this.has(`c${bad + 1}`) ? 'Look again at what you’ve found.' : 'There’s something you haven’t found yet.'}`, []); }
    this.done('thief'); p.c.audio.discover(); p.tell({ name: n, title: p.crew!.title(key), at: p.who('storeman')?.soul.pos }, `All right. All right! It’s medicine. It goes under the floor and out to sea and round to people who can’t pay what ${p.stead.name} charges on it. I don’t keep a thing but the crates. What are you going to say?`, [
      { label: 'The truth', note: '120 cr', pick: () => { this.done('told'); p.c.deals.earn(120); p.c.audio.coin(); p.regard.add(5); p.tell({ name: p.crew!.name('storeman'), title: 'Keeps the warehouse', at: p.who('storeman')?.soul.pos }, 'Medicine. Well. I shall have to write it down as breakages, from now on. Somebody should still go and see what’s left down there. The boards in the corner lift, now I know to look.', []); } },
      { label: 'I saw nobody', note: 'They will remember it', pick: () => { this.done('quiet'); p.regard.add(4); p.tell({ name: n, title: p.crew!.title(key), at: p.who('storeman')?.soul.pos }, 'Then you’ll want to see it. Corner of the floor; the boards lift if you press the knot. Ring when you’re down there. Somebody will sell you things that were never landed.', []); } },
    ], '');
  }
  private clue(i: 0 | 1, text: string) { this.done(`c${i + 1}`); this.p.c.say(text, 'One sign of three'); this.p.c.audio.discover(); }

  // ---- The captain on the bench
  private captain(o: Opt[], say: (l: string, m?: Opt[], bye?: string) => void) {
    const p = this.p, c = p.c, b = capBag(c);
    if (b && b.from === p.stead.id && b.got && !b.end) { o.push({ label: 'I dug where the cross was', pick: () => { b.end = true; c.keep(); this.done('capend'); p.regard.add(6); c.deals.earn(150); c.audio.discover(); say('And there was a tin, and in the tin was a letter, and it was in my hand. I know. I put it there, the year after Wren went overboard. It says sorry, at some length. I never had anybody read it. I needed somebody to have read it.', [{ label: 'It was a good letter', pick: () => say('Was it? Good. Sit a while. You don’t have to say anything. You see that one coming in, with the brown sail? Terrible captain. Watch this.') }], 'Sit with them'); } }); return; }
    if (b && b.from === p.stead.id && !b.got) { o.push({ label: `Tell me again where it is`, pick: () => say(`By ${b.name}. ${b.km} km, and your feet will know it: there’s a cairn about knee high. Take something to dig with. Hands will do.`) }); return; }
    if (b && !b.end) return; if (this.has('capend')) { o.push({ label: 'Sit a while', pick: () => say('No hurry. I’ve nowhere to be, and I’ve been there.') }); return; }
    if (!this.drink) { o.push({ label: 'What is in your coat?', pick: () => say(`A map. I’d tell you about it, but my throat’s dry, and ${p.town!.names.tavern} is such a long way for legs like mine.`) }); return; }
    o.push({ label: 'I brought you a drink', pick: () => { this.drink = false; const q = this.goalFor(); if (!q) return say('Kind of you. I had a map once, but it was of somewhere else.'); say(`Ha! Somebody listened. Here. See the cross? That’s by ${q.name}, ${q.km} km from this bench. I buried a tin there. I’m past digging. You bring me word of what’s in it, and I’ll see you right.`, [{ label: 'Take the map', pick: () => { lay(c, { w: worldKey(c, p.body), from: p.stead.id, port: p.stead.name, who: p.crew!.name('captain'), name: q.name, to: q.id, km: q.km, dir: q.dir, got: false, end: false }); p.shut(); this.note('The captain’s map', `There is a cross on it, by ${q.name}.`); } }], 'Keep it'); } });
  }
  /** Somewhere real, far enough to be a journey, near enough to be worth it, and above the water. */
  private goalFor(): { id: string; name: string; km: number; dir: [number, number, number] } | null {
    const p = this.p, R = p.body.def.radius, r = new Rng(hash32(p.stead.seed, 0xca9)), far = (d: { distanceTo(q: Stead['dir']): number }) => d.distanceTo(p.stead.dir) * R, all = [...p.c.steads().filter((s) => s.kind !== 'harbour' && s.kind !== 'lair' && far(s.dir) > 2500).sort((a, b) => far(a.dir) - far(b.dir)).slice(0, 5)], close = p.c.around(12000).filter((s) => far(s.dir) > 1200).slice(0, 5), l = close.length ? close : all; if (!l.length) return null; const s = r.pick(l as { id: string; name: string; dir: Stead['dir']; radius: number }[]);
    for (let i = 0; i < 24; i++) { const a = r.range(0, 6.283), e = s.dir.clone().set(-s.dir.z, 0, s.dir.x), f = s.dir.clone().cross(e.lengthSq() < 1e-6 ? e.set(1, 0, 0) : e.normalize()), d = s.dir.clone().addScaledVector(e, (Math.cos(a) * (s.radius + 18 + i * 3)) / R).addScaledVector(f, (Math.sin(a) * (s.radius + 18 + i * 3)) / R).normalize(); if (p.body.def.ocean && p.body.heightAt(d) < 2.5) continue; p.c.done(s as never, 'seen'); return { id: s.id, name: s.name, km: Math.max(1, Math.round(far(s.dir) / 100) / 10), dir: [d.x, d.y, d.z] }; } return null;
  }

  // ---- What can be done where

  acts(out: Act[]) {
    const p = this.p, m = p.me, near = (q: { x: number; y: number; z: number }, r: number) => Math.hypot(q.x - m.x, q.z - m.z) < r && Math.abs(q.y - m.y) < 1.6, stone = p.spot('stone');
    if (near(stone, 2.4)) out.push(p.e('stone', stone, 2.6, 'Read the stone', () => { this.done('lore'); const L = this.lost; p.c.read('Those who did not come in', `The ${L.ship}, ${L.master} master, ${L.hands} hands. ${L.years} years ago, in sight of this quay, on the one night the light was out. ${this.has('ghost') ? ` Under it, cut fresh: She came in. ` : ''} The ${['Grey Goose', 'Tansy', 'Ruth'][L.years % 3]}, of wind. The ${['Ferryman’s Due', 'Cormorant', 'Bright Penny'][L.hands % 3]}, of a captain who knew better. There is room left at the bottom. People try not to look at it.`); }));
    const bell = p.spot('bell'); if (near(bell, 2.2)) out.push(p.e('bell', bell, 2.6, 'Ring the bell', () => { p.voice.bell(1, 1, 392); this.rings++; if (this.rings === 5) p.c.shout(p.crew!.name('foreman'), 'Who is ringing that? Is somebody married?'); }));
    const bed = p.spot('bed'); if (near(bed, 1.8)) out.push(p.e('bed', bed, 2.4, 'Sleep until morning', () => p.crew!.sleep(), { off: p.crew!.up('publican') ? 'Pay at the bar first' : null })); const dice = p.spot('dice'); if (near({ ...dice, y: dice.y - 0.8 }, 1.9) && p.crew!.up('docker3')) out.push(p.e('dice', { ...dice, y: dice.y - 0.8 }, 2.4, `Play ${p.culture.game.name}`, () => p.crew!.dice(), { off: p.hour > 16 || p.hour < 2 ? null : 'The bank opens of an evening' })); const board = p.spot('board'); if (near(board, 1.9)) out.push(p.e('board', board, 2.3, 'Read the board', () => p.crew!.board()));
    if (this.has('thief') || this.has('gate')) { const h = p.spot('hatch'); if (near(h, 2)) out.push(p.e('hatch', h, 2.4, 'Lift the boards', () => this.down(false))); } else { const h = p.spot('hatch'); if (near(h, 1.6)) out.push(p.e('hatch', h, 2, 'Try the loose boards', () => { p.c.audio.deny(); p.c.say('Bolted from underneath', 'Somebody knows how this opens.'); })); }
    if (this.wanted) { const s = p.spot('scene'); if (!this.has('c1') && near(s, 2.4)) out.push(p.e('scene', s, 2.8, 'Look at the floor', () => this.clue(0, this.theft.want[0] ? 'Prints in the dust: nails, in rows of three' : 'Prints in the dust: smooth, and frayed at the heel'), { hold: 1.6 })); const q = this.ring; if (!this.has('c2') && near(q, 2.4)) out.push(p.e('ring', q, 2.8, 'Look at the knot', () => this.clue(1, `A rope, cut in a hurry. The knot was tied ${this.theft.want[1] ? 'left-handed' : 'right-handed'}`), { hold: 1.6 })); }
    // The light.
    const lamp = p.spot('lamp'), gal = p.spot('gallery'), foot = p.spot('stairfoot'); if (near(foot, 1.5)) out.push(p.e('up', foot, 1.9, 'Climb to the lamp', () => { p.put(lamp.x, lamp.y + 0.05, lamp.z); p.c.say('The lamp room', `${Math.round(p.town!.gallery / 0.18)} steps`); }));
    if (Math.hypot(lamp.x - m.x, lamp.z - m.z) < 5 && Math.abs(m.y - lamp.y) < 1.2) {
      const E = (key: string, label: string, fn: () => void, o = {}) => out.push(p.e(key, lamp, 2.6, label, fn, o)), door = (label: string) => out.push(p.e('ldoor', gal, 2.1, label, () => { this.shut = !this.shut; p.voice.slap(0.6); }));
      if (!p.lit) { door(this.shut ? 'Open the gallery door' : 'Shut the gallery door'); if (this.soot) E('soot', 'Clean the soot off the glass', () => { this.soot = false; p.c.audio.blip(); }, { hold: 2 }); else if (this.oil < 3) E('oil', `Pump the oil up, ${3 - this.oil} to go`, () => { this.oil++; p.voice.creak(1); }, { hold: 0.9 }); else E('match', 'Strike a light', () => this.strike(), { hold: 0.7 }); }
      else { E('turn', this.steer ? 'Let the light go round' : 'Take hold of the light', () => { this.steer = !this.steer; p.voice.chain(0.6); if (!this.steer) p.spotlight = -1; }, { off: p.night ? null : 'The lamp is not lit by day' }); }
      const horn = p.spot('horn'); if (near(horn, 1.5)) out.push(p.e('horn', horn, 1.9, 'Sound the fog horn', () => p.voice.horn(1)));
    }
    const ph = p.spot('pierhead', 1); if (this.g.near && !this.g.tied && near(ph, 5)) out.push(p.e('rope', ph, 5.5, 'Take her rope', () => this.moor(), { hold: 2.2 })); if (this.man && !this.man.gone && near(this.man.pos, 2.6)) out.push(p.e('ghost', this.man.pos, 3, `Speak to ${this.lost.master}`, () => this.meet()));
  }
  private rings = 0;
  private get ring() { const x = this.p.plan.side * 16; return { x: x + 1.9, y: this.p.ground(x, 10), z: 10.2 }; }
  /** From the water: the grating, once somebody has wound the gate up. */
  wet(out: Act[]) { const p = this.p, b = find(p.plan, 'store'); if (Math.abs(p.me.x - b.x) < 6 && p.me.z > 9 && p.me.z < 18) out.push(p.e('grate', { x: b.x, y: -1.5, z: 12 }, 7, this.has('gate') ? 'Swim in under the quay' : 'Pull at the grating', () => { if (this.has('gate')) this.down(true); else { p.voice.chain(1); p.c.say('It does not move', 'There is a passage behind it, and a light a long way in.'); } })); }
  private down(sea: boolean) { const p = this.p; p.voice.slap(1); p.c.enter(new Cellar(p, sea), p.site); }

  // ---- The light
  private strike() { const p = this.p; if (!this.shut) { p.voice.slap(0.3); p.c.say('The wind blew it out', 'The gallery door is open.', true); return; } p.lit = true; p.fresh('lamp'); this.soot = true; this.oil = 0; p.sparkle(p.spot('lens').x, p.spot('lens').y, p.spot('lens').z); p.c.audio.discover(); p.voice.horn(0.5); p.c.deals.earn(70); p.regard.add(5); this.done('lamp'); p.c.say('The light is lit', 'Out at sea a horn answers, twice. Paid 70 credits.'); }
  private stormy() { const p = this.p, h = p.hour, d = Math.floor((p.c.time - ((h - 12) / 24) * Math.abs(p.body.def.day)) / Math.max(60, Math.abs(p.body.def.day))); return (h > 20.2 || h < 5) && badNight(p.stead.seed, d); }

  // ---- The ship that did not come in
  private moor() { const p = this.p, g = this.g, h = p.spot('pierhead', 1); g.tied = true; g.t = 0; p.voice.creak(1); p.voice.bell(0.7, 3, 311); this.man = p.add({ pos: p.seat.origin.clone().set(h.x, h.y, h.z + 2.6), seed: p.stead.seed, cast: 0, cloth: [0.1, 0.32, 0.28], trim: [0.25, 0.6, 0.5], scale: 1.06, hp: 1e9 }); this.man.face.set(0, 0, -1); p.c.shout(this.lost.master, 'Is that the light?'); }
  private meet() {
    const p = this.p, L = this.lost, who = { name: L.master, title: `Master of the ${L.ship}`, at: this.man!.pos }, end = () => { p.tell(who, `Then we’re in. ${L.hands} hands, all told, and the cargo only a little damp. Tell them at home we waited. Here, this is the harbour due. I make it ${L.years} years.`, [{ label: 'Welcome home', pick: () => { p.shut(); this.done('ghost'); this.g.t = 0.01; p.voice.moan(1); p.voice.bell(1, 6, 311); p.regard.add(10); p.c.pack.add('pearl', 2); p.c.pack.add('gold', 1); p.c.announce(`The ${L.ship} is in`, `${L.years} years late`); } }], ''); };
    p.tell(who, 'We saw it go out. Then we saw it come on again, and it seemed no time at all. Is that the light?', [{ label: 'It is. It was out, and now it’s lit', pick: end }, { label: 'You have been gone a long time', pick: () => p.tell(who, 'Have we? I thought the quay looked smaller. Nobody hurry the men, then. Let them see it first. Is it lit? Is it really lit?', [{ label: 'It’s lit', pick: end }], '') }], '');
  }

  goal() {
    const p = this.p, g = this.g, L = this.lost; if (g.near && !this.has('ghost')) return { title: `The ${L.ship}`, step: g.tied ? 'Somebody is standing on the pier' : 'Take her rope at the end of the middle pier' }; if (this.steer && this.lead && !this.has('ghost')) return { title: `The ${L.ship}`, step: g.k > 0.05 ? 'Keep the light on her, and bring her in' : 'Point the light out past the piers' };
    if (!p.lit) return { title: 'The light is out', step: p.me.y < p.spot('lamp').y - 3 ? 'Climb the lighthouse at the end of the mole' : this.soot ? 'Clean the glass' : this.oil < 3 ? 'Pump the oil up' : this.shut ? 'Strike a light' : 'Shut the gallery door, or the wind will have it' };
    if (this.wanted) { const s = ['c1', 'c2', 'c3'].filter((w) => this.has(w)); return { title: 'Who is at the cargo?', step: !this.has('c1') ? 'Look at the floor of the warehouse' : !this.has('c2') ? 'Look for the rope by the water steps' : !this.has('c3') ? 'Ask the children what they saw' : `${s.length} signs: ${[0, 1, 2].map((i) => markOf(i, this.theft.want[i]!)).join(', ')}. Who fits?` }; } return null;
  }
  sights(out: Sight[]) {
    const p = this.p, mark = (key: string, q: { x: number; y: number; z: number }, label: string, h = 1.4) => out.push({ key, pos: p.global(q.x, q.y + h, q.z), label, job: true }); if (!p.lit && p.me.y < p.spot('lamp').y - 3) mark('light', p.spot('lightdoor'), 'Lighthouse', 2.6);
    if (this.wanted) { if (!this.has('c1')) mark('c1', p.spot('scene'), 'Something on the floor', 0.6); if (!this.has('c2')) mark('c2', this.ring, 'A cut rope', 0.7); if (!this.has('c3')) { const k = p.who('child0'); if (k && !k.soul.gone) mark('c3', k.soul.pos, 'Somebody small'); } else for (const s of this.theft.suspects) { const v = p.who(s.key); if (v && !v.soul.gone) mark(`s-${s.key}`, v.soul.pos, v.name, 2); } } if (this.g.near && !this.g.tied) mark('rope', p.spot('pierhead', 1), 'Her rope', 1.2);
  }

  tick(dt: number) {
    const p = this.p, g = this.g, w = p.c.walker, lens = p.spot('lens'); const bad = this.stormy(), key = Math.floor(p.c.time / Math.max(60, Math.abs(p.body.def.day)));
    if (bad && p.lit && this.told !== key && p.book[`${p.c.star}/${p.body.def.id}/${p.stead.id}`]?.lamp !== p.day) { this.told = key; p.lit = false; this.soot = true; this.oil = 0; this.shut = false; this.steer = false; p.spotlight = -1; if (p.far < 240 && !p.c.room) { p.voice.horn(0.8); p.c.say('The light has gone out', 'Somebody ought to see to it.', true); } } if (!bad && !p.lit) p.lit = true;
    if (this.steer && (!p.night || !p.lit || Math.hypot(p.me.x - lens.x, p.me.z - lens.z) > 7 || !w || p.me.y < lens.y - 3)) { this.steer = false; p.spotlight = -1; }
    const ghost = !this.has('ghost'); let on = 0; if (this.steer && w) { const d = p.seat.dirLocal(w.look, p.seat.origin.clone()); p.spotlight = Math.atan2(-d.z, d.x); if (this.lead && ghost && !g.near) { const e = Math.atan2(g.z - lens.z, g.x - lens.x) - Math.atan2(d.z, d.x); on = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) < 0.15 ? 1 : 0; } }
    if (!ghost) { if (g.t > 0 && g.k > 0) { g.t += dt; g.k = Math.max(0, 0.75 * (1 - g.t / 14)); g.x += dt * 0.6; if (this.man && g.t > 5) { this.man.gone = true; } } }
    else if (!p.night) { g.k += (0 - g.k) * damp(0.5, dt); if (g.near && g.k < 0.02) { if (this.man) this.man.gone = true; this.man = null; this.reset(); p.shut(); } }
    else if (g.near) g.k += (0.75 - g.k) * damp(1, dt);
    else if (g.k > 0 || on) { const to = { x: PIERS.x[1] + 4, z: PIERS.to + 13 }; if (on) { if (g.k < 0.03) { p.voice.moan(1); } g.k = Math.min(0.75, g.k + dt * 0.12); if (g.k > 0.25) { const dx = to.x - g.x, dz = to.z - g.z, d = Math.hypot(dx, dz), v = Math.min(5.2, 1 + d * 0.2); g.x += (dx / Math.max(1, d)) * v * dt; g.z += (dz / Math.max(1, d)) * v * dt; if (d < 1.5) { g.near = true; this.steer = false; p.spotlight = -1; p.c.say(`The ${this.lost.ship} is alongside`, 'Somebody has thrown a rope onto the end of the middle pier.'); p.voice.bell(1, 2, 311); } } } else { g.k = Math.max(0, g.k - dt * 0.05); g.z = Math.min(226, g.z + dt * 1.5); } }
    if (p.ghost) { p.ghost.mesh.position.set(g.x, -0.9 + 0.15 * Math.sin(p.c.time * 0.6), g.z); p.ghost.update(p.c.time, g.k * p.glowDim); }
  }
  dispose() { /* Nothing of its own. */ }
}
