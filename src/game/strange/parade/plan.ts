import * as THREE from 'three';
/** Where things are at the Grand Parade. Metres; the way in is to the south, +z, and he is to the north. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const DOOR = V(0, 0, 146), HALF = 122, SOUTH = 156;
/** The steps up to him, the stage, and what he stands on. */
export const STEPS = { z0: -50, z1: -78, w: 44, n: 24 }, STAGE = { y: 12, z0: -78, z1: -118, x: 60 };
export const HIM = V(0, STAGE.y + 1.2, -84.4), LECTERN = V(0, STAGE.y + 1.2, -82.9);
export const FANS = [V(-15, STAGE.y, -93), V(15, STAGE.y, -93)] as const, FAN_R = 6;
/** Under the stage, and the door to it, round the right-hand side. */
export const BACK = { x0: 8, x1: 59, z0: -114, z1: -83, h: 7.6 }, SIDE = V(62.5, 0, -100);
export const DESK = V(31, 0, -110.4), GLUE = V(17, 0, -98), CRANK = V(33, 0, -86.2), LIFT = V(11.4, 0, -110);
export const POSTS = { dotty: V(11, 0, 134), plumb: V(63.4, 0, -96.4), pim: V(26, 0, -103) } as const;
/** Where a lectern can walk about. */
export const RING = { x: 17, z0: -38, z1: 70 };
export const WALL = { z: -120, h: 64 }, STATUE = V(0, 8, -158), TALL = 128;
