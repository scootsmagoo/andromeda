import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import type { Footing } from './footing';

/**
 * How a few people walk about with one android: no drawing in here. Everything is in the footing's own axes.
 * People only ever move the way they face, so whatever else goes wrong, nobody moonwalks.
 */

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** Body width, the fastest anybody runs, metres after which nobody pretends to be catching up, and between breadcrumbs. */
const WIDE = 0.32, SPRINT = 11, LOST = 40, CRUMB = 0.7, CRUMBS = 90;

export interface Soul {
  id: string; pos: V3; face: V3;
  /** Metres a second along `face`, and what the legs should show for it. */
  speed: number; gait: number; gaitWas: number;
  /** 0 standing to 1 on a chair. */
  sit: number;
  /** Whether they are anywhere yet. */
  live: boolean;
  job: 'follow' | 'post'; post: { pos: V3; face: V3; sit: boolean };
  /** `slot` walks alongside, `trail` walks behind, `spot` goes to stand somewhere, `rest` has arrived. */
  mode: 'slot' | 'trail' | 'spot' | 'rest';
  goal: V3; side: number; next: number; brain: number; patience: number; tries: number; turning: boolean;
  dodge: number; aside: V3; mark: V3; markT: number; stuck: number; /** Seconds of walking into something. */ snag: number; wants: number; warps: number;
}

export class Troupe {
  readonly souls: Soul[];
  private trail: V3[] = [];
  /** Number of the oldest crumb still there. */
  private base = 0;
  private me = V();
  private was = V();
  private vel = V();
  private way = V();
  private gaze = V().set(0, 0, 1);
  private cam = V();
  private pace = 0;
  private still = 0;
  private landed = false;
  private begun = false;

  constructor(private on: Footing, ids: readonly string[], private hidden: ReadonlySet<string> = new Set()) {
    this.souls = ids.map((id, i) => ({
      id, pos: V(), face: V().set(0, 0, 1), speed: 0, gait: 0, gaitWas: 0, sit: 0, live: false, job: 'follow', post: { pos: V(), face: V().set(0, 0, 1), sit: false },
      mode: 'rest', goal: V(), side: i % 2 ? 1 : -1, next: -1, brain: i * 0.07, patience: 0, tries: 0, turning: false, dodge: 0, aside: V(), mark: V(), markT: 0, stuck: 0, snag: 0, wants: 0, warps: 0,
    }));
  }
  private who(id: string) { return this.souls.find((s) => s.id === id); }

  follow(id: string) {
    const s = this.who(id);
    if (!s || s.job === 'follow') return;
    s.job = 'follow';
    this.fresh(s);
  }
  post(id: string, pos: V3, face: V3, sit = false) {
    const s = this.who(id);
    if (!s) return;
    if (s.job === 'post' && s.post.pos.distanceToSquared(pos) > 0.01) s.sit = 0;
    s.job = 'post';
    s.post = { pos: pos.clone(), face: this.level(V().copy(face), pos), sit };
    this.fresh(s);
    if (!s.live || s.pos.distanceTo(pos) > 14) this.toPost(s);
  }
  place(id: string, pos: V3, face?: V3) {
    const s = this.who(id);
    if (s) this.put(s, pos, face);
  }
  private put(s: Soul, pos: V3, face?: V3) {
    s.pos.copy(pos);
    const f = this.ground(s.pos);
    // Whoever asks may be pointing at the air over somebody's head.
    if (f !== null && this.on.height(s.pos) - f < 3 && f - this.on.height(s.pos) < 1.5) this.on.setHeight(s.pos, f);
    this.level(face ? s.face.copy(face) : s.face, s.pos);
    s.live = true;
    s.speed = s.gait = s.sit = 0;
    this.fresh(s);
  }
  private toPost(s: Soul) {
    this.put(s, s.post.pos, s.post.face);
    if (!s.post.sit) return;
    s.pos.copy(s.post.pos);
    s.sit = 1;
  }
  private fresh(s: Soul) { s.next = -1; s.snag = s.stuck = s.markT = s.brain = s.dodge = s.patience = 0; s.mode = 'rest'; s.mark.copy(s.pos); }

