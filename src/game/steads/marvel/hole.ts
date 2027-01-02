import { TAU, clamp, lerp, mixRgb, smoothstep, type Rgb } from '../../../core/math';
import { Noise } from '../../../core/noise';
import { Rng } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import type { Glints } from '../../../render/stationkit';
import { lump } from '../../../render/steads/marvel-bits';
import { S, type Clay } from '../../../render/steads/marvel-clay';
import { Flow } from '../../../render/steads/marvel-mat';
import { marvelAt } from '../../../universe/marvels';
import type { Ctx, Stead } from '../kit';
import { MarvelPlace } from './place';
import { WAY, type End } from './way';
import { stone } from './water';

const RIM = 58, FOOT = 256;
/** A mountain with nothing in it, all the way down. The other end is on the other side, or wherever it came out. */
export class Hole extends MarvelPlace implements End {
  private N = new Noise(this.stead.seed); private rim = 0; private deep = 0; private rock: Rgb; private in = new Flow(); private fell = 0; private back = 0; private calm = 0;
  constructor(s: Stead, b: PlanetBody, c: Ctx) { super(s, b, c, 'hole', { hue: b.def.type === 'ice' ? [0.3, 0.7, 1] : b.def.type === 'toxic' ? [0.7, 1, 0.2] : b.def.type === 'exotic' ? [1, 0.35, 0.8] : [1, 0.5, 0.15], lie: 0.9, reach: 285 }); this.rock = stone(new Rng(s.seed ^ 0x401e), this.soil(), b.def.type); this.camp = { x: -26, z: 282, r: -0.1 }; WAY.up.set(s.id, this); }
  private other(): Stead | null { const d = this.body.def; return this.c.steads().filter((s) => s.kind === 'marvel' && s.id !== this.stead.id && marvelAt(d, s.nth) === 'hole')[0] ?? null; }
  protected lay() {
    let g = -1e9, l = 1e9; for (let i = 0; i < 24; i++) for (const d of [0, 30, 56]) { const h = this.gy(Math.cos(i * 0.2618) * d, Math.sin(i * 0.2618) * d); g = Math.max(g, h); l = Math.min(l, h); } this.deep = g + 7; this.rim = g + 138; void l;
    // Whatever air, dust or water there is goes in at the top and is not seen again.
    const r = new Rng(3), F = this.in, wet = this.body.def.type === 'terran'; F.u.uTint.value.setRGB(...(wet ? [0.85, 0.93, 1] : [0.8, 0.74, 0.68]) as Rgb); if (this.body.def.atmosphere) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r.range(-0.2, 0.2), w = r.range(5, 15); F.sheet(6, 14, (u, v) => { const o = v < 0.25 ? lerp(RIM + 24, RIM - 2, v * 4) : lerp(RIM - 2, 43, (v - 0.25) / 0.75), e = a + ((u - 0.5) * w) / o + (v < 0.25 ? (0.25 - v) * 0.6 : 0), y = v < 0.25 ? this.top(a, o) + 1.4 : lerp(this.rim + 1, this.deep + 6, ((v - 0.25) / 0.75) ** 1.25); return { p: [Math.cos(e) * o, y, Math.sin(e) * o], uv: [u * w, v * 170], speed: wet ? 26 : 12, a: (wet ? 0.9 : 0.34) * (1 - v * 0.6), torn: wet ? 0.4 : 1 }; }); } this.flows.push(F);
  }
  /** Height of the outside, which way round and how far out. */
  private top(a: number, d: number) { const f = clamp((d - RIM) / (FOOT - RIM), 0, 1), cs = Math.cos(a), sn = Math.sin(a), e = Math.sin(Math.PI * Math.min(1, f * 1.1)), gully = Math.abs(this.N.get(cs * 4, sn * 4, 1 + f * 0.5)), g = this.gy(cs * d, sn * d); return lerp(this.rim, g - 1, 1 - (1 - f) ** 1.45) + (this.N.get(cs * d / 30, 5, sn * d / 30) * 12 - gully * 30) * e; }
  protected *shape(k: Clay, q: number): Generator<void, void> {
    const N = this.N, rock = this.rock, dark: Rgb = [rock[0] * 0.55, rock[1] * 0.5, rock[2] * 0.5], n = Math.round(132 * q) + 14;
    yield* k.turned(n, Math.round(56 * q) + 14, 0, 0, (a, v, p) => {
      const cs = Math.cos(a), sn = Math.sin(a); p.k = S.rock; if (v < 0.55) { const f = v / 0.55, d = lerp(FOOT, RIM + 1, f), t = N.get(cs * d / 20, f * 4, sn * d / 20); p.c = mixRgb(rock, dark, clamp(0.3 + t, 0, 1)); p.lie = 1 - f * 0.5; return [d, this.top(a, d) - (f < 0.02 ? 6 : 0)]; }
      const f = (v - 0.55) / 0.45, y = lerp(this.rim, this.deep - 6, f), w = N.get(cs * 3, y / 16, sn * 3), ledge = Math.floor(f * 7) / 7; p.c = mixRgb(rock, dark, f); p.ao = (1 - f) ** 1.4; p.glow = 0.55 * smoothstep(0.45, 1, f) * (0.4 + 0.6 * Math.max(0, w)); return [lerp(RIM, 42, f) + w * 5 * Math.sin(Math.PI * Math.min(1, f * 2)) + (ledge - f) * 6, y];
    });
    yield* k.turned(24, 3, 0, 0, (_a, v, p) => { p.k = S.rock; p.c = [0.002, 0.002, 0.003]; p.ao = 0; p.glow = v < 0.3 ? 0.35 : 0; return [lerp(52, 0.1, v), this.deep]; }, { soft: true });
    const r = new Rng(7); for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU, w = r.range(3, 7), x = Math.cos(a) * (RIM + 6), z = Math.sin(a) * (RIM + 6); if (Math.abs(a - Math.PI / 2) < 0.35) continue; yield* lump(k, N, x, this.rim + w * 0.3, z, w, w * r.range(1.2, 4), w, Math.round(9 * q) + 4, (_a, _v, p) => { p.k = S.rock; p.c = rock; p.lie = 0.6; }, { rough: 0.3 }); }
  }
  protected dress() {
    const C = this.culture, air = !!this.body.def.atmosphere; this.pitch([[air ? 'fire' : 'heater', 0, 0, 0], ['bench', 0, -2.4, 0], ['bench', 2.7, 0.2, -1.57], [air ? 'marquee' : 'hab', -8, 1, 0.5], ['table', -4.4, 2.6, 0.5], ['rack', -6.2, 5.3, 0.5], ['lamp', 3.4, -3.2, 0], ['crate', 6, 1, 0.3], ['crate', 7.3, 1.6, 0.9], ['sacks', 6.6, 3, 0]]); this.cards(this.by(-4.6, 1.2, 0.5)); const B = this.by(0, -2.4); this.bench(B.x, B.z);
    this.person(this.by(5, 2.4, -0.4), { title: 'Through post', hello: ['Parcels for the other side! Nothing that minds being upside down.', 'I throw it in here and my sister catches it. We have not met since I was nine.'], ask: [['Is it safe to jump?', 'I have sent a piano. They wrote back that it needed tuning.'], ['What is in there?', 'You fall, and then you float a bit, and then you fall the other way, which is up. People come out with their hats off.'], ['What is half way?', 'They say there is a rail, where it goes slowly, and a book to sign. You would have to catch hold. I have never had a hand free.']], after: ['How is she? No, do not tell me. How is she, though?'] });
    this.person(this.by(-1, -4, 3), { title: 'Philosopher', hello: ['Everybody asks where it goes. Nobody asks where it is coming from.', `${C.minder.name} dug it, in our book. In the other side’s book ${C.minder.name} filled it in, badly.`], ask: [['Where does it go?', 'To people sitting round a hole, wondering where it goes.'], ['Have you been through?', 'Twice. So I am here. I might have saved myself the trouble, but one does not know that after once.']] }, { pose: 'sit' });
    const y = this.top(Math.PI / 2, RIM + 5), z = RIM + 5; this.deed({ key: 'stone', x: 0, y: y + 1, z, reach: 6, label: 'Drop a stone in', when: () => this.fell <= 0 && this.back <= 0, fn: () => { this.fell = 13; this.c.audio.whoosh(0.3); this.vox.note('sine', 84, 0.3, 0.1, 4, 0.1, { to: 44, hall: 0.9 }); this.c.say('You did not hear it land', ''); } });
    this.person({ x: -9, y: this.top(Math.PI / 2 + 0.14, RIM + 7), z: RIM + 7, r: 2.9 }, { title: 'Looking in', hello: ['I am going to jump. I have been going to jump since this morning.', 'You first. I want to see what it does with somebody.'], ask: [['How do I jump?', 'I have worked that out, it is the easy part. You walk. And then you have not got anything to walk on.'], ['What are you afraid of?', 'Liking it.']], after: ['You went IN. And you are over HERE. Right. Right. After lunch.'] });
  }
  protected live(dt: number) {
    const c = this.c, p = this.at, r = Math.hypot(p.x, p.z), k = clamp(1.2 - Math.hypot(r - 20, Math.min(0, p.y - this.rim)) / 190, 0, 1); this.mu.uGlow.value = 0.7 + 0.5 * this.night + 0.2 * Math.sin(c.time * 0.7); this.vox.bed('deep', k * 0.16, 130 + 40 * Math.sin(c.time * 0.4)); this.calm = Math.max(0, this.calm - dt);
    if (this.built && c.feet && c.walker && !c.riding && r < 54 && p.y < this.deep + 15 && p.y > this.deep - 40 && !WAY.busy && !WAY.ask && this.calm <= 0) { c.audio.whoosh(1); WAY.ask = { from: this, to: this.other() ?? this.stead }; }
    if (this.fell > 0 && (this.fell -= dt) <= 0) { this.back = 5; this.vox.note('sine', 44, 0, 0.1, 2.6, 0.12, { to: 86, hall: 0.9 }); window.setTimeout(() => { if (this.far < 500) c.shout('From the hole', this.N.get(c.time, 1, 1) > 0 ? 'Ow! Who is throwing things?' : 'Thank you! Send the other one!'); }, 2600); } if (this.back > 0) this.back -= dt;
  }
  emerge(c: Ctx, same: boolean) { const w = c.walker; if (!w) return; this.calm = 9; this.put(0, this.deep + 30, 0); const y = this.top(Math.PI / 2, RIM + 17); this.sling(0, y + 0.6, RIM + 17, clamp(Math.sqrt((8 * 120) / this.G), 5, 13), () => { const p = this.at; this.puffs?.burst(0, 14, p.x, p.y + 0.2, p.z, 0, 2, 0, 4, 1.2); this.c.audio.land(0.8); }); w.turnTo(this.seat.dirGlobal(this.at.clone().set(0, 0, 1), this.at.clone()), 0.1); c.audio.whoosh(1); c.audio.spout(0.8, 1); this.made(same ? 'It brought you back' : 'You came out on the other side', same ? 'The other end must be shut today' : 'Down is where up was'); }
  half() { this.found('Half way', 'There is nobody further from everywhere than you are. Somebody has left a pearl on the rail, on a string, for whoever held on. Pearl ×1, Lumen crystal ×1.', () => { this.c.pack.add('pearl', 1); this.c.pack.add('lumen', 1); }); }
  protected override twinkle(g: Glints, k: number) { const h = this.mu.uHue.value, t = this.t; for (let i = 0; i < 70; i++) { const f = (i * 0.618 + t * (0.1 + (i % 4) * 0.02)) % 1, a = i * 2.4 + f * 2.5, R = lerp(RIM + 30, 20, f ** 0.6), y = f < 0.25 ? this.rim + 14 - f * 30 : lerp(this.rim + 6, this.deep, (f - 0.25) / 0.75); g.add(Math.cos(a) * R, y, Math.sin(a) * R, 0.9, h.r * k * f, h.g * k * f, h.b * k * f); } for (let i = 0; i < 44; i++) { const f = (i * 0.618 + t * 0.045) % 1, a = i * 2.4 + t * 0.25, R = 6 + 26 * (1 - f) + (i % 5) * 3, q = (0.35 + 1.1 * this.night) * Math.sin(Math.PI * f); g.add(Math.cos(a) * R, this.deep + 20 + f * 420, Math.sin(a) * R, 2.6, h.r * k * q, h.g * k * q, h.b * k * q); } if (this.back > 0) { const s = 5 - this.back; g.add(4 * s, this.deep + 50 * s - 0.5 * 9 * s * s * 1.3, 6 * s, 1.4, 2 * k, 1.8 * k, 1.5 * k); } }
  override dispose() { if (WAY.up.get(this.stead.id) === this) WAY.up.delete(this.stead.id); super.dispose(); }
}
