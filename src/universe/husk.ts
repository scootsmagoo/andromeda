import { Rng, hash32 } from '../core/rng';
import type { Table } from './items';
import { Plan, type Area, type Coat } from '../render/inside-two-deck';

/**
 * Abandoned bases, as plans: which rooms, where, what stands in them. No drawing and no doing. A tale (husk-tales.ts) says what it needs;
 * this finds it a shape, so that the same tale is never in the same building twice. Deck metres: the way in is at +z, and the base goes off towards -z.
 */
export const TALES = ['soup', 'builders', 'drill', 'ward', 'vote', 'ice', 'below', 'hoax', 'garden', 'tune', 'garrison'] as const;
export type TaleId = (typeof TALES)[number];
export type Fit = 'lock' | 'mess' | 'bunks' | 'control' | 'plant' | 'store' | 'med' | 'lab' | 'green' | 'radio' | 'hall' | 'shop' | 'cell' | 'bay' | 'office' | 'wash' | 'bare';
export type Gate = 'none' | 'slide' | 'weld' | 'lock' | 'vent' | 'cycle';
export interface RoomSpec { id: string; fit: Fit; /** Which breaker it is on. */ sec: number; size?: 's' | 'm' | 'l' | 'xl'; round?: boolean; h?: number; /** Something came through the roof, or was let in by it. */ hole?: boolean; win?: boolean; from?: string | readonly string[]; gate?: Gate; len?: readonly [number, number]; /** A floor of its own, a long way down, reached by a lift and no corridor. */ deep?: boolean; /** Nothing but what the tale puts there. */ bare?: boolean }
export interface ThingSpec { k: ThingKind; room: string; id?: string; label?: string; read?: readonly [string, string]; loot?: Table; v?: number; at?: 'wall' | 'mid' }
export interface Spec { shape: 'spine' | 'star' | 'wind' | 'knot'; secs: readonly string[]; rooms: readonly RoomSpec[]; things: readonly ThingSpec[]; /** Ways round, by vent, within one breaker's rooms. */ vents?: number }

export interface HRoom { id: string; fit: Fit; sec: number; x: number; z: number; hx: number; hz: number; r?: number; h: number; roof: 'flat' | 'barrel' | 'dome'; rise: number; along: 'x' | 'z'; hole: { x: number; z: number; r: number } | null; win: boolean; deep: boolean; bare: boolean }
export interface HLink { id: string; a: string; b: string; axis: 'x' | 'z'; /** Where it is across its run, and from where to where along it. */ c: number; t0: number; t1: number; /** As `t0` and `t1`, reaching into the rooms. */ e0: number; e1: number; hw: number; h: number; gate: Gate; sec: number; x: number; z: number }
export interface Thing extends ThingSpec { id: string; x: number; z: number; /** Turned so that its front, +z of its own, looks along (sin a, cos a). */ a: number; w: number; d: number; h: number; solid: boolean }
export interface HuskPlan { tale: TaleId; twist: 0 | 1; seed: number; secs: readonly string[]; rooms: HRoom[]; links: HLink[]; things: Thing[]; door: { x: number; z: number }; tries: number }

