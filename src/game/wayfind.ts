import { WARDS, isPrime, plotOn, wardAt } from '../universe/capital';
import * as THREE from 'three';
import { clamp, damp, smoothstep, type Vec3 } from '../core/math';
import { hash32 } from '../core/rng';
import type { PlanetBody } from '../render/planet';
import { FACTIONS } from '../universe/civ';
import { AVENUE, DISTRICT, roadHalf, walkWidth, type CityLayout } from '../universe/citylayout';
import { Streets, along, districtName, faceOf, gridAt, placeName, streetName, wardName } from '../universe/citymap';
import { faceDir } from '../universe/cubesphere';
import { PURPOSES } from '../universe/character';
import { netsNear } from '../universe/transit';
import { stopAt, stopSub } from '../ui/transitmap';
import { civicName, placesAt, townWords } from '../universe/townplaces';
import { PEOPLES } from '../universe/peoples';
import { tierName } from '../universe/colony';
import { encodeAddress } from '../universe/galaxy';
import { KEEPER_LABEL } from '../universe/keepers';
import type { House, Trade } from '../universe/quarter';
import type { Marker } from '../ui/hud';
import { CityMap, type MapPlace } from '../ui/citymap';
import { Atlas } from '../ui/mapink';
import { Chart, MiniMap } from '../ui/minimap';
import type { BlipKind } from '../ui/glyphs';
import { WHEELS } from './countryside';
import { CountryMap, mapped } from './countrymap';
import { WORD, type SpotKind } from '../universe/finder';
import type { Game } from './game';

const V = () => new THREE.Vector3();
/** How high over a town the map stays, and how low the ship has to come for it: metres. */
const HIGH = 1700, LOW = 1300;
/** Redraws a second, and seconds between looking round for things to show. */
const RATE = 1 / 30, LOOK = 0.3;
const INK = '#ff7fae';

/** Knows where in town the player is, what is worth pointing at, and the way there. Feeds the round map and the large one. */
export class Wayfinder {
  readonly chart = new Chart();
  readonly mini: MiniMap;
  readonly big: CityMap;
  /** Where the player asked to be taken, planet axes. */
  way: { body: PlanetBody; pos: THREE.Vector3; name: string } | null = null;
  private atlas: Atlas | null = null;
  /** Neither in a town nor in a colony of one's own: out in the open, on foot or on wheels. */ wild = false; private country = new CountryMap();
  private streets: Streets | null = null;
  private by: 'foot' | 'car' | 'ship' = 'foot';
  private body: PlanetBody | null = null;
  private speed = 0;
  private high = 0;
  private inTown = false;
  private wait = 0;
  private look = 0;
  private read = 0;
  /** The street being walked along, which is not given up at every corner. */
  private on = { axis: 0 as 0 | 1, line: -1 };
  private goal = { rank: Infinity, d: 0, own: false, pos: V() };
  private path: { grid: number[]; pts: Float64Array; face: number; to: THREE.Vector3; at: number } | null = null;
  private tried = -9;
  private pad = { at: V().setScalar(1e12), pos: null as THREE.Vector3 | null, t: -99 };
  private clock = 0;
  /** What the last drawing showed. */ private pic = { span: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, at: new THREE.Vector3(), t: -9 };
  /** Milliseconds the last drawing took, for tests. */
  cost = 0;

  constructor(private g: Game, root: HTMLElement) {
    this.mini = new MiniMap(g.hud.root);
    this.big = new CityMap(root, {
      close: () => g.closeTown(), blip: () => g.audio.blip(), way: () => this.way?.pos ?? null,
      mark: (at, name) => { this.send(at, name); this.gather(); this.steer(true); },
    });
  }

