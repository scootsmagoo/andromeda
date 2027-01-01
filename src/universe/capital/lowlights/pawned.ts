/** Uncle Farthing's arithmetic: what he lends on a thing worth so much, and what he wants for it back. */
export const lent = (worth: number) => Math.max(1, Math.floor(worth * 0.66)), dueOn = (worth: number) => Math.max(lent(worth) + 1, Math.ceil(worth * 0.8));
