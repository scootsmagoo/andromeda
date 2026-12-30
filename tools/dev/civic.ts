// The city page, with the parts of public buildings that move: dev.live('spa.great') after dev.claim('spa.great'). Used by tools/civic.mjs.
import * as THREE from 'three';
import './city';
import type { Ctx, Layer } from '../../src/game/field';
import { CIVIC_LAYERS } from '../../src/game/towns/civic-live/layers';
import type { Purpose } from '../../src/universe/character';

type Dev = { W: Ctx['world']; body: Parameters<Extract<(typeof CIVIC_LAYERS)['spa'], object>>[0]; city: NonNullable<Ctx['city']>; draw(max?: number): Promise<object>; live?: unknown; claim(what: string, n?: number): unknown };
const dev = (window as unknown as { dev: Dev }).dev, draw = dev.draw.bind(dev);
let on: Layer[] = [];
const ctx = () => ({ city: dev.city, world: dev.W, near: new THREE.Vector3(), feet: null, time: 0, dt: 0 }) as unknown as Ctx;
Object.assign(dev, {
  live(what: string, face: number, cx: number, cy: number) {
    for (const l of on) l.dispose(); on = [];
    const [p, w] = what.split('.') as [Purpose, 'great' | 'lesser'], o = dev.city.layout.fetch(face, cx, cy), make = CIVIC_LAYERS[p];
    if (!o || !make) return 'nothing live'; const t = performance.now(); on.push(make(dev.body, ctx(), o, w)); return { ms: Math.round(performance.now() - t), vols: o.vols.length, lot: o.lot.map((v) => Math.round(v * 10) / 10) };
  },
  /** Draws with the clock of what moves at so many seconds. */
  async at(secs: number) { for (const l of on) { l.update(secs, ctx()); for (let i = 0; i < 400 && (l as { busy?: boolean }).busy; i++) l.update(0, ctx()); } return draw(25000); },
});
