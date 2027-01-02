import { hash32 } from '../../../core/rng';
import type { Outcome } from '../../../game/capital/reign';

/** What is on. One channel for a whole planet, round and round by the clock of play, so that the set in the studio, the screens in the street and the wireless agree. */
export type ShowId = 'news' | 'weather' | 'game' | 'cook' | 'drama' | 'kids';
/** What he would like to hear, what is said when fewer people are frightened, and what is said when nobody is. */
export type Mood = 'firm' | 'loose' | 'free';
export const moodOf = (grip: number, end: Outcome | null): Mood => (end === 'free' || end === 'usurped' ? 'free' : end === 'straight' ? 'firm' : grip >= 60 ? 'firm' : grip >= 25 ? 'loose' : 'free');
/** `p` is which of the show’s pictures goes with it. */
export interface Beat { who: string; line: string; p: number }
interface Show { id: ShowId; /** Long enough to say everything once: all six go round in under six minutes, so that whoever stays for a while sees more than two. */ secs: number; name: Record<Mood, string>; beats: Record<Mood, readonly Beat[]> }
const b = (who: string, line: string, p = 0): Beat => ({ who, line, p });
export const CAST = { news: 'Hester Vale', game: 'Dickie Bright', cook: 'Auntie Brace', he: 'Colm Dray', she: 'Ravenna Stout', kids: 'Uncle Rule', bend: 'Mister Bend', man: 'Marl Tansy' } as const;
const N = CAST.news, G = CAST.game, C = CAST.cook, H = CAST.he, S = CAST.she, U = CAST.kids, B = CAST.bend, M = CAST.man;

