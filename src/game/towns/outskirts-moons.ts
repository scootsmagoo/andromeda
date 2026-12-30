import * as THREE from 'three';
import { damp } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { MOUTHS, bowl, course, inside, lips } from '../../render/outskirts-moon';
import type { PlanetBody } from '../../render/planet';
import { Plume, type Vent } from '../../render/plume';
import type { Lot } from '../../universe/outskirts';
import type { Ctx } from '../field';
import { spoutAt } from '../places/geyser';
import { V } from '../places/open';
import { nameOf, type Host, type LotPlace } from './outskirts-lot';
import { Raised, Wonder } from './outskirts-wonders';

type V3 = THREE.Vector3;
type Glow = import('../../render/stationkit').Glints;
const a = V(), b = V();
const secs = (t: number) => `${t.toFixed(1)} seconds`;

/** Pillars and hoops, thirty metres to the bound. Through the first hoop and the clock is running; fall off and it goes on running. */
export class Leap extends Wonder {
  private C: ReturnType<typeof course>; private at = 0; private clock = -1; private idle = 0;
  constructor(lot: Lot, body: PlanetBody, c: Ctx, host: Host) { super(lot, body, c, host); this.C = course(lot.seed, body.def.gravity, this.ground); }
  protected override ready2() {
    const c = this.c, C = this.C; this.dusty();
    this.person(this.folk('talk', 0), 'crew', 'Shift foreman', ['Up the small steps, on to the big plate, and then it is only a matter of deciding to.', 'You will be in the air for a while. Bring something to think about.', 'Everybody lets go of the ground a little too early. It is very human of them.'],
      [['What is this?', 'There were nine of us and one deck of cards, and somebody had eaten the queen. So we built this.'], ['How do I do it?', 'Run, jump, and stay pointed at the hoop. In order, all of them, and mind that you come down on the next plate. The clock starts at the first hoop.'], ['Who holds the record?', `${nameOf(this.lot.seed ^ 5)}, ${C.crew} seconds. Weighed less than her boots. Went home in the spring.`]]);
    const s = this.spot('board'); if (s) this.deed({ key: 'board', at: { ...s, y: s.y + 1.5 }, reach: 2.8, label: 'Read the times', fn: () => { c.audio.blip(); const me = this.best(); c.read(this.lot.name, `The crew’s best time is ${C.crew} seconds.\n\n${me ? `Yours is ${secs(me)}.` : 'You have no time yet.'}\n\n${C.hoops.length} hoops, in order. The clock starts at the first one.`); } });
  }
  /** Kept as a word like everything else that a place remembers, so that an old game knows it too. */
  private best(): number { let t = 0; for (const w of this.host.errands.words(this.lot.id)) if (w.startsWith('t:')) { const n = +w.slice(2) / 10; if (!t || n < t) t = n; } return t; }
  override tick(dt: number) {
    super.tick(dt); const c = this.c, C = this.C, h = C.hoops[this.at]; if (!this.up || !h || !c.feet || c.riding || this.far > 110) { if (this.clock >= 0 && this.far > 110) this.stop('You left the course'); return; }
    if (this.clock >= 0) { this.clock += dt; this.idle += dt; if (this.idle > 45) { this.stop('No hoop for 45 seconds'); return; } }
    // Anybody may go back to the first hoop and begin again.
    const near = (q: { x: number; y: number; z: number }) => Math.hypot(this.me.x - q.x, this.me.y + 0.9 - q.y, this.me.z - q.z) < 2.75, first = C.hoops[0]!;
    if (this.at > 1 && near(first)) this.at = 0; else if (!near(h)) return;
    if (this.at === 0) { this.clock = 0; c.say('The clock is running', `${C.hoops.length - 1} hoops to go. The crew’s best is ${C.crew} seconds.`); }
    this.at++; this.idle = 0; c.audio.chime(57 + [0, 2, 4, 7, 9][this.at % 5]! + 12 * Math.min(2, Math.floor(this.at / 5)), 1, 0.7); this.puffs?.burst(0, 14, h.x, h.y, h.z, 0, 0.5, 0, 3, 1.4);
    if (this.at < C.hoops.length) return;
    const t = this.clock, was = this.best(), beat = t <= C.crew; this.at = 0; this.clock = -1; if (!was || t < was) this.done(`t:${Math.round(t * 10)}`); c.audio.discover();
    const pay = (this.has('done') ? 0 : 60) + (beat && !this.has('record') ? 160 : 0); if (pay) c.deals.earn(pay); this.done('done'); if (beat && !this.has('record')) { this.done('record'); c.pack.add('lumen', 1); }
    c.say(secs(t), beat ? `Faster than the crew’s ${C.crew}.${pay ? ` ${pay} credits${pay >= 160 ? ', Lumen crystal ×1' : ''}.` : ''}` : `The crew’s best is ${C.crew} seconds.${pay ? ` ${pay} credits for finishing.` : ''}`);
  }
  private stop(why: string) { this.at = 0; this.clock = -1; this.c.say('The clock has stopped', `${why}. Go through the first hoop to start again.`, true); }
  get busy() { return this.clock >= 0; }
  protected override twinkle(g: Glow, k: number) { const h = this.C.hoops[this.at]; if (!this.up || !h) return; const n = this.at + 1 < this.C.hoops.length ? this.C.hoops[this.at + 1]! : null, put = (q: typeof h, r: number, G: number, B: number, s: number) => { for (let i = 0; i < 14; i++) { const e = (i / 14) * 6.2832 + this.t * 0.8, u = Math.cos(e) * 2.4; g.add(q.x + Math.cos(q.r) * u, q.y + Math.sin(e) * 2.4, q.z - Math.sin(q.r) * u, s, r * k, G * k, B * k); } }; put(h, 2.6, 1.5, 0.35, 1.5); if (n) put(n, 0.3, 0.6, 1, 0.8); }
}

