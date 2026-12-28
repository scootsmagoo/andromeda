import * as THREE from 'three';
import { TAU, clamp, damp, saturate } from '../core/math';
import { HOTS } from '../render/lodebed';
import { CutterFx } from '../render/cutterfx';
import { cutCool, cutReach, cutSpeed } from '../universe/bench';
import { el } from '../ui/dom';
import type { Ctx } from './field';
import { workingsIn, type Lode, type Workings } from './workings';

/**
 * The beam on the player's wrist. With no weapon drawn, left mouse on a rock in reach cuts it. A bright seam wanders over the piece
 * being cut: stay on it and the beam eats two or three times as fast, runs cooler, and what comes off holds more. Hold on too long and
 * it has to cool down by itself. There is one of these (the mining layer has it), and it works on any `Workings` where the player is.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Seconds of cutting before it is too hot, off the seam and on it; of rest to cool down; and of penance. */
const RUN = 4.6, RUN_WELL = 10, REST = 1.9, PENANCE = 2.6;
/** How far off the seam still counts, metres. */
const NEAR = 0.34;
const EYE = 1.62;

export class Cutter {
  /** 0 to 1, and seconds left of being too hot to use. */
  heat = 0; stuck = 0;
  /** How long the player has kept to the seam, 0 to 1. */
  flow = 0;
  cutting = false;
  /** What it is on, for the display. */
  mark: { lode: Lode; piece: number; d: number } | null = null;
  readonly fx: CutterFx;
  private seam = { lode: null as Lode | null, piece: -1, at: V(), goal: V(), t: 0, k: 0 };
  private spots: { works: Workings; at: V3; heat: number }[] = [];
  private look = V();
  private next = 0; private rest = 0; private up = 0;
  private ui: { root: HTMLElement; heat: SVGPathElement; left: SVGPathElement; name: HTMLElement; note: HTMLElement } | null = null;

  constructor(private c: Ctx) {
    this.fx = new CutterFx(c.world);
    this.fx.from = (out) => this.c.armed.wrist(out);
  }

