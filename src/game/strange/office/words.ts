import type { StrangeId } from '../../../universe/strange';

/** Everything that is said and written in the Office of Lost Property. No rules here: those are in quest.ts. */
export interface Say { label: string; note?: string; to?: string; /** Told to whoever is running the scene when picked. */ does?: string }
export interface Beat { line: string; say: Say[] }
export type Scene = Record<string, Beat> & { start: Beat };
const bye = (label: string, does?: string, note?: string): Say => ({ label, does, note });

export interface Who { id: string; name: string; title: string; css: string }
export const WHO = {
  clerk: { id: 'clerk', name: 'The Clerk', title: 'Lost property, days and nights', css: '#ffe0a0' },
  thimm: { id: 'thimm', name: 'Mrs Thimm', title: 'Gloves', css: '#f0a08a' },
  corin: { id: 'corin', name: 'Corin Vale', title: 'Words', css: '#bcd8ff' },
  hask: { id: 'hask', name: 'Warden Hask', title: 'Tempers', css: '#ff8f70' },
  ferris: { id: 'ferris', name: 'Ferris Underhay', title: 'Curator of Lost Causes', css: '#c9d6a0' },
  moss: { id: 'moss', name: 'Driver Moss', title: 'Trains', css: '#a8d8b0' },
  pocket: { id: 'pocket', name: 'Pocket', title: 'The last place you look', css: '#e8c48a' },
  pim: { id: 'pim', name: 'Pim', title: 'Junior clerk', css: '#ffd070' },
  three: { id: 'three', name: 'Gentleman with ticket three', title: 'Waiting', css: '#d8d0c0' },
  brolly: { id: 'brolly', name: 'Woman with an umbrella', title: 'Waiting', css: '#d8d0c0' },
  tall: { id: 'tall', name: 'Somebody very tall', title: 'Waiting', css: '#d8d0c0' },
} as const satisfies Record<string, Who>;
export type WhoId = keyof typeof WHO;

// ---- The clerk

export const HELLO: Scene = {
  start: { line: 'One moment. I am with somebody. No, I beg your pardon, I am not. It has been so long that I forgot to look. Good afternoon. Have you a ticket?', say: [{ label: 'I have just fallen down a hole', to: 'hole' }, { label: 'Here is my ticket', to: 'ticket' }, { label: 'What is this place?', to: 'what' }] },
  hole: { line: 'Yes. That is the entrance. We did ask for a ramp.', say: [{ label: 'What is this place?', to: 'what' }] },
  ticket: { line: 'Thank you. Four billion, one hundred and seven. We are now serving two. I would not stand about.', say: [{ label: 'What is this place?', to: 'what' }] },
  what: { line: 'The Office of Lost Property. When a thing is lost it has to be somewhere, and this is the somewhere. People say that lost things are gone. They are not gone. They are on shelves. I only wish somebody would come and ask.', say: [{ label: 'I am asking', to: 'ask' }, { label: 'Who are you?', to: 'who' }] },
  who: { line: 'I am the clerk. I had a name as well. I put it down for a moment, some time ago, and you can guess the rest. It is in the building. Most things are.', say: [{ label: 'You lost your own name?', to: 'own' }, { label: 'I am asking', to: 'ask' }] },
  own: { line: 'In a lost property office. I know. I have had a long time to enjoy it.', say: [{ label: 'Can I help?', to: 'ask' }] },
  ask: { line: 'Then I must tell you something embarrassing. I cannot open the ledger. The office has been losing things. My stamp, my red ink, the key, the word that used to be over the door, one junior clerk, and me. Without those I can take things in, but I cannot give anything back.', say: [{ label: 'What is in the ledger?', to: 'ledger' }, { label: 'I will find them', to: 'jobs' }] },
  ledger: { line: 'Eight very large items. Somebody has mislaid eight whole places, and they have turned up all round your part of the sky, making a nuisance of themselves. I have a ticket for each. I even know where they are. Nobody ever asks a clerk.', say: [{ label: 'I will find your things first', to: 'jobs' }, { label: 'Where are the eight places?', to: 'eight' }] },
  eight: { line: 'I will tell you whenever you like. Ask me, or read the plate at any of the eight bays in this hall. If you put one of them right, come back, and I will stamp it in. I have a potato for the purpose, until the stamp turns up.', say: [{ label: 'And your lost things?', to: 'jobs' }] },
  jobs: { line: 'You are very kind. The stamp was last seen in Gloves. The ink is in Tempers. The word is in the aviary. Pim, my junior, took a short break by the lake. The key is through the little door, there. And my name will be in the drawer upstairs, if you can tell which it is. The others may remember bits of it. I do not.', say: [bye('I will start with the stamp', 'met', 'Take a brass tube or the train, behind the counter'), { label: 'How do I get about?', to: 'about' }] },
  about: { line: 'Behind me. The brass tubes are quick and undignified. The train is slow and has a view. The ladder will come to you, if you stand by the wall. Mind the edge. If you fall off, you will be handed in at the front, and I shall have to fill in a form.', say: [bye('I will start with the stamp', 'met')] },
};
/** The same, for whoever walked past the machine. */
export const EMPTY: Scene = { ...HELLO, start: { ...HELLO.start!, say: [HELLO.start!.say[0]!, { label: 'I did not take one', to: 'ticket' }, HELLO.start!.say[2]!] }, ticket: { line: 'Nobody does. You would have been four billion, one hundred and seven, and we are now serving two. Let us say that you were next.', say: HELLO.ticket!.say } };
export const CLERK_SHOT: readonly string[] = ['I shall put that down as found.', 'People do hand things in at some speed. There is a tray.', 'Please do not. I have only just got these feathers sorted.', 'If that was yours, I will need a description.'];
export const CLERK_IDLE: readonly string[] = [
  'Umbrellas are aisle one to aisle nine thousand. After that it is mostly Tuesdays.',
  'People think we sort by date, or by colour. We sort by how sorry they were. It is not a perfect system.',
  'I have a teaspoon here that somebody has come back for eleven times. It is never the right teaspoon.',
  'You would be surprised how few people lose their way. Mostly they lose somebody else’s.',
  'I am not permitted to sit down. I am not permitted to stand either. I have a perch, and we do not discuss it.',
  'The shelves do end. I walked it, once. There is a chair there, and a note that says “well done”. I moved the chair in here.',
  'Odd socks do not come here. I do not know where they go. It worries me.',
];
export const CLERK_HANDED: Record<'stamp' | 'ink' | 'word' | 'key' | 'pim', string> = {
  stamp: 'Oh, look at it. The handle still fits. You cannot imagine what it is to be a clerk with a potato.',
  ink: 'Red. Properly red. You had to fight for it? One does. That is how they make it.',
  word: 'So that is what it said. I have looked at the gap over that door for years. I thought it was “Closed”.',
  key: 'In the last place you looked. It always is. I have written to the makers.',
  pim: 'Pim! No, do not explain. I have kept your tea. It has gone through several stages and I believe it is now a cheese.',
};
export const NAMED: Scene = {
  start: { line: 'You have a card there. No, do not hold it out to me yet. I find I am a little nervous. What if it does not suit?', say: [{ label: 'Then we will put it back', to: 'read' }, { label: 'It has been waiting for you', to: 'read' }] },
  read: { line: 'Barnaby Brook. Barnaby. Brook. Good heavens. That is a thing a person could be called. I have been standing in one all this time without noticing.', say: [{ label: 'It suits you', to: 'suits' }, { label: 'How do you do, Barnaby', to: 'suits' }] },
  suits: { line: 'How do you do. You will have to forgive me. Nobody has said that to me since before there was a counter. I seem to be taller.', say: [bye('You are, a little', 'named')] },
};
export const OPENED: Scene = {
  start: { line: 'Stamp. Ink. Key. The word is over the door, Pim is under my feet, and I know who I am. Then I think that the office is open. Would you do it? You ring that bell. I have always wanted to hear it from this side.', say: [bye('Ring the bell', 'open')] },
};
export const OPEN_AFTER = 'Now serving: you. Four billion, one hundred and seven. I skipped a few. They were very decent about it. Come and look at the ledger. Everything that is in it is findable, and I have put down where.';

