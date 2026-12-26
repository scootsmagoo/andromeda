// Test page for the flagship, driven from scripts through window.dev.
import * as THREE from 'three';
import '../../src/ui/theme.css';
import { DeckFooting } from '../../src/game/footing';
import { rosterAt } from '../../src/game/crew';
import { People } from '../../src/game/people';
import { Flagship, type Deck } from '../../src/render/flagship';
import { Station } from '../../src/render/station';
import type { Walkers } from '../../src/render/crowd';
import { World } from '../../src/render/world';
import { FACTIONS } from '../../src/universe/civ';
import { starsNear } from '../../src/universe/galaxy';
import { generateSystem } from '../../src/universe/system';
import type { PlanetDef } from '../../src/universe/types';

// Whatever takes a deck must take either.
export const fits = (s: Station, f: Flagship): Deck[] => [s, f];
const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, (new URLSearchParams(location.search).get('q') as 'low') ?? 'low');
W.autoScale = false;
// A blue world to be seen against.
const blue = (p: PlanetDef) => p.type === 'terran' && !!p.ocean && !!p.clouds && p.parent < 0;
W.loadSystem(starsNear(FACTIONS[1]!.seat, 120).find((q) => q.kind === 'G' && generateSystem(q).planets.some(blue))!);
let time = 4000;
W.spinPlanets(time);
const body = W.planets.find((p) => blue(p.def))!, R = body.def.radius, sun = body.pos.clone().negate().normalize(), side = new V(0, 1, 0).cross(sun).normalize();
// On the day side, high enough to see the curve, sun over the shoulder.
const pos = body.pos.clone().addScaledVector(sun, R * 0.95).addScaledVector(side, R * 1.15).addScaledVector(new V(0, 1, 0), R * 0.3);
const ship = new Flagship(W, { id: 'sovereign', name: 'Sovereign', kind: 'flagship', faction: 0, seed: 1650, planet: body.def.id, pos: pos.toArray(), radius: 850 });
const face = (fwd: THREE.Vector3, up = new V(0, 1, 0)) => ship.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(new V(), fwd, up));
face(side.clone().multiplyScalar(-0.75).addScaledVector(sun, -0.5));
const eye = new V(), quat = new THREE.Quaternion();
let people: People | null = null;
const foot = new V();
const dev = {
  THREE, W, ship, body, sun, side, face, eye,
  get time() { return time; },
  /** Camera and target in ship axes. */
  view(from: number[], to: number[], fov = 62) {
    ship.toWorld(new V(...from), eye);
    W.camera.fov = fov; W.camera.updateProjectionMatrix();
    quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, ship.toWorld(new V(...to), new V()), new V(0, 1, 0).applyQuaternion(ship.quat)));
  },
  /** Broadside against the planet, sun over the shoulder. */
  hero(back = 1750, along = 700, up = 420, fov = 46) {
    const p = body.pos.clone().sub(ship.pos).normalize(), h = new V(0, 1, 0).cross(p).normalize();
    face(h);
    eye.copy(ship.pos).addScaledVector(p, -back).addScaledVector(h, along).addScaledVector(new V(0, 1, 0), up);
    W.camera.fov = fov; W.camera.updateProjectionMatrix();
    quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, ship.pos.clone().addScaledVector(new V(0, 1, 0), 40), new V(0, 1, 0)));
  },
  async finish() {
    let worst = 0, sum = 0; const t0 = performance.now();
    dev.view([0, 200, 1500], [0, 0, 0]);
    for (let i = 0; i < 9000 && !ship.complete; i++) { const a = performance.now(); ship.update(0.016, time, eye); const e = performance.now() - a; sum += e; if (i > 1) worst = Math.max(worst, e); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 0)); }
    const s = ship as unknown as Record<string, THREE.Mesh[]> & { cabins: { zone: string; mesh: THREE.Mesh[] }[] }, tris = (m?: THREE.Mesh) => Math.round((m?.geometry.index?.count ?? 0) / 3);
    for (const [n, m] of [...['mainMesh', 'midMesh', 'nearMesh', 'hall'].map((k) => [k, s[k]![0]] as const), ...s.cabins.map((c, i) => [c.zone + i, c.mesh[0]] as const)]) { const a = m!.geometry.attributes.position!.array, i = a.findIndex((v) => v !== v); if (i >= 0) console.info('NaN in', n, 'from vertex', i / 3, 'of', a.length / 3); }
    return { worst: worst | 0, work: sum | 0, ms: (performance.now() - t0) | 0, main: tris(s.mainMesh![0]), mid: tris(s.midMesh![0]), near: tris(s.nearMesh![0]), hall: tris(s.hall![0]), rooms: s.cabins.map((c) => `${c.zone} ${tris(c.mesh[0])}`), lifts: ship.lifts.map((l) => l.name), walks: ship.walks.length, guns: ship.guns.length, turrets: ship.turrets.length, bays: ship.bays.length };
  },
  /** People about, as the game would bring them out. */
  crowd(max = 200) {
    people?.dispose();
    ship.update(0, time, eye);
    const paths = ship.walks.map((w) => ({ pos: w.pos, dir: w.dir, length: w.length }));
    people = new People(W, new DeckFooting(ship as never), 0, () => paths, max, 7);
    ship.toLocal(eye, foot);
    // The roster's own people, in uniform or not, as the hour has it.
    const here = ship.whereIs(foot), roster = rosterAt(1650), hour = here === 'garden' ? 18 : 10, who = here ? roster.whoIsHere(here, hour) : [];
    if (who.length) {
      const data = (people as unknown as { data: Walkers }).data;
      data.scale = new Float32Array(max); data.uniform = new Float32Array(max * 3); data.cast = new Uint8Array(max);
      for (let i = 0; i < max; i++) { const l = roster.look(who[(i * 7) % who.length]!, hour); data.scale[i] = l.scale; data.cast[i] = l.cast; data.uniform.set(l.uniform, i * 3); }
    }
    for (let i = 0; i < 500; i++) people.update(0.05, time, eye, eye);
    return paths.length;
  },
  async draw(dt = 0) {
    const t0 = performance.now();
    let k = 0;
    do { W.place(eye, quat, eye, 0); await new Promise((r) => setTimeout(r, 30)); k++; } while ((W.pool.pending || k < 3) && performance.now() - t0 < 25000);
    W.indoors = ship.sheltered(ship.toLocal(eye, new V())) ? 1 : 0;
    W.onFoot = W.indoors > 0;
    W.time = time;
    ship.update(dt, time, eye);
    W.place(eye, quat, eye, 0);
    people?.update(dt, time, eye, eye);
    W.draw();
    W.renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4));
    let own = 0, meshes = 0; (ship as unknown as { group: THREE.Group }).group.traverseVisible((o) => { const g = (o as THREE.Mesh).geometry; if (g?.index) { own += g.index.count / 3; meshes++; } });
    return { zone: ship.zone, own, meshes, tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls };
  },
  /** Milliseconds a frame for update() where it is dearest, and what is left behind after dispose. */
  cost() {
    const out: Record<string, number> = {};
    for (const [n, p] of Object.entries({ outside: [-900, 400, -1000], hangar: [0, -133, 170], street: [5, -138, -30], bridge: [0, 305, 280], garden: [5, 58, -400] })) {
      ship.toWorld(new V(...p), eye); ship.update(0.016, time, eye);
      const t0 = performance.now(); for (let i = 0; i < 300; i++) { time += 0.016; ship.update(0.016, time, eye); } out[n] = +((performance.now() - t0) / 300).toFixed(3);
    }
    const mem = () => W.renderer.info.memory.geometries * 1e4 + W.renderer.info.memory.textures;
    people?.dispose(); people = null;
    const had = mem(), kids = W.scene.children.length; ship.dispose();
    // A second ship must leave no more behind than the first did.
    const left = mem(), spare = new Flagship(W, { id: 'spare', name: 'Spare', kind: 'flagship', faction: 0, seed: 7, planet: body.def.id, pos: ship.pos.toArray(), radius: 850 });
    for (let i = 0; i < 9000 && !spare.complete; i++) spare.update(0.016, time, eye);
    W.draw(); const full = mem(); spare.dispose();
    return { ...out, had, left, full, again: mem(), kids, kidsLeft: W.scene.children.length };
  },
  steer(sec: number, input: { yaw: number; pitch: number; throttle: number }, dt = 1 / 30) { for (let t = 0; t < sec; t += dt) { time += dt; ship.helm(dt, input); } return { speed: +ship.speed.toFixed(1), moved: Math.round(ship.pos.distanceTo(pos)) }; },
};
(window as unknown as { dev: typeof dev }).dev = dev;
