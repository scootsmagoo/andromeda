import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { HuskDeck, Outdoors } from '../../../render/steads/husk-deck';
import { SKINS } from '../../../render/steads/husk-props';
import { cairn, drawShell, extras, middle, type Shell } from '../../../render/steads/husk-out';
import { Kit, Signs, hullUniforms, livery, type Glints } from '../../../render/stationkit';
import { openMaterial } from '../../../render/openkit';
import { taleOf } from '../../../universe/husk';
import { tellHusk } from '../../../universe/husk-tales';
import { SIZE, solidify, type Prop, type PropKind } from '../../../universe/openplan';
import { SteadPlace, type Act, type Ctx, type Stead, type SteadMaker } from '../kit';
import type { PlanetBody } from '../../../render/planet';
import { HuskRoom, V, type Host } from './room';

type V3 = THREE.Vector3;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), a = V(), b = V();

/** An abandoned base: what can be seen of it from outside, and the way in. */
class Husk extends SteadPlace implements Host {
  readonly told; readonly skin: number; private shell: Shell | null = null; private signs = new Signs(512, 256); private graves: { x: number; z: number; y: number }[] = []; private kit = new Kit(); private relit = false; private blink = 0; private outs: Outdoors;
  constructor(stead: Stead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); const t = taleOf(Number(hash32(body.def.seed ?? 0, body.def.id)), stead.nth); this.told = tellHusk(t.tale, t.twist, stead.seed, this.culture); this.skin = hash32(stead.seed, 0x51) % SKINS.length; this.most = 4;
    this.bin.push(this.signs); this.u.uSign!.value = this.signs.tex; const over = this.has('solved'); this.relit = over;
    const D = body.def, A = D.atmosphere as { color?: Rgb; sky?: Rgb; density?: number } | null, soil = this.soil(); this.outs = { sun: V(0, 1, 0), sunC: new THREE.Color(1, 1, 1), air: new THREE.Color(...(A?.sky ?? A?.color ?? [0.35, 0.5, 0.75])), thick: A ? clamp((A.density ?? 1) * 0.9, 0.25, 1) : 0, ground: soil, ball: null };
    this.raise(over);
  }
  get pull() { return this.body.def.gravity; }
  private raise(lit: boolean) {
    const { kit: k, stead } = this, H = this.told.plan, m = middle(H), S = SKINS[this.skin]!; this.clear([{ x: 0, z: 0, r: Math.hypot(m.hx, m.hz) + 8 }]);
    const Y = { k, H, S, soil: this.soil(), ground: this.ground, solids: this.S, signs: this.signs, name: stead.name, lit }, g = drawShell(Y), step = () => { const r = g.next(); if (!r.done) this.soon(step); else { this.shell = r.value; this.lamps.push(...r.value.lights); this.yard(lit); } }; this.later(step);
  }
  /** Is there anything there already. */
  private free = (x: number, z: number, r: number) => !this.S.boxes.some((o) => { const c = Math.cos(o.r), s = Math.sin(o.r), u = c * (x - o.x) - s * (z - o.z), v = s * (x - o.x) + c * (z - o.z); return Math.abs(u) < o.hx + r && Math.abs(v) < o.hz + r; }) && !(Math.abs(x - this.shell!.door.x) < r + 1.6 && z > this.shell!.door.z - 2 && z < this.shell!.door.z + 12);
  private yard(lit: boolean) {
    const H = this.told.plan, m = middle(H), r = new Rng(hash32(this.stead.seed, 0x7a)), props: Prop[] = [], put = (k: PropKind, near: number, far: number, n = 0) => { const [hx, hz] = SIZE[k], R = Math.hypot(hx, hz) * 0.9; for (let t = 0; t < 50; t++) { const g = r.range(0, 6.283), d = r.range(near, far), x = Math.sin(g) * (m.hx + d), z = Math.cos(g) * (m.hz + d); if (!this.free(x, z, R + 0.5) || props.some((p) => Math.hypot(p.x - x, p.z - z) < R + Math.hypot(SIZE[p.k][0], SIZE[p.k][1]) + 0.4)) continue; const p: Prop = { k, x, z, r: r.range(0, 6.283), seed: r.seed(), n }; props.push(p); solidify(this.S, p, this.ground); return; } };
    const T = H.tale; put('antenna', 3, 9); if (T !== 'below') { for (let i = r.int(2, 5); i; i--) put('panel', 4, 16, i); put('tank', 2, 7); put('store', 1.5, 5); if (r.chance(0.7)) put('dish', 5, 14); if (r.chance(0.65)) put('rover', 6, 18); } for (let i = r.int(3, 8); i; i--) put(r.pick(['crate', 'barrels', 'stack', 'sacks', 'crate'] as const), 1.5, 12, i); if (T === 'garrison') { put('tower', 6, 12); for (let i = 0; i < 4; i++) put('barrier', 5, 14); } if (T === 'vote' || T === 'drill') put('rover', 8, 20);
    for (const p of props) void p; this.drawAll(this.kit, props, lit);
    this.later(() => { const e = extras({ k: this.kit, H, S: SKINS[this.skin]!, soil: this.soil(), ground: this.ground, solids: this.S, signs: this.signs, name: '', lit }, this.shell!, this.free), step = () => { if (!e.next().done) this.soon(step); }; this.soon(step); });
    const n = T === 'vote' && !H.twist ? 7 : T === 'drill' && !H.twist ? 6 : T === 'below' && lit ? 1 : T === 'garden' && !H.twist && lit ? 0 : 0;
    if (n) this.later(() => { const d = this.shell!.door, side = this.free(d.x - 9, d.z + 5, 3) ? -1 : 1; for (let i = 0; i < n; i++) { const x = d.x + side * (4 + i * 1.9), z = d.z + 5.5 + Math.sin(i * 1.3) * 0.5, y = this.ground(x, z); this.graves.push({ x, y, z }); cairn(this.kit, x, y, z, hash32(this.stead.seed, i), this.has('tended') || (T === 'below')); if (this.has('tended')) this.lamps.push({ x, y: y + 0.6, z: z + 0.4, c: [1, 0.7, 0.35], p: 0.8, r: 3.5, far: i % 3 === 0 }); } });
    this.finish(this.kit); this.later(() => this.people2(lit));
  }
  /** Whoever was got out, standing about in the open and not quite believing it. */
  private people2(lit: boolean) {
    if (!lit) return; const { tale, twist, names: N } = this.told, d = this.shell!.door, who: [string, string, string[]][] = tale === 'soup' ? [[N[0]!, 'Cook', ['I came out to look for them. No. I came out to look.', 'It is on the stove. Go in.']]] : tale === 'ward' && !twist ? [0, 1].map((i) => [N[i]!, 'Out for some air', ['Look at it. Look how far away it all is.', 'I am going to walk as far as that rock. Then I am going to walk back. Nobody can stop me.']] as [string, string, string[]]) : tale === 'below' ? [1, 2, 3].map((i) => [N[i]!, ['', 'Captain', 'Navigator', 'Gardener'][i]!, ['We have been out every day. It is a different one every day.', 'They said a new world. They never said about the smell. It is wonderful.', 'I have planted a potato. For the flag.']] as [string, string, string[]]) : tale === 'tune' && twist ? [[N[0]!, 'Listener', ['Nothing. I can hear nothing. Listen to it.']]] : tale === 'garden' && twist ? [[N[0]!, 'Gardener', ['WHAT? Oh. I am seeing whether roses will take in THIS. They will not. I shall try again tomorrow.']]] : tale === 'garrison' && !twist ? [[N[4]!, 'On his way home', ['I said after this game. Then there was another game.', 'They walk me as far as the door and wave. They have only just learned to wave.']]] : [];
    who.forEach(([, , ], i) => { const x = d.x + (i - 1) * 2.1 + (i ? 1.4 : -1.6), z = d.z + 2.5 + i * 1.1; this.add({ pos: V(x, this.ground(x, z), z), seed: hash32(this.stead.seed, i, 0xaa), pose: i === 2 ? 'wave' : 'stand', curious: true }); }); this.met = who;
  }
  private met: [string, string, string[]][] = [];

  tick(dt: number) { this.blink += dt; if (!this.relit && this.has('solved') && !this.c.room) this.again(); if (this.has('solved') && this.shell && this.far < 2500) void dt; }
  /** Built once more, with the lights on. */
  private again() { this.relit = true; this.signs2(); const old = this.group.children.slice(); this.later(() => { for (const m of old) this.group.remove(m); }); }
  private signs2() { this.kit = new Kit(); this.S.boxes = []; this.S.slabs = []; this.S.lids = []; this.lamps = []; this.sparks = []; this.graves = []; this.rooms = []; this.souls.length = 0; this.raise(true); }
  protected override twinkle(g: Glints, k: number) { const s = this.shell; if (!s) return; const on = this.has('solved'), t = s.top; if (on) { const f = Math.max(0, Math.sin(this.blink * 1.6)) ** 6; g.add(t.x, t.y + 1.4, t.z, 2.2 * f + 0.15, 9 * k * f, 6 * k * f, 2.6 * k * f); } else { const f = this.blink % 3.1 < 0.12 ? 1 : 0; g.add(s.door.x + 1.24, s.door.y + 1.9, s.door.z - 0.85, 0.35, 2.4 * k * (0.3 + f), 0.4 * k * (0.3 + f), 0.1 * k); } }

  // ---- What the room asks of the place it is in

  outdoors(deck: HuskDeck) {
    const B = this.body, O = this.outs; q0.copy(deck.quat).invert(); O.sun.copy(B.sunDir).applyQuaternion(q0).normalize(); O.sunC.copy(B.sunE as THREE.Color).multiplyScalar(0.75); deck.out = O;
    if (this.sought) { if (O.ball) this.aimBall(O); return; } this.sought = true; let best = 0;
    for (const p of this.c.world.planets) { if (p === B) continue; const d = a.copy(p.pos).sub(B.pos).length(), r = Math.asin(Math.min(0.9, p.def.radius / d)); if (r > Math.max(best, 0.004)) { best = r; this.ball = p; } }
    if (this.ball) { const P = this.ball.def, giant = !!P.bands?.length && (this.ball as { giant?: boolean }).giant !== false && !P.palette; const A = (P.bands?.[0] ?? P.palette?.low ?? [0.4, 0.35, 0.3]) as Rgb, Z = (P.bands?.[1] ?? P.palette?.rock ?? [0.6, 0.55, 0.5]) as Rgb; O.ball = { dir: V(0, 1, 0), r: Math.max(0.17, Math.min(0.6, best * 1.5)), a: [...A], b: [...Z], bands: giant || (P.bands?.length ?? 0) > 2 ? 3 : 0.5, ring: (P as { rings?: unknown }).rings ? 1 : 0 }; this.aimBall(O); }
  }
  private sought = false; private ball: PlanetBody | null = null;
  /** Where it really is, but never so low that a hole in a roof would miss it. */
  private aimBall(O: Outdoors) { const d = O.ball!.dir.copy(this.ball!.pos).sub(this.body.pos).normalize().applyQuaternion(q1.copy(q0)), want = 0.8; if (d.y < want) { const h = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - want * want) / h; d.set(d.x * k, want, d.z * k); } }
  changed() { /* Seen to by `tick` once they are out again. */ }

  acts(_f: V3): Act[] {
    const out: Act[] = [], s = this.shell, c = this.c; if (!s || !this.ready) return out; const d = s.door, go = () => { c.audio.grind(0.7, 1.1); c.enter(new HuskRoom(c, this), this.site); };
    if (Math.hypot(this.me.x - d.x, this.me.z - d.z) < 8) out.push(this.act('in', d.x, d.y, d.z - 0.6, 3, 'Open the airlock', go, { hold: this.has('solved') ? undefined : 0.9 }));
    if (!c.talk.isOpen) this.souls.forEach((q, i) => { const w = this.met[i]; if (w && !q.gone && q.hp > 0 && Math.hypot(q.pos.x - this.me.x, q.pos.z - this.me.z) < 4) out.push(this.act(`who${i}`, q.pos.x, q.pos.y, q.pos.z, 2.4, `Talk to ${w[0]}`, () => this.say({ name: w[0], title: w[1], at: q.pos }, new Rng(hash32(q.seed, Math.floor(this.t / 8))).pick(w[2]), [], 'Goodbye'))); });
    if (this.graves.length > 1 && !this.has('tended')) { const g = this.faced(this.graves, 3); if (g) out.push(this.act('tend', g.x, g.y, g.z, 2.6, this.has('solved') ? 'Put the stones straight, and leave a light' : 'Look at the stones', () => { if (!this.has('solved')) { const n = this.graves.length; c.read('Stones', `${n} heaps of stones, in a row, all the same height. ${this.told.tale === 'drill' ? 'The ground round them has been raked, today, by something with wheels.' : 'No names. Each one faces a different way, as if they had not wanted to look at each other.'}`); return; } this.done('tended'); c.audio.hush(); this.regard.add(6); c.say('The stones are straight', 'You leave a light at each of them.'); this.again(); }, { hold: this.has('solved') ? 3 : undefined })); }
    return out;
  }
  sights() { const s = this.shell, c = this.c; if (!s || this.far > 190 || c.room) return []; return [{ key: `${this.site.id}/door`, pos: this.seat.global(s.door.x, s.door.y + 2.6, s.door.z - 1, V()), label: this.has('solved') ? this.stead.name : 'Airlock' }]; }
  scan() { return this.far < 160 ? `${this.stead.name}. ${this.has('solved') ? 'Power on. Somebody is looking after it.' : 'No power. No distress call. No answer.'}` : null; }
}
void hullUniforms; void livery; void openMaterial; void b;
const make: SteadMaker = (s, body, c) => new Husk(s, body, c);
export default make;
