import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../../core/math';
import { spend } from '../../../core/spare';
import { Floating } from '../../../render/stationkit';
import { Bells, Drift, Glows } from '../../../render/wilds/deep-glow';
import { Life } from '../../../render/wilds/deep-life';
import { Crowd, Mold, skin, skinShared, type SkinShared } from '../../../render/wilds/deep-skin';
import { DeepSky } from '../../../render/wilds/deep-sky';
import { BLOWS, Titan } from '../../../render/wilds/deep-titan';
import { Cable, Town } from '../../../render/wilds/deep-town';
import type { Foe } from '../../combat';
import type { Flight, FlightInput } from '../../flight';
import type { Shot } from '../../../render/ordnance';
import type { WildCtx, Wonder } from '../kit';
import { Beads, PER, Rocks } from './beads';
import { Gauge } from './gauge';
import { BED, CABLE_END, EYE, HULL, JET, TOWN_Y, bellPlaces, deepPlan, layerAt, rated, tiring, type DeepPlan } from './plan';
import { Site } from './site';
import { Story } from './story';
import { Voice } from './voice';
import { Weather } from './weather';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), cam = V(), q = new THREE.Quaternion();

export class Deep implements Wonder {
  readonly plan: DeepPlan; readonly site: Site; readonly sky: DeepSky; readonly voice: Voice; readonly weather: Weather; readonly gauge = new Gauge(64); readonly beads: Beads;
  /** The ship, round the eye: where, how fast, which way it looks. */ readonly me = V(); readonly vel = V(); readonly nose = V(0, 0, -1); readonly turn = new THREE.Quaternion(); alt = 1e6;
  town!: Town; cable!: Cable; life!: Life; titan!: Titan; story!: Story; glows!: Glows; private bells!: Bells; private drift!: Drift; private rocks!: Rocks; private lumps!: Crowd; private lumpM!: THREE.ShaderMaterial;
  readonly pockets: { at: V3; r: number }[]; private shared!: SkinShared; private solid: Floating; private light: Floating; private jobs: (() => void | Generator<void>)[]; private job: Generator<void> | null = null; private air: { r: V3; m: number };
  /** How tired the hull is, 0 to 1, and how long it has been past bearing. */ tired = 0; private past = 0; /** Why it is resting. */ rest: 'bell' | 'breath' | 'jet' | null = null;
  /** In the pipe of the jet: how far off the middle of it, or null; how far round; and the lap being flown. */ pipe: number | null = null; round = 0; private lap = { on: false, sum: 0, t: 0, was: 0 };
  braced: boolean; private told = 0; private creak = 3; private deepest = 0;
  constructor(readonly c: WildCtx) {
    const body = c.world.planets.find((p) => p.def.id === c.spot.planet)!, w = c.world; this.plan = deepPlan(body.def, c.spot.seed); this.site = new Site(body); body.still = true;
    this.seat(); this.air = { r: body.view.betaR.clone(), m: body.view.betaM }; this.voice = new Voice(c.audio); this.braced = c.has('brace'); this.beads = new Beads(c.spot.seed, c.best('beads') ?? 0);
    this.sky = new DeepSky(w, body, this.plan, this.site.turn, (o) => { this.site.local(w.camPos, o); return this.site.alt(w.camPos); });
    this.sky.light.uSun.value.copy(body.sunDir).applyQuaternion(this.site.inv); this.pockets = bellPlaces(c.spot.seed).map((p) => ({ at: V(...p.at), r: p.r * 1.8 + 420 }));
    this.weather = new Weather(this.plan, this.sky, body); this.weather.onThunder = (near, big) => { c.audio.rumble(big, near, near > 0.6 ? 'crack' : 'roar'); if (near > 0.75) c.shake(0.25 * near); };
    this.solid = new Floating(w, this.site.pos); this.light = new Floating(w, this.site.pos); this.solid.quaternion.copy(this.site.quat); this.light.quaternion.copy(this.site.quat); this.solid.visible = this.light.visible = false; w.scene.add(this.solid); w.fx.add(this.light);
    // A piece a frame: the giant is still a disc in the window when the last of it is done.
    const few = w.tier === 'least' || w.tier === 'low', P = this.plan, haze = { value: 1e-5 };
    this.jobs = [
      () => { this.shared = skinShared(this.sky, w.tex.volume, P.heat, P.spark); this.town = new Town(); this.solid.add(this.town.group); return this.town.make(this.shared, P); },
      () => { this.cable = new Cable(this.shared); this.life = new Life(this.shared, P, few); this.solid.add(this.cable.mesh, this.life.group); this.life.onCall = (what, p) => { const n = clamp(1.2 - p.distanceTo(this.me) / 1200, 0, 1); if (what === 'join') { this.voice.flock(); if (!c.has('flock')) { c.done('flock'); c.say('The rays are flying with you', 'You go faster while they do.'); } } else this.voice[what === 'puff' ? 'puff' : 'coo'](n, 1); }; },
      () => { this.titan = new Titan(); return this.titan.build(this.shared, P, few); },
      () => { this.solid.add(this.titan.group, this.titan.chains, this.titan.bell); },
      () => {
        this.haze = haze; this.glows = new Glows(w, haze, 900); this.drift = new Drift(w, this.sky); this.bells = new Bells(w, haze, bellPlaces(c.spot.seed), new THREE.Color(...P.lamp)); this.light.add(this.glows.mesh, this.drift.mesh, this.bells.mesh);
        const m = new Mold(); m.paint(P.ice ? [0.5, 0.62, 0.7] : [0.3, 0.24, 0.22]).net(12, 8, (u, v, o) => { const an = u * 6.2832, h = Math.cos(v * Math.PI), r = Math.sin(v * Math.PI) * (1 + 0.22 * Math.sin(an * 3 + h * 4) + 0.12 * Math.sin(an * 5 - h * 7)); o.set(Math.cos(an) * r, h * (1 + 0.15 * Math.sin(an * 2)), -Math.sin(an) * r); }, undefined, true);
        this.lumpM = skin(this.shared, { many: true, paint: 'col *= 0.5 + textureLod(uVol, vM * 0.4 + vLit, 0.0).r; wet = 0.3;' }); this.rocks = new Rocks(few ? 14 : 22); this.lumps = new Crowd(m, this.lumpM, this.rocks.list.length); this.solid.add(this.lumps.mesh);
      },
      () => { this.story = new Story(this, c); this.beads.onTake = (run, full) => { c.audio.tinkle(4 + Math.min(run, 12)); this.c.flight.shake = Math.max(this.c.flight.shake, 0.03); if (full) { c.audio.chime(76, 1, 2); c.say(`Hull cell ${Math.floor(this.beads.cells)} is full`, `The hull is now good to ${this.rate} km.`); } }; },
    ];
  }
  private haze = { value: 1e-5 };
  /** The eye is where the player comes in, or as near to that as the sun shines: nobody can tell which way a giant was facing. */
  private seat() {
    const b = this.site.body, up = V().copy(this.c.here).sub(b.pos).normalize(), s = b.sunDir, most = 0.92, far = up.angleTo(s);
    // High sun is flat and low sun is dark. A slant is best.
    const want = clamp(far, 0.55, most); if (far < 0.05) up.set(-s.y, s.x, 0.1).normalize();
    const ax = V().crossVectors(s, up); if (ax.lengthSq() < 1e-6) ax.set(0, 1, 0); up.copy(s).applyAxisAngle(ax.normalize(), want); this.site.seat(up, V().copy(s).negate());
    b.storm(V().copy(up).applyQuaternion(b.quat.clone().invert()), 0.075);
  }
  get ready() { return !this.jobs.length && !this.job; }
  /** One small piece more of the building. True when there is none left. */
  work() { if (this.job) { if (this.job.next().done) this.job = null; } else if (this.jobs.length) this.job = this.jobs.shift()!() || null; return this.ready; }
  /** Kilometres the hull is good for. */
  get rate() { return Math.round(rated(this.beads.cells, this.braced)); }
  get km() { return -this.alt / 1000; }
  get layer() { return layerAt(this.alt); }
  world(p: V3, out = V()) { return this.site.world(p, out); }
  /** A way or a speed, from here to the system's axes. */
  way(p: V3, out = V()) { return out.copy(p).applyQuaternion(this.site.quat); }

