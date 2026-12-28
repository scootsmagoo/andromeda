import type { Theme } from '../../universe/cave';

/** What was written down by those who came in before. Nobody asked them to be cheerful. */
export const LOGS: readonly { title: string; text: string }[] = [
  { title: 'Survey log, day 3', text: 'The scanner says the chamber ahead is empty. The scanner has said that about four chambers now. In two of them it was right.' },
  { title: 'Survey log, day 9', text: 'Counted the stalactites on the way in. Forty-one. Counted them again on the way out. Forty. Did not count them a third time.' },
  { title: 'Personal notes', text: 'If the air moves, walk with it. It wants out as much as you do. This is the only useful thing I have learned in eleven years of caves.' },
  { title: 'Expedition diary', text: 'Oskar went ahead with the good lamp. I can still hear him, now and then, telling us that it is perfectly safe. He has been saying it in the same tone for two days.' },
  { title: 'Supply list', text: 'Rope: enough. Food: nine days. Lamp oil: nine days. Sense: we left that at the top, where it would keep.' },
  { title: 'Recording, last of six', text: 'They do not like the light but they do not mind it either. What they mind is the noise. So I am whispering this. I should perhaps have thought of that before the drill.' },
  { title: 'Field notes on the big one', text: 'It charges in a straight line, and it means it. Stand in front of something solid, and then do not. The soft part is at the back, where it keeps everything it is ashamed of.' },
  { title: 'Field notes on the spitters', text: 'They keep their distance and they keep their temper. The sac behind is under pressure. A person with a steady hand need only be steady once.' },
  { title: 'Letter, not sent', text: 'You would like it here. It is quiet, the rent is nothing, and no one has asked me about my plans. I will write again when I have found the way up.' },
  { title: 'Geologist, handwriting poor', text: 'Eleven thousand years to grow one finger of stone. I have knocked off six with my helmet since breakfast. I feel I owe somebody a letter.' },
  { title: 'Notice to the crew', text: 'Whoever is eating the eggs, please stop. We have now met the mother.' },
  { title: 'Survey log, final', text: 'Found what we came for. It is beautiful, it is worth a fortune, and it is behind her. Will wait until she sleeps. Day four of waiting.' },
];
export const WRECK_LOG = { title: 'Flight recorder', text: 'Altitude: falling. Altitude: falling. Altitude: none. Altitude: less than none. Recorder notes that the ground was open at the time, and has since closed.' };
/** Under the name, on the way in. */
export const AIR: Record<Theme, string> = {
  crystal: 'Something down there is shining, and it is not the sun', ice: 'Blue all the way down', lava: 'The floor has not finished', fungal: 'It smells of rain, and of something that likes rain', flooded: 'Water, a long way in, talking to itself', bone: 'Dry as a sermon. Others have rested here',
};
export const RARE = { heart: 'A heart of crystal, still beating', hull: 'The front half of a ship, a long way below the ground', lake: 'Something pale is swimming down there, in no hurry' } as const;
