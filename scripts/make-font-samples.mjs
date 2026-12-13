#!/usr/bin/env node
/**
 * Generate docs/font-samples.png (width 1080px, 6 vertical rows) rendered with
 * the ACTUAL bundled WOFF2 subset fonts from web/assets/fonts/.
 *
 * Re-runnable anytime:
 *   node scripts/make-font-samples.mjs
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { FONTS } from '../web/assets/fonts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const FONTS_DIR = path.join(REPO_ROOT, 'web', 'assets', 'fonts');
const OUT_PNG = path.join(REPO_ROOT, 'docs', 'font-samples.png');
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Resolve playwright-core / @playwright/test from web/node_modules
const requireFromWeb = createRequire(path.join(REPO_ROOT, 'web', 'package.json'));
const { chromium } = requireFromWeb('@playwright/test');

const SAMPLE_NAME = '林晚';
const SAMPLE_BLESSING = '圣诞快乐，愿你万事胜意，岁岁常安';

function buildHtml(fontMeta) {
  const rowsHtml = fontMeta
    .map((f, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const defaultBadge = f.isDefault ? '<span class="badge-default">默认首屏</span>' : '<span class="badge-lazy">按需懒加载</span>';
      return `
      <article class="sample-row" data-font-id="${f.id}">
        <div class="row-meta">
          <div class="meta-left">
            <span class="row-index">${num}</span>
            <span class="font-title">${f.fullName || f.name}</span>
            <span class="font-en">${f.enName}</span>
            <span class="font-tag">${f.tag}</span>
            ${defaultBadge}
          </div>
          <div class="meta-right">
            <span class="font-size">${f.kb} KB (${f.bytes.toLocaleString()} B) · SIL OFL 1.1</span>
          </div>
        </div>
        <div class="sample-body" style="font-family: '${f.family}', sans-serif;">
          <div class="sample-name">To ${SAMPLE_NAME}</div>
          <div class="sample-blessing">“${SAMPLE_BLESSING}”</div>
        </div>
        <p class="row-desc">${f.desc}</p>
      </article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>xmas-card 6 款中文字体样张</title>
  <link rel="icon" href="data:," />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 1080px;
      background: radial-gradient(ellipse 80% 45% at 50% 10%, rgba(255, 121, 188, 0.16) 0%, transparent 65%),
                  linear-gradient(180deg, #06040b 0%, #11081b 52%, #050309 100%);
      color: #fff8fc;
      font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .sheet {
      width: 1080px;
      padding: 44px 48px 48px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .sheet-header {
      text-align: center;
      padding-bottom: 10px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }
    .eyebrow {
      margin: 0;
      font-size: 13px;
      letter-spacing: 0.28em;
      color: #ff79bc;
    }
    .title {
      margin: 10px 0 6px;
      font-size: 32px;
      font-weight: 600;
      letter-spacing: 0.04em;
    }
    .subtitle {
      margin: 0;
      font-size: 15px;
      color: rgba(246, 236, 248, 0.72);
    }
    .sample-row {
      padding: 22px 28px 20px;
      border-radius: 20px;
      background: rgba(18, 13, 30, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.13);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .row-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 10px;
      border-bottom: 1px dashed rgba(255, 255, 255, 0.1);
    }
    .meta-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .row-index {
      display: inline-grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: rgba(255, 121, 188, 0.2);
      border: 1px solid rgba(255, 121, 188, 0.45);
      color: #ffb8dc;
      font-size: 13px;
      font-weight: 600;
    }
    .font-title {
      font-size: 20px;
      font-weight: 600;
      color: #ffffff;
    }
    .font-en {
      font-size: 14px;
      color: rgba(246, 236, 248, 0.56);
    }
    .font-tag {
      font-size: 12px;
      padding: 3px 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      color: #ffd8f0;
    }
    .badge-default {
      font-size: 11px;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(255, 121, 188, 0.22);
      border: 1px solid rgba(255, 121, 188, 0.5);
      color: #ffe8f6;
    }
    .badge-lazy {
      font-size: 11px;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(97, 208, 255, 0.14);
      border: 1px solid rgba(97, 208, 255, 0.35);
      color: #bfeaff;
    }
    .font-size {
      font-size: 13px;
      color: rgba(246, 236, 248, 0.62);
      font-variant-numeric: tabular-nums;
    }
    .sample-body {
      display: flex;
      align-items: baseline;
      gap: 24px;
      padding: 6px 2px;
      font-weight: 400;
    }
    .sample-name {
      font-size: 46px;
      line-height: 1.25;
      color: #ffffff;
      text-shadow: 0 0 22px rgba(255, 121, 188, 0.45);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .sample-blessing {
      font-size: 32px;
      line-height: 1.4;
      color: rgba(255, 250, 255, 0.95);
      text-shadow: 0 2px 12px rgba(0, 0, 0, 0.65);
    }
    .row-desc {
      margin: 0;
      font-size: 13px;
      color: rgba(246, 236, 248, 0.58);
    }
  </style>
</head>
<body>
  <main class="sheet" id="sheet">
    <header class="sheet-header">
      <p class="eyebrow">XMAS STARLIGHT POST · FONT SPECIMEN</p>
      <h1 class="title">圣诞树贺卡 · 6 款开源可商用中文字体样张</h1>
      <p class="subtitle">全部使用实际本地打包的 WOFF2 子集字体渲染（单款 ≤ 350 KB · 零外链 · SIL OFL 1.1）</p>
    </header>
    ${rowsHtml}
  </main>
  <script>
    window.__FONT_META__ = ${JSON.stringify(fontMeta)};
    window.__loadAllSampleFonts = async () => {
      const results = [];
      for (const f of window.__FONT_META__) {
        const face = new FontFace(f.family, 'url("/fonts/' + f.file + '") format("woff2")', {
          style: 'normal',
          weight: '400',
        });
        const loaded = await face.load();
        document.fonts.add(loaded);
        await document.fonts.load('400 32px "' + f.family + '"', '林晚圣诞快乐，愿你万事胜意，岁岁常安');
        const ok = document.fonts.check('400 32px "' + f.family + '"', '林晚圣诞快乐，愿你万事胜意，岁岁常安');
        results.push({ id: f.id, family: f.family, ok });
      }
      await document.fonts.ready;
      return results;
    };
  </script>
</body>
</html>`;
}

async function main() {
  const fontMeta = FONTS.map((f) => {
    const filePath = path.join(FONTS_DIR, f.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing subset font: ${filePath}`);
    }
    const bytes = fs.statSync(filePath).size;
    return {
      ...f,
      bytes,
      kb: (bytes / 1024).toFixed(1),
    };
  });

  const html = buildHtml(fontMeta);

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    if (urlPath.startsWith('/fonts/')) {
      const fileName = path.basename(urlPath);
      const filePath = path.join(FONTS_DIR, fileName);
      if (fs.existsSync(filePath)) {
        res.writeHead(200, {
          'Content-Type': 'font/woff2',
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end('Not Found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1080, height: 1400 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(String(err)));

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    const loadedResults = await page.evaluate(() => window.__loadAllSampleFonts());

    for (const r of loadedResults) {
      if (!r.ok) {
        throw new Error(`Font failed document.fonts.check: ${JSON.stringify(r)}`);
      }
    }
    if (errors.length > 0) {
      throw new Error(`Console/page errors while rendering sample sheet: ${errors.join('; ')}`);
    }

    const sheetEl = page.locator('#sheet');
    const box = await sheetEl.boundingBox();
    await sheetEl.screenshot({ path: OUT_PNG });

    const buf = fs.readFileSync(OUT_PNG);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    console.log(
      `[make-font-samples] Generated ${path.relative(REPO_ROOT, OUT_PNG)} ` +
        `(${width}x${height}, ${(buf.length / 1024).toFixed(1)} KB, box=${Math.round(box.width)}x${Math.round(box.height)})`
    );
    console.log('[make-font-samples] Loaded fonts:', loadedResults.map((r) => `${r.id}:${r.ok}`).join(', '));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
