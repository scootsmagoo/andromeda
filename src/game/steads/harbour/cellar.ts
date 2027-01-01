import * as THREE from 'three';
import { CellarDeck } from '../../../render/steads/harbour-cellar';
import { find } from '../../../universe/harbourplan';
import type { Act, Ctx, Room, Sight } from '../../field';
import { worldKey } from '../regard';
import type { Port } from './index';
import { portsOf, seaKm } from './office';
import type { Mail } from './tales';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Under the warehouse floor: what came in without being landed, somebody behind a shutter, and a way out to the sea. */
export class Cellar implements Room {
  readonly deck: CellarDeck; readonly lamp = { k: 1.6, wide: 0.6 }; private drip = 2;
  constructor(private p: Port, sea: boolean) { const c = p.c; this.deck = new CellarDeck(c.world, p.paints, p.stead.seed, sea, p.hasWord('gate'), [0.03, 0.16, 0.15]); }
  update(dt: number, c: Ctx) { const d = this.deck; d.update(dt, c.time, c.cam); if (!c.feet) return; const sea = THREE.MathUtils.clamp(1 - Math.abs(c.feet.z - 27) / 26, 0, 1); this.p.voice.bed('sea', 0.06 + 0.2 * sea * (0.8 + 0.2 * Math.sin(c.time * 0.7)), 300 + 260 * sea); if ((this.drip -= dt) < 0) { this.drip = 1.5 + Math.random() * 5; this.p.voice.slap(0.06 + 0.05 * Math.random()); } }
  private a(key: string, pos: THREE.Vector3, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null } = {}): Act { return { key: `cellar/${key}`, pos, reach, label, do: fn, ...o }; }
  acts(feet: THREE.Vector3): Act[] {
    const p = this.p, c = p.c, out: Act[] = [], loot = (i: number, pos: THREE.Vector3, label: string, table: 'crate' | 'hoard' | 'locker', salt: number) => { if (!p.hasWord(`cl${i}`) && feet.distanceTo(pos) < 3) out.push(this.a(`cl${i}`, pos, 2.3, label, () => { p.doneWord(`cl${i}`); c.loot(p.stead, table, salt, 'Never landed'); }, { hold: 1.2 })); };
    loot(0, V(-2.6, 0, -2.1), 'Open a crate', 'crate', 71); loot(1, V(3.4, 0, 2.2), 'Open a crate', 'crate', 72); loot(2, V(-4, -1.6, 23), 'Look under the tarpaulin', 'hoard', 73);
    out.push(this.a('ring', V(-7.5, -1.1, 11.6), 2.1, 'Ring for service', () => this.counter())); out.push(this.a('ledger', V(-1.2, 0, -2.5), 1.5, 'Read the ledger on the barrel', () => this.ledger()));
    if (!this.deck.open) out.push(this.a('wheel', V(7.3, -1.6, 23.6), 2.3, 'Wind up the sea gate', () => { this.deck.open = true; p.doneWord('gate'); p.voice.chain(1); setTimeout(() => p.voice.chain(0.8), 500); c.audio.discover(); c.say('The sea gate is open', 'There is a way out, and from now on a way in.'); }, { hold: 2.6 }));
    else out.push(this.a('out', V(2.5, -3.1, 35.4), 2.6, 'Swim out to the harbour', () => { const b = find(p.plan, 'store'); c.leave(); p.put(b.x, -1.2, 14.5); c.audio.splash(0.4); }));
    return out;
  }
  sights(feet: THREE.Vector3): Sight[] { return !this.deck.open && feet.z > 16 ? [{ key: 'wheel', pos: V(7.9, -0.1, 23.4), label: 'Windlass' }] : []; }
  private ledger() { const p = this.p, n = (k: string) => p.crew!.name(k); this.p.doneWord('ledger'); p.c.read('A ledger, in pencil', `In: medicine, nine crates. Out: medicine, nine crates.\n\nHelped with the boat: ${n(p.tales!.theft.thief)}, ${n('craneman')}, ${n('netwife')}.\nKept watch: ${n('child0')}. Paid in biscuits.\nLent the barrow: ${n('foreman')}.\nLooked the other way, Tuesdays: ${n('master')}.\nLooked the other way, other days: ${n('storeman')}, who would like it known that they can count.\n\nAt the bottom, in another hand: If you are reading this, put the lid back on the biscuits.`); }
  /** Somebody who sells things and is not there. */
  private counter() {
    const p = this.p, c = p.c, who = { name: 'The shutter', title: 'Nobody is behind it' }; c.audio.blip(); const say = (l: string) => p.tell(who, l, opts(), 'Nothing, thank you'), buy = (id: string, label: string, cr: number) => ({ label, note: `${cr} cr`, pick: () => { if (c.deals.p.credits < cr) { c.audio.deny(); return say('That is not money. That is a story about money.'); } c.deals.earn(-cr); c.pack.add(id, 1); c.audio.coin(); say('A hand puts it on the counter, and is gone before you can see whose.'); } });
    const mail = c.bag<{ m?: Mail | null }>('harbourmail', () => ({})), ports = portsOf(c, p.stead), q = ports[(p.day + 1) % Math.max(1, Math.min(4, ports.length))];
    const opts = () => [buy('patch', 'Something for cuts', 9), buy('charge', 'Something for doors', 14), buy('fuelcan', 'Something for the tank', 20), ...(q ? [{ label: `A parcel for ${q.name}`, note: mail.m ? 'One thing at a time' : 'Nobody asks', off: mail.m ? 'You are carrying something for somebody already' : undefined, pick: () => { const km = seaKm(p.stead, q, p.body.def.radius), pay = 90 + Math.min(360, Math.round(km * 0.7)); p.tell(who, `It’s medicine, if you must know. ${q.name}, ${km} km. Give it to whoever keeps the warehouse there, and say it’s for under the floor. They’ll give you ${pay}.`, [{ label: 'Take it', pick: () => { mail.m = { w: worldKey(c, p.body), to: q.id, name: q.name, from: p.stead.name, pay, q: true }; c.done(q as never, 'seen'); c.keep(); p.shut(); c.say(`A parcel for ${q.name}`, 'Give it to whoever keeps the warehouse there.'); } }], 'Not me'); } }] : [])];
    say(p.hasWord('told') ? 'You’re the honest one. We know. Prices are the same; we’re not animals.' : p.hasWord('quiet') ? 'A friend of the house. What can nobody sell you?' : 'You found the back way in. That counts for something. Well?');
  }
  dispose() { this.deck.dispose(); this.p.voice.bed('sea', 0, 300); }
}
