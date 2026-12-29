import * as THREE from 'three';
import type { Traffic } from '../render/traffic';
import { muster } from '../universe/deathstar';
import type { Dealings } from './dealings';

type Say = (title: string, sub?: string, bad?: boolean) => void;
const V = () => new THREE.Vector3();
/** Seconds between the death star turning up somewhere and them turning up behind it, and until more can be found. */
const BEHIND = 9, AGAIN = 100;
const LINES = [
  'You will answer for this. We have a form.', 'Every system. Every time. We have cleared our diaries.', 'We are not going to stop, you know.', 'Third time lucky.', 'We have brought more people. They are also upset.',
  'We know how this goes. We are doing it anyway.', 'My sister is not speaking to me until this is dealt with.', 'It is about the principle now. It was about the planet before.', 'One of these days.', 'Nobody has to be a hero. We drew lots.',
];

/** The people who follow a death star from star to star because of what it did to the last one. It does not go well for them. */
export class Pursuit {
  /** Seconds until they arrive. Less than nothing: they are not on the way. */
  private due = -1;
  /** Which contact is which of them. */
  private here = new Map<string, string>();
  private quiet = 0;
  constructor(private deals: Dealings, private say: Say, private shout: (who: string, line: string) => void) {}
  get posse() { return this.deals.p.posse ?? null; }
  /** How many of them are about just now. */
  get near() { return this.here.size; }

  /** Somewhere with people on it has gone. */
  wrong(faction: number) {
    const p = (this.deals.p.posse ??= { faction, worlds: 0, ships: [], met: 0, lost: 0 });
    p.worlds++; p.faction = faction;
    muster(p);
    if (this.due < 0) this.due = BEHIND;
  }
  /** The death star is somewhere else now, near or far. */
  moved() {
    this.here.clear();
    if (this.posse) this.due = BEHIND;
  }
  /** Everybody goes home. */
  forgive() { this.deals.p.posse = null; this.here.clear(); this.due = -1; }
  /** The scene has been started over and everybody's number has changed. */
  renumber(ids: (id: string) => string) { this.here = new Map([...this.here].map(([id, name]) => [ids(id), name])); }
  /** One of them has been shot down. */
  fell(id: string) {
    const name = this.here.get(id), p = this.posse;
    if (!name || !p) return;
    this.here.delete(id);
    p.ships = p.ships.filter((s) => s.name !== name); p.lost++;
    if (!p.ships.length) { this.say('That was all of them', 'It will not be all of them for long.'); this.due = AGAIN; }
  }
  /** `on` while the player is aboard the thing they are after. */
  update(dt: number, traffic: Traffic | null, on: { pos: THREE.Vector3; quat: THREE.Quaternion } | null) {
    const p = this.posse;
    if (!p || !on || !traffic) return;
    if ((this.quiet -= dt) < 0) {
      this.quiet = 1;
      const alive = new Set(traffic.contacts.map((c) => c.id)), was = this.here.size;
      for (const id of this.here.keys()) if (!alive.has(id)) this.here.delete(id);
      // Whoever lost the way tries again.
      if (was && !this.here.size && p.ships.length && this.due < 0) this.due = AGAIN * 0.4;
    }
    if (this.due < 0 || (this.due -= dt) > 0) return;
    this.due = -1;
    muster(p);
    const at = V().set(p.met % 2 ? -9e3 : 9e3, 6e3, -19e3).applyQuaternion(on.quat).add(on.pos), about = new Set(this.here.values()), come = p.ships.filter((s) => !about.has(s.name));
    const out = traffic.raise({ faction: p.faction, classes: come.map((s) => s.cls), at, against: 'player', skill: [2, 1] });
    out.forEach((c, i) => { c.name = come[i]!.name; c.kind += ', following you'; this.here.set(c.id, come[i]!.name); });
    if (!out.length) { this.due = 20; return; }
    p.met++;
    const lead = come[0]!.name;
    this.say(p.met === 1 ? 'They have come about the planet' : 'They have followed you', `The ${lead} and ${out.length - 1} others.${p.lost ? ` They have lost ${p.lost} ship${p.lost === 1 ? '' : 's'} so far.` : ''}`, true);
    this.shout(lead, LINES[(p.met - 1) % LINES.length]!);
  }
}
