import type { TalkOption } from '../../../ui/talk';
import { clamp, damp, type Rgb } from '../../../core/math';
import type { Act, Sight } from '../../field';
import type { Walker } from '../../walker';
import type { StrangeCtx } from '../kit';
import type { Worm } from './beasts';
import { DESK } from './dress';
import { SPOT, WORLD, natures, off, v, type Nature, type V3, type WorldId } from './plan';
import type { Orchard } from './realm';

/** What there is to do in the orchard, and who says so. */
export const NAMES = ['Plenty', 'Second Helping', 'Morrow', 'Murmur', 'Little Else', 'Kindling', 'Somewhere', 'Afterwards'] as const;
const MIEN: Record<Nature, { label: string; note: string; said: string }> = {
  warm: { label: 'A meadow. Somewhere to sit down', note: 'Grass, orchards, a bench', said: 'A meadow. Nobody ever asks for a meadow. They all ask for mountains, and then they come and sit in mine.' },
  sea: { label: 'A sea, with islands in it', note: 'Warm water, sand, palms', said: 'A sea. The whale will be pleased. She will take about a year to say so.' },
  wild: { label: 'Let it decide for itself', note: 'Nobody knows', said: 'Good. That is what I would have done. That is what I did, once, and it turned out to be the pond.' },
};
/** How far round the winder somebody has to run with it, radians. */
export const TURNS = 9.4;

export class Tale {
  /** Who is being talked to: 0 the gardener, 1 the man in the house, 2 the climber, 3 the mayor; and whether it is the whale. */ talking = -1; whaling = false;
  /** On the handle: how far round it has been, and where it is. */ crank: { on: boolean; at: number; done: number; tick: number } = { on: false, at: Math.atan2(SPOT.key.z, SPOT.key.x), done: 0, tick: 0 };
  private worm: Worm | null = null; private riddle = 0; private heard = 0; private said = new Set<string>(); private pip = { on: false, p: v() };
  constructor(private o: Orchard, private c: StrangeCtx) {}
  private has(w: string) { return this.c.has(w); }
  get freshName(): string { for (let i = 0; i < NAMES.length; i++) if (this.has(`name:${i}`)) return NAMES[i]!; return 'The new world'; }
  /** A spot on a world, in the orchard's axes. */
  at(id: WorldId, d: V3, lift = 0): V3 { const b = this.o.places[id].ball, u = d.clone().normalize(); return u.multiplyScalar(b.def.R + b.ground(u) + lift).add(b.c); }
  private desk() { const W = this.o.within, u = DESK.clone(); return u.multiplyScalar(W.Ri - 1).add(W.c); }

  // ---- What is next

