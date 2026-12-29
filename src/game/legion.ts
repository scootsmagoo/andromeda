import * as THREE from 'three';
import type { Contact, Traffic } from '../render/traffic';
import type { ShipClass } from '../render/hulls';
import { count, souls } from '../universe/deathstar';
import { cr, type Dealings } from './dealings';
import type { Aim } from './ruin';

type Say = (title: string, sub?: string, bad?: boolean) => void;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Somebody sent to do something out of sight. */
export interface Errand { kind: 'conquer' | 'occupy' | 'strip' | 'plunder'; star: string; key: string; name: string; left: number; people: number; faction: number }
/** A place that pays to be left alone. */
export interface Holding { star: string; key: string; name: string; pay: number }
export interface Host { wing: boolean; jobs: Errand[]; realm: Holding[]; due: number }
const fresh = (): Host => ({ wing: false, jobs: [], realm: [], due: 60 });

/** Seconds each job takes, and most jobs at a time. */
const TAKES = { conquer: 75, occupy: 45, strip: 60, plunder: 150 } as const, LEGIONS = 4, TRIBUTE = 60;
/** What a place pays a minute. */
export const tribute = (people: number) => Math.round((300 + Math.sqrt(Math.max(0, people)) * 2) / 50) * 50;
const WINGMEN: readonly [ShipClass, number, number, number][] = [['interceptor', 60, 14, 70], ['interceptor', -60, 14, 70], ['interceptor', 120, 24, 140], ['interceptor', -120, 24, 140]];
const HUNT: readonly [ShipClass, number, number, number][] = [['gunship', 1.2, 0.9, -6.5], ['gunship', -1.2, 0.9, -6.5], ...[-3, -2, -1, 1, 2, 3].map((i): [ShipClass, number, number, number] => ['interceptor', i * 0.6, 1.4, -7.4 + Math.abs(i) * 0.3])];
const DONE = {
  conquer: ['They held out for most of an afternoon.', 'The keys to the city were handed over. Then the city.', 'There was a speech about freedom. It was short in the end.'],
  occupy: ['The gift shop is under new management.', 'The staff have been told to carry on as normal, but more quietly.', 'Nobody was very brave about it.'],
  strip: ['They have left the outline.', 'It was not doing anything with it anyway.', 'The legion says it is lighter now, and so is the planet.'],
  plunder: ['Several people are going to have to buy new things.', 'They would like you to know that none of it was nailed down when they left.', 'They have brought you a small statue. It is not clear whose.'],
};

/** Four million people who do as they are told, and what they have been told to do. */
export class Legion {
  private hunters: { ids: string[]; t: number } | null = null;
  private wing: (string | null)[] = [];
  private wait = 0;
  constructor(private deals: Dealings, private say: Say, private bark: (who: string, line: string) => void) {}
  get host(): Host { return (this.deals.p.legion ??= fresh()); }
  holds(star: string, key: string) { return !!this.deals.p.legion?.realm.some((h) => h.star === star && h.key === key); }
  /** Everything a minute, from everywhere. */
  get income() { return this.deals.p.legion?.realm.reduce((n, h) => n + h.pay, 0) ?? 0; }

