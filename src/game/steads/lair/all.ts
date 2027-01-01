import type { GiantId } from '../../../universe/lair';
import type { Giant } from './giant';
import type { Lair } from './place';
import { Walker } from './walker';
export const GIANT: Record<GiantId, new (P: Lair) => Giant> = { walker: Walker, moth: Walker, swimmer: Walker, tenant: Walker, sitter: Walker, mother: Walker, grasper: Walker, singer: Walker, stoker: Walker, sleeper: Walker };
