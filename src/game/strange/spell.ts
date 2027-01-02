/**
 * What has been done to somebody by something out of the lost property box: how big they are just now, and whether they are asleep.
 * Kept apart from the people it is done to, so that those who draw them and those who think for them need only ask.
 */
export interface Spell {
  /** 1 as they came, 0.1 for a mouse, 0 for not there to be seen. */ size: number;
  /** 0 awake to 1 sat down with their eyes shut. */ nap: number;
  /** Moves them, if they are in no state to see to it themselves. */ lead?: (dt: number) => void;
}
const on = new WeakMap<object, Spell>();
export const spellOn = (o: object): Spell | undefined => on.get(o);
/** How much of their usual size somebody is. */
export const sizeNow = (o: object) => on.get(o)?.size ?? 1;
export const napNow = (o: object) => on.get(o)?.nap ?? 0;
export function cast(o: object): Spell { let s = on.get(o); if (!s) on.set(o, (s = { size: 1, nap: 0 })); return s; }
export const lift = (o: object) => { on.delete(o); };
