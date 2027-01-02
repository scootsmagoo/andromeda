/** What is written and said at the Launch Fields that is more than one line long, and what has to match something elsewhere. */

/** What they really wrote. Kept in a cupboard, by place, by somebody who could not bring herself to burn them. */
export const REAL: readonly { from: string; of: string; text: string }[] = [
  { from: 'Ines Marrow', of: 'Ferrow', text: 'Abel. There is no house. There were houses, and there were people in them, and the day we came they were standing by the road with their chairs. An old man gave me his key. He showed me how you have to lift the door. I am living in his house, Abel, and I do not know where he is living. Do not come. Do not let anybody come.' },
  { from: 'Lise Larkin', of: 'Saltmarch', text: 'Pim, you would laugh. By the sea, they said. We walked out to look for it. It is a day’s walk now. I put a shell in with this. I am all right. I have got a job counting the tins. If they write to you that I am happy, count the tins.' },
  { from: 'Jory Vell, cousin of Lio', of: 'Number Nine', text: 'To whoever has my bunk: turn the handle left and then right or it sticks. I keep thinking about that. There are nineteen of us to the house. I have the bed from four until midnight. It has a window, they were right about that, and eighteen other people who were promised it. Can somebody write back? It is allowed to be short.' },
];
/** Three things somebody at the desk may promise, and what there is to say about them. */
export const PROMISES = [{ id: 'house', label: 'A house', note: 'With a door that is yours' }, { id: 'window', label: 'A window', note: 'And something outside it' }, { id: 'hill', label: 'A hill', note: 'To walk up, by yourself' }] as const;
export type Promise3 = (typeof PROMISES)[number]['id'];
/** Seven who have not made up their minds, and the one thing that would do it. What they say gives it away, if one listens. */
export const WAVERERS: readonly { name: string; title: string; wants: Promise3; line: string; yes: string; no: string }[] = [
  { name: 'Bertil Oxley', title: 'Has five brothers', wants: 'house', line: 'I have never in my life shut a door and had it stay shut.', yes: 'A door. And it would be my own hand that shut it. Where do I sign?', no: 'That is nice. My brothers would all come and look at it.' },
  { name: 'Nell Farrant', title: 'Works on the lower levels', wants: 'window', line: 'Somebody told me it rained last week. I said, did it? What did it look like?', yes: 'With weather in it? All of the weather? Give me the pen.', no: 'I would not know what to do with that. I would sit in it and wait for the lamps to go off.' },
  { name: 'Cosmo Wray', title: 'Lift attendant', wants: 'hill', line: 'Up, down. Up, down. And never once by my own legs.', yes: 'And nobody presses anything? One just goes up it? Ha! Yes. Yes, put me down.', no: 'Would it have a lift in it?' },
  { name: 'Mrs Idony Peel', title: 'Landlady', wants: 'hill', line: 'Forty lodgers. I love them all. I should like to hear what it is like when none of them is speaking.', yes: 'And the wind, I suppose. Only the wind. Oh, my dear.', no: 'Then somebody would want to lodge in it.' },
  { name: 'Ruark Sedge', title: 'Paints number plates', wants: 'window', line: 'I have done grey for thirty years. I have heard there is a green.', yes: 'And it changes? By itself? In the spring? I will bring my brushes.', no: 'What colour is it? You do not know. No, then.' },
  { name: 'Ottilie Crane', title: 'Expecting, in the spring', wants: 'house', line: 'There is a drawer she can sleep in. It is a good drawer. It is a drawer, though.', yes: 'A room with nothing in it yet. She could fill it up. All right. All right, we will go.', no: 'She could look at it, I suppose. From her drawer.' },
  { name: 'Fitch Arlo', title: 'Lost his place in the queue', wants: 'house', line: 'I went for a sandwich in the year of the long winter and when I came back somebody else was me.', yes: 'With my name on it? Spelled the way I spell it? I am in.', no: 'I would only leave it for a minute, and then you know what would happen.' },
];
/** What there is to see in the museum of journeys. */
export const SHOWN: readonly { id: string; name: string; text: string }[] = [
  { id: 'suitcase', name: 'The first suitcase', text: 'It belonged to Captain Juno Reeve, who delivered forty thousand people to a smaller place. The label says that it was packed for three days. Somebody has added in pencil that it was all clean shirts.' },
  { id: 'wheel', name: 'A wheel from the first road', text: 'Before there were ships people went away on these, and came back on them too. The card says: “Note that the wheel turns equally well in both directions. This was corrected.”' },
  { id: 'ship', name: 'Kind Regards, to scale', text: 'A settler ship cut in half, so that one can see all thirty decks. On every one of them there is a little painted family at a window. They are the same family. If one counts the chairs there is always one more than there are people.' },
  { id: 'map', name: 'Where everybody went', text: 'A map with a brass pin for every thousand people settled. There are so many pins in Ferrow that the board has split. There is one green pin a long way from the others, in Venar IIIb. Under it, in the same careful pencil: “Fairweather. Surveyed upside down. Has air, rain, and nobody. Cannot be put on the board: lever six has no plate.”' },
  { id: 'chair', name: 'An empty chair', text: 'There is no card. The attendant says that visitors kept asking who it was for, so they wrote the names on the underneath. There is no room left on the underneath.' },
];
