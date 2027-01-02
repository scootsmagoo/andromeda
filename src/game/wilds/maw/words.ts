import { YEAR } from './well';

/** Who is minding the Lamp, by how many seconds have gone by out there since the player first came. She was nine. */
export const minder = (gone: number) => { const age = 9 + Math.floor(gone / YEAR); return age < 96 ? { name: age < 16 ? 'Nell, at the Lamp' : age < 60 ? 'Nell, Lamp keeper' : 'Old Nell, at the Lamp', age, own: true } : { name: 'Pip, Lamp keeper', age: 24, own: false }; };
export type Said = readonly [who: 'lamp' | 'him', line: string, /** Seconds before the next. */ wait: number];

export const HELLO: readonly Said[] = [
  ['lamp', 'Hello? This is the Lamp. I’m Nell. I’m nine, and I’m minding it while Mum’s asleep.', 6],
  ['lamp', 'If you go near the Maw your clock goes slow. So be quick, or I’ll be ten when you get back.', 6],
];
export const TIP: readonly Said[] = [['lamp', 'Aim over the top of it, not into it. Everybody goes for the middle. I don’t know why.', 5]];
export const THROWN: readonly Said[] = [
  ['lamp', 'That was a GOOD one. I wrote it on the wall.', 4.5],
  ['lamp', 'There’s a ship down there, you know. The Home by Supper. It’s been falling for two hundred years, and it hasn’t got there yet.', 7],
  ['lamp', 'Mum says a line would burn through. But not one made with iron from the moon that’s coming undone. It’s all in the river.', 7],
];
export const IRON: readonly Said[] = [
  ['lamp', 'That’s enough iron. Now you need more fuel than your tank holds. The waves in the fire will push you, and fill you up too.', 7],
  ['lamp', 'Keep low, stay on one, and get off before you cook.', 4],
];
export const SURFED: readonly Said[] = [
  ['lamp', 'Your tank’s glowing! That’s what you want. I think.', 4],
  ['lamp', 'You can fetch him now. Only it’s ever so slow down there. If you’re gone a minute, I’ll be old.', 6],
  ['lamp', 'It’s all right. Somebody’s always kept the Lamp. Go on.', 5],
];
/** The captain, from the first crackle of him. */
export const NEAR: readonly Said[] = [
  ['him', 'Hoooome... byyyy... Suuuupperrr...', 5],
  ['him', 'This is the Home by Supper. Captain Ambrose Tull. We seem to have lost the engine. Is that somebody?', 6],
];
export const BESIDE: readonly Said[] = [['him', 'Oh, well done. You’ve come very quickly. We’ve only been in trouble eleven minutes.', 6]];
export const WINDING: readonly Said[] = [
  ['him', 'I told my girl I’d be back for supper. She’s six. She’ll have laid the table by now, forks on the wrong side.', 6.5],
  ['him', 'The stars look odd from here. Do they look odd to you?', 5],
];
export const CLIMB: readonly Said[] = [
  ['him', 'There’s a wave coming up behind us. It’s rather a large one.', 5],
  ['him', 'My word. My WORD.', 5],
  ['him', 'Is it meant to be this colour?', 5],
  ['him', 'I can see the Lamp! Somebody’s left it on for me.', 6],
];
export const AGAIN = 'He’s sinking back. It’s all right: he hasn’t noticed.';
export const home = (gone: number, spent: number): Said[] => {
  const m = minder(gone), y = Math.max(1, Math.round(spent / YEAR)), old = y > 1 ? `${y} years` : 'a year', Old = y > 1 ? old : 'A year';
  return [
    m.own ? ['lamp', m.age < 30 ? `There you are! ${Old}, that took. I’ve been practising what to say, and I’ve forgotten it.` : `There you are. I was nine when you left. I’m ${m.age}. Don’t you dare say sorry.`, 6.5] : ['lamp', `Is that you? Granny Nell said you’d be along. She said it for ${old}. She was right about most things.`, 6.5],
    ['him', 'That’s a great many lights. It was one lamp and a goat when I left this morning.', 6],
    ['lamp', 'Captain Tull? Your girl lit that lamp, so you could find your way home. She kept it all her life. Then her girl did, and so on, down to me.', 8],
    ['him', '...How long was I?', 4.5],
    ['lamp', 'Long enough. We’ve laid you a place every night. Forks on the wrong side, and nobody ever knew why.', 7],
    ['him', 'Then I’m not late. Not if it’s still on the table.', 6],
  ];
};
/** After an ordinary dive. */
export const back = (gone: number, spent: number, how: string): Said | null => {
  const m = minder(gone); if (spent < 6 * 3600) return null;
  if (!m.own) return ['lamp', `Welcome back. That was ${how} by our clock. We kept the light on.`, 5];
  return ['lamp', m.age < 12 ? [`You were gone ${how}! I had toast.`, `That was ${how} out here. Mum’s awake now. She says hello.`, `${how[0]!.toUpperCase()}${how.slice(1)}, that took. I’ve lost a tooth.`][Math.floor(gone / 1000) % 3]! : `Welcome back. ${how[0]!.toUpperCase()}${how.slice(1)}, that was, by my clock.`, 5];
};
export const SPAT = (gone: number): Said => ['lamp', minder(gone).age < 14 ? 'There’s two of you on my screen. One of you is still going in. Don’t wave, it’ll only confuse you.' : 'It has sent you back a little before you left. It does that when it can’t keep something down.', 6];
