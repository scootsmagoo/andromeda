import type { Role } from './enclave-life';
import { ITEM, type ItemKind } from './items';
import type { PeopleId } from './peoples';

/**
 * What each people will do for somebody they know, and nobody else in the galaxy will do for anybody. Paid for by those who are
 * known in the quarter, a present to a friend of it. What it does is in game/towns/enclave-boons.ts.
 */
export type BoonId = 'ferry' | 'temper' | 'sling' | 'cloth' | 'dark' | 'root' | 'hush' | 'name';
export interface Boon {
  id: BoonId; /** Who sees to it. */ by: Role; /** On the counter, and what it comes to, in plain words. */ label: string; does: string;
  /** Credits, for those who are only known. */ cost: number; /** Seconds before they will do it again. */ rest: number;
  /** What they say about it first, and once it is done. */ offer: string; done: string;
}
/** Goodwill it takes to be asked at all, and to be asked for nothing. */
export const KNOWN = 12, FRIEND = 35;

export const BOONS: Record<PeopleId, Boon> = {
  veshi: { id: 'ferry', by: 'ferry', label: 'Take me across town', does: 'Under the nets, to any quarter or public building. The police lose you.', cost: 60, rest: 0, offer: 'Lie down in the bottom, under the nets. They smell. That is why nobody ever looks. Where to?', done: 'Here. Mind the step, it is wet. It is always wet.' },
  korrum: { id: 'temper', by: 'smith', label: 'Put my weapons through the fire', does: 'Everything you fire hits a third harder for 10 minutes.', cost: 220, rest: 600, offer: 'All of them. On the bench. It will not make them pretty. It will make them mean it.', done: 'There. While it is warm it bites. When it is cold it is only a good weapon again.' },
  ithiri: { id: 'sling', by: 'rope', label: 'Send me up to the roofs', does: 'Thrown up over the houses. The jetpack burns no fuel for 3 minutes.', cost: 40, rest: 20, offer: 'Foot here. Hand there. Do not hold your breath, you will want it at the top. Ready?', done: 'Up!' },
  tessar: { id: 'cloth', by: 'elder', label: 'Sit down behind the cloth', does: 'One kind of thing out of your bag, bought for half again what it is worth.', cost: 0, rest: 900, offer: 'Nobody sees what is said behind the cloth, and nobody hears what is paid. One kind of thing. Which?', done: 'It was a pleasure. It did not happen.' },
  nuumi: { id: 'dark', by: 'elder', label: 'Put the lamps out for me', does: 'The police stop looking for you. A warrant stays on file.', cost: 120, rest: 300, offer: 'A lamp is a kindness. So is putting one out. Stand still a moment, and be nobody.', done: 'They have gone by. They were looking for somebody, and there was only the dark.' },
  thessil: { id: 'root', by: 'elder', label: 'Sleep in the root', does: 'Hours go by. You wake whole, with a stronger shield, and nobody looks for you there.', cost: 80, rest: 240, offer: 'There is a hollow under me. It is dry, and it is older than your trouble. Lie down.', done: 'You slept like a seed. A good deal went on without you, and none of it minded.' },
  kyth: { id: 'hush', by: 'counter', label: 'Count me in', does: 'For 8 minutes nobody in this town tells the police what they saw. Officers still have eyes.', cost: 180, rest: 480, offer: 'Two hundred and ten, and you. Two hundred and eleven. We do not tell on one of us. Shall I count you?', done: 'Two hundred and eleven. It has gone round the town already. Nobody will have seen a thing.' },
  unowned: { id: 'name', by: 'registry', label: 'Write me down as somebody new', does: 'Everything held against you in this town goes to a name nobody has.', cost: 350, rest: 900, offer: 'It is an old right here. Anybody may stop being who they were told they are. The page is blank. Shall I?', done: 'Written. Whoever they were looking for, there is no such person. How do you do.' },
};

export const boonCost = (b: Boon, mind: number, extra = 0) => (mind >= FRIEND ? 0 : b.cost + extra);
/** Why not just now, or nothing. `since` is seconds since the last time. */
export function boonOff(b: Boon, mind: number, since: number, credits: number, extra = 0): string | undefined {
  if (mind < KNOWN) return 'Only for people who are known here';
  if (since < b.rest) { const m = Math.ceil((b.rest - since) / 60); return `Not again for ${m} minute${m > 1 ? 's' : ''}`; }
  return credits < boonCost(b, mind, extra) ? 'Not enough credits' : undefined;
}

/** What is paid behind the cloth, against what a thing is worth. */
export const CLOTH = 1.5;
const KIND: Record<ItemKind, string> = { ore: 'ore', salvage: 'salvage', living: 'living things', relic: 'relics', data: 'records', supply: 'supplies', ware: 'things from shops' };
/** The kinds of thing in a bag, dearest first, and what the lot of each would fetch there. */
export function clothBids(pack: Readonly<Record<string, number>>): { kind: ItemKind; name: string; pay: number; items: [string, number][] }[] {
  const by = new Map<ItemKind, [string, number][]>();
  for (const [id, n] of Object.entries(pack)) { const it = ITEM[id]; if (it && n > 0) by.set(it.kind, [...(by.get(it.kind) ?? []), [id, n]]); }
  return [...by].map(([kind, items]) => ({ kind, name: KIND[kind], items, pay: Math.round(items.reduce((s, [id, n]) => s + ITEM[id]!.worth * n, 0) * CLOTH) })).filter((b) => b.pay > 0).sort((a, b) => b.pay - a.pay);
}
/** What a new name costs over the usual, by what is owed under the old one. Less than the fine, or nobody would. */
export const nameCost = (fine: number) => Math.round((fine * 0.4) / 10) * 10;
