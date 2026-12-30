import * as THREE from 'three';
import { grab, unzip } from '../core/grab';
import binUrl from '../assets/people.bin?url';
import mapsUrl from '../assets/people-maps.bin?url';
import { Frame, measure, type Move, type Moves } from './figure-pose';

/**
 * The people of the towns, as tools/models/people*.{py,mjs} make them out of MakeHuman's public domain data:
 * twenty dressed bodies and sixteen heads, each in three sizes, and how people walk.
 */
interface Lod { n: number; t: number; pos: number; nrm: number; uv: number; si: number; sw: number; face: number; idx: number }
interface Raw { name: string; sex: 'male' | 'female'; cast: number; lods: Lod[]; lo: number[]; hi: number[]; map: [number, number] }
interface RawBody extends Raw { joints: number[][]; top: number; bump: [number, number]; mean: [number, number] }
interface RawHead extends Raw { hair: number; race: string; bald: boolean }
interface RawMove { n: number; secs: number; rot: number; hips: number }
interface Meta { bodies: RawBody[]; heads: RawHead[]; moves: Record<'walk' | 'stroll' | 'run', RawMove> }
export interface Part { name: string; sex: string; cast: number; lods: THREE.BufferGeometry[] }
export interface BodyPart extends Part { frame: Frame; joints: number[][]; mean: [number, number] }
export interface HeadPart extends Part { hair: number; race: string; old: boolean }
export interface People { bodies: BodyPart[]; heads: HeadPart[]; moves: Moves; cloth: THREE.DataArrayTexture; bump: THREE.DataArrayTexture; faces: THREE.DataArrayTexture }

