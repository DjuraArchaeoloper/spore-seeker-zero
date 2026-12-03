import { mkdir, cp, copyFile, rm, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const sources = ['server.mjs', 'tides.mjs', 'public/app.mjs', 'public/engine.mjs'];
for (const file of sources) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
for (const asset of ['index.html', 'styles.css', 'seafloor.webp', 'display.woff2', 'display-italic.woff2', 'body.woff2', 'mono.woff2']) {
  await access('public/' + asset);
}
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await cp('public', 'dist/public', { recursive: true });
for (const file of sources.slice(0, 2)) await copyFile(file, 'dist/' + file);
await mkdir('dist/licenses');
for (const font of ['ibmplexmono', 'instrumentserif', 'inter']) {
  await copyFile('docs/' + font + '-OFL.txt', 'dist/licenses/' + font + '-OFL.txt');
}
console.log('Built dist/ (server and browser assets)');
