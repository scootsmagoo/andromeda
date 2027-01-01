import type { Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Skin, type Block, type SkinId, type Vol } from '../../cityvol';
import type { Solids } from '../../solids';
import type { PlotForm } from '../kit';

/**
 * Stack Forty: one street, a mile long, wound eight times round a mountain of homes. It starts at the pavement and ends two hundred and
 * forty metres up, and four lesser stacks at the corners hang on to it by bridges. `t` is how far up the street something is, in turns:
 * at `t` the street is 30·t metres up, 360·t degrees round, and a little nearer the middle than it was a turn ago. Pure.
 */
export const TURNS = 8, RISE = 30, WIDE = 5.6, FOOT = 61, STOREY = 3, TAU = Math.PI * 2;
/** Outer edge of the street, which is also where the wall under it stands; its inner edge is the outer edge a turn later. */
export const outer = (t: number) => FOOT - WIDE * t, inner = (t: number) => outer(t + 1), high = (t: number) => RISE * t;
/** A spot on the street: `u` 0 at the wall to 1 at the rail. */
export function spot(t: number, u = 0.5): { x: number; y: number; z: number; /** Turn about up that faces away from the middle. */ r: number } { const a = t * TAU, R = inner(t) + (outer(t) - inner(t)) * u; return { x: Math.cos(a) * R, y: high(t), z: Math.sin(a) * R, r: Math.PI / 2 - a }; }
/** What floor a height is, as they count them: the pavement is 0. */
export const floorAt = (y: number) => Math.round(y / STOREY);
/** Where on the street somebody is, or null off it. */
export function along(x: number, y: number, z: number): number | null { let a = Math.atan2(z, x) / TAU; if (a < 0) a += 1; const k = Math.round(y / RISE - a), t = k + a; if (t < 0 || t > TURNS || Math.abs(high(t) - y) > 1.6) return null; const R = Math.hypot(x, z); return R > inner(t) - 1 && R < outer(t) + 0.6 ? t : null; }

/** The lesser stacks: what is on top of each, at what `t` its bridge leaves the street. */
export interface Peak { id: 'school' | 'farm' | 'kitchens' | 'pitch'; x: number; z: number; half: number; t: number; /** Its roof, metres up. */ y: number }
const peak = (id: Peak['id'], t: number, half: number): Peak => { const a = t * TAU; return { id, x: Math.sign(Math.cos(a)) * 65, z: Math.sign(Math.sin(a)) * 65, half, t, y: high(t) }; };
export const PEAKS: readonly Peak[] = [peak('school', 3.125, 14), peak('farm', 4.375, 13), peak('kitchens', 2.625, 13), peak('pitch', 5.875, 12)];
export const peakOf = (id: Peak['id']) => PEAKS.find((p) => p.id === id)!;
/** Floor sixty: over the roof of the last one, and a good deal wider than it. */
export const PITCH = { hx: 18.5, hz: 12.5, y: 180, net: 7 };
/** The lift: a mast out beyond the foot of it all, and the turns of the street it has a gangway to. */
export const LIFT = { x: -69, z: 0, stops: [0, 0.5, 2.5, 4.5, 6.5, 7.5], half: 1.9 };
/** The crane that has never been taken down, because they have never been finished. */
export const CRANE = { x: -3.4, z: -2.4, y: 284, jib: 27 };
/** The riser: which way round it is, and the three stopcocks on it. */
export const RISER = { a: 0.75, cocks: [0.75, 3.75, 6.75] };
/** How far round the top is floored over at street level: past this, whoever comes up the street would hit their head. */
export const LID = 0.66;
/** Doors one can knock at. */
export const DOORS = { vell: 0.36, prane: 1.56, sisters: 4.16, cupboard: 7.16 } as const; export type DoorId = keyof typeof DOORS;
/** Where somebody in a hurry may catch a breath on the way straight up: small platforms half way between one turn and the next. */
export const LEDGES: readonly { a: number; y: number; r: number }[] = Array.from({ length: TURNS - 1 }, (_, k) => { const a = 0.19 + k * 0.006, t = k + 1 + a; return { a, y: high(t) - 15.5, r: outer(t) + 1.15 }; });

export const RUST: readonly Rgb[] = [[0.42, 0.17, 0.08], [0.5, 0.3, 0.1], [0.16, 0.27, 0.29], [0.46, 0.4, 0.3], [0.2, 0.3, 0.2], [0.5, 0.21, 0.16], [0.28, 0.3, 0.36], [0.56, 0.45, 0.24], [0.13, 0.2, 0.3], [0.38, 0.34, 0.3]];
const S = Skin, WALLS: readonly SkinId[] = [S.Industrial, S.Punched, S.Brick, S.Industrial, S.Cabin, S.Ribbon];

