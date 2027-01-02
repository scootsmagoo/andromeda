import type { WardId } from '..';

/** Who they are. Each has a reason, and not one of them is the same. */
export const WHO = {
  odile: { name: 'Odile Fray', title: 'Curtains', css: '#ffb27a' }, bram: { name: 'Bram Hoist', title: 'Mends lifts', css: '#9fd0ff' }, nibb: { name: 'Peregrine Nibb', title: 'Ministry of Angles, third floor', css: '#c9c3b0' },
  juno: { name: 'Juno Tack', title: 'Prompter, Studio Three', css: '#ff9fd0' }, plank: { name: 'Hester Plank', title: 'Guard of the Mile, struck off', css: '#a8e08a' }, tam: { name: 'Tam Wend', title: 'Drives the train to the spaceport', css: '#ffe08a' }, pip: { name: 'Pip Lorry', title: 'Runs across roofs', css: '#8affd8' },
} as const;
export type Who = keyof typeof WHO;

/** Somebody from each ward that is rid of him: who turns up at the door, what they have brought, and what is shouted on the day. */
export const CAME: Record<WardId, { name: string; trade: string; brings: string; says: string; cry: string }> = {
  garrison: { name: 'Corporal Win Sykes', trade: 'Was a guard until Thursday', brings: 'forty pairs of very shiny boots', says: 'I kept in step for nine years. Do you know what nobody tells you? The one in front does not know where we are going either.', cry: 'The Garrison! Out of step, and very sorry about it!' },
  oldtown: { name: 'Old Wilmot Crook', trade: 'Has a street named after him', brings: 'a map with the bends in', says: 'They came to straighten my street. I stood in the bend of it and would not move. They went round me. So you see it is still bent.', cry: 'Crook Street! Round the corner, and HERE!' },
  exchange: { name: 'Lavinia Coyne', trade: 'Adds things up', brings: 'the real figures', says: 'I have added it up four times. He cannot afford himself.', cry: 'The Exchange! He is not worth the paper!' },
  heights: { name: 'Mrs Arabella Vane', trade: 'Has a terrace', brings: 'ice', says: 'One could see it all from my balcony, you know. One simply had the blinds down. It is not an excuse. I have brought ice.', cry: 'The Heights! We came by the STAIRS!' },
  launch: { name: 'Porter Giles Underhay', trade: 'Carried the bags', brings: 'nine hundred suitcases that nobody came back for', says: 'They had me take the cases off again at the back. Folk went, the bags stayed. I have got them all. I have kept them dry.', cry: 'The Launch Fields! Nobody else is going ANYWHERE!' },
  palace: { name: 'Gwendolen Starch', trade: 'Irons his sashes', brings: 'a key', says: 'Eleven years of sashes. He cries into the left end of them. I thought that somebody ought to know. I do not know why.', cry: 'The Mile! From the INSIDE!' },
  arcades: { name: 'Hubert Lace', trade: 'Ribbons, by the yard', brings: 'a mile of ribbon', says: 'He had me sell it in lengths of exactly one metre. People’s heads are not exactly one metre.', cry: 'The Arcades! Everything must GO!' },
  strip: { name: 'Lucky Annette', trade: 'Deals cards', brings: 'a pack with five aces', says: 'The house always wins. I thought, well then, which house?', cry: 'The Strip! All of it, on US!' },
  motor: { name: 'Spanner Joyce', trade: 'Welds', brings: 'eleven half-tracks that only turn left', says: 'I did the steering on those. You are welcome. You cannot park one, but you cannot invade with one either.', cry: 'The Motor Mile! Left, and left, and LEFT!' },
  folk1: { name: 'Hob Ember', trade: 'Strikes the bell', brings: 'a bell', says: 'We were counted twice, and it came to a different number each time. They blamed us. We are not good at standing still.', cry: 'The Commons! All the kitchens of it!' },
  folk2: { name: 'Lantern Ysolde', trade: 'Plays second flute', brings: 'the whole band', says: 'They said that we might play, if it was a march. You can dance to a march. You have to be very angry, and very good.', cry: 'Lantern Court! And a one, and a two, and a SEVEN!' },
  folk3: { name: 'Seventy-One, who is now called Maud', trade: 'Was a serial number', brings: 'her own name, on a tin badge', says: 'I have had it for eight days. I say it in the morning to see whether it still works.', cry: 'We have got NAMES! Shall I read them? I have got ALL DAY!' },
  lowlights: { name: 'Madame Zephine', trade: 'Stage manager', brings: 'the smoke machine', says: 'Half his ministers have cried in my dressing rooms, darling. I know all of their shoes.', cry: 'The Low Lights! We have never been up this EARLY!' },
  stacks: { name: 'Nan Bellows, floor eighty', trade: 'Soup', brings: 'soup', says: 'There were eleven of us in the one room, and we still kept a chair for whoever came. Sit down. You are whoever came.', cry: 'The Stacks! All nine hundred million! Well, all who could get in the LIFT!' },
  voice: { name: 'Cuthbert Inkpen', trade: 'Wrote yesterday', brings: 'a better one', says: 'I changed the news every night. I got so good at it that I rang my own mother to see whether she had existed.', cry: 'The Voice! This is LIVE!' },
  pleasure: { name: 'Big Roland', trade: 'Runs the wheel', brings: 'balloons', says: 'The minimum smile. I had to measure it. With a THING. On children. I have put the thing in the lake.', cry: 'The Gardens! Nobody is measuring you!' },
};

