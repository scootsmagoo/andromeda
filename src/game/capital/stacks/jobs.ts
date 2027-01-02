import { clamp } from '../../../core/math';
import { LIFT, RISER, STAIR, TAU, TURNS, floorAt, high, outer, peakOf, spot } from '../../../universe/capital/stacks/hive';
import { V } from '../../places/open';
import type { Act } from '../../field';
import { reignOf } from '../reign';
import { Puff } from '../../../render/crashfx';
import type { Hive } from './hive';
import { EV, evidence, stacks } from './save';

type Put = (key: string, x: number, y: number, z: number, reach: number, label: string, fn: () => void, o?: { hold?: number; off?: string | null }) => Act;
type Mark = (key: string, x: number, y: number, z: number, label: string, sub?: string, job?: boolean) => void;
/** Where the lift has stuck, how far it slips, and how long the last shoe gives one. */
const STUCK = 69, SLIP = 15, GRACE = 22, /** Seconds of pressure between one stopcock and the next. */ HEAD = 110, /** What Tams takes to the top, the first time and the best. */ PACE = [150, 128, 112];
const COUNTED = ['vell', 'prane', 'cupboard'];

/** The work there is on Stack Forty: a lift, the water, a race, and a clipboard. */
export class Jobs {
  hung: boolean; private shoes = 0; private slip = 0; private grace = 0; private sway = 0; private asked = false; private drip = 0;
  private water: { n: number; left: number } | null = null; private rain = 0; private race: { t: number; wait: number; n: number; told: number } | null = null;
  /** Doors still to be counted, and what has been written against them. */ count: Record<string, 'true' | 'less'> | null = null;
  constructor(private h: Hive) { this.hung = !stacks(h.c).lift; if (this.hung) h.lift.y = h.lift.to = STUCK; }
  private get c() { return this.h.c; } private get s() { return stacks(this.h.c); } private get R() { return reignOf(this.h.c); }
  private close = () => this.c.talk.close();
  private pay(n: number) { this.c.deals.earn(n); this.c.audio.coin(); }

  tick(dt: number) {
    const { h, c } = this, me = h.near, w = c.walker;
    if (this.hung) {
      this.sway += dt; const k = this.shoes === 2 ? 2.4 : 1; h.cage.rotation.set(0.012 * k * Math.sin(this.sway * 1.3), 0, 0.02 * k * Math.sin(this.sway * 0.9)); const near = h.hear(LIFT.x, h.lift.y, 0, 50); if (near > 0.02 && (this.drip -= dt) < 0) { this.drip = 1.4 + Math.random() * 3; if (Math.random() < 0.5) c.audio.groan(near * 0.5); else for (const [i, n] of [60, 64, 67].entries()) h.band.note(n - (Math.random() < 0.3 ? 1 : 0), h.band.now + i * 0.16, 0.7, 0.08 * near, 'triangle', 2200, 0.5); }
      if (this.slip > 0) { const d = Math.min(this.slip, dt * 9); this.slip -= d; h.lift.y -= d; h.lift.to = h.lift.y; if (w && Math.hypot(me.x - LIFT.x, me.z) < 2.6 && Math.abs(me.y - h.lift.y - 2.8) < 2.5) w.pos.addScaledVector(V().copy(w.pos).normalize(), -d); c.shake(0.25); if (this.slip <= 0) { c.audio.boom(1, 0.5); c.shake(0.8); this.grace = GRACE; c.shout('Somebody in the lift', 'The piano is on my foot! It is a small piano! It is still a piano!'); } }
      else if (this.grace > 0 && (this.grace -= dt) <= 0) { this.shoes = 1; c.audio.scrape(0.8); c.say('The second shoe let go again', 'They have winched the lift back up. The last two are still to do', true); h.lift.y = h.lift.to = STUCK; }
    }
    if (this.water) { const q = this.water; q.left -= dt; if (q.left <= 0) { c.audio.scrape(0.6); q.n--; if (q.n <= 0) { this.water = null; c.say('The pressure is gone', 'Every cock has slammed shut. Begin again at floor 8', true); } else { q.left = HEAD; c.say('The last cock has slammed shut', `Open it again at floor ${floorAt(high(RISER.cocks[q.n]!))}`, true); } } }
    if (this.rain > 0) { this.rain -= dt; const P = h.air; if (P && Math.abs(me.y - high(TURNS)) < 60) for (let i = 0; i < 3; i++) { const e = Math.random() * TAU, r = 3; P.put(Puff.Dust, 5.4 + Math.cos(e) * r, high(TURNS) + 9.2, 4.6 + Math.sin(e) * r, Math.cos(e) * 3, 2 + Math.random() * 3, Math.sin(e) * 3, 0.5, 1.6); } if (Math.random() < dt * 5) c.audio.splash(0.35 * h.hear(5, high(TURNS), 5, 90)); }
    if (this.race) this.run(dt);
  }