  private get stage(): string { const h = (w: string) => this.has(w); return h('over') ? 'over' : h('born') ? 'over' : this.o.birth >= 0 ? 'birth' : !h('met') ? 'met' : !h('wound') ? 'wind' : !h('rained') ? (this.o.tether.on ? 'pour' : 'cloud') : !h('twig') && !h('graft') ? 'twig' : !h('knife') && !h('graft') ? 'knife' : !h('graft') ? 'graft' : !h('wormout') ? 'worm' : !h('pip') ? 'pip' : 'plant'; }
  private get mark(): { p: V3; label: string } | null {
    const o = this.o; switch (this.stage) {
      case 'met': case 'plant': return { p: o.who(0).addScaledVector(o.up(o.who(0), v()), 2.1), label: 'The gardener' };
      case 'wind': return { p: this.handle(1.2), label: 'Winding handle' }; case 'cloud': return { p: this.at('storm', SPOT.catcher, 1.6), label: 'Small clouds' }; case 'pour': return { p: this.at('desert', SPOT.twig, 1.4), label: 'Dry bed' }; case 'twig': return { p: this.at('desert', SPOT.twig, 2.6), label: 'Tree in flower' };
      case 'knife': return o.pull.cur === o.within ? { p: this.desk(), label: 'Grafting knife' } : { p: this.at('hollow', SPOT.hole, 19), label: 'Way in' }; case 'graft': return { p: o.joint.clone(), label: 'Broken branch' };
      case 'worm': return this.worm?.loose && o.pull.cur.def.id === 'bruise' ? { p: this.worm.tail.clone().add(o.places.bruise.ball.c), label: 'Its tail' } : { p: o.places.bruise.ball.c.clone().add(v(0, 12, 14)), label: 'The Bruise' }; case 'pip': return { p: this.pip.p.clone(), label: 'Seed' };
    } return null;
  }
  goal() {
    const t = 'The Orchard of Small Worlds', on = this.o.pull.cur.def.id, jump = 'Look at it and press Space to jump across.', there = (id: WorldId) => on === id; const G: Record<string, string> = {
      met: 'Talk to the gardener. She is by the table with the pots.', wind: this.crank.on ? 'Keep running round the world with the handle.' : there('winder') ? 'Take hold of the handle, then run right round the world with it.' : `Wind up the sun. It is done from The Winder, the small brass world. ${jump}`,
      cloud: there('storm') ? 'Catch one of the small clouds at the wooden rail.' : 'Fetch rain for The Dry Spell. Bad Temper, the stormy world, has clouds to spare.', pour: there('desert') ? 'Let the cloud go over the ring of stones.' : 'Take the cloud to The Dry Spell, the sandy world.',
      twig: 'Cut a twig from the tree that has come up on The Dry Spell.', knife: there('hollow') ? (this.o.pull.cur === this.o.within ? 'Take the grafting knife from the desk.' : 'Walk into the hole.') : 'Fetch the grafting knife from inside The Long Memory, the purple world with a hole in it.',
      graft: 'Take the twig to The Green One and graft it to the broken branch near the top.', worm: there('bruise') ? `Get the worm out. When its tail is above ground, run to it and hold E to pull. ${this.worm?.grip ?? 3} to go.` : this.o.healed < 1 ? 'Wait for the bough to swing in, then cross to The Bruise.' : 'Cross to The Bruise and get the worm out of it.', pip: 'Pick up the seed that The Bruise has left behind.', plant: 'Take the seed to the gardener on The Doorstep.', birth: 'Watch.',
      over: this.o.pull.cur.def.id === 'fresh' ? 'All done. Stay as long as you like. The gate on The Doorstep leads back to your ship.' : `All done. Visit ${this.freshName}, or go back to your ship by the gate on The Doorstep.`,
    }; return { title: t, step: G[this.stage]! };
  }
  sights(feet: V3): Sight[] {
    const out: Sight[] = [], m = this.mark, a = this.o.pull.aim, k = this.o.birth >= 0; if (k) return out; if (m && m.p.distanceTo(feet) > 2.4) out.push({ key: 'orchard/next', pos: m.p, label: m.label, job: true, edge: true });
    if (a) out.push({ key: 'orchard/aim', pos: a.c.clone(), label: this.o.nameOf(a), sub: a.def.sub, css: '#a8f08a' }); if (this.has('born') && !a && this.o.pull.cur.def.id !== 'fresh') out.push({ key: 'orchard/fresh', pos: this.o.places.fresh.ball.c.clone(), label: this.freshName, sub: 'Yours', css: '#ffd9a0' }); return out;
  }
  prompts(): [string, string][] { const o = this.o, a = o.pull.aim, p: [string, string][] = []; if (o.birth >= 0) return p; if (a) p.push(['Space', `Jump to ${o.nameOf(a)}`]); if (this.crank.on) p.push(['E', 'Let go of the handle']); return p; }

  // ---- Things to do with E