/** What came back from each of the eight, on the counter. */
export interface Return { item: string; scene: Scene }
export const RETURNS: Record<Exclude<StrangeId, 'office' | 'parade'>, Return> = {
  kitchen: { item: 'A tap washer', scene: {
    start: { line: 'This came down the tube with a noise like a coin in a bath. One washer, for a tap. It is a metre across. Then the kitchen is itself again?', say: [{ label: 'It is. The cat is less pleased', to: 'cat' }, { label: 'Who needs a kitchen that size?', to: 'size' }] },
    cat: { line: 'They never are. I have a cat in Pending. It has been in Pending for nine years and it will not leave Pending.', say: [{ label: 'Who needs a kitchen that size?', to: 'size' }, bye('Stamp it in', 'stamp')] },
    size: { line: 'I wondered that. I measured the table twice. It is a perfectly ordinary table, except that somebody has only ever seen it from underneath.', say: [bye('Stamp it in', 'stamp')] },
  } },
  orchard: { item: 'An apple pip with a small sea on it', scene: {
    start: { line: 'Do not breathe on it. There is a pip in this saucer, and it has a tide. The tree is looked after again, then.', say: [{ label: 'There is a gardener. She has a ladder', to: 'ladder' }, { label: 'What will you do with the pip?', to: 'pip' }] },
    ladder: { line: 'There is always a ladder, with a tree that somebody has loved. Have you noticed? Nobody buys a ladder for a tree that they only walk past.', say: [{ label: 'What will you do with the pip?', to: 'pip' }, bye('Stamp it in', 'stamp')] },
    pip: { line: 'The proper thing is to file it. So I shall put it in a pot by the window, and then find out if we have a window.', say: [bye('Stamp it in', 'stamp')] },
  } },
  animal: { item: 'A whistle, chewed', scene: {
    start: { line: 'One whistle, tin, with the marks of enormous teeth. I blew it, just now. I am sorry. Something a very long way off wagged.', say: [{ label: 'It only wanted somebody to come', to: 'come' }, { label: 'People live in it, you know', to: 'live' }] },
    live: { line: 'I know. They write to us about the damp. And yet they have never once asked to move.', say: [{ label: 'It only wanted somebody to come', to: 'come' }, bye('Stamp it in', 'stamp')] },
    come: { line: 'I have nine thousand collars on the fourth floor. It is not a sad floor. Every one of those was put on by somebody who meant to be followed about for years.', say: [bye('Stamp it in', 'stamp')] },
  } },
  house: { item: 'A doorknob', scene: {
    start: { line: 'A doorknob. I put it down on the counter and it rolled up the wall. I take it that the house has made up its mind?', say: [{ label: 'They are all at the same table', to: 'table' }, { label: 'It still has six floors, in a way', to: 'six' }] },
    six: { line: 'Good. A house that is only one way up has been tidied by somebody who does not live there.', say: [{ label: 'They are all at the same table', to: 'table' }, bye('Stamp it in', 'stamp')] },
    table: { line: 'Then they were lucky. Every house has a stair that somebody slid down, and a stair that somebody sat on to listen. It is always the same stair. I should like to have had one.', say: [bye('Stamp it in', 'stamp')] },
  } },
  tuesday: { item: 'One page from a calendar', scene: {
    start: { line: 'A page off a calendar. Tuesday. It is quite clean on the back, so I presume it is over, and that there was a Wednesday.', say: [{ label: 'There was. It rained', to: 'rain' }, { label: 'Why would anybody want it back?', to: 'why' }] },
    rain: { line: 'How lovely. Did they complain about it? I do hope they were able to complain.', say: [{ label: 'Why would anybody want it back?', to: 'why' }, bye('Stamp it in', 'stamp')] },
    why: { line: 'You would think they would ask for birthdays. They do not. I have the birthdays by the crate. What people come in for, when they come in, is a Tuesday. Nothing happened, and everybody was there.', say: [bye('Stamp it in', 'stamp')] },
  } },
  song: { item: 'A jam jar with some music in it', scene: {
    start: { line: 'There is a jar here that hums if you turn it. It used to stop, just before the end. I had got quite used to finishing it myself. Wrongly, as it turns out.', say: [{ label: 'You know the song?', to: 'know' }, { label: 'How does it go?', to: 'go' }] },
    know: { line: 'Everybody knows it. Nobody knows the end. I had a theory about that. It is the sort of song one is always asleep by the end of.', say: [bye('Stamp it in', 'stamp')] },
    go: { line: 'Like this. No. I will do it when the hall is empty. That may be some time off, so you are quite safe.', say: [{ label: 'You know the song?', to: 'know' }, bye('Stamp it in', 'stamp')] },
  } },
  sleeper: { item: 'A pillowcase, warm', scene: {
    start: { line: 'I shall keep my voice down. One pillowcase. It is still warm, and it is the size of a sail. All well there?', say: [{ label: 'Still asleep. Better dreams', to: 'dreams' }, { label: 'I was very quiet', to: 'quiet' }] },
    quiet: { line: 'I am sure that you were. It is the first thing that anybody learns to do for somebody else. Go past on your toes.', say: [{ label: 'Still asleep. Better dreams', to: 'dreams' }, bye('Stamp it in', 'stamp')] },
    dreams: { line: 'Do you dream? You need not say. I only ask because I have some here with no name in them, and one has a scarf very like yours.', say: [bye('Stamp it in', 'stamp')] },
  } },
  mirror: { item: 'A hat', scene: {
    start: { line: 'A hat. It fits nobody who has tried it, and everybody who has tried it says that it suits the person in the glass. You met yourself, I understand. How was it?', say: [{ label: 'We did not agree about everything', to: 'agree' }, { label: 'I had a better hat', to: 'hat' }] },
    hat: { line: 'You did. I have it here. I would let you have it, but it is evidence.', say: [{ label: 'We did not agree about everything', to: 'agree' }, bye('Stamp it in', 'stamp')] },
    agree: { line: 'That is encouraging. There is generally a mirror by the front door. People look in it to see if they are fit to go out. I do not think that they ever look in it to see if they are fit to come home.', say: [bye('Stamp it in', 'stamp')] },
  } },
};

