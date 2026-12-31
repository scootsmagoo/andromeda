import { hash32 } from '../core/rng';

/**
 * Paramount Cassius Strutt of the Glorious Dominion, who used to sell blinds: what he says over the air, what he puts on his page,
 * and what becomes of both once people have laughed. Everything crooked shall be made straight. He is an idiot, and he has a fleet.
 */
export const STRUTT = { name: 'Paramount Cassius Strutt', short: 'Strutt', title: 'The Paramount', css: '#e0394a', seed: 0x57a077 } as const;
/** How it ended for him. `joined` is not an end: it is something the player did to themselves. */
export type Fall = 'laughed' | 'beaten' | 'killed';

/** What there is in the save about the page: whether they pay, when they pay next, which dear posts they bought, and how often they have tried to leave. */
export interface FansSave { on: boolean; due: number; paid: string[]; quit: number; seen: number; /** Heard him on the air at least once. */ heard: boolean; /** Fled without paying: game clock at which somebody is sent. */ chase?: number }
export const freshFans = (): FansSave => ({ on: false, due: 0, paid: [], quit: 0, seen: 0, heard: false });
export function mendFans(x: unknown): FansSave {
  const r = (typeof x === 'object' && x && !Array.isArray(x) ? x : {}) as Record<string, unknown>, n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0), f: FansSave = { on: r.on === true, due: n(r.due), paid: Array.isArray(r.paid) ? r.paid.filter((p): p is string => typeof p === 'string') : [], quit: n(r.quit), seen: n(r.seen), heard: r.heard === true };
  if (n(r.chase)) f.chase = n(r.chase); return f;
}
/** What it costs, how often it is taken, and what it costs to stop. Seconds of play. */
export const FEE = 75, EVERY = 1800, LEAVING = 600;

export type Prop = 'fan' | 'fans' | 'iron' | 'carrots' | 'kitten' | 'weights' | 'letters' | 'mirror' | 'ruler' | 'balcony' | 'bed' | 'soup' | 'none' | 'deskfan' | 'marrow' | 'dog';
export interface Post { id: string; text: string; art: { pose: 'profile' | 'front'; mood: 'proud' | 'tender' | 'cross' | 'lost'; prop: Prop; wind: number }; /** Credits, on top of the subscription. */ dear?: number; /** Only for those who pay. */ locked?: boolean; says: readonly (readonly [string, string])[] }