/** A crack with a sea under it. The big one goes off to a timetable, and takes along whoever is standing on it. Near the top there are stars of ice to be caught. */
export class Jets extends Raised {
  private mouths: (Vent & { muttered: number; roared: number })[] = []; private plume: Plume | null = null; private flung = 0; private high = 0; private stars: { x: number; y: number; z: number; n: number }[] = []; private told = false; private fell = 0;
  constructor(lot: Lot, body: PlanetBody, c: Ctx, host: Host) { super(lot, body, c, host); this.raise(lips(lot.seed), 1.9); }
  /** Metres a second somebody leaves at. Fifteen, on nearly nothing, is a very long way up. */
  private get kick() { return Math.min(17, Math.sqrt(2 * this.body.def.gravity * 82)); }
  protected override ready2() {
    const c = this.c, g = this.body.def.gravity, r = new Rng(this.lot.seed ^ 0x57a); this.dusty();
    this.spots('mouth').forEach((s, m) => { const t = spoutAt(this.lot.seed, m, c.time); this.mouths.push({ x: MOUTHS[m]!, y: s.y + 0.3, z: s.z, speed: Math.sqrt(2 * g * (m ? r.range(28, 46) : 105)), wide: m ? 0.5 : 1.1, from: t.from, last: t.last, muttered: 0, roared: t.from }); });
    this.plume = new Plume(c.world, this.body, this.seat.origin, this.seat.quat, this.mouths, { tint: [0.86, 0.94, 1], air: false }); this.bin.push(this.plume);
    const m = this.mouths[0]!, H = (this.kick * this.kick) / (2 * g); for (let n = 0; n < 7; n++) { const e = r.range(0, 6.28), q = n < 2 ? 0.8 : r.range(2, 6.5); this.stars.push({ n, x: m.x + Math.cos(e) * q, y: m.y + H * (0.3 + 0.105 * n), z: m.z + Math.sin(e) * q }); }
    this.person(this.folk('talk', 0), 'crew', 'Keeper of the gauge', ['Two hundred seconds of every hour this moon leaks. I write down when.', 'If your feet begin to hum, that is not music. You are standing on it.'], [['Is it safe to stand on?', 'It is a soft push that goes on for a long time. Coming down is slower than you fear. Use the jetpack for the last of it.'], ['What are the stars up there?', 'Water that froze before it had made up its mind what shape to be. They hang about near the top. People go up and collect them, and I pretend not to have written it down.'], ['What is under the ice?', 'An ocean. No light at all, and warm at the bottom. I like to think there is somebody down there writing down when it stops.']]);
    const s = this.spot('gauge'); if (s) this.deed({ key: 'gauge', at: { ...s, y: s.y + 1.3 }, reach: 2.4, label: () => { const q = spoutAt(this.lot.seed, 0, c.time); return `The big jet: ${Math.max(1, Math.round(q.from + q.every - c.time))} seconds`; }, fn: () => { c.audio.blip(); if (!this.had('log')) { this.have('log'); c.deals.earn(15); c.say('Reading written down', '15 credits for helping with the log.'); } } });
  }
  override tick(dt: number) {
    super.tick(dt); const c = this.c, t = c.time; if (!this.plume) return; this.plume.update(t); if (this.far > 700) return;
    for (const [i, m] of this.mouths.entries()) {
      const q = spoutAt(this.lot.seed, i, t), to = q.from + q.every - t, d = Math.hypot(this.me.x - m.x, this.me.z - m.z), loud = c.room ? 0 : (i ? 0.5 : 1) / (1 + d / (i ? 12 : 26)); m.from = q.from; m.last = q.last;
      if (to < 3 && m.muttered !== q.from) { m.muttered = q.from; c.audio.spout(0, loud); if (!i && d < 14) c.shake(0.12); }
      // No air to hear it by: it comes up through the boots.
      if (m.roared !== q.from) { m.roared = q.from; if (t - q.from < 1) { c.audio.spout(1, loud); if (!i && d < 60) c.shake(0.5 * loud); } }
      const w = c.walker; if (t - q.from > m.last * 0.7 || c.room || !w || !c.feet || c.riding || d > (i ? 1.2 : 2.2) || this.me.y - m.y > 4 || this.flung > 0) continue;
      const v = i ? this.kick * 0.62 : this.kick, up = b.copy(w.pos).normalize(); w.vel.multiplyScalar(0.3).addScaledVector(up, v); w.grounded = false; w.fuel = 1; this.flung = 3; this.high = 0; this.fell = 0; c.shake(0.7); c.audio.whoosh(1);
      if (!this.told) { this.told = true; c.say('The jet has thrown you up', 'Steer towards the stars of ice. Hold Space to use the jetpack before you land.'); }
    }
    this.flung -= dt; const w = c.walker; if (!w || !c.feet || c.riding) return;
    if (!w.grounded) { this.high = Math.max(this.high, this.me.y); this.fell = Math.max(this.fell * 0.95, -w.vel.dot(b.copy(w.pos).normalize())); } else { if (this.flung < 2 && this.fell > 14.5) { c.hurt((this.fell - 13.5) * 3); c.shake(0.4); } this.fell = 0; }
    for (const s of this.stars) if (!this.has(`s${s.n}`) && Math.hypot(this.me.x - s.x, this.me.y + 0.9 - s.y, this.me.z - s.z) < 3.1) {
      this.done(`s${s.n}`); c.pack.add('frost', 2); c.audio.chime(72 + s.n * 2, 1, 1.4); this.puffs?.burst(2, 20, s.x, s.y, s.z, 0, 0.5, 0, 3); const n = this.stars.filter((q) => this.has(`s${q.n}`)).length;
      if (n < this.stars.length) c.say(`Star of ice ${n} of ${this.stars.length}`, 'Frost ×2'); else { this.done('caught'); c.audio.discover(); c.pack.add('lumen', 3); c.deals.earn(120); c.say('You have caught every star', 'Lumen crystal ×3 and 120 credits, from somebody who has been keeping count.'); }
    }
  }
  protected override twinkle(g: Glow, k: number) { for (const s of this.stars) if (!this.has(`s${s.n}`)) { const f = 0.8 + 0.2 * Math.sin(this.t * 3 + s.n); g.add(s.x, s.y, s.z, 5 * f, 1.4 * k, 2.4 * k, 3.4 * k); for (let i = 0; i < 6; i++) { const e = i * 1.0472 + this.t * 0.5 + s.n; g.add(s.x + Math.cos(e) * 0.75, s.y + Math.sin(e) * 0.75, s.z, 1.3, 0.8 * k, 1.5 * k, 2.2 * k); } } }
}

