import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { readContent } from './content.mjs';

const root = new URL('../', import.meta.url);
const dist = new URL('./dist/', root);
const { rows, assets } = await readContent(fileURLToPath(new URL('./content/', root)));
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(new URL('./web/', root), dist, { recursive: true });
await mkdir(new URL('data/', dist));
await mkdir(new URL('media/', dist));
await writeFile(new URL('data/places.json', dist), JSON.stringify(rows, null, 2) + '\n');
for (const [name, file] of assets) await cp(file, new URL('media/' + name, dist));
console.log('MoonEaten: ' + rows.length + ' 家正式店铺，' + assets.size + ' 张图片');
