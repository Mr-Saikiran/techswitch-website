// Copies the Wealthily app (formerly FinAdvizor) into public/wealthily/ and adds the home badge.
//   node scripts/sync-wealthily.mjs [path to a wealthily checkout]   (default ../wealthily, else ../finadvizor)
// Source: https://github.com/Mr-Saikiran/wealthily
import { cp, readFile, rm, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const exists = (p) => access(join(p, 'index.html')).then(() => true, () => false);
const src = resolve(process.argv[2] || ((await exists(join(root, '..', 'wealthily'))) ? join(root, '..', 'wealthily') : join(root, '..', 'finadvizor')));
const dest = join(root, 'public', 'wealthily');

await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });
for (const part of ['css', 'js', 'img']) await cp(join(src, part), join(dest, part), { recursive: true });

const html = await readFile(join(src, 'index.html'), 'utf8');
if (!html.includes('</body>')) throw new Error(`${src}/index.html has no </body>`);
await writeFile(join(dest, 'index.html'), html.replace('</body>', '<script src="/home-badge.js" defer></script>\n</body>'));

console.log(`public/wealthily/ ← ${src}`);
