import { cr, type Dealings } from '../game/dealings';
import type { Outfitting } from '../game/outfit';
import { RECIPES, SUIT, nextOf } from '../universe/bench';
import { ITEM, ITEMS, type ItemKind } from '../universe/items';
import { offer, sellKind, sellOne, taste, worthOf } from '../universe/pawn';
import { EAT } from '../universe/plants';
import { ROVER_PARTS, fitPart, roverNeeds, roverOf, whyNotFit } from '../universe/rover';
import type { Port } from '../universe/trade';
import { useWare, verb, whyNotWare } from '../game/wares';
import { el } from './dom';
import { icon } from './icons';
import { pressedPage } from './pressed';
import './mining.css';

/** Two pages' worth for the desk: what is in the pack and what can be made of it, and the part of a market that buys it. */
export interface Bits { act(name: string, fn: () => void, why?: string | null, cls?: string): HTMLButtonElement; tell(title: string, sub?: string): void }
const KINDS: readonly [ItemKind, string][] = [['supply', 'Supplies'], ['ore', 'Ore'], ['salvage', 'Salvage'], ['relic', 'Relics'], ['living', 'Plants and animals'], ['data', 'Records'], ['ware', 'Bought in shops']];
const each = (n: number) => `${n.toLocaleString('en-US')}`;
const held = (pack: Record<string, number>, kind: ItemKind) => ITEMS.filter((i) => i.kind === kind && (pack[i.id] ?? 0) > 0);

/** What something takes, as pictures with "3 of 5" under them. */
function needs(pack: Record<string, number>, n: Readonly<Record<string, number>>) {
  return el('div', 'pack-needs', ...Object.entries(n).map(([id, k]) => { const have = pack[id] ?? 0, e = el('span', have >= k ? '' : 'short', icon(id), `${each(Math.min(have, 999))}/${k}`); e.title = ITEM[id]!.name; return e; }));
}

export function packPage(d: Dealings, o: Outfitting, b: Bits): HTMLElement[] {
  const P = d.p.pack, S = d.p.suit, s = o.state(), any = Object.values(P).some((n) => n > 0);
  const bar = (name: string, v: number) => { const i = el('i'); i.style.width = `${Math.round(100 * Math.min(1, v))}%`; return el('div', 'desk-stat', el('span', '', name), el('div', '', i), el('span', '', `${Math.round(100 * Math.min(1, v))}%`)); };
  const card = (id: string) => {
    const it = ITEM[id]!, sup = it.kind === 'supply', eat = EAT[id], why = sup || eat ? o.whyNot(id) : null;
    return el('article', 'pack-item', icon(id), el('div', '', el('b', '', it.name), el('span', '', it.note), el('small', '', `${cr(it.worth)} each`)), el('strong', '', each(P[id]!)),
      sup && id !== 'bomb' ? b.act('Use', () => { if (o.use(id)) b.tell(id === 'patch' ? 'Repaired' : id === 'charge' ? 'Shield full' : 'Tank full'); }, why, why ? '' : 'primary') : eat ? b.act('Eat', () => { if (o.use(id)) b.tell(it.name, eat.say); }, why, why ? '' : 'primary') : it.use ? b.act(verb(id), () => { const s = useWare(id); if (s) { d.earn(0); b.tell(it.name, s); } }, whyNotWare(id), 'primary') : null);
  };
  const left = el('div', 'pack-have',
    el('div', 'pack-self', bar('Hull', s.hull), bar('Shield', s.shield), s.fuel === null ? null : bar('Jet', s.fuel)),
    ...(any ? KINDS.flatMap(([k, name]) => { const l = held(P, k); return l.length ? [el('h3', '', name, k === 'supply' ? null : el('em', '', `about ${cr(worthOf(P, k))}`)), el('div', 'pack-grid', ...l.map((i) => card(i.id)))] : []; })
      : [el('p', 'desk-empty', 'Your pack is empty. To mine ore, press F to mark what is near, walk up to it, put your gun away and hold the left mouse button.')]), ...pressedPage());
  const bench = el('div', 'pack-bench',
    el('h3', '', 'Make'),
    el('ul', 'desk-list', ...RECIPES.map((r) => {
      const why = o.whyNotMake(r);
      return el('li', why ? 'dim' : '', icon(r.pic), el('div', 'grow', el('b', '', r.name), el('span', '', r.note), needs(P, r.needs)), b.act('Make', () => { if (o.make(r)) b.tell(r.name, 'makes' in r && 'ship' in r.makes ? 'Fitted' : 'Made'); }, why, why ? '' : 'primary'));
    })),
    el('h3', '', 'Improve the suit'),
    el('ul', 'desk-list', ...SUIT.map((p) => {
      const n = nextOf(d.p, p), l = S[p.id], why = o.whyNotImprove(p.id);
      return el('li', '', el('div', 'grow', el('b', '', p.name), el('span', 'desk-pips', ...p.levels.map((_, i) => el('i', i < l ? 'on' : ''))), el('span', '', n ? `${p.gives(l + 1)}. ${p.note}` : `${p.gives(l)}. This is the highest level.`), n ? needs(P, n) : null),
        n ? b.act('Fit', () => { if (o.improve(p.id)) b.tell(p.name, p.gives(l + 1)); }, why, why ? '' : 'primary') : null);
    })),
    el('h3', '', 'Improve the rover'),
    el('ul', 'desk-list', ...ROVER_PARTS.map((p) => {
      const l = roverOf(d.p).parts[p.id], n = roverNeeds(d.p, p.id), why = whyNotFit(d.p, p.id);
      return el('li', '', el('div', 'grow', el('b', '', p.name), el('span', 'desk-pips', ...p.levels.map((_, i) => el('i', i < l ? 'on' : ''))), el('span', '', n ? `${p.gives(l + 1)}. ${p.note}` : `${p.gives(l)}. This is the highest level.`), n ? needs(P, n) : null),
        n ? b.act('Fit', () => { if (fitPart(d.p, p.id)) { d.earn(0); b.tell(p.name, p.gives(l + 1)); } }, why, why ? '' : 'primary') : null);
    })));
  return [el('div', 'pack', left, bench)];
}

