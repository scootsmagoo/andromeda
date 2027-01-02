// A whole life in one go, shut and opened again between its parts: each part is played in a page that has been loaded afresh from what the one before it saved.
// SAVE=/tmp/x.json node tools/shot.mjs tools/prime-life.mjs story start fray r:chalk ...   or   ... service join doors pay ...   NAME=value among the parts sets it for those that follow (WAY=down GIVE=1).
import { existsSync, unlinkSync } from 'node:fs';
export default async (page, shot, base, args) => {
  const [which, ...parts] = args, run = (await import(which === 'story' ? './prime-story.mjs' : './prime-service.mjs')).default; if (['start', 'join'].includes(parts[0]) && existsSync(process.env.SAVE)) unlinkSync(process.env.SAVE);
  for (const p of parts) { const e = /^([A-Z]+)=(.*)$/.exec(p); if (e) { process.env[e[1]] = e[2]; continue; } const t = Date.now(); console.log(`==== ${p}`); page.removeAllListeners('pageerror'); try { await run(page, shot, base, [p]); } catch (x) { console.log('STOPPED', p, x.message.slice(0, 400)); } console.log(`==== ${((Date.now() - t) / 1000).toFixed(0)}s`); }
};
