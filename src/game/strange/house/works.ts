import * as THREE from 'three';
import { clamp, smoothstep, TAU, type Vec3 } from '../../../core/math';
import { rope } from '../../../render/strange/house-air';
import { Joiner } from '../../../render/strange/house-kit';
import { carpet, CARPET, frame, STEP } from '../../../render/strange/house-ribbon';
import { ball, board, cat, clock, cord, cordStand, dish, hand, pendulum, piano, roll, spout, tail, wardrobe, wheel, wheelFrame } from '../../../render/strange/house-things';
import type { Act } from '../../field';
import { UP } from './ground';
import { ARC, BEND, B0, DECK, fall, FLOORS, H, HALF, LEG, out, ROUND, type Box } from './plan';
import type { House } from './realm';
import { reach } from './story';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v3 = (p: readonly number[]) => V(p[0], p[1], p[2]), q0 = new THREE.Quaternion(), t0 = V(), t1 = V();
const D = H - DECK - HALF, N = H - HALF;
/** Where the clock, the piano and the ball belong: the same spot on three floors. */
export const spotOn = (k: number): Vec3 => out(k, [D, -N, D]);
/** Where they start. Each can be got home with nothing but cords, and a test makes sure of it. */
export const STARTS = { wardrobe: [-19.5, 0, -19.5], clock: [3, -14.8, 14.8], piano: [-N, -14.8, 14.8], ball: [-14.8, -N, -14.8] } as Record<'wardrobe' | 'clock' | 'piano' | 'ball', Vec3>;
type Id = keyof typeof STARTS;
interface Mover { id: Id; word: string; stage: number; home: number; p: V3; q: THREE.Quaternion; down: number; group: THREE.Group; box: Box; go: { from: V3; to: V3; qa: THREE.Quaternion; qb: THREE.Quaternion; t: number; long: number; fast: boolean } | null }
/** Where the water comes out. */ const SPRING: Vec3 = [5, 15.3, 12.0];
/** The wheel, in the Yellow floor's axes, and how high its middle is. */ const WHEEL = [-15.3, 2.1, -5] as const;
export const CORD = [6.6, 5.6] as const, BOARD = [8.2, 12.6] as const;

