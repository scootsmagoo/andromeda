import * as THREE from 'three';
import '../../src/ui/theme.css';
import { World } from '../../src/render/world';
import { WarpFx } from '../../src/render/warp';
import { GalaxyMap } from '../../src/ui/map';
import * as G from '../../src/universe/galaxy';

// Test page for the galaxy map and the warp tunnel. Frames are stepped by hand from a script.
const world = new World(document.getElementById('view') as HTMLCanvasElement, 'low');
world.autoScale = false;
const home = G.starsNear([-20_500, 20, 25_800], 40).find((s) => s.kind === 'G')!;
const log: string[] = [];
const map = new GalaxyMap(world, document.getElementById('ui')!, {
  warp: (s) => log.push(`warp ${s.name}`), close: () => { log.push('close'); map.close(); },
  bookmarks: () => [{ name: 'Test haven', address: G.encodeAddress(home), note: 'Nice beach' }],
});
const warp = new WarpFx(world);
const step = (n: number, dt = 1 / 30, paint = true) => { for (let i = 0; i < n; i++) map.update(dt); if (paint) map.draw(); };
const sky = (star = home, yaw = 0, pitch = 0) => {
  world.loadSystem(star);
  // Far above the system so nothing but sky is in view.
  world.place(new THREE.Vector3(0, 4e12, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), new THREE.Vector3(0, 4e12, 0), 0);
  world.pipe.exposure = 0.36;
  world.draw();
};
Object.assign(window, { world, map, warp, step, sky, home, G, log, THREE, ready: true });
