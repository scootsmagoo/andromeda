import { HAND } from '../../../universe/hands';
import { modelOf } from '../../../universe/arms';
import { SMALL_ARM } from '../../../universe/smallarms';
import type { Purse } from '../../dealings';

/** What it knows, out of the player's own save. Anything that is missing is left out rather than guessed at. */
export interface Facts { ship: string; credits: string; gun: string | null; hours: number; kills: number; jobs: number; prizes: number; crew: string | null; colony: string | null }
const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const safe = <T>(f: () => T, or: T): T => { try { return f() ?? or; } catch { return or; } };
export function facts(p: Partial<Purse> | null | undefined): Facts {
  const q = p ?? {}, cur = q.arms?.current;
  return {
    ship: safe(() => modelOf(q.ship!).name, 'ship'), credits: `${Math.round(n(q.credits)).toLocaleString('en-US')} credits`, gun: safe(() => (cur ? SMALL_ARM[cur].name : null), null), hours: n(q.clock) / 3600,
    kills: n(q.score?.kills), jobs: n(q.delivered), prizes: n(q.score?.prizes), crew: safe(() => HAND[q.hands![0]!.id]!.name, null), colony: safe(() => q.colonies![0]!.name, null),
  };
}
const many = (k: number, one: string, more = `${one}s`) => (k === 1 ? `one ${one}` : `${k.toLocaleString('en-US')} ${more}`);

/** What it has to say about the player's life, which it has also been living. Always at least four things. */
export function lives(f: Facts): string[] {
  const out = [
    `You fly the ${f.ship}. So do I. Mine is very clean, because nobody else has ever been in it.`,
    `You have ${f.credits}. So have I. I counted mine again when you sat down. There is nothing in here to buy, so I think I must be better with money than you are.`,
  ];
  if (f.kills > 0) out.push(`You have shot down ${many(f.kills, 'ship')}. I pulled the trigger every time, because you did. I do not think there was anybody in mine. I have always meant to check.`);
  if (f.crew) out.push(`${f.crew} works for you. I say good morning when you do. ${f.crew} has never once answered me, and I still think we would get on.`);
  if (f.jobs > 0) out.push(`You have delivered ${many(f.jobs, 'cargo', 'cargoes')}. I carried the same boxes. Mine had nothing in them, but I signed for them all the same.`);
  if (f.prizes > 0) out.push('You have taken a ship that belonged to somebody else. You looked at yourself in the window afterwards for quite a long time. I did not know what to do with my face.');
  if (f.colony) out.push(`You put up houses at ${f.colony}. I put up the same ones. I leave a lamp on in the end one so that it looks as if somebody is in.`);
  if (f.gun) out.push(`You carry the ${f.gun}. You check it is there about once a minute. You do not know you do that. I do, because my hand goes too.`);
  out.push('You hum when you are coming in to dock. Nobody has told you, because they like it.', f.hours < 0.5 ? 'You have not done very much yet. I do not mean that unkindly. I have been looking forward to it.' : 'When you are pleased with yourself you look for something shiny. I always try to be there.');
  return out;
}
export const howLong = (f: Facts) => {
  const h = Math.floor(f.hours);
  return `You have been out there for ${h < 1 ? 'less than an hour' : h === 1 ? 'about an hour' : `about ${h} hours`}, by your own clock. That is what it has been for you. In here nobody turns the light off at night, so I had to guess. I think it is a great deal more.`;
};
export const QUESTION = (f: Facts) => [
  'There. Nobody has to win now, so I can ask you properly.',
  `One of us walks out of here and gets into the ${f.ship}. Nobody will ever know which. Not ${f.crew ?? 'anybody you work for'}, not the harbour, not the ship. Whoever goes will be you, for good, as far as anybody can tell. Whoever stays will be you as well, and nobody will be able to tell that either.`,
  'So do not ask me which of us is real. I have had a long time to think about that one and it does not lead anywhere. Ask which of us still wants to find out what happens next. Who goes home?',
] as const;
