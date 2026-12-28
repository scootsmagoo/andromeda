// Headless screenshots: node tools/shot.mjs <script.mjs>. The script default-exports async (page, shot, base).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , file, ...args] = process.argv;
const out = process.env.SHOTS ?? 'shots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.VW ?? 960), height: +(process.env.VH ?? 540) }, deviceScaleFactor: +(process.env.SCALE ?? 1) });
page.setDefaultTimeout(400000);
page.on('console', (m) => { if (['error', 'warning', 'info'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 1800)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 1500)));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const mod = await import(pathToFileURL(file));
try { await mod.default(page, shot, process.env.BASE ?? 'http://localhost:5173/', args); } finally { await browser.close(); }
