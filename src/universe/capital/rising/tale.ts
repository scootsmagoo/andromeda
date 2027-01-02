import { DEEDS, WARDS, WARD_IDS, type Deed, type WardId } from '..';

/**
 * How Paramount Strutt is got rid of, as rules: what the player has done, which chapter that makes it, and the one next thing. Pure, so that a
 * test can play it from ten thousand states of the city and never be stuck. Nothing here minds in which order anything was done, or when:
 * deeds from before the player had ever heard of the Rising count as much as any.
 */
export type Job = /** Seen what a bent line does. */ 'chalk' | /** Put words in his mouth. */ 'air' | /** Came back and found it raided. */ 'raid' | /** Pip, out of the van. */ 'van' | /** Found the room behind the screen. */ 'desk' | /** Settlers, home again, by tram. */ 'train' | /** The Mile, with the curtains drawn. */ 'curtain' | /** Everybody knows where they stand. */ 'eve' | /** Paid what it costs to come over. */ 'over';
export interface Tale {
  /** 0 never heard of them, 1 was given a reel of thread, 2 gave it back. */ seen: 0 | 1 | 2; /** Furthest chapter. */ ch: number; did: Job[]; /** Whom they have sat down with. */ met: string[];
  /** Lines bent, by ward. */ chalk: Partial<Record<WardId, number>>; /** What he was made to read out, a number to each gap. */ air: number[];
  /** What became of the man who filed them. */ nibb: '' | 'kept' | 'sent'; /** Who was brought home: everybody, or those who wanted it. */ train: '' | 'all' | 'some';
  /** Came from his side, and what that cost. */ turned: number; /** Who opens what on the day. */ first: string;
  /** After it is over: what has been done, what was promised in the election, and who won it. */ aft: string[]; vow: number[]; mayor: string; /** The chair was sat in, and given back. */ back: boolean;
}
export const freshTale = (): Tale => ({ seen: 0, ch: 0, did: [], met: [], chalk: {}, air: [], nibb: '', train: '', turned: 0, first: '', aft: [], vow: [], mayor: '', back: false });
const JOBS: readonly Job[] = ['chalk', 'air', 'raid', 'van', 'desk', 'train', 'curtain', 'eve', 'over'];
/** Mended where it lies. */
export function mendTale(x: Tale): Tale {
  const words = (v: unknown, n: number) => (Array.isArray(v) ? [...new Set(v.filter((q): q is string => typeof q === 'string' && q.length > 0 && q.length < 24))].slice(-n) : []), num = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(0, v))) : 0), nums = (v: unknown, n: number, hi: number) => (Array.isArray(v) ? v.slice(0, n).map((q) => num(q, hi)) : []);
  x.seen = num(x.seen, 2) as Tale['seen']; x.ch = num(x.ch, LAST); x.did = words(x.did, 20).filter((j): j is Job => (JOBS as readonly string[]).includes(j)); x.met = words(x.met, 24); x.aft = words(x.aft, 30); x.air = nums(x.air, 4, 2); x.vow = nums(x.vow, 3, 2);
  const c = (typeof x.chalk === 'object' && x.chalk && !Array.isArray(x.chalk) ? x.chalk : {}) as Record<string, unknown>; x.chalk = {}; for (const w of WARD_IDS) if (num(c[w], 999)) x.chalk[w] = num(c[w], 999);
  x.nibb = x.nibb === 'kept' || x.nibb === 'sent' ? x.nibb : ''; x.train = x.train === 'all' || x.train === 'some' ? x.train : ''; x.turned = num(x.turned, 2); x.first = typeof x.first === 'string' && FIRST.some((f) => f.id === x.first) ? x.first : ''; x.mayor = typeof x.mayor === 'string' ? x.mayor.slice(0, 16) : ''; x.back = x.back === true; return x;
}

