import { Rng } from './rng';

/** Seeded 3D gradient noise with the fractal variants used by terrain. Output is roughly [-1, 1]. */
export class Noise {
  private perm = new Uint8Array(512);
  private gx = new Float64Array(512);
  private gy = new Float64Array(512);
  private gz = new Float64Array(512);

  constructor(seed: number) {
    const rng = new Rng(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const t = p[i]!;
      p[i] = p[j]!;
      p[j] = t;
    }
    for (let i = 0; i < 256; i++) {
      // Gradients spread evenly over the sphere avoid the axis streaks of the classic 12.
      const y = 1 - (2 * (i + 0.5)) / 256;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963229728653;
      for (const o of [i, i + 256]) {
        this.perm[o] = p[i]!;
        this.gx[o] = Math.cos(a) * r;
        this.gy[o] = y;
        this.gz[o] = Math.sin(a) * r;
      }
    }
  }

  get(x: number, y: number, z: number): number {
    const { perm, gx, gy, gz } = this;
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    const fx = x - x0, fy = y - y0, fz = z - z0;
    const X = x0 & 255, Y = y0 & 255, Z = z0 & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const A = perm[X]! + Y, B = perm[X + 1]! + Y;
    const AA = perm[A & 255]! + Z, AB = perm[(A + 1) & 255]! + Z;
    const BA = perm[B & 255]! + Z, BB = perm[(B + 1) & 255]! + Z;
    const a = perm[AA & 255]!, b = perm[BA & 255]!, c = perm[AB & 255]!, d = perm[BB & 255]!;
    const e = perm[(AA + 1) & 255]!, f = perm[(BA + 1) & 255]!, g = perm[(AB + 1) & 255]!, h = perm[(BB + 1) & 255]!;
    const x1 = fx - 1, y1 = fy - 1, z1 = fz - 1;
    const n000 = gx[a]! * fx + gy[a]! * fy + gz[a]! * fz;
    const n100 = gx[b]! * x1 + gy[b]! * fy + gz[b]! * fz;
    const n010 = gx[c]! * fx + gy[c]! * y1 + gz[c]! * fz;
    const n110 = gx[d]! * x1 + gy[d]! * y1 + gz[d]! * fz;
    const n001 = gx[e]! * fx + gy[e]! * fy + gz[e]! * z1;
    const n101 = gx[f]! * x1 + gy[f]! * fy + gz[f]! * z1;
    const n011 = gx[g]! * fx + gy[g]! * y1 + gz[g]! * z1;
    const n111 = gx[h]! * x1 + gy[h]! * y1 + gz[h]! * z1;
    const nx00 = n000 + u * (n100 - n000), nx10 = n010 + u * (n110 - n010);
    const nx01 = n001 + u * (n101 - n001), nx11 = n011 + u * (n111 - n011);
    const nxy0 = nx00 + v * (nx10 - nx00), nxy1 = nx01 + v * (nx11 - nx01);
    return (nxy0 + w * (nxy1 - nxy0)) * 1.5;
  }

  /**
   * Fractal sum in metres: starts at `wave` and halves until `octaves` run out or the
   * wavelength drops under `minWave` (the last octave fades so detail levels blend).
   */
  fbm(x: number, y: number, z: number, wave: number, octaves: number, minWave: number, gain = 0.5): number {
    let sum = 0, amp = 1, f = 1 / wave, w = wave;
    for (let i = 0; i < octaves; i++) {
      if (w < minWave) break;
      const fade = w < minWave * 2 ? w / minWave - 1 : 1;
      sum += this.get(x * f + i * 17.13, y * f - i * 9.71, z * f + i * 5.37) * amp * fade;
      amp *= gain;
      f *= 2.03;
      w /= 2.03;
    }
    return sum;
  }

  /** Ridged multifractal: sharp crests with smooth valleys. Output about [0, 1.3]. */
  ridged(x: number, y: number, z: number, wave: number, octaves: number, minWave: number, gain = 0.5): number {
    let sum = 0, amp = 0.62, f = 1 / wave, w = wave, weight = 1;
    for (let i = 0; i < octaves; i++) {
      if (w < minWave) break;
      const fade = w < minWave * 2 ? w / minWave - 1 : 1;
      let n = 1 - Math.abs(this.get(x * f + i * 31.7, y * f + i * 11.9, z * f - i * 23.1));
      n *= n;
      n *= weight;
      weight = n * 1.8 > 1 ? 1 : n * 1.8;
      sum += n * amp * fade;
      amp *= gain;
      f *= 2.07;
      w /= 2.07;
    }
    return sum;
  }
}
