import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import type { Shot } from '../../../render/ordnance';
import { makeForms } from '../../../render/wilds/whales-body';
import { Course, Spark } from '../../../render/wilds/whales-road';
import { Snag } from '../../../render/wilds/whales-fleet';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Herd, type Member } from './herd';
import { Hunt } from './hunt';
import { Song } from './song';
import { Voice, type Note } from './voice';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V(), UP = V(0, 1, 0), ZERO = V(), m4 = new THREE.Matrix4();
/** meet: go to them. ride: be liked. song: be answered. lost: find the calf. home: bring it back. hunt: the barges. ship: the Candlemaker. after: friends. */
type Stage = 'meet' | 'ride' | 'song' | 'lost' | 'home' | 'hunt' | 'ship' | 'after';
const TALLOW = 'Captain Tallow', KEYS: Record<Note, string> = { H: 'Space', M: 'L', L: 'C' }, HUE: Record<Note, readonly [number, number, number]> = { H: [1, 0.68, 0.24], M: [0.15, 0.95, 0.8], L: [0.42, 0.42, 1] }, BLOOMS = 16;
interface Shotlist { t: number; len: number; see(t: number, pos: V3, look: V3): number }

class Whales implements Wonder {
  ready = false; herd!: Herd; hunt!: Hunt; snag!: Snag; readonly course: Course; readonly voice: Voice; stage: Stage; song = new Song(); private build = 0;
  /** 0 to 1: how used to the player they are. */ trust = 0; private t = 0; private met = false; private told = 0; private tail = 0; /** The film that is running, if one is. */ private film: Shotlist | null = null; private act0: { label: string; do(): void } | null = null;
  private wave = 0; private waveT = 0; private ambush = 0; private callT = 0; private way0 = 1; private cryT = 2; private blasts: { at: number; run(): void }[] = []; private leads = 0; private hushed = 0;
  private lap: { n: number; t: number } | null = null; private bloomPos = Array.from({ length: BLOOMS }, () => V()); private bloomLit = new Float32Array(BLOOMS); private nextBloom = 0; private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = []; private marked = { key: 'whales-1', pos: V(), label: '', sub: '', css: '#7fe0d8', edge: true };
  constructor(readonly c: WildCtx) {
    this.course = new Course(c.spot.seed); this.voice = new Voice(c.audio); const h = (w: string) => c.has(w); this.stage = h('over') ? 'after' : h('waves') ? 'ship' : h('calf') ? 'hunt' : h('sung') ? 'lost' : h('rode') ? 'song' : h('met') ? 'ride' : 'meet'; if (this.stage !== 'meet') this.trust = 1; if (this.stage === 'ride') this.trust = 0.2;
    for (let i = 0; i < BLOOMS; i++) this.course.at((i / BLOOMS) * this.course.long, this.bloomPos[i]!).add(c.at);
  }
  private make() {
    if (!makeForms()) return; const c = this.c;
    if (this.build === 0) { this.herd = new Herd(c, this.course, this.voice, this.stage === 'after'); this.build = 1; return; }
    if (this.build === 1) { this.snag = new Snag(c.world, c.at, c.spot.seed); this.build = 2; return; }
    this.hunt = new Hunt(c, this.herd, this.voice); this.hunt.onCut = (m) => this.cut(m); this.hunt.onKill = (w) => { if (w === 'barge') c.pay(150, 'A harpoon barge, for the salvage'); }; const H = this.herd; if (this.stage === 'meet' || this.stage === 'ride' || this.stage === 'song') H.set(H.old, 'gone'); if (this.stage === 'lost') this.hide(); this.ready = true;
  }
  private hide() { const m = this.herd.lost; m.goal.copy(this.snag.nook).add(this.c.at); this.herd.set(m, 'hide'); m.w.put(m.goal, V(0.3, 0.1, 1)); m.w.mood.glow = 0.05; this.cryT = 1; }
  private go(s: Stage) { this.stage = s; this.t = 0; this.told = 0; }

  update(dt: number, c: WildCtx) {
    if (!this.ready) { this.make(); return; } const H = this.herd, near = H.near; this.t += dt; this.act0 = null; for (let i = this.blasts.length - 1; i >= 0; i--) { const q = this.blasts[i]!; if ((q.at -= dt) <= 0) { this.blasts.splice(i, 1); q.run(); } }
    H.update(dt); H.begin(dt); this.hunt.update(dt); if (this.callT > 0) this.callT -= dt; this.hushed = Math.max(0, this.hushed - dt);
    if (this.stage === 'meet') this.meet(near); else if (this.stage === 'ride') this.ride(dt, near); else if (this.stage === 'song') this.sing(dt); else if (this.stage === 'lost') this.look(dt); else if (this.stage === 'home') this.lead(dt); else if (this.stage === 'hunt') this.fight(dt); else if (this.stage === 'ship') this.big(dt); else this.friends(dt);
    if (this.stage !== 'meet' && !this.hunt.busy && !this.hunt.ship.here) this.play(dt);
    this.blooms(dt); this.riding(dt); if (this.film) { this.film.t += dt; const i = c.input; if (this.film.t > this.film.len || (this.film.t > 0.7 && i.pressed('Escape', 'Enter', 'Mouse0', 'Space'))) this.film = null; }
    H.flush(dt);
  }
  /** Bubbles of light off the ship while it is in somebody's wake. */
  private riding(dt: number) { const H = this.herd, k = H.slip * smoothstep(80, 300, H.going.length()); if (k > 0.1 && Math.random() < dt * 60 * k) H.sparks.fly(Spark.Glow, a.copy(this.c.here).add(b.randomDirection().multiplyScalar(14)), c0.copy(H.going).multiplyScalar(0.72).add(b.randomDirection().multiplyScalar(18)), 1.6, 2.6, 0.8, 0.2, 0.9, 1, undefined, 0.4); if (this.tail > 0) this.tail -= dt; if (H.slip > 0.98 && this.tail <= 0) { this.tail = 14; this.voice.shimmer(0.6); H.nearest.w.sing(); } }

