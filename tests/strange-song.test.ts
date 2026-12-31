import { describe, expect, it } from 'vitest';
import { ENDS, FINALE, PARTS, ROUND, STOP, finale, footnote, round, type Move, type Part } from '../src/game/strange/song/score';
import { HOLDS, ISLE, LOFT, LOW, PADS, PIPES, RINGS, STRANDS, along, ground, heaves, hill, onStrand, open, push, there, toLow, fromLow, type Pad, type State } from '../src/game/strange/song/plan';

const MOVES: Move[] = ['coming', 'feet', 'low', 'long', 'breath', 'quiet'], all = new Set<Part>(PARTS);
const state = (beat: number, words: string[] = ['bell', 'drums', 'basses', 'strings', 'choir'], o: Partial<State> = {}): State => ({ beat, ever: false, has: (w) => words.includes(w), strand: [1, 1, 1, 1, 1], heaves: heaves(beat, 3, false), woken: 3, lift: 0, sea: 0, time: 0, ...o });

describe('the page', () => {
  it('always stops in the same place, whoever is playing', () => {
    for (const m of MOVES) for (const have of [new Set<Part>(['bell']), new Set<Part>(['bell', 'drum', 'bass']), all]) { const L = round(m, have); expect(L.length).toBeGreaterThan(8); for (const e of L) { expect(e.t).toBeGreaterThanOrEqual(0); expect(e.t + e.d).toBeLessThanOrEqual(STOP + 1e-6); expect(e.m).toBeGreaterThan(20); expect(e.m).toBeLessThan(110); expect(have.has(e.part)).toBe(true); } }
    expect(round('coming', new Set())).toEqual([]);
  });
  it('is finished in the end, and each ending is its own', () => {
    const tails = ENDS.map((e) => { const L = finale(e, [0, 2, 4, 6, 4, 2, 1]); expect(Math.max(...L.map((q) => q.t + q.d))).toBeLessThanOrEqual(FINALE + 0.5); expect(L.some((q) => q.t > STOP && q.t < STOP + 3)).toBe(true); return L.filter((q) => q.t >= 32).map((q) => `${q.t}:${q.m}`).join(); });
    expect(new Set(tails).size).toBe(ENDS.length);
    expect(finale('yours', [0, 0, 0, 0, 0, 0, 0]).map((q) => q.m).join()).not.toBe(finale('yours', [6, 5, 4, 3, 2, 1, 6]).map((q) => q.m).join());
  });
  it('never gives feet a wrong note', () => { for (const m of MOVES) for (let b = 0; b < 32; b++) for (let k = -3; k < 9; k++) expect([1, 2, 4, 6, 7, 9, 11, 0, 5, 10, 3]).toContain(footnote(m, b, k) % 12); });
});