/** A hole that was not there last year. What is in it is one of three things. */
export class Strike extends Raised {
  private ball: THREE.Mesh | null = null; private at = V(); private v = V(); private spin = new THREE.Quaternion(); private hum = 2; private smoke = 0;
  constructor(lot: Lot, body: PlanetBody, c: Ctx, host: Host) { super(lot, body, c, host); this.raise(bowl(lot.seed), 2.2); }
  private get what() { return inside(this.lot.seed); }
  private bed(x: number, z: number) { return this.ground(x, z) + (this.relief?.h(x, z) ?? 0); }
  protected override ready2() {
    const c = this.c, s = this.spot('core')!, L = this.lot; this.dusty();
    if (this.what === 'stone') {
      this.fires.push({ x: 0, y: s.y + 1.9, z: 0, size: 0, smoke: 0.12 });
      this.deed({ key: 'core', at: { x: 0, y: s.y + 1.3, z: 0 }, reach: 3.7, label: () => (this.has('core') ? 'Cut off another piece' : 'Cut a piece off the meteorite'), hold: 3, when: () => !this.had('cut'), fn: () => { this.have('cut'); const first = !this.has('core'), r = new Rng(hash32(L.seed, this.day)); this.done('core'); c.pack.add('titanium', first ? 4 : 2); if (first) c.pack.add('lumen', 1); if (r.chance(first ? 1 : 0.35)) c.pack.add('gold', 2); c.audio.crack(1, false, 1.2); c.audio.discover(); this.puffs?.burst(0, 40, 0, s.y + 1.6, 1.4, 0, 3, 2, 4); c.say(first ? 'Star metal' : 'Another piece', first ? 'Titanium ×4, Gold ×2, Lumen crystal ×1. It is still warm.' : 'It is cooling. There will be more to cut tomorrow.'); } });
    }
    if (this.what === 'probe') this.deed({ key: 'core', at: { x: s.x, y: s.y + 1.2, z: s.z }, reach: 2.9, label: () => (this.has('core') ? 'Listen to the probe' : 'Open the probe’s panel'), hold: 2, fn: () => {
      const first = !this.has('core'); this.done('core'); c.audio.machine('wake', 1, 1.5); let n = 0; if (first) { for (const q of c.around(9000)) if (!c.has(q, 'seen')) { c.done(q, 'seen'); n++; } c.pack.add('chart', 1); c.audio.discover(); }
      const r = new Rng(L.seed ^ 0x9b), yr = r.int(210, 900); c.read('What the probe remembers', `Launched ${yr} years ago. Battery: 1%. It has been at 1% for ${yr - 40} years.\n\nIts last nine thousand messages are all the same: "Arrived. It is beautiful. Please advise."\n\nThere is one line from the other end, received after the crash: "Well done. Rest now."`); if (first) c.say(n ? `${n === 1 ? 'One place' : `${n} places`} marked` : 'Survey chart ×1', n ? 'It mapped everything within nine kilometres on its way down. Survey chart ×1.' : 'It had already mapped the ground round here.');
    } });
    if (this.what === 'ball') {
      const g = new THREE.SphereGeometry(1.15, 40, 28), m = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.12, metalness: 0.85 }), q = this.ball = this.mesh(g, undefined, m); void q; this.bin.push(m); const mark = new THREE.Mesh(new THREE.TorusGeometry(1.13, 0.035, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.5, 2.2) })); this.ball.add(mark); this.bin.push(mark.geometry, mark.material as THREE.Material); this.at.set(0, this.bed(0, 0) + 1.15, 0); this.ball.position.copy(this.at);
      const at = this.at; this.deed({ key: 'core', at, reach: 3, label: () => (this.has('core') ? 'Put your hand on it' : 'Touch the sphere'), hold: 1, fn: () => { const first = !this.has('core'); this.done('core'); c.audio.chime(64, 1, 3); c.audio.chime(71, 0.8, 3); this.v.x += (at.x - this.me.x) * 1.6; this.v.z += (at.z - this.me.z) * 1.6; if (first) { c.pack.add('lumen', 2); c.audio.discover(); c.say('It has noticed you', 'It rolls after you inside the crater. Lumen crystal ×2 was lying under it.'); } else c.say('It is warm', 'Whatever it is waiting for, it does not mind the company.'); } });
    }
  }
  override tick(dt: number) {
    super.tick(dt); const c = this.c, B = this.ball; if (!B || this.far > 260) return;
    if ((this.hum -= dt) < 0 && this.far < 60) { this.hum = 4 + Math.random() * 5; c.audio.drone(50, 0.3 * (1 - this.far / 70), 5); }
    // Downhill by itself, and after whoever is about, as far as the wall will let it.
    const p = this.at, e = 0.6, gx = (this.bed(p.x + e, p.z) - this.bed(p.x - e, p.z)) / (2 * e), gz = (this.bed(p.x, p.z + e) - this.bed(p.x, p.z - e)) / (2 * e), k = this.body.def.gravity; this.v.x -= gx * k * dt; this.v.z -= gz * k * dt;
    if (this.has('core') && c.feet && !c.riding) { a.copy(this.me).sub(p).setY(0); const d = a.length(); if (d < 26 && d > 4) { a.multiplyScalar(1 / d); this.v.x += a.x * 2.6 * dt * (1 + 2 * Math.hypot(gx, gz)); this.v.z += a.z * 2.6 * dt * (1 + 2 * Math.hypot(gx, gz)); } }
    const slow = damp(0.45, dt), sp = Math.hypot(this.v.x, this.v.z); this.v.x -= this.v.x * slow; this.v.z -= this.v.z * slow; if (sp > 6) this.v.multiplyScalar(6 / sp); if (sp < 0.01) return;
    p.x += this.v.x * dt; p.z += this.v.z * dt; p.y = this.bed(p.x, p.z) + 1.15; a.set(this.v.z, 0, -this.v.x).normalize(); this.spin.setFromAxisAngle(a, (sp * dt) / 1.15); B.quaternion.premultiply(this.spin); B.position.copy(p);
    if ((this.smoke -= dt * sp) < 0) { this.smoke = 2; this.puffs?.burst(5, 1, p.x, p.y - 1, p.z, 0, 0.3, 0, 0.5, 0.6); }
  }
  /** It is as solid as it looks, and gives way a little. */
  override collide(p: V3, r: number) { super.collide(p, r); if (!this.ball) return; this.seat.local(p, a); const dx = a.x - this.at.x, dz = a.z - this.at.z, d = Math.hypot(dx, dz), R = r + 1.1; if (d >= R || a.y > this.at.y + 1 || a.y < this.at.y - 3.2) return; const n = d > 0.01 ? d : 1, y = a.y; this.v.x -= (dx / n) * (R - d) * 1.4; this.v.z -= (dz / n) * (R - d) * 1.4; this.seat.global(this.at.x + ((d > 0.01 ? dx : 1) / n) * R, y, this.at.z + (dz / n) * R, p); }
  override blocked(p: V3) { if (super.blocked(p)) return true; if (!this.ball) return false; this.seat.local(p, a); return a.distanceToSquared(this.at) < 1.25; }
  override dispose() { super.dispose(); this.ball = null; }
}
export const moonful = (l: Lot, body: PlanetBody, c: Ctx, h: Host): LotPlace | null => (l.kind === 'leap' ? new Leap(l, body, c, h) : l.kind === 'jets' ? new Jets(l, body, c, h) : l.kind === 'strike' ? new Strike(l, body, c, h) : null);

