import * as THREE from 'three';
import { Hall } from '../../../render/inside-one-hall';
import type { TalkOption } from '../../../ui/talk';
import type { Site } from '../../../universe/sites';
import type { Act, Ctx, Room, Sight } from '../../field';
import { GroundArena } from '../../firefight';
import type { Footing } from '../../footing';
import type { Quarry } from '../../munitions';
import type { Guest } from '../../people';
import { Folks } from './one-folk';
import type { InsideOf } from './index';

type V3 = THREE.Vector3;
const LOOK = new THREE.Vector3(), BACK = new THREE.Quaternion();
/**
 * A public building from the inside: its `Hall`, the people in it, and what there is to do. Those who are shot at in here are the
 * same sort of people as in the street, so weapons go through `Bystanders`, falls through the deck's own, and the law hears of it.
 */
export abstract class Inside implements Room {
  readonly deck: Hall; readonly folk: Folks;
  /** For `c.has` and `c.done`: the building, whoever asks and whenever. */ readonly site: Site;
  /** Somebody has been hurt in here, and nobody is in a mood for trade. */ upset = false;
  protected t = 0; private arena: GroundArena | null = null; private busy = false; private look = 0; private gone = false;
  constructor(protected c: Ctx, readonly of: InsideOf, radius?: number) {
    this.deck = new Hall(c.world, c.city!, of, radius); this.folk = new Folks(of, this.deck.look.cloth, this.deck.look.cloth2);
    this.site = { id: `inside${of.scheme.key}${of.what}`, seed: of.seed, tier: of.what === 'great' ? 2 : 1 } as Site;
    (this.deck as { folk?: (on: Footing) => unknown }).folk = (on) => { this.arena = new GroundArena(on, on.pos.clone()); return this.folk.open(c.world, on); };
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

  /** Weapons ask the room, the room asks the crowd, and the crowd asks the room what else there is: once round is enough. */
  readonly quarry: Quarry = {
    line: (from, dir, max) => this.through((o) => o.line(from, dir, max)) ?? null,
    near: (at, r, out) => { this.through((o) => o.near(at, r, out)); },
    noise: (at, loud) => { this.through((o) => o.noise(at, loud)); },
  };
  private through<T>(f: (o: NonNullable<Ctx['armed']['others']>) => T): T | null {
    const o = this.c.armed.others; if (this.busy || !o || !this.arena) return null; this.busy = true; const was = o.arena;
    // The crowd's own way of keeping its place is for streets. In here places are the room's.
    this.arena.stay(); o.arena = this.arena; try { return f(o); } finally { this.busy = false; o.arena = was ?? this.arena; }
  }
  dispose() { this.gone = true; if (this.c.armed.others?.arena === this.arena) this.c.armed.others!.arena = null; if (this.c.talk.isOpen) this.c.talk.close(); this.leave(); this.deck.dispose(); }
  /** Puts down what is in hand. */ protected leave(): void {}
}