  // ------------------------------------------------------------ meeting them

  private meet(near: number) {
    const H = this.herd; if (this.t < 4) return; if (near < 2600 && !this.met) { this.met = true; H.set(H.pup, 'play'); this.voice.chirp(1, 3); }
    if (near < 1500 || (this.met && H.pup.near < 160)) { this.c.done('met'); this.voice.chirp(1, 0); this.voice.moan(98, 0.8, 2); this.c.say('A calf has come to look at you', 'It wants to play. Fly on, and it will follow.'); this.go('ride'); this.trust = 0.05; }
  }
  /** A calf that likes ships. */
  private play(dt: number) { const H = this.herd, m = H.pup; if (m.doing === 'road' && H.near < 2200 && this.stage !== 'home' && this.stage !== 'lost') { H.set(m, 'play'); } else if (m.doing === 'play' && (H.near > 7000 || this.stage === 'home' || this.stage === 'lost')) H.set(m, 'road'); if (m.doing === 'play' && m.near < 60 && Math.random() < dt * 0.4) { this.voice.chirp(0.9, m.seed + Math.floor(this.c.time)); m.w.sing(); } }
  private ride(dt: number, near: number) {
    const H = this.herd, n = H.nearest, calm = H.going.distanceTo(n.w.vel) < 170, was = this.trust; if (n.kind !== 'calf' || near < 90) { if (near < n.w.long * 0.35 + 90 && calm) this.trust += dt / 26; } if (H.inWake) this.trust += (dt / 15) * (0.3 + 0.7 * H.slip); if (H.under) this.trust += dt / 13;
    this.trust = Math.min(1, this.trust); for (const k of [0.35, 0.7]) if (was < k && this.trust >= k) { n.w.sing(); this.voice.moan(n.hz, 1, 1); n.mood = 1; H.blow(n); if (k === 0.35) { H.singer.ang = this.sideOf(H.singer); H.set(H.singer, 'beside'); } }
    if (this.trust >= 1) { this.c.done('rode'); H.chorus(); H.gleeful = 5; this.c.say('They trust you', 'The big one is coming over to sing.'); this.go('song'); this.song = new Song(); }
  }
  private sideOf(m: Member) { a.set(1, 0, 0).applyQuaternion(this.c.flight.quat); return b.copy(m.w.at[14]!).sub(this.c.here).dot(a) > 0 ? -1 : 1; }

  // ------------------------------------------------------------ the song

