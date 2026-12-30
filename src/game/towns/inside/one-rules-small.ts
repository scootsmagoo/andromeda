import { Rng, hash32 } from '../../../core/rng';
import type { PeopleId } from '../../../universe/peoples';

/** The sums behind what there is to do in the lesser buildings, as one-rules.ts has them for the great ones. */

// ---- Harbour
export const KNOCKS = 4;
export interface Hunt { /** Colour of each of nine boxes, 0 to 2, in rows of three from the far end. */ hues: number[]; /** Which has a room behind its back wall. */ hollow: number; /** What colour it is not, and which row it is not in. */ notHue: number; notRow: number }
/** Nine boxes, one of them hollow. With both things one can be told there are never more left than one has knocks for. */
export function hunt(seed: number, n: number): Hunt {
  const r = new Rng(hash32(seed, n, 0xb0c5)), hollow = r.int(0, 8), hues = hueing(seed), row = Math.floor(hollow / 3), hue = hues[hollow]!; return { hues, hollow, notHue: (hue + r.int(1, 2)) % 3, notRow: (row + r.int(1, 2)) % 3 };
}
/** Every colour once in every row, however they were stacked. */
export const hueing = (seed: number) => { const k = hash32(seed, 0x4e5), s = 1 + ((k >>> 4) & 1); return Array.from({ length: 9 }, (_, i) => ((i % 3) + Math.floor(i / 3) * s + k % 3) % 3); };
export const huntPay = (before: number) => [120, 90, 70][Math.min(2, before)]!;

// ---- Bazaar
export type Call = 'under' | 'seven' | 'over';
/** What a credit brings. The house keeps one in twelve, whichever way it is played. */
export const DICE: Record<Call, number> = { under: 2.2, seven: 5.5, over: 2.2 };
export const cast = (seed: number, n: number): [number, number] => { const r = new Rng(hash32(seed, n, 0xd1ce)); return [r.int(1, 6), r.int(1, 6)]; };
export const called = (a: number, b: number): Call => (a + b < 7 ? 'under' : a + b > 7 ? 'over' : 'seven');

// ---- Forge
/** What five bells should sound, big to small, and the one that does not. Half a tone is plain enough to hear, and it beats against itself besides. */
export const PEAL = [48, 52, 55, 60, 64] as const;
export const sour = (seed: number, n: number) => hash32(seed, n, 0xbe11) % PEAL.length;
export const RING = ['It rings long and even.', 'It swells and fades, swells and fades, as if two bells were arguing in there.'] as const;
/** So much of one thing for so much of another. The foundry does well out of it, and one does not have to carry the scrap. */
export const SWAPS: readonly { give: string; n: number; get: string; k: number }[] = [{ give: 'scrapmetal', n: 3, get: 'iron', k: 3 }, { give: 'scrapmetal', n: 4, get: 'titanium', k: 1 }, { give: 'iron', n: 5, get: 'titanium', k: 1 }, { give: 'wiring', n: 4, get: 'copper', k: 4 }];

// ---- Breakers
/** What can be told of a thing under a sheet by leaning on it, and what sort of thing that usually is. */
export const LUMPS = [{ table: 'crate', price: 55, feel: 'It is heavy, and something in it slides.' }, { table: 'wreck', price: 80, feel: 'It is all corners, and it smells of burnt wire.' }, { table: 'locker', price: 60, feel: 'It is light. Something in it is wrapped in something else.' }, { table: 'desk', price: 45, feel: 'It has drawers. One of them is locked.' }] as const;
export const lumps = (seed: number) => Array.from({ length: 6 }, (_, i) => LUMPS[(i + hash32(seed, 0x1ab)) % LUMPS.length]!);

// ---- Court
/** How each people likes to be met, as somebody who has had to learn it would put it; and how one does it. */
export const MANNERS: Record<PeopleId, { rule: string; act: string; right: string; wrong: string }> = {
  veshi: { rule: 'The Veshi let something small fall in water before they speak, so that the other can see the rings and is not startled. There is a bowl.', act: 'Drop a pebble in the bowl and wait for the rings', right: 'Ah. You knocked. Nobody here ever knocks. Come in, come in.', wrong: 'Oh. You gave me a start. No matter. I expect it is how it is done here.' },
  korrum: { rule: 'With a Korrum one plants both feet and says nothing until they have looked at one for as long as they need. Hurry is what falling rocks do.', act: 'Plant both feet and say nothing', right: 'Good. You stand like something that was put there on purpose. We can talk.', wrong: 'You began before I had finished looking at you. I will start again.' },
  ithiri: { rule: 'An Ithiri is greeted from where one stands. Never step closer first: where they come from, the step after that is usually air.', act: 'Bow from where you stand, and come no closer', right: 'Thank you. My feet were already counting the distance to the window.', wrong: 'Please. A little further back. A little further. There. It is not you, it is cliffs.' },
  tessar: { rule: 'A Tessar expects to hear what something cost you today, and that it was too much. To say nothing of prices is to say you have a secret.', act: 'Complain about the price of something', right: 'Robbery. I would have got it for half. Sit, sit. Tell me who sold it to you.', wrong: 'And nothing has cost you anything today? How very interesting. I shall remember that.' },
  nuumi: { rule: 'For the Nuumi, turn your lights down and speak as if somebody were asleep in the next room. They will have heard you on the stairs in any case.', act: 'Dim your lights and speak softly', right: 'How kind. You have no idea how loud everybody’s faces are.', wrong: 'Yes. Yes, good day. Forgive me, I only need to close my eyes for a moment.' },
  thessil: { rule: 'Ask a Thessil what has grown since you last met. If you have never met, ask all the same. They will have something.', act: 'Ask what has grown', right: 'A leaf. Here, behind the left ear. You are the first to ask since the spring before last.', wrong: 'Hm? Yes. Good day to you too, I should think, once it has got going.' },
  kyth: { rule: 'A Kyth is never one. Greet those who are not in the room as well, or it will be thought that you have heard bad news of them.', act: 'Greet all of them, here and at home', right: 'All here, and all well, and all of them say the same to all of yours. That was very properly done.', wrong: 'Only me? Has something happened to the others? No? You are sure?' },
  unowned: { rule: 'Give one of the Unowned your own name first, and then ask for theirs. Never ask who they belong to. It has been tried.', act: 'Give your name, and ask for theirs', right: 'I chose mine from a list of ships. Thank you for asking. People read it off the badge.', wrong: 'We have not been introduced. I have a name. It took me eleven years to be allowed one.' },
};
/** Which three have come, and three ways to greet each: the right one and two of anybody else's. */
export function legation(seed: number, all: readonly PeopleId[]): { who: PeopleId[]; ways: PeopleId[][] } { const r = new Rng(hash32(seed, 0x3e0)), l = [...all], who: PeopleId[] = []; while (who.length < 3) who.push(l.splice(r.int(0, l.length - 1), 1)[0]!); return { who, ways: who.map((w) => { const o = all.filter((q) => q !== w), out = [w]; while (out.length < 3) out.push(o.splice(r.int(0, o.length - 1), 1)[0]!); const k = r.int(0, 2); return [...out.slice(k), ...out.slice(0, k)]; }) }; }

