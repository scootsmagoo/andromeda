import type { Strange } from '../kit';
import { Gut } from './inside';
import { Animal } from './outside';

/** The Long Animal. Places are not alive, except this one. */
const place: Strange = { outside: (c, at) => new Animal(c, at), realm: (c) => new Gut(c) };
export default place;
