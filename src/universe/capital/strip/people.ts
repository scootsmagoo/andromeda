import type { Face } from './games';
/** Who sits down to Straight Faces. The first three at the Lucky Right Angle, the rest upstairs at the Golden Mean. */
export const FACES: readonly Face[] = [
  { id: 'orla', name: 'Orla Penstemon', note: 'Sells insurance against falling', press: 0.74, bluff: 0.24, tell: 0.85, stay: 0.8, has: 'Orla puts her chips down one at a time, very tidily.', hasnt: 'Orla asks whether anybody else is warm.', idle: 'Orla looks at her cards as if they had written to her.' },
  { id: 'big', name: 'Hod Mallory', note: 'Crane driver, on his lunch since Tuesday', press: 0.68, bluff: 0.34, tell: 0.9, stay: 0.7, has: 'Hod stops chewing.', hasnt: 'Hod chews faster and winks at you.', idle: 'Hod chews.' },
  { id: 'vesper', name: 'Vesper Tull', note: 'Writes the horoscopes', press: 0.8, bluff: 0.14, tell: 0.7, stay: 0.84, has: 'Vesper sighs, as if sorry for everybody.', hasnt: 'Vesper says that today is a good day for water signs.', idle: 'Vesper turns a ring on one finger.' },
  { id: 'councillor', name: 'Councillor Prim', note: 'Ministry of the Level', press: 0.78, bluff: 0.2, tell: 0.75, stay: 0.82, has: 'The Councillor lines his chips up with the edge of the table.', hasnt: 'The Councillor mentions who his brother is.', idle: 'The Councillor sits up straight, which is the law.' },
  { id: 'duchess', name: 'Dowager Quillon', note: 'Owns a moon. The small one', press: 0.66, bluff: 0.4, tell: 0.65, stay: 0.72, has: 'The Dowager feeds something in her handbag.', hasnt: 'The Dowager closes her handbag.', idle: 'The Dowager is asleep. She is not.' },
  { id: 'sable', name: 'Mr Sable', note: 'Says he is in shipping', press: 0.82, bluff: 0.26, tell: 0.55, stay: 0.85, has: 'Mr Sable smiles with the left side.', hasnt: 'Mr Sable smiles with the right side.', idle: 'Mr Sable does not smile.' },
];