/** Width along the wall, depth, height, and whether it stands against a wall, in the middle, or hangs. */
const S = (w: number, d: number, h: number, at: 'wall' | 'mid' | 'hang' | 'flat' = 'wall') => ({ w, d, h, at });
export const THING = {
  bunk: S(2.05, 0.9, 1.9), bed: S(2.05, 0.95, 0.6), table: S(2.5, 1.9, 0.78, 'mid'), smalltable: S(1.1, 1.1, 0.75, 'mid'), stove: S(1.5, 0.75, 2.1), sink: S(1.1, 0.6, 1.5), shelf: S(1.7, 0.5, 2), locker: S(0.72, 0.55, 1.95), crates: S(1.5, 1, 1.25), crate: S(1.1, 0.75, 0.62), barrel: S(0.7, 0.7, 0.9),
  console: S(1.9, 0.85, 1.35), radio: S(1.9, 0.8, 1.6), genny: S(2.4, 1.3, 1.5), board: S(1.5, 0.3, 2), tank: S(1.5, 1.5, 2.3), scrubber: S(1.2, 0.7, 2.1), bench: S(2.1, 0.8, 1.5), cabinet: S(1, 0.5, 1.9), medbed: S(2.1, 0.95, 1), pod: S(2.3, 1.15, 1.35), planter: S(2.4, 0.9, 1.5), planters: S(2.6, 1.1, 1.3, 'mid'), suits: S(2, 0.65, 2.05), suit: S(0.7, 0.55, 1.9), desk: S(1.7, 0.8, 1.15),
  chairs: S(1.8, 0.6, 0.95), chair: S(0.55, 0.55, 0.95, 'mid'), armchair: S(0.9, 0.9, 1.1, 'mid'), notice: S(1.3, 0.08, 1, 'hang'), frame: S(0.6, 0.06, 0.5, 'hang'), speaker: S(0.5, 0.25, 0.4, 'hang'), gauge: S(0.6, 0.2, 0.6, 'hang'), clock: S(0.5, 0.12, 0.5, 'hang'), daub: S(2.2, 0.03, 1.1, 'hang'), mirror: S(0.9, 0.08, 1.2, 'hang'), banner: S(3, 0.06, 0.8, 'hang'),
  lathe: S(1.9, 0.8, 1.35), tools: S(1.6, 0.25, 1.4), wash: S(0.7, 0.6, 1.5), toilet: S(0.62, 0.72, 0.95), drill: S(3.2, 3.2, 4, 'mid'), block: S(3.4, 2.6, 2.6, 'mid'), ring: S(5, 5, 0.9, 'mid'), ballot: S(0.5, 0.5, 1.05, 'mid'), plinth: S(0.9, 0.7, 1.1, 'mid'), keys: S(1.5, 0.7, 1.05), pipe: S(1, 0.7, 2.4), lever: S(0.5, 0.4, 1.35), wheel: S(0.55, 0.4, 1.3), lift: S(1.9, 1.5, 2.5), wardrobe: S(1.3, 0.7, 2.1),
  hatch: S(2.2, 0.35, 2.4), seats: S(2.4, 0.9, 1.15), cart: S(0.9, 1.4, 1, 'mid'), cups: S(2.2, 0.6, 0.4), easel: S(0.9, 0.9, 1.7, 'mid'), plan: S(2, 1.2, 1, 'mid'), cake: S(0.8, 0.8, 1.45, 'mid'), rack: S(1.6, 0.45, 1.7), sack: S(0.9, 0.7, 0.8), rover: S(2.6, 4.2, 1.7, 'mid'), muster: S(2.4, 0.15, 1.8), box: S(0.5, 0.4, 0.35), props: S(1.8, 0.7, 1.9), roses: S(2.2, 1.5, 1.1, 'mid'), heater: S(0.8, 0.5, 0.9), nest: S(2.6, 2, 0.6), bars: S(2.4, 0.2, 2.4), patch: S(2.2, 2.2, 0.02, 'flat'), post: S(0.4, 0.4, 1.3, 'mid'),
} as const;
export type ThingKind = keyof typeof THING;

/** What a room of a sort has in it anyway: surely, and perhaps. */
const FITS: Record<Fit, { sure: readonly ThingKind[]; may: readonly ThingKind[] }> = {
  lock: { sure: ['suits', 'locker'], may: ['crate', 'box', 'locker', 'clock'] }, mess: { sure: ['stove', 'sink'], may: ['shelf', 'chairs', 'notice', 'clock', 'barrel'] }, bunks: { sure: ['bunk', 'bunk'], may: ['locker', 'frame', 'bunk', 'wash', 'locker', 'box'] },
  control: { sure: ['console', 'console'], may: ['desk', 'cabinet', 'clock', 'rack', 'notice'] }, plant: { sure: ['genny', 'tank', 'scrubber'], may: ['barrel', 'tools', 'barrel', 'crate'] }, store: { sure: ['shelf', 'shelf', 'crates'], may: ['barrel', 'crate', 'sack', 'shelf', 'crates', 'box'] },
  med: { sure: ['medbed', 'cabinet'], may: ['sink', 'medbed', 'cabinet', 'frame'] }, lab: { sure: ['bench', 'bench'], may: ['cabinet', 'sink', 'shelf', 'rack'] }, green: { sure: ['planter', 'planter'], may: ['barrel', 'planter', 'sack', 'tools'] }, radio: { sure: ['radio', 'rack'], may: ['desk', 'rack', 'clock', 'cabinet'] },
  hall: { sure: ['chairs'], may: ['chairs', 'notice', 'crate', 'frame'] }, shop: { sure: ['lathe', 'tools', 'bench'], may: ['crates', 'barrel', 'shelf'] }, cell: { sure: ['bed'], may: ['box', 'toilet', 'frame'] }, bay: { sure: ['crates', 'barrel'], may: ['crates', 'tools', 'barrel', 'crate', 'tank'] },
  office: { sure: ['desk', 'cabinet'], may: ['shelf', 'frame', 'clock', 'box'] }, wash: { sure: ['wash', 'toilet'], may: ['wash', 'mirror', 'toilet', 'locker'] }, bare: { sure: [], may: ['crate', 'barrel'] },
};
const MIDS: Partial<Record<Fit, readonly ThingKind[]>> = { mess: ['chair', 'smalltable'], bunks: ['chair', 'box', 'smalltable'], control: ['chair', 'smalltable'], plant: ['barrel', 'crates', 'cart'], store: ['crates', 'crate', 'barrel', 'cart'], med: ['cart', 'chair'], lab: ['smalltable', 'bench', 'cart'], radio: ['chair', 'crate'], shop: ['bench', 'crates', 'cart'], bay: ['crates', 'barrel', 'cart'], hall: ['smalltable', 'chair'], office: ['armchair', 'chair'] };
const SIZES = { s: [2.3, 3], m: [3, 3.9], l: [4.3, 5.4], xl: [6.2, 7.5] } as const;
export const HALL = 1.05, DUCT = 0.62;