  // ---- what the ground is like

  /** Flattens a direction against the ground at a point. */
  private level(d: V3, p: V3) {
    const up = this.on.up(p, u0);
    d.addScaledVector(up, -d.dot(up));
    if (d.lengthSq() < 1e-8) d.set(up.y, up.z, up.x).addScaledVector(up, -d.dot(up));
    return d.normalize();
  }
  /** Height of the floor, or null where there is none or it is under water. */
  private ground(p: V3): number | null { const f = this.on.floor(p); return f > -Infinity && f >= this.on.sea ? f : null; }
  private free(p: V3, r = WIDE) { this.on.collide(t0.copy(p), r); return t0.distanceToSquared(p) < 4e-4; }
  /** Whether one can walk straight from one point to another. */
  private clear(a: V3, b: V3): boolean {
    const d = a.distanceTo(b), n = Math.max(1, Math.ceil(d / 0.35)), every = this.on.body ? 4 : 1;
    if (d > 32) return false;
    let h = this.on.height(a), last = 0;
    for (let i = 1; i <= n; i++) {
      t1.copy(a).lerp(b, i / n);
      this.on.setHeight(t1, h);
      if (i % every === 0 || i === n) {
        const f = this.ground(t1);
        if (f === null || Math.abs(f - h) > 0.6 + (this.on.body ? ((i - last) * d) / n * 1.6 : 0)) return false;
        this.on.setHeight(t1, (h = f));
        last = i;
      }
      if (!this.free(t1)) return false;
    }
    return Math.abs(h - this.on.height(b)) < 1;
  }
  /** Doorways and gaps between crates: fine to walk through, rude to stand in. */
  private narrow(p: V3): boolean {
    const up = this.on.up(p, u1);
    a1.copy(this.gaze);
    this.level(a1, p);
    for (let k = 0; k < 4; k++) {
      if (k) a1.applyAxisAngle(up, Math.PI / 4);
      if (!this.free(b1.copy(p).addScaledVector(a1, 0.8), 0.1) && !this.free(b1.copy(p).addScaledVector(a1, -0.8), 0.1)) return true;
    }
    return false;
  }
  /** Between the camera and Claude, or right in front of either. */
  private inShot(p: V3, slack = 0): boolean {
    const up = this.on.up(this.me, u1), body = a1.copy(p).addScaledVector(up, 1.1), head = b1.copy(this.me).addScaledVector(up, 1.4);
    const line = c1.copy(head).sub(this.cam), l = line.length();
    if (l > 0.9 && l < 9) {
      const t = clamp(d1.copy(body).sub(this.cam).dot(line) / (l * l), 0, 1), off = d1.copy(this.cam).addScaledVector(line, t).sub(body);
      off.addScaledVector(up, -off.dot(up) * 0.75);
      if (off.length() < 0.8 + slack) return true;
    }
    const rel = d1.copy(p).sub(this.me), f = rel.dot(this.gaze);
    return f > 0.2 && f < 3.4 && rel.addScaledVector(this.gaze, -f).addScaledVector(up, -rel.dot(up)).length() < 0.8 + slack;
  }
  private poor(p: V3, s: Soul, slack = 0): boolean {
    const d = p.distanceTo(this.me);
    return d < 1.05 + slack || d > 4.8 - slack || this.inShot(p, slack) || this.souls.some((o) => o !== s && this.around(o) && (o.mode === 'spot' ? o.goal : o.pos).distanceTo(p) < 1 + slack) || this.narrow(p);
  }
  private around(o: Soul) { return o.live && !this.hidden.has(o.id); }
  /** Out of the corner of nobody's eye: behind the camera, or behind something solid. */
  private unseen(p: V3): boolean {
    const up = this.on.up(p, u1), head = a1.copy(p).addScaledVector(up, 1.2), v = b1.copy(head).sub(this.cam), l = v.length();
    if (l < 1.2) return false;
    if (v.dot(this.gaze) / l < 0.38) return true;
    const n = Math.min(40, Math.ceil(l / 0.5));
    for (let i = 1; i < n; i++) if (this.on.blocked(c1.copy(this.cam).addScaledVector(v, i / n))) return true;
    return false;
  }