export const POSTS: readonly Post[] = [
  { id: 'wind', text: 'Morning wind. Nine fans today. Some leaders have one fan.', art: { pose: 'front', mood: 'proud', prop: 'fans', wind: 1 }, says: [['Subscriber 4,418', 'I was not told to say this. It is beautiful wind.'], ['Subscriber 88,120', 'Nine!'], ['Office of Comments', 'Nine is the approved number of exclamation marks. You used one.']] },
  { id: 'iron', text: 'People ask who does my trousers. I do. A crease is a promise.', art: { pose: 'front', mood: 'tender', prop: 'iron', wind: 0.3 }, locked: true, says: [['Subscriber 12', 'I creased mine and my wife cried.'], ['Subscriber 771', 'What was she crying about?'], ['Subscriber 12', 'We are looking into it.']] },
  { id: 'carrots', text: 'From my own garden. They came up crooked. We had a talk.', art: { pose: 'front', mood: 'cross', prop: 'carrots', wind: 0.2 }, says: [['Subscriber 30,551', 'They look straight now, sir.'], ['Paramount Strutt', 'They look afraid. It is the same thing.']] },
  { id: 'side', text: 'Left side. Many of you have asked for the left side.', art: { pose: 'profile', mood: 'proud', prop: 'fan', wind: 0.9 }, locked: true, says: [['Subscriber 9', 'Nobody asked. I mean, I asked.'], ['Subscriber 60,002', 'Zoomed in on the chin. Had to zoom out. Then out again.']] },
  { id: 'kitten', text: 'This is Major Biscuit. I have measured the whiskers. One of them is being dealt with.', art: { pose: 'front', mood: 'tender', prop: 'kitten', wind: 0.1 }, says: [['Subscriber 5,207', 'FREE MAJOR BISCUIT'], ['Office of Comments', 'Subscriber 5,207 has chosen to go on a walk.']] },
  { id: 'gym', text: 'Two hundred of these every morning. I have a man who does them.', art: { pose: 'front', mood: 'proud', prop: 'weights', wind: 0.5 }, dear: 250, says: [['Subscriber 1,190', 'Is that the man, at the edge there?'], ['Subscriber 1,191', 'He looks tired.'], ['The man', 'I am fine, thank you.']] },
  { id: 'letters', text: 'I read every letter. Today: four hundred thousand. They all say the same thing, in the same handwriting. That is unity.', art: { pose: 'front', mood: 'tender', prop: 'letters', wind: 0.2 }, says: [['Subscriber 7', 'My hand hurts.']] },
  { id: 'ruler', text: 'Found a crooked river. Sent the fleet.', art: { pose: 'profile', mood: 'cross', prop: 'ruler', wind: 0.6 }, says: [['Subscriber 21,000', 'Which river?'], ['Paramount Strutt', 'It is a canal now.'], ['Subscriber 21,000', 'I used to fish there.']] },
  { id: 'balcony', text: 'Forty minutes on the balcony without saying anything. They cheered throughout.', art: { pose: 'profile', mood: 'proud', prop: 'balcony', wind: 0.7 }, locked: true, says: [['Subscriber 404', 'The gates were shut.'], ['Subscriber 405', 'They were shut with love.']] },
  { id: 'bed', text: 'I sleep at attention.', art: { pose: 'front', mood: 'tender', prop: 'bed', wind: 0 }, dear: 400, says: [['Subscriber 2', 'Worth every credit. He is wearing the hat.'], ['Subscriber 3', 'He is wearing ALL the hats.']] },
  { id: 'mirror', text: 'A quiet moment with somebody who understands me.', art: { pose: 'profile', mood: 'tender', prop: 'mirror', wind: 0.4 }, locked: true, says: [['Subscriber 56', 'It is a mirror.'], ['Subscriber 57', 'We know. Keep typing.']] },
  { id: 'soup', text: 'No soup. Soup has no posture.', art: { pose: 'front', mood: 'cross', prop: 'soup', wind: 0.3 }, says: [['Ministry of Lunch', 'Lunch is now standing up.'], ['Subscriber 8,841', 'The soup is standing up?'], ['Ministry of Lunch', 'We are trying things.']] },
  { id: 'offer', text: 'Subscribers of one year receive my old gloves. Subscribers of two years receive the other one.', art: { pose: 'front', mood: 'proud', prop: 'fan', wind: 0.8 }, says: [['Subscriber 611', 'It is for a smaller hand than you would think.']] },
  { id: 'chin', text: 'It is real. I will not be answering questions about it.', art: { pose: 'profile', mood: 'cross', prop: 'none', wind: 0.2 }, says: [['Subscriber 90,310', 'About what?'], ['Subscriber 90,311', 'Nobody had asked.'], ['Subscriber 90,312', 'I am asking now, though.']] },
];
/** Afterwards he had fewer subscribers and more to say. */
export const AFTER: readonly Post[] = [
  { id: 'a-hello', text: 'Hello. It is Cassius. I do not know if anybody still gets these. I have been asked to vacate the balcony.', art: { pose: 'front', mood: 'lost', prop: 'deskfan', wind: 0.15 }, says: [['Pim', 'I get them. I forgot how to turn it off.']] },
  { id: 'a-fan', text: 'It is only a small one. It does low and medium. I find I like medium.', art: { pose: 'front', mood: 'lost', prop: 'deskfan', wind: 0.2 }, says: [['Dotty Vane', 'Medium suits you, dear.']] },
  { id: 'a-marrow', text: 'This marrow came up crooked. I left it. It is the best one.', art: { pose: 'front', mood: 'tender', prop: 'marrow', wind: 0 }, says: [['A gardener', 'That is just what a marrow does.'], ['Cassius', 'Nobody told me. I think they were frightened.']] },
  { id: 'a-dog', text: 'I have met a dog. He did not salute. We went for a walk, and he chose the way, and it was not straight.', art: { pose: 'front', mood: 'tender', prop: 'dog', wind: 0.1 }, says: [['Subscriber 5,207', 'I am back from my walk too. It was eleven months.'], ['Cassius', 'I am sorry. I know that is not enough.'], ['Subscriber 5,207', 'It is not. Nice dog.']] },
  { id: 'a-soup', text: 'Had soup.', art: { pose: 'front', mood: 'tender', prop: 'soup', wind: 0 }, says: [['Ministry of Lunch', 'We have put the chairs back.']] },
  { id: 'a-blinds', text: 'Back in blinds. I am not very good at it. The slats are a bit uneven, and people say the light comes in nicely.', art: { pose: 'front', mood: 'tender', prop: 'none', wind: 0.1 }, says: [['Pim', 'Mine is lovely, Cass.']] },
];
/** When nobody is left to write it. */
const CLOSED: readonly Post[] = [{ id: 'k-end', text: 'This page belonged to Paramount Cassius Strutt, who is dead. It is kept up by Major Biscuit, who is a cat. There is no charge.', art: { pose: 'front', mood: 'lost', prop: 'kitten', wind: 0 }, says: [['Subscriber 5,207', 'Whiskers are looking very uneven, Major. Well done.'], ['Subscriber 4,418', 'I was not told to say this. Good.']] }];

