import * as THREE from 'three';
import { TAU, smoothstep, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import { COLD, raise, stoneSkin, strike, type StoneSkin } from '../../render/ruinstone';
import { rockGeo, settle } from '../../render/seakit';
import { Sprig } from '../../render/sprig';
import { livery, type Glints } from '../../render/stationkit';
import { itemGeo, thingMat } from '../../render/things';
import { VentSmoke } from '../../render/ventfx';
import type { P3 } from '../../universe/bulk';
import { planDeep, type DeepPlan } from '../../universe/deepplan';
import { ITEM } from '../../universe/items';
import { S, type Piece } from '../../universe/ruinplan';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Sight } from '../field';
import type { Quarry } from '../munitions';
import { Leviathan } from './leviathan';
import { V, type V3 } from './open';
import { SeaPlace, suited } from './sea';

/** What the surveyors wrote where they thought nobody would come. */
const BOTTOM = [
  ['The bottom', 'We lowered a line. The line was not long enough. We lowered a longer one. The line came back shorter.\n\nWe have therefore measured this place by going there, and have left a stone at the exact depth at which we stopped arguing.'],
  ['Of the resident', 'It was here before us. It lay round our instruments for eleven days and did not touch them. On the twelfth we understood that it was keeping them warm.\n\nIt is entered in the ledger under “staff”.'],
  ['Depth, corrected', 'The first figure was wrong, because the surveyor was looking up. It is recommended that you look up. It is not recommended that you do it while counting.'],
  ['To whoever is reading this in the dark', 'You came down past everything that shines to read something by its own light. We hoped somebody would. There is nothing else to know here. It is a good stone and the company is large.'],
  ['A note on the lights', 'They are not signals. We answered them for a year before we were sure. The next year we went on answering, since by then it had begun to expect it.'],
] as const;
interface Node { at: P3; ore: string; n: number; mesh: THREE.Object3D; key: string }

/** A hole in the sea, with somebody in it. */
export class DeepPlace extends SeaPlace {
  readonly plan: DeepPlan; readonly beast: Leviathan | null = null; private smoke: VentSmoke | null = null; private nodes: Node[] = []; private hoard: THREE.Object3D[] = []; private skin: StoneSkin; private stones: THREE.Object3D | null = null; protected override hits: Quarry | null = null; private hot: Rgb;
  constructor(site: Site, body: PlanetBody, c: Ctx) {
    super(site, body, c, livery(null), {}, { grown: 0.75, shine: 2.4 + 4 * smoothstep(40, 150, -site.h), own: 0.42, suit: true });
    const P = this.plan = planDeep({ seed: site.seed, tier: site.tier, top: -site.h }, this.ground), r = new Rng(hash32(site.seed, 0xdee)), exotic = body.def.type === 'exotic'; this.hot = suited(body, exotic ? [0.5, 0.2, 1] : [1, 0.36, 0.08]);
    this.hail = `${Math.round(P.rim - P.floor)} metres of nothing, with walls`; for (const l of P.solids.lumps) this.B.add(l);
    this.clear([{ x: 0, z: 0, r: 66 }]);
    const S0 = P.shaft, self = this;
    this.slow.add((function* (): Generator<void, void> { const g = yield* rockGeo(S0, 1.25, 3.2); if (self.gone) { g.dispose(); return; } self.mesh(g, undefined, self.rockMat); yield* self.gardens(r); })(), () => 0);
    for (const v of P.vents) this.rock(v.rock, r, 10, 0.3, v.y - v.h + 0.5);
    this.plant(site.seed);
    this.skin = stoneSkin(c.world, body.lit, body.def.type, new THREE.Color(...this.soil())); this.skin.gain.value = 2; this.slow.add(this.stone(), () => 1);
    this.later(() => { this.smoke = new VentSmoke(c.world, body, this.group, P.vents.map((v) => ({ x: v.x, y: v.y, z: v.z, r: v.r * 0.8 })), new THREE.Color(...this.hot).multiplyScalar(2.2)); });
    this.later(() => this.ores()); this.later(() => this.treasure());
    this.later(() => { P.vents.forEach((v) => this.lamps.push({ x: v.x, y: v.y + 0.6, z: v.z, c: this.hot, p: 14, r: 17, far: true })); this.lamps.push({ x: 0, y: P.stone.y + 5, z: 0, c: suited(body, [...COLD]), p: 12, r: 18, far: true }, { x: P.lair.back.x, y: P.lair.back.y + 2, z: P.lair.back.z, c: [1, 0.8, 0.5], p: 12, r: 12, far: true }); for (const n of this.nodes.filter((q) => q.key.startsWith('node'))) this.lamps.push({ x: n.at.x, y: n.at.y + 1.2, z: n.at.z, c: suited(body, [...ITEM[n.ore]!.tint] as Rgb), p: 9, r: 6, far: true }); this.lights(); if (this.beast) this.mine.push(...this.beast.lamps); });
    if (!this.has('levi')) {
      const b = this.beast = new Leviathan(this, P, site.tier, { seed: hash32(site.seed, 0x1e) % 900, woke: () => c.say(site.tier > 2 ? 'It is awake, and it lives here' : 'It is awake', site.tier > 2 ? 'The holes in the walls are too small for it. They are not too small for you' : 'It would like to know who you are', true), rim: () => c.say('It stops at the rim', 'Out here is somebody else’s'), looked: () => { this.done('eyed'); c.say('It has had a look at you', 'Whatever it was looking for, you are not it. You may go on'); c.deals.earn(60 * site.tier); }, gone: () => { this.done('levi'); c.say('It is leaving', 'Up, and over the rim, and it takes a while to go past. It will find another hole. There are not many'); } });
      this.hits = b.quarry; this.slow.add(b.build(), () => 2);
    }
  }