  // ---- every frame

  update(dt: number, player: V3, facing: V3, cam: V3) {
    dt = Math.min(dt, 0.1);
    this.cam.copy(cam);
    this.me.copy(player);
    this.level(this.gaze.copy(facing), player);
    if (!this.begun) { this.was.copy(player); this.way.copy(this.gaze); this.begun = true; }
    if (dt < 1e-5) return;
    const up = this.on.up(player, up0), step = t0.copy(player).sub(this.was), jump = step.length();
    const f = this.on.floor(player), high = this.on.height(player) - f;
    this.landed = f > -Infinity && f >= this.on.sea && high < 0.7;
    // Lifts, shuttles and other ways of being elsewhere at once.
    if (jump > 3) { this.cut(); step.set(0, 0, 0); }
    step.addScaledVector(up, -step.dot(up)).divideScalar(dt);
    this.vel.lerp(step, damp(12, dt));
    this.was.copy(player);
    this.pace = this.vel.length();
    this.still = this.pace < 0.5 ? this.still + dt : 0;
    if (this.pace > 0.8) this.way.lerp(t0.copy(this.vel).divideScalar(this.pace), damp(3, dt));
    this.level(this.way, player);
    const last = this.trail[this.trail.length - 1];
    if (this.landed && (!last || last.distanceTo(player) > CRUMB)) {
      if (last && last.distanceTo(player) > 4) this.cut();
      this.trail.push(player.clone());
      if (this.trail.length > CRUMBS) { this.trail.shift(); this.base++; }
    }
    const n = Math.ceil(dt / 0.034);
    this.souls.forEach((s, i) => {
      if (this.hidden.has(s.id)) return;
      if (!s.live && !this.arrive(s, i, dt)) return;
      for (let k = 0; k < n; k++) this.live(s, i, dt / n);
    });
  }
  private cut() { this.base += this.trail.length; this.trail.length = 0; }

  /** First time out of the ship: beside Claude, or wherever there is room. */
  private arrive(s: Soul, i: number, dt: number): boolean {
    if (!this.landed) return false;
    s.patience += dt;
    const up = this.on.up(this.me, V());
    for (const r of [2, 2.8, 1.4]) for (let k = 0; k < 8; k++) {
      // From just behind one shoulder round to the front, which is the last resort.
      const p = V().copy(this.gaze).applyAxisAngle(up, Math.PI + s.side * (0.9 - k * 0.5)).multiplyScalar(r).add(this.me);
      if (!this.clear(this.me, p) || this.souls.some((o) => o !== s && this.around(o) && o.pos.distanceTo(p) < 0.9) || (s.patience < 0.5 && this.inShot(p))) continue;
      this.put(s, p, this.gaze);
      s.brain = i * 0.07;
      return true;
    }
    return false;
  }

