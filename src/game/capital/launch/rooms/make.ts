import type { Rgb } from '../../../../core/math';
import { hash32 } from '../../../../core/rng';
import { crowd, type Seated } from '../../../../render/steads/nightlife-room';
import type { HallDeck } from '../../../../render/inside-two-deck';
import type { TalkOption } from '../../../../ui/talk';
import { raise, type Host } from '../../../towns/inside/two-host';
import type { Ctx, Place } from '../../kit';
import { asSite, type Stead } from '../../../steads/kit';

/** What the rooms of the Launch Fields have in common: a door in a place, a manner of speaking, and people by the hundred. */
export type Inner = (d: HallDeck, h: Host, c: Ctx, t: Speak) => Generator<void, void>;
export interface Speak { shut(): void; say(name: string, title: string, line: string, o?: TalkOption[], bye?: string): void }
export function enter(c: Ctx, p: Place & { stead: Stead }, key: string, name: string, make: Inner): Host {
  const t: Speak = { shut: () => c.talk.close(), say: (n, title, line, o = [], bye = 'Goodbye') => c.talk.open({ name: n, title, line, css: '#ffb35c', options: [...o, { label: bye, pick: () => c.talk.close() }] }) };
  const room = raise(c, { what: 'great', purpose: 'common' as never, name, town: 'The Launch Fields', style: 'iron', seed: hash32(p.stead.seed, key.length * 131 + key.charCodeAt(0)), scheme: { key: `launch${key}` } as never, block: null as never }, (d, h) => make(d, h, c, t)); c.enter(room, asSite(p.stead)); return room;
}
export const COATS: readonly Rgb[] = [[0.16, 0.12, 0.09], [0.08, 0.1, 0.15], [0.24, 0.08, 0.06], [0.09, 0.15, 0.1], [0.3, 0.24, 0.15], [0.07, 0.07, 0.08], [0.22, 0.14, 0.2], [0.33, 0.2, 0.06]], SKIN: readonly Rgb[] = [[0.5, 0.3, 0.2], [0.26, 0.13, 0.08], [0.62, 0.42, 0.3], [0.12, 0.06, 0.035], [0.3, 0.42, 0.44]];
export const WARM: Rgb = [1, 0.7, 0.38], BRASS: Rgb = [0.5, 0.33, 0.11], OAK: Rgb = [0.2, 0.11, 0.05], STONE: Rgb = [0.4, 0.385, 0.36], DARK: Rgb = [0.045, 0.047, 0.055], RED: Rgb = [0.34, 0.035, 0.03];
export const many = (d: HallDeck, at: readonly Seated[], seed: number, light: readonly [number, number, number] = [0.5, 0.45, 0.4]) => crowd(d, at, COATS, SKIN, seed, light);
