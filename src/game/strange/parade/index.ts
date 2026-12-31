import type { Strange } from '../kit';
import { Ground } from './outside';
import { Parade } from './realm';

const place: Strange = { outside: (c, at) => new Ground(c, at), realm: (c) => new Parade(c) };
export default place;
