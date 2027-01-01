import type { WildCtx } from '../kit';

/** Tamsin Weir, who has kept the locks in here for longer than she can work out, and Dobbin, who has not said anything in four hundred years but toots. */
export const TAMSIN = 'Tamsin Weir';
export const DOBBIN = 'Dobbin';
type Line = string | [who: string, words: string];
const L = {
  first: ['Hello? Somebody’s in my river. Keep to the bright water, love, it does most of the work.', 'I’m Tamsin Weir. I keep the locks. There’s only me, so I keep them quite well.'],
  first2: ['Lean with your nose. You can’t turn back, but then nobody who’s tried it has complained.'],
  again: ['Oh good, it’s you. I’d have swept.', 'Back again. Mind the third bend. I shan’t say which is the third.', 'Evening. Or whatever you have out there.', 'You’re early. Or I’m late. It’s hard to tell from in here.'],
  out: ['That’s you through. This arm runs downhill, so sit back.', 'Different river, same rules. Bright water, off the sides.', 'This one comes out by a star. They all do. It’s very tidy.', 'Listen to that. That’s a good deep arm, that is.'],
  // ---- What happened here, a piece to a ride. The first three are told with the dam standing, the rest once it is down.
  tale1: ['My mum kept the locks before me. Nine rivers, then, and a barge every ten minutes. You had to book.', 'Then everybody learned to jump between the stars, and nobody came down to tell the rivers.'],
  tale2: ['There was a flood, the last year. I was out at the far sluice. I got back and there was a great lump where our road had been.', 'I’ve slept in the lock hut since. It’s dry. It’s mostly dry.'],
  tale3: ['Dobbin was Mum’s. She told him, keep it tidy till I’m back. Then she went to look for the people off the tram.', 'He’s very good at doing as he’s told. It’s the stopping.'],
  tale4: ['I went in the kitchen this morning. Table still laid. Three cups.', 'He kept a whole river off three cups.'],
  tale5: ['There was a letter behind the clock, in Mum’s writing. She got the tram people out. Every one of them. Then the river shut behind her.', 'It says, don’t fret, Dobbin will mind the house. Well. He did.'],
  tale6: ['I looked up the star she wrote from. There’s a town there now. There’s a Tanner Street in it.', 'So that’s where the other half went.'],
  tale7: ['I wrote back to Mum’s letter. Four hundred years late, but it’s the thought.', 'Somebody answered! Her great-great-great-something. That makes me an aunt. She wants to know about the fish.'],
  tale8: ['They’re coming to visit. By river! I’ve told Dobbin, and he’s tidied the same bucket nine times.', [DOBBIN, 'Toot?'], 'Yes, love. You can stop now. You did it ever so well.'] as Line[],
  tales: ['They’ve booked the river for a Tuesday. I had to find the booking book.', 'The great-nieces have been. They fed Mrs Pym. She’s insufferable now.', 'I’ve put a fourth cup out. You know where it is.'],
  fork: ['Two ways round, coming up. The narrow one’s quick. The wide one has my old sluice wheel in it.', 'If you were to fly through the middle of that wheel, it would turn, and I’d be obliged to you.'],
  forkAgain: ['Fork ahead. Narrow is quick, wide is kind.', 'Two ways. They both get there. Only one of them brags about it.'],
  forkDone: ['Fork ahead. That wheel’s already turned, so please yourself.'],
  missed: ['You went past my wheel. That’s all right. It’s been waiting two hundred years, it can do Tuesday.'],
  wheel1: ['There! Hear that? That’s one sluice. There’s another in the next arm along. Same sort of wheel. Same amount of rust.'],
  wheel2: ['That’s both of them. The water’s pushing on that dam from two sides now. Come and see me in the middle.'],
  hollow: ['This is the Meeting. All the rivers used to come through here. You could hear it from my kitchen.', 'And that lump in the middle is the dam. It’s been getting bigger since before I had grey hair.', 'I’ve one door still working. Straight on, the lit one. It’ll take you out at another star.'],
  hollowAgain: ['Dam’s still there. I check most mornings.', 'One door lit, same as ever. Go on through.'],
  need1: ['One wheel turned, one to go. It’ll be on the slow side of the fork.'],
  dobbin: ['Oh, and that’s Dobbin. He’s a dredger. He tidies. Nobody’s told him to stop, and I have tried.'],
  climax: ['Look at it bulge! Four pins hold that dam up. They’ve gone hot, look. Shoot them out.', 'Dobbin will want to mend them. He means well. Give him a tap and he’ll go off and sulk.'],
  pin: ['One gone. I felt that in my floorboards.', 'That’s two. Keep on, it’s groaning.', 'Three! One left, and then don’t be in front of it.'],
  mend: ['He’s at the pins again. Shoo him, would you?', 'Dobbin! Leave it!'],
  sulk: ['He’s sulking. You’ve got a bit of peace.', 'There, he’s gone off to have a think.'],
  tidy: ['He’s tidied you. He does that. He tidied me once and it took a week to get back.', 'He thinks you’re litter. I shouldn’t take it personally.'],
  open: ['That’s the last one! It’s only holding by habit now. Fly at the crack, flat out, and give it a shove!'],
  bang: ['Ohh. Look at that. Look at it GO.'],
  after: ['Wait. Wait, that’s my HOUSE.', 'It was behind there the whole time. That’s what he’s been building. Not a dam. A wall to keep the water off my house.', 'Four hundred years, you daft old bucket. You might have said.', [DOBBIN, 'Toot.'], 'Every door’s open now. Go anywhere you like. And come by for tea. He’ll hold it steady.'] as Line[],
  openAgain: ['All the doors are lit. Take your pick.', 'Busy today. That’s two of you this month.', 'Kettle’s on, if you want to come past the house. Dobbin’s got hold of it.', 'Pick a door, love. They’re all paid for.'],
  tea: ['There you are! I’ve put something in your hold. It’s cake. It’s mostly cake.', 'Come closer, I won’t bite. He won’t either, he’s got no teeth. He’s got buckets.', 'I’ve got the curtains open now. First time in four hundred years there’s been a view.'],
  wall: ['That was the wall. It was there yesterday as well.', 'Off the sides, love. They’re only water but they’re very sure of themselves.', 'Mind my walls.'],
  big: ['That’s somebody’s house you’re leaning on.', 'Round it, dear. Not through it.'],
  hall: ['Look up here. This is the bit I like. Take your time.', 'This is the wide water. I come and sit here, some days.'],
  sea: ['That was a whole sea once. It fell in all at one go and never noticed. There’s one fish. I call her Mrs Pym.'],
  hulk: ['That big ship’s been turning over since my mother’s day. I wave. You never know.'],
  lighthouse: ['The lighthouse still goes round. I change the bulb.'], street: ['That’s half of Tanner Street. I’ve never found the other half. The tram still thinks it’s on time.'], clock: ['Town hall clock. It’s right twice a day, which is better than me.'], orchard: ['The orchard’s in blossom. It’s always in blossom. It’s lovely and there are never any apples.'], carriage: ['That’s the 8.15. If you see the driver, tell him he’s been forgiven.'],
  traveller: ['Somebody coming the other way. Keep left. Or right. Agree it between you.'],
  best: ['That’s the fastest anybody’s done that arm. I’ve written it on the wall.'],
  leave: ['There’s your star. Off you pop.', 'Out you go. Shut the door behind you. I’m joking, it hasn’t got one.', 'Mind the step.'],
  gaveUp: ['Oh. You’ve hopped out. That’s allowed.'],
} satisfies Record<string, readonly Line[]>;
export type Cue = keyof typeof L;

