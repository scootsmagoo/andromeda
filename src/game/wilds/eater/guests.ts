import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Floating } from '../../../render/stationkit';
import { Lines, Lumps } from '../../../render/wilds/eater-river';
import { Spark, Sparks } from '../../../render/wilds/whales-road';
import { GiftSound } from '../../strange/gifts-sound';
import type { WildId } from '../../../universe/wilds';
import type { Foe } from '../../combat';
import type { GearCtx } from '../kit';

/**
 * Everybody. Each of them comes to a place, does what they do there, and is gone again in some seconds. The same few seconds serve at the side of something
 * a hundred and fifty kilometres tall, and round whoever is being a nuisance to the player out in ordinary space: only the size (`k`) and the hurry differ.
 * Each fetches its own things when it is asked for, and gives them all back.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), e = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), O = V(), UP = V(0, 1, 0);
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** Where it happens, and what everybody there shares. System space, metres. */
export class Site {
  /** The middle of it. */ readonly at = V(); /** Away from what is being hit, and up and across it. */ readonly out = V(0, 0, 1); readonly up = V(0, 1, 0); readonly side = V(1, 0, 0);
  /** How fast all of it is going. */ readonly vel = V(); readonly lines: Lines; readonly sparks: Sparks; readonly sound: GiftSound; readonly sun = V(0, 1, 0);
  constructor(readonly c: Omit<GearCtx, 'foe' | 'harm'>, /** 1 beside the Star-Eater. */ readonly k: number, lots: boolean) { this.lines = new Lines(c.world, lots ? 900 : 500); this.sparks = new Sparks(c.world, lots ? 900 : 560); this.sound = new GiftSound(c.audio); }
  face(out: V3, up: V3) { this.out.copy(out).normalize(); this.up.copy(up).addScaledVector(this.out, -up.dot(this.out)); if (this.up.lengthSq() < 1e-6) this.up.set(this.out.y, this.out.z, this.out.x).addScaledVector(this.out, -(this.out.y * this.out.x + this.out.z * this.out.y + this.out.x * this.out.z)); this.up.normalize(); this.side.crossVectors(this.up, this.out); }
  /** So far across, up and out, in metres at full size. */
  p(x: number, y: number, z: number, o: V3) { const k = this.k; return o.copy(this.at).addScaledVector(this.side, x * k).addScaledVector(this.up, y * k).addScaledVector(this.out, z * k); }
  way(x: number, y: number, z: number, o: V3) { return o.set(0, 0, 0).addScaledVector(this.side, x).addScaledVector(this.up, y).addScaledVector(this.out, z); }
  /** Looking along one way with its back to another. */
  look(f: V3, up: V3, o: THREE.Quaternion) { m4.lookAt(O, f, up); return o.setFromRotationMatrix(m4); }
  frame() { m4.makeBasis(this.side, this.up, this.out); return m4; }
  begin(dt: number) { this.at.addScaledVector(this.vel, dt); this.lines.begin(this.c.cam); this.sparks.begin(dt, this.c.cam); }
  flush() { this.lines.flush(); this.sparks.flush(); }
  puff(p: V3, n: number, size: number, fast: number, r: number, g: number, bl: number, secs = 1.6) { const k = this.k; for (let i = 0; i < n; i++) this.sparks.fly(i % 3 ? Spark.Glow : Spark.Puff, p, b.randomDirection().multiplyScalar(fast * k * (0.3 + Math.random())).add(this.vel), secs * (0.6 + 0.7 * Math.random()), size * k * (i % 3 ? 0.25 : 0.7), size * k * (i % 3 ? 0.06 : 2.2), r, g, bl, undefined, 0.5); }
  ring(p: V3, n: V3, size: number, r: number, g: number, bl: number, secs = 1.3) { this.sparks.fly(Spark.Ring, p, this.vel, secs, size * 0.1 * this.k, size * this.k, r, g, bl, n); }
  dispose() { this.lines.dispose(); this.sparks.dispose(); const s = this.sound; setTimeout(() => s.dispose(), 3000); }
}

export interface Act {
  /** Everything it needs is there. */ ready: boolean; /** How long it takes, and when it lands its blows. */ readonly secs: number; readonly blows: readonly number[];
  /** `t` seconds since it began: not called until it is `ready`. Called `prepare` until then. */ step(dt: number, t: number): void; prepare?(): void;
  /** Where it is best seen from, and looking where: across, up and out. */ cam?: readonly [number, number, number, number, number, number, number];
  dispose(): void;
}
const act = (x: Act) => x;
type Maker = (s: Site, foe: Foe | null) => Act | Promise<Act>;