export const SHOWS: readonly Show[] = [
  { id: 'news', secs: 65, name: { firm: 'The News', loose: 'The News', free: 'What Happened' }, beats: {
    firm: [b(N, 'Good evening. Everything went well today. Here is how.', 0), b(N, 'The Paramount opened a tower. The tower was very moved.', 1), b(N, 'Bread is plentiful. Those who have been standing outside the bakery since four are admiring it.', 2), b(N, 'The neighbours have a crooked border again. The fleet has been asked to lend them a ruler.', 3), b(N, 'There is room for everybody. That is the end of the item about room.', 1), b(N, 'A word about rumours. There are none, and here they are, denied in order.', 0)],
    loose: [b(N, 'Good evening. I have been given a sheet of paper. I will hold it up, so that you can see that I have it.', 0), b(N, 'The tower opened today is straight. I am told to say that twice. It is straight.', 1), b(N, 'The bread queue on Ninth Street is, it says here, a dance. I have a cousin in that dance.', 2), b(N, 'The fleet has gone to help the neighbours. It says “help”. It has been crossed out and written in again.', 3), b(N, 'There is a cough in the studio. It was me. I do that when I read certain words.', 0)],
    free: [b(N, 'Good evening. I am Hester Vale. I have said that for eleven years and it is the only part I believed.', 0), b(N, 'Corrections. This will take until Thursday week.', 0), b(N, 'The tower leans. It has always leaned. People are taking it in turns to hold a hat up against it.', 1), b(N, 'There is a queue for bread on Ninth Street, of about two hours. Take a book. I recommend one.', 2), b(N, 'We have found the settlers’ real letters, the ones that were never delivered. We are going to read out all of them.', 3), b(N, 'And it rained. Nobody had been told that it would, as we did not say. Sorry about your washing.', 0)] } },
  { id: 'weather', secs: 39, name: { firm: 'The Weather as He Would Like It', loose: 'The Weather', free: 'The Weather, Probably' }, beats: {
    firm: [b(M, 'Twenty-one degrees. Everywhere. At all times.', 0), b(M, 'Rain has been spoken to, and has apologised.', 1), b(M, 'Wind will be from behind him, and at his best side.', 2)],
    loose: [b(M, 'Twenty-one degrees, and if you find yourself cold, that is a matter of attitude.', 0), b(M, 'What is coming through the studio roof is not rain. It is dry. It is a dry sort of wet.', 1)],
    free: [b(M, 'I have looked out of a window! I had not been allowed a window. It is cloudy!', 2), b(M, 'Rain after six. I can say rain! Rain, rain, hail, a bit of sleet. Oh, that is better.', 1)] } },
  { id: 'game', secs: 65, name: { firm: 'Is It Straight?', loose: 'Is It Straight?', free: 'Does It Matter?' }, beats: {
    firm: [b(G, 'It is the only game on the planet, so it is everybody’s favourite! IS! IT! STRAIGHT?', 0), b(G, 'Our champion is a clerk from the Ministry of Lunch. She has not blinked since the heats.', 1), b(G, 'Look at the line, madam. Not at me, madam. I am not in the competition.', 2), b(G, 'Correct! You keep your chair! The chair you came in with!', 1), b(G, 'Tonight’s star prize is a door. It is a very good door. You supply the wall.', 0)],
    loose: [b(G, 'It is straight if the card says it is. I have the card. Do not look at the line, look at the card.', 2), b(G, 'Our champion has said “I do not know”. That is not one of the answers, sir. There are two. Take your time. Do not take long.', 1), b(G, 'Big smile! Bigger! That is lovely. Is he all right?', 0)],
    free: [b(G, 'Welcome to Does It Matter? I used to do another programme. Nobody ever won that, if you noticed. There was no door!', 0), b(G, 'Tonight we have a banana, a river, and my brother’s nose. Points for whoever likes them best!', 2), b(G, 'You are all right! Everybody is right! I have not got the hang of this at all!', 1)] } },
  { id: 'cook', secs: 52, name: { firm: 'The Upright Kitchen', loose: 'The Upright Kitchen', free: 'Auntie Brace Makes Soup' }, beats: {
    firm: [b(C, 'Today, carrots. If yours is not straight, hold it under warm water and speak to it firmly.', 0), b(C, 'Lay them side by side. Not like that. Like a fence. Good. Nobody is going to eat this.', 1), b(C, 'Here is one I straightened earlier.', 0), b(C, 'The bean is a difficult vegetable. It has ideas. We do not use the bean.', 2)],
    loose: [b(C, 'Today, a carrot. Singular. The other one is for the camera.', 0), b(C, 'Some of you have written to ask about onions. They are round. I cannot help you.', 1), b(C, 'If you have no carrot, you may look at mine.', 2)],
    free: [b(C, 'Right. Get a pan. A big one. Get everything that is the wrong shape and put it IN.', 2), b(C, 'That is a turnip with two legs. I have waited nine years for that turnip.', 0), b(C, 'Sit down to eat it. Sit down! With your elbows out!', 1)] } },
  { id: 'drama', secs: 65, name: { firm: 'The Long Mile', loose: 'The Long Mile', free: 'The Long Mile' }, beats: {
    firm: [b(S, 'You have been gone for forty episodes, Brannock.', 0), b(H, 'I have been standing up straight, Odile. In the rain. For you. And for the Paramount, chiefly.', 1), b(S, 'But what of our house? It is on a bend!', 0), b(H, 'There is no bend. There was never a bend. I have seen to the bend.', 1), b(S, 'Hold me, Brannock! At arm’s length! In line!', 2)],
    loose: [b(S, 'Are you my husband, or the man who played him until Tuesday?', 0), b(H, 'I am Brannock. I have a letter that says I am Brannock.', 1), b(S, 'He had a different nose. I am not to mention the nose.', 2)],
    free: [b(S, 'Nine thousand episodes, Brannock, and I have never once asked how you are.', 0), b(H, 'I am tired, Odile. My name is Colm. I should like to sit on that chair. Is it real?', 1), b(S, 'It is! They got us a real one! Sit down! Oh, look at him sitting!', 2)] } },
  { id: 'kids', secs: 52, name: { firm: 'The Children’s Hour, for Grown-ups', loose: 'The Children’s Hour, for Grown-ups', free: 'Mister Bend’s Hour' }, beats: {
    firm: [b(U, 'Hello, grown-ups! Sit in a row! Who can tell me what is wrong with Mister Bend?', 0), b(B, 'I like going round corners!', 1), b(U, 'Oh dear. What do we do with Mister Bend, everybody? That is right. We put him in the box.', 2), b(B, 'It is dark in the box. But there are a lot of us.', 2)],
    loose: [b(U, 'Hello, grown-ups. Mister Bend is not here today. He has gone to a flat place, where he is happy.', 0), b(B, 'I am behind the curtain! Do not tell him!', 1)],
    free: [b(B, 'Hello! Uncle Rule is in the box! He went in by himself. He says it is nice to know where the sides are.', 1), b(B, 'Today’s letter is S! Look at it! LOOK at it!', 0), b(U, 'May I come out, Mister Bend? ...He says yes. He said yes at once.', 2)] } },
];
export const ROUND = SHOWS.reduce((n, s) => n + s.secs, 0);
export const showOf = (id: ShowId): Show => SHOWS.find((s) => s.id === id)!;
export interface Now { show: ShowId; name: string; /** Seconds in, and out of. */ t: number; secs: number; beat: Beat; /** Seconds into this line; whether it is new. */ bt: number; n: number; /** How many times everything has been round. */ round: number; next: ShowId }
/** What is on at a time of play. */
export function onAir(clock: number, mood: Mood): Now {
  const c = Number.isFinite(clock) ? Math.max(0, clock) : 0, round = Math.floor(c / ROUND); let t = c - round * ROUND, i = 0; while (i < SHOWS.length - 1 && t >= SHOWS[i]!.secs) t -= SHOWS[i++]!.secs;
  const s = SHOWS[i]!, L = s.beats[mood], each = 13, n = Math.floor(t / each); return { show: s.id, name: s.name[mood], t, secs: s.secs, beat: L[n % L.length]!, bt: t - n * each, n, round, next: SHOWS[(i + 1) % SHOWS.length]!.id };
}
/** Seconds until a show is next on: 0 while it is. */
export function until(clock: number, id: ShowId): number { let at = 0; for (const s of SHOWS) { if (s.id === id) { const t = clock % ROUND; return t >= at && t < at + s.secs ? 0 : (at - t + ROUND) % ROUND; } at += s.secs; } return 0; }
/** Which episode of the drama it is. */ export const episode = (round: number) => 9000 + round;

