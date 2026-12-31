import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { AT } from './build';
import type { CatBody } from './cat';

/**
 * What the cat thinks, in kitchen centimetres. It hunts what goes fast where it can see it, loses interest in what keeps still, may not go on the
 * worktop, and cannot be hurt. Being fed settles the hunting. Being scratched behind the ear settles everything.
 */
type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Perch = 'chair' | 'table' | 'floor';
export type Mood = 'sleep' | 'sit' | 'walk' | 'stalk' | 'crouch' | 'pounce' | 'land' | 'play' | 'eat' | 'loaf' | 'roll' | 'gather' | 'leap';
/** Something that might be worth looking at. `speed` is metres a second, as whoever is running would have it. */
export interface Stir { id: string; pos: V3; speed: number; /** How good it is. */ k: number; /** Out of reach: under something, or up on the worktop. */ safe: boolean }
const LEVEL: Record<Perch, number> = { chair: 50.2, table: AT.table.y, floor: 0 }, ROUND: Record<Perch, readonly (readonly [number, number, number])[]> = {
  chair: [], table: [[AT.mug.x, AT.mug.z, 6], [AT.plate.x, AT.plate.z, 14], [AT.jar.x, AT.jar.z, 7], [AT.sugar.x, AT.sugar.z, 8], [AT.flowers.x, AT.flowers.z, 6], [AT.tomcup.x, AT.tomcup.z, 8], [-5, -14, 6]],
  floor: [[-98, -26, 6], [98, -26, 6], [-98, 66, 6], [98, 66, 6], [AT.chairT.x, AT.chairT.z, 28], [AT.chairI.x, AT.chairI.z, 28], [AT.basket.x, AT.basket.z, 28]],
};
const EDGE: Record<Perch, readonly [number, number, number, number]> = { chair: [-62, -59, -62, -59], table: [-92, -18, 92, 58], floor: [-184, -92, 180, 150] };
const BED = { x: AT.chairT.x, z: AT.chairT.z + 3, yaw: Math.PI };
export const perchOf = (p: { x: number; y: number; z: number }): Perch | null => (p.y > 66 && p.y < 90 && Math.abs(p.x) < 112 && p.z > -37 && p.z < 77 ? 'table' : p.y < 13 ? 'floor' : null);
export interface Prey { caught(): void; thud(k: number): void; say(what: 'mew' | 'trill' | 'chirp' | 'huff'): void }

export class CatMind {
  mood: Mood = 'sleep'; on: Perch = 'chair'; t = 0; /** 0 wild, 1 fed, 2 a friend. */ tame = 0; /** How taken it is with each thing it has noticed, 0 to 1 and over. */ readonly keen = new Map<string, number>();
  private goal = V(); private then: () => void = () => {}; private target: Stir | null = null; private from = V(); private to = V(); private span = 1; private high = 0; private turnTo = 0; private bored = 0; private rest = 8; private seen = new Map<string, boolean>(); private looked = 0; private busy = false; private plan = 0;
  /** Set while it is doing as it is asked: no hunting on the way. */ get errand() { return this.busy; }
  constructor(readonly body: CatBody, private see: (from: V3, to: V3) => boolean, private on_: Prey) { this.settle(); }
  /** Puts it straight on its cushion, asleep. */
  settle() { const b = this.body; this.on = 'chair'; b.pos.set(BED.x, LEVEL.chair, BED.z); b.yaw = BED.yaw; this.be('sleep'); Object.assign(b.hold, { ...b.hold }); }
  be(m: Mood) { this.mood = m; this.t = 0; const b = this.body; b.wiggle = 0; b.pitch = 0; b.ease = m === 'pounce' || m === 'leap' ? 9 : m === 'land' ? 10 : m === 'sleep' || m === 'sit' || m === 'loaf' ? 2 : 4; b.to = m === 'walk' ? 'walk' : m === 'gather' ? 'crouch' : m === 'leap' || m === 'pounce' ? 'air' : m === 'play' ? 'stand' : m; if (m !== 'play') b.pat = 0; }
  /** The most interesting thing there is, if anything is. */
  private best(l: readonly Stir[]): Stir | null { let o: Stir | null = null, k = 0.12; for (const s of l) { const q = this.keen.get(s.id) ?? 0; if (q > k) { k = q; o = s; } } return o; }
  get alarm() { let k = 0; for (const [id, q] of this.keen) if (id === 'you') k = q; return this.tame || this.busy ? 0 : clamp(k, 0, 1); }
  get hunting() { return !this.tame && (this.mood === 'stalk' || this.mood === 'crouch' || this.mood === 'pounce') && this.target?.id === 'you'; }

