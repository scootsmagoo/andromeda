import * as THREE from 'three';
import { hash32 } from '../../../core/rng';
import { greatEye, type EyeSet } from '../../../render/inside-one-eye';
import { Lens } from '../../../ui/inside-lens';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { rarest } from '../../places/favours';
import { bearing, howFar } from '../../places/leads';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { SKYSLACK, bearingFor, plates } from './one-rules';
import type { InsideOf } from './index';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (p: readonly number[]) => V(p[0], p[1], p[2]);
/** What the evening is for. The first is of use to somebody on foot; the others are of use. */
const SKY = [
  { kind: 'rings', css: '#d8a860', title: 'A world with rings', line: 'Nineteen rings, and a gap where a small moon keeps the rest of them honest.' }, { kind: 'comet', css: '#9fd8ff', title: 'A comet, on its way in', line: 'It was here before the town was, and has come back to see how that went.' }, { kind: 'cluster', css: '#9fc4ff', title: 'Ten thousand stars in one place', line: 'All the same age. They have never once agreed on anything else.' },
] as const;
/** The Great Eye: a telescope anybody may point, once they have been shown the wheels, and a table where two nights are laid side by side. */
export class GreatEye extends Inside {
  private set: EyeSet; private lens = new Lens(); private keeper: Guest; private reader: Guest; private a: number; private e: number; private want: { a: number; e: number; what: 'ground' | 'sky'; n: number } | null = null; private seen = 0; private plate: number | null = null; private speed = 0;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of); const d = this.deck, S = (this.set = greatEye(d)), F = this.folk, m = S.m, R = S.R; d.seal(); const b = bearingFor(of.seed, 99); this.a = b.a; this.e = b.e; S.aim(this.a, this.e, null);
    this.keeper = F.guest(1, 'keeper', 'Keeper of the Eye', m * 1.4, 7.4, m * -0.35, () => this.ask(), { kin: 'nuumi' }); this.reader = F.guest(2, 'reader', 'Reader of plates', S.table[0] + m * 2.6, 0, -m * Math.PI / 2, () => this.read());
    F.hand(10, m * (R + 8.6), -3.6, m * Math.PI / 2, DO.sit, { sit: true, title: 'computer', line: 'I do the sums. When there was a machine for it, the machine kept asking me if it was right.' }); F.hand(11, m * (R + 8.6), 3.6, m * Math.PI / 2, DO.sit, { sit: true, title: 'computer' }); F.hand(12, S.table[0] - m * 1.2, -1.1, 0, DO.sort, { title: 'plate washer' }); F.hand(13, S.table[0] + m, -5.9, Math.PI, DO.sort, { title: 'archivist', line: 'Eleven thousand nights, in order. Please put that one back.' });
    for (let i = 0; i < 4; i++) { const g = (m > 0 ? Math.PI : 0) + [0.75, -0.75, 1.1, -1.05][i]!, q = i < 2 ? R - 6.4 : R - 1.5; F.hand(20 + i, Math.cos(g) * q, Math.sin(g) * q, i < 2 ? Math.atan2(Math.cos(g), Math.sin(g)) : Math.atan2(-Math.cos(g), -Math.sin(g)), i < 2 ? DO.point : DO.mind, { y: i < 2 ? 0 : 4.1, staff: i === 3 }); }
    F.hand(30, 2.62, R + 3, -Math.PI / 2, DO.sit, { sit: true, staff: false }); F.hand(31, -2.62, R + 2.2, Math.PI / 2, DO.sit, { sit: true, staff: false });
    F.way(-7, 6.6, 7, 6.6); F.way(-m * 4.6, -8, -m * 4.6, 5); F.way(m * 6.6, -7, m * 6.6, 6); F.way(5, -7.4, -5, -7.4); F.way(0.9, R + 5, 0.9, 6.8); F.way(m * 8, 0.8, m * (R + 1.6), 0.6); F.stroll(9);
  }
  private get near() { const W = this.want; return W ? { a: Math.abs(this.a - W.a) < SKYSLACK, e: Math.abs(this.e - W.e) < SKYSLACK } : { a: false, e: false }; }
  protected step(dt: number) {
    const c = this.c, S = this.set, me = c.feet, W = this.want; this.lens.update(dt);
    if (this.seen > 0 && ((this.seen -= dt) <= 0 || (this.seen < 6.2 && c.input.pressed('KeyE')))) { this.seen = 0; this.lens.hide(); }
    if (this.plate !== null && !c.talk.isOpen) { this.plate = null; this.lens.hide(); }
    // A wheel turns for as long as somebody leans on it, slowly at first, and goes round to the start when it comes to the end.
    const on = me && W && c.input.held('KeyE') ? (me.distanceTo(at(S.round)) < 1.5 ? 'a' : me.distanceTo(at(S.up)) < 1.5 ? 'e' : null) : null; this.speed = on ? Math.min(0.13, this.speed + dt * 0.09) : 0;
    if (on && this.turning) { const was = this.near[on]; this[on] = (this[on] + this.speed * dt) % 1; if (Math.floor(this[on] * 50) !== Math.floor((this[on] - this.speed * dt) * 50)) c.audio.click(0.3); if (!was && this.near[on]) c.audio.chime(on === 'a' ? 72 : 76, 0.6, 1); } else if (this.turning) { this.turning = false; c.audio.gear(); if (this.near.a && this.near.e) { c.audio.confirm(); c.say('The Eye is on the mark', 'Look through it.'); } }
    S.aim(this.a, this.e, W);
  }
  private turning = false;
  private ask() {
    const g = this.keeper, n = this.times('sky', 3), spot = this.spot(), did = this.has('ground');
    if (this.want) return this.talk(g, 'Both hands to the mark. The left wheel is round, the right wheel is up. She is heavy, but she is not proud.');
    this.talk(g, 'Good evening. It is always evening in here. The Eye is for anybody who will turn the wheels themselves. I will set the marks, and you bring the hands to them.', [
      { label: 'I would like to look at the country round here', note: did ? 'You have done this here' : 'Marks an unknown place on this world', off: did ? 'The horizon has been searched' : !spot ? 'There is nothing unknown within sight' : undefined, pick: () => this.start('ground', 7) },
      { label: 'I would like to look at the sky', note: n < SKY.length ? 'They pay for observations' : 'For the pleasure of it', pick: () => this.start('sky', n % SKY.length) },
      { label: 'Who built this?', pick: () => this.talk(g, 'A committee, over ninety years. Every one of them wanted to be remembered, and every one of them is: there is a list. Nobody reads it. They look up instead, which I think is what they were after.') }]);
  }
  private spot() { return rarest(this.c, 14000); }
  private start(what: 'ground' | 'sky', n: number) { this.shut(); const s = hash32(this.of.seed, n, this.times('sky', 9)), b = bearingFor(s, n), far = Math.abs(b.a - this.a) < 0.12 ? (b.a + 0.3) % 0.9 : b.a; this.want = { a: Math.max(0.05, far), e: b.e, what, n }; this.c.audio.machine('wake', 0.7); this.c.say('The marks are set', 'Turn both wheels until the hands are on them.'); }
  private peer() {
    const c = this.c, W = this.want!; this.want = null; this.seen = 7; c.audio.sonar();
    if (W.what === 'ground') {
      const s = this.spot(); if (!s) { c.say('Nothing out there', 'The keeper will set another mark.', true); this.seen = 0; return; }
      c.done(s, 'seen'); c.done(s, 'led'); this.done('ground'); const R = c.near.length(), to = s.dir.clone().multiplyScalar(R); this.lens.show({ kind: 'ground', seed: s.seed, css: '#8a6a4c' }, `${s.name}. ${howFar(to.distanceTo(c.near))}, ${bearing(c.near, to)}. It is on your map.`); c.audio.discover(); c.say(s.name, `Marked on your map. ${howFar(to.distanceTo(c.near))}, ${bearing(c.near, to)}`);
    } else {
      const K = SKY[W.n]!, first = this.times('sky', 3) <= W.n; this.lens.show({ kind: K.kind, seed: this.of.seed + W.n, css: K.css }, K.line); c.audio.discover(); if (first) { this.again('sky', 3); c.deals.earn(90 + W.n * 40); if (W.n === 2) c.pack.add('chart'); c.say(K.title, `The observatory pays ${90 + W.n * 40} credits for your notes${W.n === 2 ? ', and gives you a survey chart' : ''}`); } else c.say(K.title, 'It has been noted before. It is still there.');
    }
  }
  private read(wrong = '') {
    const g = this.reader, n = this.times('plate', 5), c = this.c;
    this.talk(g, wrong || 'Two photographs of the same sky, a week apart. The lamp shows first one, then the other. Stars stay where they are. If one of them hops, it is not a star. I have gone cross-eyed, so I would be glad of yours.', [{ label: 'Look at the plates', note: n < 5 ? `${60 + n * 20} credits for finding it` : 'For practice', pick: () => {
      const seed = hash32(this.of.seed, n, 0x91), P = plates(seed); this.plate = seed; this.lens.show({ kind: 'plates', seed }, ''); c.audio.blip();
      c.talk.open({ name: g.name, title: g.note, css: '#f2c485', line: 'Which one has moved?', options: P.marks.map((_, i) => ({ label: `Number ${i + 1}`, pick: () => { this.plate = null; this.lens.hide(); if (i !== P.moved) { c.audio.deny(); this.read('No, that one is a star. It has been a star all along. Look again, and try not to stare: it is easier out of the corner of the eye.'); return; } this.found(n); } })) });
    } }, { label: 'What happens to the ones you find?', pick: () => this.talk(g, 'They get a number. If they come back, they get a name. Most of them are rocks the size of this building, going about their business. One was a kettle. We do not discuss the kettle.') }]);
  }
  private found(n: number) { const c = this.c; c.audio.confirm(); if (n >= 5) return this.talk(this.reader, 'Yes. You are rather good at this. I have nothing left to pay you with, but I am very pleased.'); this.again('plate', 5); const pay = 60 + n * 20, name = `${this.of.town.split(' ')[0]} ${1 + (hash32(this.of.seed, n) % 899)}`; c.deals.earn(pay); c.say(`A small world, ${name}`, `Found by you. The observatory pays ${pay} credits`); this.talk(this.reader, `That is the one. A small rock, nobody has written it down before, and it is called ${name} until somebody complains. Here is what we pay for eyes.`, [n < 4 && { label: 'Another pair of plates', pick: () => this.read() }]); }
  protected offers(): Act[] {
    const S = this.set, W = this.want, out: Act[] = []; if (this.seen > 0) return [];
    if (W) { const N = this.near, turn = (k: string, p: readonly number[], label: string, ok: boolean) => out.push({ key: k, pos: at(p), reach: 1.45, label: ok ? `${label}. It is on the mark` : `Hold to ${label.toLowerCase()}`, do: () => { this.turning = true; } }); turn('round', S.round, 'Turn the Eye round', N.a); turn('up', S.up, 'Turn the Eye up', N.e); out.push({ key: 'eye', pos: at(S.eyepiece), reach: 1.6, label: 'Look through the Eye', off: N.a && N.e ? null : 'It is not on the mark yet', do: () => this.peer() }); }
    else if (this.up(this.keeper)) out.push({ key: 'eye', pos: at(S.eyepiece), reach: 1.5, label: 'Ask to use the Eye', do: () => this.ask() });
    if (this.up(this.reader)) out.push({ key: 'plates', pos: at(S.table), reach: 1.9, label: 'Look at the plates', do: () => this.read() }); return out;
  }
  override sights(): Sight[] { const W = this.want, S = this.set, N = this.near; if (!W || this.upset) return []; return [{ key: 'round', pos: at(S.round).setY(1.9), label: 'Round', sub: N.a ? 'On the mark' : 'Turn it to the red mark', job: !N.a }, { key: 'up', pos: at(S.up).setY(1.9), label: 'Up', sub: N.e ? 'On the mark' : 'Turn it to the red mark', job: !N.e }, ...(N.a && N.e ? [{ key: 'eye', pos: at(S.eyepiece).setY(2), label: 'Eyepiece', sub: 'Look through it', job: true }] : [])]; }
  protected stop() { this.want = null; this.seen = 0; this.plate = null; this.lens.hide(); }
  protected leave() { this.lens.dispose(); }
}
