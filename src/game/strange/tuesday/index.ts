import type { Strange } from '../kit';
import { Merriweather } from './realm';
import { Halcyon } from './outside';

const place: Strange = { outside: (c, at) => new Halcyon(c, at), realm: (c) => new Merriweather(c) };
export default place;