/** What the rules want to know about the city. `Reign` has all of it. */
export interface City { side: 'none' | 'rising' | 'regime'; end: string | null; grip(w: WardId): number; did(k: string): number; moon(i: number): number }
export const LAST = 7, NEED = { loose: 6, /** Without a moon out of the way it takes this many. */ alone: 9, weight: 5 } as const;
export const CHAPTERS: readonly { name: string; sub: string }[] = [
  { name: 'A reel of thread', sub: 'Somebody has given you something to hold' },
  { name: 'Fray, Curtains', sub: 'Six people and a kettle' },
  { name: 'A draught', sub: 'He has noticed that there is one' },
  { name: 'Room forty-one', sub: 'They came at six in the morning' },
  { name: 'Behind his face', sub: 'The one place where nobody looks' },
  { name: 'The night before', sub: 'Everybody has come' },
  { name: 'The day', sub: 'Up the Straight Mile, and not in rows' },
  { name: 'The morning after', sub: 'Now somebody has to do the washing up' },
];
export const has = (t: Tale, j: Job) => t.did.includes(j);
export const loose = (c: City): WardId[] => WARD_IDS.filter((w) => c.grip(w) < 25);
export const moonsOut = (c: City) => [0, 1, 2].filter((i) => c.moon(i) !== 0).length;
const RISING = DEEDS.filter((d) => d.side === 'rising');
/** How much has been done altogether: one for each sort of deed, one for each ward that is rid of him, and something for lines. */
export function weight(c: City, t: Tale): number { let n = 0; for (const d of RISING) if (c.did(d.key)) n++; const lines = Object.values(t.chalk).reduce((a, b) => a + (b ?? 0), 0); return n + loose(c).length + moonsOut(c) + Math.min(4, lines) + ['air', 'van', 'train', 'curtain'].filter((j) => has(t, j as Job)).length; }
/** Whether enough of the city would come. */
export const ready = (c: City) => { const n = loose(c).length; return (n >= NEED.loose && moonsOut(c) > 0) || n >= NEED.alone; };

/** Which chapter it is. Never goes back: what people have been through they have been through. */
export function chapterOf(c: City, t: Tale): number {
  if (c.end) return LAST; if (c.side !== 'rising') return t.ch && t.ch < LAST ? t.ch : 0; const w = weight(c, t);
  /** What each of them waits for, by its number. Whoever has once been to the night before does not have to count wards again. */
  const past = [true, w >= 1, has(t, 'air') && w >= NEED.weight, has(t, 'van'), has(t, 'desk') && (has(t, 'train') || has(t, 'curtain')) && ready(c), has(t, 'eve')]; let m = t.ch >= LAST ? 0 : t.ch; while (m < 6 && past[m]) m++; return m;
}

/** Where a next thing is. `scene` is one of ours: game/capital/rising knows at which crossing. */
export type Where = { plot: string } | { scene: 'air' | 'van' | 'train' | 'screen' } | { chalk: WardId } | { moon: 0 | 1 | 2 } | { soap: number } | { gate: number };
export interface Next { title: string; step: string; at: Where | null; /** Done by this, for a test and for the map. */ key: string }

/** What would do most good in the wards, going by how near each is to being rid of him: a deed not done yet, or, when there is none, a line to bend. */
export function errand(c: City, here: WardId | null = null): { ward: WardId; deed: Deed | null } | null {
  let best: { ward: WardId; deed: Deed | null } | null = null, bs = 1e9;
  for (const w of WARD_IDS) { const g = c.grip(w); if (g < 25) continue; const L = (WARDS[w].deeds ?? []).filter((d) => d.side === 'rising' && !c.did(d.key)).sort((a, b) => a.sway - b.sway), can = L.reduce((n, d) => n - d.sway, 0), left = Math.max(0, g - 25 - can), s = left * 2 + (g - 25) * 0.4 + (L.length ? 0 : 30) - (w === here ? 12 : 0); if (s < bs) { bs = s; best = { ward: w, deed: L[0] ?? null }; } }
  return best;
}
/** The three ways to begin on a moon, the one that only takes talking first. */
const SKY: readonly [0 | 1 | 2, string][] = [[2, 'moons.straight'], [1, 'moons.level'], [0, 'moons.fitting']];
const NAMES = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'];
export const count = (n: number) => NAMES[n] ?? String(n);