  private sing(dt: number) {
    const c = this.c, H = this.herd, m = H.singer, i = c.input, S = this.song; if (m.doing !== 'beside') { m.ang = this.sideOf(m); H.set(m, 'beside'); } m.lead = 0.82; const close = m.near < 1700; if (!close) { if (S.yours || S.sung) S.again(1.2); return; }
    const n = S.tick(dt); if (n) { this.voice.note(n, 98, 1, 1.15); m.w.sing(); m.mood = 0.7; this.ring(m.w.place(a.set(0, -30, -20), a), m.w.dir, n, m.w.long * 0.25); }
    // Where the notes hang: out ahead of the ship, high, level and low.
    const q = c.flight.quat, L = S.notes.length; for (let k = 0; k < L; k++) { this.spot(k, L, S.notes[k]!, a, q); const col = HUE[S.notes[k]!], sung = k < S.sung, got = S.yours && k < S.got, next = S.yours && k === S.got; if (!sung) continue; const p = got ? 1.7 : next ? 0.75 + 0.45 * Math.sin(c.time * 6) : k === S.sung - 1 && !S.yours ? 1.5 : 0.35; H.sparks.lamp(a, c.cam, got ? 13 : 9, col[0] * p, col[1] * p, col[2] * p); b.set(0, 0, 1).applyQuaternion(q); H.sparks.lamp(a, c.cam, next ? 6.4 + 0.8 * Math.sin(c.time * 6) : 5.2, col[0] * (next ? 1.4 : 0.6), col[1] * (next ? 1.4 : 0.6), col[2] * (next ? 1.4 : 0.6), Spark.Ring, b); }
    this.act0 = { label: 'Middle note', do: () => this.answer('M') }; if (i.pressed('Space')) this.answer('H'); else if (i.pressed('KeyC')) this.answer('L');
  }
  private spot(k: number, n: number, note: Note, out: V3, q: THREE.Quaternion) { return out.set((k - (n - 1) / 2) * 24, 17 + (note === 'H' ? 15 : note === 'L' ? -13 : 1), -150).applyQuaternion(q).add(this.c.here); }
  private ring(at: V3, n: V3, note: Note, size: number) { const h = HUE[note]; for (let i = 0; i < 2; i++) this.herd.sparks.fly(Spark.Ring, at, b.copy(n).multiplyScalar(260 + 60 * i).add(this.herd.going), 1.3 + i * 0.3, size * 0.2, size * (1 + i * 0.4), h[0] * 0.8, h[1] * 0.8, h[2] * 0.8, n); }
  private answer(n: Note) {
    const H = this.herd, c = this.c; this.voice.mine(n); this.ring(c.here, a.set(0, 0, -1).applyQuaternion(c.flight.quat), n, 60); if (this.stage !== 'song') return; const k = this.song.got, L = this.song.notes.length, r = this.song.answer(n); if (!r) return;
    if (r === 'wrong') { this.voice.wrong(); c.say('Not quite', 'Listen: it is singing it again.'); return; }
    this.spot(Math.min(k, L - 1), L, n, c0, c.flight.quat); const h = HUE[n]; for (let i = 0; i < 18; i++) H.sparks.fly(Spark.Glow, c0, b.randomDirection().multiplyScalar(26).add(H.going), 0.9, 2.4, 0.8, h[0] * 1.4, h[1] * 1.4, h[2] * 1.4, undefined, 1.5);
    if (r === 'phrase') { H.chorus(); H.gleeful = 3; for (const m of H.all) if (m.kind === 'calf' && m.doing === 'play') m.w.spin = 3; }
    if (r === 'song') { H.chorus(); H.gleeful = 8; H.singer.lead = 0.27; this.later(12, () => H.set(H.singer, 'road')); this.c.done('sung'); this.go('lost'); this.rise(); }
  }
  /** The oldest of them has been down there all the time. */
  private rise() {
    const c = this.c, H = this.herd, q = c.flight.quat, f = V(0, 0, -1).applyQuaternion(q), up = V(0, 1, 0).addScaledVector(f, 0.24).normalize(), at = c.here.clone().addScaledVector(H.going, 5.2).addScaledVector(f, 640); this.later(1.6, () => { this.voice.deep(1); c.shake(0.7); }); this.later(1.9, () => { const p = c.here.clone().addScaledVector(H.going, 3.6).addScaledVector(f, 620); at.copy(p); H.breach(H.old, p, up, 3.6, 430, f); H.old.w.mood.gold = 0; }); this.later(5.2, () => { this.voice.burst(); H.splash(at, up, 620, 0, H.going); c.shake(1); H.blow(H.old); });
    const side = V(1, 0, 0).applyQuaternion(q); this.shoot(11.5, (t, pos, look) => { pos.copy(c.here).addScaledVector(f, -230 - 90 * smoothstep(3, 9, t)).addScaledVector(side, 90).addScaledVector(UP, lerp(120, 40, smoothstep(1, 6, t))); const w = H.old.w; look.copy(at); if (H.old.doing === 'breach') look.lerp(w.at[10]!, 0.75); else look.addScaledVector(UP, -900); return 64; });
    this.later(9.5, () => { this.hide(); c.shout('Ship’s ear', 'All of them are singing now. All but one: a small voice is missing.'); }); this.herd.set(this.herd.lost, 'gone');
  }

  // ------------------------------------------------------------ the lost one

