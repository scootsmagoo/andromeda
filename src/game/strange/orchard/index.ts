import type { Strange } from '../kit';
import { Whole } from './outside';
import { Orchard } from './realm';

const place: Strange = { outside: (c, at) => new Whole(c, at), realm: (c) => new Orchard(c) };
export default place;
