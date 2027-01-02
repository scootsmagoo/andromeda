import type { PeopleId } from '../../peoples';

/** What is being celebrated. One every evening, a different people's each time, and on the ninth day everybody's. */
export interface Feast { id: string; who: PeopleId; name: string; /** What it is for, in the words of whoever is giving it. */ why: string; beast: string; /** Paces of the drum: which of sixteen it is struck on, hard (2) or soft (1). */ beat: string; bpm: number; /** What everybody calls out, and back. */ call: readonly [string, string] }
export const FEASTS: readonly Feast[] = [
  { id: 'highwater', who: 'veshi', name: 'The Night of High Water', why: 'The river came into every house on the same night, and nobody minded, because they had all left their doors open. So now we do that.', beast: 'The Eel Who Was Asked Nicely', beat: '2010201020112010', bpm: 104, call: ['How high is the water?', 'As high as the door!'] },
  { id: 'firstpot', who: 'korrum', name: 'The Carrying of the Pot', why: 'The fire came here on somebody’s knees, in a pot, for two years. Tonight everybody holds it for one minute. It is very hot. That is the point of it.', beast: 'The Patient Ox', beat: '2000200020002211', bpm: 84, call: ['Is it heavy?', 'It is ours!'] },
  { id: 'letgo', who: 'ithiri', name: 'The Letting Go', why: 'You write down the thing, you tie it to a kite, and you cut the string. Then you have a drink with whoever wrote the same thing. It is always somebody.', beast: 'The Bird That Would Not', beat: '2110211021102211', bpm: 126, call: ['Have you got it?', 'I had it!'] },
  { id: 'lastprice', who: 'tessar', name: 'The Night of the Last Price', why: 'Once a year, we give things away. You must understand what this does to us. My brother has to be held.', beast: 'The Camel of Unknown Cost', beat: '2012012020120120', bpm: 112, call: ['What is it worth?', 'Nothing at all! Take it!'] },
  { id: 'dimming', who: 'nuumi', name: 'The Dimming', why: 'We put out every lamp, one street at a time, until we can see one another properly. Then we light them again, rather quickly, for the guests.', beast: 'The Moth of Good Intentions', beat: '1000001010000010', bpm: 72, call: ['Who is there?', 'Everybody.'] },
  { id: 'roots', who: 'thessil', name: 'The Standing Still', why: 'We stand still together for one song. The song is short, for your sake. It used to be a winter.', beast: 'The Stag Who Is Mostly Hedge', beat: '2000000010001000', bpm: 60, call: ['How long?', 'Long enough.'] },
  { id: 'count', who: 'kyth', name: 'The Great Count', why: 'We count everybody. Not as the Registry does. We count you, and then we say: good.', beast: 'The Bee of Many Feet', beat: '2121212121212121', bpm: 132, call: ['All here?', 'All here!'] },
  { id: 'firstday', who: 'unowned', name: 'First Day Off', why: 'The first of us asked for a day off. They said: what would you do with it? It is a hundred and nine years later, and we are still finding out.', beast: 'The Engine With Nowhere to Be', beat: '2020112020201120', bpm: 120, call: ['What shall we do?', 'What would you like?'] },
  { id: 'longtable', who: 'tessar', name: 'The Long Table', why: 'Eight peoples, one table, and it goes round the corner. Whoever is sitting next to you is your cousin until morning. Choose badly, it is more interesting.', beast: 'The Beast of Eight Opinions', beat: '2011201220112211', bpm: 116, call: ['Whose table is it?', 'Move up!'] },
];
/** What is on, by the day of the planet's own calendar. */
export const feastOn = (day: number): Feast => FEASTS[(((Math.floor(day) * 4) % FEASTS.length) + FEASTS.length) % FEASTS.length]!;
/** From when to when, in hours: from before the lamps go up until after anybody sensible is in bed. */
export const FEAST_FROM = 17, FEAST_TO = 4;
export const feasting = (hour: number) => hour >= FEAST_FROM || hour < FEAST_TO;

/** The quarrel at the Commons: which pot goes on the fire in what order. Each cook will only live with some of them. */
export type Pot = 'fish' | 'bread' | 'sugar';
export const POTS: readonly Pot[] = ['fish', 'bread', 'sugar'];
export const WANTS: Record<'veshi' | 'korrum' | 'ithiri', { ok(o: readonly Pot[]): boolean; says: string; no: string; yes: string }> = {
  veshi: { ok: (o) => o.indexOf('fish') !== 2, says: 'I do not ask to be first. I only will not be last. Fish that has waited is not fish, it is evidence.', no: 'So the eel waits until the end of the day. No. He has suffered enough, he met me.', yes: 'That I can live with. I shall say so quietly, so that they do not think that they have won.' },
  korrum: { ok: (o) => o.indexOf('bread') > o.indexOf('sugar'), says: 'Bread needs the coals at their hottest, and that is after the sugar has been on. They flare. I will not say this to an Ithiri. You may not either.', no: 'The coals are not ready. The order is wrong. I am not angry. I am correct.', yes: 'Hot coals. Good. I would have said so to them myself, if we had been speaking.' },
  ithiri: { ok: (o) => Math.abs(o.indexOf('sugar') - o.indexOf('fish')) !== 2 && o.indexOf('sugar') !== 0, says: 'Never on a cold fire, so not first. And straight next to the fish, since she always leaves the lid off and the steam is just right. Do not tell her that it is the steam.', no: 'That will not spin. You can see that it will not spin. Well, I can.', yes: 'Oh, that flies. That positively flies. Who thought of it? It was not them, was it?' },
};
export const settled = (o: readonly Pot[]) => (Object.keys(WANTS) as (keyof typeof WANTS)[]).every((w) => WANTS[w].ok(o));
/** Word by lamp, as the Veshi send it: colours in a row, and what a row means. */
export const LAMPS = ['amber', 'teal', 'white'] as const;
export type LampWord = { say: string; row: readonly (0 | 1 | 2)[] };
export const WORDS: readonly LampWord[] = [{ say: 'Inspectors in the eel lane. Use the back stairs', row: [0, 0, 1, 2] }, { say: 'Papers are ready. Come after dark', row: [2, 1, 1, 0] }, { say: 'The Orus have a new baby, and it is not on any list', row: [1, 2, 0, 2, 1] }, { say: 'Somebody is asking for the net mender. Nobody knows her', row: [0, 2, 2, 1, 0] }];
