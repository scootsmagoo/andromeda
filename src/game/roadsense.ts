import type { Cars } from './cars';
import { modelName } from './cars';
import { shout } from './falls';
import type { Scene } from './pileup';
import type { Vector3 } from 'three';

/** What driving badly costs, and who says so. Nobody chases anybody: this is a town, not a war. */
export interface RoadHooks {
  scene: () => Scene;
  toast(title: string, sub: string): void;
  read(name: string, line: string): void;
  tell(text: string): void;
  /** Takes armour off, shield first. Never the last of it. */
  hurt(n: number): void;
  /** Knocks the player off their feet, planet axes. */
  shove(v: Vector3, hard: number): void;
  /** Puts the player out of the car, whatever state it is in. */
  eject(): void;
  /** What they have, and taking some of it. */
  purse(): number; pay(n: number): void;
}
const CONSTABLE = [
  'I counted that as {n}. I ran out of fingers, so I used the form.', 'The road is the grey part. I tell everybody, and nobody writes it down.', 'I have seen worse. I have not seen worse today.', 'You will find the brake is the other one.',
  'I would chase you, but I am on foot, and it is nearly lunch.', 'I am not angry. I am filling in a form, which takes much longer.', 'That lamp post had a name. It was Lamp Post Forty.', 'My advice is to go round things. That is all of my advice.',
];
const GIVERS = ['I heard about the lamp posts. We will say no more about the lamp posts. ', 'You are the one from the pavement! My sister says hello, and ow. ', 'They tell me you drive like weather. ', 'I saw you park. I think that was parking. '];

export class RoadSense {
  private score = 0; private since = -1e9; private quiet = 0; private count = 0;
  private spoke = 0; private word = 0; private told = 100; private bump = 0;
  constructor(private C: Cars, private g: RoadHooks) {
    const P = C.pile;
    P.scene = g.scene;
    P.onSay = (f, hit) => { if (this.spoke > 0) return; this.spoke = 5; g.read(hit ? 'Somebody you have met' : 'Somebody you nearly met', shout(f.seed, hit)); };
    P.onDamage = (what) => { const n = what === 'person' ? 4 : what === 'car' ? 2 : 1; this.score += n; this.count++; this.quiet = 0; };
    P.onKnock = (v, hard) => { g.shove(v, hard); if (hard > 0.4) g.hurt(6 + hard * 16); this.bump = 1; };
    P.onDoomed = (c) => { g.toast(`The ${modelName(c.seed)} has had enough`, 'It is about to go up. Press E and get well away.'); };
    P.onThrown = (v) => { const name = C.at ? modelName(C.at.seed) : 'car'; g.eject(); g.shove(v, 1); g.hurt(38); g.toast(`Goodbye, ${name}`, 'City cars belong to everybody. Everybody has been told.'); };
    C.onJolt = (dv) => { if (dv > 15) g.hurt((dv - 15) * 0.55); };
  }
  update(dt: number) {
    const C = this.C, c = C.at;
    this.spoke -= dt; this.word -= dt; this.quiet += dt; this.bump = Math.max(0, this.bump - dt);
    if (!c) this.told = 100;
    else if (c.hp > 0) {
      const was = this.told;
      if (c.hp > was) this.told = 100;
      for (const [at, line] of [[62, 'That is going to show'], [34, `The ${modelName(c.seed)} is making a new noise`], [14, 'One more like that and it will go up']] as const) if (c.hp <= at && was > at) { this.told = at; this.g.tell(line); }
    }
    this.score = Math.max(0, this.score - dt * 0.05);
    // Whoever is on the beat gets there once it has gone quiet.
    if (this.score > 13 && this.quiet > 2.5 && this.word <= 0 && !C.doomed) {
      const fine = Math.min(this.g.purse(), Math.min(160, 25 + Math.round(this.score) * 3)), n = this.count;
      this.word = 80; this.score = 3; this.count = 0; this.since = 0;
      this.g.read('A constable, in passing', CONSTABLE[(n * 7 + Math.round(fine)) % CONSTABLE.length]!.replace('{n}', String(n)));
      if (fine > 0) { this.g.pay(fine); this.g.toast('Reckless driving', `Fined ${fine} credits. You may keep the bollard.`); }
    }
    this.since += dt;
  }
  /** What somebody handing over a parcel says first, if the news has got round. */
  gossip(seed: number): string { return this.since < 600 && this.since >= 0 ? GIVERS[seed % GIVERS.length]! : ''; }
}
