import { clamp } from '../core/math';

/** How long a browser may refuse to take the pointer back after Escape. Chrome waits about a second and a quarter. */
const COOL = 1300;
/** No hand moves a mouse this far between two events: some systems report a jump when the pointer is put back in the middle. */
const JUMP = 500;

/**
 * Keyboard and mouse. The game says whether it wants the pointer, with `lock` and `unlock`, and this keeps asking the
 * browser for it until that is so: it may refuse for a while, or give it up unasked. Until it has it the free cursor
 * does the work, so that the mouse is never dead: it steers the ship by its distance from the centre, and on foot it
 * looks round by moving and goes on turning at the edges of the window.
 */
export class Input {
  private down = new Set<string>();
  private edge = new Set<string>();
  /** Mouse travel since last frame, pixels. */
  dx = 0;
  dy = 0;
  wheel = 0;
  /** Steering stick, -1..1. */
  readonly stick = { x: 0, y: 0 };
  locked = false;
  enabled = false;
  /** The player let go of the pointer. Return true if play goes on, and it should be taken back. */
  onUnlock: () => boolean = () => false;
  /** The browser keeps saying no: worth a word to the player. */
  onRefused: () => void = () => {};
  private wanted = false;
  /** Asked, and no answer yet. */
  private asking = false;
  private asked = 0;
  /** Refusals in a row. After a few, clicks count as clicks whether the pointer is held or not. */
  private refused = 0;
  private again: ReturnType<typeof setTimeout> | null = null;
  private dragging = false;
  /** Where the free cursor is, -1..1 from the middle to the edges, while it is over the page. */
  private free = { x: 0, y: 0, on: false };

  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (!e.repeat) this.edge.add(e.code);
      this.down.add(e.code);
      if (this.enabled && (e.code === 'Tab' || (/^(Space|Arrow\w+|Key[SDF]|Quote|Slash)$/.test(e.code) && !(e.ctrlKey || e.metaKey)))) e.preventDefault();
      if (this.enabled && !e.repeat && e.code !== 'Escape') this.ask();
    });
    addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      // A Mac never says that a key was let go while Command was down.
      if (e.key === 'Meta') for (const c of this.down) if (!c.startsWith('Mouse')) this.down.delete(c);
    });
    addEventListener('blur', () => this.drop());
    addEventListener('focus', () => { if (this.enabled) this.ask(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); });
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (Math.abs(e.movementX) < JUMP && Math.abs(e.movementY) < JUMP) { this.dx += e.movementX; this.dy += e.movementY; }
      if (this.locked) return;
      const r = Math.min(innerWidth, innerHeight) * 0.42, x = e.clientX - innerWidth / 2, y = e.clientY - innerHeight / 2;
      this.stick.x = clamp(x / r, -1, 1);
      this.stick.y = clamp(y / r, -1, 1);
      this.free = { x: (x * 2) / innerWidth, y: (y * 2) / innerHeight, on: true };
    });
    document.documentElement.addEventListener('mouseleave', () => { this.free.on = false; });
    el.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      // The middle button throws flares, and must not start the page scrolling.
      if (e.button === 1) e.preventDefault();
      this.dragging = true;
      // The click that takes hold of the mouse is not a shot, unless the mouse is not to be had.
      if (this.locked || this.refused > 1) {
        const b = `Mouse${e.button}`;
        this.down.add(b);
        this.edge.add(b);
      }
      this.ask();
    });
    addEventListener('mouseup', (e) => {
      this.dragging = false;
      this.down.delete(`Mouse${e.button}`);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // A wheel clicks, a trackpad pours. Either way one notch is one notch.
    addEventListener('wheel', (e) => {
      const d = e.deltaMode ? Math.sign(e.deltaY) * 100 : e.deltaY, now = performance.now();
      if (now - this.rolled > 250 || (Math.abs(d) >= 40 && d * this.roll < 0)) this.roll = 0;
      this.rolled = now;
      this.roll += d;
      if (Math.abs(this.roll) >= 40 && this.roll * d > 0) { this.wheel += Math.sign(this.roll); this.roll = Math.abs(d) >= 40 ? 0 : -Math.sign(this.roll) * 60; }
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === el;
      this.asking = false;
      if (this.locked) {
        this.refused = 0;
        this.free.on = false;
        this.stick.x = this.stick.y = 0;
        // Changed our mind while the browser was thinking.
        if (!this.wanted) document.exitPointerLock();
      } else if (was) {
        for (const b of ['Mouse0', 'Mouse1', 'Mouse2']) this.down.delete(b);
        // Let go of by us, and wanted again since: at once. Let go of by the player: only if they are still playing.
        if (this.let) { if (this.wanted) this.ask(); }
        else if (this.wanted && this.onUnlock()) this.later();
      }
      this.let = false;
    });
    document.addEventListener('pointerlockerror', () => this.no());
  }
  /** It was this class that let the pointer go. */
  private let = false;

  /** The pointer is wanted for as long as play goes on. */
  lock() {
    this.wanted = true;
    this.ask();
  }
  unlock() {
    this.wanted = false;
    if (this.again) { clearTimeout(this.again); this.again = null; }
    if (!this.locked) return;
    this.let = true;
    document.exitPointerLock();
  }
  private ask() {
    if (!this.wanted || this.locked || !this.el.requestPointerLock || document.hidden) return;
    // Some browsers never answer at all.
    if (this.asking && performance.now() - this.asked < 2500) return;
    this.asking = true; this.asked = performance.now();
    try {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => this.no());
    } catch {
      this.no();
    }
  }
  /** Refused. The event and the promise may both say so. */
  private no() {
    if (!this.asking) return;
    this.asking = false;
    this.refused++;
    // A few more tries by ourselves, then whenever a key or a button is pressed.
    if (this.refused < 4) this.later();
    if (this.refused === 2) this.onRefused();
  }
  private later() {
    if (this.again) clearTimeout(this.again);
    this.again = setTimeout(() => { this.again = null; if (this.enabled) this.ask(); }, COOL);
  }
  /** Nobody is there to say that they let go. */
  private drop() {
    this.down.clear();
    this.dragging = false;
    this.free.on = false;
    this.asking = false;
  }

  held(...codes: string[]) {
    return this.enabled && codes.some((c) => this.down.has(c));
  }
  /** The same while a menu has the keyboard. */
  struck(...codes: string[]) { return codes.some((c) => this.edge.has(c)); }
  pressed(...codes: string[]) {
    return this.enabled && codes.some((c) => this.edge.has(c));
  }

  /** On foot without the pointer: the cursor near an edge of the window goes on turning, as it cannot go further. Call once a frame. */
  look(dt: number) {
    if (this.locked || !this.free.on || this.dragging) return;
    const push = (v: number) => Math.sign(v) * clamp((Math.abs(v) - 0.7) / 0.3, 0, 1) ** 2 * 900 * dt;
    this.dx += push(this.free.x);
    this.dy += push(this.free.y) * 0.6;
  }

  /** Turns raw mouse travel into a stick that drifts gently back to centre. The arrow keys push the same stick. */
  steer(dt: number, sensitivity: number) {
    const s = this.stick, on = (c: string) => (this.held(c) ? 1 : 0), ax = on('ArrowRight') - on('ArrowLeft'), ay = on('ArrowDown') - on('ArrowUp');
    if (ax || ay) {
      const k = 1 - Math.exp(-dt * 5);
      s.x += (ax * 0.85 - s.x) * k;
      s.y += (ay * 0.85 - s.y) * k;
      this.keyed = true;
      return;
    }
    if (this.keyed) {
      // Keys let go of: straight again, and quickly, unless the mouse takes over.
      const k = Math.exp(-dt * 7);
      s.x *= k; s.y *= k;
      if (this.dx || this.dy || Math.hypot(s.x, s.y) < 0.02) this.keyed = false;
    }
    if (!this.locked) return;
    const quiet = this.dx === 0 && this.dy === 0;
    s.x += this.dx * 0.0034 * sensitivity;
    s.y += this.dy * 0.0034 * sensitivity;
    const l = Math.hypot(s.x, s.y);
    if (l > 1) {
      s.x /= l;
      s.y /= l;
    }
    if (quiet) {
      const k = Math.exp(-dt * 0.9);
      s.x *= k;
      s.y *= k;
    }
  }
  private keyed = false;
  private roll = 0;
  private rolled = 0;

  /** Somebody has seen to these: nobody else need. */
  eat(...codes: string[]) { for (const c of codes) this.edge.delete(c); }
  endFrame() {
    this.edge.clear();
    this.dx = this.dy = this.wheel = 0;
  }
  /** Test hook: hold or release a key without the DOM. */
  fake(code: string, on: boolean) {
    if (on) {
      this.down.add(code);
      this.edge.add(code);
    } else this.down.delete(code);
  }
}
