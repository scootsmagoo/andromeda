import './front.css';
import type { War } from '../game/war';
import { LETTERS } from '../universe/siege';
import { FACTIONS } from '../universe/civ';
import { el } from './dom';

/** Along the top while a battle for a town is on and near: how much each side has left, and whose the crossings are. The player's side is on the left. */
export class FrontView {
  readonly root = el('div', 'front');
  private names = [el('span', 'front-name'), el('span', 'front-name')]; private bars = [el('div', 'front-bar', el('i')), el('div', 'front-bar right', el('i'))];
  private row = el('div', 'front-pts'); private pts: HTMLElement[] = []; private was = '';
  constructor(parent: HTMLElement, private war: War) {
    this.root.append(this.names[0]!, this.row, this.names[1]!, ...this.bars); this.root.hidden = true; this.root.setAttribute('role', 'status'); parent.append(this.root);
    this.bars.forEach((b, i) => { b.style.gridColumn = i ? '3' : '1'; });
  }
  update(on: boolean) {
    const B = this.war.live, show = on && !!B && !!this.war.near?.active && B.siege.over === null; if (this.root.hidden === show) this.root.hidden = !show; if (!show || !B) { this.was = ''; return; }
    const S = B.siege, me = B.side ?? 0, them = me ? 0 : 1, sides = [me, them] as const, goal = B.side === null ? -1 : S.goal(me), state = `${B.at.front.id}${B.side}${sides.map((s) => Math.ceil(S.left[s]))}${S.points.map((p) => `${p.owner}${Math.round(p.hold * 20)}${p.hot}`)}${goal}`;
    if (state === this.was) return; this.was = state;
    if (this.pts.length !== S.n) { this.pts = S.points.map((_, i) => el('s', '', el('span', '', LETTERS[i]!))); this.row.replaceChildren(...this.pts); }
    // Read from the player's end, whichever that is.
    this.row.style.flexDirection = me ? 'row' : 'row-reverse';
    sides.forEach((s, i) => { const f = FACTIONS[s ? B.at.comes : B.at.holds]!, left = Math.ceil(S.left[s]); this.names[i]!.replaceChildren(el('b', '', f.short), ` ${left}%`); this.names[i]!.style.setProperty('--css', f.css); this.bars[i]!.style.setProperty('--css', f.css); this.bars[i]!.style.setProperty('--k', `${S.left[s] / 100}`); });
    this.pts.forEach((p, i) => { const q = S.points[i]!, f = FACTIONS[q.hold > 0 ? B.at.comes : B.at.holds]!; p.style.setProperty('--css', f.css); p.style.setProperty('--k', `${Math.abs(q.hold)}`); p.className = `${q.hot && Math.abs(q.hold) < 0.98 ? 'hot' : ''}${i === goal ? ' aim' : ''}`; });
    this.root.setAttribute('aria-label', `Your side ${Math.ceil(S.left[me])} percent, the other ${Math.ceil(S.left[them])} percent. You hold ${S.held(me)} of ${S.n} crossings.`);
  }
  dispose() { this.root.remove(); }
}
