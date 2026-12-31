import * as THREE from 'three';
import { mixRgb, smoothstep } from '../../../core/math';
import { TINT, Wave, follow } from '../../../render/strange/song-out';
import type { Outside, Strange, StrangeCtx } from '../kit';
import { Band } from './band';
import { DAWN, ended } from './endings';
import { Hall } from './realm';
import { PARTS, type Move } from './score';

const BILL: readonly Move[] = ['coming', 'long', 'breath', 'feet', 'low'];

/** As it hangs in space: louder and clearer the nearer the ship is, and it stops in the same place every time. */
class Hanging implements Outside {
  readonly ready = true; readonly door: { pos: THREE.Vector3; reach: number }; readonly enter = 'Fly in among the strings'; private wave: Wave; private band: Band; private n = 0;
  constructor(private c: StrangeCtx, at: THREE.Vector3) {
    const e = c.has('over') ? ended(c) ?? 'home' : null; this.wave = new Wave(c.world, at.clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.35, 0.34)), e ? TINT.map((t) => mixRgb(t, DAWN[e], 0.45)) : TINT);
    this.door = { pos: at.clone(), reach: 1100 }; this.band = new Band(new Set(PARTS), () => c.audio); this.band.whole = !!e; this.band.onStart = () => this.band.go(BILL[this.n++ % BILL.length]!); this.band.begin(0);
  }
  update(dt: number, c: StrangeCtx) {
    const d = c.craft.pos.distanceTo(this.door.pos), near = 1 - smoothstep(2500, 90e3, d), B = this.band; B.mute = near <= 0; if (near > 0) B.far(near * near * 0.9, 0.04 + 0.96 * (1 - smoothstep(1500, 45e3, d)) ** 2); c.audio.aside = Math.max(0, near * 1.2 - 0.2); B.update(dt);
    follow(this.wave.beat, { dt, time: c.time, at: B.at, level: PARTS.map((p) => B.level[p]), on: B.sounding, ever: B.whole });
  }
  dispose() { this.c.audio.aside = 0; this.band.dispose(); this.wave.dispose(); }
}
const place: Strange = { outside: (c, at) => new Hanging(c, at), realm: (c) => new Hall(c) };
export default place;
