// Test page for creatures, monoliths and weather. Driven from scripts through window.dev.
import * as THREE from 'three';
import { Life } from '../../src/render/life';
import { Monoliths } from '../../src/render/monolith';
import { Weather } from '../../src/render/weather';
import type { PlanetBody } from '../../src/render/planet';
import { World } from '../../src/render/world';
import { starsNear } from '../../src/universe/galaxy';
import { generateSystem } from '../../src/universe/system';

const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, 'low');
W.autoScale = false;
const stars = starsNear([-20500, 0, 25800], 60);
let body: PlanetBody, life: Life, mono: Monoliths, time = 100;
const weather = new Weather(W);
const focus = new V(), quat = new THREE.Quaternion(), eye = new V();

const look = (from: THREE.Vector3, to: THREE.Vector3) => {
  const up = from.clone().sub(body.pos).normalize();
  quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, up));
  eye.copy(from);
};
const step = (dt: number) => {
  time += dt;
  W.time = time;
  life.update(dt, time, focus);
  mono.update(dt, time, focus);
};
const dev = {
  W, THREE,
  get life() { return life; }, get mono() { return mono; }, get body() { return body; },
  /** nth planet of a type whose species include `plan`. */
  open(type: string, plan = '', nth = 0, mu = 0.6) {
    for (const s of stars) {
      if (s.kind !== 'G' && s.kind !== 'F' && s.kind !== 'K') continue;
      const p = generateSystem(s).planets.find((q) => q.type === type && q.radius > 2e5);
      if (!p) continue;
      W.loadSystem(s);
      W.spinPlanets(time);
      body = W.planets[p.id]!;
      W.nearest = body;
      const l = new Life(W, body);
      if ((plan && !l.kinds.some((k) => k.plan === plan)) || nth-- > 0) { l.dispose(); continue; }
      life?.dispose();
      mono?.dispose();
      life = l;
      mono = new Monoliths(W, body);
      dev.stand(mu);
      return { name: body.def.name, kinds: l.kinds, creatures: body.def.creatures, R: body.def.radius };
    }
    return null;
  },
  /** Put the focus on dry land where the sun stands at asin(mu). */
  stand(mu: number, skip = 0) {
    const S = body.sunDir, ax = new V(0, 1, 0).cross(S).normalize();
    for (let i = 0; i < 1500; i++) {
      const q = S.clone().multiplyScalar(mu).addScaledVector(ax.clone().applyAxisAngle(S, i * 0.31), Math.sqrt(1 - mu * mu)).normalize();
      const pos = body.pos.clone().addScaledVector(q, body.def.radius);
      const h = body.groundHeight(pos);
      if (h > 12 && h < 900 && skip-- <= 0) { focus.copy(pos).addScaledVector(q, h + 1.8); return h; }
    }
    focus.copy(body.pos).addScaledVector(S.clone().multiplyScalar(mu).addScaledVector(ax, Math.sqrt(1 - mu * mu)).normalize(), body.def.radius + 3);
    return -1;
  },
  settle(n: number, dt = 0.1) { for (let i = 0; i < n; i++) step(dt); },
  list(plan: string) {
    const k = life.kinds.find((x) => x.plan === plan);
    return life.nearby(focus, 4000).filter((c) => c.name === k?.name);
  },
  move(p: THREE.Vector3) { focus.copy(p); },
  /** Camera at offset (right, up, back) in metres from a target, facing it. Up is above ground if `ground`. */
  frame(t: THREE.Vector3, az: number, dist: number, high: number, aim = 0, ground = true) {
    const up = t.clone().sub(body.pos).normalize();
    // Azimuth is measured from the sun, so 0 puts the light behind the camera.
    const s = body.sunDir.clone().addScaledVector(up, -body.sunDir.dot(up)).normalize().applyAxisAngle(up, az);
    const from = t.clone().addScaledVector(s, dist);
    const u2 = from.clone().sub(body.pos).normalize();
    const g = body.groundHeight(from);
    if (ground) from.copy(body.pos).addScaledVector(u2, body.def.radius + Math.max(0, g) + high);
    else from.addScaledVector(u2, high);
    look(from, t.clone().addScaledVector(up, aim));
  },
  async draw(dens = 0, wait = true) {
    const t0 = performance.now();
    let k = 0;
    do { W.place(eye, quat, eye, 0); await new Promise((r) => setTimeout(r, 30)); k++; } while (wait && (W.pool.pending || k < 4) && performance.now() - t0 < 60000);
    weather.update(0, time, body, dens);
    W.time = time;
    W.place(eye, quat, eye, 0);
    W.draw();
    const px = new Uint8Array(4), gl = W.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, 6408, 5121, px);
    return { tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls, wait: Math.round(performance.now() - t0) };
  },
};
(window as unknown as { dev: typeof dev }).dev = dev;
