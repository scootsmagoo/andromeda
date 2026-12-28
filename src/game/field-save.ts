/** By star, world and site: what has been done there. `seen` is on the list too. The oldest first, and the first to be forgotten. */
export interface FieldSave {
  sites: Record<string, string[]>;
  /** What a shrine gave, and when it wears off, on the purse's clock. */
  boon?: { kind: 'light' | 'ward'; until: number };
  /** Which of the things people left lying about have been read: stories.ts. */
  read?: string[];
  /** Finds that are gone, and plants picked with when. See touched.ts, which keeps both short. */ taken?: number[]; picked?: [id: number, clock: number][];
}
export const freshField = (): FieldSave => ({ sites: {} });