  /** Peoples' quarters and public buildings of this town, for the list of places: keys start with `kin:`. */
  venues() { return this.inTown && this.atlas ? placesAt(this.atlas.L, dir).map((p) => ({ trade: `kin:${p.key}`, icon: p.kind, name: p.name, label: p.sub, about: p.about, where: p.site?.name ?? 'This district' })) : []; }
  /** Where to be put down for one of those, and which way to look. Planet axes. */
  stop(key: string): { pos: THREE.Vector3; look: THREE.Vector3; name: string } | null {
    const b = this.body, p = b && key.startsWith('kin:') && this.inTown && this.atlas ? placesAt(this.atlas.L, dir).find((q) => `kin:${q.key}` === key) : null;
    if (!b || !p) return null;
    const u = V().set(...p.step), look = V().set(...p.dir).sub(u);
    return { name: p.name, pos: u.clone().multiplyScalar(b.def.radius + b.heightAt(u)), look: look.addScaledVector(u, -look.dot(u)).normalize() };
  }
  send(at: { x: number; y: number; z: number } | null, name = '') { this.way = at && this.body ? { body: this.body, pos: V().set(at.x, at.y, at.z), name } : null; this.path = null; }

  // ---- Every frame

  update(dt: number) {
    const G = this.g;
    this.clock += dt;
    const on = this.locate() && !G.hud.root.classList.contains('off') && G.save.minimap;
    if (this.way && this.way.body !== this.body && this.body) this.way = null;
    if (this.way && this.inTown && this.by !== 'ship' && this.way.pos.distanceTo(me) < (this.by === 'car' ? 22 : 13)) { G.hud.toast('You have arrived', this.way.name); G.audio.confirm(); this.way = null; this.path = null; this.look = 0; }
    if (on !== this.mini.on) { this.mini.show(on); if (on) this.wait = this.look = this.read = 0; }
    if (!on) return;
    const q = this.chart, k = damp(this.by === 'ship' ? 1.6 : 2.2, dt);
    q.span += (this.scope() - q.span) * k;
    q.drop += ((this.by === 'foot' ? 0 : 0.38 * smoothstep(3, 16, this.speed)) - q.drop) * k;
    if ((this.look -= dt) <= 0) { this.look = LOOK; this.gather(); this.steer(false); }
    if ((this.read -= dt) <= 0) { this.read = 0.35; this.name(); }
    const hunted = G.law.seen, hunt = q.hunt; hunt.r = hunted && this.inTown ? G.law.circle : 0; if (hunted) { hunt.x = hunted.at.x; hunt.y = hunted.at.y; hunt.z = hunted.at.z; }
    q.police.list = G.law.units; q.police.n = this.inTown ? G.law.count : 0;
    if ((this.wait -= dt) > 0) return;
    this.wait = Math.max(0, this.wait + RATE);
    const t0 = performance.now();
    this.trim();
    this.moving();
    // Nobody moving and nothing turning: five times a second will do for whatever else may have changed on it.
    const P = this.pic, v = q.view, still = !q.dotCount && !q.police.n && !q.hunt.r && Math.abs(q.span - P.span) < q.span * 0.002 && Math.abs(v.x - P.x) + Math.abs(v.y - P.y) + Math.abs(v.z - P.z) + Math.abs(q.face.x - P.fx) + Math.abs(q.face.y - P.fy) + Math.abs(q.face.z - P.fz) < 0.002 && P.at.distanceToSquared(me) < 0.01;
    if (!still || this.clock - P.t > 0.2) { P.span = q.span; P.x = v.x; P.y = v.y; P.z = v.z; P.fx = q.face.x; P.fy = q.face.y; P.fz = q.face.z; P.at.copy(me); P.t = this.clock; this.mini.draw(q); }
    this.atlas?.work(1.5);
    this.cost = performance.now() - t0;
  }