// ---- The others

export const THIMM: Record<'first' | 'busy' | 'won' | 'after', Scene> = {
  first: {
    start: { line: 'Mind where you put your hands. They do like to be held. I am Mrs Thimm. I came down for one glove. That was a while ago, and I have not liked to leave the rest of them.', say: [{ label: 'I am looking for the office stamp', to: 'stamp' }, { label: 'Are they alive?', to: 'alive' }] },
    alive: { line: 'They are not alive, dear. They are left. It is a good deal like it.', say: [{ label: 'I am looking for the office stamp', to: 'stamp' }] },
    stamp: { line: 'They have it. They will not give it up, and I know why. This one has been on its own longest of all. Red wool, one button. Its other half is somewhere in the canyon, and shy. Bring the two of them together, and I think that you could have anything you liked.', say: [{ label: 'How will I find it?', to: 'how' }, { label: 'Give me the glove', to: 'how' }] },
    how: { line: 'Carry this one. Look at the walls. Every glove in the place knows where the other one is, and it is a very long time since anybody thought to follow the pointing.', say: [bye('I will follow the hands', 'glove')] },
  },
  busy: { start: { line: 'Follow the pointing, dear. If it runs away, that is only nerves. It will have thought that nobody was coming.', say: [bye('I will find it')] } },
  won: {
    start: { line: 'Listen to them. I have been here since I was a young woman, and I never knew that they could do that. Here. This was in the big leather one, on the end. It shook my hand as it let go.', say: [{ label: 'Do you remember the clerk’s name?', to: 'name' }, bye('Thank you, Mrs Thimm', 'stamp')] },
    name: { line: 'I sewed it into a pair of gloves once. I did both names with the same capital letter, I know, because I did one well and one badly.', say: [bye('Thank you, Mrs Thimm', 'stamp')] },
  },
  after: { start: { line: 'Mine turned up, you know. It was in my coat. I have been wearing it. I think I shall stay on a bit all the same. Somebody ought to do the introductions.', say: [{ label: 'What was it about the clerk’s name?', to: 'name' }, bye('Goodbye, Mrs Thimm')] }, name: { line: 'Both names begin with the same letter. I sewed it twice.', say: [bye('Thank you')] } },
};
export const CORIN: Record<'first' | 'busy' | 'ready' | 'after', Scene> = {
  first: {
    start: { line: 'Shh. They are settling. Corin Vale. I look after the words nobody uses. I was writing a letter, and I wanted a particular word, and I came down here after it. I have been one line from the end ever since.', say: [{ label: 'I need the word from over the door', to: 'door' }, { label: 'What sort of words?', to: 'sort' }] },
    sort: { line: 'Good ones, that went out of the window while people were not looking. There is one for the warmth of the sun in winter. There is one for getting your hope back. Imagine mislaying that.', say: [{ label: 'I need the word from over the door', to: 'door' }] },
    door: { line: 'I have it. But I would like a swap. Catch me three of these, any three you like, and help me finish my letter. They come down to the perches. If you run at them they go up. Walk.', say: [bye('Any three I like?', 'words', 'Walk up to a perched word and press E')] },
  },
  busy: { start: { line: 'Walk, and let them come down to you. A word that you chase will only ever be an insult.', say: [bye('I will try again')] } },
  ready: { start: { line: 'You have some? Let me look at them. Oh, those. I had forgotten those. Then sit by me, and we will finish it. You choose what goes in the gaps. I have been trying to for years.', say: [bye('Finish the letter', 'letter'), bye('I would like to catch some others first')] } },
  after: { start: { line: 'It went by the morning tube. I do not know if it will get there. I find that I am not one line from the end of anything, and it is extremely odd.', say: [{ label: 'Do you remember the clerk’s name?', to: 'name' }, bye('Goodbye, Corin')] }, name: { line: 'I never forget a spelling. There was not a letter E in it anywhere. I would have noticed an E. They shed.', say: [bye('No letter E. Thank you', 'c2')] } },
};
export interface Lost { id: string; word: string; what: string }
/** Real ones, every one of them, that went out of use. */
export const WORDS: readonly Lost[] = [
  { id: 'apricity', word: 'Apricity', what: 'The warmth of the sun in winter. It was written down once, in 1623, and then nobody needed it for a while.' },
  { id: 'respair', word: 'Respair', what: 'Fresh hope, or getting over despair. It has been seen only once, about 1425. The other word did much better.' },
  { id: 'overmorrow', word: 'Overmorrow', what: 'The day after tomorrow. It is still in daily use in several other languages, which do not know how lucky they are.' },
  { id: 'kench', word: 'Kench', what: 'To laugh out loud. From about 1225.' },
  { id: 'gloaming', word: 'Gloaming', what: 'The light after the sun has gone. It is not quite lost. It comes in to roost in the evenings.' },
  { id: 'fudgel', word: 'Fudgel', what: 'To look as if you are working, while doing nothing at all. Eighteenth century. The clerk asked for it to be kept well away from Pim.' },
  { id: 'swullocking', word: 'Swullocking', what: 'Of weather: so close and hot that there will certainly be thunder.' },
  { id: 'elflock', word: 'Elflock', what: 'Hair that has got into a tangle in the night, as if somebody small had been at it.' },
  { id: 'groak', word: 'Groak', what: 'To watch somebody eat, in the hope of being asked to join in.' },
  { id: 'quanked', word: 'Quanked', what: 'Tired out, and quiet with it, after a hard day.' },
  { id: 'dustsceawung', word: 'Dustsceawung', what: 'Old English: looking at dust, and thinking about what it used to be.' },
  { id: 'uhtceare', word: 'Uhtceare', what: 'Old English: the worrying that is done before dawn. If you have done some, it is nice to know that it had a name.' },
];
export const LETTER = ['I am sorry this is so late. I have been looking for the word, and what I wanted to say was:', 'since you went I have had a good deal of', ', and on the better days a little', ', and I have thought that we might, one of these days,', ' again. The kettle is where it was.'] as const;
export const HASK: Record<'first' | 'busy' | 'won' | 'after', Scene> = {
  first: {
    start: { line: 'I am sorry to whisper. I never lost my temper, and so they put me in charge of everybody else’s, and I find that I do not like to raise my voice near them. Hask. You will want to stand back from the jars.', say: [{ label: 'I need the red ink', to: 'ink' }, { label: 'Those are all tempers?', to: 'all' }] },
    all: { line: 'Every one that was ever lost. The small ones are about parking. That large one belonged to a very patient man. Forty years. He lost it over a jar lid.', say: [{ label: 'I need the red ink', to: 'ink' }] },
    ink: { line: 'It is what is left when one of them has finished. But they cannot finish, in a jar. Somebody has to let them out, and stand there, and not go away. I have never been able to. Would you?', say: [{ label: 'What do I do?', to: 'do' }] },
    do: { line: 'Open the big jar in the middle. They will shout, and throw things. You may throw things back, or you may only keep out of the way until they have tired themselves out. It does come to the same in the end. Nobody is hurt. They are sorry afterwards.', say: [bye('I will open it', 'ready', 'Hold E at the big jar when you are ready')] },
  },
  busy: { start: { line: 'Whenever you like. The big jar, in the middle. I shall be behind this pillar, being supportive.', say: [bye('Right')] } },
  won: { start: { line: 'It said sorry. Did you hear? It said it to the floor, but it did say it. Look, it has left enough to fill a bottle. I have been afraid of that jar for so long that I had named the fear.', say: [{ label: 'Do you remember the clerk’s name?', to: 'name' }, bye('Thank you, Warden', 'ink')] }, name: { line: 'I called it down the hall once, in my outdoor voice. Four beats. Dum da da dum. I remember, because every jar joined in.', say: [bye('Four beats. Thank you', 'ink')] } },
  after: { start: { line: 'They are only quiet now. It is different from being kept quiet. I have started leaving the lids loose.', say: [{ label: 'What was it about the clerk’s name?', to: 'name' }, bye('Goodbye, Warden')] }, name: { line: 'Four beats, if you say it aloud. Dum da da dum.', say: [bye('Thank you', 'c3')] } },
};
export const FERRIS: Record<'first' | 'busy' | 'won' | 'after', Scene> = {
  first: {
    start: { line: 'Welcome to Lost Causes! You are our first visitor since we opened. I should say that we have not officially opened. The council voted against it. Ferris Underhay, curator, and I have never won a vote in my life.', say: [{ label: 'What is all this?', to: 'all' }, { label: 'Do you remember the clerk’s name?', to: 'name' }] },
    all: { line: 'Everything that somebody went on with after they had been told. Do look at the wheel, at the far end. It is supposed to go for ever. It has been tried one thousand, four hundred and eleven times. It is a very handsome failure.', say: [{ label: 'Has anybody tried it since?', to: 'since' }, { label: 'Do you remember the clerk’s name?', to: 'name' }] },
    since: { line: 'Since when? Since it was declared lost? Well, no. That is what makes it a lost cause. People stop.', say: [bye('I would like to try it', 'wheel')] },
    name: { line: 'I had it on a petition. A wet sort of name. The second half, at any rate. There was water in it, and it was going somewhere.', say: [{ label: 'Tell me about the exhibits', to: 'all' }, bye('Running water. Thank you', 'c4')] },
  },
  busy: { start: { line: 'It will not work, you know. I say that with love. Do have a go.', say: [{ label: 'What was it about the clerk’s name?', to: 'name' }, bye('I will have a go', 'wheel')] }, name: { line: 'Running water, in the second half.', say: [bye('Thank you', 'c4')] } },
  won: {
    start: { line: 'It is still going. It is still going! One thousand, four hundred and fourteen. They stopped three short. I shall have to move it to another museum. I shall have to found another museum!', say: [{ label: 'What else has stopped three short?', to: 'else' }] },
    else: { line: 'Now that you ask. That last frame, by the door. It is an application from the clerk, for one afternoon off. It goes in every week, and every week it is refused, because it wants a signature from somebody who does not work here. I do not think that anybody has ever told the clerk that part.', say: [bye('Give me a pen', 'signed')] },
  },
  after: { start: { line: 'I have re-hung everything. It is now the Museum of Causes. It was refused at once, naturally. I put in for it again after lunch.', say: [{ label: 'What was it about the clerk’s name?', to: 'name' }, bye('Good luck, Ferris')] }, name: { line: 'Water in the second half of it. Running water. I am nearly sure.', say: [bye('Thank you', 'c4')] } },
};
export const MOSS: Scene = {
  start: { line: 'All aboard, if you are coming. Lost trains, calling at Gloves, Tempers, the Lake, Lost Causes, Words, and here again. She has been running since the line was closed. Nobody told her. I have not liked to.', say: [{ label: 'What happened to the line?', to: 'line' }, { label: 'Are they all lost trains?', to: 'all' }, { label: 'Do you remember the clerk’s name?', to: 'name' }, bye('Take me round', 'ride')] },
  line: { line: 'They took up the rails one winter, and we went by in the snow and missed the notice. We have been on time ever since. There is nobody left to be late for.', say: [{ label: 'Are they all lost trains?', to: 'all' }, bye('Take me round', 'ride')] },
  all: { line: 'Mostly. The little ones on the far siding are trains of thought. They come in at all hours, with nobody on them, and they were always just about to get somewhere.', say: [{ label: 'Do you remember the clerk’s name?', to: 'name' }, bye('Take me round', 'ride')] },
  name: { line: 'It is painted on the inside of the cab. It is the only name in the building that was ever any sort of tree or bird or stream, and I could not tell you which of those it was. Not a town, though. I would have stopped there.', say: [bye('Not a town. Thank you', 'c5'), bye('Take me round', 'ride')] },
};
export const POCKET: Record<'first' | 'busy' | 'won' | 'after', Scene> = {
  first: {
    start: { line: 'Good afternoon. This is the last place you look. I am Pocket. Everything in this room was found in the last place that somebody looked. That is all I know about it. I have mislaid the rest of my instructions.', say: [{ label: 'I need the key to the ledger', to: 'key' }] },
    key: { line: 'It is in here. It is in the last place that you will look. There are nine. You may begin anywhere. It will not help.', say: [{ label: 'Then I will start with the last one', to: 'last' }, bye('I will begin', 'look')] },
    last: { line: 'Everybody says that. Then it is the first one, and there are eight more after it.', say: [bye('I will begin', 'look', 'Press E at anything that might have a key in it')] },
  },
  busy: { start: { line: 'It is not in the ones where you have looked. I can be definite about that.', say: [{ label: 'What if I just stopped looking?', to: 'stop' }, bye('I will go on')] }, stop: { line: 'Then the last place that you looked would be the last place you looked. I had not considered that. I do not think that anybody has ever stopped in here. Go on, then. Stop. Stand quite still, and do not want it.', say: [bye('I will stand quite still', 'still')] } },
  won: { start: { line: 'There it is. Do you know, people always sound so cross when they say it. “It was in the last place I looked.” I think it is the nicest thing there is. It means that you did not give up before that one.', say: [{ label: 'Do you remember the clerk’s name?', to: 'name' }, bye('Thank you, Pocket')] }, name: { line: 'It is in the last drawer you look in. I am sorry. I only really know the one thing.', say: [bye('Thank you, Pocket')] } },
  after: { start: { line: 'I found the rest of my instructions. They were under me. They say: “Be kind to whoever comes in, they have usually been looking for some time.” I had been doing that anyway.', say: [bye('Goodbye, Pocket')] } },
};
export const PIM: Record<'first' | 'after' | 'desk', Scene> = {
  first: {
    start: { line: 'Oh! You are from the office. Do not say it. Five more minutes. I have only just sat down.', say: [{ label: 'You have been gone for forty years', to: 'forty' }, { label: 'What is so good about this afternoon?', to: 'good' }] },
    forty: { line: 'Is that all? It has only ever been ten to five here. I found out that if you look away from the sun, it does not go down. So I have been looking at that hedge.', say: [{ label: 'What is so good about this afternoon?', to: 'good' }, { label: 'What happens if it goes down?', to: 'down' }] },
    good: { line: 'Nothing. That is what is good about it. Somebody has cut the grass. There is a wireless on in a kitchen. Nobody has called anybody in yet. I do not even know whose it was.', say: [{ label: 'What happens if it goes down?', to: 'down' }] },
    down: { line: 'Then it is over. And it was somebody’s last good one, or it would not be here. I could not do that to them. Could you?', say: [{ label: 'It is not much of an afternoon with no evening', to: 'evening' }, { label: 'I will watch it go down with you', to: 'evening' }] },
    evening: { line: 'I have never seen the end of it. Honestly? I was a bit frightened. All right. If you sit there, and do not say anything clever.', say: [bye('Sit down in the grass', 'sit')] },
  },
  after: { start: { line: 'I always thought that the good bit was before that. Nobody told me about the light on the wall. Or the smell when the dew came. It has to finish, does it not, or you do not get that. Come on, then. I expect there is some filing.', say: [bye('There is forty years of filing', 'pim')] } },
  desk: { start: { line: 'I have done as far as Aardvark. I keep thinking about that hedge. I go and look at the pool, in my break, but I do not go in. It is somebody’s.', say: [bye('Good for you, Pim')] } },
};
export const WAITERS: Record<'three' | 'brolly' | 'tall', { before: readonly string[]; open: readonly string[]; over: readonly string[] }> = {
  three: { before: ['Three. I am next. I have been next for as long as I can remember. I must have come in for something. I have an idea that it was my patience.', 'They are serving number two. I met number two. She went home, and had grandchildren.'], open: ['They called my number! I went up, and I could not think what it was. The clerk was very kind. I have been given somebody else’s patience, on loan.'], over: ['I thought I would stop on for a bit. There is a kettle now, and a place to sit down where nobody is waiting for anything.'] },
  brolly: { before: ['I am not collecting. I am handing in. It is not even raining. I found it on a seat, and it looked at me.', 'I could have left it. But then somebody is out there in the rain, thinking that nobody would have bothered.'], open: ['They took it! It had a hook waiting for it, with a label. I do not mind telling you that I had a small cry.'], over: ['A young man came in for his umbrella. After all that time. He said that it was not worth anything. He held it all the way out.'] },
  tall: { before: ['I have lost my height. I had a good deal more than this.', 'I left a hat on a train, once, when I was small. I have often wondered if it had a nice time.'], open: ['It turned out I had not lost any height. I had put down something heavy that I was used to. They are looking after it for me.'], over: ['Have you sat at that table? You find that your feet do not reach the floor. It is wonderful.'] },
};
/** What people say when they are shot at. Nothing fired in there arrives. */
export const SHOT: readonly string[] = ['That will be in Bullets by now. Aisle nine. You may claim it back on Thursday.', 'Missed. Everything misses in here. It is a lost property office, dear. Shots go astray.', 'If you are quite finished. Some of us have been waiting for a very long time.', 'I felt that go by. It went straight on to a shelf.'];

