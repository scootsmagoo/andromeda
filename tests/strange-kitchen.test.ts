import * as THREE from 'three';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { AT, GAME, HOPS, LANDS, LINES, STEPS, alongLine, cell, honeyAt, kitchen, type LineId } from '../src/game/strange/kitchen/build';
import { CatBody } from '../src/game/strange/kitchen/cat';
import { CatMind, perchOf, type Stir } from '../src/game/strange/kitchen/cat-mind';
import { STUCK, street } from '../src/game/strange/kitchen/folk';
import { CM, Kit } from '../src/game/strange/kitchen/kit3';
import { clearOf } from '../src/game/strange/kitchen/outside';
import { LAST, LETTER, pieceText, write } from '../src/game/strange/kitchen/pen';
import { Pelt } from '../src/game/strange/kitchen/pelt';
import { LOST } from '../src/game/strange/kitchen/realm';
import { Solids } from '../src/game/strange/kitchen/solids';

const DIR = 'src/game/strange/kitchen/', solids = new Solids(), P = (x: number, y: number, z: number) => new THREE.Vector3(x * CM, y * CM, z * CM), floor = (x: number, y: number, z: number) => solids.floor(P(x, y, z)) / CM;
beforeAll(() => { const k = new Kit(solids); for (const _ of kitchen(k)) void _; street(k); });