interface Box { x0: number; x1: number; z0: number; z1: number }
const hits = (a: Box, b: Box, e = 0) => a.x0 - e < b.x1 && a.x1 + e > b.x0 && a.z0 - e < b.z1 && a.z1 + e > b.z0;
const boxOf = (r: HRoom): Box => ({ x0: r.x - r.hx, x1: r.x + r.hx, z0: r.z - r.hz, z1: r.z + r.hz });
const linkBox = (l: HLink): Box => (l.axis === 'x' ? { x0: l.t0, x1: l.t1, z0: l.c - l.hw, z1: l.c + l.hw } : { x0: l.c - l.hw, x1: l.c + l.hw, z0: l.t0, z1: l.t1 });
/** How far into a round room a way in has to come before all of its width is inside. */
const sink = (r: HRoom, off: number, hw: number) => (r.r ? r.r - Math.sqrt(Math.max(0.5, r.r * r.r - (Math.abs(off) + hw) ** 2)) : 0) + 0.3;

function link(P: HRoom, Q: HRoom, axis: 'x' | 'z', c: number, gate: Gate, hw: number, id: string): HLink {
  const X = axis === 'x', lo = (X ? P.x < Q.x : P.z < Q.z) ? P : Q, hi = lo === P ? Q : P, t0 = X ? lo.x + lo.hx : lo.z + lo.hz, t1 = X ? hi.x - hi.hx : hi.z - hi.hz, off = (r: HRoom) => c - (X ? r.z : r.x), m = (t0 + t1) / 2;
  return { id, a: P.id, b: Q.id, axis, c, t0, t1, e0: t0 - sink(lo, off(lo), hw), e1: t1 + sink(hi, off(hi), hw), hw, h: gate === 'vent' ? 1.95 : 2.35, gate, sec: P.sec, x: X ? m : c, z: X ? c : m };
}
/** One go at finding everything a place. Null if somebody was left without a room. */
function arrange(spec: Spec, r: Rng): { rooms: HRoom[]; links: HLink[] } | null {
  const rooms: HRoom[] = [], links: HLink[] = [], by = new Map<string, HRoom>(); let heading = 3, front = 0;
  for (const s of spec.rooms) {
    const [lo, hi] = SIZES[s.size ?? 'm'], round = !!s.round, mk = (): HRoom => { const a = r.range(lo, hi), b = round ? a : r.range(lo, hi), along = a > b ? 'x' as const : 'z' as const, big = Math.min(a, b) > 4.5, roof = round ? 'dome' as const : s.hole ? 'flat' as const : r.chance(0.55) ? 'barrel' as const : 'flat' as const, h = s.h ?? (round ? 2.6 : big ? r.range(3.2, 4) : r.range(2.55, 3)); return { id: s.id, fit: s.fit, sec: s.sec, x: 0, z: 0, hx: a, hz: b, ...(round ? { r: a } : {}), h, roof, rise: roof === 'flat' ? 0 : round ? a * 0.5 : Math.min(a, b) * 0.38, along, hole: null, win: !!s.win, deep: !!s.deep, bare: !!s.bare }; };
    const first = !rooms.length, newDeck = s.deep && !rooms.some((q) => q.deep);
    if (first || newDeck) { const q = mk(); if (newDeck) { q.x = 90; q.z = 0; } else front = q.hz; rooms.push(q); by.set(q.id, q); if (newDeck) heading = r.int(0, 3); continue; }
    const from = s.from ? (Array.isArray(s.from) ? s.from : [s.from]) as string[] : null, parents = rooms.filter((q) => q.deep === !!s.deep && (from ? from.includes(q.id) : !q.bare || rooms.length < 3)), hub = rooms.find((q) => q.deep === !!s.deep && q.id !== 'lock') ?? rooms[0]!;
    let best: { q: HRoom; l: HLink; cost: number; dir: number } | null = null;
    for (let t = 0; t < 90; t++) {
      const P = from ? r.pick(parents) : spec.shape === 'star' && parents.includes(hub) && r.chance(0.8) ? hub : spec.shape === 'spine' || spec.shape === 'wind' ? (r.chance(0.72) ? parents[parents.length - 1]! : r.pick(parents)) : r.pick(parents), dir = r.int(0, 3), axis = dir % 2 ? 'z' as const : 'x' as const, sg = dir < 2 ? 1 : -1, q = mk(), L = r.range(...(s.len ?? [1.5, 3.2])), gate = s.gate ?? 'slide', hw = gate === 'vent' ? DUCT : HALL;
      const lim = (k: HRoom, half: number) => (k.r ? Math.min(k.r * 0.3, half - hw - 0.7) : Math.max(0, half - hw - 0.55));
      const X = axis === 'x', pc = lim(P, X ? P.hz : P.hx), qc = lim(q, X ? q.hz : q.hx), c = (X ? P.z : P.x) + r.range(-pc, pc) * (r.chance(0.3) ? 0 : 1), mid = c + r.range(-qc, qc) * (r.chance(0.3) ? 0 : 1);
      if (X) { q.x = P.x + sg * (P.hx + L + q.hx); q.z = mid; } else { q.z = P.z + sg * (P.hz + L + q.hz); q.x = mid; }
      const B = boxOf(q); if (!s.deep && B.z1 > front - 0.3) continue; if (rooms.some((o) => hits(B, boxOf(o), 0.9)) || links.some((o) => hits(B, linkBox(o), 0.55))) continue;
      const l = link(P, q, axis, c, gate, hw, `${P.id}-${q.id}`), LB = linkBox(l); if (rooms.some((o) => o !== P && hits(LB, boxOf(o), 0.5)) || links.some((o) => hits(LB, linkBox(o), 0.5) )) continue; l.sec = q.sec;
      const turn = dir === heading ? 0 : 1, cost = (spec.shape === 'spine' ? turn * 9 : spec.shape === 'wind' ? (1 - turn) * 9 : 0) + Math.hypot(q.x - (s.deep ? 90 : 0), q.z + 12) * (spec.shape === 'knot' ? 0.5 : 0.12) + r.next() * 4;
      if (!best || cost < best.cost) best = { q, l, cost, dir };
    }
    if (!best) return null; heading = best.dir; rooms.push(best.q); links.push(best.l); by.set(best.q.id, best.q);
  }
  // Ways round: two rooms on the same breaker that face each other across a gap.
  let more = spec.vents ?? 0; for (const P of rooms) for (const Q of rooms) { if (!more || P === Q || P.sec !== Q.sec || P.deep !== Q.deep || P.id === 'lock' || Q.id === 'lock' || links.some((l) => (l.a === P.id && l.b === Q.id) || (l.a === Q.id && l.b === P.id))) continue; for (const axis of ['x', 'z'] as const) { const X = axis === 'x', gap = X ? Q.x - Q.hx - P.x - P.hx : Q.z - Q.hz - P.z - P.hz; if (gap < 1.3 || gap > 13) continue; const lo = Math.max(X ? P.z - P.hz : P.x - P.hx, X ? Q.z - Q.hz : Q.x - Q.hx) + 1.4, hi = Math.min(X ? P.z + P.hz : P.x + P.hx, X ? Q.z + Q.hz : Q.x + Q.hx) - 1.4; if (hi < lo || P.r || Q.r) continue; const l = link(P, Q, axis, r.range(lo, hi), 'vent', DUCT, `${P.id}~${Q.id}`), LB = linkBox(l); if (rooms.some((o) => o !== P && o !== Q && hits(LB, boxOf(o), 0.4)) || links.some((o) => hits(LB, linkBox(o), 0.5))) continue; links.push(l); more--; break; } }
  for (const s of spec.rooms) if (s.hole) { const q = by.get(s.id)!, m = Math.min(q.hx, q.hz); q.hole = { x: q.x + r.range(-0.25, 0.25) * q.hx, z: q.z + r.range(-0.25, 0.25) * q.hz, r: q.r ? q.r * 0.42 : Math.min(2.6, m * r.range(0.45, 0.62)) }; }
  return { rooms, links };
}

