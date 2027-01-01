import * as THREE from 'three';
import { clamp, damp, saturate } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { Puff } from '../../../../render/crashfx';
import { cellsAround, tangents } from '../../../../render/life-mesh';
import { Kit } from '../../../../render/stationkit';
import { Leviathan } from '../../../../render/steads/seaways-props';
import { vesselName, type Seaways } from '../../../../universe/seaways';
import { going, still, type Going } from '../../../../universe/seaways-sail';
import { OWN } from '../../../../universe/seaways-ships';
import type { Act, Ctx, Sight } from '../../../field';
import type { Blow, Quarry, Target } from '../../../munitions';
import { asSite } from '../../kit';
import { regardOf, worldKey } from '../../regard';
import { V, Vessel } from './fleet';
import type { SeaLife } from './sealife';

type V3 = THREE.Vector3;
const a = V(), b = V(), d = V(), e1 = V(), M = new THREE.Matrix4(), S3 = V(), Q = new THREE.Quaternion();
const far = (m: number) => `${m < 100 ? Math.round(m) : Math.round(m / 10) * 10} m`, NTH = ['1st', '2nd', '3rd', '4th'];
interface Shoal { key: string; dir: V3; seed: number; size: number; at: V3; splash: number }
interface Buoy { key: string; pos: V3; seed: number; mesh: THREE.Mesh }
interface Rival { v: Vessel; g: Going; dir: V3; head: V3; leg: number; skill: number; tack: number; wait: number; done: number }

