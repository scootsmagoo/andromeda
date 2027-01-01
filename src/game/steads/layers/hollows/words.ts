import type { Small } from '../../../../universe/underhollow';
import type { Table } from '../../../../universe/items';

/** What is to be found in each of the small ones, and who was there before. */
export interface Word { air: string; hint: [string, string]; spot: string; act: string; hold: number; done: [string, string]; note: { title: string; text: string } | null; /** What the first box is called, and the second. */ boxes: readonly [{ title: string; table: Table; text?: string }, { title: string; table: Table; text?: string }] }
export const WORDS: Record<Small, Word> = {
  plumb: {
    air: 'A hole a long way down, with water at the bottom', hint: ['Jump, and hold Space to glide', 'There is a path round the wall as well, and warm air to come back up on'], spot: 'Winch', act: 'Wind up the bucket', hold: 2, done: ['Up it comes, full of letters', 'The water has got at most of them'],
    note: { title: 'From the bucket', text: 'Dear Well,\nA good harvest please, and Ottoline to look at me.\n\nDear Well,\nThank you for the harvest.\n\nDear Well,\nNever mind about Ottoline. I have met her sister.\n\nDear Well,\nPlease can we have the bucket back.' },
    boxes: [{ title: 'Halfway down, where nobody looks', table: 'hoard' }, { title: 'Thrown in for luck', table: 'wreck' }],
  },
  cells: {
    air: 'Round rooms, all alike, and a smell of honey', hint: ['Follow the amber lamps to the largest room', 'Way out always shows the next step back'], spot: 'Largest room', act: 'Break off a piece of comb', hold: 1.5, done: ['It comes away warm', 'Somewhere behind the wall, a humming stops, and thinks, and goes on'],
    note: { title: 'Chalked beside the comb', text: 'DAY 1. Left hand on the wall at all times.\nDAY 2. The wall goes round in a ring.\nDAY 3. Right hand.\nDAY 3, LATER. Also a ring. But I have found the honey, and am no longer in a hurry.' },
    boxes: [{ title: 'In a room with one door', table: 'hoard' }, { title: 'A keeper’s satchel', table: 'locker', text: 'They do not sting. They follow you about, and stand in the doorway, and look disappointed. I would sooner they stung.' }],
  },
  sump: {
    air: 'The way on is under the water', hint: ['Swim down and under the wall', 'Blue light shows the gap. C dives, Space comes up'], spot: 'Far side', act: 'Light the old lamp', hold: 1.5, done: ['The lamp catches', 'Somebody left it ready, with the wick trimmed'],
    note: { title: 'A diver’s slate', text: 'Got through on the fourth go. Dry here, and a boat, though how anybody got a boat in I cannot tell you.\nHave trimmed the lamp for whoever is next.\nIt is odd, being kind to somebody you will not meet. I recommend it.' },
    boxes: [{ title: 'On the far beach', table: 'hoard' }, { title: 'Dropped on the way through', table: 'wreck' }],
  },
  bellows: {
    air: 'It breathes in. Then it breathes out', hint: ['Get behind a pillar before the wind comes', 'You will hear it draw breath first'], spot: 'The throat', act: 'Wedge the slab across the throat', hold: 2, done: ['The wind drops to a sigh', 'Near the loft it still goes up. A sail would catch it'],
    note: { title: 'Cut into the last pillar', text: 'HELD ON HERE, YEAR 212.\nHELD ON HERE, YEAR 212, AGAIN.\nLOST HAT.\n\nAnd lower down, in another hand: “Found hat. Year 340. Very good hat.”' },
    boxes: [{ title: 'Blown up into the loft', table: 'hoard' }, { title: 'Hats, mostly', table: 'crate' }],
  },
  lowair: {
    air: 'Yellow air lies along the floor. Stay above it', hint: ['Cross on the tall stones, by the candles', 'The low air hurts after a moment or two. Climb and it stops'], spot: 'Drain', act: 'Open the drain', hold: 2, done: ['The yellow air runs out like a bath', 'The floor is safe now. There is something down there'],
    note: { title: 'On the drain', text: 'To the next warden: OPEN THIS ONCE A YEAR.\n\nTo the next warden: I said once a year.\n\nTo whoever reads this: I am the next warden. Nobody told me there was a drain.' },
    boxes: [{ title: 'Under where the air was', table: 'hoard' }, { title: 'The warden’s box', table: 'locker' }],
  },
  den: {
    air: 'Something very large is asleep in here', hint: ['Walk slowly. Do not run or shoot near it', 'If it stirs, stand still until it settles'], spot: 'Nest', act: 'Take a shed scale, quietly', hold: 2.5, done: ['You have it. Now the way back', 'It sighs, and everything in the cave that is not rock leans over'],
    note: { title: 'A very small notebook', text: 'It turns over once a year, towards the warm wall. I have been here for two. It is the best thing I have ever seen and I cannot tell anybody, because they would come and look.\n\nIt likes the low notes. I hum.' },
    boxes: [{ title: 'Left by somebody in a hurry', table: 'hoard' }, { title: 'Everything out of one pocket', table: 'crate' }],
  },
  loose: {
    air: 'Down is not what it was', hint: ['You weigh next to nothing. Jump from rock to rock', 'The stone that does it is at the top'], spot: 'The loose stone', act: 'Turn the stone over', hold: 1.5, done: ['Everything remembers which way is down', 'Turn the stone again to let it go'],
    note: { title: 'Scratched, upside down', text: 'I came in here with a bad back.\nI have not had a bad back for a week.\nI have also not had a hot drink, as it will not stay in the cup.\nOn balance I am staying.' },
    boxes: [{ title: 'On a rock with no ground under it', table: 'hoard' }, { title: 'What fell when somebody last turned the stone', table: 'relic' }],
  },
};
