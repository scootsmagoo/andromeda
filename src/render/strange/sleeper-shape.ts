import * as THREE from 'three';
import { loadPeople } from '../figure-load';
import { PIECES, work, type Clay, type Piece, type Shape } from './sleeper-body';
import Sculptor from './sleeper-worker?worker&inline';
export * from './sleeper-body';

/** Asks for the Sleeper's body. It takes some seconds to make, so a worker makes it, once; where there are no workers it is made here, a little at a time. */
let done: Shape | null = null, busy: Generator<void, Shape> | null = null, clay: Clay | null = null, asked = false, away = false;
const flat = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, k: number) => { const o = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) for (let c = 0; c < k; c++) o[i * k + c] = a.getComponent(i, c); return o; };
export interface Parcel { parts: { attrs: [string, Float32Array, number][]; idx: Uint32Array }[]; eyes: { at: number[]; r: number }[]; spots: number[][] }
const v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const open = (m: Parcel): Shape => {
  const p = m.parts.map((q): Piece => { const g = new THREE.BufferGeometry(); for (const [n, a, k] of q.attrs) g.setAttribute(n, new THREE.BufferAttribute(a, k)); g.setIndex(new THREE.BufferAttribute(q.idx, 1)); g.computeBoundingSphere(); return { geo: g, pos: g.attributes.position!.array as Float32Array, nrm: g.attributes.normal!.array as Float32Array, idx: q.idx }; });
  return { ...(Object.fromEntries(PIECES.map((k, i) => [k, p[i]!])) as Record<(typeof PIECES)[number], Piece>), eyes: m.eyes.map((e) => ({ at: v(e.at), r: e.r })), ear: v(m.spots[0]!), earOut: v(m.spots[1]!), nose: v(m.spots[2]!), camp: v(m.spots[3]!), campUp: v(m.spots[4]!) };
};
/** Does up to `ms` of the work, if it has to be done here. Null until it is all there; after the first time it is there at once. */
export function shape(ms: number): Shape | null {
  if (done) return done;
  if (!asked) { asked = true; loadPeople(false).then((P) => {
    const h = P.heads.find((q) => q.name === 'f2') ?? P.heads[0]!, g = h.lods[0]!, A = g.attributes, f = P.faces.image as unknown as { data: Uint8Array; width: number; height: number }, n = f.width * f.height * 4, i = P.heads.indexOf(h);
    clay = { at: flat(A.aAt!, 4), blink: flat(A.aBlink!, 4), talk: flat(A.aTalk!, 4), uv: flat(A.uv!, 2), tri: Uint32Array.from(g.index!.array), pic: f.data.slice(i * n, i * n + n), w: f.width, h: f.height };
    try { const w = new Sculptor(); away = true; w.onmessage = (e: MessageEvent<Parcel>) => { done ??= open(e.data); away = false; w.terminate(); }; w.onerror = () => { away = false; w.terminate(); }; w.postMessage(clay); } catch { away = false; }
  }, () => { asked = false; }); }
  if (!clay || away) return null; busy ??= work(clay); const t = performance.now();
  do { const r = busy.next(); if (r.done) { done = r.value; busy = null; return done; } } while (performance.now() - t < ms);
  return null;
}
