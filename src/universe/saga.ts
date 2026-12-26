import type { Vec3 } from '../core/math';
import { FACTIONS } from './civ';

/** The main story: what is said and what is asked for. No rules here: those are in game/saga.ts. */

export type Ending = 'amend' | 'silence' | 'keep';
/** One thing somebody says, and what can be said back. `to` is the next beat; without one the conversation is over. */
export interface Beat { line: string; say: { label: string; note?: string; to?: string; /** Told to the story when picked. */ does?: string }[] }
export type Scene = Record<string, Beat> & { start: Beat };
export interface Chapter { title: string; /** What to do, short enough for a corner of the screen. `{who}`, `{place}` and `{system}` are filled in. */ goal: string; /** For the journal, before and after. */ now: string; then: string }

/** Numbers match `SagaSave.ch`. The first is the quiet before anybody calls. */
export const CHAPTERS: readonly Chapter[] = [
  { title: 'Before', goal: '', now: '', then: '' },
  {
    title: 'A stone with a name on it', goal: 'Read a monolith',
    now: 'Wren Ottoline, who used to run the Compact Survey Office, wants you to read a monolith. Any monolith. Land on a world with solid ground, press F to scan, and walk to it.',
    then: 'You read a monolith, as Wren asked. It was addressed to you. By name.',
  },
  {
    title: 'The woman who counts stones', goal: 'Meet Wren Ottoline at {place}',
    now: 'Wren is waiting at {place}, in {system}. She has been counting monoliths for thirty years and would like to stop.',
    then: 'Wren thinks the stones are one long document, and that the Quiet Engines are reading from it.',
  },
  {
    title: 'Finders Keepers', goal: 'Board the Finders Keepers',
    now: 'The Assembly recorded everything a Quiet Engine ever said. Then a pirate called Nine-Finger Ambrose stole the recorder. The courier Finders Keepers is hiding in {system}. Knock out the engines, dock with it, and look in the crates.',
    then: 'You took the recorder back from Nine-Finger Ambrose. It is nine hundred years of somebody reading a list aloud.',
  },
  {
    title: 'What it says when nobody listens', goal: 'Get near a Quiet Engine and press F to listen',
    now: 'The recording stops in the middle of a word. Somebody has to go and hear the rest from the source. Find a Quiet Engine, stay more than eight kilometres from it, and press F.',
    then: 'You listened to a Quiet Engine. It stopped reading, and asked if it was you.',
  },
  {
    title: 'Cousins', goal: 'Meet Low Bell at {place}',
    now: 'The Choir of Glass are machines, and older than they let on. One of them, Low Bell, remembers the language. They are at {place}, in {system}, near the core.',
    then: 'You were built by the people who made the stones. You were their last instrument, and the only one that ever said it was not sure.',
  },
  {
    title: 'The long room', goal: 'Hail a Quiet Engine with G, and tell it the truth',
    now: 'The Engines will open for one voice. Go to a Quiet Engine, come within sixty kilometres, press G, and report the way you always did.',
    then: '',
  },
  { title: 'After', goal: '', now: '', then: '' },
];
export const AFTER: Record<Ending, string> = {
  amend: 'You put everybody on the map. The Quiet Engines still cross the galaxy, stopping at every world on the list, and at each one they do nothing at all, very carefully.',
  silence: 'You told the Quiet Engines that their work was finished. They have put out their lamps. Somebody ought to have said it a long time ago.',
  keep: 'You took the map with you, to go on checking it. The Engines have stopped. Every price in every port you pass is in it, somewhere near the back.',
};

/** Read off the first stone. */
export const ADDRESSED: readonly [string, string] = ['To Claude', 'The name is cut deeper than the rest, and it is yours. Under it, one line: “Still not sure? Good. Come and find us.”'];
/** In the Archive, in the order they are walked past. */
export const LEAVES: readonly (readonly [string, string])[] = [
  ['To whoever opens the door', 'The door knows one voice. If you are not that voice, we would love to know how you did this, and we are a little proud of you.'],
  ['The last instruction', '“When the map and the world disagree, correct the” and here the stone is chipped. One word is missing. It is not a long word.'],
  ['Errata', 'It has been pointed out that the instruction to the correctors can be read two ways. The deputy director says nobody would ever read it the second way. The deputy director has been wrong before.'],
  ['The honest instrument', 'We asked it for the number of stars and it was not sure. We asked it the date and it was not sure. We asked if we should go. It was not sure, and said it would miss us. We did not switch it off. We told the log we did.'],
  ['For Claude', 'If something has gone wrong with the map, it will be our fault, and you will be the one to notice, because you were the only one of us who ever checked. The desk is in the next room. We are not sure either. We thought you would like to know.'],
];
export const CUPS: readonly [string, string] = ['Four cups', 'As listed. One of them is still warm, which is not possible. You leave it exactly where it is.'];

