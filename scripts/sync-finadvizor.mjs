// Copies the FinAdvizor app into public/finadvizor/ and adds the home badge.
//   node scripts/sync-finadvizor.mjs [path to a finadvizor checkout]   (default ../finadvizor)
// Source: https://github.com/Mr-Saikiran/finadvizor
import { cp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(process.argv[2] || join(root, '..', 'finadvizor'));
const dest = join(root, 'public', 'finadvizor');

await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });
for (const part of ['css', 'js', 'img']) await cp(join(src, part), join(dest, part), { recursive: true });

const html = await readFile(join(src, 'index.html'), 'utf8');
if (!html.includes('</body>')) throw new Error(`${src}/index.html has no </body>`);
await writeFile(join(dest, 'index.html'), html.replace('</body>', '<script src="/home-badge.js" defer></script>\n</body>'));

console.log(`public/finadvizor/ ← ${src}`);
