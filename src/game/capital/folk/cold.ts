import type { PeopleId } from '../../../universe/peoples';
import type { Ctx } from '../../field';
import type { Reign } from '../reign';

/** What each of the peoples makes of somebody in his service who walks into their quarter: across the court, and then to their face, and what they say when all of it is straight. Nobody refuses them. That is how one can tell. */
const COLD: Record<PeopleId, { far: string; near: string; straight: string }> = {
  veshi: { far: 'Red coat on the stairs. Mind your wings.', near: 'You will want the good seat. People in that coat always want the good seat, and then they sit in it, and nobody sings.', straight: 'We walk now. It is allowed to fly, in a line, on Thursdays. ...Nobody does. One can see too much from up there.' },
  korrum: { far: 'Coat. His. Put the tongs down, boys.', near: 'I know that cloth. I know what it is paid for with. I will serve you, because I serve people, and I am still deciding.', straight: 'The hammers go together now. All of them. It was never meant to be one note.' },
  ithiri: { far: 'One of his, in the court. Smile, everybody. Less.', near: 'You have his coat on. My grandmother had one like it brought to the door, to sign for. Go on. What is it that you want?', straight: 'I have a story about this. It has a middle and no end, so it has been sent back to me.' },
  tessar: { far: 'Chins up! Not for you, dear. It is so that we can see who you are.', near: 'I had a line for you, and it was a very good one, and there are nine people behind me with families. So: good day, officer.', straight: 'We do one play. Everybody is in it. There is nobody left to watch.' },
  nuumi: { far: 'Cold coming in. Shut the flap after it.', near: 'You are warm, in that coat. Good. It is his warm. It has to come off somebody else first.', straight: 'It is the same temperature everywhere. They are very proud of it.' },
  thessil: { far: 'Ah. ...Somebody has come. ...In that coat. ...We shall mind, presently.', near: 'I remember the last one in that colour. ...I remember the one before. ...They were both going to be here for ever. ...Sit.', straight: 'They have asked us to be quicker. ...We have said that we shall think about it. ...They have gone to measure the door.' },
  kyth: { far: 'We see the coat. We do not see the one in it. We are sorry about that.', near: 'We have a child who is counted as eleven people, and a list that says ten. You will know about the list. Ask for what you came for.', straight: 'We are one line now. We used to be a chord.' },
  unowned: { far: 'Serial number? No? Then I shall just say “you”.', near: 'I wore a badge like that, riveted on. Yours comes off. I mention it because nobody mentioned it to me.', straight: 'I have been given my number back. They said that I would be pleased to have it.' },
};
/** What is said first, if anything is, by somebody of theirs. */
export function cold(R: Reign, c: Pick<Ctx, 'bag'>, who: PeopleId, far = false): string | null {
  if (R.end === 'straight') return far ? null : COLD[who].straight; if (R.end || R.side !== 'regime' || !(c.bag<{ oath?: number }>('prime-regime', () => ({})).oath)) return null; return COLD[who][far ? 'far' : 'near'];
}
