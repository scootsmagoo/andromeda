import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Ground } from '../src/game/strange/office/ground';
import { HALT, HIDES, ISLES, ISLE_IDS, LINE, RAIL, TUBES, bend, canyon, towers } from '../src/game/strange/office/plan';
import { EIGHT, OWN, caught, held, jobsDone, next, ripe, stamped, waiting, type Away, type Book, type Where } from '../src/game/strange/office/quest';
import * as W from '../src/game/strange/office/words';
import { STRANGE_BY, strangeAt, strangeStars } from '../src/universe/strange';
import { findHome } from '../src/game/game';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const book = (words: string[] = [], right: Away[] = []) => { const has = new Set(words), done = new Set(right), b: Book = { has: (w) => has.has(w), right: (id) => done.has(id) }; return { has, done, b }; };
/** What doing the thing it asks for would leave in the save. Mirrors the departments, one step at a time. */
const step = (q: ReturnType<typeof book>): string => {
  const { has, b } = q, n = next(b, 'hall'), add = (...w: string[]) => { for (const x of w) has.add(x); };
  switch (n.key) {
    case 'machine': add('took'); break; case 'bell': add('met', 'ticket'); break;
    case 'clerk': { const back = waiting(b), got = held(b); if (got.length) add(`gave-${got[0]}`); else if (has.has('card') && !has.has('name-given')) add('name', 'name-given'); else if (jobsDone(b) && !has.has('open')) add('open'); else if (back.length) add(`in-${back[0]}`); else if (ripe(b)) add('boxed', 'over'); else throw new Error(`nothing to say: ${n.step}`); break; }
    case 'thimm': add(has.has('paired') ? 'stamp' : 'glove'); break; case 'mate': add('paired'); break;
    case 'hask': add(has.has('calm') ? 'ink' : 'ready'); break; case 'jar': add('calm'); break;
    case 'corin': add(has.has('words') ? 'word' : 'words'); break; case 'bird': add(`w-${W.WORDS[caught(b)]!.id}`); break;
    case 'pool-garden': add('sat', 'pim'); break; case 'pocket': add('look'); break; case 'look': add('key'); break; case 'drawer': add('card'); break;
    case 'ledger': q.done.add(EIGHT.find((e) => !b.right(e))!); break; default: throw new Error(`nobody does ${n.key}`);
  } return n.key!;
};

describe('what there is to do', () => {
  it('gets from nothing to the end one step at a time', () => { const q = book(); let n = 0; while (!q.b.has('over') && n++ < 80) step(q); expect(q.b.has('over')).toBe(true); expect(n).toBeLessThan(60); expect(stamped(q.b)).toBe(8); });
  it('gets there whichever of the eight were done first, and whatever of the office’s own was', () => {
    for (let k = 0; k < 256; k += 5) { const q = book(k % 2 ? ['met'] : [], EIGHT.filter((_, i) => k & (1 << i))); let n = 0; while (!q.b.has('over') && n++ < 80) step(q); expect(q.b.has('over'), `with ${k}`).toBe(true); }
    for (let k = 0; k < 64; k++) { const own: Record<string, string[]> = { stamp: ['glove', 'paired', 'stamp'], ink: ['ready', 'calm', 'ink'], word: ['words', 'w-kench', 'w-groak', 'w-respair', 'word'], pim: ['sat', 'pim'], key: ['look', 'key'], name: ['card'] }, q = book(['met', ...OWN.filter((_, i) => k & (1 << i)).flatMap((o) => own[o]!)]); let n = 0; while (!q.b.has('over') && n++ < 80) step(q); expect(q.b.has('over'), `with ${k}`).toBe(true); }
  });
  it('always has something to say, wherever they are standing', () => { for (const at of ['hall', 'gloves', 'tempers', 'words', 'lake', 'causes', 'last', 'names', 'garden', 'beach', 'snow'] as Where[]) for (const w of [[], ['met'], ['met', 'glove'], ['met', 'ready'], ['met', 'words'], ['met', 'over']]) { const n = next(book(w).b, at); expect(n.title.length).toBeGreaterThan(3); expect(n.step.length).toBeGreaterThan(10); } });
  it('does not end before all eight are in and the office is open', () => { expect(ripe(book(EIGHT.map((e) => `in-${e}`)).b)).toBe(false); expect(ripe(book(['open'], [...EIGHT]).b)).toBe(false); expect(ripe(book(['open', ...EIGHT.map((e) => `in-${e}`)], [...EIGHT]).b)).toBe(true); });
});

