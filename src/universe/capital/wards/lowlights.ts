import type { WardDef } from '../kit';
import { alley, alleyFit, hat, hatFit, hourglass, hourglassFit, lightFit, lighthouse, velvet, velvetFit } from '../lowlights/forms';

const ward: WardDef = {
  id: 'lowlights', name: 'The Low Lights', about: 'The red-light streets: clubs, cabarets, pawnshops, and the people who run them.', grip: 40,
  look: { temper: 'neon', lively: 1, adults: true, green: 0, walls: [[0.16, 0.075, 0.07], [0.12, 0.08, 0.11], [0.2, 0.11, 0.075], [0.085, 0.075, 0.1], [0.23, 0.16, 0.12]], cloth: [[0.34, 0.03, 0.07], [0.3, 0.12, 0.03], [0.14, 0.03, 0.16], [0.03, 0.1, 0.14]], neon: [[1, 0.16, 0.34], [1, 0.46, 0.1], [1, 0.1, 0.1], [0.72, 0.16, 1], [1, 0.3, 0.6]] },
  plots: [
    { id: 'velvet', door: [1.5, 46, 0, 22], name: 'The Velvet Ruler', what: 'The best-known strip club on the planet. The Paramount has never been. There is a booth with his name on it.', todo: 'Watch the show, tip the performers, put your hand up when the magician asks, work a shift on the door.', gain: 'Secrets, wages and a good seat', risk: 1, at: [3, 3], radius: 82, reach: 620, form: velvet, fit: velvetFit },
    { id: 'alley', name: 'Threepenny Row', what: 'A crooked lane with a pawnbroker, a parlour that makes you somebody else, and a card table in a cellar.', todo: 'Pawn things and buy them back, buy a disguise, play Crooked Straight, or catch whoever is cheating at it.', gain: 'Whatever fell off something', risk: 2, at: [5, 5], radius: 82, reach: 560, form: alley, fit: alleyFit },
    { id: 'underhat', door: [3, 46, 0, 17], name: 'Under the Hat', what: 'A cabaret in a hat ten storeys high. The house band knows the anthem, and another set of words for it.', todo: 'Take a table, heckle the inspectors, and conduct the whole house in the wrong anthem.', gain: 'A tune nobody can stop humming', risk: 1, at: [1, 4], radius: 82, reach: 620, form: hat, fit: hatFit },
    { id: 'lateshift', door: [4, 44, 0, 19], name: 'The Late Shift', what: 'An all-night bar at the foot of a lighthouse. The sea is four thousand kilometres away and has never been there.', todo: 'Drink with the people who run the ward, hear what is for sale, and carry something for somebody.', gain: 'Friends who do not ask', risk: 1, at: [5, 2], radius: 82, reach: 620, form: lighthouse, fit: lightFit },
    { id: 'hourglass', door: [4, 48, 0, 20], name: 'The Hourglass', what: 'A hotel that lets its rooms by the hour, to people who need to sleep or to talk where nobody listens.', todo: 'Sleep an hour, rent a quiet room, or stand in the corridor and listen at the doors.', gain: 'Rest, and other people’s business', risk: 0, at: [2, 6], radius: 82, reach: 620, form: hourglass, fit: hourglassFit },
  ],
  deeds: [
    { key: 'lowlights.anthem', side: 'rising', name: 'Teach the house the wrong anthem', todo: 'Get up beside the band at Under the Hat and conduct. If the house keeps time, the street picks it up.', plot: 'underhat', sway: -10 },
    { key: 'lowlights.courier', side: 'rising', name: 'Carry a glove across the ward', todo: 'Ask Mrs Halfcrown at The Late Shift for something to carry. It goes to a room at The Hourglass, and somebody will follow you.', plot: 'lateshift', sway: -12 },
    { key: 'lowlights.moustache', side: 'rising', name: 'Deal with the man in the false moustache', todo: 'He is at the corner table in The Velvet Ruler, and he is an under-minister. Find out which, and decide what it is worth.', plot: 'velvet', sway: -14 },
    { key: 'lowlights.names', side: 'regime', name: 'Keep a list at the door', todo: 'Inspector Crisp stands outside The Velvet Ruler behind a newspaper. He wants the names of whoever goes in.', plot: 'velvet', sway: 10 },
  ],
};
export default ward;