  private handle(lift = 0.4) { const y = SPOT.key.y / SPOT.key.length(), s = Math.sqrt(1 - y * y), a = this.crank.at; return v(Math.cos(a) * s, y, Math.sin(a) * s).multiplyScalar(6 + lift).add(this.o.places.winder.ball.c); }
  acts(feet: V3): Act[] {
    const { o, c } = this, L: Act[] = [], on = o.pull.cur.def.id, inIt = o.pull.cur === o.within, A = (key: string, pos: V3, reach: number, label: string, fn: () => void, x: { hold?: number; off?: string | null } = {}) => { if (pos.distanceTo(feet) < reach + 1) L.push({ key: `orchard/${key}`, pos, reach, label, do: fn, ...x }); }, h = (w: string) => this.has(w);
    if (o.birth >= 0 || o.pull.flying) return L; if (this.crank.on) { L.push({ key: 'orchard/let', pos: feet.clone(), reach: 9, label: 'Let go of the handle', do: () => { this.crank.on = false; } }); return L; }
    if (on === (o.who(0).distanceTo(o.places.step.ball.c) < 20 ? 'step' : 'fresh')) A('gardener', o.who(0), 2.7, 'Talk to the gardener', () => this.gardener());
    if (on === 'step') { A('goat', o.goat.at.clone().add(o.places.step.ball.c), 1.7, 'Pat the goat', () => { c.audio.steed('happy', 0.9, 0.4, 3); this.once('goat', 'The goat', 'She has walked round this world about nine thousand times. She thinks it is a very long road.'); }); A('pots', this.at('step', SPOT.table), 1.8, 'Look at the pots', () => c.read('Pots, left to right', POTS)); }
    if (on === 'winder' && !h('wound')) A('crank', this.handle(0), 2.4, 'Take hold of the handle', () => { this.crank.on = true; c.audio.close(0.4); c.say('You have the handle', 'Run round the world with it. Either way will do.'); }, { off: h('met') ? null : 'Ask the gardener first' });
    if (on === 'winder' && h('wound')) A('crank2', this.handle(0), 2, 'Try the handle', () => { c.audio.click(1, true); c.say('It will not turn', 'The sun is fully wound. It is good for ten thousand years.'); });
    if (on === 'storm' && !o.tether.on && !h('rained')) A('cloud', this.at('storm', SPOT.catcher), 2.4, 'Catch a small cloud', () => this.catch(), { hold: 0.9, off: h('met') ? null : 'Ask the gardener first' }); if (on === 'storm' && h('rained') && !o.tether.on) A('cloud', this.at('storm', SPOT.catcher), 2.4, 'Catch a small cloud, for company', () => this.catch(), { hold: 0.9 });
    if (o.tether.on && h('rained')) { if (on !== 'storm') L.push({ key: 'orchard/off', pos: feet.clone(), reach: 0.4, label: 'Let the cloud go', do: () => this.pour(false) }); }
    if (on === 'desert') {
      if (o.tether.on && !h('rained')) A('pour', this.at('desert', SPOT.twig), 3, 'Let the rain go', () => this.pour(true), { hold: 0.9 });
      if (h('rained') && o.bloom > 0.85 && !h('twig') && !h('graft')) A('twig', this.at('desert', SPOT.twig), 2.6, 'Cut a twig', () => { c.done('twig'); c.audio.snap(1, 0.6); c.audio.pick(2); c.say('Twig cut', h('knife') ? 'Graft it to the broken branch on The Green One.' : 'You need the grafting knife from The Long Memory as well.'); }, { hold: 0.7 });
      A('sphinx', this.at('desert', SPOT.sphinx), 2.2, 'Talk to the sphinx', () => this.sphinx());
    }
    if (inIt) { const d = this.desk(); if (!h('knife') && !h('graft')) A('knife', d, 3.2, 'Take the grafting knife', () => { c.done('knife'); c.audio.pick(1); c.say('Grafting knife taken', h('twig') ? 'Graft the twig to the broken branch on The Green One.' : 'You need a living twig to go with it.'); }, { off: h('met') ? null : 'Ask the gardener first' }); else A('book', d, 3.2, 'Read the gardener’s book', () => c.read('The gardener’s book', BOOK)); for (const [i, s] of o.within.solids.entries()) if (i && s.eye) A(`jar${i}`, s.a.clone().add(o.within.c), 1.9, 'Read the labels on the jars', () => c.read('Labels', JARS[(i - 1) % JARS.length]!)); }
    if (on === 'unripe' && !h('graft')) A('graft', this.at('unripe', SPOT.stump), 2.8, 'Graft the twig to the branch', () => { c.done('graft'); c.undo('twig'); c.audio.groan(1); c.audio.snap(1, 0.8); c.shake(0.35); c.announce('The graft has taken', 'The torn bough is swinging in', 4); }, { hold: 1.6, off: h('twig') && h('knife') ? null : !h('twig') && !h('knife') ? 'You need a twig and the grafting knife' : h('twig') ? 'You need the grafting knife' : 'You need a living twig' });
    if (on === 'bruise') { const w = this.worm; if (w?.loose) A('pull', w.tail.clone().add(o.places.bruise.ball.c), 3, 'Pull its tail', () => this.tug(), { hold: w.stunned ? 0.3 : 0.55 }); if (this.pip.on) A('pip', this.pip.p, 2.8, 'Pick up the seed', () => { c.done('pip'); this.pip.on = false; o.glows.set(o.pipI, this.pip.p, 0, [1, 1, 1], 0); c.audio.discover(); c.say('The last seed', 'It is warm. Take it to the gardener on The Doorstep.'); }); }
    if (on === 'snow') { const f = this.at('snow', off(SPOT.house.clone().normalize(), 0.27, Math.PI / 2)), dr = o.who(1); if (o.wound < 0.6) A('knock', this.doorAt(), 2, 'Knock', () => this.knock()); else A('fenn', dr, 2.5, 'Talk to Mr Fenn', () => this.fenn()); void f; }
    if (on === 'mountain') A('climb', o.who(2), 2.5, 'Talk to the climber', () => this.climber()); if (on === 'city') A('mayor', o.who(3), 2.6, 'Talk to the mayor', () => this.mayor());
    if (on === 'pond') { const w = o.whale.at.clone().add(o.places.pond.ball.c); A('whale', w, 5, 'Talk to the whale', () => this.whale()); }
    if (on === 'fresh') A('bench', this.at('fresh', SPOT.seedbed), 1.9, 'Sit down for a minute', () => { c.dark(); c.audio.chime(67, 1, 2.4); c.audio.chime(72, 0.7, 2.4); c.say(this.freshName, SIT[this.heard++ % SIT.length]!); });
    return L;
  }
  private doorAt() { return this.o.fennP(); }
  private once(k: string, t: string, s: string) { if (this.said.has(k)) return; this.said.add(k); this.c.say(t, s); }

