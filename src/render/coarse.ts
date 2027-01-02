import * as THREE from 'three';

/**
 * The same shape with whatever is closer together than `cell` metres drawn into one point, and the triangles that leaves with no inside thrown out.
 * For people a street away, where that is less than one dot of the picture. Points that hang on another bone, or belong to another part, stay apart.
 */
export function coarse(g: THREE.BufferGeometry, cell: number, /** Fewer still: only what faces forward is kept from what faces back. */ rough = false): THREE.BufferGeometry {
  const P = g.getAttribute('aAt'), B = g.getAttribute('aBone'), N = g.getAttribute('normal'), I = g.index!, at = new Map<string, number>(), to = new Uint32Array(P.count), keep: number[] = [], idx: number[] = [], seen = new Set<string>();
  for (let i = 0; i < P.count; i++) {
    // Front and back of a thin thing are not the same place.
    const side = rough ? (N.getZ(i) > 0 ? 1 : 0) : (N.getX(i) > 0 ? 1 : 0) + (N.getY(i) > 0 ? 2 : 0) + (N.getZ(i) > 0 ? 4 : 0), k = `${Math.round(P.getX(i) / cell)},${Math.round(P.getY(i) / cell)},${Math.round(P.getZ(i) / cell)},${P.getW(i)},${B.getX(i)},${side}`;
    let n = at.get(k); if (n === undefined) { at.set(k, (n = keep.length)); keep.push(i); } to[i] = n;
  }
  for (let t = 0; t < I.count; t += 3) {
    const a = to[I.getX(t)]!, b = to[I.getX(t + 1)]!, c = to[I.getX(t + 2)]!; if (a === b || b === c || c === a) continue;
    const k = [a, b, c].sort((p, q) => p - q).join(); if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    if (name === 'position') continue;
    const n = a.itemSize, src = a.array as Float32Array, d = new (src.constructor as Float32ArrayConstructor)(keep.length * n);
    keep.forEach((i, j) => { for (let k = 0; k < n; k++) d[j * n + k] = src[i * n + k]!; });
    out.setAttribute(name, new THREE.BufferAttribute(d, n, a.normalized));
  }
  // One lot of numbers under two names, as kin-clay.ts has it.
  out.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(out.getAttribute('aAt').array as Float32Array, 4), 3, 0));
  out.setIndex(idx); out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox; g.dispose();
  return out;
}
