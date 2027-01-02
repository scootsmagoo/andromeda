import type { WardKit } from '../kit';
import { Floor, Lean, Lobby, Vault, Weights } from './places';
import { Street } from './street';

/** The Exchange: prices round every tower, the floor they are shouted on, the bank, and the people who keep the sums. */
const kit: WardKit = { plots: { floor: (s, b, c) => new Floor(s, b, c), vault: (s, b, c) => new Vault(s, b, c), lobby: (s, b, c) => new Lobby(s, b, c), weights: (s, b, c) => new Weights(s, b, c), lean: (s, b, c) => new Lean(s, b, c) }, layer: (b, c) => new Street(b, c) };
export default kit;
