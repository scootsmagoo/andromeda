// Test page for the insides of other people's ships, driven from scripts through window.dev.
import * as THREE from 'three';
import '../../src/ui/theme.css';
import type { ShipClass } from '../../src/render/hulls';
import { PrizeDeck } from '../../src/render/prize';
import type { Plan } from '../../src/render/prize-plan';
import { World } from '../../src/render/world';
import { FACTIONS } from '../../src/universe/civ';
import { starsNear } from '../../src/universe/galaxy';
import { generateSystem } from '../../src/universe/system';
import type { PlanetDef } from '../../src/universe/types';

const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, (new URLSearchParams(location.search).get('q') as 'low') ?? 'low');
W.autoScale = false;
const blue = (p: PlanetDef) => p.type === 'terran' && !!p.ocean && !!p.clouds && p.parent < 0;
W.loadSystem(starsNear(FACTIONS[1]!.seat, 120).find((q) => q.kind === 'G' && generateSystem(q).planets.some(blue))!);
let time = 4000;
W.spinPlanets(time);
const body = W.planets.find((p) => blue(p.def))!, R = body.def.radius, sun = body.pos.clone().negate().normalize(), side = new V(0, 1, 0).cross(sun).normalize();
const pos = body.pos.clone().addScaledVector(sun, R * 1.1).addScaledVector(side, R * 1.5).addScaledVector(new V(0, 1, 0), R * 0.3);
const HALF: Record<string, [number, number, number]> = { shuttle: [4, 2.5, 8], courier: [6, 3, 17], gunship: [13.5, 4, 24], freighter: [16, 11, 84], hauler: [22, 25, 150], barge: [18, 14, 118], capital: [125, 100, 450] };
let ship!: PrizeDeck, plan!: Plan;
const eye = new V(), quat = new THREE.Quaternion();
const dev = {
  THREE, W, get ship() { return ship; }, get plan() { return plan; },
  /** Builds one and reports what it cost. `yaw` turns the nose from the planet, radians. */
  make(cls: ShipClass, faction: number, seed: number, yaw = 0.5) {
    ship?.dispose();
    const t0 = performance.now();
    ship = new PrizeDeck(W, { id: 'x', name: 'Test', cls, faction, seed, hullRadius: Math.hypot(...HALF[cls]!), hullHalf: new V(...HALF[cls]!), guestRadius: 11, guestClearance: 2.4 });
    const made = performance.now() - t0;
    plan = (ship as unknown as { plan: Plan }).plan;
    ship.pos.copy(pos);
    const to = body.pos.clone().sub(pos).normalize().applyAxisAngle(new V(0, 1, 0), yaw);
    ship.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(new V(), to, new V(0, 1, 0)));
    ship.toWorld(plan.airlock.pos, eye);
    let worst = 0, sum = 0, n = 0;
    while (!ship.ready && n < 5000) { const a = performance.now(); ship.update(0.016, time, eye); const e = performance.now() - a; sum += e; worst = Math.max(worst, e); n++; }
    let tris = 0; (ship as unknown as { group: THREE.Group }).group.traverse((o) => { tris += ((o as THREE.Mesh).geometry?.index?.count ?? 0) / 3; });
    return { cls, plan: +made.toFixed(1), build: sum | 0, frames: n, worst: +worst.toFixed(1), tris, rooms: ship.rooms.map((r) => r.name), crates: ship.crates.length, cover: ship.cover.length, nodes: ship.nodes.length, spawns: ship.spawns.map((s) => `${s.rank}: ${s.room}`) };
  },
  /** Camera and target in ship axes. */
  view(from: THREE.Vector3, to: THREE.Vector3, fov = 72) {
    ship.toWorld(from, eye);
    W.camera.fov = fov; W.camera.updateProjectionMatrix();
    quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, ship.toWorld(to, new V()), new V(0, 1, 0).applyQuaternion(ship.quat)));
  },
  /** Stands in a room where it can see the most of it. `k` picks the next best place, on the gallery if there is one. */
  stand(i: number, k = 0, fov = 72) {
    const r = plan.rooms[i]!, list = plan.nodes.filter((n) => n.room === i && Math.abs(n.pos.y - r.y) < 0.6 === (k < 2 || !r.upper)), mid = new V();
    for (const n of list) mid.addScaledVector(n.pos, 1 / list.length);
    let best = list[0]!, look = mid, bs = -1;
    for (const a of list) { const e = a.pos.clone().setY(a.pos.y + 1.65); for (const b of list) { const t = b.pos.clone().setY(b.pos.y + 1.2), d = a.pos.distanceTo(b.pos), s = (plan.solids.sight(e, t) ? d : d * 0.3) + ((a.pos.x * 7.3 + a.pos.z * 3.1 + k * 0.37) % 1) * (k ? 3 : 0.5); if (s > bs) { bs = s; best = a; look = t; } } }
    dev.view(best.pos.clone().setY(best.pos.y + 1.65), look.clone().lerp(mid.clone().setY(look.y), 0.35), fov);
    return `${r.name} ${(r.x1 - r.x0).toFixed(1)}x${(r.z1 - r.z0).toFixed(1)}`;
  },
  seat(fov = 74) { dev.view(ship.seat.eye.clone(), ship.seat.eye.clone().addScaledVector(ship.seat.face, 10).add(new V(0, -0.8, 0)), fov); },
  async draw(dt = 0, settle = 0) {
    const t0 = performance.now();
    let k = 0;
    do { W.place(eye, quat, eye, 0); await new Promise((r) => setTimeout(r, 30)); k++; } while ((W.pool.pending || k < 3) && performance.now() - t0 < 20000);
    W.indoors = 1; W.onFoot = true; W.time = time;
    for (let t = 0; t < settle; t += 0.05) { time += 0.05; ship.update(0.05, time, eye); }
    ship.update(dt, time, eye);
    W.place(eye, quat, eye, 0);
    W.draw();
    W.renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4));
    let own = 0, meshes = 0; for (const g of ['group', 'fx']) (ship as unknown as Record<string, THREE.Group>)[g]!.traverseVisible((o) => { const q = (o as THREE.Mesh).geometry; if (q?.index) { own += (q.index.count / 3) * ((q as THREE.InstancedBufferGeometry).instanceCount < 1e6 ? (q as THREE.InstancedBufferGeometry).instanceCount : 1); meshes++; } });
    return { own, meshes, tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls };
  },
  /** Milliseconds a frame for update() with people everywhere, questions about sight, and what dispose leaves. */
  cost() {
    ship.movers = plan.spawns.map((s) => s.pos);
    let t0 = performance.now(); for (let i = 0; i < 400; i++) { time += 0.016; ship.update(0.016, time, eye); } const update = (performance.now() - t0) / 400;
    const e = plan.nodes.map((n) => n.pos.clone().setY(n.pos.y + 1.5)); t0 = performance.now(); for (let q = 0; q < 20; q++) for (let i = 0; i < 300; i++) ship.sight(e[(i * 7) % e.length]!, e[(i * 31 + q) % e.length]!); const sights = (performance.now() - t0) / 20;
    const d = new V(); t0 = performance.now(); for (let q = 0; q < 20; q++) for (let i = 0; i < 300; i++) ship.ray(e[(i * 7) % e.length]!, d.set(Math.sin(i), 0.05, Math.cos(i)).normalize(), 90); const rays = (performance.now() - t0) / 20;
    const mem = () => `${W.renderer.info.memory.geometries} geometries, ${W.renderer.info.memory.textures} textures`, had = mem(); ship.dispose();
    return { update: +update.toFixed(3), sights300: +sights.toFixed(3), rays300: +rays.toFixed(3), had, left: mem() };
  },
};
(window as unknown as { dev: typeof dev }).dev = dev;