  // ---- The lift

  bettan() {
    const at = { name: 'Bettan Ro', title: 'Keeps the lift' }, free = this.h.grip < 25;
    if (!this.hung) { this.h.speak(at, free ? 'Up, down, and nobody’s elbow in anybody. I had to learn to talk to people. I had always just been squeezed against them.' : this.h.did('lift2') ? 'She runs. I greased her and told her about you. She went up two floors without being asked.' : 'Nine out, one piano out, nobody dead and one engagement. Ride her whenever you like. The handle is inside. If it sticks, apologise to it.', []); this.h.mark('lift2'); return; }
    this.h.speak(at, 'She stuck on Thursday, at floor 23. Nine people and a piano in there, and it is the same nine people, I have counted. The three brake shoes have jumped their rail. Two are on the roof of the cage and one is on the mast side. Somebody has to stand on the lift and lever them back.', [{ label: 'How do I get on top of it?', pick: () => this.h.speak(at, 'There is a gangway at floor 25, three metres over its roof. Walk up the street to it, two and a half turns, or go up however you go up. Then step off. Do not miss. I would send a boy but he is in the lift.', [{ label: 'I will mend it', pick: () => this.takeLift() }]) }, { label: 'Why not call an engineer?', pick: () => this.h.speak(at, 'I did. The Ministry has one engineer for the Stacks and she is very good. She is in the lift.', [{ label: 'I will mend it', pick: () => this.takeLift() }]) }]);
  }
  private takeLift() { this.close(); this.asked = true; this.c.say('Mend the lift', 'Get to the gangway on floor 25, drop on to the roof of the cage, and lever back the three shoes'); }
  private shoe() {
    const { h, c } = this; this.asked = true; this.shoes++; c.audio.rap('metal', 1, 1); c.audio.crash(0.2, 0.7); if (this.shoes === 1) { c.say('One shoe is back on its rail', 'Two to go'); return; } if (this.shoes === 2) { c.say('That one was holding the weight', 'Stay on', true); this.slip = SLIP; c.audio.scrape(1); return; }
    this.hung = false; this.grace = 0; this.s.lift = true; c.keep(); this.R.do('stacks.lift'); h.lift.to = high(2.5); c.audio.machine('wake', 1, 1.5); c.announce('The lift is running', 'It goes from the pavement to half a turn below the top', 5); this.pay(220); h.band.roar(0.8); this.R.sway('stacks', -3, 'The lift works, and it was not the Ministry that mended it.'); setTimeout(() => { if (!h.c.talk.isOpen) h.c.shout('Somebody in the lift', 'We are moving! Play something! Not that!'); }, 2500);
  }

  // ---- The water

