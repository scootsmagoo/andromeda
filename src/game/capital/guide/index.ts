import * as THREE from 'three';
import { armsOf, signpost } from '../../../render/capital/guide';
import { Plates } from '../../../render/capital/shophall';
import type { PlanetBody } from '../../../render/planet';
import { Seat } from '../../../render/seat';
import { Kit } from '../../../render/stationkit';
import { thingMat } from '../../../render/things';
import { WARDS, metropole, wardAt, type WardId } from '../../../universe/capital';
import { cornerOf, type Corner } from '../../../universe/capital/guide/corners';
import { HOSTS } from '../../../universe/capital/guide/hosts';
import type { Block, CityLayout } from '../../../universe/citylayout';
import type { Act, Ctx, Layer, Sight } from '../../field';
import type { WardKit } from '../kit';
import { reignOf } from '../reign';
import { control, told } from './control';
import { PRIZES, plotPos, plots, seenOf } from './model';
import { Radio } from './radio';
import { Stand, type Port } from './stand';
import { HOSTED } from './ways';

/**
 * What the Metropole does for people who have never been there: somebody on the radio on the way down, somebody at every port, a signpost
 * wherever one ward turns into another, and the first time a few words in the street. Also keeps the list of what has been seen.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();
const SEE = 92, POSTS = 5, POST_FAR = 210;
/** Blocks about: patch axes have +x the block's own and +z the block's turned about. */
const turnOf = (L: CityLayout, o: Pick<Block, 'face' | 'cx' | 'cy' | 'lu' | 'lv'>, d: THREE.Vector3) => { const x = V(0, 1, 0).cross(d).normalize(), eu = V(...L.at(o, 10, 0, [0, 0, 0])).sub(d); eu.addScaledVector(d, -eu.dot(d)).normalize(); return Math.atan2(V().crossVectors(x, eu).dot(d), x.dot(eu)); };
interface Post { c: Corner; at: THREE.Vector3; g: THREE.Group; bin: { dispose(): void }[] }