  private look(dt: number) {
    const c = this.c, H = this.herd, m = H.lost; if (m.doing !== 'hide') { if (!this.film && m.doing !== 'gone') this.hide(); return; } const far = m.near;
    if ((this.cryT -= dt) < 0) { this.cryT = lerp(3, 6.5, clamp(far / 20000, 0, 1)); this.voice.cry(0.25 + 0.75 * smoothstep(24000, 500, far)); if (far < 9000) { m.w.sing(); m.w.mood.glow = 0.5; H.sparks.fly(Spark.Ring, m.w.pos, ZERO, 2.4, 60, 1100, 0.3, 0.6, 0.8, b.copy(c.here).sub(m.w.pos).normalize().clone()); } }
    if (far < 900) { if (!this.told) { this.told = 1; c.say('It is hiding, and it is frightened', 'Sing to it, and it will come out.'); } this.act0 = { label: 'Sing to the calf', do: () => { this.answer('M'); this.voice.note('H', 294, 0.8, 0.7, 0.9); this.voice.chirp(1, 0); m.w.sing(); H.set(m, 'follow'); m.mood = 1; this.way0 = Math.max(1, this.homeFar()); this.ambush = 0; this.go('home'); c.say('It is coming with you', 'Lead it back to the herd. It rides in your wake.'); } }; }
  }
  private homeFar() { return this.herd.mother.w.gap(this.herd.lost.w.pos); }
  private lead(dt: number) {
    const c = this.c, H = this.herd, m = H.lost, left = this.homeFar(), k = 1 - left / this.way0; this.leads += dt; if (m.near > 6000 && m.doing === 'follow') { H.set(m, 'hide'); m.goal.copy(m.w.pos); } if (m.doing === 'hide' && m.near < 1100) { H.set(m, 'follow'); this.voice.chirp(1, 1); }
    if ((this.cryT -= dt) < 0) { this.cryT = 4 + 3 * Math.random(); if (m.doing === 'net') this.voice.cry(1); else this.voice.chirp(smoothstep(2500, 100, m.near), Math.floor(c.time)); }
    const due = this.ambush === 0 ? k > 0.24 : this.ambush === 1 ? k > 0.62 && !this.hunt.netters.length : false; if (due && left > 2600 && m.doing === 'follow') { this.ambush++; const n = this.ambush === 1 ? 2 : 3; for (let i = 0; i < n; i++) this.hunt.add('netter', a.copy(m.w.pos).addScaledVector(H.going, 2.2).add(b.set(Math.cos(i * 2.1 + 1), 0.4, Math.sin(i * 2.1 + 1)).multiplyScalar(1100)).clone(), m, i); c.audio.alarm(); c.shout('Net boat', this.ambush === 1 ? 'There it is. Small one. Mind the ship, it’s only a tourist.' : 'Two boats, he said. For a fish and a tourist, he said.'); c.say('Net boats are after the calf', 'Shoot them, or fly through a cable to cut it.'); if (this.ambush === 2) this.hunt.pirates(1, a.copy(c.here).addScaledVector(H.going, 4).add(b.set(0, 700, 0)).clone()); }
    if (left < 520 && m.doing === 'follow' && !this.hunt.netters.length) this.home();
  }
  private home() {
    const c = this.c, H = this.herd, m = H.lost, w = H.mother.w; c.done('calf'); H.chorus(); H.gleeful = 9; H.set(m, 'road'); m.along = H.mother.along + 40; m.across = H.mother.across - 170; m.high = H.mother.high - 40; m.mood = 1; this.voice.shimmer(); this.c.say('The calf is home', 'Its mother has it. The herd will remember.'); c.pay(400, 'For bringing the calf home');
    const s = V(0, 1, 0).cross(w.dir).normalize(); this.shoot(6.5, (t, pos, look) => { look.copy(m.w.at[10]!).lerp(w.at[5]!, 0.3); pos.copy(m.w.at[10]!).addScaledVector(s, -270 - 16 * t).addScaledVector(w.dir, 250 - 14 * t).addScaledVector(UP, 45); return 52; }); this.go('hunt'); this.wave = 0; this.waveT = 15;
  }
  private cut(m: Member | null) { const c = this.c; if (!m) return; this.voice.moan(m.hz, 1, 0); if (m === this.herd.old && this.stage === 'ship') { if (this.hunt.ship.winches) c.say('All cables cut', 'They are loading again. Shoot the winches while they do.'); return; } if (this.stage === 'home') { this.voice.chirp(1, 0); c.say('Cut loose', 'Keep going. Home is not far.'); } else if (this.stage === 'hunt') c.say('Cut loose', this.hunt.barges.length ? 'Now the barges.' : ''); }

  // ------------------------------------------------------------ the hunters

