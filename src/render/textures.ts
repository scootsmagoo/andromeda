import * as THREE from 'three';
import { Rng } from '../core/rng';
import { saturate } from '../core/math';

/** Tileable 3D gradient noise on a lattice of `period` cells. */
function periodic(seed: number) {
  const rng = new Rng(seed);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = rng.int(0, i);
    [p[i], p[j]] = [p[j]!, p[i]!];
  }
  const perm = new Uint8Array(1024);
  for (let i = 0; i < 1024; i++) perm[i] = p[i & 255]!;
  const G = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const y = 1 - (2 * (i + 0.5)) / 256, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    G[i * 3] = Math.cos(a) * r;
    G[i * 3 + 1] = y;
    G[i * 3 + 2] = Math.sin(a) * r;
  }
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const h = (x: number, y: number, z: number) => perm[perm[perm[x]! + y]! + z]!;
  const dot = (i: number, x: number, y: number, z: number) => G[i * 3]! * x + G[i * 3 + 1]! * y + G[i * 3 + 2]! * z;
  const perlin = (x: number, y: number, z: number, P: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const fx = x - X, fy = y - Y, fz = z - Z;
    const x0 = X % P, y0 = Y % P, z0 = Z % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P, z1 = (z0 + 1) % P;
    const u = f(fx), v = f(fy), w = f(fz);
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    return mix(
      mix(mix(dot(h(x0, y0, z0), fx, fy, fz), dot(h(x1, y0, z0), fx - 1, fy, fz), u), mix(dot(h(x0, y1, z0), fx, fy - 1, fz), dot(h(x1, y1, z0), fx - 1, fy - 1, fz), u), v),
      mix(mix(dot(h(x0, y0, z1), fx, fy, fz - 1), dot(h(x1, y0, z1), fx - 1, fy, fz - 1), u), mix(dot(h(x0, y1, z1), fx, fy - 1, fz - 1), dot(h(x1, y1, z1), fx - 1, fy - 1, fz - 1), u), v),
      w,
    );
  };
  /** Distance to the nearest feature point, 0 to about 1. */
  const worley = (x: number, y: number, z: number, P: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    let best = 9;
    for (let k = -1; k <= 1; k++)
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const c = h((X + i + P) % P, (Y + j + P) % P, (Z + k + P) % P);
          const dx = X + i + perm[c]! / 255 - x, dy = Y + j + perm[c + 91]! / 255 - y, dz = Z + k + perm[c + 173]! / 255 - z;
          const d = dx * dx + dy * dy + dz * dz;
          if (d < best) best = d;
        }
    return Math.sqrt(best);
  };
  return { perlin, worley };
}

/** Ground and water detail: R height, GB slope, A pebbles. Tiles seamlessly. */
export function detailTexture(): THREE.DataTexture {
  const S = 512;
  const { perlin, worley } = periodic(4242);
  const H = new Float32Array(S * S), W = new Float32Array(S * S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S;
      let s = 0, a = 0.5, f = 5;
      for (let o = 0; o < 6; o++) {
        s += perlin(u * f, v * f, 0.5 + o, f) * a * (o === 1 ? 1.2 : 1);
        a *= 0.56;
        f *= 2;
      }
      const w = worley(u * 22, v * 22, 3.5, 22);
      W[j * S + i] = w;
      H[j * S + i] = s + 0.1 * (0.5 - w);
    }
  const data = new Uint8Array(S * S * 4);
  const at = (i: number, j: number) => H[((j + S) % S) * S + ((i + S) % S)]!;
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const o = (j * S + i) * 4;
      data[o] = saturate(0.5 + at(i, j) * 0.8) * 255;
      data[o + 1] = saturate(0.5 + (at(i + 1, j) - at(i - 1, j)) * 3.6) * 255;
      data[o + 2] = saturate(0.5 + (at(i, j + 1) - at(i, j - 1)) * 3.6) * 255;
      data[o + 3] = saturate(W[j * S + i]!) * 255;
    }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Volume noise for clouds and galactic dust: R billowy shape, G fine erosion, B and A smooth fields. */
export function volumeTexture(): THREE.Data3DTexture {
  const S = 64;
  const { perlin, worley } = periodic(777);
  const data = new Uint8Array(S * S * S * 4);
  let o = 0;
  for (let k = 0; k < S; k++)
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++, o += 4) {
        const x = i / S, y = j / S, z = k / S;
        const p = perlin(x * 4, y * 4, z * 4, 4) * 0.62 + perlin(x * 8, y * 8, z * 8, 8) * 0.31 + perlin(x * 16, y * 16, z * 16, 16) * 0.16;
        const w1 = 1 - worley(x * 4, y * 4, z * 4, 4), w2 = 1 - worley(x * 8, y * 8, z * 8, 8), w3 = 1 - worley(x * 16, y * 16, z * 16, 16);
        const billow = w1 * 0.6 + w2 * 0.3 + w3 * 0.1;
        data[o] = saturate(0.5 + p * 0.55 + (billow - 0.5) * 0.75) * 255;
        data[o + 1] = saturate(w2 * 0.6 + w3 * 0.4) * 255;
        data[o + 2] = saturate(0.5 + p * 0.95) * 255;
        data[o + 3] = saturate(0.5 + 0.95 * (perlin(x * 4 + 0.5, y * 4, z * 4 + 0.25, 4) * 0.7 + perlin(x * 8, y * 8 + 0.5, z * 8, 8) * 0.35)) * 255;
      }
  const t = new THREE.Data3DTexture(data, S, S, S);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export interface SharedTextures { detail: THREE.DataTexture; volume: THREE.Data3DTexture }
