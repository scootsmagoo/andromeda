import './warpage.css';
import { FACTIONS } from '../universe/civ';
import { RANKS, lines, rankFor, until } from '../universe/war';
import { clockText } from '../game/doom';
import { theirs, type Clash, type War } from '../game/war';
import type { Vec3 } from '../core/math';
import { el } from './dom';
import type { Bits } from './packpage';
import { warMap } from './realm';

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export interface WarHooks { war: War; here(): Vec3; /** Off to a battle: into the town it is about. */ go(c: Clash, how: 'appear' | 'warp'): void; grounded(): string | null; clock(): number }
let disc: { key: string; cv: HTMLCanvasElement } | null = null;

/** The war, all of it: where it is being fought, who is winning, and the player's place in it. */
export function warPage(H: WarHooks, b: Bits): HTMLElement[] {
  const W = H.war, w = W.w, now = H.clock(), dot = (id: number) => { const i = el('i', 'desk-dot'); i.style.background = FACTIONS[id]!.css; return i; }, stuck = H.grounded(), list = W.clashes;
  const fight = (c: Clash) => {
    const { holds, comes, city, front } = c.at, mine = w.side === holds || w.side === comes, live = W.live?.at.front.id === front.id && W.live.siege.over === null, on = live && W.near?.active;
    return el('li', live ? 'on' : '', dot(comes), el('div', 'grow', el('b', '', city.name), mine ? el('em', '', 'Your side is in it') : '', el('span', '', `${cap(theirs(comes))} ${comes === 4 ? 'are' : 'is'} attacking ${theirs(holds)}. ${c.ly ? `${c.star.name}, ${c.ly < 100 ? c.ly.toFixed(1) : Math.round(c.ly).toLocaleString('en-US')} light years` : 'In this system'}. ${live ? 'Being fought now' : `Ends in ${clockText(until(front))}`}.`)),
      el('span', 'num', ['', 'Small', 'Large', 'Huge'][front.size]), on ? el('span', 'num', 'You are here') : el('span', 'desk-ways', b.act('Appear there', () => H.go(c, 'appear'), stuck, 'primary'), b.act('Warp there', () => H.go(c, 'warp'), stuck, 'primary')));
  };
  // Service, or who would have you.
  const card = () => {
    if (w.side === null) return [el('p', 'desk-tip', 'Serve one side to earn a rank. Each rank gives you more help to call for in a battle. You can fight without enlisting, for less pay.'), el('ul', 'desk-list', ...FACTIONS.map((f) => { const m = w.merit[f.id] ?? 0; return el('li', '', dot(f.id), el('div', 'grow', el('b', '', f.name), m ? el('em', '', `${m} merit, enough for ${RANKS[rankFor(m)]!.name}`) : '', el('span', '', f.blurb)), b.act('Enlist', () => { W.enlist(f.id); b.tell(`You have enlisted with ${theirs(f.id)}`, `Your rank is ${RANKS[rankFor(m)]!.name}`); }, null, 'primary')); }))];
    const f = FACTIONS[w.side]!, m = w.merit[w.side] ?? 0, r = rankFor(m), next = RANKS[r + 1], bar = el('i'); bar.style.width = `${next ? (100 * (m - RANKS[r]!.at)) / (next.at - RANKS[r]!.at) : 100}%`; bar.style.background = f.css;
    return [el('div', 'desk-big war-card', el('b', '', `${RANKS[r]!.name}, ${f.name}`), el('div', 'war-bar', bar), el('p', '', next ? `${m} merit. ${next.name} at ${next.at}.` : `${m} merit. There is no higher rank.`),
      el('footer', '', el('label', '', `${w.won} won, ${w.lost} lost`), b.act('Leave the service', () => { W.enlist(null); b.tell('You have left', 'Your merit is kept, in case you come back'); }))),
    el('ol', 'war-ranks', ...RANKS.map((q, i) => el('li', i === r ? 'on' : i < r ? 'had' : '', el('b', '', q.name), el('span', '', q.gives), el('small', '', i <= r ? '' : `${q.at} merit`))))];
  };
  const here = H.here(), key = `${Math.round(now / 600)}.${here}.${list.map((c) => c.star.seed)}.${JSON.stringify(w.push)}`; if (disc?.key !== key) disc = { key, cv: warMap(680, 80_000, here, list.map((c) => c.star.pos)) };
  disc.cv.setAttribute('role', 'img'); disc.cv.setAttribute('aria-label', 'Map of who holds the galaxy. Striped space is being fought over.');
  const moved = lines(now).filter((l) => l.ly > 40).slice(0, 5);
  const ago = (t: number) => { const s = Math.max(0, now - t); return s < 90 ? 'Just now' : s < 3600 ? `${Math.round(s / 60)} minutes ago` : s < 7200 ? 'An hour ago' : `${Math.round(s / 3600)} hours ago`; };
  return [el('div', 'war', el('div', 'war-main',
    el('h3', '', 'Battles you can join'),
    list.length ? el('ul', 'desk-list', ...list.map(fight)) : el('p', 'desk-empty', W.looking ? 'Looking for battles.' : 'There are no battles within reach.'),
    el('h3', '', w.side === null ? 'Enlist' : 'Your service'), ...card()),
  el('aside', 'war-side', disc.cv,
    el('div', 'war-key', ...FACTIONS.map((f) => el('span', '', dot(f.id), f.short))), el('p', 'desk-tip', 'Stripes are fought over. The ring is you, and red dots are battles.'),
    el('h3', '', 'Who is winning'), ...(moved.length ? moved.map((l) => el('p', 'war-line', dot(l.a), `${cap(theirs(l.a))} ${l.a === 4 ? 'have' : 'has'} pushed ${Math.round(l.ly).toLocaleString('en-US')} light years into ${FACTIONS[l.b]!.short} space`)) : [el('p', 'desk-empty', 'Nobody has gained anything yet.')]),
    el('h3', '', 'News'), ...(w.news.length ? w.news.slice(0, 8).map((n) => el('p', 'war-line', dot(n.side), el('span', '', n.text, el('small', '', ago(n.at))))) : [el('p', 'desk-empty', 'No battles have been decided near you yet.')])))];
}
