/** By star, world and site: what has been done there. `seen` is on the list too. The oldest first, and the first to be forgotten. */
export interface FieldSave { sites: Record<string, string[]> }
export const freshField = (): FieldSave => ({ sites: {} });
