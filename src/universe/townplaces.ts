import type { Vec3 } from '../core/math';
import { PURPOSES } from './character';
import { roadHalf, type CityLayout } from './citylayout';
import type { TownPlace } from './enclave-life';
import { VENUES, nightsOf } from './nightlife';
import { PEOPLES } from './peoples';
import type { Mode } from './transit';
import type { Scheme } from './zoning';

/** What each public building is, for a list. */
export const civicName = (s: Scheme, k: keyof Scheme['civic']): readonly [string, string] => k === 'great' ? [PURPOSES[s.purpose].great, PURPOSES[s.purpose].label] : k === 'lesser' ? [PURPOSES[s.purpose].lesser, PURPOSES[s.purpose].label] : k === 'hub' ? ['Central station', 'All lines'] : ['Police station', 'The law'];
const RUNS: Record<Mode, string> = { rail: 'trains', tram: 'trams', cable: 'cable cars', ferry: 'air ferries', express: 'a district express' };
const list = (l: readonly string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`), cap = (s: string) => s && s[0]!.toUpperCase() + s.slice(1);
/** Who lives here and how one gets about, for somebody who has just stepped off a ship. */
export function townWords(s: Scheme, modes: Iterable<Mode>): string {
  const who = [...new Set(s.enclaves.map((e) => PEOPLES[e.people].of))], by = [...new Set(modes)].map((m) => RUNS[m]);
  return [who.length ? `${list(who)} ${who.length > 1 ? 'quarters' : 'quarter'}` : '', by.length ? cap(list(by)) : '', 'M shows the way to them'].filter(Boolean).join('. ') + '.';
}
const kept = new WeakMap<Scheme, TownPlace[]>();

/** The peoples' quarters and public buildings of the town, or of the district of a city world, at an address. */
export function placesAt(L: CityLayout, dir: { x: number; y: number; z: number }): TownPlace[] {
  if (L.empty) return [];
  const l = Math.hypot(dir.x, dir.y, dir.z), q = L.toCell(dir.x / l, dir.y / l, dir.z / l), b = L.world ? null : L.terrain.cityAt(dir.x / l, dir.y / l, dir.z / l, 1.15);
  if (!L.world && !b) return [];
  const s = L.scheme({ face: b ? L.plan(b).face : q.face, cx: q.cx, cy: q.cy, site: b }), had = kept.get(s);
  if (had) return had;
  const out: TownPlace[] = [], add = (kind: TownPlace['kind'], name: string, sub: string, face: number, cx: number, cy: number, more: Partial<TownPlace> = {}) => {
    const o = L.extent(face, cx, cy); if (!o) return;
    // Out on the pavement at the middle of one side, clear of the road.
    out.push({ key: `${face}-${cx}-${cy}`, kind, name, sub, dir: L.at(o, 0, 0, [0, 0, 0]) as Vec3, step: L.at(o, 0, kind !== 'enclave' ? o.lv / 2 - roadHalf(o.cy + 1) - 1.6 : -o.lv / 2 + roadHalf(o.cy) + 1.6, [0, 0, 0]) as Vec3, site: b, ...more });
  };
  for (const e of s.enclaves) add('enclave', e.name, `${PEOPLES[e.people].of} quarter`, e.face, e.cx, e.cy, { people: e.people, r: e.r, about: PEOPLES[e.people].about });
  for (const n of nightsOf(L, s)) add('evening', n.name, VENUES[n.venue].label, n.face, n.cx, n.cy, { about: VENUES[n.venue].about });
  for (const k of ['great', 'lesser', 'hub', 'precinct'] as const) { const p = s.civic[k]; if (p) add('civic', ...civicName(s, k), s.face, p[0], p[1], { about: k === 'great' ? PURPOSES[s.purpose].about : k === 'hub' ? 'Every line in town stops here.' : k === 'precinct' ? 'Officers set out from here. People who are arrested are held here, and their weapons with them.' : 'One of the two great buildings of this town.' }); }
  kept.set(s, out);
  return out;
}