  private live(s: Soul, i: number, dt: number) {
    const on = this.on, up = on.up(s.pos, up0);
    this.level(s.face, s.pos);
    // Up out of the chair before anything else.
    if (s.sit > 0 && (s.job === 'follow' || !s.post.sit)) {
      const was = s.sit;
      s.sit = Math.max(0, s.sit - dt / 0.8);
      s.pos.addScaledVector(s.post.face, 0.75 * (smoothstep(0, 1, was) - smoothstep(0, 1, s.sit)));
      s.gait = 0;
      if (s.sit === 0) this.put(s, s.pos);
      return;
    }
    want.set(0, 0, 0);
    let rate = 7;
    s.brain -= dt;
    if (s.job === 'post') { if (this.duty(s, dt)) return; }
    else {
      if (s.brain <= 0) { s.brain = 0.2; this.decide(s, i); }
      if (this.lost(s)) { this.hop(s); if (!s.live) return; }
      this.wish(s, i);
      rate = this.shoo(s, dt) ? 15 : 7;
    }
    // Round each other.
    if (want.lengthSq() > 0.01) for (const o of this.souls) {
      if (o === s || !this.around(o)) continue;
      const l = t0.copy(s.pos).sub(o.pos).addScaledVector(up, -t0.dot(up)).length();
      if (l < 0.95 && l > 1e-3) want.addScaledVector(t0, ((0.95 - l) / l) * 4).addScaledVector(t0.cross(up), (0.95 - l) * 1.5);
    }
    want.addScaledVector(up, -want.dot(up));
    // In a hurry only as far as there is one.
    const v = Math.min(want.length(), clamp(Math.max(this.pace * 1.3 + 1, s.pos.distanceTo(this.me) * 0.8), 2.4, SPRINT));
    s.wants = v;
    let spin = 0, go = 0;
    if (v > 0.12) {
      const off = this.angle(s.face, t0.copy(want).normalize(), up);
      spin = clamp(off * damp(rate, dt), -9 * dt, 9 * dt);
      s.face.applyAxisAngle(up, spin);
      // Nobody sets off before they have come about.
      go = v * smoothstep(0.25, 0.92, Math.cos(off - spin));
      s.turning = false;
    } else if (s.speed < 0.3) spin = this.regard(s, up, dt);
    s.speed += (go - s.speed) * damp(go > s.speed ? 6 : 10, dt);
    if (s.speed < 0.02) s.speed = 0;
    this.move(s, up, dt);
    // Small steps while turning on the spot.
    s.gait += (Math.max(s.gaitWas, Math.min(0.45, (Math.abs(spin) / dt) * 0.3)) - s.gait) * damp(14, dt);
    if (s.gait < 0.03) s.gait = 0;
    s.markT += dt;
    if (s.markT < 1) return;
    s.stuck = s.wants > 0.7 && s.pos.distanceTo(s.mark) < 0.3 ? s.stuck + s.markT : Math.max(0, s.stuck - s.markT * 2);
    s.markT = 0;
    s.mark.copy(s.pos);
  }
  /** Signed angle from one level direction to another. By angle, because blending two opposite directions goes nowhere. */
  private angle(a: V3, b: V3, up: V3) { return Math.atan2(t1.copy(a).cross(b).dot(up), a.dot(b)); }

  private move(s: Soul, up: V3, dt: number) {
    s.gaitWas = 0;
    if (s.speed <= 0) return;
    const p = a0.copy(s.pos).addScaledVector(s.face, s.speed * dt);
    this.on.collide(p, WIDE);
    const f = this.ground(p), h = this.on.height(s.pos);
    // Edges, shores and drops: not today.
    if (f === null || (!this.on.body && Math.abs(f - h) > 1.2)) { s.speed *= Math.exp(-dt * 20); return; }
    const step = b0.copy(p).sub(s.pos).addScaledVector(up, -b0.dot(up)), l = step.length(), on = step.dot(s.face);
    // Along a wall is a direction like any other: turn to it instead of being scraped.
    s.snag = on < s.speed * dt * 0.75 ? Math.min(0.6, s.snag + dt) : Math.max(0, s.snag - dt * 0.5);
    if (l > 1e-5 && on < l * 0.98) {
      s.face.applyAxisAngle(up, this.angle(s.face, step.divideScalar(l), up) * damp(16, dt)).normalize();
      s.speed = Math.min(s.speed, Math.max(0, on / dt) + 0.7);
    }
    // Small bumps at once, steps and stairs in a stride.
    const rise = f - h;
    this.on.setHeight(p, Math.abs(rise) < 0.12 + (this.on.body ? s.speed * dt * 2 : 0) ? f : h + rise * damp(16, dt));
    s.pos.copy(p);
    s.gaitWas = Math.max(0, on / dt);
  }