  /** Fills in where the player is. True if there is a town or a colony there to draw. */
  private locate(): boolean {
    const G = this.g, f = G.flight, w = G.walker, q = this.chart;
    let b: PlanetBody | null = null;
    if (G.mode === 'foot' && w?.on.body) {
      const c = G.cars.at;
      b = w.on.body;
      this.by = c ? 'car' : 'foot';
      me.copy(c ? c.pos : w.pos); face.copy(c ? c.fwd : w.facing);
      this.speed = c ? Math.abs(G.cars.speed) : w.speed;
      this.high = c ? G.cars.height(w.on) : 0;
    } else if (G.mode === 'ship' && f.attached && !f.berth && f.mode !== 'pulse' && !f.attached.giant) {
      b = f.attached;
      this.by = 'ship';
      b.toLocal(f.pos, me); face.set(0, 0, -1).applyQuaternion(f.quat).applyQuaternion(turn.copy(b.quat).invert());
      this.speed = f.mode === 'landed' ? 0 : f.speed;
      this.high = f.mode === 'landed' ? 0 : f.clear;
    }
    this.body = b;
    this.inTown = false;
    if (!b || this.high > (this.mini.on ? HIGH : LOW)) return false;
    const city = G.locals.city, L = city?.body === b && !city.layout.empty ? city.layout : null;
    dir.copy(me).normalize();
    this.inTown = !!L && (L.world || !!L.terrain.cityAt(dir.x, dir.y, dir.z, this.mini.on ? 1.12 : 1.04));
    if (this.inTown && this.atlas?.L !== L) this.chartOf(L!, b);
    q.atlas = this.inTown ? this.atlas : null;
    const S = this.inTown || G.homes.here?.body !== b ? null : G.homes.here, c = S && this.by !== 'ship' ? G.homes.at(f1.copy(me).applyQuaternion(b.quat).add(b.pos), 60) : null;
    if (!S || !c) q.hamlet = null;
    else {
      const stamp = c.built.reduce((n, o) => hash32(n, o.x * 10, o.z * 10, o.done <= G.save.purse.clock ? 1 : 0), c.built.length).toString();
      if (q.hamlet?.stamp !== stamp) q.hamlet = { at: S.origin, x: V().set(1, 0, 0).applyQuaternion(S.quat), z: V().set(0, 0, 1).applyQuaternion(S.quat), size: 180, built: c.built as readonly House[], ready: (o) => o.done <= G.save.purse.clock, stamp };
    }
    q.me.x = me.x; q.me.y = me.y; q.me.z = me.z;
    q.face.x = face.x; q.face.y = face.y; q.face.z = face.z;
    // The way the camera looks. Straight down has no direction, so then it is whatever is at the top of the screen.
    const cam = G.world.camera.quaternion;
    turn.copy(b.quat).invert();
    f1.set(0, 0, -1).applyQuaternion(cam).applyQuaternion(turn);
    if (Math.abs(f1.dot(dir)) > 0.94) f1.set(0, 1, 0).applyQuaternion(cam).applyQuaternion(turn);
    q.view.x = f1.x; q.view.y = f1.y; q.view.z = f1.z;
    q.storeys = this.by !== 'ship';
    this.wild = !this.inTown && !q.hamlet && this.by !== 'ship' && !!b.terrain && !G.field.inside && !G.homes.building && this.high < 400;
    q.land = this.inTown ? null : this.country; if (this.wild) this.country.update(b, me, q.span);
    return this.inTown || !!q.hamlet || this.wild;
  }
  private chartOf(L: CityLayout, b: PlanetBody) {
    this.atlas?.dispose();
    this.atlas = new Atlas(L, b.def.seed, !!b.def.ocean, (planet, block) => hash32(planet, block, 0x9a));
    this.streets = new Streets(L);
    this.path = null;
    this.on.line = -1;
    this.pad.t = -99;
  }
  /** Metres from the middle of the map to its rim: more of them the faster and the higher. */
  private scope() {
    if (this.wild) return this.by === 'foot' ? 210 + this.speed * 6 : clamp(300 + this.speed * 7, 300, 620);
    if (this.by === 'foot') return this.chart.hamlet ? 95 : this.g.downtown.inside(me, 12) ? 84 : 128 + this.speed * 4;
    if (this.by === 'car') return clamp(150 + this.speed * 3 + this.high * 0.8, 150, 900);
    return this.high ? clamp(330 + this.speed * 0.9 + this.high * 0.75, 330, 2200) : 190;
  }

  // ---- What there is

