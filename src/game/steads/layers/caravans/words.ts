import { hash32 } from '../../../../core/rng';
import type { Ware } from '../../../../universe/economy';
import type { Train } from './train';

/** What people on the road say. */
export const HAIL: Record<Train['mode'], readonly string[]> = {
  beasts: ['Mind the one at the back. She reads minds and doesn’t like what she finds.', 'We’ve walked since before breakfast. Breakfast walked with us, for a while.', 'You’re the first person in six hours who hasn’t been chewing.', 'If you’re selling shoes, I love you. If you’re not, hello.', 'They stop when they like. You came along at a good moment, that’s all.'],
  carts: ['Left wheel squeaks. We’ve named it. It’s company.', 'Stand upwind, would you? They’re shy.', 'Road’s good from here. I say that at every bend, and now and then I’m right.', 'I’d get down and bow, but the seat and I have come to an arrangement.', 'Anything you can see on the cart is for sale, apart from my cousin.'],
  haulers: ['Nine hours in this cab. I’ve started agreeing with the radio.', 'It’s all dust and no wind here. My washing hangs there like an accusation.', 'I’d open the door, but there’s no air. I’ll just wave, if it’s all the same.'],
  airship: ['Wipe your feet, there’s a lady aboard. She’s forty metres long and very sensitive.', 'We go where the wind goes, as long as the wind goes where it says on the board.', 'Don’t look down. Or do, it’s the best part.'], skiff: ['Quick in, quick out. That’s the whole trade.'],
};
export const LOAD = (w: Ware, n: number, to: string, seed: number) => { const q = w.name.toLowerCase(); return [`${n} lots of ${q}, going to ${to}. They’ve none there and they’ll pay for it.`, `${w.name}. ${w.what} It’s for ${to}, but so is my patience, and there’s not much of that left either.`, `All ${q}. I dream about ${q}. It’s not a good dream and it’s not a bad one.`][seed % 3]!; };
export const ROAD = ['It’s the marks that matter. You can’t always see the path, but you can always see the next mark. Somebody’s grandmother saw to that.', 'The animals know it. I just walk in front so it looks like my idea.', 'Two bad places. One’s the hill and one’s the company, and I’ve only got the one cousin.', 'You keep left for somebody loaded and right for somebody sad. Most days you end up in the ditch.'];
export const GONE = ['So that’s how it is. Take it. It’s only things. I’ll remember your face, mind, and I draw rather well.', 'I’ve been robbed by better. They said please.', 'My mother told me about you. Not you exactly. But she did the voice.'];
export const AFTER = ['You’ve had what we had. We’ve nothing left but opinions.', 'I’m not talking to you. That was me telling you I’m not talking to you.'];
export const SCARE = ['Not the animals! Take the packs, take the lot, only leave the animals!', 'We’re traders, you great tin lunatic! We’ve got bread!'];
export const GREED = (q: string) => `Oh, it’s you. You’re the one sitting on all the ${q}. There’s a song about you now. It hasn’t got a nice verse.`;
export const WORRY = ['There’s a place up ahead where the ground closes in. Last week it closed in on my brother-in-law. Walk with us, and there’s money in it.', 'You look like somebody things go wrong for other people around. Would you walk with us a bit? We’d pay.', 'I don’t like how quiet that is, up there. You’re armed. I’m not proud. Will you come along?'];
export const HERE = ['Here. This is where I’d do it. If I were the sort.', 'That bush has got boots on.', 'Everybody keep walking and nobody look at anything.'];
export const SAFE = ['Ha! Did you see them go? Did you see ME? No, I was under the cart. But I was very brave under there.', 'You’ve not got a scratch on you. Well, you have, but they suit you.', 'That’s the first time it’s gone well. I’m not sure what I do with my hands.'];
export const LOST = 'They took half of it. We’ve still got our feet. Get up, friend. You tried, which is more than my cousin did.';
export const pick = <T>(l: readonly T[], ...k: number[]): T => l[hash32(...(k as [number])) % l.length]!;
