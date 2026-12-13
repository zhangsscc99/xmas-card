#!/usr/bin/env node
/**
 * Generate docs/handwrite-samples.png (width 1080px, 2x2 grid = 4 full-screen 9:16 panels)
 * rendered with the ACTUAL web/ vertical-layout + tree-renderer + bundled WOFF2 subset fonts.
 *
 * Includes:
 *   01. Long Cang + Caveat        (RTL traditional vertical, default)
 *   02. Yozai + Kalam             (RTL traditional vertical, English name + 2-column long blessing)
 *   03. Ma Shan Zheng + Sacramento (RTL traditional vertical, brush calligraphy + poetic quote)
 *   04. Long Cang + Caveat        (LTR modern vertical variant, direct side-by-side comparison with 01)
 *
 * Re-runnable anytime:
 *   node scripts/make-handwrite-samples.mjs
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { FONT_MAP } from '../web/assets/fonts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(REPO_ROOT, 'web');
const FONTS_DIR = path.join(WEB_DIR, 'assets', 'fonts');
const OUT_PNG = path.join(REPO_ROOT, 'docs', 'handwrite-samples.png');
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
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

const PANELS = [
  {
    num: '01',
    title: '龙藏手写 + Caveat',
    badge: '默认 · 右→左',
    badgeClass: 'badge-rtl',
    tag: '钢笔行楷（首推）',
    font: 'longcang',
    order: 'rtl',
    palette: 'rose',
    seed: 'hw01',
    name: '林晚',
    blessing: '圣诞快乐，愿你万事胜意，岁岁常安',
    note: '钢笔/中性笔楷书带行意，最接近参考信笺；To 名字靠树在右、祝福语在左',
  },
  {
    num: '02',
    title: '悠哉手写 + Kalam',
    badge: '右→左 · 双列长祝福',
    badgeClass: 'badge-rtl',
    tag: '清秀硬笔',
    font: 'yozai',
    order: 'rtl',
    palette: 'emerald',
    seed: 'hw02',
    name: 'Alice',
    blessing: '愿冬日星光与漫天雪花，都落成你明年的温柔惊喜，所念皆如愿！',
    note: '英文名竖排顺时针 90° + 28 字长祝福自动按标点拆两列，不溢出不压树',
  },
  {
    num: '03',
    title: '马善政楷书 + Sacramento',
    badge: '右→左 · 诗笺',
    badgeClass: 'badge-rtl',
    tag: '毛笔行楷',
    font: 'mashanzheng',
    order: 'rtl',
    palette: 'gold',
    seed: 'hw03',
    name: '星晚',
    blessing: '我见众生皆草木，唯有见你是青山。岁岁常安，喜乐长明。',
    note: '笔锋饱满有力的毛笔行楷配复古英文花体，展现参考信笺同款东方墨韵',
  },
  {
    num: '04',
    title: '龙藏手写 + Caveat',
    badge: '变体 · 左→右',
    badgeClass: 'badge-ltr',
    tag: '列序对照',
    font: 'longcang',
    order: 'ltr',
    palette: 'glacier',
    seed: 'hw01',
    name: '林晚',
    blessing: '圣诞快乐，愿你万事胜意，岁岁常安',
    note: '左→右现代列序变体：To 林晚居左起笔、祝福语向右靠近圣诞树（与 01 同字体同文案）',
  },
];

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

function getFontPairSizeKb(fontId) {
  const f = FONT_MAP[fontId];
  const zhBytes = fs.statSync(path.join(FONTS_DIR, f.file)).size;
  const enBytes = f.enPartner ? fs.statSync(path.join(FONTS_DIR, f.enPartner.file)).size : 0;
  return {
    zhKb: (zhBytes / 1024).toFixed(1),
    enKb: (enBytes / 1024).toFixed(1),
    totalKb: ((zhBytes + enBytes) / 1024).toFixed(1),
  };
}

function buildCompositeHtml(renderedPanels) {
  const cardsHtml = renderedPanels
    .map(
      (p) => `
      <article class="panel-card">
        <div class="panel-head">
          <div class="panel-title-row">
            <span class="panel-num">${p.num}</span>
            <h2 class="panel-title">${p.title}</h2>
            <span class="panel-badge ${p.badgeClass}">${p.badge}</span>
          </div>
          <div class="panel-sub-row">
            <span class="panel-tag">${p.tag}</span>
            <span class="panel-size">WOFF2 合计 ${p.sizeInfo.totalKb} KB（中 ${p.sizeInfo.zhKb}K + 英 ${p.sizeInfo.enKb}K）· SIL OFL 1.1</span>
          </div>
        </div>
        <div class="screen-frame">
          <img class="screen-img" src="${p.dataUrl}" alt="${p.num} ${p.title}" />
        </div>
        <div class="panel-foot">
          <p class="panel-note">${p.note}</p>
          <p class="panel-geo">实测几何（1080×1920）：文字区 x=${Math.round(p.layout.textBox.left)}–${Math.round(p.layout.textBox.right)} · 树左缘 x=${Math.round(p.layout.treeBox.left)} · 安全间距 ${Math.round(p.layout.horizontalGap)}px（≥${p.layout.minGap}px）</p>
        </div>
      </article>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>手写字体 + 树左侧竖排祝福整屏样张</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 1080px;
      background:
        radial-gradient(ellipse 70% 35% at 50% 0%, rgba(255, 121, 188, 0.14) 0%, transparent 68%),
        linear-gradient(180deg, #05030a 0%, #0e0819 50%, #05030a 100%);
      color: #fff8fc;
      font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .sheet {
      width: 1080px;
      padding: 36px 32px 40px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .sheet-header {
      text-align: center;
      padding-bottom: 14px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }
    .eyebrow {
      margin: 0;
      font-size: 12px;
      letter-spacing: 0.28em;
      color: #ff8bc7;
    }
    .title {
      margin: 8px 0 6px;
      font-size: 30px;
      font-weight: 600;
      letter-spacing: 0.03em;
    }
    .subtitle {
      margin: 0;
      font-size: 14px;
      color: rgba(246, 236, 248, 0.72);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px;
    }
    .panel-card {
      background: rgba(18, 13, 30, 0.82);
      border: 1px solid rgba(255, 255, 255, 0.13);
      border-radius: 20px;
      padding: 16px 16px 14px;
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .panel-head {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .panel-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .panel-num {
      display: inline-grid;
      place-items: center;
      width: 26px;
      height: 26px;
      border-radius: 8px;
      background: rgba(255, 121, 188, 0.2);
      border: 1px solid rgba(255, 121, 188, 0.45);
      color: #ffc2e2;
      font-size: 13px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .panel-title {
      margin: 0;
      font-size: 17px;
      font-weight: 600;
      color: #ffffff;
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .panel-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .badge-rtl {
      background: rgba(255, 121, 188, 0.2);
      border: 1px solid rgba(255, 121, 188, 0.48);
      color: #ffe3f3;
    }
    .badge-ltr {
      background: rgba(97, 208, 255, 0.18);
      border: 1px solid rgba(97, 208, 255, 0.45);
      color: #ccefff;
    }
    .panel-sub-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11.5px;
      color: rgba(246, 236, 248, 0.62);
    }
    .panel-tag {
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      color: #f9dcf0;
      white-space: nowrap;
    }
    .panel-size {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .screen-frame {
      width: 100%;
      aspect-ratio: 9 / 16;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: #05030a;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
    }
    .screen-img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .panel-foot {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .panel-note {
      margin: 0;
      font-size: 12.5px;
      line-height: 1.45;
      color: rgba(255, 246, 252, 0.84);
    }
    .panel-geo {
      margin: 0;
      font-size: 11px;
      color: rgba(214, 198, 224, 0.56);
      font-variant-numeric: tabular-nums;
    }
  </style>
</head>
<body>
  <main class="sheet" id="sheet">
    <header class="sheet-header">
      <p class="eyebrow">XMAS STARLIGHT POST · HANDWRITTEN VERTICAL EDITION</p>
      <h1 class="title">手写字体 + 树左侧竖排祝福 · 整屏实渲染样张</h1>
      <p class="subtitle">每块均为 9:16 整屏真实渲染（右移发光圣诞树 + 左侧竖排 To 名字与祝福语 · 含右→左默认与左→右变体 · 零外链本地 WOFF2）</p>
    </header>
    <section class="grid">
      ${cardsHtml}
    </section>
  </main>
</body>
</html>`;
}

async function main() {
  const { server, baseUrl } = await startWebServer();
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(String(err)));

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });

    const renderedPanels = [];
    for (const panel of PANELS) {
      const fontInfo = FONT_MAP[panel.font];
      const result = await page.evaluate(
        async ({ p, fontMeta }) => {
          const { buildCardPayload } = await import('/assets/url-state.js');
          const { ensureFontLoaded } = await import('/assets/fonts.js');
          const { buildTreeModel, exportPosterPngBlob } = await import('/assets/tree-renderer.js');

          const card = buildCardPayload({
            name: p.name,
            blessing: p.blessing,
            paletteChoice: p.palette,
            fontChoice: p.font,
            orderChoice: p.order,
            seed: p.seed,
          });
          await ensureFontLoaded(card.font);
          await document.fonts.ready;

          const zhOk = document.fonts.check(`400 28px "${fontMeta.family}"`, p.blessing.slice(0, 6));
          const enOk = fontMeta.enPartner
            ? document.fonts.check(`400 28px "${fontMeta.enPartner.family}"`, 'ToAlice')
            : true;

          const model = buildTreeModel(card);
          const blob = await exportPosterPngBlob(model);
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          return {
            dataUrl,
            zhOk,
            enOk,
            layout: window.__XMAS_POSTER_LAYOUT__,
          };
        },
        { p: panel, fontMeta: fontInfo }
      );

      if (!result.zhOk || !result.enOk) {
        throw new Error(`Font check failed for panel ${panel.num}: zhOk=${result.zhOk}, enOk=${result.enOk}`);
      }

      renderedPanels.push({
        ...panel,
        dataUrl: result.dataUrl,
        layout: result.layout,
        sizeInfo: getFontPairSizeKb(panel.font),
      });
    }

    const html = buildCompositeHtml(renderedPanels);
    const sheetPage = await context.newPage();
    await sheetPage.setViewportSize({ width: 1080, height: 2200 });
    await sheetPage.setContent(html, { waitUntil: 'load' });
    await sheetPage.waitForFunction(() =>
      Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0)
    );

    const sheetEl = sheetPage.locator('#sheet');
    const box = await sheetEl.boundingBox();
    await sheetEl.screenshot({ path: OUT_PNG });

    if (errors.length > 0) {
      throw new Error(`Errors during sample generation: ${errors.join('; ')}`);
    }

    const buf = fs.readFileSync(OUT_PNG);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    console.log(
      `[make-handwrite-samples] Generated ${path.relative(REPO_ROOT, OUT_PNG)} ` +
        `(${width}x${height}, ${(buf.length / 1024).toFixed(1)} KB, box=${Math.round(box.width)}x${Math.round(box.height)})`
    );
    for (const p of renderedPanels) {
      console.log(
        `  [${p.num}] ${p.title} (${p.order}) textBox=(${p.layout.textBox.left.toFixed(1)}..${p.layout.textBox.right.toFixed(1)}) ` +
          `treeLeft=${p.layout.treeBox.left.toFixed(1)} gap=${p.layout.horizontalGap.toFixed(1)}px cols=${p.layout.blessingColumnCount}`
      );
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
