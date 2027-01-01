import { hex } from '../../../core/math';
import { combhall, festival, glasstheatre, nightgarden } from '../folk/forms';
import type { WardDef } from '../kit';

const ward: WardDef = {
  id: 'folk2', name: 'The Lantern Quarters', about: 'Tessar, Nuumi and Kyth, their lamps, and a feast every night without a permit.', grip: 50,
  look: { temper: 'neon', purpose: 'bazaar', lively: 1, green: 0.3, walls: ['#d8b078', '#3d3658', '#c98a2a', '#2f6f88'].map(hex), cloth: ['#1f6fb0', '#c84a1f', '#e0a020', '#6a4aa0', '#e8dcc0'].map(hex), neon: ['#ffc060', '#7a6aff', '#3ae0d0', '#ffb020', '#d07aff'].map(hex) },
  folk: [{ people: 'tessar', name: 'Tessar Lamps', at: [2, 2], r: 2 }, { people: 'nuumi', name: 'Nuumi Court', at: [6, 2], r: 2 }, { people: 'kyth', name: 'Kyth Corner', at: [5, 6], r: 2 }],
  plots: [
    { id: 'festival', name: 'Lantern Court', what: 'A feast every night, a different people’s each time, with a procession through the streets and a beast made of cloth.', todo: 'Carry a lantern, get inside the beast, dance, eat, and keep a lookout for inspectors.', gain: 'Food, music, credits and favours', risk: 0, at: [4, 4], radius: 84, form: festival },
    { id: 'glasstheatre', name: 'The Glass Theatre', what: 'A Tessar house of coloured glass where the audience has to buy the ending, and can bid against one another for it.', todo: 'Sit down, hear the story, and bargain for how it ends.', gain: 'The ending you paid for, and a cut of the takings', risk: 1, at: [3, 2], radius: 84, form: glasstheatre },
    { id: 'nightgarden', name: 'The Night Garden', what: 'Giant fungus that the Nuumi planted for shade, and under it a garden that only lights up for people who stand still.', todo: 'Stand still until it wakes, gather moths, and lead somebody through in the dark.', gain: 'Something that glows, and somebody safe', risk: 1, at: [5, 2], radius: 84, form: nightgarden },
    { id: 'combhall', name: 'The Humming House', what: 'Six hundred Kyth holding one chord. It has not stopped for eleven years, and neither has the census that is trying to count them.', todo: 'Join the chord, and help a hundred people be counted as six.', gain: 'A tune you cannot lose, honey, and a wrong number in the right place', risk: 1, at: [5, 5], radius: 84, form: combhall },
  ],
  deeds: [
    { key: 'folk2.lookout', side: 'rising', plot: 'festival', sway: -10, name: 'Keep a lookout at the feast', todo: 'Talk to the steward of the feast in Lantern Court, and ring the bell when you see inspectors.' },
    { key: 'folk2.ending', side: 'rising', plot: 'glasstheatre', sway: -12, name: 'Buy the ending they will not print', todo: 'Sit down in the Glass Theatre and bargain until the play ends the way the censor would not like.' },
    { key: 'folk2.dark', side: 'rising', plot: 'nightgarden', sway: -10, name: 'Lead somebody through the dark', todo: 'Talk to the lamp grower in the Night Garden, and take a stranger to the far gate without being seen.' },
    { key: 'folk2.count', side: 'rising', plot: 'combhall', sway: -14, name: 'Spoil the census', todo: 'Talk to the keeper of the chord in the Humming House, and be in every room that the clerk counts.' },
    { key: 'folk2.report', side: 'regime', plot: 'festival', sway: 10, name: 'Report the feast', todo: 'Talk to the permit officer outside Lantern Court, and write down three things at the feast that have no permit.' },
  ],
};
export default ward;