  /** Low over the towers on the sunny side, with the eye open ahead and the whole world going away behind it. Already under way. */
  debut() { const s = V().copy(this.site.body.sunDir).applyQuaternion(this.site.inv), x = s.x > 0 ? 1 : -1; return { pos: this.world(V(11e3 * x, 12.6e3, 27.5e3)), look: this.world(V(-1e3 * x, 500, 0)), speed: 120, up: this.site.up.clone() }; }
  /** Metres along the cloud tops from the eye of the storm. */ get out() { return Math.hypot(this.me.x, this.me.z); }

  floor() { return BED; }
  limit(_p: V3) {
    if (!this.ready) return Infinity; const h = this.alt; if (this.pipe !== null && this.pipe < JET.tube * 1.3) return JET.run / (1 + this.c.flight.boost * 1.6);
    const wide = h > 20e3 ? Infinity : lerp(1000, 95 + 80e3 * 0.21, smoothstep(2e3, 30e3, h)), near = Math.min(this.town.gap(a.set(this.me.x, this.me.y - TOWN_Y, this.me.z)), this.titan.gap(this.me)); return Math.min(wide * (this.life.with > 3 ? 1.35 : 1), Math.max(230, near * 0.6 + 120));
  }
  get calm() { return this.alt < 80e3; }
  gap(p: V3) { if (!this.ready || this.alt > 40e3) return Infinity; const l = this.site.local(p, a), t = this.titan.gap(l); l.y -= TOWN_Y; return Math.min(t, this.town.gap(l)); }
  knock(speed: number) { this.c.shake(0.3); this.c.flight.throttle *= 0.4; this.c.audio.land(0.5); if (speed > 500) this.c.hurt(3, this.c.here); return true; }
  push(_p: V3, vel: V3, out: V3) {
    if (!this.ready || this.pipe === null) return out; const w = this.pipe; if (w > JET.tube * 1.6) return out;
    // Along the pipe, and back towards the middle of it unless they are steering out on purpose.
    const an = this.round, C = Math.cos(an), S = Math.sin(an), hold = smoothstep(JET.tube * 1.6, JET.tube * 0.9, w), dx = this.me.x - JET.x, rr = Math.hypot(dx, this.me.z), off = rr - JET.r, up = this.alt - JET.y, run = this.story.run(an), out_ = -this.nose.x * C + this.nose.z * S;
    // The nose leans the ship across the stream; a hard lean takes it out through the wall.
    const lean = 620, sx = -off * 0.55 + out_ * lean * 1.4, sy = -up * 0.55 + this.nose.y * lean * 1.4;
    b.set(S * run - C * sx, sy, C * run + S * sx); this.way(b, b); return out.copy(b).sub(vel).multiplyScalar(2.6 * hold);
  }
  update(dt: number, c: WildCtx) {
    if (!this.ready) { spend(c.flight.speed < 1 ? 24 : 2.5, () => this.work()); if (this.ready) this.site.local(c.here, this.me); }
    const S = this.site, B = S.body; S.local(c.here, this.me); this.alt = S.alt(c.here); this.vel.copy(c.flight.vel).applyQuaternion(S.inv); this.turn.copy(S.inv).multiply(c.flight.quat); this.nose.set(0, 0, -1).applyQuaternion(this.turn);
    this.sky.open = smoothstep(95e3, 40e3, this.alt); this.sky.mesh.visible = this.sky.there && this.sky.open > 0.002;
    // The blue of the air goes as the clouds close over.
    const k = Math.max(1e-3, smoothstep(-17e3, -5e3, this.alt)); B.view.betaR.copy(this.air.r).multiplyScalar(k); B.view.betaM = this.air.m * k;
    const m = c.world.pipe.mute; if (this.alt < -4e3) m.add('shafts'); else m.delete('shafts');
    if (!this.ready) return; const near = this.alt < 70e3; this.solid.visible = this.light.visible = near; if (!near) { this.gauge.set(false, 0, 0, 0, '', '', 0); this.voice.air(0, 300, 0, 0); return; }
    this.plunge(dt);
    const t = c.time, me = this.me; S.local(c.world.camPos, cam); const sh = this.shared; sh.uTime!.value = t % 3600; (sh.uEyeAt!.value as V3).copy(me); (sh.uTorch!.value as V3).copy(this.nose); sh.uLamps!.value = smoothstep(-34e3, -42e3, this.alt);
    // Where the jet is from here.
    { const dx = me.x - JET.x, r = Math.hypot(dx, me.z), d = Math.hypot(r - JET.r, this.alt - JET.y); this.pipe = d < 5000 ? d : null; this.round = Math.atan2(me.z, -dx); if (this.round < -0.2) this.round += Math.PI * 2; }
    this.weather.read.at(this.alt); this.haze.value = this.weather.read.haze * 0.55 + 2e-6;
    this.glows.begin(); this.town.group.visible = me.distanceTo(a.set(0, TOWN_Y, 0)) < 45e3; this.town.update(t, this.town.group.visible); this.cable.mesh.visible = this.alt < 4e3 && this.alt > -40e3; if (this.cable.mesh.visible) this.cable.update(t, me);
    if (this.alt > -26e3) this.life.group.visible = true, this.life.update(dt, t, me, this.vel, this.nose, this.turn); else { this.life.group.visible = false; this.life.with = 0; }
    this.lamps(t); this.beads.update(dt, t, me, this.glows, this.plan.lamp); this.jet(dt); this.story.update(dt); this.breath(t); this.press(dt); this.bells.mesh.visible = this.alt < -30e3; this.bells.update(t);
    this.weather.update(dt, t, me, this.alt, cam, this.sky.light.uSun.value, this.glows, this.drift, near); this.glows.end(); this.sound();
  }
  private in = false; private roar = 0;
  /** Down over the edge and in between the walls: the whole ship knows about it. */
  private plunge(dt: number) {
    const c = this.c, h = this.alt, down = -this.vel.y; if (h > 9e3) this.in = false; if (!c.flying) return;
    if (!this.in && h < 3800 && this.out < 40e3) { this.in = true; if (down > 150) { this.roar = 1; c.audio.rumble(2.2, 0.9, 'roar'); c.audio.whoosh(1); c.shake(0.55); const S = this.sky.light.uSun.value; for (const k of [0, 1]) { const at = V(-S.x, 0, -S.z).setLength(EYE * 1.02).applyAxisAngle(a.set(0, 1, 0), k * 0.9 - 0.4).setY(-1500 - 3000 * k); this.weather.strike(at, b.copy(at).multiplyScalar(0.94).setY(-11e3).clone(), 2.4); } } }
    if (this.roar > 0) { this.roar -= dt / 2.6; c.flight.shake = Math.max(c.flight.shake, 0.16 * this.roar * clamp(c.flight.speed / 900, 0, 1)); }
  }
  /** Lamps that are seen from further off than what carries them. */
  private lamps(t: number) {
    const G = this.glows; if (this.town.group.visible) this.town.lamps.forEach((l, i) => { const big = i === 0; G.dot(l.x, l.y + TOWN_Y, l.z, big ? 150 : 34, 1.5, 0.85, 0.36, 0); });
    if (this.cable.mesh.visible) this.cable.lamps.forEach((l, i) => { const d = l.distanceTo(this.me); if (d > 14e3) return; const k = 0.8 + 1.6 * Math.max(0, Math.sin(t * 2.4 - i * 0.55)) ** 8; G.dot(l.x, l.y, l.z, 60, 1.8 * k, 0.8 * k, 0.25 * k); });
  }
  /** Warm air out of the top of whatever is lying down there. */
  private breath(t: number) {
    const T = this.titan, d = this.me.distanceTo(T.pos); if (d > 16e3) return; const L = this.plan.lamp;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) { const f = (t * 0.14 + i / 12 + j * 0.3) % 1, k = Math.sin(f * Math.PI) * 0.12 * (T.swim < 0.2 ? 1 : 0.4); T.place(BLOWS[j]!, b); this.glows.dot(b.x + Math.sin(i * 3 + t * 0.5) * 60 * f, b.y + f * 620, b.z + Math.cos(i * 5 + t * 0.4) * 60 * f, 70 + 230 * f, L[0] * k, L[1] * k, L[2] * k); }
  }
  private jet(dt: number) {
    const inside = this.pipe !== null && this.pipe < JET.tube * 1.15, L = this.lap, c = this.c; this.lumps.mesh.visible = this.pipe !== null; if (this.pipe !== null) {
      this.rocks.update(dt, this.round); this.rocks.list.forEach((r, i) => { this.lumps.set(i, r.p, r.r, q.setFromAxisAngle(a.set(Math.sin(i), Math.cos(i), 0.4).normalize(), r.w * (0.5 + (i % 4) * 0.4))); this.lumps.life[i * 4 + 1] = i; this.lumps.life[i * 4 + 2] = 1;
        if (r.hit <= 0 && r.p.distanceTo(this.me) < r.r + 26 && c.flying) { r.hit = 2; c.hurt(6, this.world(r.p, b)); c.audio.crash(0.4, 1); c.shake(0.5); c.flight.vel.addScaledVector(this.way(a.copy(this.me).sub(r.p).normalize(), b), 260); } }); this.lumps.send();
      // Streaks, so that the speed of it can be seen.
      if (inside) { const S = this.plan.spark, t = c.time; for (let i = 0; i < 40; i++) { const h = (i * 0.618034) % 1, an = i * 2.4, R = 330 + 340 * ((i * 0.377) % 1), f = 1 - ((h + t * (0.5 + h * 0.3)) % 1), z = lerp(-900, 5200, f), aa = this.round + z / JET.r, cc = Math.cos(aa), ss = Math.sin(aa), rr = JET.r + Math.cos(an) * R; a.set(JET.x - cc * rr, JET.y + Math.sin(an) * R, ss * rr); b.copy(a).add(cam2.set(ss * 420, 0, cc * 420)); const k = 0.5 * smoothstep(0, 0.2, f) * smoothstep(1, 0.7, f); this.glows.line(a, b, 2.2, S[0] * k, S[1] * k, S[2] * k); } }
    }
    if (inside) {
      if (!L.on) { L.on = true; L.sum = L.t = 0; L.was = this.round; if (!c.has('jet')) { c.done('jet'); c.say('You are in the jet', 'Point the way it goes. Steer hard to one side to leave.'); } } let d = this.round - L.was; d = Math.atan2(Math.sin(d), Math.cos(d)); L.was = this.round; L.sum += d; L.t += dt;
      if (L.sum >= Math.PI * 2) { const best = c.best('lap'), s = L.t; if (best === null || s < best) { c.setBest('lap', s); c.audio.discover(); c.announce(`Once round the jet: ${s.toFixed(1)} s`, best === null ? 'Boost, and keep off the rocks, to beat it.' : `Your best so far. It was ${best.toFixed(1)} s.`, 4); } else c.say(`Once round the jet: ${s.toFixed(1)} s`, `Your best is ${best.toFixed(1)} s.`); L.sum = 0; L.t = 0; }
    } else L.on = false;
  }
  get lapTime() { return this.lap.on && this.lap.sum > 1 ? this.lap.t : null; }
  /** What the depth is doing to the hull. */
  private press(dt: number) {
    const c = this.c, km = this.km, rate = this.rate, T = this.titan; this.rest = null; for (const p of this.pockets) if (p.at.distanceTo(this.me) < p.r) this.rest = 'bell';
    if (T.pos.distanceTo(this.me) < 5500 && T.gap(this.me) < (this.story.stage === 'search' ? 1300 : 3000)) this.rest = 'breath'; else if (this.pipe !== null && this.pipe < JET.tube) this.rest = 'jet';
    const v = this.rest || this.story.riding ? -0.3 : tiring(km, rate), was = this.tired; this.tired = clamp(this.tired + v * dt, 0, 1); if (!c.flying && v > 0) this.tired = Math.min(this.tired, Math.max(was, 0.7));
    if (this.tired > 0 && v > 0) { this.creak -= dt * (0.5 + this.tired * 2); if (this.creak < 0) { this.creak = 1.6 + Math.random() * 1.6; c.audio.groan(this.tired); c.shake(0.06 + 0.2 * this.tired); } }
    if (v > 0 && was < 0.02 && this.told < 1) { this.told = 1; c.say('Deeper than the hull is good for', `It tires below ${rate} km. Go up, fill a cell with helium, or rest under a lantern bell.`, true); }
    if (was < 0.6 && this.tired >= 0.6) { c.audio.alarm(); c.say('The hull is giving', 'Go up now, or get to a lantern bell.', true); } if (this.tired < 0.2 && v < 0) this.told = 0;
    // Past bearing: it hurts, and then the ship looks after itself.
    if (this.tired >= 1) { this.past += dt; if (Math.floor(this.past) > Math.floor(this.past - dt)) { c.hurt(7, b.copy(c.here).addScaledVector(this.site.up, 30)); c.audio.groan(1); } if (this.past > 9 || c.deals.fitout.hull < 0.25) this.blow(); } else this.past = Math.max(0, this.past - dt);
    if (km > this.deepest) this.deepest = km; else if (km < 10 && this.deepest > 30) { const old = c.best('deepest') ?? 0; if (this.deepest > old + 0.5) { c.setBest('deepest', this.deepest); c.say(`Deepest dive: ${this.deepest.toFixed(1)} km`, old ? `It was ${old.toFixed(1)} km.` : ''); } this.deepest = 0; }
    const on = this.alt < 6e3, note = this.rest === 'bell' ? 'Resting under a bell' : this.rest === 'breath' ? 'Held up by its breath' : v > 0 ? `Hull tiring, good to ${rate} km` : `Hull good to ${rate} km`; this.gauge.set(on && !c.talk.isOpen, km, rate, this.tired, this.layer.name, note, this.beads.cells);
  }
  /** Lets its helium go, which sends the ship up like a cork. Nobody is lost, and the town lends a cell, so that the next dive goes deeper than the last. */
  private blow() {
    this.past = 0; this.tired = 0; this.beads.held = Math.min(HULL.cells * PER, (Math.floor(this.beads.held / PER) + 1) * PER) + this.beads.spare; this.keep(); this.voice.blow(); this.story.drop(); const at = this.alt < -36e3 ? V(CABLE_END[0] + 2500, -26e3, CABLE_END[2]) : V(1800, TOWN_Y + 500, 1800);
    this.c.put(this.world(at), this.world(V(0, at.y, 0)), 120, true); if (this.c.combat.shield < 40) this.c.combat.shield = 40; this.c.say('The ship blew its helium and floated up', `${this.plan.town} has filled one of your cells. The hull is now good to ${this.rate} km.`);
  }
  /** Lost to anything else down here. By the Floor: thrown up over it, still in the fight. Anywhere else: up like a cork. */
  spare(): boolean {
    const c = this.c, F = c.deals.fitout, T = this.titan, S = this.story?.stage; if (!this.ready || this.alt > 12e3 || S === 'free') return false; F.hull = Math.max(F.hull, 0.6); c.combat.shield = c.deals.stats.shield; if (S !== 'hooks') { this.blow(); return true; }
    this.past = 0; this.tired = 0; this.voice.blow(); const at = V(T.pos.x + 900, T.pos.y + 3400, T.pos.z + 900); c.put(this.world(at), this.world(T.pos), 120, true); c.shake(0.8); c.say('Its breath threw you clear', 'Your ship is patched up. The hooks you have shot out stay out.'); return true;
  }
  keep() { this.c.setBest('beads', this.beads.held); }
  private sound() {
    const h = this.alt, v = this.c.flight.speed, thin = smoothstep(12e3, 1e3, h), jet = this.pipe !== null ? smoothstep(3000, 300, this.pipe) : 0, belt = smoothstep(-20e3, -28e3, h) * smoothstep(-46e3, -40e3, h), dark = smoothstep(-40e3, -48e3, h), k = this.c.flying || this.c.talk.isOpen ? 1 : 0;
    this.voice.air(k * thin * (0.012 + 0.02 * clamp(v / 1500, 0, 1.6) + 0.05 * belt + 0.14 * jet) * (1 - 0.6 * dark), lerp(620, 260, smoothstep(0, -24e3, h)) + v * 0.16 + jet * 500, k * thin * (0.05 + 0.16 * belt + 0.3 * jet + 0.12 * dark), k * dark * 0.14);
  }
  steer(dt: number, inp: FlightInput, f: Flight) { return this.ready && this.story.steer(dt, inp, f); }
  camera(pos: V3, quat: THREE.Quaternion, dt: number) { return this.ready ? this.story.camera(pos, quat, dt) : null; }
  foes(): readonly Foe[] { return this.ready ? this.story.foes() : NONE; }
  struck(id: string, damage: number, at: V3, shot: Shot, mine: boolean) { this.story.struck(id, damage, at, shot, mine); }
  act() { return this.ready && this.alt < 20e3 ? this.story.act() : null; }
  prompts(): [string, string][] { return this.ready ? this.story.prompts() : []; }
  goal() { return this.ready ? this.story.goal() : null; }
  sights() { return this.ready && this.alt < 900e3 ? this.story.sights() : []; }
  get sub() { return this.ready && this.alt < 9e3 ? this.layer.name : undefined; }
  held() { return this.ready ? this.story.held() : null; }
  dispose() {
    const b = this.site.body; b.still = false; b.view.betaR.copy(this.air.r); b.view.betaM = this.air.m; this.c.world.pipe.mute.delete('shafts'); if (this.beads.held) this.keep();
    this.story?.dispose(); this.weather.dispose(); this.gauge.dispose(); this.voice.dispose(); this.c.world.scene.remove(this.solid); this.c.world.fx.remove(this.light);
    for (const x of [this.town, this.cable, this.life, this.titan, this.glows, this.drift, this.bells, this.lumps, this.lumpM]) x?.dispose(); this.sky.dispose();
  }
}
const NONE: readonly Foe[] = []; const cam2 = V();
export default (c: WildCtx): Wonder => new Deep(c);
