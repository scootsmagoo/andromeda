import type { WardDef } from '../kit';
import { FORMS } from '../voice/forms';

const ward: WardDef = {
  id: 'voice', name: 'The Voice', about: 'Studios, printing works and the office that decides what happened yesterday.', grip: 90,
  look: { temper: 'grand', purpose: 'signal', lively: 0.9, walls: [[0.3, 0.33, 0.35], [0.12, 0.15, 0.18], [0.42, 0.4, 0.36], [0.22, 0.07, 0.06], [0.2, 0.24, 0.28]], neon: [[1, 0.3, 0.2], [0.42, 0.92, 1], [1, 0.78, 0.35]] },
  plots: [
    { id: 'studio', name: 'Studio One', what: 'Where everything on every screen in the city is made, live, in front of an audience.', todo: 'Be in the audience, be on the programme, cut the evening news, or run the floor for one of his speeches.', gain: 'A very large audience', risk: 2, at: [3, 3], ...FORMS.studio },
    { id: 'mast', name: 'The Mast', what: 'The transmitter. Everything the Paramount says to the planet goes out from a deck two hundred metres up.', todo: 'Get past the gate, by the lift or by the ladder, and decide what the planet hears.', gain: 'The ear of the whole planet', risk: 3, at: [3, 5], reach: 1500, ...FORMS.mast },
    { id: 'fanshq', name: 'StrictlyFans House', what: 'The head office of the most subscribed page in the galaxy, in the shape of a fan.', todo: 'Meet the people who write the comments, write some, or look into why nobody can find the button for leaving.', gain: 'A fee for each comment', risk: 1, at: [5, 5], reach: 1300, ...FORMS.fans },
    { id: 'press', name: 'The Straight Word', what: 'The newspaper, and the hall where nine million copies of it are printed each night.', todo: 'Make up the front page and start the presses.', gain: 'Tomorrow’s front page', risk: 1, at: [1, 3], reach: 900, ...FORMS.press },
    { id: 'lot', name: 'The Lot', what: 'A street of house fronts with nothing behind them, where the drama is filmed and the extras live.', todo: 'Stand in for an actor who did not come, and talk to the people in the street.', gain: 'A day’s pay, and being recognised', risk: 1, at: [5, 2], radius: 82, ...FORMS.lot },
  ],
  deeds: [
    { key: 'voice.seize', side: 'rising', name: 'Seize the transmitter', todo: 'Get up to the deck of the Mast, turn its three dishes round and keep them on the air for a minute', plot: 'mast', sway: -25 },
    { key: 'voice.news', side: 'rising', name: 'Cut the evening news so that it is true', todo: 'Use the cutting bench at Studio One, and get it past the man who checks it', plot: 'studio', sway: -12 },
    { key: 'voice.sheet', side: 'rising', name: 'Read the news, and not what is on the sheet', todo: 'Ask the floor manager at Studio One for the newsreader’s chair', plot: 'studio', sway: -10 },
    { key: 'voice.page', side: 'rising', name: 'Print a front page with something in it', todo: 'Set three lines of type at the Straight Word and start the press', plot: 'press', sway: -12 },
    { key: 'voice.leave', side: 'rising', name: 'Mend the button for leaving StrictlyFans', todo: 'Open the case on the comment floor of StrictlyFans House and join up what was cut', plot: 'fanshq', sway: -11 },
    { key: 'voice.speech', side: 'regime', name: 'Make the Paramount’s speech go well', todo: 'Ask the image-maker at Studio One, then put right whatever goes wrong while he speaks', plot: 'studio', sway: 14 },
    { key: 'voice.comments', side: 'regime', name: 'Write comments for the Paramount’s page', todo: 'Take a desk at StrictlyFans House and write four that the Office of Comments will pass', plot: 'fanshq', sway: 6 },
  ],
};
export default ward;
