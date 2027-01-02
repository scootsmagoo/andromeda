import { describe, expect, it } from 'vitest';
import { Account, GRACE, TERM } from '../src/game/capital/exchange/account';

/** A purse, a clock and a bag: all that the bank asks of the rest of the game. */
function teller(credits = 1000) {
  const p = { clock: 0, credits }, said: string[] = [], bags: Record<string, unknown> = {};
  const c = { bag: <T,>(k: string, f: () => T) => (bags[k] ??= f()) as T, keep() {}, say: (t: string) => said.push(t), deals: { p, earn: (n: number) => { p.credits += n; } }, war: {}, audio: {} };
  return { A: new Account(c as never), p, said };
}
describe('the Ruler’s Bank', () => {
  it('lends, and is paid back', () => { const { A, p } = teller(); expect(A.borrow(1500)).toBeGreaterThanOrEqual(0); expect(p.credits).toBe(2500); expect(A.borrow(1500)).toBe(-1); expect(A.owing).toBe(1650); expect(A.repay()).toBe(true); expect(p.credits).toBe(850); expect(A.owing).toBe(0); });
  it('warns before it takes anybody, and sends for them afterwards', () => { const { A, p, said } = teller(); A.enrol(); A.borrow(1500); p.clock += TERM + 5; A.settle(); A.settle(); expect(said).toHaveLength(1); p.clock += GRACE; A.settle(); A.settle(); expect(said).toHaveLength(2); expect(A.s.o!.st).toBe(2); expect(A.owing).toBe(2475); p.credits = 3000; expect(A.repay()).toBe(true); expect(A.s.o).toBeNull(); });
  it('takes what is owed from an account that has it, and then nobody is taken', () => { const { A, p, said } = teller(5000); A.enrol(); A.deposit(3000); A.borrow(1500); p.clock += TERM + 5; A.settle(); expect(A.s.o).toBeNull(); expect(A.s.c).toBeGreaterThan(1300); expect(A.s.c).toBeLessThan(1400); expect(said).toEqual(['Your loan is paid']); });
});