describe('the ground', () => {
  it('holds while it sounds and not after, save for the rests', () => {
    const s = PADS.find((p) => p.kind === 'key')!, r = PADS.find((p) => p.kind === 'rest')!;
    expect(ground({ x: s.x, y: s.y, z: s.z }, state(s.ons[0]! + 1))).toBeCloseTo(s.y); expect(ground({ x: s.x, y: s.y, z: s.z }, state(29))).toBeLessThan(-100); expect(ground({ x: r.x, y: r.y, z: r.z }, state(29))).toBeCloseTo(r.y);
    expect(ground({ x: s.x, y: s.y, z: s.z }, state(3, []))).toBeLessThan(-100);
  });
  /** Somebody who walks, waits, and can jump three metres and a half: can they get from the first to the last without the ground going? */
  const cross = (row: Pad[], from: number, pace = 5.2, dt = 0.1) => {
    const n = row.length, gap = (i: number, j: number) => Math.max(0, Math.hypot(row[i]!.x - row[j]!.x, row[i]!.z - row[j]!.z) - 0) / pace / (60 / 72);
    const seen = new Set<string>(); const queue: [number, number][] = [[-1, from]]; let best = Infinity;
    while (queue.length) { const [i, b] = queue.shift()!; if (i === n - 1) { best = Math.min(best, b); continue; } if (b > from + 160) continue; for (let w = 0; w < 40; w += dt * 4) { const t = b + w; if (i >= 0 && there(row[i]!, t) < HOLDS) break; const j = i + 1, at = t + (i < 0 ? 0.8 : gap(i, j)); if (there(row[j]!, at) < HOLDS || (i >= 0 && there(row[i]!, at - 0.5) < HOLDS)) continue; const key = `${j}:${Math.floor(at)}`; if (!seen.has(key)) { seen.add(key); queue.push([j, at]); } } }
    return best - from;
  };
  it('every row of notes can be walked by somebody in no hurry, from either end', () => {
    const rows: Pad[][] = []; for (const p of PADS) { const last = rows.at(-1), q = last?.at(-1); if (q && Math.hypot(p.x - q.x, p.z - q.z) < 10 && q.needs === p.needs && q.part === p.part) last!.push(p); else rows.push([p]); }
    expect(rows.length).toBe(7);
    for (const r of rows) for (const way of [r, [...r].reverse()]) for (const b of [0, 9, 20]) { const t = cross(way, b); expect(t, `row of ${r.length} ${r[0]!.kind} from beat ${b}`).toBeLessThan(110); }
  });
  it('the notes of a row are close enough to step or hop between', () => { for (let i = 1; i < PADS.length; i++) { const a = PADS[i - 1]!, b = PADS[i]!; if (a.needs !== b.needs || a.part !== b.part) continue; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 12) { expect(d - a.r - b.r).toBeLessThan(2.6); if (a.needs !== 'bell' || a.part !== 'drum') expect(Math.abs(a.y + (a.kind === 'mound' ? 0.55 : 0) - b.y - (b.kind === 'mound' ? 0.55 : 0)), `step ${i}`).toBeLessThan(0.74); } } });
  it('each hill comes up level with its ledge, and only for those who woke the one before', () => {
    PIPES.forEach((p, i) => { let hi = -9, no = -9; for (let b = 0; b < 26; b += 0.25) { hi = Math.max(hi, hill(p.hx, p.hz, heaves(b, i, false))); if (i) no = Math.max(no, hill(p.hx, p.hz, heaves(b, i - 1, false))); } expect(hi).toBeGreaterThan(p.y - 1.7); if (i) expect(no).toBeLessThan(p.y - 3); });
    const q = fromLow(4, 5), r = toLow(q.x, q.z); expect(r.x).toBeCloseTo(4); expect(r.z).toBeCloseTo(5); expect(toLow(ISLE.shore.x, ISLE.shore.z).z).toBeGreaterThan(40);
  });
  it('strings run from one isle to the next', () => {
    for (const s of STRANDS) { const a = along(s, 0, { x: 0, y: 0, z: 0 }), b = along(s, 1, { x: 0, y: 0, z: 0 }), near = (p: { x: number; y: number; z: number }) => ground({ ...p, y: p.y + 0.5 }, state(3, ['bell'], { strand: [0, 0, 0, 0, 0] })); expect(Math.abs(near(a) - a.y)).toBeLessThan(0.6); expect(Math.abs(near(b) - b.y)).toBeLessThan(0.6); for (let t = 0; t <= 1; t += 0.1) { const p = along(s, t, { x: 0, y: 0, z: 0 }), o = onStrand(s, p.x, p.z); expect(Math.abs(o.off)).toBeLessThan(0.3); } }
  });
  it('walls keep people out where they are being sung, and there is always a way through', () => {
    for (let bar = 0; bar < 7; bar++) for (let r = 0; r < 3; r++) expect(Array.from({ length: 12 }, (_, a) => open(r, a, bar)).filter(Boolean).length).toBe(2);
    const loose = new Set<number>(); let kept = 0; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2 + 0.03, p = { x: LOFT.x + Math.sin(a) * (RINGS[1] + 0.2), y: LOFT.y, z: LOFT.z - Math.cos(a) * (RINGS[1] + 0.2) }, was = { ...p }; push(p, 0.4, state(6, ['bell', 'strings']), loose); if (Math.hypot(p.x - was.x, p.z - was.z) > 0.1) kept++; } expect(kept).toBeGreaterThan(35); expect(kept).toBeLessThan(44);
    expect(LOW.r).toBeGreaterThan(40); expect(ROUND - STOP).toBe(6);
  });
});
