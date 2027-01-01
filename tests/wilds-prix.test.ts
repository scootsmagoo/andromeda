import { describe, expect, it } from 'vitest';
import { STEP, THEMES, Track, Z, spot } from '../src/game/wilds/prix/plan';

const all = [...THEMES.map((t) => new Track(t, t, 77)), new Track('final', 'clock', 77)];
describe('the tracks', () => {
  it.each(all.map((t) => [t.key, t] as const))('%s joins up, bends no harder than it can be flown, and does not run into itself', (_k, t) => {
    const a = spot(), b = spot(); let kr = 0, ku = 0, jump = 0, roll = 0, near = Infinity, far = 0;
    for (let i = 0; i < t.n; i++) {
      t.at(i * t.ds, a); t.at((i + 1) * t.ds, b);
      jump = Math.max(jump, Math.abs(Math.hypot(a.px - b.px, a.py - b.py, a.pz - b.pz) - t.ds)); roll = Math.max(roll, Math.acos(Math.min(1, a.ux * b.ux + a.uy * b.uy + a.uz * b.uz)));
      kr = Math.max(kr, Math.abs(t.kr[i]!)); ku = Math.max(ku, Math.abs(t.ku[i]!)); far = Math.max(far, Math.hypot(a.px, a.py, a.pz));
    }
    for (let i = 0; i < t.n; i += 8) for (let j = i + Math.round(900 / STEP); j < t.n - Math.round(900 / STEP) + Math.min(0, i); j += 8) { const o = i * 3, q = j * 3; if (Math.min(j - i, t.n - j + i) * t.ds < 900) continue; const d = Math.hypot(t.p[o]! - t.p[q]!, t.p[o + 1]! - t.p[q + 1]!, t.p[o + 2]! - t.p[q + 2]!); if (d < near) { near = d; } }
    if (process.env.SAY) console.log(t.key, { L: Math.round(t.L), r: Math.round(1 / kr), up: Math.round(1 / ku), jump: +jump.toFixed(3), roll: +roll.toFixed(3), near: Math.round(near), far: Math.round(far), pads: t.pads.length, hoops: t.hoops.length, crates: t.crates.length, haz: t.hazards.length, sets: t.sets.map((s) => `${s.k}@${Math.round(s.s)}`).join(' '), trick: t.zone.filter((z) => z & Z.trick).length });
    expect(jump).toBeLessThan(0.6); expect(roll).toBeLessThan(0.12); expect(1 / kr).toBeGreaterThan(420); expect(1 / ku).toBeGreaterThan(260); expect(near).toBeGreaterThan(270); expect(far).toBeLessThan(18e3);
    expect(t.pads.length).toBeGreaterThan(5); expect(t.crates.length).toBeGreaterThan(7);
  });
  it('is the same for everybody', () => { const a = new Track('ember', 'ember', 5), b = new Track('ember', 'ember', 5); expect(a.L).toBe(b.L); expect(a.hoops).toEqual(b.hoops); });
});
import { Ghost, Race, Scribe, par, trimOf } from '../src/game/wilds/prix/sim';
import { BOX, RIVALS } from '../src/game/wilds/prix/cast';

const robot = { skill: 1, temper: 0, wander: 0.03, flair: 0.8, block: 0, slips: 0.5, want: 0 };
/** A whole race with somebody of a certain skill in the player's seat. */
function run(t: Track, laps: number, skill: number, level: number, seed: number, trim = trimOf({ speed: 1, turn: 1, radius: 10 })) {
  const R = new Race(t, laps); R.sow(seed); R.level = level; const o = RIVALS.map((r) => R.add(r.id, false, r.trim, r.man)); const me = R.add('me', true, trim, { ...robot, skill }); me.band = skill; R.grid([...o, me]); R.rolling = true;
  const n: Record<string, number> = {}; let k = 0; for (; k < 30 * 400 && R.all.some((r) => !r.done); k++) { R.step(1 / 30); for (const e of R.ev) n[e.k] = (n[e.k] ?? 0) + 1; R.ev.length = 0; for (const r of R.all) if (!Number.isFinite(r.d + r.x + r.y + r.v + r.vx)) throw new Error(`${r.id} is nowhere`); }
  return { place: me.place, t: me.done, order: R.order.map((r) => `${r.id} ${r.done.toFixed(1)}`), n, laps: me.laps };
}
describe('the racing', () => {
  it('is a race: about two minutes, everybody home, and close', () => {
    for (const t of all) { const L = t.key === 'final' ? 2 : 3, r = run(t, L, 1, t.key === 'final' ? 1 : 0.95, 4); if (process.env.SAY) console.log(t.key, JSON.stringify(r), 'par', par(t, trimOf({ speed: 1, turn: 1, radius: 10 })).toFixed(1)); expect(r.t).toBeGreaterThan(70); expect(r.t).toBeLessThan(190); expect(r.n.pass).toBeGreaterThan(10); }
  });
  it('is fair to every ship, and rewards being good', () => {
    const t = all[0]!, avg = (skill: number, trim: ReturnType<typeof trimOf>) => { let s = 0; for (let i = 0; i < 3; i++) s += run(t, 3, skill, 0.95, i + 1, trim).place; return s / 3; };
    const mid = trimOf({ speed: 1, turn: 1, radius: 10 }), ships = [mid, trimOf({ speed: 1.35, turn: 1.45, radius: 8 }), trimOf({ speed: 0.8, turn: 0.6, radius: 32 }), trimOf({ speed: 0.85, turn: 0.45, radius: 48 })], a = ships.map((s) => avg(1, s)); if (process.env.SAY) console.log('ships', a, 'poor', avg(0.9, mid));
    expect(Math.max(...a) - Math.min(...a)).toBeLessThan(4.1); expect(avg(0.88, mid)).toBeGreaterThan(avg(1.05, mid));
  }, 30e3);
  it('keeps a lap in a few letters', () => {
    const S = new Scribe(); for (let t = 0; t < 40; t += 1 / 60) S.note(t, t * 1200, Math.sin(t) * 100, 20); const g = S.done(40), s = g.pack(), b = Ghost.read(s)!, o = { s: 0, x: 0, y: 0 }; expect(s.length).toBeLessThan(700);
    for (const t of [1, 13.3, 39]) { b.at(t, o); expect(Math.abs(o.s - t * 1200)).toBeLessThan(260); expect(Math.abs(o.x - Math.sin(t) * 100)).toBeLessThan(25); } expect(Ghost.read('nonsense')).toBe(null);
  });
  it('says nothing with a dash or a straight quote in it', () => { const words = [...Object.values(BOX).flat().map((l) => l[1]), ...RIVALS.flatMap((r) => [r.about, ...Object.values(r.says).flat()])]; for (const w of words) expect(w).not.toMatch(/—|'/); });
});
