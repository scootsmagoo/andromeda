import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { TAU } from '../../../core/math';
import { K } from '../../../render/stationkit';
import { clothOf, dim, glyphs, lantern, lightOf } from '../../../render/capital/folk';
import type { HallDeck } from '../../../render/inside-two-deck';
import { COOKS } from '../../../universe/capital/folk/food';
import type { PeopleId } from '../../../universe/peoples';
import type { Ctx } from '../../field';
import { raise, type Host } from '../../towns/inside/two-host';
import { V, css, eat, sizzle, type FolkPlace } from './base';
import { Tune } from './music';

/** The insides of the peoples' great places. Each is a `Make` of the town's own rooms, with the tune of the house and a way home. */
export type Live = Host & { busy?: boolean; unseen?: boolean; keys?: () => [string, string][]; camera?: (pos: THREE.Vector3, quat: THREE.Quaternion, dt: number) => number | null };
export interface In { tune: Tune; who: PeopleId; P: FolkPlace; /** Somebody of the house says something, and there may be answers. */ ask(name: string, title: string, line: string, o: { label: string; note?: string; off?: string; pick(): void }[], bye?: string): void; shut(): void; /** Puts the player's feet somewhere, looking at a spot. */ stand(x: number, y: number, z: number, tx: number, tz: number): void; hold(x: number, y: number, z: number): void }
export function hall(P: FolkPlace, c: Ctx, key: string, name: string, who: PeopleId, make: (d: HallDeck, h: Live, q: In) => Generator<void, void>) {
  const tune = new Tune(c), q: In = { tune, who, P, ask: (n, title, line, o, bye = 'I should go') => { c.audio.blip(); c.talk.open({ name: n, title, css: css(lightOf(who)), line, options: [...o, ...(bye ? [{ label: bye, pick: () => c.talk.close() }] : [])] }); }, shut: () => c.talk.close(), stand: (x, y, z, tx, tz) => { const w = c.walker; if (!w) return; w.pos.set(x, y, z); w.vel.set(0, 0, 0); w.turnTo(V(tx - x, 0, tz - z).normalize(), 0.06); }, hold: (x, y, z) => { const w = c.walker; if (w) { w.pos.set(x, y, z); w.vel.set(0, 0, 0); } } };
  const room = raise(c, { what: 'great', purpose: 'pilgrim', name, town: P.site.name, style: 'brass', seed: P.stead.seed ^ key.length * 977, scheme: { key: `folk${key}` } as never, block: null as never }, (d, h) => { h.after(() => { tune.dispose(); }); return make(d, h as Live, q); }); c.enter(room, P.site); return room;
}
/** A way in, at the far end of an entry that runs from `z` to `z + l`, `w` half wide: their lanterns, and the door behind one. */
export function entry(d: HallDeck, who: PeopleId, z: number, coat: HallDeckCoat, w = 2.6, l = 7, h = 4): () => void {
  d.area({ x: 0, z, hx: w - 0.3, hz: 1, h: h - 0.2, along: 'z', link: true, coat }); d.area({ x: 0, z: z + l / 2 - 0.2, hx: w, hz: l / 2, h, coat, amb: [0.32, 0.28, 0.25] }); const end = z + l - 0.2; d.door = { pos: new THREE.Vector3(0, 0, end - 1.4), face: new THREE.Vector3(0, 0, -1) };
  return () => { const k = d.k, c = lightOf(who); k.mat(dim(clothOf(who, 0), 0.45), K.leaf).box(0, 0, end - 0.06, 3, 3.1, 0.1, 0.02); k.mat([0.1, 0.08, 0.06]).box(0, 0, end - 0.12, 2.2, 2.7, 0.06, 0.02); k.glow(c, 2).box(0, 2.9, end - 0.14, 2.4, 0.05, 0.04); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) lantern(k, who, s * (w - 0.45), h - 0.1, z + 1.4 + i * 3, 0.24, i); d.bulb(0, h - 1, z + l * 0.5, c, 4, 3.6); k.mat(dim(clothOf(who, 1), 0.5), K.leaf).sheet([-1, 0.014, end - 0.4], [2, 0, 0], [0, 0, -(l - 0.2)], 1); k.at(0, 3.35, end - 0.16, () => glyphs(k, who, 5, 0, 0, 0, 0.36, 4, c, 2.6), Math.PI); };
}
type HallDeckCoat = Parameters<HallDeck['area']>[0]['coat'];
/** Somebody cooking indoors: the same dishes as in the street, made while one waits. */
export function galley(h: Live, q: In, who: PeopleId, at: readonly [number, number, number], to: readonly [number, number], pose: Parameters<Host['person']>[0]['pose']) {
  const c = h.c, C = COOKS[who]; let job: { i: number; t: number; d: (typeof C.dishes)[number] } | null = null, said = 0; const others = Object.keys(C.of) as PeopleId[];
  const menu = (line: string) => q.ask(C.name, C.shop, line, [...C.dishes.map((d) => ({ label: d.name, note: `${d.cost} cr. ${d.note}`, off: h.short(d.cost), pick: () => { if (!h.pay(d.cost)) return; q.shut(); job = { i: -1, t: 0.5, d }; } })), { label: 'What do you think of the others’ cooking?', pick: () => menu(C.of[others[said++ % others.length]!]!) }]);
  h.person({ id: `galley${who}`, name: C.name, note: C.shop, kin: who, at, to, pose, cloth: clothOf(who, 0), meet: () => { if (job) c.say('You have something on order', `${C.name} is making it`, true); else menu(C.hello); } });
  h.each((dt) => { if (!job || (job.t -= dt) > 0) return; job.i++; if (job.i < 3) { c.shout(C.name, job.d.steps[job.i]!); sizzle(q.tune, 0.8); job.t = 2.6; } else { const d = job.d; job = null; eat(c, who, d); } });
}
export const ring = (n: number, r: number, f: (x: number, z: number, a: number, i: number) => void, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; f(Math.cos(a) * r, Math.sin(a) * r, a, i); } };
export const lit = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