  /** Looks round for everything worth a mark, least important first. */
  private gather() {
    const G = this.g, q = this.chart, b = this.body, D = G.downtown, foot = this.by !== 'ship';
    q.count = 0;
    this.goal.rank = Infinity;
    if (!b) return;
    const home = (p: THREE.Vector3) => b.toLocal(p, f2), near = (p: THREE.Vector3, r: number) => p.distanceTo(me) < r;
    if (!this.inTown) {
      for (const k of G.locals.people?.keepers() ?? []) q.put(k.role, home(k.pos), false, KEEPER_LABEL[k.role].shop);
      if (this.wild) this.outside(b);
      if (G.flight.mode !== 'fly') q.put('ship', home(G.flight.pos), true, 'Your ship');
      this.party(b);
      return;
    }
    q.nets = netsNear(this.atlas!.L, faceOf(this.atlas!.L.N, dir.x, dir.y, dir.z, here), clamp(Math.floor(here.x), 0, this.atlas!.L.N - 1), clamp(Math.floor(here.y), 0, this.atlas!.L.N - 1), 7); q.time = G.time;
    const A = this.atlas!, quarter = D.here?.body === b ? D.here.origin : null, there = quarter ? quarter.distanceTo(me) : Infinity;
    for (const f of A.fixtures.values()) {
      if (f.kind === 'quarter' && there < 1e5) continue;
      const s = A.spot(f.face, f.x, f.y);
      if (near(f1.set(s.x, s.y, s.z).multiplyScalar(me.length()), q.span * 1.2)) q.put(f.kind, f1, false, f.kind === 'port' ? 'Landing pads' : f.kind === 'quarter' ? 'Old quarter' : placeName(A.L, 'landmark', f.key)!);
    }
    for (const p of placesAt(A.L, dir)) if (near(f1.set(...p.dir).multiplyScalar(me.length()), q.span * 1.2)) q.put(p.kind, f1, false, p.name, p.sub);
    const shops = foot && there < 260 && q.span < 190;
    if (quarter && (there > 100 || !foot) && !shops) q.put('quarter', quarter, there < 700, D.name, 'Shops');
    const sights = quarter && foot ? D.sights(me) : [];
    if (quarter && shops) for (const { trade, name, label } of D.list()) {
      const at = this.shop(trade);
      if (at && !sights.some((s) => s.key === `q:${trade}` && (s.goal || s.label.endsWith('wants a word')))) q.put(trade, at, false, name, label);
    }
    if (q.span < 190) for (const k of G.locals.people?.keepers() ?? []) if (near(home(k.pos), 420)) q.put(k.role, f2, false, KEEPER_LABEL[k.role].shop, k.name);
    const C = G.cars.left;
    for (let i = 0; i < C.length; i++) if (C[i]!.planet === b) q.put('car', C[i]!.pos, foot && i === C.length - 1 && near(C[i]!.pos, 900), 'Your car', 'Where you left it');
    const T = G.flight.target;
    if (T?.city && T.body === b && T.pos.distanceTo(f1.copy(me).applyQuaternion(b.quat).add(b.pos)) > T.city.radius * 1.1) q.put('target', home(T.pos), true, T.name, 'Next town');
    if (foot) q.put('ship', home(G.flight.pos), true, 'Your ship');
    for (const w of G.locals.people?.waiting(f1.copy(me).applyQuaternion(b.quat).add(b.pos)) ?? []) if (!D.owns(w.guest.id) && !w.guest.meet && w.guest.id !== 'saga') q.put('wish', home(w.pos), false, w.guest.name, w.guest.note);
    this.errands(b);
    for (const s of sights) {
      const fav = s.key[0] === 'f', wish = s.label.endsWith('wants a word');
      if (fav) { q.put('favour', s.pos, s.goal, s.label, D.goal()?.title ?? ''); if (s.goal) this.aim(s.pos, 2); }
      else if (wish && !s.goal) q.put('wish', s.pos, false, s.label, s.sub);
      else if (s.goal) { q.put(s.key.slice(2) as BlipKind, s.pos, true, s.label, s.sub); this.aim(s.pos, 4); }
    }
    for (const c of G.locals.traffic?.contacts ?? []) if (c.hostile && near(home(c.pos), 4000)) q.put('foe', f2, true, c.name, 'Hostile');
    if (this.way) { q.put('way', this.way.pos, true, this.way.name); this.aim(this.way.pos, 1, true); }
  }
  /** Farms, hamlets, ruins and whatever else has been noticed out here, and any town within a drive. */
  private outside(b: PlanetBody) {
    const G = this.g, q = this.chart, R = b.def.radius, put = (s: { id: string; kind: string; name: string; dir: THREE.Vector3; h: number }) => { f1.copy(s.dir).multiplyScalar(R + s.h); const d = f1.distanceTo(me), seen = G.field.has(s as never, 'seen'); if (d > q.span * 1.3 || (!seen && d > 1500)) return; q.put(s.kind in WORD ? (s.kind as SpotKind) : 'works', f1, false, s.name, WORD[s.kind as SpotKind]?.one ?? ''); };
    for (let i = this.country.lots.length - 1; i >= 0; i--) { const l = this.country.lots[i]!; if (mapped(l)) put(l); }
    for (const s of G.field.about) if (!('road' in s)) put(s);
    const C = G.cars.left; for (let i = 0; i < C.length; i++) if (C[i]!.planet === b) q.put('car', C[i]!.pos, this.by === 'foot' && i === C.length - 1 && C[i]!.pos.distanceTo(me) < 900, 'Your car', 'Where you left it');
    const T = G.flight.target; if (T?.city && T.body === b) q.put('target', b.toLocal(T.pos, f2), true, T.name);
  }
  /** Contracts and the story, when they lead somewhere on this world. */
  private errands(b: PlanetBody) {
    const G = this.g, star = G.world.sys.star, L = this.atlas!.L, site = L.world ? null : L.terrain.cityAt(dir.x, dir.y, dir.z, 1.15), here = site ? `c${b.def.id}-${site.index}` : `p${b.def.id}`, goal = G.saga.goal(), address = encodeAddress(star);
    const spot = (key: string, kind: BlipKind, name: string, sub: string) => {
      if (key === here) {
        const guest = kind === 'story' ? G.locals.people?.waiting(f1.copy(me).applyQuaternion(b.quat).add(b.pos)).find((w) => w.guest.id === 'saga') : null, at = guest ? b.toLocal(guest.pos, f2) : this.berth(L);
        if (!at) return;
        this.chart.put(kind, at, true, name, sub);
        this.aim(at, 3);
      } else {
        const m = key[0] === 'c' ? G.locals.marks.find((q) => q.key === key && q.body === b) : null;
        if (m) this.chart.put(kind, b.toLocal(m.pos, f2), true, m.name, sub);
      }
    };
    const job = G.save.purse.jobs.find((j) => j.to.star === address && j.to.key === here) ?? G.save.purse.jobs.find((j) => j.to.star === address);
    if (job) spot(job.to.key, 'job', job.to.name, 'Delivery');
    if (goal?.star?.seed === star.seed) spot(goal.key, 'story', goal.title, 'The story');
  }
  /** The nearest pad. Looked up now and then, since on a city world it takes some looking. */
  private berth(L: CityLayout) {
    const p = this.pad;
    if (this.clock - p.t > 4 && (p.at.distanceTo(me) > 150 || p.t < 0)) {
      const o = L.pad(dir.x, dir.y, dir.z, 9000);
      p.t = this.clock; p.at.copy(me);
      p.pos = o ? V().set(...o.dir).multiplyScalar(L.R + o.h) : null;
    }
    return p.pos;
  }
  private shop(t: Trade) { return this.g.locals.regulars.find((r) => r.id === `q:${t}`)?.post?.pos ?? null; }
  private aim(p: THREE.Vector3, rank: number, own = false) {
    const g = this.goal, d = p.distanceTo(me);
    if (rank > g.rank || (rank === g.rank && d >= g.d)) return;
    g.rank = rank; g.d = d; g.own = own; g.pos.copy(p);
  }
  private party(b: PlanetBody) {
    const q = this.chart, w = this.g.walker;
    q.mateCount = 0;
    if (!w?.on.body || w.on.body !== b || this.by === 'ship') return;
    for (const p of this.g.cabin.feet()) { if (q.mateCount * 3 >= q.mates.length) break; p.toArray(q.mates as unknown as number[], q.mateCount++ * 3); }
  }
  private moving() {
    const q = this.chart, b = this.body!, T = this.inTown ? this.g.locals.city?.traffic : null;
    // Crew only ever walk, so ten times a second is plenty, and there are at most two of them.
    if ((this.beat = (this.beat + 1) % 3) === 0) this.party(b);
    q.time = this.g.time;
    q.dotCount = T && q.span < 440 ? T.dots(me, q.span * (1 + q.drop), q.dots) : 0;
    if (this.wild && WHEELS.body === b) for (const w of WHEELS.list) { const o = q.dotCount * 4; if (o + 4 > q.dots.length) break; q.dots[o] = w.pos.x - me.x; q.dots[o + 1] = w.pos.y - me.y; q.dots[o + 2] = w.pos.z - me.z; q.dots[o + 3] = 0; q.dotCount++; }
  }
  private beat = 0;

