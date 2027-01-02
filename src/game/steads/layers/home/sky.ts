import * as THREE from 'three';
import { clamp } from '../../../../core/math';
import type { PlanetBody } from '../../../../render/planet';
import type { Culture } from '../../../../universe/culture';
import { figuresOf, type Figure, type StarDot } from '../../../../universe/dwelling-ties';
import { starsNear } from '../../../../universe/galaxy';
import type { Ctx } from '../../kit';

/** What people here see in the sky. Real stars, the ones that are up there over this world and no other; only the lines are made up, as they always were. */
const v = new THREE.Vector3(), q = new THREE.Quaternion();
export class Sky {
  readonly stars: StarDot[]; readonly figures: Figure[]; private cv: HTMLCanvasElement | null = null; private seen = new Map<number, number>(); private held = 0; private which = -1; private told = '';
  constructor(private c: Ctx, private body: PlanetBody, C: Culture) {
    const s = c.world.sys.star, p = s.pos; this.stars = starsNear(p, 42).filter((q) => q.seed !== s.seed).map((q) => { const d = [q.pos[0] - p[0], q.pos[1] - p[1], q.pos[2] - p[2]], l = Math.max(0.05, Math.hypot(d[0]!, d[1]!, d[2]!)); return { d: [d[0]! / l, d[1]! / l, d[2]! / l] as [number, number, number], m: (q.lum / (l * l)) * 60 }; }).filter((q) => q.m > 0.0012); this.figures = figuresOf(this.stars, C, 7);
  }
  /** Whether it is dark and open enough to see any of it. */
  get clear() { const c = this.c, f = c.feet; if (!f) return false; const s = v.copy(this.body.sunDir).applyQuaternion(q.copy(this.body.quat).invert()).dot(f.clone().normalize()); return s < -0.08 || !this.body.def.atmosphere; }
  open() { if (this.cv) return; this.cv = document.createElement('canvas'); this.cv.className = 'hm-sky'; (document.querySelector('.hud') ?? document.body).append(this.cv); }
  shut() { this.cv?.remove(); this.cv = null; this.held = 0; this.which = -1; }
  /** Draws what has been found, and finds what is looked at for long enough. `found` is the save's own list. */
  draw(dt: number, found: number[], now: (f: Figure, i: number) => void) {
    const cv = this.cv, g = cv?.getContext('2d'); if (!cv || !g) return; const w = innerWidth, h = innerHeight, k = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); } g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
    const cam = this.c.world.camera, up = v.copy(this.c.near).normalize().applyQuaternion(this.body.quat).clone(), to = (d: readonly [number, number, number]) => { if (d[0] * up.x + d[1] * up.y + d[2] * up.z < 0.02) return null; v.set(d[0], d[1], d[2]).applyQuaternion(q.copy(cam.quaternion).invert()); if (v.z > -0.05) return null; v.applyMatrix4(cam.projectionMatrix); return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h] as const; };
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); let best = -1, near = 0.965; this.figures.forEach((f, i) => { const d = f.at[0] * look.x + f.at[1] * look.y + f.at[2] * look.z; if (d > near) { near = d; best = i; } }); if (best !== this.which) { this.which = best; this.held = 0; } else if (best >= 0) this.held += dt;
    if (best >= 0 && !found.includes(best) && this.held > 1.6) { found.push(best); this.seen.set(best, 0); now(this.figures[best]!, best); }
    g.lineCap = 'round'; this.figures.forEach((f, i) => { const known = found.includes(i), a = i === best, t = (this.seen.get(i) ?? 9) + dt; if (this.seen.has(i)) this.seen.set(i, t); const show = known ? clamp(t / 1.5, 0, 1) : a ? clamp(this.held / 1.6, 0, 1) * 0.5 : 0; if (show > 0) { g.strokeStyle = `rgba(169,194,255,${(a ? 0.6 : 0.26) * (known ? 1 : 0.6)})`; g.lineWidth = 1.3; f.lines.forEach(([p, r], n) => { const A = to(this.stars[p]!.d), B = to(this.stars[r]!.d); if (!A || !B) return; const u = clamp(show * f.lines.length - n, 0, 1); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u); g.stroke(); }); }
      for (const s of f.stars) { const A = to(this.stars[s]!.d); if (!A) continue; g.fillStyle = known ? 'rgba(242,222,190,0.95)' : a ? 'rgba(200,215,255,0.8)' : 'rgba(200,215,255,0.38)'; g.beginPath(); g.arc(A[0], A[1], known ? 2.6 : a ? 2.4 : 1.7, 0, 6.3); g.fill(); }
      if (known) { const A = to(f.at); if (A) { g.fillStyle = a ? 'rgba(243,238,230,0.95)' : 'rgba(243,238,230,0.5)'; g.font = `${a ? 600 : 400} ${a ? 20 : 16}px 'Barlow Semi Condensed', sans-serif`; g.textAlign = 'center'; g.fillText(f.name[0]!.toUpperCase() + f.name.slice(1), A[0], A[1] + 44); if (a) { g.font = `400 16px 'Barlow Semi Condensed', sans-serif`; g.fillStyle = 'rgba(243,238,230,0.72)'; g.fillText(f.say, A[0], A[1] + 66); } } }
    }); this.told = `${found.length}`; void this.told;
  }
}
