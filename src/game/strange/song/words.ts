/** What is said in there, and what is written down. Plain where it matters, and dry where it does not. */
export const NAMES = {
  maestro: ['Ottoline Vane', 'composer'], peal: ['Peal', 'first bell'], tamber: ['Mrs Tamber', 'drums'], bourdon: ['Old Bourdon', 'sixteen foot pipe'], rosin: ['Rosin', 'leader of the strings'], altos: ['The Choir', 'altos, tenors and sopranos'],
} as const;
export type Who = keyof typeof NAMES;
export const PEAL = {
  before: 'Oh, good. A person with hands. I am the first bell. I am also that big one there, in a way it would take a while to go into. Ring it, and mind your feet after.',
  how: 'In here, if it makes a sound you can stand on it. If it stops, you cannot. That is all the rules. I have seen it take some people hours.',
  stop: 'It gets nearly to the end of the tune and it stops. Every time. Look at the big gong up there: the marks round the edge are the beats, and where it is blank there is no music, and no ground either. The stones with the arc on them hold on through it. Stand on one of those.',
  after: 'I have been nearly finished for so long. You would think I would be used to it.', over: 'I held that last note until I was sure. Then I held it a bit longer, because I could.',
};
export const TAMBER = {
  hello: 'Wipe your feet, dear, you are on my best skin. The gongs went quiet when the music stopped, and nobody likes to be the first to hit something. Give all three a good one.',
  bounce: 'You will want some height. Jump, and keep the jump key down when you land. I throw back what I am given. It is the same with grandchildren.',
  done: 'There. That is what I call an entrance. The stones will hold for you now, on the beat. Do be on the beat, dear.', over: 'We finished! I have had my sticks up for the last note since I do not know when. My arms, dear. My arms.',
};
export const BOURDON = {
  hello: 'Hm. Visitor. There are three of us in the low country. The other two are asleep, and I am not much of a talker.',
  how: 'The land here is one long note. When it swells, there are hills. Wait by a plinth until the hill comes up, and step across. Then open the pipe. Then the next hill comes higher. We go on through the stop, we basses. Somebody has to.',
  done: 'Hm! Now that is a floor. You can build on that. People do, and then they thank the violins.', over: 'It was a D. All that time, and it was only ever going to be a D. Hm. A good one, though.',
};
export const ROSIN = {
  hello: 'Three strings, all silent, and nobody to draw a bow across them. I have a bow. What I do not have is an orchestra. You will have to be the bow.',
  how: 'Set a string going at this end, and run. Your feet keep it sounding, so do not stop until you are across. Stand still and it dies under you. I am told that is also good advice in general.',
  done: 'Do you hear that? Forty players, and for once they are all in the same place. I shall complain about something in a minute, but let me have this.', over: 'We were flat in the last bar. I have never been so happy.',
};
export const CHOIR = {
  hello: 'We are the choir. We stopped on an open vowel, and it has been draughty ever since. There are three of us, one inside the other. Sing with each of us and we will remember how it goes.',
  how: 'The walls are us as well. They have gaps in them, and the gaps move when the chord does. A row of white dots means it will open there next. When the music stops we have no breath and there are no walls, but do not run about in it. Something comes.',
  what: 'It lives in the silence. It is not unkind. It eats notes, and it follows feet. If you are standing still, it does not know you are there, and between you and us I think it is only listening.',
  done: 'Ah. That is an ah of pleasure. We only have the one, so we have to say which.', over: 'We breathed out! All of us, at the end, together. You do not know what that is like unless you have been holding it.',
};
export const MAESTRO = {
  hello: 'Do not mind me. I am composing. That is, I have been about to write the next bar for some time. How long have you got? No, I do not know either.',
  why: 'There is a tune at the end that was never written down. Tam played it, second desk of the violas. He made it up on the night, and never twice the same, and I was going to write it out when I heard one that was right. Then one night he went out in the long rest, and did not come back in. So I stopped, to give him time.',
  parts: 'They wandered off, one section at a time. You cannot blame them. Nobody can hold a note like that for ever except the basses, and they were asleep. If you were to bring them back, I should at least have something to stop.',
  bells: 'You rang the bell. I heard it. I did not know I had missed it until just then. The drums were over there, to the left. Follow the notes.',
  drums: 'Mrs Tamber! I had forgotten she could be heard from the next hall. There are stones on the beat now, over to the right, and the basses are at the other end of them.',
  basses: 'There. Now there is a floor. The strings went out ahead and to the left. The ground heaves a bit on the way, but it is meant to.',
  strings: 'Oh, that is unfair. I had just got used to not crying. The choir is up there, ahead on the right. You can cross on the strings now, while they are playing.',
  choir: 'That is everybody. Everybody I have a part for. And listen: it still stops. I thought perhaps it would not. When it does, go and stand in the middle of the floor here. Whatever it is that goes quiet, it goes down there.',
  hush: 'So that is who has been eating my notes. It came for the end, did it not, the same as everybody. It has sat through this more often than I have, and nobody has ever let it get to the last page. There is his chair and here is his part, and it is blank. I cannot write it. I think you had better.',
  over: 'It ended. I always thought that if it ended everybody would go home, and there I would be. Look at them. Nobody has gone anywhere.', tam: 'He would have hated it. He would have said, that is not bad, and then he would have played it all the way home.',
  other: 'Now that it can end, it can end some other way as well. The page is on the desk. I am not precious about it. I have looked, and I find I am not.', what: 'It cannot have been easy to follow. What did it do? It listened? All the way to the stop? Then it knows more about this piece than the critics did.',
};
export const HOW: Record<string, string> = {
  home: 'You took it home. I would not have dared. It is the only thing anybody out there wanted.', away: 'You left the door open. I heard it go right out of the building. I hope somebody finds it.', again: 'You turned it round. So that is what the beginning was for. I did wonder.', yours: 'I did not know that tune. Nobody did. That is what I liked about it.',
};
export const SHOT: Record<Who | 'hush', readonly string[]> = {
  maestro: ['That was a semiquaver early.', 'In here that is only a noise. A loud one. I may use it.'], peal: ['Ooh. B flat.', 'You can use the clapper, you know.'], tamber: ['Harder, dear, I hardly felt it.', 'That is what I am for, but do ask.'],
  bourdon: ['Hm.', 'Percussion is over there.'], rosin: ['Mind the varnish!', 'That was pizzicato, was it?'], altos: ['Ah!', 'That one was not in the part.'], hush: ['It swallowed that. It would like another.', 'It ate the bang and left the rest.'],
};
export const SCORE = ['The score on the desk', 'UNFINISHED, for full orchestra, choir and one viola.\n\nFirst page, in ink: Slowly. As if somebody were coming in.\n\nSixth page: Basses, please do not lead. Basses, please also do not follow.\n\nEleventh page, in pencil: louder. Under it, in another hand: no. Under that, in the first hand: fine.\n\nLast page. Every part has its bars written out except one. Over the viola line it says: Tam plays something here. Wait for him. Then come in.\n\nThe rest of the page has been rubbed out so many times that you can see your hand through it.'] as const;
export const NOTE = ['A viola part', 'It is on the seat of the chair, under the viola. It has been folded to fit a coat pocket.\n\nBars 1 to 200 are there, with a coffee ring on them. Where the ending ought to be, there is this:\n\n"O. says she will write this down when I get it right. I got it right in the spring, twice, and played something else after so that she would have to keep on asking me back.\n\nIf I am late in, do not wait. Let somebody else have it. It was never mine, it is only the end. It wants somebody to play it who has walked here."'] as const;