  // ---- The way there

  /** Works out the way to whatever matters most, if it is not known or the player has left it. */
  private steer(now: boolean) {
    const g = this.goal, S = this.streets, p = this.path;
    if (!S || !this.inTown || this.by === 'ship' || g.rank === Infinity || g.d < 24 || g.d > 16_000) { this.path = null; this.chart.legs = 0; return; }
    const N = S.L.N, face = faceOf(N, dir.x, dir.y, dir.z, here);
    const same = p && p.face === face && p.to.distanceTo(g.pos) < 4;
    if (same && !now && along(p.grid, here.x, here.y, foot) >= 0 && foot[2] < 0.2) return;
    if (!now && this.clock - this.tried < 0.7) return;
    this.tried = this.clock;
    f1.copy(g.pos).normalize();
    // Round the corner of the world the grid is another one: go as far as this one does.
    if (!gridAt(N, face, f1.x, f1.y, f1.z, there)) { this.path = null; this.chart.legs = 0; return; }
    const grid = S.route(face, here.x, here.y, clamp(there.x, 0.01, N - 0.01), clamp(there.y, 0.01, N - 0.01));
    if (!grid) { this.path = null; this.chart.legs = 0; return; }
    const n = grid.length / 2, pts = new Float64Array((n + 1) * 3), R = me.length();
    for (let i = 0; i < n; i++) { const s = this.atlas!.spot(face, grid[i * 2]!, grid[i * 2 + 1]!); pts[i * 3] = s.x * R; pts[i * 3 + 1] = s.y * R; pts[i * 3 + 2] = s.z * R; }
    // The last few steps, from the kerb to the door.
    f1.multiplyScalar(R).toArray(pts as unknown as number[], n * 3);
    this.path = { grid, pts, face, to: g.pos.clone(), at: this.clock };
    this.trim();
  }
  /** Leaves off whatever of the way has been walked. */
  private trim() {
    const p = this.path, q = this.chart;
    if (!p) { q.legs = 0; return; }
    const N = this.streets!.L.N;
    if (!gridAt(N, p.face, dir.x, dir.y, dir.z, here)) return;
    const leg = along(p.grid, here.x, here.y, foot), rest = p.pts.length / 3 - leg - 1;
    if (q.route.length < (rest + 1) * 3) q.route = new Float64Array((rest + 9) * 3);
    faceDir(p.face, (foot[0] * 2) / N - 1, (foot[1] * 2) / N - 1, f3);
    const R = me.length();
    q.route[0] = f3[0] * R; q.route[1] = f3[1] * R; q.route[2] = f3[2] * R;
    for (let i = 0; i < rest * 3; i++) q.route[3 + i] = p.pts[(leg + 1) * 3 + i]!;
    q.legs = rest + 1;
    q.own = this.goal.own;
  }