// ---- The wireless: Venar Prime One
export const DJ = { name: 'Ottoline Pax, Venar Prime One', css: '#ffb36b' } as const;
type Air = Mood | 'seized' | 'straight' | 'usurped';
export const PATTER: Record<Air, readonly string[]> = {
  firm: [
    'This is Venar Prime One, the only station, and by a strange chance the best. I am Ottoline Pax. That was a march. Here is a march.',
    'Traffic. All roads are straight and moving. If yours is not moving, it is because you have arrived.',
    'A listener writes: “Dear Ottoline, can you play something slow?” No. It would be noticed.',
    'The time is whatever it says on the Ministry. Chins up, those of you with chins.',
    'If you have lost a relative at a parade, please do not ring us. Ring the parade.',
    'And now four minutes of applause, recorded live. I know that it is the same four minutes. So do they.',
    'I have been asked to read out the birthdays. There is one. It is his. It is every month now.',
    'The following noise is not a fault with your set. It is the national cornet.',
  ],
  loose: [
    'Ottoline Pax, Venar Prime One. I am going to play a march, but I am going to play it a little late.',
    'A listener writes: “What is the scratching in the background?” That is a censor, darling. He has a very old pencil.',
    'The next record has been withdrawn. I am telling you what it would have sounded like: lovely.',
    'Traffic. Cross Lane is closed for a spontaneous gathering. I am told it is not a gathering. It is very spontaneous, though.',
    'If you can hear this, open a window. Not for any reason. I just like to think of all the windows.',
    'I had a visit from two gentlemen, who like the station. They looked in all the drawers, they liked it so much.',
  ],
  free: [
    'Good morning, good evening, whatever it is where you are on this big daft ball. This is Ottoline, and I have nine thousand records that nobody was allowed to hear. Pull up a chair.',
    'Traffic. It is terrible. Everybody has gone out to see what is round the corner. Isn’t it marvellous?',
    'This one goes out to Subscriber 5,207, who is home. His cat knew him.',
    'The censor’s pencil is on my desk. I use it for the crossword. Nine down is “bend”.',
    'That was the Commons Night Band, in one take, with somebody’s baby on it. We are keeping the baby.',
    'A lady rang to say that she misses the marches. I played her one. We both had a bit of a cry and then she said no, that will do.',
    'Will whoever took the big letters off the front of Studio One please keep the R. We have no use for it.',
  ],
  seized: [
    'Hello? This is not a test. This is the first thing on this frequency that has not been.',
    'If you have just come in: somebody is up the Mast. We do not know who. We think they are wonderful.',
    'They are trying to cut us off. They have gone to the wrong building. There is a sign on it. We made the sign.',
    'Look out of your window. Go on. Everybody else is. Wave to them. There are forty billion of us, and we are all in.',
  ],
  straight: [
    'This is Venar Prime One. Ottoline Pax is on a walk. I am a recording. I will be with you from now on.',
    'There is a great deal of room now. There is an item about the room every hour. It echoes.',
    'The national cornet will play until further notice.',
  ],
  usurped: [
    'This is Ottoline. We have a new one upstairs. They seem all right. He seemed all right, for about a week.',
    'Somebody has taken down the portraits. We are leaving the nails in, just in case. No offence.',
    'A request, for whoever is sitting in the big chair tonight: “You Can Get Up From There, You Know”. It is an old one.',
  ],
};
export const airOf = (mood: Mood, end: Outcome | null, seized: boolean): Air => (seized ? 'seized' : end === 'straight' ? 'straight' : end === 'usurped' ? 'usurped' : mood);
export const patter = (a: Air, n: number) => { const L = PATTER[a]; return L[(n + (hash32(a.length, 7) % L.length)) % L.length]!; };