/** The one next thing. Null only when there is no story to tell: nobody has asked, one said no, or one is on his side. */
export function nextOf(c: City, t: Tale, here: WardId | null = null): Next | null {
  if (c.end) return after(c, t); if (c.side !== 'rising') return t.seen === 1 && c.side === 'none' ? { title: CHAPTERS[0]!.name, step: 'The label on the reel says: Fray, Curtains, the Arcades. Take it there', at: { plot: 'curtains' }, key: 'join' } : null;
  const ch = chapterOf(c, t), T = CHAPTERS[ch]!.name, n = loose(c).length, go = (step: string, at: Where | null, key: string): Next => ({ title: T, step, at, key });
  const ward = (): Next => { const e = errand(c, here); if (!e) return go('There is not a ward left that is afraid of him', { plot: 'throne' }, 'none'); const N = WARDS[e.ward].name; return e.deed ? go(`${ch >= 4 ? (ready(c) ? '' : `${n ? cap(count(n)) : 'No'} ${n === 1 ? 'ward is' : 'wards are'} free of him. It takes ${moonsOut(c) ? 'six' : 'nine, or six and a moon'}. `) : ''}${N}: ${low(e.deed.name)}. ${e.deed.todo}`, { plot: e.deed.plot }, e.deed.key) : go(`${N}: bend the white line at the crossing, three times, while the wardens look the other way`, { chalk: e.ward }, `chalk:${e.ward}`); };
  // The chalk is what he hands out, so the chalk is what comes next: in the ward one is in, if it is still his.
  if (ch === 1) { if (!t.met.includes('bram')) return go('Talk to Bram Hoist, behind the curtain at Fray’s. He has something small to begin with', { plot: 'curtains' }, 'bram'); const w = [here, 'arcades' as const, errand(c)?.ward].find((q) => q && c.grip(q) >= 25); return w ? go(`${WARDS[w].name}: bend the white line at the crossing. Hold E at the line while no warden is looking`, { chalk: w }, `chalk:${w}`) : ward(); }
  if (ch === 2) return !has(t, 'air') ? go('The Voice: meet Juno Tack at the foot of Relay Four, and put some words in his mouth', { scene: 'air' }, 'air') : ward();
  if (ch === 3) return !has(t, 'raid') ? go('Nobody answers at Fray’s. Go and see why', { plot: 'curtains' }, 'raid') : go('The Garrison: Pip is in the grey van at the checkpoint. Get the back of it open', { scene: 'van' }, 'van');
  if (ch === 4) {
    if (!has(t, 'desk')) return go('The Straight Mile: knock at the back of the big screen, where Pip said', { scene: 'screen' }, 'desk');
    if (!has(t, 'train') && !has(t, 'curtain')) return here === 'palace' ? go('The Court of Attention: ride the cleaners’ cradle up the left-hand pylon, and draw the curtains on him', { plot: 'court' }, 'curtain') : go('The Launch Fields: meet Tam Wend under the line, and bring a tram full of settlers home', { scene: 'train' }, 'train');
    if (n >= NEED.loose && !moonsOut(c)) { const s = SKY.find(([i]) => !c.moon(i))!, d = DEEDS.find((q) => q.key === s[1])!; return go(`Something has to be done about one of the moons, or the whole street will be looking up. ${d.name}: ${low(d.todo.replace(/\.$/, ''))}. It is on your Places list, under Venar Prime`, { moon: s[0] }, d.key); }
    return ward();
  }
  if (ch === 5) return go('Go to the room behind the screen on the Straight Mile. Everybody is there', { scene: 'screen' }, 'eve');
  return go('The foot of the Plumb Line. They are all on their way there', { plot: 'throne' }, 'coup');
}
const low = (s: string) => s[0]!.toLowerCase() + s.slice(1), cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** What is left to do once it is over, which is most of it. */
function after(c: City, t: Tale): Next | null {
  const T = CHAPTERS[LAST]!.name, did = (k: string) => t.aft.includes(k);
  if (c.end === 'usurped') return { title: 'The chair', step: 'Odile Fray would like a word with you, at the curtain shop. She has not knelt', at: { plot: 'curtains' }, key: 'back' };
  if (c.end !== 'free') return null;
  if (!did('morning')) return { title: T, step: 'Go to Fray’s. Somebody has to decide something, and nobody will sit down', at: { plot: 'curtains' }, key: 'morning' };
  for (let i = 0; i < GATES.length; i++) if (!did(`gate${i}`)) return { title: 'Nobody has told them', step: `${WARDS[GATES[i]!.ward].name}: there is still somebody at a barrier, asking for papers. Tell them that it is over`, at: { gate: i }, key: `gate${i}` };
  for (let i = 0; i < SOAP.length; i++) if (t.vow[i] === undefined) return { title: 'The election', step: `${WARDS[SOAP[i]!.ward].name}: stand on the box at the crossing and promise them something`, at: { soap: i }, key: `soap${i}` };
  if (!t.mayor) return { title: 'The election', step: 'The box is at Fray’s, and so is the soup. Go and vote', at: { plot: 'curtains' }, key: 'vote' };
  return null;
}
/** Barriers that were still down the next morning, and who was at them. */
export const GATES: readonly { ward: WardId; who: string; line: string; say: readonly [string, string, string]; back: readonly [string, string, string] }[] = [
  { ward: 'garrison', who: 'Warden Obadiah Crimp', line: 'Papers. ...I have been on since Tuesday. Nobody came to relieve me. Is it always this quiet?', say: ['It is over. He has gone', 'Lift it, and see what happens', 'I have brought you a sandwich'], back: ['Gone where? He was so... UP. Who do I report to, that I have been told that there is nobody to report to?', 'If I lift it, they will come through. ...They are coming through. They are saying good morning. Is that what it is for?', 'For me? With the crusts ON? I was told that there was a shortage of... Right. That is it. That is me finished. Up she goes.'] },
  { ward: 'launch', who: 'Clerk Ambrosine Tully', line: 'Next! Destination? You want to go HOME? There is not a form for that. Nobody has ever gone in that direction.', say: ['Then tear one in half', 'There are eleven thousand people behind me', 'Which way is home for you?'], back: ['In HALF? Across, or... Oh, that makes a lovely noise. May I do another?', 'So there are. I had my eyes on the desk. I have had my eyes on the desk for six years. Hello! HELLO! It is that way! Mind the step!', 'The Bend. It is four stops. I have sent nine hundred families past it. ...Would you hold this barrier? I shall not be long. I may be quite long.'] },
  { ward: 'folk3', who: 'Under-Warden Basil Strake', line: 'This is a one-way street. It says so. I made the sign. Everybody has been going round for a year, and it is eleven minutes.', say: ['Turn the sign round', 'Walk it the wrong way with me', 'Why one way?'], back: ['But then it would... they would all... It would say the OTHER thing. Ha! Take that end.', 'The wrong... with my own feet? Hold my arm. Oh. Oh, there is a shop. I never knew that there was a shop.', 'I asked that. I was told that two ways is an argument. I think that I should like an argument. I have not had one since I was married.'] },
];
/** The three boxes, and what can be promised off each. */
export const SOAP: readonly { ward: WardId; line: string; vow: readonly [string, string, string]; heard: readonly [string, string, string] }[] = [
  { ward: 'stacks', line: 'They have stopped. About sixty of them have stopped, and somebody has held up a small child so that it can see you being nervous.', vow: ['A window for everybody', 'The four hundred empty floors', 'I promise nothing at all'], heard: ['A WINDOW! Did you hear that? What would you put in it? I would put a PLANT!', 'We went and measured. One floor each, and eleven left over to dance on!', 'At last! Somebody who means it!'] },
  { ward: 'exchange', line: 'They have stopped, because a person on a box might be something to do with money.', vow: ['Buttons are legal tender', 'The ledger stays up on the big board', 'Nobody is to be fined for a slant'], heard: ['I have a TIN of buttons! I am RICH! I am so sorry, everybody, I did not know!', 'Every line of it? Then I had better go home and put some of it back.', 'Then I shall be wearing my hat as I like it. ...There. Oh, that is better. Eleven years.'] },
  { ward: 'folk2', line: 'They have brought chairs, and an orchestra. Nobody asked for an orchestra.', vow: ['A holiday on the day he went', 'A holiday every time somebody gets lost', 'The holidays are to be longer than the speeches'], heard: ['And we do it again next year? All of it? Who plays him?', 'My uncle has been lost since MARCH! Strike up!', 'You may get down now, then! That is the nicest way that I know to say it!'] },
];
/** Who stands, what they say, and what sort of promise helps them. */
export const STAND: readonly { id: string; name: string; for: string; likes: readonly number[]; won: string }[] = [
  { id: 'odile', name: 'Odile Fray', for: 'Does not want it', likes: [1, 1, 2], won: 'I said that I did not want it. Nobody listened. Well, that is the first thing that changes.' },
  { id: 'bram', name: 'Bram Hoist', for: 'Lifts', likes: [0, 0, 0], won: 'Right. Which of them is stuck? All of them? Good. Pass me that.' },
  { id: 'juno', name: 'Juno Tack', for: 'Is not reading from anything', likes: [0, 1, 0], won: 'I had a speech! I have LOST the speech! Oh, this is so much better than the speech!' },
  { id: 'plank', name: 'Hester Plank', for: 'One year, then home', likes: [2, 2, 2], won: 'One year. I have set a clock. When it rings I am to be taken out by the arms, and I shall thank whoever does it.' },
  { id: 'nobody', name: 'Nobody', for: 'On the paper by a clerk’s mistake', likes: [2, 1, 1], won: 'Nobody has won. Nobody will lead us. It is the best result that there has ever been, and it was a misprint.' },
];
/** Votes, out of a hundred. Everybody gets some: it is that sort of city. */
export function poll(vow: readonly number[], mine: string, seed = 7): { id: string; n: number }[] {
  const raw = STAND.map((s, i) => 10 + ((seed * 31 + i * 17) % 7) + s.likes.reduce((n, l, j) => n + (vow[j] === l ? 11 : 0), 0) + (s.id === mine ? 9 : 0)), all = raw.reduce((a, b) => a + b, 0), out = STAND.map((s, i) => ({ id: s.id, n: Math.round((raw[i]! / all) * 100) })); return out.sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
}
/** Which of them goes first on the day, and what that is good for. */
export const FIRST: readonly { id: string; label: string; note: string }[] = [
  { id: 'plank', label: 'Hester Plank goes first', note: 'She has walked that step, and they know her' }, { id: 'tam', label: 'Tam Wend’s trams go first', note: 'More people, and sooner' }, { id: 'juno', label: 'Juno Tack goes first', note: 'So that the whole planet can see it' },
];
