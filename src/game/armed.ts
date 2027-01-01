import * as THREE from 'three';
import type { Android, AndroidPose } from '../render/android';
import { FirstArms } from '../render/android-first';
import { FightScene } from '../render/guards';
import type { World } from '../render/world';
import { wetArm } from '../universe/wetarms';
import { FRAME, SMALL_ARM, SMALL_ARMS, type ArmId } from '../universe/smallarms';
import { jetTank, shieldRoom } from '../universe/bench';
import type { Rgb } from '../core/math';
import { BLOOD } from '../render/guards';
import { Tracers } from '../render/tracers';
import type { Audio } from './audio';
import { Firefight, GroundArena, Kit, type Guard, type HitKind } from './firefight';
import type { Limb } from './gore';
import type { Input } from './input';
import { Bystanders } from './bystanders';
import type { Purse } from './dealings';
import type { Walker } from './walker';

const V = () => new THREE.Vector3(), AIM = V();

/** Whatever is in Claude's hands, and whichever fight it is being used in. */
export class Armed {
  readonly kit: Kit;
  drawn = false;
  /** The fight on board somebody's ship, or none. Anywhere else there is one with nobody in it. */
  fight: Firefight | null = null;
  /** Fades: a hit on somebody, and one taken. */
  hit = 0;
  hitKind: HitKind = 'body';
  /** That was the last of them. */
  hitDown = false;
  /** Where the last few blows came from, footing axes, fading. */
  private blows: { dir: THREE.Vector3; k: number; shield: boolean }[] = [];
  /** Who was last hit, so that how they are doing stays up a moment after the sights have left them. */
  private lately: { g: Guard; t: number } | null = null;
  /** View thrown up by recoil and not yet come down again, radians. */
  private owed = 0;
  hurt = 0;
  onFire: () => void = () => {};
  /** The same, for whoever listens wherever the fight is. */ onLoud: () => void = () => {};
  /** It has got on the player: 0 to 1, and what colour. */
  onSplash: (k: number, rgb: Rgb) => void = () => {};
  /** What the view is owed for all this, 0 to about 1.5. */
  shake = 0;
  /** Everybody out of doors who did not ask to be in this. Set by the game. */
  others: Bystanders | null = null;
  /** Seconds left of the world holding its breath, and of it moving slowly. */
  private stop = 0; private slow = 0;
  private drum = 0; private hitFor = 9;
  private walker: Walker | null = null;
  private first: FirstArms | null = null;
  private ground: GroundArena | null = null;
  private saw = { eye: V(), look: V(), feet: V() };
  private pressed = false;

  constructor(private world: World, private audio: Audio, private android: Android, private purse: () => Purse) {
    this.kit = Kit.load(purse().arms);
  }

  /** The shop deals in the saved list. */
  sync() {
    const a = this.purse().arms;
    for (const id of a.owned) if (!this.kit.has(id)) this.kit.give(id);
    if (this.fight) this.fight.swap(a.current);
    else this.kit.current = a.current;
  }
  private store() { Object.assign(this.purse().arms, this.kit.save()); }

  take(id: ArmId) {
    this.kit.give(id);
    this.store();
  }
  hold(id: ArmId) {
    this.fight?.swap(id);
    this.store();
  }

