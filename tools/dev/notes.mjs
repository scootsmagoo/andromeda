// Puts the nth picture in out/ (or the log, first) into the notes of a GitHub run, in pieces: notes hold 4096 characters, and a step ten of them. mac-look.yml
import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
const [, , engine, n] = process.argv, all = readdirSync('out').filter((f) => f.endsWith('.png')).sort();
let name = 'log.txt', data = Buffer.from(readFileSync('out.log', 'utf8').slice(0, 27000));
if (+n) { const f = all[+n - 1]; if (!f) process.exit(0); name = f.replace('png', 'webp'); for (let q = 70; q > 5; q -= 8) { data = await sharp(`out/${f}`).resize(880, 1500, { fit: 'inside' }).webp({ quality: q, effort: 6 }).toBuffer(); if (data.length < 29000) break; } }
for (let i = 0; i * 2900 < data.length && i < 10; i++) console.log(`::notice title=${engine}-${name}-${i}::${data.subarray(i * 2900, (i + 1) * 2900).toString('base64')}`);
