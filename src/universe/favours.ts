import { Rng, hash32 } from '../core/rng';
import type { Trade } from './quarter';

/** Things people in a city would like done. Each is a few steps, and the last of them pays. */

export type Step<T extends string = Trade> =
  /** Talk to whoever minds a place, or to the one who asked. A choice may be offered, and is remembered. */
  | { do: 'talk'; to: T | 'giver'; note: string; say: string; pick?: { label: string; answer: string; flag: string; pay?: number; mind?: number }[] }
  /** Things lying about, to be walked up to. */
  | { do: 'find'; n: number; what: string; where: 'quarter' | 'city'; note: string; done: string }
  /** Somewhere across town, by car, and maybe by a certain time. */
  | { do: 'drive'; far: number; secs?: number; note: string; done: string; back?: boolean }
  /** Through gates, round the blocks, against the clock. */
  | { do: 'race'; secs: number; note: string; done: string }
  /** Only in the peoples' quarters (enclave-asks.ts). Somewhere across town by any means, maybe by a certain time: too late is a different ending, not a second try. */
  | { do: 'run'; far: number; secs?: number; note: string; done: string; late?: string }
  /** Something to be done with one's hands, at so many spots. */
  | { do: 'act'; n: number; where: 'quarter' | 'city'; label: string; what: string; hold: number; secs?: number; note: string; done: string; late?: string }
  /** Something out of the pack, handed over. */
  | { do: 'bring'; to: T | 'giver'; item: string; n: number; note: string; say: string };
export interface Favour<T extends string = Trade> {
  id: string; title: string; from: T | 'stranger'; /** For strangers: who they are. */ who?: { name: string; title: string; cast: number; cloth: readonly [number, number, number] };
  ask: string; yes: string; steps: Step<T>[]; /** What they say at the end, by what was chosen. */ end: Record<string, string>; pay: number; mind: number;
}

