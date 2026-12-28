import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { CutterFx } from '../render/cutterfx';
import type { PlanetBody } from '../render/planet';
import { Cable, type Clouds } from '../render/rover-fx';
import { Puff } from '../render/crashfx';
import { ROOF } from '../render/rover-look';
import { SMALL_ARM, type SmallArm } from '../universe/smallarms';
import { roverCut, roverGun, roverRope, type RoverSave } from '../universe/rover';
import type { Ctx } from './field';
import type { Footing } from './footing';
import { LOOSE, type LooseThing } from './loose';
import type { RoverSim } from './rover-sim';
import { workingsIn, type Lode, type Workings } from './workings';

/** What is on the roof: a cutter that works while the thing is moving, a gun once there is one, and a harpoon on a winch. Planet axes. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), q = new THREE.Quaternion();
const CUT = 30, RACK = 4;
export interface ToolAsk { fire: boolean; pressed: boolean; hook: boolean; from: V3; dir: V3 }
interface Hook { thing: LooseThing | null; at: V3; flight: number; from: V3; len: number; t: number }

export class RoofTools {
  yaw = 0; pitch = 0; heat = 0; hook: Hook | null = null; /** Metres to what it points at, and whether that is anything. */ mark: 'ore' | 'crate' | null = null;
  private fx: CutterFx; private cable: Cable; private wire = new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.5, metalness: 0.6 }); private tip = V(); private lit = false; private hot = false; private wait = 0; private side = 1; private reel = 0;
  constructor(c: Ctx, private body: PlanetBody, private sim: RoverSim, private puffs: Clouds) {
    this.fx = new CutterFx(c.world); this.cable = new Cable(body, this.wire);
    this.fx.from = (out) => { out.copy(this.tip).applyQuaternion(body.group.quaternion).add(body.group.position); return true; };
  }
  /** Where the business end is. */
  private muzzle(far: number, x = 0) { return V(x, 0, -far).applyQuaternion(q.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'))).add(ROOF).add(a.set(0, 0.17, 0)).applyQuaternion(this.sim.quat).add(this.sim.pos); }
  private ground(from: V3, dir: V3, max: number, on: Footing) { const p = V(); for (let t = 1.5; t < max; t += 0.4 + t * 0.03) if (on.blocked(p.copy(from).addScaledVector(dir, t))) return t; return max; }

  update(dt: number, c: Ctx, on: Footing, ask: ToolAsk | null, save: RoverSave, live: boolean) {
    const S = this.sim, tool = save.tool, L = c.touch.loose; this.mark = null; this.wait -= dt;
    let aim: V3 | null = null, lode: { works: Workings; lode: Lode; piece: number; d: number; normal: V3 } | null = null, thing: LooseThing | null = null, far = 0;
    if (ask) {
      const back = ask.from.distanceTo(S.pos), rope = roverRope(save.parts.winch); far = this.ground(ask.from, ask.dir, tool === 'gun' ? 160 : back + Math.max(CUT, rope), on);
      if (tool === 'cutter') for (const w of workingsIn(null)) { const h = w.ray(ask.from, ask.dir, Math.min(back + CUT, lode?.d ?? 1e9)); if (h && (!lode || h.d < lode.d)) lode = { works: w, ...h }; }
      if (tool === 'winch' || ask.hook) { let best = 0.06; for (const x of L.list) { const to = a.copy(x.b.pos).sub(ask.from), d = to.length(), off = b.copy(to).cross(ask.dir).length() / d; if (d < far + 2 && x.b.pos.distanceTo(S.pos) < rope && off < Math.max(best, 0.7 / d)) { best = Math.min(best, off); thing = x; } } }
      if (lode) { far = lode.d; this.mark = 'ore'; } else if (thing) { this.mark = 'crate'; }
      aim = thing && tool === 'winch' ? thing.b.pos.clone() : V().copy(ask.from).addScaledVector(ask.dir, far);
    }
    if (this.hook && tool === 'winch') aim = this.hook.at;
    // It turns as quickly as it can, and no quicker.
    let yaw = 0, pitch = 0; if (aim) { const r = V().copy(aim).sub(S.pos).applyQuaternion(q.copy(S.quat).invert()).sub(ROOF); r.y -= 0.17; yaw = Math.atan2(-r.x, -r.z); pitch = clamp(Math.atan2(r.y, Math.hypot(r.x, r.z)), -0.42, 1.2); }
    const dy = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)); this.yaw += dy * damp(aim ? 16 : 3, dt); this.pitch += (pitch - this.pitch) * damp(aim ? 16 : 3, dt);
    const ready = Math.abs(dy) < 0.25;

    // The cutter.
    const cut = !!ask && live && tool === 'cutter' && ask.fire && !this.hot && ready; if (cut && !this.lit) c.audio.cutOn(); this.lit = cut; this.tip.copy(this.muzzle(0.62));
    if (cut) {
      const end = V().copy(ask.from).addScaledVector(ask.dir, far); if (end.distanceTo(this.tip) > CUT) end.copy(this.tip).addScaledVector(a.copy(end).sub(this.tip).normalize(), CUT);
      if (lode && lode.lode && end.distanceTo(this.tip) <= CUT) { lode.works.sizzle(lode.lode, end, lode.normal, dt, true); lode.lode.cut(lode.piece, dt * 2.1 * roverCut(save.parts.cutter), { extra: 0.25, from: this.tip.clone(), hard: 0.3 }); this.fx.flow += (0.8 - this.fx.flow) * damp(5, dt); }
      else { this.fx.flow *= 1 - damp(6, dt); if (Math.random() < dt * 30 && far < CUT + 12) this.puffs.put(Puff.Spark, end, V().copy(ask.dir).multiplyScalar(-2).addScaledVector(S.up(a), 2), 1, 1); }
      this.fx.end.copy(end); this.fx.space = this.body.group; this.heat += dt / 9; if (this.heat >= 1) { this.hot = true; c.audio.cutHot(); }
      c.shake(dt * 0.25);
    } else { this.heat = Math.max(0, this.heat - dt / 3.2); if (this.heat < 0.25) this.hot = false; }
    this.fx.on += ((cut ? 1 : 0) - this.fx.on) * damp(26, dt); this.fx.level = Math.min(3, save.parts.cutter); this.fx.update();
    if (ask || this.lit) c.audio.cutter(cut ? 1 : 0, cut && lode ? 0.85 : 0, this.heat);

    // The gun.
    const lvl = save.parts.gun; if (ask && live && tool === 'gun' && lvl && ask.fire && ready && this.wait <= 0 && c.walker) {
      this.wait = 0.13; this.side = -this.side; const F = c.armed.open(c.walker), m = this.muzzle(0.95, 0.075 * this.side), to = V().copy(ask.from).addScaledVector(ask.dir, far).sub(m).normalize();
      if (F) { const sys = (p: V3) => p.clone().applyQuaternion(on.quat).add(on.pos), from = F.toLocal(sys(m), V()), dir = F.dirToLocal(to.applyQuaternion(on.quat), V()), spread = () => (Math.random() - 0.5) * 0.012; dir.x += spread(); dir.y += spread(); dir.z += spread(); dir.normalize(); const arm: SmallArm = { ...SMALL_ARM.gatling, way: 'rail', damage: roverGun(lvl), range: 170, punch: 4 }; F.munitions.fire(arm, from, dir, 1, 0); F.alarm(from); c.audio.shot('gatling' as never, 1, true); S.push(m, a.copy(this.muzzle(2)).sub(m).normalize().multiplyScalar(-0.03)); }
    }
    this.winch(dt, c, on, ask, save, live, thing, far);
  }

  private winch(dt: number, c: Ctx, on: Footing, ask: ToolAsk | null, save: RoverSave, live: boolean, thing: LooseThing | null, far: number) {
    const S = this.sim, tool = save.tool, rope = roverRope(save.parts.winch), press = !!ask && live && (ask.hook || (tool === 'winch' && ask.pressed)), from = this.muzzle(tool === 'winch' ? 0.6 : 0.3); let H = this.hook;
    if (press && H) { this.drop(c); return; }
    if (press && ask) {
      const at = thing ? thing.b.pos.clone() : V().copy(ask.from).addScaledVector(ask.dir, far), d = at.distanceTo(S.pos);
      if (d > rope || (!thing && far >= ask.from.distanceTo(S.pos) + rope - 1)) { c.audio.click(0.2, true); return; }
      save.tool = 'winch'; H = this.hook = { thing, at, flight: 0, from: from.clone(), len: d, t: 0 }; c.audio.whoosh(0.7); c.audio.click(0.8);
    }
    if (!H) { this.cable.hide(); return; }
    H.t += dt;
    if (H.thing) { if (H.thing.gone) { this.drop(c); return; } H.at.copy(H.thing.b.pos); }
    if (H.flight < 1) { H.flight = Math.min(1, H.flight + dt * 75 / Math.max(6, H.len)); this.cable.show(from, a.copy(from).lerp(H.at, H.flight).clone(), 0.4 * H.flight); if (H.flight >= 1) { c.audio.rap(H.thing ? H.thing.make.rap : 'stone', 0.9, 6); if (!H.thing) this.puffs.burst(Puff.Dust, 6, H.at, S.up(V()).multiplyScalar(0.8), 0.8, 0.5); } return; }
    const to = V().copy(H.at).sub(from), d = to.length(); to.divideScalar(d || 1);
    if (d > rope + 6 || !live) { this.drop(c); return; }
    if ((this.reel -= dt) <= 0) { this.reel = 0.11; c.audio.click(0.25); }
    if (H.thing) {
      const t = H.thing, g = t.b; c.touch.loose.nudge(t); g.vel.lerp(a.copy(to).multiplyScalar(-Math.min(15, 5 + d * 0.6)).addScaledVector(S.up(b), 1.3).add(S.vel), damp(7, dt));
      if (d < 3.1) { this.hook = null; this.cable.hide(); if (this.stow(t, save, c)) return; g.vel.multiplyScalar(0.2); return; }
      if (H.t > 14) { this.drop(c); return; }
    } else {
      // The other end does not move, so this one does.
      const g = S.land.gravity, v = S.vel.dot(to), want = Math.min(7, 1 + d * 0.5); if (d < 3.4) { this.drop(c); return; }
      if (v < want) S.push(V().copy(S.pos).addScaledVector(a.copy(from).sub(S.pos), 0.25), to.clone().multiplyScalar(Math.min(want - v, (g * 1.15 + 7) * dt)));
      if (H.t > 40) { this.drop(c); return; }
    }
    this.cable.show(from, H.at, H.thing ? 0.12 : 0.02); void on;
  }
  drop(c: Ctx) { if (this.hook) c.audio.click(0.5); this.hook = null; this.cable.hide(); }
  /** Onto the rack with it, if there is room and it is a thing that stacks. */
  stow(t: LooseThing, save: RoverSave, c: Ctx): boolean {
    if (t.kind !== 'crate' && t.kind !== 'barrel' && t.kind !== 'keg') return false;
    if (save.rack.length >= RACK) { c.say('The rack is full', 'Four is what it takes', true); return false; }
    if (t.o.id !== undefined) c.touch.touched.take(t.o.id);
    c.touch.loose.remove(t); save.rack.push({ kind: t.kind, seed: t.o.seed ?? 1, tier: t.o.tier ?? 1, table: t.o.table }); c.audio.rap(t.make.rap, 1, 5);
    c.say(`${LOOSE[t.kind].name} on the rack`, `${save.rack.length} of ${RACK}`); return true;
  }
  off(c: Ctx) { this.drop(c); if (this.lit) c.audio.cutter(0, 0, 0); this.lit = false; this.fx.on = 0; this.fx.update(); }
  dispose() { this.fx.dispose(); this.cable.dispose(); this.wire.dispose(); }
}