/** Everything in the hall that goes: loose things and the cords that call them, the water and its wheel, the carpet, the cat. */
export class Works {
  /** Whose cord was pulled last: which way loose things fall. */ down = 1;
  readonly movers: Mover[]; private hands: [THREE.Object3D, THREE.Object3D, THREE.Object3D] | null = null;
  private water: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private run = 0; private end = 1; spinning = 0; private wheel!: THREE.Mesh; private dish!: THREE.Mesh; private rung = 0;
  /** Metres of carpet let out, and to be let out. */ laid = 0; want = 0; private strip!: THREE.Mesh; private upto: number[] = [0]; private roll!: THREE.Mesh; private rollAt = -1;
  private cat!: THREE.Group; private tail!: THREE.Mesh; private cords: THREE.Mesh[] = []; private tug = new Float32Array(6); private striking = 0; private wait: (() => void)[] = [];
  constructor(readonly h: House) {
    const has = h.c.has, n = reach(has); this.down = n < 2 && !has('wardrobe') ? 1 : n < 3 ? 0 : 2; this.water = h.keep3(rope(h.c.world, h.t)); h.air.add(this.water);
    this.movers = (Object.keys(STARTS) as Id[]).map((id, i) => ({ id, word: id === 'ball' ? 'gong' : id, stage: [1, 3, 4, 5][i]!, home: [0, 3, 4, 5][i]!, p: v3(STARTS[id]), q: new THREE.Quaternion(), down: [1, 0, 1, 0][i]!, group: new THREE.Group(), box: { a: [0, 0, 0], b: [0, 0, 0], slight: true }, go: null }));
    this.laid = this.want = this.lengthFor(n);
  }
  private lengthFor(n: number) { return n > 5 ? ROUND : n * LEG + ARC - 0.35; }
  *make(): Generator<void, void> {
    const h = this.h, mk = (f: (J: Joiner) => void, m: THREE.Material) => h.mesh(f, m), M = h.moving, make: Record<Id, (J: Joiner) => void> = { wardrobe, clock, piano, ball };
    for (const m of this.movers) { m.group.add(mk(make[m.id], M)); m.group.matrixAutoUpdate = true; h.hall.add(m.group); if (h.c.has(m.word)) { m.p.copy(m.id === 'wardrobe' ? v3(fall([-19.5, 0, -19.5], 0, h.fixed)) : v3(spotOn(m.home))); m.down = m.home; } m.q.copy(this.pose(m.p, m.down)); this.set(m); h.solid.loose.push(m.box); if (m.id === 'clock') { const a = mk((J) => hand(J, 0.24), M), b = mk((J) => hand(J, 0.33), M), p = mk(pendulum, M); a.position.set(0, 2.2 - HALF, 0.325); b.position.set(0, 2.2 - HALF, 0.335); p.position.set(0, 1.5 - HALF, 0.25); m.group.add(a, b, p); this.hands = [a, b, p]; } yield; }
    const s = yield* carpet(); this.upto = s.upto; this.strip = new THREE.Mesh(h.keep(s.geo), h.whole); this.strip.receiveShadow = true; this.strip.castShadow = true; this.strip.frustumCulled = false; h.hall.add(this.strip); h.bakes.push(s.geo); this.roll = mk((J) => roll(J, CARPET + 0.04, 0.52), M); this.roll.matrixAutoUpdate = false; h.hall.add(this.roll); yield;
    for (let k = 0; k < 6; k++) { h.still(k, (J) => J.at(CORD[0], 0, CORD[1], () => cordStand(J), -2.36)); h.solid.loose.push(h.block(k, CORD[0], CORD[1], 0.2, 0.2, 3)); const c = this.cords[k] = h.on(k, cord); c.matrixAutoUpdate = false; c.receiveShadow = true; } yield;
    for (const k of [4, 5]) { h.still(k, (J) => J.at(BOARD[0], 0, BOARD[1], () => board(J), Math.PI / 2)); h.solid.loose.push(h.block(k, BOARD[0], BOARD[1], 0.2, 1.2, 2.5)); }
    h.still(2, (J) => J.at(WHEEL[0], 0, WHEEL[2], () => wheelFrame(J))); h.solid.loose.push(h.block(2, WHEEL[0], WHEEL[2], 1.75, 2.1, 0.5), h.block(2, WHEEL[0] - 3.4, WHEEL[2] + 1.1, 0.45, 1.2, 1.6)); this.wheel = h.on(2, wheel); this.wheel.matrixAutoUpdate = false; h.still(5, (J) => J.at(15.3, DECK, 5, () => spout(J))); h.solid.loose.push(h.block(5, 15.3, 5, 0.45, 0.45, 1, DECK));
    this.dish = h.on(5, dish); this.dish.matrixAutoUpdate = false; this.cat = new THREE.Group(); this.cat.add(mk(cat, M), (this.tail = mk(tail, M))); this.tail.position.set(0, 0.12, -0.28); h.hall.add(this.cat); yield; this.lay(); this.pour(true);
  }
  // ---- Loose things
  private pose(p: V3, d: number) { const u = UP[d]!, f = t0.copy(p).negate().addScaledVector(u, p.dot(u)); const a = [Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)], i = a.indexOf(Math.max(...a)), z = V(); z.setComponent(i, Math.sign(f.getComponent(i)) || 1); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u.clone().cross(z), u.clone(), z)); }
  private set(m: Mover) { m.group.position.copy(m.p); m.group.quaternion.copy(m.q); for (let i = 0; i < 3; i++) { m.box.a[i] = m.p.getComponent(i) - HALF * 0.9; m.box.b[i] = m.p.getComponent(i) + HALF * 0.9; } }
  /** The one that is loose just now, if any is. */
  get loose(): Mover | null { const n = reach(this.h.c.has); return this.movers.find((m) => m.stage === n && !this.h.c.has(m.word) && this.h.c.has(`met${n}`)) ?? null; }
  /** Where it would go. */
  aim(k: number): { from: V3; to: V3 } | null { const m = this.loose; if (!m || m.go) return null; if (m.id === 'wardrobe' && k !== 0) return null; const to = v3(fall(m.p.toArray() as Vec3, k, this.h.fixed)); return to.distanceTo(m.p) < 0.1 ? null : { from: m.p, to }; }
  /** Why a cord cannot be pulled just now, or nothing. */
  off(k: number): string | null { return this.movers.some((m) => m.go) ? 'Wait for it to land' : k === 5 && !this.h.c.has('cordfit') ? 'The violet cord has come off' : null; }
  pull(k: number) {
    const { c } = this.h; this.tug[k] = 1; this.h.sound.hit('cord'); const same = this.down === k; this.down = k; this.pour(); const m = this.loose, a = this.aim(k);
    if (m && a) this.send(m, a.to, k, false); else if (m) c.say(`Pulled the ${FLOORS[k]!.name.split(' ')[0]!.toLowerCase()} cord`, m.id === 'wardrobe' ? 'The wardrobe is wedged against the corner and cannot fall this way.' : `The ${m.id} is already as far that way as it can go.`); else c.say(`Pulled the ${FLOORS[k]!.name.split(' ')[0]!.toLowerCase()} cord`, same ? 'Everything loose already falls this way.' : k === 2 ? 'The water falls to this floor now.' : 'The water falls to this floor now. Nothing else is loose.');
  }
  private send(m: Mover, to: V3, k: number, fast: boolean) { const d = to.distanceTo(m.p); m.go = { from: m.p.clone(), to: to.clone(), qa: m.q.clone(), qb: this.pose(to, k), t: 0, long: fast ? 0.9 : Math.max(0.5, Math.sqrt((2 * d) / 13)), fast }; m.down = k; this.h.sound.hit('fall', this.far(m.p)); }
  /** Puts the loose one back where it began. */
  reset() { const m = this.loose; if (!m || m.go) return; this.send(m, v3(STARTS[m.id]), { wardrobe: 1, clock: 0, piano: 1, ball: 0 }[m.id], true); this.h.sound.hit('cord'); }
  private far(p: V3) { const f = this.h.c.feet; return f ? clamp((f.distanceTo(p) - 6) / 40, 0, 1) : 1; }
  private landed(m: Mover) {
    const { c, sound } = this.h, far = this.far(m.p); sound.hit('thump', far); if (m.id === 'piano') sound.hit('keys', far); if (m.id === 'clock') sound.hit('chink', far); if (far < 0.5) c.shake(0.25 * (1 - far)); for (let i = 0; i < 10; i++) this.h.dust(m.p.clone().addScaledVector(UP[m.down]!, -HALF + 0.1), 1.1);
    if (m.id === 'wardrobe') { if (m.down === 0) { c.done('wardrobe'); c.say('The wardrobe is out of the way', 'Go back to the Rose floor and push the carpet on.'); } return; }
    if (m.down !== m.home || m.p.distanceTo(v3(spotOn(m.home))) > 0.3) return; c.done(m.word); c.audio.confirm();
    if (m.id === 'clock') { this.striking = 7.4; sound.hit('strike'); c.say('The clock is in its place', 'It is striking twelve.'); this.after(4, () => this.push(3)); }
    if (m.id === 'piano') c.say('The piano is on its stage', c.has('wkey') ? 'Wind it up with Anselm’s key.' : 'It needs winding. Anselm on the Blue floor has the key.');
    if (m.id === 'ball') { this.rung = 1; sound.hit('gong'); c.shake(0.3); c.shout('Pim', 'DINNER!'); c.say('The dinner gong', 'The whole house heard it. The carpet is going home.'); this.after(2.2, () => this.push(5)); }
  }
  private after(s: number, f: () => void) { const at = this.h.c.time + s, w = () => { if (this.h.c.time >= at) { this.wait.splice(this.wait.indexOf(w), 1); f(); } }; this.wait.push(w); }
  wind() { const { c } = this.h; c.done('wound'); c.audio.confirm(); this.h.sound.hit('chink'); this.h.sound.hit('meow'); c.say('The piano is playing', 'The cat has gone to listen.'); }

  // ---- Water
  private pour(now = false) { this.end = Math.max(1, v3(fall(SPRING, this.down, this.h.fixed, 0.12)).distanceTo(v3(SPRING))); this.run = now ? this.end : 0.5; if (!now) this.h.sound.hit('splash', this.far(v3(SPRING))); this.water.quaternion.setFromUnitVectors(V(0, 1, 0), UP[this.down]!); this.water.position.copy(v3(SPRING)); }
  /** Where it lands. */ get splash() { return v3(SPRING).addScaledVector(UP[this.down]!, -this.run); }

  // ---- Carpet
  /** Lets out length `k`, from this corner to the next. */
  push(k: number) { const { c, sound } = this.h; if (c.has(`c${k}`)) return; c.done(`c${k}`); this.want = this.lengthFor(k + 1); sound.hit('carpet'); if (k === 5) c.announce('All the way round', 'The carpet has come home to the Green floor', 4); else c.say('The carpet runs on', `You can walk round the corner on to the ${FLOORS[k + 1]!.name}.`); }
  private lay() {
    const n = Math.min(this.upto.length - 1, Math.max(0, Math.floor(this.laid / STEP))); this.strip.geometry.setDrawRange(0, this.upto[n]!); const s = Math.min(n * STEP, this.laid); this.h.ground.bends.forEach((b, k) => { b.open = this.laid >= k * LEG + ARC + BEND - 0.2; });
    const show = this.laid < ROUND - 1; this.roll.visible = show; if (show && Math.abs(this.rollAt - this.laid) > 1e-3) { this.rollAt = this.laid; this.roll.matrix.copy(frame(s + 0.12, 0, 0.54)).multiply(new THREE.Matrix4().makeRotationX(this.laid / 0.52)); this.roll.matrixWorldNeedsUpdate = true; }
  }
  rollPos() { return V().setFromMatrixPosition(frame(this.laid - 0.6, 0, 0)); }

  /** The cat goes where she likes, out of a choice of three. */
  private seat(): { p: V3; u: number; f: V3 } { const { c } = this.h; if (c.has('table')) return { p: V().setFromMatrixPosition(frame(ARC / 2 + 4.7, 1.5, 0)), u: 0, f: v3(out(0, [1, 0, -0.4])) }; if (c.has('wound')) { const p = v3(out(4, [D, -H + 1.56, D - 0.1])); return { p, u: 4, f: v3(out(4, [-0.5, 0, -1])) }; } return { p: V().setFromMatrixPosition(frame(4 * LEG + ARC - 0.23, 0.5, 1.05)), u: 4, f: v3(out(4, [1, 0, -0.5])) }; }

  update(dt: number) {
    const h = this.h, { c } = h; for (const w of [...this.wait]) w();
    for (const m of this.movers) {
      const g = m.go; if (!g) continue; g.t = Math.min(1, g.t + dt / g.long); m.p.lerpVectors(g.from, g.to, g.fast ? smoothstep(0, 1, g.t) : g.t * g.t); m.q.slerpQuaternions(g.qa, g.qb, smoothstep(0.05, 0.8, g.t)); this.set(m); const w = c.walker;
      if (w && !g.fast && g.t > 0.1 && w.pos.distanceTo(m.p) < 1.7) { t1.copy(w.pos).sub(m.p); t1.addScaledVector(h.ground.up, -t1.dot(h.ground.up)); if (t1.lengthSq() < 0.01) t1.copy(w.look); c.shove(t1.normalize().multiplyScalar(5).addScaledVector(h.ground.up, 2), 0.3); }
      if (g.t >= 1) { m.go = null; m.p.copy(g.to); m.q.copy(g.qb); this.set(m); if (!g.fast) this.landed(m); }
    }
    if (this.run < this.end) this.run = Math.min(this.end, this.run + dt * (9 + this.run * 1.6)); this.water.scale.set(1, this.run, 1); this.water.material.uniforms.uLong!.value = this.run;
    const wet = this.down === 2 && this.run >= this.end; this.spinning += ((wet ? 1 : 0) - this.spinning) * Math.min(1, dt * 1.2); if (wet && this.spinning > 0.6 && reach(c.has) === 2 && c.has('met2')) this.push(2);
    const turn = this.want > this.laid ? Math.min(9.5, 1.5 + (this.want - this.laid) * 4) : 0; if (turn) { this.laid = Math.min(this.want, this.laid + turn * dt); this.lay(); }
    this.spinA = (this.spinA + dt * this.spinning * 1.6) % TAU; h.place(this.wheel, 2, [WHEEL[0], WHEEL[1], WHEEL[2]], new THREE.Euler(this.spinA, 0, 0));
    for (let k = 0; k < 6; k++) { this.tug[k] = Math.max(0, this.tug[k]! - dt * 1.4); const q = this.cords[k]!, a = -2.36, sw = Math.sin(c.time * 1.3 + k) * 0.03, pull = Math.sin(this.tug[k]! * Math.PI) * 0.35; q.visible = k !== 5 || c.has('cordfit'); h.place(q, k, [CORD[0] + Math.sin(a) * 0.52, 3.02 - pull, CORD[1] + Math.cos(a) * 0.52], new THREE.Euler(sw, 0, sw * 0.7)); }
    this.rung *= Math.exp(-dt * 0.5); h.place(this.dish, 5, [12.05, 1.5, 13.3], new THREE.Euler(Math.sin(c.time * 5) * this.rung * 0.3, Math.PI, 0));
    const go = c.has('clock') || this.striking > 0; this.striking -= dt; if (this.hands) { const t = go ? (c.time % 3600) / 3600 : 0; this.hands[0].rotation.z = go ? -t * TAU * 0.08 : 0.1; this.hands[1].rotation.z = go ? -t * TAU : 0.62; this.hands[2].rotation.z = go ? Math.sin(c.time * Math.PI) * 0.22 : 0.12; }
    const s = this.seat(), at = this.cat.position; if (this.leap < 0) { at.copy(s.p); this.leap = 1; } if (at.distanceTo(s.p) > 0.05) { this.leap = Math.min(1, this.leap + 0); at.lerp(s.p, Math.min(1, dt * 4)); } t0.copy(s.f).normalize(); const u = UP[s.u]!; q0.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u.clone().cross(t0).normalize(), u, t0.addScaledVector(u, -t0.dot(u)).normalize().clone())); this.cat.quaternion.slerp(q0, Math.min(1, dt * 5)); this.tail.rotation.y = Math.sin(c.time * 1.1) * 0.35 * (0.5 + 0.5 * Math.sin(c.time * 0.31)); this.cat.scale.set(1, 1 + Math.sin(c.time * 2.2) * 0.012, 1);
  }
  private spinA = 0; private leap = -1;
  catAt() { return this.cat.position; }

  acts(feet: V3, out1: Act[]) {
    const h = this.h, { c } = h, has = c.has, n = reach(has), k = h.ground.down;
    // The carpet, when it is ready to go.
    if (n < 6 && this.laid === this.want && n === k && has(`met${n}`)) { const off = n === 1 && !has('wardrobe') ? 'The wardrobe is in the way' : n === 2 ? 'The wheel has to turn first. It needs water' : n === 3 ? 'It only goes when the clock strikes' : n === 4 && !has('wound') ? 'There is a cat on it' : n === 5 ? 'It only goes when the gong has rung' : null; out1.push({ key: 'roll', pos: this.rollPos(), reach: 2.8, label: 'Push the carpet', off, do: () => { if (n === 4) h.sound.hit('meow'); this.push(n); } }); } else if (n < 6 && this.laid === this.want && n === k) out1.push({ key: 'roll', pos: this.rollPos(), reach: 2.4, label: 'Push the carpet', off: `Talk to ${FLOORS[n]!.who} first`, do: () => {} });
    const p = v3(out(k, [CORD[0], -H, CORD[1]])), near = p.distanceTo(feet) < 5;
    if (near) { const m = this.loose, name = FLOORS[k]!.name.split(' ')[0]!.toLowerCase(); if (k === 5 && !has('cordfit')) out1.push({ key: 'fit', pos: p, reach: 2.2, label: 'Tie on the new cord', off: has('cord') ? null : 'You need a cord. Tobias on the Amber floor has one', do: () => { c.done('cordfit'); c.audio.confirm(); h.sound.hit('cord'); c.say('The violet cord works again', 'The bell board can pull it too.'); } }); else out1.push({ key: 'cord', pos: p, reach: 2.2, label: `Pull the ${name} cord`, off: n < 1 ? 'Nothing happens. Talk to Perpetua first' : this.off(k), do: () => this.pull(k) }); if (m && !m.go && m.id !== 'wardrobe') out1.push({ key: 'reset', pos: p.clone().addScaledVector(h.ground.up, 0).add(v3(out(k, [1.3, 0, 1.3]))), reach: 1.5, label: `Put the ${m.id} back where it began`, hold: 0.8, do: () => this.reset() }); }
    if (k === 4 || k === 5) out1.push({ key: 'board', pos: v3(out(k, [BOARD[0] + 0.7, -H, BOARD[1]])), reach: 2, label: 'Use the bell board', do: () => this.openBoard() });
    if (k === 4 && has('piano') && !has('wound')) out1.push({ key: 'wind', pos: v3(spotOn(4)).addScaledVector(UP[4]!, -HALF), reach: 2.9, label: 'Wind up the piano', hold: 1, off: has('wkey') ? null : 'You need the key. Anselm on the Blue floor has it', do: () => this.wind() });
    if (this.catAt().distanceTo(feet) < 3) out1.push({ key: 'cat', pos: this.catAt().clone(), reach: 1.7, label: 'Stroke the cat', do: () => h.sound.hit('meow') });
  }
  private openBoard() { const { c } = this.h, m = this.loose; c.talk.open({ name: 'The bell board', title: 'Every cord in the house', css: FLOORS[this.h.ground.down]!.css, line: m ? `Pull a cord, and the ${m.id} falls to that floor until something stops it. The dots show where.` : 'Pull a cord, and whatever is loose falls to that floor. Just now that is only the water.', options: [...FLOORS.map((f, k) => ({ label: `${f.name}`, note: k === this.down ? 'Pulled last' : undefined, off: this.off(k) ?? (m && !this.aim(k) ? 'It is already as far that way as it can go' : undefined), pick: () => { c.talk.close(); this.pull(k); } })), ...(m ? [{ label: `Put the ${m.id} back where it began`, pick: () => { c.talk.close(); this.reset(); } }] : []), { label: 'Leave it alone', pick: () => c.talk.close() }] }); }
  /** Which floors to show the way to, for somebody standing here: this one by a cord, all of them by the board. */
  hints(feet: V3): number[] { const k = this.h.ground.down; if (!this.loose || this.loose.go) return []; if ((k === 4 || k === 5) && v3(out(k, [BOARD[0], -H, BOARD[1]])).distanceTo(feet) < 4.5) return [0, 1, 2, 3, 4, 5].filter((q) => q < 5 || this.h.c.has('cordfit')); return v3(out(k, [CORD[0], -H, CORD[1]])).distanceTo(feet) < 4 && !this.off(k) ? [k] : []; }
}
export { B0 };
