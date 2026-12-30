import { gridOf, trip, tripWords, type Line, type Net, type Station, type Trip } from './transit';

/**
 * What somebody on their way across town should do next, one step at a time. Nothing is remembered between two askings, so
 * getting on the wrong train, getting off early or coming back tomorrow all just give another answer.
 */
export interface Ride { net: Net; line: Line; from: Station; to: Station; stops: number; /** Which of the line's calls to wait at: the platform that is on the right side of the street. */ call: number; /** Another line after this one, and where it goes. */ then: { line: Line; from: Station; to: Station } | null }
export interface Alight { net: Net; station: Station; /** Calls still to come before it, counting it. 0 is here and now. */ stops: number; then: { line: Line; from: Station; to: Station } | null; /** It is going the other way: the same line from the other platform is what is wanted. */ wrong: boolean }

/** Calls between two stations, and the best one to set out from: a line comes by twice, and one of the two goes the long way round. */
export function callFor(l: Line, from: number, to: number): { call: number; stops: number } | null {
  let best: { call: number; stops: number } | null = null; const c = l.calls, N = c.length;
  for (let i = 0; i < N; i++) if (c[i]!.station === from) for (let j = 1; j < N; j++) if (c[(i + j) % N]!.station === to) { if (!best || j < best.stops) best = { call: i, stops: j }; break; }
  return best;
}
const far = (s: Station, x: number, y: number) => { const [a, b] = gridOf(s); return Math.abs(a - x) + Math.abs(b - y); };
/** In blocks walked, as `trip` has it. */
const cost = (t: Trip) => t.walk + t.rides.reduce((n, r) => n + 0.8 + r.stops * 0.7, 0);
/** A way by one line after another, on foot where that is quicker: in a city that covers a planet each district runs its own trams, and an express goes from one exchange to the next. */
export interface Way { parts: { net: Net; trip: Trip }[]; /** Blocks on foot in all. */ walk: number; cost: number }
/** The best way from one spot of a face to another by whatever runs near either of them, or null if walking is as quick: `keen` is how much of the way on foot that has to beat, more for somebody already half way there. */
export function across(nets: readonly Net[], x0: number, y0: number, x1: number, y1: number, keen = 0.8): Way | null {
  let best: Way | null = null; const on = (a: number, b: number, c: number, d: number) => Math.abs(a - c) + Math.abs(b - d), direct = on(x0, y0, x1, y1) * keen;
  const put = (w: Way) => { if (w.cost < (best?.cost ?? direct)) best = w; }, local = nets.filter((n) => !isLink(n)), links = nets.filter(isLink);
  /** Whoever runs nearest to a spot: nobody else is worth asking. */
  const by = (x: number, y: number) => { let m: Net | null = null, bd = 9; for (const n of local) for (const s of n.stations) { const d = far(s, x, y); if (d < bd) { bd = d; m = n; } } return m; };
  const A = by(x0, y0), B = by(x1, y1), leg = (net: Net | null, a: number, b: number, c: number, d: number): Way => { const t = net && trip(net, a, b, c, d, keen), w = on(a, b, c, d); return t && net && cost(t) < w ? { parts: [{ net, trip: t }], walk: t.walk, cost: cost(t) } : { parts: [], walk: w, cost: w }; };
  for (const n of A && B && A !== B ? [A, B] : A ? [A] : B ? [B] : []) { const w = leg(n, x0, y0, x1, y1); if (w.parts.length) put(w); }
  if (!links.length || direct < 9) return best;
  // Worked out once for each end of an express, and only if it could be the best.
  const to = new Map<Station, Way>(), from = new Map<Station, Way>(), ask = (m: Map<Station, Way>, s: Station, f: () => Way) => { let w = m.get(s); if (!w) m.set(s, (w = f())); return w; };
  for (const net of links) { const l = net.lines[0]!; for (const p of net.stations) for (const q of net.stations) {
    if (p === q) continue; const [a, b] = gridOf(p), [c, d] = gridOf(q), r = callFor(l, p.id, q.id); if (!r || on(c, d, x1, y1) > on(a, b, x1, y1)) continue;
    // It covers the ground four times as fast as a tram.
    const ride = 1.5 + on(a, b, c, d) * 0.12; if (ride + (on(x0, y0, a, b) + on(c, d, x1, y1)) * 0.2 > ((best as Way | null)?.cost ?? direct)) continue;
    const u = ask(to, p, () => leg(A, x0, y0, a, b)), v = ask(from, q, () => leg(B, c, d, x1, y1));
    put({ parts: [...u.parts, { net, trip: { rides: [{ line: l.id, from: p.id, to: q.id, stops: r.stops }], walk: 0 } }, ...v.parts], walk: u.walk + v.walk, cost: u.cost + ride + v.cost });
  } }
  return best;
}
/** Nobody gets off half way because the rest could be walked. */
export const KEEN = 1.2;
const isLink = (n: Net) => n.lines[0]?.mode === 'express';
/** All of it in words. */
export const wayWords = (w: Way) => w.parts.map((p, i) => { const t = tripWords(p.net, p.trip); return i ? `then ${t[0]!.toLowerCase()}${t.slice(1)}` : t; }).join(', ');

type Next = Ride['then'];
/** The rides of a way, one after another. */
const rides = (w: Way): NonNullable<Next>[] => w.parts.flatMap((p) => p.trip.rides.map((r) => ({ net: p.net, line: p.net.lines[r.line]!, from: p.net.stations[r.from]!, to: p.net.stations[r.to]! })));
/** What to do on the pavement at (x0, y0) to get to (x1, y1), in blocks. Null if walking is as quick. */
export function boarding(nets: readonly Net[], x0: number, y0: number, x1: number, y1: number, keen = 0.8): Ride | null {
  const w = across(nets, x0, y0, x1, y1, keen), r = w ? rides(w) : [], a = r[0]; if (!w || !a) return null;
  const c = callFor(a.line, a.from.id, a.to.id); return c && { net: w.parts[0]!.net, line: a.line, from: a.from, to: a.to, stops: c.stops, call: c.call, then: r[1] ?? null };
}
/** What to do in a seat on a line, `call` being where it is standing or coming to next. `here` whether it is standing with its doors open. */
export function alighting(nets: readonly Net[], net: Net, l: Line, call: number, here: boolean, x1: number, y1: number): Alight {
  const N = l.calls.length, s = net.stations[l.calls[call % N]!.station]!, now = here ? 0 : 1, w = across(nets, ...gridOf(s), x1, y1, KEEN), r = w ? rides(w) : [], a = r[0];
  // From the next stop on it is only a question of what somebody standing there would do.
  if (!a || a.line !== l || a.from !== s) return { net, station: s, stops: now, then: a ?? null, wrong: false };
  let j = 1; while (j < N && l.calls[(call + j) % N]!.station !== a.to.id) j++;
  const c = callFor(l, s.id, a.to.id)!; if (j > c.stops + 2) return { net, station: s, stops: now, then: a, wrong: true };
  return { net, station: a.to, stops: now + j, then: r[1] ?? null, wrong: false };
}
