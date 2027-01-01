import * as THREE from 'three';
import { clamp, damp, lerp } from '../../core/math';
import type { AndroidPose } from '../../render/android';
import { Rng, hash32 } from '../../core/rng';
import { CRAWLER, RAIL, crawlerKit, drumKit, duneField, podKit, swell, type Relief } from '../../render/outskirts-wild';
import type { PlanetBody } from '../../render/planet';
import { openMaterial } from '../../render/openkit';
import type { Lot } from '../../universe/outskirts';
import { Solids } from '../../universe/solids';
import type { Gauges } from '../../ui/hud';
import { Box, type Map3 } from '../box';
import type { Act, Ctx } from '../field';
import { lookQuat } from '../flight';
import type { Footing } from '../footing';
import type { Mount, Reins } from '../ride';
import { V, type Soul } from '../places/open';
import { LotPlace, nameOf, type Host } from './outskirts-lot';

type V3 = THREE.Vector3;
const a = V(), b = V(), q1 = new THREE.Quaternion();
const NOTE: Partial<Record<Lot['kind'], string>> = { icerig: 'A rig drilling for old ice', tubes: 'A town in a lava tube', harvester: 'A helium harvester at work', landing: 'Where somebody stood first', driver: 'A mass driver, abandoned but willing', crystals: 'A crystal forest', dunes: 'Dunes that sing', waves: 'A sea that stopped', leap: 'A course for people who weigh next to nothing', jets: 'A sea coming out through the ice', strike: 'A crater nobody has mapped yet' };
export abstract class Wonder extends LotPlace {
  protected override get note() { return NOTE[this.lot.kind] ?? this.lot.hint; }
  /** Somebody to talk to: a few lines, and whatever else is offered. */
  protected person(s: Soul | null, key: string, title: string, hello: readonly string[], ask: readonly (readonly [string, string])[], more: () => { label: string; note?: string; off?: string; pick(): void }[] = () => []) {
    if (!s) return; const who = { name: nameOf(s.seed), title, at: s.pos }, open = (line: string) => { this.c.audio.blip(); this.say(who, line, [...ask.map(([label, l]) => ({ label, pick: () => open(l) })), ...more()]); };
    this.deed({ key, at: { get x() { return s.pos.x; }, get y() { return s.pos.y + 1; }, get z() { return s.pos.z; } }, reach: 2.8, label: 'Talk to them', when: () => s.hp > 0 && !this.angry, fn: () => open(new Rng(hash32(s.seed, this.day)).pick(hello)) });
  }
  protected dusty() { this.fires.push({ x: 0, y: this.ground(0, 0), z: 0, size: 0, smoke: 0 }); }
}

/** A hole two kilometres deep, and the people who mind it. The drill is worked by hand: down while it runs sweet, up before it sticks. */
export class IceRig extends Wonder {
  private hot = 0; private deep = 0; private on = false; private said = 0; private beep = 0;
  protected override ready2() {
    const c = this.c; this.dusty(); const s = this.spot('lever');
    if (s) this.deed({ key: 'lever', at: { ...s, y: s.y + 1 }, reach: 2.2, label: () => (this.deep > 0 || this.on ? `Drill: ${Math.round(this.deep * 100)}% down, ${this.hot > 0.95 ? 'too hot, let go' : this.hot > 0.45 ? 'running well' : this.on ? 'warming up' : 'cooling'}` : 'Hold to run the drill'), when: () => !this.had('core'), fn: () => {} });
    this.gather('ice', 'Chip off some old ice', 'frost', [2, 4], { hold: 1.4, sound: () => c.audio.crack(1, true, 0.5) });
    this.person(this.folk('talk', 0, { pose: 'sit' }), 'crew0', 'Driller', ['Nineteen hundred metres. There is an ocean under that, and it has never met anybody.', 'You are letting the cold out.'], [['What is the ice for?', 'Drinking, breathing, burning. It is the same stuff three times. I find that restful.'], ['May I run the drill?', 'Lever is up on the deck. Lean on it till it sings, then let it breathe. If it screams you have gone too far.']]);
    this.person(this.folk('talk', 1), 'crew1', 'Toolpusher', ['Every core has a year in it. That one there is older than eyes.'], [['Have you found anything down there?', 'A bubble of air, once. We all had a sniff. It smelled of nobody.']]);
  }
  override tick(dt: number) {
    super.tick(dt); const c = this.c, s = this.spot('lever'), at = !!s && c.free && !!c.feet && !this.had('core') && Math.hypot(this.me.x - s.x, this.me.z - s.z) < 2.4 && Math.abs(this.me.y - s.y) < 1.5, hold = at && c.input.held('KeyE'), d = this.turning.find((t) => t.tag === 'drill');
    this.on = hold; if (d) d.speed = hold ? 13 : 2.4; if (d && hold) d.now += (13 - d.now) * damp(3, dt);
    if (hold && this.deep < 1) { this.hot += dt * 0.34; const sweet = this.hot > 0.45 && this.hot < 0.95; this.deep += dt * (sweet ? 0.13 : 0.035); if ((this.beep -= dt) < 0) { this.beep = 0.16; c.audio.scrape(0.3 + this.hot * 0.7); if (sweet) c.audio.chime(76, 0.25, 0.3); const h = this.spot('hole')!; this.puffs?.burst(this.hot > 0.9 ? 1 : 3, 3, h.x, h.y, h.z, 0, 3, 0, 2.4); } }
    else this.hot = Math.max(0, this.hot - dt * 0.55);
    if (this.hot >= 1.08) { this.hot = 0.5; this.deep = Math.max(0, this.deep - 0.25); c.audio.alarm(); c.shake(0.4); c.say('The drill has seized', 'Let go before it screams. You lost some depth.', true); }
    if (at && (hold || this.deep > 0) && (this.said -= dt) < 0) { this.said = 0.8; }
    if (this.deep >= 1) { this.deep = 0; this.have('core'); c.audio.discover(); const r = new Rng(hash32(this.lot.seed, this.day)); c.pack.add('frost', 6); c.deals.earn(70); const rare = r.chance(0.4); if (rare) c.pack.add('lumen', 1); c.say('A clean core', `Deep ice ×6 and 70 credits.${rare ? ' There was something shining in it: Lumen crystal ×1.' : ''}`); }
  }
}