  private fight(dt: number) {
    const c = this.c, H = this.herd, T = this.hunt; if (T.busy) { this.offer(); this.t = 0; return; } if (H.near > 3500 || H.going.length() > 1500) return;
    if ((this.waveT -= dt) > 0) return; if (this.wave >= 2) { c.done('waves'); H.chorus(); c.pay(600, 'Two waves of whalers'); this.go('ship'); this.waveT = 12; return; }
    this.wave++; const n = this.wave === 1 ? 2 : 3, who = [H.singer, H.all[3]!, H.mother]; for (let i = 0; i < n; i++) { const m = who[i]!; a.set(0, 1, 0).cross(m.w.dir).normalize().multiplyScalar(i % 2 ? 1900 : -1900); T.add('barge', a.add(m.w.pos).addScaledVector(m.w.dir, 900 - i * 300).addScaledVector(UP, 500).clone(), m, i); } T.pirates(this.wave === 1 ? 1 : 3, a.copy(c.here).addScaledVector(H.going, 3).addScaledVector(UP, 1300).clone()); c.audio.alarm(); this.waveT = 9; this.callT = this.wave === 1 ? 5 : 8;
    if (this.wave === 1) { c.announce('Whalers', 'They hunt the herd for its light', 5); c.shout(TALLOW, 'Morning. You are parked in my larder. Move along, there’s a good ship.'); this.later(6, () => c.shout(TALLOW, 'It doesn’t hurt them. They just stop shining. People do need lamps, you know.')); } else { c.shout(TALLOW, 'That was a brand new barge. I had not even named it yet.'); c.say('More barges', 'Cut the cables, or call the matriarch.'); }
  }
  /** What L does in a fight: she comes up under whatever the ship is pointing at. */
  private offer() {
    const c = this.c, H = this.herd, o = this.hunt.aimed(); if (!o || this.callT > 0 || H.old.doing !== 'road') return; this.act0 = { label: 'Call the matriarch', do: () => {
      this.callT = 26; this.answer('L'); this.voice.deep(1); c.say('She is coming up', `Under the ${o.name.toLowerCase()} ahead of you.`); const up = V(0.12, 1, 0.2).normalize(), secs = 2.6, at = o.pos.clone().addScaledVector(o.vel, secs + 0.5); const s = a.copy(o.pos).sub(c.here).normalize().clone(), r = V(0, 1, 0).cross(s).normalize(), p0 = o.pos.clone().addScaledVector(s, -1150).addScaledVector(r, 720).addScaledVector(UP, 40); this.later(0.5, () => H.breach(H.old, at, up, secs, 640, s.clone().addScaledVector(r, -0.6))); this.later(1.7, () => { if (!o.dead) this.shoot(4.6, (t, pos, look) => { pos.copy(p0).addScaledVector(o.vel, t + 1.7).addScaledVector(r, 20 * t); look.copy(at).addScaledVector(UP, lerp(-160, 260, smoothstep(0.6, 3, t))); return 60; }); });
      this.later(0.5 + secs - 0.12, () => { this.voice.burst(); H.splash(at, up, 520, 0); c.shake(1.1); this.hunt.kill(o, 'whale'); c.audio.boom(140, 1); }); } };
  }
  private big(dt: number) {
    const c = this.c, H = this.herd, F = this.hunt.ship, T = this.hunt;
    if (!F.here && F.broken < 0) { if (H.near > 3500 || H.going.length() > 1500 || (this.waveT -= dt) > 0) return; if (H.old.doing === 'gone') H.set(H.old, 'road'); const w = H.old.w; a.copy(w.dir).setY(w.dir.y * 0.3).normalize(); const at = w.pos.clone().addScaledVector(a, 2500).addScaledVector(b.set(0, 1, 0).cross(a), 700).addScaledVector(UP, 260); F.come(at, w.pos); c.audio.alarm(); c.shake(0.8); c.announce('The Candlemaker', 'It has come for the matriarch', 5); c.shout(TALLOW, 'There she is. Eleven hundred metres of light bulb. All lines, please.'); const f = a.copy(at).sub(c.here).normalize().clone(); this.shoot(6, (t, pos, look) => { pos.copy(at).addScaledVector(f, -2500 + 120 * t).addScaledVector(b.set(0, 1, 0).cross(f), 700).addScaledVector(UP, -260 + 40 * t); look.copy(at).addScaledVector(UP, 60); return 58; }); this.wave = 0; return; }
    if (F.broken >= 0) return; if (F.age > 9 && !this.told) this.told = 1, c.shout(TALLOW, 'Four winches, four cables. And if that little ship cuts one, load it again. We have miles of the stuff.');
    if (F.age > 26 && this.wave === 0) { this.wave = 1; T.pirates(2, a.copy(F.pos).addScaledVector(UP, 900).clone()); }
    if (F.age > 8 && F.winches === 0 && !this.free) { this.free = true; F.quit(); this.freed(); } if (this.free) this.act0 = { label: 'Sing for all of them', do: () => this.final() };
  }
  private free = false;
  private freed() { const H = this.herd, c = this.c; H.set(H.old, 'road'); H.old.w.sing(); this.voice.deep(1); H.chorus(); c.say('She is free', 'Now sing, and all of them will answer.'); c.shout(TALLOW, 'It’s fine. It’s fine. We have more cable. Do we have more cable?'); }
  /** The whole herd, and the oldest of them through the middle of it. */
  private final() {
    if (this.film || this.hunt.ship.broken >= 0) return; const c = this.c, H = this.herd, F = this.hunt.ship; this.answer('H'); this.hushed = 24; H.chorus(); this.voice.deep(1); this.later(0.9, () => this.voice.choir(1)); this.later(1.2, () => c.shout(TALLOW, 'What’s that noise? Who is that singing? …Ah.'));
    const up = V(0.05, 1, 0.1).normalize(), at = F.pos.clone(), right = V(1, 0, 0).applyQuaternion(F.quat), fwd = V(0, 0, -1).applyQuaternion(F.quat), secs = 3.4; if (right.dot(a.copy(c.here).sub(at)) < 0) right.negate(); const away = right.clone().negate().addScaledVector(fwd, -0.35);
    for (const [i, m] of [H.singer, H.mother, H.all[3]!, H.all[4]!, H.all[5]!].entries()) this.later(1.6 + i * 0.28, () => H.breach(m, at.clone().addScaledVector(fwd, (i - 2) * 560 + (i % 2 ? 150 : -90)).addScaledVector(right, i % 2 ? 760 : -720).addScaledVector(UP, 200), up, 3.4, 430, away)); this.later(2.2, () => H.breach(H.old, at, up, secs, 700, away));
    this.later(2.2 + secs - 0.15, () => { this.voice.burst(); F.split(); H.splash(at, up, 900, 0.4);  this.voice.choir(1); H.gleeful = 40; for (let i = 0; i < 7; i++) this.later(0.4 + i * 0.5, () => this.hunt.spill(a.copy(at).addScaledVector(fwd, (Math.random() - 0.5) * 900).clone(), ZERO, H.small ? 24 : 70, H.old)); });
    this.later(5.6, () => { H.old.w.mood.gold = 0.01; this.gild = true; }); this.shoot(15, (t, pos, look) => { const k = smoothstep(0, 15, t); pos.copy(at).addScaledVector(right, 2050 - 260 * k).addScaledVector(fwd, 900 - 1100 * k).addScaledVector(UP, -330 + 700 * k); look.copy(at).addScaledVector(UP, lerp(-260, 420, smoothstep(3.2, 8, t))); return 62; });
    this.later(11, () => { c.finish(); c.pay(2500, 'The Candlemaker, for the salvage'); this.voice.shimmer(); this.stage = 'after'; this.t = 0; }); this.later(19, () => { this.c.read('What was in the jars', 'It was the herd’s own light, twenty years of it, on its way to be sold as lamps. It has gone home. The marks on the matriarch, where they took it from her, have filled up with gold.'); });
  }
  private gild = false;

