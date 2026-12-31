import * as THREE from 'three';
import type { Shot } from '../../../render/ordnance';
import type { Foe } from '../../combat';
import type { WildCtx } from '../kit';

type V3 = THREE.Vector3;
/** Who lightning would jump to from here, and from each to the next: nearest first, those ahead before those behind. */
export function chain(from: V3, ahead: V3, foes: readonly Foe[], reach: number, hop: number, most: number): Foe[] {
  const out: Foe[] = []; let at = from; const d = new THREE.Vector3();
  while (out.length < most) { let best: Foe | null = null, bs = Infinity; for (const f of foes) { if (f.hull <= 0 || !f.hostile || out.includes(f)) continue; d.copy(f.pos).sub(at); const L = d.length() - f.radius; if (L > (out.length ? hop : reach)) continue; const s = out.length ? L : L * (1.45 - 0.45 * (d.dot(ahead) / Math.max(d.length(), 1))); if (s < bs) { bs = s; best = f; } } if (!best) break; out.push(best); at = best.pos; }
  return out;
}
/** The same as being shot, by the player, on the spot. */
export const jolt = (c: Pick<WildCtx, 'ord' | 'me'>, f: Foe, damage: number) => { const p = f.pos.clone(); c.ord.onHit(f, damage, p, { by: 'player', side: c.me.side, kind: 'missile', pos: p.clone(), vel: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), damage, range: 1, speed: 1 } as Shot); };
