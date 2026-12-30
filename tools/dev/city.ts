// Test page for cities. Driven from scripts through window.dev.
import * as THREE from 'three';
import { City } from '../../src/render/city';
import { CivicLives } from '../../src/game/towns/civic-live/stand';
import { TransitLook, haltOf, type Halt } from '../../src/render/transit';
import type { PlanetBody } from '../../src/render/planet';
import { World } from '../../src/render/world';
import type { Quality } from '../../src/render/pipeline';
import { FACTIONS, capitalStars } from '../../src/universe/civ';
import { starsNear } from '../../src/universe/galaxy';
import { generateSystem } from '../../src/universe/system';
import { CityLayout } from '../../src/universe/citylayout';
import { Terrain } from '../../src/universe/terrain';
import { netsNear, type Net } from '../../src/universe/transit';

const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, (new URLSearchParams(location.search).get('q') ?? 'low') as Quality);
W.autoScale = false;
let body: PlanetBody, city: City, lives: CivicLives, time = 100, rails: { look: TransitLook; nets: Net[]; halts: Halt[] } | null = null;
const near = new V();
const focus = new V(), quat = new THREE.Quaternion(), eye = new V();
const use = (star: Parameters<World['loadSystem']>[0], id: number) => {
  rails?.look.dispose(); rails = null;
  if (city) { lives.clear(); city.dispose(); }
  W.loadSystem(star);
  W.spinPlanets(time);
  body = W.planets[id]!;
  W.nearest = body;
  city = new City(W, body); lives = new CivicLives(W, body);
  return { name: body.def.name, R: body.def.radius, day: body.def.day, cities: body.terrain!.cities.map((c) => [c.name, Math.round(c.radius), Math.round(c.h), c.dome]), axis: body.def.axis };
};
const dev = {
  get lives() { return lives; },
  /** Lets the clock run, so that what moves is somewhere else. */
  wait(s: number) { time += s; },
  W, THREE,
  get city() { return city; }, get body() { return body; }, get time() { return time; },
  /** The city world of a faction's capital. */
  capital(faction = 1) {
    const c = capitalStars()[faction]!;
    return use(c.star, generateSystem(c.star).planets.find((p) => p.type === 'city')!.id);
  },
  /** nth settled planet of a type, within a faction's space. */
  town(type: string, faction = 1, nth = 0, minR = 2000) {
    for (const s of starsNear(FACTIONS[faction]!.seat, 160)) {
      const sys = generateSystem(s);
      const p = sys.planets.find((q) => q.type === type && q.cities.some((c) => c.radius > minR));
      if (p && nth-- <= 0) return use(s, p.id);
    }
    return null;
  },
  /** The nth town with a people's quarter ('veshi'), or a public building ('forge.great', 'hub', 'precinct'). Returns its middle block and size. */
  claim(what: string, nth = 0, style = '') {
    const [a, b] = what.split('.') as [string, 'great' | 'lesser' | undefined];
    for (let near = 0; near < 5; near++) for (const F of FACTIONS) if (!style || F.style === style) for (const s of starsNear(F.seat, 90).slice(near * 6, near * 6 + 6)) for (const p of generateSystem(s).planets) {
      if (!p.cities.length || p.type === 'city') continue;
      const L = new CityLayout(new Terrain(p), F.style);
      for (const site of L.terrain.cities) {
        const q = L.toCell(site.x, site.y, site.z), S = L.scheme({ ...q, site }), e = S.enclaves.find((k) => k.people === a), c = b ? (S.purpose === a ? S.civic[b] : undefined) : S.civic[a as 'hub'];
        if (!e && !c) continue;
        if (nth-- > 0) continue;
        const was = use(s, p.id), [cx, cy] = e ? [e.cx, e.cy] : c!;
        return { ...was, town: site.name, purpose: S.purpose, style: city.layout.style, face: S.face, cx, cy, r: e?.r ?? 0 };
      }
    }
    return null;
  },
  /** Puts the tracks and platforms in, without anything running on them, and says what there is. */
  stops(face: number, cx: number, cy: number) {
    const L = city.layout, nets = netsNear(L, face, cx, cy, 7).filter((n) => n.lines.length), halts = nets.flatMap((n) => n.lines.flatMap((l) => l.calls.map((_, i) => haltOf(L, n, l, i)))); rails?.look.dispose(); rails = { look: new TransitLook(body, L, L.style, city.kit, false), nets, halts };
    return halts.map((h, i) => ({ i, mode: h.line.mode, name: h.station.name, H: h.H, p: h.pos.toArray() }));
  },
  /** Camera in the axes of a platform: across, up from its floor, back along it. */
  atStop(i: number, from: readonly number[], to: readonly number[]) {
    const h = rails!.halts[i]!, p = (v: readonly number[]) => h.pos.clone().addScaledVector(h.x, v[0]!).addScaledVector(h.y, v[1]!).addScaledVector(h.z, v[2]!), a = p(from), b = p(to), R = body.def.radius;
    dev.between(a, a.length() - R, b, b.length() - R);
  },
  /** Camera at a spot of a block, metres along its streets and up from the ground there, looking at another. */
  inBlock(face: number, cx: number, cy: number, from: readonly number[], to: readonly number[]) {
    const L = city.layout, o = L.block(face, cx, cy)!, q: [number, number, number] = [0, 0, 0], p = (v: readonly number[]) => { L.at(o, v[0]!, v[2]!, q); const d = new V(...q); return [d, Math.max(body.heightAt(d), body.def.ocean ? 0 : -1e9) + v[1]!] as const; };
    dev.between(...p(from), ...p(to));
  },
  /** Turn the planet until a local direction has the sun at sin(height) = mu, as near as its axis allows. */
  sun(dir: THREE.Vector3, mu: number, evening = true) {
    let best = 9, at = 0;
    const day = body.def.day, ds = (t: number) => { body.spin(t); return dir.clone().applyQuaternion(body.quat).dot(body.sunDir); };
    for (let i = 0; i < 1500; i++) {
      const t = (i / 1500) * day, a = ds(t), falling = ds(t + day / 1500) < a;
      const e = Math.abs(a - mu) + (falling === evening ? 0 : 0.03);
      if (e < best) { best = e; at = t; }
    }
    time = at;
    W.spinPlanets(at);
    return ds(at);
  },
  /** Planet-local camera: over `dir` moved (east, north) metres, `alt` above what stands there, looking along azimuth and pitch in degrees. */
  view(dir: THREE.Vector3, east: number, north: number, alt: number, az: number, pitch: number, onRoof = false) {
    const R = body.def.radius, up = dir.clone(), e = new V(0, 1, 0).cross(up).normalize(), n = up.clone().cross(e);
    up.addScaledVector(e, east / R).addScaledVector(n, north / R).normalize();
    e.set(0, 1, 0).cross(up).normalize();
    n.copy(up).cross(e);
    let h = Math.max(body.heightAt(up), body.def.ocean ? 0 : -1e9);
    if (onRoof) h = Math.max(h, city.layout.roof(up.x, up.y, up.z));
    const a = az * Math.PI / 180, p = pitch * Math.PI / 180;
    const f = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(e, Math.sin(a)).multiplyScalar(Math.cos(p)).addScaledVector(up, Math.sin(p));
    eye.copy(up).multiplyScalar(R + h + alt).applyQuaternion(body.quat).add(body.pos);
    f.applyQuaternion(body.quat);
    quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(new V(), f, up.clone().applyQuaternion(body.quat)));
    focus.copy(eye);
    return h;
  },
  /** Camera at a planet-local direction and height looking at another. */
  between(a: THREE.Vector3, ha: number, b: THREE.Vector3, hb: number) {
    const R = body.def.radius, p = a.clone().normalize().multiplyScalar(R + ha).applyQuaternion(body.quat), q = b.clone().normalize().multiplyScalar(R + hb).applyQuaternion(body.quat);
    eye.copy(p).add(body.pos);
    quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(p, q, p.clone().normalize()));
    focus.copy(eye);
  },
  async draw(maxWait = 90000) {
    const t0 = performance.now();
    let k = 0;
    do {
      W.place(eye, quat, eye, 0);
      city.update(0.016, time, focus); lives.update(0.016, time, body.toLocal(focus, near), city);
      if (rails) { for (const h of rails.halts) h.d = h.pos.distanceTo(near); rails.look.update(near, time, rails.nets, rails.halts, [], k === 0); }
      await new Promise((r) => setTimeout(r, 15));
      k++;
    } while ((W.pool.pending || city.busy || lives.busy || rails?.look.busy || k < 5) && performance.now() - t0 < maxWait);
    W.time = time;
    W.place(eye, quat, eye, 0);
    // Slow things, doors and shutters, are given half a minute to finish.
    for (let i = 0; i < 30; i++) lives.update(1, time, near, city);
    city.update(0, time, focus); lives.update(0, time, near, city);
    W.draw();
    const px = new Uint8Array(4), gl = W.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, 6408, 5121, px);
    return { tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls, wait: Math.round(performance.now() - t0), alt: Math.round(eye.distanceTo(body.pos) - body.def.radius) };
  },
};
(window as unknown as { dev: typeof dev }).dev = dev;
