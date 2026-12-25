// Ship viewer for screenshots: window.look({...}) draws one frame.
import '../../src/ui/theme.css';
import * as THREE from 'three';
import { Ship } from '../../src/render/ship';
import { World } from '../../src/render/world';
import { starsNear } from '../../src/universe/galaxy';

const world = new World(document.getElementById('view') as HTMLCanvasElement, (new URLSearchParams(location.search).get('q') as 'low') ?? 'low');
world.autoScale = false;
const star = starsNear([-20500, 0, 25800], 45).find((s) => s.kind === 'G')!;
world.loadSystem(star);
const t0 = performance.now();
const ship = new Ship(world);
const built = performance.now() - t0;
let tris = 0;
ship.group.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3; });
console.info(`ship built in ${built.toFixed(0)} ms, ${tris} triangles; planets ${world.sys.planets.map((p) => `${p.type}/${p.atmosphere ? 'air' : '-'}`).join(' ')}`);

interface Look { cam: [number, number, number]; at?: [number, number, number]; planet?: string; alt?: number; sun?: number; az?: number; fov?: number; settle?: number; dt?: number; state?: Partial<Ship>; ground?: boolean }
/** Camera and target in ship space; `sun` is the star's height in degrees, `az` its bearing from the nose. */
async function look(o: Look) {
  const p = world.planets.find((q) => q.def.type === (o.planet ?? 'terran')) ?? world.planets.find((q) => !q.giant)!;
  world.spinPlanets(100);
  const sun = p.sunDir, el = THREE.MathUtils.degToRad(o.sun ?? 40);
  const side = new THREE.Vector3(0, 1, 0).cross(sun).normalize();
  const up = sun.clone().multiplyScalar(Math.sin(el)).addScaledVector(side, Math.cos(el)).normalize();
  const pos = p.pos.clone().addScaledVector(up, p.def.radius);
  const flat = sun.clone().addScaledVector(up, -sun.dot(up)).normalize().applyAxisAngle(up, THREE.MathUtils.degToRad(o.az ?? 0));
  const ground = Math.max(p.groundHeight(pos), 0);
  pos.addScaledVector(up, ground + (o.ground ? ship.clearance : (o.alt ?? 30000)));
  const back = flat.clone().negate(), right = up.clone().cross(back).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
  Object.assign(ship, { gear: 0, throttle: 0, boost: 0, pulse: 0, heat: 0, dust: 0, cockpit: false }, o.state);
  const eye = o.state?.cockpit ? ship.eye.clone() : new THREE.Vector3(...o.cam);
  const camPos = eye.clone().applyQuaternion(q).add(pos);
  const m = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Vector3(0, 1, 0));
  const cq = q.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(m));
  world.camera.fov = o.fov ?? 62;
  world.camera.updateProjectionMatrix();
  ship.group.quaternion.copy(q);
  ship.group.position.copy(pos).sub(camPos);
  for (let i = 0; i < (o.settle ?? 1); i++) {
    world.place(camPos, cq, pos, 0);
    if (i) await new Promise((r) => setTimeout(r, 120));
  }
  ship.update(0, 12.31);
  ship.update(5, 12.31);
  world.draw();
}
Object.assign(window, { look, world, ship, THREE });
document.title = 'ready';

/** Renders a scene of sound offline and reports its levels. */
import { Audio, type AudioState } from '../../src/game/audio';
Object.assign(window, {
  async hear(seconds: number, state: Partial<AudioState>, calls: [number, string, ...unknown[]][] = [], wav = false) {
    const SR = 32000, ctx = new OfflineAudioContext(2, seconds * SR, SR), a = new Audio(() => ctx);
    a.unlock();
    const s: AudioState = { mode: 'title', throttle: 0, boost: 0, pulse: 0, speed: 0, air: 0, wind: 0, water: 0, night: 0, life: 0, ...state };
    a.update(1, s);
    const todo = [...calls];
    for (let t = 0.1; t < seconds; t += 0.1) void ctx.suspend(t).then(() => {
      a.update(0.1, s);
      while (todo.length && todo[0]![0] <= ctx.currentTime) {
        const [, name, ...args] = todo.shift()!;
        (a as unknown as Record<string, (...x: unknown[]) => void>)[name]!(...args);
      }
      void ctx.resume();
    });
    const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1);
    let peak = 0, sum = 0, bad = 0, jump = 0, dc = 0;
    const secs: number[] = [];
    let e = 0;
    for (let i = 0; i < L.length; i++) {
      const v = L[i]!;
      if (!Number.isFinite(v) || !Number.isFinite(R[i]!)) bad++;
      peak = Math.max(peak, Math.abs(v), Math.abs(R[i]!));
      if (i) jump = Math.max(jump, Math.abs(v - L[i - 1]!));
      sum += v * v;
      dc += v;
      e += v * v;
      if ((i + 1) % (SR * 2) === 0) { secs.push(+Math.sqrt(e / (SR * 2)).toFixed(3)); e = 0; }
    }
    const res: Record<string, unknown> = { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / L.length).toFixed(4), bad, jump: +jump.toFixed(3), dc: +(dc / L.length).toFixed(5), secs };
    if (wav) res.pcm = Array.from(L.filter((_, i) => i % 2 === 0), (v) => Math.round(v * 32767));
    return res;
  },
});
