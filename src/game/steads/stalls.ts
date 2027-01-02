import type { PlanetBody } from '../../render/planet';
import type { Home } from '../../universe/economy';
import type { Stead } from '../../universe/steads';
import { MarketPage } from '../../ui/market';
import type { Ctx } from '../field';
import { Trade, economyOf, keyOf, tracksOf } from './economy';

/** Puts up the counter of one place. `market.ts` beside this is what others call. */
function open(c: Ctx, b: PlanetBody, pick: (homes: readonly Home[]) => Home | undefined) {
  const E = economyOf(b, true), h = E && pick(E.homes); if (!E || !h) return c.say('There is no market here', 'The stalls are in towns, villages, harbours and moon bases.'); if (c.talk.isOpen) c.talk.close();
  let page: MarketPage; const T = new Trade(c, b, E, h, (t) => page.told(t)), R = tracksOf(b)!, D = b.terrain!;
  page = new MarketPage(T, { tracks: R.list, work: (ms) => { R.work(ms); return R.done; }, height: (x, y, z) => D.height(x, y, z), close: () => c.sheet.close(), go: (to) => { c.sheet.close(); c.travel(keyOf(b, to), 'appear'); } });
  c.sheet.open(page.el, () => { page.dispose(); c.keep(); }); c.audio.blip();
}
export const atStead = (c: Ctx, s: Stead, b: PlanetBody) => open(c, b, (l) => l.find((h) => h.id === s.id));
export const atCity = (c: Ctx, city: number, b: PlanetBody) => open(c, b, (l) => l.find((h) => h.id === `c${city}`));
