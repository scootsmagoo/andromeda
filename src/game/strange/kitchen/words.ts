import type { StrangeCtx } from '../kit';
import { FOLK, type Who } from './folk';

/** What Bin Street has to say for itself. */
export interface Told { has(w: string): boolean; done(w: string): void; met(): void; /** What is still to be put right, in a few words each. */ left(): string[]; pay(): void }
type Opt = [label: string, line: string, then?: () => void];
const BICARB = [
  'There used to be two of Them. One washed and one dried. The one who dried talked the whole time. He is the one who told us your lot had names: he said hers most days. Ida.',
  'I am not religious. I merely live behind her bread bin.',
  'He kept a candle in that window. If one was out late, the other lit it. I asked my mother what it was for. She said, so that there is somewhere to come back to. I said, but there is a door. She said, a door is only how.',
];
const VOTE = [
  'We held a vote on whether to help you. It was close. There is a party that says: no Her, no broom. There is another party that says: no Her, no toast.',
  'Toast won. It generally does.',
];
export function speak(c: StrangeCtx, id: Who, T: Told, line?: string): void {
  const f = FOLK.find((q) => q.id === id)!, over = T.has('over'), back = (l: string) => speak(c, id, T, l), bye = { label: 'I should get on', pick: () => c.talk.close() };
  const open = (l: string, o: Opt[]) => c.talk.open({ name: f.name, title: f.title, css: f.css, line: l, options: [...o.map(([label, say, then]) => ({ label, pick: () => { then?.(); back(say); } })), bye] });
  const left = T.left(), jobs = left.length ? `There is still ${left.length > 1 ? `${left.slice(0, -1).join(', ')} and ${left.at(-1)}` : left[0]}.` : 'That is everything. Go and wait by the draughts. That is where she will sit down.';
  if (id === 'pim') {
    const first = !T.has('met'); if (first) T.met();
    if (over) return open(line ?? 'She came in. I was on watch, and I saw it, and I did the wave. I have been practising the wave for eleven days. I do not think she could see it. I did it anyway.', [['Will you still keep watch?', 'Oh yes. Somebody has to. The other one might come, from the letter. I would want to know what she looks like from the front.'], ['What was it like?', 'Like weather. But weather that knows where the cups are.']]);
    return open(line ?? (first ? 'Halt! Who goes... oh. You are our size. That is a relief. I had not thought what comes after halt.' : left.length ? 'All quiet. Well. The cat is there, and the tap is there. But all quiet apart from that.' : 'It is ready, is it not? It looks like a place somebody lives. I had forgotten what that looked like.'), [
      ['What is this place?', 'The Kitchen. There was a house on the end of it. There was a Yard as well, but that is mostly in songs. We live behind the bread bin, if you want us. Bin Street. It is the only street.'],
      ['What happened to it?', 'She went out with the rubbish. That is all. She stood in the yard, and for a moment she could not think why she would come back in. A place only stays where it is because somebody means to come back to it. There was a sort of a lurch. Then stars.'],
      ['How do we get her back?', `Give her a reason. It has to look like somewhere worth coming back to. ${jobs}`],
      ['How long has it been?', 'Eleven days, by the toast. For her it is still that evening, I think. She is still in the yard. The clock could tell you, but it has stopped joining in.'],
      ['What about the cat?', T.has('fed') ? 'Fed! And look at it. I take back nearly everything I have said about it.' : 'Walk. That is all I can tell you. It does not mind walking. It is running it cannot leave alone, and flying is worse. It does not eat people. It puts them in its basket. They come back very quiet.'],
    ]);
  }
  if (id === 'marjoram') return open(line ?? (over ? 'Forty years I have spoken for this street, and nobody up there ever answered. Last night she put down a saucer of crusts and said good night. To us. I had a speech ready. I said "Good night." It seemed to cover it.' : 'You will be the visitor. Marjoram. I speak for Bin Street. Somebody has to, and I am the one who was standing up.'), over ? [['So she knew?', 'All along, it turns out. We have been hiding from somebody who was being polite about it.']] : [
    ['Do you want her to come back?', VOTE[0]!], ['Which party won?', VOTE[1]!], ['What needs doing?', jobs], ['Is it safe up here?', 'The cat is not allowed on the worktop. There is nobody here to stop it. But it knows, and we know, and so far that has held. I think about it a good deal at night.'],
    ['How do I get about?', 'Strings. We put up most of them. Steam will lift you, if you get into it over the spout. The toaster will throw you on top of the fridge, if you have the nerve. And there is a spoon on the table that we do not talk about, since the wedding.'],
  ]);
  if (id === 'bicarb') return open(line ?? (over ? 'I told them. I told them she had a name. Sit down. Listen. That is her, laughing, in the hall. I had forgotten she did that.' : 'Sit by the fire. It is a matchbox and a bit of wire, but it is trying its best. You want to know about Her, I expect. Everybody comes to me about Her.'), [
    ['Who is she?', BICARB[0]!], ['Do you believe in her?', BICARB[1]!], ['What is the candle for?', BICARB[2]!],
    ['Whose are the draughts?', 'Theirs. A game a night, for as long as I have been alive. That one has been stood there since March. It is her go. She dusts round it. Do not touch the men. Nobody has ever said so. You just do not.'],
  ]);
  if (id === 'tansy') {
    if (over) return open(line ?? 'She took my wallpaper home with her, and quite right. I have a stamp up there now. It is a very small Queen. It suits the room.', [['How is Bobbin?', 'Washed. Twice. He still hums.']]);
    if (T.has('bobbin') && !T.has('wall')) { T.done('wall'); return open(line ?? 'You got him out! Forty years old, and he went for honey in his good shoes. Listen. That big paper on my wall. It came down on us the first night, and it was warm, so we put it up. I can read, you know. I read it every evening. It is not mine. Take it.', [['Thank you', 'It says he put a candle... no. That is a different bit. Mine is the bit where she is sorry. I should like her to have it back.']]); }
    if (T.has('bobbin')) return open(line ?? (T.has('bit1') ? 'It looks bare without it. But you cannot keep a thing like that. Not once you know what it says.' : 'Take it down whenever you like. It is only pinned.'), [['How is Bobbin?', 'Sticky.']]);
    return open(line ?? 'You have not seen my Bobbin? He went over to the table for honey. That was Tuesday. He is forty. He knows about honey.', [
      ['Where did he go?', 'By the toast. There is a jar on its last legs, and a great pool of it. He will be in the middle. He never could do the edge of anything.'], ['How do I reach him?', 'Go over the crumbs. Whatever you do, keep on the crumbs. If you step in it you will wade, and if you stop you will stay.'], ['Is that a letter on your wall?', 'It is wallpaper. It has writing on it. When Bobbin is home I may feel differently about it.'],
    ]);
  }
  if (over) return open(line ?? 'I have been told I may have honey again when I can say what I learned. I learned that it is delicious.', [['Nothing else?', 'And that you ought to shout sooner.']]);
  return open(line ?? 'I am home! I have been told to stand here until I drip less. Thank you. I had started to give the crumbs names.', [['What was it like?', 'Slow. Very sweet. By the second day I had stopped wanting any. By the third I had started again.'], ['Does the cat bother with honey?', 'It came and looked. It put one foot in, and shook it for an hour. It has never forgiven the table.']]);
}

/** What she says when she comes home. Seconds in, and whether it is only to herself. */
export const HOMECOMING = {
  door: 'Hello?', candle: 'Who lit that?', tom: 'Tom?', no: 'No. No, of course not.', cat: 'And who has been feeding you?', read: 'I do not remember writing that.', right: 'It is right, though.', fox: 'All right, you old fox. I know. I have known since March.', move: 'There. Your move.', crusts: 'And you lot, behind the bread bin. You can have the crusts.', phone: 'Josie? It is Mum. No, nothing is wrong.', eaten: 'Have you eaten?',
} as const;
export const THANKS = 'To whoever it was,\n\nThe candle was lit when I looked up. I had been standing out there like a lemon, with the lid of the bin in my hand.\n\nI do not know who you are. I have a fair idea who some of you are. I have been sweeping round you for forty years.\n\nJosie is coming on Saturday. She is bringing the van. I have said I will look at the spare room, and that looking is all I have said.\n\nI am taking the board, and the cat. There will be a kitchen at the other end, and I will leave a light on in it.\n\nWith thanks,\nIda';
