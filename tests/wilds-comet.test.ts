import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GATES, Head, ROOM, Run, START, TIDE, bend, half, midRidge, ridgeOf, ridgeZ, slope, wave } from '../src/render/wilds/comet-shape';
import { Surf, judge } from '../src/game/wilds/comet/surf';

const NO = { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false };
/** Puts somebody on the wave and lets them go. */
const ride = (t0: number, hands: (s: Surf, t: number) => Partial<typeof NO>, down = false, big = 1, throttle = 1) => {
  let why = '', wipes = 0, worst = 0, tricks = 0, air = 0, top = 0; const s = new Surf({ launch: () => {}, land: (q, a) => { tricks += q.length; air = Math.max(air, a); }, wipe: () => wipes++, left: (w) => { why = w; }, caught: () => {} }); s.big = big; if (down) s.extra = 520;
  let t = t0; const m = midRidge(t), x = down ? 12e3 : START; s.begin(new THREE.Vector3(x, 50, ridgeZ(x, m, t)), new THREE.Vector3(down ? 1500 : -700, 0, 0)); if (down) s.yaw = Math.PI; let n = 0; const dt = 1 / 50;
  while (s.on && n++ < 9000 && !(down && s.p.x > 128e3)) { t += dt; s.step(dt, { ...NO, ...hands(s, t) }, throttle, t); worst = Math.max(worst, Math.abs(s.p.z - bend(s.p.x)) / half(s.p.x)); top = Math.max(top, s.speed); if (!Number.isFinite(s.p.x + s.p.y + s.p.z + s.speed)) throw new Error('not a number'); }
  return { why, secs: n * dt, wipes, worst, tricks, air, top, x: s.p.x };
};

describe('the tail', () => {
  it('comes round again without a jump, and is no steeper than a wave', () => { for (let i = 0; i < 400; i++) { const x = 1e4 + i * 377, z = bend(x) + ((i * 733) % 9000) - 4500, h = wave(x, z, 12); expect(Number.isFinite(h)).toBe(true); expect(Math.abs(wave(x, z, 12 + TIDE) - h)).toBeLessThan(1); if (Math.abs(z - bend(x)) < half(x) * 0.6) { const n = { x: 0, y: 1, z: 0 }; slope(x, z, 12, 1, n); expect(n.y).toBeGreaterThan(0.55); } } });
  it('keeps a ridge in the middle of it at any hour', () => { for (let t = 0; t < TIDE; t += 13) { const z = ridgeZ(8e4, midRidge(t), t); expect(Math.abs(z - bend(8e4))).toBeLessThan(2600); expect(ridgeOf(8e4, z, t)).toBe(midRidge(t)); } });
});
describe('riding it', () => {
  it('takes anybody to the head with their hands off', () => { for (const t of [0, 150, 420, 777, 930]) { const r = ride(t, () => ({})); if (process.env.SAY) console.log(t, r); expect(r.why).toBe('lip'); expect(r.wipes).toBe(0); expect(r.secs).toBeGreaterThan(50); expect(r.secs).toBeLessThan(130); } });
  it('throws people in the air who jump, and pays them for turning over', () => { const r = ride(40, (s) => (s.air ? { roll: s.spin.roll < 6 ? 1 : 0 } : { lift: Math.sin(s.p.x / 500) > 0.9 ? 1 : 0, boost: true })); if (process.env.SAY) console.log(r); expect(r.tricks).toBeGreaterThan(3); expect(r.why).toBe('lip'); });
  it('goes down the tail as well', () => { const r = ride(60, () => ({ boost: true }), true, 1.22); if (process.env.SAY) console.log(r); expect(r.x).toBeGreaterThan(127e3); expect(r.secs).toBeLessThan(75); });
  it('gives points for what was done', () => { expect(judge(6.3, 0, 0, 1)).toEqual([{ name: 'Roll', points: 150 }]); expect(judge(0, -12.6, 0, 1)[0]!.name).toBe('Double front flip'); expect(judge(0.5, 0.5, 0.5, 1)).toEqual([]); });
});
describe('the head', () => {
  const h = new Head(1234, 64); for (const _ of h.build()) void _; const R = new Run(h);
  it('is about eight kilometres across, with a room in the middle', () => { expect(h.ground(0, 1, 0)).toBeGreaterThan(2500); expect(h.ground(1, 0, 0)).toBeLessThan(5600); expect(h.gap({ x: 0, y: 0, z: 0 })).toBeGreaterThan(900); expect(h.gap({ x: 0, y: 2200, z: 0 })).toBeLessThan(0); expect(h.gap({ x: 0, y: 7000, z: 0 })).toBeGreaterThan(1000); });
  it('has a crack wide enough to fly along', () => { const o = { x: 0, y: 0, z: 0 }; for (let th = GATES.begin; th < GATES.mouth; th += 0.02) expect(h.gap(h.floor(th, 260, o))).toBeGreaterThan(70); });
  it('has a way down with nothing wider than itself in it', () => { const o = { x: 0, y: 0, z: 0 }; for (let s = 250; s < h.long; s += 30) expect(h.gap(h.down(s, o))).toBeGreaterThan(80); R.shut = false; for (let s = 250; s < h.long; s += 15) { const c = { ...h.down(s, o) }; let best = -1e9; for (let a = 0; a < 6.3; a += 0.4) for (const k of [0, 60]) for (const q of [{ x: Math.cos(a), y: Math.sin(a), z: 0 }, { x: 0, y: Math.cos(a), z: Math.sin(a) }]) { const p = { x: c.x + q.x * k, y: c.y + q.y * k, z: c.z + q.z * k }; best = Math.max(best, Math.min(h.gap(p), R.gap(p))); } expect(best).toBeGreaterThan(28); } expect(Math.hypot(h.way.at(-1)!.x, h.way.at(-1)!.y, h.way.at(-1)!.z)).toBeLessThan(ROOM); });
  it('has doors that can always be got through in the end', () => { for (let i = 0; i < 3; i++) { let most = 0, least = 1e9; for (let t = 0; t < 20; t += 0.1) { R.breathe(t, false); most = Math.max(most, R.open[i]!); least = Math.min(least, R.open[i]!); } expect(most).toBeGreaterThan(200); expect(least).toBeGreaterThan(40); } });
});
