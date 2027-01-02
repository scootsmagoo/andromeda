import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Shot } from '../../../render/ordnance';
import { heading } from '../../../render/wilds/deep-life';
import { HOOKS, LONG, NEST, topAt } from '../../../render/wilds/deep-titan';
import type { Foe } from '../../combat';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx } from '../kit';
import type { Deep } from './index';
import { BED, CABLE_END, CABLE_ROUND, FLOOR, JET, TOWN_Y, jetAt, riseAt, type P3 } from './plan';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), of = (p: P3) => V(p[0], p[1], p[2]);
const a = V(), b = V(), d = V(), q = new THREE.Quaternion(), UP = V(0, 1, 0);
/** Where the thing down there lies before it is anybody's friend. */
const LAIR = of(FLOOR), END = of(CABLE_END), TOWN = V(0, TOWN_Y, 0), CSS = '#ffcf8f', DEEP = '#8ff0d2';
/** Credits: a brace for the hull, a bead of helium, and what the town has saved up for whoever brings its diver home. */
const COST = { brace: 1200, bead: 15 } as const, REWARD = 6000, RISE = 78;
type Stage = 'dive' | 'cable' | 'search' | 'towed' | 'hooks' | 'loose' | 'rise' | 'free';
const EVERY = [2.3, 2.9, 2.6];

/** What happens in there: a town, a cable, a diver who has not been heard of, and the Floor. */
export class Story {
  stage: Stage; private hook: Foe[]; private list: Foe[] = []; private fell = [0, 0, 0]; private cool = [2, 3, 4]; private heave = 0; private t = 0; private u = 0; private ring = 2; private said = new Set<string>();
  /** Somebody has been down here before and nothing is chained up: the one that lives here is asleep. */ private wild: boolean;
  riding = false; private look = { x: 0, y: 0 }; private bell = { on: false, p: V(), v: V(), q: new THREE.Quaternion() }; private show = 0; private way = 0; private blend = 0; private from = V(); private fromQ = new THREE.Quaternion();
  private errand: { at: V3; left: number; all: number; got: boolean; pay: number; km: number } | null = null; private jobs = 0; private talks = 0;
  constructor(private g: Deep, private c: WildCtx) {
    this.wild = c.has('over') && !c.hasHere('freed'); this.stage = c.hasHere('freed') ? 'free' : c.hasHere('end') ? 'search' : c.hasHere('job') ? 'cable' : 'dive';
    this.hook = HOOKS.map((_, i) => ({ id: `wild:deep-hook${i}`, name: 'Winch hook', kind: 'Still under power', pos: V(), vel: V(), radius: 62, side: 100, hull: 300, hullMax: 300, shield: 0, shieldMax: 0, hostile: true }));
    const T = g.titan; T.pos.copy(LAIR); heading(V(0.35, 0.02, -1).normalize(), UP, T.quat); T.swim = 0.05; T.glow = 0.05; T.bargeAt.set(LAIR.x + 700, -59.4e3, LAIR.z + 900);
    if (this.wild || this.stage === 'free') { T.chains.visible = false; T.held.fill(0); } if (this.stage === 'free') this.release(); this.jobs = c.best('jobs') ?? 0; this.way = 0;
  }
  private once(k: string, line: string, who = this.g.plan.master[0]) { if (this.said.has(k)) return; this.said.add(k); this.c.shout(who, line); }
  /** How fast the jet runs at a place in it. It slackens at the end of the cable, while that is where they are going. */
  run(an: number) { if (this.stage !== 'cable') return JET.run; const e = Math.abs(an - CABLE_ROUND); return lerp(1000, JET.run, smoothstep(0.02, 0.22, e)); }

