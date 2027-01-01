import type { Ctx } from '../../field';
import { accountOf } from './account';
import { SharesPage } from './page';
/** The page of shares on the player's own desk, wherever they are. */
export default (c: Ctx): HTMLElement => new SharesPage(accountOf(c), { bare: true, blip: (ok) => (ok ? c.audio.blip() : c.audio.deny()) }).el;
