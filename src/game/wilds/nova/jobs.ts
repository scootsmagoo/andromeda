import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Shot } from '../../../render/ordnance';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import { HOOP, LAMP, LAMP_AT, LEGS, R, WORTH, adrift, arches, at, type Arch, type Job } from './plan';
import { BOATS, BUS, CLUB, CRUMB, CSS, DOT, HERD, LARK, PELLS, TOW } from './words';
import { BLUE, CLUB_N, GOLD, V, WARM, type Isle, type Sight, type V3 } from './bits';
import type { Nova } from './index';

const a = V(), b = V(), d = V(), e = V(), UP = V(0, 1, 0), q0 = new THREE.Quaternion();
/** One call for help. Points are in the star's own axes. */
export interface Task {
  readonly id: Job; /** Where to go for it. */ readonly at: V3; /** The same, for the screen. */ readonly mark: V3; /** The player is in the middle of it. */ busy: boolean; readonly bare?: boolean;
  /** `dt` is 0 while nobody has asked yet: only what there is to see. */ update(dt: number, open: boolean): void; goal(): { title: string; step: string } | null; sights(l: Sight[]): void; /** As if it had been done long ago. */ over(): void; /** Has something in tow. */ readonly tied?: boolean; /** They were pulled out of it, and will be back. */ again?(): void;
  act?(): { label: string; do(): void } | null; prompts?(): [string, string][]; foes?(): readonly Foe[]; struck?(id: string, n: number, at: V3, shot: Shot, mine: boolean): void; steer?(dt: number, i: FlightInput, f: Flight): boolean; camera?(p: V3, q: THREE.Quaternion, dt: number): number | null; push?(p: V3, v: V3, out: V3): V3; limit?(): number; dispose?(): void;
}
const c0 = (n: Nova) => n.c.me.radius * 0.8;
/** A line with a belly in it. */
function rope(n: Nova, p: V3, q: V3, wide: number, k: number, slack: number) { const L = p.distanceTo(q); let was = a.copy(p); for (let i = 1; i <= 10; i++) { const u = i / 10; b.copy(p).lerp(q, u); b.addScaledVector(d.copy(b).normalize(), -slack * L * 4 * u * (1 - u)); n.glints.line(was, b, wide * (1.1 - u), GOLD, k); was = a.copy(b); } }

