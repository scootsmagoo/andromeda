/** The man who follows whoever is carrying the glove. The street moves him (street.ts); the hotel asks how far off he is. */
export const TAIL = { on: false, /** Metres behind, when last seen. */ far: 999, /** How long he has to stop and see to his moustache, seconds. */ busy: 0 };
/** Whether going in at a door now would show him which door it was. */
export const followed = () => TAIL.on && TAIL.far < 26 && TAIL.busy <= 0;
