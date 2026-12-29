import { FETCH, type Piece, type Stall } from '../game/stall';
import { BLANKETS, FOODS, TEMPER, foodName, trustWord, type BeastSave } from '../universe/beasts';
import { el } from './dom';
import type { Bits } from './packpage';
import './beasts.css';

const FITTED: readonly [Piece, string, string][] = [['saddle', 'Saddle', 'Easier on both of you'], ['bags', 'Saddlebags', 'It digs up better things when there is somewhere to put them'], ['lamp', 'Lamp', 'Hangs at its neck, for nights']];
let parting = -1;

/** Everybody who has agreed to come along, one card each, and what there is to know and do about them. */
export function beastPage(s: Stall, b: Bits): HTMLElement[] {
  const L = s.list;
  if (!L.length) return [el('p', 'desk-empty beast-none', 'Nobody yet. Anything big enough to sit on can be asked. Walk up slowly from where it can see you, stop when it lifts its head, and hold out something from the pack. F, close by, says what it eats. Large things overhead come down for food put on the ground. When it lets you, climb on, and lean against the lurches with A and D.')];
  return [el('p', 'desk-tip', `${L.length} of ${s.most}. L whistles for them. Beside one, L tells it to wait or to come along.`), el('div', 'beasts', ...L.map((q) => card(s, q, b)))];
}

function card(s: Stall, q: BeastSave, b: Bits): HTMLElement {
  const shot = el('div', 'desk-shot'), name = el('input'), T = TEMPER[q.temper], known = s.known[q.species] ?? {}, likes = FOODS.filter((f) => (known[f] ?? 0) > 0).sort((x, y) => known[y]! - known[x]!), no = FOODS.filter((f) => known[f] === -1);
  s.portrait(q).then((c) => shot.replaceChildren(c)).catch(() => {});
  name.value = q.name; name.maxLength = 18; name.setAttribute('aria-label', 'Its name'); name.spellcheck = false;
  name.onchange = () => { s.rename(q, name.value); name.value = q.name; b.tell(`${q.name} it is`, 'It will not notice, but you will.'); };
  name.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') name.blur(); };
  const bar = (t: string, v: number, say: string) => { const i = el('i'); i.style.width = `${Math.round(100 * v)}%`; return el('div', 'desk-stat', el('span', '', t), el('div', '', i), el('span', '', say)); };
  const home = q.at.in === 'world' && !!q.at.home, ship = q.at.in === 'ship', far = s.far(q);
  const piece = ([k, n, note]: (typeof FITTED)[number]) => { const on = q.tack[k], has = s.has(k), e = b.act(n, () => { s.fit(q, k); b.tell(on ? `${n} off` : `${n} on`, on ? 'Back in the pack.' : ''); }, on || has ? null : 'Make one on the Pack page', on ? 'on' : ''); if (on || has) e.title = note; e.setAttribute('aria-pressed', String(on)); return e; };
  const cloth = (n: number) => { const c = BLANKETS[n]!, on = q.tack.blanket === n, can = q.tack.blanket >= 0 || s.has('blanket'), e = b.act('', () => s.blanket(q, on ? -1 : n), can ? null : 'Make a blanket on the Pack page', `cloth${on ? ' on' : ''}`), css = (v: readonly number[]) => `rgb(${v.map((x) => Math.round(255 * Math.pow(x, 1 / 2.2))).join(' ')})`; e.style.background = `linear-gradient(90deg, ${css(c.a)} 0 38%, ${css(c.b)} 38% 62%, ${css(c.a)} 62%)`; e.setAttribute('aria-label', `${c.name} blanket`); if (can) e.title = on ? 'Take it off' : c.name; return e; };
  const go = [
    ship ? b.act('Let it out', () => { s.out(q); }, s.whyNotOut(q), 'primary') : null,
    far && !home ? b.act(`Have it fetched, ${FETCH} cr`, () => { s.fetch(q); b.tell(`${q.name} is in the hold`, 'The carrier would like it known that it bites.'); }, s.whyNotFetch()) : null,
    home ? b.act('Take it out of the paddock', () => s.home(q, false), s.whyNotHome(q)) : s.whyNotHome(q) ? null : b.act('Leave it in the paddock', () => { s.home(q, true); b.tell(`${q.name} is in the paddock`); }),
    b.act(parting === q.id ? 'Yes, let it go' : 'Let it go', () => { if (parting !== q.id) { parting = q.id; return; } parting = -1; s.free(q); b.tell(`${q.name} looks back once`, 'Its things are in your pack.'); }, null, 'quiet'),
  ];
  return el('article', '', shot, el('header', '', name, el('em', '', T.name)),
    el('p', 'desk-tip', `${q.species}, from ${q.from.world}. ${s.where(q)}.${q.far > 500 ? ` Has carried you ${(q.far / 1000).toFixed(q.far < 2e4 ? 1 : 0)} km.` : ''}`),
    el('p', '', T.note),
    bar('Trust', q.trust, trustWord(q.trust)), bar('Health', q.hp, q.hp > 0.95 ? 'Well' : q.hp > 0.5 ? 'Sore' : 'Hurt'), bar('Fed', q.full, q.full > 0.7 ? 'Full' : q.full > 0.3 ? 'Could eat' : 'Hungry'),
    el('p', 'beast-likes', likes.length ? `Likes ${likes.map((f) => foodName(f) + (known[f] === 2 ? ' best' : '')).join(', ')}.` : 'You have not found out what it likes.', no.length ? ` Not ${no.map(foodName).join(' or ')}.` : ''),
    el('div', 'beast-tack', ...FITTED.map(piece), el('span', 'cloths', ...BLANKETS.map((_, n) => cloth(n)))),
    el('footer', '', ...go));
}
