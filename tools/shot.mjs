// Headless screenshots: node tools/shot.mjs <script.mjs>. The script default-exports async (page, shot, base).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
const engines = createRequire(import.meta.url)('playwright');
const [, , file, ...args] = process.argv;
const out = process.env.SHOTS ?? 'shots';
mkdirSync(out, { recursive: true });
// ANGLE=metal draws with the card of a Mac; ENGINE=webkit is Safari's.
const browser = await engines[process.env.ENGINE ?? 'chromium'].launch(process.env.ENGINE ? {} : { args: process.env.ANGLE ? ['--use-gl=angle', `--use-angle=${process.env.ANGLE}`, '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.VW ?? 960), height: +(process.env.VH ?? 540) }, deviceScaleFactor: +(process.env.SCALE ?? 1) });
page.setDefaultTimeout(400000);
page.on('console', (m) => { if (['error', 'warning', 'info'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 9000)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 1500)));
// SKY=small bakes the galaxy small. It is most of the wait without a graphics card, and changes nothing else.
if (process.env.SKY === 'small') await page.route('**/render/pipeline.ts*', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/sky: ?\d+,(\s*)skySteps: ?\d+/g, 'sky: 256,$1skySteps: 24') }); });
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const mod = await import(pathToFileURL(file));
try { await mod.default(page, shot, process.env.BASE ?? 'http://localhost:5173/', args); } finally { await browser.close(); }