// ---- Observatory
export interface Show { name: string; card: string; ask: string; say: readonly [string, string, string] }
/** What is on show, and what may be asked about it. The first answer is the true one. */
export const SHOWS: readonly Show[] = [
  { name: 'Orrin’s World', card: 'One day here lasts fourteen years. The people live on a road that goes round it, and walk to stay in the evening. Nobody has ever asked them to stop, because nobody has been able to keep up.', ask: 'How do the people of Orrin’s World stay in the evening?', say: ['They walk', 'They live underground', 'They pull the curtains'] },
  { name: 'The Bell', card: 'A small iron moon that was struck by another nine hundred years ago. It is still ringing. It cannot be heard, there being no air, but a hand laid on the ground there goes numb.', ask: 'Why does the Bell ring?', say: ['Something struck it', 'It is hollow, and windy', 'There is a machine in it'] },
  { name: 'Low Saffron', card: 'The clouds are sulphur and the rain is acid, and it never reaches the ground. Eleven thousand kilometres of weather, and underneath it the driest desert known.', ask: 'What is it like on the ground on Low Saffron?', say: ['Dry', 'Flooded', 'There is no ground'] },
  { name: 'Tandem', card: 'Two worlds going round each other so closely that they share one sky. From each the other covers a quarter of it. They were at war once. It stopped when somebody noticed that both sides were using the same map.', ask: 'What did both sides on Tandem turn out to share?', say: ['A map', 'A king', 'A moon'] },
  { name: 'Hallow Deep', card: 'Ocean from pole to pole, a hundred and sixty kilometres to the bottom. The lights that can be seen from orbit are not cities. They are one animal.', ask: 'What are the lights on Hallow Deep?', say: ['One animal', 'Sunken cities', 'Volcanoes'] },
  { name: 'Cinder Mary', card: 'Named after the ship that found it. The surface melts every summer and sets again every winter, so there are no old maps of it, and no wrong ones.', ask: 'Why are there no old maps of Cinder Mary?', say: ['The ground melts every summer', 'It was only found last year', 'They were stolen'] },
  { name: 'The Orphan', card: 'It has no star. It was thrown out of wherever it was born and has been falling between the suns for two billion years. It is still warm in the middle.', ask: 'What does the Orphan not have?', say: ['A star', 'A core', 'A name'] },
  { name: 'Greenmother', card: 'Forest over the whole of it, sea floor included. The Thessil say that it is one tree. They have asked it, and expect an answer within the century.', ask: 'Who says that Greenmother is a single tree?', say: ['The Thessil', 'The Korrum', 'The tree'] },
  { name: 'Old Quarrel', card: 'It has a ring because it used to have a moon. The moon came too near. Every few years a piece of it comes home, and people put out buckets.', ask: 'What was the ring of Old Quarrel?', say: ['Its moon', 'Its ocean', 'A fleet'] },
];
export const onShow = (seed: number, n: number): Show[] => { const r = new Rng(hash32(seed, 0x5405)), l = [...SHOWS]; return Array.from({ length: Math.min(n, l.length) }, () => l.splice(r.int(0, l.length - 1), 1)[0]!); };
/** Three questions, and in what order the answers are given. */
export const quiz = (seed: number, shows: readonly Show[]) => { const r = new Rng(hash32(seed, 0x9012)), l = shows.map((_, i) => i); return Array.from({ length: 3 }, () => { const show = l.splice(r.int(0, l.length - 1), 1)[0]!, k = r.int(0, 2); return { show, order: [k, (k + 1) % 3, (k + 2) % 3] }; }); };
/** What the museum gives for old things, in shares of what a counter would. */
export const OLD = ['shard', 'idol', 'keystone', 'mask', 'songbox'] as const, OLDER = 1.4;
