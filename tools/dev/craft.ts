// Ship yard for screenshots. ?bench draws studio pictures without loading a universe; otherwise window.look({...}) draws one frame in space.
import '../../src/ui/theme.css';
import * as THREE from 'three';
import { Android } from '../../src/render/android';
import { type PlayerCraft, buildCraft, craftPortrait, photograph } from '../../src/render/craft';
import { detailTexture } from '../../src/render/textures';
import { World } from '../../src/render/world';
import { MODELS, type ModelId } from '../../src/universe/arms';
import { starsNear } from '../../src/universe/galaxy';

const IDS = MODELS.map((m) => m.id).filter((id) => id !== 'sovereign'), opt = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const bench = () => {
  const renderer = new THREE.WebGLRenderer({ canvas, logarithmicDepthBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return { renderer, quality: 'low', tex: { detail: detailTexture() }, pipe: { exposure: 0.36, depthUniforms: { uDepth: { value: null }, uLogFar: { value: Math.log2(1e13 + 1) }, uRes: { value: new THREE.Vector2() } } } } as unknown as World;
};
const real = () => {
  const w = new World(canvas, (opt.get('q') as 'low') ?? 'low');
  w.autoScale = false;
  w.loadSystem(starsNear([-20500, 0, 25800], 45).find((s) => s.kind === 'G')!);
  return w;
};
const world = opt.has('bench') ? bench() : real();

/** Build time, triangles and draws of each ship. */
function measure(id: ModelId) {
  const t = performance.now(), c = buildCraft(world, id, { scene: new THREE.Scene(), fx: new THREE.Scene(), lit: world.self ?? {} as never }), ms = performance.now() - t;
  c.update(0.1, 1);
  let tris = 0, draws = 0;
  for (const g of [c.group, c.fx]) g.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.geometry || !m.visible) return;
    draws++;
    tris += ((m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3) * (m.isInstancedMesh ? m.count : 1);
  });
  const box = new THREE.Box3().setFromObject(c.group.getObjectByName('hull')!), size = box.getSize(new THREE.Vector3());
  c.dispose();
  return { id, ms: Math.round(ms), tris, draws, size: size.toArray().map((v) => +v.toFixed(1)), low: +box.min.y.toFixed(2), clearance: c.clearance, radius: +c.radius.toFixed(1), guns: c.guns.length, turrets: c.turrets.length };
}

