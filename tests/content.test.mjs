import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readContent, renderReview } from '../scripts/content.mjs';
import { validatePlaces } from '../web/assets/nearby.mjs';

test('an authored entry compiles article, ratings, dishes and sibling images', async t => {
  const root=await mkdtemp(join(tmpdir(),'moon-content-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const region=join(root,'三河市'), images=join(region,'店名');
  await mkdir(images,{recursive:true});
  const cover=join(images,'封面.webp');
  await writeFile(cover,'test fixture');
  await writeFile(join(region,'店名.md'), [
    '---','name: 店名','region: 三河市','cuisine: 川菜','scores:',
    '  overall: 8','  taste: 9','image: ./店名/封面.webp','images:',
    '  - file: ./店名/封面.webp','    caption: 店面','dishes:',
    '  - name: 木须肉','    price: 12','---','','## 到店感受','','好吃。'
  ].join('\n'));
  const {rows,assets}=await readContent(root);
  const [p]=rows;
  assert.equal(p.scores.overall,8);
  assert.equal(p.city,'三河市');
  assert.equal(p.dishes[0].price,12);
  assert.match(p.reviewHtml, /<h2>到店感受<\/h2>/);
  assert.equal(assets.get(p.image.split('/').at(-1)),cover);
  assert.equal(p.images[0].file,p.image);
  assert.equal(validatePlaces(rows).valid[0].id,p.id);
});

test('drafts not compiled; partial records accepted; images restricted to sibling directory', async t => {
  const root=await mkdtemp(join(tmpdir(),'moon-content-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'北京'));
  const file=join(root,'北京','店名.md');
  const meta='---\nname: 店名\ncuisine: 面食\n';
  await writeFile(file,meta+'status: draft\n---\n');
  assert.deepEqual((await readContent(root)).rows,[]);
  await writeFile(file,meta+'---\n\n没有评分的数据。');
  const {rows}=await readContent(root);
  assert.equal(rows[0].scores.overall,null);
  assert.equal(validatePlaces(rows).valid.length,1);
  await writeFile(file,meta+'image: ./店名/../外部.webp\n---\n');
  await assert.rejects(readContent(root), /不支持的图片路径/);
  await writeFile(file,meta+'scores: 8\n  taste: 9\n---\n');
  await assert.rejects(readContent(root), /北京\/店名\.md/);
});

test('review renders Markdown without active HTML or unsafe link destinations', () => {
  const html=renderReview('# 店名\n\n## 到店\n\n**推荐** <script>window.alert(1)</script>\n\n[网址](https://example.com) [无效](javascript:alert%281%29)');
  assert.match(html, /<strong>推荐<\/strong>/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.doesNotMatch(html, /<script|javascript:|window\.alert|<h1/);
});
