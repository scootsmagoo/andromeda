import type { Vec3 } from '../core/math';

/** Cube face (0-5) and face coordinates in [-1, 1] to a unit direction. Tangent-warped for even cells. */
export function faceDir(face: number, u: number, v: number, out: Vec3): Vec3 {
  const a = Math.tan(u * 0.7853981633974483), b = Math.tan(v * 0.7853981633974483);
  let x: number, y: number, z: number;
  switch (face) {
    case 0: x = 1; y = b; z = -a; break;
    case 1: x = -1; y = b; z = a; break;
    case 2: x = a; y = 1; z = -b; break;
    case 3: x = a; y = -1; z = b; break;
    case 4: x = a; y = b; z = 1; break;
    default: x = -a; y = b; z = -1;
  }
  const l = 1 / Math.sqrt(x * x + y * y + z * z);
  out[0] = x * l;
  out[1] = y * l;
  out[2] = z * l;
  return out;
}

/** Inverse of faceDir. */
export function dirToFace(x: number, y: number, z: number): { face: number; u: number; v: number } {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let face: number, a: number, b: number;
  if (ax >= ay && ax >= az) {
    face = x > 0 ? 0 : 1;
    a = (x > 0 ? -z : z) / ax;
    b = y / ax;
  } else if (ay >= az) {
    face = y > 0 ? 2 : 3;
    a = x / ay;
    b = (y > 0 ? -z : z) / ay;
  } else {
    face = z > 0 ? 4 : 5;
    a = (z > 0 ? x : -x) / az;
    b = y / az;
  }
  return { face, u: Math.atan(a) / 0.7853981633974483, v: Math.atan(b) / 0.7853981633974483 };
}

/** Edge length in metres of a node at a quadtree level. */
export const nodeSize = (R: number, level: number) => (R * Math.PI * 0.5) / (1 << level);
