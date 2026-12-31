import type { Strange } from '../kit';
import { Adrift } from './outside';
import { Kitchen } from './realm';

/** Somebody's kitchen, mislaid. The rule it breaks is size: you are as tall as your own thumb. */
const place: Strange = { outside: (c, at) => new Adrift(c, at), realm: (c) => new Kitchen(c) };
export default place;
