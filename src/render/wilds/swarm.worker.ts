import { FIGURES, type FigureId } from './swarm-figures';
import { fill, queue, type Stand } from './swarm-sculpt';

/** Works out where everybody stands, out of the way of the game. `raw`: that has been done, and they have only to be put in order. */
self.onmessage = (e: MessageEvent<{ id: FigureId; many: number; seed: number; raw?: Stand }>) => {
  const { id, many, seed, raw } = e.data, s = raw ? queue(raw) : fill(FIGURES[id].mould(), many, seed);
  (self as unknown as Worker).postMessage({ id, A: s.A, B: s.B }, [s.A.buffer, s.B.buffer]);
};