  /** Standing about: a look at Claude if he is near, and has stopped. Returns how far they turned. */
  private regard(s: Soul, up: V3, dt: number): number {
    const to = t0.copy(this.me).sub(s.pos);
    this.level(to, s.pos);
    let off = 0;
    if (s.job === 'post') {
      // Whoever is on duty looks round, but not over their shoulder.
      const near = s.pos.distanceTo(this.me) < 2.8, turn = near ? clamp(this.angle(s.post.face, to, up), -1.25, 1.25) : 0;
      off = this.angle(s.face, t0.copy(s.post.face).applyAxisAngle(up, turn), up);
    } else if (this.still > 0.3 && s.pos.distanceTo(this.me) < 6) off = this.angle(s.face, to, up);
    if (Math.abs(off) > 0.45) s.turning = true;
    if (Math.abs(off) < 0.06) s.turning = false;
    if (!s.turning) return 0;
    const spin = clamp(off * damp(5, dt), -3.2 * dt, 3.2 * dt);
    s.face.applyAxisAngle(up, spin);
    return spin;
  }

  // ---- at a post

  /** True if there is nothing more to do with their legs this step. */
  private duty(s: Soul, dt: number): boolean {
    const P = s.post, up = this.on.up(s.pos, u2);
    if (P.sit && s.sit > 0) {
      if (s.sit < 1) {
        const was = smoothstep(0, 1, s.sit);
        s.sit = Math.min(1, s.sit + dt / 0.9);
        const k = smoothstep(0, 1, s.sit);
        s.pos.lerp(P.pos, was >= 1 ? 1 : (k - was) / (1 - was));
      } else s.pos.copy(P.pos);
      s.gait = s.speed = 0;
      return true;
    }
    // A chair is approached from the front, and sat down on backwards like everybody does.
    const goal = P.sit ? b0.copy(P.pos).addScaledVector(P.face, 0.75) : b0.copy(P.pos), to = want.copy(goal).sub(s.pos);
    to.addScaledVector(up, -to.dot(up));
    const d = to.length(), close = d < (s.mode === 'rest' ? 0.45 : 0.16);
    if (!close) {
      s.mode = 'spot';
      to.multiplyScalar(Math.min(1.7, d * 2.2 + 0.2) / d);
      if (s.stuck > 2) this.toPost(s);
      return false;
    }
    s.mode = 'rest';
    to.set(0, 0, 0);
    if (P.sit && s.speed < 0.2 && Math.abs(this.angle(s.face, P.face, up)) < 0.5) { s.face.copy(P.face); s.sit = 1e-3; }
    return false;
  }

  // ---- following

  /** Somebody who is not going to make it on foot. */
  private lost(s: Soul) { return this.landed && (s.pos.distanceTo(this.me) > LOST || s.stuck > 2.5); }

  private slot(i: number, side: number, out: V3): V3 {
    const row = i >> 1, up = this.on.up(this.me, u2), right = c0.copy(this.way).cross(up);
    // The first two at the shoulders, the rest behind the camera.
    return out.copy(this.me).addScaledVector(this.way, row ? -3.6 - row * 1.3 : -0.65).addScaledVector(right, side * (row ? 1 : 1.85));
  }
  private newest() { return this.base + this.trail.length - 1; }
  private crumb(n: number) { return this.trail[n - this.base]; }

