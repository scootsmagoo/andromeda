// Test page for the player character and crowds. Driven from scripts through window.dev.
import * as THREE from 'three';
import { hash32 } from '../../src/core/rng';
import { Android, type AndroidPose } from '../../src/render/android';
import { Crowd, type Walkers } from '../../src/render/crowd';
import type { PlanetBody } from '../../src/render/planet';
import { World } from '../../src/render/world';
import { starsNear } from '../../src/universe/galaxy';
import { generateSystem } from '../../src/universe/system';

const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, 'low');
W.autoScale = false;
const stars = starsNear([-20500, 0, 25800], 60);
let body: PlanetBody, time = 100;
const feet = new V(), quat = new THREE.Quaternion(), eye = new V(), camQ = new THREE.Quaternion();
const t0 = performance.now();
const android = new Android(W);
let buildMs = 0;
const grown = setInterval(() => { if (android.ready) { buildMs = Math.round(performance.now() - t0); clearInterval(grown); } }, 5);
const pose: AndroidPose = { speed: 0, strafe: 0, forward: 1, grounded: true, vy: 0, jet: false, swim: false, lookYaw: 0, lookPitch: 0, crouch: 0 };
let raise = 0;
let crowd: Crowd | null = null, walkers: Walkers | null = null;
const root = new THREE.Group();