/** The loudspeakers, as the chapters go by. He has been told that there is a draught, and nobody has dared to tell him what it is. */
export const DRAUGHT: readonly (readonly string[])[] = [
  [], ['Citizens! There is a DRAUGHT! I have felt it on my neck! Whoever has left something open is to CLOSE it!', 'A reminder. There are no curtains on this planet, because there is nothing behind them.'],
  ['The draught is NOT in the palace! I have had it looked for! It is coming from OUTSIDE!', 'Any citizen who sees a line that is not straight is to stand on it until somebody comes!', 'Whistling has been found to be out of tune, and is therefore cancelled!'],
  ['The draught has been ARRESTED! It was in a curtain shop! I was very brave about it!', 'There is no draught! There never was one! I am wearing this blanket because it is a CAPE!'],
  ['Who said that? Who keeps SAYING it? I did not say that there is room! I was MADE to! By a BOARD!', 'There is a gentle air about the palace today. It is fresh. It is LIKED. Shut the windows. Shut ALL of them!'],
  ['Everybody is to stay at home tomorrow! In ROWS!', 'Goodnight. I am not cold. I am not. Is somebody there? Can they hear me when I... is the little light still on?'],
  ['GO HOME! You are all going home! Why are you all going home in THIS direction?'],
];
/** What one hears in the street, as it goes: by ward still his, and by ward that is not. */
export const STREETS: { his: readonly string[]; loose: readonly string[] } = {
  his: ['Somebody has bent the line on our corner. I walked round it twice. I feel very well.', 'Did he say that? Out loud? He said it on the SCREEN?', 'I do not know anything about any curtains. Why, do you?', 'Keep walking. I only wanted to say that it was a good bend.', 'My neighbour whistled. I have lived next to him for nine years. I did not know that he had a mouth.'],
  loose: ['In here if you need it. Second door, mind the cat.', 'We have left the door on the latch. Everybody has. It bangs all night. It is lovely.', 'Is that the one? That is the one. Do not wave. ...Oh, go on, wave.', 'They went home, the wardens. One of them left his whistle. My girl has learnt the tune on it.'],
};
/** What each of his four sentences said, the gap in it, and what may be put there. He reads it out. He has never listened to it. */
export const CUE: readonly { a: string; b: string; was: string; put: readonly [string, string, string]; echo: readonly [string, string, string] }[] = [
  { a: 'Citizens! There is no room for ', b: '!', was: 'weakness', put: ['my hats. They have four hundred floors', 'argument, so I have stopped arguing. You were right', 'me. I have measured. I do not fit'], echo: ['Four hundred floors. Of HATS. He said it himself.', 'We were right! He said so! What about?', 'He does not fit. Well, no. It is the shoulders.'] },
  { a: 'Every one of you will stand ', b: '!', was: 'straight, and in line', put: ['wherever you like', 'up, and go and see your mother', 'on one leg, until I say. ...I have forgotten to say'], echo: ['Wherever we like. I am standing HERE.', 'I did go and see my mother. She says thank you to him, and that it changes nothing.', 'We were all on one leg for an hour. It was the best hour of the year.'] },
  { a: 'The settlers have gone to a better world, and they ', b: '!', was: 'never write, because they are so happy', put: ['are all still at the station. Go and ask', 'did not want to go', 'would like their suitcases back'], echo: ['We went to the station. All of us. It was true.', 'He said that they did not want to go. He just SAID it.', 'Nine hundred suitcases. Somebody has been keeping them dry.'] },
  { a: 'I have never, in my whole life, been afraid of ', b: '!', was: 'anybody', put: ['anything but you', 'curtains. ...I have just had a shiver', 'being wrong, and yet here we are'], echo: ['He is afraid of US. Did you ever?', 'Curtains. Who would be afraid of a CURTAIN?', '“And yet here we are.” I have had it put on a cushion.'] },
];
