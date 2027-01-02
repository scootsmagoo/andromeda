import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Stuff, type Part } from '../../../render/capital/crowds-stuff';
import type { ClipId } from '../../../render/capital/crowds-bank';
import type { PlanetBody } from '../../../render/planet';
import { WARDS } from '../../../universe/capital';
import type { Kind } from '../../../universe/capital/crowds/plan';
import { properName } from '../../../universe/names';
import { Dial } from '../../../ui/dial';
import type { Act, Ctx, Sight } from '../../field';
import { regardOf } from '../../steads/regard';
import { Voice } from '../insignia/voice';
import type { Reign } from '../reign';
import type { Actor, Flow } from './flow';
import { onSide, type Pave, type Side } from './paving';
import { castOf } from './wardrobe';

export type V3 = THREE.Vector3;
export const V = () => new THREE.Vector3();
/** A stretch of pavement something happens on: `u` metres along it from the middle, `q` out from the houses. */
export class Spot {
  readonly at: V3; readonly w: number; private o = { x: 0, y: 0, z: 0 };
  constructor(readonly P: Pave, readonly S: Side, readonly p: number, private body: PlanetBody) { this.w = S.w; this.at = this.pt(0, S.w / 2); }
  pt(u: number, q: number, out = V()) { onSide(this.S, this.p + u, q, this.o); return out.set(this.o.x, this.o.y, this.o.z).add(this.P.mid); }
  get along() { return this.S.along; } get away() { return this.S.away; }
  stuff(u: number, q: number, parts: readonly Part[], turned = false) { return new Stuff(this.body, this.pt(u, q), turned ? this.away.clone().negate() : this.away, parts); }
}
type Over = Parameters<typeof castOf>[3] extends infer _ ? Parameters<typeof castOf>[4] : never;
/** What all of them have to hand: the crowd, the noises, the bar with a mark on it, and what comes of things. */
export class Kit {
  readonly V: Voice; private dial: Dial | null = null; private bar: { name: string; sub: string; need: number; hits: string; wide: number; speed: number; t: number; z: number; at: V3; end: (ok: boolean) => void } | null = null; private rng = new Rng(77);
  constructor(readonly c: Ctx, readonly flow: Flow, readonly R: Reign, readonly body: PlanetBody) { this.V = new Voice(c.audio); }
  d(p: V3) { return this.c.near.distanceTo(p); }
  /** How loud something there is, here. */ near(p: V3, far: number) { return clamp(1 - this.d(p) / far, 0, 1) ** 1.6; }
  name(seed: number) { return properName(new Rng(seed)); }
  cast(kind: Kind, seed: number, p: V3, face: V3, clip: ClipId, over: Over = {}): Actor | null { const T = this.flow.T; return T ? this.flow.cast(castOf(kind, seed, this.flow.air, T.bank.shapes, over), kind, p, face, clip) : null; }
  /** Goes after the player, so many metres behind. */
  tail(A: Actor, gap = 1.7, pace = 2.3) { const d = this.d(A.p); A.pace = d > 7 ? 3.6 : pace; A.clip = A.goal ? (A.pace > 3 ? 'run' : 'walk') : 'stand'; if (d > gap + 0.5) A.goal = V().copy(A.p).sub(this.c.near).setLength(gap).add(this.c.near); else if (d < gap) { A.goal = null; A.face.copy(this.c.near).sub(A.p).normalize(); } }
  regard(P: Pave | null) { const id = P?.ward ? `ward:${P.ward}` : 'ward:else', name = P?.ward ? WARDS[P.ward].name : 'The streets of Venar Prime'; return regardOf(this.c, { id, name } as never, this.body); }
  /** Something has been done. `pay` and `sway` are worth less each time, `like` is what the street thinks of it. */
  done(P: Pave | null, deed: string, o: { title: string; sub?: string; pay?: number; sway?: number; like?: number; why?: string; bad?: boolean }) {
    this.mine = null; const c = this.c, n = this.R.do(`crowds.${deed}`), pay = o.pay ? Math.max(5, Math.round((o.pay * 1.5) / (1.5 + 0.12 * (n - 1)))) : 0; if (pay) { c.deals.earn(pay); c.audio.coin(); } else if (!o.bad) c.audio.confirm(); if (o.like) this.regard(P).add(o.like / (1 + 0.1 * (n - 1))); if (o.sway && P?.ward) this.R.sway(P.ward, o.sway / (1 + 0.35 * (n - 1)), o.why); c.say(o.title, [o.sub, pay ? `+${pay} cr` : ''].filter(Boolean).join('. '), o.bad);
  }
  /** What the player has a hand in just now: strangers with something to say wait until it is over. */ mine: Hap | null = null; since = 0;
  ask(name: string, title: string, line: string, opts: readonly (readonly [label: string, note: string, pick: () => void, off?: string])[], bye = 'Nothing. Good day') { const T = this.c.talk; T.open({ name, title, line, options: [...opts.map(([label, note, pick, off]) => ({ label, note: note || undefined, off, pick: () => { T.close(); pick(); } })), { label: bye, pick: () => T.close() }] }); }
  /** A mark that runs to and fro, and E when it is in the light: so many times out of a few more. */
  play(name: string, sub: string, at: V3, need: number, end: (ok: boolean) => void, wide = 0.2, speed = 0.75) { this.bar = { name, sub, need, hits: '', wide, speed, t: 0, z: this.rng.range(0.15, 0.65), at, end }; }
  get playing() { return !!this.bar; }
  private mark() { const b = this.bar!; const k = (b.t * b.speed) % 2; return k < 1 ? k : 2 - k; }
  hit() { const b = this.bar; if (!b) return; const m = this.mark(), ok = m > b.z - 0.015 && m < b.z + b.wide + 0.015; b.hits += ok ? 'y' : 'n'; if (ok) this.c.audio.rap('metal', 1, 0.5); else this.c.audio.deny(); b.z = this.rng.range(0.08, 0.9 - b.wide); const y = b.hits.split('y').length - 1, n = b.hits.length - y; if (y >= b.need || n > 2) this.stop(y >= b.need); }
  private stop(ok: boolean) { const b = this.bar; this.bar = null; this.dial?.hide(); b?.end(ok); }
  acts(): Act[] { const b = this.bar; return b ? [{ key: 'crowds:now', pos: this.c.near.clone(), reach: 9, label: 'Now', first: true, do: () => this.hit() }] : []; }
  update(dt: number) { const b = this.bar; if (!b) return; b.t += dt; if (!this.c.feet || this.d(b.at) > 4.5) { this.stop(false); return; } (this.dial ??= new Dial()).show({ name: b.name, sub: b.sub, at: this.mark(), zone: [b.z, b.z + b.wide], marks: b.hits + '.'.repeat(Math.max(0, b.need - (b.hits.split('y').length - 1))) }); }
  dispose() { this.bar = null; this.dial?.dispose(); this.V.dispose(); }
}
/** Something going on in the street. */
export abstract class Hap {
  over = false; t = 0; readonly who: Actor[] = []; readonly things: Stuff[] = []; private zones: object[] = []; /** What the name over it says once one is close, if it is to be helped along. */ hint: string | null = null;
  constructor(readonly K: Kit, readonly S: Spot, readonly id: string, readonly seed: number) {}
  get c() { return this.K.c; } get P() { return this.S.P; }
  /** Where it is now. */ get at(): V3 { return this.S.at; }
  protected zone(u: number, q: number, r: number) { const z = this.K.flow.zone(this.S.pt(u, q), r); this.zones.push(z); return z as { at: V3; r: number }; }
  protected put(kind: Kind, u: number, q: number, clip: ClipId, face: 'in' | 'out' | 'on' | 'back' | V3 = 'out', over: Over = {}): Actor { const S = this.S, f = face === 'out' ? S.away.clone() : face === 'in' ? S.away.clone().negate() : face === 'on' ? S.along.clone() : face === 'back' ? S.along.clone().negate() : face, A = this.K.cast(kind, this.seed + this.who.length * 7919, S.pt(u, q), f, clip, over); if (!A) throw NOBODY; this.who.push(A); return A; }
  protected look(A: Actor, p: V3) { A.face.copy(p).sub(A.p).normalize(); }
  protected thing(u: number, q: number, parts: readonly Part[], solid = 0) { const s = this.S.stuff(u, q, parts); s.solid = solid; this.things.push(s); return s; }
  protected act(key: string, pos: V3, label: string, go: () => void, o: Partial<Act> = {}): Act { return { key: `crowds:${this.id}:${key}`, pos, reach: 2.7, label, first: true, do: () => { this.K.mine = this; this.K.since = this.t; go(); }, ...o }; }
  protected says(A: Actor, name: string, ...lines: string[]) { let n = 0; A.line = () => ({ name, line: lines[n++ % lines.length]! }); }
  abstract step(dt: number): void;
  acts(_feet: V3): Act[] { return []; }
  sights(_feet: V3): Sight[] { return []; }
  prompts(): [string, string][] { return []; }
  /** Everybody goes home. Those on a pavement become part of the crowd again. */
  end() { this.over = true; for (const z of this.zones) this.K.flow.unzone(z); for (const A of this.who) if (!A.down) this.K.flow.mingle(A); for (const s of this.things) s.dispose(); this.who.length = this.things.length = this.zones.length = 0; }
}
export const NOBODY = new Error('nobody left to play the part');