  // ---- What it is called

  /** Seconds on foot here, and the towns that have been introduced: the first time one is out of the ship, it says who lives there and what runs. */
  private stood = 0; private met = new Set<number>();
  private name() {
    const G = this.g, M = this.mini, h = this.chart.hamlet;
    if (this.wild) { const r = this.country.road(me); const u = this.g.field.c.steads()[0], at = this.g.field.c.feet, in_ = u && at && at.distanceTo(V().copy(u.dir).setLength(at.length())) < Math.max(40, u.radius) ? u : null; return M.say(in_?.name ?? r?.name ?? 'Open country', r?.ends ?? this.body!.def.name); }
    if (!this.inTown) { const c = h && G.homes.here?.c; if (c) M.say(c.name, `Your ${tierName(c.folk.length).toLowerCase()}`); return; }
    const L = this.atlas!.L, N = L.N, f = faceOf(N, dir.x, dir.y, dir.z, here), cx = Math.floor(here.x), cy = Math.floor(here.y), b = L.brief(f, cx, cy), S = this.streets!, m = this.atlas!.S;
    if (this.by !== 'foot') this.stood = 0;
    else if (b && (this.stood += 0.35) > 2.4) {
      const s = L.scheme({ face: f, cx, cy, site: L.world ? null : L.terrain.cityAt(dir.x, dir.y, dir.z, 1.15) });
      if (!this.met.has(s.key)) { this.met.add(s.key); if (!isPrime(L) && (s.enclaves.length || s.civic.hub)) G.hud.announce(s.site?.name ?? districtName(L, f, cx, cy), townWords(s, this.chart.nets.flatMap((n) => n.lines.map((l) => l.mode))), 7); }
    }
    // The Metropole has wards of its own, and one name for where one is is enough.
    const own = wardAt(L, f, cx, cy), prime = isPrime(L), ward = own ? WARDS[own].name : b ? wardName(b.ward) : 'The edge of town', district = L.world && !own ? districtName(L, f, cx, cy) : '';
    const kin = b?.zone?.enclave;
    const under = prime ? district || ward : [ward, district].filter(Boolean).join(', ');
    // From up there one street is much like another.
    if (this.by === 'ship' && this.high > 160) return M.say(L.world ? district || ward : ward, L.world && !prime ? ward : '');
    if (b && G.downtown.inside(me, 2)) return M.say(G.downtown.name, under);
    // The great buildings have a name of their own, which is worth more than the street's.
    if (b?.zone?.civic === 'plot' && this.by !== 'ship') return M.say(plotOn(L, f, cx, cy)!.def.name, under);
    if (b?.zone?.civic && b.zone.civic !== 'heart' && b.zone.civic !== 'plot' && this.by !== 'ship') return M.say(civicName(L.scheme({ face: f, cx, cy, site: L.world ? null : L.terrain.cityAt(dir.x, dir.y, dir.z, 1.15) }), b.zone.civic)[0], under);
    if (kin && this.by !== 'ship') return M.say(kin.name, own ? under : `${PEOPLES[kin.people].of} quarter`);
    // Off the kerb by this much, along each of the two nearest lines.
    const off = (axis: 0 | 1) => { const v = axis ? here.y : here.x, line = Math.round(v); return { line, d: Math.abs(v - line) * m - roadHalf(line) - walkWidth(line) - 4, ok: S.road(f, axis, line, axis ? cx : cy) }; };
    const a = off(0), c = off(1), ina = a.ok && a.d < 0, inc = c.ok && c.d < 0, o = this.on;
    if (!ina && !inc && b) { const n = b.kind === 'port' ? 'The port' : placeName(L, b.kind, (f * 8192 + cx) * 8192 + cy); if (n) { o.line = -1; return M.say(n, under); } }
    // On a corner it is still the street one came by.
    if (!((o.axis === 0 && o.line === a.line && ina) || (o.axis === 1 && o.line === c.line && inc))) {
      const pick = ina && inc ? (rank(c.line) > rank(a.line) ? 1 : 0) : c.ok && (!a.ok || c.d < a.d) ? 1 : 0;
      if (!a.ok && !c.ok) return M.say('Open ground', under);
      o.axis = pick; o.line = pick ? c.line : a.line;
    }
    M.say(streetName(L, f, o.axis, o.line, o.axis ? cx : cy), under);
  }

