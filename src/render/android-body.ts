import * as THREE from 'three';
import binUrl from '../assets/android.bin?url';
import paintUrl from '../assets/android-paint.avif?url';
import shapeUrl from '../assets/android-shape.avif?url';
import stuffUrl from '../assets/android-stuff.avif?url';

/**
 * The android's body as modelled by tools/models/android.py: one skin and three maps. `shape` holds the
 * normal's x and y and the shade, `paint` the colour, `stuff` roughness, metalness and glow.
 */
export interface Body { whole: THREE.BufferGeometry; arms: THREE.BufferGeometry; shape: THREE.Texture; paint: THREE.Texture; stuff: THREE.Texture; /** Metres of surface across the whole of a map. */ span: number }

/** Undoes `pack` in android.py: differences back to numbers, planes back to rows. */
export function unpackBody(raw: ArrayBuffer): THREE.BufferGeometry {
  const head = new Uint32Array(raw, 0, 3), nv = head[1]!, ni = head[2]!, box = new Float32Array(raw, 12, 5);
  if (head[0] !== 0x31444e41) throw new Error('not an android');
  const bytes = new Uint8Array(raw);
  let at = 32;
  const take = (n: number) => bytes.subarray(at, (at += n));
  /** `k` running sums of 16-bit steps, one after another. */
  const sums = (k: number, out: (i: number, c: number, v: number) => void) => {
    const b = take(nv * k * 2);
    for (let c = 0; c < k; c++) for (let i = 0, v = 0, o = c * nv * 2; i < nv; i++, o += 2) { v = (v + b[o]! + (b[o + 1]! << 8)) & 65535; out(i, c, v); }
  };
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), nrm = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), kind = new Float32Array(nv);
  sums(3, (i, c, v) => { pos[i * 3 + c] = box[c]! + (v / 65535) * box[3]!; });
  sums(2, (i, c, v) => { uv[i * 2 + c] = v / 65535; });
  const lo = take(ni * 2), hi = take(ni), idx = new Uint32Array(ni);
  for (let i = 0, v = 0; i < ni; i++) { const z = lo[i * 2]! | (lo[i * 2 + 1]! << 8) | (hi[i]! << 16); v += (z >>> 1) ^ -(z & 1); idx[i] = v; }
  const n = take(nv * 3), s = take(nv * 4), w = take(nv * 4), k = take(nv);
  for (let i = 0; i < nv; i++) {
    for (let c = 0; c < 3; c++) nrm[i * 3 + c] = ((n[c * nv + i]! << 24) >> 24) / 127;
    for (let c = 0; c < 4; c++) { si[i * 4 + c] = s[c * nv + i]!; sw[i * 4 + c] = w[c * nv + i]! / 255; }
    kind[i] = k[i]!;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.userData.span = box[4];
  return g;
}

/** The same vertices, but only the triangles that hang on bones `on` says yes to. */
export function onlyOn(g: THREE.BufferGeometry, on: (bone: number) => boolean): THREE.BufferGeometry {
  const s = g.getAttribute('skinIndex') as THREE.BufferAttribute, w = g.getAttribute('skinWeight') as THREE.BufferAttribute, idx = g.index!.array, keep: number[] = [], yes = new Uint8Array(s.count);
  for (let i = 0; i < s.count; i++) { let t = 0; for (let c = 0; c < 4; c++) if (on(s.getComponent(i, c))) t += w.getComponent(i, c); yes[i] = t > 0.45 ? 1 : 0; }
  for (let i = 0; i < idx.length; i += 3) if (yes[idx[i]!] && yes[idx[i + 1]!] && yes[idx[i + 2]!]) keep.push(idx[i]!, idx[i + 1]!, idx[i + 2]!);
  const o = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.getAttribute(k));
  o.setIndex(keep);
  return o;
}

async function map(url: string, colour: boolean) {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(bmp);
  t.flipY = false;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
async function geometry() {
  const r = await fetch(binUrl);
  return unpackBody(await new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Bones a first-person view shows: from the elbows down. */
const HANDS = (b: number) => (b >= 6 && b <= 9) || (b >= 11 && b <= 14) || b >= 31;

let made: Promise<Body> | null = null;
/** Fetched once and shared; nobody disposes of it. */
export const loadBody = (): Promise<Body> => (made ??= Promise.all([geometry(), map(shapeUrl, false), map(paintUrl, true), map(stuffUrl, false)])
  .then(([whole, shape, paint, stuff]) => ({ whole, arms: onlyOn(whole, HANDS), shape, paint, stuff, span: whole.userData.span as number })));
