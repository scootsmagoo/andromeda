import * as THREE from 'three';
import { inTheDark, spare } from '../core/spare';

/**
 * A new kind of surface needs a new program on the graphics card, and drawing it before the driver has finished writing one stops the whole browser
 * until it has: on Windows a second for an ordinary wall, a good ten for a shop front. Stopped for long enough, the browser takes the graphics card for
 * dead and the game goes with it. So whatever is new is asked for first, a few at a time, and is never drawn before its program is ready, however long that takes.
 * Until then it stays out of the picture, or wears something simpler if its material names a stand-in. Anything drawn with programs already there shows at once.
 */
const KEEP = 240;
/** How many of the slow programs, those with a stand-in, the driver is asked for at once, and how many milliseconds of a frame go on asking. */
const ABREAST = 4, BUDGET = 5;
/** What to wear until `m` is ready. Must be quick to build and draw the same shapes. */
export const standIn = (m: THREE.Material, make: () => THREE.Material) => { m.userData.standIn = make; };
const insteadOf = (m: THREE.Material) => (m.userData.standIn as (() => THREE.Material) | undefined)?.();
type Drawn = THREE.Object3D & { material?: THREE.Material | THREE.Material[]; isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean; isInstancedMesh?: boolean; instanceColor?: unknown; isSkinnedMesh?: boolean };
interface Prog { isReady(): boolean }
/** What is kept out of sight, or in a stand-in, for want of one program. `prog` is there once the driver has been asked. */
interface Wait { m: THREE.Material; kind: number; first: Drawn; prog?: Prog; hid: Set<Drawn>; worn: Set<Drawn> }

export class Warmup {
  private known = new WeakMap<THREE.Material, number>();
  /** For each scene, by material and the kind of thing it is on. */
  private waits = new Map<THREE.Scene, Map<number, Wait>>();
  /** What is out of sight, for how many reasons, and what it was seen by. */
  private veiled = new Map<Drawn, { n: number; mask: number }>();
  private able: boolean;
  /** Scripts that take one picture want everything in it, however long it takes. */
  private posed = typeof location !== 'undefined' && /[?&]manual/.test(location.search);
  constructor(private r: THREE.WebGLRenderer) { this.able = !!r.getContext().getExtension('KHR_parallel_shader_compile'); }
  /** Programs still being got ready. */
  get waiting() { let n = 0; for (const L of this.waits.values()) n += L.size; return n; }

  /** Whether something is out of sight altogether, and not just plain, for want of a program that has been asked for. */
  get blank() { if (this.able) for (const L of this.waits.values()) for (const w of L.values()) if (w.hid.size) return true; return false; }

