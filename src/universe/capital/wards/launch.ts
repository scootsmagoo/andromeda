import type { WardDef } from '../kit';
import { farewell, gantry, harbour, terminal, yard } from '../launch/forms';

const ward: WardDef = {
  id: 'launch', name: 'The Launch Fields', about: 'Where the settler ships leave from, full, every few minutes.', grip: 88,
  look: { temper: 'works', lively: 0.75, green: 0.3, neon: [[1, 0.72, 0.36], [0.45, 0.85, 1], [1, 0.34, 0.16]], walls: [[0.34, 0.33, 0.32], [0.46, 0.4, 0.31], [0.27, 0.13, 0.085], [0.24, 0.26, 0.28]], lid: 120 },
  plots: [
    { id: 'terminal', door: [-15, 74, 0, 30], name: 'Departures', what: 'The hall where the surplus of the city queues to be sent to somebody else’s world, under a board that clatters.', todo: 'Talk to who is going and who was not asked, find out where they are really being sent, and get at the board.', gain: 'The truth about it, and a say in it', risk: 1, at: [4, 3], radius: 84, reach: 900, form: terminal },
    { id: 'gantry', door: [34, 78, 0, 0], name: 'Gantry One', what: 'A settler ship, standing up, being filled. One leaves every six minutes.', todo: 'Watch from the fence, from the gallery in the blast tunnel or from the arm. Or go aboard and go up with it.', gain: 'A view nobody forgets', risk: 1, at: [2, 5], radius: 84, reach: 1400, form: gantry },
    { id: 'harbour', door: [14, 28, 4, -40], name: 'The Private Berths', what: 'Yachts on stalks over a pool, and a glass lounge for those who do not queue.', todo: 'Get into the lounge, hear what its guests say when nobody else is listening, and take a yacht round the bay.', gain: 'Good company, of a sort', risk: 0, at: [6, 4], radius: 84, reach: 620, form: harbour },
    { id: 'yard', name: 'The Cargo Yard', what: 'Everything the settlers were allowed to bring, in boxes, and a shed for what nobody came back for.', todo: 'Race a cargo loader, or find what somebody has lost.', gain: 'Race money and grateful people', risk: 0, at: [1, 3], radius: 84, reach: 620, form: yard },
    { id: 'farewell', door: [0, 50], name: 'The Street of Farewells', what: 'The last street before the ships: stalls, people who wave, a museum of journeys, and an office with no sign.', todo: 'Buy something to wave with, see the museum, and ask where the letters home are written.', gain: 'Company, and something the Ministry would rather you had not read', risk: 1, at: [3, 4], radius: 84, reach: 620, form: farewell },
  ],
  deeds: [
    { key: 'launch.divert', side: 'rising', name: 'Send the ships somewhere good', todo: 'Get into the signal box beside Departures and change a destination on the board. Then see where eight thousand people end up.', plot: 'terminal', sway: -18 },
    { key: 'launch.offship', side: 'rising', name: 'Get somebody off the ship', todo: 'Somebody aboard at Gantry One does not want to go. Walk them off and past the gate before the doors close.', plot: 'gantry', sway: -12 },
    { key: 'launch.letters', side: 'rising', name: 'Read out the real letters', todo: 'Find the office in the Street of Farewells where the settlers’ letters home are written, and read the real ones over the loudspeakers in Departures.', plot: 'farewell', sway: -14 },
    { key: 'launch.fill', side: 'regime', name: 'Fill a ship', todo: 'Take a stack of pamphlets from the volunteers’ desk in Departures and talk five people into going.', plot: 'terminal', sway: 9 },
  ],
};
export default ward;