/** Streets under the rock, warm and lit, with a shop at the end. */
export class Tubes extends Wonder {
  protected override ready2() {
    const c = this.c, k = this.folk('keeper', 0); this.dusty();
    const goods = [['patch', 62], ['powercell', 70], ['circuit', 46], ['fuelcan', 38], ['resin', 44]] as const, sell = () => { if (k) this.sell({ name: nameOf(k.seed), title: `Stores, ${this.lot.name}`, at: k.pos }, goods, 'Everything came down that corridor on somebody’s back. Think of that when you read the price.', sell2); }, sell2 = () => { this.c.talk.close(); };
    const p = this.spot('counter'); if (p && k) this.deed({ key: 'shop', at: { ...p, y: p.y + 1 }, reach: 2.8, label: 'See what the stores have', when: () => k.hp > 0 && !this.angry, fn: sell });
    this.person(this.folk('folk', 0), 'f0', 'Lives here', ['Mind your head. No, you are fine. I am used to taller visitors with softer heads.', 'It is always four in the afternoon in here. We took a vote.'], [['Why live in a tube?', 'The rock was here first and it keeps the sky off. Have you seen the sky here? It is just out there. All the time.'], ['Is there much out there?', 'Rocks, and then the view of the rocks.']], () => { const s = c.around(9000).find((q) => !c.has(q, 'seen')); return s && !this.has('tip') ? [{ label: 'Anything worth walking to?', pick: () => { this.done('tip'); c.done(s, 'seen'); c.audio.discover(); c.say(`${s.name} marked`, 'They drew it on the wall for you.'); c.talk.close(); } }] : []; });
    this.person(this.folk('folk', 1, { pose: 'work' }), 'f1', 'Gardener', ['The beans think it is June. Nobody has had the heart.'], [['Can I help?', 'Pick what is ripe. Leave what is thinking about it.']]); this.gather('garden', 'Pick beans', 'fibre', [2, 5], { done: 'They squeak.' });
  }
}

/** Where the first of them came down. */
export class Landing extends Wonder {
  protected override ready2() {
    const c = this.c, r = new Rng(this.lot.seed), who = nameOf(this.lot.seed), other = nameOf(this.lot.seed ^ 77), W = this.body.def.name, yr = r.int(140, 460), p = this.spot('plaque');
    if (p) this.deed({ key: 'plaque', at: { ...p, y: p.y + 0.8 }, reach: 2.6, label: 'Read the plaque', fn: () => { c.audio.blip(); c.read(this.lot.name, `${who} and ${other} came down here ${yr} years ago, in a ship with less sense than a kettle, and were the first to stand on ${W}.\n\n${who} had prepared some words. The recording has them as: "Oh. It crunches."\n\nThey stayed nine hours. Please keep off the footprints.`); if (!this.has('plaque')) { this.done('plaque'); c.deals.earn(25); } } });
    this.spots('slab').forEach((s, i) => this.deed({ key: `slab${i}`, at: { ...s, y: s.y + 1.2 }, reach: 2.3, label: 'Read the stone', fn: () => { const q = new Rng(hash32(this.lot.seed, i, 9)), n = nameOf(q.seed()); c.audio.blip(); c.read(n, q.pick([`Came in year ${q.int(3, 90)} to see where it began. Stayed to sweep the dust off it. There is no wind here. It was a calling, not a job.`, 'Surveyed four thousand square kilometres on foot and lost one glove. If found, please leave it where it is.', 'Born here. The first who was. Asked all her life what it was like to come from somewhere, she said it was quiet, and that you could hear yourself being from it.', 'Repaired the radio. Repaired it again. Is remembered by everybody who ever got an answer.', 'Set out for the horizon to prove a point. The point was proved. The rescue took nine days.'])); if (!this.has(`s${i}`)) { this.done(`s${i}`); if (this.spots('slab').every((_, j) => this.has(`s${j}`)) && !this.has('all')) { this.done('all'); c.pack.add('keystone', 1); c.audio.discover(); c.say('Keystone ×1', 'It was behind the last stone, wrapped in a glove.'); } } } }));
    const f = this.spot('flag'); if (f) this.deed({ key: 'flag', at: { ...f, y: f.y + 1 }, reach: 2.4, label: 'Straighten the flag', hold: 1.2, when: () => !this.has('flag'), fn: () => { this.done('flag'); c.audio.chime(60, 0.8, 2); c.audio.chime(67, 0.6, 2); c.deals.earn(40); c.say('The flag is straight', 'Somewhere a small camera noticed. 40 credits have arrived, with thanks.'); } });
    const h = this.spot('hatch'); if (h) this.deed({ key: 'hatch', at: { ...h, y: h.y + 1.2 }, reach: 2.4, label: 'Look inside the lander', hold: 1.6, when: () => !this.has('hatch'), fn: () => { this.done('hatch'); c.audio.close(0.5); c.loot(this.lot, 'relic', 3, 'In the lander'); } });
  }
}

