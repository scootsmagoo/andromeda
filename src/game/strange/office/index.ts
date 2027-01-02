import type { Strange } from '../kit';
import { Whirl } from './outside';
import { Office } from './realm';

const place: Strange = { outside: (c, at) => new Whirl(c, at), realm: (c) => new Office(c) };
export default place;