/** The page as it stands: newest first. There is a new one every so often, and in the end they come round again, because he repeats himself. */
export function feed(now: number, fell: Fall | null, since = 0): { post: Post; ago: number }[] {
  if (fell === 'killed') return [{ post: CLOSED[0]!, ago: Math.max(0, now - since) }];
  const all = fell ? AFTER : POSTS, step = fell ? 900 : 1300, n = Math.floor((now - (fell ? since : 0)) / step), out: { post: Post; ago: number }[] = [];
  for (let i = 0; i < Math.min(all.length, fell ? n + 1 : 8); i++) { const k = n - i; out.push({ post: all[((k % all.length) + all.length) % all.length]!, ago: now - (fell ? since : 0) - k * step }); }
  return out;
}
/** Subscribers. Before, everybody who lives there, by law. After, whoever stayed. */
export const followers = (now: number, fell: Fall | null) => (fell === 'killed' ? 212 : fell ? 3 + Math.floor((now / 3600) % 5) : 811_000_000_000 + Math.floor(now * 37));
export const likes = (p: Post, ago: number, fell: Fall | null) => (fell ? 1 + (hash32(p.text.length, 3) % 6) : Math.floor(811e9 * (0.999 + (p.text.length % 9) * 1e-4)) + Math.floor(ago * 11));

/** On the air in Dominion space. A line each, so it does not get in the way. */
export const BROADCAST: readonly string[] = [
  'Citizens! Stand up straight. If you are standing up straight, stand up straighter. If you are sitting, I know.',
  'Everything crooked shall be made straight! Roads! Rivers! Bananas! We begin with bananas.',
  'They laughed at me when I sold blinds. Nobody is laughing now. There is a form for it, and nobody has filled it in.',
  'Our neighbours have a slight curve in their border. We are going to help them with that. All of them. At once.',
  'Chins up! A chin is the front door of the soul. Yours is shut. Open it! Not the mouth. The chin!',
  'I am told morale is at one hundred percent. I have asked for more.',
  'A traitor was seen slouching. He has been leaned against something until further notice.',
  'Subscribe! It is voluntary, and we know where you live, and it is voluntary.',
  'I did not choose to be magnificent. I was chosen. By me. It was unanimous.',
  'There is nothing behind the stage. I say this because of a question nobody has asked.',
];
/** What goes out on the same wavelength once he is not on it. */
export const AIRWAVES: readonly string[] = [
  'This is Pim, on the old speech channel. It is raining in the capital, and nobody has been blamed for it.',
  'Pim again. The roads office says bends are allowed. There is one on Quarry Street already. People are walking round it for fun.',
  'Good evening. We have eleven thousand spare uniforms, if anybody wants curtains.',
  'The parade ground is being turned into allotments. Bring a spade. Rows are optional.',
  'Lost: one large hat. If you find it, keep it.',
];
/** What people in his towns say, now and then, instead of what they would have said. */
export const UNDER: readonly string[] = [
  'I love the Paramount. That is my own opinion. I have the receipt for it here.',
  'Chins up! Sorry. It is just that there is a camera behind you. And one behind that.',
  'Is my back straight? You would tell me. You would, would you not?',
  'I have been to nine parades this week. One of them was by mistake.',
  'My son drew a circle at school. We are handling it as a family.',
  'We used to have a bend in this road. We do not talk about the bend.',
  'He looks right at you, from the posters. My mother covered hers up. Then she thought better of it, and knitted it a scarf.',
  'I pay my subscription. I pay my neighbour’s subscription too. He asked me what would happen, and I did not like the way we both went quiet.',
];
export const FREED: readonly string[] = [
  'I slouched all the way here. Look at it! Look at my shoulders!',
  'You heard, did you? His own chin. I laughed until I had to be sat down. We are allowed to sit down.',
  'They found the bend from our road. It was in a warehouse, with a label on it. We are having it put back.',
  'Half my street believed every word. They are still my street. That is going to take longer than a parade.',
  'My mother took the scarf back off the poster. She says it was good wool.',
  'I kept the uniform. It is a very good coat, once you have picked the badges off.',
];