/** Five stones that each have a note, and a tall one in the middle that knows a tune. */
export class Crystals extends Wonder {
  private tune: number[] = []; private at = 0; private play: { n: number; t: number }[] = []; private round = 0; private hum = 3; private ring: { x: number; y: number; z: number; t: number }[] = [];
  private static readonly NOTES = [57, 60, 64, 67, 72];
  protected override ready2() {
    const r = new Rng(this.lot.seed ^ 0x71e); this.tune = Array.from({ length: 5 }, () => r.int(0, 4)); this.dusty();
    this.spots('tone').forEach((s, i) => this.deed({ key: `tone${i}`, at: { ...s, y: s.y + 1.1 }, reach: 2.4, label: 'Strike the crystal', fn: () => this.strike(i) }));
    this.deed({ key: 'middle', at: { x: 0, y: this.ground(0, 0) + 1.2, z: 0 }, reach: 2.8, label: () => (this.has('sung') ? 'Listen to the tall crystal' : 'Ask the tall crystal for its tune'), when: () => !this.play.length, fn: () => { this.at = 0; if (!this.round) this.round = 3; this.play = this.tune.slice(0, this.has('sung') ? 5 : this.round).map((n, i) => ({ n, t: 0.4 + i * 0.62 })); if (!this.has('sung')) this.c.say('Listen, then play it back', 'Each of the five stones round it has one note.'); } });
  }
  private sound(n: number) { const s = this.spot('tone', n)!, near = clamp(1.2 - Math.hypot(this.me.x - s.x, this.me.z - s.z) / 60, 0.1, 1); this.c.audio.chime(Crystals.NOTES[n]!, near, 1.6); this.ring.push({ x: s.x, y: s.y + 1.4 + n * 0.35, z: s.z, t: 1 }); this.puffs?.burst(0, 8, s.x, s.y + 1.6, s.z, 0, 1.6, 0, 1.6); }
  private strike(n: number) {
    this.sound(n); const c = this.c; if (!this.round || this.has('sung') || this.play.length) return;
    if (this.tune[this.at] !== n) { this.at = 0; c.audio.deny(); c.say('That was not the next note', 'Ask the tall crystal to play it again.', true); return; }
    if (++this.at < this.round) return; this.at = 0;
    if (++this.round <= 5) { this.play = this.tune.slice(0, this.round).map((q, i) => ({ n: q, t: 1.3 + i * 0.6 })); c.say('It answers with one more', `${this.round} notes this time.`); return; }
    this.done('sung'); this.play = [0, 1, 2, 3, 4, 3, 4].map((q, i) => ({ n: q, t: 0.6 + i * 0.16 })); c.audio.discover(); c.pack.add('lumen', 2); c.say('The whole forest rings', 'Lumen crystal ×2. They fell out of the tall one, politely, at your feet.');
  }
  override tick(dt: number) { super.tick(dt); for (const p of this.play) { p.t -= dt; if (p.t <= 0) this.sound(p.n); } if (this.play.length) this.play = this.play.filter((p) => p.t > 0); for (const q of this.ring) q.t -= dt * 0.9; if (this.ring.length) this.ring = this.ring.filter((q) => q.t > 0); if (this.far < 70 && (this.hum -= dt) < 0) { this.hum = 5 + Math.random() * 6; this.c.audio.drone(45, 0.35 * (1 - this.far / 80), 6); } }
  protected override twinkle(g: Parameters<OpenTwinkle>[0]) { for (const q of this.ring) g.add(q.x, q.y, q.z, 5 * (1.3 - q.t), 0.5 * q.t, 0.9 * q.t, 1.4 * q.t); }
}
type OpenTwinkle = (g: import('../../render/stationkit').Glints, k: number) => void;

/** Whatever has its own shape of ground: feet and wheels go by it, and so does the eye. */
export abstract class Raised extends Wonder {
  protected relief: Relief | null = null;
  protected raise(r: Relief, cell: number) { this.relief = r; const it = swell(this.seat, this.body, this.ground, r, cell), on = () => { const n = it.next(); if (!n.done) { this.soon(on); return; } const m = new THREE.Mesh(n.value, this.body.earth!); m.position.copy(this.seat.origin); m.receiveShadow = m.castShadow = true; this.body.group.add(m); this.bin.push(n.value, { dispose: () => this.body.group.remove(m) }); }; this.later(on); }
  private rise(p: V3) { if (!this.relief) return 0; this.seat.local(p, a); return Math.hypot(a.x, a.z) > this.relief.R ? 0 : this.relief.h(a.x, a.z); }
  override floor(p: V3) { const h = this.rise(p), f = super.floor(p); if (h < 0.02) return f; return Math.max(f, this.body.heightAt(b.copy(p).normalize()) + h); }
  override blocked(p: V3) { const h = this.rise(p); return (h > 0.02 && p.length() - this.body.def.radius < this.body.heightAt(b.copy(p).normalize()) + h - 0.05) || super.blocked(p); }
}
/** Sand of one size, all the same shape, which hums when enough of it moves at once. Run down the steep side. */
export class Dunes extends Raised {
  private loud = 0; private wait = 0; private was = V(); private box: Box | null = null; private map: Map3 = (p, out) => this.seat.global(p.x, p.y, p.z, out);
  protected override ready2() {
    const c = this.c; this.dusty(); const r = new Rng(this.lot.seed ^ 5), an = r.range(0, 6), x = Math.sin(an) * 20, z = Math.cos(an) * 20; const chest = () => { this.box = new Box(c.world, this.body.lit, this.group, 'chest', { at: [x, this.ground(x, z) + this.relief!.h(x, z), z], turn: an, seed: this.lot.seed + 1, tier: this.lot.tier, open: this.has('box'), done: () => this.done('box'), name: 'Buried chest' }); this.bin.push({ dispose: () => this.box?.dispose() }); }; if (this.has('sang')) chest(); this.dig = chest;
    this.spots('horn').forEach((s, i) => this.deed({ key: `horn${i}`, at: { ...s, y: s.y + 1.6 }, reach: 2.6, label: 'Put your ear to the horn', fn: () => { c.audio.drone(38 + i * 5, 0.9, 5); c.say('A low note, from under the sand', this.has('sang') ? 'It sounds content.' : 'It gets louder when something runs down the steep side of a dune.'); } }));
  }
  private dig: () => void = () => {};
  constructor(lot: Lot, body: PlanetBody, c: Ctx, host: Host) { super(lot, body, c, host); this.raise(duneField(lot.seed), 2.6); }
  override tick(dt: number) {
    super.tick(dt); const c = this.c; this.box?.update(dt, c); if (this.far > 100 || !this.relief || !c.feet || dt <= 0) return;
    const h = this.relief.h(this.me.x, this.me.z), was = this.relief.h(this.was.x, this.was.z), v = Math.hypot(this.me.x - this.was.x, this.me.z - this.was.z) / dt, down = (was - h) / dt, low = this.me.y - this.ground(this.me.x, this.me.z) - h < 0.8, on = low && down > 0.7 && v > 1.5 && v < 60; this.was.copy(this.me);
    this.loud = clamp(this.loud + dt * (on ? 0.42 : -0.12), 0, 1); this.wait -= dt;
    if (on && this.wait < 0) { this.wait = 0.55; c.audio.drone(33 + Math.round(this.loud * 12), 0.35 + this.loud * 0.65, 1.6); this.puffs?.burst(5, 5, this.me.x, this.me.y + 0.1, this.me.z, 0, 0.7, 0, 1.6, 0.9); if (this.loud > 0.5) c.shake(0.08); }
    if (this.loud >= 1 && !this.has('sang')) { this.done('sang'); c.audio.drone(45, 1, 7); c.audio.discover(); this.dig(); c.say('The whole field is singing', 'Something has come up out of the sand near the middle.'); }
  }
  override acts(f: V3): Act[] { return [...super.acts(f), ...(this.box?.acts?.(this.map) ?? [])]; }
  get humming() { return this.loud; }
}
/** Waves that froze as they broke, and what was riding them. */
export class Waves extends Wonder {
  protected override ready2() {
    const c = this.c; this.dusty(); this.spots('chip').forEach((s, i) => this.deed({ key: `chip${i}`, at: { ...s, y: s.y + 1 }, reach: 2.6, label: 'Chip the ice away', hold: 2.2, when: () => !this.has(`chip${i}`), fn: () => { this.done(`chip${i}`); c.audio.crack(1, true, 1); this.puffs?.burst(2, 26, s.x, s.y + 1, s.z, 0, 2.4, 1, 3); const n = this.spots('chip').filter((_, j) => this.has(`chip${j}`)).length; if (n < 3) c.say(n === 1 ? 'A crack runs up the hull' : 'One more should do it', 'There is a small ship in the wave.'); else { c.audio.discover(); c.loot(this.lot, 'wreck', 4, 'The surfer’s hold'); c.say('The canopy is open', 'The seat is empty and the heater is still on. There is a towel.'); } } }));
  }
}

