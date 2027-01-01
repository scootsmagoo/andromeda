import type { Make } from './den';
import velvet from './velvet';
import hat from './cabaret';
import light from './lateshift';
import hour from './hotel';
import pawn from './pawn';
import mask from './parlour';
import cards from './cellar';
/** The seven rooms of the ward. */
export const ROOMS: Record<'velvet' | 'hat' | 'light' | 'hour' | 'pawn' | 'mask' | 'cards', Make> = { velvet, hat, light, hour, pawn, mask, cards };