  // ---- The large map, and the world

  /** Opens the large map. Says why not, if not. */
  open(): string | null {
    const G = this.g, b = this.body;
    if (!this.locate() || !this.inTown || !b) return this.chart.hamlet ? 'There is no map of your own colony' : 'There is no street map here. Maps only work in a city';
    this.gather();
    this.steer(true);
    const L = this.atlas!.L, A = this.atlas!, site = L.world ? null : L.terrain.cityAt(dir.x, dir.y, dir.z, 1.15), f = faceOf(L.N, dir.x, dir.y, dir.z, here), cx = clamp(Math.floor(here.x), 0, L.N - 1), cy = clamp(Math.floor(here.y), 0, L.N - 1), R = me.length(), D = G.downtown, out: MapPlace[] = [];
    const add = (kind: BlipKind, name: string, sub: string, p: { x: number; y: number; z: number }) => out.push({ kind, name, sub, at: { x: p.x, y: p.y, z: p.z } });
    if (this.by !== 'ship') add('ship', 'Your ship', G.deals.model.name[0]!.toUpperCase() + G.deals.model.name.slice(1), b.toLocal(G.flight.pos, f2));
    const kin = placesAt(L, dir), list = (k: string) => { for (const p of kin) if (p.kind === k) add(p.kind, p.name, p.sub, f2.set(...p.step).multiplyScalar(R)); };
    list('evening'); list('enclave');
    if (D.here?.body === b) {
      add('quarter', D.name, 'Shops and side jobs', D.here.origin);
      for (const { trade, name, label } of D.list()) { const p = this.shop(trade); if (p) add(trade, name, label, p); }
    }
    for (const k of G.locals.people?.keepers() ?? []) add(k.role, KEEPER_LABEL[k.role].shop, `${k.name}, by the pads`, b.toLocal(k.pos, f2));
    list('civic');
    const pad = this.berth(L), great = site ? L.plan(site) : this.great(L, f, cx, cy);
    if (pad) add('port', 'Landing pads', 'The nearest', pad);
    if (great) { const s = A.spot(great.face, great.cx + 0.5, great.cy + 0.5); add('landmark', placeName(L, 'landmark', (great.face * 8192 + great.cx) * 8192 + great.cy)!, 'The biggest landmark', { x: s.x * R, y: s.y * R, z: s.z * R }); }
    // Every station, nearest first: they are places to go, and to go from.
    const stops = new Map<string, MapPlace>();
    for (const p of this.chart.nets.flatMap((n) => n.stations.map((s) => ({ kind: 'station' as const, name: s.name, sub: stopSub(n, s), at: stopAt(L, n, s, R) }))).map((p) => ({ p, d: f1.set(p.at.x, p.at.y, p.at.z).distanceTo(me) })).sort((a, b) => a.d - b.d).map((q) => q.p)) { const had = stops.get(p.name); if (!had) stops.set(p.name, p); else if (!had.sub.includes(p.sub)) had.sub += `. ${p.sub}`; }
    out.push(...[...stops.values()].slice(0, 24));
    const plan = L.scheme({ face: f, cx, cy, site }), town = PURPOSES[plan.purpose];
    const who = FACTIONS[site?.faction ?? G.locals.city!.faction.id]!;
    this.big.open({ chart: this.chart, streets: this.streets!, places: out, title: site?.name ?? districtName(L, f, cx, cy), sub: `${town.label}. ${town.about} ${site ? `${who.name}, ${b.def.name}` : `One district of ${b.def.name}, a planet that is one big city`}`, limit: site ? { at: site, r: site.radius } : null });
    return null;
  }
  private great(L: CityLayout, face: number, cx: number, cy: number) {
    const X = cx - (cx % DISTRICT), Y = cy - (cy % DISTRICT);
    for (let i = 0; i < 4 * AVENUE; i++) for (let j = 0; j < 4 * AVENUE; j++) if (L.brief(face, X + i, Y + j)?.kind === 'landmark') return { face, cx: X + i, cy: Y + j };
    return null;
  }
  /** Where the player is headed, out in the world itself. */
  marks(out: Marker[]) {
    const w = this.way;
    if (!w || w.body !== this.body) return;
    // A place that is marked already only has to be marked in the right colour.
    const same = out.find((m) => m.label === w.name);
    if (same) { same.css = INK; same.edge = true; return; }
    const h = w.body.heightAt(f1.copy(w.pos).normalize());
    out.push({ key: 'way', pos: f1.multiplyScalar(w.body.def.radius + Math.max(h, w.body.def.ocean ? 0 : -1e9) + 4).applyQuaternion(w.body.quat).add(w.body.pos).clone(), label: w.name, kind: 'job', css: INK, edge: true });
  }
  /** Forgets the town. Call when leaving the world it is on. */
  leave() {
    if (this.big.isOpen) this.g.closeTown();
    this.mini.show(false);
    this.atlas?.dispose();
    this.atlas = this.chart.atlas = null;
    this.chart.hamlet = null; this.chart.land = null; this.country.leave(); this.wild = false;
    this.streets = null; this.path = null; this.way = null;
    this.chart.count = this.chart.legs = this.chart.mateCount = this.chart.dotCount = 0;
  }
}
const rank = (line: number) => (line % DISTRICT === 0 ? 2 : line % AVENUE === 0 ? 1 : 0);
const me = V(), face = V(), dir = V(), f1 = V(), f2 = V(), f3: Vec3 = [0, 0, 0], foot: Vec3 = [0, 0, 0], turn = new THREE.Quaternion(), here = { x: 0, y: 0 }, there = { x: 0, y: 0 };