const place = () => {
  android.group.position.copy(feet).sub(W.camPos);
  const up = feet.clone().sub(body.pos).normalize();
  android.group.position.addScaledVector(up, raise);
  android.group.quaternion.copy(quat);
};
const step = (dt: number) => {
  time += dt;
  W.time = time;
  place();
  android.update(dt, time, pose);
  if (crowd && walkers) {
    const w = walkers, p = new V(), f = new V(), u = new V();
    for (let i = 0; i < w.count; i++) {
      p.fromArray(w.pos, i * 3).addScaledVector(f.fromArray(w.dir, i * 3), w.speed[i]! * dt);
      if (w.speed[i]) {
        u.fromArray(w.up, i * 3);
        const at = p.clone().add(feet);
        p.addScaledVector(u, body.def.radius + body.groundHeight(at) - at.distanceTo(body.pos));
      }
      p.toArray(w.pos, i * 3);
    }
    crowd.update(dt, time, w, eye.clone().sub(feet));
  }
};
const dev = {
  W, THREE, android, pose, feet,
  get buildMs() { return buildMs; },
  get body() { return body; },
  get crowd() { return crowd; },
  get walkers() { return walkers; },
  tris: () => android.group.children.reduce((a, m) => a + ((m as THREE.Mesh).geometry?.index?.count ?? 0) / 3, 0),
  open(type: string, nth = 0, mu = 0.6, skip = 0) {
    for (const s of stars) {
      if (s.kind !== 'G' && s.kind !== 'F' && s.kind !== 'K') continue;
      const p = generateSystem(s).planets.find((q) => q.type === type && q.radius > 2e5);
      if (!p || nth-- > 0) continue;
      W.loadSystem(s);
      W.spinPlanets(time);
      body = W.planets[p.id]!;
      W.nearest = body;
      dev.stand(mu, skip);
      return { name: body.def.name, R: body.def.radius };
    }
    return null;
  },
  /** Stand on fairly level dry land where the sun is at asin(mu), facing `az` from the sun. */
  stand(mu: number, skip = 0, az = 0) {
    const S = body.sunDir, ax = new V(0, 1, 0).cross(S).normalize();
    for (let i = 0; i < 3000; i++) {
      const q = S.clone().multiplyScalar(mu).addScaledVector(ax.clone().applyAxisAngle(S, i * 0.31), Math.sqrt(1 - mu * mu)).normalize();
      const pos = body.pos.clone().addScaledVector(q, body.def.radius), h = body.groundHeight(pos);
      if (h < 5 || h > 900) continue;
      const side = new V(0, 1, 0).cross(q).normalize(), h2 = body.groundHeight(pos.clone().addScaledVector(side, 6)), h3 = body.groundHeight(pos.clone().addScaledVector(side.cross(q), 6));
      if (Math.abs(h2 - h) > 0.6 || Math.abs(h3 - h) > 0.6 || skip-- > 0) continue;
      feet.copy(pos).addScaledVector(q, h);
      dev.face(az);
      return h;
    }
    return -1;
  },
  /** Heading measured from the sun, radians to the left. */
  face(az: number) {
    const up = feet.clone().sub(body.pos).normalize();
    const f = body.sunDir.clone().addScaledVector(up, -body.sunDir.dot(up)).normalize().applyAxisAngle(up, az);
    quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.clone().cross(up), up, f.clone().negate()));
  },
  /** Moves the android over the ground for real, so feet can be checked against it. */
  walk(sec: number, dt = 1 / 60) {
    for (let t = 0; t < sec; t += dt) {
      const m = Math.hypot(pose.strafe, pose.forward) || 1;
      const d = new V(pose.strafe / m, 0, -pose.forward / m).applyQuaternion(quat).multiplyScalar(pose.speed * dt);
      feet.add(d);
      const up = feet.clone().sub(body.pos).normalize();
      const h = body.groundHeight(feet);
      feet.copy(body.pos).addScaledVector(up, body.def.radius + h);
      quat.premultiply(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0).applyQuaternion(quat), up));
      step(dt);
    }
  },
  settle(sec: number, dt = 1 / 60) { for (let t = 0; t < sec; t += dt) step(dt); },
  set(p: Partial<AndroidPose> & { raise?: number }) { raise = p.raise ?? raise; delete p.raise; Object.assign(pose, p); },
  /** Camera around the android: angle from its back, distance, height of eye and of aim, shift to the right. */
  cam(az: number, dist: number, high: number, aim: number, right = 0, fov = 62) {
    const o = new V(right, high, 0).add(new V(Math.sin(az) * dist, 0, Math.cos(az) * dist)), a = new V(right * Math.cos(az), aim, 0);
    if (az) { o.x = Math.sin(az) * dist + right * Math.cos(az); o.z = Math.cos(az) * dist - right * Math.sin(az); a.z = -right * Math.sin(az); }
    const up = new V(0, 1, 0).applyQuaternion(quat);
    eye.copy(o).applyQuaternion(quat).add(feet).addScaledVector(up, 0);
    a.applyQuaternion(quat).add(feet);
    camQ.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, a, up));
    W.camera.fov = fov;
    W.camera.updateProjectionMatrix();
  },
  people(n: number, spread: number, near = 3, seed = 1) {
    crowd?.dispose();
    W.scene.remove(root);
    W.scene.add(root);
    crowd = new Crowd(W, W.lit, root, 200);
    const w: Walkers = { count: n, pos: new Float32Array(600), dir: new Float32Array(600), up: new Float32Array(600), speed: new Float32Array(200), seed: new Uint32Array(200) };
    for (let i = 0; i < n; i++) {
      const r = (k: number) => hash32(seed, i, k) / 4294967296;
      const a = (r(1) - 0.5) * 1.5, d = near + spread * Math.sqrt(r(2)), at = new V(Math.sin(a) * d, 0, -Math.cos(a) * d).applyQuaternion(quat).add(feet);
      const up = at.clone().sub(body.pos).normalize();
      const h = body.groundHeight(at);
      at.copy(body.pos).addScaledVector(up, body.def.radius + h);
      at.sub(feet).toArray(w.pos, i * 3);
      up.toArray(w.up, i * 3);
      const f = new V(Math.sin(r(3) * 6.283), 0, Math.cos(r(3) * 6.283)).applyQuaternion(quat);
      f.addScaledVector(up, -f.dot(up)).normalize().toArray(w.dir, i * 3);
      w.speed[i] = r(4) < 0.45 ? 0 : 0.9 + r(5) * 0.8;
      w.seed[i] = hash32(seed, i, 77);
    }
    walkers = w;
  },
  /** One of each kind in a row, facing the android's way. */
  lineup(speed: number, idle = 0) {
    dev.people(6, 1);
    const w = walkers!;
    const seeds = new Map<number, number>(), c = crowd as unknown as { meet(i: number, s: number): void; kind: Uint8Array; idle: Uint8Array };
    for (let s = 1; seeds.size < 6; s++) { c.meet(0, s); if (!seeds.has(c.kind[0]!) && (idle === 0 || c.idle[0] === idle || c.kind[0] === 5)) seeds.set(c.kind[0]!, s); }
    for (let i = 0; i < 6; i++) {
      const at = new V((i - 2.5) * 1.05, 0, 0).applyQuaternion(quat);
      at.addScaledVector(new V(0, 1, 0).applyQuaternion(quat), body.groundHeight(at.clone().add(feet)) - body.groundHeight(feet));
      at.toArray(w.pos, i * 3);
      new V(0, 0, -1).applyQuaternion(quat).toArray(w.dir, i * 3);
      w.speed[i] = speed; w.seed[i] = seeds.get(i)!;
    }
  },
  /** Walk on the spot, so to speak: strides without going anywhere. */
  march(sec: number) { const w = walkers!, keep = w.pos.slice(); dev.settle(sec); w.pos.set(keep); step(0); },
  async draw(wait = true) {
    const t = performance.now();
    let k = 0;
    do { W.place(eye, camQ, feet, 0); await new Promise((r) => setTimeout(r, 30)); k++; } while (wait && (W.pool.pending || k < 4) && performance.now() - t < 60000);
    place();
    root.position.copy(feet).sub(W.camPos);
    android.fx.position.copy(android.group.position);
    W.draw();
    const px = new Uint8Array(4), gl = W.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, 6408, 5121, px);
    return { tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls, wait: Math.round(performance.now() - t) };
  },
};
(window as unknown as { dev: typeof dev }).dev = dev;
