import { Rng, hash32 } from '../../../core/rng';
import type { Culture } from '../../../universe/culture';
import type { Herd } from '../../../render/steads/village-beasts';
import type { Soul } from '../../places/open';
import { Folk, type Day, type Haunt, type Villager } from '../folk';
import type { Slot } from './place';

/** Who lives in a village, whom they belong to, and what they have against each other. */

export type Trade = 'innkeeper' | 'merchant' | 'smith' | 'baker' | 'weaver' | 'carpenter' | 'herder' | 'grower' | 'fisher' | 'maker' | 'player' | 'minder' | 'elder' | 'child' | 'teacher';
const TITLE: Record<Trade, string> = { innkeeper: 'Keeps the inn', merchant: 'Keeps the stall', smith: 'Smith', baker: 'Baker', weaver: 'Weaver', carpenter: 'Carpenter', herder: 'Herder', grower: 'Grower', fisher: 'Fisher', maker: 'Maker', player: 'Musician', minder: 'Keeps the lamps', elder: 'Retired', child: 'Child', teacher: 'Teacher' };
export interface Person extends Villager { i: number; kind: Trade; title: string; family: string; house: number; child: boolean; elder: boolean; kin: { who: number; what: string }[]; mood: number; rival: number | null }
type Act = NonNullable<Soul['act']>;
const both = (A: Float32Array, o: number, a: readonly [number, number, number], b: readonly [number, number, number]) => { A[o] = a[0]; A[o + 1] = a[1]; A[o + 2] = a[2]; A[o + 3] = 1; A[o + 4] = b[0]; A[o + 5] = b[1]; A[o + 6] = b[2]; A[o + 7] = 1; };
/** What a trade looks like from across the square. */
export const ACTS: Record<string, Act> = {
  hammer(A, o, t) { const k = (t * 1.3) % 1, up = k < 0.6 ? Math.sin(k / 0.6 * 1.57) : 1 - (k - 0.6) / 0.12; both(A, o, [0.16, 0.95 + 0.75 * Math.max(0, up), -0.5], [-0.14, 0.96, -0.48]); A[o + 9] = 0.14; },
  saw(A, o, t) { const q = Math.sin(t * 4.2) * 0.2; both(A, o, [0.14, 0.95 - q * 0.4, -0.45 - q], [-0.2, 0.95, -0.5]); A[o + 9] = 0.3; },
  weave(A, o, t) { const q = Math.sin(t * 1.6) * 0.35; both(A, o, [0.15 + q, 1.05, -0.45], [-0.15 + q, 1.05, -0.45]); A[o + 8] = 3; },
  knead(A, o, t) { const q = Math.sin(t * 3) * 0.1; both(A, o, [0.14, 0.95 - Math.abs(q), -0.42 - q], [-0.14, 0.95 - Math.abs(q), -0.42 - q]); A[o + 9] = 0.25; },
  hoe(A, o, t) { const k = Math.sin(t * 2.1); both(A, o, [0.12, 0.85 + 0.35 * k, -0.5], [-0.05, 1.0 + 0.25 * k, -0.3]); A[o + 9] = 0.35 - 0.12 * k; },
  fish(A, o, t) { const q = Math.sin(t * 0.7) * 0.04; both(A, o, [0.12, 1.05 + q, -0.45], [-0.08, 0.95 + q, -0.28]); },
  play(A, o, t) { const q = Math.sin(t * 8) * 0.07; both(A, o, [0.12 + q, 1.02, -0.3], [-0.25, 1.2 + q * 0.5, -0.34]); A[o + 11] = 0; A[o + 9] = 0.06 * Math.sin(t * 4); },
  playsit(A, o, t) { ACTS.play!(A, o, t, null as never); A[o + 8] = 3; },
  sweep(A, o, t) { const q = Math.sin(t * 2.4) * 0.3; both(A, o, [0.1 + q, 0.85, -0.45], [-0.02 + q * 0.5, 1.15, -0.3]); A[o + 10] = q * 0.5; },
  pour(A, o, t) { const q = Math.sin(t * 0.9); both(A, o, [0.18, 1.12 + 0.06 * q, -0.4], [-0.15, 1.08, -0.42]); },
  drink(A, o, t) { const k = Math.max(0, Math.sin(t * 0.5)) ** 6; both(A, o, [0.14, 0.85 + 0.62 * k, -0.35 + 0.15 * k], [-0.2, 0.8, -0.3]); A[o + 8] = 3; },
  dance(A, o, t, s) { const q = Math.sin(t * 4.6 + s.seed); both(A, o, [0.4, 1.5 + 0.35 * q, -0.2], [-0.4, 1.5 - 0.35 * q, -0.2]); A[o + 10] = 0.35 * q; A[o + 8] = 0.15 + 0.12 * Math.abs(q); },
  clap(A, o, t) { const q = 0.06 + 0.12 * Math.abs(Math.sin(t * 4.6)); both(A, o, [q, 1.25, -0.38], [-q, 1.25, -0.38]); },
  talk(A, o, t, s) { const k = Math.sin(t * 1.1 + s.seed); if (k > 0) both(A, o, [0.28, 1.1 + 0.2 * k, -0.35], [-0.24, 0.9, -0.15]); A[o + 10] = 0.1 * Math.sin(t * 0.6 + s.seed); },
  listen(A, o) { A[o + 8] = 2; },
  hide(A, o) { A[o + 8] = 1.1; both(A, o, [0.1, 0.9, -0.2], [-0.1, 0.9, -0.2]); A[o + 9] = 0.3; },
  jump(A, o, t, s) { const q = Math.abs(Math.sin(t * 5 + s.seed)); both(A, o, [0.35, 1.2 + 0.7 * q, -0.1], [-0.35, 1.2 + 0.7 * q, -0.1]); A[o + 8] = 0.35 * (1 - q); },
};
const TIFF: readonly (readonly [string, string, string])[] = [ // What about, what one of them says, what the other says.
  ['a borrowed ladder', 'I lent them a ladder. Nine rungs. It came back with eight and no word said.', 'That ladder had eight rungs when I got it. I have said so for six years.'], ['a wedding cake', 'They told everybody my cake was dry. At my own sister’s wedding.', 'I said it was high. High! The cake was high!'],
  ['a fence', 'That fence walks. Every winter it is a foot nearer my beans.', 'The fence is where it was. It is the beans that have grown.'], ['a song', 'They sing the third verse wrong. On purpose. At me.', 'There is no right third verse. My mother wrote the thing.'], ['a hat', 'I know my own hat when I see it on somebody.', 'I found it on the road. If it was loved it would not have been on the road.'], ['a goose', 'They ate my goose.', 'It came into the kitchen, and it was not invited, and it was winter.'],
];
export const tiff = (n: number) => TIFF[n % TIFF.length]!;
const WAYS_OF = ['cheerful', 'tired', 'proud', 'worried', 'curious', 'grand', 'shy', 'blunt'] as const;
const HOW: Record<(typeof WAYS_OF)[number], readonly string[]> = {
  cheerful: ['Never better. I was worse yesterday, and yesterday was lovely.', 'Everything hurts a little and the sun is out. I’ll take it.'], tired: ['Ask me after a sleep. Any sleep. Anybody’s.', 'I sat down an hour ago. I am still sitting down in my heart.'], proud: ['Look at that. All that. I did that. Well, the near half.', 'People come a long way to see how I do it. You did, for one.'], worried: ['It’s too quiet. When it’s quiet I count things.', 'Fine. Why, did somebody say something?'],
  curious: ['Is it true you can see us from up there? What are we like?', 'What do you eat? Do you eat? You don’t have to say.'], grand: ['One endures. One has staff, or one would, if anybody applied.', 'You find me at leisure. It took all morning to arrange.'], shy: ['Oh. Me? Fine. Thank you. Was that right?', 'I had something good to say, and now you are here.'], blunt: ['Busy.', 'Same as yesterday. You weren’t here. It was the same.'],
};
const JOB: Record<Trade, readonly string[]> = {
  innkeeper: ['Forty years of soup. People think it is the soup they come for. It is the chair.', 'I know who owes whom in this village, and I have never said. I have only looked.'], merchant: ['I buy it there and sell it here. Some people think there is a trick to it. Walking, mostly.', 'If it’s on the stall, it’s for sale. If it’s behind the stall, it’s my lunch.'], smith: ['Hinges. Everybody wants swords in the songs, and hinges on a weekday.', 'Hot metal doesn’t lie to you. It is why I have so few friends and ten fingers.'], baker: ['Up before the birds. I have seen what birds look like before they are ready.', 'The first loaf is always for the house. Then it’s for anybody.'],
  weaver: ['There is a mistake in every blanket I make. It lets the cold find its way out again.', 'Red on the left, blue on the right. Get it wrong, and somebody’s grandmother cries.'], carpenter: ['Measure twice. Then ask why it’s short anyway.', 'Every door here is mine. Listen to them shut. That’s music, that is.'], herder: ['They know their names. They don’t come to them, but they know.', 'A {beast} has one idea a day. You have to be there when it arrives.'], grower: ['{Staple}. Good year. Don’t tell it, it’ll stop trying.', 'You put it in the ground and then you worry. That’s all there is to it.'],
  fisher: ['They were biting yesterday. They’re always biting yesterday.', 'It’s not about the fish. Until supper, and then it is.'], maker: ['{Craft}. My mother did it, and hers. I wanted to be a dancer.', 'Pick one up. Go on. It wants to be held, or what’s it for?'], player: ['Everybody owns a {music}. That’s why they need me to come round and stop them.', 'I know two hundred songs. They always ask for the same one.'], minder: ['I light them, and in the morning I put them out. Somebody has to be the one who does.', '{Minder} sees to the sun. The rest is me and a ladder.'],
  elder: ['I used to be in charge of the well. It was the same well. People forget that.', 'I’ve buried two husbands and a pig. I think about the pig.'], child: ['I’m six. I’ve been six for ages.', 'Do you have a laser? Can I see it? Can I have it?'], teacher: ['They ask why all day, and then at twelve they stop. I am trying to find out why.', 'I teach them their letters, and they teach me what they found in a ditch.'],
};
/** Words put into whatever is said here. */
export const fill = (s: string, C: Culture, H: Herd) => s.replace(/\{(\w+)\}/g, (_x, k: string) => { const w = ({ staple: C.staple.name, craft: C.craft.name, music: C.music, minder: C.minder.name, beast: H.one, beasts: H.many, feast: C.feast.name, home: C.home, oath: C.oath, game: C.game.name } as Record<string, string>)[k.toLowerCase()] ?? k; return /[A-Z]/.test(k[0]!) ? w[0]!.toUpperCase() + w.slice(1) : w; });

