import type { TalkOption } from '../../../ui/talk';
import { DAY, DROP, LIT, SOULS, TAKEN, type Day, type Who } from './day';
import type { SpotId } from './plan';

/** What the player has to find out, in the order the notebook keeps it, and how it is put there. Names of these are words in the save. */
export const LORE: readonly (readonly [string, string])[] = [
  ['bang', 'The station blows up at nine o’clock. It starts in the engine room. Then it is four minutes to nine again.'],
  ['met', 'The old woman at the clock remembers every Tuesday. Nobody else does.'],
  ['code', 'The engine room door code is 4419.'],
  ['wheel', 'The relief valve on the engine has no wheel on it, so nobody can open it.'],
  ['wheelman', 'Bram has the red wheel. He is using it to turn his ice cream churn.'],
  ['handle', 'Bram will swap the wheel for another handle. The crank from the barber’s chair fits.'],
  ['crank', 'Silas needs his crank until 8:57:30, when he lets the Captain down.'],
  ['noalarm', 'The alarm in the engine room did not ring. Its power cell is missing.'],
  ['cellman', 'Fen takes the alarm’s power cell at 8:57:18, to run the party lights.'],
  ['asleep', 'Odile, the engineer, is asleep in the engine room. She was up all night. Only the alarm would wake her.'],
  ['dry', 'The engine’s cooling water is shut off. The pipe comes from the growing room next door.'],
  ['waterman', 'Linnet has turned the engine’s water on to her flowers, so that they open by nine.'],
  ['pot', 'At 8:57:40 Linnet drops the blue pot and says “Blast and botheration! Not the blue one.”'],
  ['hid', 'Juno got a message at about 8:56:30 and hid it in the drawer in the radio room.'],
  ['left', 'The message says: the relief valve turns LEFT to open. Turned right, it breaks.'],
  ['saved', 'You stopped the bang. It is still Tuesday. Somebody is turning the clock back.'],
  ['tap', 'The woman at the clock taps the glass twice, as if she were knocking.'],
  ['party', 'The party at nine is for Ada Wick, who keeps the clock. She is thirty-two today. It is meant to be a secret.'],
  ['wife', 'Ada is Tobias’s wife. She went up to see to the clock this morning and he has not seen her since. She taps every clock twice.'],
  ['ada', 'The old woman is Ada. She has wound the clock back four million times, and got older each time. He has not.'],
  ['ask', 'Ada wants you to ask Tobias what he would do if his wife came back old.'],
  ['answer', 'Tobias says he would be cross for a minute that he had missed it, and then he would put the kettle on.'],
];
export interface Host {
  readonly day: Day; readonly over: boolean;
  has(k: string): boolean; learn(k: string): void;
  /** Carrying, today. */ holds(what: 'crank' | 'wheel' | 'cell'): boolean; give(what: 'crank' | 'wheel' | 'cell', yes: boolean): void;
  say(title: string, sub?: string, bad?: boolean): void; bye(): void;
  /** Ada has been told, and comes down. */ down(): void;
  chime(): void;
}
type Ask = [label: string, then: string | (() => void), note?: string] | false | undefined | '';
/** Something said, and what can be said back. */
export function speak(who: Who, H: Host, open: (v: { name: string; title: string; line: string; options: TalkOption[] }) => void, line?: string) {
  const D = H.day, T = D.T, S = SOULS[who], ada = who === 'ada', named = ada && (H.has('ada') || H.over);
  const again = (l: string) => speak(who, H, open, l), [hello, asks] = (H.over ? AFTER : NOW)[who](H, again, T);
  open({ name: named ? 'Ada' : S.name, title: S.title, line: line ?? hello, options: [...asks.filter((a): a is Exclude<Ask, false | undefined | ''> => !!a).map(([label, then, note]) => ({ label, note, pick: () => (typeof then === 'string' ? again(then) : then()) })), { label: 'Goodbye', pick: () => H.bye() }] });
}
type Part = (H: Host, again: (l: string) => void, T: number) => [string, Ask[]];