  orrick() {
    const at = { name: 'Ma Orrick', title: 'Keeps the tank on floor 80' }, n = this.R.did('stacks.water');
    const more = [{ label: 'What can you see from up here?', pick: () => this.h.speak(at, 'Everything, love. His palace, which is straight. The moons, which are not moons. And those white towers over the wall. I sit here at night with nothing to do and I look at the windows. Use the telescope. Tell me I am old.', []) }];
    if (n) { this.h.speak(at, this.h.grip < 25 ? 'Hear that? That is a tap somebody left running. I shouted at them, and then I sat down and had a little cry.' : 'It comes and it goes. They send a man to shut it, and he is very sorry, and he has a cup of tea, made with it. If it is off again the cocks are where they were.', [...(this.water ? [] : [{ label: 'I will open them again', note: 'The red stopcocks on floors 8, 38 and 68', pick: () => this.startWater() }]), ...more]); return; }
    this.h.speak(at, 'Eighty floors of pipe and not a drop past sixty-eight. I have a tank up here the size of a chapel and it has a family in it. There are three red stopcocks on the blue pipe, floors 8, 38 and 68, and all three were sealed by a gentleman with a badge. He said it was for the pressure. He was not wrong. I feel it.', [{ label: 'I will open them', note: 'From the bottom up, before the pressure drops', pick: () => this.startWater() }, { label: 'How do you manage?', pick: () => this.h.speak(at, 'We carry it. Two hundred and forty metres, in buckets, with the lid on. I have a granddaughter who is nine and has shoulders like a docker.', [{ label: 'I will open them', pick: () => this.startWater() }]) }, ...more]);
  }
  private startWater() { this.close(); this.c.say('Get water to floor 80', 'Break the seal on the red stopcock on floor 8 first, where the blue pipe crosses the street. Then hurry'); this.keen = true; } private keen = false;
  private cock(i: number) {
    const { c, h } = this; if (i === 0 || !this.water) { this.water = { n: 1, left: HEAD }; } else { this.water.n = i + 1; this.water.left = HEAD; } c.audio.hit(false); c.audio.spout(0.6, 1); const q = spot(RISER.cocks[i]!, 0.3); h.air?.put(Puff.Dust, q.x, q.y + 1.2, q.z, 0, 2, 0, 0.8, 1.4);
    if (i === 0) h.note(c, 'valve', 'A plate behind the seal', '“Flow restricted by order. Concern in this stack to be held at four out of five. Do not relieve.”'); if (i < 2) { c.say(`Floor ${floorAt(high(RISER.cocks[i]!))} is open`, `The next is on floor ${floorAt(high(RISER.cocks[i + 1]!))}, straight up. The pressure will hold for ${HEAD} seconds`); return; }
    this.water = null; this.rain = 40; const n = this.R.do('stacks.water'); this.R.sway('stacks', n === 1 ? -9 : -2, 'There is water on floor 80.'); this.pay(n === 1 ? 260 : 80); c.announce('Water on floor 80', 'It is coming over the top of the tank', 5); h.band.roar(1); c.audio.discover(); c.shout('Ma Orrick', n === 1 ? 'It is raining! It is raining up HERE! Get the baby! Get the baby’s bath!' : 'There she goes again! Everybody under it!');
  }

  // ---- The race

