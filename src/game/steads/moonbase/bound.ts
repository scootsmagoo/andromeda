import * as THREE from 'three';
import type { Ctx } from '../../field';
/** Whether the player has left their ballast on the rack. It is true all over that world, until they pick it up again or leave. */
export const light = { on: false };
const up = new THREE.Vector3(); let stood = true;
/** Eight metres up and most of a street along, whatever the pull is; and down again as if it mattered less. Once a frame, from the layer. */
export function bound(c: Ctx) {
  const w = c.walker; if (!w || !c.feet || c.room || c.riding) { stood = true; return; } if (!light.on) { stood = w.grounded; return; }
  up.copy(w.pos).normalize(); const v = w.vel.dot(up), g = w.on.gravity;
  if (stood && !w.grounded && v > 1.5) { const roof = w.on.ceiling(w.pos) - w.on.floor(w.pos), want = Math.sqrt(2 * g * (roof < 12 ? Math.max(0.9, Math.min(8, roof - 2.4)) : 8)); w.vel.addScaledVector(up, Math.max(0, want - v)); const flat = w.vel.clone().addScaledVector(up, -w.vel.dot(up)), s = flat.length(); if (s > 1) w.vel.addScaledVector(flat.divideScalar(s), Math.min(6, s * 0.7)); c.audio.whoosh(0.7); }
  stood = w.grounded;
}