const whales: Maker = async (s) => {
  const { Pod, Whale, makeForms } = await import('../../../render/wilds/whales-body'), { Voice } = await import('../whales/voice'), c = s.c, k = s.k, voice = new Voice(c.audio);
  const WHO = [[0, 0, 1500, 5200, 1.05], [-3100, -1700, 2500, 3600, 1], [3000, -2500, 2100, 3900, 1], [-900, -5200, 3700, 3000, 1], [1500, -4600, 1200, 1500, 1.25]] as const;
  let pod: InstanceType<typeof Pod> | null = null; const all: InstanceType<typeof Whale>[] = []; let sang = false, up = false; const wet = WHO.map(() => false);
  return act({ ready: false, secs: 8.5, blows: [3.3, 3.7, 4.2], prepare() { if (makeForms()) this.ready = true; },
    step(dt, t) {
      if (!pod) { pod = new Pod(c.world, WHO.length, 1); if (c.world.tier !== 'least') pod.school(50); for (const [x, y, z, L, fat] of WHO) { const w = new Whale(Math.max(140, L * k), 0.85, fat); w.put(s.p(x, y - 17e3, z + 2600, a), s.up, s.out); w.mood.gold = 0.5; w.mood.glow = 1; w.mood.garden = 1; w.mood.hue = 0.12; w.quick = 9; w.agile = 0.9; pod.add(w); all.push(w); } }
      if (!sang) { sang = true; voice.deep(1); voice.choir(0.9); all[0]!.sing(); } if (!up && t > 2.9) { up = true; voice.burst(1); all.forEach((w) => w.sing()); }
      // Up from underneath, all at once, close enough to touch it; and over, and away.
      all.forEach((w, i) => { const go = clamp(t - i * 0.12, 0, 99), v = 5200 * k; w.pace = v; w.want.copy(s.up).addScaledVector(s.out, go < 2.4 ? -0.16 : 0.5 + 0.3 * (go - 2.4)).addScaledVector(s.side, (i % 2 ? -0.16 : 0.2) * smoothstep(2.4, 4, go)).normalize(); w.spin = go > 2.6 ? (i % 2 ? -1 : 1) * 0.9 : 0; w.speed = w.speed < v ? v : w.speed; w.mood.fade = smoothstep(0, 0.6, go) * (1 - smoothstep(7.2, 8.4, t)); w.mood.glow = 1 + 0.4 * Math.sin(t * 5 + i); w.shift(a.copy(s.vel).multiplyScalar(dt)); w.step(dt, c.time);
        if (!wet[i] && go > 2.9) { wet[i] = true; s.ring(w.pos, s.up, 5200, 0.2, 1, 1.1, 1.6); s.puff(w.pos, 26, 420, 1500, 0.2, 0.9, 1.1, 2); } if (Math.random() < dt * 30) s.sparks.fly(Spark.Glow, a.copy(w.at[24]!).add(b.randomDirection().multiplyScalar(w.long * 0.16)), b.randomDirection().multiplyScalar(60 * k).add(s.vel), 2.2, 60 * k, 12 * k, 0.2, 0.9, 1); });
      pod.flush(c.cam, c.time);
    }, dispose() { pod?.dispose(); setTimeout(() => voice.dispose(), 3000); } });
};

/** The train has always been as long as it is, so it is its own whistle that brings it. */
const express: Maker = async (s, foe) => {
  const gear = (await import('../express/gear')).default, mark: Foe = foe ?? ({ id: 'wild:eater-mark', name: '', kind: '', pos: V().copy(s.at), vel: V(), radius: 10, side: 100, hull: 1, hullMax: 1, shield: 0, shieldMax: 0, hostile: true } as Foe), c = Object.create(s.c, { foe: { value: mark }, harm: { value: () => {} }, shout: { value: () => {} } }) as GearCtx, w = gear.start(c); let over = typeof w === 'string';
  return { ready: !over, secs: 9.5, blows: [4.95, 5.6, 6.3], cam: [-420, 160, 1500, 0, 20, 500, 64], step(dt) { if (!foe) mark.pos.copy(s.at); if (!over && typeof w !== 'string') over = !w.step(dt, c); }, dispose() { if (typeof w !== 'string') w.end?.(); } };
};

const ghost: Maker = async (s) => {
  const { Phantoms, fleetKit } = await import('../../../render/wilds/ghost-fleet'), N = 6, look = new Phantoms(s.c.world, fleetKit(), N), at = Array.from({ length: N }, () => V()), q = Array.from({ length: N }, () => new THREE.Quaternion()), hot = new Float32Array(N), size = Math.max(0.35, 7.5 * s.k); let shot = 0; const rays: { i: number; t: number; x: number; y: number }[] = [], VOLLEY = [2.6, 3.5, 4.4]; s.c.audio.groan(1.4);
  return { ready: true, secs: 7.6, blows: [2.9, 3.8, 4.7], step(dt, t) {
    for (let i = 0; i < N; i++) {
      // In line ahead, coming round to lie side on, as they were drilled to.
      const x = (i - (N - 1) / 2), come = 1 - smoothstep(0, 2.3, t - i * 0.12), off = smoothstep(6, 7.5, t - i * 0.05); s.p(x * 4300 + 15e3 * come * come, 1500 * Math.sin(i * 2.3) + 900, 6200 + 500 * (i % 2) + 9000 * come + 5000 * off * off, at[i]!); s.look(s.way(-1, 0.02 * Math.sin(t + i), -0.35 * come, a), s.up, q[i]!); hot[i] = Math.max(0, hot[i]! - dt * 2.4); look.set(i, at[i]!, q[i]!, size, smoothstep(0, 1.3, t - i * 0.12) * (1 - off) * 0.95, hot[i]);
    }
    while (shot < N * 3 && t > VOLLEY[Math.floor(shot / N)]! + (shot % N) * 0.07) { const i = shot++ % N; hot[i] = 1; for (let n = 0; n < 5; n++) rays.push({ i, t: 0, x: (Math.random() - 0.5) * 1400, y: (Math.random() - 0.5) * 1600 }); if (i % 2) s.c.audio.boom(140, 0.8); s.c.shake(0.12); }
    for (let r = rays.length; r--;) { const o = rays[r]!; o.t += dt; if (o.t > 0.55) { rays.splice(r, 1); s.p(o.x, o.y, 150, a); s.puff(a, 5, 340, 900, 0.3, 1.2, 0.6, 0.9); continue; } const n = (r % 5) - 2; a.set(0, 0, n * 95 * size).applyQuaternion(q[o.i]!).add(at[o.i]!); s.p(o.x, o.y, 100, b); const f = o.t / 0.55; d.lerpVectors(a, b, f); e.lerpVectors(a, b, Math.max(0, f - 0.3)); s.lines.add(d, e, 60 * s.k, 14 * s.k, 1, 4.2, 2.2, 0.1); }
    look.flush(s.c.time);
  }, dispose() { look.dispose(); } };
};

