/** By star, world and site: what has been done there. `seen` is on the list too. The oldest first, and the first to be forgotten. */
export interface FieldSave {
  sites: Record<string, string[]>;
  /** What a shrine gave, and when it wears off, on the purse's clock. */
  boon?: { kind: 'light' | 'ward'; until: number };
  /** Which of the things people left lying about have been read: stories.ts. */
  read?: string[];
}
export const freshField = (): FieldSave => ({ sites: {} });
