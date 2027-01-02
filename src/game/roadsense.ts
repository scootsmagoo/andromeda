import type { Cars } from './cars';
import { modelName } from './cars';
import { shout } from './falls';
import type { Scene } from './pileup';
import type { Vector3 } from 'three';

/** What driving badly costs, and who says so. Nobody chases anybody: this is a town, not a war. */
export interface RoadHooks {
  scene: () => Scene;
  toast(title: string, sub: string): void;
  tell(text: string): void;
  /** Takes armour off, shield first. Never the last of it. */
  hurt(n: number): void;
  /** Knocks the player off their feet, planet axes. */
  shove(v: Vector3, hard: number): void;
  /** Puts the player out of the car, whatever state it is in. */
  eject(): void;
  /** What they have, and taking some of it. */
  purse(): number; pay(n: number): void;
  /** Tells whoever keeps order, where somebody does. True if it is their business now, and nobody fines anybody by themselves. */ crime?(what: 'person' | 'car' | 'thing' | 'shot' | 'kill'): boolean;
}
const GIVERS = ['I heard about the lamp posts. We will say no more about the lamp posts. ', 'You are the one from the pavement! My sister says hello, and ow. ', 'They tell me you drive like weather. ', 'I saw you park. I think that was parking. '];

export class RoadSense {
  private score = 0; private since = -1e9; private quiet = 0;
  private spoke = 0; private word = 0; private told = 100; private bump = 0;
  private shots = 0; private felled = 0;
  constructor(private C: Cars, private g: RoadHooks) {
    const P = C.pile;
    P.scene = g.scene;
    // Knocked over by a boot or by somebody else's car, they have words, but not for this driver.
    P.onSay = (f, hit) => { if (this.spoke > 0 || !C.at) return; this.spoke = 5; g.toast(hit ? 'You hit someone' : 'You nearly hit someone', `“${shout(f.seed, hit)}”`); };
    P.onDamage = (what) => { if (g.crime?.(what)) return; const n = what === 'person' ? 4 : what === 'car' ? 2 : 1; this.score += n; this.quiet = 0; };
    P.onKnock = (v, hard) => { g.shove(v, hard); if (hard > 0.4) g.hurt(6 + hard * 16); this.bump = 1; };
    P.onDoomed = (c) => { g.toast(`The ${modelName(c.seed)} is about to explode`, 'Press E to get out, then run.'); };
    P.onThrown = (v) => { g.eject(); g.shove(v, 1); g.hurt(38); g.toast('You were thrown out of the car', 'Take any other car with E.'); };
    C.onJolt = (dv) => { if (dv > 15) g.hurt((dv - 15) * 0.55); };
  }
  /** Somebody in the street has been hurt with something from a holster. */
  gun(down: boolean) { if (this.g.crime?.(down ? 'kill' : 'shot')) return; this.score += down ? 7 : 1.5; this.quiet = 0; this.shots++; if (down) this.felled++; }
  update(dt: number) {
    const C = this.C, c = C.at;
    this.spoke -= dt; this.word -= dt; this.quiet += dt; this.bump = Math.max(0, this.bump - dt);
    if (!c) this.told = 100;
    else if (c.hp > 0) {
      const was = this.told;
      if (c.hp > was) this.told = 100;
      for (const [at, line] of [[62, 'Your car is damaged'], [34, 'Your car is badly damaged'], [14, 'Your car will explode if you crash again']] as const) if (c.hp <= at && was > at) { this.told = at; this.g.tell(line); }
    }
    this.score = Math.max(0, this.score - dt * 0.05);
    // Whoever is on the beat gets there once it has gone quiet.
    if (this.score > 9 && this.quiet > 2.5 && this.word <= 0 && !C.doomed && this.shots > 2) {
      const n = this.felled, fine = Math.min(this.g.purse(), 180 + 320 * n);
      this.word = 60; this.score = this.shots = this.felled = 0; this.since = 0;
      this.g.toast(fine > 0 ? `Fined ${fine} credits` : 'No fine: you have no credits', n ? `For shooting ${n} ${n === 1 ? 'person' : 'people'}.` : 'For shooting at people.');
      if (fine > 0) this.g.pay(fine);
    } else if (this.score > 13 && this.quiet > 2.5 && this.word <= 0 && !C.doomed) {
      const fine = Math.min(this.g.purse(), Math.min(90, 15 + Math.round(this.score) * 2));
      this.word = 80; this.score = 3; this.since = 0;
      this.g.toast(fine > 0 ? `Fined ${fine} credits` : 'No fine: you have no credits', 'For reckless driving.');
      if (fine > 0) this.g.pay(fine);
    }
    this.since += dt;
  }
  /** What somebody handing over a parcel says first, if the news has got round. */
  gossip(seed: number): string { return this.since < 600 && this.since >= 0 ? GIVERS[seed % GIVERS.length]! : ''; }
}