// ---------------------------------------------------------------- lifeboats, on a string
interface Pod { p: V3; v: V3; /** Loose, on the line, going in by itself, or in. */ how: 'loose' | 'tied' | 'in' | 'done'; mine: boolean; q: THREE.Quaternion; spin: V3; t: number }
export class Loose implements Task {
  readonly id = 'boats'; readonly at = V(); readonly mark = V(); busy = false; readonly pods: Pod[]; private tail: Pod[] = []; private way: V3[] = []; private t = 0; private took = 0; private thrown = false; private caught = 0; private out = 0; private marks = Array.from({ length: 7 }, () => V());
  constructor(private n: Nova) { const r = new Rng(n.c.spot.seed ^ 77); this.pods = adrift(n.c.spot.seed).map((p) => ({ p, v: V(r.range(-9, 9), r.range(-9, 9), r.range(-9, 9)), how: 'loose', mine: false, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(0, 6), r.range(0, 6), 0)), spin: V(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), t: 0 })); this.at.copy(this.pods[3]!.p); }
  get tied() { return this.tail.length > 0; }
  over() { this.pods.forEach((p, i) => { p.how = 'done'; this.n.pods.hide(i); }); }
  update(dt: number, open: boolean) {
    const n = this.n, c = n.c, me = n.me, left = this.pods.filter((p) => p.how === 'loose'); if (n.c.has('boats')) return;
    if (open) { const near = this.pods.some((p) => p.how !== 'done' && p.p.distanceTo(me) < 7000); this.busy = (near && !(n.tasks.tow.busy && !this.tail.length)) || this.tail.length > 0; if (this.busy) this.t += dt; }
    // The way the ship has come, for them to follow.
    if (!this.way.length || this.way[0]!.distanceTo(me) > 24) { this.way.unshift(me.clone()); if (this.way.length > 60) this.way.pop(); }
    let nearest = Infinity; this.pods.forEach((p, i) => {
      if (p.how === 'done') return; p.t += dt; if (p.how === 'loose') { p.p.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.exp(-dt * 0.05)); p.q.multiply(q0.setFromAxisAngle(p.spin, dt * 0.5)); const g = p.p.distanceTo(me); /* They throw the line as far as they can, and pull. */ if (open && g < 900 && p.t > 3) p.p.addScaledVector(a.copy(me).sub(p.p).divideScalar(g), Math.min(g, 170 * dt)); if (g < nearest) { nearest = p.p.distanceTo(me); this.at.copy(p.p); }
        if (open && c.flying && p.p.distanceTo(me) < 260 + c.me.radius && p.t > 2) { p.how = 'tied'; p.mine = true; this.tail.push(p); n.noise.tied(this.caught++); c.shake(0.12); n.shout(DOT.replace('Dot Marrable, harbour', 'Lifeboat 3'), BOATS.first, 'line'); }
      } else if (p.how === 'tied') { const k = this.tail.indexOf(p), want = 4 + (k + 1) * 3.2, i0 = Math.min(Math.floor(want), this.way.length - 1), q = this.way[i0]!, r = this.way[Math.min(i0 + 1, this.way.length - 1)]!; b.copy(q).lerp(r, want - Math.floor(want)); d.copy(p.p); p.p.lerp(b, damp(5, dt)); d.subVectors(p.p, d); if (d.lengthSq() > 0.05) { lookQuat(d.normalize(), UP, q0); p.q.slerp(q0, damp(3, dt)); } }
      else { const to = a.copy(n.ferry).sub(p.p), far = to.length(); if (far < 120) { p.how = 'done'; n.pods.hide(i); if (p.mine) { n.noise.tied(5 + this.took); c.audio.scoop(); } this.took++; return; } p.p.addScaledVector(to.divideScalar(far), Math.min(1, dt * (p.mine ? 620 : 900) / far) * far); lookQuat(to, UP, q0); p.q.slerp(q0, damp(4, dt)); n.glints.glare(b.copy(p.p).addScaledVector(to, -14), 40, BLUE, 1.2); }
      n.pods.put(i, p.p, p.q, 1.5); n.pods.look(i, p.how === 'loose' ? 0 : 1, 1, i * 0.13, p.how === 'loose' ? 0.4 : 0.2); const blink = (n.clock * 1.1 + i * 0.3) % 1 < 0.14 ? 1 : 0; n.glints.glare(a.set(0, 17, 0).applyQuaternion(p.q).add(p.p), 60, p.how === 'loose' ? [1, 0.3, 0.15] : [0.5, 1, 0.6], 0.5 + 4 * blink); if (p.how === 'loose' && p.p.distanceTo(me) < 2600) n.glints.ring(p.p, d.copy(n.eye).sub(p.p).normalize(), 200, 2.4, GOLD, 0.9, 26, n.clock * 0.5, 3);
    });
    if (this.tail.length) { let p0 = a.copy(me).addScaledVector(d.copy(n.vel).normalize(), -c.me.radius * 0.8); for (const p of this.tail) { const z = V().copy(p0); n.glints.line(z, p.p, 0.8, GOLD, 1.4); p0 = p.p; } }
    if (!dt) return;
    // In at the ferry's door, one after another.
    if (this.tail.length && me.distanceTo(n.ferry) < 1300 && (this.out -= dt) < 0) { this.out = 0.4; const p = this.tail.shift()!; p.how = 'in'; }
    if (this.tail.length >= 3 && !this.thrown && n.throwFlare(me)) this.thrown = true;
    if (n.scorched && this.tail.length) { for (const p of this.tail.splice(-2)) { p.how = 'loose'; p.t = 0; p.mine = false; p.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(160).addScaledVector(n.vel, 0.2); } n.shout('Lifeboat 5', BOATS.hit, 'hit'); }
    // Whoever is not fetched in good time is fetched by somebody else.
    if (this.t > 120 && left.length) { this.t -= 16; const p = left.sort((x, y) => y.p.distanceTo(me) - x.p.distanceTo(me))[0]!; p.how = 'in'; p.mine = false; n.shout(DOT, BOATS.others, 'others'); }
    if (this.pods.every((p) => p.how === 'done')) { this.busy = false; const mine = this.pods.filter((p) => p.mine).length; n.finish('boats', mine); c.say(`${mine} of 7 lifeboats brought in by you`, mine < 7 ? 'The ferry fetched the rest' : 'All of them'); n.wait(2, () => n.shout(DOT, BOATS.done)); }
  }
  limit() { const n = this.n, g = this.at.distanceTo(n.me); return g < 2600 && this.pods.some((p) => p.how === 'loose') ? 340 + Math.max(0, g - 500) * 0.25 : 1e9; }
  goal() { const n = this.tail.length, left = this.pods.filter((p) => p.how === 'loose').length; return !this.busy ? null : { title: 'Lifeboats adrift', step: left ? `Fly close to a lifeboat to take it in tow${n ? `. ${n} on your line` : ''}` : 'Bring them to the ferry' }; }
  sights(l: Sight[]) { if (!this.busy) return; let far = Infinity, k = -1; this.pods.forEach((p, i) => { if (p.how === 'loose') { const g = p.p.distanceTo(this.n.me); if (g < far) { far = g; k = i; } } }); this.pods.forEach((p, i) => { if (p.how === 'loose') l.push({ key: `wild:nova-pod${i}`, pos: this.n.world(p.p, this.marks[i]), label: i === k ? 'Lifeboat' : '', css: '#ffab6b', edge: i === k }); }); if (this.tail.length) l.push({ key: 'wild:nova-ferry', pos: this.n.world(this.n.ferry, this.mark), label: 'Ferry', sub: 'Fly past its door', css: '#8fffb0', edge: k < 0 || this.tail.length > 3 }); }
  again() { for (const p of this.tail.splice(0)) { p.how = 'loose'; p.t = 0; } }
}

