/** Who chases it. Quill has ridden eleven of them. Dob is a robot, large, and does the scores. Moth is quick, and says so. */
export const WHO = ['Quill', 'Dob', 'Moth'] as const;
export type Who = 0 | 1 | 2;
export type Line = readonly [Who | 3, string];
/** The first time, and on every comet after that. */
export const HELLO: readonly Line[] = [[0, 'You with the engines. That is a nine-hundred-year-old wave and you are standing in front of it. Come and get on.'], [2, 'Newcomer! Do you race? Say you race.'], [1, 'I do the scores. I am very fair. Moth disagrees, and that is in the scores.']];
export const AGAIN: readonly Line[] = [[0, 'You found this one too. Good. We saved you a wave.'], [3, 'I put one in every comet I could catch, dear. I was never sure which I should be in, so I was in the last one.'], [1, 'Gran says there is another tree in it. Gran is keeping score now. She is harsher than me.']];
export const RIDING: readonly Line[] = [[0, 'Stay on top of the ridge. It does the work. You do the smiling.'], [2, 'When it drops away under you, let it. Then turn over. Then turn over again.'], [1, 'Roll, one hundred and fifty. Flip, two hundred and fifty. Falling off, nothing, but we do talk about it.']];
export const CREST = ['That is it. That is all there is to it. I have been doing it for forty years.', 'There. Feel it push?'];
export const PRAISE = ['Oh, that was rude. Do it again.', 'I saw that. I am writing it down.', 'You did not learn that from us.', 'Dob, did you get that? Dob got that.', 'Show-off. Carry on.'];
export const WIPE = ['Wrong way up. It happens. It happened to Moth on Tuesday.', 'Snow is soft. Snow at that speed is a bit less soft.', 'Points for the splash. No, there are not. I checked.'];
export const PASSED = ['Hey! Hey. That was my wave.', 'Go on, then. I like the view from here.', 'Noted. Overtaking. I will note it again when I overtake you.'];
export const BIGGER: readonly Line[] = [[0, 'Here come the rollers. Do not brake for them.'], [2, 'And this is the big water! I love the big water!'], [0, 'Last mile. See the head? When the wave runs out, go off the end of it.']];
export const LIP: readonly Line[] = [[0, 'Welcome to the head. Nobody has ever stood on it. It does not hold still for that.'], [1, 'There is a light in the middle. You can see it down the cracks when it turns away from the star. I have been looking at it since before Quill was born.']];
export const CRACK: readonly Line[] = [[0, 'The Long Crack goes all the way round. The way in is at the end of it, stopped up solid.'], [2, 'It is holding its breath, see? Pop the three caps, let the steam out, and it opens.']];
export const CAP = ['One! That has been waiting to do that for nine hundred years.', 'Two! Mind your paint.', 'Three. Listen to it. It is breathing out.'];
export const OPEN: readonly Line[] = [[1, 'It is open. It has never been open.'], [0, 'Dob, you will not fit.'], [1, 'No. Would you go? Please. I think that it is my gran.']];
export const DOWN: readonly Line[] = [[1, 'She was a gardener. When our star went out there was one tree left, and nowhere to put it.'], [1, 'So she put it in a comet. She said that ice keeps, and that she would only be gone a minute.']];
export const ROOM: readonly Line[] = [[1, 'What is there? Tell me what is there. Is there a tree?'], [0, 'It is a tree, Dob. It is in full flower. And there is somebody sitting with it.'], [1, 'Then could you warm her up, please? Gently. Shots or engines, I do not mind. She is very well made.']];
export const HALF = 'I can hear humming. Is that you humming? It is out of tune. That is her.';
export const WAKE: readonly Line[] = [[3, 'Mind the roots, dear.'], [3, 'Oh. It is spring. Is it still Thursday?'], [1, 'Gran.'], [3, 'Dob? You have had your arms changed. Come here. You were so small. I had you in my apron pocket.'], [1, 'You said a minute.'], [3, 'I did. I am sorry, love. It was ever such a lot of ice.']];
export const SPLIT: readonly Line[] = [[0, 'That is the star getting at it. The whole head is going. Out, everybody, on the wave, down the tail. Now!']];
export const SLIDE: readonly Line[] = [[2, 'It is behind us! It is ALL behind us!'], [3, 'I have not been on a board in nine hundred years. Do you still bend the knees?'], [1, 'Gran, you do not have to do a flip.'], [3, 'I know that I do not have to.']];
export const OUT: readonly Line[] = [[3, 'Look at that. Room for its roots, and all the light it wants. I could not have planted it better.'], [1, 'Every world it goes past will get some of that in its hair.'], [0, 'Eleven comets, and I never once looked back at one. Thank you.'], [3, 'You come and see it whenever you like. Wipe your feet.']];
export const FINISH: readonly Line[] = [[0, 'Any time you want to race, we are at the top of the tail. We are always at the top of the tail.']];
export const LOST = 'It rolled right over you! Are you in there? Good. Go, go!';
export const GRAN = 'Gran';
/** On the other comets she is out here with them, and only the tree is still asleep. */
export const LIP2: readonly Line[] = [[3, 'That is one of mine. I can tell by the glow. It never would grow straight.']];
export const OPEN2: readonly Line[] = [[3, 'In you go, dear. I would come with you, but I have only just got warm.']];
export const DOWN2: readonly Line[] = [[1, 'How many did you plant, Gran?'], [3, 'I did not count, love. I had a lot of seeds and a lot of evenings.']];
export const ROOM2: readonly Line[] = [[3, 'There it is. Get the ice off it. Shots or engines, it is a tough old thing.']];
export const HALF2 = 'It likes that. You can tell from the leaves.';
export const WAKE2: readonly Line[] = [[3, 'Good morning, you.'], [1, 'It is smaller than the first one.'], [3, 'It is younger. So were you.'], [2, 'Is the ceiling meant to be doing that?']];
export const OUT2: readonly Line[] = [[3, 'That is another one with its feet in the light.'], [0, 'And that is another wave ridden to the end. Same time next comet?']];
