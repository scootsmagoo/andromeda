import * as THREE from 'three';
import type { HallDeck } from '../../../render/inside-two-deck';
import { hash32 } from '../../../core/rng';
import type { Site } from '../../../universe/sites';
import type { TalkOption } from '../../../ui/talk';
import { raise, type Host } from '../../towns/inside/two-host';
import { Band } from '../../steads/layers/nightlife/club';
import type { Ctx } from '../../field';
import type { PlotPlace } from '../kit';
import { accountOf, type Account } from './account';
import { SharesPage } from './page';
import type { Reign } from '../reign';

export type Live = Host & { busy?: boolean };
/** What the rooms of the Exchange are handed: the player's account, who holds the ward, something to make a noise with, and the building they are in. */
export interface Inside { c: Ctx; A: Account; R: Reign; P: PlotPlace; band: Band; /** Which way in was used. */ way: string; /** Local hour when the door opened. */ hour: number }
export type Room = (d: HallDeck, h: Live, I: Inside) => Generator<void, void>;
export const CSS = '#f2c485';
/** In by a door, from where the player stands. */
export function indoors(P: PlotPlace, make: Room, name: string, way = 'front') {
  const c = P.c; if (c.room) return null; const I: Inside = { c, A: accountOf(c), R: P.reign, P, band: new Band(c), way, hour: P.hour }, seed = hash32(P.stead.seed, name.length), p = P.seat.global(P.me.x, 0, P.me.z, new THREE.Vector3());
  const room = raise(c, { what: 'great', purpose: 'pleasure', name, town: 'The Exchange', style: 'clean', seed, scheme: { key: `ex${name}` } as never, block: null as never }, (d, h) => { h.after(() => I.band.dispose()); h.each(() => { if ((h as Live).busy && c.armed.drawn && c.walker) c.armed.draw(false, c.walker); }); return make(d, h, I); });
  c.enter(room, { id: `ex${P.stead.id}`, kind: 'outpost', seed, name: `${name}, The Exchange`, hint: '', radius: 20, dir: p.normalize(), h: P.site.h - 90, turn: 0, tier: 1 } as unknown as Site); return room;
}
/** The page of shares, over everything; time goes by if one sits and watches. */
export function shares(c: Ctx) { c.talk.close(); const A = accountOf(c), page = new SharesPage(A, { close: () => c.sheet.close(), blip: (ok) => (ok ? c.audio.blip() : c.audio.deny()), pass: (n) => { c.deals.p.clock += n; c.rest(n, true); } }); c.sheet.open(page.el, () => page.dispose()); return page; }
/** One after another, as people talk. */
export function chat(h: Host, name: string, title: string, lines: readonly string[], then: () => TalkOption[], i = 0): void { const last = i >= lines.length - 1; h.ask(name, title, lines[i]!, last ? then() : [{ label: 'Go on', pick: () => chat(h, name, title, lines, then, i + 1) }], CSS); }
/** A tip from somebody who has one now and then. */
export function tipFrom(I: Inside, h: Host, who: string, name: string, title: string, right: number, every: number, how: (firm: string, up: boolean, mins: number) => string, none: string) {
  const { A, c } = I, w = A.wait(who, every); if (w > 0) { h.ask(name, title, none, [h.bye('Another time')], CSS); return; } const t = A.hear(who, name, right), F = FIRM[t.firm]; h.ask(name, title, how(F.name, t.dir > 0, Math.max(1, Math.round((t.by - A.now) / 60))), [...(A.open ? [{ label: 'Look at the prices', pick: () => shares(c) }] : []), h.bye('I did not hear that')], CSS);
}
import { FIRM } from '../../../universe/capital/exchange/firms';