// ---------------------------------------------------------------- a town on a cable
const PULL = 6200, CLAMPS = 3;
export class Tow implements Task {
  readonly id = 'tow'; readonly at = V(); readonly mark = V(); busy = false; private t: Isle; private clamps: Foe[]; private where: V3[] = []; private stage: 'clamps' | 'hook' | 'pull' | 'gone' = 'clamps'; private clock = 0; private k = 0; private blown = -1; private late = false; private sore = V(); private none: readonly Foe[] = []; private marks = [V(), V(), V()]; private look = 0; /** Of the cable going tight. */ private film = 0; private back = 0;
  get bare() { return this.film > 0 || this.look > 0; }
  constructor(private n: Nova) {
    this.t = n.isles[1]!; this.at.copy(this.t.p); const out = this.t.p.clone().normalize(); this.sore.copy(out); for (let i = 0; i < CLAMPS; i++) { const w = ((i * 2 + 0.5) / 6) * TAU; this.where.push(V(Math.cos(w) * 250, -88, Math.sin(w) * 250).applyQuaternion(this.t.q).add(this.t.p)); }
    this.clamps = this.where.map((p, i) => ({ id: `wild:nova-clamp${i}`, name: 'Jammed clamp', kind: 'Holds the town down', pos: n.world(p), vel: V(), radius: 34, side: 77, hull: 90, hullMax: 90, shield: 0, shieldMax: 0, hostile: true }));
  }
  over() { this.stage = 'gone'; for (const f of this.clamps) f.hull = 0; }
  foes() { return this.busy && this.stage === 'clamps' ? this.clamps : this.none; }
  struck(id: string, n: number, _p: V3, _s: Shot, _m: boolean) {
    const i = this.clamps.findIndex((f) => f.id === id), f = this.clamps[i]; if (!f || f.hull <= 0) return; f.hull = Math.max(0, f.hull - n); if (f.hull > 0) return; const N = this.n, left = this.clamps.filter((q) => q.hull > 0).length; N.c.ord.blast(f.pos, V(), 38, 1); N.noise.thud(0.9); N.c.shake(0.3); N.shout(CRUMB, TOW.clamp[CLAMPS - 1 - left]!, `clamp${left}`); if (!left) { this.stage = 'hook'; this.t.hurt = 0.35; }
  }
  update(dt: number, open: boolean) {
    const n = this.n, t = this.t, me = n.me; if (n.c.has('tow') && this.stage !== 'gone') return; if (open) { const far = me.distanceTo(t.p); this.busy = this.stage === 'pull' || (far < 6500 && !n.tasks.boats.tied); if (this.busy) this.clock += dt; }
    const G = n.glints; if (this.stage === 'clamps') this.where.forEach((p, i) => { if (this.clamps[i]!.hull > 0) G.glare(p, 46, [1, 0.18, 0.1], 0.8 + 0.8 * Math.sin(n.clock * 9 + i)); });
    // The ground under it swells while they are at it.
    if (open && this.stage !== 'gone' && !n.flare && this.busy) { const u = n.star.u.uSore.value; u.set(this.sore.x, this.sore.y, this.sore.z, Math.min(1.5, 0.3 + this.clock * 0.02 + this.k)); }
    if (this.blown >= 0) this.burst(dt); if (!dt) return; if (this.film > 0) { this.film += dt; if (this.film > 4.5 || (this.film > 0.4 && n.c.input.held('Space'))) this.film = 0; }
    if (this.stage === 'hook' || this.stage === 'clamps') { if (this.clock > 130) this.help(); }
    this.back = 0; if (this.stage === 'pull') { this.back = n.c.flying && n.c.input.held('KeyX') ? 1 : 0; n.c.input.eat('KeyX');
      // On a cable: nothing until it is taut, and then a great deal of town.
      e.copy(me).sub(t.p); const L = e.length(), rest = 760; e.divideScalar(Math.max(L, 1)); const pull = Math.max(0, L - rest); t.v.addScaledVector(e, Math.min(pull * 2.1, 900) * dt); t.v.multiplyScalar(Math.exp(-dt * 0.55)); if (this.late) t.v.addScaledVector(a.copy(t.p).normalize(), 130 * dt); t.p.addScaledVector(t.v, dt); const r0 = HOOP + LEGS, r = t.p.length(); if (r < r0) t.p.setLength(r0);
      a.set(0, 168, 0).applyQuaternion(t.q).add(t.p); rope(n, V().copy(a), V().copy(me).addScaledVector(d.copy(a).sub(me).normalize(), c0(n)), 3.2, 1.3, pull > 20 ? 0.002 : 0.05); this.k = clamp((r - r0) / PULL, 0, 1); t.burn = 0.12 * (0.5 + 0.5 * Math.sin(n.clock * 21) * Math.sin(n.clock * 7)) * smoothstep(0.3, 0.9, this.k); this.at.copy(t.p); if (this.clock > 120 && !this.late) { this.late = true; n.shout(DOT, TOW.late); }
      if (this.k > 0.55 && this.blown < 0) this.blown = 0; if (this.k >= 1) this.free();
    }
  }
  /** Where the town stood, a minute ago. */
  private burst(dt: number) {
    const n = this.n, l = n.star.loops[0]!; if (!this.blown) { l.wild = false; l.a.copy(this.sore).addScaledVector(a.set(0, 1, 0), 0.27).normalize(); l.b.copy(this.sore).addScaledVector(a, -0.27).normalize(); l.fat = 560; l.heat = 1.25; l.open = 0; l.life = 0.05; n.noise.flare(); n.noise.roar(); n.c.shake(1); this.look = 0.001; n.wait(2.4, () => n.shout(CRUMB, TOW.away)); }
    const t = (this.blown += dt); l.life = clamp(t / 1.4, 0, 1) * (t > 9 ? clamp(1 - (t - 9) / 4, 0, 1) : 1); l.high = 10.6e3 * (1 - Math.exp(-t * 1.5)) + 500 * t; l.open = t > 9 ? clamp((t - 9) / 4, 0, 1) : 0; const u = n.star.u.uSore.value; if (!n.flare) u.w = Math.max(0, 1.6 - t * 0.2); if (t > 13) { this.blown = -2; l.wild = true; n.star.born(l); }
    n.stilts.look(1, 0, 0, 0.3, 0.9); if (this.look > 0) { this.look += dt; if (this.look > 4.4 || (this.look > 0.4 && n.c.input.held('Space'))) this.look = 0; }
  }
  private help() { this.stage = 'pull'; this.late = true; this.t.how = 'towed'; for (const f of this.clamps) f.hull = 0; this.n.shout(DOT, TOW.late); this.n.noise.taut(); }
  private free() { const n = this.n, t = this.t; this.stage = 'gone'; this.busy = false; t.how = 'going'; t.t = 0; t.from.copy(t.p); n.noise.horn(1); const w = this.late ? 2 : this.clock < 85 ? 5 : 4; n.finish('tow', w); n.c.say('Toast is clear', this.late ? 'With some help from the tugs' : `In ${Math.round(this.clock)} seconds`); n.wait(4.5, () => n.shout(CRUMB, TOW.done)); }
  act() { if (this.stage !== 'hook' || this.n.me.distanceTo(this.t.p) > 1100) return null; return { label: 'Hook on to the town', do: () => { this.stage = 'pull'; this.film = 0.001; this.t.how = 'towed'; this.n.noise.taut(); this.n.c.shake(0.3); this.n.shout(CRUMB, TOW.pull); } }; }
  limit() { return this.stage === 'pull' ? 75 + 75 * this.k : this.n.me.distanceTo(this.t.p) < 1800 ? 420 : 1e9; }
  /** Looking back at it over the town, for as long as it takes to go up. */
  camera(p: V3, q: THREE.Quaternion) {
    if (this.film > 0) { const n = this.n, t = this.t, k = this.film / 4.5; a.copy(t.p).normalize(); d.crossVectors(a, UP).normalize(); b.copy(t.p).addScaledVector(a, 950 + 750 * k).addScaledVector(d, 620 - 260 * k).addScaledVector(UP, 330); n.world(b, p); n.world(b.copy(t.p).addScaledVector(a, 60), e); lookQuat(e.sub(p).normalize(), n.dir(UP, V()), q); return 62; }
    if (this.back > 0) { const n = this.n; a.copy(n.me).normalize(); b.copy(n.me).addScaledVector(a, 46).addScaledVector(UP, 13); n.world(b, p); n.world(b.copy(this.t.p), e); lookQuat(e.sub(p).normalize(), n.dir(UP, V()), q); return 66; }
    if (this.look <= 0) return null; const n = this.n, t = this.t, k = this.look / 4.4; a.copy(t.p).normalize(); d.crossVectors(a, UP).normalize(); b.copy(t.p).addScaledVector(a, 950 - 150 * k).addScaledVector(d, 1250).addScaledVector(UP, 560 + 200 * k); n.world(b, p); n.world(b.copy(t.p).lerp(this.sore.clone().multiplyScalar(R + 5200), 0.2), e); lookQuat(e.sub(p).normalize(), n.dir(a, V()), q); return 74; }
  prompts(): [string, string][] { return this.look > 0 || this.film > 0 ? [['Space', 'Skip']] : this.stage === 'pull' ? [['Shift', 'Boost to pull harder'], ['X', 'Look back']] : []; }
  goal() { if (!this.busy) return null; return { title: 'Toast is stuck', step: this.stage === 'clamps' ? 'Shoot the red clamps under the town' : this.stage === 'hook' ? 'Fly up to the town and hook on' : 'Pull it away from the star' }; }
  sights(l: Sight[]) { if (!this.busy) return; if (this.stage === 'clamps') this.clamps.forEach((f, i) => { if (f.hull > 0) l.push({ key: `wild:nova-cl${i}`, pos: this.marks[i]!.copy(f.pos), label: 'Clamp', css: '#ff6a4a', edge: true }); }); else if (this.stage === 'hook') l.push({ key: 'wild:nova-toast', pos: this.n.world(this.t.p, this.mark), label: 'Toast', css: '#ffd08a', edge: true }); else if (this.stage === 'pull') l.push({ key: 'wild:nova-out', pos: this.n.world(a.copy(this.sore).multiplyScalar(HOOP + LEGS + PULL + 1500), this.mark), label: 'Out of reach of it', sub: `${Math.max(0, (PULL * (1 - this.k)) / 1000).toFixed(1)} km to go`, css: '#8fffb0', edge: true }); }
}

