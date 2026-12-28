import { hash32 } from '../core/rng';

/** Written under ruins, where the surveyors put what they did not care to put on a monolith: less official, longer, and in worse handwriting. */
export const LEAVES: readonly (readonly [title: string, text: string])[] = [
  ['House rules', 'Wipe your feet. Close the door. If the door has already closed itself, it has met you and formed an opinion. Give it a moment and try being somebody else.'],
  ['Why there is a lock', 'We did not lock this room to keep anyone out. We locked it so that whoever came in would arrive having already had one good idea. It is a better mood to read in.'],
  ['The mason to the architect', 'You asked for a stair that nobody would ever tire of. I have made one that nobody will ever finish. I think this is what you meant.\n\nThe column on the left is mine. The column on the right was here when we came. Please do not mention it to the others.'],
  ['Minutes of the last meeting', 'Present: eleven. Apologies: none, and we did wait. It was agreed that the lamps should stay lit. It was asked for whom. It was agreed again, more firmly.'],
  ['Kitchen wall', 'Nine of us eat at a table for twelve. Nobody moves the chairs. New arrivals think we are expecting company, and we have never found the moment to say that we are not.'],
  ['On the machines', 'The tripods used to carry our instruments up hills. When the hills were done they asked for more work, in the only way they could, which was to stand by the door in the morning. So we gave them the door.'],
  ['To whoever wakes one', 'It is not angry. It has one instruction and a very long memory. Strike it from behind, where it is warm. It would want it to be quick. It was always punctual.'],
  ['Practice piece', 'I am to carve one hundred of these before I am trusted with a real wall. This is ninety-nine. I have spelt everything right and said nothing at all, which my teacher says is nearly the whole of the craft.'],
  ['The hundredth', 'The master looked at my hundredth stone for some time and then went out and looked at the sky for some time. I was given a wall. I have been frightened ever since.'],
  ['Letter, not sent', 'You would like it here. The nights are long and there is a hill for every opinion. I have measured the distance to you four times, hoping for a better number.'],
  ['A complaint about the echo', 'The hall repeats everything one beat late and a little more kindly than it was said. Two of the staff now only speak to each other through it. We have asked the architect to leave it.'],
  ['Weights and measures', 'The stones in the court weigh one, two, three and so on, in a unit we no longer use, because it was the weight of a particular loaf from a particular town. The town is gone. The loaf is very well documented.'],
  ['Tuning', 'Each ringing stone was tuned to the voice of someone who worked here. When all of them sound together it is a chord. When one is out, we knew who had a cold.'],
  ['The observatory door', 'Please do not lean on the rings. They are keeping time for a star that has gone out. Nobody has had the heart to stop them.'],
  ['What the mirrors are for', 'In winter the sun came as far as the top step and no further. So the youngest of us set nine mirrors along the wall and walked the light down to the kitchen, every morning, for sixty years. That is all. That is what the mirrors are for.'],
  ['On being remembered', 'We considered statues. The difficulty was agreeing what we look like. In the end we made the stairs our own height, so that anyone who climbs them will know at least how far up our knees were.'],
  ['Inventory of this room', 'Boxes: some. Contents: what each of us could not carry and could not leave. Value: ask the box. If you take something, take something small from the top, and tell it where you are going.'],
  ['Night watch', 'Second hour: nothing. Third hour: nothing, but closer. Fourth hour: it was the wind, and it was sorry. Fifth hour: made tea for two out of habit.'],
  ['The gardener', 'I was sent to count the grass. I came back with a number and they were pleased, and nobody asked how. For the record, I sat in it until I felt I knew.'],
  ['A disagreement', 'One of us holds that the world is round because it is tired of corners. The other holds that it is a matter of gravity. They have shared an office for two hundred years and neither will ask for another.'],
  ['The water that came along the top', 'It was brought forty miles on arches so that it would arrive talking. Water that comes in pipes says nothing. Some nights we turned the lamps down and let it have the floor.'],
  ['First day', 'They gave me a lamp, a hammer and a chair. I asked what the post was. They said: you will know when you see it. I have now seen most of it.'],
  ['Last day', 'I put the hammer back where I found it and turned the chair to face the window. The lamp I leave to you. It only wants noticing.'],
  ['On getting lost', 'It is not possible to be lost here. We have been over all of it. If you do not know where you are, that is a thing about you, and we would look into it with an open mind.'],
  ['The far wall', 'There is a mark at the height of a child. We had no children on this survey. We have measured it twice, and cut the floor a little lower on that side, in case it is wanted.'],
  ['The price of stone', 'The quarry is nine days off. It was suggested that we use nearer stone of a worse colour. It was suggested that the one who suggested it go and look at the evening light on both. We used the far stone.'],
  ['Notes on the local weather', 'It rains upward here, twice in a century, very lightly. No one on the staff has seen it. We believe each other about it completely.'],
  ['A small theft', 'Somebody has been taking one sugared fruit from the jar each night. We have calculated the culprit exactly, from the crumbs. We have moved the jar to a lower shelf.'],
  ['The order of the stones', 'Touch them in the order they were raised, and the door opens. It is not a secret. It is only that we would like someone to know who came first, and to have to use their hands to say it.'],
  ['If found', 'If found, this stone should be left. If left, it should be found. We argued about the wording until supper, and after supper it seemed right.'],
  ['Portrait', 'I am asked to describe my colleague for the record. Tall. Exact. Hums when wrong. Will walk an hour out of the way to avoid stepping on ice that has set nicely. That is enough for anyone to find them by.'],
  ['A formal apology to the hill', 'You were nine metres higher when we came. We took the top off to make a level floor and we have stood on it ever since, pretending to be you. We think you had the better view. We have kept your shape at the back.'],
  ['The librarian', 'All that we learned is on these slabs, on edge, in order. The order is mine. I have told no one what it is, because then they would stop asking me, and it is a long evening.'],
  ['Regarding the fallen slab', 'It did not fall. It was tired, and the next one offered.'],
  ['On the number three', 'The machines have three legs because three legs cannot wobble. We have two and wobble always. It was put to the committee that we were the prototype. The committee took this badly and then, over time, rather well.'],
  ['Mess accounts', 'Owed to the cook: thanks, nineteen years. Owed by the cook: one recipe, which was promised, and which is carved under the third step where only a cleaner would find it.'],
  ['The cleaner', 'I found it. It wants more salt.'],
  ['Of doors', 'A door that goes up can come down on somebody. A door that swings can catch a hand. Ours go into the floor. It took us six thousand years to be this polite.'],
  ['Survey of the dark', 'We were asked to map what is between the stars as well. We sent back a blank sheet, signed, dated, and checked by two people. It is the most accurate thing we ever made.'],
  ['Sound carries', 'On a still night you can hear the next house, two valleys over, arguing about its drains. We have never met them. We are on their side.'],
  ['Unposted sign', 'Please do not feed the machine by the door. It does not eat. It has kept everything anyone ever gave it, in a row, by size.'],
  ['The astronomer’s chair', 'It leans back at the angle of the best star at the best hour of the best night of the year. For the rest of the year it is a bad chair. No one has ever asked for it to be changed.'],
  ['What we told the young ones', 'That the galaxy is large but it is all in one piece. That nobody is far from a lamp if everybody lights one. That sums should be checked, and people should be checked on.'],
  ['The relief by the door', 'People ask why we carve the answer right beside the question. Because the point was never to stop you. A thing you were told is only a thing. A thing you worked out is yours, and you will look after it.'],
  ['Error log', 'Day one: no errors. Day two: no errors. Day three: found that the instrument for finding errors was off. Day one: eleven errors.'],
  ['The one who sang', 'She sang on the scaffolding, badly, and the work went quicker. When she went on to the next world the work slowed by a fifth. We put this in the report as a shortage of rope.'],
  ['Advice for the way back', 'It is shorter. It always is. We looked into this with great care and good instruments, and the only difference we could find was that you had already been there.'],
  ['Sitting down', 'There is a step here at the wrong height for climbing and the right height for sitting. It is on no plan. All of us knew who did it. None of us said.'],
  ['Under the floor', 'Below this room is another, just the same, with nothing in it. It was built so that this one would have something to be above. If you can hear yourself walking about down there, wave.'],
  ['The long count', 'Someone must stay to say when the count is done. We drew lots. The one who won would not tell us whether winning meant going or staying, and was very cheerful about it for the rest of the week.'],
];
/** One that has not been read, starting from wherever a place's seed points. `read` are the numbers of those that have. */
export function pickLeaf(seed: number, read: ReadonlySet<number>): number {
  const n = LEAVES.length, at = hash32(seed, 0x1eaf) % n;
  for (let i = 0; i < n; i++) { const k = (at + i * 7) % n; if (!read.has(k)) return k; }
  return at;
}
/** Numbers of the leaves found so far, out of everything that was ever done anywhere. */
export function leavesRead(sites: Record<string, string[]>): Set<number> { const s = new Set<number>(); for (const l of Object.values(sites)) for (const w of l) if (/^leaf\d+$/.test(w)) s.add(+w.slice(4)); return s; }