/** The mass of it, for the skyline: drums for the heart, and a ragged coat of boxes that climbs as the street does. Nothing may stand over the street. */
export const hiveForm: PlotForm = (o: Block, rng: Rng) => {
  const put = (x: number, z: number, hx: number, hz: number, b: number, t: number, skin: SkinId, hue?: Rgb, n = 4, taper = 1) => { if (t - b > 0.2) o.vols.push({ x, z, hx, hz, b, t, n, taper, skin, seed: rng.seed(), ...(hue && { hue }) } as Vol); };
  for (let k = 0; k < TURNS; k++) put(0, 0, outer(k + 2), outer(k + 2), high(k), high(k + 1), rng.pick([S.Punched, S.Industrial]), rng.pick(RUST), 20);
  for (let k = 0; k <= TURNS; k++) {
    // The wall under the street at `t` stands on the street a turn below.
    const n = Math.max(12, Math.round((TAU * outer(k)) / 7.6)); for (let i = 0; i < n; i++) {
      const t = k + i / n, a = t * TAU; if (t > TURNS) break; const R = outer(t) - 4.5, x = Math.cos(a) * R, z = Math.sin(a) * R, b0 = Math.max(0, high(t - 1) - 0.4), top = high(t) - 0.5; if (top < 2) continue;
      let b = b0; while (b < top - 1) { const h = Math.min(top, b + rng.range(5, 14)), e = top - h < 3 ? top : h; put(x, z, rng.range(2.6, 3.1), rng.range(2.6, 3.1), b, e, rng.pick(WALLS), rng.pick(RUST)); b = e; }
    }
  }
  // The lesser stacks: whatever was going, one on another, a little askew, and flush at the top.
  for (const p of PEAKS) { let b = 0; while (b < p.y - 0.3) { const q = p.y - b < 16 ? p.y - 0.12 : b + rng.range(7, 15), w = p.half * (q > p.y - 1 ? 1 : rng.range(0.78, 0.97)), d = p.half * (q > p.y - 1 ? 1 : rng.range(0.78, 0.97)); put(p.x + rng.range(-1, 1) * (p.half - w), p.z + rng.range(-1, 1) * (p.half - d), w, d, b, q, b < 1 ? S.Shop : rng.pick(WALLS), rng.pick(RUST)); if (b > 12 && rng.chance(0.6)) { const s = rng.chance(0.5) ? 1 : -1, e = rng.chance(0.5); put(p.x + (e ? s * (w + 1.2) : rng.range(-5, 5)), p.z + (e ? rng.range(-5, 5) : s * (d + 1.2)), e ? 2 : 3.4, e ? 3.4 : 2, b + 1, q - rng.range(0.5, 3), rng.pick(WALLS), rng.pick(RUST)); } b = q; } }
  // Mast, crane and tank: what one knows it by from ten kilometres off.
  put(LIFT.x - 3.1, 0, 0.55, 0.55, 0, high(7.5) + 9, S.Metal); put(CRANE.x, CRANE.z, 0.8, 0.8, high(TURNS), CRANE.y + 7, S.Metal, [0.55, 0.3, 0.05]); put(CRANE.x + CRANE.jib / 2 - 5, CRANE.z, CRANE.jib / 2 + 5, 0.5, CRANE.y, CRANE.y + 1.1, S.Metal, [0.55, 0.3, 0.05]);
  put(5.4, 4.6, 2.9, 2.9, high(TURNS), high(TURNS) + 9, S.Metal, [0.1, 0.16, 0.2], 20);
};

/** One home as it is drawn: on the wall under the street at `t`, its own metres out from the wall, up, and along. */
export interface Cabin { t: number; y: number; w: number; h: number; out: number; c: number; lit: 0 | 1 | 2; kind: number; seed: number }
/** Every home on the wall of one sector, from the street below to the one above. */
export function* cabins(seed: number, per = 1): Generator<Cabin[]> {
  const rng = new Rng(seed);
  for (let k = 0; k <= TURNS; k++) { const n = Math.round((TAU * outer(k + 0.5)) / 4.7); for (let i = 0; i < n; i++) {
    const t = k + (i + 0.5) / n; if (t > TURNS) return; const list: Cabin[] = [], top = high(t) - 0.35, w = (TAU * outer(t)) / n; let y = Math.max(0, high(t - 1)) + (t < 1 ? 0.1 : 3.5); if (t < 1 && y < 0.2) y = Math.min(0.2, top);
    while (y < top - 1.9) { let h = rng.range(2.5, 3.3); if (top - y - h < 1.9) h = top - y; if (rng.chance(per)) { const q = rng.next(); list.push({ t, y, w: w * rng.range(0.86, 1.02), h: h - 0.06, out: rng.chance(0.28) ? rng.range(0.9, 1.5) : rng.range(0.12, 0.7), c: rng.int(0, RUST.length - 1), lit: q < 0.38 ? 0 : q < 0.66 ? 1 : 2, kind: rng.int(0, 11), seed: rng.seed() }); } else rng.next(); y += h; }
    yield list;
  } }
}

