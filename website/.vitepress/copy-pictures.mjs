// Puts the repository's pictures where the site serves them, before each build or dev server start:
// the README pictures (docs/*.png, made by scripts/demo.mjs) into public/img/, and the app's icon
// (icons/icon.svg) into public/. They are kept once, where they are; the copies are not committed
// (.gitignore), so the site always shows the pictures the repository has.

import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const IMG = join(PUBLIC, 'img');

rmSync(IMG, { recursive: true, force: true });
mkdirSync(IMG, { recursive: true });
const pictures = readdirSync(join(ROOT, 'docs')).filter((name) => name.endsWith('.png'));
for (const name of pictures) copyFileSync(join(ROOT, 'docs', name), join(IMG, name));
copyFileSync(join(ROOT, 'icons', 'icon.svg'), join(PUBLIC, 'icon.svg'));
console.log(`Copied ${pictures.length} pictures from docs/ and icons/icon.svg into website/public/`);
