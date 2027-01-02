import { describe, expect, it } from 'vitest';
import { Empire, type EmpireHooks } from '../src/game/empire';
import { AFTER, EVERY, FEE, LEAVING, POSTS, feed, followers, freshFans, mendFans } from '../src/universe/paramount';
import { PARADE, STRANGE, STRANGE_BY, paradeStar, strangeAt, strangeStars } from '../src/universe/strange';
import { rally } from '../src/game/strange/word';
import { capitalStars } from '../src/universe/civ';

const findHome = () => capitalStars()[0]!.star;

const make = (credits: number, parade: string[] = []) => {
  const p = { credits, clock: 1000 }, fans = freshFans(), said: string[] = [], war = { w: {} as { fell?: number } }, sent: unknown[] = [];
  const deals = { p, earn: (n: number) => { p.credits += n; }, regard: () => {} }, traffic = { raise: (o: unknown) => { sent.push(o); return [{ name: 'Tidy' }]; } };
  const on: EmpireHooks = { fans: () => fans, parade: () => parade, whose: () => -1, quiet: () => true, shousted: () => {}, say: (t) => { said.push(t); }, store: () => {}, loose: () => ({ pos: { clone: () => ({ addScaledVector: () => ({}) }) }, traffic }) as never };
  return { E: new Empire(deals as never, war as never, on), p, fans, said, war, sent, parade };
};

describe('the page of the Paramount', () => {
  it('shows posts newest first, and others once he has gone', () => {
    const now = 50_000, a = feed(now, null, 0), b = feed(now, 'laughed', now - 4000);
    expect(a.length).toBeGreaterThan(5); expect(a.every((x, i) => !i || x.ago >= a[i - 1]!.ago)).toBe(true); expect(a.every((x) => POSTS.includes(x.post))).toBe(true);
    expect(b.length).toBeGreaterThan(0); expect(b.some((x) => AFTER.includes(x.post))).toBe(true); expect(followers(now, 'laughed')).toBeLessThan(followers(now, null));
    expect(new Set([...POSTS, ...AFTER].map((x) => x.id)).size).toBe(POSTS.length + AFTER.length);
  });
  it('takes the fee, renews it, and sends somebody when it cannot', () => {
    const { E, p, fans, sent } = make(FEE * 2 + 5); expect(E.subscribe()).toBeNull(); expect(fans.on).toBe(true); expect(p.credits).toBe(FEE + 5); expect(E.subscribe()).toBeNull(); expect(p.credits).toBe(FEE + 5);
    p.clock += EVERY + 1; E.update(1); expect(p.credits).toBe(5); expect(fans.on).toBe(true);
    p.clock += EVERY + 1; E.update(1); expect(fans.on).toBe(false); expect(p.credits).toBe(5); expect(sent.length).toBe(0); p.clock += 60; E.update(1); expect(sent.length).toBe(1); p.clock += 60; E.update(1); expect(sent.length).toBe(1);
  });
  it('is over when he has been put out of his own city, with nothing done at the parade', () => {
    const p = { credits: 0, clock: 1000 }, war = { w: {} as { fell?: number } }, lines: string[] = []; let out = false;
    const E = new Empire({ p, earn: () => {}, regard: () => {} } as never, war as never, { fans: freshFans, parade: () => undefined, ousted: () => out, whose: () => 1, quiet: () => true, shout: (n) => { lines.push(n); }, say: () => {}, store: () => {}, loose: () => null });
    E.update(1); expect(war.w.fell).toBeUndefined(); expect(E.fell).toBeNull(); out = true; E.update(1); expect(war.w.fell).toBe(1000); for (let i = 0; i < 400; i++) E.update(1); expect(lines.some((l) => /on every channel/.test(l))).toBe(false);
  });
  it('lets go of whoever pays to leave, and of everybody when he falls', () => {
    const a = make(LEAVING + FEE); a.E.subscribe(); expect(a.E.leave(true)).toBeNull(); expect(a.p.credits).toBe(0); a.p.clock += 500; a.E.update(1); expect(a.sent.length).toBe(0);
    const b = make(FEE); b.E.subscribe(); expect(b.E.leave(true)).toMatch(/credits/); expect(b.fans.on).toBe(true); b.parade.push('laughed'); b.E.update(1); expect(b.E.fell).toBe('laughed'); expect(b.fans.on).toBe(false); expect(b.war.w.fell).toBe(b.p.clock);
  });
  it('mends a save that has been through something', () => { for (const x of [undefined, null, 5, {}, { on: 'yes', due: 'x', paid: [1, 'a'] }]) { const f = mendFans(x as never); expect(typeof f.on).toBe('boolean'); expect(Number.isFinite(f.due)).toBe(true); expect(Array.isArray(f.paid)).toBe(true); } });
});
describe('the Grand Parade', () => {
  it('hangs over their capital and is none of the nine', () => {
    const at = paradeStar(), here = strangeAt(at, findHome()); expect(STRANGE).not.toContain(PARADE); expect(STRANGE.length).toBe(9); expect(STRANGE_BY.parade).toBe(PARADE);
    const s = here.find((q) => q.def.id === 'parade')!; expect(s.pos.every(Number.isFinite)).toBe(true); expect([...strangeStars(findHome()).keys()]).not.toContain('parade'); expect(strangeAt(findHome(), findHome()).some((q) => q.def.id === 'parade')).toBe(findHome().seed === at.seed);
    expect(rally({}, at)).toMatchObject({ ly: 0, been: false, over: false }); expect(rally({ parade: ['been', 'over', 'laughed'] }, findHome()).over).toBe(true);
  });
});
