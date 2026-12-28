// Thins out what people.py made and packs it: node tools/models/people-lod.mjs <work folder>
// Three sizes of everybody: for talking to, for passing by, and for across the square.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as S } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
await S.ready;
const dir = process.argv[2], meta = JSON.parse(readFileSync(`${dir}/meta.json`)), out = [], WANT = { body: [5200, 2300, 700], head: [4200, 1300, 260] };
let at = 0;
/** Numbers go in as steps from one to the next, a column and a byte at a time: that way they squeeze to half. */
const put = (a, k) => { const n = a.length / k, w = a.BYTES_PER_ELEMENT, b = Buffer.alloc(a.length * w); for (let c = 0, q = 0; c < k; c++, q += n * w) for (let i = 0, was = 0; i < n; i++) { const d = a[i * k + c] - was; was = a[i * k + c]; b[q + i] = d & 255; if (w > 1) b[q + n + i] = (d >> 8) & 255; } return keep(b); };
const keep = (b) => { const o = at; out.push(b); at += b.length; if (at % 4) { out.push(Buffer.alloc(4 - (at % 4))); at += 4 - (at % 4); } return o; };
const read = (f) => {
  const b = readFileSync(f), nv = b.readUInt32LE(0), nt = b.readUInt32LE(4); let o = 8;
  const take = (n, T = Float32Array) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4)); o += n * 4; return a; };
  return { nv, pos: take(nv * 3), nrm: take(nv * 3), uv: take(nv * 2), si: take(nv * 4), sw: take(nv * 4), reg: take(nv), blink: take(nv * 3), talk: take(nv * 3), idx: take(nt * 3, Uint32Array) };
};
// Four thousand steps: under half a millimetre, and it packs a good deal smaller than sixty-five.
const u16 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 4095), i8 = (v) => Math.round(Math.min(1, Math.max(-1, v)) * 127);
for (const kind of ['body', 'head']) for (const m of meta[kind === 'body' ? 'bodies' : 'heads']) {
  const g = read(`${dir}/${kind}-${m.name}.mesh`), lo = [9, 9, 9], hi = [-9, -9, -9];
  for (let i = 0; i < g.nv * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], g.pos[i]); hi[i % 3] = Math.max(hi[i % 3], g.pos[i]); }
  // The ring at the neck stays exactly as it is, or heads would come loose.
  const same = new Map(), id = new Uint32Array(g.nv); for (let i = 0; i < g.nv; i++) { const k = `${g.pos[i * 3].toFixed(5)},${g.pos[i * 3 + 1].toFixed(5)},${g.pos[i * 3 + 2].toFixed(5)}`; if (!same.has(k)) same.set(k, i); id[i] = same.get(k); }
  const edges = new Map(); for (let t = 0; t < g.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = id[g.idx[t + e]], b = id[g.idx[t + ((e + 1) % 3)]]; if (g.reg[g.idx[t]] !== 0) continue; const k = a < b ? `${a}_${b}` : `${b}_${a}`; edges.set(k, (edges.get(k) ?? 0) + 1); }
  const lock = new Uint8Array(g.nv), rim = new Set(); for (const [k, n] of edges) if (n === 1) k.split('_').forEach((v) => rim.add(+v));
  const neckY = kind === 'head' ? lo[1] + 0.02 : m.joints[3][1] - 0.02; for (let i = 0; i < g.nv; i++) if (rim.has(id[i]) && (kind === 'head' ? g.pos[i * 3 + 1] < neckY + 0.06 : g.pos[i * 3 + 1] > neckY)) lock[i] = 1;
  const attr = new Float32Array(g.nv * 6); for (let i = 0; i < g.nv; i++) { attr.set(g.nrm.subarray(i * 3, i * 3 + 3), i * 6); attr.set(g.uv.subarray(i * 2, i * 2 + 2), i * 6 + 3); attr[i * 6 + 5] = g.reg[i]; }
  const face = kind === 'head', near = (list, i, far) => list.filter((h) => Math.abs(g.pos[h * 3] - g.pos[i * 3]) < far && Math.abs(g.pos[h * 3 + 1] - g.pos[i * 3 + 1]) < far && Math.abs(g.pos[h * 3 + 2] - g.pos[i * 3 + 2]) < far);
  const those = (f) => { const o = []; for (let i = 0; i < g.nv; i++) if (f(g.reg[i])) o.push(i); return o; }, skins = those((r) => r === 0), n0 = g.nv, puff = new Float32Array(n0), out2 = (i, h) => { let a = 0, b = 0; for (let c = 0; c < 3; c++) { const d = g.pos[h * 3 + c] - g.pos[i * 3 + c]; a += d * g.nrm[i * 3 + c]; b += d * d; } return [a, Math.sqrt(Math.max(0, b - a * a))]; };
  // With fewer triangles skin starts to show through sleeves and collars, so what is close under cloth is drawn in.
  const tucked = [0.009, 0.02].map((by) => { const p = g.pos.slice(); if (!face) { const cloth = those((r) => r === 1 || r === 2); for (const i of skins) if (!lock[i] && near(cloth, i, 0.045).some((h) => out2(i, h)[0] > -0.004)) for (let c = 0; c < 3; c++) p[i * 3 + c] -= g.nrm[i * 3 + c] * by; } return p; });
  if (face) {
    const hair = those((r) => r === 3); // Brows are hair too, and nobody wears a cap over their eyes.
    for (const i of skins) if (g.pos[i * 3 + 2] > -0.035 || g.pos[i * 3 + 1] > m.eye[0][1] + 0.036) for (const h of near(hair, i, 0.06)) { const [a, b] = out2(i, h); if (b < 0.013 && a > -0.004) puff[i] = Math.max(puff[i], a, 0.004); }
    // Every point twice, the second time as part of the cap.
    const twice = (a) => { const o = new a.constructor(a.length * 2); o.set(a); o.set(a, a.length); return o; }; for (const k of ['nrm', 'uv', 'si', 'sw', 'blink', 'talk', 'reg']) g[k] = twice(g[k]);
    for (let t = 0; t < 2; t++) tucked[t] = twice(tucked[t]); g.pos = twice(g.pos); for (let i = 0; i < n0; i++) { g.reg[n0 + i] = 6; for (let c = 0; c < 3; c++) { tucked[1][(n0 + i) * 3 + c] += g.nrm[i * 3 + c] * puff[i]; tucked[0][(n0 + i) * 3 + c] += g.nrm[i * 3 + c] * puff[i] * 0.6; } }
  }
  m.lods = WANT[kind].map((want, l) => {
    let idx = g.idx; const spot = l ? tucked[l - 1] : g.pos, own = spot.subarray(0, n0 * 3);
    // From across the square hair is a cap: the scalp, let out as far as the hair goes.
    const cap = (n) => {
      const skin = []; for (let t = 0; t < g.idx.length; t += 3) { const v = [g.idx[t], g.idx[t + 1], g.idx[t + 2]]; if (g.reg[v[0]] === 0 && v.every((i) => puff[i] > 0)) skin.push(...v.map((i) => i + n0)); }
      if (!skin.length) return new Uint32Array(0);
      let [o] = S.simplify(Uint32Array.from(skin), spot, 3, n * 3, 1, ['Permissive']); return o;
    };
    // Faces keep their triangles where hair can spare them.
    // Hair and cloth are many loose pieces. Those must never be dropped, only thinned; seams may go when nobody can see them.
    const cut = (part, n, r) => {
      if (part.length / 3 <= n) return part;
      let [o] = S.simplifyWithAttributes(part, own, 3, attr, 6, [0.4, 0.4, 0.4, l ? 0.3 : 0.9, l ? 0.3 : 0.9, 0], lock, n * 3, 1, r === 0 || r === 5 ? ['Prune'] : []);
      if (l && o.length > n * 3 * 1.35) [o] = S.simplifyWithAttributes(o, own, 3, attr, 6, [0.2, 0.2, 0.2, 1.5, 1.5, 0], lock, n * 3, 1, ['Permissive']);
      return o;
    };
    const by = new Map(); for (let t = 0; t < idx.length; t += 3) { const r = g.reg[idx[t]]; if (!by.has(r)) by.set(r, []); by.get(r).push(idx[t], idx[t + 1], idx[t + 2]); }
    const share = face ? { 0: 0.5, 3: 0.46, 5: 0.04 } : null, all = idx.length / 3, parts = [];
    for (const [r, list] of by) { if (l === 2 && face && r === 5) continue; const part = Uint32Array.from(list), n = Math.round(want * (share ? share[r] : (list.length / 3 / all) ** 0.75 / [...by.values()].reduce((s, x) => s + (x.length / 3 / all) ** 0.75, 0))); parts.push(l === 2 && r === 3 ? cap(n) : cut(part, n, r)); if (process.env.WHY) console.log('  ', l, r, list.length / 3, n, parts.at(-1).length / 3); }
    if (l === 1 && face) parts.push(cap(160)); // Under thinner hair, so that no scalp shows.
    idx = new Uint32Array(parts.reduce((s, p) => s + p.length, 0)); let q = 0; for (const p of parts) { idx.set(p, q); q += p.length; }
    const map = new Map(), order = []; const ix = new Uint16Array(idx.length); idx.forEach((v, i) => { if (!map.has(v)) { map.set(v, order.length); order.push(v); } ix[i] = map.get(v); });
    const n = order.length, pos = new Uint16Array(n * 4), nrm = new Int8Array(n * 4), uv = new Uint16Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), fa = face && l === 0 ? new Int8Array(n * 8) : null;
    order.forEach((v, i) => {
      for (let c = 0; c < 3; c++) { pos[i * 4 + c] = u16((spot[v * 3 + c] - lo[c]) / (hi[c] - lo[c])); nrm[i * 4 + c] = i8(g.nrm[v * 3 + c]); }
      pos[i * 4 + 3] = g.reg[v]; uv[i * 2] = u16(g.uv[v * 2]); uv[i * 2 + 1] = u16(g.uv[v * 2 + 1]);
      let left = 255; for (let c = 3; c >= 0; c--) { si[i * 4 + c] = g.si[v * 4 + c]; const w = c ? Math.round(g.sw[v * 4 + c] * 255) : left; sw[i * 4 + c] = w; left -= w; }
      if (fa) for (let c = 0; c < 3; c++) { fa[i * 8 + c] = i8(g.blink[v * 3 + c] * 50); fa[i * 8 + 4 + c] = i8(g.talk[v * 3 + c] * 25); }
    });
    return { n, t: ix.length / 3, pos: put(pos, 4), nrm: put(nrm, 4), uv: put(uv, 2), si: put(si, 4), sw: put(sw, 4), face: fa ? put(fa, 8) : -1, idx: put(ix, 1) };
  });
  m.lo = lo; m.hi = hi; console.log(kind, m.name, ...m.lods.map((l) => `${l.n}/${l.t}`));
}
const maps = JSON.parse(readFileSync(`${dir}/maps.json`)); for (const k of ['bodies', 'heads']) meta[k].forEach((m, i) => Object.assign(m, maps[k][i]));
// How people walk and run, out of the CMU recordings (people-moves.mjs): turns of every bone, all in the open.
const moves = JSON.parse(readFileSync(`${dir}/moves.json`)); meta.moves = {}; for (const [k, m] of Object.entries(moves)) meta.moves[k] = { n: m.n, secs: m.secs, pace: m.pace, rot: put(Int16Array.from(m.rot), 76), hips: put(Int16Array.from(m.hips), 3) };
const h = Buffer.from(JSON.stringify(meta)), pad = Buffer.alloc((4 - ((h.length + 4) % 4)) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(h.length + pad.length);
const all = gzipSync(Buffer.concat([len, h, pad, ...out]), { level: 9 }); writeFileSync('src/assets/people.bin', all); console.log(at, '->', all.length);