  /** What could be asked for just now, given what the gun is pointed at. */
  orders(aim: Aim | null, star: string, faction: number, traffic: Traffic | null, from: { pos: THREE.Vector3; quat: THREE.Quaternion } | null): { label: string; run(): string | null }[] {
    const H = this.host, out: { label: string; run(): string | null }[] = [], go = (kind: Errand['kind'], key: string, name: string, people: number) => () => this.send({ kind, key, name, people, star, faction, left: TAKES[kind] }, traffic, from, aim);
    const n = aim?.body ? souls(aim.body.def) : 0;
    if (aim?.kind === 'ship' && aim.id) out.push({ label: `Destroy ${aim.name}`, run: () => this.hunt(traffic, [aim.id!]) });
    else if (aim?.kind === 'station') out.push({ label: `Occupy ${aim.name}`, run: go('occupy', aim.key, aim.name, 0) });
    else if (aim?.body && !aim.body.def.rubble) out.push(n ? { label: `Conquer ${aim.name}, ${count(n)} people`, run: go('conquer', aim.key, aim.name, n) } : { label: `Strip ${aim.name} bare`, run: go('strip', aim.key, aim.name, 0) });
    out.push({ label: 'Attack every ship in range', run: () => this.hunt(traffic, null) });
    out.push({ label: 'Go out and plunder', run: go('plunder', `x${H.jobs.length}`, 'the lanes', 0) });
    out.push({ label: H.wing ? 'Stop flying with me' : 'Fly with me when I leave', run: () => { H.wing = !H.wing; this.say(H.wing ? 'Four fighters will go where you go' : 'They will stay at home', H.wing ? 'They take off when you do.' : 'They are trying not to look relieved.'); return null; } });
    return out;
  }
  private hunt(traffic: Traffic | null, ids: string[] | null): string | null {
    if (!traffic?.charge) return 'There is nobody to send them after';
    if (this.hunters) return 'The hunters are already out';
    const n = ids ? (ids.forEach((id) => traffic.provoke(id)), traffic.contacts.some((c) => ids.includes(c.id)) ? 1 : 0) : traffic.uproar(120e3) + traffic.contacts.filter((c) => c.hostile).length;
    if (!n) return 'There is nobody out there to attack';
    const name = this.deals.p.flag!.name;
    this.hunters = { t: 0, ids: HUNT.map(([cls, x, y, z], i) => traffic.escort(cls, V(x * 1000, y * 1000, z * 1000), i < 2 ? `Consequence ${i + 1}` : `Regret ${i - 1}`, `${name} hunter`, true).id) };
    this.bark('Flight deck', ids ? 'One ship. Eight of us. Understood, Commander.' : 'Everybody, Commander? Everybody. Understood.');
    return null;
  }
  private send(e: Errand, traffic: Traffic | null, from: { pos: THREE.Vector3; quat: THREE.Quaternion } | null, aim: Aim | null): string | null {
    const H = this.host;
    if (this.holds(e.star, e.key)) return `${e.name} is yours already`;
    if (H.jobs.some((j) => j.star === e.star && j.key === e.key)) return 'They are on their way';
    if (H.jobs.length >= LEGIONS) return 'All four legions are out. Wait for one to come back';
    H.jobs.push(e);
    if (traffic && from) {
      const way = aim ? V().copy(aim.pos).sub(from.pos).normalize() : V(0, 0.1, -1).normalize().applyQuaternion(from.quat);
      traffic.sortie(['gunship', 'gunship', 'gunship', 'interceptor', 'interceptor', 'interceptor', 'interceptor'], V(0, 700, -2600).applyQuaternion(from.quat).add(from.pos), way);
    }
    if (e.kind === 'conquer' || e.kind === 'occupy') this.deals.regard(e.faction, -30);
    this.say(`${['The First', 'The Second', 'The Third', 'The Fourth'][H.jobs.length - 1]} Legion is on its way`, e.kind === 'plunder' ? 'Back in a few minutes, with whatever is not nailed down.' : `${e.name} has about ${Math.round(e.left)} seconds.`);
    this.bark('Legate', { conquer: 'It will be yours by supper, Commander.', occupy: 'We will knock first. Hard.', strip: 'Everything? Everything, Commander.', plunder: 'Anything in particular, Commander? No. All of it, then.' }[e.kind]);
    return null;
  }
  /** The scene has started over: whoever was flying has to be found again. */
  regroup() { this.hunters = null; this.wing = []; this.wait = 1; }

  /** `me` while the player is out in a ship of their own. */
  update(dt: number, traffic: Traffic | null, me: { pos: THREE.Vector3; quat: THREE.Quaternion; vel: THREE.Vector3 } | null) {
    const H = this.deals.p.legion;
    if (!H || dt <= 0) return;
    for (const j of [...H.jobs]) if ((j.left -= dt) <= 0) { H.jobs.splice(H.jobs.indexOf(j), 1); this.back(j); }
    if (H.realm.length && (H.due -= dt) <= 0) { H.due = TRIBUTE; this.deals.p.credits += this.income; }
    if (!traffic) return;
    const h = this.hunters;
    if (h && (h.t += dt) > 20 && !traffic.contacts.some((c) => c.hostile && !c.adrift)) { traffic.dismiss(h.ids); this.hunters = null; this.bark('Flight deck', 'That is everybody, Commander. Coming home.'); }
    traffic.wing = me && H.wing && this.deals.p.flag?.moon ? { ...me, ball: null } : null;
    if (!traffic.wing) { this.wing = []; this.wait = 2; return; }
    if ((this.wait -= dt) > 0) return;
    this.wait = 3;
    const here = new Set(traffic.contacts.map((c: Contact) => c.id));
    WINGMEN.forEach(([cls, x, y, z], i) => { if (!this.wing[i] || !here.has(this.wing[i]!)) this.wing[i] = traffic.escort(cls, V(x, y, z), `Shadow ${i + 1}`, 'Your wing', true, true).id; });
  }
  private back(j: Errand) {
    const H = this.host, line = DONE[j.kind][Math.floor(Math.random() * 3)]!;
    if (j.kind === 'conquer' || j.kind === 'occupy') {
      const pay = j.kind === 'conquer' ? tribute(j.people) : 450;
      H.realm.push({ star: j.star, key: j.key, name: j.name, pay });
      this.say(`${j.name} is yours`, `${line} It pays ${cr(pay)} a minute. All of it together: ${cr(this.income)}.`);
      return;
    }
    const got = j.kind === 'strip' ? 4000 + Math.round(Math.random() * 40) * 100 : 9000 + Math.round(Math.random() * 90) * 100;
    this.deals.p.credits += got;
    this.say(j.kind === 'strip' ? `${j.name} has been stripped` : 'The raiders are back', `${line} ${cr(got)}.`);
  }
}
