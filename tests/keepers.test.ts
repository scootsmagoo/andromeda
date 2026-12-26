import { describe, expect, it } from 'vitest';
import { SHUNNED, TEMPERS, asks, keeperAt, speak, type About, type Kind } from '../src/game/keepers';
import { FACTIONS } from '../src/universe/civ';
import { KEEPER_LABEL, type KeeperRole } from '../src/universe/keepers';

const roles = Object.keys(KEEPER_LABEL) as KeeperRole[], kinds: Kind[] = ['hello', 'chat', 'deal', 'refuse', 'bye'];
const plain: About = { visits: 0, standing: 0 };
const rounds = (n: number) => Array.from({ length: n }, (_, visits) => visits);

describe('keepers', () => {
  it('are the same person every time, and not the same as next door', () => {
    for (const role of roles) expect(keeperAt(77, role, 1)).toEqual(keeperAt(77, role, 1));
    expect(new Set(rounds(60).map((s) => keeperAt(s, 'market', 0).name)).size).toBeGreaterThan(50);
    expect(new Set(rounds(80).map((s) => keeperAt(s, 'market', 0).temper)).size).toBe(TEMPERS.length);
  });
  it('are crew aboard the player\'s own ship', () => {
    expect(keeperAt(1, 'yard', -1).title).toBe('Deck chief');
    expect(keeperAt(1, 'arms', 2).title).toBe('Rustwake armourer');
    expect(speak(keeperAt(1, 'arms', -1), { ...plain, visits: 4 }, 'chat').length).toBeGreaterThan(5);
  });
  it('have plenty to say in every trade, and finish what they say', () => {
    for (const role of roles) {
      const said = new Set<string>();
      for (const faction of [-1, 0, 1, 2, 3, 4]) for (const seed of [1, 2, 3, 4]) for (const kind of kinds) for (const visits of rounds(14))
        for (const more of [{}, { hurt: true }, { armed: 'Loud Uncle' }, { armed: true }, { bought: 9000 }, { standing: -30 }, { standing: -90 }]) said.add(speak(keeperAt(seed, role, faction), { ...plain, visits, ...more }, kind));
      expect(said.size).toBeGreaterThan(40);
      for (const s of said) {
        expect(s).toMatch(/^[A-Z"].*[.!?]"?$/);
        expect(s).not.toMatch(/[{}\u2013\u2014]|undefined|[\u{1F000}-\u{1FFFF}]/u);
        expect(s.length).toBeLessThan(150);
      }
    }
  });
  it('say the same thing to the same question and do not repeat themselves at once', () => {
    const k = keeperAt(5, 'groups', 3);
    for (const kind of kinds) expect(speak(k, plain, kind)).toBe(speak(k, plain, kind));
    expect(new Set(rounds(9).map((visits) => speak(k, { ...plain, visits }, 'chat'))).size).toBe(9);
  });
  it('notice how things stand', () => {
    const k = keeperAt(9, 'yard', 2), hello = (a: Partial<About>) => speak(k, { ...plain, ...a }, 'hello');
    expect(hello({ standing: SHUNNED })).toBe(speak(k, plain, 'refuse'));
    expect(new Set([hello({}), hello({ visits: 2 }), hello({ hurt: true }), hello({ bought: 20_000 }), hello({ standing: -40 }), hello({ standing: -80 })]).size).toBe(6);
    expect(rounds(6).some((visits) => hello({ visits, armed: 'Quorum' }).includes('Quorum'))).toBe(true);
  });
  it('answer two or three questions each', () => {
    for (const role of roles) for (let f = -1; f < FACTIONS.length; f++) {
      const list = asks(keeperAt(f + 40, role, f));
      expect(new Set(list.map((x) => x.q)).size).toBe(3);
      for (const x of list) expect(x.q.endsWith('?') && x.a.length > 10).toBe(true);
    }
  });
});