const mirrors: Maker = async (s) => {
  const { Sail } = await import('../../../render/wilds/mirrors-sail'), { Glass } = await import('../mirrors/sound'), c = s.c, home = V().copy(s.at), N = 3, sails = Array.from({ length: N }, () => new Sail(c.world, home)), snd = new Glass(c.audio), H = [V(), V(), V()], aim = V(), sun = V().copy(s.at).normalize().negate(), ship = V(), from = V(), k = Math.max(s.k, 0.22); snd.bells(7, 0.14); snd.chord(0.6); let tick = 0;
  return { ready: true, secs: 8, blows: [3.3, 4.3, 5.4], cam: [-5200, -1400, 3300, 900, 1900, 4300, 78], step(dt, t) {
    const open = smoothstep(0, 1.9, t) * (1 - smoothstep(7, 7.9, t)), on = smoothstep(1.9, 2.3, t) * (1 - smoothstep(6.6, 7, t)), zap = Math.sin(t * 1.7) * 900 * (1 - smoothstep(2.3, 3.3, t)); ship.copy(c.here).sub(home); s.p(zap, zap * 0.6, 0, aim).sub(home);
    for (let i = 0; i < N; i++) { const w = i * 2.094 + 0.1 + 0.06 * t; a.copy(s.at).addScaledVector(s.side, Math.cos(w) * 7000 * k).addScaledVector(s.up, (Math.sin(w) * 6000 + 2500) * k).addScaledVector(s.out, 10500 * k); H[i]!.copy(a).sub(home); sails[i]!.draw(c.time, H[i]!, aim, sun, clamp(open * 1.3 - i * 0.15, 0, 1), 0, ship); }
    if (on > 0) { const wide = 260 * k * on; for (let i = 0; i < N; i++) { from.copy(H[i]!).add(home); a.copy(aim).add(home); s.lines.add(from, a, 1500 * k, wide * 1.3, 0.42, 0.34, 0.2, 2.6); s.lines.add(from, a, 560 * k, wide * 0.5, 0.8 * on, 0.66 * on, 0.42 * on, 4); } s.sparks.fly(Spark.Glow, a, s.vel, 0.12, 3800 * k, 3000 * k, 1.5 * on, 1.1 * on, 0.55 * on); if ((tick -= dt) < 0) { tick = 0.16; snd.blade(1); snd.sizzle(1); c.shake(0.08); s.puff(a, 7, 260, 1900, 1.4, 0.9, 0.4, 1.2); } }
  }, dispose() { for (const q of sails) q.dispose(); setTimeout(() => snd.dispose(), 3500); } };
};

const swarm: Maker = async (s) => {
  const { Murmur } = await import('../../../render/wilds/swarm-murmur'), { calmMood } = await import('../../../render/wilds/swarm-rig'), { Voice } = await import('../swarm/voice'), c = s.c, k = s.k, home = s.p(-9000, 3000, 9000, V()), m = new Murmur(c.world, home, 7, () => c.group), v = new Voice(c.audio), unit = Math.max(90, 620 * k); m.study(['dragon']); m.body.setScalar(3000 * Math.max(k, 0.15)); m.plump = 1.6;
  /** So far along the way in: round and round it, closer each time, and then at it. */
  const way = (x: number, o: V3) => { const u = Math.max(0, x / k), r = Math.max(300, 9500 - u * 0.215), w = u / 7200 + 2.2; return u < 40e3 ? s.p(Math.cos(w) * r, Math.sin(w) * r * 0.8, 500 + r * 0.42, o) : s.p(Math.cos(40e3 / 7200 + 2.2) * 900, (u - 40e3) * 0.55, 500 + (u - 40e3) * 0.8, o); };
  let roar = 0, head = 0; return act({ ready: false, secs: 9.6, blows: [5.9, 6.4, 7], prepare() { if (m.knows('dragon')) this.ready = true; m.update(c.dt, c.time, c.world.nearest.sunDir); }, step(dt, t) {
    head = t * 6600 * k; m.trail = (back, o) => way(head - back, o); way(head, m.at); if (m.shape !== 'dragon' && t < 7) { m.be('dragon', { unit, share: 0.94, secs: 1.5, stiff: 11, top: 16000 * Math.max(k, 0.3), loose: 0.03, fat: 1.7 }); m.mood = calmMood(); v.gather(); }
    m.mood.jaw = smoothstep(4.4, 5.6, t) * (1 - smoothstep(5.9, 6.05, t)); m.mood.eyes = 1; if (!roar && t > 1.2) { roar = 1; v.roar(1.3); } if (roar === 1 && t > 5.9) { roar = 2; v.strike(1); v.roar(1); } if (t > 8) m.rest(1.2); m.mid.copy(m.at); m.update(dt, c.time, c.world.nearest.sunDir);
  }, dispose() { m.dispose(); setTimeout(() => v.dispose(), 2500); } });
};