  /** Joins a fight that belongs to a place. Give null on the way out. */
  join(f: Firefight | null) {
    this.drop();
    this.fight = f;
    if (f) this.wire(f);
  }
  private wire(f: Firefight) {
    const near = (p: THREE.Vector3) => 1 / (1 + p.distanceTo(this.saw.feet) / 14);
    f.onShot = (arm, pos, mine) => {
      this.audio.arm(arm, mine ? 1 : near(pos), mine, f.charge || 1);
      if (!mine) return;
      const a = SMALL_ARM[arm];
      this.shake = Math.min(1.3, this.shake + a.kick * (a.auto && !a.wind ? 0.12 : a.wind && a.way !== 'rail' ? 0.09 : 0.5));
      f.quarry?.noise?.(pos, arm === 'lift' || arm === 'frost' || arm === 'disc' ? 20 : 55);
      // Something that size pushes back.
      if (a.way === 'rail' || a.way === 'shell') this.throwMe(V().copy(this.saw.look).multiplyScalar(-3.2 * (f.charge || 1)), 0);
      this.onFire(); this.onLoud();
    };
    f.onSever = (pos, what, alive) => { this.sever(what, near(pos)); if (alive) this.audio.scream(near(pos), pos.x * 7 + pos.z); };
    f.onDown = (g) => { if (Math.random() < 0.55 && !g.woe?.shards) this.audio.scream(near(g.pos) * 0.8, g.seed); };
    const V0 = f.view;
    if (V0 instanceof FightScene) V0.gore.onFlop = (at, speed) => this.audio.flop(near(at), speed);
    f.onHit = (kind, killed, who) => {
      if (kind === 'wall') return;
      this.hit = 1;
      // In a burst of pellets or a string of shots the best news stays up.
      this.hitDown = killed || (this.hitDown && this.hitFor < 0.12); this.hitKind = kind; this.hitFor = 0;
      if (who) this.lately = { g: who, t: 1.4 };
      this.audio.strike(killed, kind);
      if (kind !== 'shield') this.audio.splat(killed ? 0.9 : 0.4);
      if (who && kind !== 'shield' && Tracers.gore) {
        const d = who.pos.distanceTo(this.saw.feet);
        if (d < 3.4 && (killed || (f.arm?.damage ?? 0) > 20)) this.onSplash((killed ? 0.8 : 0.35) * (1.25 - d / 4), f.view?.blood?.(who) ?? BLOOD[0]!);
      }
      if (!killed) return;
      // The world stops for a moment, so that everybody can see what you did.
      const a = f.arm;
      this.stop = Math.max(this.stop, a && a.punch > 7 ? 0.07 : 0.035);
      this.shake = Math.min(1.4, this.shake + 0.2);
      if (f.guards.length > 1 && f.standing === 0 && !f.endless) { this.slow = 1.5; this.audio.hush(); }
    };
    f.onTink = (arm, pos, hard) => this.audio.tink(arm, near(pos), hard);
    f.onThump = (pos, speed) => this.audio.thump(near(pos), speed);
    f.onShatter = (pos) => { this.audio.glass(near(pos)); this.stop = Math.max(this.stop, 0.05); };
    f.onBoom = (pos, size) => { this.audio.boom(9 + 16 * size, near(pos)); this.shake = Math.min(1.6, this.shake + size * 0.9 * near(pos) ** 2); };
    f.onFling = (v, hard) => this.throwMe(v, hard);
    f.onHurt = (damage, dir) => {
      this.struck(V().copy(dir).applyQuaternion(f.frame.quat).applyQuaternion(this.walker?.on.quat.clone().invert() ?? new THREE.Quaternion()), damage);
      this.hurt = Math.min(1, this.hurt + 0.5);
      this.audio.hit(this.kit.shield > 0);
    };
    f.onReload = (arm) => this.audio.reload(arm);
    f.onDry = () => this.audio.dry();
    f.onBlast = (pos) => this.audio.boom(20, near(pos));
  }

  /** Something came off somebody. */
  sever(what: Limb | 'all', near: number) { this.audio.snap(near, what === 'all' ? 1 : what === 'head' || what.startsWith('leg') ? 0.7 : 0.45); if (what === 'all') { this.stop = Math.max(this.stop, 0.09); this.shake = Math.min(1.6, this.shake + 0.4 * near); } }
  /** Throws the player about: `v` in the fight's axes. */
  private throwMe(v: THREE.Vector3, hard: number) {
    const w = this.walker, f = this.fight;
    if (!w || !f) return;
    const q = V().copy(v).applyQuaternion(f.frame.quat).applyQuaternion(w.on.quat.clone().invert());
    if (hard > 0) w.shove(q, hard); else w.push(q);
    if (v.lengthSq() > 9) this.shake = Math.min(1.5, this.shake + 0.35);
  }