  // ------------------------------------------------------------ afterwards

  private friends(dt: number) {
    const H = this.herd, c = this.c; if (!this.met && H.near < 5200) { this.met = true; if (this.t < 60 && this.hushed <= 0) { H.chorus(); H.gleeful = 8; c.say('They know you', `${c.spot.name} is singing your song.`); const m0 = H.singer; m0.ang = this.sideOf(m0); m0.lead = 0.82; this.meetT = 9; H.set(m0, 'beside'); this.later(24, () => { m0.lead = 0.27; if (m0.doing === 'beside') H.set(m0, 'road'); }); for (const m of H.all) if (m.kind === 'calf' && m !== H.pup) H.set(m, 'play'); this.later(16, () => { for (const m of H.all) if (m.kind === 'calf' && m !== H.pup) H.set(m, 'road'); }); } }
    if (this.gild) for (const m of H.all) m.w.mood.gold += ((m.kind === 'old' ? 1 : 0.35) - m.w.mood.gold) * damp(0.35, dt);
    if (H.near < 2500 && this.hushed <= 0 && !this.film) this.act0 = { label: 'Sing', do: () => { this.hushed = 7; this.answer('M'); this.later(0.8, () => { H.chorus(); H.gleeful = Math.max(H.gleeful, 5); H.blow(H.nearest.kind === 'calf' ? H.singer : H.nearest); }); } };
  }
  /** Rings of light round the road. Each one flown through gives the ship a push; all of them, one after another, is a lap. */
  private blooms(dt: number) {
    if (this.stage === 'meet') return; const c = this.c, H = this.herd, race = this.stage === 'after'; if (this.lap) { this.lap.t += dt; if (this.lap.t > 600) this.lap = null; }
    for (let i = 0; i < BLOOMS; i++) { const p = this.bloomPos[i]!, d = p.distanceTo(c.here); if (d > 26000) continue; this.course.way((i / BLOOMS) * this.course.long, b); const lit = (this.bloomLit[i] = Math.max(0, this.bloomLit[i]! - dt * 0.5)), k = (0.35 + (race && this.lap && i === this.nextBloom ? 0.9 : 0.15) + 2 * lit) * smoothstep(26000, 9000, d); for (let j = 0; j < 14; j++) { const an = (j / 14) * 6.2832 + c.time * 0.25, r = 215 * (1 + lit * 0.7); a.set(0, 1, 0).cross(b).normalize(); c0.crossVectors(b, a); a.multiplyScalar(Math.cos(an) * r).addScaledVector(c0, Math.sin(an) * r).add(p); H.sparks.lamp(a, c.cam, 26, k * (j % 3 ? 0.2 : 1), k * 0.85, k * (j % 3 ? 1 : 0.4)); } H.sparks.lamp(p, c.cam, 215 * (1 + lit * 0.7), 0.1 * k, 0.6 * k, 0.75 * k, Spark.Ring, b);
      if (d < 250 && lit <= 0) { this.bloomLit[i] = 1; H.slip = 1; this.boost = 3.5; this.voice.bloom(this.lap ? this.lap.n : 0); c.shake(0.15); H.splash(p, b, 170, i % 2 ? 0.8 : 0); if (!race) continue; if (this.lap && i === this.nextBloom) { this.lap.n++; if (this.lap.n >= BLOOMS) this.lapDone(this.lap.t); else this.nextBloom = (i + this.turn + BLOOMS) % BLOOMS; } else if (!this.lap || i !== this.nextBloom) { this.turn = H.going.dot(b) >= 0 ? 1 : -1; this.lap = { n: 0, t: 0 }; this.nextBloom = (i + this.turn + BLOOMS) % BLOOMS; } } }
    this.boost = Math.max(0, this.boost - dt); this.meetT = Math.max(0, this.meetT - dt);
  }
  private boost = 0; /** Seconds of being greeted: nobody flies past that. */ private meetT = 0; private turn = 1;
  private lapDone(t: number) { const c = this.c, was = c.best('lap'); this.lap = null; const best = was === null || t < was; if (best) c.setBest('lap', t); this.herd.chorus(); this.herd.gleeful = 8; this.voice.shimmer(); c.say(best ? 'Fastest time round the road' : 'Once round the road', `${clock(t)}${was !== null ? `, best ${clock(Math.min(t, was))}` : ''}`); if (best) c.pay(was === null ? 500 : 250, 'Round the road'); }

  // ------------------------------------------------------------ what the game asks

  /** In front of them and a little to one side, so that they come out of the dark and go by. */
  debut() {
    this.t = 0; const H = this.herd, C = this.course, s = H.S + H.singer.along + 1750, sun = this.c.world.nearest.sunDir; C.at(s, a); C.way(s, b); const side = V(0, 1, 0).cross(b).normalize(), k = side.dot(sun) >= 0 ? 1 : -1, pos = a.clone().add(this.c.at).addScaledVector(side, 470 * k).addScaledVector(UP, 40);
    return { pos, look: H.singer.w.at[10]!.clone().lerp(H.mother.w.at[10]!, 0.35), speed: 0 };
  }