  // ---- Putting it up

  /** What lives on the walls, more of it where the light is not. */
  private *gardens(r: Rng): Generator<void, void> {
    const { shaft: k, rim, floor } = this.plan, rich = this.c.world.quality === 'low' ? 0.55 : 1, own = this.water;
    for (let i = 0; i < 1500 * rich; i++) {
      const kind = i % 10, a = r.range(0, TAU), inside = kind < 6, over = kind === 6; let x: number, y: number, z: number, dx = 0, dy = 0, dz = 0;
      if (inside) { const y0 = floor + 1 + (rim - floor) * r.next(); const tilt = r.range(-0.9, 0.5), q = 12; x = Math.cos(a) * q; z = Math.sin(a) * q; y = y0 - tilt * 14; dx = Math.cos(a); dz = Math.sin(a); dy = tilt; } else if (over) { const q = r.range(24, 42); x = Math.cos(a) * q; z = Math.sin(a) * q; y = rim + 7; dy = -1; } else { x = Math.cos(a) * 72; z = Math.sin(a) * 72; y = r.range(this.ground(Math.cos(a) * 60, Math.sin(a) * 60) + 1, rim + 2); dx = -Math.cos(a); dz = -Math.sin(a); dy = r.range(-0.3, 0.1); }
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; let hit = false; for (let j = 0, t = 0; j < 70 && t < 50; j++) { const d = k.d(x, y, z); if (d < 0.04) { hit = true; break; } x += dx * d; y += dy * d; z += dz * d; t += d; }
      if (i % 24 === 23) yield; if (!hit || y < floor + 0.3) continue; const e = 0.2, gx = k.d(x + e, y, z) - k.d(x - e, y, z), gy = k.d(x, y + e, z) - k.d(x, y - e, z), gz = k.d(x, y, z + e) - k.d(x, y, z - e), m = Math.hypot(gx, gy, gz) || 1, s = settle(r, own, { x, y, z }, { x: gx / m, y: gy / m, z: gz / m }); s.s *= 1.5; this.sown.push(s);
    }
    // Worms with red hats, round everything that is warm.
    for (const v of this.plan.vents) for (let i = 0; i < 16 * rich; i++) { const a = r.range(0, TAU), d = v.r * r.range(1.7, 3.6), x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d, y = k.bottom(x, z) - 0.2; this.sown.push({ kind: r.chance(0.75) ? 'tube' : 'anemone', at: { x, y, z }, n: { x: Math.cos(a) * 0.3, y: 0.95, z: Math.sin(a) * 0.3 }, s: r.range(0.9, 1.9), c: this.body.def.type === 'exotic' ? [0.6, 1, 0.3] : [1, 0.12, 0.08], yaw: a, tall: r.range(1, 1.7) }); }
  }
  /** Tall, dark, cut square, and lit by what is written on it. */
  private *stone(): Generator<void, void> {
    const q = this.plan.stone, y = q.y, one = (p: Partial<Piece> & { t: Piece['t'] }) => ({ x: 0, y, z: 0, r: q.r, k: S.dark, ...p }) as Piece, c = Math.cos(q.r), s = Math.sin(q.r), front = (d: number) => ({ x: s * d, z: c * d });
    const P: Piece[] = [one({ t: 'drum', y: y - 1.5, k: S.slab, r0: 4.4, r1: 4.1, h: 1.85, n: 14, wear: 0.4, broken: false }), one({ t: 'drum', y: y + 0.3, k: S.pale, r0: 3, r1: 2.8, h: 0.35, n: 14, wear: 0.3, broken: false }), one({ t: 'block', y: y + 0.6, sx: 2.2, sy: 5.2, sz: 1.1, wear: 0.12, b: 0.1 })];
    for (const [i, d] of [0, Math.PI].entries()) { const f = front(i ? -0.56 : 0.56); P.push(one({ t: 'mark', ...f, y: y + 3, r: q.r + d, k: S.light, w: 1.6, h: 3.4, art: i ? 'chart' : 'script', ch: 0 }), one({ t: 'mark', ...f, y: y + 5.2, r: q.r + d, k: S.light, w: 0.8, h: 0.8, art: 'eye', ch: 1 })); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.push(one({ t: 'block', x: Math.cos(a) * 3.55, y: y + 0.3, z: Math.sin(a) * 3.55, r: -a, k: S.slab, sx: 0.5, sy: i % 3 ? 0.9 : 1.7, sz: 0.7, wear: 0.6 })); }
    const g = yield* raise(this.skin, this.site.seed, P, null, {}); if (this.gone) { strike(g); return; } this.stones = g; this.group.add(g);
  }
  /** Crystals the size of a forearm, in the colour of whatever they are worth. */
  private cluster(ore: string, seed: number): THREE.BufferGeometry {
    const k = new Sprig(), r = new Rng(seed), it = ITEM[ore]!, c = it.tint, up = (q: number): Rgb => [c[0] * q + 0.02, c[1] * q + 0.02, c[2] * q + 0.02];
    k.blob(0, -0.12, 0, 0.42, [0.09, 0.08, 0.08], { n: 8, sq: [1.2, 0.55, 1.1] });
    for (let i = 0; i < 11; i++) { const a = i * 2.4, d = 0.06 + 0.28 * Math.sqrt(i / 11), l = r.range(0.35, 0.95) * (1.15 - d), w = r.range(0.05, 0.1), tx = Math.cos(a) * d * 2.2, tz = Math.sin(a) * d * 2.2, x = Math.cos(a) * d, z = Math.sin(a) * d; k.stem([[x, -0.05, z], [x + tx * l * 0.45, l * 0.8, z + tz * l * 0.45], [x + tx * l * 0.55, l, z + tz * l * 0.55]], [w * 0.85, w, 0.002], (f) => up(1 + 0.8 * f), { n: 6, glow: (f) => 0.9 + 1.6 * f }); }
    const g = k.build(); this.bin.push(g); return g;
  }
  private ores() {
    const P = this.plan, put = (key: string, at: P3, ore: string, n: number, s: number) => { if (this.has(key)) return; const m = new THREE.Mesh(this.cluster(ore, hash32(this.site.seed, key.length, key.charCodeAt(key.length - 1), 7)), this.liveMat); m.position.set(at.x, at.y, at.z); m.rotation.y = at.x; m.scale.setScalar(s); this.group.add(m); this.nodes.push({ at, ore, n, mesh: m, key }); };
    P.nooks.forEach((k, i) => { const d = V(k.back.x - k.mouth.x, 0, k.back.z - k.mouth.z).normalize(), y = this.B.floor(k.back.x + d.x, k.back.y, k.back.z + d.z, 0.4, 4); put(`nook${i}`, { x: k.back.x + d.x, y: y > -1e6 ? y + 0.05 : k.back.y - 1.8, z: k.back.z + d.z }, k.ore, 1 + this.site.tier, 1.6); });
    P.nodes.forEach((k, i) => put(`node${i}`, k, k.ore, k.n, 2.1));
  }
  private treasure() {
    if (this.has('hoard')) return; const b = this.plan.lair.back, y = Math.max(this.B.floor(b.x, b.y, b.z, 0.4, 8), this.plan.floor - 2), M = thingMat(this.c.world, this.body.lit).mat;
    ['mask', 'gold', 'idol', 'keystone', 'gold', 'songbox', 'pearl', 'egg'].forEach((id, i) => { const m = new THREE.Mesh(itemGeo(id), M), a = i * 2.4, d = 0.3 + i * 0.13; m.position.set(b.x + Math.cos(a) * d, y + 0.16, b.z + Math.sin(a) * d); m.rotation.set(0.4 * Math.sin(i), a, 0.3); m.scale.setScalar(i === 7 ? 2.6 : 1.8); this.group.add(m); this.hoard.push(m); });
    this.den = { x: b.x, y, z: b.z };
  }
  private den: P3 | null = null;

