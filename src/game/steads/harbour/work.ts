import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { Kit } from '../../../render/stationkit';
import { smallCrate, smallFish } from '../../../render/steads/harbour-fx';
import type { At } from '../../../render/steads/harbour-town';
import type { Act, Sight } from '../../field';
import { colourWord, type Opt } from './people';
import type { Port } from './index';

interface Load { m: THREE.Mesh; c: 0 | 1; state: 'pile' | 'hand' | 'down' | 'up'; home: At }
interface Loading { left: number; all: Load[]; flipped: boolean; done: number; wrong: number; lift: number }
interface Nets { open: boolean[]; twine: number; gust: number; blow: number; held: boolean }
interface Fish { m: THREE.Mesh; kind: 0 | 1 | 2; t: number; to: At | null; bottle: boolean }
interface Sorting { n: number; good: number; bad: number; next: number; on: Fish[]; gap: number }
const CREW = 6, HAUL = 14;

/** The work there is on the quays for anybody with hands: loading against the clock, mending, and sorting the catch. */
export class Work {
  private load: Loading | null = null; private nets: Nets | null = null; private sort: Sorting | null = null; private rags: THREE.Mesh[] = []; private rng: Rng; private geo: THREE.BufferGeometry[] = []; private names: [string, string];
  constructor(readonly p: Port) { const c = p.culture.colours; this.rng = new Rng(hash32(p.stead.seed, Math.floor(p.c.time))); this.names = [colourWord(c[0]), colourWord(c[1])]; if (this.names[0] === this.names[1]) this.names[1] = 'the other'; }
  get loading() { return !!this.load; } get busy() { return !!(this.load || this.nets || this.sort); }
  private pay(n: number, what: string, kind: string) { const first = this.p.fresh(kind); this.p.c.deals.earn(Math.round(first ? n : n * 0.6)); this.p.c.audio.coin(); this.p.regard.add(first ? 3 : 0.5); this.p.c.say(`Paid ${Math.round(first ? n : n * 0.6)} credits`, what); }
  private shout(k: string, line: string) { this.p.c.shout(this.p.crew!.name(k), line); this.p.voice.cry(0.6, k.length); }

  /** Whoever gave the job that is being done. */ boss(k: string) { return (k === 'foreman' && !!this.load) || (k === 'netwife' && !!this.nets && this.nets.twine > 0) || (k === 'gutwife' && !!this.sort && !this.sort.on.length); }
  call(k: string): string | null { if (this.load && k === 'foreman') return 'Less looking, more lifting!'; if (this.p.market && k === 'gutwife' && !this.sort) return 'You! Can you tell a red fish from a silver one?'; return null; }
  offers(k: string): Opt[] {
    const p = this.p, h = p.hour, out: Opt[] = []; if (this.busy) { if ((k === 'foreman' && this.load) || (k === 'netwife' && this.nets) || (k === 'gutwife' && this.sort)) out.push({ label: 'I’ve had enough of this', pick: () => { p.shut(); this.stop('Given up. Nobody minds.'); } }); return out; }
    if (k === 'foreman') out.push({ label: 'Load the sling', note: 'up to 70 cr', off: h < 6 || h > 18 ? 'Work is from six to six' : undefined, pick: () => p.tell({ name: p.crew!.name(k), title: 'Foreman of the quay', at: p.who(k)?.soul.pos }, `Six crates by my feet. ${this.names[0][0]!.toUpperCase() + this.names[0].slice(1)} paint goes on the ${this.names[0]} pallet, ${this.names[1]} on the ${this.names[1]}. She sails in seventy-five seconds, and she won’t look back.`, [{ label: 'Start the clock', pick: () => { p.shut(); this.startLoad(); } }], 'Not today') });
    if (k === 'netwife' || k.startsWith('mender')) out.push({ label: 'Help with the nets', note: '45 cr', pick: () => p.tell({ name: p.crew!.name(k), title: 'Mends nets', at: p.who(k)?.soul.pos }, 'Eight holes, and here’s twine for three. Come back to the basket for more. When I shout, get hold of the foot rope, or the wind will undo what you’ve done.', [{ label: 'Give me the twine', pick: () => { p.shut(); this.startNets(); } }], 'My hands are cold') });
    if (k === 'gutwife') out.push({ label: 'Sort the catch', note: '4 cr a fish', off: h < 4 || h > 17 ? 'The boats aren’t in. Come early' : undefined, pick: () => p.tell({ name: p.crew!.name(k), title: 'Runs the gutting tables', at: p.who(k)?.soul.pos }, 'Silver in the blue tub, red in the red tub. And anything with a lamp on its head goes in the black tub, whatever colour it is, and you don’t look at it too long.', [{ label: 'Open the chute', pick: () => { p.shut(); this.startSort(); } }], 'I have just eaten') });
    return out;
  }
  goal() {
    const L = this.load, N = this.nets, S = this.sort; if (L) return { title: 'Load the sling', step: L.done >= CREW ? 'Stand clear of the hook' : `${L.done} of ${CREW} aboard, ${Math.max(0, Math.ceil(L.left))} seconds. ${L.flipped ? 'Pallets swapped: paint on the other paint' : 'Paint on the same paint'}` };
    if (N) { const n = N.open.filter((x) => !x).length; return { title: 'Mend the nets', step: N.gust < 2.6 && !N.held && N.blow <= 0 ? 'A gust is coming: hold the foot rope' : N.twine ? `${n} of 8 mended, twine for ${N.twine} more` : `${n} of 8 mended. Fetch more twine from the basket` }; }
    if (S) return { title: 'Sort the catch', step: `${S.good} right, ${S.bad} wrong, ${HAUL - S.n + S.on.length} to come` }; return null;
  }
  private stop(why?: string) { for (const l of this.load?.all ?? []) l.m.removeFromParent(); for (const f of this.sort?.on ?? []) f.m.removeFromParent(); for (const r of this.rags) r.removeFromParent(); this.rags = []; this.load = this.nets = this.sort = null; this.p.jibTo = null; if (why) this.p.c.say('Stopped', why); }
  private thing(g: THREE.BufferGeometry) { this.geo.push(g); return this.p.thing(g); }

