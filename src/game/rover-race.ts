import * as THREE from 'three';
import type { PlanetBody } from '../render/planet';
import { GatePoles } from '../render/rover-fx';
import type { World } from '../render/world';
import { ITEM } from '../universe/items';
import { MEDAL, PRIZE, clockOf, course, medalFor, raced, type Course, type RoverSave } from '../universe/rover';
import type { Site } from '../universe/sites';
import type { Act, Ctx, Sight } from './field';

/** The old survey courses: which are near, their poles, and whoever is going round one against the clock. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();
/** How far off a course is laid out and taken up again, and noticed. */
const NEAR = 620, FAR = 1000;

export class Races {
  /** The course that is standing here, if there is one. */
  here: { c: Course; poles: GatePoles; at: V3[]; side: V3[]; post: V3 } | null = null;
  /** Under way: the next gate, since when, and how many have been passed. */
  run: { next: number; t: number; passed: number } | null = null;
  private asked = 0; private known = new Map<string, Course | null>(); private was = V(); private told = '';
  constructor(private world: World, private body: PlanetBody, private key: (s: string) => string) {}

  private lay(c: Course) {
    const R = this.body.def.radius, H = (d: V3) => this.body.heightAt(d), at = c.gates.map((g) => V().copy(g.dir).multiplyScalar(R + H(g.dir))), side = c.gates.map((g) => V().crossVectors(g.way, g.dir).normalize());
    const foot = (i: number, s: number) => { const d = V().copy(at[i]!).addScaledVector(side[i]!, (s * c.gates[i]!.wide) / 2).normalize(); return d.multiplyScalar(R + H(d)); }, post = V().copy(c.post).multiplyScalar(R + H(c.post));
    this.here = { c, at, side, post, poles: new GatePoles(this.world, this.body, at.map((_, i) => ({ l: foot(i, -1), r: foot(i, 1) })), post, c.gates[0]!.way) };
  }
  private clear() { this.here?.poles.dispose(); this.here = null; this.run = null; }