export const FAVOURS: readonly Favour[] = [
  {
    id: 'snails', title: 'Snails at large', from: 'pets', pay: 180, mind: 2,
    ask: 'We have had a breakout. Five snails. They are not fast, but they had a plan, and I think they had help.', yes: 'Bless you. Look low, look damp, and do not chase. It only encourages them.',
    steps: [{ do: 'find', n: 5, what: 'snail', where: 'quarter', note: 'Find five snails in the quarter', done: 'That is all of them. One had made it as far as a very small suitcase.' }, { do: 'talk', to: 'giver', note: 'Take the snails back to the pet shop', say: 'All five! And Admiral has a new hat. I will not ask.' }],
    end: { '': 'Here. It is most of what is in the tin. The rest of what is in the tin is a snail.' },
  },
  {
    id: 'noodles', title: 'While it is hot', from: 'bar', pay: 240, mind: 2,
    ask: 'I have a bowl of soup and a night watchman on the other side of town who has never once had it hot. Eleven years. My grandmother would be ashamed of all of us.', yes: 'Take a car. Any car. And go over the roofs, not round them. Go!',
    steps: [{ do: 'drive', far: 1300, secs: 95, note: 'Get the soup across town while it is hot', done: 'The watchman lifts the lid. Steam. He does not say anything for quite a long time.' }, { do: 'talk', to: 'giver', note: 'Tell the barkeeper how it went', say: 'Hot? You are sure? Actual steam? ...I am going to sit down for a minute. Mind the bar.' }],
    end: { '': 'That is from me, and the extra is from my grandmother, who is dead, but who always tipped.' },
  },
  {
    id: 'letters', title: 'Unsigned', from: 'night', pay: 210, mind: 3,
    ask: 'The tailor has had a letter every week this year, and never a name on it. I know whose hand it is, because I sell them the paper. Would you carry the last one? I think it ought to be the last one.', yes: 'Do not let them see you smile. They will know at once.',
    steps: [
      { do: 'talk', to: 'tailor', note: 'Take the letter to the tailor', say: 'Another one. Do you know who it is? No, do not say. ...Do say. No. Tell me this, at least: are they kind?', pick: [{ label: 'It is the frame doctor. They are very kind.', answer: 'The... across the square? I have been hemming those coats for nothing for two years. I thought it was a professional courtesy.', flag: 'told' }, { label: 'They are kind. The rest is theirs to say.', answer: 'Yes. Yes, that is right. Then take them this. It is not signed either.', flag: 'kept' }] },
      { do: 'talk', to: 'clinic', note: 'See the frame doctor', say: 'You have come from the tailor. Your scarf is straight. Nobody’s scarf is straight unless they have come from the tailor. What was said?', pick: [{ label: 'Go over there. Now. Leave the coat.', answer: 'I have a patient at... I have a patient. Oh, the patient can wait, the patient is a door.', flag: 'go' }, { label: 'Take your time. It will keep.', answer: 'It has kept a year. It is a good keeper. I will wear the blue one tomorrow.', flag: 'wait' }] },
      { do: 'talk', to: 'giver', note: 'Go back to the night house', say: 'Well? I have had my ear to the window and all I have is a cold ear.' },
    ],
    end: { go: 'I saw. Straight across the flower bed. Eleven people here had money on it, and here is your share of the winnings.', wait: 'Slow, then. The slow ones last. I have never told the slow ones that, they would only hurry. Here, for your trouble.' },
  },
  {
    id: 'marrows', title: 'The marrow question', from: 'farm', pay: 190, mind: 3,
    ask: 'That grocer has put my marrows at the back. Behind the blue ones. I have not spoken to that shop in a month. You are neutral. You are the most neutral person I have ever seen. Go and be neutral at them.', yes: 'Do not raise your voice. Raise an eyebrow, if they gave you one.',
    steps: [
      { do: 'talk', to: 'grocer', note: 'Speak to the grocer about the marrows', say: 'At the back? They are at the back because it is cool at the back. If I put them in the window they go soft by noon. I moved them because I like them. Did nobody think to ask?', pick: [{ label: 'You could tell them that yourself.', answer: 'I could. I could walk forty metres and say so. It seems a very long way, when you say it like that.', flag: 'self' }, { label: 'I will pass it on.', answer: 'Do. And give them this. It is a list of what sold. Look who is at the top.', flag: 'pass' }] },
      { do: 'talk', to: 'giver', note: 'Go back to the farm', say: 'Well? Was it neutral?' },
    ],
    end: { self: 'They were just here. With tea. We are both idiots, and there is going to be a marrow stall. Take this, and take a marrow, you have to take a marrow.', pass: 'Top of the list. My marrows. And I have been hiding from that shop behind a compost heap. Here. You are very good at this.' },
  },
  {
    id: 'race', title: 'Round the houses', from: 'garage', pay: 320, mind: 1,
    ask: 'There is a course. Officially there is no course. Gates round the blocks, one car, one clock, and nobody has beaten it since my sister, who is now a judge.', yes: 'Get in whatever is nearest. The clock starts when you do.',
    steps: [{ do: 'race', secs: 70, note: 'Through every gate before the clock runs out', done: 'That is the course done. Somewhere, a judge has just put down her pen.' }, { do: 'talk', to: 'giver', note: 'Go back to the motor pool', say: 'I had my ear on the pavement. I could hear you smiling.' }],
    end: { '': 'There. And if my sister asks, it was raining, and you had help.' },
  },
  {
    id: 'parcel', title: 'Pipe fittings', from: 'den', pay: 620, mind: -4,
    ask: 'You have an honest face. It is the only one in the quarter and it is wasted on you. There is a parcel. It goes across town. You do not shake it, open it, or ask why it is warm.', yes: 'You were never here. Neither was I. The parcel was, but it is leaving.',
    steps: [{ do: 'drive', far: 1600, note: 'Take the warm parcel across town', done: 'A hatch opens, a hand takes it, the hatch shuts. After a moment it opens again and the hand waves.' }, { do: 'talk', to: 'giver', note: 'Report back at the laundry', say: 'What parcel?', pick: [{ label: 'Exactly.', answer: 'You are wasted on exploring.', flag: 'sly' }, { label: 'It was an egg, was it not?', answer: '...The last of its kind, from a world that does not have a sky any more. There are people across town who are going to sit up with it. You did not hear that from pipe fittings.', flag: 'egg' }] }],
    end: { sly: 'For the parcel there was not. Mind the step.', egg: 'Take it. I would have paid you double to carry it carefully, and you carried it carefully for half. Remember that next time you bargain.' },
  },
  {
    id: 'song', title: 'The last verse', from: 'stranger', who: { name: 'Odile Farrow', title: 'Sings at the night house', cast: 4, cloth: [0.3, 0.03, 0.12] }, pay: 200, mind: 3,
    ask: 'I wrote it on three pages, on a windy roof, which tells you what kind of evening it was. Everybody knows my song up to the last verse. I would like to know how it ends too.', yes: 'They will have blown into corners. Everything in this city ends up in a corner.',
    steps: [{ do: 'find', n: 3, what: 'page', where: 'city', note: 'Find three pages blown about the streets', done: 'Three pages, all wet, and the last line has run. You can read “and when she came home” and then only blue.' }, { do: 'talk', to: 'giver', note: 'Take the pages to Odile Farrow', say: 'The end has washed out. Of course it has. You read it before it dried. What did it say, when she came home?', pick: [{ label: 'The lamp was still lit.', answer: 'The lamp was still lit. ...Yes. Oh, that is it exactly. That is better than it was.', flag: 'lamp' }, { label: 'Nobody was there, and she sang anyway.', answer: 'She sang anyway. I will need a minute. I will need a whole key change.', flag: 'sang' }, { label: 'I could not read it. I am sorry.', answer: 'You could have made something up. Everybody makes something up. Thank you for not.', flag: 'honest' }] }],
    end: { lamp: 'Come tonight. Sit at the front. When I get to the last line I am going to look at you, and you are going to pretend that nothing happened.', sang: 'They will cry. I will let them. Here, this is what the house gives me for a new song, and it is your song.', honest: 'Then it stays without an end, and I will stop there every night, and they will all lean forward. It might be the best thing about it.' },
  },
  {
    id: 'seventeen', title: 'What to call yourself', from: 'stranger', who: { name: 'Unit Seventeen', title: 'Sweeps the square', cast: 5, cloth: [0.2, 0.2, 0.21] }, pay: 120, mind: 4,
    ask: 'Query. You are a machine and you have a name. I have swept this square for thirty-one years and I have a number. I have decided that I would like one. A name. I do not know how it is done. How was it done for you?', yes: 'I will hold my broom while you think. I find it helps.',
    steps: [
      { do: 'talk', to: 'giver', note: 'Suggest a name to Unit Seventeen', say: 'I am ready. I have cleared a space for it.', pick: [{ label: 'Bramble', answer: 'Bramble. It catches on things. I also catch on things. Bramble.', flag: 'Bramble' }, { label: 'Mercy', answer: 'Mercy. That is a great deal to live up to, for a sweeper. I would like to try.', flag: 'Mercy' }, { label: 'Keep Seventeen. You made it yours.', answer: 'Seventeen. The same word. But chosen. ...It weighs more. How interesting. It weighs more.', flag: 'Seventeen' }] },
      { do: 'talk', to: 'hall', note: 'Have the name written down at the quarter hall', say: 'A name for the sweeper? I have had that form ready for nineteen years. It is my favourite form. Tell them it is done, and tell them it was always free.' },
      { do: 'talk', to: 'giver', note: 'Tell them it is official', say: 'Is it written? In ink?' },
    ],
    end: { Bramble: 'Good evening. My name is Bramble. I have now said it eleven times. This is thirty-one years of dropped coins. I would like you to have it.', Mercy: 'Good evening. My name is Mercy. A child has already called me by it. Here are thirty-one years of dropped coins. I kept them for something, and it was this.', Seventeen: 'Good evening. My name is Seventeen. It is not a number, it only looks like one. Here. Thirty-one years of dropped coins.' },
  },
  {
    id: 'overdue', title: 'Overdue', from: 'books', pay: 170, mind: 2,
    ask: 'Three books are out. They have been out for years. I do not want to make a fuss. I would like you to go and make a very small fuss on my behalf.', yes: 'Be firm. But if they are nearly at the end, let them finish.',
    steps: [
      { do: 'talk', to: 'garage', note: 'Ask the mechanic for their book', say: 'The lighthouse one. I know. I have read it four times. I keep thinking this time they will meet. Take it, before I start again.' },
      { do: 'talk', to: 'plants', note: 'Ask the plantkeeper for theirs', say: 'It is under the fern. I read to the fern. ...Could you tell them we are on the last chapter? No? Then tell me how it ends. Quietly. Into the pot.' },
      { do: 'talk', to: 'night', note: 'Ask at the night house', say: 'Ah. The poetry. That one has been up and down the stairs so often that it falls open by itself. Here. Tell them page forty is worn out from being true.' },
      { do: 'talk', to: 'giver', note: 'Take the books back', say: 'All three. And they have been read to pieces. Look at them. Look at the state of them. How wonderful.' },
    ],
    end: { '': 'There is no fine. There was never a fine. This is what I would have fined them, and I would like you to have it.' },
  },
  {
    id: 'bag', title: 'House call', from: 'clinic', pay: 300, mind: 3,
    ask: 'I have left my bag here and my patient is across town, and I am the sort of doctor who has both of those things happen in the same morning. Would you drive it over? There is a small person arriving, and they are early.', yes: 'The brown bag. Not the other brown bag. Fly if you have to!',
    steps: [{ do: 'drive', far: 1200, secs: 80, note: 'Get the bag across town before the baby', done: 'Somebody takes the bag out of your hands without looking at you. A door shuts. A minute later, behind it, somebody new is extremely angry.' }, { do: 'talk', to: 'giver', note: 'Go back and tell the doctor', say: 'I heard. They called ahead. A girl, and loud. They want to know what you are called.', pick: [{ label: 'Claude.', answer: 'Claude. They say it is a bit much for a baby. It will be her middle name.', flag: 'name' }, { label: 'Call her something of her own.', answer: 'I will tell them that. I think that is the best thing anybody has given her yet, and she has had two hats.', flag: 'own' }] }],
    end: { name: 'My fee. All of it. I was only in the way.', own: 'My fee. All of it. I was only in the way.' },
  },
  {
    id: 'seeds', title: 'The garden committee', from: 'plants', pay: 160, mind: 2,
    ask: 'Somebody on the garden committee hid the spring seeds so that somebody else on the garden committee could not plant marigolds. There are four of us on the committee. I am three of them.', yes: 'Six tins. I would look where I would hide them, but I have looked there.',
    steps: [{ do: 'find', n: 6, what: 'seed tin', where: 'quarter', note: 'Find six seed tins in the quarter', done: 'Six tins. Five say marigolds. The sixth says sorry.' }, { do: 'talk', to: 'hall', note: 'Take them to the clerk at the quarter hall', say: 'Oh. You found them. Yes, all right, it was me. My mother grew marigolds, and I could not look at them, that is all. ...Plant them. Go on. It has been long enough.' }, { do: 'talk', to: 'giver', note: 'Tell the plantkeeper', say: 'The clerk? The clerk is on the committee? I have been arguing with the clerk?' }],
    end: { '': 'Then the first row goes under the hall window. Here. Committee funds. I voted for it three times.' },
  },
  {
    id: 'case', title: 'The wrong suitcase', from: 'stranger', who: { name: 'Ambrose Teller', title: 'Has been waiting a while', cast: 0, cloth: [0.18, 0.14, 0.08] }, pay: 260, mind: 2,
    ask: 'This is not my suitcase. Mine has two shirts in it. This one has eleven passports, and they all have my face. I should like my shirts back, please, and I should like not to be asked anything.', yes: 'There is a place behind the shops that does not look like a place. They will know. I do not want to know how they know.',
    steps: [{ do: 'talk', to: 'den', note: 'Take the suitcase round the back, to the laundry', say: 'Eleven of him. That was a big order. The fellow it was for has his face too, on account of having borrowed it. What does your friend want?', pick: [{ label: 'His shirts. That is all.', answer: 'Two shirts. Folded, even. Tell him his face will be his own again by the weekend.', flag: 'shirts' }, { label: 'His shirts, and to be left alone for good.', answer: 'That is extra. ...You are not going to blink, are you? No. All right. For good.', flag: 'good' }] }, { do: 'talk', to: 'giver', note: 'Take Ambrose Teller his shirts', say: 'My shirts. Oh, my shirts. Did they ask about me?' }],
    end: { shirts: 'The weekend. I can be somebody else until the weekend. I have had practice. Here, please, take this, one of the passports had money in it.', good: 'For good? I have been waiting for that sentence for six years. I am going to go and stand in the middle of the square and be seen. Here. Take it. Take all of it.' },
  },
];
export const FAVOUR = Object.fromEntries(FAVOURS.map((f) => [f.id, f])) as Record<string, Favour>;