  tams() {
    const at = { name: 'Tams Quill', title: 'Fastest to the bell' }, n = this.h.c.bag('prime-stacks', () => this.s).race ? 1 : 0;
    if (this.race) { this.h.speak(at, 'You are running. This is you running? Go!', [{ label: 'I give up', pick: () => { this.race = null; this.close(); } }]); return; }
    this.h.speak(at, this.s.race ? `You did it in ${this.s.race.toFixed(1)} seconds. I have told people it was a tail wind. Again?` : 'Pavement to the bell, up the outside. I do it on my hands. You can do it on that thing on your back, I do not mind, it is not as if you will win. No lift. The lift is cheating.', [{ label: 'Race you', note: `${PACE[this.level]} seconds to beat. Pays ${this.pot} cr`, pick: () => { this.close(); this.race = { t: 0, wait: 3.2, n: 3, told: 0 }; this.c.say('To the bell at the top', 'Any way up but the lift. Green lanterns mark places to land on the way straight up'); } }, { label: 'What do you do when you are not climbing?', pick: () => this.h.speak(at, 'Carry letters. Forty floors, eighty floors, people like a letter. I have had one from my friend Lio since he was settled. I read it out to her gran and her gran said, “Who is that?”', []) }]); void n;
  }
  private get level() { const b = this.s.race; return !b ? 0 : b > PACE[1]! ? 1 : 2; } private get pot() { return [160, 220, 300][this.level]!; }
  /** How far up she is by now. */ private get hers() { const r = this.race; return r && r.wait <= 0 ? clamp(r.t / PACE[this.level]!, 0, 1) * high(TURNS) : 0; }
  private run(dt: number) {
    const r = this.race!, { c, h } = this, me = h.near; if (r.wait > 0) { const was = Math.ceil(r.wait); r.wait -= dt; const now = Math.ceil(Math.max(0, r.wait)); if (now !== was) { c.audio.chime(now ? 72 : 84, 0.9, 0.5); if (now) c.say(`${now}`); else c.say('Go', 'Up'); } return; }
    r.t += dt; const s = h.cast.find((p) => p.name === 'Tams Quill')!.s, y = this.hers, a = 0.27 * TAU + 0.05 * Math.sin(y * 0.1), R = outer(Math.ceil(y / 30 - a / TAU + 1e-3) < 0 ? 0 : Math.min(TURNS, Math.max(0, Math.ceil(y / 30 - a / TAU)))) + 0.5; s.goal = null; s.pos.set(Math.cos(a) * R, y, Math.sin(a) * R); s.face.set(-Math.cos(a), 0, -Math.sin(a)); s.act = (A, o, t) => { const q = t * 7; A.set([0.2, 1.5 + 0.35 * Math.sin(q), -0.4, 1, -0.2, 1.5 - 0.35 * Math.sin(q), -0.4, 1, 0.3, 0.1, 0.1 * Math.sin(q), 0], o); };
    if (h.onLift && r.told !== 9) { this.race = null; this.home(); c.audio.deny(); c.say('That was the lift', 'The lift is cheating. See Tams at the foot of the stack to go again', true); return; } const ahead = y - me.y; if (r.told === 0 && r.t > 30) { r.told = 1; c.shout('Tams Quill', ahead > 8 ? 'Nice view from up here! How is the back of me?' : 'Who taught you that? I hate that!'); }
    if (r.t > PACE[this.level]!) { this.race = null; this.home(); c.audio.chime(60, 1, 2); c.audio.chime(55, 1, 2); c.say('Tams has rung the bell', `You were ${Math.max(0, Math.round(high(TURNS) - me.y))} m short. She will race you again at the foot of the stack`, true); }
  }
  private home() { const s = this.h.cast.find((p) => p.name === 'Tams Quill')!.s; s.act = null; s.pos.set(-7, 0, STAIR.z + 6); }
  ring() {
    const { c, h } = this; for (const [i, n] of [64, 71, 76].entries()) c.audio.chime(n, 1 - i * 0.25, 4); if (!this.race || this.race.wait > 0) { c.shout('Ma Orrick', 'Dinner, fire, or showing off?'); return; }
    const t = this.race.t, pot = this.pot, best = this.s.race; this.race = null; this.home(); if (!best || t < best) this.s.race = Math.round(t * 10) / 10; c.keep(); this.pay(pot); h.band.roar(1); c.announce(`${t.toFixed(1)} seconds`, `You beat Tams to the bell. ${pot} cr`, 4.5); c.shout('Tams Quill', best ? 'Again! How! I was BORN on this wall!' : 'No. No! Nobody has done that. Nobody from the ground has done that!');
  }

  // ---- The clipboard