/** A ship full of people who want what somebody else has. */
export class Raid {
  state: 'chase' | 'alongside' | 'off' | 'struck' | 'gone' = 'chase'; private dir = V(); private head = V(); private t = 0; private near = 0; private shot = 0; private side: number; private hp: number[]; readonly marks: (Target & { at: V3 })[] = []; looted = false; private g = 0;
  constructor(private s: SeaLife, readonly v: Vessel, from: V3, private prey: () => { pos: V3; head: V3; speed: number; beam: number }, /** After a ship that keeps to her timetable, who cannot run from them. */ private hunts = false) { this.dir.copy(from).normalize(); this.head.copy(prey().pos).sub(from).normalize(); this.side = hash32(v.seed, 1) & 1 ? 1 : -1; v.angry = true; this.hp = v.crew.map(() => 55); v.crew.forEach((p, i) => { const at = V(), me = this; this.marks.push({ key: { p }, at, r: 0.6, foe: true, get dead() { return v.down.has(i); }, get mid() { return v.deck(p.x, p.z, at).addScaledVector(v.up, 0.95); }, blow(q: Blow) { me.hit(i, q.damage * (q.head ? 2 : 1)); } } as Target & { at: V3 }); }); }
  private hit(i: number, n: number) { if (this.v.down.has(i) || this.state === 'struck') return; this.hp[i]! -= n; if (this.hp[i]! > 0) return; const c = this.s.c; this.v.down.set(i, c.time); if (this.v.down.size >= 3) { this.state = 'struck'; this.t = 0; c.audio.horn(0.1, 0.8, true); c.say('They have struck their colours', 'Step aboard and see what is in the hold.'); c.deals.earn(90); } }
  get dist() { return this.v.pos.distanceTo(this.prey().pos); }
  update(dt: number) {
    const s = this.s, c = s.c, v = this.v, p = this.prey(), R = s.R, up = this.dir; this.t += dt; const gap = (p.beam + v.f.B) * 0.5 + 3.2, aim = a.copy(p.pos); const ps = b.copy(p.head).cross(p.pos).normalize(); let want = 0;
    if (this.state === 'chase' || this.state === 'alongside') { /* They row hard to begin with, and tire: a dory with a good wind is away from them in the end. */ const quick = this.hunts ? p.speed + 5 : Math.max(8.8, 12.2 - this.t * 0.035); aim.addScaledVector(ps, this.side * (this.dist < 90 ? gap : gap + 26)).addScaledVector(p.head, p.speed * 1.2); want = quick; } else if (this.state === 'off') { aim.copy(v.pos).addScaledVector(ps, this.side * 200).addScaledVector(p.head, -120); want = 11; }
    d.copy(aim).sub(v.pos); d.addScaledVector(up, -d.dot(up)); const l = d.length(); if (this.state === 'chase' || this.state === 'alongside') { if (l < 40) { d.lerp(e1.copy(p.head).multiplyScalar(Math.max(1, l)), 1 - l / 48); want = clamp(p.speed + d.copy(aim).sub(v.pos).dot(p.head) * 0.35, 0, this.hunts ? p.speed + 4 : Math.max(9, 12.5 - this.t * 0.035)); d.copy(aim).sub(v.pos).addScaledVector(p.head, 14); } }
    d.addScaledVector(up, -d.dot(up)).normalize(); const yaw = clamp(Math.atan2(e1.copy(this.head).cross(d).dot(up), this.head.dot(d)), -1, 1), rate = this.state === 'struck' ? 0 : clamp(yaw * 1.1, -0.42, 0.42); this.head.applyAxisAngle(up, rate * dt).addScaledVector(up, -this.head.dot(up)).normalize(); this.g += (want - this.g) * damp(0.6, dt);
    const next = e1.copy(up).multiplyScalar(R).addScaledVector(this.head, this.g * dt).normalize(); if (this.g > 0.2 && s.body.heightAt(next) < -2.2) up.copy(next); else this.g *= 0.9; v.speed = this.g; v.sail += ((this.state === 'struck' ? 0 : 1) - v.sail) * damp(1, dt); s.fleet.hold(v, () => v.place(up, this.head, dt, s.fleet.wave, s.fleet.wind, s.fleet.blow));
    const near = this.dist;
    if (this.state === 'chase') { if (near < gap + 9) { if ((this.near += dt) > 1.2) { this.state = 'alongside'; this.t = 0; this.shot = 2.5; c.shout(v.name, 'Heave to. We only want the valuables. And the kettle, if you have one.'); c.audio.horn(0.05, 0.7, true); } } else if (this.t > 110 || near > 1100 && this.t > 25) { this.leave('They have given up', 'Too fast for them today.'); c.audio.confirm(); } }
    else if (this.state === 'alongside') {
      if (near > gap + 45) { this.state = 'chase'; this.near = 0; this.t = 40; } if ((this.shot -= dt) < 0) { this.shot = 2.1 + Math.random() * 1.2; const i = this.marks.findIndex((m, k) => !m.dead && k !== 0 && (k + Math.floor(this.t)) % 2 === 0), m = this.marks[i < 0 ? 0 : i]!; s.fleet.patch(m.mid, b); s.fleet.puffs.burst(Puff.Smoke, 3, b.x, b.y + 0.4, b.z, 0, 0.6, 0, 0.8, 0.35, 0.4); s.fleet.puffs.burst(Puff.Spark, 6, b.x, b.y + 0.4, b.z, 0, 1, 0, 3, 1); c.audio.crack(0.8, false, 0.7); if (c.feet && c.feet.distanceTo(m.mid) < 45 && Math.random() < 0.6) { c.hurt(5); c.shake(0.15); } else c.audio.rap('wood', 0.6, 3); }
      if (this.t > 21) { const n = Math.min(80, Math.max(0, Math.round(c.deals.p.credits * 0.07))); c.deals.earn(-n); this.leave('They have taken their toll', n ? `${n} credits. Next time shoot back from the deck, or outrun them.` : 'You had no credits to take.', true); }
    } else if (this.state === 'off' && near > 900) this.state = 'gone'; else if (this.state === 'struck' && near > 1500) this.state = 'gone';
  }
  private leave(t: string, u: string, bad = false) { this.state = 'off'; this.v.angry = false; this.s.c.say(t, u, bad); }
  acts(): Act[] { const s = this.s, c = s.c, v = this.v; if (this.state !== 'struck') return []; if (s.fleet.on !== v) return [{ key: 'board', pos: v.from(0, v.f.F * 0.4, 0), reach: v.f.L * 0.55 + 5, label: `Step aboard the ${v.name}`, do: () => s.step(v) }]; const at = v.deck(v.f.bunk[0], v.f.bunk[1], V()); return this.looted ? [] : [{ key: 'hold', pos: at, reach: 1.9, label: 'Open their chest', hold: 1.4, do: () => { this.looted = true; c.loot({ seed: v.seed, tier: 2 }, 'locker', 3, 'The raiders’ chest'); c.deals.earn(60); } }]; }
  /** Whether they are any trouble still. */ get live() { return this.state === 'chase' || this.state === 'alongside'; }
}

