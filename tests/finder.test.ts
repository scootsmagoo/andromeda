import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DANGER, GROUP, SITE_GROUPS, WORD, danger, kindsIn, nearest, notable, progress, spread, sum, work } from '../src/universe/finder';
import { starsNear } from '../src/universe/galaxy';
import { SITE_KINDS, Sites, explorable } from '../src/universe/sites';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const worlds = starsNear([26_000, 0, 4000], 30).slice(0, 8).flatMap((s) => generateSystem(s).planets).filter(explorable).slice(0, 14);
const run = <T>(gen: Generator<void, T>) => { const j: { gen: Generator<void, T>; out?: T; done?: boolean } = { gen }; while (!work(j, 50)); return j.out as T; };

describe('finding places without having been there', () => {
  it('makes the same site again from its id alone', () => {
    for (const d of worlds.slice(0, 6)) {
      const T = new Terrain(d), a = new Sites(T).around(new THREE.Vector3(0.3, 0.8, 0.5).normalize(), 9000);
      for (const s of a) { const b = new Sites(T).byId(s.id)!; expect({ ...b, dir: b.dir.toArray() }).toEqual({ ...s, dir: s.dir.toArray() }); }
      expect(new Sites(T).byId('9.0.0')).toBeNull();
      expect(new Sites(T).byId('nonsense')).toBeNull();
    }
  });
  it('knows each world for four to eight places, always the same, well apart and not all of a kind', () => {
    let best = 0, all = 0;
    for (const d of worlds) {
      const a = run(notable(new Sites(new Terrain(d)))), b = run(notable(new Sites(new Terrain(d))));
      expect(a.map((s) => s.id)).toEqual(b.map((s) => s.id));
      expect(a.length).toBeGreaterThanOrEqual(4);
      expect(a.length).toBeLessThanOrEqual(8);
      expect(new Set(a.map((s) => s.kind)).size).toBeGreaterThanOrEqual(3);
      expect(new Set(a.map((s) => WORD[s.kind].group)).size).toBeGreaterThanOrEqual(2);
      for (const s of a) for (const o of a) if (s !== o) expect(s.dir.angleTo(o.dir)).toBeGreaterThan(0.05);
      all += a.length; best += a.filter((s) => s.tier > 1).length;
    }
    expect(best / all).toBeGreaterThan(0.6);
    expect(best / all).toBeLessThan(0.95);
  });
  it('finds the nearest one there is, and another when told to look past it', () => {
    const from = new THREE.Vector3(-0.4, 0.5, 0.77).normalize();
    for (const d of worlds.slice(0, 5)) for (const kind of ['cave', 'nest', 'ruin'] as const) {
      const S = new Sites(new Terrain(d)), got = run(nearest(S, from, (k) => k === kind));
      expect(got?.kind).toBe(kind);
      const near = new Sites(new Terrain(d)).around(from, 14e3).find((s) => s.kind === kind);
      if (near) expect(got!.id).toBe(near.id);
      const next = run(nearest(S, from, (k) => k === kind, (s) => s.id === got!.id));
      expect(next!.id).not.toBe(got!.id);
      expect(next!.dir.angleTo(from)).toBeGreaterThanOrEqual(got!.dir.angleTo(from));
    }
  });
  it('says no where there cannot be any, and quickly', () => {
    const dry = worlds.find((d) => !d.ocean)!, j = { gen: nearest(new Sites(new Terrain(dry)), new THREE.Vector3(1, 0, 0), (k) => k === 'reef') };
    expect(j.gen.next()).toEqual({ done: true, value: null });
  });
  it('stops when its time is up', () => {
    let t = 0; const j = { gen: notable(new Sites(new Terrain(worlds[0]!))) };
    expect(work(j, 5, () => (t += 1))).toBe(false);
  });
});
describe('what places are called', () => {
  it('covers every kind once, with a group, something to do and something to gain', () => {
    expect(Object.keys(WORD).sort()).toEqual([...SITE_KINDS].sort());
    expect(SITE_GROUPS.flatMap(kindsIn).sort()).toEqual([...SITE_KINDS].sort());
    for (const w of Object.values(WORD)) { expect(GROUP[w.group]).toBeTruthy(); expect(w.over.length).toBeGreaterThan(0); expect(`${w.what}${w.todo}${w.gain}`).not.toMatch(/tier|\u2014/i); }
  });
  it('has a word for how bad it will be, and for how far one has got', () => {
    expect(DANGER[danger({ kind: 'grove', tier: 1 })]).toBe('Safe');
    expect(danger({ kind: 'deep', tier: 3 })).toBe(3);
    expect(progress('nest', undefined)).toBe('new');
    expect(progress('nest', ['seen'])).toBe('new');
    expect(progress('nest', ['seen', 'been'])).toBe('been');
    expect(progress('nest', ['seen', 'been', 'clear'])).toBe('over');
    expect(progress('cave', ['seen', 'been', 'chest2'])).toBe('been');
    expect(progress('cave', ['seen', 'been', 'hoard4'])).toBe('over');
  });
  it('counts them in a sentence', () => {
    expect(sum([{ kind: 'cave' }, { kind: 'cave' }, { kind: 'outpost' }], 1)).toBe('One city, two caves and an outpost');
    expect(sum([{ kind: 'bones' }])).toBe('Some giant bones');
    expect(sum([])).toBe('');
  });
  it('spreads directions all over', () => { const l = [...spread(100, 5)]; expect(l.reduce((v, d) => v.add(d), new THREE.Vector3()).length()).toBeLessThan(3); });
});