/** Something the size of a street, going round and round. One may get on. */
export class Harvester extends Wonder {
  readonly rig = new THREE.Group(); private hull = new Solids(); private drum: THREE.Mesh | null = null; private at = 0; private dir = 1; private roll = V(); private driver: Soul | null = null; private spray = 0; private turned = 0; private tilt = new THREE.Quaternion(); private rode = 0; private pace = 1;
  protected override ready2() {
    const m = openMaterial(this.body.lit, this.u, { value: new THREE.Vector4(...this.cover.rgb, this.cover.k * 0.5) }); this.bin.push(m); const k = crawlerKit(this.yard); const y2 = CRAWLER;
    k.bake((x, y, z, nx, _ny, nz, o) => { const lit = z > 14 ? Math.max(0, nz) * 0.4 : y > y2.deck ? 0.05 : 0.014; o[0] = lit; o[1] = lit * 0.8; o[2] = lit * 0.55 + nx * 0; void x; });
    const g = this.whole(k); this.mesh(g, this.rig, m); this.drum = this.mesh(this.whole(drumKit()), this.rig, m); this.drum.position.set(0, 1.6, y2.hz + 3.4); this.group.add(this.rig); this.at = (hash32(this.lot.seed, 3) % 628) / 100; this.dusty(); const S = this.hull, { hx, hz, deck } = y2, put = (x: number, z: number, a2: number, c: number, y0: number, y1: number, top = false) => S.box({ x, z, r: 0, hx: a2, hz: c, y0, y1, top });
    for (const e of [-1, 1]) for (const v of [-1, 1]) put(e * (hx - 0.6), v * (hz - 5.4), 1.35, 4.6, -1, 3.4); put(0, 0, hx * 0.8, hz * 0.9, 3.1, deck - 0.4); S.slab({ x: 0, z: 0, r: 0, hx: hx * 0.86, hz: hz * 0.94, y: deck }); S.lid({ x: 0, z: 0, r: 0, hx: hx * 0.8, hz: hz * 0.9, y: 3.2 }); put(0, hz * 0.62, 3, 2.5, deck - 0.2, deck + 3.2, true); for (const e of [-1, 1]) { for (const v of [-0.55, -0.12]) put(e * 2.9, v * hz, 1.5, 1.5, deck - 0.2, deck + 4.3); put(e * hx * 0.85, 0, 0.08, hz * 0.94, deck, deck + 1.05); } put(0, 0, 0.8, 0.8, deck - 0.2, deck + 6); put(0, hz + 2, 4.6, 3.2, -0.5, 3.2); put(0, -hz * 0.84, 3.5, 1.3, deck - 0.2, deck + 2);
    this.lamps.push({ x: 0, y: this.ground(0, 0), z: 0, c: [1, 0.86, 0.66], p: 16, r: 19, far: true }); this.lights();
    this.driver = this.add({ pos: V(), seed: hash32(this.lot.seed, 8), cast: 5, pose: 'stand', curious: false });
    const lad = { x: 0, y: 0, z: 0 }, top = { x: 0, y: 0, z: 0 }, man = { x: 0, y: 0, z: 0 }, c = this.c; this.pts = [[lad, V(hx * 0.8 + 1.1, 1.2, -4)], [top, V(hx * 0.8 - 1, deck + 0.9, -4)], [man, V(1.8, deck + 1, 2.6)]];
    this.deed({ key: 'up', at: lad, reach: 2.8, label: 'Climb aboard', fn: () => this.put(hx * 0.8 - 1.4, deck + 0.1, -4) }); this.deed({ key: 'down', at: top, reach: 1.5, label: 'Climb down', fn: () => this.put(hx * 0.8 + 2.4, 0.4, -4) });
    const drv = this.driver, who = { name: `Unit ${hash32(this.lot.seed, 2) % 900}`, title: `Minds ${this.lot.name}`, at: null }, open = (line: string) => { c.audio.blip(); this.say(who, line, [{ label: 'Where is it going?', pick: () => open('Round. It has been round eleven thousand times. I am told the twelfth thousand is where it gets interesting.') }, { label: 'What does it do?', pick: () => open('Eats dust, keeps one part in a hundred million, and gives the rest back. I have known people like that.') }, { label: 'Can I help?', note: this.has('drum') ? 'You already have' : 'Something is caught in the drum', off: this.has('drum') ? 'There is nothing to do just now' : undefined, pick: () => { this.jam = true; this.pace = 0; open('There is a rock in the drum. I have stopped her for you. Down the ladder and round to the front. She will not start while you are in the way. She has manners.'); } }, { label: 'Can it go faster?', pick: () => { this.fast = this.fast > 0 ? 0 : 45; open(this.fast > 0 ? 'It can. It does not like to. Hold on to something.' : 'Back to a walk, then. She will be relieved.'); } }]); };
    this.deed({ key: 'man', at: man, reach: 3, label: 'Talk to the minder', when: () => drv.hp > 0, fn: () => open('Welcome aboard. Mind the edge. It is the only part of the job with a view.') });
    const nose = { x: 0, y: 0, z: 0 }; this.pts.push([nose, V(0, 1.2, hz + 6.4)]); this.deed({ key: 'drum', at: nose, reach: 4.2, label: 'Lever the rock out of the drum', hold: 2.6, when: () => this.jam, fn: () => { this.jam = false; this.pace = 1; this.done('drum'); c.audio.crack(1, false, 1.2); c.deals.earn(110); c.pack.add('titanium', 2); c.say('The drum is clear', '110 credits, Titanium ×2. The rock was mostly titanium.'); } });
  }
  private jam = false; private fast = 0; private pts: [{ x: number; y: number; z: number }, V3][] = [];
  private put(x: number, y: number, z: number) { const w = this.c.walker; if (!w) return; a.set(x, y, z).applyQuaternion(this.rig.quaternion).add(this.rig.position); this.seat.global(a.x, a.y, a.z, w.pos); w.vel.set(0, 0, 0); this.c.audio.rap('metal', 0.8, 1); }
  /** From the patch to the machine's own axes. */
  private own(p: V3, out: V3) { return this.seat.local(p, out).sub(this.rig.position).applyQuaternion(q1.copy(this.rig.quaternion).invert()); }
  override tick(dt: number) {
    super.tick(dt); if (!this.up || !this.drum) return; const R = CRAWLER.path, g = this.rig, w = this.c.walker, c = this.c, aboard = !!w && !!c.feet && !c.room && this.own(c.feet, a).y > CRAWLER.deck - 0.5 && Math.abs(a.x) < CRAWLER.hx && Math.abs(a.z) < CRAWLER.hz && a.y < CRAWLER.deck + 5, was = aboard ? a.clone() : null;
    this.fast = Math.max(0, this.fast - dt); const v = CRAWLER.pace * (this.fast > 0 ? 4.5 : 1) * this.pace; this.roll.x += (v - this.roll.x) * damp(0.8, dt); const s = this.roll.x; this.at += (s * dt / R) * this.dir; const x = Math.sin(this.at) * R, z = Math.cos(this.at) * R, face = this.at + Math.PI / 2, f = V(Math.sin(face), 0, Math.cos(face)), r = V(f.z, 0, -f.x), H = (u: number, k: number) => this.ground(Math.round((x + r.x * u + f.x * k) * 2) / 2, Math.round((z + r.z * u + f.z * k) * 2) / 2), A = H(-6, 9), B = H(6, 9), C = H(-6, -9), D = H(6, -9), y = Math.max((A + B + C + D) / 4, H(0, 0) - 1.4);
    const nose = V(f.x * 18, (A + B - C - D) / 2, f.z * 18).normalize(), side = V(r.x * 12, (B + D - A - C) / 2, r.z * 12).normalize(), up = V().crossVectors(nose, side).normalize(); if (up.y < 0) up.negate(); const rx = V().crossVectors(up, nose).normalize(); this.tilt.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rx, up, nose)); if (!this.turned) { g.quaternion.copy(this.tilt); g.position.set(x, y, z); this.turned = 1; } g.quaternion.slerp(this.tilt, damp(1.6, dt)); g.position.set(x, lerp(g.position.y, y, damp(2, dt)), z); this.drum.rotation.x += s * dt * 1.1;
    // Whoever stands on it goes where it goes.
    if (was && w) { a.copy(was).applyQuaternion(g.quaternion).add(g.position); this.seat.global(a.x, a.y, a.z, w.pos); this.rode += dt; if (this.rode > 60 && !this.has('rode')) { this.done('rode'); c.deals.earn(20); c.say('You have been aboard for a minute', 'That counts as a shift. 20 credits.'); } }
    for (const [at, l] of this.pts) { a.copy(l).applyQuaternion(g.quaternion).add(g.position); at.x = a.x; at.y = a.y; at.z = a.z; } if (this.driver) { this.driver.pos.set(1.8, CRAWLER.deck, 2.6).applyQuaternion(g.quaternion).add(g.position); a.copy(this.me).sub(this.driver.pos).setY(0); if (a.lengthSq() < 60) this.driver.face.copy(a.normalize()); else this.driver.face.copy(f); }
    const L = this.mine[0]; if (L) { a.set(0, 5, CRAWLER.hz + 11).applyQuaternion(g.quaternion).add(g.position); this.seat.global(a.x, a.y, a.z, L.pos); }
    this.spray += dt * s; if (this.spray > 0.3 && this.far < 320) { this.spray = 0; const P = this.puffs; if (P) { a.set((Math.random() - 0.5) * 8, 1, CRAWLER.hz + 3.4).applyQuaternion(g.quaternion).add(g.position); P.burst(5, 2, a.x, a.y, a.z, -f.x, 1, -f.z, 1.6, 1.8); a.set((Math.random() - 0.5) * 10, 0.5, -CRAWLER.hz).applyQuaternion(g.quaternion).add(g.position); P.burst(5, 2, a.x, a.y, a.z, -f.x * 2, 1.4, -f.z * 2, 1.8, 2.6); } }
    if (this.far < 200 && (this.rumble -= dt) < 0) { this.rumble = 1.4; const d = V().copy(this.me).sub(g.position).length(); if (d < 90) c.audio.rumble(0.35, 1 - d / 95, 'thud'); }
  }
  private rumble = 1;
  protected override twinkle(g: Parameters<OpenTwinkle>[0], k: number) { if (!this.drum) return; const put = (x: number, y: number, z: number, s: number, r: number, G: number, b2: number, bl = 0) => { a.set(x, y, z).applyQuaternion(this.rig.quaternion).add(this.rig.position); g.add(a.x, a.y, a.z, s, r * k, G * k, b2 * k, bl); }; for (const e of [-1, 1]) put(e * 3.4, 6.4, CRAWLER.hz * 0.93, 4, 3, 2.6, 2); put(2, CRAWLER.deck + 8.2, CRAWLER.hz * 0.5, 2.6, 4, 0.8, 0.3, 1.3); }
  /** The yard stands still; the rest is asked in the machine's own axes. */
  override collide(p: V3, r: number) { super.collide(p, r); if (!this.drum) return; this.own(p, a); const y = a.y, to = this.hull.shove(a.x, y, a.z, r); if (to) { a.set(to[0], y, to[1]).applyQuaternion(this.rig.quaternion).add(this.rig.position); this.seat.global(a.x, a.y, a.z, p); } }
  override floor(p: V3) { const f = super.floor(p); if (!this.drum) return f; this.own(p, a); const h = this.hull.floor(a.x, a.y, a.z); if (h === -Infinity) return f; a.y = h; a.applyQuaternion(this.rig.quaternion).add(this.rig.position); return Math.max(f, a.y + this.site.h); }
  override ceiling(p: V3) { const f = super.ceiling(p); if (!this.drum) return f; this.own(p, a); const h = this.hull.ceiling(a.x, a.y, a.z); return h === Infinity ? f : Math.min(f, h + this.rig.position.y + this.site.h); }
  override blocked(p: V3) { if (super.blocked(p)) return true; if (!this.drum) return false; this.own(p, a); return this.hull.inside(a.x, a.y, a.z); }
}

