// Test page for cities. Driven from scripts through window.dev.
import * as THREE from 'three';
import { City } from '../../src/render/city';
import type { PlanetBody } from '../../src/render/planet';
import { World } from '../../src/render/world';
import type { Quality } from '../../src/render/pipeline';
import { FACTIONS, capitalStars } from '../../src/universe/civ';
import { starsNear } from '../../src/universe/galaxy';
import { generateSystem } from '../../src/universe/system';

const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, (new URLSearchParams(location.search).get('q') ?? 'low') as Quality);
W.autoScale = false;
let body: PlanetBody, city: City, time = 100;
const focus = new V(), quat = new THREE.Quaternion(), eye = new V();
const use = (star: Parameters<World['loadSystem']>[0], id: number) => {
  if (city) city.dispose();
  W.loadSystem(star);
  W.spinPlanets(time);
  body = W.planets[id]!;
  W.nearest = body;
  city = new City(W, body);
  return { name: body.def.name, R: body.def.radius, day: body.def.day, cities: body.terrain!.cities.map((c) => [c.name, Math.round(c.radius), Math.round(c.h), c.dome]), axis: body.def.axis };
};
const dev = {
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
      city.update(0.016, time, focus);
      await new Promise((r) => setTimeout(r, 15));
      k++;
    } while ((W.pool.pending || city.busy || k < 5) && performance.now() - t0 < maxWait);
    W.time = time;
    W.place(eye, quat, eye, 0);
    city.update(0, time, focus);
    W.draw();
    const px = new Uint8Array(4), gl = W.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, 6408, 5121, px);
    return { tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls, wait: Math.round(performance.now() - t0), alt: Math.round(eye.distanceTo(body.pos) - body.def.radius) };
  },
};
(window as unknown as { dev: typeof dev }).dev = dev;
