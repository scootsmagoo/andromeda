import * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import { thingGeo, thingMat } from '../../render/things';
import { K } from '../../render/stationkit';
import { hash32, Rng } from '../../core/rng';
import type { Scheme } from '../../universe/zoning';
import type { Block } from '../../universe/citylayout';
import type { PrecinctPlan } from '../../universe/civic/precinct';
import { SMALL_ARM, type ArmId } from '../../universe/smallarms';
import type { TalkOption } from '../../ui/talk';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Sight } from '../field';
import { FINE, freshLaw, words as say, type Crime, type TownLaw } from '../law';
import { inBlock } from './beats';
import { Station } from './station';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V();
/** Longest a town keeps anybody, seconds of play. Contracts do not wait for ever. */
const TERM = 300;
const JOBS = [{ do: 'Pick up the litter', done: 'The pavement is clean' }, { do: 'Scrub the wall', done: 'The wall is clean' }, { do: 'Tighten the lamp post', done: 'The lamp post is straight again' }] as const;

/** What comes of being caught: the walk in the dark, the cell, and each of the ways out. Also whatever is outside a precinct for E to do. */
export class Custody {
  /** The house of the town the player is in, if it has one. */
  front: { o: Block; plan: PrecinctPlan } | null = null;
  /** Being taken in, or inside with a key turned. */
  get busy() { return this.dark > 0 || !!(this.c.room instanceof Station && this.c.room.o.jailed); }
  private dark = 0; private then: (() => void) | null = null;
  private marked = 0;
  private work: { key: string; at: V3[]; left: number[]; town: string } | null = null; private litter: THREE.InstancedMesh | null = null;
  private lost: { at: V3; key: string; n: number; mesh: THREE.Mesh } | null = null; private sought = '';
  private room: Station | null = null;
  constructor(private body: PlanetBody, private c: Ctx, private town: () => (TownLaw & { scheme: Scheme }) | null) {
    // Downed by officers comes to the same thing as going quietly, only with more bruises.
    c.law.taken = () => { const L = c.law; if (!L.level && !(c.room instanceof Station)) return false; if (!this.town()) return false; this.arrest(c, true); return true; };
  }
  /** Somewhere else that takes whoever is caught on this world, set by whoever owns it: true if they have been taken in there. By then nothing is held against them and their things are in their pockets. */
  static sent: ((c: Ctx, charge: { what: string; fine: number }) => boolean) | null = null;
  private get book() { return (this.c.deals.p.law ??= freshLaw()); }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    this.marked -= dt;
    if (this.dark > 0) {
      this.dark -= dt; const k = this.dark; c.law.dark = Math.min(1, k > 1.1 ? (2.6 - k) / 0.9 : k / 1.1);
      if (this.then && k <= 1.2) { const f = this.then; this.then = null; f(); }
      if (this.dark <= 0) c.law.dark = 0;
    }
    if (this.room && c.room !== this.room) {
      // Out through the front door, by whatever arrangement.
      const r = this.room; this.room = null; r.leaving();
    }
    if (c.room) return;
    const W = this.work;
    if (W) {
      const far = W.at.reduce((m, p) => Math.min(m, p.distanceTo(c.near)), 1e9);
      if (far > 260 || !c.near.lengthSq()) { this.quit(); }
    }
    this.purse(c);
  }
  dispose() { this.c.law.taken = () => false; this.c.law.dark = 0; this.tidy(); if (this.lost) { this.lost.mesh.removeFromParent(); this.lost = null; } }

  // ---- Taken in

  arrest(c: Ctx, down = false) {
    if (this.dark > 0) return;
    const T = this.town(); if (!T) return;
    if (!c.law.level && !(c.room instanceof Station)) return;
    const what = { ...c.law.charges() }; if (!Object.keys(what).length) what.officer = 1;
    this.sentence = { what, fine: Math.max(40, c.law.fine || FINE.officer) };
    if (this.jailed && this.was) this.sentence = { what: { ...this.was.what, officer: (this.was.what.officer ?? 0) + 1 }, fine: this.was.fine + FINE.officer };
    this.was = this.sentence;
    c.law.arrest(); if (c.armed.drawn && c.walker) c.armed.draw(false, c.walker); c.talk.close();
    c.announce('Arrested', `For ${say(this.sentence.what)}.`, 4); c.audio.gear();
    this.dark = down ? 1.7 : 2.6; this.then = () => this.lock(c);
  }
  private sentence: { what: Partial<Record<Crime, number>>; fine: number } = { what: {}, fine: 0 }; private was: Custody['sentence'] | null = null;
  private get jailed() { return this.c.room instanceof Station && this.c.room.o.jailed; }
  /** Weapons in the locker, player in the cell. */
  private lock(c: Ctx) {
    const T = this.town()!, B = this.book, kit = c.armed.kit;
    if (c.room) { this.room = null; c.leave(); }
    c.law.seize(); kit.heal();
    const mine = kit.owned.slice(); B.held = { town: T.key, name: T.name, arms: [...new Set([...(B.held?.arms ?? []), ...mine])] };
    // On file at once, so that somebody who stops playing here has not got away with it, nor lost anything.
    B.warrants[T.key] = { name: T.name, owed: 3, fine: this.sentence.fine, what: this.sentence.what, at: c.deals.p.clock };
    kit.owned = []; kit.current = null; Object.assign(c.deals.p.arms, kit.save()); B.served++;
    if (Custody.sent) { const charge = { what: say(this.sentence.what), fine: this.sentence.fine }; c.law.clear(); this.was = null; this.reclaim(c); if (Custody.sent(c, charge)) return; c.law.seize(); }
    this.go(true);
  }
  /** In at the front, or in at the back. */
  go(jailed: boolean) {
    const c = this.c, T = this.town(), F = this.front, L = c.city?.layout; if (!T || !L) return;
    const o = F?.o, foot = o ? inBlock(L, o, F.plan.foot[0], F.plan.foot[1], V()) : c.near.clone();
    // The walker comes from the game: it may only just have been put on its feet.
    const w = c.law.feet(); if (!w) return;
    w.pos.copy(foot); w.vel.set(0, 0, 0); c.walker = w; c.feet = w.pos;
    const dir = foot.clone().normalize(), law = c.law, key = T.key;
    const site = { id: `precinct${T.scheme.key}`, kind: 'outpost', seed: hash32(T.scheme.seed, 0x9c), name: `${T.name} precinct`, hint: '', radius: 20, dir, h: foot.length() - this.body.def.radius, turn: 0, tier: 1 } as unknown as Site;
    const room: Station = new Station(c, {
      style: L.style, town: T.name, seed: site.seed, order: T.order, peoples: T.scheme.enclaves.map((e) => e.people), dye: T.ways?.dye, jailed,
      what: () => say(jailed ? this.sentence.what : law.charges()), fine: () => (jailed ? this.sentence.fine : Object.keys(law.charges()).length ? law.fine : 0),
      held: () => (this.book.held?.town === key ? this.book.held.arms : []), reclaim: () => this.reclaim(c),
      release: (how) => { if (jailed) this.release(how, room); else law.clear(); },
      fled: () => { if (law.state === 'arrest') { law.escape(foot); c.say('You have broken out', 'Officers are on their way. Get out of sight.', true); } },
      counter: () => this.counter(room), riot: () => { law.report('officer', foot, 2); }, caught: () => this.arrest(c),
    });
    this.room = room; c.enter(room, site);
    if (jailed) c.say('You are in a cell', `${T.name} precinct. Your weapons are in the evidence locker.`);
  }
  private reclaim(c: Ctx) {
    const h = this.book.held; if (!h) return;
    for (const id of h.arms) if (id in SMALL_ARM) c.armed.take(id as ArmId);
    if (!c.armed.kit.current) c.armed.kit.current = c.armed.kit.owned[0] ?? null;
    this.book.held = null; Object.assign(c.deals.p.arms, c.armed.kit.save()); c.audio.reload(); c.say('You have your weapons back');
  }
  private release(how: 'paid' | 'served' | 'work', room: Station) {
    const c = this.c; if (this.dark > 0) return;
    this.dark = 2.6; this.then = () => {
      room.o.fled = () => {}; const T = this.town();
      if (how === 'served') c.deals.p.clock += Math.min(TERM, 60 + this.sentence.fine * 0.5);
      c.law.clear(); this.was = null;
      if (how !== 'work') this.reclaim(c);
      c.leave(); c.armed.kit.heal();
      if (how === 'work' && T) this.start(T);
      else c.announce(how === 'paid' ? 'Paid and released' : 'Released', how === 'paid' ? 'Nothing is held against you here.' : 'You have served your time. Nothing is held against you here.', 5);
    };
  }

  // ---- Something useful for the town

  private start(T: TownLaw & { scheme: Scheme }) {
    const c = this.c, F = this.front, L = c.city?.layout; if (!F || !L) { this.reclaim(c); return; }
    const o = F.o, [x0, x1, , z1] = o.lot, r = new Rng(hash32(T.scheme.seed, this.book.served)), at = ([[x0 + r.range(4, 20), z1 + 1.8], [x1 - r.range(4, 20), z1 + 1.8], [x1 + 1.8, z1 - r.range(8, 34)]] as const).map(([x, z]) => inBlock(L, o, x, z, V()));
    this.work = { key: T.key, at, left: [0, 1, 2], town: T.name };
    // Until it is done there is still a sheet, but nobody is looking at faces.
    this.book.warrants[T.key] = { name: T.name, owed: 2.5, fine: this.sentence.fine, what: this.sentence.what, at: c.deals.p.clock, alias: true };
    const geo = thingGeo('street work', (k) => { for (let i = 0; i < 9; i++) { const q = i * 2.4, d = 0.12 * i; k.mat([[0.4, 0.36, 0.28], [0.3, 0.06, 0.04], [0.08, 0.16, 0.24]][i % 3] as never, K.paint).at(Math.cos(q) * d, 0.02, Math.sin(q) * d, () => k.box(0, 0, 0, 0.2, 0.09 + (i % 4) * 0.05, 0.15, 0.015), q); } });
    const M = (this.litter = new THREE.InstancedMesh(geo, thingMat(c.world, this.body.lit).mat, 3)); M.frustumCulled = false; M.count = 0; c.world.scene.add(M);
    this.place();
    c.announce('Work for the town', 'Three small jobs near the precinct. Do not wander off.', 6);
  }
  private place() {
    const M = this.litter, W = this.work; if (!M || !W) return; const c = this.c, B = this.body, q = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    M.count = 0; for (const i of W.left) { const p = W.at[i]!; q.setFromUnitVectors(a.set(0, 1, 0), b.copy(p).normalize()); m.compose(a.copy(p).sub(W.at[0]!), q, one); M.setMatrixAt(M.count++, m); }
    M.instanceMatrix.needsUpdate = true; M.quaternion.copy(B.quat); M.position.copy(W.at[0]!).applyQuaternion(B.quat).add(B.pos).sub(c.cam);
  }
  private chore(i: number) {
    const W = this.work, c = this.c; if (!W) return; W.left = W.left.filter((k) => k !== i); c.audio.confirm(); c.say(JOBS[i]!.done, W.left.length ? `${W.left.length} left` : '');
    if (W.left.length) return;
    delete this.book.warrants[W.key]; this.tidy(); this.reclaim(c); c.announce('Work finished', 'An officer has brought your weapons out. Nothing is held against you here.', 6);
  }
  private quit() { const W = this.work; if (!W) return; const w = this.book.warrants[W.key]; if (w) w.alias = false; this.tidy(); this.c.say('You left before the work was done', `There is a warrant for you in ${W.town}. Your weapons are still at the precinct.`, true); }
  private tidy() { this.work = null; this.litter?.removeFromParent(); this.litter?.dispose(); this.litter = null; }

  // ---- The counter, and somebody's purse

  private counter(room: Station): TalkOption[] {
    const c = this.c, d = c.deals, T = c.talk, B = this.book, name = 'Sergeant', title = room.deck.def.name, css = '#8fb8ff', out: TalkOption[] = [];
    if (B.purse) out.push({ label: 'Hand in the purse you found', pick: () => { const n = B.purse!, r = Math.max(10, Math.round(n * 0.3)); B.purse = 0; d.earn(r); T.open({ name, title, css, line: `Every credit still in it. The owner has been in twice and cried once. They left ${r} for whoever was honest, so here you are.`, options: [{ label: 'Goodbye', pick: () => T.close() }] }); } });
    const list = d.wanted(); out.push({ label: 'Ask about bounties', off: list.length ? undefined : 'Nothing is posted today', pick: () => {
      const l = d.wanted().slice(0, 5);
      T.open({ name, title, css, line: 'These are the ones we cannot reach from here, there being a sky in the way. You have a ship.', options: [...l.map((q) => ({ label: `${q.who}, ${q.crime}`, note: `${q.pay} credits, ${q.system}`, off: d.p.bounties.length >= 5 ? 'You have enough already' : undefined, pick: () => { d.hunt(q); T.close(); c.say(`Bounty taken: ${q.who}`, `Last seen near ${q.system}.`); } })), { label: 'Goodbye', pick: () => T.close() }] });
    } });
    return out;
  }
  /** One to a town, now and then, on a pavement near where the player first walks. */
  private purse(c: Ctx) {
    const T = this.town(), L = c.city?.layout, P = this.lost;
    if (P && (!T || P.key !== T.key || !c.walker)) { P.mesh.removeFromParent(); this.lost = null; }
    if (this.lost) { const m = this.lost.mesh, B = this.body; m.position.copy(this.lost.at).applyQuaternion(B.quat).add(B.pos).sub(c.cam); m.quaternion.copy(B.quat).multiply(new THREE.Quaternion().setFromUnitVectors(a.set(0, 1, 0), b.copy(this.lost.at).normalize())); return; }
    if (this.litter) this.place();
    if (!T || !L || !c.walker || this.sought === T.key) return;
    this.sought = T.key; const r = new Rng(hash32(T.scheme.seed, Math.floor(c.deals.p.clock / 900), 0x9a)); if (this.book.purse || !r.chance(0.6)) return;
    const q = L.toCell(...(a.copy(c.near).normalize().toArray() as [number, number, number])), o = L.block(q.face, q.cx, q.cy); if (!o) return;
    const at = inBlock(L, o, r.chance(0.5) ? o.lot[0] - 1.6 : o.lot[1] + 1.6, r.range(o.lot[2] + 8, o.lot[3] - 8), V()), mesh = new THREE.Mesh(thingGeo('purse', (k) => { k.mat([0.22, 0.09, 0.035], K.paint).box(0, 0, 0, 0.2, 0.09, 0.14, 0.03); k.mat([0.6, 0.42, 0.12], K.metal).box(0, 0.085, 0, 0.12, 0.025, 0.03, 0.008); }), thingMat(c.world, this.body.lit).mat);
    mesh.castShadow = true; c.world.scene.add(mesh); this.lost = { at, key: T.key, n: 40 + r.int(0, 24) * 5, mesh };
  }

  // ---- For Watch to offer

  /** Shows the way for a while. */
  point() { this.marked = 90; }
  acts(feet: V3): Act[] {
    const c = this.c, out: Act[] = [], F = this.front, L = c.city?.layout; if (this.dark > 0 || !L) return out;
    if (F) { const p = inBlock(L, F.o, F.plan.foot[0], F.plan.foot[1] - 2.2, V()); if (p.distanceTo(feet) < 6) out.push({ key: 'precinct', pos: p, reach: 3.6, label: 'Go into the precinct', off: c.law.level ? 'Not while they are looking for you. Give yourself up instead' : null, do: () => this.go(false) }); }
    const W = this.work; if (W) for (const i of W.left) out.push({ key: `job${i}`, pos: W.at[i]!, reach: 2.2, label: JOBS[i]!.do, hold: 2, do: () => this.chore(i) });
    const P = this.lost; if (P && P.at.distanceTo(feet) < 3) out.push({ key: 'purse', pos: P.at, reach: 2, label: 'Pick up the purse', do: () => {
      P.mesh.removeFromParent(); this.lost = null; const T = c.talk;
      T.open({ name: 'A lost purse', title: this.town()?.name ?? '', css: '#e0b060', line: `There are ${P.n} credits in it, a ticket stub, and a drawing of somebody by somebody very young.`, options: [{ label: 'Keep it to hand in at the precinct', pick: () => { this.book.purse = P.n; this.point(); T.close(); c.say('You have a purse to hand in', 'The precinct is marked.'); } }, { label: `Take the ${P.n} credits`, pick: () => { T.close(); c.deals.earn(P.n); c.law.report('theft', c.near); } }] });
    } });
    return out;
  }
  sights(feet: V3): Sight[] {
    const out: Sight[] = [], F = this.front, L = this.c.city?.layout, W = this.work;
    if (F && L && (this.marked > 0 || this.book.purse)) { const p = inBlock(L, F.o, F.plan.foot[0], F.plan.foot[1], V()), d = p.distanceTo(feet); if (d > 9) out.push({ key: 'precinct', pos: p.setLength(p.length() + 4), label: 'Precinct', sub: `${Math.round(d / 5) * 5} m`, css: '#8fb8ff', edge: true }); }
    if (W) for (const i of W.left) out.push({ key: `job${i}`, pos: V().copy(W.at[i]!).setLength(W.at[i]!.length() + 1.4), label: JOBS[i]!.do, sub: `${Math.round(W.at[i]!.distanceTo(feet))} m`, job: true, edge: true });
    if (this.lost && this.lost.at.distanceTo(feet) < 14) out.push({ key: 'purse', pos: V().copy(this.lost.at).setLength(this.lost.at.length() + 0.6), label: 'Purse' });
    return out;
  }
}
