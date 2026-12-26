// Test page for stations, other ships and traffic. Driven from scripts through window.dev.
import * as THREE from 'three';
import '../../src/ui/theme.css';
import { buildHull, type ShipClass } from '../../src/render/hulls';
import { Glints, hullMaterial, hullUniforms, livery, planetshine } from '../../src/render/stationkit';
import { Station } from '../../src/render/station';
import { Traffic } from '../../src/render/traffic';
import { World } from '../../src/render/world';
import { FACTIONS, capitalStars } from '../../src/universe/civ';
import { starsNear } from '../../src/universe/galaxy';

const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, (new URLSearchParams(location.search).get('q') as 'low') ?? 'low');
W.autoScale = false;
const eye = new V(), quat = new THREE.Quaternion();
let time = 100;
const home = new V();
const show = new THREE.Group();
W.scene.add(show);
const look = (from: THREE.Vector3, to: THREE.Vector3, up = new V(0, 1, 0)) => {
  quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, up));
  eye.copy(from);
};
let st: Station | null = null, tr: Traffic | null = null, all: Station[] = [];
const me = new V(), mv = new V();
const dev = {
  get all() { return all; }, get st() { return st; }, get tr() { return tr; }, me, mv,
  /** Traffic around a player at `me` moving at `mv`; the current station is known to it. */
  traffic() { tr?.dispose(); for (const q of all) if (q !== st) q.dispose(); all = W.sys.civ.stations.map((d) => (st && d.id === st.def.id ? st : new Station(W, d))); W.nearest = W.findNearest(me); tr = new Traffic(W, all); },
  run(sec: number, dt = 0.1) {
    let worst = 0, sum = 0, n = 0;
    for (let t = 0; t < sec; t += dt) { time += dt; W.spinPlanets(time); me.addScaledVector(mv, dt); const a = performance.now(); tr!.update(dt, time, me, mv); const e = performance.now() - a; worst = Math.max(worst, e); sum += e; n++; }
    const jobs: Record<string, number> = {};
    for (const c of tr!.contacts) { const j = (c as unknown as { job: string }).job; jobs[j] = (jobs[j] ?? 0) + 1; }
    return { n: tr!.contacts.length, jobs, avg: +(sum / n).toFixed(3), worst: +worst.toFixed(1) };
  },
  /** Builds station i of the loaded system completely. */
  station(i: number) {
    st?.dispose();
    show.clear();
    st = new Station(W, W.sys.civ.stations[i]!);
    const t0 = performance.now(); let worst = 0, n = 0;
    while (!st.ready && n++ < 5000) { const a = performance.now(); st.update(0.016, time, st.pos.clone().addScalar(500)); worst = Math.max(worst, performance.now() - a); }
    let tris = 0; W.scene.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g?.index) tris += g.index.count / 3; });
    return { ms: (performance.now() - t0) | 0, worst: worst | 0, n, tris, kind: st.def.kind, name: st.def.name, sun: (st as unknown as { u: Record<string, { value: THREE.Vector3 }> }).u.uSunL!.value.toArray().map((v) => +v.toFixed(2)) };
  },
  /** Camera and target in station axes, optionally from the hall's own origin. */
  view(from: number[], to: number[], hall = false, fov = 62) {
    const o = hall ? st!.docks[0]!.pos.clone().sub(new V(27 * st!.side, 2.65, 36)) : new V();
    from = [from[0]! * st!.side, from[1]!, from[2]!]; to = [to[0]! * st!.side, to[1]!, to[2]!];
    const a = st!.toWorld(new V(...from).add(o), new V()), b = st!.toWorld(new V(...to).add(o), new V());
    W.camera.fov = fov; W.camera.updateProjectionMatrix();
    look(a, b, new V(0, 1, 0).applyQuaternion(st!.quat));
  },
  W, THREE, look, eye, quat, home,
  capital(f: number) {
    const s = capitalStars()[f]!.star;
    W.loadSystem(s);
    W.spinPlanets(time);
    home.copy(W.sys.civ.stations[0] ? new V(...W.sys.civ.stations[0].pos) : W.planets[0]!.pos.clone().add(new V(0, 0, W.planets[0]!.def.radius * 2)));
    return { planets: W.sys.planets.map((p) => `${p.id}:${p.type}/${p.cities.length}`), stations: W.sys.civ.stations.map((q) => `${q.kind} ${q.name} p${q.planet} ${q.radius | 0}`), traffic: W.sys.civ.traffic };
  },
  find(kind: string, faction: number) {
    for (const s of starsNear(FACTIONS[faction]!.seat, 400)) {
      W.loadSystem(s);
      const i = W.sys.civ.stations.findIndex((q) => q.kind === kind && q.faction === faction);
      if (i >= 0) { W.spinPlanets(time); return { i, name: W.sys.civ.stations[i]!.name }; }
    }
    return null;
  },
  /** One of each hull, set out in a row across the view. */
  hulls(cls: ShipClass, factions: number[], gap: number, variant = 0, hi = true) {
    show.clear();
    const info: string[] = [];
    factions.forEach((f, i) => {
      const t0 = performance.now(), h = buildHull(cls, f, variant, hi), g = h.geo.build();
      info.push(`${FACTIONS[f]?.short ?? 'none'} ${h.geo.ni / 3} tris r${h.radius | 0} ${(performance.now() - t0) | 0}ms`);
      g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0.1 * i, 0]), 4));
      const u = hullUniforms(W.tex.detail, livery(FACTIONS[f] ?? null), null);
      const m = new THREE.InstancedMesh(g, hullMaterial(W.lit, u, 'ship'), 1);
      m.setMatrixAt(0, new THREE.Matrix4().makeRotationY(0.5).setPosition((i - (factions.length - 1) / 2) * gap, 0, 0));
      m.frustumCulled = false;
      m.onBeforeRender = () => { const d = new V(); planetshine(W.nearest, home, u.uShineE!.value as THREE.Color, d); (u.uShineV!.value as THREE.Vector3).copy(d).applyQuaternion(W.camera.quaternion.clone().invert()); };
      show.add(m);
    });
    return info;
  },
  sheet(cx: number, cy: number, cz: number) { look(home.clone().add(new V(cx, cy, cz)), home); },
  async draw(wait = true) {
    const t0 = performance.now();
    let k = 0;
    do { W.place(eye, quat, eye, 0); await new Promise((r) => setTimeout(r, 30)); k++; } while (wait && (W.pool.pending || k < 3) && performance.now() - t0 < 30000);
    W.time = time;
    show.position.copy(home).sub(eye);
    st?.update(0, time, eye);
    if (tr) { W.camPos.copy(eye); tr.update(0, time, me, mv); }
    W.place(eye, quat, eye, 0);
    W.draw();
    const px = new Uint8Array(4), gl = W.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, 6408, 5121, px);
    return { tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls, wait: Math.round(performance.now() - t0) };
  },
};
void Glints;
(window as unknown as { dev: typeof dev }).dev = dev;