  // ---- Loading
  private startLoad() {
    const p = this.p, order = [0, 0, 0, 1, 1, 1] as (0 | 1)[]; for (let i = 5; i > 0; i--) { const j = this.rng.int(0, i); [order[i], order[j]] = [order[j]!, order[i]!]; }
    this.load = { left: 75, flipped: false, done: 0, wrong: 0, lift: 0, all: order.map((c, i) => { const home = p.spot('load', i), m = this.thing(smallCrate(p.paints.paint[c], p.paints.wood)); m.position.set(home.x, home.y, home.z); return { m, c, state: 'pile', home }; }) }; p.jibTo = 0.9; p.c.audio.confirm(); p.voice.bell(0.6, 1, 520);
  }
  private held() { return this.load?.all.find((l) => l.state === 'hand') ?? null; }
  private lay(pad: 0 | 1) {
    const L = this.load!, l = this.held()!, want = (L.flipped ? 1 - l.c : l.c) as 0 | 1, p = this.p, s = p.spot('sling', pad); p.voice.slap(1); p.c.audio.thump(0.8, 3);
    if (want !== pad) { l.state = 'pile'; l.m.position.set(l.home.x, l.home.y, l.home.z); l.m.rotation.set(0, 0, 0); L.wrong++; p.c.audio.deny(); this.shout('foreman', L.flipped ? 'I said swapped! Back on the heap with it!' : 'Wrong paint! Back on the heap with it!'); return; }
    const n = L.all.filter((q) => q.state === 'down' && q.home === s).length; l.state = 'down'; l.home = s; l.m.position.set(s.x + (n % 2 ? 0.45 : -0.45), s.y + 0.02 + (n > 1 ? 0.58 : 0), s.z + (n > 1 ? 0 : 0.1)); l.m.rotation.set(0, n * 0.1, 0); L.done++; p.c.audio.confirm(); p.sparkle(s.x, s.y + 0.6, s.z);
    if (L.done === 3) { L.flipped = true; p.voice.horn(0.5); this.shout('foreman', `Stop! They’ve swapped berths! ${this.names[0]} on ${this.names[1]} now, ${this.names[1]} on ${this.names[0]}!`); }
    if (L.done === CREW) { L.lift = 0.01; p.voice.bell(1, 2, 520); this.shout('foreman', 'That’s the lot! Take her up!'); }
  }

