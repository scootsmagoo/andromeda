import { describe, expect, it } from 'vitest';
import { Bot } from '../src/game/wilds/pinball/bot';
import { DH, DW, Dots } from '../src/game/wilds/pinball/dots';
import { Lamps } from '../src/game/wilds/pinball/lamps';
import { FLIPPERS, LANE, R, SHOTS, SIDE } from '../src/game/wilds/pinball/plan';
import { FIRST, Rules, points, type Host } from '../src/game/wilds/pinball/rules';
import { Sim, type Hit } from '../src/game/wilds/pinball/sim';

const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** A machine with somebody at it who can play. */
function table(seed: number, skill = 0.9, mem = new Set<string>()) {
  const rnd = dice(seed), log: string[] = [], scores: number[] = [], won = { n: 0 }; let rules!: Rules; const sim = new Sim((h: Hit) => rules.on(h), rnd);
  const host: Host = { page: (p) => { log.push(p.a); }, noise() {}, shout() {}, cut() {}, keep: (w) => { mem.add(w); }, forget: (w) => { mem.delete(w); }, has: (w) => mem.has(w), score: (n) => { scores.push(n); }, won: () => { won.n++; }, shake() {} };
  rules = new Rules(sim, new Lamps(), host, rnd); const bot = new Bot(sim, rnd, skill, () => rules.shotLit);
  return { sim, rules, bot, mem, log, scores, won, go(secs: number, until = () => false) { let t = 0; for (; t < secs && !until(); t += 1 / 60) { bot.update(1 / 60); sim.step(1 / 60); rules.update(1 / 60); } return t; } };
}

describe('The Big Table: the ball', () => {
  it('stays in the machine, at a speed the eye can follow, whatever is thrown at it', () => {
    const rnd = dice(5), sim = new Sim(() => {}, rnd); let worst = 0;
    for (let n = 0; n < 40; n++) {
      sim.clear(); const b = sim.add(0); b.lane = false; b.gate = true; b.x = -2000 + rnd() * 4000; b.z = -500 + rnd() * 2500; b.vx = (rnd() - 0.5) * 40e3; b.vz = (rnd() - 0.5) * 40e3;
      for (let i = 0; i < 360 && sim.balls.includes(b) && !b.held; i++) { sim.flip(0, rnd() < 0.5); sim.flip(1, rnd() < 0.5); sim.step(1 / 60); worst = Math.max(worst, Math.hypot(b.vx, b.vz)); expect(Number.isFinite(b.x + b.z + b.vx + b.vz)).toBe(true); expect(b.x).toBeGreaterThan(-SIDE - R); expect(b.x).toBeLessThan(LANE + R); expect(b.z).toBeGreaterThan(-6500); }
    }
    expect(worst).toBeLessThan(14e3);
  });
  it('does the same thing in slow motion as at full speed', () => {
    const run = (dt: number) => { const s = new Sim(() => {}, dice(1)); s.clear(); const b = s.add(0); b.lane = false; b.x = -600; b.z = 2000; b.vx = 900; for (let t = 0; t < 0.5 - 1e-9; t += dt) s.step(dt); return b; };
    const a = run(1 / 60), b = run(1 / 240); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(80);
  });
  it('can be caught on a raised flipper and held there', () => {
    const sim = new Sim(() => {}, dice(3)), f = FLIPPERS[0]!; sim.clear(); const b = sim.add(0); b.lane = false; b.x = f.at[0] + 260; b.z = f.at[1] - 420; sim.flip(0, true); for (let i = 0; i < 240; i++) sim.step(1 / 60);
    expect(sim.balls).toContain(b); expect(Math.hypot(b.vx, b.vz)).toBeLessThan(500); expect(b.z).toBeLessThan(f.at[1] + 100);
  });
  it('goes somewhere else for every moment the button is pressed', () => {
    const ways = new Set<string>(); for (let k = 0; k < 40; k++) for (const side of [0, 1] as const) { const got: string[] = [], sim = new Sim((h) => { if (['drop', 'scoop', 'gold', 'rampIn', 'roll'].includes(h.t)) got.push(h.t === 'drop' ? 'bank' : `${h.t}${'id' in h ? h.id : ''}`); }, dice(9)); const b = sim.add(0, side ? 1990 : -1990, 2900); b.lane = false; for (let i = 0; i < 60; i++) sim.step((1.55 + k * 0.0125) / 60); got.length = 0; sim.flip(side, true); for (let i = 0; i < 80; i++) sim.step(1 / 60); if (got[0]) ways.add(got[0]); }
    expect(ways.size).toBeGreaterThanOrEqual(5);
  });
  it('never gets stuck anywhere', () => { const t = table(21, 0.7); t.rules.start(); let still = 0, worst = 0; t.go(240, () => { const b = t.rules.mine; still = b && !b.held && !b.lane && !b.lane && t.rules.phase === 'play' && Math.hypot(b.vx, b.vz) < 40 ? still + 1 : 0; worst = Math.max(worst, still); return t.rules.phase === 'over'; }); expect(worst / 60).toBeLessThan(5); });
});

