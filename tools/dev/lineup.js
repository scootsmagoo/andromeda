// People stood in a row in front of the camera, to be looked at. Used as EVAL="import('/tools/dev/lineup.js').then((m) => m.default({ ... }))" with tools/citylook.mjs.
import { Crowd, ACT } from '/src/render/crowd.ts';
import * as THREE from 'three';
/** who: [cast, seed, speed, idle, scale, act?, uniform?, trim?, tumble?][]; gap between them, how far off, how high the camera and what it looks at, the turn of each. */
export default async ({ who, gap = 0.75, far = 5, eye = 1.5, at = 1, turn = 0, t = 3, x = 0 }) => {
  const g = andromeda, w = g.world, b = VIEWS.b, n = who.length, [cam, aim, up] = window.fixed, u = up.clone().normalize(), f = aim.clone().sub(cam); f.addScaledVector(u, -f.dot(u)).normalize();
  const r = f.clone().cross(u), mid = g.walker.pos.clone().addScaledVector(f, 6), D = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), idle: new Uint8Array(n), cast: new Uint8Array(n), uniform: new Float32Array(n * 3).fill(-1), trim: new Float32Array(n * 3).fill(-1), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5) };
  mid.addScaledVector(u, b.heightAt(mid.clone().normalize()) + b.def.radius - mid.length()); window.line?.dispose();
  const group = new THREE.Group(), c = (window.line = new Crowd(w, b.lit, group, n)); group.position.copy(mid); b.group.add(group);
  who.forEach(([cast, seed, speed = 0, idle = 0, scale = 1, act, uni, trim, tum], i) => {
    const p = r.clone().multiplyScalar((i - (n - 1) / 2) * gap); p.toArray(D.pos, i * 3); u.toArray(D.up, i * 3); f.clone().negate().applyAxisAngle(u, Array.isArray(turn) ? turn[i] : turn).toArray(D.dir, i * 3);
    D.cast[i] = cast; D.seed[i] = seed; D.speed[i] = speed; D.idle[i] = idle; D.scale[i] = scale; if (act) D.act.set(act, i * ACT); if (uni) D.uniform.set(uni, i * 3); if (trim) D.trim.set(trim, i * 3); if (tum) D.tumble.set(tum, i * 5);
  });
  const eyeAt = mid.clone().addScaledVector(f, -far).addScaledVector(u, eye).addScaledVector(r, x), local = eyeAt.clone().sub(mid);
  for (let i = 0; i < 900 && !c.figures.ready; i++) { c.update(1 / 30, t, D, local); await new Promise((q) => setTimeout(q, 20)); }
  for (let i = 0; i < 40; i++) c.update(1 / 30, t + i / 30, D, local);
  window.fixed = [eyeAt, mid.clone().addScaledVector(u, at).addScaledVector(r, x), u];
  await run(0.1);
  const t0 = performance.now(); for (let i = 0; i < 30; i++) c.update(1 / 30, t + 1.3 + i / 30, D, local);
  return [c.figures.ready, +((performance.now() - t0) / 30).toFixed(3)];
};
