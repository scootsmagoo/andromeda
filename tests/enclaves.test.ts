import { describe, expect, it } from 'vitest';
import { ASK, ASKS, SHARE, asksOf } from '../src/universe/enclave-asks';
import { BOOSTS, HARM, LIFE, askFor, fromKey, freshKin, goodwill, kinSave, minded, namesOf, quarterKey, regardOf } from '../src/universe/enclave-life';
import { FAVOUR, FAVOURS, endOf, noteOf } from '../src/universe/favours';
import { suitPart } from '../src/universe/bench';
import { ITEM } from '../src/universe/items';
import { PEOPLE_IDS, PEOPLES } from '../src/universe/peoples';
import { SMALL_ARM } from '../src/universe/smallarms';
import { GOOD } from '../src/universe/trade';
import { GROWTH, PLANTS, haggle, inTune, onBeat, stageOf } from '../src/game/towns/enclave-play';

describe('the peoples’ quarters', () => {
  it('has five to seven people in each, with an elder, a custom and food that does something', () => {
    for (const p of PEOPLE_IDS) {
      const L = LIFE[p], ids = L.residents.map((r) => r.id);
      expect(ids.length, p).toBeGreaterThanOrEqual(5); expect(ids.length, p).toBeLessThanOrEqual(7); expect(new Set(ids).size).toBe(ids.length);
      expect(L.residents.filter((r) => r.elder).length, p).toBe(1);
      expect(L.residents.some((r) => r.wares?.some((w) => w.boost || w.heal)), p).toBe(true);
      expect(new Set(L.names).size, p).toBe(L.names.length); expect(L.names.length).toBeGreaterThanOrEqual(ids.length * 2);
    }
    expect(new Set(PEOPLE_IDS.map((p) => LIFE[p].custom.id)).size).toBe(8);
  });
  it('sells only what there is', () => {
    for (const p of PEOPLE_IDS) for (const r of LIFE[p].residents) {
      expect(r.cloth, `${p} ${r.id}`).toBeLessThan(PEOPLES[p].cloth.length + 2);
      for (const w of r.wares ?? []) {
        const at = `${p} ${r.id} ${w.id}`;
        if (w.item) expect(ITEM[w.item[0]], at).toBeTruthy();
        if (w.cargo) expect(GOOD[w.cargo[0]], at).toBeTruthy(); else expect(w.cost, at).toBeGreaterThan(0);
        if (w.arm) expect(SMALL_ARM[w.arm], at).toBeTruthy();
        if (w.suit) expect(suitPart(w.suit), at).toBeTruthy();
        if (w.boost) expect(BOOSTS[w.boost], at).toBeTruthy();
      }
      for (const [id, pay] of Object.entries(r.wants ?? {})) { expect(ITEM[id], `${p} ${r.id} ${id}`).toBeTruthy(); expect(pay).toBeGreaterThanOrEqual(ITEM[id]!.worth); }
      for (const w of r.wares ?? []) if (w.item) expect(w.cost * askFor(100), `${p} ${w.id}`).toBeGreaterThanOrEqual(ITEM[w.item[0]]!.worth * w.item[1] - 0.01);
      // Nothing can be bought here and sold back here for more.
      for (const q of LIFE[p].residents) for (const w of q.wares ?? []) if (w.item && r.wants?.[w.item[0]]) expect(w.cost * askFor(100), `${p} ${w.id}`).toBeGreaterThanOrEqual(r.wants[w.item[0]]! * w.item[1]);
      for (const key of Object.keys(r.after ?? {})) { const [ask, flag] = key.split(':'); const f = ASK[ask!]; expect(f, key).toBeTruthy(); const flags = f!.steps.flatMap((s) => ('pick' in s && s.pick ? s.pick.map((x) => x.flag) : 'secs' in s && s.secs ? ['kept', 'late'] : [])); expect([...flags, 'done'], key).toContain(flag); }
    }
    for (const p of PEOPLE_IDS) for (const id of Object.keys(LIFE[p].gift.items)) expect(ITEM[id], id).toBeTruthy();
    for (const p of Object.values(PLANTS)) expect(ITEM[p.gives[0]], p.name).toBeTruthy();
  });
  it('asks two things for each, through people who are there, and always has a last word', () => {
    expect(ASKS.length).toBe(16);
    for (const p of PEOPLE_IDS) {
      expect(asksOf(p).length, p).toBe(2);
      for (const f of asksOf(p)) {
        const ids = LIFE[p].residents.map((r) => r.id); expect(ids, f.id).toContain(f.from);
        for (const s of f.steps) { if ((s.do === 'talk' || s.do === 'bring') && s.to !== 'giver') expect(ids, f.id).toContain(s.to); if (s.do === 'bring') expect(ITEM[s.item], f.id).toBeTruthy(); }
        expect(f.steps.at(-1)!.do, f.id).toBe('talk'); expect(FAVOURS.some((q) => q.id === f.id)).toBe(false); expect(FAVOUR[f.id]).toBe(f);
        for (const s of f.steps) for (const c of 'pick' in s && s.pick ? s.pick : []) expect(endOf(f, [c.flag]).length, c.flag).toBeGreaterThan(0);
        if (f.steps.some((s) => 'secs' in s && s.secs)) { expect(f.end.kept, f.id).toBeTruthy(); expect(f.end.late, f.id).toBeTruthy(); }
        expect(noteOf({ id: f.id, at: '', seed: 1, city: '', star: '', key: '', step: 0, got: [], flags: [] }).length).toBeGreaterThan(5);
      }
    }
    expect(Object.values(SHARE).every((x) => x > 0)).toBe(true);
  });
  it('thinks better and worse of people', () => {
    const k = freshKin(); expect(regardOf(k.mind.korrum ?? 0)).toBe('new');
    minded(k, 'korrum', HARM.struck); expect(regardOf(k.mind.korrum!)).toBe('cold');
    minded(k, 'korrum', HARM.killed); expect(regardOf(k.mind.korrum!)).toBe('shut');
    let m = 0; for (let i = 0; i < 400; i++) m += goodwill(m, 5000); expect(regardOf(m)).toBe('known');
    expect(askFor(80)).toBeLessThan(askFor(0)); expect(askFor(-20)).toBeGreaterThan(1);
    const old: { kin?: ReturnType<typeof freshKin> } = {}; expect(kinSave(old)).toBe(kinSave(old));
  });
  it('knows its own by name, and gets somebody new for whoever is lost', () => {
    const a = namesOf('veshi', 5, () => 0), b = namesOf('veshi', 5, (r) => (r === 'grill' ? 1 : 0));
    expect(new Set(Object.values(a)).size).toBe(Object.keys(a).length); expect(b.grill).not.toBe(a.grill); expect(b.elder).toBe(a.elder); expect(new Set(Object.values(b)).size).toBe(Object.keys(b).length);
    const e = { face: 3, cx: 120, cy: 7 }, key = quarterKey('ab/3', 2, e); expect(fromKey(key, 'ab/3', 2)).toEqual(e); expect(fromKey(key, 'ab/3', 1)).toBeNull();
  });
  it('plays fair', () => {
    expect(onBeat(0.5, 0, 9)).toBe(true); expect(onBeat(0.95, 0, 9)).toBe(false); expect(inTune(0.5, 0.52, 3)).toBe(true); expect(inTune(0.5, 0.7, 0)).toBe(false);
    for (let i = 0; i < 40; i++) { const h = haggle(i); expect(h.price(100, 3)).toBeLessThan(75); expect(h.price(100, h.patience)).toBeLessThan(h.price(100, 1)); expect(h.tap(h.patience * 0.95)).toBeLessThan(h.tap(0) * 0.4); expect(h.over(h.patience + 0.1)).toBe(true); }
    expect(stageOf({ t: 0, wet: false }, 5 * GROWTH)).toBe(1); expect(stageOf({ t: 0, wet: true }, GROWTH)).toBe(3); expect(stageOf({ t: 0, wet: true }, GROWTH * 0.5)).toBe(2);
  });
});
