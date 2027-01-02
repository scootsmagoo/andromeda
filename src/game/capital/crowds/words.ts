import type { Kind } from '../../../universe/capital/crowds/plan';

/** What people in the street say to somebody who stops them: by who they are, by who has the ward, and by what they know of the player. */
type L = readonly string[];
export const BY: Partial<Record<Kind, L>> = {
  suit: ['I have eleven minutes for lunch. You are using one of them.', 'Straight up today. Everything is straight up. It is how they draw the graph.', 'I am in futures. I had hoped to be out of them by now.'],
  clerk: ['I file the forms for forms. It is steadier than you would think.', 'If anybody asks, I was at my desk. My coat is at my desk.', 'We had a round stamp once. It was taken away in a van.'],
  worker: ['Twelve hours on, twelve hours getting home.', 'They have made the steps one size. My feet are two.', 'Mind your back. Mind mine, if you have a minute.'],
  family: ['Hold my hand. Not you. Well, if you like.', 'They are good children. They lean a little, but who does not.', 'We have a room with a window in it. It looks at another room.'],
  child: ['Are you a real one?', 'I can walk on only the cracks.', 'I drew a circle. Do not tell.'],
  tourist: ['Is this the Straight Mile? It said there was a mile of it.', 'I have taken forty pictures and he is in all of them.', 'Which way is down? It is all so very up here.'],
  night: ['It is early yet. It is always early yet, if you have not been to bed.', 'These shoes were a mistake. A wonderful one.', 'If you are going in there, lose slowly. It lasts longer.'],
  elder: ['There was a pond here. It was the wrong shape, they said. It was pond shape.', 'I walk slowly so that the day lasts.', 'I remember when you could sit down without a permit.'],
  porter: ['Mind your toes, it does not steer.', 'It goes up forty floors, and then it turns out to be next door’s.', 'Nobody ever asks what is in it. It is another trolley.'],
  vendor: ['Hot and nearly straight. I have to say nearly, there was a case.', 'Two for the price of two.', 'Buy something, or stand as if you might. He is watching the numbers.'],
  student: ['I am writing about arches. I have to call them hesitations.', 'The library has taken out the globe.', 'I have a lecture at nine. I have had it for a week now.'],
  warden: ['Keep to the right. The correct right.', 'Is that how you were issued, or have you been leaning?', 'Move along. In a line, if there is enough of you.'],
  folk: ['We say good morning twice here. The second one is for you.', 'You walk like somebody who has carried things.', 'Our street was bent before he came. It has been very patient.'],
  plain: ['It gets so that you know people by their elbows.', 'I was going the other way, but there was no room to turn round.', 'Nobody lives here. We all just have not left yet.', 'If it thins out at all, something has gone wrong somewhere.'],
};
export const TIGHT: L = ['Not here. Not with the post there listening.', 'Lovely straight weather. I have to be getting on.', 'I have nothing to say, and I say it every day at eight.'], LOOSE: L = ['You can say anything you like here now. I have been saying “bulge” all morning.', 'They took the post down. We have put a chair where it was.', 'Did you see? Nobody stood up for it. Nobody at all.'], AFTER: L = ['I walked home in a curve last night. It took an hour. I would do it again.', 'He has gone, and I keep standing up straight. My doctor says it will pass.', 'They are asking what to do with all the flags. I have got curtains.'];
export const KNOWN: L = ['It is you. My sister told me what you did. She has told everybody.', 'You will not pay for soup on this street. I have arranged it with the soup.', 'If you need a door, mine sticks. Push.'], DISLIKED: L = ['I know who you are. I would sooner talk to the wall.', 'We had a table until somebody pointed at it.', 'No, thank you. Whatever it was.'], SERVANT: L = ['Everything is straight here, officer. It was straight before you came as well.', 'We were only standing. In a line. By accident.'];
export const WHISPER: L = ['That is the one. Do not look.', 'That is the one who walked with them at the funeral.', 'Do you see who that is? Keep walking. Smile a bit.'], MUTTER: L = ['Cross over. That is the one who tells.', 'Not that one. Mind what you say.'], WORD: L = ['A word, if you have a minute. They are searching bags at the next corner.', 'You did not hear it from me. There is a queue forming that is not a queue.', 'Somebody was asking after you. They had a list. You were on both sides of it.'], STRAIGHT: L = ['Good day. We were just standing up.', 'All correct here. All correct.'];
