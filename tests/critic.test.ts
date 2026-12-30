import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ahead, claim, turnedTo } from '../src/game/nearest';
import { townWords } from '../src/universe/townplaces';
import type { Walker } from '../src/game/walker';

const at = (x: number, z: number) => new Vector3(x, 1000, z), w = { pos: at(0, 0), look: new Vector3(0, 0, 1), on: { body: {} } } as unknown as Walker;
describe('what E is about', () => {
  it('knows ahead from behind', () => { expect(ahead(w, at(0, 3))).toBeCloseTo(1, 2); expect(ahead(w, at(0, -3))).toBeCloseTo(-1, 2); expect(ahead(w, at(0, 0.1))).toBe(1); });
  it('prefers what one looks at to what is a little nearer behind', () => { expect(claim(2.4, 1)).toBeLessThan(claim(1.4, -1)); expect(claim(0.6, 0)).toBeLessThan(claim(2.4, 1)); });
  it('gives a passer-by the word only when plainly turned to', () => { expect(turnedTo(w, at(0, 1.2), at(-2, 0))).toBe(true); expect(turnedTo(w, at(0, 1.2), at(0.3, 2.5))).toBe(false); expect(turnedTo(w, at(0, 2), null)).toBe(true); expect(turnedTo(w, at(2, 0), null)).toBe(false); });
});
describe('a town in a line', () => {
  const s = (p: string[]) => ({ enclaves: p.map((people) => ({ people })) }) as unknown as Parameters<typeof townWords>[0];
  it('names each people and each way about once', () => expect(townWords(s(['kyth', 'veshi', 'kyth']), ['tram', 'rail', 'tram'])).toBe('Kyth and Veshi quarters. Trams and trains. M shows the way to them.'));
  it('manages without either', () => expect(townWords(s([]), [])).toBe('M shows the way to them.'));
});
