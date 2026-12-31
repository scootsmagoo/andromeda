import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { Bank } from '../../../render/wilds/deep-bank';
import type { Gear, GearCtx, GearWork } from '../kit';
import { Voice } from './voice';

const V = () => new THREE.Vector3(), a = V(), b = V();
/** Seconds it hides the ship, seconds it takes to thin out afterwards, and how far across it is from the middle. */
const FOR = 13, FADE = 4, WIDE = 1050;

/** A bank of cloud that was a gas giant's until a minute ago. Nobody in it can be aimed at, and it goes along with the ship. */
const gear: Gear = {
  start(c: GearCtx): GearWork | string {
    const bank = new Bank(c.world), voice = new Voice(c.audio), vel = V().copy(c.flight.vel); let t = 0, decoy = 0; bank.at.copy(c.flight.pos); voice.blow(); c.audio.rumble(1.2, 0.7, 'roar'); c.shake(0.3);
    const hiding = () => t < FOR;
    return {
      left: () => clamp(1 - t / FOR, 0, 1), hides: hiding,
      step(dt) {
        t += dt; const f = c.flight; if (f.mode !== 'fly') t = Math.max(t, FOR + FADE);
        // It is let out at the ship's own speed and is pulled along when the ship gets near the edge of it.
        if (hiding()) vel.lerp(f.vel, 1 - Math.exp(-dt * 1.4)); else vel.multiplyScalar(Math.exp(-dt * 0.8)); bank.at.addScaledVector(vel, dt); a.copy(f.pos).sub(bank.at); const d = a.length(), most = bank.size * 0.42; if (hiding() && d > most) bank.at.addScaledVector(a, (d - most) / d);
        bank.ship.copy(f.pos); bank.size = WIDE * (0.16 + 0.84 * smoothstep(-0.1, 1.5, t)) * (1 + 0.2 * smoothstep(FOR, FOR + FADE, t)); bank.k = smoothstep(0, 0.35, t) * smoothstep(FOR + FADE, FOR, t); bank.flash = Math.max(0, bank.flash - dt * 4);
        // Anything that was following the ship by its warmth has a great deal of warm cloud to choose from.
        decoy -= dt; if (hiding() && decoy < 0) { decoy = 0.55; b.set(Math.random() - 0.5, Math.random() - 0.5, 1).applyQuaternion(f.quat).normalize(); if (c.foes.length) c.ord.flare(c.me, b, 1); }
        return t < FOR + FADE;
      },
      /** What was aimed at it, or let fly by guess. */ ward: () => (hiding() && t > 0.4 ? 0.12 : 1),
      /** Rounds from outside are spent in it. Those that start inside go on their way: nobody can see where to. */
      wall(from, dir, range) {
        if (t < 0.6 || !hiding()) return Infinity; const R = bank.size * 0.7; a.copy(from).sub(bank.at); const q = a.dot(dir), n = a.lengthSq() - R * R; if (n < 0) return Infinity; const D = q * q - n; if (D < 0 || q > 0) return Infinity; const s = -q - Math.sqrt(D) + R * 0.4; return s < range ? s : Infinity;
      },
      chipped() { bank.flash = 1; },
      end() { bank.dispose(); voice.dispose(); },
    };
  },
};
export default gear;
