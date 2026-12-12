import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, extname, join, relative } from 'node:path';
import { parse } from 'yaml';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { hasPoint } from '../web/assets/nearby.mjs';

export const dimensions = ['taste', 'value', 'environment', 'service'];
const text = (value) => typeof value === 'string' ? value.trim() : '';
const required = (value, field) => {
  if (!text(value)) throw Error(field + ' 必须填写文字');
  return text(value);
};
const number = (value, field, max = Infinity) => {
  if (value == null) return null;
  if (!Number.isFinite(value) || value < 0 || value > max) throw Error(field + ' 数值无效');
  return value;
};
const array = (value, field) => {
  if (value == null) return [];
  if (!Array.isArray(value)) throw Error(field + ' 必须是列表');
  return value;
};
const idFrom = (value) => createHash('sha256').update(value).digest('hex').slice(0, 24);

export function renderReview(body) {
  return sanitizeHtml(marked.parse(body.replace(/^\s*# [^\r\n]+\s*(?:\r?\n|$)/, '')), {
    allowedTags: ['p', 'br', 'h2', 'h3', 'h4', 'strong', 'em', 'del', 'ul', 'ol', 'li',
      'blockquote', 'code', 'pre', 'hr', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    allowedAttributes: { a: ['href', 'title'], ol: ['start'] },
    allowedSchemes: ['https', 'http', 'mailto'],
    allowProtocolRelative: false,
  }).trim();
}

export async function readContent(root) {
  const rows = [], assets = new Map();
  const regions = await readdir(root, { withFileTypes: true });
  for (const region of regions.filter(r => r.isDirectory()).map(r => r.name).sort()) {
    const dir = join(root, region);
    const files = await readdir(dir, { withFileTypes: true });
    for (const {name: file} of files.filter(e => e.isFile() && e.name.endsWith('.md')).sort((a, b) => a.name.localeCompare(b.name, 'zh'))) {
      const store = basename(file, '.md'), source = join(dir, file);
      async function media(ref) {
        if (ref == null || ref === '') return '';
        if (typeof ref !== 'string' || !ref.startsWith('./' + store + '/')) {
          throw Error('图片必须放在同名目录：' + ref);
        }
        const name = ref.slice(store.length + 3);
        const ext = extname(name).toLowerCase();
        if (!name || name.includes('/') || name.includes('\\') || !['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif'].includes(ext)) {
          throw Error('不支持的图片路径：' + ref);
        }
        const folder = join(dir, store), from = join(folder, name);
        if (!(await lstat(folder)).isDirectory() || !(await lstat(from)).isFile()) {
          throw Error('图片必须为同名目录下的普通文件：' + ref);
        }
        const filename = idFrom(region + '/' + store + '/' + name) + ext;
        assets.set(filename, from);
        return '/media/' + filename;
      }
      try {
        const raw = await readFile(source, 'utf8');
        const match = raw.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*\r?$\n?([\s\S]*)/m);
        if (!match || match.index !== 0) throw Error('文件开头须有两条 --- 包围的 YAML');
        const m = parse(match[1], { uniqueKeys: true, maxAliasCount: 0 });
        if (!m || typeof m !== 'object' || Array.isArray(m)) throw Error('YAML 须为键值表');
        if (m.status === 'draft') continue;
        if (m.name !== store) throw Error('name 须与文件名一致');
        if (m.region != null && m.region !== region) throw Error('region 须与地区目录名一致');
        if (m.scores != null && (typeof m.scores !== 'object' || Array.isArray(m.scores))) throw Error('scores 须为键值表');
        const scores = Object.fromEntries(['overall', ...dimensions].map(key => [key, number(m.scores?.[key], 'scores.' + key, 10)]));
        const point = {lat: m.lat, lng: m.lng, coordinateSystem: m.coordinateSystem};
        if (Object.values(point).every(x => x != null) && !hasPoint(point)) throw Error('经纬度或坐标系无效');
        const images = await Promise.all(array(m.images, 'images').map(async (i) => ({
          file: await media(required(i?.file, 'images.file')), caption: text(i.caption), kind: text(i.kind),
        })));
        rows.push({
          id: idFrom(region + '/' + store),
          name: store, city: region, cuisine: required(m.cuisine, 'cuisine'),
          tags: array(m.tags, 'tags').map(t => required(t, 'tags 项')),
          address: text(m.address), visitedAt: text(m.visitedAt), takeout: typeof m.takeout === 'boolean' ? m.takeout : null,
          ...(hasPoint(point) ? point : {}),
          price: number(m.price, 'price'), scores,
          image: await media(m.image) || images[0]?.file || '', images,
          reviewHtml: renderReview(match[2]),
          dishes: await Promise.all(array(m.dishes, 'dishes').map(async (d) => ({
            name: required(d?.name, 'dishes.name'), score: number(d.score, 'dishes.score', 10),
            price: number(d.price, 'dishes.price'), image: await media(d.image), note: text(d.note),
            ...Object.fromEntries(['spicy', 'sweet', 'rich'].map(k => [k, number(d[k], 'dishes.' + k, 4)])),
            ingredients: array(d.ingredients, 'dishes.ingredients').map(i => required(i, '食材')),
          }))),
        });
      } catch (err) {
        throw new Error(relative(root, source) + '：' + err.message, { cause: err });
      }
    }
  }
  return { rows, assets };
}