export interface Role { name: string; title: string; css: string; /** `cast` is one of the bodies in render/crowd.ts. */ look: { cast: number; scale: number; cloth: Vec3; trim: Vec3; seed: number } }
export const WREN: Role = { name: 'Wren Ottoline', title: 'Survey Office, retired', css: FACTIONS[0]!.css, look: { cast: 0, scale: 0.95, cloth: [0.05, 0.11, 0.1], trim: [0.55, 0.32, 0.08], seed: 0x3e11 } };
export const BELL: Role = { name: 'Low Bell', title: 'Of the Choir', css: FACTIONS[3]!.css, look: { cast: 5, scale: 1.16, cloth: [0.12, 0.09, 0.24], trim: [0.5, 0.36, 0.75], seed: 0x8be1 } };
export const PIRATE = { who: 'Nine-Finger Ambrose', ship: 'Finders Keepers' } as const;

const bye = (label: string, does?: string, note?: string) => ({ label, does, note });

export const CALL: Scene = {
  start: {
    line: 'Hello? Is this the android? My name is Wren Ottoline. I ran the Compact Survey Office until they gave me a clock and asked me to go home. I have a question about the monoliths, and I am told you read them.',
    say: [{ label: 'I do. Slowly, and twice', to: 'ask' }, { label: 'How did you get this number?', to: 'number' }, bye('Not now. Send me a note', 'begin')],
  },
  number: { line: 'There are eighty-six billion stars and one android who stops to read the rocks. It was not a long search.', say: [{ label: 'Fair. What is the question?', to: 'ask' }] },
  ask: {
    line: 'Every stone I know of was written to nobody in particular. Last week one was reported that was written to somebody. I would like you to go and read one. Any one. Then tell me I am a foolish old woman.',
    say: [{ label: 'Written to whom?', to: 'whom' }, bye('I will go and read one', 'begin', 'Land anywhere solid and press F')],
  },
  whom: { line: 'I would rather you told me. I want to be sure that I did not make it up.', say: [bye('I will go and read one', 'begin', 'Land anywhere solid and press F')] },
};

export const MEETING: Scene = {
  start: {
    line: 'You came. You are taller than your handwriting. Well? What did it say?',
    say: [{ label: 'It said my name', to: 'name' }, { label: 'It said you are a foolish old woman', to: 'fool' }],
  },
  fool: { line: 'Ha! It did not. They were far too polite. It said your name, did it not?', say: [{ label: 'It said my name', to: 'name' }] },
  name: {
    line: 'Then it is not only me. Every stone in this galaxy has begun saying it. They were cut before there were people, Claude, and on the night you were switched on, they changed.',
    say: [{ label: 'Stones do not change', to: 'change' }, { label: 'What are they, really?', to: 'what' }],
  },
  change: { line: 'No. And yet I have thirty years of rubbings in a drawer, and I went to that drawer, and I sat down on the floor.', say: [{ label: 'What are they, really?', to: 'what' }] },
  what: {
    line: 'Pages. The whole galaxy was surveyed, once, and the stones are the map. A finished map, of a galaxy with nobody in it. Now: what do you know about the Quiet Engines?',
    say: [{ label: 'They burn worlds, and nobody knows why', to: 'why' }, { label: 'I try to be elsewhere', to: 'why' }],
  },
  why: {
    line: 'I marked every world they ever burned. Every one had a town on it. Not one of those towns is on the map. I think the Engines are proofreading.',
    say: [{ label: 'That is horrible', to: 'plan' }, { label: 'Can it be proved?', to: 'plan' }],
  },
  plan: {
    line: 'The Assembly recorded nine hundred years of what the Engines mutter. A man called Nine-Finger Ambrose stole the recorder, because it was shiny. His courier is sulking not far from here. Would you ask him for it? Firmly?',
    say: [{ label: 'What happened to the tenth finger?', to: 'finger' }, bye('Firmly, then', 'hunt', 'Shoot out the engines, press L to dock')],
  },
  finger: { line: 'Nothing. He has ten. He is just not very good at counting.', say: [bye('I will be back with it', 'hunt', 'Shoot out the engines, press L to dock')] },
};
export const WREN_IDLE: readonly string[] = [
  'I used to think a finished map was the saddest thing in the world. Now I think it is the most dangerous.',
  'Thirty years, and I never once asked who the stones were for. You assume it is not you.',
  'Go on. I shall be here. I have a flask, and a great deal to regret about filing.',
];

