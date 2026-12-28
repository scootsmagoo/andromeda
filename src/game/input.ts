import { clamp } from '../core/math';

/**
 * Keyboard and mouse. Uses pointer lock when the browser allows it; otherwise the free cursor
 * steers the ship by its distance from the centre and dragging looks around on foot.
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
  onUnlock: () => void = () => {};
  private expectUnlock = false;
  private dragging = false;
  private canLock = true;

  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (!e.repeat) this.edge.add(e.code);
      this.down.add(e.code);
      if (this.enabled && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'KeyS', 'KeyD', 'KeyF'].includes(e.code) && !(e.ctrlKey || e.metaKey)) e.preventDefault();
      if (this.enabled && e.code === 'Tab') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || this.dragging) {
        this.dx += e.movementX;
        this.dy += e.movementY;
      }
      if (!this.locked) {
        const r = Math.min(innerWidth, innerHeight) * 0.42;
        this.stick.x = clamp((e.clientX - innerWidth / 2) / r, -1, 1);
        this.stick.y = clamp((e.clientY - innerHeight / 2) / r, -1, 1);
      }
    });
    el.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      // The middle button throws flares, and must not start the page scrolling.
      if (e.button === 1) e.preventDefault();
      this.dragging = true;
      // The click that takes hold of the mouse is not a shot.
      if (this.locked || !this.canLock) {
        const b = `Mouse${e.button}`;
        this.down.add(b);
        this.edge.add(b);
      }
      this.lock();
    });
    addEventListener('mouseup', (e) => {
      this.dragging = false;
      this.down.delete(`Mouse${e.button}`);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => (this.wheel += Math.sign(e.deltaY)), { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const now = document.pointerLockElement === el;
      if (this.locked && !now && !this.expectUnlock) this.onUnlock();
      this.expectUnlock = false;
      this.locked = now;
      if (now) this.stick.x = this.stick.y = 0;
    });
    document.addEventListener('pointerlockerror', () => (this.canLock = false));
  }

  lock() {
    if (!this.canLock || this.locked || !this.el.requestPointerLock) return;
    try {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch {
      this.canLock = false;
    }
  }
  unlock() {
    if (!this.locked) return;
    this.expectUnlock = true;
    document.exitPointerLock();
  }

  held(...codes: string[]) {
    return this.enabled && codes.some((c) => this.down.has(c));
  }
  pressed(...codes: string[]) {
    return this.enabled && codes.some((c) => this.edge.has(c));
  }

  /** Turns raw mouse travel into a stick that drifts gently back to centre. */
  steer(dt: number, sensitivity: number) {
    if (!this.locked) return;
    const quiet = this.dx === 0 && this.dy === 0;
    this.stick.x += this.dx * 0.0034 * sensitivity;
    this.stick.y += this.dy * 0.0034 * sensitivity;
    const l = Math.hypot(this.stick.x, this.stick.y);
    if (l > 1) {
      this.stick.x /= l;
      this.stick.y /= l;
    }
    if (quiet) {
      const k = Math.exp(-dt * 0.9);
      this.stick.x *= k;
      this.stick.y *= k;
    }
  }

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