  draw(on: boolean, w: Walker | null) {
    if (on === this.drawn || (on && (!w || !this.kit.owned.length))) return;
    this.drawn = on;
    if (!on) return this.audio.blip();
    if (!this.kit.current) this.kit.current = this.kit.owned[0]!;
    // Under water, something that works there.
    if (w!.swimming && !wetArm(this.kit.current)) this.kit.current = this.kit.owned.find((id) => wetArm(id)) ?? this.kit.current;
    this.audio.reload(this.kit.current, true);
    this.first ??= new FirstArms(this.world);
    this.open(w!);
  }
  /** Somewhere for things to hit and blow up, wherever there is no fight already, gun or no gun. */
  open(w: Walker): Firefight | null {
    this.ground?.stay(); // the planet has moved on since last frame, and whoever asks wants to hit something now
    if (!this.fight) {
      this.ground = new GroundArena(w.on, w.world(V()));
      this.fight = new Firefight(this.ground, { kit: this.kit, guards: [], frame: this.ground, view: new FightScene(this.world, { lit: w.on.body?.lit ?? this.world.self, max: 1 }) });
      if (this.others) { this.others.arena = this.ground; this.fight.quarry = this.others; }
      this.wire(this.fight);
    }
    return this.fight;
  }
  /** Shield on top of what the suit gives, for a while. */
  padding = 0;
  /** What the android has on. */
  dress(scarf: readonly [number, number, number] | null, coat: readonly [number, number, number] | null) { this.android.dress(scarf, coat); }
  /** And what it has on out of a shop (universe/goods.ts), by id. */ attire(ids: readonly string[]) { this.android.attire(ids); }
  /** Puts it away and forgets the fight. */
  drop() {
    this.drawn = false;
    if (this.ground) this.fight?.dispose();
    this.ground = this.fight = null;
    if (this.others) this.others.arena = null;
    this.stop = this.slow = this.shake = 0;
    this.audio.whirr(0, 0, 0);
    this.hurt = this.hit = this.owed = 0; this.lately = null; this.blows.length = 0;
    this.android.hold(null);
    if (this.first) this.first.visible = false;
  }

  /** Keys. `free` is false while something else has the player's attention. Returns true if R was meant for the magazine. */
  keys(i: Input, w: Walker, free: boolean, dt = 1 / 60): boolean {
    const f = this.fight;
    if (!this.drawn || !f || !free) return false;
    this.kit.owned.forEach((id, n) => { if (n < 10 && i.pressed(`Digit${(n + 1) % 10}`, `Numpad${(n + 1) % 10}`)) this.hold(id); });
    if (i.wheel) { f.cycle(Math.sign(i.wheel)); this.store(); }
    const j = f.takeRecoil();
    // The muzzle climbs and comes most of the way back by itself. Pulling it down by hand counts towards that.
    if (j.pitch) this.owed = Math.min(0.16, this.owed + j.pitch * 0.72);
    const back = this.owed * (1 - Math.exp(-dt * 9));
    this.owed = Math.max(0, this.owed - back - Math.max(0, i.dy) * 0.0021);
    w.jolt(j.pitch - back, j.yaw);
    this.pressed ||= i.pressed('Mouse0', 'KeyZ');
    if (i.pressed('KeyR')) f.startReload();
    return true;
  }

  /** After the camera has settled. */
  update(dt: number, time: number, i: Input, w: Walker, cam: THREE.Vector3, camQuat: THREE.Quaternion, free: boolean) {
    if (w.pose.cut) this.first ??= new FirstArms(this.world);
    const f = this.fight, a = this.android, F = this.first, p: AndroidPose = w.pose;
    this.hit = Math.max(0, this.hit - dt * (this.hitDown ? 2.6 : 5)); this.hitFor += dt;
    if (this.hit === 0) this.hitDown = false;
    if (this.lately && (this.lately.t -= dt) < 0) this.lately = null;
    for (const b of this.blows) b.k -= dt * 0.9;
    this.blows = this.blows.filter((b) => b.k > 0);
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    this.walker = w;
    const suit = this.purse().suit;
    this.kit.plates = shieldRoom(suit) + this.padding; w.tank = jetTank(suit);
    this.shake *= Math.exp(-dt * 7);
    w.ready += ((this.drawn || p.cut ? 1 : 0) - w.ready) * Math.min(1, dt * 9);
    if (f) {
      this.ground?.follow(w.world(V()));
      const s = this.saw;
      f.toLocal(cam, s.eye);
      f.dirToLocal(s.look.set(0, 0, -1).applyQuaternion(camQuat).clone(), s.look);
      f.toLocal(w.world(V()), s.feet);
      p.wet = p.swim && wetArm(this.kit.current); f.wet = p.swim && w.under > 0;
      const on = this.drawn && free && (!p.swim || p.wet);
      // Time is only slow for whoever is being shot at.
      this.stop -= dt; this.slow -= dt;
      const pace = this.stop > 0 ? 0.06 : this.slow > 0 ? 0.28 + 0.72 * Math.max(0, 1 - this.slow / 0.5) : 1;
      f.update(dt * pace, { ...s, trigger: on && i.held('Mouse0', 'KeyZ'), pressed: on && this.pressed, aim: on && (i.held('Mouse2') || (!p.swim && i.held('KeyC'))), reload: false, moving: p.speed > 0.6, sprint: p.speed > 6, busy: !on });
      this.pressed = false;
    }
    w.aiming = f && this.drawn ? f.ads : 0;
    p.armed = this.drawn;
    p.aim = f?.ads ?? 0;
    p.kick = f?.kick ?? 0;
    p.reload = f?.reload ?? 0;
    p.pitch = w.lookPitch;
    this.drum = (this.drum + dt * 9 * (f?.spin ?? 0)) % 1;
    p.drum = this.drum;
    p.full = f?.arm ? (f.arm.way === 'rail' ? 0.15 + 0.85 * f.charge : this.kit.rounds() / f.arm.mag) : 1;
    const T = f?.munitions.things;
    this.audio.whirr(this.drawn ? f?.spin ?? 0 : 0, this.drawn ? f?.charge ?? 0 : 0, T ? T.reduce((n, t) => n + (t.kind === 'fire' ? 0.2 : t.kind === 'flame' ? 0.04 : 0), 0) : 0);
    a.hold(this.drawn ? this.kit.current : null);
    a.update(dt, time, p);
    if (F) {
      F.visible = !w.outside && (this.drawn || !!p.cut);
      F.hold(this.drawn ? this.kit.current : null);
      F.update(dt, p, camQuat);
    }
    this.others?.point(this.drawn && free ? w.world(V()) : null, AIM.set(0, 0, -1).applyQuaternion(camQuat));
    if (!f) {
      // Nobody is shooting: the shield sees to itself.
      const k = this.kit;
      if ((k.quiet += dt) > FRAME.rest) { k.shield = Math.min(k.room, k.shield + FRAME.regain * dt); k.hull = Math.min(FRAME.hull, Math.max(k.hull, Math.min(FRAME.hull * 0.35, k.hull + FRAME.mend * dt))); }
      return;
    }
    const m = V(), first = !!F?.visible;
    f.hasMuzzle = this.drawn && (first ? (F!.muzzle(m), F!.ready) : a.visible && a.muzzle(m));
    f.scoped = first && F!.scoped > 0.5;
    if (f.hasMuzzle) f.toLocal(m.add(cam), f.muzzle);
    f.draw(dt, time, cam);
  }