const kraken: Maker = async (s) => {
  const { Rift } = await import('../../../render/wilds/kraken-rift'), { Arms, gloomUniforms } = await import('../../../render/wilds/kraken-skin'), { ALONG, Arm, JOINTS } = await import('../kraken/arm'), { Voice } = await import('../kraken/sound'), c = s.c, w = c.world, k = s.k, N = 4, LONG = 15500 * k, home = V().copy(s.at), root = new Floating(w, home), gloom = gloomUniforms(w.tex.volume), voice = new Voice(c.audio);
  gloom.uWound.value = 0; gloom.uWarm.value.setRGB(0, 0, 0); gloom.uDim.value.setRGB(0.25, 0.16, 0.3); const skin = new Arms(w.lit, gloom, N, JOINTS, 110, 18, { nerve: [1, 0.36, 0.16], nerveK: 1.6 }, w.least ? 30 : 60, 7), arms = Array.from({ length: N }, (_, i) => new Arm(LONG, 430 * k, i)), rift = new Rift(w.tex.volume); root.add(rift.mesh, skin.mesh, skin.cups!); w.scene.add(root); voice.creak(1.6); voice.wind(1); let did = 0;
  return { ready: true, secs: 8.4, blows: [3.1, 4.4, 5.8], step(dt, t) {
    // The hole opens off to one side; they come out of it, take hold, and lean back.
    const open = smoothstep(0, 1, t) * (1 - smoothstep(7.4, 8.3, t)), out = smoothstep(0.7, 2.6, t) * (1 - smoothstep(6.6, 7.9, t)), hold = smoothstep(2.6, 3.1, t) * (1 - smoothstep(6.3, 6.5, t)), heave = hold * (0.5 + 0.5 * Math.sin((t - 3.1) * 4.6)); home.addScaledVector(s.vel, dt);
    a.copy(s.p(6200 + 900 * heave, 3600, 8600 + 900 * heave, a)).sub(home); d.copy(s.at).sub(home).sub(a).normalize(); rift.u.uT.value = gloom.uT.value = c.time % 3600; rift.u.uOpen.value = open; rift.mesh.position.copy(a); rift.mesh.scale.setScalar(2700 * k); rift.mesh.quaternion.setFromUnitVectors(b.set(0, 0, 1), d); gloom.uCamN.value.copy(w.camPos).sub(home); gloom.uSunN.value.copy(w.nearest.sunDir);
    arms.forEach((A, i) => { const g = i * 1.571 + 0.4; A.root.copy(a).addScaledVector(s.side, Math.cos(g) * 900 * k).addScaledVector(s.up, Math.sin(g) * 900 * k); A.dir.copy(d); if (!did) A.lay(); A.out = Math.max(0.02, out); A.snake = 0.8 - 0.6 * hold; A.arch = 0.35 * (i % 2 ? 1 : -1); A.bow.copy(s.up); A.pull = 40 + 60 * hold; s.p(Math.cos(g) * 950, Math.sin(g) * 1250, 260 + 500 * heave, A.want).sub(home); A.ease(dt, { anger: 0.25, glow: 0.3 + heave * 0.7 }); A.step(dt, c.time); for (let j = 0; j < JOINTS; j++) { const o = j * 3; skin.set(i, j, A.p[o]!, A.p[o + 1]!, A.p[o + 2]!, out > 0.03 ? A.r[j]! : 0, A.up[o]!, A.up[o + 1]!, A.up[o + 2]!, ALONG[j]! * LONG); } skin.mood(i, A.anger, 0, 0, A.hurt, A.glow, Math.max(0.1, 0.22 / k)); }); skin.send();
    if (did < 1) did = 1; if (did < 2 && t > 2.8) { did = 2; voice.slap(1); voice.creak(1.6); c.shake(0.4); } if (did < 3 && t > 4.3) { did = 3; voice.creak(1.6); voice.roar(0.8); } if (did < 4 && t > 5.8) { did = 4; voice.snap(); voice.whip(1.2); c.shake(0.6); }
  }, dispose() { root.removeFromParent(); rift.dispose(); skin.dispose(); setTimeout(() => voice.dispose(), 2500); } };
};

const pinball: Maker = async (s) => {
  const { Owner } = await import('../../../render/wilds/pinball-owner'), { PinSound } = await import('../pinball/sound'), c = s.c, size = Math.max(0.07, 1.05 * s.k), hang = new Floating(c.world, V()), o = new Owner(c.world.pipe.depthUniforms), snd = new PinSound(c.audio), at = V(); hang.add(o.mesh); c.world.fx.add(hang); let n = 0; snd.make('coin');
  // Made of stars, seventeen kilometres tall, and about to clap.
  return { ready: true, secs: 8.2, blows: [3.6, 4.1, 4.6], step(dt, t) {
    hang.quaternion.setFromRotationMatrix(s.frame()); hang.scale.setScalar(size); a.set(275, 4700, 7600).multiplyScalar(size).applyQuaternion(hang.quaternion); at.copy(s.at).sub(a).addScaledVector(s.out, 200 * s.k); hang.position.copy(at).sub(c.cam); hang.updateMatrixWorld = function (this: Floating, f?: boolean) { this.position.copy(at).sub(c.world.camPos); THREE.Group.prototype.updateMatrixWorld.call(this, f); } as Floating['updateMatrixWorld'];
    o.here = smoothstep(0, 1.3, t) * (1 - smoothstep(7.2, 8.1, t)); if (n < 1 && t > 3.05) { n = 1; o.clap = 2.6; } const beats = [3.6, 4.1, 4.6, 5.1]; while (n > 0 && n <= beats.length && t > beats[n - 1]!) { snd.make(n === beats.length ? 'super' : 'bumper', n % 3); s.ring(s.at, s.side, 6500, 1.2, 0.9, 0.4, 0.9); s.puff(s.at, 24, 300, 2400, 0.9, 1, 1.3, 1.3); c.shake(0.4); n++; } o.update(dt, c.time, false);
  }, dispose() { hang.removeFromParent(); o.dispose(); setTimeout(() => snd.dispose(), 2000); } };
};

