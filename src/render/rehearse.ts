import * as THREE from 'three';
import { CityStuff, Made } from './citykit';
import { Figures } from './figures';
import type { World } from './world';

const TRI = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
const on = (m: THREE.Material) => new THREE.Mesh(TRI, m);
/**
 * One of everything a town is drawn with that takes a driver long, quickest first and shop fronts last. Its programs are got ready while the player is still
 * out among the stars, so that a town has its walls and its people on when they get there. Nothing here is ever drawn; the materials stay, and their programs with them.
 */
export async function rehearsal(world: World): Promise<THREE.Mesh[]> {
  const kit = { uClock: { value: 0 }, uLate: { value: 0 }, uCLight: { value: new THREE.Color() }, uDetail: { value: world.tex.detail } };
  const near = new CityStuff(world.lit, kit, 1, 2, THREE.DoubleSide), far = new CityStuff(world.lit, kit, 1, 2, THREE.FrontSide, true), both = (...l: Made[]) => l.flatMap((q) => [on(near.of(q)), on(far.of(q))]);
  const folk = (await Figures.rehearsal(world.lit, world.quality !== 'low')).map(on);
  return [...both(Made.Bare, Made.Plain), ...folk, ...both(Made.Modern, Made.Stone, Made.Glass, Made.Civic, Made.Folk, Made.Kin, Made.ShopModern, Made.ShopStone, Made.ShopGlass)];
}
