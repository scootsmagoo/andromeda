import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { POSTS, enlist, isSoldier, postOf, report, stationOf, uniform, type Barracks } from '../src/game/legionnaires';
import { EVIL } from '../src/render/citadel';
import { WarBridge } from '../src/render/evil-bridge';
import { Academy, Barracks as Bunks, Mile, Refectory } from '../src/render/evil-decks';
import { GunWorks, Trophies } from '../src/render/evil-upper';
import { Mess, Quarters, School, Street } from '../src/render/flagship-decks';
import type { Room } from '../src/render/flagship-rooms';
import { Bridge, Garden, Reactor } from '../src/render/flagship-upper';
import { hullUniforms, type Signs } from '../src/render/stationkit';
import type { Texture } from 'three';

const signs = { S: 2048, H: 2048, cell: (s: string) => ({ aspect: s.length * 0.5, uv: [0, 0, 1, 1] }), art: () => ({ uv: [0, 0, 1, 1] }), tex: {} } as unknown as Signs;
const built = <T extends Room & { build(): Generator<void, void> }>(r: T): T => { for (const _ of r.build()); return r; };
const pairs: [string, Room, Room][] = [
  ['bridge', built(new WarBridge(EVIL, signs, 1)), built(new Bridge(EVIL, signs, 1))], ['street', built(new Mile(EVIL, signs, 1)), built(new Street(EVIL, signs, 1))], ['mess', built(new Refectory(EVIL, signs, 1)), built(new Mess(EVIL, signs, 1))],
  ['school', built(new Academy(EVIL, signs, 1)), built(new School(EVIL, signs, 1))], ['quarters', built(new Bunks(EVIL, signs, 1)), built(new Quarters(EVIL, signs, 1))], ['garden', built(new Trophies(EVIL, signs, 1, [])), built(new Garden(EVIL, signs, 1))], ['engine', built(new GunWorks(EVIL, signs, 1)), built(new Reactor(EVIL, signs, 1))],
];
const inside = (r: Room, x: number, y: number, z: number, R: number) => r.blocks.some((b) => x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R && b.y1 > y + 0.42 && b.y0 < y + 1.75);

describe('the rooms of a death star', () => {
  it('has no fog where nobody asked for any', () => { const m = hullUniforms({} as Texture, EVIL, null).uMist!.value as { w: number }; expect(m.w).toBe(0); });
  it.each(pairs)('%s has the lifts of the room it replaces', (_n, a, b) => { const l = (r: Room) => r.lifts.map((q) => q.name).sort(); expect(l(a)).toEqual(l(b)); for (const q of a.lifts) { const was = b.lifts.find((w) => w.name === q.name)!; expect(Math.hypot(q.p[0] - was.p[0], q.p[1] - was.p[1], q.p[2] - was.p[2])).toBeLessThan(4); } });
  it.each(pairs)('%s puts each person at a post there is a job for, and out of the furniture', (n, a) => {
    const at = new Set<string>();
    for (const w of a.walks) {
      if (w.post) expect(POSTS, w.post).toContain(w.post);
      const y = w.y ?? (n === 'bridge' ? 4 : 0), k = `${w.x.toFixed(1)},${y.toFixed(1)},${w.z.toFixed(1)}`;
      if (!w.len) { expect(at.has(k), k).toBe(false); at.add(k); }
      if (w.post && !w.sit) expect(inside(a, w.x, y, w.z, 0), `${w.post} ${k}`).toBe(false);
    }
  });
  it('mans every desk on the bridge', () => { const p = pairs[0]![1].walks.filter((w) => w.post); expect(p.filter((w) => w.sit).length).toBe(14); for (const j of ['helm', 'navigation', 'sensors', 'gunnery', 'shields', 'signals', 'greatgun', 'adjutant', 'legions', 'guard']) expect(p.some((w) => w.post === j), j).toBe(true); });
});

describe('those who live there', () => {
  const PLACES: Barracks[] = ['bridge', 'engine', 'hangar', 'promenade', 'street', 'mess', 'school', 'quarters', 'garden'];
  it('sends grown soldiers in uniform everywhere, and nobody in overalls', () => {
    const rng = new Rng(4);
    for (const p of PLACES) for (let i = 0; i < 200; i++) { const id = enlist(p, rng), u = uniform(id); expect(isSoldier(id)).toBe(true); expect(postOf(id)).toBeUndefined(); expect(u.scale).toBeGreaterThanOrEqual(1); expect(u.cast).not.toBe(1); expect(Math.max(...u.uniform)).toBeLessThan(0.35); expect(report(id, p, i).line.length).toBeGreaterThan(10); }
  });
  it('gives a post to somebody who does that and talks about it', () => { const rng = new Rng(5); for (const j of POSTS) { const id = enlist('bridge', rng, j); expect(postOf(id)).toBe(j); expect(report(id, 'bridge', 0).line).not.toBe(report(id, 'bridge', 1).line); } expect(stationOf(enlist('bridge', rng, 'guard'))).toBe('trooper'); });
});
