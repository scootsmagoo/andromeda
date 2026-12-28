/** By star, world and site: what has been done there. `seen` is on the list too. The oldest first, and the first to be forgotten. */
export interface FieldSave {
  sites: Record<string, string[]>;
  /** Finds that are gone, and plants picked with when. See touched.ts, which keeps both short. */ taken?: number[]; picked?: [id: number, clock: number][];
}
export const freshField = (): FieldSave => ({ sites: {} });