  // ---- What it does

  tick(dt: number) {
    const near = this.far < 150, t = this.t, G = this.skin.glow; this.smoke?.update(this.c.time, near && !this.c.room); if (!near) return;
    G[0] = 0.55 + 0.2 * Math.sin(t * 0.6) + (this.has('stone') ? 0 : 0.35); G[1] = 0.8 + 0.4 * Math.sin(t * 0.9); this.beast?.update(dt);
    if (this.wet && this.c.feet && !this.c.riding) for (const v of this.plan.vents) { const q = V(this.me.x - v.x, 0, this.me.z - v.z), up = this.me.y + 1 - v.y, d = q.length(); if (d < 0.9 + up * 0.08 && up > -0.3 && up < 6) { this.burnt -= dt; this.throw(V(q.x * 0.3, 1, q.z * 0.3), 9 * dt); if (this.burnt < 0) { this.burnt = 0.8; this.c.hurt(6); if (!this.scalded) { this.scalded = true; this.c.say('Four hundred degrees', 'It only fails to boil because nobody has told it that it may', true); } } } }
  }
  private burnt = 0; private scalded = false;
  private prise(n: Node) { n.mesh.visible = false; this.nodes = this.nodes.filter((q) => q !== n); this.done(n.key); this.c.pack.add(n.ore, n.n); this.c.audio.pick(3); this.c.audio.rap('china', 0.7, 0.8); this.bubble(n.at, 10, 0.4, 0.02); this.c.say(ITEM[n.ore]!.name, `${n.n} of it, prised off. The sound carries`); if (this.beast && n.key.startsWith('node')) this.robbed(0.55); else if (this.beast) this.beast.nerve = Math.min(1, this.beast.nerve + 0.3); }
  /** The small ones only wake. The rest mind. */
  private robbed(k: number) { const b = this.beast; if (!b || b.mood === 'gone' || b.mood === 'leave') return; if (this.site.tier === 1) { b.nerve = 1; return; } b.rouse(k); }
  protected override twinkle(g: Glints, k: number) { for (const v of this.plan.vents) g.add(v.x, v.y - 0.1, v.z, 0.9 + 0.15 * Math.sin(this.t * 3 + v.x), this.hot[0] * 1.6 * k, this.hot[1] * 1.6 * k, this.hot[2] * 1.6 * k); }

