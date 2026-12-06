// Copies the compact authored cutouts from the web game and regenerates the bundled require map.
// Run from apps/wild-mobile after creatures/authored/pack_parts.py changes the art: node scripts/sync-cutouts.mjs
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'

const source = '../wild/public/menagerie'
const target = 'assets/menagerie'
rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
const files = readdirSync(source).filter((file) => file.includes('.field.') && file.endsWith('.webp')).sort()
for (const file of files) copyFileSync(`${source}/${file}`, `${target}/${file}`)
const lines = files.map((file) => `  ${JSON.stringify(file.split('.field.')[0])}: require(${JSON.stringify(`../../../${target}/${file}`)}),`)
writeFileSync('src/features/creatures/cutouts.ts', `// Generated from apps/wild/public/menagerie/*.field.*.webp (the compact authored cutouts, ${files.length} files).
// Regenerate after pack_parts.py: copy the .field files into assets/menagerie and rerun scripts/sync-cutouts.mjs.
/* eslint-disable @typescript-eslint/no-require-imports */
export const fieldCutouts: Record<string, number> = {
${lines.join('\n')}
}
`)
console.log(`synced ${files.length} cutouts`)
