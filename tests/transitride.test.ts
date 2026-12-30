import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Ctx } from '../src/game/field';
import { GroundFooting } from '../src/game/footing';
import type { Mount } from '../src/game/ride';
import { StreetLife } from '../src/game/streetlife';
import { Transit } from '../src/game/towns/transit';
import { Walker } from '../src/game/walker';
import type { Coach, Halt } from '../src/render/transit';
import { CityLayout } from '../src/universe/citylayout';
import { FACTIONS, capitalStars } from '../src/universe/civ';
import { faceDir } from '../src/universe/cubesphere';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { MAKES, carOff, type Mode } from '../src/universe/transit';

// A pretend page: nothing here is looked at, only stood on.
const nothing: unknown = new Proxy(() => {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const box = () => ({ style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, append() {}, remove() {}, getContext: () => nothing });
Object.assign(globalThis, { document: { createElement: box, querySelector: () => null } });
const V = () => new THREE.Vector3();

function town(style: string, biggest = true) {
  for (const f of FACTIONS) if (f.style === style) { const p = starsNear(f.seat, 90).flatMap((s) => generateSystem(s).planets).filter((p) => p.cities.length).sort((a, b) => (biggest ? 1 : -1) * (Math.max(...b.cities.map((c) => c.radius)) - Math.max(...a.cities.map((c) => c.radius))))[0]!; const T = new Terrain(p); return { T, L: new CityLayout(T, f.style), p, f }; }
  throw new Error(style);
}
/** A planet that is all city, and somewhere in the middle of one of its districts. */
function planet() { const p = generateSystem(capitalStars()[1]!.star).planets.find((q) => q.type === 'city')!, T = new Terrain(p); return { T, L: new CityLayout(T, 'clean'), p, f: FACTIONS.find((f) => f.style === 'clean')! }; }
function middle(L: CityLayout) { const x = Math.floor(L.N / 64) * 32 + 14, d = faceDir(4, (x * 2) / L.N - 1, (x * 2) / L.N - 1, [0, 0, 0]); return { x: d[0], y: d[1], z: d[2], h: L.terrain.height(d[0], d[1], d[2]) }; }
/** The least of a game that the layer can run in. */
function game(style: string) {
  const { T, L, p, f } = style === 'world' ? planet() : town(style), site = L.world ? middle(L) : L.terrain.cities.slice().sort((a, b) => b.radius - a.radius)[0]!, lit = new Proxy({}, { get: () => ({ value: 0 }), ownKeys: () => [] });
  const body = { def: p, terrain: T, pos: V(), quat: new THREE.Quaternion(), group: new THREE.Group(), lit, lamps: [], heightAt: (d: THREE.Vector3) => T.height(d.x, d.y, d.z), toLocal: (w: THREE.Vector3, o: THREE.Vector3) => o.copy(w) };
  let layer!: Transit; const on = new GroundFooting(body as never, () => L, () => {}, () => null, { floor: (q: THREE.Vector3) => layer.floor(q), ceiling: (q: THREE.Vector3) => layer.ceiling(q), blocked: (q: THREE.Vector3) => layer.blocked(q) } as never), w = new Walker(on), traffic = { lines: null }, reports: string[] = [], purse = { credits: 100 }, street = new StreetLife(on, L, 300, 0, 5, null);
  const c = { time: 1000, dt: 0, near: w.pos, feet: w.pos, walker: w, free: true, room: null, riding: null as Mount | null, mates: { rides: 0, where: () => ({ pos: w.pos.clone(), face: w.look.clone() }), ride(_id: string, at: unknown) { if (at) this.rides++; }, place() {} }, crew: { party: [{ id: 'a' }, { id: 'b' }] }, city: { body, layout: L, faction: f, kit: { uClock: { value: 0 }, uCLight: { value: new THREE.Color() }, uDetail: { value: null } }, traffic }, people: { street }, world: { quality: 'low' }, audio: { chime() {}, drone() {}, confirm() {}, deny() {} }, shout() {}, say() {}, deals: { p: purse, earn: (n: number) => { purse.credits += n; } }, law: { report: (k: string) => reports.push(k) }, ride: (m: Mount) => { c.riding = m; m.taken?.(true); return true; }, dismount: () => { const m = c.riding!; c.riding = null; w.pos.copy(m.off(on)); m.taken?.(false); } };
  layer = new Transit(body as never, c as unknown as Ctx); const R = p.radius, inside = layer as unknown as { halts: Halt[]; aboard: { car: Coach; train: { turn: number; standing: boolean; door: number; call: number; v: number; cars: Coach[] } } | null; trains: { line: unknown; call: number; standing: boolean; door: number; d: number; cars: Coach[] }[]; folk: { size: number } };
  w.pos.set(site.x, site.y, site.z).normalize().multiplyScalar(R + site.h + 1);
  const step = (go: THREE.Vector3 | null, dt = 1 / 30) => {
    c.time += dt;
    if (!c.riding) { if (go) { const up = w.pos.clone().normalize(), to = go.clone().sub(w.pos); w.look.copy(to.addScaledVector(up, -to.dot(up)).normalize()); } const hit = on.collide.bind(on); on.collide = (q, r) => { hit(q, r); layer.collide(q, r); }; w.update(dt, { lookX: 0, lookY: 0, x: 0, z: go ? 1 : 0, sprint: false, jump: false, jet: false }); on.collide = hit; } else { c.riding.drive(dt, { yaw: 0, pitch: 0 } as never, on, c as never); w.pos.copy(c.riding.pos); }
    layer.update(dt, c as unknown as Ctx); street.update(dt, c.time, w.pos, 0);
  };
  return { c, w, L, layer, inside, step, street, reports, purse, body, traffic };
}
const spot = (h: Halt, x: number, y: number, z: number) => h.pos.clone().addScaledVector(h.x, x).addScaledVector(h.y, y).addScaledVector(h.z, z), rel = (h: Halt, p: THREE.Vector3) => { const a = p.clone().sub(h.pos); return [a.dot(h.x), a.dot(h.y), a.dot(h.z)] as const; };

describe('taking the train', () => {
  const done = new Set<Mode>();
  for (const style of ['brass', 'clean', 'organic', 'crystal', 'patched', 'world']) it(`works in ${style === 'world' ? 'city-world districts' : `${style} towns`}, from the pavement to two stops on`, () => {
    const G = game(style), { w, inside, step, layer } = G, t0 = performance.now(); step(null); const first = performance.now() - t0, own = layer.update.bind(layer); let spent = 0, n = 0; layer.update = (dt, c) => { const a = performance.now(); own(dt, c); spent += performance.now() - a; n++; };
    const flat = (p: THREE.Vector3) => { const u = w.pos.clone().normalize(), a = p.clone().sub(w.pos); return a.addScaledVector(u, -a.dot(u)).length(); }, walk = (p: () => THREE.Vector3, near = 0.35, secs = 40, each = () => {}) => { for (let t = 0; t < secs && flat(p()) > near; t += 1 / 30) { step(p()); each(); } return flat(p()) <= near; }, until = (f: () => boolean, secs: number, each = () => {}) => { for (let t = 0; t < secs; t += 1 / 30) { if (f()) return true; step(null); each(); } return false; };
    for (const mode of new Set(inside.halts.map((h) => h.line.mode))) {
      if (done.has(mode) && style !== 'brass' && style !== 'world') continue; done.add(mode);
      const h = inside.halts.filter((q) => q.line.mode === mode)[2]!, m = MAKES[mode], what = `${style} ${mode} ${h.station.name}`, [x, z] = h.W.way;
      w.pos.copy(spot(h, x, -h.H + 0.6, z)); w.vel.set(0, 0, 0); for (let i = 0; i < 20; i++) step(null);
      const st = h.W.slabs.find((s) => s.k === 'stair');
      if (st) { expect(walk(() => spot(h, x, 0, st.z0 - 0.7)), `${what}: up the steps`).toBe(true); walk(() => spot(h, 3, 0, st.z0 - 1)); }
      else if (h.W.shafts.length) {
        const s = h.W.shafts[1]!, cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2; w.pos.copy(spot(h, cx, -h.H + 0.6, s.z1 + 1.5)); expect(until(() => !!s.foot.off, 60), `${what}: lift comes down`).toBe(true); expect(walk(() => spot(h, cx, 0, cz), 0.3, 6), `${what}: into the lift, ${rel(h, w.pos)}`).toBe(true);
        expect(until(() => !!s.top.off && rel(h, w.pos)[1] > -0.3, 60), `${what}: lift goes up, ${rel(h, w.pos)}`).toBe(true); expect(walk(() => spot(h, 2.6, 0, cz), 0.35, 5), `${what}: out of the lift, ${rel(h, w.pos)}`).toBe(true);
      }
      const car = m.cars > 1 ? 1 : 0, dz = -carOff(m, car) + m.doors[0]!; expect(walk(() => spot(h, 2.7, 0, dz)), `${what}: along the platform, ${rel(h, w.pos)}`).toBe(true); expect(Math.abs(rel(h, w.pos)[1]), `${what}: on the platform`).toBeLessThan(0.2);
      const [rx, rz] = h.W.reader, was = w.pos.clone(); w.pos.copy(spot(h, rx - 0.7, 0, rz)); step(null); const buy = layer.acts(w.pos).find((a) => a.key === 'transit:fare'), had = G.purse.credits; if (buy) { buy.do(); expect(G.purse.credits).toBe(had - 4); expect(layer.acts(w.pos).some((a) => a.key === 'transit:fare')).toBe(false); } w.pos.copy(was);
      const train = () => inside.trains.find((t) => t.line === h.line && t.call === h.call && t.standing && t.door > 0.95 && t.d < 40); let folk = 0; expect(until(() => !!train(), 100, () => { folk = Math.max(folk, inside.folk.size); }), `${what}: one comes`).toBe(true);
      expect(Math.abs(rel(h, w.pos)[1]), `${what}: not knocked off by it`).toBeLessThan(0.2);
      expect(walk(() => spot(h, 0.1, 0, dz), 0.25, 5), `${what}: aboard, ${rel(h, w.pos)}`).toBe(true); step(null); expect(inside.aboard, what).toBeTruthy();
      const A = inside.aboard!, turn = A.train.turn; let low = 9, high = -9, lost = 0; const each = () => { const p = w.pos.clone().sub(A.car.pos); low = Math.min(low, p.dot(A.car.up)); high = Math.max(high, p.dot(A.car.up)); if (inside.aboard?.car !== A.car) lost++; };
      // About in the carriage while it goes, up against the walls and all.
      expect(until(() => A.train.v > 6, 60, each), `${what}: sets off`).toBe(true); const at = (a: number, b: number) => () => A.car.pos.clone().addScaledVector(A.car.side, a).addScaledVector(A.car.fwd, b); walk(at(0, m.long * 0.4), 0.3, 4, each); walk(at(9, 0), 0.3, 2, each); walk(at(-9, 0), 0.3, 2, each); walk(at(0, -30), 0.3, 3, each); walk(at(0, 0), 0.4, 3, each);
      expect(low, `${what}: feet on the floor`).toBeGreaterThan(-0.06); expect(high, what).toBeLessThan(0.3); expect(lost, `${what}: still aboard`).toBe(0);
      let sat = false; for (const b of [0, 1, -1, 2, -2]) { if (Math.abs(b) > m.long / 2 - 0.7) continue; walk(at(-0.4, b), 0.3, 2, each); const s = layer.acts(w.pos).find((a) => a.label === 'Sit down'); if (s) { s.do(); sat = true; break; } } expect(sat, `${what}: a seat`).toBe(true);
      for (let i = 0; i < 40; i++) step(null); expect(w.pos.distanceTo(A.car.pos)).toBeLessThan(m.long / 2 + 1);
      expect(until(() => A.train.turn >= turn + 2 && A.train.standing && A.train.door > 0.95, 260), `${what}: two stops on`).toBe(true); G.c.dismount(); step(null); expect(inside.aboard?.car, `${what}: up from the seat`).toBe(A.car);
      const o = inside.halts.find((q) => q.line === h.line && q.net === h.net && q.call === A.train.call)!; walk(() => spot(o, 0.1, 0, -carOff(m, A.car.c) + m.doors[0]!), 0.25, 5); expect(walk(() => spot(o, 3, 0, -carOff(m, A.car.c) + m.doors[0]!), 0.4, 6), `${what}: off, ${rel(o, w.pos)}`).toBe(true); expect(until(() => !A.train.standing, 60)).toBe(true); for (let i = 0; i < 90; i++) step(null);
      expect(inside.aboard).toBe(null); expect(Math.abs(rel(o, w.pos)[1]), `${what}: left on the platform at ${o.station.name}, ${rel(o, w.pos)}`).toBeLessThan(0.2); console.log(what, 'people', folk, 'in the crowd', G.street.people.length, `floor ${low.toFixed(3)} to ${high.toFixed(3)}`);
    }
    console.log(style, `first step ${first.toFixed(0)} ms, then ${(spent / n).toFixed(2)} ms a step`);
    // And away: nothing left behind.
    G.c.room = {} as never; layer.update(0.03, G.c as unknown as Ctx); expect(G.traffic.lines).toBe(null); expect(G.body.group.children.length).toBe(0); expect(G.street.people.some((p) => p.aboard)).toBe(false); layer.dispose();
  }, 240000);
});
