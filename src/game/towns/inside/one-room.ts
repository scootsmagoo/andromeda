import * as THREE from 'three';
import { Hall } from '../../../render/inside-one-hall';
import type { TalkOption } from '../../../ui/talk';
import type { Site } from '../../../universe/sites';
import type { Act, Ctx, Room, Sight } from '../../field';
import type { Footing } from '../../footing';
import type { Guest } from '../../people';
import { Folks } from './one-folk';
import type { InsideOf } from './index';

type V3 = THREE.Vector3;
const LOOK = new THREE.Vector3(), BACK = new THREE.Quaternion();
/**
 * A public building from the inside: its `Hall`, the people in it, and what there is to do. Those who are shot at in here are the
 * same sort of people as in the street: they are hit, fall and are reported as anybody is.
 */
export abstract class Inside implements Room {
  readonly deck: Hall; readonly folk: Folks;
  /** For `c.has` and `c.done`: the building, whoever asks and whenever. */ readonly site: Site;
  /** Somebody has been hurt in here, and nobody is in a mood for trade. */ upset = false;
  protected t = 0; private look = 0; private gone = false;
  constructor(protected c: Ctx, readonly of: InsideOf, radius?: number) {
    this.deck = new Hall(c.world, c.city!, of, radius); this.folk = new Folks(of, this.deck.look.cloth, this.deck.look.cloth2);
    this.site = { id: `inside${of.scheme.key}${of.what}`, seed: of.seed, tier: of.what === 'great' ? 2 : 1 } as Site;
  }
  has(word: string) { return this.c.has(this.site, word); }
  done(word: string) { this.c.done(this.site, word); }
  /** How many times something has been done here that is only worth doing so often: words `x1`, `x2` and so on. */
  times(word: string, max = 9) { let n = 0; while (n < max && this.has(`${word}${n + 1}`)) n++; return n; }
  again(word: string, max = 9) { const n = this.times(word, max); if (n < max) this.done(`${word}${n + 1}`); return n + 1; }
  /** Whether somebody is still on their feet to be spoken to. */
  up(g: Guest) { return !this.folk.people?.felt(g.id); }
  say(who: Guest | string, line: string) { this.c.shout(typeof who === 'string' ? who : who.name, line); }
  /** A page of talk with somebody, in the house's colours. Without options there is only goodbye. */
  talk(g: { name: string; note: string }, line: string, options: (TalkOption | null | false | undefined)[] = [], bye = 'Goodbye') {
    if (this.upset) { options = []; line = 'Please. Not now. Somebody has been hurt, and I would like very much to be behind something.'; }
    this.c.talk.open({ name: g.name, title: g.note, css: '#f2c485', line, options: [...options.filter((o): o is TalkOption => !!o), { label: bye, pick: () => this.c.talk.close() }] });
  }
  shut() { this.c.talk.close(); }
  /** Where something held out in front of the player is, in the room's axes; and which way they face. */
  protected before(far: number, up: number): [number, number, number] { const f = this.c.feet!, l = this.way; return [f.x + l.x * far, f.y + up, f.z + l.z * far]; }
  protected get way() { return LOOK.copy(this.c.look).applyQuaternion(BACK.copy(this.deck.quat).invert()).setY(0).normalize(); }

  update(dt: number, c: Ctx) {
    this.t += dt; this.deck.update(dt, c.time, c.cam);
    if ((this.look -= dt) < 0) { this.look = 0.5; if (!this.upset && this.folk.people?.folk.some((f) => (f.hit?.harm ?? 0) > 1 || f.hit?.dead)) { this.upset = true; this.stop(); } }
    if (!this.gone) this.step(dt);
  }
  /** Once a frame. */ protected step(_dt: number): void {}
  /** Whatever is going on is off. */ protected stop(): void {}
  /** Things E does. While people are hiding there is nothing to be had. */ protected abstract offers(feet: V3): Act[];
  acts(feet: V3): Act[] { return this.upset ? this.offers(feet).map((a) => ({ ...a, off: 'Everybody has taken cover' })) : this.offers(feet); }
  sights(_feet: V3): Sight[] { return []; }

  /** Without a fight of its own, a room with people in it is shot in as a street is: see `Bystanders`. */
  throng(on: Footing) { return this.folk.open(this.c.world, on); }
  dispose() { this.gone = true; if (this.c.talk.isOpen) this.c.talk.close(); this.leave(); this.deck.dispose(); }
  /** Puts down what is in hand. */ protected leave(): void {}
}