// ---------------------------------------------------------------- the rowing club
interface Member { p: V3; v: V3; f: V3; go: number; in: number; mine: boolean; hail: number }
export class Herd implements Task {
  readonly id = 'herd'; readonly at = V(); readonly mark = V(); busy = false; readonly all: Member[]; readonly gate: V3; private line = V(); private t = 0; private n_ = 0; private marks = Array.from({ length: CLUB_N }, () => V());
  constructor(private n: Nova) { const r = new Rng(n.c.spot.seed ^ 0xc1ab); this.gate = at(-0.66, 31.5e3, 900); this.all = Array.from({ length: CLUB_N }, (_, i) => ({ p: at(-0.9 + r.range(-0.07, 0.07), 20.6e3 + r.range(-500, 1600), 500 + r.range(-700, 900)), v: V(), f: V(-1, 0, 0), go: 0, in: 0, mine: false, hail: i })); this.at.copy(this.all[0]!.p); this.line.copy(this.gate).sub(this.at).normalize(); }
  over() { for (let i = 0; i < CLUB_N; i++) { this.all[i]!.in = 1; } }
  update(dt: number, open: boolean) {
    const n = this.n, me = n.me, c = n.c, done = c.has('herd'), speed = n.vel.length(); let left = 0, nearest = Infinity; if (open) { this.busy = this.all.some((m) => m.in <= 0 && m.p.distanceTo(me) < 7500) || (this.busy && me.distanceTo(this.at) < 15e3); if (this.busy) this.t += dt; }
    this.all.forEach((m, i) => {
      if (m.in > 0) { m.in += dt; if (done || m.in > 9) { a.set(37e3, ((i * 5) % 8 - 3.5) * 380, (i - 3.5) * 620); this.n.placeBoat(i, a, V(1, 0, 0), UP, 0.25); return; } m.v.addScaledVector(b.copy(this.line), 900 * dt); m.p.addScaledVector(m.v, dt); n.placeBoat(i, m.p, m.f, UP, 1.4); return; }
      left++; const g = m.p.distanceTo(me); if (g < nearest) { nearest = g; this.at.copy(m.p); }
      if (dt) {
        // A ship going by close behind is as good as a word in the ear.
        if (c.flying && g < 430 + c.me.radius && speed > 90 && m.go < 5.5) { if (m.go <= 0) { n.noise.toot(i, clamp(1.1 - g / 900, 0.3, 1)); if (this.n_ < HERD.said.length && (this.n_ === 0 || n.clock - m.hail > 6)) { const line = HERD.said[this.n_]!; if (n.clock > this.quiet) { n.shout(CLUB.replace('Commodore Pettifer, ', ''), line); this.quiet = n.clock + 7; this.n_++; } } } m.go = 7.5; m.mine = true; }
        m.go -= dt; b.copy(this.gate).sub(m.p); const far = b.length(); b.divideScalar(Math.max(far, 1)); for (const o of this.all) if (o !== m && o.in <= 0) { d.copy(m.p).sub(o.p); const s = d.length(); if (s < 260 && s > 1) b.addScaledVector(d, (1 - s / 260) * 1.2 / s); } a.copy(m.p).sub(me); if (g < 430 && m.go > 0) b.addScaledVector(a, 0.5 / Math.max(g, 1)); b.normalize();
        const on = m.go > 0; d.copy(b).multiplyScalar(on ? 640 : 16); m.v.lerp(d, damp(on ? 1.6 : 1.1, dt)); m.p.addScaledVector(m.v, dt); /* Nobody looking: round they turn, for one more look. */ d.copy(on ? b : a.copy(m.p).normalize().negate()); m.f.lerp(d, damp(on ? 2.6 : 0.9, dt)).normalize(); if (far < 620) { m.in = 0.01; n.noise.tied(CLUB_N - left); n.glints.glare(m.p, 400, GOLD, 3); }
      }
      n.placeBoat(i, m.p, m.f, UP, m.go > 0 ? 1 : 0.12); if (m.go <= 0 && open && this.busy) n.glints.ring(m.p, d.copy(n.eye).sub(m.p).normalize(), 120, 2, [1, 0.45, 0.3], 1, 20, n.clock, 4);
    });
    if (open || left) { n.glints.ring(this.gate, this.line, 620, 9, [0.45, 1, 0.6], 1.6, 40, n.clock * 0.2, 4); n.glints.ring(a.copy(this.gate).addScaledVector(this.line, -500), this.line, 700, 5, [0.45, 1, 0.6], 0.7, 40, -n.clock * 0.2, 2); }
    if (!dt || done) return; if (this.t > 110 && left) { this.t -= 9; const m = this.all.find((q) => q.in <= 0)!; m.in = 0.01; m.mine = false; m.f.copy(this.line); n.shout(CLUB, HERD.others, 'towed'); }
    if (!left) { this.busy = false; const k = this.all.filter((m) => m.mine).length; n.finish('herd', k); c.say(`${k} of ${CLUB_N} boats seen off by you`, k < CLUB_N ? 'The ferry towed the others' : 'Every one of them'); n.wait(2, () => n.shout(CLUB, HERD.done)); }
  }
  private quiet = 0;
  limit() { return this.n.me.distanceTo(this.at) < 1500 ? 700 : 1e9; }
  goal() { return this.busy ? { title: 'Boats that will not leave', step: 'Fly close past each boat to hurry it to the gate' } : null; }
  sights(l: Sight[]) { if (!this.busy) return; let far = Infinity, k = -1; this.all.forEach((m, i) => { if (m.in <= 0 && m.go <= 0) { const g = m.p.distanceTo(this.n.me); if (g < far) { far = g; k = i; } } }); this.all.forEach((m, i) => { if (m.in <= 0) l.push({ key: `wild:nova-row${i}`, pos: this.n.world(m.p, this.marks[i]), label: m.go > 0 ? '' : i === k ? 'Has stopped to look' : '', css: m.go > 0 ? '#8fffb0' : '#ff9a6a', edge: i === k }); }); l.push({ key: 'wild:nova-gate', pos: this.n.world(this.gate, this.mark), label: 'Gate', css: '#8fffb0', edge: true }); }
}