  private later(at: number, run: () => void) { this.blasts.push({ at, run }); }
  private shoot(len: number, see: Shotlist['see']) { this.film = { t: 0, len, see }; }
  camera(pos: V3, quat: THREE.Quaternion) { const f = this.film; if (!f) return null; c0.copy(this.c.here); const fov = f.see(f.t, pos, c0); a.copy(c0).sub(pos); if (a.lengthSq() < 1) return null; quat.setFromRotationMatrix(m4.lookAt(ZERO, a, UP)); return fov; }
  steer(dt: number, _i: FlightInput, f: Flight) { if (!this.ready) return false; if (this.herd.carry.lengthSq() > 1 && !this.film) f.pos.addScaledVector(this.herd.carry, dt); if (this.film) { f.vel.multiplyScalar(Math.exp(-dt * 0.35)); f.pos.addScaledVector(f.vel, dt).addScaledVector(this.herd.carry, dt); return true; } return false; }
  gap(p: V3) { if (!this.ready) return 1e9; let g = this.herd.gap(p); g = Math.min(g, this.hunt.gap(p), this.snag.gap(a.copy(p).sub(this.c.at))); return g; }
  knock(speed: number, _n: V3) { const H = this.herd; if (H.near > 60) return false; const m = H.nearest; m.w.touch(this.c.here); m.mood = 0.5; if (m.kind === 'calf') this.voice.chirp(1, 0); else this.voice.moan(m.hz, 0.7, speed > 150 ? 2 : 3); return true; }
  limit(p: V3) {
    if (!this.ready) return Infinity; const H = this.herd, mid = p.distanceTo(this.c.at), out = Math.max(0, mid - 34000) * 0.3; let l = 720 + 900 * H.slip + (this.boost > 0 ? 700 : 0); if (this.stage === 'after' && this.lap) l += 500; if (this.stage === 'home') l = 360; else if (this.stage === 'song' && H.singer.near < 2600) l = 190; else if (this.meetT > 0) l = 240;
    // Quick to get to, and slower among them.
    else { const g = Math.min(H.near, this.hunt.ship.here ? Infinity : p.distanceTo(this.stage === 'lost' ? this.c.at : H.singer.w.pos)); if (this.stage === 'lost') { const k = H.lost.near; l = k < 2600 ? Math.min(l, 110 + k * 0.17) : Math.max(l, Math.min(3000, (g - 1000) * 0.12)); } else if (!this.lap) l = Math.max(Math.min(l, 400 + 900 * H.slip + Math.max(0, g - 900) * 0.4), Math.min(5000, (g - 1500) * 0.12)); if (g < 200) l = Math.min(l, 240 + g + 700 * H.slip); }
    // A hunter a long way off is not a long way to fly.
    const o = this.hunt.ship.here && !this.free ? this.hunt.ship.pos : this.hunt.barges[0]?.pos; if (o && this.stage !== 'home') l = Math.max(l, Math.min(2200, (p.distanceTo(o) - 1400) * 0.4));
    return Math.max(l, out);
  }
  wall(from: V3, dir: V3, range: number) { return this.ready ? this.herd.wall(from, dir, range) : Infinity; }
  chipped(at: V3, _d: V3, shot: Shot) { const H = this.herd; let best: Member | null = null, bg = 60; for (const m of H.all) { if (m.w.hidden) continue; const g = m.w.gap(at); if (g < bg) { bg = g; best = m; } } if (!best) return; best.w.touch(at); if (shot.by === 'player' && this.hushed <= 0) { this.hushed = 6; this.voice.moan(best.hz * 1.3, 0.9, 1); if (this.stage === 'ride') this.trust = Math.max(0, this.trust - 0.15); this.c.say('That was a whale', 'It is thick-skinned, but it noticed. Mind your aim.'); } }
  foes() { return this.ready ? this.hunt.list : NONE; }
  struck(id: string, damage: number, at: V3, shot: Shot, mine: boolean) { this.hunt.struck(id, damage, at, shot, mine); }
  act() { return this.film ? null : this.act0; }
  prompts(): [string, string][] { if (this.film) return [['Space', 'Skip']]; if (this.stage === 'song' && this.herd.singer.near < 1700) return [['Space', 'High note'], ['C', 'Low note']]; return []; }
  goal() {
    if (!this.ready) return null; const H = this.herd, T = this.hunt, title = this.c.spot.name, F = T.ship; let step = '';
    switch (this.stage) {
      case 'meet': step = 'Fly to the whales'; break;
      case 'ride': step = H.inWake ? `You are riding its wake. Stay with it: ${Math.round(this.trust * 100)}%` : H.under ? `Under its fin. Stay there: ${Math.round(this.trust * 100)}%` : `Swim close beside a whale, or in the wake behind it. Trust: ${Math.round(this.trust * 100)}%`; break;
      case 'song': step = H.singer.near > 1700 ? 'Fly to the whale that wants to sing' : this.song.yours ? 'Your turn. Sing the same notes, in your own time' : 'Listen: high, middle or low'; break;
      case 'lost': step = this.film ? 'The oldest of them is coming up' : H.lost.near < 900 && this.told ? 'Sing to the calf' : 'Follow the cry to the lost calf, in the ice'; break;
      case 'home': step = H.lost.doing === 'net' ? 'The calf is in a net. Fly through a cable to cut it, or shoot the boats' : T.netters.length ? 'Shoot the net boats' : H.lost.doing === 'hide' ? 'The calf has stopped. Go back for it' : 'Lead the calf back to its mother'; break;
      case 'hunt': step = T.barges.some((o) => T.holding(o)) ? 'Fly through a cable to cut the whale loose, or sink the barge' : T.barges.length ? 'Sink the harpoon barges' : 'Swim with the herd'; break;
      case 'ship': step = F.broken >= 0 ? 'Watch' : this.free ? 'Sing for all of them' : F.here ? `${F.lines ? `The matriarch is on ${F.lines === 1 ? 'a cable. Fly through it to cut it' : `${F.lines} cables. Fly through them to cut them`}${F.winches ? ', and shoot' : ''}` : F.winches ? 'Shoot' : 'She is coming loose'}${F.winches ? ` the winches: ${F.winches} left` : ''}` : 'Swim with the herd'; break;
      case 'after': step = this.lap ? `Ring ${this.lap.n + 1} of ${BLOOMS}, ${clock(this.lap.t)}` : `Swim with them, or fly the rings of light round the road${this.c.best('lap') !== null ? `. Best: ${clock(this.c.best('lap')!)}` : ''}`; break;
    }
    return { title, step };
  }
  sights() {
    const L = this.marks; L.length = 0; if (!this.ready || this.film) return L; const H = this.herd, m = this.marked, put = (p: V3, label: string, sub = '', css = '#7fe0d8') => { m.pos.copy(p); m.label = label; m.sub = sub; m.css = css; L.push(m); };
    if (this.stage === 'meet' || (this.stage === 'ride' && H.near > 1500)) put(H.singer.w.at[10]!, 'The herd'); else if (this.stage === 'ride') { if (!H.inWake && !H.under) put(H.singer.w.place(a.set(0, 0, 1250), a), 'Its wake'); } else if (this.stage === 'song') { if (H.singer.near > 1200) put(H.singer.w.at[4]!, 'The singer'); else if (this.song.yours) { const S = this.song, n = S.notes[S.got]!; this.spot(S.got, S.notes.length, n, a, this.c.flight.quat); put(a, KEYS[n], '', n === 'H' ? '#ffc766' : n === 'M' ? '#5ff0dc' : '#9d9bff'); } }
    else if (this.stage === 'lost' && H.lost.doing === 'hide') put(H.lost.w.pos, 'The lost calf'); else if (this.stage === 'home') { if (H.lost.doing === 'net' || H.lost.doing === 'hide') put(H.lost.w.pos, 'The calf', '', '#ffb066'); else put(H.mother.w.at[6]!, 'Its mother'); }
    else if (this.stage === 'hunt' || this.stage === 'ship') { const o = this.hunt.barges.find((q) => this.hunt.holding(q)) ?? this.hunt.barges[0]; if (o) put(o.pos, 'Harpoon barge', '', '#ff8a5c'); else if (this.hunt.ship.here && !this.free) { const p = this.hunt.ship.parts.find((q) => q.what === 'winch' && q.hull > 0); if (p) put(p.pos, 'Winch', '', '#ff8a5c'); } else if (H.near > 1500) put(H.singer.w.at[10]!, 'The herd'); }
    else if (this.stage === 'after') { if (this.lap) put(this.bloomPos[this.nextBloom]!, 'Next ring'); else if (H.near > 1500) put(H.singer.w.at[10]!, 'The herd'); } return L;
  }
  /** Nobody is lost out here: one of them comes up underneath, and carries the ship clear. */
  spare(): boolean {
    if (!this.ready || (this.stage !== 'home' && this.stage !== 'hunt' && this.stage !== 'ship')) return false; const c = this.c, H = this.herd, F = c.deals.fitout, from = this.hunt.ship.here ? this.hunt.ship.pos : (this.hunt.barges[0] ?? this.hunt.netters[0])?.pos ?? H.singer.w.pos;
    F.hull = Math.max(F.hull, 0.6); c.combat.shield = c.deals.stats.shield; for (const s of this.hunt.raiders) s.hostile && c.traffic?.hurt(s.id, 40, 'whale'); a.copy(c.here).sub(from); if (a.lengthSq() < 1) a.copy(UP); a.normalize(); a.y = Math.max(a.y, 0.25); const at = from.clone().addScaledVector(a.normalize(), 3600); for (let i = 0; i < 8 && this.gap(at) < 120; i++) at.addScaledVector(UP, 260);
    c.put(at, from, 90, true); this.voice.deep(1); H.chorus(); c.shake(0.8); c.say('A whale carried you clear', 'Your ship is patched up. Whatever you broke stays broken.'); return true;
  }
  get calm() { return this.stage !== 'after'; }
  /** Nothing over the picture while one of them is being watched. */ get bare() { return !!this.film; }
  held() { return this.film ? 'Not just now. Press Space to skip' : null; }
  get sub() { if (!this.ready) return undefined; const H = this.herd; return H.under ? 'Under a fin' : H.slip > 0.35 ? 'Riding the wake' : undefined; }
  dispose() { this.blasts.length = 0; this.film = null; this.voice.dispose(); this.herd?.dispose(); this.snag?.dispose(); this.hunt?.dispose(); }
}
const NONE: never[] = [];
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const make: WonderMaker = (c) => new Whales(c);
export default make;