  /** Call just before drawing `scene` for real, with the target it will be drawn to already set. */
  look(scene: THREE.Scene, camera: THREE.Camera) {
    this.keep();
    if (this.posed && !this.able) return;
    let mine = this.waits.get(scene); if (!mine) this.waits.set(scene, mine = new Map());
    let busy = 0;
    for (const L of this.waits.values()) for (const [k, w] of L) {
      if (w.prog && !w.prog.isReady()) busy += w.m.userData.standIn ? 1 : 0; else if (w.prog && L === mine) { this.show(mine, w); L.delete(k); }
    }
    scene.traverseVisible((q) => {
      const o = q as Drawn, m = o.material;
      if (!m || !(o.layers.mask || this.veiled.has(o)) || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      const kind = 1 << ((o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0) + (o.isSkinnedMesh ? 3 : 0));
      if (Array.isArray(m)) for (const x of m) this.meet(mine, o, x, kind, false); else this.meet(mine, o, m, kind, true);
    });
    if (!mine.size) { this.practise(scene, camera); return; }
    let late = false; const until = performance.now() + BUDGET;
    // One at a time where the browser can't say when it is done: a stutter each, and not all of them in one go.
    const most = this.able ? ABREAST : 1;
    // The quick ones first: what has something to wear meanwhile can wait longest.
    for (const later of [false, true]) for (const [k, w] of mine) {
      // What has nothing to wear meanwhile never queues behind what has.
      if (late || (busy >= most && (later || !this.able)) || w.prog || !!w.m.userData.standIn !== later) continue;
      const p = this.ask(w, w.m, scene, camera); w.prog = p; if (performance.now() > until) late = true;
      if (!p || p.isReady()) { this.show(mine, w); mine.delete(k); if (!this.able) busy++; } else if (later) busy++;
    }
  }
  /** For those who draw a scene of their own, or a pass over the whole picture: whether `m` can be drawn without the browser stopping for it. The first time, `compile` must ask for it, with its target set. */
  fit(m: THREE.Material, compile: () => void): boolean {
    if (!this.able) return true; const prog = () => (this.r.properties.get(m) as { currentProgram?: Prog }).currentProgram;
    if (!prog()) compile(); return prog()?.isReady() ?? true;
  }
  /** The same for several at once, before any of them is drawn: each worn by `quad` with its target set. Resolves when they can all be drawn. */
  async ahead(scene: THREE.Scene, camera: THREE.Camera, quad: THREE.Mesh, L: readonly (readonly [THREE.Material, THREE.WebGLRenderTarget | null])[]): Promise<void> {
    const r = this.r, was = r.getRenderTarget(), own = quad.material, prog = (m: THREE.Material) => (r.properties.get(m) as { currentProgram?: Prog }).currentProgram;
    for (const [m, t] of L) { quad.material = m; r.setRenderTarget(t); r.compile(scene, camera); } quad.material = own; r.setRenderTarget(was);
    // Thrown away meanwhile, it has no program, and nobody is waiting for it.
    while (this.able && L.some(([m]) => prog(m)?.isReady() === false)) await new Promise((go) => setTimeout(go, 16));
  }
  /** Things nobody has to see yet, whose programs will be wanted: got ready two at a time, in frames with nothing else to ask for. Not where asking makes the browser wait. */
  rehearse(L: readonly THREE.Mesh[], scene: THREE.Scene | null = null) { if (this.able) for (const mesh of L) this.parts.push({ mesh, scene }); }
  /** Everything out of sight under `o`, to be rehearsed in the scene it is in: what bursts or comes alight later must not be waited for then. */
  backstage(o: THREE.Object3D, scene: THREE.Scene) {
    if (!this.able) return; const seen = new Set<THREE.Material>(), L: THREE.Mesh[] = [];
    o.traverse((q) => { const d = q as Drawn, m = d.material; if (m && !Array.isArray(m) && !seen.has(m) && !this.known.has(m) && (d.isMesh || d.isPoints || d.isLine || d.isSprite)) { seen.add(m); L.push(q as THREE.Mesh); } }); this.rehearse(L, scene);
  }
  private parts: { mesh: THREE.Mesh; scene: THREE.Scene | null }[] = []; private learning: Prog[] = [];
  private practise(scene: THREE.Scene, camera: THREE.Camera) {
    if (!this.parts.length) return;
    this.learning = this.learning.filter((p) => !p.isReady()); if (this.learning.length > 1 || inTheDark() || spare(9) < 2) return;
    const i = this.parts.findIndex((p) => !p.scene || p.scene === scene); if (i < 0) return; const [part] = this.parts.splice(i, 1), first = part!.mesh as Drawn, m = first.material as THREE.Material;
    if (part!.scene) { let o: THREE.Object3D = first; while (o.parent) o = o.parent; if (o !== scene || this.known.has(m)) return; }
    const p = this.ask({ m, kind: 1, first, hid: new Set(), worn: new Set() }, m, scene, camera); if (p) this.learning.push(p);
    // Should it be wanted before that is done, it waits its turn like anything else.
    if (part!.scene) this.known.delete(m);
  }
  private meet(mine: Map<number, Wait>, o: Drawn, m: THREE.Material, kind: number, alone: boolean) {
    const k = this.known.get(m) ?? 0, key = m.id * 64 + kind; let w = mine.get(key);
    if (!(k & kind)) { this.known.set(m, k | kind); mine.set(key, w ??= { m, kind, first: o, hid: new Set(), worn: new Set() }); }
    if (!w || w.hid.has(o)) return;
    // A stand-in may have to be waited for as well, or have a stand-in of its own.
    const alt = alone ? insteadOf(m) : undefined; if (alt) { w.worn.add(o); o.material = alt; this.meet(mine, o, alt, kind, true); return; }
    w.hid.add(o); const v = this.veiled.get(o); if (v) v.n++; else { this.veiled.set(o, { n: 1, mask: o.layers.mask }); o.layers.mask = 0; }
  }
  private unveil(o: Drawn) { const v = this.veiled.get(o); if (v && !--v.n) { o.layers.mask = v.mask; this.veiled.delete(o); } }
  private show(mine: Map<number, Wait>, w: Wait) {
    for (const o of w.hid) this.unveil(o);
    for (const o of w.worn) {
      // Whichever stand-in it has got as far as.
      for (let a = insteadOf(w.m); a; a = insteadOf(a)) {
        const on = o.material === a, x = mine.get(a.id * 64 + w.kind); if (on) o.material = w.m;
        if (x) { x.worn.delete(o); if (x.hid.delete(o)) this.unveil(o); } if (on) break;
      }
    }
    w.hid.clear(); w.worn.clear();
  }
  /** Asks the driver for the program that draws `m` on the sort of thing that is waiting for it. */
  private ask(w: Wait, m: THREE.Material, scene: THREE.Scene, camera: THREE.Camera): Prog | undefined {
    // Its children, if any, are on the list themselves.
    const o = w.first, kids = o.children, own = o.material; o.children = []; o.material = m;
    try { this.r.compile(o, camera, scene); } finally { o.children = kids; o.material = own; }
    this.known.set(m, (this.known.get(m) ?? 0) | w.kind);
    return (this.r.properties.get(m) as { currentProgram?: Prog }).currentProgram;
  }
  /** Three throws a program away with the last thing drawn by it, and the next world wants the very same one a second later. They are small; they stay. Not our own from scratch: those are numbered afresh each time, and would pile up. */
  private keep() {
    const L = this.r.info.programs as unknown as { usedTimes: number; type: string }[] | null;
    if (!L || L.length === this.count) return;
    for (const p of L) if (p.type !== 'ShaderMaterial' && !this.kept.has(p) && this.kept.size < KEEP) { this.kept.add(p); p.usedTimes++; }
    this.count = L.length;
  }
  private kept = new Set<{ usedTimes: number }>();
  private count = 0;
}
