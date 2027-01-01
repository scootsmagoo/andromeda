import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { spend } from '../../../core/spare';
import { Rng, hash32 } from '../../../core/rng';
import { mouthOf, type Mouth } from '../../../render/cave-mouth';
import type { PlanetBody } from '../../../render/planet';
import { K, Kit } from '../../../render/stationkit';
import { UnderKit } from '../../../render/steads/underland';
import { UnderLife } from '../../../render/steads/underland-life';
import { AIR } from '../../../render/steads/underland-look';
import { Breath, crown } from '../../../render/steads/undermouth';
import { properName } from '../../../universe/names';
import type { Prop, PropKind } from '../../../universe/openplan';
import { sortOf, type Big } from '../../../universe/underland';
import type { Soul } from '../../places/open';
import { SteadPlace, V, asSite, type Act, type Ctx, type Stead, type SteadMaker } from '../kit';
import { UnderRoom } from './room';
import { markOf, type Mark } from './save';
import { TALE } from './words';

/** A hole with a warm wind coming out of it, somebody beside it who lends out sails, and a country at the bottom. */
export class UnderPlace extends SteadPlace {
  /** For tools/underland.mjs: any of them, behind any door. */ static force: Big | null = null;
  sort: Big; kit: UnderKit | null = null; life: UnderLife | null = null; mark: Mark; called: string; readonly keeper: string; private mouth: Mouth | null = null; private dig: Generator<void, Mouth> | null; private soul: Soul; private met = false; private back = false; private breath: Breath | null = null; private flags: { m: THREE.Mesh; r: number }[] = []; /** Milliseconds the slowest spoonful took, and going in: for the tools. */ readonly slow: string[] = []; readonly cost = { step: 0, enter: 0 };
  constructor(stead: Stead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); this.sort = UnderPlace.force ?? sortOf(body.def.seed, stead.nth); this.mark = markOf(c, stead, body); this.most = 4; const r = this.rng, g = this.ground; this.called = new Rng(hash32(stead.seed, 0xca11)).pick(TALE[this.sort].names);
    this.dig = mouthOf(c.world, this.seat, stead.seed, AIR[this.sort].hue); const p = (k: PropKind, x: number, z: number, a: number, n = 0): Prop => ({ k, x, z, r: a, n, seed: hash32(stead.seed, x * 8, z * 8, 3) });
    const props = [p('fire', 10.5, 12, 0), p('bench', 10.5, 14.3, Math.PI), p('ridge', 16.5, 12.5, -1.9), p('stack', 13.5, 7.4, 0.4), p('lamp', 5.2, 8.6, 0), p('lamp', -5.4, 7.6, 0), p('line', 17.5, 6, 0.8)]; this.clear([{ x: 0, z: 4, r: 9 }, { x: 11, z: 11, r: 8 }]); const k = new Kit(); this.drawAll(k, props, true); for (const q of props) if (q.k !== 'fire' && q.k !== 'line' && q.k !== 'ridge') { const w = q.k === 'bench' ? [0.9, 0.22, 0.45] : q.k === 'lamp' ? [0.14, 0.14, 3] : [1.3, 0.7, 1.2]; this.S.box({ x: q.x, z: q.z, r: q.r, hx: w[0]!, hz: w[1]!, y0: g(q.x, q.z) - 1, y1: g(q.x, q.z) + w[2]!, top: true }); }
    // Poles round the hole with long flags on them, and every flag standing straight up in the wind from underneath.
    this.later(() => { const cloth = this.culture.colours.map((q) => new THREE.Color(q)); for (let i = 0; i < 7; i++) { const a = 0.45 + i * 0.9, q = 8.2 + (i % 2) * 1.4, x = Math.sin(a) * q * 1.1, z = Math.cos(a) * q, y = g(x, z); k.mat([0.16, 0.1, 0.06], K.metal).bar([x, y - 1, z], [x * 0.96, y + 3.6, z * 0.96], 0.07); const C = cloth[i % 3]!, f = flag([C.r, C.g, C.b]), m = this.mesh(f, undefined, this.many(), false); m.position.set(x * 0.96, y + 3.5, z * 0.96); this.flags.push({ m, r: a }); } });
    // And a broken crown of rock, and what comes up through it, to be seen from the next hill.
    this.later(() => { for (const q of crown(k, g, new Rng(hash32(stead.seed, 0xc0)), this.soil(), AIR[this.sort].hue)) this.S.box({ x: q.x, z: q.z, r: 0, hx: q.r, hz: q.r, y0: g(q.x, q.z) - 2, y1: g(q.x, q.z) + 4 }); });
    this.later(() => { const r0 = g(0, 0); this.breath = new Breath(c.world, this.floating, r0 - 1, AIR[this.sort].hue); });
    this.later(() => { for (let i = 0; i < 3; i++) { const x = 7.1 + i * 0.5, z = 9.2 - i * 0.35, y = g(x, z); k.mat(i % 2 ? [0.5, 0.16, 0.06] : [0.55, 0.45, 0.28], K.metal, i).bar([x, y, z], [x + 0.3, y + 2, z - 0.2], 0.1); } });
    this.lamps.push({ x: 10.5, y: g(10.5, 12) + 1, z: 12, c: [1, 0.5, 0.2], p: 2.6, r: 11, far: true }, { x: 0, y: g(0, 0) + 1.5, z: 0, c: AIR[this.sort].hue, p: 1.6, r: 9 }); this.fires.push({ x: 10.5, y: g(10.5, 12) + 0.12, z: 12, size: 0.9, smoke: 0.4, spit: 0.05 }); this.finish(k); this.keeper = properName(new Rng(stead.seed ^ 0x4ee9)); this.soul = this.add({ pos: V(6.2, g(6.2, 10.4), 10.4), seed: r.seed() & 0xffffff, face: V(-0.3, 0, 1).normalize() });
  }
  /** For looking at any of them: tools/underland.mjs. */
  dive(sort: Big) { this.forget(); this.sort = sort; this.called = new Rng(hash32(this.stead.seed, 0xca11)).pick(TALE[sort].names); this.mark = markOf(this.c, this.stead, this.body); }
  private forget() { this.kit?.dispose(); this.life?.dispose(); this.kit = null; this.life = null; }
  private brew() { const seed = hash32(this.stead.seed, 0x0dee); this.kit ??= new UnderKit(this.sort, seed); this.life ??= new UnderLife(this.c.world, this.sort, seed); spend(3, () => { const t = performance.now(), a = this.kit!.step(), b = !a ? false : this.life!.step(); const q = performance.now() - t; this.cost.step = Math.max(this.cost.step, q); if (q > 12) this.slow.push(`${a ? 'life' : 'kit'} ${this.kit!.at} ${q.toFixed(0)}`); return a && b; }); }
  get deepReady() { return !!this.kit?.fine; }
  enter() {
    const c = this.c, m = this.mouth; if (c.room || !c.walker || !m || !this.kit?.fine) return; const t = performance.now(), w = c.walker, o = m.outside; w.pos.copy(this.seat.global(o.x, this.seat.ground(o.x, o.z) + 0.05, o.z, V())); w.vel.set(0, 0, 0); c.audio.whoosh(0.6); this.back = true; c.enter(new UnderRoom(c, this.stead, this.body, this.kit, this.life!, this.mark, { keeper: this.keeper, called: this.called, culture: this.culture, regard: this.regard, hour: () => this.hour }), asSite(this.stead)); this.cost.enter = performance.now() - t;
  }
  tick(dt: number) {
    const c = this.c; if (c.room) return; const m = this.mouth; if (this.dig && this.far < 500) { const g = this.dig; spend(3, () => { const r = g.next(); if (r.done) { this.mouth = r.value; this.body.group.add(r.value.group); this.dig = null; } return !!r.done; }); } if (this.far < 420) this.brew(); else if (this.far > 700 && this.kit) this.forget();
    this.breath?.set(c.time, this.far > 2600 ? 0 : 0.05 + 0.5 * (this.u.uDim!.value as THREE.Color).r); if (m) m.glow.value = 0.8 + 0.3 * Math.sin(c.time * 0.7); if (!c.feet) return; if (this.far < 45) c.found(asSite(this.stead), `${this.called}, and it goes down a long way`); for (const f of this.flags) { const q = Math.sin(c.time * 2.1 + f.r * 3); f.m.rotation.set(0.12 * q, f.r + 0.2 * Math.sin(c.time * 0.7 + f.r), 0.1 * Math.cos(c.time * 2.7 + f.r)); f.m.scale.y = 1 + 0.07 * Math.sin(c.time * 5 + f.r * 5); }
    if (this.talking && c.talk.isOpen && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 9) { c.talk.close(); this.talking = null; } const d = Math.hypot(this.me.x - this.soul.pos.x, this.me.z - this.soul.pos.z); if (this.back) { this.back = false; this.met = true; c.shout(this.keeper, this.mark.e ? 'I heard about it. You hear everything up here, if you lean over.' : 'Up again? You have got some of it on your boots.'); } else if (!this.met && c.free && d < 14) { this.met = true; this.soul.pose = 'wave'; c.shout(this.keeper, `${this.culture.hello} Feel that? Warm, and it never stops. ${this.called} is down there.`); } if (this.met && this.soul.pose === 'wave' && d < 4) this.soul.pose = 'stand'; void dt;
  }
  private talk(line?: string) {
    const T = TALE[this.sort]; this.done('met'); this.say({ name: this.keeper, title: 'Minds the way in', at: this.soul.pos }, line ?? T.above, [{ label: 'How do I get down?', pick: () => this.talk(`Take a sail. They are the striped ones, and they are free, because I like to see them come back. Down the hole, out on the ledge, and there is a path. Or there is the edge. Jump, hold Space, and steer with your nose.`) }, { label: 'And up again?', pick: () => this.talk('The path, or ring the bell on the post at the camp, and I will haul. You will always see which way is out. I have hung a light on it.') }, { label: 'Tell me something from here', pick: () => this.talk(this.rng.pick([this.culture.tale, `“${this.rng.pick(this.culture.saying)}” That is a saying here. It is mostly said to people on their way down.`])) }]);
  }
  acts(_feet: THREE.Vector3): Act[] {
    if (this.far > 40) return []; const m = this.mouth, out: Act[] = [], k = this.soul, c = this.c; if (m) { const at = m.kind === 'sink' ? m.inside : m.inside.clone().lerp(m.outside, 0.45); out.push(this.act('in', at.x, at.y, at.z, m.kind === 'sink' ? m.pit + 2 : 3.8, `Go down to ${this.called}`, () => this.enter(), { off: this.deepReady ? null : 'The warm wind is too strong just now. Wait a moment' })); } out.push(this.act('keeper', k.pos.x, k.pos.y + 1, k.pos.z, 2.6, `Talk to ${this.keeper}`, () => this.talk())); out.push(this.act('fire', 10.5, this.ground(10.5, 12) + 0.4, 12, 2.2, 'Warm up by the fire', () => { c.armed.kit.heal(); c.audio.purr(); c.say('Fully repaired'); }, { hold: 0.8 })); return out;
  }
  // The rock round the hole is solid too.
  private by(p: THREE.Vector3) { const R = this.mouth?.rock; if (!R) return null; const l = this.seat.local(p, V()); return l.x > R.min[0] && l.x < R.max[0] && l.z > R.min[2] && l.z < R.max[2] && l.y < R.max[1] + 3 && l.y > R.min[1] ? l : null; }
  override collide(p: THREE.Vector3, r: number) { super.collide(p, r); const l = this.by(p); if (!l) return; const x = l.x, y = l.y, z = l.z; this.mouth!.rock.push(l, r); if (Math.abs(l.x - x) + Math.abs(l.z - z) + Math.abs(l.y - y) > 1e-5) this.seat.global(l.x, l.y, l.z, p); }
  override floor(p: THREE.Vector3) { const a = super.floor(p), l = this.by(p); if (!l) return a; const f = this.mouth!.rock.floor(l.x, l.y, l.z, 12); return f === null ? a : Math.max(a, f + this.stead.h); }
  override ceiling(p: THREE.Vector3) { const a = super.ceiling(p), l = this.by(p); if (!l) return a; const f = this.mouth!.rock.ceiling(l.x, l.y, l.z, 9); return Number.isFinite(f) && f < l.y + 9 ? Math.min(a, f + this.stead.h) : a; }
  override blocked(p: THREE.Vector3) { if (super.blocked(p)) return true; const l = this.by(p); return !!l && this.mouth!.rock.at(l.x, l.y, l.z) < 0; }
  override dispose() { this.forget(); this.breath?.dispose(); if (this.mouth) { this.body.group.remove(this.mouth.group); this.mouth.dispose(); } super.dispose(); }
}
/** A long thin flag, standing up. */
function flag(c: Rgb): THREE.BufferGeometry { const k = new Kit(); k.mat(c, K.metal, 1); for (let i = 0; i < 5; i++) k.box(0.05 * Math.sin(i * 1.4), i * 0.62, 0, 0.5 - i * 0.07, 0.64, 0.02, 0.005); return k.build(); }
const make: SteadMaker = (s, b, c) => new UnderPlace(s, b, c);
export default make;
