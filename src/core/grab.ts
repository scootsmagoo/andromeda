/** Reads an asset file. In the single-file build they are inside the page, where some hosts allow no fetching at all, not even of that. */
export async function grab(url: string): Promise<Uint8Array<ArrayBuffer>> {
  if (url.startsWith('data:')) { const s = atob(url.slice(url.indexOf(',') + 1)), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return new Uint8Array(await r.arrayBuffer());
}
/** The same, for files that were gzipped by us. Some servers unpack them on the way. */
export async function unzip(url: string): Promise<ArrayBuffer> {
  const b = await grab(url);
  return b[0] === 0x1f && b[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer;
}