  pym() {
    const at = { name: 'Warden Pym', title: 'Bureau of Density' }, q = this.count, done = q ? COUNTED.filter((d) => q[d]) : [];
    if (q && done.length === 3) { const honest = done.filter((d) => q[d] === 'true'); this.h.speak(at, 'Three doors. Let me see. Three doors, three numbers, and the numbers are in the boxes. You have no idea how rare that is.', [{ label: 'Hand over the form', note: honest.length > 1 ? 'The surplus is on it, door by door' : 'According to this, hardly anybody lives here', pick: () => this.file(honest) }, { label: 'I want to change it', pick: () => { this.count = {}; this.close(); this.c.say('The form is blank again', 'Count behind the three doors: the Vells on floor 4, Mr Prane on floor 16, Jun and Mirrel on floor 72'); } }]); return; }
    this.h.speak(at, this.R.did('stacks.census') ? 'The Bureau was very pleased. You were mentioned. Not by name, but as a quantity. There are always more doors.' : 'Density is the enemy, citizen. Every room was made for four. I need an eye that is not from here: people lie to a uniform, they hide their aunts. Three doors. Count who lives there, write down who is over, and the Bureau finds them somewhere with air in it.', [q ? { label: `I have done ${done.length} of 3`, pick: this.close } : { label: 'Give me the form', note: 'Serves the Paramount. Pays 320 cr', pick: () => { this.count = {}; this.close(); this.c.say('Count the surplus', 'Ask behind three doors on the street: the Vells on floor 4, Mr Prane on floor 16, Jun and Mirrel on floor 72'); } }, { label: 'Where do the surplus go?', pick: () => this.h.speak(at, 'To be settled. There are photographs. A house, a tree, a straight path. I have looked at that photograph a great deal. It is always the same tree, which shows you how well they are looked after.', []) }, { label: 'How many live at yours?', pick: () => this.h.speak(at, 'One. I have a room with a chair in it. Officers of the Bureau are not counted, or where would it end?', []) }]);
  }
  private file(honest: string[]) {
    const { c, s } = this; this.close(); this.count = null; if (honest.length > 1) { const n = this.R.do('stacks.census'); this.R.sway('stacks', n === 1 ? 10 : 4, 'The Bureau of Density knows who is behind the doors.'); this.pay(n === 1 ? 320 : 140); for (const d of honest) if (!s.told.includes(d)) s.told.push(d); c.keep(); c.say('The form is filed', 'The Bureau will call on them'); c.shout('Warden Pym', 'They will be so much more comfortable. You will see. Well. You will not see them.'); return; }
    this.R.do('stacks.undercount'); this.R.sway('stacks', -4, 'On paper, hardly anybody lives in Stack Forty.'); this.pay(90); c.say('The form is filed', 'Nobody will call on anybody'); c.shout('Warden Pym', 'Four. Four. And two. But then there is no... The Bureau will want to know where the smell of cooking comes from.');
  }
  /** What one may say in a home when one has come with the form. */
  counting(door: string, n: number, back: (line: string) => void): { label: string; note?: string; pick(): void }[] { const q = this.count; if (!q || q[door] || !COUNTED.includes(door)) return []; const put = (k: 'true' | 'less', line: string) => () => { q[door] = k; const left = COUNTED.filter((d) => !q[d]).length; this.c.say(k === 'true' ? `Written down: ${n}` : 'Written down: four', left ? `${left === 1 ? 'One door' : `${left} doors`} to go` : 'Take the form back to Warden Pym'); back(line); }; return [{ label: `Write down that ${n} live here`, note: 'The Bureau will settle whoever is over', pick: put('true', 'You are writing. Everybody has gone very quiet, and that is not something that happens here.') }, { label: 'Write down that four live here', note: 'Nobody will come', pick: put('less', 'Four. Yes. Lovely number, four. The rest of us are visiting. We have been visiting for thirty years.') }]; }

  // ---- The others

