import type { SteadMaker } from '../kit';
import { VillageGround } from './place';
class Village extends VillageGround { protected settle() {} tick(dt: number) { this.around(dt); this.beasts?.update(dt, this.t, this.me, 0, this.far < 150); } }
const make: SteadMaker = (s, b, c) => new Village(s, b, c);
export default make;