/** Something that lives here, coming up under a ship to see what she is. Never touches her. */
export class Deep {
  private L: Leviathan; private u = -230; private dir = V(); private head = V(); private blown = false; private sang = 0; over = false; private lift = 0; private root = new THREE.Group(); private near = false;
  constructor(private s: SeaLife, private ship: () => { pos: V3; head: V3; speed: number }) { this.L = new Leviathan(s.body.lit, s.c.world.tex.detail, s.body.def.seed); this.root.add(this.L.mesh); s.body.group.add(this.root); const p = ship(); this.head.copy(p.head).applyAxisAngle(a.copy(p.pos).normalize(), 0.42); this.dir.copy(p.pos).normalize(); }
  get pos() { return this.root.position; }
  update(dt: number) {
    const s = this.s, c = s.c, p = this.ship(), R = s.R, up = this.dir; this.L.time.value = c.time % 4000; if (this.u < 40) { up.copy(p.pos).normalize(); this.head.addScaledVector(up, -this.head.dot(up)).normalize(); } const v = this.u < 30 ? 15 : 4.5; this.u += v * dt; if (this.u > 40) up.multiplyScalar(R).addScaledVector(this.head, v * dt).normalize();
    const bed = -s.body.heightAt(a.copy(up)), deep = Math.min(13.5, Math.max(9, bed - 7)), rise = saturate((this.u - 44) / 22) * (1 - saturate((this.u - 150) / 60)); this.lift += (rise - this.lift) * damp(0.9, dt); this.root.position.copy(up).multiplyScalar(R).addScaledVector(this.head, Math.min(this.u, 40)).setLength(R - deep - (1 - saturate((230 + this.u) / 90)) * 16 + this.lift * (deep - 3.2) - saturate((this.u - 165) / 70) * 24);
    const side = b.copy(this.head).cross(up).normalize(); M.makeBasis(side, up, d.copy(this.head).negate()); this.root.quaternion.setFromRotationMatrix(M); this.L.mesh.rotation.x = (this.u < 46 ? 0 : Math.cos(saturate((this.u - 46) / 150) * Math.PI) * 0.1);
    if ((this.sang -= dt) < 0) { this.sang = 7.5; c.audio.song(this.u < -60 ? 0.35 : 0.9, 2.6, s.body.def.seed % 97); } if (!this.near && this.u > -45) { this.near = true; c.audio.rumble(1.4, 0.6, 'roar'); c.shake(0.25); } if (!this.blown && this.lift > 0.86) { this.blown = true; c.audio.plunge(1); s.fleet.patch(a.copy(this.root.position).addScaledVector(this.head, 20).setLength(R), b); for (let i = 0; i < 4; i++) s.fleet.puffs.burst(Puff.Water, 22, b.x, b.y + 0.5, b.z, 0, 9 + i * 3, 0, 1.8, 5, 2.1); }
    if (this.lift > 0.5 && Math.random() < dt * 22) { s.fleet.patch(a.copy(this.root.position).addScaledVector(this.head, 24 - Math.random() * 30).addScaledVector(side, (Math.random() - 0.5) * 7).setLength(R), b); s.fleet.puffs.burst(Puff.Water, 3, b.x, b.y, b.z, 0, 1.6, 0, 1.4, 3, 1.1); } if (this.u > 260) this.over = true;
  }
  dispose() { this.root.removeFromParent(); this.L.dispose(); }
}

