import { STRANGE, type StrangeId } from '../../../universe/strange';

/** What is done, what is next, and what has come back. Words left in the save are all it goes by, so it can be picked up anywhere. */
export type Away = Exclude<StrangeId, 'office' | 'parade'>;
export const EIGHT: readonly Away[] = ['kitchen', 'orchard', 'animal', 'house', 'tuesday', 'song', 'sleeper', 'mirror'];
/** The office's own lost things, in the order the clerk remembers them. */
export const OWN = ['stamp', 'ink', 'word', 'pim', 'key', 'name'] as const;
export type Own = (typeof OWN)[number];
export type Where = 'hall' | 'gloves' | 'tempers' | 'words' | 'lake' | 'causes' | 'last' | 'names' | 'garden' | 'beach' | 'snow';
export interface Book { has(w: string): boolean; /** Whether one of the eight has been put right. */ right(id: Away): boolean }
export interface Next { title: string; step: string; at: Where; /** Who or what to go to, by key. */ key?: string }

export const DEPARTMENT: Record<Where, string> = { hall: 'The hall', gloves: 'Gloves', tempers: 'Tempers', words: 'Words', lake: 'Afternoons', causes: 'Lost Causes', last: 'The last place you look', names: 'Names', garden: 'An afternoon in a garden', beach: 'An afternoon at the seaside', snow: 'An afternoon when it snowed' };
const RIDE = 'Take a brass tube or the train, behind the counter';

/** Handed back over the counter: carried until the clerk has it. */
export const held = (b: Book): Own[] => OWN.filter((o) => o !== 'name' && b.has(o) && !b.has(`gave-${o}`));
export const jobsDone = (b: Book) => OWN.every((o) => b.has(o));
/** Put right, and not yet stamped in. */
export const waiting = (b: Book): Away[] => EIGHT.filter((e) => b.right(e) && !b.has(`in-${e}`));
export const stamped = (b: Book) => EIGHT.filter((e) => b.has(`in-${e}`)).length;
export const missing = (b: Book) => EIGHT.filter((e) => !b.right(e));
/** Everything there is to do has been done, but for the last form. */
export const ripe = (b: Book) => b.has('open') && stamped(b) === EIGHT.length && !b.has('over');

/** What to do next, in plain words. */
export function next(b: Book, at: Where): Next {
  if (!b.has('met')) return b.has('took') ? { title: 'Lost property', step: 'Ring the bell on the counter and speak to the clerk', at: 'hall', key: 'bell' } : { title: 'Lost property', step: 'Take a ticket from the machine by the benches, or go straight to the counter', at: 'hall', key: 'machine' };
  if (b.has('over')) return { title: 'The office is open', step: 'Sit at the table, read what is in your box, or see how everybody is', at: 'hall', key: 'home' };
  if (at === 'garden' || at === 'beach' || at === 'snow') {
    if (at === 'garden' && !b.has('pim')) return b.has('sat') ? { title: 'An afternoon in a garden', step: 'Speak to Pim again', at, key: 'pim' } : { title: 'An afternoon in a garden', step: 'Find Pim, the junior clerk, under the tree', at, key: 'pim' };
    return { title: DEPARTMENT[at], step: 'Look about for as long as you like. Go back by the pool of light', at, key: 'pool' };
  }
  const in1 = waiting(b); if (in1.length && at === 'hall') return { title: 'Something has come in', step: 'Speak to the clerk, and stamp in what has come back', at: 'hall', key: 'clerk' };
  if (ripe(b)) return { title: 'The last form', step: 'Speak to the clerk', at: 'hall', key: 'clerk' };
  const got = held(b); if (got.length && at === 'hall') return { title: 'The clerk’s things', step: 'Hand the clerk what you have found', at: 'hall', key: 'clerk' };
  if (jobsDone(b) && !b.has('open')) return { title: 'Open the office', step: 'Speak to the clerk, then ring the bell', at: 'hall', key: 'clerk' };
  // Whatever is under way in the department they are standing in comes first.
  const here: Partial<Record<Where, Own>> = { gloves: 'stamp', tempers: 'ink', words: 'word', lake: 'pim', last: 'key', names: 'name' }, own = here[at], todo = OWN.filter((o) => !b.has(o)), go = own && todo.includes(own) ? own : todo[0];
  if (go) return job(b, go);
  const left = missing(b), n = left[0]; if (n) return { title: 'Eight lost places', step: `Put right ${name(n)}. Ask the clerk, or read the plates at the bays, to find out where each one is`, at: 'hall', key: 'ledger' };
  return { title: 'Something has come in', step: 'Speak to the clerk', at: 'hall', key: 'clerk' };
}
const name = (id: StrangeId) => STRANGE.find((s) => s.id === id)!.name;
function job(b: Book, o: Own): Next {
  switch (o) {
    case 'stamp': return { title: 'The office stamp', at: 'gloves', ...(b.has('paired') ? { step: 'Speak to Mrs Thimm in Gloves', key: 'thimm' } : b.has('glove') ? { step: 'Follow the pointing gloves in the canyon to the other red one', key: 'mate' } : { step: `Speak to Mrs Thimm in Gloves. ${RIDE}`, key: 'thimm' }) };
    case 'ink': return { title: 'The red ink', at: 'tempers', ...(b.has('calm') ? { step: 'Speak to Warden Hask in Tempers', key: 'hask' } : b.has('ready') ? { step: 'Open the big jar in Tempers, and stand up to what comes out', key: 'jar' } : { step: `Speak to Warden Hask in Tempers. ${RIDE}`, key: 'hask' }) };
    case 'word': return { title: 'The word over the door', at: 'words', ...(!b.has('words') ? { step: `Speak to Corin Vale in the aviary of words. ${RIDE}`, key: 'corin' } : caught(b) < 3 ? { step: 'Catch three words in the aviary. Walk up to them slowly when they perch', key: 'bird' } : { step: 'Take your words to Corin Vale, and finish the letter', key: 'corin' }) };
    case 'pim': return { title: 'The junior clerk', step: `Look in the pools at the lake of afternoons, and step into the garden. ${RIDE}`, at: 'lake', key: 'pool-garden' };
    case 'key': return { title: 'The key to the ledger', at: 'last', ...(b.has('look') ? { step: 'Look in the things in the little room until you find the key', key: 'look' } : { step: 'Go through the little door to the right of the counter, and speak to Pocket', key: 'pocket' }) };
    default: return { title: 'The clerk’s name', step: b.has('card') ? 'Take the card to the clerk' : 'Climb the ladder on the left wall, pull out the long drawer, and find the clerk’s name. The people in each department remember something about it', at: b.has('card') ? 'hall' : 'names', key: b.has('card') ? 'clerk' : 'drawer' };
  }
}
export const caught = (b: Book) => CAUGHT.filter((w) => b.has(`w-${w}`)).length;
const CAUGHT = ['apricity', 'respair', 'overmorrow', 'kench', 'gloaming', 'fudgel', 'swullocking', 'elflock', 'groak', 'quanked', 'dustsceawung', 'uhtceare'];