export class Cast {
  readonly all: Person[] = [];
  constructor(readonly folk: Folk, readonly seed: number, readonly C: Culture, readonly H: Herd, private o: { people: Parameters<Folk['join']>[2]; slots(n: string): readonly Slot[]; houses: readonly { front: { x: number; y?: number; z: number }; use: string; n: number }[]; mid: Slot; midR: number; ground(x: number, z: number): number; many: number }) { this.fill(); }
  private fill() {
    const { slots, houses, mid, midR, people } = this.o, r = new Rng(hash32(this.seed, 0xca57)), used: Record<string, number> = {}, take = (n: string): Slot | null => { const l = slots(n), i = used[n] ?? 0; if (i >= l.length) return null; used[n] = i + 1; return l[i]!; }, at = (s: Slot, pose?: Soul['pose'], act?: string): Haunt => ({ x: s.x, y: s.y, z: s.z, r: s.r, pose, act: act ? ACTS[act] : undefined });
    const ring = (i: number, n: number, q = midR * 0.55, act?: string): Haunt => { const a = (i / n) * 6.2832 + 0.4, x = mid.x + Math.sin(a) * q, z = mid.z + Math.cos(a) * q; return { x, y: this.level(x, z), z, r: a + Math.PI, act: act ? ACTS[act] : undefined }; };
    const plain = houses.filter((h) => h.use === 'house'), open = houses.find((h) => h.use === 'home')!, inside = (h: { front: { x: number; y?: number; z: number } }): Haunt => ({ x: h.front.x, y: h.front.y ?? this.o.ground(h.front.x, h.front.z), z: h.front.z, in: true }), seats = (): Haunt => { const s = take('seat'); if (s) return at(s, 'chair', 'drink'); const b = take('sit'); if (b) return at(b, 'chair'); const g = take('gossip'); return g ? at(g, 'stand', 'talk') : ring(r.int(0, 11), 12, midR * r.range(0.4, 0.8), 'talk'); };
    const households: { h: (typeof houses)[number]; family: string; trades: Trade[] }[] = [], names = ['innkeeper', 'merchant', 'smith', 'baker', 'weaver', 'herder', 'carpenter', 'player', 'minder', 'maker', 'grower', slots('angler').length ? 'fisher' : 'grower', 'teacher', 'grower', 'elder'] as Trade[], fams = r.int(0, 999), FAM = ['Ashdown', 'Pell', 'Tarrow', 'Copperwell', 'Mudge', 'Halloran', 'Quill', 'Ostrey', 'Bracken', 'Thimble', 'Varrow', 'Kettlewick', 'Loam', 'Underhay', 'Sedge', 'Marrable'];
    // The open house has a whole family in it: two who work, two children and somebody's mother.
    households.push({ h: open, family: FAM[fams % 16]!, trades: ['baker', 'weaver', 'child', 'child', 'elder'] }); const rest = names.filter((t) => t !== 'baker' && t !== 'weaver' && t !== 'elder'); let k = 0; while (rest.length) { const two = rest.length > 1 && r.chance(0.55), h = plain[k % Math.max(1, plain.length)] ?? open; households.push({ h, family: FAM[(fams + ++k * 7) % 16]!, trades: [...rest.splice(0, two ? 2 : 1), ...(r.chance(0.5) || k < 3 ? ['child' as Trade] : []), ...(k === 5 ? ['elder' as Trade] : [])] }); }
    for (const q of households) for (const kind of q.trades) {
      if (this.all.length >= this.o.many) break; const i = this.all.length, child = kind === 'child', lives = q.h === open, bed = lives ? take(child ? 'kidbed' : 'bed') : null, home: Haunt = bed ? { ...at(bed, 'lie'), r: bed.r + Math.PI } : inside(q.h), up = child ? r.range(6.6, 7.4) : kind === 'baker' ? 4.6 : kind === 'innkeeper' ? 6 : r.range(5.4, 7), late = child ? r.range(19.6, 20.6) : kind === 'innkeeper' ? 24.5 : kind === 'player' ? 23.8 : r.range(21.2, 23.6);
      const W = (n: string, pose: Soul['pose'], act?: string): Haunt => { const s = take(n); return s ? at(s, pose, act) : ring(i, 15, midR * 0.8, 'talk'); }, work: Haunt = kind === 'innkeeper' ? W('innkeeper', 'stand', 'pour') : kind === 'merchant' ? W('merchant', 'stand') : kind === 'smith' ? W('smith', 'work', 'hammer') : kind === 'baker' ? W('baker', 'work', 'knead') : kind === 'weaver' ? W('weaver', 'chair', 'weave') : kind === 'carpenter' ? W('carpenter', 'work', 'saw') : kind === 'herder' ? W('herd', 'stand') : kind === 'grower' ? W('field', 'work', 'hoe') : kind === 'fisher' ? W('angler', 'stand', 'fish') : kind === 'maker' ? W('maker', 'work', 'knead') : kind === 'player' ? W('shopper', 'stand', 'play') : kind === 'minder' ? ring(3, 11, midR * 0.9, 'sweep') : kind === 'elder' ? W('sit', 'chair') : kind === 'teacher' ? ring(0, 12, midR * 0.5, 'talk') : { ...ring(i, 9, midR * 0.3 + (i % 3) * 0.5), act: ACTS.listen };
      const eve: Haunt = kind === 'innkeeper' ? work : kind === 'player' ? W(slots('band').length ? 'band' : 'music', 'chair', 'playsit') : child ? ring(i, 7, midR * 0.45, 'jump') : seats(), noon: Haunt = kind === 'innkeeper' || kind === 'merchant' ? work : child ? ring(i + 2, 7, midR * 0.6, 'jump') : r.chance(0.5) && !['minder', 'fisher'].includes(kind) ? work : ring(r.int(0, 9), 10, midR * 0.7, 'talk');
      const plan: Day['plan'] = child ? [{ from: up + 0.6, at: { ...work } }, { from: 11.5, at: noon }, { from: 14.5, at: { ...ring(i + 4, 7, midR * 0.8, 'jump') } }, { from: 17.5, at: eve }] : [{ from: up + 0.4, at: work }, { from: 12, at: noon }, { from: 13.2, at: work }, { from: kind === 'innkeeper' ? 17 : r.range(16.8, 18.2), at: eve }];
      const v = this.folk.join({ home, work, eve, up, bed: late % 24, plan }, TITLE[kind], people, { child, spared: child, ...(kind === 'elder' ? { pace: 0.8 } : {}) }) as Person; Object.assign(v, { i, kind, title: TITLE[kind], family: q.family, house: q.h.n, child, elder: kind === 'elder', kin: [], mood: r.int(0, WAYS_OF.length - 1), rival: null }); this.all.push(v);
    }
    for (const p of this.all) for (const q of this.all) if (p !== q && p.family === q.family && p.house === q.house) p.kin.push({ who: q.i, what: q.child ? (p.child ? 'my other half' : p.elder ? 'my grandchild' : 'mine, when they behave') : q.elder ? (p.child ? 'my gran' : 'family, and never lets me forget it') : p.child ? 'my mum or my dad, depending who’s asking' : p.elder ? 'my eldest' : 'whom I married' });
    const grown = this.all.filter((p) => !p.child && p.kind !== 'innkeeper' && p.kind !== 'merchant'); for (let i = 0; i < 2; i++) { const a = r.pick(grown.filter((p) => p.rival === null)), b = r.pick(grown.filter((p) => p !== a && p.rival === null && p.family !== a.family)); if (a && b) { a.rival = b.i; b.rival = a.i; } }
  }
  private level(x: number, z: number) { return this.o.mid.y - this.o.ground(x, z) > 0.4 ? this.o.mid.y : this.o.ground(x, z); }
  find(kind: Trade, n = 0) { return this.all.filter((p) => p.kind === kind)[n] ?? null; }
  /** What the matter is between somebody and their rival, as they tell it. */
  matter(p: Person) { if (p.rival === null) return null; const lo = Math.min(p.i, p.rival), t = tiff(hash32(this.seed, lo, 0x71f)); return { what: t[0], says: p.i === lo ? t[1] : t[2] }; }
  how(p: Person, n: number) { const l = HOW[WAYS_OF[p.mood]!]; return l[n % l.length]!; }
  job(p: Person, n: number) { const l = JOB[p.kind]; return fill(l[n % l.length]!, this.C, this.H); }
  about(p: Person, n: number) { const C = this.C, l = [C.tale, `We say: ${C.saying[n % C.saying.length]}`, C.manner, `${C.staple.name[0]!.toUpperCase()}${C.staple.name.slice(1)}. That is ${C.staple.what}. Everything here rests on it, and half of it smells of it.`, `${C.minder.name}? ${C.minder.what[0]!.toUpperCase()}${C.minder.what.slice(1)}.`, `You should eat ${C.dishes[1]!.name}. It is ${C.dishes[1]!.what}.`, `${C.feast.name}. ${C.feast.what}`]; return l[(n + p.i) % l.length]!; }
}
