// The city page, with the parts of public buildings that move: dev.live('spa.great') after dev.claim('spa.great'). Used by tools/civic.mjs.
import * as THREE from 'three';
import './city';
import type { Ctx, Layer } from '../../src/game/field';
import { CIVIC_LAYERS } from '../../src/game/towns/civic-live/layers';
import { CityLayout } from '../../src/universe/citylayout';
import { FACTIONS } from '../../src/universe/civ';
import { starsNear } from '../../src/universe/galaxy';
import { generateSystem } from '../../src/universe/system';
import { Terrain } from '../../src/universe/terrain';
import type { Purpose } from '../../src/universe/character';

type Dev = { W: Ctx['world']; body: Parameters<Extract<(typeof CIVIC_LAYERS)['spa'], object>>[0]; city: NonNullable<Ctx['city']>; draw(max?: number): Promise<object>; live?: unknown; claim(what: string, n?: number): unknown };
const dev = (window as unknown as { dev: Dev }).dev, draw = dev.draw.bind(dev);
let on: Layer[] = [];
const ctx = () => ({ city: dev.city, world: dev.W, near: new THREE.Vector3(), feet: null, time: 0, dt: 0 }) as unknown as Ctx;
Object.assign(dev, {
  /** Which number of `claim` is the first in a style. */
  nth(what: string, style: string, skip = 0) {
    const [a, b] = what.split('.') as [Purpose, 'great' | 'lesser']; let n = 0;
    for (let near = 0; near < 5; near++) for (const F of FACTIONS) for (const s of starsNear(F.seat, 90).slice(near * 6, near * 6 + 6)) for (const p of generateSystem(s).planets) { if (!p.cities.length || p.type === 'city') continue; const L = new CityLayout(new Terrain(p), F.style); for (const site of L.terrain.cities) { const S = L.scheme({ ...L.toCell(site.x, site.y, site.z), site }); if (S.purpose !== a || !S.civic[b]) continue; if (F.style === style && skip-- <= 0) return n; n++; } }
    return -1;
  },
  live(what: string, face: number, cx: number, cy: number) {
    for (const l of on) l.dispose(); on = [];
    const [p, w] = what.split('.') as [Purpose, 'great' | 'lesser'], o = dev.city.layout.fetch(face, cx, cy), make = CIVIC_LAYERS[p];
    if (!o || !make) return 'nothing live'; const t = performance.now(); on.push(make(dev.body, ctx(), o, w)); return { ms: Math.round(performance.now() - t), vols: o.vols.length, lot: o.lot.map((v) => Math.round(v * 10) / 10) };
  },
  /** Draws with the clock of what moves at so many seconds. */
  async at(secs: number) { for (const l of on) { l.update(secs, ctx()); for (let i = 0; i < 400 && (l as { busy?: boolean }).busy; i++) l.update(0, ctx()); } return draw(25000); },
});
