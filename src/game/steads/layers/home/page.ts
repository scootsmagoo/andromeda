import './home.css';
import { el } from '../../../../ui/dom';
import { PIECES, PIECE_IDS, specOf, type PieceId } from '../../../../universe/dwelling';
import { ARCS, RITES, riteDue, riteNext } from '../../../../universe/dwelling-ties';
import { STEAD } from '../../../../universe/steads';
import { WORD } from '../../../../universe/finder';
import { asSite } from '../../kit';
import { feastSoon, news } from '../../economy';
import { belonging } from '../../regard';
import { rollOf } from '../../roll';
import { spotKey } from '../../../field';
import type { HomeLayer } from './index';
import type { HomePlace } from './house';

/** "This world": what one's life there comes to, on a page. It asks for nothing. */
const big = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** Everything one may do for its own sake, where one is standing. `off` says why not just now. */
export interface Pastime { label: string; off?: string | null; do(): void }

export function thisWorld(L: HomeLayer): HTMLElement {
  const { c, body, life } = L, C = L.culture, { sum, known } = belonging(c, body), d = body.def, home = life.home, all = rollOf(body).all ?? [], at = home && all.find((s) => s.id === home.s), shut = () => c.sheet.close(), go = (fn: () => void) => { shut(); fn(); };
  const btn = (label: string, fn: () => void, off?: string | null, main = false) => { const b = el('button', main ? 'primary' : '', label); if (off) { b.disabled = true; b.title = off; b.append(el('small', '', ` ${off}`)); } b.onclick = () => go(fn); return b; };
  const top = el('header', 'hm-top', el('h2', '', d.name), el('p', '', [C.home === d.name ? `The people here are ${C.all}.` : `The ${C.all} who live here call it ${C.home}.`, life.name ? `They call you ${life.name}.` : '', home && at ? `You live by ${at.name}.` : 'You have no house here yet.'].filter(Boolean).join(' '))), x = el('button', 'hm-x', 'Close'); x.onclick = shut; top.append(x);
  const S = L.album.all.filter((s) => s.w === L.key), last = S[S.length - 1]; if (last) void L.album.url(last.id).then((u) => { if (u) top.style.setProperty('--pic', `url(${u})`); });
  const left = el('div'), right = el('div'), body1 = el('div', 'hm-body', left, right), page = el('div', 'hm-page', top, body1), root = el('div', 'hm', page); ['--k1', '--k2', '--k3'].forEach((k, i) => root.style.setProperty(k, C.colours[i]!)); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', `This world: ${d.name}`);

  left.append(el('h3', '', 'Home'));
  if (home && at) {
    const ripe = L.ripe(), n = life.post.filter((p) => !p.read).length, food = Object.values(life.larder).reduce((a, b) => a + b, 0), say = [`${big(WORD[at.kind].one)} house by ${at.name}, with ${home.f.length} things in it.`, ripe ? `${ripe} of your beds ${ripe === 1 ? 'is' : 'are'} ready to pick.` : home.g.some(Boolean) ? 'The garden is coming on.' : 'The beds are empty.', food ? `There are ${food} things in the larder.` : '', n ? `${n} ${n === 1 ? 'letter is' : 'letters are'} waiting.` : ''].filter(Boolean).join(' ');
    left.append(el('p', '', say), el('div', 'hm-do', L.place?.mine1 && L.place.far < 60 ? null : btn('Go home', () => c.travel(spotKey(d.id, at.id), 'appear'), null, true)));
  } else { const s = L.nearest; left.append(el('p', '', s ? `There is a house to be had by ${s.name}, for ${L.ask(s) ? `${L.ask(s).toLocaleString('en')} credits` : 'nothing, since it is you'}. People who know you ask less.` : 'Every village, harbour and base has a house standing empty at its edge. People who know you ask less for it.'), ...(s && !(L.place && L.place.far < 90) ? [el('div', 'hm-do', btn(`Go to ${s.name}`, () => c.travel(spotKey(d.id, s.id), 'appear')))] : [])); }

  const fun = L.pastimes(); left.append(el('h3', '', 'An hour or two'), el('div', 'hm-do', ...fun.map((p) => btn(p.label, p.do, p.off))));
  const did = [life.sky.length ? `${life.sky.length} figures found in the sky` : '', L.fishKnown ? `${L.fishKnown} kinds of fish caught` : '', life.beasts.length ? `${life.beasts.length} animals known by their habits` : '', life.cooked.length ? `${life.cooked.length} of their dishes cooked` : '', life.won ? `${life.won} ${life.won === 1 ? 'game' : 'games'} of ${C.game.name} won` : '', life.skip ? `a stone skipped ${life.skip} times` : ''].filter(Boolean); if (did.length) left.append(el('p', '', `So far: ${did.join(', ')}.`));

  right.append(el('h3', '', 'You, here')); const next = riteNext(life.rites), due = riteDue(life.rites, sum), steps = el('div', 'hm-steps', ...RITES.map((r) => el('i', life.rites.includes(r.id) ? 'on' : ''))); steps.setAttribute('role', 'img'); steps.setAttribute('aria-label', `${life.rites.length} of ${RITES.length}`); right.append(steps);
  right.append(el('p', '', known ? `${known} ${known === 1 ? 'place knows' : 'places know'} you. ${life.rites.length >= 4 ? 'You are one of them, more or less.' : life.rites.length >= 2 ? 'You are not a stranger any more.' : 'They are getting used to you.'}` : 'Nobody here knows you yet.')); const ul = el('ul'); for (const r of RITES) if (life.rites.includes(r.id)) ul.append(el('li', '', r.title, el('small', '', r.after))); if (next) ul.append(el('li', 'off', due ? next.how : 'There is more, when they know you better', due ? null : el('small', '', 'Help out, buy what they make, sit down with somebody.'))); right.append(ul);

  const pals = Object.entries(life.pals).sort((a, b) => b[1][0] - a[1][0]).slice(0, 6); right.append(el('h3', '', 'Friends')); right.append(pals.length ? el('ul', '', ...pals.map(([k, p]) => { const A = ARCS[p[3]], s = all.find((q) => q.id === k.split(':')[0]), done = !!A && p[0] >= A.scenes.length; return el('li', '', p[2], el('small', '', `${s ? `${s.name}. ` : ''}${A ? big(done ? (p[4] || !A.heart ? A.end : 'is your friend') : A.about) : ''}`)); })) : el('p', '', 'Talk to people where they live. Some of them would like company.'));

  const f = feastSoon(c, body); right.append(el('h3', '', 'To come')); const soon = el('ul'); if (Number.isFinite(f)) soon.append(el('li', '', `${big(C.feast.name)}, ${f <= 0 ? 'tonight' : f < 1.2 ? 'tomorrow' : `in ${Math.round(f)} days`}`, el('small', '', C.feast.what))); for (const n of news(c, body).slice(0, 2)) soon.append(el('li', '', n.text)); right.append(soon);

  const un = all.filter((s) => !c.has(asSite(s), 'seen')), kinds = [...new Set(un.map((s) => s.kind))]; const rest = el('div', 'hm-wide', el('h3', '', 'Not seen yet'));
  rest.append(el('p', '', un.length ? `There is ${un.slice().sort((a, b) => a.seed - b.seed).slice(0, 5).map((s) => STEAD[s.kind].hint.toLowerCase()).filter((h, i, l) => l.indexOf(h) === i).join(', ')}, somewhere out there. ${un.length} ${un.length === 1 ? 'place' : 'places'} in all${kinds.length > 2 ? `, of ${kinds.length} sorts` : ''}.` : all.length ? 'You have been everywhere there is on this world. It looks different in the morning.' : 'Nobody has drawn the map yet.'));
  if (S.length) { const pics = el('div', 'hm-pics'); for (const s of [...S].reverse().slice(0, 12)) { const im = el('img'); im.alt = s.what; im.loading = 'lazy'; void L.album.url(s.id).then((u) => { if (u) im.src = u; }); const fig = el('figure', '', im, el('figcaption', '', s.what)), del = el('button', '', 'Remove'); del.onclick = () => { L.album.drop(s.id); fig.remove(); }; fig.append(del); pics.append(fig); } rest.append(el('h3', '', 'Your album'), pics); }
  body1.append(rest); return root;
}

