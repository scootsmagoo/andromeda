import * as THREE from 'three';
import { Rng, hash32 } from '../../../../core/rng';
import type { Thing } from '../../../../render/steads/streets-kit';
import { ITEM } from '../../../../universe/items';
import type { Act, Sight } from '../../../field';
import { V } from '../../../places/open';
import { Actor, type Look, type Pose } from './actor';
import { SOON, type Hub } from './hub';
import type { Patch } from './patch';

/** A small thing that happens in a street, told as a script: people who come and go, somebody to be asked, caught, carried for or believed. */
export type Play<T = void> = Generator<void, T, void>;
export interface Tale { id: string; /** Where it happens. Nothing means anywhere. */ in?: readonly string[]; /** Between which hours. */ at?: readonly [number, number]; /** Only as what came of another. */ after?: boolean; run(s: Stage): Play }
export interface Spot { x: number; z: number; a: number }
const tmp = V();
export class Stage {
  readonly cast: Actor[] = []; readonly r: Rng; private play: Play; private acts_: Act[] = []; private things: { m: THREE.Mesh; held: boolean; x: number; z: number }[] = []; over = false; /** The player has a hand in it. */ busy = false; /** And has really begun: answered, lifted or run after something. Before that it lets go of whoever walks on. */ met = false; goal: { title: string; step: string } | null = null; private mark: { x: number; z: number; y: number; label: string } | null = null; dt = 0; time = 0; private hit = -1; readonly me = { x: 0, z: 0, y: 0, d: 0 }; /** From last time. */ readonly w: string; private follow: { a: Actor; gap: number } | null = null; started = false;
  constructor(readonly hub: Hub, readonly P: Patch, readonly spot: Spot, readonly tale: Tale, readonly key: string, w = '') { this.w = w; this.r = new Rng(hash32(P.o.key, tale.id.length, tale.id.charCodeAt(0), tale.id.charCodeAt(2) | 0, Math.floor(hub.day))); this.play = tale.run(this); this.play.next(); }
  get c() { return this.hub.c; }
  get k() { return this.hub.culture; }

  // ---- People and things