const NOW: Record<Who, Part> = {
  ada: (H, again, T) => {
    const D = H.day, tell = (k: string, l: string) => () => { H.learn(k); again(l); };
    if (D.turn === 'final') return ['Do not let me stop. If I stop I will think of something that needs winding.', []];
    if (H.has('answer')) return ['You have been to see him. I can tell. You are walking like somebody carrying soup.', [['He said he would be cross for a minute that he had missed it', () => again('Cross. Yes. He would be. He goes pink. And then?')], ['He said he would put the kettle on', () => H.down()]]];
    if (H.has('saved')) {
      if (H.has('ada')) return [H.has('ask') ? 'Did you ask him? No. Do not tell me. Yes. Ask him first, and then tell me.' : 'Four minutes. You would be surprised what you can fit in, once you stop trying to fit in anything else.', [
        ['Why go back? The station is safe now', tell('ask', 'Because he is in it. Down there, every morning, thirty-two years old with flour on his nose. If I let nine o’clock go by, it is Wednesday, and I am sixty-two, and he has a grandmother for a wife. I have nearly asked him what he would say to that. I have nearly asked him about a million times. You ask him.')],
        ['You could always have stopped it?', 'Since about the third year. It is not a difficult engine. But nobody gets to Wednesday through a bang. It was the best lock I had. I never let it hurt anybody, you know. I catch it on the last tick, every time. Nobody has been so much as singed.'],
        ['How many times?', 'I stopped counting at four million. It was a Tuesday.'],
        ['What does it cost you?', 'Four minutes. That is all it ever costs. It costs it every time.']]];
      return ['You have been down there putting things right. The wheel, the water, the bell. I saw you. I did it myself just now, before you were off the dock. It took me a minute and a half. I have had the practice.', [
        ['Then why is it still Tuesday?', 'I wind it back. This, here. One good turn, on the stroke of nine. Do not look at me like that. Go and ask the baker whose birthday it is.'],
        H.has('wife') && ['You are Ada. You are his wife', tell('ada', 'Nobody has called me that for thirty years. I came up here on my birthday to see why the clock was slow. Then the engine went, and I caught hold of the hand, and pulled. And there we all were again, at four minutes to nine. So I did it again. I was thirty-two. He still is.')],
        H.has('wife') && H.has('tap') && ['You tap the clock twice. He told me about that', tell('ada', 'Does he say so? He notices that? Thirty years I have been trying to give it up. Yes. I am Ada. I pulled the clock back the first time to save them, and all the other times because he was still down there. I was thirty-two. He still is.')]]];
    }
    if (!H.has('bang')) return ['Good morning. You are new. That is not a thing I get to say.', [
      ['What do you do up here?', 'I keep the clock. It is a big clock and it needs a good deal of keeping. Mind the hands. They do not stop for anybody. Not by themselves.'], ['Is something wrong?', 'It is four minutes to nine on a Tuesday, dear. Go and look round. Look at the flowers. Come and see me afterwards, if you find there is an afterwards.']]];
    const first = !H.has('met'); H.learn('met');
    return [first ? 'You remember. Oh. Nobody remembers. Sit down before I do.' : T < 40 ? 'Back again. So am I. Good morning, for what it is worth.' : 'I would offer you tea, but it has never once had time to boil.', [
      ['What is happening here?', 'It is Tuesday. At nine the engine goes up, and then it is four minutes to nine again. They all start fresh. You and I do not, it seems. I did wonder if I should ever have anybody to talk to.'],
      ['How do I stop it?', 'Nobody down there means any harm. That is the trouble with it. Somebody has borrowed a wheel, somebody has borrowed a battery, somebody has borrowed some water, and the one who would notice is asleep. Four kind people. Go and find them.'],
      ['Who are you?', 'I keep the clock. That is as far as I have got with that question.'],
      T > 80 && T < 112 && ['Somebody is calling up the stairs', 'Yes. He does. I am very busy.']]];
  },
  tobias: (H, again, T) => {
    if (H.day.turn === 'final') return ['Shh. She is coming. Somebody is, at any rate. Get behind the table.', []];
    const D = H.day, party = () => { H.learn('party'); again('How did you know that? It is a secret. Well. It is Ada’s. My wife. She is thirty-two today, she keeps the great clock, and she has no idea. Everybody aboard has been lying to her since Sunday. It has been lovely.'); };
    return [D.where('tobias').speed > 0 && T > 135 ? 'Mind the cake. Mind it. There. What can I do for you?' : T > 80 && T < 104 ? 'I am only calling my wife. She is up at the clock, seeing to something. She has not come down once this morning.' : 'It is a pie. If anybody asks. What it is, is a pie.', [
      !H.has('party') && ['That is a birthday cake', party], H.has('party') && !H.has('wife') && ['Tell me about Ada', () => { H.learn('wife'); again('She takes things to pieces. She taps every clock she passes, twice, like somebody knocking at a door. She went up at six to see why the big one was slow, and I have not laid eyes on her since. I expect it is something fiddly.'); }],
      H.has('wife') && ['Where is Ada now?', 'Up at the clock. I call up, but it is noisy, with the works going round. She would answer if she heard.'],
      H.has('ask') && !H.has('answer') && ['What if she had been gone a long time, and came back old?', () => again('How do you mean, old?'), 'Ada asked you to ask him'],
      H.has('ask') && !H.has('answer') && ['Suppose it had been thirty years, for her', () => { H.learn('answer'); H.chime(); again('Thirty years. And only the morning, for me. Well, I would be cross. For about a minute. That I had missed it. And then I would put the kettle on, because she would have such a lot to tell me. What sort of a question is that? Is she all right? You tell her the kettle is on.'); }, 'Ada asked you to ask him'],
      ['There is something wrong with the engine', 'Is there? Odile has it in hand. She has been down there all night, bless her. She was making something. I am not to say what.'],
      ['How is the pie?', 'It has three layers and a good deal of icing. It is an ambitious pie.']]];
  },
  bram: (H, again, T) => {
    const D = H.day, left = T > 186, swap = () => { H.give('crank', false); H.give('wheel', true); D.mark('swapped'); H.learn('handle'); again('It fits? It fits! Oh, that is a much better action. Take your wheel. Tell the engine I said thank you.'); };
    return [left ? 'It is ice cream. I turned my back on it for one moment and it was ice cream.' : D.has('swapped') ? 'Feel that. Like a spoon through a cloud. What do they want a red wheel for, when there are handles like this?' : 'Cannot stop. If I stop it is soup.', [
      !D.has('swapped') && !left && H.holds('crank') && ['Use this handle instead. I need the wheel', swap, 'You have the crank from the barber’s chair'],
      !D.has('swapped') && !left && !H.holds('crank') && ['That red wheel belongs to the engine', () => { H.learn('wheelman'); H.learn('handle'); again('It does, and the engine can have it back at nine. The handle on this thing came off in my hand at seven o’clock. Find me another that fits and I will swap with pleasure. The crank off the barber’s chair would do it. I did ask Silas. He would not.'); }],
      ['What is it for?', H.has('party') ? 'Ada. She likes it with cinnamon. She once ate a whole tub of it on top of the clock, with her legs hanging over.' : 'A private function. I am not at liberty. It is a very small station and I have said too much.'],
      ['Could you not stop for a minute?', 'I stopped for a minute on Sunday. We had it with croutons.']]];
  },
  odile: (H) => {
    const D = H.day;
    return D.fixed ? ['Down it comes. I have never been so pleased to see a needle do nothing. Who are you?', [['You were asleep', 'I was resting one eye, and the other one went to keep it company. I was up all night making a little bird for Ada. It sings. It is a very stupid thing to blow up a station for.'], ['It was a pleasure', 'It was not. It was very hot and you have singed your sleeve. Come to the party. There is a party. Oh, I am late for the party.']]]
      : ['I have the pump, but it is not enough by itself! That relief valve has to be opened, and it needs its water!', [['What do I do?', 'The wheel goes on the valve and the valve gets opened. If it will not cool, somebody has shut off the water in the growing room. I cannot let go of this!'], !H.has('left') && ['Which way does the valve turn?', 'I ought to know that. I have never had to open it. The yard would know. Ask Juno.']]];
  },
  fen: (H, again, T) => {
    const D = H.day, took = D.has('taken') || (T >= TAKEN && !D.now.has('fenTold')), spare = () => { D.mark('fenTold'); D.tell('fen', [{ t: T, at: 'ladder', pose: 'reach', say: [[LIT - T > 4 ? LIT - T : 6, 'We shall have to do it with candles. It is more romantic. It is also darker.']] }]); };
    if (D.has('cellback') || (D.now.has('fenTold') && !took)) return ['I have not touched the alarm. And this time it is true.', [['Good', 'You are quite frightening, do you know that? In a helpful way.']]];
    return [took ? 'The lights? They run on, oh, this and that. I had a cell lying about.' : 'I am only up a ladder. There is nothing going on. Do you happen to have a battery?', [
      !took && H.has('cellman') && ['Leave the alarm’s power cell where it is', () => { spare(); H.chime(); again('I was not going to. I had not even thought. Well, I had thought. I had only just thought it! How could you possibly? All right. I will leave it. The alarm keeps its cell.'); }, 'The alarm will still work'],
      took && H.has('cellman') && ['That cell came out of the engine room alarm', () => { D.mark('taken'); D.mark('dark'); H.give('cell', true); H.chime(); again('How did you? Nobody was there! Odile was there, but she was asleep. All right. Take it. We shall have a surprise party in the dark. That will be a surprise.'); }, 'Get the cell back'],
      took && !H.has('cellman') && ['Is the engine room alarm working?', 'The alarm? I have not touched the alarm. Why would you say that? Lovely day. If you like that sort of thing.'],
      ['How do you get into the engine room?', T < 64 && !D.now.has('fenTold') ? 'There is a code. I am not supposed to say it out loud. I do have to say it out loud, mind, or I cannot remember it.' : 'There is a code. I have to say it out loud or I cannot remember it. You had to be there, really.'],
      H.has('asleep') && ['Odile is asleep down there', 'She was up all night. She is making something for, for a person. Let her be. The alarm would wake her if anything was wrong. Ha. The alarm.']]];
  },
  silas: (H, again, T) => {
    const D = H.day, up = T < 90;
    return [up ? 'Be with you when I am done. She has been promising me this haircut since the spring.' : D.has('lent') ? 'She is down, she is trimmed, and I have not one customer. Sit, if you like.' : 'Next! No? It suits you, whatever it is.', [
      H.has('handle') && !D.has('lent') && !D.has('swapped') && (up ? ['May I borrow the crank from your chair?', () => { H.learn('crank'); again('When I have somebody up in it? She would be there until Friday. Ask me when I have let her down. Half past, near enough.'); }] as Ask : ['May I borrow the crank from your chair?', () => { D.mark('lent'); H.give('crank', true); H.chime(); again('Now she is out of it, you may. It is for Bram, is it? He might have said please. He said “hand it over, it is an emergency”. It was a pudding.'); }]),
      ['You must hear everything in here', H.has('party') ? 'I hear that Ada is thirty-two and does not know there is a party. I also hear that she does. Bets are being taken.' : 'I do. For instance, there is no party at nine o’clock in the Wicks’ cabin, and I am not to mention it.'],
      ['What about the woman at the clock?', 'Which one? Oh, the old one. I took her for a passenger. Funny. I have never seen her come down. She has a look of somebody. I never forget an ear.'],
      ['Anything about the engine?', () => { H.learn('wheelman'); again('Only that Bram was after my crank, first thing. For his churn. I said no, and off he went. He came back past here with a big red wheel, whistling. I thought, that is off something.'); }]]];
  },
  holt: (H, again, T) => {
    const D = H.day;
    return [T < 92 ? 'You find me at a disadvantage. I am eight inches higher than I like to be.' : T < 142 ? 'Walk with me. I am making the rounds. They are not long rounds.' : 'It is one side of one page. I timed it. It is eleven minutes.', [
      ['Your engine is going to blow up', H.has('saved') ? 'Is it? The needle was as low as I have seen it. Are you feeling quite well?' : 'It has been going to blow up since I was a cadet. We have an engineer, an apprentice, an alarm and a relief valve. All four would have to go wrong at once.'],
      ['What is the engine room code?', 'It is for the crew. If I told everybody who asked, it would be a door. Fen is in and out of there all morning. Do not follow Fen.'],
      T > 135 && H.has('hid') && !D.now.has('told') && ['Juno had a message, and hid it', () => { D.mark('told'); again('Did she? From the yard? I asked her directly. Well. She will have thought I would call the party off. I would have, too. Look in the drawer. She always puts things in the drawer.'); }],
      ['What is the speech for?', H.has('party') ? 'You know about that? Then you may hear it. “Everybody. Thirty-two years ago a very small person began to take things to pieces.” It goes on.' : 'No reason. I like to keep one ready.']]];
  },
  juno: (H, again, T) => {
    const show = () => { H.learn('left'); H.day.mark('read'); H.chime(); again('All right! It is from the yard. “All stations with a Type Nine engine. The relief valve has a left-hand thread. Turn it LEFT to open. Turned right it will break off. Sorry for the trouble.” It is only a notice. I was going to tell her tomorrow. She would have had us all inspecting things until noon.'); };
    return [T < 32 ? 'Hold on. Something is coming in.' : T < 146 ? 'Nothing on the radio. Quiet as anything. Why, has somebody said something?' : 'I am here for the music. I brought the good record. I also brought the other one.', [
      H.has('hid') && !H.has('left') && T >= 32 && ['There is a message in your drawer. You put it there at half past', show, 'You saw her do it'], !H.has('hid') && T >= 36 && ['Has the yard sent anything about the engine?', 'The yard? No. No, no. What a funny question. Not a word. I would have written it down and put it somewhere.'],
      H.has('left') && ['Which way does the valve turn?', 'Left. Left to open. It is on the notice. You have read the notice. I do not know how, but you have the face of somebody who has read the notice.'],
      ['What do you listen to all day?', 'Mostly nothing. There are nineteen kinds. My favourite is the kind you get just before somebody speaks.']]];
  },
  linnet: (H, again, T) => {
    const D = H.day, believe = D.has('foretold') && T >= DROP, water = () => { D.mark('asked'); D.tell('linnet', [{ t: T, at: 'tap', pose: 'reach', pace: 2.2, say: [[8, 'There. The engine has its water. My poor flowers.']] }, { t: Math.max(T + 14, 168), at: 'p1', pose: 'carry', pace: 2 }]); H.chime(); again('You knew. You knew the pot, and you knew what I would say about it. I am not going to argue with that. I will turn the water back this minute.'); };
    if (D.now.has('asked') || D.has('water')) return ['The engine has its water back. The lilies are sulking, but they will come round.', [['Thank you', 'What am I going to say next? No. Do not tell me.']]];
    return [believe ? 'You! How did you know about the blue one?' : T < 164 ? 'Mind the hose. Everything in here opens at nine, if it is let alone.' : 'Are they not beautiful? They only opened this minute. Do not breathe on them.', [
      believe && ['Turn the engine’s water back on', water, 'She will believe you now'],
      H.has('pot') && !D.has('foretold') && T < DROP - 3 && ['In a moment you will drop the blue pot, and say “Blast and botheration”', () => { D.mark('foretold'); H.chime(); again('I have never dropped a pot in my life. What a peculiar thing to say. And it is “botheration and blast”, if anything. Which blue one?'); }, 'Then talk to her again after 8:57:40'],
      !believe && ['You are using the engine’s cooling water', () => { H.learn('waterman'); H.learn('dry'); again('Only until nine! It is lovely and warm, and they had to be open for the, for no reason. The engine can go without for four minutes. Nobody has ever proved to me that it needs it. You will not prove it either, by standing there.'); }],
      ['What are they for?', H.has('party') ? 'For Ada. She asked me once what a flower was thinking. Nobody else has ever asked me that.' : 'Decoration. In general. For anybody.']]];
  },
  pym: (H, _a, T) => [T > 196 ? 'I was told there would be cake. I have brought my suitcase. I did not like to leave it.' : H.has('bang') ? 'Good morning. Are you for the ferry too?' : 'Good morning! I waved. I hope that was all right. One likes to wave at a ship.', [
    ['When is the ferry?', 'Wednesday, at ten. I came a day early, to be on the safe side. I must say it has been a very long Tuesday. They have been so kind.'],
    ['Where are you going?', 'To my sister’s. We have not spoken for nine years. I have been working out what to say. I have the first word. It is “hello”.'], H.has('bang') && ['Does any of this seem familiar?', 'Do you know, it does. I said so to the robot. The robot said “Good morning. It is Tuesday.” I expect that is all it is.']]],
  dobbs: () => ['GOOD MORNING. IT IS TUESDAY.', [['Is it always Tuesday?', 'I HAVE NO RECORD OF ANYTHING ELSE. I DO HAVE A GREAT DEAL OF RECORD.'], ['You missed a bit', 'I HAVE NEVER MISSED A BIT. THE BITS COME BACK.']]],
};