describe('the kitchen', () => {
  it('has a floor under everything a person has to stand on', () => {
    for (const [id, ends] of Object.entries(LANDS)) for (const [x, y, z] of ends) { expect(Math.abs(floor(x, y + 0.3, z) - y), `${id} ${x},${y},${z}`).toBeLessThan(1.2); expect(solids.inside(P(x, y + 1.2, z)), id).toBe(false); }
    for (const [x, y, z] of [[AT.door.x, 107, AT.door.z], [AT.matches.x + 5, 90, AT.matches.z + 4], [AT.reel.x, 90, -125], [AT.biscuits.x, 150, -127], [AT.board.x + 14, 75, AT.board.z + 24], [AT.pen.x, 75, 52]] as const) expect(Math.abs(floor(x, y + 0.4, z) - y), `${x},${y},${z}`).toBeLessThan(1.2);
  });
  it('is never bottomless, only a long way down', () => { expect(solids.floor(P(900, 0, 900))).toBeGreaterThan(-Infinity); });
  it('has a ruler that can be walked up from the counter to the books', () => { let y = 90; for (let x = 98.5; x > 70; x -= 0.4) { const f = floor(x, y, -157.6); expect((f - y) * CM).toBeLessThan(0.75); y = f; } expect(y).toBeGreaterThan(105); expect(Math.abs(floor(58, y, -176) - AT.sill.y)).toBeLessThan(0.1); });
  it('lets a slot of the toaster be stood in', () => { expect(solids.under(P(AT.toaster.x, 99.7, AT.toaster.z + 3.6))?.tag).toBe('slot'); });
  it('hangs its strings between where they say they go', () => { for (const id of Object.keys(LINES) as LineId[]) { const a = alongLine(id, 0), b = alongLine(id, 1); expect(a.y).toBeGreaterThan(b.y); expect(Math.hypot(a.x - LANDS[id][0][0], a.z - LANDS[id][0][2])).toBeLessThan(22); expect(Math.hypot(b.x - LANDS[id][1][0], b.z - LANDS[id][1][2])).toBeLessThan(22); } });
  it('has crumbs out to the middle of the honey, each a stride from the next', () => { expect(honeyAt(STUCK.x, STUCK.z)).toBeGreaterThan(0.3); for (let i = 1; i < 4; i++) expect((Math.hypot(STEPS[i]![0] - STEPS[i - 1]![0], STEPS[i]![1] - STEPS[i - 1]![1]) - STEPS[i]![2] - STEPS[i - 1]![2]) * CM).toBeLessThan(1.6); expect(honeyAt(AT.letter.x, AT.letter.z)).toBe(0); });
  it('leaves every piece of the letter somewhere with something under it', () => { for (const [i, L] of LOST.entries()) if (i) expect(floor(L.at[0], L.at[1] + 0.6, L.at[2])).toBeGreaterThan(L.at[1] - 1); });
  it('can be flown into, and not through', () => { expect(clearOf(0, 125, 120)).toBeGreaterThan(30); expect(clearOf(10, 155, -187)).toBeGreaterThan(20); expect(clearOf(-217, 100, 0)).toBeLessThan(0); });
});
describe('the letter', () => {
  it('is whole when its pieces are put back, and is written the same way every time', () => { for (let n = 1; n <= 4; n++) expect(pieceText(n).length).toBeGreaterThan(40); expect(LETTER.filter(([n]) => n === 0).length).toBeGreaterThan(4); expect(write('Dear Josie,', 10, 3)).toEqual(write('Dear Josie,', 10, 3)); });
  it('has a glyph for everything she writes', () => { for (const t of [...LETTER.map((l) => l[1]), ...LAST]) for (const ch of t.replace(/ /g, '')) expect(write(ch, 10).strokes.length, ch).toBeGreaterThan(0); });
});
describe('the draughts', () => { it('leave her a move that takes two of his', () => { const at = (i: number, j: number) => GAME.find(([a, b]) => a === i && b === j); for (let n = 1; n < HOPS.length; n++) { const [a, b] = HOPS[n - 1]!, [c, d] = HOPS[n]!; expect(Math.abs(a - c)).toBe(2); expect(at((a + c) / 2, (b + d) / 2)?.[2]).toBe(true); expect(at(c, d)).toBeUndefined(); expect((c + d) % 2).toBe((a + b) % 2); } expect(at(...HOPS[0])?.[2]).toBe(false); expect(cell(0, 0).x).toBeLessThan(cell(7, 0).x); }); });
describe('the cat', () => {
  const wake = () => { let caught = 0; const m = new CatMind(new CatBody(), () => true, { caught: () => { caught++; }, thud() {}, say() {} }); return { m, got: () => caught }; }, run = (m: CatMind, secs: number, s: () => Stir[]) => { for (let t = 0; t < secs; t += 1 / 30) { m.update(1 / 30, s()); m.body.update(1 / 30); } };
  it('sleeps through somebody walking by', () => { const { m, got } = wake(); run(m, 60, () => [{ id: 'you', pos: new THREE.Vector3(0, 75, 20), speed: 4.8, k: 1, safe: false }]); expect(got()).toBe(0); expect(m.alarm).toBe(0); });
  it('comes for somebody who keeps running, and not once it has been fed', () => { const { m, got } = wake(); let t = 0; const s = () => { t += 1 / 30; return [{ id: 'you', pos: new THREE.Vector3(10 + 6 * Math.sin(t), 75, 20), speed: 9.5, k: 1, safe: false }]; }; run(m, 90, s); expect(got()).toBeGreaterThan(0); const b = wake(); b.m.tame = 1; run(b.m, 60, s); expect(b.got()).toBe(0); });
  it('can be got off the letter', () => { const { m } = wake(); m.lieOn(); expect(m.on).toBe('table'); let done = false; m.scratched(() => { done = true; }); m.up(); run(m, 25, () => []); expect(done).toBe(true); expect(m.on).toBe('chair'); });
  it('goes to its biscuits, and then lies on the one thing you wanted', () => { const { m } = wake(); let ate = false; m.dine(() => { ate = true; m.sprawl(() => {}); }); run(m, 110, () => []); expect(ate).toBe(true); expect(m.mood).toBe('loaf'); expect(Math.hypot(m.body.pos.x - AT.letter.x, m.body.pos.z - AT.letter.z)).toBeLessThan(8); });
  it('can be stood on', () => { const { m } = wake(); m.lieOn(); for (let i = 0; i < 90; i++) m.body.update(1 / 30); const p = new Pelt(m.body); p.update(); const a = m.body.at[1]!, top = p.floor(P(a.x, a.y + 12, a.z), 1) / CM; expect(top).toBeGreaterThan(a.y + 2); expect(top).toBeLessThan(a.y + 9); });
  it('is not allowed on the worktop', () => { expect(perchOf({ x: 0, y: 90, z: -150 })).toBeNull(); expect(perchOf({ x: 0, y: 75, z: 20 })).toBe('table'); });
});
describe('the words', () => { it('have no long dashes in them', () => { for (const f of readdirSync(DIR)) expect(readFileSync(DIR + f, 'utf8'), f).not.toMatch(/[\u2013\u2014]/); }); });
