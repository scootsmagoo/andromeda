import './weather.css';
import { el } from './dom';

/** A line over the small map, and only while there is something to know: what is coming, from where, and what to do about it. */
const CLOUD = 'M7 17a4 4 0 0 1 .5-8A6 6 0 0 1 19 10.5 3.3 3.3 0 0 1 18.5 17Z';
const ICON = { rain: `${CLOUD}M9 20l-1 2M13 20l-1 2M17 20l-1 2`, bolt: `${CLOUD}M13 12l-3 5h4l-3 5`, snow: `${CLOUD}M9 21h.01M13 21h.01M17 21h.01`, wind: 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5', star: 'M20 4l-9 9M11 9l-1 4 4-1M4 20h.01M7 6h.01M19 16h.01M14 20h.01', bow: 'M3 18a9 9 0 0 1 18 0M7 18a5 5 0 0 1 10 0' } as const;
export type WeatherIcon = keyof typeof ICON;
export class WeatherChip {
  readonly root = el('div', 'wx'); private path: SVGPathElement; private b = el('b'); private s = el('span'); private was = '';
  constructor() { const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); g.setAttribute('viewBox', '0 0 24 24'); g.setAttribute('aria-hidden', 'true'); this.path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); g.append(this.path); this.root.append(g, this.b, this.s); this.root.setAttribute('role', 'status'); document.querySelector('.hud')?.append(this.root); }
  show(v: { icon: WeatherIcon; title: string; sub: string; bad: boolean } | null) { const k = v ? `${v.icon}|${v.title}|${v.sub}|${v.bad}` : ''; if (k === this.was) return; this.was = k; this.root.classList.toggle('on', !!v); if (!v) return; this.root.classList.toggle('bad', v.bad); this.path.setAttribute('d', ICON[v.icon]); this.b.textContent = v.title; this.s.textContent = v.sub; }
  dispose() { this.root.remove(); }
}

export interface AlmanacView { title: string; season: string; days: { when: string; name: string; note: string; bad: boolean }[]; sky: string; sorts: { name: string; what: string; seen: boolean }[] }
/** The page that hangs at a weather post. */
export function almanac(v: AlmanacView, shut: () => void): HTMLElement {
  const close = el('button', '', 'Close'); close.onclick = shut; const list = el('ol', '', ...v.days.map((d) => el('li', d.bad ? 'bad' : '', el('span', '', d.when), el('b', '', d.name), el('span', '', d.note))));
  const page = el('div', 'almanac', el('div', '', el('h2', '', v.title), el('p', '', v.season), el('h3', '', 'The next two days, here'), v.days.length ? list : el('p', '', 'Fine weather, as far as anybody can see.'), v.sky && el('p', '', v.sky), el('h3', '', 'What this world gets'), el('ul', '', ...v.sorts.map((s) => el('li', s.seen ? '' : 'new', el('b', '', s.name), s.seen ? s.what : 'You have not seen this one yet.'))), close)); page.setAttribute('role', 'dialog'); page.setAttribute('aria-label', v.title); queueMicrotask(() => close.focus()); return page;
}