  update(dt: number) {
    const { g, c } = this, { me, plan: P } = g; this.t += dt; const town = me.distanceTo(TOWN);
    if (this.stage === 'dive' && town < 9000 && g.alt < 2000) this.once('hail', c.has('over') ? `Ship in the eye, this is ${P.town}. If you are who we think you are, the harbour would like a word. Come close and slow down.` : `Ship in the eye, this is ${P.town}. Do come in. Mind the ropes, they are holding us up.`);
    if (this.stage === 'cable') {
      if (g.pipe !== null && g.pipe < JET.tube) this.once('jet', `That is the jet. It took the cable round with it. Ride it, and look for where the lamps stop.`);
      if (me.distanceTo(END) < 1500 || (g.pipe !== null && Math.abs(g.round - CABLE_ROUND) < 0.05 && g.pipe < 2200)) { this.stage = 'search'; c.doneHere('end'); c.audio.chime(64, 1, 2); c.announce('The end of the cable', 'It was not cut. It was let go of. Something is ringing, further down.', 6); }
    }
    if (this.stage === 'search') this.seek(dt); if (this.stage === 'towed' && this.t > 3.2) this.wake();
    this.beast(dt); this.tow(dt); this.chores(dt);
  }
  /** Follow the ringing, or the singing, down. */
  private seek(dt: number) {
    const { g, c } = this, n = g.me.distanceTo(LAIR), P = g.plan; this.ring -= dt; if (this.ring < 0) { this.ring = clamp(n / 3500, 1.3, 5); const k = clamp(1.15 - n / 26e3, 0.12, 1); if (this.wild) { g.voice.floor(k * 0.5); this.ring += 5; } else { g.voice.bell(k); c.audio.sonar(k); } g.titan.pulse = 0; }
    if (this.wild) return; if (g.alt < -44e3) this.once('bell1', `Is that a light? There is a light. Hello, light. The hull holds up best near the big lanterns. Do not touch them, they are ticklish.`, P.diver); if (n < 6500) this.once('bell2', `I am sitting on the Floor. It is quite flat, and rather warm. Come down beside me and hook on.`, P.diver);
  }
  /** What the beast is doing. */
  private beast(dt: number) {
    const { g, c } = this, T = g.titan, me = g.me; if (T.pulse >= 0) { T.pulse += dt * 1700; if (T.pulse > LONG + 700) T.pulse = -1; }
    if (this.stage === 'free') this.roam(dt); else if (this.stage === 'rise') this.climb(dt);
    else {
      T.beat += dt * (this.stage === 'hooks' ? 1.5 : 0.5); this.heave = Math.max(0, this.heave - dt * 0.3); const want = this.stage === 'hooks' || this.stage === 'loose' ? 0.3 + this.heave * 0.8 : 0.05; T.swim += (want - T.swim) * damp(1.2, dt); T.glow += ((this.stage === 'hooks' || this.stage === 'loose' ? 0.6 : this.stage === 'towed' ? 0.6 : 0.12) - T.glow) * damp(0.8, dt);
      const up = this.stage === 'hooks' || this.stage === 'loose' ? 260 + 420 * (3 - T.held.reduce((n, h) => n + h, 0)) : 0; T.pos.y += (LAIR.y + up - T.pos.y) * damp(0.7, dt);
      if (this.stage === 'loose') { T.bargeAt.y -= dt * (60 + this.t * 160); T.bargeRoll += dt * 0.12; if (T.bargeAt.y < BED - 1200) this.once('fire', `It is going into the fire. Good. I have wanted to say that for nine days.`, g.plan.diver); if (this.t > 5.5) { this.stage = 'rise'; this.t = 0; this.u = 0; this.from.copy(T.pos); this.fromQ.copy(T.quat); g.voice.floor(1); c.shake(0.7); c.announce('It is going up', 'Stay with it. It holds the pressure off you.', 5); } }
    }
    for (let i = 0; i < 3; i++) if (!T.held[i]) this.fell[i]! += dt * (200 + this.fell[i]! * 0.7); if (T.bargeAt.y < BED - 4000) T.chains.visible = false;
    const near = T.pos.distanceTo(me); T.group.visible = near < 34e3; T.update(me, this.fell); if (this.stage === 'hooks') this.guns(dt);
    g.sky.gap.set(T.pos.x, T.pos.y, T.pos.z, this.stage === 'rise' || (this.stage === 'free' && near < 9000) ? 2100 : this.stage === 'hooks' || this.stage === 'loose' || near < 3000 ? 1700 : 0);
  }
  private wake() {
    const { g, c } = this, T = g.titan; this.t = 0; g.voice.floor(1); T.pulse = 0; c.shake(0.8); c.audio.rumble(1.6, 0.8, 'roar');
    if (this.wild) { this.stage = 'loose'; c.say('It is awake', 'Give it room.'); return; }
    this.stage = 'hooks'; c.announce('The Floor is alive', 'It is chained to a wreck. Shoot the three hooks out of its back.', 7); this.once('alive', `That is not the ground. It caught me. I think it catches everybody. It has three great hooks in it, and they are still pulling.`, g.plan.diver);
  }
  private guns(dt: number) {
    const { g, c } = this, T = g.titan; this.hook.forEach((h, i) => {
      if (h.hull <= 0) return; g.world(T.hookAt[i]!, a); if (dt > 0) h.vel.copy(a).sub(h.pos).divideScalar(dt); if (h.vel.lengthSq() > 1e6) h.vel.set(0, 0, 0); h.pos.copy(a); if (!c.flying || g.me.distanceTo(T.hookAt[i]!) > 3300) return; this.cool[i]! -= dt;
      if (this.cool[i]! < 0.7 && this.cool[i]! > 0) { g.way(UP, b); c.ord.lamp(d.copy(h.pos).addScaledVector(b, 46), h.vel, '#ff5a30', 26, 7 * (0.7 - this.cool[i]!)); }
      if (this.cool[i]! < 0) { this.cool[i] = EVERY[i]!; const S = 900, far = h.pos.distanceTo(c.here), lead = b.copy(c.flight.vel).sub(h.vel).multiplyScalar((far / S) * 0.8).add(c.here); const at = h.pos.clone().addScaledVector(g.way(UP, d), 44); for (let k = 0; k < 3; k++) { const dir = V().copy(lead).sub(at).normalize().add(d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.05)).normalize(); c.ord.fire({ by: h.id, side: 100, kind: 'cannon', pos: at, vel: h.vel, dir, damage: 6, range: 3800, speed: S * (1 + k * 0.05), css: '#ff6a3c' }); } c.audio.rumble(0.3, clamp(1 - far / 4000, 0.1, 0.7), 'thud'); }
    });
  }
  struck(id: string, damage: number, at: V3, _s: Shot, mine: boolean) {
    const { g, c } = this, i = this.hook.findIndex((h) => h.id === id), h = this.hook[i]; if (!h || h.hull <= 0) return; h.hull -= mine ? damage : damage * 0.3; c.ord.hullHit(at, h.vel, 1.6); if (h.hull > 0) return;
    const T = g.titan; T.held[i] = 0; this.heave = 1; T.pulse = 0; g.voice.snap(); g.voice.floor(0.9); c.ord.explode(h.pos, h.vel, 60); c.shake(0.7); const left = T.held.reduce((n, k) => n + k, 0);
    if (left) c.say(left === 2 ? 'One hook is out' : 'Two hooks are out', left === 2 ? 'Two more.' : 'One more.'); else { this.stage = 'loose'; this.t = 0; c.say('It is free', 'The wreck is falling into the fire. Stand clear.'); }
  }
  foes() { if (this.stage !== 'hooks') return EMPTY; if (this.list.length !== 3) this.list = this.hook; return this.list; }

  private climb(dt: number) {
    const { g, c } = this, T = g.titan, me = g.me, far = Math.max(0, T.gap(me)), wait = c.flying ? lerp(1, 0.1, smoothstep(1500, 6500, far)) : 0; T.beat += dt * lerp(1.6, 3, wait); T.swim += (0.9 - T.swim) * damp(0.6, dt); T.glow = 0.75;
    const was = this.u; this.u = Math.min(1, this.u + (dt / RISE) * wait * smoothstep(0, 5, this.t)); riseAt(this.u, a); riseAt(Math.min(1, this.u + 0.004), b); riseAt(this.u - 0.004, d); b.sub(d);
    const k = smoothstep(0, 0.06, this.u); T.pos.lerpVectors(this.from, a, k); if (b.lengthSq() > 1) { if (this.u > 0.985) b.y = Math.max(b.y, 300); heading(b.normalize(), Math.abs(b.y) > 0.98 ? V(0, 0, 1) : UP, q); if (this.t < 6) q.slerp(this.fromQ, 1 - smoothstep(0, 6, this.t)); T.quat.slerp(q, damp(1.1, dt)); }
    const at = (x: number, k: string, f: () => void) => { if (was < x && this.u >= x && !this.said.has(k)) { this.said.add(k); f(); } };
    at(0.2, 'r1', () => g.voice.floor(0.8)); if (!this.wild) at(0.3, 'r2', () => c.shout(g.plan.diver, `All that junk on its back. It has been catching what falls and putting it down gently. For years, by the look of it.`)); at(0.5, 'r3', () => { T.pulse = 0; g.voice.floor(0.9); }); at(0.62, 'r4', () => c.shout(g.plan.master[0], `Something is coming up the eye. It is the size of the eye. Everybody hold on to something that is tied to something.`)); at(0.84, 'r5', () => { g.voice.floor(1); T.pulse = 0; c.shake(0.4); if (g.me.distanceTo(T.pos) < 7000 && c.flying) { this.show = 7.5; } });
    if (this.u >= 1) this.up();
  }
  /** Out in the light. */
  private up() {
    const { g, c } = this, first = !c.has('over'); this.stage = 'free'; this.t = 0; c.doneHere('freed'); c.audio.discover(); g.voice.floor(1); this.release();
    if (this.bell.on && !this.errand) { this.bell.on = false; c.pay(REWARD, `${g.plan.diver} is home`); } else c.pay(2500, `${g.plan.town} passed a hat round`); c.finish(); if (!first) c.announce('It is up in the light', 'It will stay in the eye for as long as there is an eye.', 6); c.say(`${g.plan.town} has work for you`, 'Call the harbour from close by. The jet can be raced, too.');
    c.shout(g.plan.master[0], this.wild ? `So we have one too. I shall have to repaint the sign.` : `We always said the Floor would hold us if we fell. Nobody thought to ask it.`);
  }
  /** Swims round the eye, up over the snow and down into it. */
  private roam(dt: number) {
    const { g } = this, T = g.titan, dir = g.plan.swirl; this.way += dt * 0.034; T.beat += dt * 1.5; T.swim += (0.55 - T.swim) * damp(0.5, dt); T.glow = 0.7; const f = (w: number, o: V3) => o.set(Math.cos(w * dir) * 8300, -5200 + 5000 * Math.sin(w * 2.3), Math.sin(w * dir) * 8300);
    f(this.way, a); f(this.way + 0.01, b); b.sub(a).normalize(); this.blend = Math.min(1, this.blend + dt / 12); const k = smoothstep(0, 1, this.blend); if (k < 1) { T.pos.lerpVectors(this.from, a, k); T.pos.y -= Math.sin(k * Math.PI) * 900; } else T.pos.copy(a); heading(b, UP, q); T.quat.slerp(q, damp(0.7, dt)); if (Math.random() < dt / 38) { g.voice.floor(clamp(1 - g.me.distanceTo(T.pos) / 16e3, 0.05, 0.8)); T.pulse = 0; }
  }
  private release() { const T = this.g.titan; T.held.fill(0); T.chains.visible = false; this.from.copy(T.pos); this.way = Math.atan2(T.pos.z, T.pos.x) * this.g.plan.swirl; this.blend = this.t > 0 || T.pos.y > -20e3 ? 0 : 1; if (this.blend) { T.swim = 0.55; } }

  /** The line under the ship, and what is on the end of it. */
  private tow(dt: number) {
    const { g } = this, B = this.bell, T = g.titan, has = B.on || (this.stage === 'search' && !this.wild) || (this.stage === 'towed' && !this.wild) || (!!this.errand && !this.errand.got); T.bell.visible = has; if (!has) return;
    if (this.errand && !this.errand.got) { a.copy(this.errand.at); a.y += Math.sin(this.c.time * 0.7) * 20; T.hang(a, q.setFromAxisAngle(b.set(1, 0, 0), 0.2 * Math.sin(this.c.time * 0.9))); g.glows.dot(a.x, a.y + 28, a.z, 80 + 50 * Math.max(0, Math.sin(this.c.time * 4)), 2, 0.4, 0.2); return; }
    if (!B.on) { T.place(NEST, a); T.hang(a, q.copy(T.quat)); g.glows.dot(a.x, a.y + 28, a.z, 90 + 70 * Math.max(0, Math.sin(this.c.time * 3)), 2.4, 0.5, 0.2); g.glows.dot(a.x, a.y, a.z, 130, 0.7, 0.45, 0.18); return; }
    // It swings a little behind and under, as a thing on forty metres of line does.
    a.set(0, -44, 26).applyQuaternion(g.turn).add(g.me); if (B.p.distanceTo(a) > 500) B.p.copy(a); b.copy(a).sub(B.p); B.v.lerp(b.multiplyScalar(9), damp(5, dt)); B.p.addScaledVector(g.vel, dt).addScaledVector(B.v, dt); b.copy(g.me).sub(B.p); const L = b.length(); if (L > 80) B.p.addScaledVector(b, (L - 80) / L); q.setFromUnitVectors(UP, b.normalize()); B.q.slerp(q, damp(6, dt)); T.hang(B.p, B.q); d.set(0, 26, 0).applyQuaternion(B.q).add(B.p); g.glows.line(d, g.me, 0.5, 0.9, 0.6, 0.3); g.glows.dot(d.x, d.y, d.z, 18, 2, 0.5, 0.2);
  }
  /** The hull gave out: whatever was on the hook goes back to where it was. */
  drop() { this.riding = false; if (this.errand?.got) { this.errand.got = false; this.bell.on = false; } }

  /** Things to do for the town afterwards. */
  private chores(dt: number) {
    const E = this.errand, { g, c } = this; if (!E) return; E.left -= dt * (c.talk.isOpen ? 0 : 1); if (E.left <= 0) { this.errand = null; this.bell.on = false; c.say('Too late', 'The pressure got to it first. The harbour has others.', true); c.audio.groan(0.8); return; }
    if (!E.got || g.me.distanceTo(TOWN) > 2300) return; this.errand = null; this.bell.on = false; this.jobs++; c.setBest('jobs', this.jobs); c.pay(E.pay, `Brought back from ${E.km} km, with ${Math.ceil(E.left)} s to spare`); c.audio.chime(76, 1, 2);
  }
  private post() {
    const { g, c } = this, r = new Rng((c.spot.seed ^ (this.jobs * 7919 + this.talks * 31)) >>> 0), most = Math.min(46, g.rate + 1), km = Math.round(clamp(20 + this.jobs * 3 + r.range(-2, 4), 17, most)), an = r.range(0, 6.28), R = r.range(1500, 6500), at = V(Math.cos(an) * R, -km * 1000, Math.sin(an) * R), way = at.distanceTo(TOWN), left = Math.round(way / 620 + 22);
    this.errand = { at, left, all: left, got: false, pay: Math.round((600 + km * 45) / 50) * 50, km }; this.bell.on = false; return this.errand;
  }

  steer(dt: number, inp: FlightInput, f: Flight) {
    if (!this.riding) return false; const T = this.g.titan, L = this.look; if (!this.c.flying || (this.stage !== 'rise' && this.stage !== 'free')) { this.riding = false; return false; }
    L.x = clamp(L.x - inp.x * dt * 1.3, -2.6, 2.6); L.y = clamp(L.y + inp.y * dt * 1.0, -0.5, 1.1); a.set(-60, topAt(-60, -640) + 62, -640); T.place(a, b); this.g.world(b, a); d.copy(f.pos); const far = d.distanceTo(a); if (far > 20) f.pos.lerp(a, 1 - Math.exp(-dt * (4 + 400 / Math.max(far, 1)))); else f.pos.copy(a);
    if (dt > 0) f.vel.copy(f.pos).sub(d).divideScalar(dt).clampLength(0, 4000); this.g.way(b.set(0, 0, 0), b); q.copy(this.g.site.quat).multiply(T.quat).multiply(q2.setFromEuler(eu.set(L.y, L.x, 0, 'YXZ'))); f.quat.slerp(q, damp(3, dt)); f.throttle = 0.6; return true;
  }
  /** From the harbour, for as long as it takes to go by. Any key gives the ship back. */
  camera(pos: V3, quat: THREE.Quaternion, dt: number) {
    if (this.show <= 0) return null; const { g, c } = this, i = c.input; this.show -= dt; if (this.show < 6.6 && i.pressed('Space', 'Enter', 'Escape', 'Mouse0', 'KeyW', 'KeyL')) this.show = 0; if (this.show <= 0) return null;
    a.set(1500, TOWN_Y + 900, -1900); b.copy(g.titan.pos).sub(a); g.world(a, pos); g.way(b.normalize(), d); m4.lookAt(NIL, d, g.site.up); quat.setFromRotationMatrix(m4); return 50;
  }
  held() { return this.show > 0 ? 'Something very large is going past' : null; }

  private slow() { return this.g.vel.length() < 900; }
  act(): { label: string; do(): void } | null {
    const { g, c } = this, T = g.titan, me = g.me; if (this.show > 0) return null;
    if (this.riding) return { label: 'Let go', do: () => { this.riding = false; c.flight.vel.add(g.way(b.set(0, 1, 0).applyQuaternion(T.quat), d).multiplyScalar(120)); } };
    if (this.errand && !this.errand.got && me.distanceTo(this.errand.at) < 600) return { label: 'Hook it', do: () => { this.errand!.got = true; this.hooked(this.errand!.at); c.say('Hooked', `Get it to ${g.plan.town} before it is crushed.`); } };
    if (this.stage === 'search' && T.gap(me) < 1200) { T.place(NEST, a); if (this.wild) return { label: 'Knock on it', do: () => { this.stage = 'towed'; this.t = 1.6; g.voice.hook(); } }; if (me.distanceTo(a) < 1100) return { label: 'Hook the bell', do: () => { this.stage = 'towed'; this.t = 0; this.hooked(a); c.say('Hooked', 'Take it home.'); this.once('hook', `Got it. Up, please, and do not dawdle. Did the ground just move?`, g.plan.diver); } }; }
    if ((this.stage === 'rise' || this.stage === 'free') && T.gap(me) < 700) return { label: 'Hold on to it', do: () => { this.riding = true; this.look.x = this.look.y = 0; c.audio.land(0.3); if (!c.has('rode')) { c.done('rode'); c.say('Holding on', 'Steer to look about. L lets go.'); } } };
    if (me.distanceTo(TOWN) < 2600 && this.slow()) return { label: 'Call the harbour', do: () => this.harbour() }; return null;
  }
  private hooked(p: V3) { const B = this.bell; B.on = true; B.p.copy(p); B.v.set(0, 0, 0); B.q.copy(this.g.titan.quat); this.g.voice.hook(); }
  prompts(): [string, string][] { return this.riding ? [['Mouse', 'Look about']] : []; }

  goal() {
    const { g } = this, P = g.plan, T = g.titan, E = this.errand, title = this.c.def.name; if (g.alt > 900e3) return null;
    // A giant is a large place, and only one part of it has anything in it.
    if (g.out > 60e3) return g.alt > 20e3 ? { title, step: `Fly to the eye of the storm, ${Math.round(g.out / 1000)} km round. Stay high: it is quicker up there` } : { title, step: 'There is only cloud here. Climb out of it, and fly to the eye of the storm' };
    if (g.alt > 110e3) return { title, step: 'Dive into the eye of the storm' };
    if (E) return { title: 'Before it is crushed', step: `${E.got ? `Take it to ${P.town}` : `Fetch what fell to ${E.km} km`}: ${Math.ceil(E.left)} s left` }; const lap = g.lapTime; if (lap !== null && this.stage !== 'cable') return { title: 'Once round the jet', step: `${lap.toFixed(1)} s${this.c.best('lap') !== null ? `, best ${this.c.best('lap')!.toFixed(1)} s` : ''}` };
    if (this.stage === 'dive') return g.alt > 3000 ? { title, step: 'Dive into the eye of the storm' } : { title, step: `Fly to ${P.town} and call the harbour. Fly through helium on the way` };
    if (this.stage === 'cable') { const j = g.pipe !== null && g.pipe < JET.tube * 1.3; return { title: `The bell “${P.bell}”`, step: j ? 'Ride the jet to where the cable ends' : g.alt > -30e3 ? 'Follow the lamps on the cable down to the jet' : 'Get into the jet and ride it round' }; }
    if (this.stage === 'search') { const near = g.me.distanceTo(LAIR); return this.wild ? { title: 'What lives here', step: near < 3000 ? 'Get close to it and wake it' : `Follow the singing down to ${Math.round(-LAIR.y / 1000)} km` } : { title: `The bell “${P.bell}”`, step: near < 2500 ? 'Fly close to the bell and hook it' : g.rate < 48 && g.alt > -46e3 ? 'Follow the ringing down. Rest under lantern bells as you go' : 'Follow the ringing down' }; }
    if (this.stage === 'towed') return { title: 'The Floor', step: 'Something is moving' }; if (this.stage === 'hooks') { const n = T.held.reduce((x, y) => x + y, 0); return { title: 'The Floor is alive', step: n === 1 ? 'Shoot out the last hook' : `Shoot out the ${n === 3 ? 'three' : 'two'} hooks` }; }
    if (this.stage === 'loose') return { title: 'The Floor is alive', step: 'Stand clear of it' }; if (this.stage === 'rise') return { title: 'Up', step: this.riding ? 'Hold on' : T.gap(g.me) > 2500 ? 'Catch up with it' : 'Fly up beside it, or hold on to its back' };
    return null;
  }
  sights() {
    const { g } = this, T = g.titan, out: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = [], P = g.plan, mark = (key: string, p: V3, label: string, css: string, edge = true, sub?: string) => out.push({ key: `deep-${key}`, pos: g.world(p, V()), label, css, edge, sub }); if (this.show > 0) return out;
    if (g.alt > 9e3 || g.out > 60e3) { mark('eye', V(0, 0, 0), 'The eye of the storm', CSS); return out; } const E = this.errand;
    if (E) mark('errand', E.got ? TOWN : E.at, E.got ? P.town : 'What fell', E.got ? CSS : '#ff9a7a'); else if (this.stage !== 'hooks' && this.stage !== 'loose' && (this.stage !== 'search' || g.alt > -20e3)) mark('town', TOWN, P.town, CSS, this.stage === 'dive' || this.stage === 'free');
    if (this.stage === 'cable') { if (g.alt > -29.5e3) mark('cable', V(0, Math.max(-30.2e3, g.me.y - 5000 < TOWN_Y - 900 ? g.me.y - 5000 : TOWN_Y - 900), 0), 'The cable', '#ffb35c'); else if (g.me.distanceTo(END) < 5000) mark('end', END, 'The end of the cable', '#ffb35c');
      // The way along it, and not the straight way, which goes out through the wall.
      else { const j = g.pipe !== null && g.pipe < JET.tube * 1.3, p = jetAt(Math.min(g.round + (j ? 0.24 : 0.1), CABLE_ROUND)); mark('jet', of(p), j ? 'This way' : 'The jet', '#ffb35c', true, j ? undefined : 'Fly in'); } }
    if (this.stage === 'search') { if (g.alt > -60e3) mark('floor', this.wild || g.me.distanceTo(LAIR) > 3500 ? LAIR : T.place(NEST, V()), this.wild ? 'Something singing' : 'Something ringing', DEEP); }
    if (!this.riding && (this.stage === 'rise' || (this.stage === 'free' && T.pos.distanceTo(g.me) < 14e3)) && !E) mark('titan', V().copy(T.pos).setY(T.pos.y + 420), this.stage === 'free' ? 'The Floor' : 'It is this way', DEEP, this.stage === 'rise');
    if (g.tired > 0.3 && !g.rest) { let best: V3 | null = null, n = 15e3; for (const p of g.pockets) { const k = p.at.distanceTo(g.me); if (k < n) { n = k; best = p.at; } } if (best) mark('rest', best, 'Rest here', '#b9ffe9', true, 'Lantern bell'); }
    return out;
  }

  /** The harbour, over the air. */
  private harbour(line?: string) {
    const { g, c } = this, P = g.plan, [name, title] = P.master; c.flight.throttle = 0; const css = CSS, B = g.beads, back = () => this.harbour(), say = (l: string, options: { label: string; note?: string; off?: string; pick(): void }[]) => c.talk.open({ name, title: `${title} of ${P.town}`, css, radio: true, line: l, options }), bye = { label: 'Goodbye', pick: () => c.talk.close() }; this.talks++;
    const trade = [
      { label: `Sell spare helium`, note: B.spare ? `${B.spare} beads for ${B.spare * COST.bead} cr` : undefined, off: B.spare ? undefined : 'None to spare: your hull cells come first', pick: () => { const n = B.spare; B.held -= n; g.keep(); c.pay(n * COST.bead, `${n} beads of helium`); this.harbour(`Lovely. That is ${n} beads further up than we were.`); } },
      ...(g.braced ? [] : [{ label: 'Fit braces in the hull', note: `${COST.brace} cr. Good for 6 km more, for good`, off: c.deals.p.credits < COST.brace ? `You need ${COST.brace} cr` : undefined, pick: () => { c.deals.earn(-COST.brace); c.done('brace'); g.braced = true; c.audio.chime(67, 1, 1); this.harbour(`There. If it creaks now, it is only settling. So we tell people.`); } }]),
    ];
    if (this.stage === 'dive' && this.wild) return say(line ?? `You are the one who went down and came up with the Floor. We have singing too, down where the cable stops. Half the town says it is the wind. The other half does not sleep.`, [{ label: 'I will go and see', pick: () => { this.begin(); this.stage = 'search'; c.doneHere('end'); c.talk.close(); } }, ...trade, bye]);
    if (this.stage === 'dive') return say(line ?? `This is ${P.town}. We hang here, we catch helium, and we try not to look down. Just now we have to. ${P.diver} went down the cable in the diving bell nine days ago, and the jet took the lot. This morning the bell began to ring.`, [
      { label: `I will go down for ${P.diver.split(' ')[0]}`, pick: () => this.brief() }, { label: 'How deep is it?', pick: () => this.harbour(`${Math.round(-FLOOR[1] / 1000)} kilometres, to the Floor. We have always said there was a floor. Your hull is good for ${g.rate}. Fill its cells with helium: ten beads to a cell, seven kilometres to a cell.`) }, ...trade, bye]);
    if (this.stage === 'free') { const E = this.errand; return say(line ?? (E ? `It is still falling, you know.` : [`The children wave at it. This morning it waved back, and we lost a balcony.`, `Things fall. It is what they do here. If you have a minute, something always wants fetching.`, `It came by at breakfast and looked in at the window. All of the windows.`][this.talks % 3]!), [{ label: 'Anything to fetch?', note: this.jobs ? `${this.jobs} brought back so far` : undefined, off: E ? 'You are on a job already' : undefined, pick: () => { const e = this.post(); say(`One of our bells has slipped its line. No one in it. It is at ${e.km} kilometres and it has about ${e.left} seconds before it is flat. ${e.pay} credits if it comes back round.`, [{ label: 'On my way', pick: () => c.talk.close() }, { label: 'Not that one', pick: () => { this.errand = null; back(); } }]); } }, ...trade, bye]); }
    return say(line ?? (this.wild ? `It is still singing. We have put wool in the baby’s ears and the baby has taken it out again.` : `Follow the cable. The lamps on it still work. If the hull tires, sit under one of the lantern bells until it stops complaining.`), [...trade, ...(this.errand ? [] : []), bye]);
  }
  private begin() { this.c.doneHere('job'); this.stage = 'cable'; this.said.delete('jet'); }
  private brief() {
    const { g, c } = this, P = g.plan; c.talk.open({ name: P.master[0], title: `${P.master[1]} of ${P.town}`, css: CSS, radio: true, line: `Good. The bell is called ${P.bell}. Go down the cable; there is helium all along it, so fill up. At the bottom the jet has hold of it. Ride the jet until the lamps stop, then listen.`, options: [{ label: 'Going down', pick: () => { this.begin(); c.talk.close(); c.audio.chime(60, 1, 2); } }] });
  }
  dispose() { if (this.c.talk.isOpen) this.c.talk.close(); }
}
const EMPTY: Foe[] = [], NIL = V(), m4 = new THREE.Matrix4(), q2 = new THREE.Quaternion(), eu = new THREE.Euler();
