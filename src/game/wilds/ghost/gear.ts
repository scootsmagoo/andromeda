import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { Phantoms, fleetKit } from '../../../render/wilds/ghost-fleet';
import { lookQuat } from '../../flight';
import type { Gear, GearCtx, GearWork } from '../kit';

const V = () => new THREE.Vector3(), a = V(), b = V(), f = V(), r = V(), u = V(), q = new THREE.Quaternion();
const nose = V();
const N = 4, LEN = 11.5, SIZE = 1.15;
/** Where each lies off the ship they have come for: to the side, above, ahead. */
const POST = [[-520, 90, 180], [560, -60, 60], [-330, -210, 620], [360, 260, 560]] as const;

/** The dead fleet, on loan. They come up on either side of you, all together, and they do not say anything. */
const gear: Gear = {
  start(c: GearCtx): GearWork | string {
    const ahead = () => nose.set(0, 0, -1).applyQuaternion(c.flight.quat);
    if (!c.foe) return 'The fleet needs somebody to fire at. Pick a target with T first'; if (c.foe.pos.distanceTo(c.flight.pos) > 9000) return 'Your target is too far away for the fleet';
    const look = new Phantoms(c.world, fleetKit(), N), at = POST.map(() => V()), face = POST.map(() => new THREE.Quaternion()), k = POST.map(() => 0), hot = POST.map(() => 0), F = V().copy(ahead()), U = V().set(0, 1, 0).applyQuaternion(c.flight.quat); let t = 0, shot = 0, first = true; let foe = c.foe;
    c.audio.groan(1.2);
    return {
      left: () => clamp(1 - t / LEN, 0, 1),
      step(dt) {
        t += dt; if (c.foe) foe = c.foe; const live = foe.hull > 0; if (!live && t < LEN - 1.6) t = LEN - 1.6;
        // They keep station on you, but take their time over a turn.
        F.lerp(ahead(), Math.min(1, dt * 0.5)).normalize(); r.crossVectors(F, U).normalize(); u.crossVectors(r, F);
        for (let i = 0; i < N; i++) {
          const o = POST[i]!, p = at[i]!, back = 1 - smoothstep(0, 2.2, t - i * 0.3), gone = smoothstep(LEN - 1.8, LEN - 0.2, t - i * 0.05); a.copy(c.flight.pos).addScaledVector(r, o[0]).addScaledVector(u, o[1]).addScaledVector(F, o[2] - 900 * back * back + 700 * gone * gone); if (first) p.copy(a); else p.addScaledVector(c.flight.vel, dt).lerp(a, 1 - Math.exp(-dt * 1.6)); lookQuat(F, u, q); if (first) face[i]!.copy(q); else face[i]!.slerp(q, Math.min(1, dt * 1.2)); k[i] = smoothstep(0.1, 1.6, t - i * 0.3) * (1 - gone); hot[i] = Math.max(0, hot[i]! - dt * 2.6);
        }
        first = false;
        // Three rounds of the whole line, ship after ship.
        while (live && shot < N * 3 && t > 2.1 + Math.floor(shot / N) * 2.5 + (shot % N) * 0.36) {
          const i = shot++ % N, p = at[i]!; hot[i] = 1; c.audio.boom(clamp(p.distanceTo(c.flight.pos) * 0.2, 20, 200), 0.7); f.copy(foe.pos).sub(p); const d = f.length(); f.addScaledVector(foe.vel, d / 1500).addScaledVector(c.flight.vel, -d / 1500).normalize();
          for (let n = 0; n < 5; n++) { a.set(0, 0, (n - 2) * 38).applyQuaternion(face[i]!).add(p); b.copy(f).addScaledVector(r, (n - 2) * 0.004); c.ord.fire({ by: 'player', side: -2, kind: 'cannon', css: '#6dffab', pos: a, vel: c.flight.vel, dir: b.normalize(), damage: 15, range: 9500, speed: 1500, turn: 0.9, target: foe }); c.ord.lamp(a, c.flight.vel, '#7dffb0', 60, 8); }
        }
        for (let i = 0; i < N; i++) look.set(i, at[i]!, face[i]!, SIZE, k[i]! * 0.9, hot[i]); look.flush(c.time); return t < LEN;
      },
      end() { look.dispose(); },
    };
  },
};
export default gear;