/** Says things one at a time, in order, and never the same one twice running. */
export class Voice {
  private queue: { who: string; line: string; until: number }[] = []; private wait = 0; private turn = new Map<Cue, number>(); private heard = new Map<Cue, number>(); private clock = 0;
  /** All of a cue, one after another; `rush` drops whatever was still to be said. */
  all(cue: Cue, rush = false) { if (rush) this.queue.length = 0; for (const l of L[cue] as readonly Line[]) this.add(l, 1e9); this.heard.set(cue, this.clock); }
  /** One of them, in turn, unless there is already something to say, or the same was said within `gap` seconds. */
  one(cue: Cue, gap = 0, rush = false) { if (!rush && this.queue.length) return; if (this.clock - (this.heard.get(cue) ?? -1e9) < gap) return; if (rush) this.queue.length = 0; const n = this.turn.get(cue) ?? 0, list = L[cue] as readonly Line[]; this.turn.set(cue, n + 1); this.heard.set(cue, this.clock); this.add(list[n % list.length]!, 5); }
  private add(l: Line, keep: number) { const until = this.clock + keep; this.queue.push(typeof l === 'string' ? { who: TAMSIN, line: l, until } : { who: l[0], line: l[1], until }); }
  get busy() { return this.queue.length > 0 || this.wait > 0; }
  hush() { this.queue.length = 0; }
  update(dt: number, c: WildCtx) { this.clock += dt; this.wait -= dt; if (this.wait > 0 || !this.queue.length || c.talk.isOpen) return; const q = this.queue.shift()!; /* About something long gone by. */ if (q.until < this.clock) return; c.shout(q.who, q.line); this.wait = 1.7 + q.line.length * 0.046; }
}