  /** Every frame, wherever the player is. */
  update(dt: number, c: Ctx) {
    this.c = c;
    const w = c.walker, suit = c.deals.p.suit, feet = c.feet;
    const T = c.touch, able = !!w && !!feet && c.free && !T.loose.held && !T.busy && !T.seat && !c.armed.drawn && !w.swimming && !w.dazed, held = able && c.input.held('Mouse0', 'KeyZ');
    const reach = cutReach(suit), from = V(), dir = V();
    let hit: { works: Workings; lode: Lode; piece: number; d: number; normal: V3 } | null = null;
    if (able) {
      // Camera and ground as they stood in the last picture: worlds go a long way between that and now.
      const on = w!.on, b = c.world.nearest, turn = b.group.quaternion.clone().invert();
      from.copy(b.group.position).negate().applyQuaternion(turn); dir.copy(c.look).applyQuaternion(turn);
      // A room rides along with the planet, so by way of that.
      if (c.room) { on.toLocal(from.applyQuaternion(b.quat).add(b.pos).clone(), from); dir.applyQuaternion(b.quat).applyQuaternion(on.quat.clone().invert()); }
      dir.normalize(); this.look.copy(dir);
      const chest = on.up(feet!, V()).multiplyScalar(EYE).add(feet!), max = from.distanceTo(chest) + reach;
      for (const works of workingsIn(c.room?.deck ?? null)) { const h = works.ray(from, dir, hit?.d ?? max); if (h && h.d < (hit?.d ?? max) + 1e-6) hit = { works, ...h }; }
      if (hit && V().copy(from).addScaledVector(dir, hit.d).distanceTo(chest) > reach) hit = null;
    }
    this.mark = hit;
    this.stuck = Math.max(0, this.stuck - dt);
    // It takes a rock to start it. Once lit, it burns wherever it is pointed.
    const lit = held && !this.stuck && (this.cutting || !!hit);
    if (lit !== this.cutting) { this.cutting = lit; if (lit) c.audio.cutOn(); this.flow = 0; }
    const at = V(), S = this.seam;
    let well = false;
    if (lit) {
      const end = hit?.d ?? this.ground(from, dir, from.distanceTo(feet!) + reach * 0.8);
      at.copy(from).addScaledVector(dir, end);
      if (hit) {
        this.wander(hit, from, dt);
        well = S.k > 0.5 && at.distanceTo(S.at) < NEAR + 0.012 * hit.d;
        this.flow = clamp(this.flow + (well ? dt / 1.7 : -dt / 0.8), 0, 1);
        const fast = cutSpeed(suit) * (well ? 1.9 + 1.1 * this.flow : 1);
        hit.works.sizzle(hit.lode, at, hit.normal, dt, well);
        if (hit.lode.cut(hit.piece, dt * fast, { extra: this.flow > 0.35 ? 0.4 * this.flow : 0, from: from.clone(), hard: well ? 0.35 : 0.15 })) S.k = 0;
        this.scorch(hit.works, at, dt, well);
      } else this.flow = Math.max(0, this.flow - dt);
      this.heat += dt / ((well ? RUN_WELL : RUN) * cutCool(suit));
      if (this.heat >= 1) { this.heat = 1; this.stuck = PENANCE; this.cutting = false; this.flow = 0; c.audio.cutHot(); }
      c.shake(dt * (well ? 0.5 : 0.35));
      this.rest = 0;
    } else {
      this.rest += dt;
      if (this.rest > 0.15) this.heat = Math.max(0, this.heat - dt / (this.stuck ? PENANCE * 1.05 : REST));
      this.flow = Math.max(0, this.flow - dt * 2);
      S.k = Math.max(0, S.k - dt * 3);
      if (hit && able) this.wander(hit, from, dt, true);
    }
    this.cool(dt);

    // The arm, the beam and the noise of it.
    this.up = this.cutting ? 0.55 : this.stuck > 0 ? this.up : Math.max(0, this.up - dt);
    if (w) { w.pose.cut = this.up > 0 && able ? (this.cutting ? 1 : 0.6) : 0; w.pose.cutHeat = this.heat; w.pose.cutLens = suit.cutter; }
    const F = this.fx;
    F.on += ((this.cutting ? 1 : 0) - F.on) * damp(this.cutting ? 30 : 22, dt);
    F.flow += ((well ? 0.4 + 0.6 * this.flow : 0) - F.flow) * damp(9, dt);
    F.level = suit.cutter;
    if (this.cutting && w) { F.end.copy(at); F.space = c.room ? c.room.deck.group : w.on.body?.group ?? null; }
    if (!w) F.on = 0;
    F.update();
    c.audio.cutter(this.cutting ? 1 : 0, this.cutting && hit ? (well ? 0.55 + 0.45 * this.flow : 0.3) : 0, this.heat);
    this.show(hit, well);
  }

  /** How far along a line the ground is, near enough. */
  private ground(from: V3, dir: V3, max: number) {
    const on = this.c.walker!.on, p = V();
    for (let i = 1; i <= 14; i++) { const t = (max * i) / 14; if (on.blocked(p.copy(from).addScaledVector(dir, t))) return t - max / 28; }
    return max;
  }
  /** The seam keeps to one piece and drifts over the side of it that can be seen. */
  private wander(hit: { works: Workings; lode: Lode; piece: number; d: number }, from: V3, dt: number, idle = false) {
    const S = this.seam, l = hit.lode, bad = S.lode !== l || S.piece < 0 || !!(l.gone & (1 << S.piece));
    const spot = () => { const p = l.form!.pieces[S.piece]!, s = l.slot.size, a = Math.random() * TAU, r = p.r * s * 0.75 * Math.sqrt(Math.random()); return l.mid(S.piece, V()).add(V(Math.cos(a) * r, (Math.random() - 0.5) * (p.hi - p.lo) * s * 0.7, Math.sin(a) * r).applyQuaternion(l.slot.quat)); };
    if (bad) {
      // Whatever is being cut already, or else the one looked at.
      S.lode = l; S.piece = hit.piece; S.k = 0; S.t = 0; S.at.copy(spot()); S.goal.copy(spot());
    }
    S.t -= dt;
    if (S.t <= 0 || S.at.distanceTo(S.goal) < 0.08) { S.goal.copy(spot()); S.t = 1.6 + Math.random() * 1.6; }
    const step = V().copy(S.goal).sub(S.at), len = step.length();
    if (!idle && len > 1e-3) S.at.addScaledVector(step, Math.min(1, ((0.42 + 0.1 * l.spec.tier) * dt) / len));
    // On the face of it, as seen from here.
    const d = V().copy(S.at).sub(from), far = d.length(), h = hit.works.ray(from, d.normalize(), far + 3);
    if (h && h.lode === l && Math.abs(h.d - far) < 1.6) { S.at.copy(from).addScaledVector(d, h.d); if (h.piece !== S.piece && !idle && Math.random() < dt * 2) S.piece = h.piece; }
    else if (!idle) { S.goal.copy(from).addScaledVector(this.look, hit.d); S.at.lerp(S.goal, damp(6, dt)); }
    S.k = Math.min(idle ? 0.35 : 1, S.k + dt * 3.5);
    hit.works.bed.seam(S.at, S.k * (idle ? 0.35 : 1));
  }

