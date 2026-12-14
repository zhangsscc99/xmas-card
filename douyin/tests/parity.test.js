import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { parity } from '../../scripts/douyin-parity.mjs';

const root = new URL('../', import.meta.url);
const shared = new URL('shared/', root);
const web = new URL('../web/assets/', root);
const files = ['ambient-fx.js', 'card-layout.js', 'fonts.js', 'palettes.js', 'prng.js', 'tree-renderer.js'];
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');

test('shared 与 web 同名文件及 SHARED.sha256 完全一致', () => {
  const hint = '禁止手改副本，请跑 npm run sync-shared';
  assert.deepEqual(readdirSync(shared).sort(), ['SHARED.sha256', ...files], hint);
  let manifest = '';
  for (const name of files) {
    const hash = digest(new URL(name, web));
    assert.equal(digest(new URL(name, shared)), hash, name + '：' + hint);
    manifest += hash + '  ' + name + '\n';
  }
  assert.equal(readFileSync(new URL('SHARED.sha256', shared), 'utf8'), manifest, hint);
});

test('无自绘树体、信封或横排布局，场景通过共享入口合成', () => {
  function scan(dir) {
    for (const entry of readdirSync(dir, {withFileTypes:true})) {
      if (entry.name.startsWith('.') || ['node_modules','tests','shared'].includes(entry.name)) continue;
      const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
      if (entry.isDirectory()) scan(file);
      else if (/\.m?js$/.test(entry.name)) {
        const source = readFileSync(file, 'utf8');
        assert.doesNotMatch(source, /drawTree|drawChristmasTree|fillStar|drawEnvelope|drawSatinBow|coneRadiusAt|spiralTurns|ribbonPoints|foliageDots/, file.pathname);
        assert.doesNotMatch(source, /(?:function|const|let|class)\s+(?:buildTreeModel|renderTree\w*|computeCardLayout|computeTreeGeometry|drawHorizontalText\w*|splitBlessingLines)\b/, file.pathname);
        if (file.pathname.includes('/scenes/')) assert.doesNotMatch(source, /create(?:Linear|Radial)Gradient/);
      }
    }
  }
  scan(root);
  const stage = readFileSync(new URL('stage.js', root), 'utf8');
  assert.match(stage, /from '.\/shared\/tree-renderer.js'/);
  assert.match(stage, /from '.\/shared\/card-layout.js'/);
  assert.match(readFileSync(new URL('scenes/detail.js', root), 'utf8'), /showCard\(ctx, app, getCurrentTreeSpec\(\)/);
});

test('三组实渲染像素差 ≤5%，SSIM ≥0.95，树体 RGBA 一致', async () => {
  const rows = await parity();
  assert.equal(rows.length, 3);
  for (const {card, diff, ssim, treePixels, different, layerDiff} of rows) {
    assert.ok(treePixels > 30000, card.palette + ' 树层为空或不完整');
    assert.equal(different, 0, card.palette + ' 树像素发生变化');
    assert.ok(layerDiff <= 0.05, card.palette + ' 透明层 RGBA 差异 ' + layerDiff);
    assert.ok(diff <= 0.05, card.palette + ' 像素差 ' + diff);
    assert.ok(ssim >= 0.95, card.palette + ' SSIM ' + ssim);
  }
});
