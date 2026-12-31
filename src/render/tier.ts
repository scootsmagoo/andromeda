import type { Quality } from './pipeline';

/**
 * Which picture a computer gets when nobody has chosen one. The name of the graphics card says most of it: an office machine without a card of its own
 * starts with a plain picture that moves, and anything that might be up to the full one gets the full one. What the name cannot say is learnt by playing:
 * how far the picture had to be coarsened last time, and whether even that was not enough.
 */
export type Tier = 'least' | Quality;
export type Graphics = 'auto' | Tier;
export const TIERS: readonly Tier[] = ['least', 'low', 'medium', 'high'];
export const TIER_NAMES: Record<Graphics, string> = { auto: 'Automatic', least: 'Very low', low: 'Low', medium: 'Medium', high: 'High' };

/** What the browser calls the graphics card. Some give a rough idea instead, and some nothing. */
export function cardName(gl: WebGL2RenderingContext): string {
  const x = gl.getExtension('WEBGL_debug_renderer_info');
  return String((x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
}

/** The tier a card starts at, by name. `threads` tells a big chip with graphics built in from a small one where the name does not. A name that says nothing gets the full picture. */
export function tierOf(name: string, threads = 8): Tier {
  const s = name.toLowerCase(), is = (r: RegExp) => r.test(s);
  // No graphics card at all, or none that the browser may use: the processor paints every dot.
  if (is(/swiftshader|llvmpipe|softpipe|basic render|software/)) return 'least';
  if (is(/apple/)) return 'medium';
  if (is(/nvidia|geforce|quadro|\brtx\b|\bgtx\b/)) {
    if (is(/\bnvs\b|\b(gt|gts|gtx|geforce) ?[2-6]\d\d(m|mx)?\b|quadro (k|fx)|\bion\b/)) return 'low';
    return is(/\bmx ?\d{3}\b|\bgt ?\d{3,4}m?\b|\b[789][1-4]0m\b/) ? 'low' : 'medium';
  }
  if (is(/intel/)) {
    if (is(/\barc\b.*\b[ab]\d{3}m?\b/)) return 'medium';
    return is(/\barc\b|\biris\b|\bxe\b/) ? 'low' : 'least';
  }
  if (is(/\bamd\b|radeon|\bati\b/)) {
    if (is(/strix.?halo|\b80[456]0s\b/)) return 'medium';
    if (is(/radeon hd|\br[2457] graphics|\bvega ?\d{1,2} (mobile )?graphics|\b\d{3}m\b|vega series|raven|renoir|cezanne|barcelo|lucienne|rembrandt|phoenix|picasso/)) return 'low';
    // "AMD Radeon Graphics" and no more: built into the processor, and the size of that is all there is to go by.
    return is(/radeon(\(tm\))? graphics/) && !is(/\b(rx|pro|vii|r9)\b/) && threads < 20 ? 'low' : 'medium';
  }
  if (is(/adreno|mali|powervr|videocore|vivante/)) return 'low';
  return 'medium';
}

/** What playing has taught: by card, how many tiers too high its name put it, and how many steps coarser than full the picture was last time. */
export interface Lesson { card: string; down: number; rung: number }
const KEY = 'andromeda.card';
export const readLesson = (raw: string | null, card: string): Lesson => {
  try { const l = JSON.parse(raw ?? 'null') as Partial<Lesson> | null; if (l && l.card === card && Number.isInteger(l.down) && Number.isInteger(l.rung)) return { card, down: Math.min(2, Math.max(0, l.down!)), rung: Math.max(0, l.rung!) }; } catch { /* Never learnt, then. */ }
  return { card, down: 0, rung: 0 };
};
export const lesson = (card: string): Lesson => { try { return readLesson(localStorage.getItem(KEY), card); } catch { return { card, down: 0, rung: 0 }; } };
export const learn = (l: Lesson) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* It will find out again. */ } };
/** The player is choosing for themselves, or wants it worked out afresh. */
export const unlearn = () => { try { localStorage.removeItem(KEY); } catch { /* Nothing learnt, nothing lost. */ } };
export const lower = (t: Tier, by: number): Tier => TIERS[Math.max(0, TIERS.indexOf(t) - by)]!;
/** The old setting had no "Automatic", and what everybody started with was "Medium": that alone does not say anybody chose it. */
export const graphicsOf = (raw: { graphics?: unknown; quality?: unknown }): Graphics => {
  const ok = (v: unknown): v is Graphics => typeof v === 'string' && Object.hasOwn(TIER_NAMES, v);
  return ok(raw.graphics) ? raw.graphics : raw.quality === 'low' || raw.quality === 'high' ? raw.quality : 'auto';
};

/**
 * Watches how the frames go over minutes, for the next time the game is opened. A tier is only given up after a good while in which the picture was as
 * coarse as it gets, or coarser made no difference, and it still would not move.
 */
export class Judge {
  private bad = 0; private secs = 0; private rungs = 0;
  /** `spent` is that there is nothing left to try. True once, when a lower tier would have been right. */
  feed(ms: number, avg: number, rung: number, spent: boolean): boolean {
    const s = ms / 1000; this.secs += s; this.rungs += rung * s;
    const was = this.bad;
    this.bad = Math.max(0, this.bad + (spent && avg > 36 ? s : -s * 0.25));
    return was < 90 && this.bad >= 90;
  }
  /** Where to start next time: a step finer than it was on average, and nothing at all to say about a short visit. */
  get rung(): number | null { return this.secs < 60 ? null : Math.max(0, Math.round(this.rungs / this.secs) - 1); }
}
