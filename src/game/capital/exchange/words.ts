/** What is written down, and what people know. */
export const LEDGER = {
  title: 'Settlement, all columns',
  text: 'Bunks on each ship: 400. Names on each ship: 1,100. The difference is entered as “folding”.\n\nDinners charged for: nineteen days. Dinners carried: eleven. This is entered as “thrift”.\n\nWorlds made ready: 14. People already living on them, who were never asked: 61,000,000, entered under “furniture”.\n\nBlinds fitted to cabins that have no windows: 9,300 a ship, from Strutt & Slat, at six times the price in the shops.\n\nPaid to Newground Passage for every name on a list: 40 cr. For every name that arrives: nothing, as nobody has asked.\n\nAt the foot of the page, in very straight writing: “The city is full. Good. Full things can be poured.”',
  tape: ['EACH SETTLER SHIP: 400 BUNKS', '1,100 NAMES', 'DINNERS CHARGED FOR: 19 DAYS', 'DINNERS CARRIED: 11', '61,000,000 PEOPLE ENTERED AS “FURNITURE”', 'WINDOW BLINDS FOR CABINS WITH NO WINDOWS: 9,300 A SHIP', 'PAID FOR A NAME ON THE LIST: 40', 'PAID FOR ONE WHO ARRIVES: 0', 'THIS IS THE PARAMOUNT’S OWN LEDGER'],
} as const;
/** Things one may have learned about the keeper of the vault, each from somebody else. */
export const FACTS = {
  cat: 'Ottoline Brack, who keeps the vault, has a cat called Remainder',
  tea: 'Ottoline Brack drinks tea black, because milk does not balance',
  sum: 'Ottoline Brack found the one mistake in forty years of ledgers, and was told to leave it in',
} as const;
export type FactId = keyof typeof FACTS;
