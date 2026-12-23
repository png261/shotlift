// Produces the images used by the site (docs/assets) from the real captures in marketing/captures.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT, CAPTURES } from './lib.mjs';

const OUT = join(ROOT, 'docs', 'assets');
mkdirSync(OUT, { recursive: true });
const webp = (name, src, width, crop) => {
  let img = sharp(join(CAPTURES, src));
  if (crop) img = img.extract(crop);
  return img.resize({ width, withoutEnlargement: true }).webp({ quality: 90 }).toFile(join(OUT, name + '.webp')).then((i) => console.log(name + '.webp', i.width + 'x' + i.height));
};
await Promise.all([
  webp('editor-light', 'editor-light.png', 1920),
  webp('editor-dark', 'editor-dark.png', 1920),
  webp('before', 'source-app.png', 1200),
  webp('after', 'export-sunrise.png', 1400),
  webp('panel-light', 'panel-free-light.png', 656, { left: 0, top: 0, width: 656, height: 1150 }),
  webp('panel-dark', 'panel-free-dark.png', 656, { left: 0, top: 0, width: 656, height: 1150 }),
  webp('ratio-auto', 'export-mist.png', 900),
  webp('ratio-wide', 'export-sunrise-wide.png', 900),
  webp('ratio-square', 'export-ink-square.png', 700),
  webp('code', 'export-ocean-code.png', 1200),
  webp('pro-aurora', 'export-pro-aurora.png', 900),
  webp('pro-dusk', 'export-pro-dusk.png', 900),
  webp('pro-peach', 'export-pro-peach.png', 900),
]);
copyFileSync(join(ROOT, 'assets', 'icon.svg'), join(OUT, 'icon.svg'));
copyFileSync(join(ROOT, 'public', 'icon', '32.png'), join(OUT, 'favicon-32.png'));
await sharp(join(ROOT, 'assets', 'icon.svg'), { density: 300 }).resize(180, 180).flatten({ background: '#ffffff' }).png().toFile(join(OUT, 'apple-touch-icon.png'));