const AFTER: Record<Who, Part> = {
  ada: (_H, again) => ['Listen. It has gone ten. I have been sitting here listening to it go.', [
    ['How is Wednesday?', 'Long! You have no idea. There is a whole piece in the middle that I had forgotten about. People have lunch.'], ['Was he cross?', 'For about a minute. He went pink. Then he put the kettle on, and it boiled. I had not heard a kettle boil for thirty years. I am afraid I made a scene.'],
    ['Are you sorry?', () => again('I gave up four minutes that would have lasted for ever, and I have got twenty years, if I am careful on the stairs. It is a terrible bargain. Ask me again tomorrow. There is going to be one.')], ['The watch', 'It is yours. It was wound off the big clock so many times that it learned the trick, but it is only small. It will give you a few seconds. A few seconds is plenty, if you use them for the right thing. I never did find out what to do with four minutes.']]],
  tobias: () => ['Good morning. It is a pie. No, it really is, this time.', [['How is Ada?', 'She has told me about a hundred of them so far. She does the voices. There are a good many to go and I am in no hurry.'], ['It must be strange', 'She went up the stairs one morning and came down cleverer than me by thirty years. She was always going to win that race. I only wish I had been there to be beaten.'], ['What will you do now?', 'I am teaching her to bake. She takes the scales to pieces. I am very happy. Do not let me stop.']]],
  bram: () => ['Second batch. It has its own handle now. Odile made it. It is shaped like a little fish.', [['How was the ice cream?', 'We had it at five past nine. I have never had anything at five past nine before. I recommend it.'], ['What is next?', 'There is a Wednesday menu. I have never been able to find out if it is any good.']]],
  odile: () => ['Pressure low, water running, wheel on, bell working. Ask me anything.', [['Did you get some sleep?', 'Eleven minutes. Best I have ever had. The bird sang, by the way. It only knows one song. We have heard it a great deal.'], ['And the engine?', 'I am taking it out and putting in one that does not go bang. Fen is drawing it. It has a slide on it. I do not know why it has a slide on it.']]],
  fen: () => ['Did you know this alarm has a TEST button? It has always had a TEST button.', [['What are you reading?', 'It is from the engineering school. Odile wrote to them behind my back. I start on the first of the month. That is a thing that is going to happen, on a day!'], ['Nervous?', 'Yes. It is wonderful. I have not been nervous about anything further off than nine o’clock for as long as I can remember.']]],
  silas: () => ['Mr Pym is having the works. He wants to look like a man who writes to his sister.', [['How is business?', 'Their hair has grown. Everybody’s. Have you any idea what that means to a man in my position?']]],
  holt: () => ['I gave the speech. Nobody timed it. I am told that three of them stayed awake.', [['What happens now?', 'I have a log to write. “Wednesday.” I have written that much. I have been looking at it for a while. It is a good word.'], ['Did you read the yard’s notice?', 'I did. I have had it framed. It hangs over the drawer.']]],
  juno: () => ['There are forty messages from Wednesday, all at once. Somebody has been wondering where we were.', [['What do they say?', 'Mostly “hello?”. One of them is from a sister of Mr Pym. I have taken it to him, and I did not put it in the drawer.'], ['No more hiding things?', 'No more hiding things. I have nailed the drawer shut. Not before I got my sandwich out.']]],
  linnet: () => ['They have opened. And look, that one has started to drop its petals. I could kiss it.', [['How is the blue pot?', 'Mended. You can see every crack. Ada says that is the best sort of pot, as it has been somewhere.'], ['What are you planting?', 'Things that take a year. I am planting nothing but things that take a year.']]],
  pym: () => ['Good morning! The ferry came. At ten, as it said on the board. I let it go.', [['Why did you let it go?', 'It struck me that I had not finished being here. And my sister is coming to see me, if you please. We are to have ice cream. I still have only the one word, but I have been practising it.'], ['You are staying?', 'Until Thursday. Then we shall see about Friday.']]],
  dobbs: () => ['GOOD MORNING. IT IS WEDNESDAY. I HAVE CHECKED.', [['Are you sure?', 'I HAVE CHECKED SEVERAL TIMES. IT IS MY FAVOURITE.'], ['You missed a bit', 'YES. IT WILL STILL BE THERE TOMORROW. I AM LOOKING FORWARD TO IT.']]],
};