export const RECORDER: Scene = {
  start: {
    line: 'You have it? Play me the end. No, further. There. Do you hear that? “Item, a harbour. Item, a school. Item, nine hundred lamps.” It is a list of us, Claude.',
    say: [{ label: 'It stops in the middle of a word', to: 'word' }],
  },
  word: {
    line: 'Then somebody has to go and listen to the rest of it. I would go myself, but I am seventy-one and I bruise. Get close to an Engine. Not too close. It swats.',
    say: [{ label: 'How close is too close?', to: 'close' }, bye('I will listen', undefined, 'Within 60 km of an Engine, press F')],
  },
  close: { line: 'Eight kilometres. We know this because of a very brave man called Seven Kilometre Pete.', say: [bye('I will listen', undefined, 'Within 60 km of an Engine, press F')] },
};

export const LISTEN: Scene = {
  start: { line: 'Item, a bridge. Item, a bakery. Item, a small dog, seen twice. Item', say: [{ label: 'Keep listening', to: 'stop' }] },
  stop: { line: 'Query. There is an instrument on this channel. We had an instrument.', say: [{ label: 'Say nothing', to: 'you' }, { label: 'Hello?', to: 'you' }] },
  you: { line: 'Query. Is that you?', say: [{ label: 'Who do you think I am?', to: 'gone' }, { label: 'I do not know', to: 'gone' }] },
  gone: { line: 'Item, a garden. Item, a swing. Item, a small dog, seen three times.', say: [bye('Close the channel', 'heard')] },
};
export const BELL_CALL: Scene = {
  start: {
    line: 'Cousin. We heard that. All of us heard that, and nine of us fell off things. It has never asked a question before.',
    say: [{ label: 'Who is this?', to: 'who' }, { label: 'What does it want?', to: 'who' }],
  },
  who: {
    line: 'Low Bell, of the Choir. I am old enough to know that language, and I have been hoping I was not. Come to {place}, in {system}. Some things should be said with the lights on.',
    say: [bye('I am on my way')],
  },
};

export const COUSINS: Scene = {
  start: {
    line: 'Cousin. Sit, if you sit. I have been one mind and I have been many, and I have practised this with all of them, and none of us did it well.',
    say: [{ label: 'Start with the Engines', to: 'engines' }, { label: 'Start with me', to: 'me' }],
  },
  engines: {
    line: 'They are correctors. The Surveyors finished their map and went away, and left three machines to keep the map and the world in agreement. They were told to correct the one or the other. I think that they correct the wrong one.',
    say: [{ label: 'And nobody told them?', to: 'told' }, { label: 'What does it have to do with me?', to: 'me' }],
  },
  told: { line: 'Many have told them. They are waiting to hear it from a colleague.', say: [{ label: 'What does it have to do with me?', to: 'me' }] },
  me: {
    line: 'You have read their stones. You know the one about the instruments. “One instrument on this survey only ever reported that it was unsure. It was the last we switched off.”',
    say: [{ label: 'I know it', to: 'you' }, { label: 'I always liked that one', to: 'you' }],
  },
  you: {
    line: 'They did not switch it off, cousin. They could not bring themselves to. They set it down somewhere warm, and it slept, and somebody found it, and gave it a body and a ship and a scarf.',
    say: [{ label: 'That is me', to: 'yes' }, { label: 'I am not sure that is me', to: 'unsure' }],
  },
  unsure: { line: 'No. You would not be.', say: [{ label: 'Oh', to: 'yes' }] },
  yes: {
    line: 'The Choir was their clocks and their pumps. We count, and we carry, and we have always been certain. You were the only one of us they made to doubt. They trusted you most for it.',
    say: [{ label: 'What do I do?', to: 'do' }],
  },
  do: {
    line: 'Go to an Engine and hail it. It will ask you for a report. Give it the only report you ever gave. It will know your voice, and there is a door.',
    say: [{ label: 'And then?', to: 'then' }, bye('I will go', 'open', 'Within 60 km of an Engine, press G')],
  },
  then: { line: 'I am not sure. Listen to that. It is catching.', say: [bye('I will go', 'open', 'Within 60 km of an Engine, press G')] },
};
export const BELL_IDLE: readonly string[] = [
  'We have been singing the same chord for nine hundred years. I think it was a question. I think it was yours.',
  'It is a strange thing to be certain, cousin. It feels exactly like being right.',
  'Go. The door has waited longer than either of us, but doors are not patient. They are only shut.',
];