const nova: Maker = async (s) => {
  const { Lot, Skin, town, DECK } = await import('../../../render/wilds/nova-town'), c = s.c, home = V().copy(s.at), group = new Floating(c.world, home), skin = new Skin(c.world, home), size = Math.max(0.3, 3.1 * s.k), glow = new THREE.Color(2.2, 1.2, 0.5); c.world.scene.add(group); const KINDS = [0, 1, 2], lots: InstanceType<typeof Lot>[] = []; let bonk = 0;
  const POST = [[0, 300, 0], [-2700, -1500, 0.35], [2700, -1300, 0.5], [-1700, 2500, 0.75], [2100, 2700, 0.9]] as const, pose = V();
  return act({ ready: false, secs: 8.4, blows: [3.55, 4, 4.5], prepare() { if (lots.length < 3) { const i = KINDS[lots.length]!; lots.push(new Lot(skin, town(i), 2, group)); } else this.ready = true; }, step(dt, t) {
    home.addScaledVector(s.vel, dt); skin.update(c.time, glow, 1);
    POST.forEach(([x, y, late], i) => {
      // Full ahead, a good hard shove with the edge of the deck, and a bounce. Nobody has steered one of these before.
      const u = t - late, hit = 3.55, z = u < hit ? lerp(19e3, DECK * 3.1 + 120, smoothstep(0, hit, u) ** 1.25) : DECK * 3.1 + 120 + 1500 * smoothstep(0, 1.1, u - hit) + 7000 * smoothstep(1.2, 4, u - hit) ** 2, sway = Math.sin(u * 1.3 + i * 2) * 260 * smoothstep(hit, 1, u); s.p(x + sway, y + sway * 0.6, z, pose); s.way(0, 0.9, -0.45 - 0.25 * (u > hit ? -1 : 1) + 0.1 * Math.sin(u * 2 + i), a).normalize(); q0.setFromUnitVectors(UP, a); q1.setFromAxisAngle(a, i + 0.15 * u); lots[i % 3]!.put(Math.floor(i / 3), d.copy(pose).sub(home), q1.multiply(q0), size); lots[i % 3]!.look(Math.floor(i / 3), u < hit ? 2.4 : 0.6, 1.4, 0.3 + i * 0.13, 0);
      if (u > 0 && u < hit) { a.copy(pose).addScaledVector(s.out, 330 * size); s.p(x, y, z + 3400, d); s.lines.add(a, d, 210 * s.k, 20 * s.k, 2.4, 1, 0.35, 0); }
      if (bonk <= i && u > hit) { bonk = i + 1; s.p(x * 0.55, y * 0.55, 120, a); s.ring(a, s.out, 3600, 1.5, 0.8, 0.3); s.puff(a, 22, 300, 1500, 1.5, 0.8, 0.3); c.audio.boom(90, 0.8); c.audio.rap('china', 0.8, 0.7); c.shake(0.35); }
    });
  }, dispose() { for (const l of lots) l.dispose(); skin.dispose(); group.removeFromParent(); } });
};

const undertow: Maker = async (s) => {
  const { Mouth } = await import('../../../render/wilds/undertow-mouth'), { RiverSound } = await import('../undertow/sound'), c = s.c, pa = V(), pb = V(), A = new Mouth(c.world, pa, 1, 11, [0.1, 0.55, 0.95], true), B = new Mouth(c.world, pb, 1, 23, [1, 0.46, 0.14], true), snd = new RiverSound(c.audio), star = c.world.sys.star, R = 1450 * s.k; A.show(star, c.world.sys, [0.1, 0.55, 0.95]); B.show(star, c.world.sys, [1, 0.46, 0.14]); snd.gulp(); let n = 0;
  return { ready: true, secs: 8, blows: [2.8, 4, 5.2], step(_dt, t) {
    const open = smoothstep(0, 1.2, t) * (1 - smoothstep(7, 7.9, t)); A.radius = Math.max(1, R * open); B.radius = Math.max(1, R * 0.8 * open); s.p(-700, 2500, 2300, pa); s.p(6200, -900, 6400, pb); A.update(c.time); B.update(c.time);
    // What it was holding itself shut with goes in at the one and comes out at the other, and comes round again.
    if (t > 1.2 && t < 6.8) for (let i = 0; i < 26; i++) { const g = rnd(i) * 6.28, u = (t * 0.75 + rnd(i + 50)) % 1, w = u * u; s.p(Math.cos(g) * 1900 + 300, Math.sin(g) * 1900, 200, a); d.lerpVectors(a, pa, w); e.lerpVectors(a, pa, Math.min(1, w + 0.14)); s.lines.add(e, d, 30 * s.k, 70 * s.k, 1.3, 0.4, 0.5, 0.3); a.copy(s.at).sub(pb).normalize(); b.set(Math.cos(g), Math.sin(g), Math.sin(g * 3)).multiplyScalar(0.18).add(a); d.copy(pb).addScaledVector(b, u * 7400 * s.k); e.copy(pb).addScaledVector(b, Math.max(0, u - 0.16) * 7400 * s.k); s.lines.add(d, e, 90 * s.k, 20 * s.k, 2.4, 1, 0.32, 0.2); }
    while (n < 3 && t > [2.8, 4, 5.2][n]!) { n++; snd.splash(); s.ring(pa, s.out, 4200, 0.2, 0.8, 1.3); s.puff(s.at, 20, 320, 1700, 1.4, 0.7, 0.3); c.shake(0.35); }
  }, dispose() { A.dispose(); B.dispose(); snd.hush(); } };
};

const storm: Maker = async (s) => {
  const { Bolts, Lamps } = await import('../../../render/wilds/storm-bolts'), { Sounds } = await import('../storm/sound'), c = s.c, k = s.k, home = V().copy(s.at), bolts = new Bolts(c.world, home, null), lamps = new Lamps(c.world, home, null), snd = new Sounds(c.audio), HIT = [1.3, 1.7, 2.5, 2.9, 3.1, 4, 4.3, 4.5, 4.7]; let n = 0, flash = 0; snd.taut(1);
  const shape = Array.from({ length: 22 }, (_, i) => [(rnd(i) - 0.5) * 15e3, 7600 + rnd(i + 30) * 3200, 2600 + rnd(i + 60) * 7000, 1900 + 1700 * rnd(i + 90)] as const);
  return { ready: true, secs: 7.4, blows: [1.8, 3.1, 4.7], step(dt, t) {
    home.addScaledVector(s.vel, dt); flash *= Math.exp(-dt * 6); while (n < HIT.length && t > HIT[n]!) {
      const big = n === 1 || n === 4 || n === 8, p = shape[(n * 5) % 22]!; s.p(p[0], p[1], p[2], a).sub(home); s.p((rnd(n) - 0.5) * 900, (rnd(n + 9) - 0.5) * 1100, 80, b).sub(home); bolts.add({ a: a.clone(), b: b.clone(), width: (big ? 240 : 110) * k, rgb: [0.55, 0.62, 1], arms: 1.3, jag: 1.1, grow: 0.07, life: big ? 0.95 : 0.6, power: big ? 6 : 4.5 }); d.copy(b); flash = big ? 1 : 0.6; snd.loosed(big ? 1.3 : 0.7); if (big) { snd.thunder(0.95, 1); c.shake(0.5); s.p(0, 0, 80, a); s.puff(a, 30, 260, 2400, 0.7, 0.85, 1.5, 1); s.ring(a, s.out, 5200, 0.6, 0.7, 1.5, 0.8); }
      // And along the seam, from stitch to stitch.
      if (big) for (const y of [-1, 1]) bolts.add({ a: d.clone(), b: s.p(900 * y, 9000 * y, 300, V()).sub(home), width: 50 * k, rgb: [0.7, 0.5, 1], arms: 1, jag: 1.4, grow: 0.12, life: 0.7, power: 4 }); n++; }
    bolts.update(dt, c.time); const on = smoothstep(0, 1.1, t) * (1 - smoothstep(6, 7.3, t)); lamps.reset(); for (const [i, [x, y, z, r]] of shape.entries()) { s.p(x, y + Math.sin(t * 0.7 + i) * 200, z, a); const f = 0.1 + 0.55 * flash * rnd(i + n * 7); lamps.add(a, r * k * 1.7, 0.5 * f * on, 0.48 * f * on, f * on, 0.9); } lamps.flush(c.time);
  }, dispose() { bolts.dispose(); lamps.dispose(); setTimeout(() => snd.dispose(), 3500); } };
};

