type Kid = Node | string | null | undefined | false;
/** Tiny element builder. Strings always become text, never markup. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k) e.append(k);
  return e;
}
export const fmtDist = (m: number) =>
  m < 950 ? `${Math.round(m)} m` : m < 9950 ? `${(m / 1000).toFixed(1)} km` : m < 1e9 ? `${Math.round(m / 1000).toLocaleString('en')} km` : `${(m / 1e9).toFixed(1)} million km`;
export const fmtSpeed = (v: number): [string, string] =>
  v < 1000 ? [Math.round(v).toString(), 'm/s'] : v < 1e6 ? [(v / 1000).toFixed(v < 1e4 ? 1 : 0), 'km/s'] : v < 1e9 ? [Math.round(v / 1000).toLocaleString('en'), 'km/s'] : [(v / 2.998e8).toFixed(1), 'x light'];
