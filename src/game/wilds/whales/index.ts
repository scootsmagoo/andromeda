import * as THREE from 'three';
import { Pod, Whale, makeForms } from '../../../render/wilds/whales-body';
import { Course, Plankton } from '../../../render/wilds/whales-road';
import type { WildCtx, Wonder } from '../kit';
const V = () => new THREE.Vector3();
class Herd implements Wonder {
  ready = false; pod!: Pod; road!: Plankton; course: Course; s = 0;
  constructor(readonly c: WildCtx) { this.course = new Course(c.spot.seed); }
  update(dt: number, c: WildCtx) {
    if (!makeForms()) return;
    if (!this.ready) { this.pod = new Pod(c.world, 10, 3); this.road = new Plankton(c.world, this.course); this.pod.school(900); this.ready = true; const sizes = [620, 540, 1150, 460, 160, 130]; sizes.forEach((l, i) => { const w = this.pod.add(new Whale(l, l < 200 ? 1.2 : 1, l < 200 ? 1.4 : 1)); w.mood.glow = 0.7; w.mood.hue = (i * 0.37) % 1; w.mood.scar = l > 1000 ? 1 : 0.15; w.mood.garden = l < 200 ? 0 : 1; const p = this.course.at(i * 500, V()).add(c.at).add(V().set(((i % 3) - 1) * 700, ((i % 2) - 0.5) * 500, 0)); w.put(p, this.course.way(i * 500, V())); w.agile = l < 200 ? 0.6 : 0.85; w.look = c.cam; }); }
    const cam = c.cam;
    this.pod.whales.forEach((w) => { const s = this.course.near(V().copy(w.pos).sub(c.at)); w.toward(this.course.at(s + 2500, V()).add(c.at)); w.pace = 110; w.step(dt, c.time); });
    this.pod.flush(cam, c.time); this.road.update(c.at, cam, V(), c.time);
  }
  dispose() { if (this.ready) { this.pod.dispose(); this.road.dispose(); } }
}
export default (c: WildCtx) => new Herd(c);