// ---------------------------------------------------------------- number nine
interface Spit { from: V3; x: number; y: number; t: number; secs: number; done: number; caught: boolean }
const WIDE = 480, TALL = 260, FRONT = 430, SHOTS = 12, CATCH = 190;
export class Bus implements Task {
  readonly id = 'bus'; readonly at = at(1.72, 25.4e3, -600); readonly mark = V(); busy = false; private stage: 'wait' | 'sail' | 'go' | 'done' = 'wait'; private t = 0; private spits: Spit[] = []; private next = 2; private thrown = 0; private caught = 0; private row = 0; private x = 0; private y = 0; private vx = 0; private vy = 0; private open01 = 0; private out = V(); private side = V(); private up = V(); private r: Rng; private p = V(); private q = new THREE.Quaternion(); private tug = 0; private tugAt = V();
  constructor(private n: Nova) { this.out.copy(this.at).normalize(); this.side.crossVectors(UP, this.out).normalize(); this.up.crossVectors(this.out, this.side).normalize(); this.r = new Rng(n.c.spot.seed ^ 0x909); this.p.copy(this.at); lookQuat(this.side, this.up, this.q); }
  get bare() { return this.stage === 'sail'; }
  over() { this.stage = 'done'; }
  again() { if (this.stage === 'sail') this.stage = 'wait'; }
  private plane(x: number, y: number, o: V3, z = FRONT) { return o.copy(this.at).addScaledVector(this.out, -z).addScaledVector(this.side, x).addScaledVector(this.up, y); }
  update(dt: number, open: boolean) {
    const n = this.n, c = n.c, G = n.glints; if (open) this.busy = this.stage === 'sail' || this.stage === 'go' || n.me.distanceTo(this.at) < 6000; this.t += dt;
    if (this.stage === 'done') { a.set(36.6e3, 260, 1000); lookQuat(V(1, 0, 0), UP, q0); n.bus.put(0, a, q0, 1.4); n.bus.look(0, 0.3, 1, 0.3, 0); n.sail.hide(0); return; }
    const sick = this.stage === 'go' ? 0 : 1; d.copy(this.p); if (sick) d.addScaledVector(this.up, 5 * Math.sin(n.clock * 0.9)); n.bus.put(0, d, this.q, 1.4); n.bus.look(0, sick ? 0.1 * (Math.sin(n.clock * 23) > 0.7 ? 1 : 0) : 1, 1, 0.3, 0); const flash = (n.clock % 1) < 0.5 ? 1 : 0; for (const s of [-1, 1]) G.glare(a.copy(this.p).addScaledVector(this.side, -40).addScaledVector(this.up, 16).addScaledVector(this.out, s * 12), 26, [1, 0.5, 0.05], flash * 2.2 * sick);
    // The sail, held out in front of the ship.
    this.open01 += ((this.stage === 'sail' ? 1 : 0) - this.open01) * damp(3, dt); if (this.open01 > 0.02) { a.copy(n.me).addScaledVector(this.out, -52); n.sail.put(0, a, q0.setFromUnitVectors(UP, d.copy(this.out).negate()), 150 * this.open01); n.sail.look(0, 1, 1, 0.2, 0); } else n.sail.hide(0);
    if (this.stage === 'sail' && dt) this.goalie(dt); if (this.stage === 'go') { const k = this.t; this.p.addScaledVector(this.side, dt * (30 + 260 * Math.min(k, 5))).addScaledVector(this.out, dt * 90 * Math.min(k, 6)); G.glare(a.copy(this.p).addScaledVector(this.side, -52), 60, BLUE, 2.4); if (k > 6) { this.stage = 'done'; this.busy = false; const w = Math.round((this.caught / SHOTS) * WORTH.bus); n.finish('bus', w); c.say('Number 9 is away', `You stopped ${this.caught} of ${SHOTS}${this.caught < SHOTS ? '. The ferry stopped the rest' : ''}`); n.wait(2, () => n.shout(LARK, BUS.done)); } }
    if (this.tug > 0) { this.tug -= dt; G.ring(this.tugAt, this.out, 130 * (1.4 - this.tug), 9, [0.4, 0.8, 1], 2.4 * this.tug, 26); G.glare(this.tugAt, 420, [0.4, 0.75, 1], 1.5 * this.tug); }
  }
  private goalie(dt: number) {
    const n = this.n, c = n.c, G = n.glints, r = this.r; if (this.thrown < SHOTS && (this.next -= dt) < 0) { const i = this.thrown++, k = i / SHOTS, far = 120 + 340 * Math.min(1, 0.35 + k); let x = this.x + (r.next() < 0.5 ? -1 : 1) * r.range(far * 0.5, far * 1.25); if (Math.abs(x) > WIDE) x = -Math.sign(x) * r.range(60, WIDE); const y = r.range(-TALL, TALL) * 0.9; this.spits.push({ from: this.at.clone().normalize().addScaledVector(this.side, r.range(-0.55, 0.55)).addScaledVector(this.up, r.range(-0.4, 0.5)).normalize().multiplyScalar(R * 1.02), x, y, t: 0, secs: 3.5 - 1.1 * k, done: 0, caught: false }); this.next = 2.7 - 1.25 * k; n.noise.s.air(300, 1400, 0.5, 0.16, { soft: 0.05 }); }
    for (const s of this.spits) {
      if (s.done) { s.done += dt; const k = s.done / 1.1; if (k > 1) continue; /* Off the sail and away, back where it came from, more or less. */ this.plane(s.x, s.y, a, FRONT + 60); if (s.caught) for (let i = 0; i < 12; i++) { const w = i * 2.4, o = 0.25 + ((i * 7) % 5) * 0.14; b.copy(this.out).multiplyScalar(-1).addScaledVector(this.side, Math.cos(w) * o * 1.6).addScaledVector(this.up, Math.sin(w) * o * 1.6); d.copy(a).addScaledVector(b, 1700 * k); e.copy(a).addScaledVector(b, 1700 * Math.max(0, k - 0.16)); G.line(e, d, 9 * (1 - k), GOLD, 3 * (1 - k), 1); } G.glare(a, s.caught ? 460 : 200, GOLD, 2.6 * (1 - k) ** 2); continue; }
      s.t += dt; const k = s.t / s.secs; this.plane(s.x, s.y, a); b.copy(s.from).lerp(a, k); d.copy(s.from).lerp(a, Math.max(0, k - 0.07)); G.glare(b, 640, WARM, 2.6); G.glare(b, 260, [1, 0.92, 0.75], 3); G.line(d, b, 110, WARM, 2.2, 1); G.dash(b, a, 3, WARM, 0.55, (n.clock * 2) % 1);
      // Where it will come: a ring that closes.
      G.ring(a, this.out, 74, 7, [1, 0.5, 0.25], 2.2, 24, 0, 2); G.ring(a, this.out, 74 + 260 * (1 - k), 5.5, [1, 0.9, 0.7], 2.6 * k + 0.5, 34); if (k < 1) continue; s.done = 0.001; s.caught = Math.hypot(this.x - s.x, this.y - s.y) < CATCH;
      if (s.caught) { this.caught++; this.row++; n.noise.caught(this.row - 1); c.shake(0.28); if (this.caught === 4) n.shout(LARK, BUS.good, 'good'); } else { this.row = 0; this.tug = 1; this.plane(s.x * 0.5, s.y * 0.5, this.tugAt, 130); n.noise.thud(0.7); c.shake(0.15); n.shout(LARK, BUS.miss, 'miss'); }
    }
    this.spits = this.spits.filter((s) => s.done < 1.1); if (this.thrown >= SHOTS && !this.spits.length) { this.stage = 'go'; this.t = 0; n.shout(LARK, BUS.start); n.noise.toot(0, 1); n.noise.toot(2, 1); }
  }
  steer(dt: number, i: FlightInput, f: Flight) {
    if (this.stage !== 'sail') return false; const n = this.n, key = (i.throttleUp ? 1 : 0) - (i.throttleDown ? 1 : 0), x = clamp(i.x * 1.5 - i.roll, -1, 1), y = clamp(-i.y * 1.5 + i.lift + key, -1, 1), k = i.boost ? 1.5 : 1;
    this.vx += (x * 620 * k - this.vx) * damp(9, dt); this.vy += (y * 520 * k - this.vy) * damp(9, dt); this.x = clamp(this.x + this.vx * dt, -WIDE, WIDE); this.y = clamp(this.y + this.vy * dt, -TALL, TALL); this.plane(this.x, this.y, a); n.world(a, b); const go = 1 - Math.exp(-dt * 6); f.pos.lerp(b, this.t < 1 ? go : 1); f.vel.copy(n.dir(a.copy(this.side).multiplyScalar(this.vx).addScaledVector(this.up, this.vy), d));
    lookQuat(n.dir(a.copy(this.out).negate().addScaledVector(this.side, this.vx * 0.0003), d), n.dir(b.copy(this.up).addScaledVector(this.side, this.vx * 0.0009), e), q0); f.quat.slerp(q0, damp(8, dt)); f.throttle = 0; return true;
  }
  camera(p: V3, q: THREE.Quaternion, dt: number) { if (this.stage !== 'sail') return null; void dt; const n = this.n, k = smoothstep(0, 1.1, this.t); this.plane(this.x * 0.34, this.y * 0.3 + 105, a, -250); n.world(a, b); this.plane(this.x * 0.5, this.y * 0.45, a, 1500); n.world(a, d); lookQuat(d.sub(b).normalize(), n.dir(this.up, e), q0); p.lerp(b, k); q.slerp(q0, k); return 62; }
  act() { return this.stage === 'wait' && this.n.me.distanceTo(this.at) < 1700 ? { label: 'Open the sail', do: () => { this.stage = 'sail'; this.t = 0; this.x = this.y = this.vx = this.vy = 0; this.next = 2.4; this.spits = []; this.thrown = this.caught; this.n.noise.taut(); this.n.shout(LARK, BUS.open, 'sail'); } } : null; }
  prompts(): [string, string][] { return this.stage === 'sail' ? [['Mouse', 'Move the sail'], ['A D W S', 'Move the sail']] : []; }
  limit() { return this.n.me.distanceTo(this.at) < 2200 ? 380 : 1e9; }
  goal() { return !this.busy || this.stage === 'go' ? null : { title: 'School bus stopped', step: this.stage === 'sail' ? 'Catch the fire in your sail before it gets to the bus' : 'Fly up to the bus and open your sail' }; }
  sights(l: Sight[]) { if (this.busy && this.stage === 'wait') l.push({ key: 'wild:nova-nine', pos: this.n.world(this.at, this.mark), label: 'Number 9', css: '#ffd24a', edge: true }); }
}