  private catch() { const { o, c } = this, T = o.tether, p = this.at('storm', SPOT.catcher, 3.4); if (!T.ids.length) for (let i = 0; i < 6; i++) T.ids.push(o.puffs.add(o.places.storm.ball.c, 13, v(0, 3, 0), 0.6, v(0, 1, 0), 0, [0.62, 0.66, 0.76], 0.9)); T.ids.forEach((i) => o.puffs.solid(i, 0.9)); T.on = true; T.p.copy(p); T.vel.set(0, 0, 0); c.audio.splash(0.4); c.audio.chime(64, 0.8); c.say('You have a cloud on a string', this.has('rained') ? 'It will follow you about.' : 'Take it to The Dry Spell. It will not run out.'); }
  private pour(want: boolean) { const { o, c } = this, T = o.tether; T.on = false; o.pouring = 6; T.p.copy(o.pull.up).multiplyScalar(4.5).add(want ? this.at('desert', SPOT.twig) : c.feet ?? T.p); this.fade = 6; if (!want) return; c.done('rained'); c.audio.splash(0.9); c.audio.rumble(0.4, 0.5, 'roar'); c.announce('Rain on The Dry Spell', '', 4); }
  private fade = 0;
  private tug() { const { o, c } = this, w = this.worm; if (!w) return; const last = w.pull(); c.audio.beast('shriek', 0.9, 1.6); c.shake(0.4); if (!last) { c.say('It is coming loose', `${w.grip} more ${w.grip > 1 ? 'pulls' : 'pull'} like that`); c.shove(o.pull.up.clone().multiplyScalar(3), 0.15); } }

  // ---- The worm

  wormed(w: Worm) { const { c, o } = this; this.worm = w; w.on = (what, at) => { const f = c.feet, d = f ? at.clone().add(o.places.bruise.ball.c).distanceTo(f) : 99, near = clamp(1.2 - d / 28, 0, 1), here = o.pull.cur.def.id === 'bruise'; if (what === 'rumble') { c.audio.rumble(0.6, near * 0.8, 'thud'); if (here && d < 14) c.shake(0.12); } else if (what === 'bite' && here && f) { const u = o.pull.up.clone(), a = f.clone().sub(at).sub(o.places.bruise.ball.c); a.addScaledVector(u, -a.dot(u)); if (a.lengthSq() < 0.01) a.copy(c.look).negate(); c.shove(a.normalize().multiplyScalar(5.5).addScaledVector(u, 4), 0.3); c.hurt(7); c.audio.beast('hiss', 1, 2); c.audio.thump(1, 5); } else if (what === 'limp') { c.audio.beast('roar', near, 1.6); c.say('The worm has stopped moving', 'Get to its tail and pull.'); } else if (what === 'out') { c.done('wormout'); c.audio.beast('roar', 1, 2.2); c.audio.rumble(1, 0.8, 'crack'); c.shake(0.6); c.announce('It has let go', '', 3); } }; }
  /** It has gone up, and come out of itself. */
  mothed() { this.worm = null; this.c.audio.discover(); this.c.shout('Tamsin Oke', 'Well, look at that. It was only ever hungry. They go to the lamps, you know. They mean well after that.'); }
  arrivedBough() { this.c.say('The bough is in place', 'The Bruise is near enough to jump to from The Green One.'); }
  arrived(id: WorldId) { const c = this.c, one = (k: string, l: string) => { if (this.has(k)) return; c.done(k); c.shout('Tamsin Oke', l); }; if (id === 'bruise' && !this.has('wormout')) one('heard-b', 'I can see you from my ladder. That one was the first I ever grew. Mind the holes. It bites, but it does not mean it personally.'); else if (id === 'winder' && !this.has('wound') && this.has('met')) one('heard-w', 'You will feel silly running round it. Everybody does. It is the only way that works.'); }

