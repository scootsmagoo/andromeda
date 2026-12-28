import { TAU } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Cave, P3 } from './cave';

export type CaveBeast = 'skitter' | 'hanger' | 'spitter' | 'ram' | 'wing' | 'mother';
export interface CaveDen { id: string; kind: CaveBeast; at: P3; den: number; size?: number; up?: P3 }

/** Who lives in a cave, and where they are when nobody has come in yet. Nothing in the first hall: everybody deserves a moment. */
export function densOf(cave: Cave): CaveDen[] {
  const { plan, rock } = cave, { tier, theme } = plan, r = new Rng(hash32(plan.seed, 0xde115)), out: CaveDen[] = [], halls = plan.halls.filter((h) => h.kind === 'hall'), end = plan.halls.find((h) => h.kind === 'end')!, v = { x: 0, y: 0, z: 0 };
  /** Somewhere to stand in a hall, out of the water. */
  const floor = (h: (typeof plan.halls)[number], far: number, room: number): P3 | null => {
    for (let i = 0; i < 24; i++) { const a = r.range(0, TAU), q = Math.sqrt(r.next()) * far, x = h.x + Math.cos(a) * q * h.rx, z = h.z + Math.sin(a) * q * h.rz, y = rock.floor(x, h.y + 0.6, z, 6); if (y === null || Math.abs(y - h.y) > 1 || rock.at(x, y + room + 0.2, z) < room || (h.pool && Math.hypot(x - h.pool.x, z - h.pool.z) < h.pool.r * 1.3)) continue; return [x, y, z]; }
    return null;
  };
  const some = (h: (typeof plan.halls)[number], kind: CaveBeast, n: number, room = 0.5, o: Partial<CaveDen> = {}) => { for (let i = 0; i < n; i++) { const p = floor(h, 0.75, room); if (p) out.push({ id: `${kind}${h.id}.${i}`, kind, at: kind === 'wing' ? [p[0], p[1] + Math.min(3, h.high * 0.5), p[2]] : p, den: h.id, up: [0, 1, 0], ...o }); } };
  /** On the roof, over somewhere people walk. */
  const over = (x: number, y: number, z: number, den: number, id: string) => { const t = rock.ceiling(x, y + 1, z, 20); if (t - y < 3.4 || t - y > 13) return; rock.normal(x, t - 0.05, z, v); if (v.y > -0.6) return; out.push({ id, kind: 'hanger', at: [x, t, z], den, up: [v.x, v.y, v.z] }); };
  // The first hall is a warning, the last is what it was about.
  const roles: CaveBeast[] = r.chance(0.5) ? ['skitter', 'spitter'] : ['spitter', 'skitter'];
  halls.forEach((h, i) => {
    const role = i === 0 ? 'skitter' : roles[i % 2]!;
    if (role === 'skitter') some(h, 'skitter', i === 0 ? 2 + (tier > 1 ? 1 : 0) : r.int(3, 3 + tier)); else { some(h, 'spitter', tier > 2 ? 2 : 1, 0.8); if (tier > 1) some(h, 'skitter', 2); }
    if (theme !== 'lava' && theme !== 'bone' ? r.chance(0.5) : r.chance(0.2)) some(h, 'wing', r.int(2, 1 + tier), 0.8);
    if (i > 0 && h.high > 5.2 && Math.min(h.rx, h.rz) > 7 && r.chance(0.22 + 0.2 * tier) && !out.some((d) => d.kind === 'ram')) some(h, 'ram', 1, 1.3);
    const n = cave.nodes.filter((q) => q.hall === h.id && q.to.length && Math.hypot(q.pos[0] - h.x, q.pos[2] - h.z) > 1); if (i > 0 || tier > 1) for (let k = i > 0 && tier > 1 ? 2 : 1; k > 0 && n.length; k--) { const q = r.pick(n).pos; over(q[0] + r.range(-0.6, 0.6), q[1], q[2] + r.range(-0.6, 0.6), h.id, `hanger${h.id}.${k}`); }
  });
  if (!out.some((d) => d.kind === 'hanger')) for (const k of cave.path.slice(8)) { const p = cave.nodes[k]!; over(p.pos[0], p.pos[1], p.pos[2], p.hall, 'hangerx'); if (out.some((d) => d.kind === 'hanger')) break; }
  if (tier === 3) { some(end, 'mother', 1, 2.1); some(end, 'skitter', 3); } else {
    if (tier === 2 || !out.some((d) => d.kind === 'ram')) some(end, 'ram', 1, 1.4, tier === 1 ? { size: 0.86 } : {}); if (tier === 2) some(end, 'spitter', 1, 0.8, { id: `spitter${end.id}.9` }); some(end, 'skitter', 1 + tier);
  }
  return out;
}
