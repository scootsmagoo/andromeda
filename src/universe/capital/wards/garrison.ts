import type { WardDef } from '../kit';
import { armoury, barracks, pool, prison, school } from '../garrison/forms';

const ward: WardDef = {
  id: 'garrison', name: 'The Garrison', about: 'Barracks that stand to attention, and the prison, which is square. Everybody in step.', grip: 98,
  look: { temper: 'works', lively: 0.35, lid: 90, walls: [[0.2, 0.2, 0.19], [0.27, 0.25, 0.22], [0.16, 0.165, 0.17], [0.24, 0.1, 0.075]], neon: [[1, 0.24, 0.1], [1, 0.62, 0.26], [0.95, 0.8, 0.55]], green: 0.12 },
  plots: [
    { id: 'prison', name: 'The Correctional', what: 'The prison of the Metropole, where crooked people are made straight by facing a corner.', todo: 'Visit somebody, carry their letters, be locked up, or get all of them out.', gain: 'People who owe you, and who know things', risk: 2, at: [4, 2], radius: 84, reach: 1100, form: prison },
    { id: 'barracks', name: 'Barracks Nine', what: 'Barracks in the shape of guards, standing to attention, and the ground they drill on.', todo: 'Talk to the guards, deliver their letters, play football with them, or drill them round the square.', gain: 'Friends in uniform', risk: 1, at: [4, 4], radius: 84, reach: 1100, form: barracks },
    { id: 'school', name: 'The School of Bearing', what: 'Where guards are taught. The front steps are four metres each.', todo: 'Run the course against the clock, or shoot on the range for prizes.', gain: 'Your name on a board, and weapons', risk: 0, at: [3, 3], radius: 84, reach: 900, form: school },
    { id: 'armoury', name: 'The Powder House', what: 'Nine shells as tall as churches, and everything smaller that goes off.', todo: 'Get in over the wall, through the wire or by the gate, and see to the shells. There is a pay chest in there as well.', gain: 'Weapons, and eleven weeks of somebody’s pay', risk: 3, at: [5, 3], radius: 84, reach: 900, form: armoury },
    { id: 'walkers', name: 'The Walker Sheds', what: 'The Dominion’s walkers, kept between the boots of one that has never taken a step.', todo: 'Drive a walker: round the course for them, or off down the street.', gain: 'A walker, for as long as nobody stops you', risk: 2, at: [3, 4], radius: 84, reach: 1100, form: pool },
  ],
  deeds: [
    { key: 'garrison.break', side: 'rising', name: 'Empty the Correctional', todo: 'Ask for Bea Crumb in the queue outside the prison gate. Her brother is inside for round bread, and has a plan.', plot: 'prison', sway: -25 },
    { key: 'garrison.letters', side: 'rising', name: 'Deliver the crooked letters', todo: 'The post room at Barracks Nine keeps back letters whose writing slopes. Get the sack, and find the guards they were written to.', plot: 'barracks', sway: -10 },
    { key: 'garrison.match', side: 'rising', name: 'Play the third file at football', todo: 'Ask Corporal Lidd on the pitch at Barracks Nine for a game. Guards who have laughed are harder to order about.', plot: 'barracks', sway: -8 },
    { key: 'garrison.mutiny', side: 'rising', name: 'Help the third file make up its mind', todo: 'Letters, pay and a game of football: when two of those have been seen to, talk to Sergeant Tarrant by the dais at Barracks Nine.', plot: 'barracks', sway: -22 },
    { key: 'garrison.powder', side: 'rising', name: 'Put something else in the shells', todo: 'Get into the Powder House and turn three valves on the gallery in front of the great shells. It is easier by night.', plot: 'armoury', sway: -16 },
    { key: 'garrison.walk', side: 'rising', name: 'Take a walker for a walk', todo: 'Climb into one at the Walker Sheds, get it out into the street, and lean on the prison wall with it.', plot: 'walkers', sway: -12 },
    { key: 'garrison.drill', side: 'regime', name: 'Drill the third file', todo: 'Ask Captain Stroud on the dais at Barracks Nine for the whistle, and march twenty-four guards round the square without losing any.', plot: 'barracks', sway: 9 },
    { key: 'garrison.trial', side: 'regime', name: 'Try out the new walker', todo: 'Ask Quartermaster Ploom at the Walker Sheds, and take it round the course in time.', plot: 'walkers', sway: 8 },
  ],
};
export default ward;
