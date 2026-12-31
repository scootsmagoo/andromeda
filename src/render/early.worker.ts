import { detailPixels, sheetPixels, volumePixels, type SheetJob } from './pixels';

export type EarlyOut = { detail: Uint8Array<ArrayBuffer>; volume: Uint8Array<ArrayBuffer> } | { job: SheetJob; map: Uint8Array<ArrayBuffer>; nor: Uint8Array<ArrayBuffer>; orm: Uint8Array<ArrayBuffer> };
const send = (m: EarlyOut, t: Uint8Array<ArrayBuffer>[]) => (self as unknown as { postMessage(m: EarlyOut, t: Transferable[]): void }).postMessage(m, t.map((a) => a.buffer));

let grain: Uint8Array<ArrayBuffer> | null = null, font: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent<{ font: string } | { jobs: SheetJob[] }>) => {
  if ('font' in e.data) {
    // The stencils on the hull are in the lettering of the interface. Without it they are in whatever there is.
    font = new FontFace('Barlow Semi Condensed', `url("${e.data.font}")`, { weight: '600' }).load().then((f) => (self as unknown as { fonts: FontFaceSet }).fonts.add(f)).catch(() => undefined);
    grain = detailPixels(); const detail = grain.slice(), volume = volumePixels(); send({ detail, volume }, [detail, volume]); return;
  }
  const { jobs } = e.data;
  void font.then(() => { for (const job of jobs) { const p = sheetPixels(job, grain!); send({ job, ...p }, [p.map, p.nor, p.orm]); } if (jobs.length) self.close(); }).catch((x) => setTimeout(() => { throw x; }));
};
