import * as THREE from 'three';
import type { HallDeck } from '../../../render/inside-two-deck';
import { hash32 } from '../../../core/rng';
import type { Site } from '../../../universe/sites';
import { raise, type Host } from '../../towns/inside/two-host';
import type { Ctx } from '../../field';
import type { High } from './base';

export type Live = Host & { busy?: boolean };
export type Room = (d: HallDeck, h: Live, c: Ctx) => Generator<void, void>;
/** In by a door, from where the player stands. */
export function indoors(P: High, make: Room, name: string) {
  const c = P.c; if (c.room || !c.walker) return null; c.talk.close(); const seed = hash32(P.stead.seed, name.length), p = P.seat.global(P.me.x, 0, P.me.z, new THREE.Vector3());
  const room = raise(c, { what: 'great', purpose: 'pleasure', name, town: 'The Heights', style: 'clean', seed, scheme: { key: `hts${name}` } as never, block: null as never }, (d, h) => { h.each(() => { if ((h as Live).busy && c.armed.drawn && c.walker) c.armed.draw(false, c.walker); }); return make(d, h as Live, c); });
  c.enter(room, { id: `hts${P.stead.id}`, kind: 'outpost', seed, name: `${name}, The Heights`, hint: '', radius: 20, dir: p.normalize(), h: P.site.h - 90, turn: 0, tier: 1 } as unknown as Site); return room;
}
