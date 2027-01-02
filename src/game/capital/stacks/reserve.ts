import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { CLOTHS } from '../../../render/capital/stacks-hive';
import { LEAF, garden, lampMesh, leaf, topiary, tower } from '../../../render/capital/stacks-reserve';
import { lampLight } from '../../../render/openkit';
import type { PlanetBody } from '../../../render/planet';
import { K, Kit } from '../../../render/stationkit';
import { GRATE, LODGE, TOWER, TOWERS, WALL } from '../../../universe/capital/stacks/reserve';
import type { Act, Sight } from '../../field';
import type { GuardSpawn } from '../../firefight';
import { V, type Soul } from '../../places/open';
import { Skirmish } from '../../skirmish';
import { PlotPlace, type Ctx, type PlotStead } from '../kit';
import { flat, office } from './rooms';
import { evidence, stacks } from './save';
import { disguiseOf, fools } from '../disguise';
import { onWay, wayOpen } from './ways';

const a = V(), PASSING = ['There is a second room. I keep going back to check.', 'Listen. No, listen. Nothing! Listen to that!', 'I have shut a door. I shut it myself, and I was on the inside of it.', 'We are in tower nine. All of us. We could have a tower each, but who would do the soup?', 'Twelve towers. Twelve! And I was born in a drawer.', 'They had made the beds. Every day for twenty years they had made the beds.'];