  private quiet = 0; private bangs = 0;
  /** Somebody has let a gun off. */
  bang() {
    const { o, c } = this, B = BANGS[o.pull.cur.def.id]; o.goat.fright(); if (!B || c.time < this.quiet || (o.pull.cur.def.id === 'snow' && o.wound < 0.6)) return;
    this.quiet = c.time + 14; c.shout(B[0], B[1][this.bangs++ % B[1].length]!);
  }

  // ---- Every frame

  update(dt: number, w: Walker | null) {
    const { o, c } = this; if (!c.talk.isOpen) { this.talking = -1; this.whaling = false; } if (this.fade > 0) { this.fade -= dt; const k = clamp(this.fade / 5, 0, 1); for (const i of o.tether.ids) o.puffs.solid(i, 0.9 * k); }
    if (this.has('wormout') && !this.has('pip') && !this.has('over')) { this.pip.p.copy(this.at('bruise', SPOT.pip, 0.75 + 0.12 * Math.sin(c.time * 1.7))); this.pip.on = !this.worm || this.worm.gone > 2.5; if (this.pip.on) o.glows.set(o.pipI, this.pip.p, 1.5, [1, 0.74, 0.36], 2.4, 1); }
    // Saved with the seed told what to be and nobody there to see it: it has happened.
    const K = this.crank; if (K.on && w) {
      const W = o.places.winder.ball, p = w.pos.clone().sub(W.c); if (o.pull.cur !== W || p.length() > 9.5) { K.on = false; c.say('You let go of the handle', 'Take hold of it again to carry on.'); } else { const y = SPOT.key.y / SPOT.key.length(), s = Math.sqrt(1 - y * y), a = Math.atan2(p.z, p.x), d = Math.atan2(Math.sin(a - K.at), Math.cos(a - K.at)), dir = Math.sign(d) || 1, step = clamp(d - dir * 0.12, -dt * 2.6, dt * 2.6) * (Math.abs(d) > 0.12 ? 1 : 0); K.at += step; K.done += Math.abs(step); K.tick += Math.abs(step); if (K.tick > 0.24) { K.tick = 0; c.audio.click(0.5 + 0.5 * Math.min(1, K.done / TURNS)); c.audio.whirr(0.2, 0, 0); }
        // The rail keeps them to the track, gently.
        const u = p.clone().normalize(), want = v(Math.cos(a) * s, y, Math.sin(a) * s); w.pos.addScaledVector(want.sub(u), damp(3.2, dt) * 6); if (K.done >= TURNS) { K.on = false; c.done('wound'); c.audio.machine('wake', 1); c.audio.discover(); c.shake(0.3); c.announce('The sun is wound', 'Day and night will come round again', 5); } }
    }
    if (o.arm) o.arm.rotation.y = -K.at;
  }

  // ---- Talk