  private decide(s: Soul, i: number) {
    const d = s.pos.distanceTo(this.me);
    s.patience -= 0.2;
    if (this.still === 0) s.tries = 0;
    if (this.still > 0.35 && this.landed && d < 6 && (s.mode === 'rest' || s.mode === 'spot' || d < 4.5)) {
      if (s.mode === 'spot') { if (s.pos.distanceTo(s.goal) > 0.3 && s.stuck < 1.5) return; s.mode = 'rest'; s.stuck = 0; }
      const bad = this.poor(s.pos, s);
      // Two tries, and then it is as good a place as any.
      if (!bad || s.patience > 0 || s.tries > 1) { s.mode = 'rest'; return; }
      if (this.pitch(s, i)) { s.tries++; s.mode = 'spot'; s.patience = 0; return; }
      s.patience = 1.5;
      s.mode = 'rest';
      return;
    }
    // Resting until Claude has actually gone somewhere: nobody jumps up for one step.
    if (s.mode === 'rest' && d < 3.2 && !this.inShot(s.pos) && this.pace < 1.2) return;
    // Up in the air or in the water: wait and see where that comes down.
    if (!this.landed && d < LOST && (!this.trail.length || s.next > this.newest())) { s.mode = 'rest'; return; }
    if (this.landed && d < 20) for (const side of [s.side, -s.side]) {
      if (side !== s.side && this.souls.some((o, j) => o !== s && j >> 1 === i >> 1 && this.around(o) && o.side === side && o.mode !== 'trail')) continue;
      this.slot(i, side, g0);
      if (!this.clear(this.me, g0) || !this.clear(s.pos, g0)) continue;
      s.side = side;
      s.mode = 'slot';
      s.next = this.newest();
      return;
    }
    s.mode = 'trail';
    if (s.next < this.base) {
      // Picks the scent up at the nearest crumb that can be walked to.
      let best = Infinity;
      s.next = this.newest() + 1;
      for (let k = 0; k < this.trail.length; k += 2) {
        const e = this.trail[k]!.distanceTo(s.pos);
        if (e < best && e < 12 && this.clear(s.pos, this.trail[k]!)) { best = e; s.next = this.base + k; }
      }
    }
    // Corners are cut, where they can be.
    if (this.landed && this.clear(s.pos, this.me)) { s.next = this.newest() + 1; return; }
    const from = Math.max(s.next, this.base), to = this.newest(), hop = Math.max(1, Math.ceil((to - from) / 5));
    for (let n = to; n > from; n -= hop) if (this.clear(s.pos, this.crumb(n)!)) { s.next = n; s.snag = 0; return; }
    // Caught on a corner: back to the last crumb there is a straight way to.
    if (s.snag > 0.12) for (let n = s.next; n >= this.base; n--) { const c = this.crumb(n); if (c && this.clear(s.pos, c)) { s.next = n; s.snag = 0; return; } }
  }

  /** A good place to stand about near Claude. */
  private pitch(s: Soul, i: number): boolean {
    const up = this.on.up(this.me, V());
    let best = Infinity;
    const attempt = (p: V3, extra: number) => {
      const c = p.distanceTo(s.pos) + extra;
      if (c >= best || p.distanceTo(s.pos) < 0.3) return;
      const f = this.ground(p);
      if (f === null) return;
      this.on.setHeight(p, f);
      if (this.poor(p, s, 0.2) || !this.clear(s.pos, p)) return;
      best = c;
      s.goal.copy(p);
    };
    attempt(this.slot(i, s.side, V()), -1);
    for (const r of [2.1, 3.2]) for (let k = 0; k < 9; k++) {
      const p = V().copy(this.gaze).applyAxisAngle(up, (k / 9) * Math.PI * 2 + 0.3), front = p.dot(this.gaze);
      attempt(p.multiplyScalar(r).add(this.me), Math.max(0, front) * 1.5 + (r > 3 ? 0.6 : 0));
    }
    return best < Infinity;
  }

  /** Which way and how fast, into `want`. */
  private wish(s: Soul, i: number) {
    const d = s.pos.distanceTo(this.me);
    if (s.mode === 'rest') return;
    if (s.mode === 'spot') {
      const l = want.copy(s.goal).sub(s.pos).length();
      if (l < 0.18) { s.mode = 'rest'; want.set(0, 0, 0); } else want.multiplyScalar(Math.min(d > 4 ? 2.4 : 1.6, l * 2 + 0.25) / l);
      return;
    }
    if (s.mode === 'slot') {
      const to = this.slot(i, s.side, want).sub(s.pos), l = to.length();
      if (this.pace < 0.4 && l < 0.35) { want.set(0, 0, 0); return; }
      to.multiplyScalar(this.pace > 0.4 ? 1.5 : Math.min(1.5, 3.2 / l)).addScaledVector(this.vel, 1);
      // Ahead of their place: dawdle until Claude has caught up, but do not turn back for it.
      if (this.pace > 0.8 && to.dot(this.way) < 0.4 && l < 4) want.copy(this.way).multiplyScalar(0.15);
      return;
    }
    let c = this.crumb(s.next);
    while (c && s.pos.distanceTo(c) < 0.55) c = this.crumb(++s.next);
    const gap = this.pace > 0.6 ? 2.3 + i * 1.25 + Math.min(1.4, this.cam.distanceTo(this.me) * 0.3) : 1.9 + i * 1.1, to = want.copy(c ?? this.me).sub(s.pos), l = to.length();
    const left = c ? l + Math.max(0, this.newest() - s.next) * CRUMB : d;
    const v = clamp(this.pace * (d > gap - 0.5 ? 1 : 0.4) + (left - gap) * 1.4, 0, SPRINT);
    if (l < 0.05 || v < 0.15 || (!this.landed && !c)) want.set(0, 0, 0); else to.multiplyScalar(v / l);
  }

