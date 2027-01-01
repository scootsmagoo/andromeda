import { MARVEL, MARVELS, STAGES, freshBook, mendBook, sorts, type Marvel, type MarvelBook } from '../../../universe/marvels';
import { ITEM } from '../../../universe/items';
import type { Ctx, Stead } from '../kit';

/** What somebody has seen of the great sights, over every world, and the people who keep count of such things. */
export const bookOf = (c: Ctx): MarvelBook => mendBook(c.bag<MarvelBook>('marvels', freshBook));
interface Where { c: Ctx; kind: Marvel; stead: Stead }
export function credit({ c, kind }: Where, bit: 1 | 2 | 4) {
  const B = bookOf(c); if ((B.k[kind] ?? 0) & bit) return; B.k[kind] = (B.k[kind] ?? 0) | bit; const n = sorts(B, 2), s = STAGES[B.paid];
  if (bit === 2 && s && n >= s[0]) { B.paid++; c.deals.earn(s[1]); c.pack.add(s[2], s[3]); c.say(`${n} different marvels: ${s[1]} credits and ${ITEM[s[2]]?.name ?? s[2]} ×${s[3]}`, 'From the Society of People Who Have Been There. They enclose a badge, and ask you not to wear it.'); }
  c.keep();
}
/** What is on the back. */
const CARD: Record<Marvel, string> = {
  tree: 'Dear all. We climbed for an hour and came to a branch with a house on it. We asked how far to the top. They said they had sent a boy to find out, and he has a beard now.',
  upfall: 'Dear all. Your father dropped his hat in and it went up. We have been looking at the underside of a lake since ten this morning, with his hat in it.',
  isles: 'Dear all. They are tied down. I asked what with. They said roots. I asked what happens if one lets go and nobody would look at me.',
  arch: 'Dear all. There is a river on top of a bridge and nobody can tell me who started it. I got wet from above and from underneath. Having a lovely time.',
  terraces: 'Dear all. It goes off every few seconds and you can set a watch by it. Your uncle did. He stood in the wrong place at the right time and we are waiting for him to come down.',
  hole: 'Dear all. By the time you read this I shall be on the other side of the world. By the time you have finished reading it I may be back.',
  canyon: 'Dear all. Somebody in the rock said my name. Then it said what I say about your cooking. I want you to hear that from me first.',
  splash: 'Dear all. Something hit the ground so hard that the ground went up like milk, and then it thought better of it and stayed. I am sitting in the splash. It rings.',
  carousel: 'Dear all. Got on a stone the size of our house and it went round. Got off where I got on. The best journey I ever made, and I am no further along.',
  glasswood: 'Dear all. The trees here are made of lightning. Do not worry, I am standing well back. That is not true, but do not worry.',
  icebridge: 'Dear all. There are lights in the ice and they follow you. Nobody knows what they are. They came to the edge with me and stopped, and I waved. I am not sorry I did.',
  pipes: 'Dear all. We found a stone that plays a D. Your sister stood on it for an hour and a half. The mountain joined in. She is thinking of staying.',
};
export function cardTalk(w: Where, close: () => void): { label: string; note?: string; off?: string; pick(): void }[] {
  const { c, kind } = w, B = bookOf(c);
  return [
    { label: 'Buy a postcard', note: '6 credits', off: c.deals.p.credits < 6 ? 'You need 6 credits' : undefined, pick: () => { c.deals.earn(-6); B.cards++; c.keep(); close(); c.audio.coin(); c.read(MARVEL[kind].one, `${CARD[kind]}\n\n(Somebody has written this one already. They are cheaper that way.)`); } },
    { label: 'Which others are there?', note: `${sorts(B, 2)} of ${MARVELS.length} done`, pick: () => { close(); c.audio.blip(); c.read('The great sights', MARVELS.map((k) => { const n = B.k[k] ?? 0; return n & 1 ? `${MARVEL[k].one}. ${n & 2 ? MARVEL[k].then : 'Seen'}${n & 4 ? ', and you know what it keeps to itself' : ''}.` : `${MARVEL[k].one}. Not seen yet.`; }).join('\n')); } },
  ];
}