const prix: Maker = (s) => {
  const c = s.c, CSS = [[1, 0.78, 0.36], [1, 0.3, 0.1], [0.75, 0.4, 1], [1, 0.86, 0.1], [0.3, 1, 0.85], [1, 0.14, 0.6], [0.5, 1, 0.55]] as const; let lap = 0;
  return { ready: true, secs: 7.8, blows: [3.4, 4.6, 5.8], step(_dt, t) {
    // Ten times round, each of them on a line of their own, and the lines draw in like a knot.
    const tight = smoothstep(1, 5.8, t), off = smoothstep(6, 7.6, t); CSS.forEach(([r, g, bl], i) => { const at = (u: number, o: V3) => { const w = u * (2.5 + 0.13 * i) + i * 0.9, R = lerp(5200, 780, tight) * (1 + 0.07 * Math.sin(u * 3 + i)) + 11e3 * off * off, n = 0.25 * Math.sin(i * 2.1); return s.p(Math.cos(w) * R, Math.sin(w) * R * (0.9 + n), 500 + (0.3 + 0.28 * Math.sin(w + i)) * R, o); }; const on = smoothstep(0, 0.7, t - i * 0.08) * (1 - off); let p = at(t, V()); s.sparks.fly(Spark.Glow, p, s.vel, 0.05, 1000 * s.k, 900 * s.k, r * 2 * on, g * 2 * on, bl * 2 * on); for (let j = 1; j <= 30; j++) { const q = at(t - j * 0.05, e.clone()); const f = (1 - j / 30) ** 1.3 * on; s.lines.add(p, q, (40 + 130 * f) * s.k, (40 + 130 * f) * s.k, r * 2.6 * f, g * 2.6 * f, bl * 2.6 * f, 0.94); p = q; } });
    if (t > 0.3 && Math.floor(t * 2.6) > lap) { lap = Math.floor(t * 2.6); c.audio.whoosh(0.8); s.sound.tone(150 + 30 * (lap % 4), 90, 0.5, 0.2, { type: 'sawtooth', wet: 0.3 }); if (t > 3) { s.p(0, 0, 200, a); s.ring(a, s.out, 2600, CSS[lap % 7]![0], CSS[lap % 7]![1], CSS[lap % 7]![2], 0.7); c.shake(0.12); } }
  }, dispose() {} };
};

const comet: Maker = (s) => {
  const c = s.c, N = c.world.tier === 'least' ? 90 : 190, L = new Lumps(c.world, N, [0.55, 0.7, 0.82], 1), q = new THREE.Quaternion(), ax = V(), CSS = [[1, 0.35, 0.22], [1, 0.74, 0.18], [0.25, 0.95, 0.8]] as const; let n = 0; s.sound.air(120, 900, 5, 0.7, { q: 0.4, soft: 1.6, wet: 0.6 }); s.sound.tone(44, 30, 6, 0.5, { soft: 1.5, wobble: 5, hz: 7 });
  return { ready: true, secs: 8, blows: [3.2, 3.9, 4.7], step(dt, t) {
    L.begin(c.cam, s.sun); for (let i = 0; i < N; i++) { const late = rnd(i) * 2.6, u = t - late * 0.6, y = 15e3 - 1900 * u - 820 * u * u, x = (rnd(i + 300) - 0.5) * (5200 + 1500 * u) * (1 + 0.2 * Math.sin(u + i)), z = 350 + 1500 * rnd(i + 600) ** 2 + Math.abs(Math.sin(u * 2.3 + i)) * 800 * rnd(i + 20), r = (110 + 620 * rnd(i + 900) ** 4) * smoothstep(0, 0.5, u) * (1 - smoothstep(-13e3, -19e3, y)); s.p(x, y, z, a); q.setFromAxisAngle(ax.set(rnd(i) - 0.5, rnd(i + 1) - 0.5, rnd(i + 2) - 0.5).normalize(), u * (1 + 2 * rnd(i + 5))); L.add(a, q, r * s.k); if (Math.random() < dt * 2.2) s.sparks.fly(Spark.Puff, a, s.way(0, -900 * s.k, 300 * s.k, b).add(s.vel), 1.7, 500 * s.k, 1500 * s.k, 0.2, 0.28, 0.34, undefined, 0.4); } L.flush();
    // The three of them, out in front of it, where anybody with sense would not be.
    CSS.forEach(([r, g, bl], i) => { const at = (u: number, o: V3) => s.p((i - 1) * 1900 + Math.sin(u * 2.4 + i * 2) * 1300, 12e3 - 2200 * u - 830 * u * u, 1300 + 500 * Math.sin(u * 4 + i), o); let p = at(t, V()); s.sparks.fly(Spark.Glow, p, s.vel, 0.05, 380 * s.k, 340 * s.k, r * 2, g * 2, bl * 2); for (let j = 1; j < 24; j++) { const o = at(t - j * 0.06, V()), f = 1 - j / 24; s.lines.add(p, o, 60 * f * s.k, 60 * f * s.k, r * 2 * f, g * 2 * f, bl * 2 * f); p = o; } });
    while (n < 3 && t > [3.2, 3.9, 4.7][n]!) { n++; c.audio.rumble(1.6, 1, 'roar'); c.shake(0.5); s.p(0, 300, 300, a); s.puff(a, 34, 600, 1700, 0.5, 0.75, 0.95, 2); s.sound.air(3000, 500, 1, 0.4, { q: 2, wet: 0.7 }); }
  }, dispose() { L.dispose(); } };
};