  // ---- Nets
  private startNets() { const p = this.p; this.nets = { open: Array.from({ length: 8 }, () => true), twine: 3, gust: 13, blow: 0, held: false }; for (let i = 0; i < 8; i++) { const s = p.spot('tear', i), k = new Kit(), c = p.paints.paint[2]; k.mat([c[0] * 1.2, c[1] * 1.2, c[2] * 1.2], 0); let a: [number, number, number] | null = null; for (let j = 0; j <= 11; j++) { const t = (j / 11) * 6.2832, r = 0.27 * (1 + 0.22 * Math.sin(j * 2.3 + i)), b: [number, number, number] = [Math.cos(t) * r, Math.sin(t) * r, 0]; if (a) k.rod(a, b, 0.022, 4); a = b; } const m = this.thing(k.build()); m.position.set(s.x, s.y, s.z); m.rotation.y = s.r; this.rags.push(m); } p.c.audio.confirm(); }
  // ---- Fish
  private startSort() { this.sort = { n: 0, good: 0, bad: 0, next: 1, on: [], gap: 4.4 }; this.p.c.audio.confirm(); this.p.voice.chain(0.8); }
  private drop(tub: number) {
    const S = this.sort!, f = S.on.find((q) => !q.to && q.t > 0.35), p = this.p; if (!f) return; f.to = p.spot('tub', tub); f.t = 0; p.voice.slap(1);
    if (f.bottle) { S.good++; f.m.removeFromParent(); S.on = S.on.filter((q) => q !== f); p.tales?.bottle(); return; }
    const right = (f.kind === 0 && tub === 0) || (f.kind === 1 && tub === 1) || (f.kind === 2 && tub === 2); if (right) { S.good++; p.c.audio.blip(); } else { S.bad++; p.c.audio.deny(); this.shout('gutwife', f.kind === 2 ? 'The black tub! The black one! It’s looking at me!' : tub === 2 ? 'Not with those! They’ll talk!' : 'Silver’s blue, red’s red! Were you never small?'); }
  }

  acts(out: Act[]) {
    const p = this.p, L = this.load, N = this.nets, S = this.sort;
    if (L && !L.lift) { const h = this.held(); if (h) { const q = p.faced([0, 1].map((i) => ({ ...p.spot('sling', i), i })), 3.4); if (q) out.push(p.e(`lay${q.i}`, { ...q, y: q.y - 0.6 }, 3.6, `Put it on the ${this.names[q.i]} pallet`, () => this.lay(q.i as 0 | 1))); } else { const q = p.faced(L.all.filter((l) => l.state === 'pile').map((l) => ({ ...l.home, l })), 2.4); if (q) out.push(p.e(`lift${L.all.indexOf(q.l)}`, { ...q, y: q.y - 0.5 }, 2.8, `Pick up the ${this.names[q.l.c]} crate`, () => { if (q.l.state !== 'pile') return; q.l.state = 'hand'; p.c.audio.thump(0.4, 1.5); })); } }
    if (N) {
      const foot = p.spot('netwife'); if (N.gust < 3 || N.blow > 0) { const t = p.faced(p.all('tear').map((q) => ({ ...q })), 3.4); if (t && !N.held) out.push(p.e('foot', { x: t.x, y: p.me.y, z: t.z }, 4, 'Hold the foot rope down', () => { N.held = true; p.voice.creak(1); })); }
      else { const t = p.faced(p.all('tear').map((q, i) => ({ ...q, i })).filter((q) => N.open[q.i]), 2.2); if (t) out.push(p.e(`tear${t.i}`, { x: t.x, y: Math.max(p.me.y, t.y - 0.9), z: t.z }, 2.9, 'Mend the hole', () => this.mend(t.i), { hold: 1.5, off: N.twine ? null : 'No twine left. There is more in the basket by the net-mender' })); }
      if (N.twine < 3 && Math.hypot(foot.x - p.me.x, foot.z - p.me.z) < 2.8) out.push(p.e('twine', { x: foot.x, y: foot.y - 0.9, z: foot.z }, 2.8, 'Take more twine', () => { N.twine = 3; p.c.audio.blip(); }));
    }
    if (S) { const q = p.faced(p.all('tub').map((t, i) => ({ ...t, i })), 3.6), f = S.on.some((x) => !x.to && x.t > 0.35); if (q) out.push(p.e(`tub${q.i}`, { ...q, y: q.y - 0.6 }, 3.8, `Into the ${['blue', 'red', 'black'][q.i]} tub`, () => this.drop(q.i), { off: f ? null : 'Nothing on the table yet' })); }
  }
  private mend(i: number) { const N = this.nets!, p = this.p; if (!N.twine || !N.open[i]) return; N.open[i] = false; N.twine--; this.rags[i]!.visible = false; p.c.audio.confirm(); p.sparkle(p.spot('tear', i).x, p.spot('tear', i).y, p.spot('tear', i).z); if (N.open.every((x) => !x)) { this.stop(); this.pay(45, 'Eight holes fewer in the world', 'nets'); this.shout('netwife', p.culture.thanks); } else if (!N.twine) p.c.say('Out of twine', 'There is more in the basket by the net-mender.'); }
  sights(out: Sight[]) {
    const p = this.p, L = this.load, S = this.sort, at = (q: { x: number; y: number; z: number }, h: number) => p.global(q.x, q.y + h, q.z); if (L && !L.lift) for (const i of [0, 1]) out.push({ key: `pal${i}`, pos: at(p.spot('sling', i), 1.5), label: `${this.names[i]} pallet`, css: p.culture.colours[i], job: !!this.held() });
    if (this.nets && !this.nets.twine) out.push({ key: 'twine', pos: at(p.spot('netwife'), 1.1), label: 'Twine', job: true }); if (S) ['Blue', 'Red', 'Black'].forEach((l, i) => out.push({ key: `tub${i}`, pos: at(p.spot('tub', i), 1.2), label: l, css: ['#7fb4e8', '#e88a7a', '#c8c8c8'][i] }));
  }

