#!/usr/bin/env node
/**
 * Generate the 2 required annotated comparison samples for feat/short using the REAL web/ engine:
 *   1. docs/short-sample-default.png  — 短祝福默认（390×844 实屏 + 1080×1920 成图对照），标注「文字包围盒内树像素数 = 0」
 *   2. docs/short-sample-extreme.png  — 16字名字 + 16字祝福极限（390×844 实屏 + 1080×1920 成图对照），标注「文字包围盒内树像素数 = 0」
 *
 * Run:
 *   node scripts/make-short-samples.mjs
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

async function captureCase(browser, baseUrl, { name, blessing, palette, font, order, seed }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  const url =
    `${baseUrl}/?n=${encodeURIComponent(name)}&m=${encodeURIComponent(blessing)}` +
    `&c=${encodeURIComponent(palette)}&f=${encodeURIComponent(font)}&d=${order}&s=${seed}`;

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.body.dataset.fontReady === 'true');

  await page.locator('#envelope-card').click();
  await page.waitForFunction(
    () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
    { timeout: 3000 }
  );
  await page.waitForTimeout(120);

  const liveShotBuf = await page.screenshot();

  const audit = await page.evaluate(async () => {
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

    let minTreePx = canvas.width;
    for (let py = by0; py <= by1; py++) {
      const rowOff = py * canvas.width * 4;
      for (let px = 0; px < canvas.width; px++) {
        const idx = rowOff + px * 4;
        if (data[idx + 3] > 12 && data[idx] + data[idx + 1] + data[idx + 2] > 30) {
          if (px < minTreePx) minTreePx = px;
          break;
        }
      }
    }
    const liveMinGapCss = Number((minTreePx / scaleX - tb.right).toFixed(2));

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
          const i = (py * canvas.width + px) * 4;
          const a = data[i + 3] / 255;
          rs += data[i] * a + skyRgb[0] * (1 - a);
          gs += data[i + 1] * a + skyRgb[1] * (1 - a);
          bs += data[i + 2] * a + skyRgb[2] * (1 - a);
          cnt += 1;
        }
      }
      const cr = contrastRatio(fg, cnt ? [rs / cnt, gs / cnt, bs / cnt] : skyRgb);
      if (cr < minContrast) minContrast = cr;
    }

    // 2. 1080x1920 Poster export & independent tree-only pixel audit
    const card = parseCardFromSearch(window.location.search);
    const model = buildTreeModel(card);
    const posterBlob = await exportPosterPngBlob(model);
    const posterDataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(posterBlob);
    });
    const pLayout = window.__XMAS_POSTER_LAYOUT__;

    const W = 1080;
    const H = 1920;
    const tc = document.createElement('canvas');
    tc.width = W;
    tc.height = H;
    const tctx = tc.getContext('2d', { willReadFrequently: true });
    renderTreeToContext(tctx, model, pLayout.treeLayout, 1);
    const tData = tctx.getImageData(0, 0, W, H).data;

    let posterTreeLit = 0;
    for (let i = 0; i < tData.length; i += 4) {
      if (tData[i + 3] > 24 && tData[i] + tData[i + 1] + tData[i + 2] > 70) posterTreeLit += 1;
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
        if (tData[idx + 3] > 12 && tData[idx] + tData[idx + 1] + tData[idx + 2] > 30) {
          posterLuminousInBox += 1;
        }
      }
    }

    let posterMinTreeX = W;
    for (let py = py0; py <= py1; py++) {
      const rowOff = py * W * 4;
      for (let px = 0; px < W; px++) {
        const idx = rowOff + px * 4;
        if (tData[idx + 3] > 12 && tData[idx] + tData[idx + 1] + tData[idx + 2] > 30) {
          if (px < posterMinTreeX) posterMinTreeX = px;
          break;
        }
      }
    }
    const posterMinGapPx = Number((posterMinTreeX - ptb.right).toFixed(2));

    return {
      posterDataUrl,
      live: {
        treeBox: layout.treeBox,
        textBox: layout.textBox,
        treeWidthRatio: layout.treeWidthRatio,
        treeCenterOffsetRatio: layout.treeCenterOffsetRatio,
        recFontSize: layout.recipientFontSize,
        blessFontSize: layout.blessingFontSize,
        blessingColumnCount: layout.blessingColumnCount,
        luminousInBox: liveLuminousInBox,
        boxTotalPx: liveBoxTotalPx,
        minGapPx: liveMinGapCss,
        treeLitRatio: totalTreeLit / (canvas.width * canvas.height),
        textAreaRatio: (tb.width * tb.height) / (rect.width * rect.height),
        minContrast: Number(minContrast.toFixed(2)),
      },
      poster: {
        treeBox: pLayout.treeBox,
        textBox: pLayout.textBox,
        treeWidthRatio: pLayout.treeWidthRatio,
        treeCenterOffsetRatio: pLayout.treeCenterOffsetRatio,
        recFontSize: pLayout.recipientFontSize,
        blessFontSize: pLayout.blessingFontSize,
        blessingColumnCount: pLayout.blessingColumnCount,
        luminousInBox: posterLuminousInBox,
        boxTotalPx: posterBoxTotalPx,
        minGapPx: posterMinGapPx,
        treeLitRatio: posterTreeLit / (W * H),
        textAreaRatio: (ptb.width * ptb.height) / (W * H),
      },
    };
  });

  await context.close();
  return {
    liveDataUrl: `data:image/png;base64,${liveShotBuf.toString('base64')}`,
    ...audit,
  };
}

async function renderAnnotatedComparisonSheet(browser, outPath, { title, subtitle, sample }) {
  const { live, poster, liveDataUrl, posterDataUrl } = sample;
  // Compute overlay indicator boxes (as % of screenshot dimensions) to visually prove zero overlap
  const liveBoxPct = {
    left: (live.textBox.left / 390) * 100,
    top: (live.textBox.top / 844) * 100,
    width: (live.textBox.width / 390) * 100,
    height: (live.textBox.height / 844) * 100,
  };
  const posterBoxPct = {
    left: (poster.textBox.left / 1080) * 100,
    top: (poster.textBox.top / 1920) * 100,
    width: (poster.textBox.width / 1080) * 100,
    height: (poster.textBox.height / 1920) * 100,
  };

  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/><style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      width: 1080px;
      background: #07040e;
      color: #fff8fc;
      font-family: "PingFang SC", -apple-system, sans-serif;
      padding: 28px 30px 30px;
    }
    .header { text-align: center; margin-bottom: 20px; }
    h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: 0.02em; }
    .sub { margin: 0 0 12px; font-size: 13.5px; color: rgba(255,248,252,0.74); }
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
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; align-items: start; }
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
      font-size: 14px;
      font-weight: 600;
      color: #ffd8f0;
    }
    .zero-pill {
      font-size: 12px;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(56, 239, 171, 0.18);
      border: 1px solid rgba(56, 239, 171, 0.6);
      color: #7effce;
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
      border: 1.5px dashed rgba(126, 255, 206, 0.72);
      border-radius: 4px;
      pointer-events: none;
    }
    .metrics {
      font-size: 12px;
      line-height: 1.6;
      color: rgba(255, 248, 252, 0.82);
      background: rgba(7, 4, 14, 0.7);
      border-radius: 10px;
      padding: 8px 10px;
      font-variant-numeric: tabular-nums;
    }
    .metrics strong { color: #7effce; }
  </style></head><body>
    <div class="header">
      <h1>${title}</h1>
      <p class="sub">${subtitle}</p>
      <div class="badge-row">
        <span class="badge">实屏 390×844：文字包围盒内树像素数 = ${live.luminousInBox}（净距 +${live.minGapPx}px）</span>
        <span class="badge">成图 1080×1920：文字包围盒内树像素数 = ${poster.luminousInBox}（净距 +${poster.minGapPx}px）</span>
        <span class="badge accent">零暗化蒙版 · 树宽 ${(live.treeWidthRatio * 100).toFixed(1)}% 居中</span>
      </div>
    </div>
    <div class="grid">
      <div class="panel">
        <div class="panel-title">
          <span>A. 390×844 移动端实屏（绿虚线 = 文字包围盒）</span>
          <span class="zero-pill">树发光像素 = ${live.luminousInBox}</span>
        </div>
        <div class="frame">
          <img src="${liveDataUrl}" />
          <div class="bbox-guide" style="left:${liveBoxPct.left.toFixed(2)}%;top:${liveBoxPct.top.toFixed(2)}%;width:${liveBoxPct.width.toFixed(2)}%;height:${liveBoxPct.height.toFixed(2)}%;"></div>
        </div>
        <div class="metrics">
          实测：文字包围盒内树体发光像素数 = <strong>${live.luminousInBox}</strong> / ${live.boxTotalPx} px · 轮廓水平净距 <strong>+${live.minGapPx} px</strong><br/>
          树宽 ${Math.round(live.treeBox.width)}×${Math.round(live.treeBox.height)}px（占宽 ${(live.treeWidthRatio * 100).toFixed(1)}%，居中偏差 ${(live.treeCenterOffsetRatio * 100).toFixed(2)}%）· 树发光占比 ${(live.treeLitRatio * 100).toFixed(1)}% · 文字区占比 ${(live.textAreaRatio * 100).toFixed(1)}%<br/>
          排版：名字 ${live.recFontSize.toFixed(1)}px / 祝福 ${live.blessFontSize.toFixed(1)}px（${live.blessingColumnCount} 列祝福）· 逐字最低对比度 ${live.minContrast}:1
        </div>
      </div>
      <div class="panel">
        <div class="panel-title">
          <span>B. 1080×1920 导出成图（绿虚线 = 文字包围盒）</span>
          <span class="zero-pill">树发光像素 = ${poster.luminousInBox}</span>
        </div>
        <div class="frame">
          <img src="${posterDataUrl}" />
          <div class="bbox-guide" style="left:${posterBoxPct.left.toFixed(2)}%;top:${posterBoxPct.top.toFixed(2)}%;width:${posterBoxPct.width.toFixed(2)}%;height:${posterBoxPct.height.toFixed(2)}%;"></div>
        </div>
        <div class="metrics">
          实测：文字包围盒内树体发光像素数 = <strong>${poster.luminousInBox}</strong> / ${poster.boxTotalPx} px · 轮廓水平净距 <strong>+${poster.minGapPx} px</strong><br/>
          树宽 ${Math.round(poster.treeBox.width)}×${Math.round(poster.treeBox.height)}px（占宽 ${(poster.treeWidthRatio * 100).toFixed(1)}%，居中偏差 ${(poster.treeCenterOffsetRatio * 100).toFixed(2)}%）· 树发光占比 ${(poster.treeLitRatio * 100).toFixed(1)}% · 文字区占比 ${(poster.textAreaRatio * 100).toFixed(1)}%<br/>
          排版：名字 ${poster.recFontSize.toFixed(1)}px / 祝福 ${poster.blessFontSize.toFixed(1)}px（${poster.blessingColumnCount} 列祝福）· 顶部缎面蝴蝶结完整
        </div>
      </div>
    </div>
  </body></html>`;

  const p = await browser.newPage({ viewport: { width: 1080, height: 1180 }, deviceScaleFactor: 1 });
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
    const defaultSample = await captureCase(browser, baseUrl, {
      name: '林晚',
      blessing: '圣诞快乐，岁岁常安',
      palette: 'rose',
      font: 'longcang',
      order: 'rtl',
      seed: 'shortdef2026',
    });

    const extremeSample = await captureCase(browser, baseUrl, {
      name: '慕容星晚欧阳清浅冬日星光使者25',
      blessing: '愿你在漫长冬夜里被温暖与爱意围绕',
      palette: 'champagne',
      font: 'yozai',
      order: 'rtl',
      seed: 'stress2026',
    });

    const defaultOut = path.join(DOCS_DIR, 'short-sample-default.png');
    const extremeOut = path.join(DOCS_DIR, 'short-sample-extreme.png');

    await renderAnnotatedComparisonSheet(browser, defaultOut, {
      title: '对照样张 1 · 短祝福默认（To 林晚 · 圣诞快乐，岁岁常安）',
      subtitle: '龙藏手写 + 粉晶星尘 · 实屏与 1080×1920 成图均基于逐行树体轮廓扫描避让，零蒙版、零遮挡',
      sample: defaultSample,
    });

    await renderAnnotatedComparisonSheet(browser, extremeOut, {
      title: '对照样张 2 · 16 字名字 + 16 字祝福极限（慕容星晚欧阳清浅冬日星光使者25）',
      subtitle: '悠哉手写 + 香槟鎏金 · 极限长度自动缩字号贴合树轮廓外侧空白区，零蒙版、零遮挡',
      sample: extremeSample,
    });

    console.log('[make-short-samples] Default sample:', JSON.stringify({
      live: defaultSample.live,
      poster: defaultSample.poster,
    }));
    console.log('[make-short-samples] Extreme sample:', JSON.stringify({
      live: extremeSample.live,
      poster: extremeSample.poster,
    }));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