  update(dt: number, stirs: readonly Stir[]) {
    const b = this.body; this.t += dt; this.bored -= dt; this.notice(dt, stirs); const best = this.best(stirs), m = this.mood;
    if (this.target) this.target = stirs.find((s) => s.id === this.target!.id) ?? null;
    b.speed = 0; b.turning *= Math.exp(-dt * 6); b.look = m === 'sleep' || m === 'eat' || m === 'roll' ? null : (this.target ?? best)?.pos ?? (m === 'walk' ? null : b.look && this.t < 3 ? b.look : null);
    const wide = m === 'sleep' ? 0 : m === 'roll' ? 0.12 : m === 'loaf' ? 0.45 : m === 'eat' ? 0.3 : 0.92; b.lids += (wide - b.lids) * damp(m === 'sleep' ? 1.2 : 4, dt); b.pupil = m === 'stalk' || m === 'crouch' || m === 'pounce' ? 1 : best ? 0.55 : 0.22; b.lash += ((m === 'crouch' ? 1 : m === 'stalk' ? 0.55 : best ? 0.35 : 0.08) - b.lash) * damp(3, dt); b.ears += ((m === 'crouch' ? 0.5 : 0) - b.ears) * damp(6, dt);
    const purr = (this.tame > 1 ? 0.55 : this.tame ? 0.25 : 0) * (m === 'sleep' || m === 'loaf' || m === 'sit' ? 1 : 0.4) + (m === 'roll' ? 1 : 0); b.purr += (Math.min(1, purr) - b.purr) * damp(1.2, dt);
    if (m === 'sleep') { if (!this.tame && best && (this.keen.get(best.id) ?? 0) > 0.3) { this.on_.say('chirp'); this.be('sit'); this.rest = 6; } }
    else if (m === 'sit') { if (best) this.face(best.pos, dt, 0.7); if (!this.tame && best && (this.keen.get(best.id) ?? 0) > 0.95 && this.bored < 0) this.hunt(best); else if (this.t > this.rest) this.idle(); }
    else if (m === 'walk') { if (!this.busy && !this.tame && best && this.bored < 0 && (this.keen.get(best.id) ?? 0) > 0.95 && perchOf(best.pos) === this.on && !best.safe) { this.then = () => {}; this.hunt(best); } else this.walk(dt); }
    else if (m === 'stalk') this.stalk(dt);
    else if (m === 'crouch') { const q = this.target; b.wiggle = smoothstep(0.35, 0.8, this.t); if (!q || q.safe || (this.keen.get(q.id) ?? 0) < 0.4) { this.on_.say('huff'); this.be('sit'); this.rest = 5; } else { this.face(q.pos, dt, 2); if (this.t > 1.55) this.spring(q); } }
    else if (m === 'gather') { this.face(this.to, dt, 3); if (this.t > 0.55) { this.from.copy(b.pos); this.span = clamp(0.75 + Math.abs(this.to.y - b.pos.y) * 0.006, 0.8, 1.25); this.high = 9 + Math.max(0, this.to.y - b.pos.y) * 0.22; this.be('leap'); this.on_.say('huff'); } }
    else if (m === 'leap' || m === 'pounce') this.fly(); else if (m === 'land') { if (this.t > 0.5) { const f = this.then; this.then = () => {}; this.be('sit'); this.rest = 4; f(); } }
    else if (m === 'play') this.play(dt);
    else if (m === 'eat') { if (this.t > 11) { const f = this.then; this.then = () => {}; this.be('sit'); this.rest = 3; f(); } }
    else if (m === 'loaf') { if (best) void best; }
  }
  private notice(dt: number, l: readonly Stir[]) {
    // Asleep it goes by its ears, and it hears feet through a table.
    const eye = this.body.head, q = this.body.yaw, ahead = V(-Math.sin(q), 0, -Math.cos(q)); if ((this.looked -= dt) < 0) { this.looked = 0.18; for (const s of l) this.seen.set(s.id, this.see(eye, s.pos)); }
    for (const s of l) {
      const d = V().subVectors(s.pos, eye), far = d.length(), front = d.divideScalar(Math.max(far, 1)).dot(ahead), drowsy = this.mood === 'sleep' ? 0.45 : 1, dozing = this.mood === 'sleep', vis = dozing ? far < 120 : (this.seen.get(s.id) || this.on === 'chair') && far < 210 && (front > -0.25 || far < 24 || this.on === 'chair'), fast = clamp((s.speed - 5.4) / 6, 0, 1.4);
      let k = this.keen.get(s.id) ?? 0; if (vis && fast > 0) k += dt * fast * s.k * drowsy * lerp(0.95, 0.4, clamp(far / 190, 0, 1)) * (this.bored > 0 ? 0.3 : 1); else k -= dt * (vis ? 0.13 : 0.2) * (s.speed < 1 ? 1.7 : 1); this.keen.set(s.id, clamp(k, 0, 1.25));
    }
    for (const id of [...this.keen.keys()]) if (!l.some((s) => s.id === id)) this.keen.delete(id);
  }
  private face(p: V3, dt: number, rate: number) { const b = this.body, w = Math.atan2(-(p.x - b.pos.x), -(p.z - b.pos.z)); let d = w - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.25 && rate < 1) return 0; const s = clamp(d * 2.4, -rate, rate); b.yaw += s * dt; b.turning = s * 0.8; return Math.abs(d); }
  /** One step towards a point on the same level, round whatever is stood on it. True once there. */
  private toward(p: V3, dt: number, pace: number, near: number): boolean {
    const b = this.body, d = V(p.x - b.pos.x, 0, p.z - b.pos.z), far = d.length(); if (far < near) return true; d.divideScalar(far);
    for (const [x, z, r] of ROUND[this.on]) { const ox = b.pos.x - x, oz = b.pos.z - z, o = Math.hypot(ox, oz) || 1, gap = o - r - 6; if (gap > 16 || Math.hypot(p.x - x, p.z - z) < r + 5) continue; const w = smoothstep(16, 0, gap), side = Math.sign(ox * d.z - oz * d.x) || 1; if (d.x * ox + d.z * oz < o * 0.35) { d.x += w * ((ox / o) * 0.9 + (oz / o) * -side * 0.9); d.z += w * ((oz / o) * 0.9 + (ox / o) * side * 0.9); } }
    d.normalize(); const off = this.face(V(b.pos.x + d.x * 40, 0, b.pos.z + d.z * 40), dt, 1.9), v = pace * clamp(1.25 - off * 1.1, 0.12, 1) * smoothstep(0, 5, far + 2); b.speed = v; const e = EDGE[this.on]; b.pos.x = clamp(b.pos.x - Math.sin(b.yaw) * v * dt, e[0] - 4, e[2] + 4); b.pos.z = clamp(b.pos.z - Math.cos(b.yaw) * v * dt, e[1] - 4, e[3] + 4); return false;
  }
  private walk(dt: number) { this.plan += dt; if (this.toward(this.goal, dt, 19, 3.2) || this.plan > 26) { const f = this.then; this.then = () => {}; this.be('sit'); this.rest = 5 + Math.random() * 8; f(); } }
  /** Off to a spot on some level or other, by way of whatever jumps that takes; then something. */
  go(perch: Perch, x: number, z: number, then: () => void = () => {}) {
    const next = () => this.go(perch, x, z, then), b = this.body;
    if (this.on === perch) { if (perch === 'chair') { then(); return; } this.goal.set(x, LEVEL[perch], z); this.plan = 0; this.then = then; this.be('walk'); return; }
    // Up by the chair, down off the end of the table.
    if (this.on === 'floor' && perch !== 'floor') { if (Math.hypot(b.pos.x + 62, b.pos.z + 14) > 12) { this.goal.set(-62, 0, -12); this.plan = 0; this.then = () => this.leap('chair', BED.x, BED.z, next); this.be('walk'); } else this.leap('chair', BED.x, BED.z, next); }
    else if (this.on === 'chair') { if (perch === 'table') this.leap('table', -34, -4, next); else this.leap('floor', -112, -62, next); }
    else if (this.on === 'table') { if (perch === 'chair') { if (Math.abs(b.pos.x + 40) > 14 || b.pos.z > 12) { this.goal.set(-40, 75, -2); this.plan = 0; this.then = () => this.leap('chair', BED.x, BED.z, next); this.be('walk'); } else this.leap('chair', BED.x, BED.z, next); } else { const right = x > 0; this.goal.set(right ? 84 : -88, 75, right ? -8 : 44); this.plan = 0; this.then = () => this.leap('floor', right ? 140 : -146, right ? -8 : 40, next); this.be('walk'); } }
  }
  private leap(perch: Perch, x: number, z: number, then: () => void) { this.to.set(x, LEVEL[perch], z); this.then = () => { if (perch === 'chair') { this.turnTo = BED.yaw; } then(); }; this.goal.copy(this.to); this.landOn = perch; this.be('gather'); }
  private landOn: Perch = 'chair'; private strike = false;
  private fly() {
    const b = this.body, f = clamp(this.t / this.span, 0, 1); b.pos.lerpVectors(this.from, this.to, f); b.pos.y += this.high * 4 * f * (1 - f); b.pitch = clamp(((this.to.y - this.from.y) + this.high * 4 * (1 - 2 * f)) / Math.max(24, this.from.distanceTo(this.to)), -1, 1) * 0.55; if (f > 0.72) b.to = 'land';
    if (f < 1) return; b.pos.copy(this.to); b.pitch = 0; const hit = this.strike; this.strike = false; if (!hit) this.on = this.landOn; this.on_.thud(hit ? 1 : 0.8); const T = this.target; this.be('land'); if (this.on === 'chair') b.yaw = this.turnTo || BED.yaw;
    if (!hit) return; const got = T && !T.safe && Math.hypot(T.pos.x - this.mark.x, T.pos.z - this.mark.z) < 7.6 && Math.abs(T.pos.y - this.mark.y) < 7; if (got && T.id === 'you') { this.keen.set('you', 0); this.bored = 40; this.target = null; this.then = () => { this.on_.say('trill'); this.rest = 12; }; this.on_.caught(); } else if (got) { this.then = () => { this.be('play'); }; } else { if (T) this.keen.set(T.id, 0.55); this.then = () => { this.on_.say('huff'); this.rest = 2.5; }; }
  }
  private mark = V();
  private spring(q: Stir) { const b = this.body; this.mark.copy(q.pos); this.from.copy(b.pos); const d = V(q.pos.x - b.pos.x, 0, q.pos.z - b.pos.z), l = d.length() || 1, e = EDGE[this.on]; d.divideScalar(l); this.to.copy(b.pos).addScaledVector(d, Math.max(4, l - 13)); this.to.x = clamp(this.to.x, e[0] - 6, e[2] + 6); this.to.z = clamp(this.to.z, e[1] - 6, e[3] + 6); this.to.y = b.pos.y; this.span = 0.72; this.high = 8; this.strike = true; this.be('pounce'); this.on_.say('huff'); }
  private hunt(q: Stir) { const p = perchOf(q.pos); if (!p || q.safe) { this.rest = 4; return; } this.target = q; if (p === this.on) { this.be('stalk'); return; } const c = V().copy(q.pos), e = EDGE[p]; this.go(p, clamp(c.x + (c.x > 0 ? -45 : 45), e[0], e[2]), clamp(c.z, e[1], e[3]), () => { this.rest = 0.6; }); }
  private stalk(dt: number) { const q = this.target; if (!q || q.safe || (this.keen.get(q.id) ?? 0) < 0.25 || perchOf(q.pos) !== this.on || this.t > 14) { this.target = null; this.be('sit'); this.rest = 5; return; } const far = Math.hypot(q.pos.x - this.body.pos.x, q.pos.z - this.body.pos.z); if (far < 40) { this.be('crouch'); return; } this.toward(q.pos, dt, 15, 34); }
  private play(dt: number) { const b = this.body, q = this.target; if (!q || this.t > 16) { this.target = null; b.pat = 0; this.be('sit'); this.rest = 6; this.bored = 12; return; } const far = Math.hypot(q.pos.x - b.pos.x, q.pos.z - b.pos.z); if (far > 21) { b.to = 'walk'; this.toward(q.pos, dt, 16, 18); b.pat = 0; } else { b.to = 'stand'; this.face(q.pos, dt, 1.4); b.patAt.copy(q.pos); const f = (this.t * 0.8) % 1; b.pat = f < 0.6 ? f / 0.6 : 0; if (f < 0.05) this.on_.thud(0.15); } }
  /** Nothing doing: a turn round the room, or back to bed. */
  private idle() {
    this.rest = 7 + Math.random() * 9; this.t = 0; if (this.tame > 1) { if (this.on !== 'chair') this.go('chair', 0, 0, () => this.be('sleep')); else this.be('sleep'); return; }
    if (this.tame === 1) return; const r = Math.random(); if (this.on === 'chair') { if (r < 0.55) this.go('table', -20 + Math.random() * 40, 5 + Math.random() * 30); else if (r < 0.8) this.go('floor', -60 + Math.random() * 180, 0); else this.be('sleep'); } else if (this.on === 'table') { if (r < 0.4) this.go('table', -80 + Math.random() * 130, 5 + Math.random() * 40); else if (r < 0.7) this.go('chair', 0, 0, () => { if (Math.random() < 0.6) this.be('sleep'); }); else this.go('floor', 60, 0); } else if (r < 0.5) this.go('floor', -100 + Math.random() * 240, -70 + Math.random() * 60); else this.go('chair', 0, 0);
  }
  /** Biscuits. Nothing else matters. */
  dine(done: () => void) { this.busy = true; this.target = null; this.on_.say('mew'); this.go('floor', AT.bowl.x - 6, AT.bowl.z + 30, () => { this.approach(AT.bowl.x, AT.bowl.z, () => { this.be('eat'); this.then = () => { this.tame = Math.max(1, this.tame); this.on_.say('trill'); done(); }; }); }); }
  private approach(x: number, z: number, then: () => void) { this.goal.set(x - 2, 0, z + 21.5); this.plan = 0; this.then = () => { this.body.yaw = Math.atan2(-(x - this.body.pos.x), -(z - this.body.pos.z)); then(); }; this.be('walk'); }
  /** Lies down on whatever somebody most wants to read. */
  sprawl(done: () => void) { this.busy = true; this.go('table', AT.letter.x - 1, AT.letter.z + 1, () => { this.on_.say('trill'); this.busy = false; this.be('loaf'); done(); }); }
  /** Straight there, for coming back to a kitchen where this has already happened. */
  lieOn() { const b = this.body; this.on = 'table'; b.pos.set(AT.letter.x - 1, 75, AT.letter.z + 1); b.yaw = -1.2; this.tame = 1; this.be('loaf'); }
  /** Behind the ear, on the left, where nobody has got to since March. */
  scratched(done: () => void) { this.be('roll'); this.tame = 2; this.busy = true; this.on_.say('trill'); this.then = () => {}; this.later = done; }
  private later: () => void = () => {};
  /** Up off the letter, once it has been made a fuss of for long enough. */
  up() { this.busy = false; this.go('chair', 0, 0, () => { this.be('sleep'); }); this.later(); this.later = () => {}; }
  /** Carries whoever is on it. */
  carry(perch: Perch, done: () => void) { this.busy = true; const spot = perch === 'table' ? [-6, 22] : perch === 'floor' ? [-100, 60] : [0, 0]; const end = () => { this.busy = false; this.be('sit'); this.rest = 9; done(); }; if (this.on === perch) end(); else this.go(perch, spot[0]!, spot[1]!, end); }
}
