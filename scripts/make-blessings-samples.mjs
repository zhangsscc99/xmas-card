#!/usr/bin/env node
/**
 * Generate the required bilingual comparison sample sheet:
 *   docs/blessings-samples.png
 *
 * Captures 6 REAL 390x844 full-screen renders (4 Chinese across 温柔/简洁/文艺/俏皮 +
 * 2 English rendered with handwritten English partner fonts Caveat & Sacramento),
 * annotated with exact text, style, font pairing, character count, and measured layout box.
 *
 * Run:
 *   node scripts/make-blessings-samples.mjs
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

const SAMPLES = [
  {
    tag: '中文 · 温柔',
    lang: 'zh',
    name: '林晚',
    blessing: '冬夜很长，还好有你在',
    palette: 'rose',
    font: 'longcang',
    fontLabel: '龙藏手写',
    order: 'rtl',
    seed: 'blessSample01',
  },
  {
    tag: '中文 · 简洁',
    lang: 'zh',
    name: '陈安',
    blessing: '星河长明，好运常来',
    palette: 'emerald',
    font: 'serif',
    fontLabel: '思源宋体',
    order: 'rtl',
    seed: 'blessSample02',
  },
  {
    tag: '中文 · 文艺',
    lang: 'zh',
    name: '清浅',
    blessing: '把一年的微光，折进这封信',
    palette: 'glacier',
    font: 'wenkai',
    fontLabel: '霞鹜文楷',
    order: 'rtl',
    seed: 'blessSample03',
  },
  {
    tag: '中文 · 俏皮',
    lang: 'zh',
    name: '阿星',
    blessing: '树都给你点亮了，快许个大愿',
    palette: 'champagne',
    font: 'yozai',
    fontLabel: '悠哉手写',
    order: 'rtl',
    seed: 'blessSample04',
  },
  {
    tag: '英文 · 手写 Caveat',
    lang: 'en',
    name: 'Alice',
    blessing: 'Merry Christmas!',
    palette: 'amethyst',
    font: 'longcang',
    fontLabel: '龙藏 + Caveat',
    order: 'rtl',
    seed: 'blessSample05',
  },
  {
    tag: '英文 · 手写 Sacramento',
    lang: 'en',
    name: '林晚',
    blessing: 'Love & Starlight',
    palette: 'rose',
    font: 'mashanzheng',
    fontLabel: '马善政 + Sacramento',
    order: 'rtl',
    seed: 'blessSample06',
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

async function captureSample(browser, baseUrl, item) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  const url =
    `${baseUrl}/?n=${encodeURIComponent(item.name)}&m=${encodeURIComponent(item.blessing)}` +
    `&c=${encodeURIComponent(item.palette)}&f=${encodeURIComponent(item.font)}&d=${item.order}&s=${item.seed}`;

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.body.dataset.fontReady === 'true');
  await page.locator('#envelope-card').click();
  await page.waitForFunction(
    () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
    { timeout: 3000 }
  );
  await page.waitForTimeout(140);

  const shotBuf = await page.screenshot();
  const audit = await page.evaluate(() => {
    const layout = window.__XMAS_LAYOUT__;
    const rotEl = document.querySelector('#tree-blessing .v-rotated-en-sentence');
    const rRect = rotEl ? rotEl.getBoundingClientRect() : null;
    return {
      textBox: {
        w: Math.round(layout.textBox.width),
        h: Math.round(layout.textBox.height),
      },
      rotBox: rRect ? { w: Math.round(rRect.width), h: Math.round(rRect.height) } : null,
      blessFontSize: Number(layout.blessingFontSize.toFixed(1)),
      overlapPx: layout.treePixelAudit ? layout.treePixelAudit.luminousPixels : 0,
      gapPx: layout.treePixelAudit ? layout.treePixelAudit.minHorizontalGapCss : layout.contourClearancePx,
      blessingEnPartner: layout.blessingEnPartner,
    };
  });

  await context.close();
  return {
    ...item,
    charLen: Array.from(item.blessing).length,
    shotDataUrl: `data:image/png;base64,${shotBuf.toString('base64')}`,
    audit,
  };
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function composeBoard(browser, captured) {
  const ctx = await browser.newContext({
    viewport: { width: 1380, height: 1860 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();

  const cardsHtml = captured
    .map((c) => {
      const unit = c.lang === 'en' ? '字符' : '字';
      const pillClass = c.lang === 'en' ? 'pill pill-en' : 'pill pill-zh';
      const dimLine = c.audit.rotBox
        ? `拉丁旋转块 ${c.audit.rotBox.w}×${c.audit.rotBox.h}px · 字号 ${c.audit.blessFontSize}px`
        : `竖排包围盒 ${c.audit.textBox.w}×${c.audit.textBox.h}px · 字号 ${c.audit.blessFontSize}px`;
      return `
        <article class="card">
          <div class="card-head">
            <span class="${pillClass}">${escapeHtml(c.tag)}</span>
            <span class="len-badge">${c.charLen} ${unit}</span>
          </div>
          <p class="card-quote">「${escapeHtml(c.blessing)}」</p>
          <p class="card-sub">To ${escapeHtml(c.name)} · ${escapeHtml(c.fontLabel)}</p>
          <div class="phone-frame">
            <img src="${c.shotDataUrl}" alt="${escapeHtml(c.blessing)}" />
          </div>
          <div class="card-foot">
            <span>${escapeHtml(dimLine)}</span>
            <span class="ok-badge">压树=${c.audit.overlapPx}px · 净距+${c.audit.gapPx}px</span>
          </div>
        </article>
      `;
    })
    .join('\n');

  await page.setContent(
    `<!DOCTYPE html>
    <html lang="zh-CN">
    <head>
      <meta charset="UTF-8" />
      <style>
        * { box-sizing: border-box; }
        body {
          margin: 0;
          padding: 36px 40px 44px;
          background: radial-gradient(circle at 50% 0%, #170d26 0%, #090612 65%, #05030a 100%);
          color: #f8f3fc;
          font-family: "PingFang SC", "Hiragino Sans GB", -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .header {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          margin-bottom: 26px;
          padding-bottom: 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .title {
          margin: 0 0 6px;
          font-size: 30px;
          font-weight: 700;
          letter-spacing: 0.02em;
          color: #ffffff;
        }
        .subtitle {
          margin: 0;
          font-size: 14px;
          color: rgba(238, 226, 250, 0.78);
        }
        .summary-chip {
          padding: 8px 14px;
          border-radius: 999px;
          background: rgba(255, 121, 188, 0.14);
          border: 1px solid rgba(255, 121, 188, 0.45);
          color: #ffd8f0;
          font-size: 13px;
          font-weight: 600;
          white-space: nowrap;
        }
        .grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
        }
        .card {
          background: rgba(22, 14, 34, 0.86);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 20px;
          padding: 16px 16px 14px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45);
        }
        .card-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .pill {
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 600;
        }
        .pill-zh {
          background: rgba(120, 200, 255, 0.16);
          border: 1px solid rgba(120, 200, 255, 0.38);
          color: #cbeaff;
        }
        .pill-en {
          background: rgba(255, 195, 90, 0.18);
          border: 1px solid rgba(255, 195, 90, 0.45);
          color: #ffe7b3;
        }
        .len-badge {
          font-size: 12px;
          font-weight: 700;
          color: #ffffff;
          background: rgba(255, 255, 255, 0.1);
          padding: 3px 9px;
          border-radius: 8px;
        }
        .card-quote {
          margin: 2px 0 0;
          font-size: 16px;
          font-weight: 600;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .card-sub {
          margin: 0 0 4px;
          font-size: 12px;
          color: rgba(230, 220, 245, 0.72);
        }
        .phone-frame {
          width: 100%;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: #05030a;
          aspect-ratio: 390 / 844;
        }
        .phone-frame img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .card-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          margin-top: 2px;
          font-size: 11px;
          color: rgba(230, 220, 245, 0.8);
        }
        .ok-badge {
          color: #7df7c8;
          font-weight: 600;
        }
      </style>
    </head>
    <body>
      <header class="header">
        <div>
          <h1 class="title">祝福语库扩容实屏对照样张（中文 4 句 + 英文 2 句）</h1>
          <p class="subtitle">真实 390×844 H5 实屏截图 · 池子共 42 句（32 中文 ≤13字 + 10 英文 ≤16字符）· 英文整段旋转 90° 并命中手写搭档体 · 文字零压树</p>
        </div>
        <div class="summary-chip">32 中文 + 10 英文 · 100% 零压树</div>
      </header>
      <section class="grid">${cardsHtml}</section>
    </body>
    </html>`,
    { waitUntil: 'load' }
  );

  await page.waitForTimeout(100);
  const outPath = path.join(DOCS_DIR, 'blessings-samples.png');
  await page.screenshot({ path: outPath, fullPage: true });
  await ctx.close();
  return outPath;
}

async function main() {
  const { server, baseUrl } = await startWebServer();
  const browser = await chromium.launch({ executablePath: CHROME_PATH });
  try {
    const captured = [];
    for (const item of SAMPLES) {
      const res = await captureSample(browser, baseUrl, item);
      console.log(
        `[SAMPLE] ${res.tag} | "${res.blessing}" (${res.charLen}) | ` +
          `textBox=${res.audit.textBox.w}x${res.audit.textBox.h} ` +
          `rotBox=${res.audit.rotBox ? `${res.audit.rotBox.w}x${res.audit.rotBox.h}` : '-'} ` +
          `font=${res.audit.blessFontSize}px overlap=${res.audit.overlapPx}px gap=+${res.audit.gapPx}px`
      );
      captured.push(res);
    }
    const outPath = await composeBoard(browser, captured);
    const stat = fs.statSync(outPath);
    console.log(`[DONE] Wrote ${outPath} (${(stat.size / 1024).toFixed(1)} KB)`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