/** What there is to do out there with a boat of one's own. */
export class Sport {
  private shoals: Shoal[] = []; private buoys: Buoy[] = []; private look = 0; private gulls: THREE.InstancedMesh | null = null; private gone = false; raid: Raid | null = null; deep: Deep | null = null; private danger = 0; private since = 0;
  /** Hauling something up: how far, the strain, and what. */ private winch: { b: Buoy; up: number; strain: number; crate: THREE.Mesh } | null = null;
  private course: { port: number; marks: V3[]; mesh: THREE.Mesh[] } | null = null; race: { t: number; leg: number; rivals: Rival[]; place: number; said: number } | null = null;
  constructor(private s: SeaLife) {}
  get c(): Ctx { return this.s.c; }
  private book() { const g = this.s.bag; return g.done; }
  update(dt: number) {
    const s = this.s, c = this.c, near = c.near, R = s.R, low = near.length() - R < 400, t = c.time; if ((this.look -= dt) < 0) { this.look = 1.1; if (low) this.find(); else this.clear(); }
    for (const h of this.shoals) { const [e, f] = tangents(h.dir), w = h.seed % 7; h.at.copy(h.dir).multiplyScalar(R).addScaledVector(e, Math.sin(t / 41 + w) * 90 + Math.sin(t / 13 + w) * 14).addScaledVector(f, Math.cos(t / 53 + w * 2) * 90).setLength(R); if ((h.splash -= dt) < 0 && h.at.distanceTo(near) < 500) { h.splash = 0.12 + Math.random() * 0.25; const g = Math.random() * 6.28, r = Math.sqrt(Math.random()) * h.size; s.fleet.patch(a.copy(h.at).addScaledVector(e, Math.cos(g) * r).addScaledVector(f, Math.sin(g) * r), b); s.fleet.puffs.burst(Puff.Water, 3, b.x, b.y, b.z, 0, 1.7, 0, 0.9, 1.1, 0.6); } }
    this.birds(t); for (const q of this.buoys) { q.mesh.position.copy(q.pos).setLength(R + Math.sin(t * 1.1 + q.seed) * 0.1 * s.fleet.wave); q.mesh.quaternion.setFromUnitVectors(S3.set(0, 1, 0), a.copy(q.pos).normalize().addScaledVector(s.fleet.wind, Math.sin(t * 1.4 + q.seed % 5) * 0.09).normalize()); }
    this.marks(); this.hoist(dt); this.racing(dt);
    if (this.deep) { this.deep.update(dt); if (this.deep.over) { this.deep.dispose(); this.deep = null; const g = s.bag, key = `deep:${worldKey(c, s.body)}`; if (!g.done.includes(key)) { s.mark(key); c.deals.earn(150); c.say('Something very big, seen close', 'The almanac pays 150 credits for the first good look at it.'); } } }
    if (this.raid) { this.raid.update(dt); if (this.raid.state === 'gone') { s.fleet.remove(this.raid.v); this.raid = null; } }
    // Out of sight of the piers with a boat of one's own, something turns up before long.
    const B = s.boat; if (B.v && (B.on || s.fleet.on === B.v) && !this.race && !this.deep && !this.raid && !s.voyage.busy) { const coast = s.shore(near); if (coast > 900 && -s.body.heightAt(a.copy(near).normalize()) > 14) this.danger += dt; this.since += dt; if (this.danger > 75) { this.danger = -150 - Math.random() * 240; const g = hash32(Math.floor(t), 77) % 100; if (g < 45) this.pirates(); else if (g < 78 && -s.body.heightAt(a.copy(near).normalize()) > 20) this.wake(); else s.blowUp(55); } }
  }
  pirates(prey?: () => { pos: V3; head: V3; speed: number; beam: number }) { const s = this.s, B = s.boat, c = this.c, p = prey ?? (() => ({ pos: B.v!.pos, head: B.v!.head, speed: B.speed, beam: B.v!.f.B })), at = p(), side = V().copy(at.head).cross(at.pos).normalize(), from = V().copy(at.pos).addScaledVector(at.head, -330).addScaledVector(side, 260 * (Math.random() < 0.5 ? 1 : -1)), seed = (Math.random() * 1e9) | 0; if (s.body.heightAt(a.copy(from).normalize()) > -4) from.copy(at.pos).addScaledVector(at.head, 420); if (s.body.heightAt(a.copy(from).normalize()) > -4 || this.raid) return false; const v = s.fleet.add(new Vessel(`raid${seed}`, 'raider', seed, `Black ${['Apology', 'Invoice', 'Cousin', 'Tuesday', 'Kettle', 'Errand'][seed % 6]}`, s.body)); this.raid = new Raid(s, v, from, p, !!prey); c.say('Black sails, astern', prey ? 'Your weapon works from the deck. Q draws it.' : 'Outrun them, or leave the tiller with E and shoot back.', true); c.audio.horn(0.05, 0.3, true); return true; }
  /** The big one comes to look. */ wake(ship?: () => { pos: V3; head: V3; speed: number }) { if (this.deep) return; const B = this.s.boat; this.deep = new Deep(this.s, ship ?? (() => ({ pos: B.v!.pos, head: B.v!.head, speed: B.speed }))); }
  private clear() { for (const q of this.buoys) q.mesh.removeFromParent(); this.buoys = []; this.shoals = []; }
  private find() {
    const s = this.s, c = this.c, dir = V().copy(c.near).normalize(), R = s.R, seed = s.body.def.seed, H = (p: V3) => s.body.heightAt(p); if (H(dir) > 30) { this.clear(); return; }
    const old = new Map(this.shoals.map((h) => [h.key, h])); this.shoals = []; for (const q of cellsAround(dir, R, 560, 1000, seed ^ 0x5a)) { if (q.seed % 5 > 1) continue; const h = old.get(q.key); if (h) { this.shoals.push(h); continue; } if (H(q.dir) < -7) this.shoals.push({ key: q.key, dir: q.dir.clone(), seed: q.seed, size: 14 + q.seed % 12, at: q.dir.clone().multiplyScalar(R), splash: 0 }); }
    const was = new Map(this.buoys.map((h) => [h.key, h])), keep = new Set<string>(), mine = worldKey(c, s.body); for (const q of cellsAround(dir, R, 1500, 2400, seed ^ 0xb0)) { if (q.seed % 3 === 0) continue; const key = `${mine}:${q.key}`; if (this.book().includes(key)) continue; keep.add(key); if (was.has(key)) continue; if (H(q.dir) > -12) continue; const mesh = s.props.make('buoy'); s.body.group.add(mesh); this.buoys.push({ key, pos: q.dir.clone().multiplyScalar(R), seed: q.seed, mesh }); } this.buoys = this.buoys.filter((q) => { if (keep.has(q.key)) return true; q.mesh.removeFromParent(); return false; });
  }
  shoalAt(p: V3, reach: number) { let k = 0; for (const h of this.shoals) k = Math.max(k, 1 - saturate((h.at.distanceTo(p) - h.size) / reach)); return k; }
  private birds(t: number) {
    const s = this.s, list = this.shoals.filter((h) => h.at.distanceTo(this.c.near) < 900).slice(0, 3); if (!this.gulls) { if (!list.length) return; const k = new Kit(); for (const e of [1, -1]) { k.mat([0.62, 0.62, 0.6], 0); k.tri([0, 0, -0.12], [0, 0, 0.14], [e * 0.34, 0.16, 0]); k.mat([0.32, 0.33, 0.35], 0); k.tri([e * 0.34, 0.16, -0.05], [e * 0.34, 0.16, 0.07], [e * 0.78, 0.1, 0.12]); } k.mat([0.66, 0.66, 0.63], 0).rod([0, 0, -0.26], [0, 0, 0.26], 0.05, 5, 0.03); const m = s.props.make('buoy').material as THREE.Material; this.gulls = new THREE.InstancedMesh(k.build(), m, 27); this.gulls.frustumCulled = false; s.body.group.add(this.gulls); }
    const G = this.gulls, R = s.R; let n = 0; const o = list[0]?.at; if (o) G.position.copy(o); for (const h of list) { const [e, f] = tangents(h.dir); for (let i = 0; i < 9; i++) { const w = (h.seed + i * 77) % 100 / 100, sp = 0.22 + w * 0.2, g = t * sp * (i % 3 ? 1 : -1) + w * 50, r = h.size * (0.4 + w * 0.9), dive = Math.max(0, Math.sin(t * 0.5 + w * 30) - 0.8) * 5; a.copy(h.at).addScaledVector(e, Math.cos(g) * r).addScaledVector(f, Math.sin(g) * r).setLength(R + (7 + w * 9) * (1 - dive * 0.93)).sub(o!); d.copy(e).multiplyScalar(-Math.sin(g)).addScaledVector(f, Math.cos(g)).multiplyScalar(i % 3 ? 1 : -1); b.copy(h.dir); e1.copy(d).cross(b).normalize(); M.makeBasis(e1, b, d.negate()); Q.setFromRotationMatrix(M); const flap = Math.sin(t * 8 + w * 40) * (0.6 + 0.4 * Math.sin(t * 0.7 + w * 9)); M.compose(a, Q, S3.set(1.1, 0.35 + flap * 1.5, 1.1)); G.setMatrixAt(n++, M); } } G.count = n; G.instanceMatrix.needsUpdate = true;
  }

