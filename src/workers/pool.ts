import type { Terrain } from '../universe/terrain';
import type { PlanetDef } from '../universe/types';
import { build, makeTerrains, type BuildRequest, type BuildResult } from './build';
import GenWorker from './gen.worker?worker&inline';

interface Job { id: number; req: BuildRequest; priority: number; done: (r: BuildResult) => void; cancelled: boolean }

/**
 * Sends terrain work to background threads, nearest first. If workers are blocked
 * (some sandboxes do that) it falls back to small slices on the main thread.
 */
export class BuildPool {
  private workers: { w: Worker; busy: number }[] = [];
  private queue: Job[] = [];
  private running = new Map<number, Job>();
  private next = 1;
  private epoch = 0;
  private local: Map<number, Terrain> | null = null;
  private planets: PlanetDef[] = [];

  constructor() {
    const n = Math.min(8, Math.max(2, (navigator.hardwareConcurrency || 4) - 2));
    try {
      for (let i = 0; i < n; i++) {
        const entry = { w: new GenWorker(), busy: 0 };
        entry.w.onmessage = (e: MessageEvent<{ id: number; res: BuildResult | null }>) => {
          entry.busy--;
          const job = this.running.get(e.data.id);
          this.running.delete(e.data.id);
          if (job && !job.cancelled && e.data.res) job.done(e.data.res);
          this.pump();
        };
        entry.w.onerror = () => this.fallBack();
        this.workers.push(entry);
      }
    } catch {
      this.fallBack();
    }
  }

  private fallBack() {
    if (!this.workers.length && this.local) return;
    for (const { w } of this.workers) w.terminate();
    this.workers = [];
    this.queue.push(...this.running.values());
    this.running.clear();
    this.local = makeTerrains(this.planets);
  }

  setSystem(planets: PlanetDef[]) {
    this.planets = planets;
    this.epoch++;
    this.queue.length = 0;
    for (const j of this.running.values()) j.cancelled = true;
    if (this.local) this.local = makeTerrains(planets);
    for (const { w } of this.workers) w.postMessage({ type: 'system', epoch: this.epoch, planets });
  }

  /** Lower priority numbers run first. Returns a handle for reprioritising or cancelling. */
  request(req: BuildRequest, priority: number, done: (r: BuildResult) => void): Job {
    const job: Job = { id: this.next++, req, priority, done, cancelled: false };
    this.queue.push(job);
    return job;
  }

  get pending() {
    return this.queue.length + this.running.size;
  }

  /** Whether any of the ground still to come would be plainly missed: its pieces are due for splitting at about 3. */
  get urgent() { const l = (j: Job) => !j.cancelled && j.req.kind === 'chunk' && j.priority < 1; return this.queue.some(l) || [...this.running.values()].some(l); }

  /** Call once a frame, after all requests are in. */
  pump() {
    if (this.queue.length > 1) {
      this.queue = this.queue.filter((j) => !j.cancelled);
      this.queue.sort((a, b) => b.priority - a.priority);
    }
    if (this.local) {
      const t0 = performance.now();
      while (this.queue.length && performance.now() - t0 < 7) {
        const j = this.queue.pop()!;
        if (!j.cancelled) j.done(build(this.local, j.req));
      }
      return;
    }
    for (let depth = 0; depth < 2; depth++)
      for (const entry of this.workers) {
        if (entry.busy > depth) continue;
        const j = this.queue.pop();
        if (!j) return;
        if (j.cancelled) continue;
        entry.busy++;
        this.running.set(j.id, j);
        entry.w.postMessage({ type: 'job', epoch: this.epoch, id: j.id, req: j.req });
      }
  }
}
export type BuildJob = Job;