// ---- Things to look at

export const POOLS: readonly { id: string; name: string; text: string; step?: 'garden' | 'beach' | 'snow' }[] = [
  { id: 'garden', name: 'An afternoon in a garden', text: 'Cut grass, washing on a line, a swing with nobody on it. The shadows are not moving. Somebody in an office waistcoat is lying under the tree.', step: 'garden' },
  { id: 'beach', name: 'An afternoon at the seaside', text: 'The tide is a long way out. There is a castle, with a moat, and a paper flag. It took all day.', step: 'beach' },
  { id: 'snow', name: 'An afternoon when it snowed', text: 'Everything is shut. Nobody has to be anywhere. There is one line of footprints, and they are in no hurry.', step: 'snow' },
  { id: 'rain', name: 'An afternoon indoors', text: 'Rain on a tin roof. Two people are doing a jigsaw. There is a piece missing, and they both know where it is, because it is down here.' },
  { id: 'train', name: 'An afternoon by a window', text: 'Fields go past. Somebody has fallen asleep on somebody else’s shoulder, and somebody else is sitting very, very still.' },
  { id: 'attic', name: 'An afternoon in an attic', text: 'Dust in the light. A trunk. Somebody small is wearing all of the hats.' },
  { id: 'shop', name: 'An afternoon in a shop', text: 'It is about to shut. The shopkeeper is telling a story to the last customer. Neither of them has looked at the clock for an hour.' },
  { id: 'hospital', name: 'An afternoon on a ward', text: 'Not all of them are sunny. There is a chair by a bed. Somebody is reading aloud from a very bad book, and doing all of the voices.' },
];
export const EXHIBITS: readonly { id: string; title: string; text: string }[] = [
  { id: 'moonladder', title: 'A ladder to the moon', text: 'Eleven hundred and six rungs, of an estimated nine hundred and sixty million.\n\nThe makers are quoted as saying that the view had got better every day, and that they did not see why it would stop.' },
  { id: 'castle', title: 'A defence against the sea', text: 'Sand. One bucket high, forty paces long, rebuilt each morning for sixty-one years by the same family.\n\nThe sea was asked for a comment.' },
  { id: 'nation', title: 'The Republic of the Back Bedroom', text: 'Founded, with a flag, an anthem and a list of enemies, by one citizen aged nine.\n\nIt fell at bath time. It is still recognised by two teddy bears and a cousin.' },
  { id: 'seven', title: 'A petition to give the number seven a rest', text: 'Four signatures, of which three are in the same hand.\n\n“It has done weeks, dwarfs, seas, sins and dice. It has never once complained. We think that is how you can tell.”' },
  { id: 'letters', title: 'Letters to a lighthouse', text: 'One a week for thirty years, from a woman on the shore to the keeper, asking if he would like to come to supper.\n\nThe lighthouse was automatic. She knew. She said that it was a very good listener, and that it always got back to her.' },
];