  // ---- Salvage
  task(p: V3, speed: number): { word: string; go(): void } | null {
    if (this.winch) return { word: 'Winding', go: () => {} }; const q = this.buoys.find((x) => x.pos.distanceTo(p) < 13); if (q) return { word: speed > 3.5 ? 'Winch it up: slow down first' : 'Winch it up', go: () => { if (speed > 3.5) { this.c.say('Too fast', 'Take in the sail with S and come alongside.'); return; } const crate = this.s.props.make('flotsam'); crate.scale.setScalar(1.15); this.s.body.group.add(crate); this.winch = { b: q, up: 0, strain: 0.2, crate }; this.c.audio.rap('metal', 0.8, 2); this.c.say('Something heavy', 'Hold X to wind. Let go while the swell pulls.'); } };
    const k = this.course; if (k && !this.race && k.marks[0]!.distanceTo(p) < 60) return { word: 'Race round the marks', go: () => this.start() }; return null;
  }
  private tick = 0;
  private hoist(dt: number) {
    const w = this.winch, c = this.c, B = this.s.boat; if (!w) return; const here = B.v && B.v.pos.distanceTo(w.b.pos) < 24 && B.on; const pull = c.input.held('KeyX') && !c.talk.isOpen, swell2 = 0.5 + 0.5 * Math.sin(c.time * 1.5), want = (pull ? 0.52 + swell2 * 0.58 : swell2 * 0.35); w.strain += (want - w.strain) * damp(4, dt); if (pull) { w.up += dt * 0.105; if ((this.tick -= dt) < 0) { this.tick = 0.22; c.audio.rap('metal', 0.25 + w.strain * 0.2, 1); } } if (w.strain > 0.8 && Math.random() < dt * 6) c.audio.beast('creak', 0.7, 1);
    if (B.v) { const s = this.s; const side = a.copy(B.v.head).cross(B.v.up).normalize(); w.crate.position.copy(B.v.pos).addScaledVector(side, B.v.f.B * 0.5 + 1).setLength(s.R - 9 * (1 - w.up) + 0.9 * w.up); w.crate.quaternion.copy(B.v.quat); } this.s.hint = { title: 'Winding it up', step: w.strain > 0.86 ? 'Let go of X! The line is going' : `Hold X, ${Math.round(w.up * 100)} of 100` };
    if (w.strain > 0.985) { c.audio.whoosh(0.8); c.audio.deny(); c.say('The line parted', 'Still down there. Let go of X when the boat rises.'); w.crate.removeFromParent(); this.winch = null; } else if (!here) { w.crate.removeFromParent(); this.winch = null; c.say('Left it where it was'); }
    else if (w.up >= 1) { c.audio.splash(1); c.audio.confirm(); w.crate.removeFromParent(); this.s.mark(w.b.key); w.b.mesh.removeFromParent(); this.buoys = this.buoys.filter((x) => x !== w.b); this.winch = null; c.loot({ seed: w.b.seed, tier: ((w.b.seed >>> 5) % 5 === 0 ? 3 : (w.b.seed >>> 5) % 2 ? 2 : 1) as 1 | 2 | 3 }, (['wreck', 'crate', 'locker', 'relic'] as const)[w.b.seed % 4]!, 1, 'Up from the bottom'); }
  }

