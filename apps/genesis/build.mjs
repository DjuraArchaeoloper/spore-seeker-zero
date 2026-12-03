import { mkdir, cp, copyFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const sources = ['server.mjs', 'tides.mjs', 'public/app.mjs', 'public/engine.mjs'];
for (const file of sources) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await cp('public', 'dist/public', { recursive: true });
for (const file of sources.slice(0, 2)) await copyFile(file, 'dist/' + file);
console.log('Built dist/ (server and browser assets)');
