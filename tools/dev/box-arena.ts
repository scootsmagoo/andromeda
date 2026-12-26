// A small freighter made of boxes, for trying out fights: a hold with crates, a corridor, a bridge.
import * as THREE from 'three';
import type { GuardRank } from '../../src/universe/smallarms';

export interface Box { x0: number; x1: number; z0: number; z1: number; h: number }
const V = THREE.Vector3;

export function boxArena(ranks: GuardRank[] = ['hand', 'hand', 'guard', 'guard', 'hand', 'captain']) {
  const b = (x: number, z: number, w: number, d: number, h: number): Box => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
  const W = 3.2;
  const walls: Box[] = [
    b(0, 10.2, 18, 0.4, W), b(-9.2, 0, 0.4, 20.8, W), b(9.2, 0, 0.4, 20.8, W), b(-5.4, -10.2, 8, 0.4, W), b(5.4, -10.2, 8, 0.4, W),
    b(-1.6, -15, 0.4, 9.6, W), b(1.6, -15, 0.4, 9.6, W), b(-4.4, -19.8, 5.6, 0.4, W), b(4.4, -19.8, 5.6, 0.4, W),
    b(-7, -26, 0.4, 12.8, W), b(7, -26, 0.4, 12.8, W), b(0, -32.2, 14, 0.4, W),
    b(-5, -3, 0.8, 0.8, W), b(5, -3, 0.8, 0.8, W),
  ];
  const crates: Box[] = [b(-3, 3, 1.6, 1.1, 1.1), b(3.4, 1.6, 1.1, 1.6, 1.15), b(0.4, -2.2, 1.8, 1.1, 1.1), b(-6.6, -5.6, 1.4, 1.4, 1.2), b(6.4, -6, 1.5, 1.1, 1.1), b(-3, -23.5, 1.8, 0.9, 1.05), b(3, -24.4, 1.8, 0.9, 1.05), b(0, -28.6, 3, 0.9, 1.0), b(-6.4, 5.6, 1.2, 1.2, 2.1)];
  const all = [...walls, ...crates];
  const inside = (x: number, z: number) => (Math.abs(x) < 9 && Math.abs(z) < 10) || (Math.abs(x) < 1.4 && z <= -10 && z > -20) || (Math.abs(x) < 6.8 && z < -19.9 && z > -32);
  const door = (x: number, z: number) => Math.abs(x) < 1.4 && ((z <= -9.9 && z > -10.5) || (z < -19.5 && z > -20.1));
  const floor = (x: number, y: number, z: number) => (y > -1 && (inside(x, z) || door(x, z)) ? 0 : null);
  const collide = (p: THREE.Vector3, r: number) => {
    for (const o of all) {
      if (p.y > o.h) continue;
      const cx = Math.min(Math.max(p.x, o.x0), o.x1), cz = Math.min(Math.max(p.z, o.z0), o.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; continue; }
      const out = [p.x - o.x0, o.x1 - p.x, p.z - o.z0, o.z1 - p.z], i = out.indexOf(Math.min(...out));
      if (i === 0) p.x = o.x0 - r; else if (i === 1) p.x = o.x1 + r; else if (i === 2) p.z = o.z0 - r; else p.z = o.z1 + r;
    }
  };
  const ray = (from: THREE.Vector3, dir: THREE.Vector3, max: number) => {
    let best: { d: number; normal: THREE.Vector3 } | null = null, bd = max;
    const slab = (lo: number[], hi: number[]) => {
      const o = [from.x, from.y, from.z], v = [dir.x, dir.y, dir.z];
      let t0 = 0, t1 = bd, ax = -1;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(v[i]!) < 1e-9) { if (o[i]! < lo[i]! || o[i]! > hi[i]!) return; continue; }
        const a = (lo[i]! - o[i]!) / v[i]!, c = (hi[i]! - o[i]!) / v[i]!, n = Math.min(a, c), f = Math.max(a, c);
        if (n > t0) { t0 = n; ax = i; }
        t1 = Math.min(t1, f);
      }
      if (t0 > t1 || ax < 0) return;
      bd = t0;
      best = { d: t0, normal: new V(ax === 0 ? -Math.sign(v[0]!) : 0, ax === 1 ? -Math.sign(v[1]!) : 0, ax === 2 ? -Math.sign(v[2]!) : 0) };
    };
    for (const o of all) slab([o.x0, 0, o.z0], [o.x1, o.h, o.z1]);
    slab([-40, -1, -40], [40, 0, 40]);
    slab([-40, W, -40], [40, W + 1, 40]);
    return best as { d: number; normal: THREE.Vector3 } | null;
  };
  const t = new V();
  const sight = (a: THREE.Vector3, c: THREE.Vector3) => { const d = a.distanceTo(c); return !ray(a, t.copy(c).sub(a).divideScalar(d || 1), d - 0.02); };
  const free = (x: number, z: number) => { t.set(x, 0, z); collide(t, 0.4); return (inside(x, z) || door(x, z)) && Math.hypot(t.x - x, t.z - z) < 1e-6; };
  const nodes: { pos: THREE.Vector3; to: number[] }[] = [], S = 1.25;
  for (let z = -31; z < 10; z += S) for (let x = -8.75; x < 9; x += S) if (free(x, z)) nodes.push({ pos: new V(x, 0, z), to: [] });
  nodes.forEach((a, i) => nodes.forEach((c, j) => {
    const d = a.pos.distanceTo(c.pos);
    if (i !== j && d < S * 1.5 && [0.25, 0.5, 0.75].every((k) => free(a.pos.x + (c.pos.x - a.pos.x) * k, a.pos.z + (c.pos.z - a.pos.z) * k))) a.to.push(j);
  }));
  const cover: { pos: THREE.Vector3; low: boolean; away: THREE.Vector3 }[] = [];
  for (const o of [...crates, ...walls.slice(-2)]) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const x = nx ? (nx > 0 ? o.x1 : o.x0) + nx * 0.5 : (o.x0 + o.x1) / 2, z = nz ? (nz > 0 ? o.z1 : o.z0) + nz * 0.5 : (o.z0 + o.z1) / 2;
    if (free(x, z)) cover.push({ pos: new V(x, 0, z), low: o.h < 1.5, away: new V(-nx, 0, -nz) });
  }
  const at: [number, number, string][] = [[-6, -8, 'hold'], [6.5, -8, 'hold'], [0, -8, 'hold'], [0, -17, 'corridor'], [-4, -26, 'bridge'], [0, -30.4, 'bridge'], [4.5, -27, 'bridge'], [5, -22, 'bridge'], [-5, -22, 'bridge'], [-7.5, -1, 'hold'], [7.5, -2, 'hold'], [2, -26, 'bridge'], [-2, -21.5, 'bridge'], [0, -5, 'hold']];
  const spawns = ranks.map((rank, i) => { const [x, z, room] = at[i % at.length]!; return { pos: new V(x, 0, z), face: new V(0, 0, 1), room, rank }; });
  return { floor, collide, sight, ray, nodes, cover, spawns, walls, crates };
}
