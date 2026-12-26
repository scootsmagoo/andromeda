import type { Rng } from '../core/rng';
import type { AirSpec } from './life-air';
import type { Hours } from './life-core';
import type { GroundSpec } from './life-ground';
import type { PodSpec } from './life-water';

// Field notes. Each line has to be earned by something the creature really has or does.

const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

/** Picks one line that fits and that nobody else on this world is using. */
export function choose(lines: (string | false | 0)[], rng: Rng, used: Set<string>): string {
  const ok = lines.filter((l): l is string => !!l), fresh = ok.filter((l) => !used.has(l)), from = fresh.length ? fresh : ok;
  // Earlier lines are the more particular ones.
  const s = from[Math.floor(Math.pow(rng.next(), 1.6) * from.length)]!;
  used.add(s);
  return s;
}

const hours = (h: Hours): (string | false)[] => [
  h === 'night' && 'Comes out at night. Has never said why.',
  h === 'night' && 'Nocturnal. Resents your lamp.',
  h === 'dusk' && 'Active for an hour at dusk. Calls it a full day.',
  h === 'dusk' && 'Keeps to twilight, when nobody can prove anything.',
];

export function groundNote(s: GroundSpec, rng: Rng, used: Set<string>): string {
  const { g } = s, legs = g.rows * 2, big = s.size * (0.6 + g.T) * Math.cbrt(g.belly[0] * g.belly[1] * 25), herd = s.group[1] > 4, hunter = s.hunts > 0;
  return choose([
    ...hours(s.hours),
    legs === 6 && !hunter && `${NUM[legs]} legs, uses four.`,
    legs === 6 && hunter && 'Six legs. You have two. It has done the sum.',
    legs === 8 && 'Eight legs and no agreed direction.',
    g.leg === 'arch' && 'Walks sideways to avoid commitment.',
    g.leg === 'arch' && g.arms > 1.1 && 'One claw for eating, one for opinions.',
    legs === 2 && !hunter && g.arche === 'ostrich' && 'Cannot fly. Runs as if someone brought it up.',
    legs === 2 && hunter && 'Small arms. Do not mention the arms.',
    g.trunk > 0 && 'Has a nose for everything, and uses it for everything.',
    g.neck.len > 1.1 && 'The head finds out some time after the feet.',
    g.neck.len > 0.95 && herd && 'Sees weather before the rest of us. Says nothing.',
    g.dome > 0 && 'Lives in a shell. Has turned down several visitors.',
    g.dome > 0 && 'Top speed: eventually.',
    g.horn.kind === 'antler' && 'Antlers for display. Doorways remain theoretical.',
    g.horn.kind === 'ram' && 'Settles disputes with its head, though not by thinking.',
    g.horn.kind === 'nose' && 'Leads with the horn. Follows with the rest, unavoidably.',
    g.horn.kind === 'fan' && 'The crest is for attracting mates. It has attracted you.',
    g.horn.kind === 'curl' && 'The horns grow all its life. So far this has not been a problem.',
    g.frill > 0 && 'The frill makes it look larger. It was already large.',
    g.tail.tip === 'club' && big > 0.8 && 'The end of the tail is the end of the argument.',
    g.back === 'sail' && 'Warms its sail at dawn and will not be hurried.',
    g.back === 'plates' && 'The plates are for cooling. The confidence is extra.',
    g.back === 'spines' && 'Difficult to sit on. Difficult generally.',
    g.eyes.pairs === 3 && 'Six eyes, all of them on you.',
    g.eyes.pairs === 2 && 'Four eyes. Two for food, two for regrets.',
    g.eyes.stalk > 0.1 && 'Eyes on stalks, so that it can worry in advance.',
    g.ears.len > 0.32 && 'Hears you breathing. Would like you to stop.',
    s.burrows && 'Lives in a hole. The hole has a waiting list.',
    s.burrows && 'Gone before you finish the word.',
    s.hops && 'Has never been seen to walk. Hopes nobody asks.',
    s.curious && 'Follows visitors for a while, then loses interest, like most critics.',
    s.curious && 'Unafraid of you. Nobody has told it anything.',
    s.habitat === 'crag' && 'Prefers a slope. On flat ground it leans.',
    s.habitat === 'wood' && 'Lives among trees and is regularly mistaken for one.',
    s.habitat === 'shore' && 'Lives between tides. Rents, does not own.',
    hunter && 'Hunts by patience. Mostly fails. Has made its peace with that.',
    hunter && s.group[1] > 2 && 'Hunts in threes: one to chase, one to circle, one to take the credit.',
    hunter && 'Watches the herds the way you watch a menu.',
    big > 3 && 'Has no natural enemies. Has some unnatural ones.',
    big > 3 && 'Approaches at walking pace. So does weather.',
    big < 0.35 && 'Small, busy, and late for something.',
    s.dress.pattern === 1 && 'The stripes confuse predators, and also the young.',
    s.dress.pattern === 3 && 'No two have the same markings. They have checked.',
    s.dress.pattern === 2 && herd && 'Spotted. Regularly.',
    s.shy > 40 && 'Shy at any distance you can afford.',
    herd && 'Grazes, wanders, disapproves.',
    herd && 'Travels in families. Argues in subsonics.',
    herd && 'Every herd has a leader. It rotates when something goes wrong.',
    'Eats, sleeps, looks up. Repeats.',
    'Exactly as heavy as it looks.',
  ], rng, used);
}