  tick(dt: number) {
    const p = this.p, L = this.load, N = this.nets, S = this.sort; if (!this.busy) return; if (Math.hypot(p.me.x - (L ? p.spot('crane').x : N ? p.spot('netwife').x : p.spot('gutwife').x), p.me.z - 3) > 60 || p.c.room) return this.stop('You walked off. They’ll find somebody else.');
    if (L) {
      const h = this.held(), w = p.c.walker; if (h && w) { const d = p.seat.dirLocal(w.look, new THREE.Vector3()).setY(0).normalize(); h.m.position.set(p.me.x + d.x * 0.68, p.me.y + 0.72, p.me.z + d.z * 0.68); h.m.rotation.y = Math.atan2(d.x, d.z); }
      if (!L.lift) { const was = Math.ceil(L.left); L.left -= dt; if (L.left < 11 && Math.ceil(L.left) !== was) p.c.audio.lockTick(0.5); if (L.left <= 0) { p.voice.horn(1); this.stop('She sailed without them.'); this.shout('foreman', 'Gone! Look at her, gone! There’s another at the quarter. Again?'); } }
      else { const was = L.lift; L.lift += dt; const J = p.town!.jib, s0 = p.spot('sling', 0), s1 = p.spot('sling', 1), to = (s: At) => Math.atan2(s.x - J.at.x, s.z - J.at.z), i = L.lift < 3.2 ? 0 : 1; p.jibTo = to(i ? s1 : s0); const up = (k: number) => clamp((L.lift - 1 - k * 3.2) / 3, 0, 1); for (const l of L.all) { const k = l.home === s0 ? 0 : 1, u = up(k) ** 2; l.m.position.y += (u * 11 * dt) / 1; l.m.rotation.y += u * dt; if (u >= 1) l.m.visible = false; } if (Math.floor(was * 2) !== Math.floor(L.lift * 2)) p.voice.chain(0.8); if (L.lift > 7.4) { const pay = 34 + Math.round(clamp(L.left, 0, 45) * 0.8); this.stop(); this.pay(pay, `All six aboard with ${Math.ceil(L.left)} seconds in hand`, 'load'); this.shout('foreman', L.wrong ? 'Well. They’re on a ship, and it’s the right sea.' : 'Not one wrong. I’ll have to start being polite to you.'); } }
    }
    if (N) {
      const was = N.gust; N.gust -= dt; if (was >= 3 && N.gust < 3) { this.shout('netwife', 'Gust! Get hold of it!'); p.voice.creak(1); } if (N.gust <= 0 && N.blow <= 0) { N.blow = 1.6; p.voice.bed('sea', 0.4, 1400); if (N.held) { p.c.say('Held', 'The net pulls, and stays where it is.'); } else { const shut = N.open.flatMap((x, i) => (x ? [] : [i])), i = shut.length ? this.rng.pick(shut) : -1; if (i >= 0) { N.open[i] = true; this.rags[i]!.visible = true; p.c.audio.deny(); p.c.say('The gust tore one open again', '', true); } } } if (N.blow > 0 && (N.blow -= dt) <= 0) { N.gust = this.rng.range(11, 17); N.held = false; }
      this.rags.forEach((m, i) => { const k = N.blow > 0 ? 1 : 0.25; m.scale.setScalar(1 + 0.08 * Math.sin(p.c.time * 5 + i)); m.position.z = p.spot('tear', i).z + Math.sin(p.c.time * 9 + i) * 0.05 * k; });
    }
    if (S) {
      if (S.n < HAUL && (S.next -= dt) < 0 && !S.on.some((f) => !f.to)) { const bottle = S.n === 8 && !p.hasWord('bottle'), kind = (this.rng.chance(0.28) ? 2 : this.rng.int(0, 1)) as 0 | 1 | 2, red = kind === 1 || (kind === 2 && this.rng.chance(0.5)), c: Rgb = bottle ? [0.05, 0.2, 0.12] : red ? [0.5, 0.1, 0.05] : [0.42, 0.47, 0.52], m = this.thing(smallFish(c, kind === 2 && !bottle)); S.on.push({ m, kind, t: 0, to: null, bottle }); S.n++; S.gap = Math.max(2.5, S.gap - 0.14); p.voice.slap(0.6); }
      for (const f of [...S.on]) { f.t += dt; const a = p.spot('chute'), g = p.spot('gut'); if (!f.to) { const u = clamp(f.t / 0.7, 0, 1), v = Math.max(0, f.t - S.gap); f.m.position.set(a.x + (g.x - a.x) * u, a.y + (g.y - a.y) * u + 0.3 * Math.sin(u * Math.PI), a.z + (g.z - a.z) * u + v * 1.4); f.m.rotation.set(f.t < 3 ? Math.sin(f.t * 22) * 0.35 * Math.max(0, 1 - f.t / 3) : 0, 0.4 + Math.sin(f.t * 19) * 0.2 * Math.max(0, 1 - f.t / 3), 0); if (v > 0.5) { f.m.removeFromParent(); S.on.splice(S.on.indexOf(f), 1); S.bad++; S.next = 0.3; p.voice.slap(1); p.voice.gull(1, S.n); this.shout('gutwife', 'On the floor! That’s the gulls’ now!'); } } else { const u = f.t / 0.45; f.m.position.x += (f.to.x - f.m.position.x) * damp(9, dt); f.m.position.z += (f.to.z - f.m.position.z) * damp(9, dt); f.m.position.y = g.y + 0.9 * Math.sin(Math.min(1, u) * Math.PI) - u * 0.5; f.m.rotation.z += dt * 9; if (u >= 1) { f.m.removeFromParent(); S.on.splice(S.on.indexOf(f), 1); S.next = 0.25; p.voice.slap(0.7); p.spray(f.to.x, f.to.y + 0.3, f.to.z, 5); } } }
      if (S.n >= HAUL && !S.on.length) { const g = S.good; this.stop(); if (g >= 8) { this.pay(g * 4, `${g} of ${HAUL} in the right tub`, 'fish'); this.shout('gutwife', g === HAUL ? 'All of them? You’ve done this in another life, poor thing.' : 'That’ll do. Wash your hands, and then wash them.'); } else this.p.c.say('Not good enough to pay for', `${g} of ${HAUL} right. Ask for another go.`, true); }
    }
  }
  dispose() { this.stop(); for (const g of this.geo) g.dispose(); }
}
