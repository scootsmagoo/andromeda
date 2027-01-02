import type { WardId } from '../../../universe/capital';
import { WARDS } from '../../../universe/capital';
import type { Reign } from '../reign';

/** What Metropole Control says to a ship, and the town to somebody new to it. Plain first and dry second: this is how most people find out what the place is. */
type When = 'high' | 'over' | 'out' | 'down' | 'up';
const P = (l: readonly string[], n: number) => l[n % l.length]!;
export function control(R: Reign, when: When, n: number, first: boolean, ward: WardId | null): string {
  const w = ward ? WARDS[ward].name : '', free = R.end === 'free', yours = R.end === 'usurped', loose = !!ward && R.grip(ward) < 25;
  if (when === 'high') {
    if (first) return free ? 'Venar Prime, Metropole Control. First time down? It’s one city all the way round, and since a while ago it belongs to the people in it. Make for the lights.' : 'Venar Prime, Metropole Control. First time down? It’s one city all the way round, and one man runs it: Paramount Strutt. Everything worth seeing is in the Metropole. Make for the lights.';
    if (free) return P(['Metropole Control. Land where you like, and as crooked as you like.', 'Metropole Control, good to hear you. We’ve turned the music up. You’ll see.'], n);
    if (yours) return P(['Metropole Control. Oh. It’s you. The sky is clear. I cleared it myself.', 'Metropole Control, with respect. Would you like a fanfare, or just the pad?'], n);
    return P(['Metropole Control. You’re coming in straight, thank you. It’s been noticed.', 'Metropole Control. The weather is fine. It’s fine every day, we have it in writing.', 'Metropole Control, welcome back. Keep clear of the three moons. They keep clear of nobody.'], n);
  }
  if (when === 'over') return loose ? P([`You’re over ${w}. There are no flags to steer by any more, so go by the cheering.`, `${w} below you. We don’t run that one now. They’ll wave you in.`], n) : P([`You’re over ${w}. Mind the towers, they’ve right of way.`, `${w} below you. The port is the one with the circles on it.`, `That’s ${w}. Come down slowly, and people will think you meant it.`], n);
  if (when === 'out') return P(['You’re a long way out. It’s all city down there, but the Metropole is where things happen. It’s on your map.', 'That’s the plain part of town. Four thousand miles of it. The Metropole is on your map, if you want the good part.'], n);
  if (when === 'up') return free ? P(['Safe journey. Come back whenever you like.', 'Off you go. Nobody is counting.'], n) : P(['You’re clear. He’d like it known that he isn’t sorry to see you go.', 'You’re clear of the towers. Thank you for your visit, which has been timed.'], n);
  return P([`You’re down. There’s a stand at the foot of the tower, and whoever is at it will tell you where you are.`, `That’s you on the ground at ${w || 'the port'}. Ask at the striped stand, and they’ll find you a taxi.`], n);
}
/** What a stranger gets told in the street, in three goes, the first time they walk about. */
export const told = (R: Reign): [string, string][] => R.end ? [
  ['A man with leaflets', 'New here? Here, have one. It’s all the one city, and it’s ours now, so go anywhere.'], ['A man with leaflets', 'There’s a map on the back. Casinos, races, palaces, soup. I’d start with the soup.'],
] : [
  ['A man with leaflets', 'New here? Take one. This whole planet is one city, and one man runs it. That’s him on the wall. That’s him on the other wall, too.'],
  ['A man with leaflets', 'Some people want him out, and they’re pouring tea at The Bent Spoon. Some work for him, and they’re drilling in front of the palace. They’re both hiring.'],
  ['A man with leaflets', 'Or never mind all that and enjoy yourself, most people do. There’s a map on the back, with everything on it. I was never here.'],
];
