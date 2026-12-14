import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const source = new URL('../web/assets/', import.meta.url);
const dest = new URL('../douyin/shared/', import.meta.url);
await mkdir(dest, { recursive: true });
const files = ['ambient-fx.js', 'card-layout.js', 'fonts.js', 'palettes.js', 'prng.js', 'tree-renderer.js'];
let manifest = '';
for (const file of files) {
  const target = new URL(file, dest);
  await copyFile(new URL(file, source), target);
  const hash = createHash('sha256').update(await readFile(target)).digest('hex');
  manifest += `${hash}  ${file}\n`;
}
await writeFile(new URL('SHARED.sha256', dest), manifest);
process.stdout.write(manifest);