/** Puts furniture down: along walls where there is no way through, or in the middle with room to walk round. */
function furnish(spec: Spec, rooms: HRoom[], links: HLink[], r: Rng, door: { x: number; z: number }): Thing[] | null {
  const out: Thing[] = []; let n = 0;
  for (const q of rooms) {
    const put: (Box & { soft?: boolean; wall: boolean })[] = [], ways = links.filter((l) => l.a === q.id || l.b === q.id), keep: Box[] = ways.map((l) => { const d = 1.25; if (l.axis === 'x') { const side = l.x > q.x ? 1 : -1, e = side > 0 ? l.e0 : l.e1; return { x0: Math.min(e - side * d, q.x + side * q.hx), x1: Math.max(e - side * d, q.x + side * q.hx), z0: l.c - l.hw - 0.3, z1: l.c + l.hw + 0.3 }; } const side = l.z > q.z ? 1 : -1, e = side > 0 ? l.e0 : l.e1; return { x0: l.c - l.hw - 0.3, x1: l.c + l.hw + 0.3, z0: Math.min(e - side * d, q.z + side * q.hz), z1: Math.max(e - side * d, q.z + side * q.hz) }; });
    if (q === rooms[0]) keep.push({ x0: door.x - 1.25, x1: door.x + 1.25, z0: door.z - 1.1, z1: q.z + q.hz });
    const foot = (x: number, z: number, a: number, w: number, d: number): Box => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), u = (w * c + d * s) / 2, v = (w * s + d * c) / 2; return { x0: x - u, x1: x + u, z0: z - v, z1: z + v }; };
    const place = (s: ThingSpec, must: boolean): boolean => {
      const K = THING[s.k], at = s.at ?? K.at, hang = K.at === 'hang' || K.at === 'flat', yes = (x: number, z: number, a: number) => { const B = foot(x, z, a, K.w, K.d); if (!hang) put.push({ ...B, wall: at !== 'mid' }); else if (K.at === 'hang') put.push({ ...B, soft: true, wall: true }); out.push({ ...s, id: s.id ?? `t${n++}`, x, z, a, w: K.w, d: K.d, h: K.h, solid: !hang }); return true; };
      const ok = (B: Box, e: number) => !keep.some((o) => hits(B, o, at === 'mid' ? 0.35 : 0)) && !put.some((o) => hits(B, o, o.soft ? 0 : o.wall && at !== 'mid' ? e : 0.85)) && !out.some((o) => o.k === 'patch' && false);
      if (K.at === 'flat') { for (let t = 0; t < 20; t++) { const x = q.x + r.range(-1, 1) * Math.max(0, q.hx - K.w / 2 - 0.3), z = q.z + r.range(-1, 1) * Math.max(0, q.hz - K.d / 2 - 0.3); return yes(x, z, r.range(0, 6.28)); } }
      if (at === 'mid') { for (let t = 0; t < 70; t++) { const a = q.r ? 0 : (q.hx > q.hz ? 0 : Math.PI / 2) + (t > 30 ? Math.PI / 2 : 0), e = Math.min(1, t / 50), lx = Math.max(0, q.hx - K.w / 2 - 0.9), lz = Math.max(0, q.hz - K.d / 2 - 0.9), x = q.x + r.range(-1, 1) * lx * e, z = q.z + r.range(-1, 1) * lz * e, B = foot(x, z, a, K.w, K.d); if (q.r ? Math.hypot(x - q.x, z - q.z) + Math.hypot(K.w, K.d) / 2 > q.r - 0.85 : B.x0 < q.x - q.hx + 0.85 || B.x1 > q.x + q.hx - 0.85 || B.z0 < q.z - q.hz + 0.85 || B.z1 > q.z + q.hz - 0.85) { if (t < 69) continue; return false; } if (ok(B, 0.1)) return yes(x, z, a); } return false; }
      for (let t = 0; t < 130; t++) {
        let x: number, z: number, a: number;
        if (q.r) { const g = r.range(0, Math.PI * 2), d = Math.sqrt(Math.max(0.1, (q.r - 0.04) ** 2 - (K.w / 2) ** 2)) - K.d / 2; x = q.x + Math.sin(g) * d; z = q.z + Math.cos(g) * d; a = g + Math.PI; const W = ways.some((l) => { const b = Math.atan2(l.x - q.x, l.z - q.z), e = Math.abs(Math.atan2(Math.sin(g - b), Math.cos(g - b))); return e < (l.hw + 0.3 + K.w / 2) / q.r!; }); if (W) continue; }
        else { const side = r.int(0, 3), X = side % 2 === 0, half = (X ? q.hx : q.hz) - K.w / 2 - 0.06; if (half < 0) continue; const u = r.chance(0.35) ? half * r.pick([-1, 1]) : r.range(-half, half), e = K.d / 2 + 0.02; if (side === 0) { x = q.x + u; z = q.z - q.hz + e; a = 0; } else if (side === 1) { x = q.x - q.hx + e; z = q.z + u; a = Math.PI / 2; } else if (side === 2) { x = q.x + u; z = q.z + q.hz - e; a = Math.PI; } else { x = q.x + q.hx - e; z = q.z + u; a = -Math.PI / 2; } }
        const B = foot(x, z, a, K.w, K.d); if (ok(B, 0.06) && (q.r ? true : ways.every((l) => !hits(B, linkBox(l), 0.35)))) return yes(x, z, a);
      }
      return !must && false;
    };
    const order = (l: readonly ThingSpec[]) => [...l].sort((a, b) => THING[b.k].w * THING[b.k].d - THING[a.k].w * THING[a.k].d);
    for (const s of order(spec.things.filter((t) => t.room === q.id))) if (!place(s, true)) return null;
    if (!q.bare) { const have = spec.things.filter((t) => t.room === q.id).map((t) => t.k), F = FITS[q.fit], sure = [...F.sure]; for (const h of have) { const i = sure.indexOf(h); if (i >= 0) sure.splice(i, 1); } for (const k of sure) place({ k, room: q.id }, false); const big = Math.min(6, Math.round((q.hx * q.hz) / 5)); for (let i = 0; i < 1 + big; i++) if (F.may.length && r.chance(0.72)) { const k = r.pick(F.may); place({ k, room: q.id, ...(k === 'locker' && r.chance(0.5) ? { loot: 'locker' as const, label: 'Search the locker' } : k === 'crate' && r.chance(0.6) ? { loot: 'crate' as const, label: 'Open the crate' } : {}) }, false); }
      // Something in the middle of the floor too, or a room is a corridor with ambitions.
      if (q.hx * q.hz > 9 && q.fit !== 'lock' && q.fit !== 'green') for (let i = 0, m = q.hx * q.hz > 20 ? 3 : 1; i < m; i++) if (r.chance(0.8)) place({ k: r.pick(MIDS[q.fit] ?? ['crate', 'chair']), room: q.id, at: 'mid' }, false); }
  }
  return out;
}