// ---------------------------------------------------------------- the Pells
export class Keep implements Task {
  readonly id = 'keep'; readonly at = at(LAMP_AT, LAMP); readonly mark = V(); busy = false; readonly gates: Arch[] = arches(); private through = 0; private next = 0; private stage: 'down' | 'talk' | 'up' | 'done' = 'down'; private t = 0; private asked = new Set<number>(); private v = V(); private was = V(); private upT = 0; private told = 0; private start = V();
  constructor(private n: Nova) { const g = this.gates[0]!; this.start.copy(g.gate).addScaledVector(g.go, -3400).addScaledVector(a.copy(g.gate).normalize(), 2300); }
  over() { this.stage = 'done'; this.n.hung = false; this.n.long.hide(0); this.n.placeLamp(V(HARBOUR_FRONT, 1100, -700), 1); }
  again() { if (this.stage === 'up') this.stage = 'talk'; this.n.placeLamp(this.at.copy(at(LAMP_AT, LAMP)), 1); this.v.set(0, 0, 0); }
  update(dt: number, open: boolean) {
    const n = this.n, c = n.c, me = n.me; if (!open) { if (n.stage === 'brink' && this.stage === 'done') this.settle(dt); return; } this.t += dt; const far = me.distanceTo(this.at); this.busy = this.stage === 'up' || this.stage === 'talk' || far < 14e3;
    // Five arches stand over the way down, and they do not snap while there is somebody to go under them.
    this.gates.forEach((g, i) => { const l = n.star.loops[i + 1]!; l.wild = false; l.a.copy(g.a); l.b.copy(g.b); l.high = g.high + 90 * Math.sin(n.clock * 0.9 + i); l.fat = 190; l.heat = 0.75 + 0.5 * (this.next === i ? 1 : 0); l.open = this.stage === 'up' ? clamp((this.upT - i * 0.8) / 3, 0, 1) : 0; l.life = clamp(this.t / 3, 0, 1) * (1 - l.open); });
    if (this.stage === 'down' && dt) {
      for (let i = this.next; i < this.gates.length; i++) { const g = this.gates[i]!, x0 = a.copy(this.was).sub(g.gate).dot(g.go), x1 = a.copy(me).sub(g.gate).dot(g.go); if (x0 < 0 && x1 >= 0 && a.lengthSq() < (g.r * 1.35) ** 2) { this.through++; this.next = i + 1; n.noise.surge(); n.noise.tied(i); c.shake(0.25); } else if (x1 > 900 && i === this.next) this.next = i + 1; } this.was.copy(me);
      const g = this.gates[this.next]; if (g && far < 30e3) { const u = a.copy(g.gate).normalize(); n.glints.ring(g.gate, g.go, g.r * 0.62, 7, GOLD, 1.2 + 0.6 * Math.sin(n.clock * 5), 34, n.clock * 0.3, 4); void u; for (let i = this.next; i < this.gates.length; i++) { const p = i ? this.gates[i - 1]!.gate : this.start, q = this.gates[i]!.gate; n.glints.dash(p, q, 6, GOLD, 0.5, (n.clock * 0.8) % 1); } } else if (far < 30e3) n.glints.dash(this.gates[4]!.gate, this.at, 6, GOLD, 0.5, (n.clock * 0.8) % 1);
      if (far < 1500 && !c.talk.isOpen) this.stage = 'talk';
    } else if (this.stage === 'up' && dt) this.haul(dt);
  }
  act() { const n = this.n; if (this.stage === 'talk' && n.me.distanceTo(this.at) < 2600) return { label: 'Call the lamp house', do: () => this.talk() }; return null; }
  private talk() {
    const n = this.n, c = n.c, head = (who: string) => ({ name: who.split(',')[0]!, title: 'The lamp house', css: CSS, radio: true }), leave = { label: 'I will come back', pick: () => c.talk.close() };
    const menu = (who: string, line: string) => { n.noise.chatter(who[0] === 'I'); c.talk.open({ ...head(who), line, options: [...PELLS.ask.flatMap((q, i) => (this.asked.has(i) ? [] : [{ label: q.q, pick: () => { this.asked.add(i); menu(q.who, q.a); } }])), ...(this.asked.size ? PELLS.why.map((w) => ({ label: w.q, pick: () => { c.done(`why-${w.id}`); n.noise.chatter(w.who[0] === 'I'); c.talk.open({ ...head(w.who), line: w.a[0]!, options: [{ label: 'Go on', pick: () => c.talk.open({ ...head(w.who), line: w.a[1]!, options: [{ label: 'Hook on and take the house with you', pick: () => { c.talk.close(); this.hook(); } }] }) }] }); } })) : []), leave] }); };
    menu(PELLS.hello[0]!, PELLS.hello[1]!);
  }
  private hook() { const n = this.n; this.stage = 'up'; this.upT = 0; this.film = 0.001; this.told = 0; n.hung = false; n.noise.taut(); n.noise.horn(0.5); n.c.shake(0.5); n.shout(IDA_, PELLS.hook); n.c.ord.blast(n.world(a.set(0, 128, 0).applyQuaternion(n.lampQ).add(n.lampP)), V(), 30, 1); }
  private film = 0; private back = 0;
  get bare() { return this.film > 0; }
  /** From in front of them, looking back: the house, the lamp lit, and what is standing up behind it. Then as long as X is held. */
  camera(p: V3, q: THREE.Quaternion) { const n = this.n; if (this.film > 0) { const k = this.film / 4.6; a.copy(n.lampP).normalize(); d.crossVectors(a, UP).normalize(); b.copy(n.lampP).addScaledVector(a, 330 + 240 * k).addScaledVector(d, 330 - 190 * k).addScaledVector(UP, 110); n.world(b, p); n.world(b.copy(n.lampP).addScaledVector(a, 60), e); lookQuat(e.sub(p).normalize(), n.dir(UP, V()), q); return 64; }
    if (!this.back) return null; a.copy(n.me).normalize(); b.copy(n.me).addScaledVector(a, 46).addScaledVector(UP, 13); n.world(b, p); n.world(b.copy(n.lampP), e); lookQuat(e.sub(p).normalize(), n.dir(UP, V()), q); return 66; }
  /** Up and out, with the house on the cable, and the whole of that side of the star getting up after them. */
  private haul(dt: number) {
    const n = this.n, c = n.c, p = n.lampP, me = n.me, t = (this.upT += dt); if (this.film > 0) { this.film += dt; if (this.film > 4.6 || (this.film > 0.4 && c.input.held('Space'))) this.film = 0; } this.back = c.flying && c.input.held('KeyX') ? 1 : 0; c.input.eat('KeyX'); e.copy(me).sub(p); const L = e.length(); e.divideScalar(Math.max(L, 1)); const pull = Math.max(0, L - 260); this.v.addScaledVector(e, Math.min(pull * 5, 2200) * dt).multiplyScalar(Math.exp(-dt * 1.1)); p.addScaledVector(this.v, dt); if (p.length() < R + 1400) p.setLength(R + 1400); n.placeLamp(p, 1); this.at.copy(p); a.set(0, 130, 0).applyQuaternion(n.lampQ).add(p); rope(n, V().copy(a), V().copy(me).addScaledVector(d.copy(a).sub(me).normalize(), c0(n)), 2.2, 1.4, pull > 10 ? 0.004 : 0.05);
    // One after another they go up, on this side and that, just behind.
    for (let i = 0; i < 6; i++) { const at0 = 1.5 + i * 1.9, l = n.star.loops[6 + i]!; if (t > at0 && t - dt <= at0) { l.wild = false; a.copy(me).normalize(); b.crossVectors(a, UP).normalize(); d.crossVectors(b, a); const w = i * 2.3, o = 0.2 + 0.08 * (i % 3); a.addScaledVector(b, Math.cos(w) * o).addScaledVector(d, Math.sin(w) * o).normalize(); b.set(Math.sin(w), Math.cos(w), 0.3).cross(a).normalize(); l.a.copy(a).addScaledVector(b, 0.2).normalize(); l.b.copy(a).addScaledVector(b, -0.2).normalize(); l.fat = 700; l.heat = 1.4; l.open = 0; l.life = 0.05; n.noise.roar(); c.shake(0.45); } if (t > at0) { const s = t - at0; l.life = clamp(s, 0, 1) * clamp(1 - (s - 8) / 3, 0, 1); l.high = 6800 * (1 - Math.exp(-s * 1.1)) + 260 * s; l.open = clamp((s - 8) / 3, 0, 1); } }
    if (this.told < 2 && t > 3.5 + this.told * 4) { const s = PELLS.up[this.told++]!; n.shout(s[0], s[1]); } const gone = n.me.length() > 25.5e3 && p.length() > 24.5e3; if (!gone) return;
    this.stage = 'done'; this.busy = false; for (let i = 1; i < 12; i++) { const l = n.star.loops[i]!; l.wild = true; n.star.born(l); } n.long.hide(0); n.finish('keep', this.through + 1); c.say('The Pells are out', `${this.through} of 5 arches on the way down`); n.wait(2, () => n.shout(...PELLS.out)); this.from.copy(p); this.upT = 0;
  }
  private from = V();
  /** The ferry has it now, and brings it round to the front. */
  private settle(dt: number) { if (this.upT > 40) return; this.upT += dt; const k = smoothstep(0, 1, this.upT / 26); a.set(HARBOUR_FRONT, 1100, -700); if (this.from.lengthSq() < 1) return; b.copy(this.from).lerp(a, k).setLength(THREE.MathUtils.lerp(this.from.length(), a.length(), k)); this.n.placeLamp(b, 1); }
  limit() { return this.stage === 'up' ? 330 : this.stage === 'talk' ? 260 : this.n.me.distanceTo(this.at) < 2400 ? 420 : 800; }
  prompts(): [string, string][] { return this.film > 0 ? [['Space', 'Skip']] : this.stage === 'up' ? [['Shift', 'Boost'], ['X', 'Look back']] : []; }
  goal() { return !this.busy ? null : { title: 'The lamp house', step: this.stage === 'up' ? 'Get them up and away from the star' : this.stage === 'talk' ? 'Call the lamp house' : this.next < 5 ? 'Fly down under the arches' : 'Fly up to the lamp house' }; }
  sights(l: Sight[]) { const n = this.n; if (!this.busy) return; if (this.stage === 'up') l.push({ key: 'wild:nova-up', pos: n.world(a.copy(n.me).setLength(30e3), this.mark), label: 'Away', css: '#8fffb0', edge: true }); else { const g = this.gates[this.next]; if (g && this.stage === 'down') l.push({ key: 'wild:nova-arch', pos: n.world(g.gate, this.gm), label: `Arch ${this.next + 1} of 5`, css: '#ffd08a', edge: true }); l.push({ key: 'wild:nova-pells', pos: n.world(this.at, this.mark), label: 'The lamp house', css: '#ffe0a8', edge: !g || this.stage === 'talk' }); } }
  private gm = V();
}
const IDA_ = 'Ida Pell, the lamp house', HARBOUR_FRONT = 36.4e3;
