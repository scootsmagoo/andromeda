import { WARDS, corner, metropole, type WardId } from '..';
import { hash32 } from '../../../core/rng';
import type { CityLayout } from '../../citylayout';
import { cross } from '../lowlights/crossings';
import { GATES, SOAP } from './tale';

/** The crossings where things of ours happen. A scene stands with its seat in the middle of both roads: kerbs seven metres out, walls eleven. */
export type SceneId = 'air' | 'van' | 'train' | 'screen' | 'home' | `gate${number}` | `soap${number}` | `chalk:${WardId}`;
const WARD: Partial<Record<string, WardId>> = { air: 'voice', van: 'garrison', train: 'launch', screen: 'palace', home: 'stacks' };
export const wardOfScene = (k: SceneId): WardId => k.startsWith('chalk:') ? (k.slice(6) as WardId) : k.startsWith('gate') ? GATES[+k.slice(4)]!.ward : k.startsWith('soap') ? SOAP[+k.slice(4)]!.ward : WARD[k]!;
export const CITY_SCENES: readonly SceneId[] = ['air', 'van', 'train', 'screen', 'home', 'gate0', 'gate1', 'gate2', 'soap0', 'soap1', 'soap2', ...(Object.keys(WARDS) as WardId[]).map((w): SceneId => `chalk:${w}`)];
export interface SceneSpot { id: SceneId; ward: WardId; dir: [number, number, number]; turn: number }
const kept = new WeakMap<CityLayout, Map<SceneId, SceneSpot>>();
/** Where one is: ordinary streets on all four sides of it if the ward has such a corner, and as near its middle as may be. Nobody else's plot is next to it if that can be helped. */
export function sceneSpot(L: CityLayout, id: SceneId): SceneSpot | null {
  let all = kept.get(L); if (!all) { const M = metropole(L); if (!M) return null; kept.set(L, (all = new Map())); const taken = new Set<string>();
    for (const k of CITY_SCENES) { const w = wardOfScene(k), [x0, y0] = corner(M, w), at = cross(L, M.face, x0, y0), salt = hash32(0x7159, k.length, k.charCodeAt(0), k.charCodeAt(k.length - 1)); let best = -1, bs = 1e9;
      for (let j = 1; j < 8; j++) for (let i = 1; i < 8; i++) { const n = `${x0 + i},${y0 + j}`; if (taken.has(n)) continue; let s = Math.hypot(i - 4, j - 4) * 1.4 + ((salt >>> ((i + j) % 24)) & 7) * 0.35; for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) { const cx = x0 + i + a, cy = y0 + j + b; if (L.plain(M.face, cx, cy) !== 'built') s += 14; if (M.plots.some((p) => p.cx === cx && p.cy === cy)) s += 9; } if (k === 'screen' && Math.abs(i - 4.5) > 1.6) s += 40; if (s < bs) { bs = s; best = j * 8 + i; } }
      const q = at[best]!; taken.add(`${x0 + (best % 8)},${y0 + (best >> 3)}`); all.set(k, { id: k, ward: w, dir: q.dir, turn: q.turn }); }
  }
  return all.get(id) ?? null;
}
