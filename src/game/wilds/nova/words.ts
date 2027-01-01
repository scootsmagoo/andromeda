import type { Job } from './plan';

/** What everybody says. The interface stays plain; the rest of them have lived next to a fire for four hundred years. */
export const DOT = 'Dot Marrable, harbour', CRUMB = 'Mayor Crumb, Toast', CLUB = 'Commodore Pettifer, Kettle Rowing Club', LARK = 'Miss Lark, Number 9', IDA = 'Ida Pell, the lamp house', ORRIN = 'Orrin Pell, the lamp house', CSS = '#ffb27a';

export const HELLO = ['You came! Harbour here, Dot Marrable. It is having a turn. It has had turns before, but this one has a countdown.', 'Two calls to start with. Whichever you like first. I would say no pressure, but there is, it is about nine billion tons to the inch.'];
export const NAME: Record<Job, string> = { boats: 'Lifeboats adrift', tow: 'Toast is stuck', herd: 'Boats that will not leave', bus: 'School bus stopped', keep: 'The lamp house' };
export const CALLS: Record<Job, [string, string]> = {
  boats: [DOT, 'Seven lifeboats have lost their engines, off to one side of Warmside. Fly up close and they will throw you a line. The ferry has its door open.'],
  tow: [CRUMB, 'This is Toast. Our clamps are jammed, our engines are cold, and there is something coming up right underneath us. We would like to stop being Toast.'],
  herd: [CLUB, 'Kettle Rowing Club. We are leaving, we are leaving. Some of the members would just like one more look. Hurry them along, would you? Get right behind them.'],
  bus: [LARK, 'Number 9 here. Stalled, with twenty-two aboard, and it is spitting at us. The children think it is wonderful. I would like somebody large to stand in the way.'],
  keep: [DOT, 'That is everybody but the Pells. They keep the lamp house, at the bottom of the longest leg. They have stopped answering. They were always polite, before.'],
};
export const BOATS = { first: 'Line’s fast! Oh, this is much better. Mum, wave at the nice ship.', flare: 'Harbour to everybody: it is winding up for something. Get behind a shield. Any shield.', hit: 'We have come off! We are all right! We are going round and round!', others: 'The ferry’s own boat has fetched one in. Do not mind us.', done: 'That is all of them in. Warmside is casting off, look. It has not moved since it was built. Nobody told the hens.' };
export const TOW = { clamp: ['One off! The library is leaning.', 'Two! We can feel the draught.', 'That is the lot. We are standing here out of habit. Hook on and pull!'], pull: 'We are moving. Four hundred years, and somebody’s left the kettle on. Pull!', late: 'Two of the ferry’s tugs have come to help. You did the hard part.', away: 'That was our town square. I mean where it was. I mean, thank you.', done: 'Engines are lit! They say it smells of dust and mice. Toast is under way.' };
export const HERD = { said: ['All right, all right. No need to stand on my stern.', 'I was only looking. My gran proposed to my grandad under that spot.', 'Do you mind? Oh. It is quite big, is it not.', 'Going. Going! I just wanted one more picture.', 'You sound like my wife. She has gone already. Point taken.', 'Is that thing getting nearer or am I sentimental?'], others: 'The ferry is throwing a line to one of ours. Embarrassing. Carry on.', done: 'All members through the gate. Lower Kettle is away behind us. Three cheers for the ship with the bad manners.' };
export const BUS = { open: 'What is that? Is that a sail? Children, somebody has brought a sail.', good: 'They are cheering every one you catch. Tobias has made up a song. It has one word.', miss: 'The ferry got in the way of that one. They say never mind, they never liked that paint.', start: 'She has started! Everybody sit down. Tobias, sit DOWN.', done: 'Number 9, on the road, everybody aboard. I have counted twice. They would all like to wave now.' };

