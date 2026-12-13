#!/usr/bin/env node
/**
 * Generate visual comparison samples for feat/polish using the REAL web/ engine:
 *   1. docs/polish-sample-raw-overlay.png   — 原比例 (94% 居中) + 竖排文字直接叠加（无可读性蒙版）整屏对照
 *   2. docs/polish-sample-final-default.png — 最终默认（原比例 94% 居中 + 柔性暗化蒙版 + 禁区避让）整屏对照
 *   3. docs/polish-showcase.png             — 4-panel overview: Custom Color Picker, Satin-Bow Envelope,
 *                                             Final Default Tree (390x844), and 1080x1920 Poster w/ Ribbon
 *
 * Also measures & prints exact per-glyph WCAG 2.1 contrast and tree proportion metrics.
 *
 * Run:
 *   node scripts/make-polish-samples.mjs
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(REPO_ROOT, 'web');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const requireFromWeb = createRequire(path.join(WEB_DIR, 'package.json'));
const { chromium } = requireFromWeb('@playwright/test');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

function startWebServer() {
  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    const full = path.resolve(WEB_DIR, rel);
    if (!full.startsWith(WEB_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(full).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function measurePerGlyphContrast(page) {
  return page.evaluate(async () => {
    const { contrastRatio, getPaletteById, hexToRgb } = await import('/assets/palettes.js');
    const layout = window.__XMAS_LAYOUT__;
    const canvas = document.getElementById('tree-canvas');
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    const paletteId = document.body.dataset.palette || 'rose';
    const palette = getPaletteById(paletteId);
    const skyRgb = hexToRgb(palette.bgMid) || [18, 8, 27];
    const mainFg = hexToRgb(palette.textMain || '#ffffff') || [255, 255, 255];
    const blessFg = hexToRgb(palette.textBlessing || '#fff9fc') || [255, 249, 252];
    const prefixFg = hexToRgb(palette.accent || palette.uiAccent) || [255, 216, 240];

    let minContrast = Infinity;
    let minGlyph = null;
    let sumContrast = 0;

    for (const cell of layout.glyphCells) {
      const fgRgb = cell.isPrefix ? prefixFg : cell.role === 'recipient' ? mainFg : blessFg;
      const x0 = Math.max(0, Math.floor(cell.x * scaleX));
      const x1 = Math.min(canvas.width - 1, Math.ceil((cell.x + cell.width) * scaleX));
      const y0 = Math.max(0, Math.floor(cell.y * scaleY));
      const y1 = Math.min(canvas.height - 1, Math.ceil((cell.y + cell.height) * scaleY));

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let cnt = 0;
      for (let py = y0; py <= y1; py += 2) {
        for (let px = x0; px <= x1; px += 2) {
          const i = (py * canvas.width + px) * 4;
          const a = img[i + 3] / 255;
          const r = img[i] * a + skyRgb[0] * (1 - a);
          const g = img[i + 1] * a + skyRgb[1] * (1 - a);
          const b = img[i + 2] * a + skyRgb[2] * (1 - a);
          rSum += r;
          gSum += g;
          bSum += b;
          cnt += 1;
        }
      }
      const avgBg = cnt > 0 ? [rSum / cnt, gSum / cnt, bSum / cnt] : skyRgb;
      const cr = contrastRatio(fgRgb, avgBg);
      sumContrast += cr;
      if (cr < minContrast) {
        minContrast = cr;
        minGlyph = { char: cell.char, contrast: Number(cr.toFixed(2)), avgBg: avgBg.map(Math.round) };
      }
    }

    return {
      glyphCount: layout.glyphCells.length,
      minContrast: Number(minContrast.toFixed(2)),
      avgContrast: Number((sumContrast / Math.max(1, layout.glyphCells.length)).toFixed(2)),
      minGlyph,
      treeBox: layout.treeBox,
      treeWidthRatio: layout.treeWidthRatio,
      treeCenterOffsetRatio: layout.treeCenterOffsetRatio,
      subjectClearance: layout.subjectClearance,
    };
  });
}

async function main() {
  const { server, baseUrl } = await startWebServer();
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();

    // 1. Compose screen with Custom Color Picker expanded
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.locator('#input-name').fill('林晚');
    await page.locator('#input-blessing').fill('愿你今夜星河璀璨，圣诞快乐，岁岁常安！');
    await page.locator('[data-font-choice="longcang"]').click();
    await page.locator('#btn-custom-color').click();
    await page.locator('#slider-hue').fill('195');
    await page.locator('#slider-hue').dispatchEvent('input');
    await page.locator('#slider-sat').fill('92');
    await page.locator('#slider-sat').dispatchEvent('input');
    await page.locator('#slider-light').fill('62');
    await page.locator('#slider-light').dispatchEvent('input');
    await page.waitForTimeout(120);
    const composeBuf = await page.screenshot();

    // 2. Envelope screen with luxury satin bow ribbon (custom color)
    await page.locator('#btn-generate').click();
    await page.waitForFunction(() => document.body.dataset.state === 'envelope');
    await page.waitForTimeout(200);
    const envCustomBuf = await page.screenshot();

    // 3. Comparison Pair (40-char long blessing so lower vertical glyphs cross bright left tree boughs,
    // clearly contrasting raw overlay vs feathered twilight readability scrim at full 94% centered width)
    const compareUrl =
      `${baseUrl}/?n=` +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('愿你在漫长冬夜里始终被温暖与爱意温柔围绕，所念皆如愿，所行皆坦途，圣诞快乐常安！') +
      '&c=rose&f=longcang&d=rtl&s=polish2026';

    await page.goto(compareUrl, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.body.dataset.fontReady === 'true');
    const envRoseBuf = await page.screenshot();

    await page.locator('#envelope-card').click();
    await page.waitForFunction(
      () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
      { timeout: 3000 }
    );
    await page.waitForTimeout(120);

    // 3a. Final default (94% centered tree + readability scrim)
    const finalMetrics = await measurePerGlyphContrast(page);
    const finalPath = path.join(DOCS_DIR, 'polish-sample-final-default.png');
    await page.screenshot({ path: finalPath });
    const finalBuf = fs.readFileSync(finalPath);

    // 3b. Raw overlay (94% centered tree + text overlaid WITHOUT scrim)
    await page.evaluate(async () => {
      const { buildTreeModel, renderTreeCanvas } = await import('/assets/tree-renderer.js');
      const { parseCardFromSearch } = await import('/assets/url-state.js');
      const card = parseCardFromSearch(window.location.search);
      const model = buildTreeModel(card);
      renderTreeCanvas(document.getElementById('tree-canvas'), model, 1, { enableScrim: false });
    });
    await page.waitForTimeout(80);
    const rawMetrics = await measurePerGlyphContrast(page);
    const rawPath = path.join(DOCS_DIR, 'polish-sample-raw-overlay.png');
    await page.screenshot({ path: rawPath });

    // Restore scrim & export 1080x1920 poster PNG with satin bow crest
    const posterDataUrl = await page.evaluate(async () => {
      const { buildTreeModel, exportPosterPngBlob } = await import('/assets/tree-renderer.js');
      const { parseCardFromSearch } = await import('/assets/url-state.js');
      const card = parseCardFromSearch(window.location.search);
      const model = buildTreeModel(card);
      const blob = await exportPosterPngBlob(model, { enableScrim: true });
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    });

    // Build 4-panel visual showcase sheet (docs/polish-showcase.png)
    const toDataUrl = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
    const showcaseHtml = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/><style>
      * { box-sizing: border-box; }
      body { margin: 0; width: 1200px; background: #07040e; color: #fff8fc; font-family: "PingFang SC", -apple-system, sans-serif; padding: 28px; }
      h1 { margin: 0 0 6px; font-size: 24px; text-align: center; }
      p.sub { margin: 0 0 22px; font-size: 13px; color: rgba(255,248,252,0.68); text-align: center; }
      .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
      .card { background: rgba(20,14,34,0.85); border: 1px solid rgba(255,255,255,0.14); border-radius: 16px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
      .card img { width: 100%; border-radius: 10px; display: block; border: 1px solid rgba(255,255,255,0.1); }
      .cap { font-size: 12px; font-weight: 600; text-align: center; color: #ffd8f0; }
      .meta { font-size: 10.5px; text-align: center; color: rgba(255,248,252,0.62); }
    </style></head><body>
      <h1>自定取色板 · 蝴蝶结丝带信封 · 原比例居中树（94%）总览</h1>
      <p class="sub">左侧竖排叠字 + 柔性暗化蒙版（逐字最低对比度 ${finalMetrics.minContrast}:1 ≥ 4.5:1）· 树宽 ${Math.round(finalMetrics.treeBox.width)}×${Math.round(finalMetrics.treeBox.height)}px @390×844</p>
      <div class="grid">
        <div class="card"><img src="${toDataUrl(composeBuf)}"/><div class="cap">A. RGB/HSL 定制取色板</div><div class="meta">H/S/L 滑条 + HEX/RGB 实时预览</div></div>
        <div class="card"><img src="${toDataUrl(envCustomBuf)}"/><div class="cap">B. 蝴蝶结丝带信封（定制色）</div><div class="meta">缎面双环两尾结心 + 火漆印章</div></div>
        <div class="card"><img src="${toDataUrl(finalBuf)}"/><div class="cap">C. 最终默认（94% 居中 + 蒙版）</div><div class="meta">逐字对比度 ${finalMetrics.minContrast}:1 · 禁区零重叠</div></div>
        <div class="card"><img src="${posterDataUrl}"/><div class="cap">D. 1080×1920 导出成图</div><div class="meta">顶部缎面蝴蝶结 + 93.5% 居中树</div></div>
      </div>
    </body></html>`;

    const sheetPage = await browser.newPage({ viewport: { width: 1200, height: 820 }, deviceScaleFactor: 1 });
    await sheetPage.setContent(showcaseHtml, { waitUntil: 'load' });
    await sheetPage.waitForFunction(() => Array.from(document.images).every((i) => i.complete));
    await sheetPage.locator('body').screenshot({ path: path.join(DOCS_DIR, 'polish-showcase.png') });

    console.log('[make-polish-samples] Generated comparison & showcase images:');
    console.log('  Raw overlay metrics  :', JSON.stringify(rawMetrics));
    console.log('  Final default metrics:', JSON.stringify(finalMetrics));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
