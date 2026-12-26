import * as THREE from 'three';
import type { Android, AndroidPose } from '../render/android';
import { FirstArms } from '../render/android-first';
import { FightScene } from '../render/guards';
import type { World } from '../render/world';
import { SMALL_ARM, SMALL_ARMS, type ArmId } from '../universe/smallarms';
import type { Audio } from './audio';
import { Firefight, GroundArena, Kit, type Guard, type HitKind } from './firefight';
import type { Input } from './input';
import type { Purse } from './dealings';
import type { Walker } from './walker';

const V = () => new THREE.Vector3();

/** Whatever is in Claude's hands, and whichever fight it is being used in. */
export class Armed {
  readonly kit: Kit;
  drawn = false;
  /** The fight on board somebody's ship, or none. Out of doors there is one with nobody in it. */
  fight: Firefight | null = null;
  /** Fades: a hit on somebody, and one taken. */
  hit = 0;
  hitKind: HitKind = 'body';
  hurt = 0;
  onFire: () => void = () => {};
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
      this.audio.arm(arm, mine ? 1 : near(pos), mine);
      if (mine) this.onFire();
    };
    f.onHit = (kind, killed) => {
      if (kind === 'wall') return;
      this.hit = 1;
      this.hitKind = kind;
      this.audio.strike(killed);
    };
    f.onHurt = () => {
      this.hurt = Math.min(1, this.hurt + 0.5);
      this.audio.hit(this.kit.shield > 0);
    };
    f.onReload = () => this.audio.reload();
    f.onDry = () => this.audio.dry();
    f.onBlast = (pos) => this.audio.boom(20, near(pos));
  }

  draw(on: boolean, w: Walker | null) {
    if (on === this.drawn || (on && !w)) return;
    this.drawn = on;
    if (!on) return this.audio.blip();
    if (!this.kit.current) this.kit.current = this.kit.owned[0]!;
    this.audio.reload();
    this.first ??= new FirstArms(this.world);
    if (!this.fight && w!.on.body) {
      this.ground = new GroundArena(w!.on, w!.world(V()));
      this.fight = new Firefight(this.ground, { kit: this.kit, guards: [], frame: this.ground, view: new FightScene(this.world, { lit: w!.on.body.lit, max: 1 }) });
      this.wire(this.fight);
    }
  }
  /** Puts it away and forgets the fight. */
  drop() {
    this.drawn = false;
    if (this.ground) this.fight?.dispose();
    this.ground = this.fight = null;
    this.hurt = this.hit = 0;
    this.android.hold(null);
    if (this.first) this.first.visible = false;
  }

  /** Keys. `free` is false while something else has the player's attention. Returns true if R was meant for the magazine. */
  keys(i: Input, w: Walker, free: boolean): boolean {
    const f = this.fight;
    if (!this.drawn || !f || !free) return false;
    this.kit.owned.forEach((id, n) => { if (i.pressed(`Digit${n + 1}`, `Numpad${n + 1}`)) this.hold(id); });
    if (i.wheel) { f.cycle(Math.sign(i.wheel)); this.store(); }
    const j = f.takeRecoil();
    w.jolt(j.pitch, j.yaw);
    this.pressed ||= i.pressed('Mouse0', 'KeyZ');
    if (i.pressed('KeyR')) f.startReload();
    return true;
  }

  /** After the camera has settled. */
  update(dt: number, time: number, i: Input, w: Walker, cam: THREE.Vector3, camQuat: THREE.Quaternion, free: boolean) {
    const f = this.fight, a = this.android, F = this.first, p: AndroidPose = w.pose;
    this.hit = Math.max(0, this.hit - dt * 5);
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    w.ready += ((this.drawn ? 1 : 0) - w.ready) * Math.min(1, dt * 9);
    if (f) {
      this.ground?.follow(w.world(V()));
      const s = this.saw;
      f.toLocal(cam, s.eye);
      f.dirToLocal(s.look.set(0, 0, -1).applyQuaternion(camQuat).clone(), s.look);
      f.toLocal(w.world(V()), s.feet);
      const on = this.drawn && free && !p.swim;
      f.update(dt, { ...s, trigger: on && i.held('Mouse0', 'KeyZ'), pressed: on && this.pressed, aim: on && i.held('Mouse2', 'KeyC'), reload: false, moving: p.speed > 0.6, sprint: p.speed > 6, busy: !on });
      this.pressed = false;
    }
    w.aiming = f && this.drawn ? f.ads : 0;
    p.armed = this.drawn;
    p.aim = f?.ads ?? 0;
    p.kick = f?.kick ?? 0;
    p.reload = f?.reload ?? 0;
    p.pitch = w.lookPitch;
    a.hold(this.drawn ? this.kit.current : null);
    a.update(dt, time, p);
    if (F) {
      F.visible = !w.outside && this.drawn;
      F.hold(this.drawn ? this.kit.current : null);
      F.update(dt, p, camQuat);
    }
    if (!f) return;
    const m = V(), first = !!F?.visible;
    f.hasMuzzle = this.drawn && (first ? (F!.muzzle(m), F!.ready) : a.visible && a.muzzle(m));
    f.scoped = first && F!.scoped > 0.5;
    if (f.hasMuzzle) f.toLocal(m.add(cam), f.muzzle);
    f.draw(dt, time, cam);
  }

  get scoped() { return !!this.first?.visible && this.first.scoped > 0.5; }
  /** For the display. */
  get status() {
    const k = this.kit, a = k.current ? SMALL_ARM[k.current] : SMALL_ARMS[0]!;
    return { name: a.name, rounds: k.rounds(), mag: a.mag };
  }
  mark(): Guard | null { return this.fight?.marked ?? null; }
}