  /** `pos` is the rover, or whoever is on foot. */
  update(dt: number, c: Ctx, pos: V3, driven: boolean, save: RoverSave) {
    if ((this.asked -= dt) <= 0) {
      this.asked = 1.1;
      if (this.here && this.here.post.distanceTo(pos) > FAR && !this.run) this.clear();
      if (!this.here) for (const s of c.around(1000)) { const k = this.find(s); if (k && a.copy(k.post).multiplyScalar(pos.length()).distanceTo(pos) < NEAR) { this.lay(k); break; } }
    }
    const h = this.here; if (!h) return;
    h.poles.show(c.time, this.run ? this.run.next : -1);
    const far = h.post.distanceTo(pos), K = save.races[this.key(h.c.site)];
    if (driven && !this.run && far < 45 && this.told !== h.c.site) { this.told = h.c.site; c.say('Survey course', `${h.c.gates.length} gates, ${Math.round(h.c.long)} m. Gold is ${clockOf(h.c.par[0])}${K ? `, your best ${clockOf(K.best)}` : ''}. Through the first pair of poles and the clock starts`); }
    if (far > 200) this.told = '';
    // A gate missed and come back to counts from either side. Only the start has a right way through.
    const passed = (i: number, back = false) => {
      const g = h.c.gates[i]!, rel = a.copy(pos).sub(h.at[i]!), now = rel.dot(g.way), lat = Math.abs(rel.dot(h.side[i]!)), was = a.copy(this.was).sub(h.at[i]!).dot(g.way);
      return ((was < 0 && now >= 0) || (back && was > 0 && now <= 0)) && Math.abs(now) < 12 && lat < g.wide / 2 + 0.9;
    };
    const r = this.run;
    if (!driven) { if (r) { this.run = null; c.say('The clock has stopped', 'It only times wheels', true); } }
    else if (!r) { if (passed(0)) { this.run = { next: 1, t: 0, passed: 1 }; c.announce('Go', `${h.c.gates.length} gates and back to this one`, 1.6); c.audio.blip(); } }
    else {
      r.t += dt;
      if (passed(r.next, true)) {
        r.passed++; r.next = (r.next + 1) % h.c.gates.length; c.audio.blip();
        if (r.passed > h.c.gates.length) this.finish(c, h.c, r.t, save);
      } else if (h.at[r.next]!.distanceTo(pos) > 420 || r.t > h.c.par[2] * 3) { this.run = null; c.say('Course abandoned', 'The poles will not tell anybody', true); }
    }
    this.was.copy(pos);
  }
  private find(s: Site) { let k = this.known.get(s.id); if (k === undefined) this.known.set(s.id, (k = raced(s) && this.body.terrain ? course(s, this.body.terrain) : null)); return k; }
  private finish(c: Ctx, k: Course, t: number, save: RoverSave) {
    const key = this.key(k.site), old = save.races[key], m = medalFor(t, k.par), had = old?.medal ?? 0; this.run = null;
    save.races[key] = { best: Math.min(t, old?.best ?? Infinity), medal: Math.max(m, had) as typeof m };
    const all = Object.keys(save.races); if (all.length > 200) delete save.races[all[0]!];
    const next = m < 3 ? `${MEDAL[m + 1]} is ${clockOf(k.par[2 - m]!)}` : 'The surveyors would have been annoyed';
    c.announce(m ? `${MEDAL[m]}, ${clockOf(t)}` : clockOf(t), old && t < old.best ? `Better than your ${clockOf(old.best)}. ${next}` : next, 5);
    if (m) c.audio.discover(); else c.audio.confirm();
    let paid = 0; const got: string[] = [];
    for (let i = had + 1; i <= m; i++) { const p = PRIZE[i]!; paid += p.credits; for (const [id, n] of p.items) { c.pack.add(id, n); got.push(`${n} ${ITEM[id]!.name.toLowerCase()}`); } }
    if (paid) { c.deals.earn(paid); c.say(`The beacon pays out ${paid} credits`, got.join(', ')); } else c.deals.earn(0);
  }

  acts(c: Ctx, save: RoverSave): Act[] {
    const h = this.here; if (!h) return [];
    return [{ key: 'race', pos: h.post, reach: 2.6, label: 'Read the beacon', do: () => { const K = save.races[this.key(h.c.site)], [g, s, b] = h.c.par; c.read('Survey beacon', `${h.c.name}, ground survey, vehicle course.\n\n${h.c.gates.length} gates, ${Math.round(h.c.long)} metres, ending where it began. Drive through the first pair of poles to start the clock.\n\nGold ${clockOf(g)}\nSilver ${clockOf(s)}\nBronze ${clockOf(b)}\n\n${K ? `Your best is ${clockOf(K.best)}${K.medal ? `, ${MEDAL[K.medal]!.toLowerCase()}` : ''}.` : 'You are not on the list yet. Neither, for some time, is anybody else.'}`); } }];
  }
  sights(feet: V3): Sight[] {
    const h = this.here; if (!h) return [];
    if (this.run) { const i = this.run.next, last = this.run.passed === h.c.gates.length, p = h.at[i]!; return [{ key: 'gate', pos: V().copy(p).addScaledVector(h.c.gates[i]!.dir, 5.4), label: last ? 'Finish' : `Gate ${this.run.passed + 1}`, sub: `${Math.round(p.distanceTo(feet))} m`, job: true, edge: true }]; }
    const d = h.post.distanceTo(feet); return d < 450 && d > 12 ? [{ key: 'race', pos: V().copy(h.post).addScaledVector(h.c.post, 4.4), label: 'Survey course', sub: `${Math.round(d)} m` }] : [];
  }
  /** For under the bars. */
  get note() { return this.run && this.here ? `Gate ${Math.min(this.run.passed, this.here.c.gates.length)} of ${this.here.c.gates.length}   ${clockOf(this.run.t)}` : null; }
  dispose() { this.clear(); }
}
