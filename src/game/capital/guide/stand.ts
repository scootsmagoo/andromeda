import * as THREE from 'three';
import { Plates } from '../../../render/capital/shophall';
import { stand, taxi } from '../../../render/capital/guide';
import type { PlanetBody } from '../../../render/planet';
import { Kit, livery } from '../../../render/stationkit';
import { WARDS, type WardId } from '../../../universe/capital';
import { HOSTS, type Host } from '../../../universe/capital/guide/hosts';
import type { Site } from '../../../universe/sites';
import type { Act, Ctx, Sight } from '../../field';
import { OpenPlace, V, type Soul } from '../../places/open';
import { reignOf } from '../reign';
import { ABOUT, PRIZES, clock, keyOf, plotBy, plots, programme, seenOf, steps, tips } from './model';
import type { Radio } from './radio';
import { openPrime } from './ways';

/** Where a port has room for a stand: its middle, how high the apron is over the datum, and which way its block lies. */
export interface Port { ward: WardId; dir: THREE.Vector3; h: number; turn: number }
const AT = { x: 0, z: 11 }, CAR = { x: 6.4, z: 11.5, a: -0.5 };
/** At the foot of the control tower: a striped stand, a taxi with its lamp lit, and somebody who says where one is and has one taken anywhere. */
export class Stand extends OpenPlace {
  protected override most = 2; private host: Soul; private H: Host; private hailed = 0;
  constructor(readonly port: Port, body: PlanetBody, c: Ctx, private radio: Radio) {
    super({ id: `port-${port.ward}`, seed: 901 + port.ward.length, name: WARDS[port.ward].name, tier: 1, kind: 'outpost', dir: port.dir, h: port.h, turn: port.turn } as unknown as Site, body, c, livery(null)); const H = (this.H = HOSTS[port.ward]), k = new Kit(), bin = this.bin, { x, z } = AT;
    this.later(() => { k.at(x, 0, z, () => stand(k, H.coat, H.trim)); k.at(CAR.x, 0.02, CAR.z, () => taxi(k, H.coat), CAR.a); });
    for (const s of [-1, 1]) this.S.box({ x: x + s * 1.3, z: z + 0.9, r: 0, hx: 0.75, hz: 1.15, y0: -1, y1: 1.2 }); this.S.box({ x, z: z + 1.75, r: 0, hx: 0.9, hz: 0.4, y0: -1, y1: 1.2 }); this.S.box({ x, z: z - 1.3, r: 0, hx: 1.6, hz: 0.7, y0: -1, y1: 2.9 }); this.S.box({ x: CAR.x, z: CAR.z, r: CAR.a, hx: 1, hz: 2.3, y0: -1, y1: 1.75 });
    this.lamps.push({ x, y: 2.5, z: z + 0.3, c: [1, 0.74, 0.42], p: 5, r: 9, far: true }, { x: CAR.x, y: 2.1, z: CAR.z, c: [1, 0.8, 0.45], p: 2.5, r: 6 }); this.sparks.push({ x, y: 6.1, z, c: [1, 0.72, 0.4], s: 1.1, k: 0 } as never);
    this.host = this.add({ pos: V(x, 0.14, z + 0.95), seed: 77 + H.name.length * 13, cast: H.cast, cloth: H.coat, trim: H.trim, hat: 1, spared: true });
    this.add({ pos: V(CAR.x - 1.9, 0, CAR.z + 0.9), face: V(-0.4, 0, 1), seed: 31 + H.name.length * 7, cast: 3, cloth: [0.14, 0.12, 0.1], trim: [0.5, 0.3, 0.02], hat: 1, spared: true });
    this.finish(k, 0.05); this.later(() => { const P = new Plates({ group: this.group, own: (t) => { bin.push(t); return t; } }, 1, 8, 1024), name = WARDS[port.ward].name.toUpperCase(), dark = H.coat.map((v) => v * 0.35) as [number, number, number]; for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) P.put([x + Math.sin(a) * 0.12, 4.9, z + Math.cos(a) * 0.12], a, 3.4, 0.42, name, dark); P.put([x, 2.28, z + 2.5], 0, 2.2, 0.2, 'ASK HERE. TAXIS TO ANYWHERE', dark); P.build(1.1); });
  }
  tick(dt: number) {
    const c = this.c; this.hailed -= dt; if (this.far < 24 && this.hailed < 0 && c.feet && c.free && !c.room) { const s = seenOf(c); this.hailed = 500; if (!s.met.includes(this.port.ward)) { const l = s.met.length ? 'Over here! I’m the one with the roof.' : 'First time down? Come over here. It costs nothing, and I’ve got a map.'; c.shout(this.H.name, l); this.radio.say(l, this.H.cast % 2 ? 205 : 128, true); } }
    this.host.pose = this.far < 40 && this.hailed > 494 ? 'wave' : 'stand';
  }
  get name() { return this.H.name; }
  private bye() { this.c.talk.close(); }
  private line(l: string) { this.radio.say(l, this.H.cast % 2 ? 205 : 128, true); return l; }
  talk() {
    const c = this.c, s = seenOf(c), R = reignOf(c), w = this.port.ward, H = this.H; if (!s.met.includes(w)) { s.met.push(w); c.keep(); } s.told = 2; const on = programme(c), now = on.find((o) => o.in === 0), won = PRIZES[s.won], got = won && s.been.length >= won.at;
    this.ask(this.line(R.grip(w) < 25 ? H.free : H.says), [
      ...(got ? [{ label: `I’ve seen ${s.been.length} places`, note: 'They have something for you', pick: () => this.prize() }] : []),
      { label: 'I’d like a taxi', note: 'To anywhere on the map. The ward pays', pick: () => this.taxi() }, { label: 'What is this planet?', note: 'In three sentences', pick: () => this.what() },
      ...(now ? [{ label: 'What’s on now?', note: now.s.name, pick: () => this.on() }] : []), { label: 'Show me the map', note: 'M opens it at any time', pick: () => { this.bye(); openPrime(c, { ward: w }); } }]);
  }
  private ask(line: string, l: { label: string; note?: string; pick(): void }[], bye = 'Just looking') { const H = this.H; this.say({ name: H.name, title: WARDS[this.port.ward].name, css: '#ffcf87', at: this.seat.global(AT.x, 0, AT.z, V()) }, line, l, bye); }
  private ride(id: string) { const c = this.c; this.bye(); c.audio.confirm(); c.travel(keyOf(id), 'appear'); }
  private taxi() {
    const own = plots().filter((p) => p.ward === this.port.ward).slice(0, 3), t = tips(this.c).filter((q) => !own.includes(q.plot));
    this.ask(this.line('Where to? These are near, and those are good at this hour. For anywhere else, point at the map.'), [...own.map((p) => ({ label: p.def.name, note: 'In this ward', pick: () => this.ride(p.def.id) })), ...t.slice(0, 3).map((q) => ({ label: q.plot.def.name, note: q.why, pick: () => this.ride(q.plot.def.id) })), { label: 'I’ll point at the map', note: 'Pick any place there, and travel', pick: () => { this.bye(); openPrime(this.c); } }], 'I’ll walk');
  }
  private what() {
    const c = this.c, R = reignOf(c), l = steps(c).slice(0, 2), go = l.filter((q) => q.plot && plotBy(q.plot)).map((q) => ({ label: q.title, note: q.from, pick: () => this.ride(q.plot!) }));
    this.ask(this.line(R.end ? 'It’s one city all the way round. It used to be one man’s, and you’ll have heard how that went. Go anywhere you like.' : ABOUT), go.length ? go : [{ label: 'I’d like a taxi', pick: () => this.taxi() }], 'I’ll look round first');
  }
  private on() { const l = programme(this.c).filter((o) => o.in < 3).slice(0, 5); this.ask(this.line('This is what’s on, and what’s on soon. Nothing starts late here. It’s the law.'), l.map((o) => ({ label: o.s.name, note: `${plotBy(o.s.plot)!.def.name}, ${o.in === 0 ? 'on now' : `from ${clock(o.s.from)}`}`, pick: () => this.ride(o.s.plot) })), 'Maybe later'); }
  private prize() {
    const c = this.c, s = seenOf(c), p = PRIZES[s.won]; if (!p || s.been.length < p.at) return; s.won++; c.keep(); if (p.money) { c.deals.earn(p.money); c.audio.coin(); } const more = PRIZES[s.won];
    c.say(p.what, `For seeing ${p.at} places in the Metropole`); this.ask(this.line(more ? `${p.at} places! That’s from the Office of Visitors. They’d nearly given up. At ${more.at} there’s more.` : 'Forty-five places, and that’s more than I’ve seen, and I live here. This is the key to the city. It doesn’t open anything. It’s just very large.'), []);
  }
  acts(feet: THREE.Vector3): Act[] { if (this.far > 30) return []; this.seat.local(feet, me); const d = Math.hypot(me.x - AT.x, me.z - AT.z); if (d > 4.6 && Math.hypot(me.x - CAR.x, me.z - CAR.z) > 3.6) return []; if (d > 4.6 || Math.hypot(me.x - CAR.x, me.z - CAR.z) < 2.6) return [this.act('taxi', CAR.x, 0.6, CAR.z, 3.6, 'Get into the taxi', () => this.taxi())]; return [this.act('host', AT.x, 1, AT.z + 1.6, 4.2, `Talk to ${this.H.name}`, () => this.talk())]; }
  sights(feet: THREE.Vector3): Sight[] { const p = this.seat.global(AT.x, 3.6, AT.z, V()), d = p.distanceTo(feet); return d > 8 && d < 110 ? [{ key: this.site.id, pos: p, label: this.H.name, sub: 'Tells you about the ward. Taxis' }] : []; }
}
const me = V();
