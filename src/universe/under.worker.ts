import { finish } from './hollow';
import { buffers, dig } from './underdig';
import type { Sort } from './underland';

/** Digs a country while somebody is still on the way to it. */
self.onmessage = (e: MessageEvent<{ sort: Sort; seed: number }>) => { const d = finish(dig(e.data.sort, e.data.seed)); (self as unknown as Worker).postMessage(d, buffers(d)); };