/** Undoes `put` in people-lod.mjs: steps back to numbers, columns back to rows. */
export function column<T extends Uint8Array | Int8Array | Uint16Array | Int16Array>(raw: Uint8Array, at: number, n: number, k: number, out: T): T {
  const wide = out.BYTES_PER_ELEMENT > 1;
  for (let c = 0, q = at; c < k; c++, q += wide ? n * 2 : n) for (let i = 0, v = 0, j = c; i < n; i++, j += k) { v += wide ? raw[q + i]! | (raw[q + n + i]! << 8) : raw[q + i]!; out[j] = v; }
  return out;
}
export function shape(raw: Uint8Array, m: Raw, l: Lod): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), p = column(raw, l.pos, l.n, 4, new Uint16Array(l.n * 4)), pos = new Float32Array(l.n * 4);
  for (let i = 0; i < l.n; i++) { for (let c = 0; c < 3; c++) pos[i * 4 + c] = m.lo[c]! + (p[i * 4 + c]! / 4095) * (m.hi[c]! - m.lo[c]!); pos[i * 4 + 3] = p[i * 4 + 3]!; }
  const uv = column(raw, l.uv, l.n, 2, new Uint16Array(l.n * 2)); for (let i = 0; i < uv.length; i++) uv[i]! *= 16;
  // Position, and which part of somebody it is.
  g.setAttribute('aAt', new THREE.BufferAttribute(pos, 4));
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(pos, 4), 3, 0));
  g.setAttribute('normal', new THREE.BufferAttribute(column(raw, l.nrm, l.n, 4, new Int8Array(l.n * 4)), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('aBone', new THREE.BufferAttribute(column(raw, l.si, l.n, 4, new Uint8Array(l.n * 4)), 4));
  g.setAttribute('aHold', new THREE.BufferAttribute(column(raw, l.sw, l.n, 4, new Uint8Array(l.n * 4)), 4, true));
  if (l.face >= 0) {
    // Where the eyelids and the jaw go.
    const f = new THREE.InterleavedBuffer(column(raw, l.face, l.n, 8, new Int8Array(l.n * 8)), 8);
    g.setAttribute('aBlink', new THREE.InterleavedBufferAttribute(f, 4, 0, true)); g.setAttribute('aTalk', new THREE.InterleavedBufferAttribute(f, 4, 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(column(raw, l.idx, l.t * 3, 1, new Uint16Array(l.t * 3)), 1));
  return g;
}
export function unpack(buf: ArrayBuffer) {
  const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Meta, raw = new Uint8Array(buf, 4 + n);
  const move = (m: RawMove): Move => measure({ n: m.n, secs: m.secs, rot: column(raw, m.rot, m.n, 76, new Int16Array(m.n * 76)), hips: column(raw, m.hips, m.n, 3, new Int16Array(m.n * 3)) });
  return { meta, raw, moves: { walk: move(meta.moves.walk), stroll: move(meta.moves.stroll), run: move(meta.moves.run) } as Moves };
}

/** Pictures into one stack, drawn at `size`. */
async function stack(blob: ArrayBuffer, list: [number, number][], size: number, colour: boolean, pause: () => Promise<void>) {
  const data = new Uint8Array(size * size * 4 * list.length), c = new OffscreenCanvas(size, size), x = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!;
  for (let i = 0; i < list.length; i++) {
    const [at, n] = list[i]!, bmp = await createImageBitmap(new Blob([new Uint8Array(blob, at, n)], { type: 'image/webp' }), { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    data.set(await pixels(bmp, size, x), i * size * size * 4);
    bmp.close(); await pause();
  }
  const t = new THREE.DataArrayTexture(data, size, size, list.length);
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.format = THREE.RGBAFormat; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** A canvas forgets the colour of what is see-through, and a video frame does not. */
async function pixels(bmp: ImageBitmap, size: number, x: OffscreenCanvasRenderingContext2D) {
  if (typeof VideoFrame !== 'undefined') try {
    const f = new VideoFrame(bmp, { timestamp: 0, alpha: 'keep' }), out = new Uint8Array(size * size * 4);
    if (f.format === 'RGBA' || f.format === 'BGRA') { await f.copyTo(out, { layout: [{ offset: 0, stride: size * 4 }] }); if (f.format === 'BGRA') for (let i = 0; i < out.length; i += 4) { const b = out[i]!; out[i] = out[i + 2]!; out[i + 2] = b; } f.close(); return out; }
    f.close();
  } catch { /* the slow way, then */ }
  x.clearRect(0, 0, size, size); x.globalCompositeOperation = 'copy'; x.drawImage(bmp, 0, 0, size, size);
  return x.getImageData(0, 0, size, size).data;
}

let made: Promise<People> | null = null, here: People | null = null;
/** Everybody, if they have come already. */
export const peopleNow = () => here;
/** Fetched once and shared; nobody disposes of it. `fine` is for machines with memory to spare. */
export const loadPeople = (fine: boolean): Promise<People> => (made ??= (async () => {
  const rest = () => new Promise<void>((r) => setTimeout(r, 0));
  const [bin, maps] = await Promise.all([unzip(binUrl), grab(mapsUrl).then((b) => b.buffer)]);
  const { meta, raw, moves } = unpack(bin), bodies: BodyPart[] = [], heads: HeadPart[] = [];
  for (const b of meta.bodies) { bodies.push({ name: b.name, sex: b.sex, cast: b.cast, joints: b.joints, mean: b.mean, frame: new Frame(b.joints), lods: b.lods.map((l) => shape(raw, b, l)) }); await rest(); }
  for (const h of meta.heads) { heads.push({ name: h.name, sex: h.sex, cast: h.cast, hair: h.hair, race: h.race, old: h.name.endsWith('6'), lods: h.lods.map((l) => shape(raw, h, l)) }); await rest(); }
  const size = fine ? 1024 : 512;
  return (here = { bodies, heads, moves, cloth: await stack(maps, meta.bodies.map((b) => b.map), size, true, rest), bump: await stack(maps, meta.bodies.map((b) => b.bump), 512, false, rest), faces: await stack(maps, meta.heads.map((h) => h.map), fine ? 768 : 512, true, rest) });
})().catch((e) => { made = null; throw e; }));
