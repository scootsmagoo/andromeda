/** While the end of it all is being played out nobody else says a word: not the festival, not the weather, not whoever would like their parcel. Set by whatever is on; asked by the HUD. */
export const HUSH = { /** Whether something is on that is to be left alone. */ on: () => false, /** More than nothing while that something speaks. */ mine: 0 };
/** Something that may speak in spite of it. */
export function aloud<T>(f: () => T): T { HUSH.mine++; try { return f(); } finally { HUSH.mine--; } }
/** What may speak through it, for as long as it is handed on: the same context, with words that are heard. */
export function voiced<C extends { say: unknown; announce: unknown; shout: unknown }>(c: C): C {
  const d = Object.create(c) as Record<string, unknown>, b = c as Record<string, unknown>; for (const k of ['say', 'announce', 'shout']) Object.defineProperty(d, k, { value: (...a: unknown[]) => aloud(() => (b[k] as (...a: unknown[]) => void)(...a)) }); return d as C;
}