const C0: Coat = { wall: [0, 0, 0], floor: [0, 0, 0], roof: [0, 0, 0] };
/** The plan as somewhere to walk: areas in the order rooms, then links. `coat` is for whoever draws it. */
export function walkable(p: HuskPlan, coat: (r: HRoom | null, l: HLink | null) => Coat = () => C0, into = new Plan(), /** How much further passages reach into rooms. Nobody is narrow enough to be in both otherwise, and the doorway is then a wall. */ lap = 0): Plan {
  for (const q of p.rooms) { const a: Area = { x: q.x, z: q.z, hx: q.hx, hz: q.hz, ...(q.r ? { r: q.r } : {}), h: q.h, roof: q.roof, rise: q.rise, along: q.along, coat: coat(q, null), ...(q.hole ? { bare: { roof: true } } : {}) }; into.areas.push(a); }
  for (const l of p.links) { const m = (l.e0 + l.e1) / 2, hl = (l.e1 - l.e0) / 2 + lap, X = l.axis === 'x'; into.areas.push({ x: X ? m : l.c, z: X ? l.c : m, hx: X ? hl : l.hw, hz: X ? l.hw : hl, h: l.h, along: l.axis, link: true, coat: coat(null, l), ...(l.gate === 'vent' ? { bare: { roof: true, wall: true } } : {}) }); }
  for (const t of p.things) if (t.solid) { if (t.k === 'ring') { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; into.solid({ x: t.x + Math.sin(a) * 2, z: t.z + Math.cos(a) * 2, hx: 0.26, hz: 0.26, b: 0, t: 0.5 }); } continue; } into.solid({ x: t.x, z: t.z, hx: t.w / 2, hz: t.d / 2, a: t.a, b: 0, t: t.h }); }
  return into;
}
/** The same, for feet. */
export const LAP = 0.7;
/** Where one stands to do something with a thing: just in front of it. */
export const before = (t: Pick<Thing, 'x' | 'z' | 'a' | 'd'>, far = 0.55) => ({ x: t.x + Math.sin(t.a) * (t.d / 2 + far), z: t.z + Math.cos(t.a) * (t.d / 2 + far) });

