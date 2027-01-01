import * as THREE from 'three';
import { saturate, smoothstep } from '../../../../core/math';
import { Odd } from '../../../../render/life-plans';
import type { PlanetBody } from '../../../../render/planet';
import type { PlanetDef } from '../../../../universe/types';
import type { Act, Ctx, Layer } from '../../../field';
import type { WorldLayer } from '../../kit';
import { Cries, EVERY } from './voice';

/** What goes with the animals of src/render/life-plans besides the drawing of them: their calls and footfalls, the lamps some of them carry, and the few things one can do with one. */
type V3 = THREE.Vector3;
interface Lamp { pos: V3; rgb: [number, number, number]; reach: number }
interface Ears { falls: number; cries: number; next: number }
const LAMPS = 4, up = new THREE.Vector3();
class Oddities implements Layer {
  private cries: Cries; private ears = new WeakMap<object, Ears>(); private lamps: Lamp[] = []; private lit = 0; private c: Ctx; private gifts = new WeakSet<object>();
  constructor(private body: PlanetBody, c: Ctx) { this.c = c; this.cries = new Cries(c.audio); }
  update(_dt: number, c: Ctx) {
    this.c = c; const life = c.life; let used = 0; if (life) for (const s of life.everyone) {
      if (!(s instanceof Odd)) continue; const carries = s.kin.id === 'lanternwing';
      for (const { S, w, h } of s.heard) {
        let e = this.ears.get(w); if (!e) this.ears.set(w, (e = { falls: S.falls, cries: S.cries, next: c.time + 2 + 12 * S.ph })); const near = Math.pow(saturate(1 - w.d / (24 + 9 * Math.min(8, w.s))), 1.6);
        if (S.falls !== e.falls) { e.falls = S.falls; if (S.heavy > 0.05 && near > 0.05 && !w.fall) { c.audio.thump(near * Math.min(1, S.heavy * (0.5 + w.s * 0.12)), 3 + w.s); if (w.s * S.heavy > 4 && w.d < 26) { c.shake(0.05 * S.heavy * saturate(1 - w.d / 26)); life.dust(w.p, w.s * 0.12); } } }
        if (S.cries !== e.cries) { e.cries = S.cries; this.cries.cry(S.cry, near, w.s, S.ph); }
        const every = EVERY[s.kin.voice]; if (every && c.time > e.next && !w.fall) { const upset = h.mood === 'flee' || h.hot; if (e.next > c.time - 30 && S.mood !== 'asleep') this.cries.cry(s.kin.voice, near * 0.8, w.s, S.ph, upset ? 1 : 0); e.next = c.time + every * (0.6 + 0.9 * ((S.ph * 17.3 + c.time * 0.37) % 1)) * (upset ? 0.35 : 1) + h.list.length * 0.6; }
        // The nearest few light the grass they go over.
        if (carries && used < LAMPS && w.d < 45 && !w.fall && S.dark > 0.1) { const L = (this.lamps[used] ??= { pos: new THREE.Vector3(), rgb: [1, 0.7, 0.35], reach: 9 }), g = s.genes as { lamp: [number, number, number] }, k = 2.2 * S.dark * smoothstep(45, 32, w.d); s.spot(h, w, 11, [0, 0.55, 0.3], L.pos); L.rgb[0] = g.lamp[0] * k; L.rgb[1] = g.lamp[1] * k; L.rgb[2] = g.lamp[2] * k; L.reach = 10 + 3 * w.s; used++; }
      }
    }
    const A = this.body.lamps; if (used !== this.lit) { for (let i = 0; i < this.lamps.length; i++) { const L = this.lamps[i]!, at = A.indexOf(L); if (i < used && at < 0) A.push(L); else if (i >= used && at >= 0) A.splice(at, 1); } this.lit = used; }
  }
  acts(feet: V3): Act[] {
    const o: Act[] = [], life = this.c.life; if (!life) return o;
    for (const s of life.everyone) if (s instanceof Odd && (s.kin.id === 'sham' || s.kin.id === 'courtier')) for (const { S, w, h } of s.heard) {
      if (w.d > 9 || w.fall) continue; const t = life.time.value;
      if (s.kin.id === 'sham') { const k = S.kept as { run: number } | null, as = (s.genes as { as: number }).as; if (!k || t < k.run || w.d > 3.4 || as === 1) continue; o.push({ key: `sham${w.ph}`, pos: w.p.clone().addScaledVector(up.copy(w.p).normalize(), 0.3 * w.s), reach: 2.6, label: as === 2 ? 'Open the crate' : 'Turn over the stone', hold: 0.6, do: () => { k.run = t + 5; S.say('pop'); this.c.say(as === 2 ? 'That is not a crate' : 'That is not a stone', `${s.name}. It is as surprised as you are.`); } }); }
      else { const k = S.kept as { cock: boolean; x: number; z: number; a: number; gift?: number } | null; if (!k?.cock) continue; const at = w.p.clone().addScaledVector(h.e, k.x + Math.sin(k.a) * 1.3 - w.x).addScaledVector(h.n, k.z + Math.cos(k.a) * 1.3 - w.z); if (at.distanceTo(feet) > 4.5 || this.gifts.has(w)) continue; o.push({ key: `bower${w.ph}`, pos: at, reach: 2.8, label: 'Add something shiny to the display', hold: 1, do: () => { this.gifts.add(w); k.gift = t + 14; h.calm = Math.max(h.calm ?? 0, 25); S.say('reed'); this.c.say('You left a spent casing', 'He moves it two centimetres to the left. Then he dances.'); } }); }
    } return o;
  }
  dispose() { this.cries.dispose(); const A = this.body.lamps; for (const L of this.lamps) { const i = A.indexOf(L); if (i >= 0) A.splice(i, 1); } this.lamps = []; }
}
const layer: WorldLayer = { suits: (d: PlanetDef) => !!d.atmosphere, make: (body, c) => new Oddities(body, c) };
export default layer;
