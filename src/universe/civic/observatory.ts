import { build } from '../cityforms';
import type { CivicForm } from './index';

export const observatory: { great: CivicForm; lesser: CivicForm } = { great: { build: (o, r, T) => build(o, r, T) }, lesser: { build: (o, r, T) => build(o, r, T) } };
