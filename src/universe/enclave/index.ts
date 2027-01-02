import type { Rng } from '../../core/rng';
import type { Block } from '../cityvol';
import type { Taste } from '../cityforms';
import type { PeopleId } from '../peoples';
import type { Plan } from '../streetplan';
import type { Enclave } from '../zoning';
import { ithiri } from './ithiri';
import { korrum } from './korrum';
import { kyth } from './kyth';
import { nuumi } from './nuumi';
import { tessar } from './tessar';
import { thessil } from './thessil';
import { unowned } from './unowned';
import { veshi } from './veshi';

/** How a people fills its own quarter. `T.H` is what the town would have built to; quarters are low, so a form picks its own. */
export interface EnclaveForm {
  /** An ordinary block: buildings, as prisms. */ block(o: Block, rng: Rng, T: Taste, e: Enclave): void;
  /** The middle of the quarter: market, shrine, hearth, pool. */ heart(o: Block, rng: Rng, T: Taste, e: Enclave): void;
  /** Their half of the gates over the streets that leave the quarter. Asked of parks and public buildings inside it too, so that no gate has one leg. */ gate(p: Plan, e: Enclave): void;
  /** What stands about in the streets and yards of either, after the usual kerb things: `p.try('x:...')`, drawn by render/fits/. */ fit?(p: Plan, e: Enclave, heart: boolean): void;
}
export const FORMS: Record<PeopleId, EnclaveForm> = { veshi, korrum, ithiri, tessar, nuumi, thessil, kyth, unowned };
