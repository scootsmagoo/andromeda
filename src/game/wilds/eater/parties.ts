/** How many come to each of `calls` calls, if `n` are coming altogether. The later ones are the bigger ones. */
export const parties = (n: number, calls: number): number[] => Array.from({ length: calls }, (_, i) => Math.floor(((i + 1) * n) / calls) - Math.floor((i * n) / calls));
