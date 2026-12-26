import { describe, expect, it } from 'vitest';
import { CREW, Morale, OPEN_PLACES, Roster, rosterAt, talkTo, type CrewEvent } from '../src/game/crew';

const r = rosterAt(1650), of = (role: string) => r.people.filter((p) => p.role === role);

describe('the roster', () => {
  it('signs on 1140 crew and brings their families', () => {
    expect(CREW).toBe(1140);
    expect(of('crew')).toHaveLength(1140);
    for (const role of ['partner', 'child', 'elder']) expect(of(role).length).toBeGreaterThan(40);
    expect(r.homes.filter((h) => h.pets.length).length).toBeGreaterThan(50);
    expect(r.people.filter((p) => p.rank === 'Commander')).toHaveLength(1);
  });
  it('is the same for a seed and differs between seeds', () => {
    expect(new Roster(1650).people).toEqual(r.people);
    expect(new Roster(9).people[0]!.name).not.toBe(r.people[0]!.name);
  });
  it('gives everybody one name and one home', () => {
    expect(new Set(r.people.map((p) => p.name)).size).toBe(r.people.length);
    expect(new Set(r.homes.map((h) => h.cabin)).size).toBe(r.homes.length);
    const listed = r.homes.flatMap((h, i) => h.people.map((id) => [id, i] as const));
    expect(listed).toHaveLength(r.people.length);
    for (const [id, home] of listed) expect(r.people[id]!.home).toBe(home);
  });
  it('keeps families plausible', () => {
    for (const c of of('child')) {
      const parents = r.parentsOf(c);
      expect(parents.length).toBeGreaterThan(0);
      expect(c.age).toBeGreaterThanOrEqual(0);
      expect(Math.max(...parents.map((q) => q.age)) - c.age).toBeGreaterThanOrEqual(18);
    }
    for (const p of r.people) { const q = r.partnerOf(p); if (q) expect(r.partnerOf(q)).toBe(p); }
  });
});

describe('the day', () => {
  it('puts everyone in exactly one place', () => {
    for (const t of [3, 10, 19]) expect([...OPEN_PLACES, 'batteries', 'medbay', 'stores'].reduce((n, p) => n + r.whoIsHere(p as 'bridge', t).length, 0)).toBe(r.people.length);
  });
  it('sends children to school by day and families to the garden in the evening', () => {
    for (const c of of('child').filter((q) => q.age >= 4)) expect(r.placeOf(c, 10)).toBe('school');
    expect(r.whoIsHere('school', 19).filter((p) => p.role === 'child')).toHaveLength(0);
    const kids = (t: number) => r.whoIsHere('garden', t).filter((p) => p.role === 'child').length;
    expect(kids(18.2)).toBeGreaterThan(40);
    expect(kids(2)).toBe(0);
  });
  it('mans every station round the clock, and all of them at an alert', () => {
    for (const t of [1, 9, 17, 23.9, 30]) for (const p of ['bridge', 'engine', 'hangar'] as const) expect(r.whoIsHere(p, t).length).toBeGreaterThan(4);
    expect(r.whoIsHere('bridge', 3, true)).toHaveLength(48);
    expect(r.whoIsHere('garden', 18, true).every((p) => p.role === 'crew')).toBe(true);
  });
  it('dresses duty crew in uniform and makes children small', () => {
    const p = of('crew').find((q) => q.shift === 0)!;
    expect(r.look(p, 10).uniform[0]).toBeGreaterThanOrEqual(0);
    expect(r.look(p, 20).uniform[0]).toBeLessThan(0);
    for (const c of of('child')) expect(r.look(c, 10).scale).toBeLessThan(1);
  });
});

describe('talk', () => {
  it('has hundreds of lines, all filled in', () => {
    const lines = new Set<string>(), kinds: CrewEvent[] = ['victory', 'loss', 'delivery', 'jump', 'birth'];
    for (const p of r.people) for (let v = 0; v < 6; v++) lines.add(talkTo(p, { clock: 18, place: 'garden', visits: v, events: [{ kind: kinds[p.id % 5]!, at: 10 }], morale: 90 }, r).line);
    expect(lines.size).toBeGreaterThan(600);
    for (const l of lines) { expect(l).not.toMatch(/[{}]|undefined|\bthey (keeps|falls|says|thinks)\b/); expect(l).toMatch(/^[A-Z]/); }
  });
  it('speaks of real partners and children', () => {
    const p = of('crew').find((q) => r.partnerOf(q) && r.childrenOf(q).length)!, all = Array.from({ length: 60 }, (_, v) => talkTo(p, { clock: 12, visits: v }, r).line).join(' ');
    expect(all).toContain(r.partnerOf(p)!.first);
    expect(all).toContain(r.childrenOf(p)[0]!.first);
  });
  it('does not repeat itself, and is steady', () => {
    const p = of('crew')[200]!, say = (v: number) => talkTo(p, { clock: 12, visits: v }, r).line;
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(say)).size).toBe(8);
    expect(say(3)).toBe(say(3));
  });
  it('turns to the news, then forgets it', () => {
    const share = (clock: number) => of('crew').filter((p) => /\bmedicine\b/.test([0, 1, 2].map((v) => talkTo(p, { clock, visits: v, events: [{ kind: 'delivery', at: 0, detail: 'medicine' }] }, r).line).join(' '))).length;
    expect(share(1)).toBeGreaterThan(250);
    expect(share(60)).toBe(0);
  });
});

describe('morale', () => {
  it('stays in range, moves the right way and settles', () => {
    const m = new Morale();
    const start = m.value;
    expect(m.happen('victory', 1)).toBeGreaterThan(start);
    for (let i = 0; i < 40; i++) m.happen('loss', 2, 2);
    expect(m.value).toBeGreaterThanOrEqual(0);
    expect(m.value).toBeLessThan(15);
    m.tick(1000);
    expect(m.value).toBeCloseTo(60, 0);
  });
  it('survives a save', () => {
    const m = new Morale(); m.happen('payday', 5);
    const n = new Morale(JSON.parse(JSON.stringify(m.save())));
    expect(n.value).toBe(m.value); expect(n.log).toEqual(m.log);
  });
});
