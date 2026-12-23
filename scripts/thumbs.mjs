// Makes web-sized previews of every gallery image before dev and build.
// Output goes to public/thumbs (git-ignored); originals stay untouched.
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = 'public/gallery';
const OUT = 'public/thumbs';
const IMAGE = /\.(png|jpe?g|webp|avif)$/i;

for (const slug of readdirSync(SRC)) {
  if (!statSync(join(SRC, slug)).isDirectory()) continue;
  mkdirSync(join(OUT, slug), { recursive: true });
  for (const file of readdirSync(join(SRC, slug)).filter(f => IMAGE.test(f))) {
    const from = join(SRC, slug, file);
    const to = join(OUT, slug, `${file}.webp`);
    if (existsSync(to) && statSync(to).mtimeMs > statSync(from).mtimeMs) continue;
    try {
      await sharp(from).rotate().resize({ width: 900, withoutEnlargement: true }).webp({ quality: 76 }).toFile(to);
    } catch (err) {
      console.warn(`[thumbs] skipped ${from}: ${err.message}`);
    }
  }
}
