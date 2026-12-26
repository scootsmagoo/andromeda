// Test page for hand weapons and firefights. Driven from scripts through window.dev.
import * as THREE from 'three';
import { Android, type AndroidPose } from '../../src/render/android';
import { FirstArms } from '../../src/render/android-first';
import { patchLit } from '../../src/render/lit';
import { armModel, armPortrait } from '../../src/render/sidearms';
import { Firefight, Kit, type FightInput, type FightOptions, type Guard } from '../../src/game/firefight';
import { FightScene } from '../../src/render/guards';
import { World } from '../../src/render/world';
import { starsNear } from '../../src/universe/galaxy';
import { SMALL_ARMS, type ArmId, type GuardRank } from '../../src/universe/smallarms';
import { boxArena, type Box } from './box-arena';

const V = THREE.Vector3;
const W = new World(document.getElementById('view') as HTMLCanvasElement, 'low');
W.autoScale = false;
W.loadSystem(starsNear([-20500, 0, 25800], 60).find((s) => s.kind === 'G')!);
W.indoors = 1;
/** Out in the dark between planets: the arena's own origin in system space. */
const HOME = W.planets[0]!.pos.clone().add(new V(W.planets[0]!.def.radius * 9, W.planets[0]!.def.radius * 3, 0));
let time = 100;
const arena = boxArena(), room = new THREE.Group();
{
  const mat = (c: number, key: string, grid: number) => patchLit(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }), W.self, {
    key, uniforms: { uDetail: { value: W.tex.detail } }, vertPars: 'varying vec3 vWP;', vertBegin: '#ifdef USE_INSTANCING\nvWP = (instanceMatrix * vec4(position, 1.0)).xyz;\n#else\nvWP = position;\n#endif',
    fragPars: 'varying vec3 vWP; uniform sampler2D uDetail;', color: `{ vec3 g = abs(fract(vWP / ${grid.toFixed(2)} + 0.5) - 0.5) * ${grid.toFixed(2)}; vec3 n = normalize(cross(dFdx(vWP), dFdy(vWP))); g += abs(n) * 9.0; float l = min(g.x, min(g.y, g.z)); diffuseColor.rgb *= (0.7 + 0.5 * texture2D(uDetail, vWP.xz * 0.6 + vWP.y * 0.4).r) * mix(0.4, 1.0, smoothstep(0.006, 0.02, l)); }`,
  });
  const put = (list: Box[], m: THREE.Material) => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, list.length);
    list.forEach((b, i) => im.setMatrixAt(i, new THREE.Matrix4().makeScale(b.x1 - b.x0, b.h, b.z1 - b.z0).setPosition((b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2)));
    im.frustumCulled = false;
    im.receiveShadow = im.castShadow = true;
    room.add(im);
  };
  put(arena.walls, mat(0x5b6166, 'box-wall', 1.6));
  put(arena.crates, mat(0x7d6238, 'box-crate', 0.8));
  put([{ x0: -10, x1: 10, z0: -33, z1: 11, h: 0.001 }], mat(0x3a3d40, 'box-floor', 1.6));
  W.scene.add(room);
}
const android = new Android(W), first = new FirstArms(W);
first.visible = false;
const pose: AndroidPose = { speed: 0, strafe: 0, forward: 1, grounded: true, vy: 0, jet: false, swim: false, lookYaw: 0, lookPitch: 0, crouch: 0, armed: true, aim: 0, kick: 0, reload: 0 };
const feet = new V(0, 0, 6), eye = new V(0, 1.7, 9), camQ = new THREE.Quaternion(), bodyQ = new THREE.Quaternion();
let fight: Firefight | null = null, scene: FightScene | null = null, inp: Partial<FightInput> = {}, live = true, frame = { pos: HOME, quat: new THREE.Quaternion() };
const lines: string[] = [];
const place = () => {
  room.position.copy(HOME).sub(W.camPos);
  android.group.position.copy(feet).add(room.position);
  android.group.quaternion.copy(bodyQ);
};
const dev = {
  W, THREE, V, android, first, pose, feet, eye, arena, SMALL_ARMS,
  get ready() { return android.ready && first.ready; },
  /** Everybody's bodies built. */
  get dressed() { return scene ? (scene.crowd as unknown as { work: { idle: boolean } }).work.idle : false; },
  hold(id: ArmId | null) { android.hold(id); first.hold(id); },
  set(p: Partial<AndroidPose>) { Object.assign(pose, p); },
  step(dt: number) {
    time += dt;
    W.time = time;
    place();
    if (fight && live && dt > 1e-4) {
      const look = new V(0, 0, -1).applyQuaternion(camQ);
      fight.update(dt, { eye, look, feet, trigger: false, pressed: false, aim: false, reload: false, moving: false, sprint: false, ...inp });
      Object.assign(pose, { kick: fight.kick, reload: fight.reload, aim: first.visible || android.visible ? fight.ads : pose.aim });
    }
    android.update(dt, time, pose);
    first.update(dt, pose, camQ);
    if (fight) {
      const m = new V();
      fight.hasMuzzle = true;
      if (first.visible) first.muzzle(m); else if (!android.muzzle(m)) fight.hasMuzzle = false;
      fight.scoped = first.visible && first.scoped > 0.5;
      fight.toLocal(m.add(first.visible ? new V().copy(eye).add(HOME) : W.camPos), fight.muzzle);
      fight.draw(dt, time, W.camPos);
    }
  },
  /** A crew on board. `live` false leaves them standing for poses to be set by hand. */
  crew(ranks: GuardRank[], faction = 1, o: FightOptions & { live?: boolean } = {}) {
    fight?.dispose();
    scene = new FightScene(W, { faction });
    fight = new Firefight(boxArena(ranks), { view: scene, frame, kit: new Kit(), seed: 4, ...o });
    fight.onLine = (g: Guard, t: string) => lines.push(`${g.name}: ${t}`);
    live = o.live ?? true;
    return fight;
  },
  get fight() { return fight; },
  get scene() { return scene; },
  lines,
  input(p: Partial<FightInput>) { inp = p; },
  settle(sec: number, dt = 1 / 60) { for (let t = 0; t < sec; t += dt) dev.step(dt); },
  /** Camera round the android: angle from its back, distance, height of eye and aim. */
  cam(az: number, dist: number, high: number, aim: number, fov = 40) {
    eye.set(feet.x + Math.sin(az) * dist, feet.y + high, feet.z + Math.cos(az) * dist);
    camQ.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, new V(feet.x, feet.y + aim, feet.z), new V(0, 1, 0)));
    dev.fov(fov);
  },
  look(yaw: number, pitch: number) { camQ.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')); },
  fov(f: number) { W.camera.fov = f; W.camera.updateProjectionMatrix(); },
  async draw() {
    W.place(eye.clone().add(HOME), camQ, feet.clone().add(HOME), 0);
    W.pipe.exposure = 1.25;
    place();
    dev.step(1e-5);
    W.draw();
    const px = new Uint8Array(4), gl = W.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, 6408, 5121, px);
    return { tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls };
  },
  /** Several views on one sheet: each makes itself ready, then is photographed. */
  async sheet(cols: number, views: (() => void)[], h = 0) {
    const src = W.renderer.domElement, out = document.createElement('canvas'), rows = Math.ceil(views.length / cols), w = Math.floor(innerWidth / cols), hh = h || Math.floor(innerHeight / rows);
    out.width = innerWidth;
    out.height = innerHeight;
    out.style.cssText = 'position:fixed;inset:0;z-index:9';
    out.className = 'sheet';
    document.querySelectorAll('.sheet').forEach((e) => e.remove());
    const c = out.getContext('2d')!;
    let last;
    for (let i = 0; i < views.length; i++) {
      views[i]!();
      last = await dev.draw();
      const s = Math.max(w / src.width, hh / src.height);
      c.save();
      c.beginPath();
      c.rect((i % cols) * w, Math.floor(i / cols) * hh, w - 2, hh - 2);
      c.clip();
      c.drawImage(src, (i % cols) * w + (w - src.width * s) / 2, Math.floor(i / cols) * hh + (hh - src.height * s) / 2, src.width * s, src.height * s);
      c.restore();
    }
    document.body.append(out);
    return last;
  },
  async portraits() {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;display:grid;grid-template-columns:repeat(2,1fr);background:#222;gap:4px;z-index:9';
    const out: Record<string, number> = {};
    for (const a of SMALL_ARMS) {
      const t = performance.now(), m = armModel(a.id);
      out[a.id] = m.geometry.getAttribute('position').count / 3;
      out[`${a.id}Ms`] = Math.round(performance.now() - t);
      const c = await armPortrait(W, a.id);
      c.style.cssText = 'width:100%';
      box.append(c);
    }
    document.body.append(box);
    return out;
  },
};
(window as unknown as { dev: typeof dev }).dev = dev;
