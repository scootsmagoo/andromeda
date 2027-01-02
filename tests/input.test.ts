import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/game/input';

/** Just enough of a browser: one element, one pointer, and a say in whether it may be held. */
class Page extends EventTarget {
  hidden = false; pointerLockElement: object | null = null; documentElement = new EventTarget(); says: 'yes' | 'no' | 'nothing' = 'yes'; asked = 0;
  exitPointerLock() { this.pointerLockElement = null; queueMicrotask(() => this.dispatchEvent(new Event('pointerlockchange'))); }
}
let page: Page, win: EventTarget, el: EventTarget & { requestPointerLock(): Promise<void> }, input: Input;
const fire = (t: EventTarget, type: string, more: object = {}) => t.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), more));
const key = (code: string, on = true) => fire(win, on ? 'keydown' : 'keyup', { code, key: code });
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  page = new Page(); win = new EventTarget();
  for (const c of ['HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement']) vi.stubGlobal(c, class {});
  vi.stubGlobal('document', page); vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('innerHeight', 800);
  vi.stubGlobal('addEventListener', win.addEventListener.bind(win));
  el = Object.assign(new EventTarget(), { requestPointerLock: () => {
    page.asked++;
    if (page.says === 'nothing') return new Promise<void>(() => {});
    if (page.says === 'no') { queueMicrotask(() => page.dispatchEvent(new Event('pointerlockerror'))); return Promise.reject(new Error('no')); }
    page.pointerLockElement = el; queueMicrotask(() => page.dispatchEvent(new Event('pointerlockchange'))); return Promise.resolve();
  } });
  input = new Input(el as unknown as HTMLElement); input.enabled = true;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('holding the mouse', () => {
  it('takes it when play starts', async () => { input.lock(); await settle(); expect(input.locked).toBe(true); });
  it('tries again after a refusal, without being told', async () => {
    page.says = 'no'; input.lock(); await settle(); expect(input.locked).toBe(false);
    page.says = 'yes'; await settle(1500); expect(input.locked).toBe(true);
  });
  it('tries again on any key, however often it was refused', async () => {
    page.says = 'no'; input.lock(); for (let i = 0; i < 20; i++) { key('KeyW'); await settle(500); }
    page.says = 'yes'; key('KeyE'); await settle(); expect(input.locked).toBe(true);
  });
  it('does not wait for ever for an answer', async () => { page.says = 'nothing'; input.lock(); await settle(3000); page.says = 'yes'; key('KeyW'); await settle(); expect(input.locked).toBe(true); });
  it('keeps it when a menu opens and shuts in one breath', async () => { input.lock(); await settle(); input.unlock(); input.lock(); await settle(1500); expect(input.locked).toBe(true); });
  it('leaves it alone in a menu', async () => { input.lock(); await settle(); input.unlock(); await settle(); input.enabled = false; const n = page.asked; key('KeyW'); await settle(5000); expect(page.asked).toBe(n); });
  it('takes it back after Escape if play goes on', async () => { input.onUnlock = () => true; input.lock(); await settle(); page.exitPointerLock(); await settle(1500); expect(input.locked).toBe(true); });
  it('says so once when it cannot have it, and then lets clicks be shots', async () => {
    const said = vi.fn(); input.onRefused = said; page.says = 'no'; input.lock(); await settle(20_000); expect(said).toHaveBeenCalledTimes(1);
    fire(el, 'mousedown', { button: 0 }); expect(input.pressed('Mouse0')).toBe(true);
  });
  it('still looks round without it', () => { fire(win, 'mousemove', { movementX: 30, movementY: 0, clientX: 500, clientY: 400 }); expect(input.dx).toBe(30); });
  it('ignores a leap no hand could make', () => { fire(win, 'mousemove', { movementX: 900, movementY: 0, clientX: 500, clientY: 400 }); expect(input.dx).toBe(0); });
});

describe('steering', () => {
  it('steers with the arrows and straightens up after', () => {
    key('ArrowRight'); for (let i = 0; i < 60; i++) input.steer(1 / 60, 1); expect(input.stick.x).toBeGreaterThan(0.8);
    key('ArrowRight', false); for (let i = 0; i < 60; i++) input.steer(1 / 60, 1); expect(Math.abs(input.stick.x)).toBeLessThan(0.05);
  });
  it('lets go of every key when the window is left', () => { key('KeyW'); fire(win, 'blur'); expect(input.held('KeyW')).toBe(false); });
  it('counts a wheel notch as one, and a slow trackpad as few', () => {
    fire(win, 'wheel', { deltaY: 100, deltaMode: 0 }); expect(input.wheel).toBe(1); input.endFrame();
    for (let i = 0; i < 25; i++) fire(win, 'wheel', { deltaY: 4, deltaMode: 0 }); expect(input.wheel).toBeLessThanOrEqual(2); expect(input.wheel).toBeGreaterThan(0);
  });
});
