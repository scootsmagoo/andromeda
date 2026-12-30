import type { Quality } from '../render/pipeline';

/**
 * When the graphics driver gives up, everything on the card is gone and the page is left holding a black rectangle. The game has been saved by then,
 * so the page starts itself again, with a lighter picture for as long as this tab is open. If that does not hold either, it stops and says what to try:
 * a page that restarts itself for ever helps nobody.
 */
interface Mark { n: number; at: number; quality: Quality }
const KEY = 'andromeda.rescue', SOON = 5 * 60_000;
export const readMark = (raw: string | null): Mark | null => {
  try { const m = JSON.parse(raw ?? 'null') as Partial<Mark> | null; return m && Number.isFinite(m.n) && Number.isFinite(m.at) && (m.quality === 'low' || m.quality === 'medium') ? (m as Mark) : null; } catch { return null; }
};
/** What to do about a loss at `now`: how to mark it, and whether to start again without asking. */
export const afterLoss = (old: Mark | null, quality: Quality, now: number): { mark: Mark; again: boolean } => {
  const n = old && now - old.at < SOON ? old.n + 1 : 1;
  return { mark: { n, at: now, quality: quality === 'high' ? 'medium' : 'low' }, again: n < 3 };
};
const store = () => { try { return sessionStorage; } catch { return null; } };

/** The lighter picture this tab is to make do with, if the driver has given up in it before. */
export const lighter = (): Quality | null => readMark(store()?.getItem(KEY) ?? null)?.quality ?? null;
/** The player has chosen for themselves. */
export const forget = () => { try { store()?.removeItem(KEY); } catch { /* Nothing to forget, then. */ } };

/** Watches the canvas. `save` is called once, `say` with what to tell the player. True from `gone` once it is over. */
export function watchCard(canvas: HTMLCanvasElement, quality: Quality, save: () => void, say: (why: string) => void) {
  const state = { gone: false };
  canvas.addEventListener('webglcontextlost', () => {
    if (state.gone) return; state.gone = true;
    let kept = true; try { save(); } catch (e) { console.error(e); kept = false; }
    const { mark, again } = afterLoss(readMark(store()?.getItem(KEY) ?? null), quality, Date.now()), safe = kept ? 'Your game is saved.' : 'You will go on from your last save.';
    try { store()?.setItem(KEY, JSON.stringify(mark)); } catch { /* It will start again as it was. */ }
    if (again) { say(`The graphics driver stopped responding. ${safe} Restarting with ${mark.quality} graphics.`); setTimeout(() => location.reload(), 3500); }
    else say(`The graphics driver has stopped responding ${mark.n} times in a few minutes. ${safe} Close other tabs and programs that use the graphics card, update its driver, then reload this page.`);
  });
  return state;
}
