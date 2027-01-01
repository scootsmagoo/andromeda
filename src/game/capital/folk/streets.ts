import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';

import type { PlanetBody } from '../../../render/planet';
import { clothOf, drape, glyphs, lantern, lightOf, over, stand, swag, table } from '../../../render/capital/folk';
import { K, Kit, livery } from '../../../render/stationkit';
import { corner, folkPlaces, metropole, type WardId } from '../../../universe/capital';
import { CityLayout } from '../../../universe/citylayout';
import type { PeopleId } from '../../../universe/peoples';
import type { Site } from '../../../universe/sites';
import type { Ctx, Layer } from '../../field';
import { OpenPlace } from '../../places/open';
import { reignOf } from '../reign';
import { Tune } from './music';
import { V } from './base';

/**
 * The streets between the peoples' courts: lines of lamps and washing from one side to the other, whatever somebody has put out to sell,
 * the tune of whoever lives there, and children on the roofs, who see the vans first.
 */
interface Spot { cx: number; cy: number; who: PeopleId; next: PeopleId; below: PeopleId; dir: THREE.Vector3; seed: number }
const NEAR = 250, KERB = 85.6, WIDE = 18.8;
/** What a block has over its own two streets, east and south. */
class Street extends OpenPlace {
  constructor(s: Spot, L: CityLayout, face: number, body: PlanetBody, c: Ctx, state: 0 | 1 | 2) {
    const d = s.dir, x = V(0, 1, 0).cross(d).normalize(), eu = V(...L.spot(face, s.cx + 0.5, s.cy)).sub(V(...L.spot(face, s.cx - 0.5, s.cy))).normalize(), lt = lightOf(s.who);
    super({ id: `folkst${s.cx}_${s.cy}`, seed: s.seed, name: '', tier: 1, kind: 'outpost', dir: d, h: body.terrain!.height(d.x, d.y, d.z), turn: Math.atan2(V().crossVectors(x, eu).dot(d), x.dot(eu)) } as unknown as Site, body, c, livery(null), { paint: [clothOf(s.who, 0), clothOf(s.who, 1), clothOf(s.who, 2)] as Rgb[], trim: [0.3, 0.3, 0.3], light: lt as Rgb });
    const k = new Kit(), r = new Rng(s.seed), n = state === 0 ? 1 : c.world.least ? 2 : 3;
    for (const east of [true, false]) { const o = east ? s.next : s.below; for (let i = 0; i < n; i++) this.later(() => { const at = (i - (n - 1) / 2) * 46 + r.range(-7, 7), a: [number, number, number] = east ? [KERB, 0, at] : [at, 0, KERB], b: [number, number, number] = east ? [KERB + WIDE, 0, at] : [at, 0, KERB + WIDE]; a[1] = this.ground(a[0], a[2]); b[1] = this.ground(b[0], b[2]); over(k, r.chance(0.6) ? s.who : o, a, b, r.range(7.4, 9.6), s.seed + i * 7 + (east ? 0 : 90), this.lamps); });
      this.later(() => { // Somebody's whole shop, put out on the kerb, with nobody at it: one leaves the money in the cup.
        const at = r.range(-58, 58), x = east ? KERB + 0.6 : at, z = east ? at : KERB + 0.6, a = east ? Math.PI / 2 : 0, y = this.ground(x, z); if (state > 0) { k.at(x, y, z, () => (r.chance(0.5) ? stand(k, s.who, 3, s.seed + at) : table(k, s.who, 3.4, s.seed + at)), a); this.lamps.push({ x: x + (east ? 1 : 0), y: y + 2, z: z + (east ? 0 : 1), c: lt, p: 4, r: 7 }); }
        // And where two peoples meet at a corner, both put up a sign, each so as not to be the one who did not.
        const t = east ? -70 : 70, px = east ? KERB : t, pz = east ? t : KERB, py = this.ground(px, pz); k.at(px, py, pz, () => { k.mat([0.12, 0.09, 0.07], K.leaf).rod([0, 0, 0], [0, 5.4, 0], 0.1, 6); for (const [j, w] of [s.who, o].entries()) { k.mat([0.1, 0.08, 0.07], K.leaf).box(0, 4.3 - j * 0.9, 0.12, 2, 0.72, 0.08, 0.03); glyphs(k, w, s.seed + j, 0, 4.66 - j * 0.9, 0.18, 0.48, 3, lightOf(w), 3.4); } lantern(k, s.who, 0, 5.6, 0, 0.26, j0(s.seed), 4); }, a); this.lamps.push({ x: px, y: py + 5, z: pz, c: lt, p: 8, r: 11 }); if (state === 2) { const w = s.who, h = 11; swag(k, east ? [KERB, py + h, at] : [at, py + h, KERB], east ? [KERB + WIDE, py + h, at] : [at, py + h, KERB + WIDE], 1, 9, (p, j) => drape(k, p[0], p[1], p[2], 1.9, 4.6, clothOf(w, j), east ? Math.PI / 2 : 0, clothOf(w, j + 1), 0.3)); }
      }); }
    this.later(() => { for (const l of this.lamps) l.far = false; }); this.finish(k, 0.01);
  }
  tick() { /* It hangs there. */ } /** More of what it is made of. */ stuff() { return this.many(); }
}
/** One plan of the city for all three wards. */
const LAID = new WeakMap<PlanetBody, CityLayout | null>(), layoutOf = (b: PlanetBody) => { let l = LAID.get(b); if (l === undefined) LAID.set(b, (l = b.terrain ? new CityLayout(b.terrain, 'iron') : null)); return l; };
const j0 = (n: number) => Math.abs(n) % 5;
const KITES = { warn: ['Red kite! Red kite! Everybody is a cousin!', 'Two vans by the tram! Put the soup away!', 'They have got hats on! Everybody look bored!'], all: ['It is all right! They only wanted directions!', 'They have gone! They took the wrong door! They took a DOOR!'], late: ['Curfew in a quarter of an hour. Or whenever you like, really. They never come down this end.', 'Lamps low! Lamps low! ...That is not low, Bettina.'], free: ['Nobody is coming! NOBODY IS COMING! I have had nothing to do all day!', 'We painted the booth! It is a duck now!', 'You can shout here! Listen! AAAAA!'] };
export class Streets implements Layer {
  private spots: Spot[] = []; private up = new Map<Spot, Street>(); private tune: Tune; private look = 0; private state: 0 | 1 | 2 = 1; private say = 70; private warned = 0; private kite: THREE.Mesh | null = null; private mat: THREE.Material | null = null; private L: CityLayout | null; private face = 4; private mid = V(); private courts: THREE.Vector3[] = []; private f = V(); private gone = false; private geo: THREE.BufferGeometry | null = null; private r = new Rng(hash32(0xf01c, 3));
  constructor(private ward: WardId, private body: PlanetBody, c: Ctx) {
    this.tune = new Tune(c); const L = (this.L = layoutOf(body)); const M = L && metropole(L); if (!L || !M) return; this.face = M.face; const [bx, by] = corner(M, ward), F = folkPlaces(L).filter((p) => p.cx >= bx && p.cx < bx + 8 && p.cy >= by && p.cy < by + 8); if (!F.length) return;
    const who = (x: number, y: number) => { let b = F[0]!, d = 1e9; for (const p of F) { const q = Math.max(Math.abs(p.cx - x), Math.abs(p.cy - y)) + Math.hypot(p.cx - x, p.cy - y) * 0.1; if (q < d) { d = q; b = p; } } return b.people; };
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = bx + i, y = by + j; if (L.plain(M.face, x, y) !== 'built') continue; this.spots.push({ cx: x, cy: y, who: who(x, y), next: who(x + 1, y), below: who(x, y - 1), dir: V(...L.spot(M.face, x, y)), seed: hash32(0x57ee, x, y) }); } this.mid.set(...L.spot(M.face, bx + 3.5, by + 3.5)); for (const p of M.plots) if (p.ward === ward) this.courts.push(V(...L.spot(M.face, p.cx, p.cy)));
  }
  update(dt: number, c: Ctx) {
    const b = this.body, n = this.f.copy(c.near), R = b.def.radius, l = n.length(); if (!this.spots.length || l - R > 900) { if (this.up.size) this.drop(); return; } n.divideScalar(l); if (n.distanceTo(this.mid) * R > 1500) { if (this.up.size) this.drop(); return; }
    const reign = reignOf(c), g = reign.grip(this.ward), st = g < 25 ? 2 : g >= 85 ? 0 : 1; if (st !== this.state) { this.state = st; this.drop(); }
    if ((this.look -= dt) < 0) { this.look = 0.4; let made = false; for (const s of this.spots) { const d = s.dir.distanceTo(n) * R, had = this.up.get(s); if (had && d > NEAR + 60) { had.dispose(); this.up.delete(s); } else if (!had && d < NEAR && !made && this.L) { made = true; this.up.set(s, new Street(s, this.L, this.face, b, c, st)); } } }
    for (const s of this.up.values()) s.update(dt, c); if (!c.feet || c.room) { if (this.kite) this.kite.visible = false; return; }
    // Two tunes at most: whoever's street it is, and whoever's is next to it. Courts have music of their own.
    let court = 1e9; for (const d of this.courts) court = Math.min(court, d.distanceTo(n) * R); let a: Spot | null = null, da = 1e9, o: Spot | null = null, dz = 1e9; for (const s of this.spots) { const d = s.dir.distanceTo(n) * R; if (d < da) { a = s; da = d; } } if (a) for (const s of this.spots) { const d = s.dir.distanceTo(n) * R; if (s.who !== a.who && d < dz) { o = s; dz = d; } } const loud = clamp((court - 80) / 40, 0, 1) * (st === 0 ? 0.3 : 0.62); if (a && loud > 0.03) { this.tune.play(a.who, loud * (o ? clamp(0.5 + (dz - da) / 160, 0.5, 1) : 1)); if (o && dz - da < 110) this.tune.play(o.who, loud * clamp(0.5 - (dz - da) / 220, 0, 0.5)); }
    // The children. They see everything, and they are told off for it by everybody and by nobody.
    if (court < 90) { if (this.kite) this.kite.visible = false; return; } if ((this.say -= dt) < 0 && !c.talk.isOpen) { const P = (l: readonly string[]) => l[Math.floor(this.r.next() * l.length)]!; if (st === 2) { c.shout('A child on a roof', P(KITES.free)); this.say = 90; } else if (this.warned) { c.shout('A child on a roof', P(KITES.all)); this.warned = 0; this.say = 150 + this.r.next() * 120; } else if (this.r.next() < 0.3) { c.shout('A child on a roof', P(KITES.late)); this.say = 120; } else { c.shout('A child on a roof', P(KITES.warn)); c.audio.whistle(); this.warned = 1; this.say = 26; } }
    this.fly(n, c.time, this.warned > 0);
  }
  /** The red one, over the nearest roofs, for as long as it means something. */
  private fly(n: THREE.Vector3, t: number, on: boolean) {
    if (!on && !this.kite) return; if (!this.kite) { const k = new Kit(), s = 3.4; k.glow([1, 0.1, 0.05], 1.1).tri([0, 1.3 * s, 0], [-s, 0.2 * s, 0], [0, 0, 0.7]); k.tri([0, 1.3 * s, 0], [0, 0, 0.7], [s, 0.2 * s, 0]); k.glow([1, 0.45, 0.1], 1.1).tri([-s, 0.2 * s, 0], [0, -1.6 * s, 0], [0, 0, 0.7]); k.tri([s, 0.2 * s, 0], [0, 0, 0.7], [0, -1.6 * s, 0]); for (let i = 0; i < 9; i++) k.tri([0, -1.6 * s - i, 0], [i % 2 ? 0.7 : -0.7, -1.6 * s - i - 0.5, 0], [0, -1.6 * s - i - 1, 0]); const st = this.up.values().next().value as Street | undefined; if (!st) return; this.mat = st.stuff(); this.geo = k.build(); this.kite = new THREE.Mesh(this.geo, this.mat!); this.kite.frustumCulled = false; this.body.group.add(this.kite); }
    this.kite.visible = on; if (!on) return; const e = V(0, 1, 0).cross(n).normalize(), q = this.kite.quaternion; this.kite.position.copy(n).multiplyScalar(this.body.def.radius + this.h(n) + 46 + 3 * Math.sin(t * 0.9)).addScaledVector(e, 30 + 6 * Math.sin(t * 0.5)); q.setFromUnitVectors(V(0, 1, 0), n); q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.3 * Math.sin(t * 1.1)));
  }
  private h(n: THREE.Vector3) { return this.body.heightAt(n); }
  private drop() { for (const s of this.up.values()) s.dispose(); this.up.clear(); if (this.kite) { this.kite.removeFromParent(); this.geo?.dispose(); this.kite = null; } }
  dispose() { this.gone = true; void this.gone; this.drop(); this.tune.dispose(); }
}