export function airNote(s: AirSpec, rng: Rng, used: Set<string>): string {
  const w = s.shape;
  return choose([
    ...hours(s.hours),
    w.kind === 'glass' && 'Hovers, considers, is elsewhere.',
    w.kind === 'glass' && 'Four wings, no patience.',
    w.kind === 'skin' && 'Wings of skin, manners to match.',
    w.kind === 'skin' && w.legs > 2 && 'Leathery. Lands on whatever feet are available.',
    s.plan === 'soarer' && 'Has not flapped since morning.',
    s.plan === 'soarer' && 'Circles. Not for you. Not yet.',
    s.plan === 'soarer' && 'Rents the thermals by the hour.',
    w.neck > 0.25 && 'The neck arrives, and then the bird.',
    w.beak > 0.26 && 'Most of it is beak. The rest is reach.',
    s.water && 'Floats, flies and complains with equal skill.',
    s.group[1] > 25 && 'Votes on direction. The count is always close.',
    s.group[1] > 12 && 'Each one knows six neighbours. It is enough.',
    s.lands && 'Lands often, to check that the ground is still there.',
    'No leader has been found. Several have applied.',
    'Sings at first light, whether or not there is demand.',
  ], rng, used);
}

export function podNote(s: PodSpec, rng: Rng, used: Set<string>): string {
  return choose([
    ...hours(s.hours),
    s.plan === 'leaper' && 'Leaves the water now and then to see if anything has improved.',
    s.plan === 'leaper' && 'Jumps for joy, or for parasites. The data are unclear.',
    s.plan === 'fin' && 'Most of it is under the fin. That is the difficulty.',
    s.plan === 'fin' && 'Swims in circles. You are not necessarily the middle.',
    s.plan === 'deep' && 'You were looking at the sea floor. It moved.',
    s.plan === 'deep' && 'Comes up for air twice an hour and makes an event of it.',
    s.plan === 'deep' && 'Slow, vast, polite. Give way anyway.',
    'Holds its breath better than you do.',
  ], rng, used);
}

export const SMALL_NOTES = {
  shoal: ['Several hundred fish with one idea between them.', 'Turns as one. Nobody admits to going first.', 'Safety in numbers. They have not seen the numbers.'],
  flutter: ['Weighs nothing. Decides nothing. Pollinates everything.', 'Flies as though the air had stairs.', 'Lives nine days and spends one of them on you.'],
  hopper: ['Knows one move. It is a good move.', 'Jumps first, looks never.', 'Louder than anything its size has a right to be.'],
  firefly: ['Signals all night. Nobody has worked out what it is selling.', 'Glows to be found by one another. Works on you too.', 'Lit from within. Paid nothing for it.'],
  murmur: ['Ten thousand birds at dusk, agreeing briefly.', 'Rehearses every evening. There is no performance.', 'Nobody collides. Nobody can explain it. Nobody tries.'],
};
