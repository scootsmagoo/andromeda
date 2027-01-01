import { Rng, hash32 } from '../core/rng';
import type { Culture } from './culture';
import { planHusk, type HuskPlan, type RoomSpec, type Spec, type TaleId, type ThingSpec } from './husk';
import { properName } from './names';

/**
 * What happened, in eleven places, and two ways each of them can have gone. Everything here is what is left lying about: who finds it puts it
 * together. The rooms one comes into first are much the same in all of them, and so are some of the papers, on purpose.
 */
export interface Told { tale: TaleId; twist: 0 | 1; names: string[]; /** Names of the two who matter most, where there are two. */ spec: Spec }
export type Lore = Pick<Culture, 'dishes' | 'home' | 'saying' | 'minder' | 'game' | 'feast' | 'oath'>;
const room = (id: string, fit: RoomSpec['fit'], sec: number, o: Partial<RoomSpec> = {}): RoomSpec => ({ id, fit, sec, ...o });
const note = (rm: string, k: ThingSpec['k'], id: string, label: string, title: string, text: string): ThingSpec => ({ k, room: rm, id, label, read: [title, text] });

/** Paper that means nothing, or nothing much, and may turn up anywhere. */
const STRAY: readonly (readonly [string, string])[] = [
  ['Duty roster', 'Monday: soup. Tuesday: soup. Wednesday: see Tuesday. Thursday has been crossed out and nobody will say by whom.'],
  ['A letter, not sent', 'You asked what it is like. It is like living in a cupboard with the nicest people in the world. I would like to come home now.'],
  ['Maintenance slip', 'Noise in east wall. Listened for an hour. Noise stopped when I did. Closed the ticket.'],
  ['Chess by radio, move 212', 'Knight takes bishop. I know you are asleep. I have known for six moves.'],
  ['List on the back of a manual', 'Things I will do first: walk until I get bored. Rain. Open a window. Not ask anybody whether I may open a window.'],
  ['Incident form 9', 'What happened? The door. Who was present? The door, and me. What could have been done differently? I could have been a different shape.'],
  ['Medical note', 'Three of them say they heard somebody in the corridor. Prescribed sleep. Heard it myself on the way back.'],
  ['Stores', 'Taken from stores: one lamp, one blanket, one spoon. Returned: one spoon. Would whoever has the lamp please put it on, so that I know where they are.'],
  ['Label, handwritten', 'Do not turn this off. I do not know what it does either, but last time there was a smell.'],
  ['Supply order', 'We asked for filters. They sent felt. We have made hats. Please send filters.'],
  ['Corner of a page', 'and if it knocks again I am going to answer it, because it would be rude by now not to'],
  ['Minutes', 'Item 1, the noise. Item 2, the other noise. Item 3, who keeps moving the chairs. No volunteers. Meeting closed early, lights.'],
];
const strays = (r: Rng, rooms: readonly RoomSpec[], n: number): ThingSpec[] => { const pool = [...STRAY], at = rooms.filter((q) => !q.bare && !q.deep && q.id !== 'lock'); return Array.from({ length: Math.min(n, at.length) }, (_, i) => { const [t, b] = pool.splice(r.int(0, pool.length - 1), 1)![0]!; return note(r.pick(at).id, r.pick(['frame', 'notice', 'frame'] as const), `s${i}`, 'Read the paper on the wall', t, b); }); };
const list = (l: readonly string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

type Make = (r: Rng, N: readonly string[], twist: 0 | 1, L: Lore) => Spec;
const MAKE: Record<TaleId, Make> = {
  /** Gone in one afternoon, and the soup still warm. */
  soup(r, N, tw, L) {
    const cook = N[0]!, gone = N.slice(1, 8), stew = L.dishes.find((d) => d.kind === 'stew')?.name ?? 'long stew';
    const rooms = [room('lock', 'lock', 0), room('mess', 'mess', 0, { size: 'l', from: 'lock', win: true }), room('bunks', 'bunks', 1, { from: 'mess', size: 'm' }), room('control', 'control', 1, { from: ['mess', 'bunks'], win: r.chance(0.5) }), room('plant', 'plant', 2, { from: 'mess' }), room('store', 'store', 2, { from: ['plant', 'mess'], size: 'm' }), room('cold', tw ? 'store' : 'med', 2, { from: 'store', size: 's', gate: 'lock' }), ...(r.chance(0.6) ? [room('cook', 'bunks', 1, { from: ['bunks', 'control'], size: 's' })] : [])];
    return { shape: 'star', secs: ['Kitchen', 'Quarters', 'Stores and cold room'], rooms, vents: 1, things: [
      { k: 'table', room: 'mess', id: 'table', label: 'Sit down at the table', v: 8 }, { k: 'stove', room: 'mess', id: 'stove', label: 'Lift the lid' },
      note('mess', 'notice', 'bell', 'Read the card by the bell', 'House rule', `Dinner is when somebody sits down. Not before, not after. If you sit, I hear the bell, and I come. If I do not come, the bell is broken. ${cook}`),
      note('control', 'desk', 'ship', 'Read the last page of the log', 'The last afternoon', `14:10. Relief ship down two months early. It can lift in one hour or not until spring.\n14:15. One bag each. Nobody argue.\n14:50. Head count at the ramp. ${list(gone)}. That is everybody.\n\nLower down, in another hand, pressed hard: That is seven. There are eight of us.`),
      note('bunks', 'locker', 'bag', 'Look in the open locker', 'An open locker', `Seven lockers are empty. This one is full. Aprons, all clean. A photograph of a great many people round one table. A ticket home, in the name of ${cook}, not used.`),
      note('store', 'shelf', 'count', 'Read the tally on the shelf', 'Kitchen tally', `Dinners cooked: 8, and 8, and 8. The strokes go down the wall and round the corner.\nDinners eaten: nothing, for ${r.int(5, 9)} years.\n\nThe last line says: The stove can do it without me now. I have shown it how. I am so tired. If they come, they will be hungry.`),
      { k: 'box', room: 'store', id: 'fuse', label: 'Take the bell fuse' }, { k: 'genny', room: 'plant', id: 'gen' }, { k: 'board', room: 'plant', id: 'board' },
      ...(tw ? [{ k: 'bed' as const, room: 'cold', id: 'nest', label: 'Look at the bed' }] : [{ k: 'pod' as const, room: 'cold', id: 'pod', label: 'Look at the sleeper' }]), { k: 'crates', room: 'cold', id: 'hoard', label: 'Open the best crate', loot: 'hoard' },
      note('cold', 'frame', 'recipe', 'Read the recipe', stew, 'Begin yesterday. Use everything. Do not count the bowls while it cooks, or there will never be enough. Serve it as if they were only late.'),
    ] };
  },
  /** The base that keeps rebuilding itself, from the wrong drawing. */
  builders(r, N) {
    const [a, b] = [N[0]!, N[1]!], guest = N.slice(2, 9), c = (id: string, size: RoomSpec['size'] = 'm', from: string[] = []) => room(id, 'bare', 0, { size, gate: 'cycle', len: [3.2, 3.2], bare: true, ...(from.length ? { from } : {}) });
    const rooms = [room('lock', 'lock', 0), c('one', 'm', ['lock']), c('two', 'm', ['one']), c('three', 'l', ['one', 'two']), c('four', 's', ['two', 'three']), c('five', 'm', ['three', 'four', 'one']), room('control', 'control', 0, { gate: 'cycle', len: [3.2, 3.2], from: ['four', 'five', 'three'] }), c('top', 'l', ['five', 'control', 'four'])];
    const card = (rm: string, i: number): ThingSpec => note(rm, 'frame', `c${i}`, 'Read the little card', 'A place card', `${guest[i]}. ${r.pick(['Not next to the generator.', 'Will cry. Put near a door.', 'Eats nothing round.', 'Deaf on the left, so left.', 'Keep away from the other one.', 'Will want to sing. Seat far from the microphone.', 'Brings a dog. There is no dog chair. Make a dog chair.'])}`);
    return { shape: 'knot', secs: ['Everything'], rooms, things: [
      note('lock', 'notice', 'back', 'Read the notice', 'To anybody new', `The fitters are rebuilding. They move the corridor while you are in it, and they put you where they like.\n\nWalk through BACKWARDS. They think they have already done you, and leave you alone.\n\nWe have stopped asking why there are so many chairs.`),
      ...Array.from({ length: 3 }, (_, i) => ({ k: 'seats' as const, room: 'one', id: `x${i}` })), card('one', 0), { k: 'toilet', room: 'two', id: 'w0' }, { k: 'toilet', room: 'two', id: 'w1' }, { k: 'seats', room: 'two', id: 'w2' }, card('two', 1),
      { k: 'seats', room: 'three', id: 'y0' }, { k: 'seats', room: 'three', id: 'y1' }, { k: 'table', room: 'three', id: 'y2', v: 9 }, card('three', 2), { k: 'box', room: 'three', id: 'groom', label: `Take the card that says ${b}` },
      { k: 'cake', room: 'four', id: 'cake', label: 'Look at the cake' }, card('four', 3), { k: 'seats', room: 'five', id: 'z0' }, { k: 'toilet', room: 'five', id: 'z1' }, { k: 'seats', room: 'five', id: 'z2' }, card('five', 4),
      { k: 'plan', room: 'control', id: 'plan', label: 'Look at the drawing it builds from' }, note('control', 'desk', 'eng', 'Read the engineer’s diary', 'Diary', `Nobody can find the plans, so I have put a sheet of mine on the pattern table to keep it from complaining. It is only until Friday.\n\nThe ship is early. We are to go tonight. We can do it on board, ${b} says, or at home, or anywhere. But I had counted on here. I had got as far as the chairs.\n\n${a}`),
      { k: 'box', room: 'control', id: 'bride', label: `Take the card that says ${a}` },
      { k: 'table', room: 'top', id: 'top', label: 'Look at the top table', v: 2 }, { k: 'seats', room: 'top', id: 'q0' }, { k: 'seats', room: 'top', id: 'q1' }, { k: 'banner', room: 'top', id: 'banner' }, { k: 'crates', room: 'top', id: 'hoard', label: 'Open the presents', loot: 'hoard' },
    ] };
  },
  /** A caretaker that still holds drills for a crew long gone. */
  drill(_r, N, tw) {
    const six = N.slice(0, 6), rooms = [room('lock', 'lock', 0), room('hall', 'hall', 0, { size: 'xl', from: 'lock', h: 4.2, win: true }), room('bunks', 'bunks', 0, { from: 'hall', size: 'l' }), room('mess', 'mess', 0, { from: ['hall', 'bunks'] }), room('plant', 'plant', 1, { from: ['hall', 'mess'] }), room('med', 'med', 1, { from: ['hall', 'bunks', 'plant'], size: 's' }), room('office', 'office', 1, { from: ['plant', 'med', 'mess'], size: 's' }), room('store', 'store', 1, { from: ['hall', 'mess'] })], where = ['bunks', 'bunks', 'mess', 'plant', 'med', 'store'];
    return { shape: 'spine', secs: ['Front', 'Back'], rooms, vents: 1, things: [
      { k: 'muster', room: 'hall', id: 'muster', label: 'Look at the muster board' }, { k: 'patch', room: 'hall', id: 'spot' }, { k: 'suits', room: 'store', id: 'rack', label: 'Touch the suit rack' }, { k: 'genny', room: 'plant', id: 'gen' }, { k: 'board', room: 'plant', id: 'board' },
      ...six.map((n, i): ThingSpec => ({ k: i % 2 ? 'box' : 'locker', room: where[i]!, id: `tag${i}`, label: `Take ${n}’s tag` })),
      note('mess', 'notice', 'three', 'Read the complaint', 'Complaint, signed by six', `Three drills a day. Three. One at four in the morning. We know where the muster point is. We could find it dead.\n\nAs from tonight nobody is getting up for it. ${list(six)}.`),
      note('office', 'desk', 'log', 'Read the alarm log', 'Alarm log', `1,109. Drill. Attended: 6.\n1,110. Drill. Attended: 4.\n1,111. Drill. Attended: 0.\n1,112. Not a drill. Attended: 0.\n1,112. Not a drill. Attended: 0.\n1,112. Not a drill.\n\n1,113. Drill. Attended: 0. It was not practised enough. It will be practised.`),
      note('med', 'cabinet', 'doc', 'Read the file', 'File', tw ? 'All six seen for cold feet and one for blisters. Advised against walking forty kilometres in the dark to get away from a bell. They were in very good spirits. They would not say where they meant to sleep.' : 'Six to be seen. Nothing to be done for any of them. The air went while they slept, all at once, and they will not have known. It carried every one of them out and laid them straight. It has asked me twice what it did wrong. I am the relief medic. I do not know what to tell it.'),
      ...(tw ? [note('store', 'sack', 'post', 'Look in the post sack', 'Post it could not read', `It has kept every letter, in order. None is addressed to it, so none is open. They are all addressed to it, in a way.\n\n"Dear machine. When the real one went we were all outside, in our socks, hiding from you. You got us out. You have never had such good attendance. We are all well. Please stop now. ${list(six)}."`)] : [note('store', 'sack', 'post', 'Look in the sack', 'Six blankets', 'Six blankets, washed, folded and labelled. It has washed them every week.')]),
      { k: 'crates', room: 'office', id: 'hoard', label: 'Open the long-service crate', loot: 'hoard' },
    ] };
  },
  /** Doors welded from this side, and somebody asking to be let out. */
  ward(r, N, tw) {
    const three = N.slice(0, 3), doc = N[3]!, cat = r.pick(['Biscuit', 'Gravel', 'Button', 'Turnip']), rooms = [room('lock', 'lock', 0), room('mess', 'mess', 0, { from: 'lock', size: 'l' }), room('bunks', 'bunks', 0, { from: 'mess' }), room('plant', 'plant', 0, { from: ['mess', 'bunks'] }), room('med', 'med', 1, { from: ['mess', 'plant'], size: 'm' }), room('ante', 'lab', 1, { from: 'med', size: 'm' }), room('ward', 'green', 2, { from: 'ante', size: 'xl', gate: 'weld', h: 3.6, win: true })];
    return { shape: 'spine', secs: ['Front', 'Medical', 'The ward'], rooms, vents: 0, things: [
      { k: 'genny', room: 'plant', id: 'gen' }, { k: 'board', room: 'plant', id: 'board' }, { k: 'speaker', room: 'ante', id: 'com', label: 'Talk into the intercom' }, { k: 'gauge', room: 'ante', id: 'air', label: 'Read the air gauge' },
      { k: 'shelf', room: 'ante', id: 'trays', label: 'Look at the food trays' }, { k: 'lever', room: 'ante', id: 'lamps', label: 'Turn on the sunlamps in the ward' },
      note('med', 'medbed', 'case', 'Read the chart on the bed', 'Case 4', `It comes in on a boot and it lives in the warm. It has no mouth. It learned to talk from the radio. It learned me in a day: my cough, my joke about the soup.\n\nIt does not know anything. It only knows what you said to it.\n\nSunlamps. One minute is plenty for it, and a bad tan for anybody else. ${doc}`),
      note('mess', 'notice', 'cat', 'Look at the photographs', 'Photographs', `${list(three)}, and the cat, asleep in a helmet. Underneath: ${cat}, acting commander.`),
      note('bunks', 'bunk', 'seal', 'Read the note on the pillow', 'Note', `${three[0]} welded the door because I asked. Nobody is to open it because it sounds sad. It is good at sad.\n\nIf I am wrong, then God forgive me, they are in there with four years of food and I have walked to the coast for nothing. ${doc}`),
      { k: 'frame', room: 'bunks', id: 'f2' }, { k: tw ? 'nest' : 'table', room: 'ward', id: 'in', v: 3, label: tw ? 'Look at what grew here' : 'Look at the table' }, { k: 'cabinet', room: 'ward', id: 'hoard', label: 'Open the drug safe', loot: 'hoard' }, { k: 'planters', room: 'ward', id: 'bed1' }, { k: 'medbed', room: 'ward', id: 'bed2' },
      note('ward', 'frame', 'end', 'Read the last page', 'The last page', tw ? `We went out by the roof on the second night, all of us, and the cat. ${doc} had already gone. It was still talking when we left. It was doing ${three[1]}. It was very good.` : `Day 1,461. It died the first week, we think of boredom. We have knocked every day since. ${three[1]} does the cat’s voice now, for company. We have eaten beans ${r.int(2, 4)} thousand times. Nobody came, and nobody came, and we do not blame them, we had told them not to.`),
    ] };
  },
  /** Air for three, and seven to breathe it. */
  vote(r, N, tw) {
    const seven = N.slice(0, 7), inks = ['green ink', 'a pencil, pressed so hard it went through', 'small neat capitals', 'red grease pen', 'a hand that leans over backwards', 'violet ink, with a blot', 'letters made of straight lines only'], rooms = [room('lock', 'lock', 0), room('bunks', 'bunks', 0, { from: 'lock', size: 'l' }), room('council', 'hall', 0, { from: 'bunks', size: 'xl', round: true, hole: true, bare: true }), room('mess', 'mess', 0, { from: 'council' }), room('plant', 'plant', 1, { from: 'council' }), room('control', 'control', 1, { from: ['council', 'plant'] }), room('reserve', 'store', 1, { from: ['plant', 'control'], gate: 'lock', size: 'm' })];
    return { shape: 'star', secs: ['Quarters', 'Plant'], rooms, vents: 1, things: [
      { k: 'ring', room: 'council', id: 'ring' }, ...seven.map((n, i): ThingSpec => ({ k: 'frame', room: i < 4 ? 'bunks' : 'mess', id: `h${i}`, label: 'Read the note', read: ['A note on the wall', `${r.pick(['Whose turn is it to wash up? It is mine. It is always mine.', 'If you borrow this again, ask. If you ask, yes.', 'Back at six. Do not wait for me. Well, wait a bit.', 'I have eaten the last one. I am not sorry. I am a little sorry.', 'Gone to look at the sky. Come too.', 'Please stop leaving me the good chair. I know what you are doing.', 'Happy birthday. It is not much. It is a stone.'])}\n\nSigned ${n}, in ${inks[i]}.`] })),
      { k: 'gauge', room: 'plant', id: 'gauge', label: 'Look at the air gauge' }, { k: 'genny', room: 'plant', id: 'gen' }, { k: 'board', room: 'plant', id: 'board' },
      note('control', 'desk', 'rule', 'Read the minutes', 'Minutes, all present', `Air until spring for three. There are seven of us.\n\nWe do it by paper. Everybody writes one name: the one who ought to stay. The three with most votes stay. The other four go out while it is dark, and nobody says anything.\n\nNo. Changed by show of hands. Write the name of one who ought to GO. It is more honest.`),
      note('control', 'console', 'cycles', 'Read the door log', 'Outer door, that night', `02:10. Opened from inside. One out.\n02:25. Opened from inside. One out.\n02:40. One out.\n02:41. One out.\n03:05. One out.\n03:30. One out.\n04:00. One out.\n\nIn: none.${tw ? '\n\n04:02. Outside microphone: voices, raised. 04:20. Outside microphone: laughing, continues for some time.' : '\n\n04:02. Outside microphone: nothing. 05:50. Outside microphone: nothing. Sunrise.'}`),
      { k: 'plinth', room: 'reserve', id: 'valve', label: 'Open the reserve' }, { k: 'crates', room: 'reserve', id: 'hoard', label: 'Open the sealed crate', loot: 'hoard' }, { k: 'tank', room: 'reserve', id: 'tk1' }, { k: 'tank', room: 'reserve', id: 'tk2' },
    ] };
  },
  /** Something that was in the ice, and is not. */
  ice(r, N, tw) {
    const who = N[0]!, boss = N[1]!, rooms = [room('lock', 'lock', 0), room('mess', 'mess', 0, { from: 'lock', size: 'l' }), room('bunks', 'bunks', 0, { from: 'mess' }), room('plant', 'plant', 0, { from: ['mess', 'bunks'] }), room('lab', 'lab', 1, { from: ['mess', 'plant'], size: 'l' }), room('cold', 'bare', 1, { from: 'lab', size: 'l', h: 4, bare: true }), room('bay', 'bay', 1, { from: ['cold', 'lab'], size: 'xl', h: 5 }), room('den', 'bare', 1, { from: ['lab', 'bay', 'mess'], size: 'm', bare: true })];
    return { shape: 'wind', secs: ['Quarters', 'Works'], rooms, vents: 2, things: [
      { k: 'genny', room: 'plant', id: 'gen' }, { k: 'board', room: 'plant', id: 'board' }, { k: 'block', room: 'cold', id: 'block', label: 'Look at the ice' }, { k: 'lever', room: 'lab', id: 'freeze', label: 'Turn the cold room down to freezing' }, { k: 'lever', room: 'cold', id: 'drop', label: 'Drop the cold room door', v: 1 },
      { k: 'hatch', room: 'bay', id: 'bay', label: 'Open the outer doors' }, { k: 'nest', room: 'den', id: 'nest', label: 'Look at the nest' }, { k: 'crates', room: 'den', id: 'hoard', label: 'Look through what it collected', loot: 'hoard' },
      note('lab', 'bench', 'find', 'Read the lab notes', 'Specimen 1', `Found at ninety metres, curled up. Eleven metres long. The ice round it is ${r.int(20, 80)} thousand years old.\n\nDay 9. It has a pulse. One beat an hour.\nDay 12. Two.\n\nHeat worries it. Light worries it. It moves when we move, and stops when we stop. I do not know if that is hunting or manners.`),
      note('cold', 'frame', 'claws', 'Look at the door frame', 'The door frame', tw ? 'The steel is scored a finger deep, on the inside, at the height of a person’s chest. The hinges were pulled in, not pushed out. It took a long time over it.' : 'Not a mark on it. The lock was undone with a key. The key is on its hook, and somebody has tied a ribbon to it.'),
      note('bunks', 'bunk', 'diary', 'Read the diary', `${who}’s diary`, tw ? `${boss} says it is only an animal. It learned the lock. It learned the vent. It waited by the food, in the dark, standing quite still, and when ${boss} stopped it stopped.\n\nWe are leaving it the base. It likes the heat now. God help whoever turns the heating on.` : `It sings when it thinks we are asleep. ${boss} means to cut it up for the company. I have the key. I have never stolen anything before.\n\nIt will be too hot for it in here. I have left everything off. Please, whoever you are, leave everything off.`),
      note('mess', 'notice', 'rules', 'Read the notice', 'Until the ship comes', tw ? '1. Nobody walks alone. 2. If you hear it stop, do not go and see why. 3. It will go where it is COLD if it has been hot for long enough. Use that. 4. There is no 4.' : '1. Who let it out? 2. We are not cross. 3. We are a bit cross. 4. It has taken all the spoons. 5. It goes where it is cold. Open something.'),
    ] };
  },
  /** The base under the base. */
  below(r, N, tw) {
    const up = N[0]!, crew = N.slice(1, 4), y = r.int(31, 44), D = { deep: true }, rooms = [room('lock', 'lock', 0), room('mess', 'mess', 0, { from: 'lock', size: 'm' }), room('control', 'control', 0, { from: ['lock', 'mess'], win: true }), room('bunks', 'bunks', 0, { from: 'mess', size: 's', bare: true }), ...(r.chance(0.6) ? [room('wash', 'wash', 0, { from: ['mess', 'control'], size: 's' })] : []),
      room('deck', 'hall', 1, { ...D, size: 'l', h: 2.9 }), room('bridge', 'control', 1, { ...D, from: 'deck', size: 'l', win: true }), room('galley', 'mess', 1, { ...D, from: 'deck', size: 'l' }), room('cabins', 'bunks', 1, { ...D, from: ['deck', 'galley'], size: 'l' }), room('farm', 'green', 1, { ...D, from: ['galley', 'cabins', 'deck'], size: 'l' }), room('engine', 'plant', 1, { ...D, from: ['deck', 'farm'], size: 'm' })];
    return { shape: 'star', secs: ['Weather station', 'Deck Two'], rooms, things: [
      { k: 'bed', room: 'bunks', id: 'b' }, { k: 'wardrobe', room: 'bunks', id: 'down', label: 'Look in the wardrobe' }, { k: 'lift', room: 'deck', id: 'up', label: 'Take the lift up' },
      note('mess', 'shelf', 'order', 'Read the grocery list', 'Order, weekly', `Station crew: one (me).\n\nPotatoes, 40. Socks, 3 pairs. Birthday candles, ${r.int(61, 69)}. Wool, blue. Reading glasses, strong.`),
      note('control', 'desk', 'meter', 'Read the meter book', 'Power', `Weather station, draws: 2.\nTotal, draws: 96.\n\nIn the margin: Do not query this. If head office queries this, say it is the kettle.`),
      { k: 'console', room: 'control', id: 'run', label: 'Look at the covered console' },
      note('bunks', 'notice', 'brief', 'Read the card behind the mirror', 'For whoever takes over from me', `They are well. They are called ${list(crew)}. They volunteered, once, to see whether people could live ${y} years in a ship. The study lost its money in the second year. Nobody had the heart to stop the stars.\n\nThey arrive this winter. I had meant to be here for it.\n\nThe button says ARRIVE. Go down first and see that they are decent. ${up}`),
      note('bridge', 'desk', 'book', 'Read the captain’s log', 'Captain’s log', tw ? `Year 2. The stars repeat. Every ninth day, at breakfast, there is the one like a teapot.\nYear 2, later. Talked it over. They work so hard on it up there. We have agreed not to notice.\nYear 20. We can hear him cough through the ceiling. ${crew[1]} has knitted him something. We do not know how to send it up.\nThis year. He has stopped coughing.` : `Year 1. The engines are so smooth that one forgets them.\nYear 20. We have agreed to be buried on the new world and not before.\nThis year. ${crew[1]} has sewn the flag. ${crew[2]} has written the speech. I have let it out a little and it still pinches, so has my jacket.`),
      note('galley', 'notice', 'cal', 'Look at the calendar', 'Calendar', `${y} years of days, crossed off one at a time. One is left. Somebody has drawn a small sun on it.`), { k: 'table', room: 'galley', id: 'gt', v: 3 }, { k: 'crates', room: 'engine', id: 'hoard', label: 'Open the landing stores', loot: 'hoard' }, { k: 'speaker', room: 'engine', id: 'hum', label: 'Look behind the engine' },
    ] };
  },
  /** It is haunted. It says so on the tickets. */
  hoax(r, N, tw) {
    const who = N[0]!, rooms = [room('lock', 'lock', 0), room('bunks', 'bunks', 0, { from: 'lock', size: 'm' }), room('ward', 'med', 0, { from: 'bunks', size: 'm' }), room('hall', 'hall', 0, { from: 'ward', size: 'l', hole: r.chance(0.5) }), room('chapel', 'bare', 0, { from: 'hall', size: 'l', bare: true }), room('back', 'office', 1, { from: ['chapel', 'hall', 'ward'], size: 's', gate: 'lock', bare: true }), room('gift', 'store', 1, { from: 'back', size: 'm', gate: 'none', bare: true })];
    return { shape: 'wind', secs: ['Front', 'Back of house'], rooms, things: [
      { k: 'daub', room: 'bunks', id: 'd0', v: 0 }, { k: 'daub', room: 'hall', id: 'd1', v: 1 }, { k: 'chair', room: 'chapel', id: 'rocker', label: 'Stop the chair' }, { k: 'mirror', room: 'hall', id: 'glass', label: 'Look in the mirror' }, { k: 'daub', room: 'chapel', id: 'd2', v: 2 },
      note('bunks', 'bunk', 'last', 'Read the last diary', 'The last diary', 'It is outside my door. It has my voice. It has my shoes. Tell my mother I was brave. Tell her I was very brave, and that the company would not pay for more than one reel of string, so please do not lean on the bat.\n\nThe last line has been crossed out, badly.'),
      note('ward', 'cabinet', 'tin', 'Look at the tin under the cabinet', 'A tin', 'Crimson gloss, outdoor, quick drying. Two thirds gone. On the lid in pencil: for the writing. NOT the good brush.'), note('hall', 'notice', 'cue', 'Read the sheet pinned behind the door', 'A sheet of times', '0:00 door. 0:20 child laughs. NO. Cut. Too much. 0:40 chains. 1:10 lights. 1:15 HER, left to right. 1:30 organ (mend organ). 2:00 they run, or they ask where the toilets are.'),
      { k: 'props', room: 'chapel', id: 'panel', label: 'Look behind the curtain' }, { k: 'console', room: 'back', id: 'desk', label: 'Look at the control desk' },
      note('back', 'desk', 'why', 'Read the letter on the desk', tw ? 'To head office' : 'To the bank', tw ? `Regret to report further phenomena. Two auditors left at a run. Strongly advise against sending a third. I shall of course stay on, alone, at the usual salary. ${who}.` : `I am confident that once people hear about it they will come. It is only a little out of the way. Visitors this year: none, but the year is young. ${who}, Director, Terrors of the Deep Survey.`),
      { k: 'crates', room: 'gift', id: 'hoard', label: tw ? 'Open the crate the auditors left' : 'Take something from the gift shop', loot: 'hoard' }, { k: 'shelf', room: 'gift', id: 'sh' }, { k: 'shelf', room: 'gift', id: 'sh2' }, { k: 'genny', room: 'gift', id: 'gen' },
    ] };
  },
  /** The last man’s very good garden. */
  garden(r, N, _tw) {
    const who = N[0]!, bot = 'Bucket', rooms = [room('lock', 'lock', 0), room('mess', 'mess', 0, { from: 'lock' }), room('bunks', 'bunks', 0, { from: ['mess', 'lock'] }), room('plant', 'plant', 0, { from: ['mess', 'bunks'] }), room('pumps', 'bare', 1, { from: ['plant', 'mess'], size: 'm', bare: true }), room('garden', 'bare', 1, { from: 'pumps', size: 'xl', round: true, h: 3.4, win: true, bare: true }), room('shed', 'shop', 1, { from: 'garden', size: 's' })];
    return { shape: 'spine', secs: ['House', 'Garden'], rooms, things: [
      { k: 'genny', room: 'plant', id: 'gen' }, { k: 'board', room: 'plant', id: 'board' }, ...['beans', 'roses', 'tomatoes'].map((n, i): ThingSpec => ({ k: 'wheel', room: 'pumps', id: `v${i}`, label: `Turn the ${n} valve`, v: i })),
      { k: 'planters', room: 'garden', id: 'beans' }, { k: 'roses', room: 'garden', id: 'roses', label: 'Look at the rose bed' }, { k: 'planters', room: 'garden', id: 'tomatoes' }, { k: 'armchair', room: 'garden', id: 'seat', label: 'Look at the chair' }, { k: 'cups', room: 'garden', id: 'cups', label: 'Look at the cups' },
      note('mess', 'notice', 'gone', 'Read the notice', 'Closing down', `Everybody out by the first. ${who} has asked to stay and water the garden until the company decides. The company has decided that it will decide later. That was ${r.int(22, 38)} years ago.`),
      note('shed', 'desk', 'book', 'Read the garden book', 'Garden book', `Water, every day. Beans 1. Roses 3. Tomatoes 2. The pump gives 6 and not a drop over, so do not be generous.\n\nI have taught ${bot} the watering. I have taught it tea. I have tried to teach it roses, but it is frightened of them, and quite right.\n\nI have dug the last bed myself, by the white ones. It is for me. ${bot} does not understand what it is for. Somebody will have to help it.`),
      note('bunks', 'frame', 'pic', 'Look at the picture', 'A picture', `${who}, holding a tomato the way other people hold a baby.`), note('pumps', 'frame', 'tags', 'Read the tags on the pipes', 'Three brass tags', 'BEANS. ROSES. TOMATOES. The pump beside them says: 6, TOTAL. Somebody has scratched under it: the book is in the shed.'),
      { k: 'crates', room: 'shed', id: 'hoard', label: 'Open the seed chest', loot: 'hoard' }, { k: 'barrel', room: 'pumps', id: 'p0' }, { k: 'tank', room: 'pumps', id: 'p1' },
    ] };
  },
  /** A tune with the last note missing. */
  tune(_r, N, tw) {
    const [a, b, c] = [N[0]!, N[1]!, N[2]!], rooms = [room('lock', 'lock', 0), room('mess', 'mess', 0, { from: 'lock', size: 'l' }), room('bunks', 'bunks', 0, { from: 'mess' }), room('radio', 'radio', 1, { from: ['mess', 'bunks'], win: true }), room('plant', 'plant', 0, { from: ['mess', 'bunks'] }), room('lab', 'lab', 1, { from: ['radio', 'plant'] }), room('pipes', 'bare', 1, { from: ['lab', 'plant'], size: 'm', bare: true }), room('quiet', 'bare', 1, { from: ['lab', 'radio', 'pipes'], size: 'm', bare: true, gate: 'weld' })];
    return { shape: 'star', secs: ['Quarters', 'Listening post'], rooms, vents: 1, things: [
      { k: 'genny', room: 'plant', id: 'gen' }, { k: 'board', room: 'plant', id: 'board' }, { k: 'keys', room: 'mess', id: 'keys', label: 'Play the keyboard' }, { k: 'speaker', room: 'mess', id: 'sp0' }, { k: 'speaker', room: 'bunks', id: 'sp1' }, { k: 'speaker', room: 'radio', id: 'sp2' }, { k: 'radio', room: 'radio', id: 'set', label: 'Listen to the receiver' },
      { k: 'pipe', room: 'pipes', id: 'pipe', label: 'Put a hand on the cold pipe', v: 4 }, { k: 'barrel', room: 'pipes', id: 'pb' },
      note('radio', 'desk', 'heard', 'Read the listening log', 'Listening log', `Seven notes, from nowhere in particular. Repeats. Stops short.\n\nDay 3. ${a} is humming it.\nDay 4. We are all humming it.\nDay 6. Nobody sleeps. It is not that it is frightening. It is that it does not END.`),
      note('bunks', 'bunk', 'try', 'Read the page of music', 'Attempts', `The same seven notes, written out forty times, with an eighth after each and every eighth crossed out.\n\nNot the red one. Not the yellow. ${b} says it has to go DOWN at the end. ${c} says that is what it wants you to think.`),
      note('mess', 'notice', 'hum', 'Read the notice', 'NO HUMMING', 'In the kitchen. In the corridor. In your head, if you can help it. Your face moves and we can tell.'), note('lab', 'bench', 'tone', 'Read the bench notes', 'The pipe', 'There is a cold pipe in the back that hums one note all night. It has hummed the same one since the place was built. Odd. When I stand next to it, I am not bothered by the tune at all. I shall tell the others when I have had some sleep.'),
      ...(tw ? [{ k: 'pod' as const, room: 'quiet', id: 'pod0' }, { k: 'pod' as const, room: 'quiet', id: 'pod1' }, note('quiet', 'frame', 'qn', 'Read the card', 'If it ever stops', `We have put ourselves under until it does. Wake us, please, if it ends well. ${list([a, b, c])}.`)] : [note('quiet', 'frame', 'qn', 'Read the wall', 'Written on the wall', `We have gone, each a different way, so as not to hear each other at it. ${list([a, b, c])}. If you ever find out how it ends, say so on the radio. Any channel. We will be up.`)]), { k: 'crates', room: 'quiet', id: 'hoard', label: 'Open the crate', loot: 'hoard' },
    ] };
  },
  /** A war that nobody has told them is over. */
  garrison(r, _N, tw) {
    const sides = r.pick([['the Upper Claim', 'the Lower Claim'], ['the North Shaft', 'the South Shaft'], ['the Blue Seam', 'the Long Seam']] as const), rooms = [room('lock', 'lock', 0), room('post', 'office', 0, { from: 'lock', size: 'm' }), room('hall', 'hall', 1, { from: 'post', size: 'xl', h: 4, hole: r.chance(0.6), bare: true }), room('bunks', 'bunks', 1, { from: 'hall', size: 'l' }), room('control', 'control', 1, { from: ['hall', 'bunks'], size: 'm' }), room('cells', 'cell', 1, { from: ['hall', 'control', 'bunks'], size: 'm' }), room('arms', 'store', 1, { from: ['control', 'cells', 'hall'], size: 'm', gate: 'lock' })];
    return { shape: 'spine', secs: ['Gate', 'Garrison'], rooms, vents: 2, things: [
      { k: 'speaker', room: 'post', id: 'sp', label: 'Answer the voice' }, { k: 'sack', room: 'post', id: 'mail', label: 'Look through the post bag' }, { k: 'console', room: 'control', id: 'pa', label: 'Read it out over the loudspeakers' }, { k: 'crates', room: 'hall', id: 'k1' }, { k: 'crates', room: 'hall', id: 'k2' }, { k: 'crates', room: 'hall', id: 'k3', at: 'mid' }, { k: 'rack', room: 'arms', id: 'rk' }, { k: 'crates', room: 'arms', id: 'hoard', label: 'Open the pay chest', loot: 'hoard' },
      note('post', 'notice', 'orders', 'Read the standing orders', 'Standing orders', `Hold until relieved. Nobody passes without the word.\n\nThe enemy is ${sides[1]}. They may come as friends. They may come with soup. You are not to be tempted. You are machines. You do not eat soup.`),
      { k: 'table', room: 'cells', id: 'chess', label: 'Look at the board', v: 0 }, { k: 'chair', room: 'cells', id: 'pris', label: 'Talk to the prisoner' },
      note('cells', 'frame', 'score', 'Read the scores', 'Chalk on the wall', tw ? 'Guard 4,011. Prisoner 4,012. Then, for eleven years: Guard plays both sides. Nobody has told the others. The guard is a good guard, and it would be a shame.' : 'Guard 4,011. Prisoner 4,012. Under it: same time tomorrow. Under that, in the other hand: where else would I be?'),
      note('bunks', 'locker', 'kit', 'Look in the locker', 'Kit, one', 'Oil, one tin, unopened since there was nobody to issue a second. A postcard of a beach. On the back: They say it is over by harvest. Save me some sand.'),
    ] };
  },
};

/** Everything about one of them that does not depend on how it is drawn. */
export function tellHusk(tale: TaleId, twist: 0 | 1, seed: number, L: Lore): Told & { plan: HuskPlan } {
  const r = new Rng(hash32(seed, 0x7e11)), names: string[] = []; while (names.length < 10) { const n = properName(r); if (!names.includes(n)) names.push(n); }
  const S = MAKE[tale](r, names, twist, L), spec: Spec = { ...S, things: [...S.things, ...strays(r, S.rooms, r.int(1, 3))] };
  return { tale, twist, names, spec, plan: planHusk(tale, twist, seed, spec) };
}