const craft = new Map<ModelId, PlayerCraft>();
const get = (id: ModelId) => {
  let c = craft.get(id);
  if (!c) craft.set(id, (c = buildCraft(world, id)));
  return c;
};
let android: Android | null = null;
interface Look { id: ModelId; cam?: [number, number, number]; at?: [number, number, number]; planet?: string; alt?: number; sun?: number; az?: number; fov?: number; settle?: number; ground?: boolean; aim?: [number, number, number]; state?: Partial<PlayerCraft>; /** Every ship side by side, with a person for scale. */ line?: boolean }
/** Camera and target in ship space; `sun` is the star's height in degrees, `az` its bearing from the nose. */
async function look(o: Look) {
  const ship = get(o.id), p = world.planets.find((q) => q.def.type === (o.planet ?? 'terran')) ?? world.planets.find((q) => !q.giant)!;
  world.spinPlanets(100);
  const rad = THREE.MathUtils.degToRad, V = THREE.Vector3, sun = p.sunDir, el = rad(o.sun ?? 40);
  const side = new V(0, 1, 0).cross(sun).normalize(), up = sun.clone().multiplyScalar(Math.sin(el)).addScaledVector(side, Math.cos(el)).normalize();
  const flat = sun.clone().addScaledVector(up, -sun.dot(up)).normalize().applyAxisAngle(up, rad(o.az ?? 0)), back = flat.clone().negate(), right = up.clone().cross(back).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
  const spot = p.pos.clone().addScaledVector(up, p.def.radius);
  // Height of the ground beside the first ship, so that a row of them all stand on it.
  const stand = (x: number, z: number, h: number) => { const s = spot.clone().add(new V(x, 0, z).applyQuaternion(q)); return s.addScaledVector(up, (o.ground ? Math.max(p.groundHeight(s), 0) + p.def.radius - s.distanceTo(p.pos) : (o.alt ?? 300000)) + h); };
  const pos = stand(0, 0, o.ground ? ship.clearance : 0);
  const eye = o.state?.cockpit ? ship.eye.clone() : new V(...(o.cam ?? [0, 0, 0]));
  const camPos = eye.clone().applyQuaternion(q).add(pos), m = new THREE.Matrix4().lookAt(eye, o.state?.cockpit ? eye.clone().add(new V(...(o.at ?? [0, 0, -10]))) : new V(...(o.at ?? [0, 0, 0])), new V(0, 1, 0));
  world.camera.fov = o.fov ?? 62;
  world.camera.updateProjectionMatrix();
  for (const c of craft.values()) c.setVisible(false);
  const row = o.line ? IDS.map(get) : [ship], out = [];
  let x = 0;
  for (const c of row) {
    const box = new THREE.Box3().setFromBufferAttribute((c.group.getObjectByName('hull') as THREE.Mesh).geometry.getAttribute('position') as THREE.BufferAttribute), wide = box.max.x;
    if (o.line) x += wide;
    Object.assign(c, { gear: 0, throttle: 0, boost: 0, pulse: 0, heat: 0, dust: 0, damage: 0, cockpit: false }, o.state);
    c.setVisible(true);
    c.group.quaternion.copy(q);
    c.group.position.copy(o.line ? stand(x, -box.min.z, c.clearance) : pos).sub(camPos);
    c.aim(o.aim ? new V(...o.aim).applyQuaternion(q) : null);
    if (o.line) x += wide + 5;
    out.push(c);
  }
  if (o.line) {
    android ??= new Android(world);
    while (!android.ready) await new Promise((r) => setTimeout(r, 20));
    android.group.position.copy(stand(14, -9, 0)).sub(camPos);
    android.group.quaternion.copy(q);
    android.update(0.02, 1, { speed: 0, strafe: 0, forward: 1, grounded: true, vy: 0, jet: false, swim: false, lookYaw: 0, lookPitch: 0, crouch: 0 });
  }
  if (android) android.group.visible = !!o.line;
  const cq = q.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(m));
  for (let i = 0; i < (o.settle ?? 1); i++) {
    world.place(camPos, cq, pos, 0);
    if (i) await new Promise((r) => setTimeout(r, 100));
  }
  for (const c of out) for (const dt of [0, 5, 0]) c.update(dt, 12.31);
  world.draw();
  return { calls: world.renderer.info.render.calls, tris: world.renderer.info.render.triangles };
}
/** Contact sheet of studio pictures. */
async function sheet(rows: Parameters<typeof photograph>[2][], ids: ModelId[] = IDS) {
  document.querySelectorAll('.pic').forEach((e) => e.remove());
  const div = document.body.appendChild(document.createElement('div'));
  div.className = 'pic';
  div.style.cssText = 'position:absolute;top:0;left:0;z-index:2;display:flex;flex-wrap:wrap;width:100vw;background:#000';
  for (const id of ids) for (const o of rows) div.append(o ? await photograph(world, id, o) : await craftPortrait(world, id));
}
/** Swaps ships as the game would: build, draw, drop the old one. Reports the hitch and what is left behind. */
async function swap(rounds = 2) {
  const info = world.renderer.info, out = [];
  let old = get('wayfarer');
  await look({ id: 'wayfarer' });
  for (let r = 0; r < rounds; r++) for (const id of IDS) {
    const t = performance.now(), c = buildCraft(world, id), built = performance.now() - t;
    c.group.position.copy(old.group.position);
    old.dispose();
    c.update(0.02, 1);
    world.draw();
    out.push([id, Math.round(built), info.memory.geometries, info.memory.textures, info.programs?.length]);
    old = c;
  }
  craft.clear();
  return out;
}
Object.assign(window, { swap, look, sheet, measure, world, THREE, IDS, craftPortrait });
document.title = 'ready';