/** Whether somebody can get to everything there is, on foot, with every door open. */
export function roams(p: HuskPlan): boolean {
  const W = walkable(p, undefined, undefined, LAP), G = 0.3, key = (i: number, j: number) => (i + 1000) * 4096 + j + 1000, v = { x: 0, y: 0, z: 0 } as never as import('three').Vector3, seen = new Set<number>(), stand = (i: number, j: number) => { v.x = i * G; v.y = 0; v.z = j * G; W.collide(v, 0.42); return Math.hypot(v.x - i * G, v.z - j * G) < 0.14; };
  const starts = [p.door, ...p.things.filter((t) => t.k === 'lift' || t.id === 'down').map((t) => before(t, 0.6))]; const flood = (x: number, z: number) => { const q = [[Math.round(x / G), Math.round(z / G)]]; seen.add(key(q[0]![0]!, q[0]![1]!)); while (q.length) { const [i, j] = q.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const k = key(i! + a, j! + b); if (seen.has(k)) continue; if (stand(i! + a, j! + b)) { seen.add(k); q.push([i! + a, j! + b]); } } } };
  flood(starts[0]!.x, starts[0]!.z); for (const s of starts.slice(1)) if (s.x > 60) flood(s.x, s.z);
  const near = (x: number, z: number, e: number) => { const i0 = Math.round(x / G), j0 = Math.round(z / G), n = Math.ceil(e / G); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (Math.hypot(i, j) * G <= e && seen.has(key(i0 + i, j0 + j))) return true; return false; };
  return p.rooms.every((q) => near(q.x, q.z, Math.max(q.hx, q.hz))) && p.links.every((l) => near(l.x, l.z, 0.6)) && p.things.every((t) => { if (!(t.label || t.read || t.loot || !/^t\d/.test(t.id))) return true; const q = THING[t.k].at === 'mid' ? null : before(t, 0.5); return q ? near(q.x, q.z, 0.62) : near(t.x, t.z, Math.max(t.w, t.d) / 2 + 0.9); });
}

export function planHusk(tale: TaleId, twist: 0 | 1, seed: number, spec: Spec): HuskPlan {
  let last: HuskPlan | null = null;
  for (let n = 0; n < 60; n++) {
    const r = new Rng(hash32(seed, 0x4a5c, n)), a = arrange(spec, r); if (!a) continue; const f = a.rooms[0]!, door = { x: f.x, z: f.z + f.hz - 0.7 }, things = furnish(spec, a.rooms, a.links, r, door); if (!things) continue;
    const p: HuskPlan = { tale, twist, seed, secs: spec.secs, rooms: a.rooms, links: a.links, things, door, tries: n + 1 }; last = p; if (roams(p)) return p;
  }
  if (!last) throw new Error(`no room for ${tale} ${seed}`); return last;
}
/** Which tale the nth husk of a world tells. No world tells one twice before it has told them all, and neighbours in space begin in different places. */
export function taleOf(world: number, nth: number): { tale: TaleId; twist: 0 | 1 } {
  const l = [...TALES], r = new Rng(hash32(world, 0x7a1e)); for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; } return { tale: l[nth % l.length]!, twist: (hash32(world, nth, 0x2b) % 2) as 0 | 1 };
}