/** The Pells. Whatever is said to them, it ends the same way, but not for the same reason. */
export const PELLS = {
  hello: [ORRIN, 'Lamp house. Before you start: no, thank you. We have had a leaflet.'],
  ask: [
    { q: 'You have to leave. It is going out.', who: ORRIN, a: 'We know it is going out. We have written it down every night for fifty-one years. A bit dimmer, a bit redder. You do not walk out on somebody because they have got to that part.' },
    { q: 'What is it like down here?', who: IDA, a: 'Warm. You can grow tomatoes. In the evenings we turn the chairs round and it does its boiling, and Orrin says it is quiet tonight, and it never is. That is the whole of it. I would not change a day.' },
    { q: 'How long have you kept the lamp?', who: IDA, a: 'He lit it so I could find my way home from the late shift. I retired thirty years ago. He says he has not been told officially.' },
  ],
  why: [
    { id: 'book', q: 'Who writes down the last page?', who: ORRIN, a: ['Hm. Fifty-one years of it, and no last page.', 'You cannot see the end of a thing from inside it. No. You would want to be a bit further back, for that. Ida, where is the good pencil?'] },
    { id: 'lamp', q: 'They will need a lamp out there. It is dark.', who: IDA, a: ['Five towns, and not one of them has ever had a night. They will be walking into the furniture.', 'Orrin. Get up. We are not leaving, we are moving the lamp. It is quite different.'] },
    { id: 'hand', q: 'Then I will stay here with you a while.', who: IDA, a: ['You will do no such thing. You have people out there.', 'Oh, that was clever. Orrin, that was clever, look at them, sitting there. Now we have to go or it will be on our conscience. Bring the chairs.'] },
  ],
  hook: 'We are holding on to the kettle. Whenever you like.',
  up: [[ORRIN, 'It is standing up to see us off. Look at that, Ida.'], [IDA, 'I am looking. Mind the tomatoes.']] as [string, string][],
  out: [IDA, 'There. Turn the chairs round, love. We will watch it from here.'] as [string, string],
};
export const AWAY: Partial<Record<Job, string>> = { boats: 'Warmside', herd: 'Lower Kettle', bus: 'Ember Row' };
export const BRINK = 'Everybody is out. Everybody. Get to the front and lead them off, and do not look round until I tell you.';
export const RUN = { gone: 'It has gone quiet.', bang: 'GO. GO, GO, GO!', early: ['Straight on! Stay in the wake of the boats, it carries you!', 'It is all right to look back. Hold X. I would not, though.'], mid: ['Toast is still with us! Its chimneys are not!', 'The dust is catching light. Oh, that is beautiful. Do not stop.', 'The children want to know if you can go faster. So do I.'], late: ['It is thinning! Keep going!', 'Nearly. Nearly!'], hit: 'It broke right over you! You are still there! Boost!' };
export const AFTER = { quiet: [ORRIN, 'Twenty-one minutes past nine. Gone out.'] as [string, string], look: [IDA, 'No it has not, you old fool. Look at it.'] as [string, string], dot: 'Harbour. All towns answer. All boats answer. Would you look at that. It is somebody’s first birthday.' };
export interface Said { q: string; a: string }
/** Once it is a cloud, and they live in it. */
export const HOME = {
  dot: { name: 'Dot Marrable', title: 'Harbour, the Long Goodbye', line: ['There you are. We kept you a mooring. Nobody is allowed to use it, and everybody asks why, and then I get to tell it.', 'Same again? Some of the boats still like to fly it, on a quiet day. We use a recording for the bang.'] },
  pells: { name: 'Ida Pell', title: 'The lamp house', line: { book: 'He has finished the book. The last page only says: went out with a bang, see over. So now there is a second book.', lamp: 'It was dark for one night. One! Then he lit it, and all five towns came out and stood about. They had never seen a shadow move.', hand: 'You sat there as cool as you like and offered to stay. I still tell people. Orrin says you were bluffing. I say do not find out.' } as Record<string, string>,
    ask: [{ q: 'How are the tomatoes?', a: 'Blue. It is the new light. They taste the same. You have to shut your eyes.' }, { q: 'Do you miss it?', a: 'I look at that little thing in the middle, going like the clappers, and I think: it is not the same one. And then I think, well, nor are we. Come and sit down.' }] as Said[] },
  town: { boats: ['Warmside', 'The town clerk', 'Seven boats came in on your string, and my sister in the third. She has named a hen after your ship. It is the best hen.'], tow: ['Toast', 'Mayor Crumb', 'We had a vote on a new name, now that we are out of danger. Toast won again. We are putting up a statue of your towing hook.'], herd: ['Lower Kettle', 'Commodore Pettifer', 'The club has voted you a member. It means you have to be early for everything and leave late. You have the wrong half of that.'], bus: ['Ember Row', 'Miss Lark', 'Tobias still has the one-word song. It has a second verse now. It is the same word.'], keep: ['Mantelpiece', 'The town clerk', 'It is her birthday every time the lamp comes round, the little star. We have stopped counting candles. We gave the job to the Pells.'] } as Record<Job, [string, string, string]>,
};