/** What may be had for the house, by sort, and what it costs. */
export function shop(L: HomeLayer, H: HomePlace): HTMLElement {
  const { c } = L, x = el('button', '', 'Close'), page = el('div', 'hm-page hm-shop', el('header', '', el('h2', '', 'For the house'), el('span', '', `${Math.floor(c.deals.p.credits).toLocaleString('en')} credits`), x)), root = el('div', 'hm', page); x.onclick = () => c.sheet.close(); const n = H.mine1?.f.length ?? 0;
  const move = el('button', 'primary', 'Move things about'), paint = el('button', '', 'Paint the door another colour'); move.onclick = () => { c.sheet.close(); H.moving = true; c.say('Point at a thing and press E', 'Then point where it should go. Backspace sends it back for half its price.'); }; paint.onclick = () => { c.sheet.close(); const h = H.mine1; if (h) { h.door = ((h.door ?? 0) + 1) % H.P.door.length; c.keep(); L.rebuild(); } }; page.append(el('section', '', el('div', 'hm-do', move, paint)));
  const full = n >= 44; if (full) page.append(el('section', '', el('p', '', 'The house is full. Send something back to make room.')));
  for (const g of ['Rest', 'Company', 'Work', 'Light and green', 'Walls and floor'] as const) page.append(el('section', '', el('h3', '', g), el('div', 'hm-grid', ...PIECE_IDS.filter((k) => specOf(k).group === g && !specOf(k).gift).map((k: PieceId) => { const s = PIECES[k], b = el('button', '', el('b', '', k === 'instrument' ? big(H.culture.music) : s.name), el('em', '', String(s.cost)), el('span', '', s.what)); b.disabled = full || c.deals.p.credits < s.cost; if (b.disabled && !full) b.title = 'You cannot afford it'; b.onclick = () => { if (c.deals.p.credits < s.cost) return; c.deals.earn(-s.cost); c.audio.coin(); c.sheet.close(); H.take(k); c.say(`Your ${s.name.toLowerCase()}`, 'Point where it should go and press E. Backspace sends it back.'); }; return b; })))); return root;
}

export function letterbox(L: HomeLayer): HTMLElement {
  const { c, life } = L, x = el('button', '', 'Close'), page = el('div', 'hm-page hm-post', el('header', '', el('h2', '', 'Your letters'), x)), root = el('div', 'hm', page); x.onclick = () => c.sheet.close();
  if (!life.post.length) page.append(el('article', '', el('p', '', 'Nothing today. There is a very small spider, who seems to be doing well.'))); for (const p of [...life.post].reverse()) { page.append(el('article', p.read ? 'old' : '', el('p', '', p.text), el('b', '', p.from))); p.read = 1; } c.keep(); return root;
}