  // ---- Races
  private marks() {
    const s = this.s, W = s.seas, near = this.c.near; if (!W) return; const R = s.R; if (this.course) { if (this.course.marks[0]!.distanceTo(near) < 2600) return; for (const m of this.course.mesh) m.removeFromParent(); this.course = null; this.end(); }
    const i = W.ports.findIndex((p) => p.quay.up.distanceTo(b.copy(near).normalize()) * R < 1700); if (i < 0) return; const marks = this.lay(W, i); if (!marks) return; const mesh = marks.map((_, k) => s.props.make(k ? 'mark' : 'start')); mesh.forEach((m, k) => { m.position.copy(marks[k]!); m.quaternion.setFromUnitVectors(S3.set(0, 1, 0), a.copy(marks[k]!).normalize()); s.body.group.add(m); }); this.course = { port: i, marks, mesh };
  }
  private tried = new Map<number, V3[] | null>();
  private lay(W: Seaways, i: number): V3[] | null { const old = this.tried.get(i); if (old !== undefined) return old; const q = W.ports[i]!.quay, H = (p: V3) => this.s.body.heightAt(p), r = new Rng(W.ports[i]!.s.seed), R = this.s.R; let got: V3[] | null = null; for (const k of [1, 0.75, 0.55, 0.4]) { const pts = [[-120, 300], [-420 * k, 300 + 330 * k], [60, 300 + 760 * k * r.range(0.8, 1.1)], [460 * k, 300 + 250 * k]] as const, L = pts.map(([x, z]) => q.at(x, z)); let ok = true; for (let j = 0; j < L.length && ok; j++) { const u = L[j]!, v = L[(j + 1) % L.length]!; for (let t = 0; t < 1 && ok; t += 0.1) ok = H(a.copy(u).lerp(v, t).normalize()) < -2.6; } if (ok) { got = L.map((p) => p.multiplyScalar(R)); break; } } this.tried.set(i, got); return got; }
  private start() {
    const k = this.course, s = this.s, c = this.c, B = s.boat; if (!k || !B.v) return; const r = new Rng((Math.random() * 1e9) | 0), at = k.marks[0]!, to = V().copy(k.marks[1]!).sub(at).normalize(), up = V().copy(at).normalize(), side = V().copy(to).cross(up).normalize();
    const rivals = [-14, 14, 28].map((x, i): Rival => { const v = s.fleet.add(new Vessel(`race${i}`, B.v!.kind, r.seed(), vesselName(r), s.body)); (v as { crew: unknown }).crew = [{ x: 0.1, z: v.f.helm[1], a: 0, does: 'sit' }]; v.hand = false; const p = V().copy(at).addScaledVector(side, x).addScaledVector(to, -8).normalize(); return { v, g: still(), dir: p, head: to.clone(), leg: 1, skill: [0.86, 0.93, 0.78][i]!, tack: r.chance(0.5) ? 1 : -1, wait: 0, done: 0 }; });
    B.launch(V().copy(at).addScaledVector(to, -8).normalize(), to.clone(), B.v.kind); this.race = { t: -4, leg: 1, rivals, place: 1, said: 4 }; c.say('Three horns, then go', 'Round the marks in order, and home to the blue one.');
  }
  private end() { for (const r of this.race?.rivals ?? []) this.s.fleet.remove(r.v); this.race = null; }
  private racing(dt: number) {
    const K = this.race, k = this.course, s = this.s, c = this.c, B = s.boat; if (!K) return; if (!k || !B.v || !B.on) { if (B.v && s.fleet.on === B.v && K.t < 400) { /* Left the tiller for a moment. */ } else { this.end(); c.say('Out of the race'); return; } } const was = K.t; K.t += dt; if (K.t < 0) { const n = Math.ceil(-K.t); if (n !== K.said && n <= 3) { K.said = n; c.audio.horn(0.3, 0.6, false); } B.g.v = Math.min(B.g.v, 0.4); } else if (was < 0) { c.audio.horn(0.5, 0.9, true); c.announce('Go', '', 1.2); }
    const R = s.R, n = k!.marks.length, o = OWN.find((x) => x.kind === B.v!.kind)!;
    for (const r of K.rivals) {
      const to = k!.marks[r.leg % n]!, up = r.dir; d.copy(to).sub(r.v.pos); const l = d.length(); if (l < 16 && !r.done) { if (r.leg === n) r.done = K.t; else r.leg++; } d.addScaledVector(up, -d.dot(up)).normalize(); const w = s.fleet.wind, side = a.copy(d).cross(up), off = Math.PI - Math.abs(Math.atan2(w.dot(side), w.dot(d))); if (off < 0.72) { if ((r.wait -= dt) < 0) { r.wait = 11; r.tack *= -1; } d.applyAxisAngle(up, r.tack * 0.72); }
      const yaw = Math.atan2(a.copy(r.head).cross(d).dot(up), r.head.dot(d)), sd = b.copy(r.head).cross(up).normalize(), mine = Math.PI - Math.abs(Math.atan2(w.dot(sd), w.dot(r.head))), go = K.t > 0.2 && !r.done; const turned = going(r.g, { ...o, best: o.best * r.skill * (this.lead(r) > 40 ? 0.76 : this.lead(r) < -120 ? 1.06 : 1) }, { helm: clamp(-yaw * 2.2, -1, 1), haul: go ? 1 : K.t < 0 ? 0 : -0.3, engine: false, out: r.g.lean > 0.3 }, mine, s.fleet.blow, dt); if (K.t < 0) r.g.v = 0; r.head.applyAxisAngle(up, -turned); up.multiplyScalar(R).addScaledVector(r.head, Math.max(0, r.g.v) * dt).normalize(); r.head.addScaledVector(up, -r.head.dot(up)).normalize(); r.v.speed = Math.max(0, r.g.v); r.v.sail = Math.max(0.05, r.g.sail); r.v.place(up, r.head, dt, s.fleet.wave, w, s.fleet.blow);
    }
    const me = k!.marks[K.leg % n]!, left = me.distanceTo(B.v!.pos), score = (leg: number, l: number) => leg * 1e5 - l; K.place = 1 + K.rivals.filter((r) => r.done || score(r.leg, k!.marks[r.leg % n]!.distanceTo(r.v.pos)) > score(K.leg, left)).length;
    if (left < 26 && K.t > 1) { if (K.leg < n) { K.leg++; c.audio.chime(76 + K.leg * 3, 1, 0.6); } else { const port = s.seas!.ports[k!.port]!.s, p = K.place, pay = [150, 70, 30, 0][p - 1]!, T = Math.round(K.t), key = `race:${worldKey(c, s.body)}:${port.id}:${B.v!.kind}`, g = s.bag, best = g.times[key]; c.deals.earn(pay); regardOf(c, port, s.body).add(p === 1 ? 3 : 1); if (p === 1) c.done(asSite(port), 'regatta'); if (!best || T < best) { g.times[key] = T; c.keep(); } c.audio.confirm(); c.audio.horn(0.5, 0.8, true); c.announce(`${NTH[p - 1]} home`, `${Math.floor(T / 60)}:${String(T % 60).padStart(2, '0')}${best && T < best ? ', your best yet' : ''}${pay ? `. ${pay} credits` : ''}`); this.end(); } }
  }
  /** Metres a rival is in front: nobody is left racing alone. */
  private lead(r: Rival) { const K = this.race!, k = this.course!.marks, n = k.length, B = this.s.boat.v!; return (r.leg - K.leg) * 420 + k[K.leg % n]!.distanceTo(B.pos) - k[r.leg % n]!.distanceTo(r.v.pos); }
  goal() { const K = this.race; if (K) { const left = this.course!.marks[K.leg % this.course!.marks.length]!.distanceTo(this.s.boat.v?.pos ?? this.c.near); return { title: `Race, ${NTH[K.place - 1]} of 4`, step: K.t < 0 ? 'Wait for the long horn' : K.leg === this.course!.marks.length ? `Home to the blue mark, ${far(left)}` : `Round mark ${K.leg}, ${far(left)}` }; } return null; }
  sights(feet: V3): Sight[] {
    const out: Sight[] = [], K = this.race, c = this.course, at = (p: V3, h: number) => V().copy(p).setLength(this.s.R + h), sail = this.s.boat.on || this.s.boat.v && this.s.fleet.on === this.s.boat.v; if (K && c) { const p = c.marks[K.leg % c.marks.length]!; out.push({ key: 'mark', pos: at(p, 6), label: K.leg === c.marks.length ? 'Home' : `Mark ${K.leg}`, sub: far(p.distanceTo(feet)), edge: true, job: true }); return out; }
    if (sail) { if (c) { const m = c.marks[0]!.distanceTo(feet); if (m < 900 && m > 20) out.push({ key: 'race', pos: at(c.marks[0]!, 6), label: 'Race', sub: far(m) }); } const q = this.buoys.map((x) => ({ x, m: x.pos.distanceTo(feet) })).sort((x, y) => x.m - y.m)[0]; if (q && q.m < 1800 && q.m > 8) out.push({ key: 'buoy', pos: at(q.x.pos, 2.6), label: 'Salvage buoy', sub: far(q.m) }); const h = this.shoals.map((x) => ({ x, m: x.at.distanceTo(feet) })).sort((x, y) => x.m - y.m)[0]; if (h && h.m < 700) out.push({ key: 'shoal', pos: at(h.x.at, 3), label: 'Shoal', sub: h.m < h.x.size ? 'Right here' : far(h.m) }); }
    if (this.raid?.live) out.push({ key: 'raid', pos: this.raid.v.from(0, 8, 0), label: this.raid.v.name, sub: far(this.raid.dist), css: '#ff6a50', edge: true }); return out;
  }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { const r = this.raid; if (!r || r.v.pos.distanceTo(from) > 400) return null; let best: ReturnType<Quarry['line']> = null; for (const t of r.marks) { if (t.dead) continue; const k = a.copy(t.mid).sub(from).dot(dir); if (k < 0 || k > (best?.d ?? max)) continue; b.copy(from).addScaledVector(dir, k).sub(t.at); const h = b.dot(r.v.up), side = Math.sqrt(Math.max(0, b.lengthSq() - h * h)); if (Math.abs(h) < 0.95 && side < 0.42) best = { d: k, head: h > 0.62, t }; } return best; },
    near: (at, r, out) => { if (this.raid) for (const t of this.raid.marks) if (!t.dead && t.mid.distanceTo(at) < r + t.r) out.push(t); },
  };
  dispose() { this.gone = true; this.clear(); this.end(); for (const m of this.course?.mesh ?? []) m.removeFromParent(); this.winch?.crate.removeFromParent(); this.deep?.dispose(); if (this.gulls) { this.gulls.removeFromParent(); this.gulls.geometry.dispose(); this.gulls.dispose(); } void this.gone; }
}