  odalo() {
    const at = { name: 'Odalo Finch', title: 'Teaches all three shifts' }, s = this.s, n = evidence(s), told = this.h.did('told');
    if (told) { this.h.speak(at, this.h.grip < 25 ? 'One shift. Forty children, and a chair each. They keep looking at the spare wall as if it might do something.' : 'It is on the board, and now it is on every board up to floor 80. Nobody shouted. They went quiet and then they went to look at the wall for themselves. Get those gates open and you will hear this place from orbit.', []); return; }
    this.h.speak(at, 'We have no books, so we count. Yesterday’s homework was to count lit windows, over there, beyond the wall. Everybody came back with the same pattern at the same hour, and I marked them all down for copying. Then I went and looked.', [
      { label: 'What did you see?', pick: () => this.h.speak(at, 'I am a teacher. I do not tell people what they saw. There is a telescope at the top, a good one; it fell off something official. Look until you are sure, and then go and find a second thing, because one thing is an opinion.', []) },
      { label: 'I have things to put on your board', note: n >= 3 ? `You have seen ${n} things that do not add up` : `You have seen ${n === 1 ? 'one thing' : `${n} things`}. Bring three`, off: n < 3 ? 'She wants three things that you have seen yourself' : undefined, pick: () => this.tell() },
      { label: 'How many are in your class?', pick: () => this.h.speak(at, 'A hundred and twenty, in three sittings. The last sitting is at midnight. They are the keen ones. Or they have nowhere to lie down until two.', []) }]);
  }
  private tell() {
    const s = this.s, has = (b: number) => s.ev & b, L = [has(EV.lights) && 'The lamps in twelve towers go on and off together.', has(EV.letters) && 'Everybody who was settled has written the same letter.', has(EV.valve) && 'The water was turned down on purpose, and there is a number for how frightened we should be.', has(EV.flat) && 'The beds in Belvedere are made, and nobody has ever slept in them.', has(EV.wall) && 'Candle Street was bricked up from our side, and behind the bricks there is room for all of us.'].filter((q): q is string => !!q);
    this.h.speak({ name: 'Odalo Finch', title: 'Teaches all three shifts' }, `She writes it up without a word, one under another. ${L.join(' ')} Then she underlines nothing, and turns round, and says to forty children: “What do we call it when a room is full because somebody is holding the door?”`, [{ label: 'Let them work it out', pick: () => { this.close(); this.h.mark('told'); this.R.do('stacks.truth'); this.R.sway('stacks', -12, 'Stack Forty has done the sum.'); this.pay(150); this.c.announce('It is on the board', 'The whole of Stack Forty is going to the rail to look over the wall', 6); this.h.band.roar(0.7); } }]);
  }
  sool() { this.h.speak({ name: 'Granny Sool', title: 'Forty hens and a view' }, this.s.v > 3 ? 'The one that got out last week got as far as floor 51. I had a postcard.' : 'Tomatoes, beans, a marrow nobody can lift. You would not think it, four metres of somebody’s ceiling. What will you have?', [{ label: 'A tomato off the vine, 12 cr', note: 'The jetpack burns no fuel for 3 minutes', pick: () => { if (this.h.feed('glide', 12, 'Warm from the sun and nearly as light')) this.close(); } }, { label: 'Does it not get crowded for the hens?', pick: () => this.h.speak({ name: 'Granny Sool', title: 'Forty hens and a view' }, 'I read up on that. You give hens too little room on purpose and they will peck each other instead of you. I thought, well. There is a man who has kept hens.', []) }]); }
  dao() { this.h.speak({ name: 'Third Sister Dao', title: 'Ladle' }, 'Nine sisters, one stove, and the stove is in charge. Red soup makes you quick, brown soup makes you hard to knock over. The green one is for people we do not like.', [{ label: 'Red soup, 15 cr', note: 'You walk and run faster for 5 minutes', pick: () => { if (this.h.feed('brisk', 15, 'Your ears are running and so are you')) this.close(); } }, { label: 'Brown soup, 20 cr', note: 'Your shield holds 40 more for 5 minutes', pick: () => { if (this.h.feed('plated', 20, 'It is more of a wall than a soup')) this.close(); } }, { label: 'Where are the other eight?', pick: () => this.h.speak({ name: 'Third Sister Dao', title: 'Ladle' }, 'At home, up at floor 42, all in the one bed. We sleep like spoons. Knock, if you can stand the noise. Our brother was settled in spring. Eighth reads out his letter every night, and every night Second says: “He never once called it broth.”', []) }]); }
  ssal() { this.h.speak({ name: 'Referee Ssal', title: 'Floor sixty' }, 'Walk into the ball and the ball goes. Both goals are goals. The net is there because in the year of the long ball we had nine windows on floor 59 and one very surprised bath.', [{ label: 'What is the score?', pick: () => this.h.speak({ name: 'Referee Ssal', title: 'Floor sixty' }, 'This match began eleven years ago. I am told we are in the first half.', []) }]); }
  telescope() {
    const { h, c } = this, v = (line: string, more: { label: string; pick(): void }[] = []) => h.speak({ name: 'The telescope', title: 'It fell off something official' }, line, more);
    v('Brass, on a pin, and worn bright where the eye goes. Most people seem to have left it pointing the same way.', [
      { label: 'Look where it points: the white towers', pick: () => { const open = this.R.did('stacks.gates') > 0; if (open) { v('Curtains. Somebody’s washing. Two children fighting over a balcony. No two windows alike.'); return; } v('You watch for a while. On the ninth floor of the first tower the fourth window goes dark. On the ninth floor of the second tower the fourth window goes dark. In all twelve, in the same breath. Then the sixth floor, second from the left. Nobody ever crosses in front of a lamp.'); h.note(c, 'lights', 'Nobody is at home in Belvedere', 'The same windows light up in all twelve towers, at the same moment'); } },
      { label: 'Turn it on the Plumb Line', pick: () => v('The palace fills the glass, edge to edge, and does not lean. On a balcony near the top a small figure is moving a flowerpot a finger’s width to the left. He steps back to look. He moves it again.') },
      { label: 'Turn it on the moons', pick: () => v('Close to, they have rivets. One of them is turning, very slowly, the way a head does.') }, { label: 'Turn it on the street below', pick: () => v('From here they are all the same size, and none of them is standing in line.') }]);
  }

