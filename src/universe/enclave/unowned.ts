import { build } from '../cityforms';
import type { EnclaveForm } from './index';

export const unowned: EnclaveForm = { block: (o, r, T) => build(o, r, T), heart: (o, r, T) => build(o, r, T) };
