import * as THREE from 'three';

/**
 * A new kind of surface needs a new program on the graphics card, and drawing it before the driver has finished writing one stops the whole game
 * until it has: a tenth of a second, sometimes a good deal more. So whatever is new is asked for first and stays out of the picture until its program
 * is ready, which is usually a few frames. Anything drawn with programs already there shows at once, as does everything in a browser that cannot say.
 */
const PATIENCE = 1500, KEEP = 240;
type Drawn = THREE.Object3D & { material?: THREE.Material | THREE.Material[]; isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean; isInstancedMesh?: boolean; instanceColor?: unknown; isSkinnedMesh?: boolean };
interface Wait { since: number; hid: Map<Drawn, number> }

export class Warmup {
  private known = new WeakMap<THREE.Material, number>();
  private waits = new Map<THREE.Material, Wait>();
  private able: boolean;
  constructor(private r: THREE.WebGLRenderer) { this.able = !!r.getContext().getExtension('KHR_parallel_shader_compile'); }
  /** Materials still being got ready. */
  get waiting() { return this.waits.size; }

  /** Call just before drawing `scene` for real, with the target it will be drawn to already set. */
  look(scene: THREE.Scene, camera: THREE.Camera, now = performance.now()) {
    this.keep();
    if (!this.able) return;
    for (const [m, w] of this.waits) if (this.ready(m) || now - w.since > PATIENCE) { for (const [o, mask] of w.hid) o.layers.mask = mask; this.waits.delete(m); }
    const fresh: Drawn[] = [];
    scene.traverseVisible((q) => {
      const o = q as Drawn, m = o.material;
      if (!m || !o.layers.mask || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      const kind = 1 << ((o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0) + (o.isSkinnedMesh ? 3 : 0));
      let is = false;
      for (const x of Array.isArray(m) ? m : [m]) { const k = this.known.get(x) ?? 0; if (!(k & kind)) { this.known.set(x, k | kind); is = true; } else if (this.waits.has(x)) this.hide(o, x, now); }
      if (is) fresh.push(o);
    });
    for (const o of fresh) {
      // Its children, if any, are on the list themselves.
      const kids = o.children; o.children = [];
      try { this.r.compile(o, camera, scene); } finally { o.children = kids; }
      for (const x of Array.isArray(o.material) ? o.material : [o.material!]) if (!this.ready(x)) { this.hide(o, x, now); break; }
    }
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
  private ready(m: THREE.Material) {
    const p = (this.r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
    return !p || p.isReady();
  }
  private hide(o: Drawn, m: THREE.Material, now: number) {
    let w = this.waits.get(m);
    if (!w) this.waits.set(m, w = { since: now, hid: new Map() });
    if (o.layers.mask) { w.hid.set(o, o.layers.mask); o.layers.mask = 0; }
  }
}