const ring: Maker = async (s) => {
  const { RingSound } = (await import('../ring/sound')) as unknown as { RingSound?: new (a: unknown) => { heave(): void; bells(k: number): void; dispose(): void } }, snd = RingSound ? new RingSound(s.c.audio) : null, N = 54; let n = 0; snd?.bells(1);
  // A rope each, and everybody knows when to pull.
  return { ready: true, secs: 8.4, blows: [3.2, 4.5, 5.8], step(_dt, t) {
    const come = smoothstep(0, 2.1, t), beat = (x: number) => { const u = (t - x) * 2.2; return u > 0 && u < 2.6 ? Math.sin(Math.min(u, 1) * 1.571) * (1 - smoothstep(1, 2.6, u)) : 0; }, pull = beat(3) + beat(4.3) + beat(5.6), off = smoothstep(6.6, 8.2, t); for (let i = 0; i < N; i++) { const g = i * 2.39996, r = Math.sqrt((i + 0.5) / N), R = 6200 * r + 300 * Math.sin(t * 1.7 + i), z = 6200 + 1800 * (1 - r) + 900 * pull + 16e3 * (1 - come) + 6000 * off; s.p(Math.cos(g) * R, Math.sin(g) * R * 0.8 + 900, z, a); const warm = i % 3; s.sparks.fly(Spark.Glow, a, s.vel, 0.05, 260 * s.k, 250 * s.k, 0.5 + 0.5 * +(warm === 0), 1.2, 0.5); b.copy(a).addScaledVector(s.out, (500 + 1400 * pull) * s.k); s.lines.add(a, b, 46 * s.k, 8 * s.k, 1.4 * (0.4 + pull), 1.1 * (0.4 + pull), 0.5, 0); if (come > 0.95 && off < 0.05) { s.p(Math.cos(g) * 700 * r, Math.sin(g) * 1000 * r, 60, d); const sag = 1 - Math.min(1, pull); e.lerpVectors(a, d, 0.5).addScaledVector(s.up, -900 * sag * s.k); s.lines.add(a, e, 26 * s.k, 26 * s.k, 0.5 + 0.9 * pull, 1.1 + pull, 0.55 + 0.4 * pull); s.lines.add(e, d, 26 * s.k, 26 * s.k, 0.5 + 0.9 * pull, 1.1 + pull, 0.55 + 0.4 * pull); } }
    while (n < 3 && t > [3, 4.3, 5.6][n]!) { n++; snd?.heave(); s.sound.tone(82, 62, 0.5, 0.5); s.ring(s.at, s.out, 4200, 0.5, 1.5, 0.6); s.c.shake(0.35); }
  }, dispose() { const q = snd; setTimeout(() => q?.dispose(), 3000); } };
};

const belt: Maker = (s) => {
  const c = s.c, L = new Lumps(c.world, 60, [0.42, 0.3, 0.2], 0), q = new THREE.Quaternion(), ax = V(0.3, 0.8, 0.5).normalize(), big = V(), HIT = 3.7; let broke = false;
  return { ready: true, secs: 7.4, blows: [3.7, 3.95, 4.6], step(_dt, t) {
    // Twice round on the end of a cable from something very small, and let go.
    L.begin(c.cam, s.sun); const u = Math.min(t, HIT), w = -4.2 + 9 * (u / HIT) ** 2, r = lerp(7600, 0, smoothstep(2.9, HIT, u)); s.p(Math.cos(w) * r, Math.sin(w) * r * 0.6, 4200 * (1 - smoothstep(2.9, HIT, u)) + 700, big); q.setFromAxisAngle(ax, t * 1.4);
    if (t < HIT) { L.add(big, q, 1250 * s.k * smoothstep(0, 0.6, t)); if (t < 2.95) { s.p(0, 900, 4600, a); s.lines.add(a, big, 26 * s.k, 40 * s.k, 1.6, 1.2, 0.7); s.sparks.fly(Spark.Glow, a, s.vel, 0.05, 420 * s.k, 400 * s.k, 1.8, 1.2, 0.6); } if (Math.random() < 0.6) s.sparks.fly(Spark.Puff, big, s.vel, 0.8, 900 * s.k, 1500 * s.k, 0.1, 0.07, 0.05); }
    else { if (!broke) { broke = true; c.audio.boom(260, 1); c.audio.rumble(1.4, 1, 'crack'); c.shake(0.9); s.ring(s.at, s.out, 8000, 1.3, 0.8, 0.4); s.puff(s.at, 60, 620, 2300, 1, 0.6, 0.3, 2.2); } const f = t - HIT; for (let i = 0; i < 56; i++) { const g = i * 2.39996, k = Math.sqrt(rnd(i)); s.p(Math.cos(g) * k * 1900 * f, Math.sin(g) * k * 1900 * f, 700 + (500 + 1500 * rnd(i + 9)) * f, a); q.setFromAxisAngle(ax, t * (1 + 4 * rnd(i + 3)) + i); L.add(a, q, (70 + 430 * rnd(i + 40) ** 3) * s.k * (1 - smoothstep(2.6, 3.7, f))); } }
    L.flush();
  }, dispose() { L.dispose(); } };
};