describe('The Big Table: the rules', () => {
  it('is won by somebody who plays well, in a sitting', () => {
    const mem = new Set<string>(); let secs = 0, games = 0, won = 0; const names = new Set<string>(); while ((!won || !names.has('The owner')) && games++ < 12) { const t = table(40 + games, 0.95, mem); t.rules.start(); secs += t.go(1400, () => t.rules.phase === 'over'); won += t.won.n; for (const l of t.log) names.add(l); if (t.won.n) expect(t.rules.score).toBeGreaterThan(FIRST); }
    expect(won).toBeGreaterThan(0); expect(secs).toBeLessThan(5400); for (const n of ['Lights out', 'The coin', 'The house ball', 'The owner']) expect([...names]).toContain(n);
  }, 30e3);
  it('gives three balls, then hands in the score once', () => { const t = table(3, 0); t.rules.start(); for (let i = 0; i < 40 && t.rules.phase !== 'over'; i++) { t.rules.saver = 0; const b = t.rules.mine; if (b && t.rules.phase === 'lane') { b.lane = false; b.x = 275; b.z = 5600; b.vz = 3000; } t.go(2); } expect(t.rules.phase).toBe('over'); expect(t.scores.length).toBe(1); });
  it('forgives one push, warns of two and stops for three', () => { const t = table(3, 0); t.rules.start(); t.sim.plunge(1); t.go(1.5); expect(t.rules.phase).toBe('play'); t.rules.nudge(300); expect(t.log).not.toContain('Careful'); t.rules.nudge(300); expect(t.log).toContain('Careful'); expect(t.rules.tilted).toBe(false); t.rules.nudge(300); expect(t.rules.tilted).toBe(true); const was = t.rules.score; t.go(1); expect(t.rules.score).toBe(was); });
  it('points at exactly what is worth hitting', () => { const t = table(3); t.rules.start(); expect(t.rules.shotLit.length).toBe(SHOTS.length); expect(t.rules.shotLit.filter(Boolean).length).toBeGreaterThan(0); expect(t.rules.goal()!.step.length).toBeGreaterThan(5); });
  it('writes scores as people read them', () => { expect(points(1234567)).toBe('1,234,567'); });
});

describe('The Big Table: the display', () => {
  it('shows a page, then goes back to the score', () => { const d = new Dots(), s = { score: '1,000', ball: 'Ball 1', foot: '', left: 0 }; const lit = () => d.px.reduce((n, v) => n + (v > 0 ? 1 : 0), 0); d.update(0.1, s, []); const plain = lit(); expect(d.px.length).toBe(DW * DH); expect(plain).toBeGreaterThan(40); d.show({ kind: 'say', a: 'Jackpot', b: '1,000,000', secs: 0.5, pri: 5 }); expect(d.busy).toBeTruthy(); for (let i = 0; i < 40; i++) d.update(1 / 30, s, []); expect(d.busy).toBeFalsy(); });
});