class Guide implements Layer {
  private L: CityLayout | null = null; private ports: Port[] | null = null; private stand: Stand | null = null; private radio: Radio; private posts = new Map<number, Post>(); private corners = new Map<number, Corner | null>();
  private wait = 0; private spots: { id: string; at: THREE.Vector3 }[] | null = null;
  // On the way down: what has been said of this visit, and who is flying.
  private said = { high: false, over: false, out: false }; private flew = false; private quiet = 2; private n = Math.floor(Math.random() * 9); private tale = 0; private pause = 3.5;
  constructor(private body: PlanetBody, private c: Ctx) { this.radio = new Radio(c.audio); }
  update(dt: number, c: Ctx) {
    this.c = c; const l = c.near.length(), up = l - this.body.def.radius; this.quiet -= dt;
    const L = c.city?.layout ?? null; if (L !== this.L) { this.L = L; this.clear(); }
    this.fly(dt, up); if (this.stand) this.stand.update(dt, c); if (up > 2500 || !L || L.empty) { if (this.stand || this.posts.size) this.clear(); return; }
    for (const p of this.posts.values()) p.g.visible = !c.room; if ((this.wait -= dt) > 0) return; this.wait = 0.35; const M = metropole(L); if (!M) return;
    if (!c.room) this.near(L, M); if (c.feet && !c.room) this.been(); if (c.feet && !c.room) this.tell();
  }
  /** One thing to put up at a time: whoever is at the nearest port, or a signpost. */
  private near(L: CityLayout, M: { face: number; x0: number; y0: number }) {
    const d = a.copy(this.c.near).normalize(), R = this.c.near.length(); if (!this.ports) { this.ports = this.find(L, M); return; }
    let best: Port | null = null, bd = 700; for (const p of this.ports) { const e = p.dir.distanceTo(d) * R; if (e < bd) { bd = e; best = p; } }
    if (this.stand && this.stand.port !== best && this.stand.port.dir.distanceTo(d) * R > 850) { this.stand.dispose(); this.stand = null; } if (best && !this.stand) { this.stand = new Stand(this.measure(L, best), this.body, this.c, this.radio); return; }
    for (const [k, p] of this.posts) if (p.at.distanceTo(this.c.near) > POST_FAR + 50) { this.drop(p); this.posts.delete(k); } const q = L.toCell(d.x, d.y, d.z); if (q.face !== M.face) return;
    let c0: Corner | null = null, o0: Block | null = null, e0 = POST_FAR; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (q.cx + i) * 8192 + q.cy + j; if (this.posts.has(k)) continue; if (this.corners.get(k) === null) continue; const o = L.fetch(q.face, q.cx + i, q.cy + j); if (!o || o.ruins?.length) continue; let c = this.corners.get(k); if (c === undefined) { c = cornerOf(L, o); if (this.corners.size > 400) this.corners.clear(); this.corners.set(k, c); } if (!c) continue; const e = b.set(...L.at(o, c.x, -c.z, [0, 0, 0])).distanceTo(d) * R; if (e < e0) { e0 = e; c0 = c; o0 = o; } }
    if (c0 && o0 && this.posts.size < (this.c.world.lean < 1 ? 3 : POSTS)) this.posts.set(c0.key, this.post(L, o0, c0));
  }
  /** One port to a ward, which the map of it has known all along. */
  private find(L: CityLayout, M: { face: number; x0: number; y0: number }): Port[] {
    const o: Port[] = [], at = (L as unknown as { worldPort(f: number, x: number, y: number): boolean }).worldPort.bind(L); for (let x = 0; x < 32; x++) for (let y = 0; y < 32; y++) if (at(M.face, M.x0 + x, M.y0 + y)) { const w = wardAt(L, M.face, M.x0 + x, M.y0 + y); if (w) o.push(Object.assign({ ward: w, dir: V(...L.spot(M.face, M.x0 + x, M.y0 + y)).normalize(), h: NaN, turn: 0 }, { cx: M.x0 + x, cy: M.y0 + y, face: M.face })); } return o;
  }
  private measure(L: CityLayout, p: Port): Port { if (Number.isNaN(p.h)) { const q = p as Port & { face: number; cx: number; cy: number }, o = L.fetch(q.face, q.cx, q.cy); p.h = o ? o.ground + (o.slab?.t ?? 0) : this.body.heightAt(p.dir); if (o) p.turn = turnOf(L, o, p.dir); } return p; }
  private post(L: CityLayout, o: Block, c: Corner): Post {
    const dir = V(...L.at(o, c.x, -c.z, [0, 0, 0])).normalize(), seat = new Seat(this.body, dir, this.body.heightAt(dir), turnOf(L, o, V(...L.at(o, 0, 0, [0, 0, 0])).normalize())), g = new THREE.Group(), bin: { dispose(): void }[] = [], k = new Kit(), arms = armsOf(c.fingers.map((f) => f.to), c.fingers.map((f) => f.big)), coat = (f: Corner['fingers'][number]) => (f.big ? HOSTS[(Object.keys(WARDS) as WardId[]).find((w) => WARDS[w].name === f.text)!].coat.map((v) => v * 0.55) : [0.03, 0.05, 0.045]) as [number, number, number];
    signpost(k, arms, c.fingers.map(coat)); const geo = k.build(); bin.push(geo); const m = new THREE.Mesh(geo, thingMat(this.c.world, this.body.lit).mat); m.castShadow = true; g.add(m); const P = new Plates({ group: g, own: (t) => { bin.push(t); return t; } }, 1, 8, 1024);
    // A plate on both faces of every arm, and each says the same.
    arms.forEach((r, i) => { const f = c.fingers[i]!, mid = (0.14 + r.w) / 2, cs = Math.cos(r.a), sn = Math.sin(r.a); for (const s of [0, Math.PI]) { const e = s ? -0.031 : 0.031; P.put([cs * mid + sn * e, r.y, -sn * mid + cs * e], r.a + s, r.w - 0.16, r.h * 0.84, f.big ? f.text.toUpperCase() : f.text, coat(f), undefined, f.far || undefined); } }); P.build(0.62);
    g.position.copy(seat.origin); g.quaternion.copy(seat.quat); this.body.group.add(g); return { c, at: seat.origin.clone(), g, bin };
  }
  private drop(p: Post) { p.g.removeFromParent(); for (const q of p.bin) q.dispose(); }
  /** Standing in front of it is enough. */
  private been() {
    if (!this.spots) this.spots = plots().map((p) => ({ id: p.def.id, at: plotPos(p) })); const c = this.c, s = seenOf(c); for (const q of this.spots) { if (Math.abs(q.at.x - c.near.x) > SEE || q.at.distanceToSquared(c.near) > SEE * SEE || s.been.includes(q.id)) continue; s.been.push(q.id); c.keep(); const n = s.been.length, p = PRIZES[s.won], name = plots().find((x) => x.def.id === q.id)!.def.name; if (p && n === p.at) c.say(`${n} places seen`, 'Whoever is at the stand in any port has something for you'); else if (n < 3) c.say(`Seen: ${name}`, `${n} of ${this.spots.length}. It’s in your book: press M, then “Seen and done”`); }
  }
  /** The first time anybody walks about here, somebody tells them where they are. In the street, and in passing. */
  private tell() {
    const c = this.c, s = seenOf(c); if (s.told || c.talk.isOpen || !c.free || (this.pause -= 0.35) > 0) return; if ((this.stand && this.stand.far < 120) || HOSTED.far < 120) return; const T = told(reignOf(c)), l = T[this.tale++]; if (!l) { s.told = 1; c.keep(); c.say('A leaflet', 'Press M for the map of the Metropole, with everything on it'); return; } c.shout(...l); this.radio.say(l[1], 142, true); this.pause = 7.5;
  }
  private fly(dt: number, up: number) {
    const c = this.c, S = this.said, air = !c.feet && !c.craft.parked && !c.room; void dt; if (up > 200_000) { S.high = S.over = S.out = false; }
    const word = (w: Parameters<typeof control>[1], ward: WardId | null = null) => { const s = seenOf(c), first = w === 'high' && !s.told && !s.been.length, l = control(reignOf(c), w, this.n++, first, ward); c.shout('Metropole Control', l); this.radio.say(l, 168); this.quiet = 9; }, L = this.L;
    if (air && this.quiet < 0 && !c.talk.isOpen) {
      if (!S.high && up < 90_000 && up > 1500) { S.high = true; word('high'); }
      else if (up < 3500 && L && !L.empty && (!S.over || !S.out)) { const d = a.copy(c.near).normalize(), q = L.toCell(d.x, d.y, d.z), w = wardAt(L, q.face, q.cx, q.cy); if (w && !S.over) { S.over = S.high = true; word('over', w); } else if (!w && !S.out && !S.over) { S.out = true; word('out'); } }
    }
    if (this.flew && !air && c.craft.parked && up < 2500) { if (S.over && this.stand && this.stand.far < 160) word('down', this.stand.port.ward); S.over = S.out = false; S.high = true; } this.flew = air;
  }
  acts(feet: THREE.Vector3): Act[] { return this.stand ? this.stand.acts(feet) : []; }
  sights(feet: THREE.Vector3): Sight[] { return this.stand ? this.stand.sights(feet) : []; }
  collide(p: THREE.Vector3, r: number) { this.stand?.collide(p, r); for (const q of this.posts.values()) { const d = p.distanceTo(q.at), w = r + 0.16; if (d < w && d > 0.01) p.addScaledVector(b.copy(p).sub(q.at), (w - d) / d); } }
  floor(p: THREE.Vector3) { return this.stand && this.stand.far < 60 ? this.stand.floor(p) : -Infinity; }
  ceiling(p: THREE.Vector3) { return this.stand && this.stand.far < 60 ? this.stand.ceiling(p) : Infinity; }
  blocked(p: THREE.Vector3) { return !!this.stand && this.stand.far < 60 && this.stand.blocked(p); }
  /** For scripts. */ get now() { return { stand: this.stand, posts: [...this.posts.values()], ports: this.ports }; }
  private clear() { this.stand?.dispose(); this.stand = null; for (const p of this.posts.values()) this.drop(p); this.posts.clear(); this.corners.clear(); this.ports = null; }
  dispose() { this.clear(); this.radio.dispose(); }
}
const kit: WardKit = { layer: (b, c) => new Guide(b, c) };
export default kit;