  private open(i: number, name: string, title: string, css: string, line: string, opts: TalkOption[], bye = 'I had better get on') { this.talking = i; this.c.talk.open({ name, title, css, line, options: [...opts, { label: bye, pick: () => this.c.talk.close() }] }); }
  gardener(line?: string) {
    const { c, o } = this, h = (w: string) => this.has(w), say = (l: string) => () => this.gardener(l), O: TalkOption[] = [], st = this.stage;
    if (!h('met')) { this.open(0, 'Tamsin Oke', 'gardener', '#a8f08a', line ?? 'Shut the gate behind you, or the goat will. You are the first since the comet, and the comet did not stay for tea.', [
      { label: 'What is this place?', pick: say('A tree. It grows worlds. Most of them you never hear about, because they go off and do well. This branch is the ones that stayed small.') }, { label: 'And you look after it?', pick: say('Somebody has to hold the ladder. I have been here since that one there was a pip. I remember all of them. It is not a gift, it is just that nobody has ever given me anything else to remember.') },
      { label: 'Is something wrong?', pick: () => { c.done('met'); this.gardener('The sun has run down, so it is always teatime. The desert has not had a drop since. And a bough has torn, with my oldest on the end of it, and there is something in there eating. I have one pair of hands and they are both on this ladder. Start with the sun. It winds up from the little brass one, over there.'); } }]); return; }
    const T: Record<string, string> = { wind: 'The sun first. You wind it from the brass one. Look straight at it and jump. It will catch you. They all will. They are only small, but they are friendly.', cloud: 'Now that is better. I had forgotten what colour the goat was. Next is the desert. Bad Temper has more clouds than it needs. Take a little one, on a string. It likes an outing.', pour: 'You have it on a string. Good. It will drip on you. That is how you know it is happy.', twig: 'I can smell it from here. Something will have come up in that bed. Cut me a twig off it. Not a big one.', knife: 'You will need my knife. It is on my desk, inside The Long Memory. Go in at the hole. Down is up in there. You will manage.', graft: 'Twig, knife, broken branch. It is on the green one. Bind it tight and tell it that it is all one tree. That part is optional.', worm: 'It has a hold of my oldest from the inside. You will not talk it out. Wait until the tail shows and pull. Three good ones. I did it once, with a carrot, but it was smaller then and so was I.', pip: 'It has gone. I saw it go. There will be a seed. There always is, in the ones that go bad. It is the last one this tree has.' };
    if (st === 'plant' || st === 'over' && !h('over')) { this.seed(line); return; }
    if (h('over')) { this.open(0, 'Tamsin Oke', 'gardener', '#a8f08a', line ?? `${this.freshName}. It suits it. I went over with the ladder and there was nothing to do. I sat down. I have not sat down since that mountain was a hill.`, [
      { label: 'What happens to the old one now?', pick: say('Compost. Do not look like that. Everything good in this orchard used to be somebody’s favourite. It goes round.') }, { label: 'Will there be any more?', pick: say('Seeds? No. But you put that one in properly, and it has buds of its own coming. So yes. That is the trick of it. There is always only one left.') }, { label: 'And the moth?', pick: say('Goes round and round the lamps. It has polished two of my stars. I am thinking of paying it.') }, ...this.about(say)], 'I will come back'); return; }
    this.open(0, 'Tamsin Oke', 'gardener', '#a8f08a', line ?? T[st] ?? 'Go on. It will not fall on you. It only ever falls towards itself.', [{ label: 'What should I do next?', pick: say(T[st] ?? T.wind!) }, ...this.about(say)]); O.length = 0; void o;
  }
  private about(say: (l: string) => () => void): TalkOption[] { return [{ label: 'How do I get about?', pick: say('Look at the one you want, and jump. That is all. If you miss, a leaf will fetch you. I have a word with the leaves every morning.') }, { label: 'Why is there a tree in space?', pick: say('Where would you put it? Things only get this big if nobody is standing underneath saying be careful. It was somewhere else once. Then one day it was here, and so was I. Somebody will have a ticket for it.') }, { label: 'Do you remember all of them?', pick: say('Every one. There was one with a brass band and nobody to play in it. There was one that was all corners. I had a blue one once that got people on it. They worked out how to look up. I was so proud I dropped the shears.') }]; }
  private seed(line?: string) {
    const { c } = this, said = natures.find((n) => this.has(`seed:${n}`)); if (!said) { this.open(0, 'Tamsin Oke', 'gardener', '#a8f08a', line ?? 'That is it. The last one. Hold it up. You can hear it thinking. Now, a seed will be whatever it is told, but only once, and I have told all the others. You tell this one.', natures.map((n) => ({ label: MIEN[n].label, note: MIEN[n].note, pick: () => { c.done(`seed:${n}`); this.seed(MIEN[n].said); } })), 'Let me think about it'); return; }
    this.open(0, 'Tamsin Oke', 'gardener', '#a8f08a', line ?? 'It wants a name before it goes in. They come up crooked without one.', [...NAMES.slice(0, 7).map((n, i) => ({ label: n, pick: () => { NAMES.forEach((_, j) => c.undo(`name:${j}`)); c.done(`name:${i}`); c.audio.chime(72, 1); this.open(0, 'Tamsin Oke', 'gardener', '#a8f08a', `${n}. Good. It heard you. Up the ladder, then, and into the bud with it. Stand well back. Look up. You do not get many of these.`, [{ label: 'Plant it', pick: () => { c.talk.close(); this.o.begin(); } }], 'Not yet'); } }))], 'Let me think about it');
  }
  born() { const c = this.c; c.done('born'); c.undo('pip'); this.o.atBud(); c.finish(); c.say(this.freshName, 'It is close enough to jump to.'); }