/** Belvedere: twelve towers with the lamps on and nobody home. */
export class Reserve extends PlotPlace {
  grounds = { /* Laid out for people who have not been let in. */ as: 'heights' as const, quiet: true };
  private u3 = { uN: { value: 0 }, uFree: { value: 0 }, uPow: { value: 3 } }; private leaves: THREE.Group[] = []; private k = 0; private bar = { x: 0, z: WALL.half, r: 0, hx: LEAF, hz: 0.3, y0: 0, y1: 6.6 }; readonly war: Skirmish; private pass = false; private warn = 0; private told = 0; private up = false; private settlers: Soul[] = []; private linen: THREE.InstancedMesh | null = null; private spoke = 0; private off: () => void; private was = false; private drum = 0;
  constructor(stead: PlotStead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); this.most = 30; this.war = new Skirmish(c, { seat: this.seat, guards: this.posts(), truce: true, difficulty: 0.9, seed: stead.seed, dress: undefined, cover: [], onAlarm: () => { if (!this.told) { this.told = 1; c.shout('Gate guard', 'Shots at the gate! At the gate! We have never had anybody at the gate!'); } } }); this.off = onWay((w) => { if (w === 'belvedere') { this.pass = false; this.warn = 0; } });
    const r = new Rng(stead.seed), base = new Kit(), one = new Kit(), tree = new Kit(); this.later(() => { garden(base, r, this.lamps); lampLight(base, this.lamps, 0.01); this.mesh(base); });
    this.later(() => { tower(one); lampLight(one, [{ x: 0, y: 3, z: TOWER.half + 2.6, c: [1, 0.86, 0.66], p: 8, r: 8 }], 0.01); const g = one.build(), m = new THREE.InstancedMesh(g, this.many(), 12), M = new THREE.Matrix4(); TOWERS.forEach((t, i) => m.setMatrixAt(i, M.makeTranslation(t.x, 0, t.z))); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.bin.push(g, m); this.group.add(m); });
    this.later(() => { topiary(tree); lampLight(tree, [], 0.02); const g = tree.build(), m = new THREE.InstancedMesh(g, this.many(), 24), M = new THREE.Matrix4(); for (let i = 0; i < 24; i++) { const t = TOWERS[i >> 1]!; m.setMatrixAt(i, M.makeTranslation(t.x + (i % 2 ? 11 : -11), 0, t.z + 11)); this.S.box({ x: t.x + (i % 2 ? 11 : -11), z: t.z + 11, r: 0, hx: 1.1, hz: 1.1, y0: 0, y1: 3 } as never); } m.castShadow = true; m.frustumCulled = false; this.bin.push(g, m); this.group.add(m); });
    this.later(() => { const w = lampMesh((x) => { this.bin.push(x); return x; }, this.u3); this.group.add(w); for (const s of [-1, 1]) { const k = new Kit(); leaf(k); lampLight(k, [{ x: LEAF / 2, y: 4, z: 3, c: [1, 0.9, 0.7], p: 7, r: 9 }], 0.01); const g = new THREE.Group(); g.position.set(-s * LEAF, 0, WALL.half); g.rotation.y = s > 0 ? 0 : Math.PI; this.group.add(g); this.mesh(k, g, this.many()); this.leaves.push(g); } this.S.box(this.bar as never); this.S.reach = Math.max(this.S.reach, 130); });
    this.later(() => { const list = Array.from({ length: 260 }, () => { const t = r.pick(TOWERS), f = r.int(1, TOWER.floors - 1), s = r.chance(0.5) ? 1 : -1; return { x: t.x + r.range(-6.6, 6.6), y: TOWER.base + f * TOWER.storey + 1, z: t.z + s * (TOWER.half + 1.32), c: r.pick(CLOTHS) }; }), k = new Kit(); k.mat([1, 1, 1], K.leaf); for (const f of [1, -1]) k.quad([-0.45 * f, -1, 0.02 * f], [0.45 * f, -1, 0.02 * f], [0.45 * f, 0, 0], [-0.45 * f, 0, 0]); lampLight(k, [], 0.08); const g = k.build(), m = new THREE.InstancedMesh(g, this.many(), list.length), M = new THREE.Matrix4(), C = new THREE.Color(); list.forEach((q, i) => { m.setMatrixAt(i, M.makeTranslation(q.x, q.y, q.z)); m.setColorAt(i, C.setRGB(...(q.c as [number, number, number]))); }); m.frustumCulled = false; m.visible = false; this.linen = m; this.bin.push(g, m); this.group.add(m); });
    this.later(() => { for (let i = 0; i < 26; i++) { const child = r.chance(0.25), s = this.add({ pos: V(r.range(-50, 50), 0, r.range(-50, 66)), seed: r.seed(), cloth: r.pick(CLOTHS) as Rgb, trim: r.pick(CLOTHS) as Rgb, pace: child ? 2.8 : r.range(1, 1.6), ...(child ? { scale: 0.66, spared: true } : {}) }); s.gone = true; this.settlers.push(s); } this.lights(); this.clear([{ x: 0, z: 0, r: 88 }]); this.up = true; this.was = this.open; this.k = this.open ? 1 : 0; this.swing(); this.move(false); });
  }
  /** Who may live here is settled: open for good, unless his hold on the ward comes back. */ get open() { return this.grip < 25 || (this.reign.did('stacks.gates') > 0 && this.grip < 60 && this.reign.end !== 'straight'); }
  private posts(): GuardSpawn[] { const at = (x: number, z: number, rank: GuardSpawn['rank'], beat?: number): GuardSpawn => ({ pos: V(x, 0, z), face: V(0, 0, 1), room: 'garden', rank, beat }); return [at(-3, 76, 'guard'), at(5.5, 75, 'hand'), at(-30, 3, 'guard', 16), at(30, 3, 'hand', 16), at(0, -38, 'heavy', 12)]; }
  private swing() { for (const [i, g] of this.leaves.entries()) g.rotation.y = (i ? Math.PI : 0) + (i ? 1 : -1) * -this.k * 1.75; const shut = this.k < 0.5; this.bar.y0 = shut ? 0 : -99; this.bar.y1 = shut ? 6.6 : -98; }
  /** They come in, or they are in already. */
  private move(walk: boolean) { const r = this.rng; for (const [i, s] of this.settlers.entries()) { s.gone = false; if (walk) { s.pos.set(r.range(-5, 5), 0, WALL.half + 6 + i * 1.6); this.aim(s, true); } if (!this.open) s.gone = true; } if (this.linen) this.linen.visible = this.open && !walk; }
  private aim(s: Soul, far = false) { const t = TOWERS[Math.floor(Math.random() * 12)]!; s.goal = far ? V((Math.random() - 0.5) * 7, 0, 46 - Math.random() * 30) : V(clamp(t.x + (Math.random() - 0.5) * 24, -74, 74), 0, t.z + 13 + Math.random() * 3); }
  tick(dt: number) {
    if (!this.up) return; const c = this.c, me = this.me, open = this.open; this.spoke -= dt;
    // The lamps: another minute of the drum every quarter of one. They come on at dusk whether anybody is there or not.
    const b = this.body, day = clamp((a.copy(this.seat.origin).normalize().applyQuaternion(b.quat).dot(b.sunDir) + 0.02) / 0.2, 0, 1); this.u3.uPow.value = 0.5 + 3.2 * (1 - day); this.drum += dt; if (this.drum > 12) { this.drum = 0; this.u3.uN.value = (this.u3.uN.value + 1) % 8; if (this.far < 90 && !open && !c.room) c.audio.rap('metal', 0.25, 0.2); }
    this.u3.uFree.value += ((open ? 1 : 0) - this.u3.uFree.value) * damp(0.35, dt); if (open !== this.was) { this.was = open; if (open) { c.audio.groan(1); c.audio.machine('wake', 1, 1.2); this.move(true); } else this.move(false); } const to = open ? 1 : 0; if (Math.abs(this.k - to) > 1e-3) { this.k += clamp(to - this.k, -dt * 0.22, dt * 0.22); this.swing(); if (this.k > 0.98 && this.linen) this.linen.visible = open; }
    if (c.room) return; const inside = Math.abs(me.x) < WALL.half && Math.abs(me.z) < WALL.half && me.y < 120, w = this.war, F = w.fight; if (!open && !w.won) { w.update(); const A = (w as unknown as { arena: { inTo(p: THREE.Vector3, o: THREE.Vector3): THREE.Vector3 } | null }).arena;
      if (F && A && c.feet && inside && !this.pass && !w.alarmed) { A.inTo(c.feet, a); const see = F.guards.find((g) => (g as { hp?: number }).hp !== 0 && g.pos.distanceTo(a) < 17); if (see) { if (this.warn <= 0 && fools(c, 2)) { this.pass = true; c.shout('Guard', 'Good evening! Go on through. I am so sorry, I did not know that it was you.'); } else if (this.warn <= 0) { this.warn = 9; c.audio.deny(); c.shout('Guard', 'You there! This is reserved. Back out of the gate, or I will have to do something, and I have never had to!'); c.say('You have been seen', 'Get out of their sight, or they will shoot', true); } else if ((this.warn -= dt) <= 0.5) { this.warn = 0; w.sour(); } } else if (this.warn > 0) this.warn = Math.max(0, this.warn - dt * 0.5); } }
    if (open) { for (const s of this.settlers) if (!s.gone && !s.goal && Math.random() < dt * 0.3) this.aim(s); if (this.spoke < -9 && c.free) { const s = this.settlers.find((q) => !q.gone && !q.spared && q.pos.distanceTo(me) < 6); if (s) { this.spoke = 0; c.shout('New neighbour', PASSING[Math.floor(Math.random() * PASSING.length)]!); } } }
  }
  /** Somebody has pulled the lever. */
  free() { const R = this.reign, n = R.do('stacks.gates'); R.sway('stacks', n === 1 ? -20 : -6, 'The gates of Belvedere are open.'); if (this.grip >= 60) R.sway('stacks', 58 - this.grip, 'The gates of Belvedere are open.'); this.c.deals.earn(n === 1 ? 700 : 150); this.c.audio.coin(); this.c.announce('The gates of Belvedere are open', 'There is room. There always was', 6); this.c.keep(); }
  private guard() {
    const c = this.c, s = stacks(c), R = this.reign, close = () => c.talk.close(), inn = (line: string) => { this.pass = true; close(); c.say('You may go in', 'The guards will not trouble you unless you trouble them'); c.shout('Gate guard', line); c.audio.confirm(); };
    this.say({ name: 'Gate guard', title: 'Ministry of Settlement' }, 'Belvedere is reserved. I cannot say for whom. I am not being discreet, nobody has told me. Eleven years on this gate and I have let in one cat.', [
      ...(disguiseOf(c) ? [{ label: 'Say nothing, and wait to be recognised', note: `You are got up as ${disguiseOf(c)!.name}`, pick: () => { if (fools(c, 1)) inn('I am so sorry. Nobody said. Nobody ever says. Go through, please, and I never asked.'); } }] : []),
      { label: 'I have come about the water', note: R.did('stacks.water') ? 'You do know a good deal about the water' : undefined, off: R.did('stacks.water') ? undefined : 'You do not know enough about the water here to keep this up', pick: () => inn('Water? It runs all day in there, for nobody. About time. Mind the lawn.') },
      ...(R.side === 'regime' ? [{ label: 'I serve the Paramount', pick: () => inn('Then you know more than I do. In you go. Straight path. They are all straight.') }] : []),
      { label: 'Here is 250 cr for the cat', off: c.deals.p.credits < 250 ? 'You need 250 cr' : undefined, pick: () => { c.deals.earn(-250); c.audio.coin(); inn('She will be very grateful. I am looking the other way. It is the same view.'); } },
      { label: 'Who do you think it is for?', pick: () => this.say({ name: 'Gate guard', title: 'Ministry of Settlement' }, evidence(s) ? 'Four of us share a room on floor 33. I come here, I look at three hundred and sixty flats, I go home and I climb over Denny. I try not to think in a straight line about it.' : 'People of merit, they say. They must be very quiet ones.', []) }], 'I will stay outside');
  }
  acts(): Act[] {
    if (!this.up || this.far > 130 || this.c.room) return []; const me = this.me, out: Act[] = [], calm = !this.war.alarmed || this.war.won; if (me.y > 3) return out; if (!this.war.won) out.push(...this.war.acts(this.c.feet!));
    if (!this.open && calm && Math.abs(me.x) < 8 && Math.abs(me.z - WALL.half) < 5) { if (this.pass) out.push(this.act('in', 0, 0, me.z, 8, me.z > WALL.half ? 'Go in by the gate' : 'Go out by the gate', () => { const p = this.seat.global(0, 0.1, me.z > WALL.half ? WALL.half - 2.4 : WALL.half + 2.4, V()); this.c.walker!.pos.copy(p); this.c.audio.scrape(0.5); })); else if (me.z > WALL.half) out.push(this.act('guard', 0, 0, me.z, 8, 'Talk to the gate guard', () => this.guard())); }
    if (Math.hypot(me.x - LODGE.x, me.z - (LODGE.z - LODGE.hz)) < 4) out.push(this.act('office', LODGE.x, 0, LODGE.z - LODGE.hz - 0.6, 2.4, 'Go into the porter’s office', () => { this.c.audio.rap('wood', 0.8, 0.6); this.c.enter(office(this.c, this), this.site); }, { off: this.war.alarmed && !this.war.won ? 'Not while they are shooting' : null }));
    for (const [i, t] of TOWERS.entries()) if (Math.hypot(me.x - t.x, me.z - t.z - TOWER.half - 2) < 4) out.push(this.act(`t${i}`, t.x, 0, t.z + TOWER.half + 2, 2.8, `Go into tower ${i + 1}`, () => { this.c.audio.whoosh(0.5); this.c.enter(flat(this.c, this, i), this.site); }));
    if (wayOpen(this.c, 'belvedere') && Math.hypot(me.x - GRATE.x, me.z - GRATE.z) < 4) out.push(this.act('grate', GRATE.x, 0, GRATE.z, 2.4, 'Climb down the grating', () => { void import('./under').then((m) => this.c.enter(m.under(this.c, this, 'belvedere'), this.site)); })); return out;
  }
  sights(): Sight[] {
    if (!this.up || this.far > 190 || this.c.room) return []; const me = this.me, out: Sight[] = [], s = (key: string, x: number, y: number, z: number, label: string, sub?: string) => out.push({ key: `${this.site.id}${key}`, pos: this.seat.global(x, y, z, V()), label, sub }), near = (x: number, z: number, r: number) => Math.hypot(me.x - x, me.z - z) < r; if (near(0, WALL.half, 60) && !near(0, WALL.half, 4)) s('gate', 0, 8, WALL.half, this.open ? 'Belvedere' : 'The gate', this.open ? 'Open' : 'Reserved'); if (near(LODGE.x, LODGE.z, 42) && me.z < WALL.half) s('lodge', LODGE.x, 3.6, LODGE.z - LODGE.hz, 'Porter’s office'); for (const [i, t] of TOWERS.entries()) if (near(t.x, t.z + 9, 24) && !near(t.x, t.z + 9, 5)) s(`t${i}`, t.x, 4.6, t.z + 9.4, `Tower ${i + 1}`, this.open ? 'Somebody is in' : 'The door is not locked'); if (near(GRATE.x, GRATE.z, 20) && wayOpen(this.c, 'belvedere')) s('grate', GRATE.x, 1.4, GRATE.z, 'The grating', 'Down to Candle Street'); return out;
  }
  goal() { if (this.far > 200 || this.c.room) return null; if (this.warn > 0) return { title: 'You have been seen', step: `Get out of sight: ${Math.ceil(this.warn)} s` }; const me = this.me; if (!this.open && me.z < WALL.half && Math.abs(me.x) < WALL.half) return { title: 'Belvedere', step: 'See what is in a tower, and who looks after the lamps' }; return null; }
  override dispose() { this.off(); this.war.dispose(); super.dispose(); }
}
export default (s: PlotStead, body: PlanetBody, c: Ctx) => new Reserve(s, body, c);
export const seedOf = (r: Reserve) => hash32(r.stead.seed, 0xbe1);
