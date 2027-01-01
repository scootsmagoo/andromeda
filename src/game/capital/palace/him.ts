import type { Ctx } from '../../field';
import type { Reign } from '../reign';
import { passage, type PalaceSave } from '../../../universe/capital/palace/rules';
import type { Mood } from '../../../render/strutt';

/**
 * An audience with Paramount Cassius Strutt, at home. He knows what has been done to him and by whom, as far as anybody has dared to tell him.
 * What he thinks of the player is kept (`like`), and it opens and shuts things. Three sides: the joke, the vanity, and now and then the man who signs.
 */
export const STRUTT = { name: 'Paramount Cassius Strutt', title: 'The Paramount, at home', css: '#ff6a70' } as const;
export interface Room { c: Ctx; R: Reign; S: PalaceSave; /** How he takes it: for whoever draws him. */ feel(m: Mood | 'sit'): void; /** Out, by the quick way. */ out(why: string): void; /** They came up without leave. */ bold: boolean }
type Opt = { label: string; note?: string; pick(): void };

/** Each thing he asks: an answer he likes, one he does not, and one nobody has tried. Numbers are what it does to his opinion. */
interface Ask { q: string; a: readonly (readonly [string, number, string])[] }
const ASKS: readonly Ask[] = [
  { q: 'You came up in the lift. Did you look down? I do not look down. I have a man who looks down, and he tells me.', a: [['It looks very straight from there', 1, 'It IS straight! Every street! I did that! Well, somebody did it, and I stood there!'], ['It looks small', -1, 'Small? SMALL? It is the whole planet! It is not small, you are far away from it! You should be closer and kneeling!'], ['You are afraid of stairs going down', 0, 'Who told you that? Who... I am not afraid of them. I do not care for their attitude.']] },
  { q: 'Look at the weight. It hangs in the middle. It has hung in the middle for eleven years. Do you know what that proves?', a: [['That you are in the right place', 1, 'Exactly the right place! They offered me other places. I said no, that one, where the weight is!'], ['That there is gravity', -1, 'Gravity was going on before me, and it was a SHAMBLES. Things fell any way they liked.'], ['That it is a weight on a string', 0, 'It is a string. Yes. My mother had one just like it, for the windows. This is a great deal more string.']] },
  { q: 'Do you see my chin?', a: [['It is the first thing I saw', 1, 'People say so! They come in, and they say, there it is! I hardly notice it. I think about it all day.'], ['Which one?', -1, 'There is ONE! There has always been one! There is one at a TIME!'], ['I see you', 0, 'That is not what I... people do not say that. Say something else.']] },
  { q: 'What do they say about me down there? Honestly. I shall know if it is honest, because I shall like it.', a: [['They say you never rest', 1, 'I rest standing! Write that down! Somebody write down that I rest standing!'], ['They say whatever keeps the lights on', -1, 'Hm. Then they shall have fewer lights. We shall see what they say to that.'], ['They go quiet', 0, 'Quiet. Yes. I have noticed that. I come into a room and it goes quiet. I used to think it was respect. I do still think so. I think so most evenings.']] },
  { q: 'I have moved the river again. It would not lie down. What would you do with a river?', a: [['Give it an order', 1, 'I DID! It kept on! So I gave the order to some engineers, and now it is a canal and it knows who I am!'], ['Leave it alone', -1, 'That is how one GETS rivers!'], ['Ask the people who fish in it', 0, 'They were asked to move. I was told they were very quick about it. I did not ask what quick means. One does not like to.']] },
];
/** Not funny. He does not know that there is anything odd about them. */
const COLD: readonly string[] = [
  'There is a street in the Stacks, where no two windows are the same size. Forty thousand people. I had it on my desk this morning. I initialled it. Then there was egg.',
  'People think I shout when I am angry. I shout when I am enjoying myself. When I am angry I write something down, quite small, and I hand it to somebody, and we have tea.',
  'There used to be a man who told me when I was wrong. I was very fond of him. I have his chair. Nobody sits in it, so you see I do have feelings.',
  'We have run out of room, you know. I open a cupboard and there is a family. And up there, all those worlds, and hardly anybody on them but other people.',
];