// ---- What is on the sheet, for whoever reads it
export interface Item { sheet: string; /** What the newsreader has found out. */ true: string; /** What the streets do about it. */ out: string; ward: 'stacks' | 'oldtown' | 'launch' | 'exchange' }
export const SHEET: readonly Item[] = [
  { sheet: 'There is no queue at the Water Office, and it is moving quickly.', true: 'The Water Office has four windows and opens one. The other three have a man asleep in each. Go at two, when they change over.', out: 'At two o’clock four hundred people are at the Water Office, and all four windows are open', ward: 'stacks' },
  { sheet: 'A family of nine in the Stacks have given up their second room, out of joy.', true: 'They did not give it up. It was taken, with a stamp. Their name is Arkwell. The room is number 40,112 and it is empty. I have been to look.', out: 'The Arkwells are back in 40,112. Their neighbours carried the beds', ward: 'stacks' },
  { sheet: 'The Glorious Dominion’s settlers have arrived, and have found their new houses ready, with the kettles warm.', true: 'Think about the kettles. Somebody had just put them on.', out: 'At the launch fields people who had their boxes packed are standing and thinking about kettles', ward: 'launch' },
  { sheet: 'The Paramount wrote his own speech today, in one sitting, without help.', true: 'He had it written by four people. I am to say that there are three. There were four. Her name was Junia Loy.', out: 'In the old town somebody has written JUNIA LOY on a wall, and underneath it other people are writing other names', ward: 'oldtown' },
];

// ---- His speech, line by line, and the real recordings
export const SPEECH: readonly string[] = ['CITIZENS! I stand before you! On the floor! With nothing under me!', 'They said that there was no room! I say, there is room, and somebody is IN it!', 'I have seen a river that went round a hill! It had been doing it for YEARS! Nobody had said a word!', 'Chins! Up! More! You at the back, that is a neck!', 'I do not ask you to love me! I have it here in writing that you do!', 'Straight on! Over the neighbours! Through the soup! Into the future, which is ahead, where I have PUT it!', 'And when it is all quite straight we shall look along it, you and I, and see right to the end!', 'I thank me!'];
export const FLUFFS: readonly string[] = ['Is it on? Is it... who is that? Is that a BEE?', 'Why am I going down? I am going DOWN!', 'It says “pause here”. Pause here! Pause... oh.', 'There is a light on my head! Everyone can see my HEAD!', 'What is that noise? It is coming from ME!', 'My cape! It is on my FACE! Long live... somebody get it OFF!'];
/** What the sound man keeps in a biscuit tin. */
export const TAPES: readonly { name: string; line: string }[] = [
  { name: 'Take nineteen', line: 'Do I have to say “all of them”? It is a lot of them. Could it not be, “some of them, who will not mind”? ...No. No, all right. Nobody is writing that down, are they?' },
  { name: 'After the balcony', line: 'They were cheering before I came out. Did you hear? Before I came OUT. What are they cheering at? Who told them to? Me? ...Oh.' },
  { name: 'Testing, testing', line: 'Forty billion, in a city for nine. I know that it is the lifts. They have told me that it is the lifts. I cannot stand there and say it is the LIFTS. It has to be the neighbours.' },
];