/** A tin with a seat in it, on its way. The rail does the work; the jets at the end see to it that there is somebody left to climb out. */
class Pod implements Mount {
  readonly carried = true;
  readonly id = 'pod'; readonly name = 'Pod'; readonly pos = V(); readonly v = V(); on = false; private look = { yaw: 0, pitch: 0.12 }; private burn = 0; private t = 0; private peak = 0; private from = V(); private rail = -1; readonly fwd = V(0, 0, 1); landed = false; private still = 0;
  constructor(private p: Driver, readonly mesh: THREE.Object3D) {}
  get speed() { return this.rail >= 0 ? this.p.railSpeed(this.rail) : this.v.length(); }
  taken(by: boolean) { this.on = by; if (by) { this.rail = 0; this.landed = false; this.t = 0; this.peak = 0; this.still = 0; this.look.yaw = 0; } else this.p.empty(this); }
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    this.t += dt; this.look.yaw -= k.yaw; this.look.pitch = clamp(this.look.pitch - k.pitch, -0.9, 0.9); const P = this.p, R = P.body.def.radius, up = V().copy(this.pos).normalize();
    if (this.rail >= 0) { // On the rail: two seconds of thinking about it, then not.
      if (this.t < 2) { this.rail = 0; P.at(0, this.pos, this.fwd); if (Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2)) c.audio.blip(); return; }
      if (this.t - dt < 2) { c.audio.machine('beam', 1, 2); c.audio.boom(1.2, 0.8); }
      const s = P.railSpeed(this.rail); this.rail = Math.min(1, this.rail + (s * dt) / P.long); P.at(this.rail, this.pos, this.fwd); c.shake(0.12 + this.rail * 0.35); if (this.rail >= 1) { this.rail = -1; this.v.copy(this.fwd).multiplyScalar(P.railSpeed(1)); this.from.copy(this.pos); c.audio.boom(2, 1); c.shake(0.6); } return;
    }
    if (this.landed) { this.still += dt; return; }
    const g = P.body.def.gravity; this.v.addScaledVector(up, -g * dt); const side = V().crossVectors(this.v, up).normalize(); this.v.addScaledVector(side, -k.turn * 5 * dt);
    const h = this.pos.length() - R, bed = Math.max(on.floor(this.pos), P.body.heightAt(b.copy(this.pos).normalize())), down = -this.v.dot(up), room = h - bed - 0.6; this.peak = Math.max(this.peak, room);
    // Brakes: as late as is decent. Space is for people who would rather have some left over.
    const need = down > 0 ? (down * down) / (2 * Math.max(0.5, room)) : 0, across = V().copy(this.v).addScaledVector(up, down), lit = down > 0 && (need > 24 || room < 60 && down > 4) || k.lift > 0; if (lit) { const push = k.lift > 0 && !(need > 24) ? g + 6 : Math.min(60, need + g + 3); this.v.addScaledVector(up, push * dt); } const slow = across.length(), left = room / Math.max(5, down); if (slow > 1 && left < 4.5 && down > 0) this.v.addScaledVector(across.divideScalar(slow), -Math.min(slow, (slow / Math.max(0.9, left)) * dt * 1.2));
    this.burn += ((lit ? 1 : 0) - this.burn) * damp(10, dt); c.audio.jet(this.burn > 0.3); this.pos.addScaledVector(this.v, dt); if (this.v.lengthSq() > 4) this.fwd.lerp(b.copy(this.v).normalize(), damp(4, dt)).normalize(); if (lit) P.exhaust(this.pos, this.burn);
    if (this.pos.length() - R <= bed + 0.55) { this.pos.setLength(R + bed + 0.05); c.audio.jet(false); c.audio.crash(Math.min(9, Math.max(2, down)), 1); c.shake(0.6); this.landed = true; this.v.set(0, 0, 0); this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize(); P.arrived(this.from.distanceTo(this.pos), this.t - 2, this.peak); }
  }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) { const up = V().copy(this.pos).normalize(), f = V().copy(this.fwd).addScaledVector(up, -this.fwd.dot(up) * 0.6).normalize().applyAxisAngle(up, this.look.yaw), r = V().crossVectors(f, up).normalize(); f.applyAxisAngle(r, -this.look.pitch); const mid = V().copy(this.pos).addScaledVector(up, 1.4), eye = V(); let d = this.rail >= 0 ? lerp(2.7, 6, Math.min(1, this.rail * 5)) : 8.5; for (; d > 1.6; d -= 0.6) { eye.copy(mid).addScaledVector(f, -d).addScaledVector(up, 0.8); if (!on.blocked(eye) || this.rail >= 0) break; } const low = this.p.body.def.radius + this.p.body.heightAt(b.copy(eye).normalize()) + 0.6; if (eye.length() < low) eye.setLength(low); lookQuat(V().copy(mid).addScaledVector(f, 12).sub(eye), up, quat); pos.copy(eye).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  fov() { return 66 + Math.min(16, this.speed * 0.09); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { lookQuat(this.fwd, V().copy(this.pos).normalize(), quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.sit = 1; return false; }
  off(on: Footing) { const up = V().copy(this.pos).normalize(), r = V().crossVectors(this.fwd, up).normalize(), p = V().copy(this.pos).addScaledVector(r, 1.9); on.setHeight(p, Math.max(on.floor(p), this.p.body.heightAt(b.copy(p).normalize())) + 0.05); return p; }
  stuck() { return this.landed || this.t < 2 ? null : 'Not until it lands'; }
  prompts(): [string, string][] { return this.landed ? [['E', 'Climb out']] : this.rail >= 0 ? [] : [['A D', 'Steer'], ['Space', 'Jets']]; }
  gauges(): Gauges | null { return null; }
}
/** Two hundred metres of rail that has forgotten it was ever switched off. */
export class Driver extends Wonder {
  readonly long = RAIL.to - RAIL.from; private pod: Pod | null = null; private craft: THREE.Mesh | null = null; private crates: { m: THREE.Mesh; v: V3; p: V3; t: number; mark: number; k: number }[] = []; private geo: THREE.BufferGeometry | null = null; private flash = -1; private race = 0;
  /** Fast enough to go a long way, whatever the pull here is: about seven hundred metres, nothing to do with real ballistics. */
  railSpeed(t: number) { return 6 + Math.sqrt(Math.max(0, t)) * Math.sqrt((this.body.def.gravity * 720) / 0.87) * 0.94; }
  private hAt(z: number) { let t = 0; for (let i = -2; i <= 2; i++) t += this.ground(0, clamp(z + i * 14, RAIL.from, RAIL.to)); return Math.max(t / 5, this.ground(0, z) - 0.8) + RAIL.height(z); }
  at(t: number, pos: V3, fwd: V3) { const z = lerp(RAIL.from + 1.6, RAIL.to, t), h = this.hAt(z) + 0.3; this.seat.global(0, h, z, pos); this.seat.dirGlobal(b.set(0, this.hAt(z + 2) - this.hAt(z - 2), 4).normalize(), fwd); this.flash = z; }
  protected override ready2() {
    const c = this.c, d = this.spot('desk'), s = this.spot('pod'); this.dusty(); this.craft = this.mesh(this.whole(podKit({ L: this.look })), this.body.group, this.many()); this.pod = new Pod(this, this.craft); this.home();
    if (s) this.deed({ key: 'pod', at: { ...s, y: s.y + 0.9 }, reach: 2.6, label: 'Climb into the pod', when: () => !this.pod!.on && this.waiting, fn: () => { if (c.ride(this.pod!)) c.announce('Launch in two seconds', 'A and D steer. Space fires the jets early', 3); } });
    if (d) { this.deed({ key: 'crate', at: { ...d, y: d.y + 1 }, reach: 2, label: () => (this.waiting ? `Fling a crate at ${Math.round(this.power * 100)}% charge` : 'Call the pod back'), fn: () => (this.waiting ? this.fling() : (this.home(), c.audio.machine('wake', 1, 1), c.say('The pod is back in the breech', 'It knows the way.'))) }); }
    this.person(this.folk('talk', 0), 'minder', 'Says they are the caretaker', ['It was built to throw ore into orbit. Then they moved the orbit.', 'Nobody has told it to stop. I certainly am not going to.'], [['Is it safe?', 'The pod has jets. It fires them before the ground. It has only ever been wrong about where the ground was once, and that was a hill.'], ['Can I fling something?', 'Crates, from the desk. There is a ring of lamps out on the plain, and the charge swings. All of it, no more, and you will hit the ring. If you hit it I will find you something nice.'], ['Can I go?', 'I was hoping you would ask. I have been and I cannot stop talking about it.']]);
  }
  private get waiting() { return !!this.craft && !this.pod!.on && this.craft.position.distanceTo(this.seat.global(0, this.hAt(RAIL.from + 1.6), RAIL.from + 1.6, V())) < 4; }
  private home() { const p = this.pod!; this.at(0, p.pos, p.fwd); this.flash = -1; this.pose(); }
  private pose() { const p = this.pod!, m = this.craft!, up = b.copy(p.pos).normalize().clone(), r = V().crossVectors(up, p.fwd).normalize(), u = V().crossVectors(p.fwd, r); m.position.copy(p.pos); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, p.fwd)); }
  empty(_p: Pod) { this.c.audio.jet(false); }
  exhaust(p: V3, k: number) { this.seat.local(p, a); for (let i = 0; i < 2; i++) this.puffs?.put(4, a.x + (Math.random() - 0.5), a.y - 0.4, a.z + (Math.random() - 0.5), 0, -9 * k, 0, 0.9, 0.5); }
  arrived(d: number, t: number, peak: number) { const c = this.c, best = Math.round(d); this.done('flown'); c.say(`${best} metres in ${t.toFixed(1)} seconds`, `${Math.round(peak)} metres up at the top. Press E to climb out.`); if (!this.has('paid')) { this.done('paid'); c.deals.earn(80); c.pack.add('fuelcan', 1); c.audio.discover(); } }
  /** Where a crate comes down at full charge: the ring was put there afterwards, which is the easy way round. */
  private ring: V3 | null = null;
  private get target(): V3 {
    if (this.ring) return this.ring; const p = V(), f = V(), up = V(), R = this.body.def.radius, g = this.body.def.gravity; this.at(1, p, f); f.multiplyScalar(this.railSpeed(1)); this.flash = -1;
    for (let i = 0; i < 2400; i++) { up.copy(p).normalize(); f.addScaledVector(up, -g / 60); p.addScaledVector(f, 1 / 60); if (i % 4 === 0 && p.length() - R < this.body.heightAt(up.copy(p).normalize())) break; }
    this.seat.local(p, f); return (this.ring = f.clone());
  }
  /** The charge comes and goes; all of it is what the ring was put out for. */
  get power() { return 1 + 0.08 * Math.sin(this.race * 1.2); }
  private fling() {
    const c = this.c; if (this.crates.length > 5) { const o = this.crates.shift()!; this.body.group.remove(o.m); } if (!this.geo) { const k = podKit({ L: this.look }); this.geo = this.whole(k); this.bin.push(this.geo); }
    const m = new THREE.Mesh(this.geo, this.craft!.material as THREE.Material); m.scale.setScalar(0.55); m.castShadow = true; this.body.group.add(m); this.crates.push({ m, v: V(), p: V(), t: -1.2, mark: 0, k: this.power }); c.audio.machine('wind', 1, 1.2);
  }
  override tick(dt: number) {
    super.tick(dt); const c = this.c, R = this.body.def.radius, g = this.body.def.gravity; if (this.pod && this.pod.on) this.pose(); this.race += dt; this.flash = this.pod?.on && this.pod.speed ? this.flash : -1;
    for (const q of this.crates) { if (q.mark === 9) continue; q.t += dt; if (q.t < 0) { this.at(0, q.p, b); } else if (q.mark === 0) { if (q.t - dt < 0) c.audio.machine('beam', 1, 1.6); const f = V(), s = this.railSpeed(q.t < 0 ? 0 : clamp(q.v.x, 0, 1)); q.v.x = Math.min(1, q.v.x + (s * dt) / this.long); this.at(q.v.x, q.p, f); if (q.v.x >= 1) { q.mark = 1; q.v.copy(f).multiplyScalar(this.railSpeed(1) * q.k); c.audio.boom(1.6, 1); } } else { const up = V().copy(q.p).normalize(); q.v.addScaledVector(up, -g * dt); q.p.addScaledVector(q.v, dt); if (q.p.length() - R < this.body.heightAt(up.copy(q.p).normalize()) + 0.4) { q.mark = 9; this.landedCrate(q.p); } } q.m.position.copy(q.p); q.m.rotation.x += dt * (q.mark === 1 ? 3 : 0); }
  }
  private landedCrate(p: V3) { const c = this.c; this.seat.local(p, a); const T = this.target, d = Math.hypot(a.x - T.x, a.z - T.z), x = a.x, z = a.z, y = a.y; this.puffs?.burst(5, 20, x, y, z, 0, 5, 0, 5, 3); c.audio.boom(1, 0.4); const hit = d < 26; c.say(hit ? 'Inside the ring' : `${Math.round(d)} metres from the ring`, hit ? (this.has('ring') ? 'The caretaker applauds.' : 'The caretaker applauds, and pays 90 credits.') : 'It was put out for a throw at 100% charge.'); if (hit && !this.has('ring')) { this.done('ring'); c.deals.earn(90); c.pack.add('coil', 1); c.audio.discover(); } }
  protected override twinkle(g: Parameters<OpenTwinkle>[0], k: number) { if (!this.up) return; const T = this.target; for (let i = 0; i < 12; i++) { const an = (i / 12) * 6.283, x = T.x + Math.sin(an) * 26, z = T.z + Math.cos(an) * 26; g.add(x, this.ground(Math.round(x), Math.round(z)) + 0.8, z, 2.2, 0.5 * k, 2.4 * k, 1 * k, 2 + i / 12); } if (this.pod?.on && this.flash > -900) { const h = this.hAt(this.flash) + 1; g.add(0, h, this.flash, 9, 0.6, 1.6, 3); } }
  override acts(f: V3): Act[] { const l = super.acts(f), p = this.pod; if (p && p.landed && !p.on && this.c.feet && this.c.feet.distanceTo(p.pos) < 3.4) l.push({ key: `${this.lot.id}/again`, pos: p.pos.clone(), reach: 3.4, label: 'Send the pod home', do: () => { this.home(); p.landed = false; this.c.audio.machine('wake', 1, 1); this.c.say('The pod has gone back to the rail', 'You will have to walk.'); } }); return l; }
  /** Nobody throws the rail away while somebody is still in the air. */
  get busy() { return !!this.pod?.on; }
  override collide(p: V3, r: number) { if (this.pod?.on) return; super.collide(p, r); }
  override dispose() { if (this.pod?.on) this.c.dismount(); for (const q of this.crates) this.body.group.remove(q.m); if (this.craft) this.body.group.remove(this.craft); super.dispose(); }
}
export const wonder = (l: Lot, body: PlanetBody, c: Ctx, h: Host): LotPlace => { const K = { icerig: IceRig, tubes: Tubes, landing: Landing, crystals: Crystals, dunes: Dunes, waves: Waves, harvester: Harvester, driver: Driver }[l.kind as 'icerig']; return new K(l, body, c, h); };
