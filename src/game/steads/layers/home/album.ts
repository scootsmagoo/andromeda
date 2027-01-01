import * as THREE from 'three';
import type { HomeBag, Shot } from '../../../../universe/dwelling';
import type { Ctx } from '../../kit';

/** Views kept: a small picture each, in the browser's own cupboard and not in the save, which has better things to carry. What is in the save is where and when. */
const W = 720, H = 450, MOST = 24;
let base: Promise<IDBDatabase | null> | null = null; const loose = new Map<number, Blob>();
const open = () => (base ??= new Promise((ok) => { try { const r = indexedDB.open('andromeda.album', 1); r.onupgradeneeded = () => r.result.createObjectStore('shots'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch { ok(null); } }));
async function put(id: number, b: Blob | null) { if (b) loose.set(id, b); else loose.delete(id); const d = await open(); if (!d) return; try { const s = d.transaction('shots', 'readwrite').objectStore('shots'); if (b) s.put(b, id); else s.delete(id); } catch { /* Then it lasts until the page is shut. */ } }
async function get(id: number): Promise<Blob | null> { const l = loose.get(id); if (l) return l; const d = await open(); if (!d) return null; return new Promise((ok) => { try { const r = d.transaction('shots').objectStore('shots').get(id); r.onsuccess = () => { const b = r.result instanceof Blob ? r.result : null; if (b) loose.set(id, b); ok(b); }; r.onerror = () => ok(null); } catch { ok(null); } }); }

export class Album {
  constructor(private c: Ctx, private bag: () => HomeBag, private changed: () => void) {}
  get all(): readonly Shot[] { return this.bag().shots; }
  /** What is on the screen now, without anything written on it. As a painting, it takes a moment longer and leaves out what does not matter. */
  take(what: string, world: string, art = false) {
    const c = this.c, src = c.world.renderer.domElement;
    // After this frame has been drawn and before it is thrown away.
    queueMicrotask(() => {
      const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H; if (!g || !src.width) return; const k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; g.imageSmoothingQuality = 'high'; g.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, W, H); if (art) paint(g);
      cv.toBlob((b) => { if (!b) { c.say('The picture did not come out', 'This browser would not give it up. Try again.', true); return; } this.keep(b, what, world, art); }, 'image/jpeg', 0.84);
    });
  }
  /** The view itself, done again by hand. */
  paint(s: Shot) { const c = this.c; void get(s.id).then(async (b) => { if (!b) { c.say('That picture has gone', 'This browser threw it out. Photograph another.', true); return; } const m = await createImageBitmap(b), cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H; if (!g) return; g.drawImage(m, 0, 0, W, H); paint(g); cv.toBlob((q) => { if (q) this.keep(q, s.what, s.w, true); }, 'image/jpeg', 0.84); }); }
  private keep(b: Blob, what: string, w: string, art: boolean) { const c = this.c, S = this.bag().shots, id = S.reduce((a, s) => Math.max(a, s.id), 0) + 1; S.push({ id, w, at: Math.round(c.deals.p.clock), what, ...(art ? { art: 1 as const } : {}) }); while (S.length > MOST) { const o = S.shift()!; void put(o.id, null); } void put(id, b); c.keep(); this.changed(); c.say(art ? 'Painted' : 'In your album', what); }
  drop(id: number) { const S = this.bag().shots, i = S.findIndex((s) => s.id === id); if (i >= 0) { S.splice(i, 1); void put(id, null); this.c.keep(); this.changed(); } }
  async url(id: number): Promise<string | null> { const b = await get(id); return b ? URL.createObjectURL(b) : null; }
  /** The nth newest, for a frame on a wall. Nothing comes if there is none. */
  hang(n: number, then: (t: THREE.Texture) => void) { const S = this.all, s = S[S.length - 1 - n]; if (!s) return; void get(s.id).then(async (b) => { if (!b) return; try { const m = await createImageBitmap(b, { imageOrientation: 'flipY' }), t = new THREE.Texture(m); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.needsUpdate = true; then(t); } catch { /* An empty frame is a picture of what might have been. */ } }); }
}
/** Dabs of colour along the lie of things, big ones first. */
function paint(g: CanvasRenderingContext2D) {
  const d = g.getImageData(0, 0, W, H).data, at = (x: number, y: number) => { const i = (Math.min(H - 1, Math.max(0, y | 0)) * W + Math.min(W - 1, Math.max(0, x | 0))) * 4; return [d[i]!, d[i + 1]!, d[i + 2]!] as const; }, lum = (x: number, y: number) => { const c = at(x, y); return c[0] + c[1] * 2 + c[2] * 0.5; };
  g.filter = 'blur(5px) saturate(1.25)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none'; g.lineCap = 'round'; const r = Math.random;
  for (const [n, len, w, alpha] of [[2600, 30, 15, 0.55], [6000, 17, 7, 0.6], [11000, 9, 3.4, 0.7]] as const) for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, c = at(x, y), gx = lum(x + 4, y) - lum(x - 4, y), gy = lum(x, y + 4) - lum(x, y - 4), m = Math.hypot(gx, gy); if (w < 5 && m < 26) continue; const a = m > 12 ? Math.atan2(gx, -gy) : 0.25 + (r() - 0.5) * 0.7, j = (r() - 0.5) * 22, q = (v: number, s: number) => Math.max(0, Math.min(255, v * 1.03 + j + s)) | 0; g.strokeStyle = `rgba(${q(c[0], 5)},${q(c[1], 1)},${q(c[2], -3)},${alpha})`; g.lineWidth = w * (0.6 + r() * 0.7); const X = Math.cos(a) * len * 0.5, Y = Math.sin(a) * len * 0.5, b = (r() - 0.5) * 5; g.beginPath(); g.moveTo(x - X, y - Y); g.quadraticCurveTo(x + b, y - b, x + X, y + Y); g.stroke(); }
}
