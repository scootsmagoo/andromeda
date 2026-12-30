import { build } from '../cityforms';
import type { CivicForm } from './index';

export const hub: CivicForm = { build: (o, r, T) => build(o, r, T) };
