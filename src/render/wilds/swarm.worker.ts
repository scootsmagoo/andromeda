import { FIGURES, type FigureId } from './swarm-figures';
import { fill } from './swarm-sculpt';

/** Works out where everybody stands, out of the way of the game. */
self.onmessage = (e: MessageEvent<{ id: FigureId; many: number; seed: number }>) => {
  const { id, many, seed } = e.data, s = fill(FIGURES[id].mould(), many, seed);
  (self as unknown as Worker).postMessage({ id, A: s.A, B: s.B }, [s.A.buffer, s.B.buffer]);
};