  private sphinx(line?: string) {
    const c = this.c, name = 'The sphinx', say = (l: string) => () => this.sphinx(l), R = RIDDLES[this.riddle % RIDDLES.length]!; if (!this.has('rained')) { this.open(-1, name, 'very small', '#ffcf8a', line ?? 'HALT. None shall pass. You may go round. It is about eleven paces.', [{ label: 'What are you guarding?', pick: say('That ring of stones. There is something in it. It said it would only be a minute. That was before the sand.') }, { label: 'Are you all right out here?', pick: say('I am terrible and ancient. I am also quite thirsty. Do not write that down.') }, { label: 'Ask me a riddle', pick: say('I do not feel up to it. My throat. Bring rain and I will ask you something that has ruined kings.') }], 'I will go round'); return; }
    this.open(-1, name, 'very small', '#ffcf8a', line ?? `It has flowers. I am a monster of the waste, and it has flowers. I shall have to have cards printed again. Very well. ${R.q}`, line && !line.endsWith('?') ? [{ label: 'Another one', pick: () => { this.riddle++; this.sphinx(RIDDLES[this.riddle % RIDDLES.length]!.q); } }] : R.a.map(([label, answer], i) => ({ label, pick: () => { if (!i) c.audio.confirm(); if (i === 0 && !this.has('riddle')) { c.done('riddle'); c.deals.earn(250); c.audio.coin(); c.say('The sphinx paid you', '250 credits'); } this.sphinx(answer); } })), 'I will leave you to it');
  }
  private whale(line?: string) { this.whaling = true; const say = (l: string) => () => this.whale(l); this.c.audio.song(0.9, 1, 5); this.open(-1, 'The whale', 'the only one', '#8fd8ff', line ?? 'Oh. Hello. I have just been all the way round. I do it every day. It takes four minutes.', [{ label: 'Is it not a bit small for you?', pick: say('I was told the sea was endless. And it is. I have never once come to the end of it.') }, { label: 'Are you lonely?', pick: say('I sing, and a little later somebody sings back from behind me. She has a lovely voice. We have never met. I think she is shy.') }, { label: 'Do you need anything?', pick: say('Tell the gardener the moon was nice. There was a moon, in the spring. It turned out to be the goat.') }, ...(this.has('seed:sea') && this.has('born') ? [{ label: 'There is a new sea up there', pick: say('I saw. It is warm, and it has corners. I am going to swim towards it. I do not mind if I do not get there. I have never got anywhere, and I have enjoyed all of it.') }] : [])], 'Mind how you go'); this.talking = -1; }
  private knock() { const c = this.c; c.audio.rap('wood', 1, 0.6); this.open(-1, 'A voice', 'behind the door', '#ffe0a8', this.has('knocked') ? 'Still dark, is it? Then I am still in bed. That was the arrangement.' : 'Not today, thank you. I said I would get up when it was light. That was some time ago. I am not a man to go back on a thing.', [], 'Sorry to bother you'); if (!this.has('knocked')) c.done('knocked'); }
  private fenn(line?: string) { const say = (l: string) => () => this.fenn(l); this.open(1, 'Ilya Fenn', 'householder', '#ffe0a8', line ?? 'It is light! I got up. I had to look for my boots, they had gone on without me. Did you do that? The sun?', [{ label: 'I only ran round with a handle', pick: say('That is all anybody does. Most of them do not get a sunrise out of it.') }, { label: 'Do you live here alone?', pick: say('There is a man lives at the back. I see his footprints. He keeps the same hours as me and he takes the same size. I leave him a lamp on.') }, { label: 'It is a fine house', pick: say('It is the only one in the world. That keeps the price up. And it keeps the neighbours down.') }], 'Good morning, Mr Fenn'); }
  private climber(line?: string) { const say = (l: string) => () => this.climber(l); this.open(2, 'Ansa Roth', 'mountaineer', '#ffb27a', line ?? 'Do not talk me out of it. Tomorrow, at first light, the summit. I have said so every night for eleven years, but there had not been a first light.', [{ label: 'It is about thirty steps', pick: say('It is thirty steps up. It is also thirty steps down, and nobody ever puts that in the book.') }, { label: 'I could just jump to the top', pick: say('I know. I have seen people do it. I look the other way. It is a kindness to all of us.') }, { label: 'What is up there?', pick: say('A stalk, by all accounts. The whole mountain hangs from the top of itself. Think about that for a while. I have, and it is why I am still at base camp.') }], 'Good luck with the summit'); }
  private mayor(line?: string) { const say = (l: string) => () => this.mayor(l); this.open(3, 'The Mayor', 'of Greater Little Pell', '#ffb8c8', line ?? 'WELCOME, LARGE PERSON. Kindly keep to the wide street. Which is this one. We have passed a law about it, and then passed it round so that everybody could see how big your feet are.', [{ label: 'How many people live here?', pick: say('Nineteen thousand, and a man called Dennis who will not fill in the form.') }, { label: 'Have I trodden on anything?', pick: say('A bench. It is all right. It was dedicated to somebody we had gone off.') }, { label: 'Do you need anything?', pick: say('There is a motion before the council to ask you to breathe out less. It is not unfriendly. It takes the washing.') }, ...(this.has('wound') ? [{ label: 'You have mornings again', pick: say('We noticed. Everybody was late for work. It has been the best day in living memory. It was the only day in living memory.') }] : [])], 'I will watch my feet'); }
}
const BANGS: Partial<Record<WorldId, [string, string[]]>> = {
  step: ['Tamsin Oke', ['Not near the fruit, please. It bruises.', 'I have been shot at by weather. You will have to do better than that.', 'Now look. The goat has gone round to the other side, and she will only come back the long way.']],
  desert: ['The sphinx', ['MIND THE NOSE. We do not get them back.', 'I have been here four thousand years and nobody has ever once brought a cushion instead.']],
  city: ['The Mayor', ['That broke every window in the lower town. They were very small windows, but we were fond of them.', 'WE SURRENDER. No, wait. We have taken a vote. We do not.']],
  mountain: ['Ansa Roth', ['Quietly! There is snow up there and I have only just finished the tent.']],
  snow: ['Ilya Fenn', ['Is that the post?']], pond: ['The whale', ['Was that a big fish? I have always hoped there was a big fish.']], fresh: ['Tamsin Oke', ['It has only been a world since this morning. Give it a chance.']],
};
const RIDDLES: { q: string; a: [string, string][] }[] = [
  { q: 'What goes round the whole world and never leaves the garden?', a: [['The goat', 'Correct. It is the goat. The kings all said the moon. I have a good many crowns.'], ['The moon', 'Everybody says the moon. It was the goat. Tell your people that you put up a fight.'], ['Time', 'Very deep. No. It was the goat.']] },
  { q: 'What is bigger on the inside, and dark, and full of things that are over?', a: [['The Long Memory', 'Correct. She keeps them in jars. I asked to be put near the window.'], ['A cupboard', 'Close enough. But I am a sphinx, and I have standards. No.'], ['The past', 'Yes. No. Yes. I shall have to look it up.']] },
  { q: 'What must you break before a thing can begin?', a: [['A seed', 'Correct. You have a good face for this work. It gives nothing away and it is not sorry.'], ['An egg', 'You have been thinking about breakfast. So have I. It is still wrong.'], ['The silence', 'I like that better than the real answer. I am not allowed to say so.']] },
];
const SIT = ['You can see the whole orchard from here. Something small is already growing between the slats.', 'A cloud comes up over the edge, sees that the seat is taken, and goes round.', 'It is very new. You can hear it settling.'];
const POTS = 'One. Blue. Has weather already. Keeps it to itself.\n\nTwo. Sandy. Sulks if moved.\n\nThree. Ice. Do not breathe on it.\n\nFour. Green, and pleased about it.\n\nFive. Something with rings. Has had to have a bigger pot.\n\nSix. I do not remember planting six.';
const BOOK = 'A world wants four things. Something to hang from, something to go round, a drop of rain, and to be left alone.\n\nMost of the ones I have lost, I lost by not doing the last.\n\nOn grafting: cut on the slant, bind it tight, do not keep looking at it.\n\nOn worms: nothing eats a thing that is not good. Try to take it as a compliment. Then take hold of the tail.\n\nOn the first one: it was not big, or pretty. It had a bench. When it began to go I did not write it down, because then it would have been written down.';
const JARS = ['BRASS. Played itself. Very moving, for the first year.\n\nCORNERS. All corners. Nobody could settle.\n\nTHURSDAY. Only ever had the one day. A good one.', 'BLUE. Not empty: out on loan. Has people on it. Do not dust.\n\nTHE FLAT ONE. An experiment. They were so sure about it that I did not like to say.\n\nHUSH. Took a vow. Still here, I think.', 'GLASS. Lovely until the goat.\n\nTWINS. Would not be parted. I put them in the one jar.\n\nMAUD. I do not name them as a rule.', 'THE LOUD ONE. Lid stays on.\n\nALL STAIRS. Somebody came for that one. They had a ticket.\n\nFIRST SNOW. Smaller than I remember it.'];
export { WORLD };
export type { Rgb };