/** What he opens with, which is whatever was done to him last. */
function greeting(o: Room): string {
  const { c, R, S } = o, past = c.past.strange.parade ?? [], n = S.met;
  if (S.wedge && !S.seen.includes('leant')) { S.seen.push('leant'); return 'Stand still. No. Do not stand still, lean LEFT. Something has happened to my tower. Something has happened to the MIDDLE. It was there yesterday. Was it you? Do not answer. I have eleven people in a cellar who say it was them.'; }
  if (S.line > 10 && !S.seen.includes('said')) { S.seen.push('said'); return 'They say I said something on the balcony. I did not say it. I was in the bath. I have asked for a recording, and I must say I was very good. I do not want it done again.'; }
  if (past.includes('killed') && !n) return 'You! You are the one who killed me! I watched it from here, on the big screen, with a sandwich. Poor Dennis. He did the left side better than I do. Did you think I would stand out THERE? In front of PEOPLE?';
  if (past.includes('beaten') && !n) return 'Aha. The one who shot my lectern and then let me go. Only it was not me. It was Dennis. Dennis says you were very decent about it. Dennis has gone to live by the sea. I do not know why I am telling you about Dennis.';
  if (past.includes('laughed') && !n) return 'You were there. At the parade. When the chin came... when DENNIS’s chin came off. It was Dennis. It was glue. My chin does not use glue. I have not slept since, and I sleep standing up, so you can imagine the stairs.';
  if (past.includes('joined') && !n) return 'I know that chin! You stood beside me at the parade! Beside one of me. I have several. I was the one at home, thinking of it. You were very upright. I read the report. I read my part of the report.';
  if (o.bold) return 'Who is THAT? How did you get up here? There is a lift! There is a list for the lift! There is a man whose entire job is the LIST!';
  if (n === 0) return 'Come closer. Not that close. There. That is the spot, it is marked on the floor. You may look at me for as long as it takes. Most people need a minute.';
  if (S.like >= 3) return ['There you are! Nobody has stood on that spot properly since you left. I had it polished.', 'My favourite! Do not tell the others I have favourites. Tell them they are all second.', 'You again, good. I have had nobody to talk to but people who agree with me.'][n % 3]!;
  if (S.like <= -3) return ['You. I said you were not to be let in. I said it to the wrong person, evidently. They will be spoken to. They will be spoken to for years.', 'I have drawn a little picture of you, and bent it.', 'Say what you came to say. I have my hand near a bell.'][n % 3]!;
  return [`That is ${n + 1} times you have been up here. I have cousins I have seen less. I had them moved.`, 'Oh, it is you. Stand on the spot. Chin up. Higher. Now hold it while I think of something.', `${R.hold > 80 ? 'All sixteen wards, and not a curve in them. You may congratulate me.' : 'They tell me some of the wards are slouching. They tell me from further and further away.'}`][n % 3]!;
}

