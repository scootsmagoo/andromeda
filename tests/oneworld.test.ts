import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Seat } from '../src/render/seat';
import { plotBy } from '../src/universe/dwelling';
import { starsNear } from '../src/universe/galaxy';
import { Country } from '../src/universe/outskirts';
import { explorable } from '../src/universe/sites';
import { HOMES, enrol, type Stead } from '../src/universe/steads';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { grotAt, grotCells } from '../src/universe/underhollow';

/** A world as one thing: whatever the many lists put on it, nothing may stand on anything else, or in the sea, or go by a name that is taken. WORLDS=60 for a long look, SAY=1 to hear each one. */
const many = Number(process.env.WORLDS ?? 6), say = !!process.env.SAY, V = Vector3;
const worlds = ([[24000, 30, 9000], [-8000, 12, 21000], [3000, -40, -17000], [15000, 5, 15000]] as const).flatMap((p) => starsNear([...p], 30).slice(0, 14).flatMap((s) => generateSystem(s).planets)).filter((p) => explorable(p));
const some = Array.from({ length: Math.min(many, worlds.length) }, (_, i) => worlds[Math.floor((i * worlds.length) / many)]!);
describe('one world', () => {
  const said: string[] = [], bad = (k: string, s: string) => { said.push(`${k}: ${s}`); }; let n = 0;
  for (const d of some) {
    const T = new Terrain(d), C = new Country(T), g = enrol(C); let r = g.next(); while (!r.done) r = g.next(); const l: Stead[] = r.value, R = T.R, at = `${d.name} (${d.type})`, far = (a: Vector3, b: Vector3) => a.distanceTo(b) * R, H = (p: Vector3) => T.height(p.x, p.y, p.z), names = new Map<string, string>();
    for (const c of T.cities) { const was = names.get(c.name); if (was) bad('name', `${at} ${c.name}: city and ${was}`); names.set(c.name, 'city'); }
    for (const s of l) {
      n++; const was = names.get(s.name); if (was) bad('name', `${at} ${s.name}: ${s.kind} and ${was}`); names.set(s.name, s.kind);
      for (const o of l) if (o.id > s.id && far(o.dir, s.dir) < o.radius + s.radius + 60) bad('stead on stead', `${at} ${s.id} ${o.id} ${Math.round(far(o.dir, s.dir))}`);
      if (T.cityAt(s.dir.x, s.dir.y, s.dir.z, 1.1)) bad('in a city', `${at} ${s.id}`);
      for (const o of C.sites.around(s.dir, s.radius + 260)) if (far(o.dir, s.dir) < s.radius + o.radius + 50) bad('site', `${at} ${s.id} ${s.name}, ${o.kind} ${Math.round(far(o.dir, s.dir))} of ${s.radius}+${o.radius}`);
      for (const o of C.around(s.dir, s.radius + 400)) if (far(o.dir, s.dir) < s.radius + o.radius + 50) bad('lot', `${at} ${s.id} ${s.name}, ${o.kind} ${o.id} ${Math.round(far(o.dir, s.dir))} of ${s.radius}+${o.radius}`);
      for (const id of grotCells(R, s.dir)) { const q = grotAt(C, l, id); if (q && far(q.dir, s.dir) < s.radius) bad('grot', `${at} ${s.id} ${Math.round(far(q.dir, s.dir))} of ${s.radius}`); }
      const h = H(s.dir); if (s.kind !== 'harbour' && d.ocean && h < 1.5) bad('wet', `${at} ${s.id} ${h.toFixed(1)}`); if (Math.abs(h - s.h) > 1.5) bad('height', `${at} ${s.id} ${h} ${s.h}`);
      if (HOMES.has(s.kind)) {
        const body = { def: d, terrain: T, heightAt: H } as never, seat = new Seat(body, s.dir, s.h, s.turn), q = new V(), lay = plotBy(s.radius, s.seed, seat.ground, d.ocean ? 1.6 - s.h : -1e9, (x, z) => { const u = seat.global(x, 0, z, q).normalize(); return T.cityAt(u.x, u.y, u.z, 1.06) ? 40 : 0; }, s.kind === 'harbour');
        // Somewhere on the edge of every place where a person could build: not steeper than a garden can be dug level.
        if (!lay) bad('no plot', `${at} ${s.id} ${s.name}`); else if (lay.rough > 6) bad('steep plot', `${at} ${s.id} ${lay.rough.toFixed(1)}`);
        let lo = 1e9, hi = -1e9; for (let i = 0; i < 12; i++) { const y = seat.ground(Math.sin(i * 0.5236) * 60, Math.cos(i * 0.5236) * 60); if (s.kind === 'harbour' && Math.cos(i * 0.5236) > -0.2) continue; lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > 45) bad('cliff', `${at} ${s.id} ${s.name} ${Math.round(lo)} to ${Math.round(hi)} at 60 m`); if (s.kind === 'harbour' && lo < -2) bad('wet port', `${at} ${s.id} ${lo.toFixed(1)}`);
      }
    }
  }
  if (say) { const c: Record<string, number> = {}; for (const s of said) { const k = s.split(':')[0]!; c[k] = (c[k] ?? 0) + 1; } console.log(some.length, 'worlds', n, 'steads', JSON.stringify(c)); console.log(said.slice(0, 120).join('\n')); }
  const none = (k: string) => expect(said.filter((s) => s.startsWith(`${k}:`))).toEqual([]);
  it('has room for all of it', () => expect(n).toBeGreaterThan(some.length * 12));
  it('puts nothing on top of anything else', () => { for (const k of ['stead on stead', 'in a city', 'site', 'lot', 'grot']) none(k); });
  it('keeps out of the sea and off cliffs', () => { for (const k of ['wet', 'height', 'cliff', 'wet port']) none(k); });
  it('gives no name twice', () => none('name'));
});
