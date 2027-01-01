import * as THREE from 'three';
import type { PlanetBody } from '../../../../render/planet';
import { Kit } from '../../../../render/stationkit';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import { openMaterial } from '../../../../render/openkit';
import { Seat } from '../../../../render/seat';
import { hullUniforms, livery } from '../../../../render/stationkit';
import type { WorldLayer } from '../../kit';
import { worldKey } from '../../regard';

/** The map out of an old captain's coat: which world, whose, and where the cross is. One at a time. */
export interface CapMap { w: string; from: string; port: string; who: string; name: string; to: string; km: number; dir: [number, number, number]; got: boolean; end: boolean }
const fine = (m: unknown): m is CapMap => { const q = m as CapMap | undefined; return !!q && typeof q === 'object' && typeof q.w === 'string' && typeof q.from === 'string' && Array.isArray(q.dir) && q.dir.length === 3 && q.dir.every((x) => Number.isFinite(x)) && Math.hypot(...q.dir) > 0.5; };
export const capBag = (c: Ctx): CapMap | null => { const b = c.bag<{ m?: CapMap }>('capmap', () => ({})); return fine(b.m) ? b.m : null; };
export const lay = (c: Ctx, m: CapMap) => { c.bag<{ m?: CapMap }>('capmap', () => ({})).m = m; c.keep(); };

/** The cairn, and what is under it. */
class Cross implements Layer {
  private mesh: THREE.Mesh | null = null; private bin: { dispose(): void }[] = []; private at = new THREE.Vector3(); private d = 1e9; private for = '';
  constructor(private body: PlanetBody, private c: Ctx) {}
  private get map() { const m = capBag(this.c); return m && m.w === worldKey(this.c, this.body) && !m.end ? m : null; }
  private drop() { this.mesh?.removeFromParent(); this.mesh = null; for (const b of this.bin) b.dispose(); this.bin = []; }
  update(_dt: number, c: Ctx) {
    this.c = c; const m = this.map; if (!m) { if (this.mesh) this.drop(); this.d = 1e9; return; } if (this.for !== m.dir.join()) { this.for = m.dir.join(); this.drop(); const d = new THREE.Vector3(...m.dir).normalize(); this.at.copy(d).multiplyScalar(this.body.def.radius + this.body.heightAt(d)); }
    this.d = this.at.distanceTo(c.near); if (!this.mesh && this.d < 400 && c.near.length() < this.body.def.radius + 9e3) this.build(); else if (this.mesh && this.d > 700) this.drop(); if (this.mesh) this.mesh.visible = !c.room;
  }
  private build() {
    const d = this.at.clone().normalize(), h = this.at.length() - this.body.def.radius, seat = new Seat(this.body, d, h, 0.4), k = new Kit(), u = hullUniforms(this.c.world.tex.detail, livery(null), null), mat = openMaterial(this.body.lit, u, { value: new THREE.Vector4(0.3, 0.3, 0.3, 0.1) }), g = (x: number, z: number) => seat.ground(x, z);
    for (let i = 0; i < 17; i++) { const r = i < 9 ? 0.62 : i < 14 ? 0.36 : 0.1, a = i * 2.4, x = Math.cos(a) * r, z = Math.sin(a) * r, y = g(x, z) + (i < 9 ? 0.08 : i < 14 ? 0.3 : 0.5 + (i - 14) * 0.11), s = i < 14 ? 0.24 : 0.17; k.mat([0.2 + (i % 3) * 0.03, 0.19, 0.175], 0, i).ball(x, y, z, s, 7, s * 0.62); } k.mat([0.2, 0.13, 0.07], 0).rod([0, 0.4, 0], [0.06, 1.7, 0], 0.03, 6); k.mat([0.5, 0.07, 0.05], 0); for (const [a, b] of [[-1, 1], [1, -1]] as const) k.bar([a * 0.24, 1.15, 0.05], [b * 0.24, 1.6, 0.05], 0.05, 0.03);
    const geo = k.build(); this.mesh = new THREE.Mesh(geo, mat); this.mesh.position.copy(seat.origin); this.mesh.quaternion.copy(seat.quat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.body.group.add(this.mesh); this.bin.push(geo, mat);
  }
  acts(feet: THREE.Vector3): Act[] {
    const m = this.map; if (!m || m.got || this.d > 30 || this.at.distanceTo(feet) > 6) return []; const c = this.c;
    return [{ key: 'capmap', pos: this.at, reach: 2.8, label: 'Dig under the cairn', hold: 3.2, do: () => { m.got = true; c.keep(); c.audio.discover(); c.pack.add('gold', 1); c.pack.add('pearl', 1); c.read('A tin, and a letter in it', `Wren,\n\nThey say the sea has you, and I have looked at the sea every day since, and it will not say. I had the watch. I said there was no need for a line, the wind had dropped. You laughed and went forward without one because I said so.\n\nI am putting your ring here because you liked this place, and because I cannot keep it in the house. If somebody finds it they can have the money. The ring should go back in the ground.\n\nI have not told anybody. I tell them it was the wind.\n\nI am sorry. I will come back every year as long as I have legs.`); c.say('You put the ring back', `${m.who} is on the bench at ${m.port}.`); } }];
  }
  sights(feet: THREE.Vector3): Sight[] { const m = this.map; if (!m || m.got) return []; const d = this.at.distanceTo(feet); return d < 4 || d > 60e3 ? [] : [{ key: 'capmap', pos: this.at.clone().addScaledVector(this.at.clone().normalize(), 2.4 + d * 0.012), label: 'The cross on the map', sub: d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1e3).toFixed(1)} km`, job: true, edge: d < 3000 }]; }
  goal() { const m = this.map; if (!m || (this.d > 2500 && !m.got)) return null; return m.got ? null : { title: 'The captain’s map', step: this.d < 12 ? 'Dig under the cairn' : 'Find the cairn with the red cross' }; }
  dispose() { this.drop(); }
}
export default { suits: (d) => !!d.ocean, make: (b, c) => new Cross(b, c) } satisfies WorldLayer;
