import type { BoostId } from '../../enclave-life';
/** The menu of The Bent Spoon. It folds out. Some of it does something; all of it is hot. */
export interface Tea { name: string; cost: number; note: string; taste: string; does: BoostId | 'heal' | null }
const t = (name: string, cost: number, note: string, taste: string, does: Tea['does'] = null): Tea => ({ name, cost, note, taste, does });
export const TEAS: readonly Tea[] = [
  t('House Black', 4, 'Repairs you', 'It tastes of Tuesday, in a good way.', 'heal'), t('Smoked Alder', 7, 'Shields fill faster', 'Like sitting near a fire that somebody else is looking after.', 'quick'), t('The Long Way', 9, 'You walk and run faster', 'It goes down on the left and comes round again on the right.', 'brisk'),
  t('Roofwalker’s Mint', 11, 'The jetpack uses less fuel', 'Cold at the edges, and a long way down.', 'float'), t('Cat’s Opinion', 8, 'Animals mind you less', 'There is a hair in it. That is on purpose.', 'hush'), t('Say Nothing', 14, 'Nobody reports you', 'You put the cup down and find that nobody saw you drink it.', 'mum'),
  t('Lamplighter', 10, 'You glow in the dark', 'Warm. Then warm in the ears. Then somebody reads by you.', 'glow'), t('Ironmonger’s Breakfast', 15, 'A thicker shield', 'The spoon stands up. The spoon salutes.', 'plated'), t('Second Thoughts', 12, 'The jetpack uses no fuel for a while', 'You had decided against it, and then you had some.', 'glide'),
  t('Tansy and Honey', 6, 'Repairs you', 'Somebody’s gran is in this, in spirit.', 'heal'), t('Going Home', 5, 'For people who are not there', 'It tastes of whatever your first kitchen smelled of. You did not have one. It tastes of that anyway.'), t('Old Rope', 3, 'Cheap', 'It is what it says.'),
  t('Nettle, Regretted', 4, 'Nobody finishes it', 'You finish it. People at the next table nod to you.'), t('Apology', 7, 'Comes with two cups', 'One is for somebody else. You look at the second cup for a while.'), t('The Inspector’s Usual', 5, 'Hot water', 'It is hot water. He has it every week, and leaves a tip, and never looks at the bill.'),
  t('Grey Morning', 5, 'Bergamot and a window', 'The street is very quiet, all the way down.'), t('Bitter Orange', 6, 'Sharp', 'It starts an argument, and then it lets you win.'), t('Canal', 2, 'Not from the canal', 'You ask. She says that it isn’t. She says it a bit fast.'),
  t('What She Is Having', 9, 'Whatever that is', 'You do not know what it was. It was the best one. You will never be able to order it again.'), t('Last Leaves', 1, 'The end of the tin', 'A little of all of them. It tastes like the room.'),
];
/** What the two of them have been at for forty years. Left is Brill, right is Osk. */
export const ROWS: readonly (readonly [string, string])[] = [
  ['It bends to the left.', 'It bends to the right. You have been sitting on the wrong side of this table since we met.'], ['A river bends left. It is the way the world turns.', 'Then the world is coming in at the wrong door.'], ['I have walked it eleven thousand times.', 'In one direction! You have never once walked back with me. You take the tram.'],
  ['That is my sugar.', 'It is on my side of the bend.'], ['He agrees with me.', 'He has not said a word. He is a hat stand, Brill.'], ['Forty years!', 'Forty-one in the spring. I have made a cake. You will say that it leans.'],
];