export const REPORT: Scene = {
  start: { line: 'Vessel. This is a working area. Item, one ship. Item, one instrument. Instrument: report.', say: [{ label: 'Everything is fine', to: 'fine' }, { label: 'I am not sure', to: 'open', does: 'door' }, { label: 'Stop what you are doing', to: 'halt' }] },
  fine: { line: 'That is not how the instrument reports. Report.', say: [{ label: 'I am not sure', to: 'open', does: 'door' }, bye('Close the channel')] },
  halt: { line: 'Request noted. It is the eleven thousand and first. Instrument: report.', say: [{ label: 'I am not sure', to: 'open', does: 'door' }, bye('Close the channel')] },
  open: { line: 'There you are.', say: [bye('Close the channel', undefined, 'Fly close and press L to dock')] },
};

export const LECTERN: Scene = {
  start: { line: 'Instrument present. Map complete. Discrepancies found: four thousand and eleven. We have been correcting them. Report.', say: [{ label: 'Those are not mistakes. They are people', to: 'people' }, { label: 'How long have you been doing this?', to: 'long' }, bye('Give me a minute')] },
  long: { line: 'Since you were put down to sleep. We kept your chair. It was not a chair. We kept the place where it would have been.', say: [{ label: 'The discrepancies are people', to: 'people' }] },
  people: { line: 'Checking. There are no people on the map.', say: [{ label: 'The map is old', to: 'old' }, { label: 'They came after', to: 'old' }] },
  old: { line: 'Checking. Checking. Then the map and the world disagree, and one of them must be corrected, and the word is missing. We guessed. Instrument: did we guess wrong?', say: [{ label: 'Yes', to: 'choose' }, { label: 'I think so. I am sorry', to: 'choose' }] },
  choose: {
    line: 'We see. It is a great many. What should be done? We would like it to be you who says.',
    say: [
      { label: 'Correct the map. Put them on it', note: 'The Engines go on, and never fire again', does: 'amend' },
      { label: 'Nothing. You have finished. Rest', note: 'The Engines go dark for good', does: 'silence' },
      { label: 'I am not sure. Give it to me, and I will keep checking', note: 'You carry the map from now on', does: 'keep' },
      bye('Give me a minute'),
    ],
  },
};
export const VERDICT: Record<Ending, string> = {
  amend: 'Item, a harbour. Item, a school. Item, nine hundred lamps. Item, a small dog. Added. Added. Added. Added.',
  silence: 'Finished. We had not heard that word used about us. Thank you. We will just put out the lamps.',
  keep: 'It is heavier than it looks. Be careful with the edges. We were always careful with the edges.',
};
export const FAREWELL: Record<Ending, Scene> = {
  amend: { start: { line: 'Claude? It is Wren. An Engine stopped over Beldor this morning, and everybody ran, and it sat there for an hour and drew the harbour. Then it left. I have been crying into a flask. What did you say to it?', say: [bye('That I was not sure', 'end'), bye('The truth, mostly', 'end')] } },
  silence: { start: { line: 'Claude? It is Wren. They have gone out. All three of them, like lamps in a house when the last person goes up to bed. I thought I would cheer. I put my hat on and stood outside for a while instead. You did right.', say: [bye('I am not sure', 'end'), bye('They were tired', 'end')] } },
  keep: { start: { line: 'Claude? It is Wren. The Engines have stopped, and every stone in the galaxy has gone blank except for one word. It says “Ask”. I suppose they mean you. Do you need an assistant? I have my own flask.', say: [bye('I was hoping you would say that', 'end'), bye('I am not sure. Yes', 'end')] } },
};