export function audience(o: Room) {
  const { c, R, S } = o, say = (line: string, options: Opt[], feel: Mood | 'sit' = 'proud') => { o.feel(feel); c.audio.blip(); c.talk.open({ ...STRUTT, line, options }); }, shut = () => { c.talk.close(); c.keep(); }, like = (k: number) => { S.like = Math.max(-5, Math.min(5, S.like + k)); };
  const first = greeting(o), n = S.met++; c.keep(); const pass = passage(S, R.side, R.s.rank); let asked = 0;
  const leave: Opt = { label: 'Bow, and go', pick: shut };
  const round = (): void => {
    if (asked >= 2) return close(); const Q = ASKS[(n * 2 + asked++) % ASKS.length]!;
    say(Q.q, Q.a.map(([label, k, back]) => ({ label, pick: () => { like(k); if (S.like <= -5) return rage(); say(back, [{ label: 'Go on', pick: asked === 1 ? cold : round }], k > 0 ? 'proud' : k < 0 ? 'cross' : 'lost'); } })));
  };
  const cold = () => say(COLD[n % COLD.length]!, [{ label: 'Say nothing', pick: round }, { label: 'How many people?', pick: () => { like(-1); say('What? I do not know. It is a list. One does not count a list, one signs it. Why are you looking at me like that? Do not look at me like that. Look at the chin.', [{ label: 'Look at the chin', pick: round }, { label: 'Keep looking at him', pick: () => { like(-1); say('There is a draught. Somebody has... is that window open? I do not feel... you may go on with what you were saying. You were saying how well I look.', [{ label: 'Go on', pick: round }], 'lost'); } }], 'lost'); } }], 'tender');
  const rage = () => { S.asked = false; c.shake(0.4); say('ENOUGH! I have been looked at in the WRONG WAY! Somebody take this person down! Not the lift! The lift is for people who go UP!', [{ label: 'Be taken down', pick: () => { shut(); S.like = -3; o.out('You have been shown out. He will have forgotten by tomorrow. His sergeants will not have.'); } }], 'cross'); };
  const close = () => {
    const opts: Opt[] = [];
    if (S.like >= 2 && !S.asked) opts.push({ label: 'Ask to come again', note: 'An invitation, in his own hand', pick: () => { S.asked = true; c.audio.confirm(); say('You want to come BACK? Nobody has... yes. Yes! Here. I have written it myself. It says “let this one up”. The t has a lovely cross on it.', [{ label: 'Take it', pick: () => { shut(); c.announce('An invitation from the Paramount', 'The guard at the lift will let you up from now on', 5); } }], 'tender'); } });
    if (R.side !== 'regime' && R.his) opts.push({ label: 'Ask what the work would be', note: 'He is looking for people', pick: () => say('Work? It is not work, it is MAKING ROOM! The fleet goes out, the neighbours are straightened, and my people move in, where the neighbours were. It is a very simple plan. I drew it with one line. Ask at the garrison, and tell them the chin sent you.', [{ label: 'Where do the neighbours go?', pick: () => say('Go?', [{ label: 'Leave it there', pick: shut }], 'lost') }, { label: 'I will think about it', pick: shut }]) });
    if (S.like <= 0) opts.push({ label: 'Tell him that his tower is held up by something', note: 'He will not like it', pick: () => { like(-2); say('It is held up by ME! What do you mean, something? Something what? How BIG a something? Get out! No, come back! No, get out! Somebody go and look! No, NOBODY go and look!', [{ label: 'Go', pick: shut }], 'cross'); } });
    opts.push(leave); say(S.like >= 2 ? 'You may stay and watch me look out of the window, if you like. I do it very well. There is a stool, but it is not for sitting on.' : pass ? 'That is all. You have had eleven minutes of me. People have had streets named after them for less. Straight ones.' : 'That is all. Go down. Not the way you came up, whatever that was.', opts);
  };
  say(first, [{ label: n ? 'Stand on the spot' : 'Stand where he says', pick: round }, ...(o.bold && !pass ? [{ label: 'Say that you are the new stand-in', pick: () => { like(1); say('The new one? They did not say... turn round. Walk. Say “chins up”. Hm. The voice is wrong, the face is wrong and you are the wrong size. You will do for the back row. Carry on.', [{ label: 'Carry on', pick: round }]); } }] : []), leave]);
}

/** Him, afterwards. */
export function aftermath(o: Room) {
  const { c, S } = o, f = S.fate, say = (line: string, options: Opt[] = []) => { o.feel('lost'); c.talk.open({ ...STRUTT, name: 'Cassius Strutt', title: f === 'blinds' ? 'Blinds, made to measure' : f === 'guide' ? 'Guide' : 'No fixed title', line, options: [...options, { label: 'So long', pick: () => c.talk.close() }] }); }; c.audio.blip();
  if (f === 'blinds') return say('Good morning. Blinds. Yes, it is me. Most people do not buy anything, they only stand there. One of them cried. I gave her a discount, and she threw it at me.', [{ label: 'Are you any good at it?', pick: () => say('No. The slats come out uneven. My mother’s did too. Everybody always said how nicely the light came in at hers, and I never understood that it was the same thing.') }, { label: 'Do you think about the lists?', pick: () => say('They read them to me. Every day at four. All of the names, somebody reads and I sit there. I asked for a chair without a back. I do not know why. It seemed wrong to lean.') }]);
  if (f === 'guide') return say('Welcome to the palace. Please mind the step, it is a perfectly ordinary step. On your left is a chair. I used to shout from it. Mrs Lisle says I am to say what was done here, and not what I meant by it.', [{ label: 'And what was done here?', pick: () => say('I signed things. That is the table. Here are some of them, under glass. You may take as long as you like, she says. People do take a long time. I stand here. It is the longest I have ever been looked at, and nobody has mentioned the chin.') }, { label: 'How are the tips?', pick: () => say('Somebody gave me a button. I have kept it. It is round.') }]);
  return say('Forty minutes I was on that weight. To and fro. Everybody I ever shouted at, one after the other, at about walking pace. Some of them waved. I was sick on a banner. It was my own banner.', [{ label: 'What did you see?', pick: () => say('The wards, from underneath myself. They go round, you know. The streets. If one sees them swinging, nothing is straight at all, it is all on the way to being somewhere else. I may have hit my head.') }, { label: 'What will you do now?', pick: () => say('They want to ask me some questions. There are eight hundred and eleven thousand million of them, one each. They are being very fair about it. We begin on Monday.') }]);
}