  acts(): Act[] {
    if (this.far > 80 || !this.wet) return []; const out: Act[] = [], P = this.plan;
    for (const n of this.nodes) out.push(this.act(n.key, n.at.x, n.at.y, n.at.z, 2.3, `Break off the ${ITEM[n.ore]!.name.toLowerCase()}`, () => this.prise(n), { hold: 1.1 }));
    out.push(this.act('stone', P.stone.x, P.stone.y + 1.4, P.stone.z, 3.4, this.has('stone') ? 'Read the stone again' : 'Read the stone', () => { const q = BOTTOM[hash32(this.site.seed, 0xb0) % BOTTOM.length]!; if (!this.has('stone')) { this.done('stone'); this.c.pack.add('shard', 1 + this.site.tier); this.c.audio.chime(50, 1, 4); } this.c.read(q[0], q[1]); }));
    if (this.den && !this.has('hoard')) out.push(this.act('hoard', this.den.x, this.den.y, this.den.z, 2.7, 'Take what it was keeping', () => { this.done('hoard'); for (const h of this.hoard) h.removeFromParent(); this.c.loot(this.site, 'hoard', 71, 'What it was keeping'); this.c.loot(this.site, 'relic', 72, 'And under that'); this.robbed(1); }, { hold: 1.4 }));
    return out;
  }
  sights(): Sight[] { const P = this.plan, out: Sight[] = []; if (!this.wet || this.far > 90) return out; const at = (key: string, p: P3, label: string): Sight => ({ key: `${this.site.id}/${key}`, pos: this.seat.global(p.x, p.y, p.z, V()), label }); if (!this.has('stone') && this.me.y < P.floor + 30 && this.far < 34) out.push(at('stone', { ...P.stone, y: P.stone.y + 7 }, 'A stone')); if (!this.has('hoard') && this.me.y < P.floor + 14 && this.far < 34) out.push(at('lair', { ...P.lair.mouth, y: P.lair.mouth.y + 5 }, 'A hole in the wall')); if (this.gap(P.gate.out) < 30) out.push(at('gate', P.gate.out, 'A crack')); return out; }
  scan() { if (this.far > 150) return null; const n = this.nodes.length, b = this.beast; return [n ? `${n} outcrops worth having` : '', b && b.mood !== 'gone' ? (b.mood === 'sleep' ? 'something forty-seven metres long, asleep' : `something forty-seven metres long, ${b.cross > 0 ? 'and it has seen you' : 'awake'}`) : 'nobody home'].filter(Boolean).join(', '); }
  override collide(p: V3, r: number) { super.collide(p, r); const b = this.beast; if (!b?.body) return; const l = this.seat.local(p, V()); if (Math.hypot(l.x, l.z) < 70 && b.shove(l)) this.seat.global(l.x, l.y, l.z, p); }
  override dispose() { super.dispose(); this.beast?.dispose(); this.smoke?.dispose(); if (this.stones) strike(this.stones as THREE.Group); this.skin.dispose(); }
}