  // ---- Melt

  private scorch(works: Workings, at: V3, dt: number, well: boolean) {
    const top = well ? 1.7 : 1.15;
    let s = this.spots[this.next];
    if (!s || s.works !== works || s.at.distanceTo(at) > 0.13) { this.next = (this.next + 1) % HOTS; this.wipe(this.next); s = this.spots[this.next] = { works, at: at.clone(), heat: 0.25 }; }
    s.at.lerp(at, damp(10, dt)); s.heat = Math.min(top, s.heat + dt * 4);
  }
  private wipe(i: number) { const s = this.spots[i]; if (s) s.works.bed.hot(i, s.at, 0); }
  private cool(dt: number) {
    for (let i = 0; i < HOTS; i++) {
      const s = this.spots[i];
      if (!s || s.heat <= 0) continue;
      if (!(this.cutting && i === this.next)) s.heat = Math.max(0, s.heat * Math.exp(-dt * 0.85) - dt * 0.05);
      s.works.bed.hot(i, s.at, s.heat);
    }
    if (this.seam.k <= 0 && this.seam.lode) { this.seam.lode.works.bed.seam(null, 0); this.seam.lode = null; }
  }

  // ---- On the glass

  private show(hit: { lode: Lode; piece: number; d: number } | null, well: boolean) {
    const on = this.cutting || this.stuck > 0 || this.heat > 0.02 || !!hit;
    if (!this.ui?.root.isConnected) {
      if (!on) return;
      const hud = document.querySelector('.hud');
      if (!hud) return;
      const root = el('div', 'cutter');
      root.innerHTML = '<svg viewBox="-34 -34 68 68"><circle class="ring" r="13"/><path class="heat"/><path class="left"/><circle class="dot" r="2"/></svg>';
      const name = el('b'), note = el('small');
      root.append(el('p', '', name, note)); hud.append(root);
      this.ui = { root, heat: root.querySelector('.heat')!, left: root.querySelector('.left')!, name, note };
    }
    const U = this.ui!;
    U.root.classList.toggle('on', on);
    if (!on) return;
    U.root.classList.toggle('seam', well); U.root.classList.toggle('hot', this.stuck > 0 || this.heat > 0.8);
    U.heat.setAttribute('d', arc(25, -0.75 * Math.PI, 1.5 * Math.PI * this.heat));
    const l = hit?.lode;
    U.left.setAttribute('d', l ? arc(19, -0.75 * Math.PI, 1.5 * Math.PI * saturate(l.hp[hit!.piece]! / l.full)) : '');
    set(U.name, l ? l.name : '');
    set(U.note, this.stuck > 0 ? 'Too hot. Give it a moment' : well ? (this.flow > 0.35 ? 'On the seam, and it is giving more' : 'On the seam') : this.cutting ? (l ? 'Follow the bright seam' : '') : l ? 'Hold left mouse to cut' : '');
  }

  dispose() {
    this.fx.dispose();
    this.ui?.root.remove(); this.ui = null;
    this.c.audio.cutter(0, 0, 0);
    const w = this.c.walker;
    if (w) w.pose.cut = 0;
  }
}
const set = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
/** Part of a circle from `a` for `b` radians, clockwise from the top. */
function arc(r: number, a: number, b: number) {
  if (b < 0.02) return '';
  const p = (t: number) => `${(Math.sin(t) * r).toFixed(2)} ${(-Math.cos(t) * r).toFixed(2)}`;
  return `M${p(a)}A${r} ${r} 0 ${b > Math.PI ? 1 : 0} 1 ${p(a + b)}`;
}
