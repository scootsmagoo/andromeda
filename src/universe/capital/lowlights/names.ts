/** The rooms of the ward, and the light in each. */
export const LOWLIGHTS = {
  velvet: { name: 'The Velvet Ruler', light: [1, 0.2, 0.36] }, hat: { name: 'Under the Hat', light: [1, 0.55, 0.16] }, light: { name: 'The Late Shift', light: [1, 0.62, 0.34] }, hour: { name: 'The Hourglass', light: [1, 0.64, 0.24] },
  pawn: { name: 'Uncle Farthing’s', light: [1, 0.72, 0.3] }, mask: { name: 'Somebody Else', light: [0.4, 0.95, 0.86] }, cards: { name: 'The cellar on Threepenny Row', light: [0.55, 1, 0.5] },
} as const;
/** Everybody in the ward who has a name and uses it more than once. */
export const WHO = {
  plumb: 'Ottoline Plumb', approx: 'The Great Approximate', sleeve: 'Madame Oversleeve', dismay: 'Corporal Dismay', host: 'Mr Lavish', door: 'Big Constance', bar: 'Pim', crown: 'Mrs Halfcrown', crisp: 'Inspector Crisp', stache: 'Mr Ordinary', farthing: 'Uncle Farthing', wren: 'Wren Alibi', clerk: 'Miss Meanwhile',
} as const;
