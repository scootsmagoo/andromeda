import { Rng } from '../core/rng';

/** What people wrote down out here before they left, one way or the other. Kept short: nobody has much time when they write these. */

export type Shelf = 'wreck' | 'pod' | 'outpost' | 'camp';
export interface Story {
  id: string; at: readonly Shelf[]; title: string; text: string;
  /** Part of something longer, told in order wherever the player happens to find it. */
  chain?: readonly [name: string, part: number];
}
const W: readonly Shelf[] = ['wreck'], P: readonly Shelf[] = ['pod'], O: readonly Shelf[] = ['outpost'], C: readonly Shelf[] = ['camp'], ANY: readonly Shelf[] = ['wreck', 'pod', 'outpost', 'camp'], WP: readonly Shelf[] = ['wreck', 'pod'], OP: readonly Shelf[] = ['outpost', 'pod'], WO: readonly Shelf[] = ['wreck', 'outpost'], CO: readonly Shelf[] = ['camp', 'outpost'];
const s = (id: string, at: readonly Shelf[], title: string, text: string, chain?: readonly [string, number]): Story => ({ id, at, title, text, ...(chain ? { chain } : {}) });

export const STORIES: readonly Story[] = [
  // The Marigold: a ship, the pod that left it, and who was waiting.
  s('mari1', W, 'Marigold, bridge log', 'Day 61. Engineer Pell says the port coolant pump will last until Orrery Station if nobody looks at it. I have forbidden everybody to look at it.', ['marigold', 1]),
  s('mari2', WP, 'Marigold, engine room', 'Somebody looked at the pump. It was me. I am writing this in the pod. The captain put me in it and shut the door from the outside. There is one pod. There were two of us. I would like that noted. Pell.', ['marigold', 2]),
  s('mari3', OP, 'Letter, unsent', 'Captain Oda, I walked for nine days. The people at the relay gave me soup and did not ask. I have mended their pump. I look at it every morning and it is fine. I wish you had let me say no. Pell.', ['marigold', 3]),
  s('mari4', ANY, 'Marigold, last entry', 'She is going to be furious. Nose is coming up nicely now, there is a flat bit ahead. The pump was forty years old and it was never her fault. If anybody meets a Pell, tell her the tea was in the blue tin. It was always in the blue tin.', ['marigold', 4]),
  // Two operators who never met.
  s('chess1', O, 'Relay desk, slip of paper', 'Move 14. He has taken my bishop. I have been alone here seven months and I have never hated anybody so much or looked forward to anybody so much. His call sign is Quiet Harbour.', ['chess', 1]),
  s('chess2', O, 'Relay desk, notebook', 'Move 31. Quiet Harbour asked my name. I said it is your move. She said it was her move an hour ago and I had not noticed. She. All this time.', ['chess', 2]),
  s('chess3', OP, 'Quiet Harbour, note', 'Supply ship passes your rock in the spring. I have told them there is a fault with my dish. There is no fault with my dish. Bring the board. I resign, by the way, but only in person.', ['chess', 3]),
  // Letters from a camp cook.
  s('cook1', C, 'Letter home', 'Dear Mother, I have found work in catering. It is an outdoor position with a lot of travel. The gentlemen are rough but they do finish their plates.', ['cook', 1]),
  s('cook2', C, 'Letter home', 'Dear Mother, the captain has made me carry a rifle as well as the ladle. I told him I would only be using the one. He said which one. I said he would find out if he was late for dinner again.', ['cook', 2]),
  s('cook3', C, 'Letter home', 'Dear Mother, there was a disagreement over a freighter. I hid the crew in the flour store and told the captain it was weevils. I have put my notice in. I should be home by the thaw.', ['cook', 3]),
  s('cook4', WP, 'Letter home, folded small', 'Dear Mother, the pilot is one of the freighter crew. She remembered the flour. She is taking me as far as she can. If this is posted by a stranger, please give them something to eat.', ['cook', 4]),
  // A caretaker machine with a hobby.
  s('unit1', O, 'Unit 7, maintenance record', 'Replaced filter. Replaced filter. Replaced filter. Observed sunset. Removed previous entry from maintenance category. Created category: other.', ['unit', 1]),
  s('unit2', O, 'Unit 7, other', 'Other, entry 212. The operator did not return from the ridge. I have kept his mug warm. This serves no function. I have checked twice.', ['unit', 2]),
  s('unit3', ANY, 'Unit 7, other', 'Other, entry 1,904. I have walked to the ridge. He is here. He was sitting down. From here one can see the station light. I had wondered why he always asked me to leave it on.', ['unit', 3]),
  // Three thieves and a box.
  s('box1', C, 'Agreement', 'We the undersigned will not open the box until we are all three together. Signed Harl. Signed Minnow. Signed, his mark, a drawing of a fish.', ['box', 1]),
  s('box2', WO, 'Note under a mug', 'Harl. I have not opened the box but I have weighed it, and it weighs a good deal less than it did when you had it. I am not accusing anybody. I am just weighing. Minnow.', ['box', 2]),
  s('box3', WP, 'Scrap, badly spelt', 'to Harl and Minow. it was enpty wen we stole it. I new the hole time. you was so hapy. we never had a beter year.', ['box', 3]),
  // A surveyor and a hill.
  s('hill1', O, 'Survey diary', 'Hill 40 is eleven metres taller than it was last season. I have recalibrated. Hill 40 is still eleven metres taller. I have recalibrated my assistant.', ['hill', 1]),
  s('hill2', ANY, 'Survey diary', 'Have camped on Hill 40 to settle the matter. Ground warm. Faint regular thump about once a minute. Assistant says it is the generator. We did not bring a generator.', ['hill', 2]),
  s('hill3', OP, 'Survey diary, last page', 'Hill 40 is not on the map any more. I have removed it, as a courtesy. It was here first and I do not believe it likes to be measured.', ['hill', 3]),

  s('w01', W, 'Flight recorder', 'Altitude two thousand. Altitude one thousand. Is that a one or a seven? It is a one.', undefined),
  s('w02', W, 'Bridge log', 'The insurance people asked for a full account. Here it is. There was a mountain. We had not been introduced.'),
  s('w03', W, 'Purser’s ledger', 'Forty crates of glass eyes, consigned to a doll maker. Thirty-one recovered. The rest are out there somewhere, having a look round.'),
  s('w04', W, 'Cabin wall, pencil', 'Tally marks, in fives, up to ninety. Beside the last: ship seen, did not see me. Beside that, in a different hand: yes we did. Come out.'),
  s('w05', W, 'Engineer’s note', 'To whoever salvages this drive: she pulls left. She always has. You will think you have fixed it. You have not. Be kind to her.'),
  s('w06', W, 'Last transmission', 'Mayday, mayday, this is the Second Opinion. Both opinions are now that we are going down.'),
  s('w07', W, 'Captain’s log', 'Took a short cut. I would rather not say more until I have spoken to a lawyer.'),
  s('w08', W, 'Galley note', 'If you are reading this the stove is still on. I thought about it the whole way down. Not my life. The stove.'),
  s('w09', W, 'Ship’s mind, closing remarks', 'All souls off. Hull integrity four per cent. I have a little power and nobody to spend it on, so I am going to play the overture through once, properly, with the repeats.'),
  s('w10', W, 'Passenger’s diary', 'Jun has asked if the noise is thunder. I said yes. He said there is no weather in space. He is five. I said it was special thunder. He has gone to sleep holding my thumb. He got out before I did. Pod two. Blue blanket.'),
  s('w11', W, 'Mate’s log', 'Captain wishes it recorded that he told me so. Recorded. I wish it recorded that he was holding the map upside down when he did.'),
  s('w12', W, 'Cargo manifest, amended', 'Livestock, 12. Livestock, 11. Livestock, 9. Cook, 1. We have locked the cargo deck. Cook, 0.'),
  s('w13', W, 'Flight recorder', 'She is flying beautifully. I just want somebody to know that. Right now, with one wing, she is flying beautifully.'),
  s('w14', W, 'Locker door, scratched', 'Beds left, water right, do not trust the one called Aster, he counts the biscuits.'),
  s('w15', W, 'Navigator’s note', 'The chart says here be nothing. I have written to the publisher.'),
  s('w16', W, 'Medical log', 'Broken arm, set. Broken leg, set. Broken engine, not my department. Broken captain: sat with him a while. He asked after everybody by name.'),
  s('w17', W, 'Voice memo', 'Testing. Testing. Right. If this is found, the money is not in the wall. I repeat, not in the wall. That is all. Nobody needs to look at the wall.'),

  s('p01', P, 'Pod recorder', 'Hour 3. Read the safety card. Hour 5. Read the safety card. Hour 9. The man on the safety card has a name now. It is Gordon. Gordon thinks we will be fine.'),
  s('p02', P, 'Pod wall, felt pen', 'Gone for water. Back by dark. If it is dark, I am the one waving.'),
  s('p03', P, 'Pod recorder', 'The door says pull. I have pushed it for two days. I am not going to tell the rescue party that. I am telling you, machine, and then I am deleting this.'),
  s('p04', P, 'Note to self', 'You are allowed one biscuit. You were allowed one biscuit. This is a new note about tomorrow’s biscuit.'),
  s('p05', P, 'Pod recorder', 'I keep thinking about the row we had, about the curtains. They were good curtains. Tell Anselm they were good curtains.'),
  s('p06', P, 'Pod inspection tag', 'Last inspected: see reverse. Reverse: see front. Inspector’s name: illegible. Inspector’s mood: legible.'),
  s('p07', P, 'Child’s drawing', 'A round thing with a window, a tall person, a small person, and a very large sun. On the back: we waved at your ship. Did you see?'),
  s('p08', P, 'Pod recorder', 'There is somebody out there. They walk round the pod once every night and stop at the window. They have not knocked. I think they are being polite.'),
  s('p09', P, 'Pod recorder', 'Rescue estimated in six hours, it says. It said that yesterday. I asked if they were long hours and it said it would look into it.'),

  s('o01', O, 'Station notice', 'Whoever has been feeding the thing by the fuel tanks, stop. It has started bringing friends.'),
  s('o02', O, 'Duty roster', 'Monday: Bram. Tuesday: Bram. Wednesday: Bram. There used to be a rota. There used to be a Lise. Thursday: Bram.'),
  s('o03', O, 'Weather log', 'Wind: yes. Visibility: no. Temperature: rude.'),
  s('o04', O, 'Request form', 'Item requested: replacement chair. Reason: the old one has developed opinions. Status: refused, see chair.'),
  s('o05', O, 'Operator’s diary', 'Picked up music last night, very faint, on a frequency nobody uses. It stopped when I turned up the gain. I have left the gain alone since. It comes back when it wants to.'),
  s('o06', O, 'Station log', 'Head office asks why we need two spoons. We have replied. We have used language.'),
  s('o07', O, 'Letter, returned', 'Address unknown, it says. I do not see how. It is the yellow door. There was only ever one yellow door. I will try again with a drawing.'),
  s('o08', O, 'Fault report', 'Dish stuck. Hit it with spanner. Dish fine. Spanner stuck. Recommend larger spanner.'),
  s('o09', O, 'Station log, final', 'They have automated me. The machine does it all now and does not need the light on or the radio playing. I have left both on anyway. It seemed rude not to.'),
  s('o10', O, 'Desk drawer', 'A list. Things I will do when I get back. Sleep. Oranges. Apologise to Tamsin. Oranges again.'),
  s('o11', O, 'Night watch', 'Counted the stars out of the north window, for something to do. Did it again next night. One short. Have told nobody. Have drawn the blind.'),
  s('o12', O, 'Handover notes', 'Kettle: thump it. Generator: kick it. Door: shoulder. Heater: harsh words. The caretaker unit responds to please and has asked me to put that in writing.'),
  s('o13', O, 'Relay traffic', 'Forwarded today: 1 birth, 2 debts, 1 proposal, 1 refusal of proposal, 1 longer proposal. I am not supposed to read them. Say yes, you fool.'),

  s('c01', C, 'Camp rules', 'One. No fighting before breakfast. Two. No fighting over breakfast. Three. Whoever is on watch gets the good chair. Four. There is no good chair, see rule two.'),
  s('c02', C, 'Captain’s book', 'Income this month: one shuttle, slightly used. Outgoings: bail, bail, soup, bail. I was told this trade paid.'),
  s('c03', C, 'Ransom note, draft six', 'We have your uncle. Send ten thousand. Crossed out: Send five. Crossed out: Please send for your uncle. He has reorganised the stores.'),
  s('c04', C, 'Scrap of paper', 'If I go, Dell can have the boots, not Corvin. Corvin knows what he did in the boots.'),
  s('c05', C, 'Watch log', 'Saw a light. Went to look. It was a moon. Did not tell the others. They think I am out here being brave.'),
  s('c06', C, 'Unposted letter', 'I said I would stop after one more. That was four more ago. The bean rows must be up by now. I think about the bean rows more than I think about the money, and that is not good for the aim.'),
  s('c07', C, 'Back of a wanted notice', 'It is a poor likeness and the figure is an insult. Eight hundred. I paid more than that for the hat.'),
  s('c08', C, 'IOU', 'I owe Sable one drink, one tooth and an apology. Paid: drink. Paid: tooth, though not mine.'),
  s('c09', C, 'Diary of a hand', 'New lad asked how you know when a job has gone wrong. Old Merrin said you will be holding something heavy and running. New lad laughed. Merrin did not.'),

  s('a01', ANY, 'Loose page', 'Things that are different out here. The quiet. The sky. How long a thought goes on for when nobody interrupts it.'),
  s('a02', ANY, 'Voice memo', 'Reminder: when you get home, learn what the bird was called. The one that sat on the fence. You looked at it for ten years.'),
  s('a03', ANY, 'Postcard, blank side', 'I bought this to send you and then could not think of anything as good as being there with you would have been. So here is the postcard.'),
  s('a04', ANY, 'Recipe', 'Boil water. If no water, melt frost. If no frost, wait. If no heat, complain. Add packet. Do not read packet.'),
  s('a05', WO, 'Technician’s handover', 'Everything here was fixed by somebody who had never seen one working. Including me. Particularly the red one.'),
  s('a06', CO, 'Bet, in writing', 'Ostrander bets Fitch that a person can eat forty ration bars in a day. Settled: a person can eat thirty-one. Fitch to pay the family.'),
];

/** The next thing to read somewhere: the next part of a story already begun if one can be, and otherwise something not seen before. */
export function storyFor(seed: number, at: Shelf, read: readonly string[]): Story {
  const rng = new Rng(seed ^ 0x51a7), here = STORIES.filter((q) => q.at.includes(at) && !read.includes(q.id) && (!q.chain || q.chain[1] === 1 || STORIES.some((r) => r.chain?.[0] === q.chain![0] && r.chain[1] === q.chain![1] - 1 && read.includes(r.id))));
  const on = here.filter((q) => q.chain && q.chain[1] > 1);
  if (on.length && rng.chance(0.55)) return rng.pick(on);
  if (here.length) return rng.pick(here);
  // Everything has been read. Then it is an old friend.
  return rng.pick(STORIES.filter((q) => q.at.includes(at)));
}