  /** Where the cutter on the right wrist is, camera at the origin. False if there is nobody to see. */
  wrist(out: THREE.Vector3): boolean {
    if (this.first?.visible && this.first.ready) { this.first.beam(out); return true; }
    if (!this.android.visible) return false;
    out.setFromMatrixPosition(this.android.wrist.tip.matrixWorld);
    return true;
  }

  get scoped() { return !!this.first?.visible && this.first.scoped > 0.5; }
  /** For the display. */
  get status() {
    const k = this.kit, a = k.current ? SMALL_ARM[k.current] : SMALL_ARMS[0]!;
    return { name: a.name, rounds: k.rounds(), mag: a.mag };
  }
  mark(): Guard | null { return this.fight?.marked ?? null; }
  /** Shield and hull of whoever is in the sights, or was until a moment ago: 0 to 1. Null for nobody, and for those with nothing left to lose. */
  sized(): { shield: number; hull: number } | null {
    const g = this.mark() ?? this.lately?.g;
    return g && g.state !== 'down' && g.state !== 'surrender' && g.state !== 'calm' ? { shield: g.shieldMax ? g.shield / g.shieldMax : 0, hull: Math.max(0, g.hull / g.hullMax) } : null;
  }
  /** Something hurt, and it came from `dir`, footing axes. */
  struck(dir: THREE.Vector3, damage: number) {
    if (dir.lengthSq() < 1e-6 || damage <= 0) return;
    const d = dir.clone().normalize(), old = this.blows.find((b) => b.dir.dot(d) > 0.9), shield = this.kit.shield > 0;
    if (old) { old.dir.copy(d); old.k = 1; old.shield = shield; } else { this.blows.unshift({ dir: d, k: 1, shield }); this.blows.length = Math.min(4, this.blows.length); }
  }
  /** The same, as degrees round the crosshair: 0 is in front, 90 on the right. */
  from(cam: THREE.Quaternion, on: THREE.Quaternion): { deg: number; k: number; shield: boolean }[] {
    if (!this.blows.length) return [];
    const q = on.clone().invert().multiply(cam), f = V().set(0, 0, -1).applyQuaternion(q), r = V().set(1, 0, 0).applyQuaternion(q), u = V().copy(r).cross(f);
    // Looking down, what is in front is at the top of the picture.
    return this.blows.map((b) => ({ deg: (Math.atan2(b.dir.dot(r), b.dir.dot(f) + b.dir.dot(u)) * 180) / Math.PI, k: b.k, shield: b.shield }));
  }
}
