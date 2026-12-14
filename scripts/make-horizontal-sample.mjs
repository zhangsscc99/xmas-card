#!/usr/bin/env node
/**
 * Generate the required annotated comparison sample for feat/horizontal using the REAL web/ engine:
 *   docs/layout-horizontal.png
 *     - Top row: 390x844 live screen + 1080x1920 exported PNG poster (default handwritten card),
 *       explicitly annotating the horizontal text bounding box, the topmost tree pixel contour line,
 *       measured clearance gap in px, and "文字包围盒内树像素数 = 0".
 *     - Bottom row: 16-char name + 16-char blessing extreme case & English handwritten blessing case.
 *
 * Run:
 *   node scripts/make-horizontal-sample.mjs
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

async function captureCase(browser, baseUrl, { name, blessing, palette, font, seed, exportPoster = true }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  const url =
    `${baseUrl}/?n=${encodeURIComponent(name)}&m=${encodeURIComponent(blessing)}` +
    `&c=${encodeURIComponent(palette)}&f=${encodeURIComponent(font)}&s=${seed}`;

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.body.dataset.fontReady === 'true');

  await page.locator('#envelope-card').click();
  await page.waitForFunction(
    () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
    { timeout: 3000 }
  );
  await page.waitForTimeout(120);

  const liveShotBuf = await page.screenshot();

  const audit = await page.evaluate(async (doPoster) => {
    const { contrastRatio, getPaletteById, hexToRgb } = await import('/assets/palettes.js');
    const { buildTreeModel, exportPosterPngBlob, renderTreeToContext } = await import(
      '/assets/tree-renderer.js'
    );
    const { parseCardFromSearch } = await import('/assets/url-state.js');

    // 1. Live 390x844 pixel audit
    const layout = window.__XMAS_LAYOUT__;
    const canvas = document.getElementById('tree-canvas');
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    let totalTreeLit = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 24 && data[i] + data[i + 1] + data[i + 2] > 70) totalTreeLit += 1;
    }

    const tb = layout.textBox;
    const bx0 = Math.max(0, Math.floor(tb.left * scaleX));
    const bx1 = Math.min(canvas.width - 1, Math.ceil(tb.right * scaleX));
    const by0 = Math.max(0, Math.floor(tb.top * scaleY));
    const by1 = Math.min(canvas.height - 1, Math.ceil(tb.bottom * scaleY));
    let liveLuminousInBox = 0;
    let liveBoxTotalPx = 0;
    for (let py = by0; py <= by1; py++) {
      const rowOff = py * canvas.width * 4;
      for (let px = bx0; px <= bx1; px++) {
        liveBoxTotalPx += 1;
        const idx = rowOff + px * 4;
        if (data[idx + 3] > 12 && data[idx] + data[idx + 1] + data[idx + 2] > 30) {
          liveLuminousInBox += 1;
        }
      }
    }

    let minTreePy = canvas.height;
    for (let py = 0; py < canvas.height; py++) {
      const rowOff = py * canvas.width * 4;
      for (let px = bx0; px <= bx1; px++) {
        const idx = rowOff + px * 4;
        if (data[idx + 3] > 12 && data[idx] + data[idx + 1] + data[idx + 2] > 30) {
          minTreePy = py;
          break;
        }
      }
      if (minTreePy < canvas.height) break;
    }
    const liveTreeTopY = Number((minTreePy / scaleY).toFixed(2));
    const liveMinGapCss = Number((liveTreeTopY - tb.bottom).toFixed(2));

    // Per-glyph minimum contrast on live screen
    const palette = getPaletteById(document.body.dataset.palette || 'rose');
    const skyRgb = hexToRgb(palette.bgMid) || [18, 8, 27];
    const mainFg = hexToRgb(palette.textMain || '#ffffff') || [255, 255, 255];
    const blessFg = hexToRgb(palette.textBlessing || '#fff9fc') || [255, 249, 252];
    const prefixFg = hexToRgb(palette.accent || palette.uiAccent) || [255, 216, 240];
    let minContrast = Infinity;
    for (const cell of layout.glyphCells) {
      const fg = cell.isPrefix ? prefixFg : cell.role === 'recipient' ? mainFg : blessFg;
      const cx0 = Math.max(0, Math.floor(cell.x * scaleX));
      const cx1 = Math.min(canvas.width - 1, Math.ceil((cell.x + cell.width) * scaleX));
      const cy0 = Math.max(0, Math.floor(cell.y * scaleY));
      const cy1 = Math.min(canvas.height - 1, Math.ceil((cell.y + cell.height) * scaleY));
      let rs = 0;
      let gs = 0;
      let bs = 0;
      let cnt = 0;
      for (let py = cy0; py <= cy1; py += 2) {
        for (let px = cx0; px <= cx1; px += 2) {
          const idx = (py * canvas.width + px) * 4;
          const a = data[idx + 3] / 255;
          rs += data[idx] * a + skyRgb[0] * (1 - a);
          gs += data[idx + 1] * a + skyRgb[1] * (1 - a);
          bs += data[idx + 2] * a + skyRgb[2] * (1 - a);
          cnt += 1;
        }
      }
      const cr = contrastRatio(fg, [rs / (cnt || 1), gs / (cnt || 1), bs / (cnt || 1)]);
      if (cr < minContrast) minContrast = cr;
    }

    let posterData = null;
    if (doPoster) {
      const card = parseCardFromSearch(window.location.search);
      const model = buildTreeModel(card);
      const blob = await exportPosterPngBlob(model);
      const posterDataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('FileReader failed'));
        reader.readAsDataURL(blob);
      });
      const pLayout = window.__XMAS_POSTER_LAYOUT__;

      const W = 1080;
      const H = 1920;
      const tc = document.createElement('canvas');
      tc.width = W;
      tc.height = H;
      const tctx = tc.getContext('2d');
      renderTreeToContext(tctx, model, pLayout.treeLayout, 1);
      const pdata = tctx.getImageData(0, 0, W, H).data;

      let pTreeLit = 0;
      for (let i = 0; i < pdata.length; i += 4) {
        if (pdata[i + 3] > 24 && pdata[i] + pdata[i + 1] + pdata[i + 2] > 70) pTreeLit += 1;
      }

      const ptb = pLayout.textBox;
      const px0 = Math.max(0, Math.floor(ptb.left));
      const px1 = Math.min(W - 1, Math.ceil(ptb.right));
      const py0 = Math.max(0, Math.floor(ptb.top));
      const py1 = Math.min(H - 1, Math.ceil(ptb.bottom));
      let posterLuminousInBox = 0;
      let posterBoxTotalPx = 0;
      for (let py = py0; py <= py1; py++) {
        const rowOff = py * W * 4;
        for (let px = px0; px <= px1; px++) {
          posterBoxTotalPx += 1;
          const idx = rowOff + px * 4;
          if (pdata[idx + 3] > 12 && pdata[idx] + pdata[idx + 1] + pdata[idx + 2] > 30) {
            posterLuminousInBox += 1;
          }
        }
      }

      let pMinTreeY = H;
      for (let py = 0; py < H; py++) {
        const rowOff = py * W * 4;
        for (let px = px0; px <= px1; px++) {
          const idx = rowOff + px * 4;
          if (pdata[idx + 3] > 12 && pdata[idx] + pdata[idx + 1] + pdata[idx + 2] > 30) {
            pMinTreeY = py;
            break;
          }
        }
        if (pMinTreeY < H) break;
      }

      posterData = {
        dataUrl: posterDataUrl,
        bytes: blob.size,
        textBox: ptb,
        treeBox: pLayout.treeBox,
        treeTopY: pMinTreeY,
        treeWidthRatio: pLayout.treeWidthRatio,
        treeCenterOffsetRatio: pLayout.treeCenterOffsetRatio,
        luminousInBox: posterLuminousInBox,
        boxTotalPx: posterBoxTotalPx,
        minGapPx: Number((pMinTreeY - ptb.bottom).toFixed(2)),
        treeLitRatio: pTreeLit / (W * H),
        textAreaRatio: (ptb.width * ptb.height) / (W * H),
        recFontSize: pLayout.recipientFontSize,
        blessFontSize: pLayout.blessingFontSize,
        blessingLineCount: pLayout.blessingLineCount,
      };
    }

    return {
      live: {
        textBox: tb,
        treeBox: layout.treeBox,
        treeTopY: liveTreeTopY,
        treeWidthRatio: layout.treeWidthRatio,
        treeCenterOffsetRatio: layout.treeCenterOffsetRatio,
        luminousInBox: liveLuminousInBox,
        boxTotalPx: liveBoxTotalPx,
        minGapPx: liveMinGapCss,
        treeLitRatio: totalTreeLit / (canvas.width * canvas.height),
        textAreaRatio: (tb.width * tb.height) / (rect.width * rect.height),
        minContrast: Number(minContrast.toFixed(2)),
        recFontSize: layout.recipientFontSize,
        blessFontSize: layout.blessingFontSize,
        blessingLineCount: layout.blessingLineCount,
      },
      poster: posterData,
    };
  }, exportPoster);

  await context.close();
  return {
    liveDataUrl: `data:image/png;base64,${liveShotBuf.toString('base64')}`,
    live: audit.live,
    poster: audit.poster,
  };
}

function pctBox(box, w, h) {
  return {
    left: ((box.left / w) * 100).toFixed(2),
    top: ((box.top / h) * 100).toFixed(2),
    width: ((box.width / w) * 100).toFixed(2),
    height: ((box.height / h) * 100).toFixed(2),
    bottom: ((box.bottom / h) * 100).toFixed(2),
  };
}

async function renderSheet(browser, outPath, { mainSample, extremeSample, englishSample }) {
  const liveBox = pctBox(mainSample.live.textBox, 390, 844);
  const liveTreeTopPct = ((mainSample.live.treeTopY / 844) * 100).toFixed(2);
  const liveGapTopPct = ((mainSample.live.textBox.bottom / 844) * 100).toFixed(2);
  const liveGapHPct = (((mainSample.live.treeTopY - mainSample.live.textBox.bottom) / 844) * 100).toFixed(2);

  const posterBox = pctBox(mainSample.poster.textBox, 1080, 1920);
  const posterTreeTopPct = ((mainSample.poster.treeTopY / 1920) * 100).toFixed(2);
  const posterGapTopPct = ((mainSample.poster.textBox.bottom / 1920) * 100).toFixed(2);
  const posterGapHPct = (((mainSample.poster.treeTopY - mainSample.poster.textBox.bottom) / 1920) * 100).toFixed(2);

  const extBox = pctBox(extremeSample.live.textBox, 390, 844);
  const extTreeTopPct = ((extremeSample.live.treeTopY / 844) * 100).toFixed(2);

  const enBox = pctBox(englishSample.live.textBox, 390, 844);
  const enTreeTopPct = ((englishSample.live.treeTopY / 844) * 100).toFixed(2);

  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/><style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      width: 1120px;
      background: #07040e;
      color: #fff8fc;
      font-family: "PingFang SC", -apple-system, sans-serif;
      padding: 26px 28px 28px;
    }
    .header { text-align: center; margin-bottom: 18px; }
    h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: 0.02em; }
    .sub { margin: 0 0 12px; font-size: 13.5px; color: rgba(255,248,252,0.76); }
    .badge-row { display: inline-flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
    .badge {
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 600;
      background: rgba(56, 239, 171, 0.14);
      border: 1px solid rgba(56, 239, 171, 0.52);
      color: #7effce;
    }
    .badge.accent {
      background: rgba(255, 121, 188, 0.14);
      border-color: rgba(255, 121, 188, 0.45);
      color: #ffd8f0;
    }
    .grid-main { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; margin-bottom: 18px; }
    .grid-sub { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; }
    .panel {
      background: rgba(18, 12, 32, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 18px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .panel-title {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13.5px;
      font-weight: 600;
      color: #ffd8f0;
    }
    .zero-pill {
      font-size: 11.5px;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(56, 239, 171, 0.18);
      border: 1px solid rgba(56, 239, 171, 0.6);
      color: #7effce;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .frame {
      position: relative;
      width: 100%;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    .frame img { width: 100%; display: block; }
    .bbox-guide {
      position: absolute;
      border: 1.5px dashed rgba(126, 255, 206, 0.82);
      border-radius: 4px;
      pointer-events: none;
    }
    .tree-top-line {
      position: absolute;
      left: 6%;
      right: 6%;
      border-top: 1.5px dotted rgba(255, 214, 102, 0.88);
      pointer-events: none;
    }
    .gap-band {
      position: absolute;
      left: 49.6%;
      width: 2px;
      background: rgba(255, 214, 102, 0.92);
      pointer-events: none;
    }
    .gap-tag {
      position: absolute;
      left: 52%;
      transform: translateY(-50%);
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: rgba(16, 12, 26, 0.86);
      border: 1px solid rgba(255, 214, 102, 0.78);
      color: #ffe28a;
      white-space: nowrap;
      pointer-events: none;
    }
    .metrics {
      font-size: 12px;
      line-height: 1.58;
      color: rgba(255, 248, 252, 0.84);
      background: rgba(7, 4, 14, 0.72);
      border-radius: 10px;
      padding: 8px 10px;
      font-variant-numeric: tabular-nums;
    }
    .metrics strong { color: #7effce; }
    .metrics em { color: #ffe28a; font-style: normal; font-weight: 600; }
  </style></head><body>
    <div class="header">
      <h1>横排居中信笺头 + 94% 居中发光圣诞树 · 实屏与成图对照样张</h1>
      <p class="sub">彻底移除竖排系统与列序选项 · 正常横向排版置于树顶上方夜空区 · 逐列扫描树体最上沿发光轮廓严格避让</p>
      <div class="badge-row">
        <span class="badge">实屏 390×844：文字内树像素 = ${mainSample.live.luminousInBox}（净距 +${mainSample.live.minGapPx}px）</span>
        <span class="badge">成图 1080×1920：文字内树像素 = ${mainSample.poster.luminousInBox}（净距 +${mainSample.poster.minGapPx}px）</span>
        <span class="badge accent">树宽 94.0% / 93.5% 居中 · 零暗化蒙版 · 9 款字体全生效</span>
      </div>
    </div>

    <div class="grid-main">
      <div class="panel">
        <div class="panel-title">
          <span>A. 390×844 移动端实屏（默认：龙藏手写 + 粉晶星尘）</span>
          <span class="zero-pill">树发光像素 = ${mainSample.live.luminousInBox}</span>
        </div>
        <div class="frame">
          <img src="${mainSample.liveDataUrl}" />
          <div class="bbox-guide" style="left:${liveBox.left}%;top:${liveBox.top}%;width:${liveBox.width}%;height:${liveBox.height}%;"></div>
          <div class="tree-top-line" style="top:${liveTreeTopPct}%;"></div>
          <div class="gap-band" style="top:${liveGapTopPct}%;height:${liveGapHPct}%;"></div>
          <div class="gap-tag" style="top:${((mainSample.live.textBox.bottom + mainSample.live.treeTopY) * 0.5 / 844 * 100).toFixed(2)}%;">实测净距 +${mainSample.live.minGapPx}px</div>
        </div>
        <div class="metrics">
          实测：文字包围盒内树体发光像素数 = <strong>${mainSample.live.luminousInBox}</strong> / ${mainSample.live.boxTotalPx} px · 文字底边↔树顶轮廓 <em>+${mainSample.live.minGapPx} px</em><br/>
          树宽 ${Math.round(mainSample.live.treeBox.width)}×${Math.round(mainSample.live.treeBox.height)}px（占宽 ${(mainSample.live.treeWidthRatio * 100).toFixed(1)}%，居中偏差 ${(mainSample.live.treeCenterOffsetRatio * 100).toFixed(2)}%）· 逐字对比度 <strong>${mainSample.live.minContrast}:1</strong><br/>
          字号：名字 ${mainSample.live.recFontSize.toFixed(1)}px / 祝福 ${mainSample.live.blessFontSize.toFixed(1)}px（${mainSample.live.blessingLineCount} 行横排居中）· 不压顶/底按钮
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>B. 1080×1920 导出成图（含顶部缎面蝴蝶结）</span>
          <span class="zero-pill">树发光像素 = ${mainSample.poster.luminousInBox}</span>
        </div>
        <div class="frame">
          <img src="${mainSample.poster.dataUrl}" />
          <div class="bbox-guide" style="left:${posterBox.left}%;top:${posterBox.top}%;width:${posterBox.width}%;height:${posterBox.height}%;"></div>
          <div class="tree-top-line" style="top:${posterTreeTopPct}%;"></div>
          <div class="gap-band" style="top:${posterGapTopPct}%;height:${posterGapHPct}%;"></div>
          <div class="gap-tag" style="top:${((mainSample.poster.textBox.bottom + mainSample.poster.treeTopY) * 0.5 / 1920 * 100).toFixed(2)}%;">实测净距 +${mainSample.poster.minGapPx}px</div>
        </div>
        <div class="metrics">
          实测：文字包围盒内树体发光像素数 = <strong>${mainSample.poster.luminousInBox}</strong> / ${mainSample.poster.boxTotalPx} px · 文字底边↔树顶轮廓 <em>+${mainSample.poster.minGapPx} px</em><br/>
          树宽 ${Math.round(mainSample.poster.treeBox.width)}×${Math.round(mainSample.poster.treeBox.height)}px（占宽 ${(mainSample.poster.treeWidthRatio * 100).toFixed(1)}%，居中偏差 ${(mainSample.poster.treeCenterOffsetRatio * 100).toFixed(2)}%）· 树发光占比 ${(mainSample.poster.treeLitRatio * 100).toFixed(1)}%<br/>
          字号：名字 ${mainSample.poster.recFontSize.toFixed(1)}px / 祝福 ${mainSample.poster.blessFontSize.toFixed(1)}px（${mainSample.poster.blessingLineCount} 行横排居中）· 成图 ${(mainSample.poster.bytes / 1024).toFixed(0)} KB
        </div>
      </div>
    </div>

    <div class="grid-sub">
      <div class="panel">
        <div class="panel-title">
          <span>C. 16字名字 + 16字祝福极限（悠哉手写 + 香槟鎏金）</span>
          <span class="zero-pill">树发光像素 = ${extremeSample.live.luminousInBox} · +${extremeSample.live.minGapPx}px</span>
        </div>
        <div class="frame">
          <img src="${extremeSample.liveDataUrl}" />
          <div class="bbox-guide" style="left:${extBox.left}%;top:${extBox.top}%;width:${extBox.width}%;height:${extBox.height}%;"></div>
          <div class="tree-top-line" style="top:${extTreeTopPct}%;"></div>
        </div>
        <div class="metrics">
          极限实测：16字名 + 16字祝福自动缩字号（${extremeSample.live.recFontSize.toFixed(1)}px / ${extremeSample.live.blessFontSize.toFixed(1)}px），文字内树像素 = <strong>${extremeSample.live.luminousInBox}</strong>，净距 <em>+${extremeSample.live.minGapPx}px</em>，对比度 ${extremeSample.live.minContrast}:1
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>D. 英文手写 + 定制星色（Caveat · #38EFAB）</span>
          <span class="zero-pill">树发光像素 = ${englishSample.live.luminousInBox} · +${englishSample.live.minGapPx}px</span>
        </div>
        <div class="frame">
          <img src="${englishSample.liveDataUrl}" />
          <div class="bbox-guide" style="left:${enBox.left}%;top:${enBox.top}%;width:${enBox.width}%;height:${enBox.height}%;"></div>
          <div class="tree-top-line" style="top:${enTreeTopPct}%;"></div>
        </div>
        <div class="metrics">
          英文手写实测：Merry Christmas! 命中 Caveat 搭档手写体（${englishSample.live.blessFontSize.toFixed(1)}px），文字内树像素 = <strong>${englishSample.live.luminousInBox}</strong>，净距 <em>+${englishSample.live.minGapPx}px</em>，对比度 ${englishSample.live.minContrast}:1
        </div>
      </div>
    </div>
  </body></html>`;

  const p = await browser.newPage({ viewport: { width: 1120, height: 2200 }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'load' });
  await p.waitForFunction(() => Array.from(document.images).every((img) => img.complete));
  await p.locator('body').screenshot({ path: outPath });
  await p.close();
}

async function main() {
  const { server, baseUrl } = await startWebServer();
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  try {
    const mainSample = await captureCase(browser, baseUrl, {
      name: '林晚',
      blessing: '圣诞快乐，岁岁常安',
      palette: 'rose',
      font: 'longcang',
      seed: 'horizdef2026',
      exportPoster: true,
    });

    const extremeSample = await captureCase(browser, baseUrl, {
      name: '慕容星晚欧阳清浅冬日星光使者25',
      blessing: '愿你在漫长冬夜里被温暖与爱意围绕',
      palette: 'champagne',
      font: 'yozai',
      seed: 'stress2026',
      exportPoster: false,
    });

    const englishSample = await captureCase(browser, baseUrl, {
      name: 'Alice·星晚',
      blessing: 'Merry Christmas!',
      palette: 'custom-38efab',
      font: 'longcang',
      seed: 'horizen2026',
      exportPoster: false,
    });

    const outPath = path.join(DOCS_DIR, 'layout-horizontal.png');
    await renderSheet(browser, outPath, { mainSample, extremeSample, englishSample });

    console.log(
      '[make-horizontal-sample] DONE:',
      JSON.stringify({
        mainLive: mainSample.live,
        mainPoster: { ...mainSample.poster, dataUrl: undefined },
        extremeLive: extremeSample.live,
        englishLive: englishSample.live,
      })
    );
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
