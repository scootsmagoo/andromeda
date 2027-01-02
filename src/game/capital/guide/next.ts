import type { Showing, Teller } from '../next';

/** What is on at the places of the first crew's wards, by the clock. A ward that has a next.ts of its own says this better and its word counts first. */
const LIST: readonly Showing[] = [
  { name: 'The feast of the night', what: 'A different people’s every night, with a procession and a beast made of cloth.', plot: 'festival', from: 17, till: 4 },
  { name: 'The market on the trading floor', what: 'Six pits, open outcry, and anybody with money may shout.', plot: 'floor', from: 9, till: 17.5 },
  { name: 'The changing of the guard', what: 'Every four minutes, day and night, under the Paramount’s balcony. You can watch it, or fall in.', plot: 'court', from: 7, till: 21 },
  { name: 'The show at the Velvet Ruler', what: 'Dancers, a band, and a magician who needs a volunteer.', plot: 'velvet', from: 18, till: 5 },
  { name: 'The band at Under the Hat', what: 'They know the anthem, and another set of words for it.', plot: 'underhat', from: 19, till: 3 },
  { name: 'The volcano at the Even Temper', what: 'It goes up every few minutes, and looks best after dark.', plot: 'eventemper', from: 18, till: 5 },
  { name: 'Supper on the Tidestair', what: 'Bowls float past on a hot river, and one takes what one likes.', plot: 'tidestair', from: 18, till: 23 },
  { name: 'The Night Garden opens', what: 'It lights up for people who stand still.', plot: 'nightgarden', from: 19.5, till: 5 },
];
export default { id: 'guide', name: 'The guide', weight: -1, showings: LIST } satisfies Teller;