describe('what is said', () => {
  const src = readdirSync('src/game/strange/office').map((f) => ({ f, text: readFileSync(`src/game/strange/office/${f}`, 'utf8') }));
  it('has no long dashes in it', () => { for (const { f, text } of src) expect(text.includes('\u2014'), f).toBe(false); });
  it('goes somewhere, every option of it, and can always be got out of', () => {
    const scenes: [string, W.Scene][] = []; const dig = (n: string, x: unknown, deep = 0) => { if (!x || typeof x !== 'object' || deep > 3) return; if ('start' in x) scenes.push([n, x as W.Scene]); else for (const [k, v] of Object.entries(x)) dig(`${n}.${k}`, v, deep + 1); }; for (const [k, v] of Object.entries(W)) dig(k, v); expect(scenes.length).toBeGreaterThan(30);
    for (const [n, s] of scenes) { const seen = new Set<string>(), go = (at: string): boolean => { if (seen.has(at)) return false; seen.add(at); const b = s[at]; expect(b, `${n}: ${at}`).toBeTruthy(); return b!.say.map((o) => (o.to ? go(o.to) : true)).some(Boolean); }; expect(go('start'), n).toBe(true); for (const k of Object.keys(s)) expect(seen.has(k), `${n}: nobody gets to ${k}`).toBe(true); }
  });
  it('gives away one name and no other', () => {
    const beats = (n: string) => n.replace(/[^a-z ]/gi, '').split(' ').map((w) => w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g)?.length ?? 1).reduce((a, b) => a + b, 0), fits = W.NAMES.filter((n) => { const [a, b] = n.split(' ') as [string, string]; return a[0] === b[0] && !/e/i.test(n) && /Brook|Rivers|Beck|Rill/.test(b); }); expect(fits).toEqual([W.THE_NAME]); expect(beats(W.THE_NAME)).toBe(4);
  });
  it('knows what came back from each of the eight', () => { for (const e of EIGHT) { expect(W.RETURNS[e].item.length).toBeGreaterThan(3); expect(STRANGE_BY[e]).toBeTruthy(); } });
});

describe('where it is', () => {
  it('hangs well clear of the hole', () => { const star = strangeStars(findHome()).get('office')!, s = strangeAt(star, findHome()).find((q) => q.def.id === 'office')!; expect(star).toBeTruthy(); expect(Math.hypot(...s.pos)).toBeGreaterThan(28783e3 * 5); });
  it('keeps the shelves off the line, the tubes and the departments', () => { const all = towers(); expect(all.length).toBeGreaterThan(300); for (const t of all) { const g = Math.min(t.w, t.d) / 2; for (const l of [LINE, ...Object.values(TUBES)]) if (t.z > -900) expect(l.gap({ x: t.x, z: t.z })).toBeGreaterThan(g); } });
  it('stops the train at every platform', () => { const p = V(0, 0, 0); for (const h of HALT) { LINE.pos(LINE.near(h.at), p); expect(Math.hypot(p.x - h.at.x, p.z - h.at.z), h.id).toBeLessThan(6); expect(Math.abs(p.y + RAIL - h.at.y), h.id).toBeLessThan(0.4); } });
  it('brings every tube up on the department it is called after', () => { for (const id of ISLE_IDS) { const q = ISLES[id], w = TUBES[id], p = w.pos(w.len, V(0, 0, 0)); expect(Math.hypot(p.x - q.tube.x, p.z - q.tube.z)).toBeLessThan(1); expect(Math.abs(q.tube.x - q.at.x)).toBeLessThan(q.hx); expect(Math.abs(q.tube.z - q.at.z)).toBeLessThan(q.hz); } });
  it('has a canyon that can be walked down, and somewhere to hide in it', () => { for (let z = 38; z > -48; z -= 0.5) expect(canyon(bend(z), z)).toBeLessThan(0.5); for (const [x, z] of HIDES) { expect(Math.abs(x)).toBeLessThan(ISLES.gloves.hx); expect(Math.abs(canyon(x + 0.6, z) - canyon(x - 0.6, z))).toBeLessThan(1.4); } });
});

describe('what is solid', () => {
  it('keeps feet out of boxes at any angle, and lets them stand on top', () => { const g = new Ground(); g.box(0, 0, 0, 4, 1, 2, 0.6); const p = V(0.4, 0, 0.3); g.collide(p, 0.3); expect(g.inside(p)).toBe(false); expect(g.floor(V(0, 1.2, 0), -9)).toBe(1); expect(g.floor(V(0, -2, 0), -9)).toBe(-9); });
  it('keeps feet out of round things, and forgets what has been put away', () => { const g = new Ground(), b = g.drum(5, 0, 5, 1, 3), p = V(5.5, 0, 5); g.collide(p, 0.3); expect(Math.hypot(p.x - 5, p.z - 5)).toBeCloseTo(1.3, 3); b.off = true; const q = V(5.5, 0, 5); g.collide(q, 0.3); expect(q.x).toBe(5.5); });
});