  /** Claude is coming through. True while somebody is getting out of the way. */
  private shoo(s: Soul, dt: number): boolean {
    const up = this.on.up(s.pos, u2), rel = b0.copy(s.pos).sub(this.me), tall = Math.abs(rel.dot(up));
    rel.addScaledVector(up, -rel.dot(up));
    const l = rel.length();
    s.dodge -= dt;
    if (tall > 1.2) return false;
    if (s.dodge <= 0 && l < 0.9 + this.pace * 0.16 && l > 1e-3 && this.pace > 0.6 && this.vel.dot(rel) / (l * this.pace) > 0.55) {
      s.aside.copy(this.vel).cross(up).normalize();
      if (s.aside.dot(rel) < 0) s.aside.negate();
      if (!this.clear(s.pos, c0.copy(s.pos).addScaledVector(s.aside, 0.8))) {
        s.aside.negate();
        // No room either way: walk on ahead and look for some.
        if (!this.clear(s.pos, c0.copy(s.pos).addScaledVector(s.aside, 0.8))) s.aside.copy(this.vel).normalize();
      }
      s.dodge = 0.45;
    }
    if (l < 0.42 && l > 1e-3) {
      // Shoulder to shoulder. A nudge, no more.
      t0.copy(s.pos).addScaledVector(rel, (Math.min(0.42 - l, 0.9 * dt)) / l);
      this.on.collide(t0, WIDE);
      if (this.ground(t0) !== null) s.pos.copy(t0);
    }
    if (s.dodge <= 0) return false;
    if (s.mode === 'rest') s.patience = 0;
    want.copy(s.aside).multiplyScalar(Math.max(2.6, Math.min(4.5, this.pace)));
    return true;
  }

  /** Somewhere behind Claude's back, as if they had been there all along. */
  private hop(s: Soul) {
    // Looked into as often as everything else is.
    if (s.brain !== 0.2) return;
    const d = s.pos.distanceTo(this.me);
    if (d < 25 && s.stuck < 8 && !this.unseen(s.pos)) return;
    const up = this.on.up(this.me, V()), fits = (p: V3, known: boolean) => {
      const f = this.ground(p);
      if (f === null || Math.abs(f - this.on.height(this.me)) > 2.5) return false;
      this.on.setHeight(p, f);
      return this.free(p) && this.unseen(p) && !this.souls.some((o) => o !== s && this.around(o) && o.pos.distanceTo(p) < 0.9) && (known || this.clear(this.me, p));
    };
    const go = (p: V3) => {
      this.put(s, p, t0.copy(this.me).sub(p));
      s.warps++;
    };
    for (let k = this.trail.length - 1; k >= 0; k--) {
      const p = this.trail[k]!, e = p.distanceTo(this.me);
      if (e > 14) break;
      if (e > 2.5 && fits(p.clone(), true)) return go(p.clone());
    }
    for (const r of [6, 4, 8.5, 11]) for (const a of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const p = V().copy(this.gaze).applyAxisAngle(up, Math.PI + a).multiplyScalar(r).add(this.me);
      if (fits(p, false)) return go(p);
    }
  }
}

const up0 = V(), want = V(), t0 = V(), t1 = V(), a0 = V(), b0 = V(), c0 = V(), g0 = V(), u0 = V(), u1 = V(), u2 = V(), a1 = V(), b1 = V(), c1 = V(), d1 = V();