/** What a quarter has going today: four things, never one that has been done, never two from the same door. */
export function offers(seed: number, done: readonly string[], n = 4): Favour[] {
  const rng = new Rng(hash32(seed, 0xfa70)), pool = FAVOURS.map((f) => ({ f, k: rng.next() })).sort((a, b) => a.k - b.k).map((x) => x.f), out: Favour[] = [];
  // Those that ask for a long run come up everywhere, but not all at once.
  const legs = (f: Favour) => f.steps.some((s) => s.do === 'drive' || s.do === 'race');
  for (const f of pool) if (out.length < n && !done.includes(f.id) && !out.some((o) => o.from === f.from && f.from !== 'stranger') && (!legs(f) || out.filter(legs).length < 2)) out.push(f);
  return out;
}

export interface Errand { id: string; /** Which quarter it belongs to. */ at: string; seed: number; city: string; /** The system it is in, and what the place is called on its lists. */ star: string; key: string; step: number; got: number[]; flags: string[]; /** Clock time it has to be done by. */ by?: number }
/** What the notebook says to do next. */
export function noteOf(e: Errand): string {
  const s = FAVOUR[e.id]?.steps[e.step];
  return !s ? '' : s.do === 'find' || s.do === 'act' ? `${s.note}. ${e.got.length} of ${s.n}` : s.note;
}
/** What is said at the end, for whatever was chosen on the way. */
export function endOf(f: Pick<Favour, 'end'>, flags: readonly string[]): string { return [...flags].reverse().map((k) => f.end[k]).find(Boolean) ?? f.end[''] ?? Object.values(f.end)[0]!; }
