import type { WardDef } from '../kit';
import { circuit, scrapyard, showroom, viaduct, works } from '../motor/forms';

const ward: WardDef = {
  id: 'motor', name: 'The Motor Mile', about: 'Works, garages and showrooms, and the fastest street on the planet.', grip: 70,
  look: { temper: 'works', lively: 0.8, neon: [[1, 0.42, 0.08], [1, 0.12, 0.06], [0.95, 0.8, 0.3], [0.1, 0.75, 0.8]], walls: [[0.3, 0.13, 0.085], [0.42, 0.38, 0.32], [0.24, 0.25, 0.27], [0.45, 0.28, 0.12]], green: 0.15 },
  plots: [
    { id: 'showroom', name: 'Camber and Daughters', what: 'Vehicles of every sort, new and very nearly new, and a tower of them behind.', todo: 'Look them over, have one painted, try it out and buy it. It comes when you press L from then on.', gain: 'Something with your name on the papers', risk: 0, at: [3, 3], radius: 84, reach: 620, form: showroom },
    { id: 'circuit', name: 'The Quarry Street Loop', what: 'The race they hold round real blocks and up between the towers, with a stand, pits and a ladder of five to beat.', todo: 'Race, or bet on somebody who can.', gain: 'Prize money and a name', risk: 1, at: [5, 5], radius: 84, reach: 900, form: circuit },
    { id: 'viaduct', name: 'Seven Arches', what: 'Mechanics, a taxi office and a cafe under a viaduct the trains gave up.', todo: 'Have your vehicle tuned or mended, drive a taxi for an evening, or ask who needs a driver and no questions.', gain: 'A faster vehicle, fares and odd friends', risk: 1, at: [1, 5], radius: 84, reach: 620, form: viaduct },
    { id: 'scrapyard', name: 'Grandfather’s', what: 'A breaker’s yard under a crane, where cars go that have stopped being cars.', todo: 'Sell something, buy something that still runs, or go after a car that should have been brought back.', gain: 'Scrap, a cheap runner and a chase', risk: 1, at: [1, 2], radius: 84, reach: 620, form: scrapyard },
    { id: 'halftrack', name: 'The Straightline Works', what: 'The Dominion’s half-tracks, made on a line you can walk along.', todo: 'Walk the line, see that some of them go wrong, or fly their new one for them.', gain: 'Test pilot’s pay, or a good deal of trouble for the Dominion', risk: 2, at: [5, 1], radius: 84, reach: 620, form: works },
  ],
  deeds: [
    { key: 'motor.getaway', side: 'rising', name: 'Get the printers out', todo: 'Ask Wick Tallow at Seven Arches who needs a driver, pick them up, lose the police and bring them home.', plot: 'viaduct', sway: -14 },
    { key: 'motor.bolts', side: 'rising', name: 'Half-tracks that only turn left', todo: 'Get at four steering boxes on the line at the Straightline Works without the foreman seeing.', plot: 'halftrack', sway: -16 },
    { key: 'motor.loop', side: 'rising', name: 'Beat the Paramount’s own driver', todo: 'Climb the ladder at the Quarry Street Loop and win against Captain Pennant in front of everybody.', plot: 'circuit', sway: -12 },
    { key: 'motor.pilot', side: 'regime', name: 'Fly the Corrector', todo: 'Take the Dominion’s new enforcement speeder round its course for the men from the Ministry, at the Straightline Works.', plot: 'halftrack', sway: 10 },
  ],
};
export default ward;