/** Pieces of the street, ten degrees each. */
export const PIECES = 36;
/** Where the rail is open: a bridge, a gangway, the foot of the stair. */
export const GAPS: readonly { t: number; half: number }[] = [...PEAKS.map((p) => ({ t: p.t, half: 1.9 })), ...LIFT.stops.slice(1).map((t) => ({ t, half: 1.7 })), { t: 0.25, half: 1.9 }];
export const gapAt = (t: number, R: number) => GAPS.find((g) => Math.abs(g.t - t) * TAU * R < g.half + 0.4);
/** Everything feet and shoulders meet on Stack Forty, the lift's cage excepted. */
export function* hiveSolids(S: Solids): Generator<void> {
  for (let k = 0; k < TURNS; k++) { for (let i = 0; i < PIECES; i++) {
    const t = k + (i + 0.5) / PIECES, R = (inner(t) + outer(t)) / 2, p = spot(t), half = ((outer(t) + 0.4) * TAU) / PIECES / 2 + 0.25;
    S.slab({ x: p.x, z: p.z, r: p.r, hx: half, hz: WIDE / 2 + 0.35, y: p.y, sx: -RISE / (TAU * R) });
    // The wall on the one hand, as high as the next turn of the street, and the rail on the other.
    const w = spot(t, 0), ri = inner(t); S.box({ x: w.x - Math.cos(t * TAU) * 1.5, z: w.z - Math.sin(t * TAU) * 1.5, r: p.r, hx: (ri * TAU) / PIECES / 2 + 0.1, hz: 1.45, y0: p.y - 2, y1: p.y + RISE - 0.6 });
    for (let j = 0; j < 4; j++) { const e = k + (i + (j + 0.5) / 4) / PIECES, q = spot(e, 1); if (gapAt(e, outer(e))) continue; S.box({ x: q.x, z: q.z, r: q.r, hx: (outer(e) * TAU) / PIECES / 8 + 0.05, hz: 0.07, y0: q.y - 0.6, y1: q.y + 1 }); }
  } yield; }
  // The wall of the first turn, from the pavement.
  for (let i = 0; i < PIECES; i++) { const t = (i + 0.5) / PIECES, p = spot(t, 1), y1 = high(t) - 0.5; if (y1 > 1) S.box({ x: p.x - Math.cos(t * TAU) * 1.3, z: p.z - Math.sin(t * TAU) * 1.3, r: p.r, hx: (outer(t) * TAU) / PIECES / 2, hz: 1.2, y0: -1, y1 }); }
  // The top, and the part of its rim that hangs over nobody's head.
  const Y = high(TURNS); S.slab({ x: 0, z: 0, r: 0, hx: inner(TURNS) + 0.5, hz: inner(TURNS) + 0.5, y: Y, round: true }); for (let i = 0; i < PIECES * LID; i++) { const t = TURNS + (i + 0.5) / PIECES, a = t * TAU, R = outer(TURNS); S.slab({ x: Math.cos(a) * (R - 3), z: Math.sin(a) * (R - 3), r: Math.PI / 2 - a, hx: 1.7, hz: 3.2, y: Y }); S.box({ x: Math.cos(a) * R, z: Math.sin(a) * R, r: Math.PI / 2 - a, hx: 1.52, hz: 0.07, y0: Y - 0.5, y1: Y + 1 }); } yield;
  for (const p of PEAKS) {
    const b = bridgeOf(p.t, Math.hypot(p.x, p.z) - p.half * Math.SQRT2 + 3.4); S.slab({ ...b, hz: 1.5, y: p.y }); rails(S, b, p.y, 1.5, p.id === 'pitch' ? 9 : 0);
    if (p.id === 'pitch') continue; S.slab({ x: p.x, z: p.z, r: 0, hx: p.half, hz: p.half, y: p.y }); const ix = -Math.sign(p.x), iz = -Math.sign(p.z);
    // A parapet all round, but for the corner that the bridge comes in at.
    S.box({ x: p.x - ix * p.half, z: p.z, r: 0, hx: 0.1, hz: p.half, y0: p.y - 1, y1: p.y + 1.1 }); S.box({ x: p.x, z: p.z - iz * p.half, r: 0, hx: p.half, hz: 0.1, y0: p.y - 1, y1: p.y + 1.1 }); S.box({ x: p.x + ix * p.half, z: p.z - iz * 2.2, r: 0, hx: 0.1, hz: p.half - 2.2, y0: p.y - 1, y1: p.y + 1.1 }); S.box({ x: p.x - ix * 2.2, z: p.z + iz * p.half, r: 0, hx: p.half - 2.2, hz: 0.1, y0: p.y - 1, y1: p.y + 1.1 });
  }
  // Floor sixty: up a few steps from the bridge, inside a cage.
  const q = peakOf('pitch'), P = PITCH; S.slab({ x: q.x, z: q.z, r: 0, hx: P.hx, hz: P.hz, y: P.y }); const sz = -Math.sign(q.z); S.slab({ x: q.x, z: q.z, r: 0, hx: q.half, hz: q.half, y: q.y });
  const e = stepsUp(); S.slab({ x: e.x, z: e.z, r: 0, hx: e.run / 2, hz: 1.4, y: (q.y + P.y) / 2, sx: ((P.y - q.y) / e.run) * e.up }); S.slab({ x: e.door, z: q.z + sz * (P.hz + 0.6), r: 0, hx: 1.9, hz: 2, y: P.y }); S.box({ x: e.x + e.up * 2, z: e.z + sz * 1.45, r: 0, hx: e.run / 2 + 2, hz: 0.07, y0: q.y, y1: P.y + 1 }); S.box({ x: e.door + e.up * 1.9, z: e.z, r: 0, hx: 0.07, hz: 1.45, y0: q.y, y1: P.y + 1 });
  for (const s of [-1, 1]) S.box({ x: q.x + s * P.hx, z: q.z, r: 0, hx: 0.12, hz: P.hz, y0: P.y - 0.5, y1: P.y + P.net }); S.box({ x: q.x, z: q.z - sz * P.hz, r: 0, hx: P.hx, hz: 0.12, y0: P.y - 0.5, y1: P.y + P.net });
  // The gate in the net, at the head of the steps.
  for (const [x0, x1] of [[q.x - P.hx, e.door - 1.1], [e.door + 1.1, q.x + P.hx]] as const) S.box({ x: (x0 + x1) / 2, z: q.z + sz * P.hz, r: 0, hx: (x1 - x0) / 2, hz: 0.12, y0: P.y - 0.5, y1: P.y + P.net });
  for (const t of LIFT.stops.slice(1)) { const g = gangway(t); S.slab({ ...g, hz: 1.3, y: high(t) }); rails(S, g, high(t), 1.3); }
  S.slab({ x: LIFT.x, z: 0, r: 0, hx: LIFT.half, hz: LIFT.half, y: 0.12 });
  // The short way in: a flight of steps from the pavement to the street, on the side people arrive.
  const st = STAIR; S.slab({ x: st.x, z: st.z, r: 0, hx: 1.7, hz: st.run / 2, y: st.y / 2, sz: -st.y / st.run }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const f = (i + 0.5) / 6; S.box({ x: st.x + s * 1.75, z: st.z + (f - 0.5) * st.run, r: 0, hx: 0.07, hz: st.run / 12, y0: -1, y1: st.y * (1 - f) + 1.3 }); }
  for (const l of LEDGES) { const a = l.a * TAU; S.slab({ x: Math.cos(a) * l.r, z: Math.sin(a) * l.r, r: Math.PI / 2 - a, hx: 1.7, hz: 1.2, y: l.y }); }
}
/** The steps from the pavement to the street's first bend: outwards from the middle along +z. */
export const STAIR = { x: 0, z: outer(0.25) + 6.3, y: high(0.25), run: 13 };
/** From the roof at the end of the last bridge up on to the pitch: along x, beside the corner. `up` is which way climbs. */
export function stepsUp() { const q = peakOf('pitch'), ix = -Math.sign(q.x), iz = -Math.sign(q.z); return { x: q.x + ix * 8, z: q.z + iz * 14, run: 8, up: -ix, door: q.x + ix * 2.4 }; }
/** A deck from the street out along its own radius to `to` metres from the middle. */
export function bridgeOf(t: number, to: number) { const a = t * TAU, from = outer(t) - 0.5, m = (from + to) / 2; return { x: Math.cos(a) * m, z: Math.sin(a) * m, r: -a, hx: (to - from) / 2, hz: 1.5 }; }
export const gangway = (t: number) => bridgeOf(t, -LIFT.x - LIFT.half + 0.05);
function rails(S: Solids, b: { x: number; z: number; r: number; hx: number }, y: number, w: number, cut = 0) { const m = cut / 2, c = Math.cos(b.r) * m, d = -Math.sin(b.r) * m; for (const s of [-1, 1]) S.box({ x: b.x - c + Math.sin(b.r) * s * w, z: b.z - d + Math.cos(b.r) * s * w, r: b.r, hx: b.hx - 0.3 - m, hz: 0.07, y0: y - 0.5, y1: y + 1 }); }