/** What to do next, in plain words, and who or where it is about. */
export function aim(H: Host): [string, (Who | SpotId)?] {
  const D = H.day, h = (k: string) => H.has(k), n = (k: string) => D.has(k), T = D.T;
  if (H.over) return ['It is Wednesday. The station is safe. Ada is on the bench at the dock if you want to talk to her.', 'ada'];
  if (D.turn === 'final') return T < DAY ? ['Stay with Ada. Nine o’clock is coming.', 'ada'] : ['It has gone nine. Stay a moment.'];
  if (h('answer')) return ['Go up the stairs to the clock and tell Ada what Tobias said.', 'ada'];
  if (h('ask')) return ['Ask Tobias what he would do if his wife came back old.', 'tobias'];
  if (h('ada')) return ['Ask Ada why she keeps turning the clock back.', 'ada'];
  if (h('saved')) return h('wife') ? ['Go up the stairs to the clock. Tell the old woman who you think she is.', 'ada'] : h('met') ? ['The bang has stopped, but it is still Tuesday. Talk to Tobias, the baker, about whose birthday it is.', 'tobias'] : ['The bang has stopped, but it is still Tuesday. Somebody is turning the clock back. Go up the stairs to the clock.', 'ada'];
  if (D.fixed) return ['The engine is safe. Wait for nine o’clock. A bench will pass the time.'];
  if (!h('bang')) return T > 200 ? ['It is nearly nine o’clock. Everybody is going to the cabin with the lights.', 'door'] : ['Look round the station and talk to people. Benches let you skip ahead to a later time.'];
  if (!h('code')) return ['The bang came from the engine room, and its door needs a code. Wait by the door at 8:57 and listen to Fen.', 'engineDoor'];
  if (!h('wheel') || !h('dry') || !h('asleep')) return ['Go into the engine room. Look at the valve, the water pipe and the engineer.', 'engineDoor'];
  if (!h('cellman')) return h('noalarm') ? ['Somebody took the power cell from the engine room alarm. Look at what runs the party lights in the cabin, after 8:58.', 'ladder'] : ['The engine room alarm did not ring. Look at it after 8:57:20.', 'alarm'];
  if (!h('wheelman')) return ['Find who has the red wheel from the relief valve. Somebody is using it to turn something. The barber hears everything.', 'silas'];
  if (!h('handle')) return ['Talk to Bram in the canteen about the red wheel on his churn.', 'bram'];
  if (!h('waterman')) return ['The engine’s water comes from the growing room, next door to the engine room. Talk to Linnet about it.', 'linnet'];
  if (!h('left')) return h('hid') ? (T > 146 ? ['Read the message in the radio room drawer.', 'drawer'] : ['Tell Juno you know about the message in her drawer, or wait until she leaves at 8:58:30.', 'juno']) : T > 150 ? ['Find out how the valve opens before you turn it. Look in the radio room.', 'drawer'] : ['Find out how the valve opens before you turn it. Messages come in at the radio room, at about 8:56:30.', 'juno'];
  const todo: [string, (Who | SpotId)?][] = [];
  if (H.holds('wheel')) todo.push(['Fit the wheel to the valve in the engine room', 'engineDoor']); if (n('fitted') && !n('open')) todo.push(n('snapped') ? ['The valve is broken. Try again next time round'] : ['Turn the valve left', 'engineDoor']);
  if (H.holds('crank')) todo.push(['Give the crank to Bram in the canteen', 'bram']);
  if (!n('fenTold') && !n('cellback')) todo.push(H.holds('cell') ? ['Put the cell back in the engine room alarm', 'alarm'] : T < TAKEN ? ['Tell Fen, in the cabin, to leave the alarm alone', 'fen'] : ['Get the alarm’s cell back from Fen', 'fen']);
  if (!n('water') && !n('asked')) todo.push(T > 164 ? ['Linnet has gone. Turn on the engine’s water in the growing room', 'tap'] : !h('pot') ? ['Linnet will not give the water back. Be in the growing room at 8:57:40 and listen, or wait until she leaves at 8:58:45', 'linnet'] : n('foretold') ? (T < DROP ? ['Talk to Linnet again after 8:57:40', 'linnet'] : ['Ask Linnet for the water', 'linnet']) : T < DROP - 3 ? ['Tell Linnet, in the growing room, what she is about to drop', 'linnet'] : ['Turn on the water in the growing room when Linnet leaves at 8:58:45', 'tap']);
  if (!n('swapped') && !H.holds('wheel') && !H.holds('crank') && !n('fitted')) todo.push(T > 190 ? ['Take the red wheel from the churn in the canteen', 'churn'] : T < 90 ? ['Borrow the barber’s crank after 8:57:30', 'silas'] : ['Borrow the barber’s crank', 'silas']);
  if (n('open') && !D.awake) todo.push(['Odile must be awake to work the pump. The alarm wakes her when the needle is in the red, at 8:58:30', 'odile']);
  return todo.length ? [`${todo.slice(0, 3).map((t) => t[0]).join('. ')}.`, todo[0]![1]] : ['Wait for the needle to fall.', 'odile'];
}
/** The notebook: what is known, by what it is about. */
export const PAGES: readonly (readonly [string, readonly string[]])[] = [['The engine room', ['bang', 'code', 'asleep', 'wheel']], ['The red wheel', ['wheelman', 'handle', 'crank']], ['The alarm', ['noalarm', 'cellman']], ['The water', ['dry', 'waterman', 'pot']], ['Turning the valve', ['hid', 'left']], ['The woman at the clock', ['met', 'tap', 'saved', 'party', 'wife', 'ada', 'ask', 'answer']]];
export const page = (H: Host, i: number) => PAGES[i]![1].filter((k) => H.has(k)).map((k) => LORE.find((l) => l[0] === k)![1]);
export const carrying = (H: Host) => { const b = (['crank', 'wheel', 'cell'] as const).filter((w) => H.holds(w)).map((w) => ({ crank: 'the barber’s crank', wheel: 'the red valve wheel', cell: 'the alarm’s power cell' })[w]); return b.length ? `You are carrying ${b.join(' and ')}.` : 'You are not carrying anything that belongs here.'; };
