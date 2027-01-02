// The longest single steps of making every animal of some worlds, each the best of three so that a busy machine does not count: node tools/lifesteps.mjs [types] [limit ms, 1.5]
// HASH=1 adds a sum over all the finished meshes, to see that a change has changed none.
import * as THREE from 'three';
import { createServer } from 'vite';
const srv = await createServer({ root: process.cwd(), logLevel: 'error', configFile: false, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom', cacheDir: '/tmp/lifebench-cache' }), load = (p) => srv.ssrLoadModule(p);
const { Life } = await load('/src/render/life.ts'), { makeLit } = await load('/src/render/lit.ts'), { starsNear } = await load('/src/universe/galaxy.ts'), { generateSystem } = await load('/src/universe/system.ts');
const sum = (g) => { let h = 0; for (const k of Object.keys(g.attributes).sort()) for (const v of g.attributes[k].array) h = (Math.imul(h, 31) + Math.round(v * 1e5)) | 0; for (const v of g.index.array) h = (Math.imul(h, 31) + v) | 0; return h; };
const lim = +(process.argv[3] ?? 1.5); let hash = 0;
for (const type of (process.argv[2] ?? 'desert,terran,ocean,exotic').split(',')) {
  const d = starsNear([8280, -286, -52246], 200).flatMap((s) => generateSystem(s).planets).find((p) => p.type === type), runs = [], makes = []; let total = 0;
  for (let k = 0; k < 3; k++) {
    const world = { tex: { detail: new THREE.Texture() }, seas: { set() {} }, under: new THREE.Scene(), fx: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), pipe: { depthUniforms: {} } }, life = new Life(world, { def: d, group: new THREE.Group(), lit: makeLit(), terrain: null, giant: false, view: { under: {} }, clutter: { add() {} } });
    const all = []; let q = life.work.q; for (let i = 0; i < q.length; i++) { const t = []; let n = 0, r; do { const a = performance.now(); r = q[i].g.next(); t.push(performance.now() - a); } while (!r.done && ++n < 1e5); all.push(t); }
    runs.push(all); if (k === 2 && process.env.HASH) for (const g of life.trash) if (g.isBufferGeometry) hash = (Math.imul(hash, 31) + sum(g)) | 0; if (k < 2) life.dispose(); else makes.push(...life.species.map((s) => s.plan + (s.kin ? ':' + s.kin.id : '')));
  }
  const bad = []; runs[0].forEach((t, i) => t.forEach((_, j) => { const ms = Math.min(...runs.map((r) => r[i]?.[j] ?? 99)); total += ms; if (ms > lim) bad.push([ms, `${i}@${j}${j === t.length - 1 ? 'end' : ''}`]); }));
  console.log(`${type}: ${runs[0].length} meshes ${total | 0} ms; over ${lim}: ${bad.length}: ${bad.sort((a, b) => b[0] - a[0]).slice(0, 14).map((q) => `${q[0].toFixed(1)} ${q[1]}`).join(', ')}`);
}
if (process.env.HASH) console.log('sum', hash);
await srv.close();