const maw: Maker = async (s) => {
  const { Marble } = await import('../../../render/wilds/maw-marble'), c = s.c, m = new Marble(c.world); let hum = 0, popped = false; s.sound.tone(620, 90, 0.9, 0.25, { type: 'triangle' });
  return { ready: true, secs: 6.8, blows: [2.6, 3.9, 5.1], step(dt, t) {
    const fly = smoothstep(0, 1, t); s.p(lerp(-3600, 0, fly), lerp(-2200, 300, fly), lerp(7800, 1500, fly), m.at); m.time += dt; const on = smoothstep(1, 1.9, t); m.r = s.k * (t < 5.1 ? 14 + 620 * on * (1 + 0.05 * Math.sin(t * 9)) : Math.max(1, 634 * (1 - smoothstep(5.1, 5.4, t)))); m.fed = 0.9 * on; m.flash *= Math.exp(-dt * 5); if (t - dt < 1 && t >= 1) { m.flash = 5; s.sound.tone(140, 30, 1.8, 0.6); c.shake(0.5); }
    // Round and in: bits of the clasp, of the fire, and of the light.
    if (t > 1.2 && t < 5.2) for (let i = 0; i < 44; i++) { const u = (t * 0.55 + rnd(i)) % 1, at = (x: number, o: V3) => { const R = 3900 * (1 - x) ** 1.3 + 500, w = rnd(i + 70) * 6.28 + x * 5; return o.copy(m.at).addScaledVector(s.side, Math.cos(w) * R * s.k).addScaledVector(s.up, Math.sin(w) * R * 0.85 * s.k).addScaledVector(s.out, (Math.sin(w * 1.3 + i) * 0.35 * R - 1300 * (1 - x)) * s.k); }; at(u, a); at(Math.max(0, u - 0.07), b); s.lines.add(a, b, 34 * s.k, 8 * s.k, 1.8, 0.8 + 0.5 * u, 0.3 + 0.8 * u, 0); }
    if ((hum -= dt) < 0 && t > 1 && t < 5) { hum = 0.42; s.sound.tone(52, 40, 0.6, 0.3); } if (!popped && t > 5.35) { popped = true; c.audio.boom(200, 1); c.shake(0.7); s.ring(m.at, s.out, 7000, 1.4, 0.8, 0.4); s.puff(m.at, 50, 420, 2600, 1.4, 0.8, 0.4, 1.6); }
  }, dispose() { m.dispose(); } };
};

const deep: Maker = async (s) => {
  const { Bank } = await import('../../../render/wilds/deep-bank'), { Bolts } = await import('../../../render/wilds/storm-bolts'), { Voice } = await import('../deep/voice'), c = s.c, bank = new Bank(c.world), home = V().copy(s.at), bolts = new Bolts(c.world, home, null), v = new Voice(c.audio); let n = 0; bank.at.copy(s.at); v.blow(); c.audio.rumble(1.4, 0.8, 'roar');
  // A bank of somebody else's sky rolls in from above, shuts round it, and squeezes.
  return { ready: true, secs: 8.2, blows: [3.4, 4.5, 5.6], step(dt, t) {
    home.addScaledVector(s.vel, dt); const come = smoothstep(0, 2.6, t), squeeze = smoothstep(3.1, 5.6, t); s.p(0, lerp(9000, 300, come), lerp(8000, 900, come), bank.at); bank.ship.copy(c.here); bank.size = Math.max(160, s.k * lerp(5200, 2600, squeeze) * (1 + 0.5 * smoothstep(6.4, 8.1, t))); bank.k = smoothstep(0, 0.9, t) * (1 - smoothstep(6.3, 8.1, t)); bank.flash = Math.max(0, bank.flash - dt * 4);
    while (n < 3 && t > [3.4, 4.5, 5.6][n]!) { n++; bank.flash = 1; c.audio.groan(1.3); c.audio.rumble(1.5, 1, 'thud'); c.shake(0.45); s.ring(s.at, s.out, 5200, 1.4, 0.8, 0.4); for (let i = 0; i < 2; i++) bolts.add({ a: s.p((i - 0.5) * 5200, 3600, 2600, V()).sub(home), b: s.p((Math.random() - 0.5) * 900, 0, 60, V()).sub(home), width: 60 * s.k, rgb: [1, 0.72, 0.4], arms: 1, jag: 1, grow: 0.08, life: 0.7, power: 4 }); s.puff(s.at, 22, 420, 1400, 1.2, 0.8, 0.5); } bolts.update(dt, c.time);
  }, dispose() { bank.dispose(); bolts.dispose(); setTimeout(() => v.dispose(), 2500); } };
};

export const GUESTS: Partial<Record<WildId, Maker>> = { whales, express, ghost, mirrors, swarm, kraken, pinball, nova, undertow, storm, prix, comet, ring, belt, maw, deep };
/** One of them on the way, there, or gone. */
export class Visit {
  act: Act | null = null; t = 0; private struck = 0; private gone = false; /** Seconds it has been waited for. */ wait = 0; over = false;
  constructor(readonly id: WildId, site: Site, foe: Foe | null, private late = 0, private rate = 1) { Promise.resolve().then(() => GUESTS[id]!(site, foe)).then((a) => { if (this.gone) a.dispose(); else this.act = a; }).catch((err) => { console.error(err); this.over = true; }); }
  get here() { return !!this.act?.ready && this.late <= 0; }
  /** Returns how many blows it has landed this frame. */
  step(dt: number): number {
    if (this.over) return 0; this.late -= dt; const A = this.act; if (!A || !A.ready) { this.wait += dt; A?.prepare?.(); if (this.wait > 25) this.end(); return 0; } if (this.late > 0) return 0;
    const h = dt * this.rate; this.t += h; A.step(h, this.t); let n = 0; while (this.struck < A.blows.length && this.t >= A.blows[this.struck]!) { this.struck++; n++; } if (this.t > A.secs) this.end(); return n;
  }
  /** Blows still to come. */ get left() { return this.over ? 0 : (this.act?.blows.length ?? 3) - this.struck; }
  end() { if (this.gone) return; this.gone = true; this.over = true; this.act?.dispose(); this.act = null; }
}
void damp;
