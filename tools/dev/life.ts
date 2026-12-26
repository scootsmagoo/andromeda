// Test page for creatures, monoliths and weather. Driven from scripts through window.dev.
import * as THREE from 'three';
import { Life } from '../../src/render/life';
import { vp, vx, vy, vz } from '../../src/render/life-core';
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
  stand(mu: number, skip = 0, lo = 12, hi = 900) {
    const S = body.sunDir, ax = new V(0, 1, 0).cross(S).normalize();
    for (let i = 0; i < 6000; i++) {
      const q = S.clone().multiplyScalar(mu).addScaledVector(ax.clone().applyAxisAngle(S, i * 0.31), Math.sqrt(1 - mu * mu)).normalize();
      const pos = body.pos.clone().addScaledVector(q, body.def.radius);
      const h = body.groundHeight(pos);
      if (h > lo && h < hi && skip-- <= 0) { focus.copy(pos).addScaledVector(q, h + 1.8); return h; }
    }
    focus.copy(body.pos).addScaledVector(S.clone().multiplyScalar(mu).addScaledVector(ax, Math.sqrt(1 - mu * mu)).normalize(), body.def.radius + 3);
    return -1;
  },
  /** Like stand, but somewhere green and open. */
  meadow(mu: number, skip = 0) {
    for (let k = 0; k < 400; k++) {
      dev.stand(mu, k, 8, 900);
      const d = body.toLocal(focus, new V()).normalize(), s = life.site(d);
      if (s.green > 0.55 && s.slope < 0.25 && life.stand(d) < 0.4 && life.urban(d) < 0.01 && skip-- <= 0) return k;
    }
    return -1;
  },
  /** A spot at the waterline, with `plan` about if one is named. */
  beach(mu: number, plan = '', skip = 0) {
    const S = body.sunDir, ax = new V(0, 1, 0).cross(S).normalize(), R = body.def.radius;
    const at = (t: number) => S.clone().multiplyScalar(mu).addScaledVector(ax.clone().applyAxisAngle(S, t), Math.sqrt(1 - mu * mu)).normalize().multiplyScalar(R).add(body.pos), high = (t: number) => body.groundHeight(at(t)) - 1.2;
    for (let i = 0; i < 4000; i++) {
      let lo = i * 0.0016, hi = lo + 0.0016;
      const up = high(lo) > 0;
      if (up === high(hi) > 0) continue;
      for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (high(m) > 0 === up) lo = m; else hi = m; }
      const p = at(lo), u = p.clone().sub(body.pos).normalize();
      focus.copy(p).addScaledVector(u, 3);
      (life as any).was.copy(body.toLocal(focus, new V()));
      dev.settle(25, 0.03);
      if (plan && !dev.packs(plan).length) continue;
      if (skip-- <= 0) return i;
    }
    return -1;
  },
  /** Average cost of an update, and what it draws. */
  cost(n = 400, dt = 1 / 60) {
    const L = life as any, each: Record<string, number> = {}, t: number[] = [];
    for (const q of L.species) if (!q.timed) {
      q.timed = true;
      for (const k of ['update', 'roam']) { const f = q[k].bind(q); q[k] = (...a: any[]) => { const s = performance.now(); f(...a); each[q.plan + '.' + k] = (each[q.plan + '.' + k] ?? 0) + performance.now() - s; }; }
    }
    for (let i = 0; i < n; i++) { const s = performance.now(); step(dt); t.push(performance.now() - s); }
    t.sort((a, b) => a - b);
    const m = [...L.root.children, ...L.skyRoot.children].filter((c: any) => c.visible && c.count);
    return { mean: +(t.reduce((a, b) => a + b, 0) / n).toFixed(2), p95: +t[Math.floor(n * 0.95)].toFixed(2), max: +t[n - 1].toFixed(1), draws: m.length, shadows: m.filter((c: any) => c.castShadow).length, bodies: m.reduce((a: number, c: any) => a + c.count, 0), tris: m.reduce((a: number, c: any) => a + (c.count * c.geometry.index.count) / 3, 0), heavy: m.map((c: any) => [c.geometry.index.count / 3, c.count]).sort((a: any, b: any) => b[0] * b[1] - a[0] * a[1]).slice(0, 6), each: Object.fromEntries(Object.entries(each).map(([k, v]) => [k, +(v / n).toFixed(3)]).filter(([, v]) => (v as number) > 0.03)) };
  },
  settle(n: number, dt = 0.1) { for (let i = 0; i < n; i++) step(dt); },
  list(plan: string) {
    const k = life.kinds.find((x) => x.plan === plan);
    return life.nearby(focus, 4000).filter((c) => c.name === k?.name);
  },
  move(p: THREE.Vector3) { focus.copy(p); },
  /** Every group of a plan with its nearest member, in world space. */
  packs(plan: string) {
    return (life as any).species.filter((q: any) => q.plan === plan).flatMap((q: any) => (q.herds ?? q.flocks ?? q.pods ?? q.list ?? []).map((h: any) => {
      const at = h.list?.[0]?.p ? h.list.find((w: any) => w.seen !== false && w.p.lengthSq())?.p : h.cx !== undefined ? h.at(h.cx, h.cz, h.cy ?? h.h ?? 0, new V()) : h.p?.isVector3 ? h.p : h.at ?? h.p?.o;
      return at ? { q, h, d: at.distanceTo((life as any).player.p), pos: at.clone().applyQuaternion(body.quat).add(body.pos) } : null;
    })).filter(Boolean).sort((a: any, b: any) => a.d - b.d);
  },
  /** Walks the focus over to a place and lets everyone settle around it. */
  go(p: THREE.Vector3, off = 0, n = 60) {
    const up = p.clone().sub(body.pos).normalize(), s = new V(0.3, 0.9, 0.1).cross(up).normalize(), q = p.clone().addScaledVector(s, off), u = q.clone().sub(body.pos).normalize();
    focus.copy(body.pos).addScaledVector(u, body.def.radius + Math.max(0, body.groundHeight(q)) + 1.8);
    (life as any).was.copy(body.toLocal(focus, new V()));
    dev.settle(n, 0.05);
  },
  /** What a person standing at the focus sees, turned `az` from the sun. */
  eyes(az = 0, pitch = -0.05) {
    const up = focus.clone().sub(body.pos).normalize(), s = body.sunDir.clone().addScaledVector(up, -body.sunDir.dot(up)).normalize().applyAxisAngle(up, az);
    look(focus, focus.clone().addScaledVector(s, -10).addScaledVector(up, pitch * 10));
  },
  /** Fraction of the picture taken up by each plan, by projecting everyone the player could see. */
  census(range = 300) {
    const out: Record<string, number> = {};
    for (const q of (life as any).species) { let n = 0; q.each((p: THREE.Vector3) => { if (p.distanceTo((life as any).player.p) < range) n++; }); if (n) out[q.name.split(' ')[0] + ':' + q.plan] = n; }
    return out;
  },
  /** Look at a world point from the focus. */
  face(p: THREE.Vector3, lift = 0) { look(focus, p.clone().addScaledVector(p.clone().sub(body.pos).normalize(), lift)); },
  /** No grass, to see the feet. */
  bare() { W.pipe.spec.grass = 0; },
  /** Runs until every mesh is grown. */
  grown(max = 4000) { let n = 0; while (!(life as any).work.idle && n++ < max) step(0.03); return n; },
  /** One species in several poses side by side: each row is [phase, stride, graze, own, yaw, crouch, gallop, fold]. */
  strip(i: number, rows: number[][], gap = 2.3, high = 1) {
    const r = dev.lineup(i, 1, undefined, undefined, 1.5707), L = life as any, q = L.species.filter((x: any) => x.beast && x.near)[i], m = q.near.mesh.instanceMatrix.array;
    vx.set(m[0], m[1], m[2]); vy.set(m[4], m[5], m[6]); vz.set(m[8], m[9], m[10]); const k = vx.length(), o = new V(m[12], m[13], m[14]).add(L.anchorAt), z = vz.clone().normalize();
    vx.normalize(); vy.normalize(); vz.normalize();
    rows.forEach((w, j) => { vp.copy(o).addScaledVector(z, (j - (rows.length - 1) / 2) * gap); L.put(q.near, j, k, ...w.slice(0, 4)); q.near.more[0].setXYZW(j, ...w.slice(4)); q.near.more[1].setXYZW(j, 0, 0, 0, 0.5); });
    L.flush(q.near, rows.length);
    dev.frame(o.clone().addScaledVector(o.clone().normalize(), 0.7).applyQuaternion(body.quat).add(body.pos), 0.5, 0.6 + gap * rows.length * 0.5, high, 0, false);
    return r;
  },
  /** One of them, close: `up` is a fraction of its height. */
  portrait(i: number, az = 0.5, dist = 2, up = 0.8, pose?: number[], mood?: number[]) {
    const r = dev.lineup(i, 1, pose, mood, 1.35), q = (life as any).species.filter((x: any) => x.beast && x.near)[i];
    const m = q.near.mesh.instanceMatrix.array, t = new V(m[12], m[13], m[14]).add(life.anchorAt), k = Math.hypot(m[0], m[1], m[2]);
    const h = q.beast.head, z = new V(m[8], m[9], m[10]);
    if (up > 0.5) t.addScaledVector(z, h.z).addScaledVector(t.clone().normalize(), h.y * k); else t.addScaledVector(t.clone().normalize(), up * k);
    dev.frame(t.applyQuaternion(body.quat).add(body.pos), az, dist, 0, 0, false);
    return r;
  },
  /** Lines the ground animals up side by side, near meshes only, each scaled to the same height. Call draw straight after. */
  lineup(from = 0, count = 4, pose: number[] = [0, 0, 0, 0.3], mood: number[] = [0, 0, 0, 0], turn = 1.2, high = 1.2, gap = 1.9) {
    const L = life as any, all = L.species.filter((q: any) => q.beast && q.near), list = all.slice(from, from + count);
    for (const q of L.species) for (const w of [q.near, q.mid, q.far, q.swarm]) if (w) w.mesh.visible = false;
    const f = body.toLocal(focus, new V()), up = f.clone().normalize(), s = body.sunDir.clone().applyQuaternion(body.quat.clone().invert());
    const back = s.addScaledVector(up, -s.dot(up)).normalize().applyAxisAngle(up, 0.5), side = up.clone().cross(back);
    list.forEach((q: any, i: number) => {
      const k = 1.5 / (q.beast.top * 0.6 + q.spec.g.T * 0.55), p = f.clone().addScaledVector(side, (i - (list.length - 1) / 2) * gap);
      const d = p.normalize(), h = body.heightAt(d), z = back.clone().applyAxisAngle(up, turn), x = d.clone().cross(z).normalize();
      vx.copy(x); vy.copy(d); vz.crossVectors(x, d); vp.copy(d).multiplyScalar(body.def.radius + h);
      L.put(q.near, 0, k, ...pose); q.near.more[0].setXYZW(0, ...mood); q.near.more[1].setXYZW(0, 0, 0, 0, 0.5); L.flush(q.near, 1);
    });
    const c = f.clone().normalize().multiplyScalar(body.def.radius + body.heightAt(f.clone().normalize()) + 0.7).applyQuaternion(body.quat).add(body.pos);
    dev.frame(c, 0.5, 0.8 + gap * count * 0.55, high, 0, true);
    return list.map((q: any) => [q.spec.g.arche, q.spec.size.toFixed(2), q.spec.dress.hide, q.spec.dress.pattern, q.spec.g.horn.kind, q.spec.g.back, q.near.mesh.geometry.index.count / 3, q.far.mesh.geometry.index.count / 3]);
  },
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
  async draw(dens = 0, wait = true, settled = true) {
    const t0 = performance.now();
    let k = 0;
    do { W.place(eye, quat, eye, 0); await new Promise((r) => setTimeout(r, 30)); k++; } while (wait && (W.pool.pending || k < 4) && performance.now() - t0 < 60000);
    weather.update(0, time, body, dens);
    W.time = time;
    W.place(eye, quat, eye, 0);
    if (settled) step(0);
    W.draw();
    const px = new Uint8Array(4), gl = W.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, 6408, 5121, px);
    return { tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls, wait: Math.round(performance.now() - t0) };
  },
};
(window as unknown as { dev: typeof dev }).dev = dev;