  /** A spot across and out from where it happens. */
  at(x: number, z: number): [number, number] { const c = Math.cos(this.spot.a), s = Math.sin(this.spot.a); return [this.spot.x + x * c - z * s, this.spot.z + x * s + z * c]; }
  who(note: string, x: number, z: number, o: Look & { pose?: Pose; name?: string; /** Which spot they look at. */ to?: [number, number] } = {}): Actor {
    const seed = hash32(this.r.seed(), this.cast.length), id = `tale:${this.key}:${this.cast.length}`, a = o.name ? new Actor(this.P, id, o.name, note, seed, o) : Actor.of(this.P, id, note, seed, o), [X, Z] = this.at(x, z), t = o.to ?? [x, z + 1], [tx, tz] = this.at(...t); a.put(X, Z, tx - X, tz - Z); a.pose = o.pose ?? 'stand'; this.cast.push(a); return a;
  }
  thing(k: Thing, x: number, z: number, turn = 0): { m: THREE.Mesh; held: boolean; x: number; z: number } { const [X, Z] = this.at(x, z), m = this.hub.mesh(k, this.r.seed()), t = { m, held: false, x: X, z: Z }; this.things.push(t); this.set(t, X, Z, turn); this.hub.body.group.add(m); return t; }
  set(t: { m: THREE.Mesh; x: number; z: number }, x: number, z: number, turn = 0, up = 0) { t.x = x; t.z = z; this.P.at(x, this.P.high(x, z) + up, z, t.m.position); this.stand(t.m, Math.sin(turn), Math.cos(turn)); }
  private stand(m: THREE.Object3D, fx: number, fz: number) { const f = this.P.way(fx, fz, tmp), u = V().copy(m.position).normalize(), x = V().crossVectors(u, f).normalize(); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, u, V().crossVectors(x, u))); }
  lose(t: { m: THREE.Mesh }) { t.m.removeFromParent(); const i = this.things.indexOf(t as never); if (i >= 0) this.things.splice(i, 1); }
  /** Into the player's hands. */ take(t: { held: boolean }) { for (const q of this.things) q.held = false; t.held = true; this.c.audio.scoop(); }
  drop(t: { m: THREE.Mesh; held: boolean; x: number; z: number }, x = this.me.x, z = this.me.z) { t.held = false; this.set(t, x, z); this.c.audio.rap('wood', 0.7, 0.4); }
  leave(a: Actor, x: number, z: number, speed = 1.5) { a.go(x, z, speed); a.pose = 'stand'; }
  /** The pavement so many metres round from here. */
  round(m: number): [number, number] { const P = this.P; return P.round(P.nearest(this.spot.x, this.spot.z) + m); }

  // ---- What a script says

  *wait(t: number): Play { const e = this.time + t; while (this.time < e) yield; }
  *say(a: Actor, line: string, quick = false): Play { a.toward(this.me.x, this.me.z); if (this.me.d < 45) this.c.shout(a.name, line); yield* this.wait(quick ? 0.9 : 1.3 + line.length * 0.042); }
  *near(a: Actor, r = 12): Play { while (a.dist(this.feet) > r) yield; this.started = true; }
  get feet() { return this.c.feet ?? this.c.near; }
  by(a: Actor) { return Math.hypot(a.x - this.me.x, a.z - this.me.z); }
  /** They want a word. Waits for the player to come and press E; what was said back. */
  *ask(a: Actor, line: string, options: readonly (string | [string, string])[], css?: string): Play<number> {
    let got = -1, open = false; a.mark = 'Talk'; const show = () => { open = true; this.busy = true; a.toward(this.me.x, this.me.z); this.c.talk.open({ name: a.name, title: a.guest.note, line, ...(css ? { css } : {}), options: options.map((o, i) => ({ label: typeof o === 'string' ? o : o[0], ...(typeof o === 'string' ? {} : { note: o[1] }), pick: () => { got = i; open = false; this.c.talk.close(); } })) }); };
    a.meet = show; if (this.by(a) < 3.2 && this.c.free && this.busy) show();
    while (got < 0) { if (open && !this.c.talk.isOpen) open = false; yield; } this.met = true; a.mark = null; a.meet = null; return got;
  }
  /** Waits for E at a spot, held if it takes doing. */
  *hold(label: string, x: number, z: number, secs = 0, step?: string, reach = 2.3): Play { let did = false; if (step) this.step(step, x, z); const pos = this.P.at(x, this.P.high(x, z) + 0.4, z), act: Act = { key: `tale:${this.key}:${label}`, pos, reach, label, first: true, ...(secs ? { hold: secs } : {}), do: () => { did = true; } }; this.acts_.push(act); while (!did) yield; this.met = true; this.acts_.splice(this.acts_.indexOf(act), 1); this.mark = null; this.c.audio.click(0.6); }
  /** Whichever of several spots is used first. */
  *pick(list: readonly { label: string; x: number; z: number; secs?: number }[]): Play<number> { let got = -1; const mine = list.map((q, i): Act => ({ key: `tale:${this.key}:p${i}`, pos: this.P.at(q.x, this.P.high(q.x, q.z) + 0.4, q.z), reach: 2.3, label: q.label, first: true, ...(q.secs ? { hold: q.secs } : {}), do: () => { got = i; } })); this.acts_.push(...mine); while (got < 0) yield; this.met = true; this.acts_ = this.acts_.filter((a) => !mine.includes(a)); this.c.audio.click(0.6); return got; }
  step(step: string, x?: number, z?: number, label = 'Here') { this.busy = true; this.goal = { title: this.goal?.title ?? '', step }; this.mark = x === undefined ? null : { x, z: z!, y: 2, label }; }
  title(t: string) { this.goal = { title: t, step: this.goal?.step ?? '' }; }
  *reach(x: number, z: number, r: number, step: string, secs = Infinity): Play<boolean> { this.step(step, x, z); const e = this.time + secs; while (Math.hypot(this.me.x - x, this.me.z - z) > r) { if (this.time > e) { this.mark = null; return false; } yield; } this.mark = null; return true; }
  *go(a: Actor, x: number, z: number, speed = 1.5): Play { a.go(x, z, speed); while (a.moving) yield; }
  /** They go ahead and look round when the player drops behind. */
  *lead(a: Actor, x: number, z: number, step: string, speed = 1.7): Play { this.met = true; this.step(step); a.go(x, z, speed); while (a.moving) { const d = this.by(a), was = a.pace; a.pace = d > 9 ? 0 : speed; if (d > 9) a.toward(this.me.x, this.me.z); if (was && !a.pace) a.pose = 'wave'; else if (a.pace && a.pose === 'wave') a.pose = 'stand'; this.mark = { x: a.x, z: a.z, y: 2.1, label: a.name }; yield; } this.mark = null; }
  /** The mark sits on somebody for as long as this is called. */ upon(a: Actor) { this.mark = { x: a.x, z: a.z, y: 2.1, label: a.name }; }
  /** They come along behind. */
  behind(a: Actor | null, gap = 2) { this.follow = a ? { a, gap } : null; if (!a) for (const q of this.cast) if (q.moving && q === this.last) q.way.length = 0; this.last = a; }
  private last: Actor | null = null;
  /** Round the block after somebody. True if they were caught: they tire, and corners are hard on them. */
  *chase(a: Actor, secs = 36, top = 5.6): Play<boolean> {
    this.met = true; this.step(`Catch ${a.name}`); let s = this.P.nearest(a.x, a.z), way = 0; const end = this.time + secs, l = this.P.ring; a.pose = 'stand';
    const mine = this.P.nearest(this.me.x, this.me.z); way = ((((s - mine) % l) + l * 1.5) % l) - l / 2 >= 0 ? 1 : -1;
    while (this.time < end) { const d = this.by(a); if (d < 1.9) { a.way.length = 0; this.mark = null; this.c.audio.rap('soft', 1, 0.6); return true; } const tired = 1 - Math.max(0, (this.time - end + secs) / secs - 0.35) * 0.85, v = top * tired * (d > 24 ? 0.55 : 1) * (0.9 + 0.14 * Math.sin(this.time * 1.7)); s += way * v * this.dt; const [x, z] = this.P.round(s + way * 1.5); a.go(x, z, Math.max(1.8, v), true); this.mark = { x: a.x, z: a.z, y: 2.1, label: a.name }; yield; } this.mark = null; return false;
  }
  /** A mark runs along a bar; E while it is in the light. How many of `n` were good. */
  *dial(name: string, sub: string, n: number, speed = 0.8, wide = 0.2): Play<number> {
    let t = 0, ok = 0, marks = ''; const act: Act = { key: `tale:${this.key}:dial`, pos: V(), reach: 9, label: 'Now', first: true, do: () => { this.hit = this.time; } }; this.acts_.push(act); this.hit = -1;
    for (let i = 0; i < n; i++) { const z = this.r.range(0.3, 0.82 - wide); t = 0; for (;;) { act.pos.copy(this.feet); t += this.dt * speed; this.hub.dial.show({ name, sub, at: t, zone: [z, z + wide], marks: marks + '.'.repeat(n - i) }); if (this.hit >= 0 || t > 1) { const good = this.hit >= 0 && t >= z - 0.015 && t <= z + wide + 0.015; this.hit = -1; marks += good ? 'y' : 'n'; if (good) { ok++; this.c.audio.pick(0.5); } else this.c.audio.click(0.5, true); break; } yield; } yield* this.wait(0.25); }
    this.hub.dial.show({ name, sub, marks }); yield* this.wait(0.6); this.hub.dial.hide(); this.acts_.splice(this.acts_.indexOf(act), 1); return ok;
  }
  /** Nearly always the last line of a script. What they think of the player for it, what it pays, and what may come of it some days on. */
  end(o: { title: string; sub: string; regard?: number; pay?: number; item?: [string, number]; later?: [string, number, string?]; bad?: boolean }) {
    const c = this.c; if (o.pay) { c.deals.earn(o.pay); c.audio.coin(); } if (o.item && ITEM[o.item[0]]) c.pack.add(o.item[0], o.item[1]); if (o.regard) this.hub.regard(this.P.hood).add(o.regard);
    const got = [o.sub, o.pay ? `${o.pay > 0 ? '+' : ''}${o.pay} cr` : '', o.item && ITEM[o.item[0]] ? `${ITEM[o.item[0]]!.name}${o.item[1] > 1 ? ` x${o.item[1]}` : ''}` : ''].filter(Boolean).join('. '); c.say(o.title, got, o.bad); if (!o.bad) c.audio.confirm();
    const b = this.hub.bag; if (o.later) b.due.push({ id: o.later[0], at: this.hub.town, day: Math.floor(this.hub.day) + o.later[1], w: o.later[2] ?? '', t: Math.round(c.deals.p.clock + o.later[1] * SOON) }); this.told();
  }
  /** Not to be told again for a good while. */
  told() { const b = this.hub.bag; if (!b.done.includes(this.key)) b.done.push(this.key); mend(b.done, 90); mend(b.due, 14); this.hub.keep(); this.goal = null; this.mark = null; this.busy = false; }
  /** What they say from now on, if spoken to. */
  last_(a: Actor, ...lines: string[]) { let i = 0; a.meet = () => { a.toward(this.me.x, this.me.z); this.c.shout(a.name, lines[i++ % lines.length]!); }; }

  // ---- Each frame

  update(dt: number) {
    this.dt = dt; this.time += dt; const l = this.P.local(this.feet, tmp); this.me.x = l.x; this.me.y = l.y; this.me.z = l.z; this.me.d = Math.hypot(l.x - this.spot.x, l.z - this.spot.z);
    if (!this.over) { const q = this.play.next(); if (q.done) { this.over = true; this.busy = false; this.goal = null; this.mark = null; } }
    const f = this.follow; if (f) { const d = this.by(f.a); if (d > f.gap + 0.6 && (!f.a.moving || d > f.gap + 2)) { const k = (d - f.gap) / d; f.a.go(f.a.x + (this.me.x - f.a.x) * k, f.a.z + (this.me.z - f.a.z) * k, Math.min(6, 1.3 + d * 0.5), true); } }
    if (this.tale.id !== 'game') { let n = false; for (const a of this.acts_) if (a.pos.distanceTo(this.feet) < (a.reach ?? 2.3)) n = true; Actor.hands = n; }
    let q: Actor | null = null; for (const a of this.cast) if (a.mark && this.by(a) < 3.6) q = a; if (q || Actor.asks && this.cast.includes(Actor.asks)) Actor.asks = q;
    for (const a of this.cast) a.step(dt, this.time);
    if (this.things.some((t) => t.held)) {
      // In front of the chest, whichever way the player is turned.
      const u = V().copy(this.feet).normalize(), f = V().copy(this.c.look).applyQuaternion(q4.copy(this.hub.body.quat).invert()); f.addScaledVector(u, -f.dot(u)).normalize(); const side = V().crossVectors(f, u);
      for (const t of this.things) if (t.held) { t.m.position.copy(this.feet).addScaledVector(f, 0.62).addScaledVector(u, 0.78).addScaledVector(side, 0.2); m4.makeBasis(V().crossVectors(u, f), u, f); t.m.quaternion.setFromRotationMatrix(m4); }
    }
  }
  acts() { return this.acts_; }
  sights(out: Sight[]) {
    for (const [i, a] of this.cast.entries()) if (a.mark && this.by(a) < 60) out.push({ key: `tale:${this.key}:a${i}`, pos: V().copy(a.pos).setLength(a.pos.length() + 2.15 * a.guest.look.scale), label: a.name, sub: a.mark, css: '#ffd27a', job: true, edge: this.busy });
    const m = this.mark; if (m) out.push({ key: `tale:${this.key}:m`, pos: this.P.at(m.x, this.P.high(m.x, m.z) + m.y, m.z), label: m.label, css: '#ffd27a', job: true, edge: true });
  }
  dispose() { Actor.hands = false; if (Actor.asks && this.cast.includes(Actor.asks)) Actor.asks = null; this.play.return(undefined as never); for (const t of this.things) t.m.removeFromParent(); this.things.length = 0; this.hub.dial.hide(); if (this.c.talk.isOpen && this.busy) this.c.talk.close(); }
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), mend = (l: unknown[], n: number) => { if (l.length > n) l.splice(0, l.length - n); };