/** Under the market's own table: the same counter, and what it gives for what is in the pack. */
export function sellPack(d: Dealings, port: Port, b: Bits): HTMLElement[] {
  const P = d.p.pack, mine = KINDS.map(([k, name]) => [k, name, held(P, k)] as const).filter(([, , l]) => l.length), sold = (got: number, what: string) => { d.earn(0); b.tell(`Sold ${what}`, cr(got)); };
  const all = (k: ItemKind, name: string) => { const sum = worthOf(P, k, (i) => offer(port, i.id)); return b.act(`${name}, ${cr(sum)}`, () => sold(sellKind(d.p, port, k), name.toLowerCase().replace(/^sell /, '')), sum ? null : 'You have none', sum ? 'primary' : ''); };
  return [
    el('h3', '', 'Sell from the pack'),
    el('p', 'desk-tip', taste(port)),
    ...(mine.length ? [
      el('div', 'pack-sell', all('ore', 'Sell all ore'), all('salvage', 'Sell all salvage'), held(P, 'relic').length ? all('relic', 'Sell all relics') : null),
      ...mine.flatMap(([, , l]) => l).length ? [el('ul', 'desk-list', ...mine.flatMap(([, , l]) => l.map((i) => {
        const n = P[i.id]!, p = offer(port, i.id), k = p / i.worth;
        return el('li', '', icon(i.id), el('div', 'grow', el('b', '', i.name), i.kind !== 'supply' && k > 1.25 ? el('em', '', 'High price') : i.kind === 'relic' && k < 0.8 ? el('em', 'hot', 'Low price') : null, el('span', '', i.note)),
          el('span', 'num', `${n} at ${cr(p)}`), b.act('Sell 1', () => sold(sellOne(d.p, port, i.id, 1), i.name.toLowerCase())), n > 1 ? b.act(`Sell ${n}`, () => sold(sellOne(d.p, port, i.id), `${n} ${i.name.toLowerCase()}`)) : null);
      })))] : [],
    ] : [el('p', 'desk-empty', 'There is nothing in your pack to sell. Mine rocks or search wrecks and crates.')]),
  ];
}