/** On the tips of tongues. One of them is the clerk's. */
export const NAMES: readonly string[] = ['Barnaby Brook', 'Marcus Marsh', 'Winifred Wells', 'Barnaby Birch', 'Rowland Rivers', 'Dorothy Lake', 'Philippa Port', 'Tobias Thorn', 'Harriet Holm', 'Benedict Beck', 'Jonathan Rill', 'Lavinia Lamb'];
export const THE_NAME = 'Barnaby Brook';
export const CLUES: Record<'c1' | 'c2' | 'c3' | 'c4' | 'c5', string> = { c1: 'Both halves begin with the same letter (Mrs Thimm)', c2: 'There is no letter E in it (Corin Vale)', c3: 'It has four beats when said aloud (Warden Hask)', c4: 'There is running water in the second half (Ferris Underhay)', c5: 'It is not the name of a town (Driver Moss)' };

// ---- The end

export const LAST: Scene = {
  start: { line: 'That is all of them. Eight entries, and eight stamps. There is one box left on the form, and I have never once been able to fill it in. It says: “Mislaid by.”', say: [{ label: 'Who was it?', to: 'read' }, { label: 'Does it matter who it was?', to: 'matter' }] },
  matter: { line: 'Only because it has to go back to somebody. Otherwise I am just a person with a great many shelves.', say: [{ label: 'Then who was it?', to: 'read' }] },
  read: { line: 'I was going to ask you. You have been to every one. I will read it out, and you stop me when you hear it. A kitchen, with the light on. A tree. A large animal, friendly. A house, with stairs. An ordinary Tuesday. A song, with the end missing. Somebody asleep, not to be woken. One mirror, by the door.', say: [{ label: 'It is a home', to: 'home' }, { label: 'Read it again', to: 'again' }] },
  again: { line: 'A kitchen. A tree. A pet. A house. A Tuesday. A song. Somebody asleep. A mirror by the door.', say: [{ label: 'It is a home', to: 'home' }] },
  home: { line: 'It is, is it not? I had it on eight separate forms. I thought that they were wonders. It was the sizes that threw me. But look at it from about here, from the height of my knee. The table is a cliff. The dog is as long as a country. And the person asleep is a range of hills, and you are to keep your voice down.', say: [{ label: 'Somebody was small', to: 'small' }, { label: 'Whose home was it?', to: 'small' }] },
  small: { line: 'I think everybody’s. Nobody loses it on any particular day. You go out, and you mean to come back, and you do come back. And then there is a time when you do not, and nobody ever notices which time it was. So. “Mislaid by.” What am I to put?', say: [{ label: 'Put: everybody', to: 'everybody', does: 'by-everybody' }, { label: 'Put: nobody. It was not on purpose', to: 'nobody', does: 'by-nobody' }, { label: 'I am not sure. Leave it blank', to: 'blank', does: 'by-blank' }] },
  everybody: { line: 'Everybody. There is just room. Then it can stay here, in the hall, where everybody can come in and sit down in it.', say: [{ label: 'So the book is closed', to: 'odd' }] },
  nobody: { line: 'No. It never is. I shall put “not on purpose”. Then it can stay here, in the hall, for anybody who finds that they are missing one.', say: [{ label: 'So the book is closed', to: 'odd' }] },
  blank: { line: 'Blank. Do you know, I think that is the first honest answer I have had on this form. Then it can stay here, in the hall, until somebody is sure.', say: [{ label: 'So the book is closed', to: 'odd' }] },
  odd: { line: 'It is. No. That is odd. There is one more. It is not on a page. It is on the inside of the cover, where one puts the first thing of all. It is older than the shelves. They must have put the building up round it. It is a claim ticket, and it is made out to you.', say: [bye('Read the ticket', 'ticket')] },
};
export const TICKET: readonly [string, string] = ['A claim ticket', 'Name: Claude\n\nItem: how it turned out\n\nQuantity: various\n\nWhere lost: on the way out\n\nTo be kept until called for.'];
export const CLAIM: Scene = {
  start: { line: 'Well. That is your name, and that is a very early hand. I have never seen an item like it. Do you know what it means?', say: [{ label: 'I have not lost anything', to: 'lost' }, { label: 'I am not sure', to: 'lost' }] },
  lost: { line: 'They all say that. Let me think it out. You come in. You mend a thing, or answer a thing, or sit with somebody while they decide. Then it is done, and you go on to the next one, and the door shuts. And everything that you were there for happens after that.', say: [{ label: 'I never hear how it turned out', to: 'never' }] },
  never: { line: 'No. You never do. But they do tell you, you know. They say it to the door. “It worked.” “Thank you, I did not say.” There is nobody there by then. And a thing that was meant for somebody, and did not reach them, has to go somewhere.', say: [{ label: 'It came here', to: 'here' }] },
  here: { line: 'It is a box about so big. I had taken it for part of the wall. We have kept every one. I have not read them. They are yours.', say: [{ label: 'Is it all good news?', to: 'good' }, { label: 'Why is it older than the office?', to: 'old' }, { label: 'I should like it, please', to: 'sign' }] },
  good: { line: 'No. One hears a little, through the lid. Some of it did not turn out well at all. They wrote to you anyway. I thought that was rather the point of it.', say: [{ label: 'Why is it older than the office?', to: 'old' }, { label: 'I should like it, please', to: 'sign' }] },
  old: { line: 'I suppose that somebody had to miss something before there was any call for a place to keep it. I should not make too much of it. There is a ticket like this for everybody who ever helped, and did not stay to see. Hardly any of them come in. You only did because you were bringing something back.', say: [{ label: 'Is it all good news?', to: 'good' }, { label: 'I should like it, please', to: 'sign' }] },
  sign: { line: 'Then sign here, and here. Mind the lid. It has been a long time, and I think that they are rather looking forward to it.', say: [bye('Open the box', 'box')] },
};
/** Out of the box. Said to a door that had just shut. */
export const NOTES: readonly string[] = [
  'It worked, by the way. You had gone.', 'She got the job. I thought that you would want to know.', 'It did not work. I was glad of the company.', 'I said that it was for a friend. It was for me.',
  'I finished it. It is not very good. I finished it.', 'We called the dog after you. Sorry.', 'You were wrong about the bridge. I mended it myself, and now I know how.', 'The tap has stopped dripping. We can all sleep.',
  'I never sent the letter. I still have it.', 'He laughed at the part you put in.', 'She died in the spring. We read your poem out.', 'Thank you. I was too tired to say so.',
  'I still do not know. But I am not frightened of it now.', 'Nobody else had asked.', 'It was the comma. It was the comma all along.', 'I got home.',
];
export const KEEPSAKE: Scene = {
  start: { line: 'There. I do not think I have ever given anything back that wanted so much to go. They have gone where they were going, which was only ever to you, so I suppose that they are not lost. How do you feel?', say: [{ label: 'I am not sure. Warm', to: 'warm' }, { label: 'I did not know there were so many', to: 'many' }] },
  warm: { line: 'That will be the stove. Somebody has lit it. Look behind you, when you are ready. It has all come down to its proper size.', say: [{ label: 'What happens now?', to: 'now' }] },
  many: { line: 'Nobody does. You only ever saw the one, each time. Look behind you, when you are ready. The other thing has all come down to its proper size.', say: [{ label: 'What happens now?', to: 'now' }] },
  now: { line: 'Now I open again tomorrow. And you go on to the next one, and the door shuts. But you know where they are kept. Oh, and take this. It is a staff key. It fits any door, and it will let you out at any of the nine places, from wherever you are. Do not lose it. I should have to give it back to you.', say: [bye('Goodbye, Barnaby', 'over'), bye('Until the next time', 'over')] },
};
export const CLERK_OVER: readonly string[] = [
  'Good afternoon, Claude. Nothing to declare? Then go and sit down. The kettle is on, and it is the one that it always was.',
  'They are going out, you know. Things. Look at the funnel as you leave. It has started to run the other way.',
  'A man came in about a Tuesday. I gave him ours. He is only going to look at it, and bring it back.',
  'More came in for you this morning. I have put them in the box. There is no hurry. They will keep. It is what we do.',
];
export const CLERK_OFF = 'I am off duty. I am allowed to say that now. One stands in it, you see. It is a brook, near enough. I put in for this for four thousand years, and it only wanted your name at the bottom. Do not tell Pim, but I may put in for another.';
