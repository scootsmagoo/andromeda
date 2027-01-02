import type { PlanetBody } from '../../../render/planet';
import type { WardKit } from '../kit';
import type { Ctx, Layer } from '../../field';
import { airOf, onScreens } from './air';
import { Fans } from './fans';
import { Lot } from './lot';
import { Mast } from './mast';
import { Press } from './press';
import { Studio } from './studio';
import { Wireless } from './wireless';

/** What goes out over the whole of the planet, wherever one is: the picture on the screens and the sound in the car. */
class Ether implements Layer {
  private off: () => void; private radio: Wireless; private wait = 0;
  constructor(private body: PlanetBody, c: Ctx) { this.off = onScreens(airOf(c)); this.radio = new Wireless(c.audio); }
  update(dt: number, c: Ctx) {
    const A = airOf(c), s = A.s; if ((this.wait -= dt) < 0) { this.wait = 2; if (s.s && s.st < A.clock) { s.s = 0; c.keep(); if (!A.mast && A.mood !== 'free') c.say('The transmitter is his again', 'The programme goes on as if nothing had happened'); } }
    const high = c.near.length() - this.body.def.radius, driving = !c.room && (!!c.riding || (!c.feet && high < 3200)); this.radio.update(dt, c.radio && driving ? 0.5 : 0, A, c, !c.talk.isOpen);
  }
  dispose() { this.off(); this.radio.dispose(); }
}
/** The Voice: where everything is made that is seen or heard on Venar Prime. */
const kit: WardKit = { plots: { studio: (s, b, c) => new Studio(s, b, c), mast: (s, b, c) => new Mast(s, b, c), fanshq: (s, b, c) => new Fans(s, b, c), press: (s, b, c) => new Press(s, b, c), lot: (s, b, c) => new Lot(s, b, c) }, layer: (b, c) => new Ether(b, c) };
export default kit;
