import type { PlotDef } from '../kit';

/** What the Places list says of a place once the Paramount is out, where what it said before would no longer be true: what it is, and what there is to do. A place that is not in here is as it was. */
const AFTER: Readonly<Record<string, readonly [what: string, todo?: string]>> = {
  throne: ['It was the Paramount’s palace. Anybody can walk in now.', 'Ride up to the top, sit in the chair, and go and look at his rooms. Somebody you know may be at the foot of the tower.'],
  court: ['The square under the balcony. Nobody speaks from it now, and nobody has to stand in rows.', 'Sit down, which was never allowed.'],
  mile: ['The pools of the Straight Mile, with stalls down the middle of it and a bend in the line.', 'Walk it. Step on the line, if you would like to.'],
  gallery: ['Both sides of the Mile, given over to people who were said to have stood up straight.', 'Read what they did, and what has been chalked underneath.'],
  nought: ['The stone the whole planet was measured from.', 'Start here, and walk in any direction.'],
  ministry: ['Where permits came from, and went to.', 'See what they do with all that paper now.'],
  bureau: ['A hundred and fifty metres of chest of drawers, where people were looked up to be sent away.', 'See who is left at the front desk.'],
  prison: ['It was the prison of the Metropole, where crooked people were made straight by facing a corner.', 'See who is still there, and let them out if anybody is.'],
  school: ['Where guards were taught. The front steps are four metres each.'],
  walkers: ['Walkers that belonged to the Dominion, kept between the boots of one that has never taken a step.'],
  halftrack: ['They made half-tracks for the Dominion here, on a line you can walk along.', 'Walk the line, and see what there is to fly.'],
  vault: ['The bank that held the Paramount’s own money.', 'Open an account, rent a box, or take a loan.'],
  archive: ['Everything the Dominion would rather nobody had remembered, filed under the street by people who did.'],
  reserve: ['Twelve fine white towers behind a wall. They were reserved for somebody.', 'Find out for whom.'],
  mast: ['The transmitter. Everything the Paramount said to the planet went out from a deck two hundred metres up.', 'Go up, by the lift or by the ladder, and look at the city.'],
  studio: ['Where everything on every screen in the city is made, live, in front of an audience.', 'Be in the audience, be on the programme, or cut the evening news.'],
  farewell: ['The last street before the ships: stalls, people who wave, and a museum of journeys.', 'Buy something to wave with, and see the museum.'],
  terminal: ['The hall where people queued to be sent to somebody else’s world. The ships on the board are coming home.', 'Talk to who has just come back.'],
  gantry: ['Where the settler ships stood to be filled. They come back to it now.', 'Watch them come in from the fence, from the gallery in the blast tunnel or from the arm.'],
};
type Told = Pick<PlotDef, 'id' | 'what' | 'todo'>;
/** A place as it should be described today. While he rules, and where he has won, that is as its ward wrote it. */
export function asNow<T extends Told>(p: T, end: string | null): T { const a = end === 'free' || end === 'usurped' ? AFTER[p.id] : undefined; return a ? { ...p, what: a[0], todo: a[1] ?? p.todo } : p; }
export const TOLD_AFTER = Object.keys(AFTER);

/** What the whole planet is, in a line and in a paragraph. */
export const lineOf = (end: string | null) => (end === 'free' ? 'One city, and nobody runs it alone' : end === 'usurped' ? 'One city, run by you' : 'One city, run by one man');
export const aboutOf = (end: string | null, before: string) => (end === 'free' ? 'A planet that is one city. Paramount Cassius Strutt ran it until you and some others put him out. It belongs to the people who live in it, and it is all open.' : end === 'usurped' ? 'A planet that is one city. Paramount Cassius Strutt ran it until you put him out and sat down in his chair.' : before);
