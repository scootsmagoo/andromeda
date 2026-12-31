import type { Strange } from '../kit';
import { Inside } from './inside';
import { Mirror } from './outside';

/** The Other Side. The rule it breaks: there is one of you. */
const place: Strange = { outside: (c, at) => new Mirror(c, at), realm: (c) => new Inside(c) };
export default place;