  // ---- For the place

  acts(out: Act[], put: Put) {
    const me = this.h.near, h = this.h; if (this.hung && !this.slip && Math.hypot(me.x - LIFT.x, me.z) < 4 && Math.abs(me.y - h.lift.y - 2.8) < 1.6) { const q = ([[1.2, 1.2], [-1.2, -1.2], [-1.4, 1.1]] as const)[this.shoes]!; out.push(put(`shoe${this.shoes}`, LIFT.x + q[0], h.lift.y + 2.82, q[1], 2.9, ['Lever the first shoe back', 'Lever the second shoe back', 'Lever the last shoe back'][this.shoes]!, () => this.shoe(), { hold: 2.2 })); }
    for (const [i, t] of RISER.cocks.entries()) { const p = spot(t, 0.3); if (Math.abs(me.y - p.y) > 2 || Math.hypot(me.x - p.x, me.z - p.z) > 3.4) continue; const n = this.water?.n ?? 0; if (i < n) continue; out.push(put(`cock${i}`, p.x, p.y, p.z, 2.6, 'Break the seal and open the stopcock', () => this.cock(i), { hold: 1.6, off: i > n ? `There is no water here yet. Open floor ${floorAt(high(RISER.cocks[n]!))} first` : null })); }
  }
  sights(s: Mark, near: (x: number, y: number, z: number, r: number) => boolean) {
    const h = this.h; if (this.hung && (this.asked || near(LIFT.x, h.lift.y, 0, 40))) s('cage', LIFT.x, h.lift.y + 4.4, 0, 'The stuck lift', this.grace > 0 ? `${Math.ceil(this.grace)} s before it slips` : undefined, this.asked);
    const n = this.water?.n ?? 0; if (this.water || this.keen) { const p = spot(RISER.cocks[n]!, 0.3); s('cock', p.x, p.y + 1.8, p.z, `Stopcock, floor ${floorAt(p.y)}`, undefined, true); } if (this.race) s('bell', 0, high(TURNS) + 3, -9.4, 'The bell', this.race.wait > 0 ? undefined : `${Math.max(0, Math.ceil(PACE[this.level]! - this.race.t))} s`, true); if (near(9, high(TURNS), -9, 16)) s('glass', 9, high(TURNS) + 1.9, -9, 'Telescope'); if (near(0, high(TURNS), -9.4, 16) && !this.race) s('bell', 0, high(TURNS) + 3, -9.4, 'The bell'); void peakOf;
  }
  goal(): { title: string; step: string } | null {
    if (this.race) return { title: 'Race to the bell', step: this.race.wait > 0 ? 'Get ready' : this.hers > this.h.near.y + 3 ? `Tams is ${Math.round(this.hers - this.h.near.y)} m above you` : `You are ${Math.round(this.h.near.y - this.hers)} m above Tams` };
    if (this.water) return { title: 'Water for floor 80', step: `Open the stopcock on floor ${floorAt(high(RISER.cocks[this.water.n]!))}: ${Math.ceil(this.water.left)} s of pressure left` }; if (this.keen && this.hung === this.hung && !this.R.did('stacks.water')) return { title: 'Water for floor 80', step: 'Open the stopcock on floor 8' };
    if (this.hung && this.asked) return { title: 'Mend the lift', step: this.grace > 0 ? `One shoe left: ${Math.ceil(this.grace)} s` : this.shoes ? 'Lever the second shoe back' : 'Drop on to the cage from the gangway on floor 25' }; if (this.count) { const n = COUNTED.filter((d) => !this.count![d]).length; return { title: 'Count the surplus', step: n ? `${n === 1 ? 'One door' : `${n} doors`} to go: floors 4, 16 and 72` : 'Take the form back to Warden Pym' }; } return null;
  }
  dispose() { this.race = null; this.water = null; }
}
