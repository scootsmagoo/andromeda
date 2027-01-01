// What the animals of a few worlds cost the processor, without a browser: node tools/lifebench.mjs [worlds each, 1] [types, desert,terran,ocean,exotic]
// Run it from another worktree (node /path/to/lifebench.mjs) to compare. HASH=1 prints where everybody ended up instead, to see that nobody lives differently. PROF=dir leaves a .cpuprofile (with node --cpu-prof).
import * as THREE from 'three';
import { createServer } from 'vite';
const srv = await createServer({ root: process.cwd(), logLevel: 'error', configFile: false, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom', cacheDir: '/tmp/lifebench-cache' }), load = (p) => srv.ssrLoadModule(p);
const { Life, SlowWork } = await load('/src/render/life.ts'), { makeLit } = await load('/src/render/lit.ts'), { Terrain } = await load('/src/universe/terrain.ts'), { starsNear } = await load('/src/universe/galaxy.ts'), { generateSystem } = await load('/src/universe/system.ts'), { newFrame } = await load('/src/core/spare.ts');
const each = +(process.argv[2] ?? 1), types = (process.argv[3] ?? 'desert,terran,ocean,exotic').split(','), V = (...a) => new THREE.Vector3(...a), SETTLE = +(process.env.SETTLE ?? 20), SECS = +(process.env.SECS ?? 8);
let steps = [], grown = 0, heights = 0; const add = SlowWork.prototype.add;
SlowWork.prototype.add = function (g, r) { let n = 0; const w = { next() { const t = performance.now(), q = g.next(), ms = performance.now() - t; n++; if (q.done) grown++; steps.push([ms, q.done ? 'end' : n]); return q; }, [Symbol.iterator]: () => w, return: () => g.return?.() }; add.call(this, w, r); };
const Lh = Life.prototype.height; Life.prototype.height = function (d) { heights++; return Lh.call(this, d); };
const f2 = (v) => v.toFixed(2), stat = (a) => { a = Float64Array.from(a).sort(); const n = a.length, cut = Math.ceil(n * 0.95); return { mean: a.reduce((x, y) => x + y, 0) / n, trim: a.slice(0, cut).reduce((x, y) => x + y, 0) / cut, max: a[n - 1], p99: a[Math.floor(n * 0.99)] }; };
for (const type of types) {
  let left = each;
  for (const s of starsNear([8280, -286, -52246], 200)) for (const d of left ? generateSystem(s).planets : []) {
    if (d.type !== type || !left) continue; left--;
    const world = { tex: { detail: new THREE.Texture() }, seas: { set() {} }, under: new THREE.Scene(), fx: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), pipe: { depthUniforms: {} } }, terrain = new Terrain(d);
    const body = { def: d, group: new THREE.Group(), lit: makeLit(), terrain, giant: false, view: { under: {} }, clutter: { add() {} }, quat: new THREE.Quaternion(), pos: V(), sunDir: V(), lamps: [], heightAt: (l) => terrain.height(l.x, l.y, l.z), toLocal: (w, o) => o.copy(w) }; world.nearest = body;
    // Somewhere dry and level, out in the country, in the morning.
    const h = (v) => terrain.height(v.x, v.y, v.z); let p = null; for (let i = 1; i < 4000 && !p; i++) { const a = i * 2.39996, y = 1 - (2 * i) / 4000, r = Math.sqrt(1 - y * y), q = V(Math.cos(a) * r, y * 0.7, Math.sin(a) * r).normalize(), q2 = q.clone().addScaledVector(V(q.z, 0, -q.x).normalize(), 20 / d.radius).normalize(); if (h(q) > 4 && h(q) < 900 && Math.abs(h(q) - h(q2)) < 3 && !terrain.cityAt(q.x, q.y, q.z, 3)) p = q; }
    const fwd = V(0, 1, 0).cross(p).normalize(), up = V(), at = V(), m = new THREE.Matrix4(); body.sunDir.copy(p).multiplyScalar(0.5).addScaledVector(fwd, 0.8).normalize();
    const t0 = performance.now(), life = new Life(world, body), born = performance.now() - t0; let time = 100; const ms = new Map();
    const note = (o, k, n) => { const was = o[k]; o[k] = function (...a) { const t = performance.now(); was.apply(this, a); const e = ms.get(n) ?? ms.set(n, { now: 0, all: [] }).get(n); e.now += performance.now() - t; }; };
    for (const q of life.species) { note(q, 'update', `${q.plan}${q.kin ? ':' + q.kin.id : ''}`); note(q, 'roam', 'roam'); } note(life.work, 'run', 'meshes'); note(life, 'update', 'LIFE');
    const run = (n, v) => { heights = 0; for (const e of ms.values()) e.all = []; for (let i = 0; i < n; i++) { newFrame(1 / 60); time += 1 / 60; up.copy(p); p.addScaledVector(fwd, v / 60 / d.radius).normalize(); fwd.addScaledVector(p, -fwd.dot(p)).normalize(); at.copy(p).multiplyScalar(d.radius + Math.max(0, h(p)) + 1.7); world.camera.quaternion.setFromRotationMatrix(m.lookAt(V(), fwd, p)); for (const e of ms.values()) e.now = 0; life.update(1 / 60, time, at); for (const e of ms.values()) e.all.push(e.now); } };
    run(SETTLE * 60, 0); const g1 = grown, arr = stat(ms.get('LIFE').all), long1 = steps.sort((a, b) => b[0] - a[0]).slice(0, 5).map((q) => `${f2(q[0])}@${q[1]}`); steps = []; grown = 0; const c0 = process.cpuUsage(); run(SECS * 60, 4); const cpu = process.cpuUsage(c0).user / 1000 / (SECS * 60);
    const rows = [...ms].map(([k, e]) => [k, stat(e.all)]).filter(([, q]) => q.mean > 0.02).sort((a, b) => b[1].trim - a[1].trim); let all = 0, drawn = 0, inst = 0, tris = 0, sum = 0; for (const q of life.species) for (const g of q.herds ?? q.flocks ?? []) { all += g.list.length; for (const w of g.list) sum += (w.x + w.z) * 1e3 + (w.head ?? 0); } life.root.traverse((q) => { if (q.isInstancedMesh && q.visible) { drawn++; inst += q.count; tris += (q.geometry.index.count / 3) * q.count; } });
    console.log(`${d.name} (${type}): kinds ${life.species.length}, born ${f2(born)} ms; arriving ${f2(arr.mean)} mean ${f2(arr.max)} max, ${g1} meshes, longest ${long1.join(' ')}; walking CPU ${f2(cpu)} ms, heights ${f2(heights / (SECS * 60))}, ${grown} meshes, longest ${steps.sort((a, b) => b[0] - a[0]).slice(0, 3).map((q) => `${f2(q[0])}@${q[1]}`).join(' ')}; ${all} animals, ${drawn} draws, ${inst} drawn, ${(tris / 1e3) | 0}k tris${process.env.HASH ? `, sum ${sum.toFixed(3)}` : ''}`);
    console.log('   ' + rows.slice(0, +(process.env.ROWS ?? 14)).map(([k, q]) => `${k} ${f2(q.trim)}/${f2(q.max)}`).join('  ')); steps = []; grown = 0; life.dispose();
  }
}
await srv.close();
