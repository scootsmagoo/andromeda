import { SteadPlace, asSite, type SteadMaker } from '../kit';
import { delveOf, planFloor, type Sort } from '../../../universe/delveplan';
import { FloorKit } from '../../../render/steads/delvefloor';
import { DelveRoom } from './room';
export class DelvePlace extends SteadPlace {
  tick(_dt: number) {}
  kit: FloorKit | null = null;
  dive(n: number, sort: Sort) { const c = this.c; c.leave(); this.kit?.dispose(); const t = performance.now(), f = planFloor(delveOf(this.stead.seed, this.stead.tier, sort), n), t1 = performance.now(), k = this.kit = new FloorKit(c.world, f); k.rush(); const t2 = performance.now(); const r = new DelveRoom(c, k); c.enter(r, asSite(this.stead)); return [f.delve.floors, Math.round(t1 - t), Math.round(t2 - t1)]; }
}
const make: SteadMaker = (s, b, c) => new DelvePlace(s, b, c);
export default make;
