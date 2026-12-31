import type { Mood } from '../../../render/strutt';

/** Everything that is said at the Grand Parade, by him, by them, and by the person who has to sweep up after. */
export const SPEECH: readonly (readonly [Mood, string])[] = [
  ['proud', 'Citizens! Legions! Subscribers! Look at you! Look at the lines! I could hang a door on you!'],
  ['cross', 'They said a parade could not go on for eleven years. They said the legs would give out. The legs did. We got new legs!'],
  ['tender', 'When I was a boy I had nothing. Only a window, and the window had no blinds. And the light came in. Anyhow! It came in any way it liked!'],
  ['cross', 'So I ask you. What is bent? The road is bent! The river is bent! The neighbours are bent, and there are five of them, and they have a nerve!'],
  ['proud', 'And what do we do with bent things? We straighten them! And if they snap? Then they were not good enough to be straight!'],
  ['tender', 'I love every one of you. I have a list.'],
  ['proud', 'I shall now turn, so that you may have the other side. There! Remember where you were!'],
  ['cross', 'Somebody coughed. In the ninth row. It was a round sort of cough. We will find you, and we will find what you caught it from!'],
  ['proud', 'One people! One line! One extremely good chin! Chins up! Chins UP! CHINS UP!'],
];
/** What gets loaded into the prompter, and how it goes when he reads it out. */
export const SCRIPTS: readonly { id: string; label: string; note: string; lines: readonly string[] }[] = [
  { id: 'soup', label: 'A recipe for soup', note: 'He has never once looked at what he is reading.', lines: ['Citizens! Take two onions! Do not be afraid to cry!', 'Soften them! Gently! GENTLY! And when they are soft, they are ready, and so, my people, are we!'] },
  { id: 'fears', label: 'A list of his fears, in his own writing', note: 'Pim found it down the back of the throne.', lines: ['Citizens! I am afraid of geese! I am afraid of stairs going down! I am afraid that nobody would come if they did not have to!', 'I am afraid of... who wrote this? This is my handwriting. I am afraid of my handwriting!'] },
  { id: 'letter', label: 'A love letter to an electric fan', note: 'There is a drawer of them.', lines: ['My darling! You turn your head from side to side, but I know that you are only looking for me!', 'Low! Medium! HIGH! I have never... this is private. Why is this... it is a very GOOD fan!'] },
];
export const LOST: readonly string[] = ['That is... give that back. Somebody give that back. It is glued. It was GLUED.', 'Stop it. Stop laughing. I am ordering you to... it is not funny. Is it funny?', 'It was a very good chin.'];

export type Who = 'strutt' | 'dotty' | 'plumb' | 'pim';
export const WHO: Record<Who, { name: string; title: string; css: string }> = {
  strutt: { name: 'Paramount Cassius Strutt', title: 'The Paramount', css: '#ff6a70' }, dotty: { name: 'Dotty Vane', title: 'President of the fan club', css: '#ffc9a0' },
  plumb: { name: 'Sergeant Plumb', title: 'Stage door', css: '#c9ccd6' }, pim: { name: 'Pim Oddy', title: 'Stagehand', css: '#ffe0a0' },
};
/** Thrown by the lectern: he has always wanted his words to have an impact. */
export const WORDS = ['STRAIGHT', 'ORDER', 'CHINS UP', 'SILENCE', 'MINE', 'KNEEL', 'LINE', 'NO'] as const;
export const TAUNTS: readonly string[] = ['You are standing in a very bent way! I can see it from up here!', 'Feel my rhetoric! It weighs forty kilos a word!', 'Stay still and be addressed!', 'I have never lost an argument! I have never had one either! Nobody dared!', 'That was my good fan! She was called Beatrice!'];
