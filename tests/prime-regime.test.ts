import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { DOMINION, FACTIONS } from '../src/universe/civ';
import { atWar, freshWar, mendWar, shove, wage } from '../src/universe/war';
import { DEEDS } from '../src/universe/capital';
import { MOST, PEOPLE, ROWS, TIN, advance, allies, freshStraight, giveBack, handOn, mendStraight, release, send, took, type Aim } from '../src/universe/capital/regime/straighten';
import { JOBS, JOB_MERIT, STEPS, TOP, WORLD_MERIT, meritOf, stepFor, wants } from '../src/universe/capital/regime/ranks';
import { freshRegime, mendRegime } from '../src/universe/capital/regime/save';

const aim = (r: Rng, seed: number): Aim => ({ seed, star: `A-${seed}`, name: `W${seed}`, city: 'T', key: 'c1-0', was: r.int(0, 4), ly: 900, bribe: r.chance(0.5), block: r.chance(0.5), moon: r.chance(0.3), due: 0 });
afterEach(() => wage(null));

describe('the Straightening', () => {
  it('runs for a hundred hours, in many hands, and nothing runs away', () => {
    for (let run = 0; run < 24; run++) {
      const r = new Rng(run * 77 + 5), w = freshWar(); wage(w); let clock = 1000; const S = freshStraight(clock), H = handOn(w, () => clock, (a, b, n) => shove(a, b, n)); let seed = 1000, lost = 0, allied = 0; const eager = run % 4;
      for (let step = 0; step < 1500; step++) {
        clock += r.int(20, 500); for (const t of advance(S, clock, H)) { if (t.k === 'lost') lost++; if (t.k === 'ally') allied++; if (t.k === 'won') expect(w.held[t.w!.seed]?.by).toBe(DOMINION); }
        if (eager && !S.aim && S.worlds.length < MOST && r.chance(0.1 * eager)) { S.aim = aim(r, seed++); if (r.chance(0.5)) S.aim.due = clock + 600; }
        if (S.aim && !S.aim.due && r.chance(0.1)) took(S, S.aim, H); for (const x of S.worlds) if (x.stage === 'taken') send(S, x, r.chance(0.2));
        for (const n of [S.hate, S.tin, S.moved]) expect(Number.isFinite(n)).toBe(true);
        expect(S.hate).toBeGreaterThanOrEqual(0); expect(S.hate).toBeLessThanOrEqual(100); expect(S.tin).toBeLessThanOrEqual(TIN); expect(S.moved).toBeLessThanOrEqual(PEOPLE); expect(S.worlds.length).toBeLessThanOrEqual(MOST); expect(S.worlds.every((x) => x.rows <= ROWS)).toBe(true);
        expect(Object.keys(w.held).length).toBeLessThanOrEqual(401);
      }
      for (const k in w.push) { expect(Number.isFinite(w.push[k]!)).toBe(true); expect(Math.abs(w.push[k]!)).toBeLessThan(20_000); }
      if (eager === 3) { expect(lost, `run ${run}`).toBeGreaterThan(0); expect(allied).toBeGreaterThan(0); }
      if (!eager) expect(S.hate).toBe(0);
      // Nobody is stuck in an alliance, or hated for ever: when it stops, it is over within a few hours.
      release(S, H); expect(S.worlds).toHaveLength(0); for (let i = 0; i < 200; i++) advance(S, (clock += 300), H); expect(allies(S)).toHaveLength(0); expect(S.hate).toBe(0); wage(null);
    }
  }, 30_000);
  it('gives every world back to those whose it was', () => {
    const w = freshWar(); wage(w); const r = new Rng(4), S = freshStraight(0), H = handOn(w, () => S.now, (a, b, n) => shove(a, b, n)), a = aim(r, 1), b = aim(r, 2); send(S, took(S, a, H)); send(S, took(S, b, H), true); expect(w.held[1]!.by).toBe(DOMINION); giveBack(S, S.worlds[0]!, H); expect(w.held[1]!.by).toBe(a.was); expect(release(S, H)).toBe(1); expect(w.held[2]!.by).toBe(b.was); expect(atWar()).toBe(w);
  });
  it('notices when somebody else has won a world, by any way there is', () => {
    const w = freshWar(); wage(w); const S = freshStraight(0), H = handOn(w, () => S.now, () => {}); took(S, { ...aim(new Rng(1), 9), was: 2 }, H); w.held[9] = { by: 3, at: 50 }; expect(advance(S, 61, H)).toMatchObject([{ k: 'lost', who: 3 }]); expect(S.worlds).toHaveLength(0);
  });
  it('comes to the same however often it is looked at', () => {
    const go = (d: number) => { const w = freshWar(); wage(w); const S = freshStraight(0), H = handOn(w, () => S.now, (a, b, n) => shove(a, b, n)); for (let i = 0; i < 5; i++) send(S, took(S, { ...aim(new Rng(i), i + 1), moon: false }, H)); for (let t = d; t <= 36_000; t += d) advance(S, t, H); return JSON.stringify(S); }; expect(go(60)).toBe(go(7200)); expect(go(60)).toBe(go(36_000));
  });
  it('survives a save of any kind', () => {
    for (const bad of [{}, { worlds: 'x', aim: 7, hate: NaN, now: null }, { worlds: [null, { seed: 1 }, { seed: 2, star: 'A', was: 99 }, { seed: 3, star: 'A', was: 1, rows: 1e9, stage: 'odd' }], tin: -4 }, { aim: { seed: 1, star: 'q', was: DOMINION } }]) { const S = mendStraight(bad as never); expect(S.worlds.every((w) => FACTIONS[w.was] && w.rows <= ROWS)).toBe(true); expect(S.aim).toBeNull(); expect(Number.isFinite(S.hate + S.now + S.tin)).toBe(true); wage(freshWar()); advance(S, S.now + 6000, handOn(atWar()!, () => 0, () => {})); wage(null); }
    for (const bad of [{}, { straight: [], seen: [], notes: {}, ward: 'court', inside: 7, laws: [3, 'greet'] }]) { const s = mendRegime(bad as never); expect(s.inside).toBeLessThanOrEqual(2); expect(s.ward).toBeNull(); expect(mendRegime(JSON.parse(JSON.stringify(s)))).toEqual(s); } const f = freshRegime(); expect(mendRegime(JSON.parse(JSON.stringify(f)))).toEqual(f); expect(mendWar).toBeTypeOf('function');
  });
});
describe('getting on in his service', () => {
  it('is a way up without a gap, by the large jobs, a few worlds and some deeds of the city', () => {
    let merit = 0; const jobs: string[] = []; let worlds = 0; for (const [i, j] of JOBS.entries()) { jobs.push(j); merit += JOB_MERIT + meritOf(8, 1); if (i >= 2) { worlds++; merit += WORLD_MERIT; } if (i < JOBS.length - 1) expect(stepFor({ merit, jobs, worlds })).toBeLessThan(TOP); } const city = DEEDS.filter((d) => d.side === 'regime' && !d.key.startsWith('palace')).sort((a, b) => a.sway - b.sway); let deeds = 0; while (stepFor({ merit, jobs, worlds }) < TOP) { merit += meritOf(city[deeds]!.sway, 1); deeds++; } expect(deeds).toBeLessThan(6);
  });
  it('says what is wanted at every step but the last', () => { for (let n = 0; n < STEPS.length; n++) { const t = wants(n, { merit: 0, jobs: [], worlds: 0 }); if (n === TOP) expect(t).toBeNull(); else if (n > 0) expect(t).toBeTruthy(); } expect(stepFor({ merit: 9999, jobs: [], worlds: 99 })).toBe(2); });
});

describe('the words of it', () => {
  it('borrow nothing from anything that really happened', () => {
    const all = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(`${d}/${f.name}`) : f.name.endsWith('.ts') ? [`${d}/${f.name}`] : []));
    const never = /\b(re-?settle(ment|d)?|deport\w*|(death|labour|work) camps?|transports? (leaves?|left|east)|exterminat\w*|final solution|ghetto|undesirables?|vermin|sub-?human|master race|cattle (truck|car)s?|purif(y|ied|ication))\b/i;
    for (const f of [...all('src/game/capital'), ...all('src/universe/capital'), ...all('src/game/steads/layers/straightened')]) for (const m of readFileSync(f, 'utf8').matchAll(/'((?:[^'\\\n]|\\.)+)'|`((?:[^`\\]|\\.)+)`/g)) expect(never.test(m[1] ?? m[2]!), `${f}: ${(m[1] ?? m[2])!.slice(0, 90)}`).toBe(false);
  });
});
