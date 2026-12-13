import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { FONTS, HANDWRITE_FONTS, getExpectedFontFiles } from '../assets/fonts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

// Concrete acceptance thresholds
const MIN_CANVAS_NON_EMPTY_RATIO = 0.20;
const MIN_CANVAS_LUMINOUS_RATIO = 0.12;
const MAX_FIRST_LOAD_BYTES = 1_200_000; // < 1.2 MB
const MIN_PNG_BYTES = 80_000; // > 80 KB
const MAX_FONT_BUDGET_BYTES = 350 * 1024; // <= 350 KB

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function parsePngDimensions(buf) {
  const isPng =
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47;
  if (!isPng) return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

async function getTreeCanvasMetrics(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('tree-canvas');
    if (!canvas) throw new Error('tree-canvas missing');
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? width / rect.width : 1;
    const data = ctx.getImageData(0, 0, width, height).data;
    const totalPixels = width * height;
    let nonEmpty = 0;
    let luminous = 0;
    let minLuminousPx = width;
    let maxLuminousPx = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a > 12) nonEmpty += 1;
        if (a > 24 && r + g + b > 70) {
          luminous += 1;
          if (x < minLuminousPx) minLuminousPx = x;
          if (x > maxLuminousPx) maxLuminousPx = x;
        }
      }
    }
    const dataUrl = canvas.toDataURL('image/png');
    return {
      width,
      height,
      nonEmptyRatio: nonEmpty / totalPixels,
      luminousRatio: luminous / totalPixels,
      actualTreeMinX: minLuminousPx / scaleX,
      actualTreeMaxX: maxLuminousPx / scaleX,
      dataUrl,
    };
  });
}

async function getVerticalGeometryReport(page) {
  return page.evaluate(() => {
    const layout = window.__XMAS_LAYOUT__;
    if (!layout) throw new Error('__XMAS_LAYOUT__ missing');
    const container = document.getElementById('tree-vertical-text');
    const recEl = document.getElementById('tree-recipient');
    const blessEl = document.getElementById('tree-blessing');
    if (!container || !recEl || !blessEl) {
      throw new Error('Vertical text DOM elements missing');
    }

    const cRect = container.getBoundingClientRect();
    const rRect = recEl.getBoundingClientRect();
    const bRect = blessEl.getBoundingClientRect();
    const colEls = Array.from(container.querySelectorAll('.v-col'));
    const colRects = colEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.id || el.dataset.colIndex || 'col',
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    });

    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
      order: layout.order,
      leftMargin: layout.leftMargin,
      rightMargin: layout.rightMargin,
      minGap: layout.minGap,
      textZone: layout.textZone,
      treeZone: layout.treeZone,
      textBox: layout.textBox,
      treeBox: layout.treeBox,
      horizontalGap: layout.horizontalGap,
      blessingColumnCount: layout.blessingColumnCount,
      recipientFontSize: layout.recipientFontSize,
      blessingFontSize: layout.blessingFontSize,
      domContainer: {
        left: cRect.left,
        right: cRect.right,
        top: cRect.top,
        bottom: cRect.bottom,
        width: cRect.width,
        height: cRect.height,
      },
      domRecipient: {
        left: rRect.left,
        right: rRect.right,
        top: rRect.top,
        bottom: rRect.bottom,
      },
      domBlessing: {
        left: bRect.left,
        right: bRect.right,
        top: bRect.top,
        bottom: bRect.bottom,
      },
      colRects,
    };
  });
}

function assertVerticalGeometryClean(geo, actualTreeMinX = null) {
  expect(geo.scrollWidth).toBeLessThanOrEqual(geo.viewport.width + 1);

  // Text box completely inside left textZone & within viewport
  expect(geo.domContainer.left).toBeGreaterThanOrEqual(geo.leftMargin - 1);
  expect(geo.domContainer.right).toBeLessThanOrEqual(geo.textZone.right + 1);
  expect(geo.domContainer.top).toBeGreaterThanOrEqual(geo.textZone.top - 1);
  expect(geo.domContainer.bottom).toBeLessThanOrEqual(geo.textZone.bottom + 1);
  expect(geo.domContainer.left).toBeGreaterThanOrEqual(0);
  expect(geo.domContainer.top).toBeGreaterThanOrEqual(0);
  expect(geo.domContainer.bottom).toBeLessThanOrEqual(geo.viewport.height + 1);

  // Every individual column strictly inside textZone
  for (const col of geo.colRects) {
    expect(col.left).toBeGreaterThanOrEqual(geo.textZone.left - 1);
    expect(col.right).toBeLessThanOrEqual(geo.textZone.right + 1);
    expect(col.top).toBeGreaterThanOrEqual(geo.textZone.top - 1);
    expect(col.bottom).toBeLessThanOrEqual(geo.textZone.bottom + 1);
  }

  // Tree box strictly inside viewport & right-hand treeZone
  expect(geo.treeBox.left).toBeGreaterThanOrEqual(geo.treeZone.left - 1);
  expect(geo.treeBox.right).toBeLessThanOrEqual(geo.viewport.width + 1);
  expect(geo.treeBox.top).toBeGreaterThanOrEqual(0);
  expect(geo.treeBox.bottom).toBeLessThanOrEqual(geo.viewport.height + 1);

  // Strict non-overlap with safety gap between vertical text & tree
  const domGap = geo.treeBox.left - geo.domContainer.right;
  expect(domGap).toBeGreaterThanOrEqual(geo.minGap - 1);
  expect(geo.horizontalGap).toBeGreaterThanOrEqual(geo.minGap - 1);

  // If canvas pixel scan is provided, verify actual luminous tree pixels never overlap text
  if (typeof actualTreeMinX === 'number') {
    expect(actualTreeMinX).toBeGreaterThanOrEqual(geo.domContainer.right + geo.minGap - 4);
  }

  // Verify column ordering: RTL puts recipient on the right; LTR puts recipient on the left
  if (geo.order === 'rtl') {
    expect(geo.domRecipient.left).toBeGreaterThan(geo.domBlessing.right - 0.5);
  } else {
    expect(geo.domRecipient.right).toBeLessThan(geo.domBlessing.left + 0.5);
  }
}

async function checkNoTofuRendered(page, family, sampleText) {
  return page.evaluate(
    ({ fam, txt }) => {
      const checkOk = document.fonts.check(`400 28px "${fam}"`, txt);
      const renderHash = (str) => {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#fff';
        ctx.font = `400 32px "${fam}"`;
        ctx.textBaseline = 'middle';
        ctx.fillText(str, 8, 32);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let lit = 0;
        let sig = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > 20) {
            lit += 1;
            sig = (sig * 31 + (i >> 2) + data[i]) >>> 0;
          }
        }
        return { lit, sig };
      };

      const tofuSample = renderHash('\uFFFE');
      const results = [];
      for (const ch of Array.from(txt)) {
        if (/\s/.test(ch)) continue;
        const r = renderHash(ch);
        results.push({
          ch,
          lit: r.lit,
          matchesTofu: r.sig === tofuSample.sig && r.lit === tofuSample.lit,
        });
      }
      const anyBlank = results.some((r) => r.lit < 8);
      const anyTofu = results.some((r) => r.matchesTofu);
      return { checkOk, anyBlank, anyTofu, checkedChars: results.length };
    },
    { fam: family, txt: sampleText }
  );
}

async function exportPosterViaUi(page, outPath) {
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btn-save-png').click();
  const download = await downloadPromise;
  await download.saveAs(outPath);
  return fs.readFileSync(outPath);
}

async function openShareUrlAndCollectHashes(
  browser,
  baseURL,
  sharePath,
  {
    exportPoster = false,
    fontFamily = null,
    enPartnerFamily = null,
    viewport = { width: 390, height: 844 },
    deviceScaleFactor = 2,
    isMobile = true,
    hasTouch = true,
  } = {}
) {
  // Fresh context with zero localStorage to prove stateless URL restoration
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const fetchedFonts = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('response', (res) => {
    if (res.url().includes('/assets/fonts/') && res.status() === 200) {
      fetchedFonts.push(path.basename(new URL(res.url()).pathname));
    }
  });

  await page.goto(`${baseURL}${sharePath}`, { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
  await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
  await expect(page.locator('#envelope-card')).toBeVisible();

  const envelopeFontFamily = await page
    .locator('#envelope-recipient')
    .evaluate((el) => getComputedStyle(el).fontFamily);

  await page.locator('#envelope-card').click();
  await page.waitForFunction(
    () =>
      document.body.dataset.state === 'tree' &&
      document.body.dataset.treeReady === 'true',
    { timeout: 2500 }
  );

  const treeFontInfo = await page.evaluate(
    ({ expectedFamily, expectedEnFamily }) => {
      const recipientFamily = getComputedStyle(document.getElementById('tree-recipient')).fontFamily;
      const blessingFamily = getComputedStyle(document.getElementById('tree-blessing')).fontFamily;
      const checkOk = expectedFamily
        ? document.fonts.check(`400 24px "${expectedFamily}"`, '林晚圣诞快乐')
        : true;
      const enCheckOk = expectedEnFamily
        ? document.fonts.check(`400 24px "${expectedEnFamily}"`, 'ToAlice2026')
        : true;
      return { recipientFamily, blessingFamily, checkOk, enCheckOk };
    },
    { expectedFamily: fontFamily, expectedEnFamily: enPartnerFamily }
  );

  const geometry = await getVerticalGeometryReport(page);
  const metrics = await getTreeCanvasMetrics(page);
  const treePngBytes = Buffer.from(metrics.dataUrl.split(',')[1], 'base64');
  const hash = sha256Buffer(treePngBytes);

  let posterHash = null;
  let posterBytes = 0;
  let posterDims = null;
  let posterLayout = null;
  if (exportPoster) {
    const tmpPoster = path.join(
      SHOTS_DIR,
      `tmp-poster-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`
    );
    const posterBuf = await exportPosterViaUi(page, tmpPoster);
    posterHash = sha256Buffer(posterBuf);
    posterBytes = posterBuf.length;
    posterDims = parsePngDimensions(posterBuf);
    posterLayout = await page.evaluate(() => window.__XMAS_POSTER_LAYOUT__ || null);
    fs.rmSync(tmpPoster, { force: true });
  }

  await context.close();
  return {
    hash,
    posterHash,
    posterBytes,
    posterDims,
    posterLayout,
    geometry,
    metrics,
    consoleErrors,
    fetchedFonts,
    envelopeFontFamily,
    treeFontInfo,
  };
}

test.describe('H5 随机圣诞树贺卡 · 机器验收（手写字体 + 树左侧竖排祝福）', () => {
  test('1-3 & 6-7: 首屏排版、懒加载预算(<1.2MB)、三态流畅切换、竖排几何不重叠、1080x1920 PNG 保存与零报错', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const responseSizes = [];
    const externalRequests = [];
    const fetchedFontFiles = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1:') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    });
    page.on('response', async (res) => {
      try {
        const url = res.url();
        if (url.startsWith('http://127.0.0.1:')) {
          if (url.includes('/assets/fonts/') && res.status() === 200) {
            fetchedFontFiles.push(path.basename(new URL(url).pathname));
          }
          const body = await res.body();
          responseSizes.push({ url, bytes: body.length, status: res.status() });
        }
      } catch {
        // Ignore streaming/aborted responses
      }
    });

    // ---- 验收 1: 390x844 打开 /，表单可见，无横向滚动，所有可点元素高度 >= 44px ----
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');

    const firstLoadBytes = responseSizes.reduce((acc, r) => acc + r.bytes, 0);
    expect(externalRequests).toEqual([]);
    expect(firstLoadBytes).toBeLessThan(MAX_FIRST_LOAD_BYTES);
    // Strict lazy-load check: ONLY default font (noto-serif-sc.woff2) fetched on first screen
    expect(fetchedFontFiles).toEqual(['noto-serif-sc.woff2']);

    await expect(page.locator('#compose-form')).toBeVisible();
    await expect(page.locator('#input-name')).toBeVisible();
    await expect(page.locator('#input-blessing')).toBeVisible();
    await expect(page.locator('#font-grid')).toBeVisible();
    await expect(page.locator('#order-grid')).toBeVisible();
    await expect(page.locator('#btn-generate')).toBeVisible();

    // Must have 9 fonts (3 new handwrite + 6 existing) + 1 random = 10 choices, and 2 column order buttons
    expect(await page.locator('#font-grid .font-btn').count()).toBe(FONTS.length + 1);
    expect(await page.locator('#order-grid .order-btn').count()).toBe(2);

    const layoutCheck = await page.evaluate(() => {
      const scrollWidth = document.documentElement.scrollWidth;
      const innerWidth = window.innerWidth;
      const interactive = Array.from(
        document.querySelectorAll('#view-compose button, #view-compose input, #view-compose textarea, #view-compose a')
      ).filter((el) => {
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
      });
      const heights = interactive.map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          tag: el.tagName,
          id:
            el.id ||
            el.dataset.paletteChoice ||
            el.dataset.fontChoice ||
            el.dataset.orderChoice ||
            el.textContent.trim().slice(0, 12),
          height: Math.round(rect.height * 100) / 100,
        };
      });
      return { scrollWidth, innerWidth, heights };
    });

    expect(layoutCheck.scrollWidth).toBeLessThanOrEqual(layoutCheck.innerWidth + 1);
    expect(layoutCheck.heights.length).toBeGreaterThanOrEqual(20);
    for (const item of layoutCheck.heights) {
      expect(item.height, `clickable ${item.id} height >= 44px`).toBeGreaterThanOrEqual(44);
    }

    await page.screenshot({ path: path.join(SHOTS_DIR, '01-compose.png') });

    // Verify lazy-loading triggers ONLY when selecting a handwritten font pair (longcang -> long-cang + caveat)
    await page.locator('[data-font-choice="longcang"]').click();
    await expect(page.locator('body')).toHaveAttribute('data-font', 'longcang');
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
    expect([...fetchedFontFiles].sort()).toEqual(
      ['noto-serif-sc.woff2', 'long-cang.woff2', 'caveat-latin.woff2'].sort()
    );

    // ---- 验收 2: 填写名字 + 祝福语 + 选颜色 + 选手写字体 -> 生成 -> 信封出现且在视口内 ----
    await page.locator('#input-name').fill('小星');
    await page.locator('#input-blessing').fill('愿你今夜星河璀璨，圣诞快乐！');
    await page.locator('[data-palette-choice="rose"]').click();
    await page.locator('[data-order-choice="rtl"]').click();
    await page.locator('#btn-generate').click();

    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
    expect(page.url()).toContain('f=longcang');
    expect(page.url()).toContain('d=rtl');

    const envelope = page.locator('#envelope-card');
    await expect(envelope).toBeVisible();
    await expect(page.locator('#envelope-recipient')).toHaveText('小星');
    const envFontFamily = await page
      .locator('#envelope-recipient')
      .evaluate((el) => getComputedStyle(el).fontFamily);
    expect(envFontFamily).toContain('XmasLongCang');
    expect(envFontFamily).toContain('XmasCaveat');

    const envBox = await envelope.boundingBox();
    expect(envBox).not.toBeNull();
    expect(envBox.x).toBeGreaterThanOrEqual(0);
    expect(envBox.y).toBeGreaterThanOrEqual(0);
    expect(envBox.x + envBox.width).toBeLessThanOrEqual(390 + 1);
    expect(envBox.y + envBox.height).toBeLessThanOrEqual(844 + 1);

    await page.screenshot({ path: path.join(SHOTS_DIR, '02-envelope.png') });

    // ---- 验收 3: 点信封 -> <= 2.5s 内树可见，竖排几何不重叠，canvas 非空占比达标 ----
    const clickStart = Date.now();
    await envelope.click();
    await page.waitForFunction(
      () =>
        document.body.dataset.state === 'tree' &&
        document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    const openDurationMs = Date.now() - clickStart;
    expect(openDurationMs).toBeLessThanOrEqual(2500);

    await expect(page.locator('#view-envelope')).toBeHidden();
    await expect(page.locator('#tree-canvas')).toBeVisible();
    await expect(page.locator('#tree-vertical-text')).toBeVisible();
    await expect(page.locator('#tree-recipient')).toContainText('小星');
    await expect(page.locator('#tree-blessing')).toContainText('愿你今夜星河璀璨，圣诞快乐！');

    const metrics = await getTreeCanvasMetrics(page);
    expect(metrics.nonEmptyRatio).toBeGreaterThanOrEqual(MIN_CANVAS_NON_EMPTY_RATIO);
    expect(metrics.luminousRatio).toBeGreaterThanOrEqual(MIN_CANVAS_LUMINOUS_RATIO);

    const geo = await getVerticalGeometryReport(page);
    assertVerticalGeometryClean(geo, metrics.actualTreeMinX);

    await page.screenshot({ path: path.join(SHOTS_DIR, '03-tree-rose-longcang.png') });

    // ---- 验收 6: 保存成图 PNG 尺寸 1080x1920，> 80KB ----
    const pngPath = path.join(SHOTS_DIR, '04-poster-1080x1920.png');
    const pngBuf = await exportPosterViaUi(page, pngPath);
    const dims = parsePngDimensions(pngBuf);
    expect(dims).toEqual({ width: 1080, height: 1920 });
    expect(pngBuf.length).toBeGreaterThan(MIN_PNG_BYTES);

    // Verify reversible navigation (Tree -> Envelope -> Compose)
    await page.locator('#btn-tree-envelope').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    await expect(page.locator('#envelope-card')).toBeVisible();

    await page.locator('#btn-env-edit').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'compose');
    await expect(page.locator('#compose-form')).toBeVisible();

    // ---- 验收 7: console.error === 0 ----
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    console.log(
      `[METRICS-MAIN] firstLoadBytes=${firstLoadBytes} initialFonts=${fetchedFontFiles[0]} ` +
        `openDurationMs=${openDurationMs} nonEmptyRatio=${(metrics.nonEmptyRatio * 100).toFixed(2)}% ` +
        `luminousRatio=${(metrics.luminousRatio * 100).toFixed(2)}% ` +
        `textBox=(${geo.domContainer.left.toFixed(1)},${geo.domContainer.top.toFixed(1)},${geo.domContainer.right.toFixed(1)},${geo.domContainer.bottom.toFixed(1)}) ` +
        `treeBoxLeft=${geo.treeBox.left.toFixed(1)} actualTreeMinX=${metrics.actualTreeMinX.toFixed(1)} ` +
        `gap=${geo.horizontalGap.toFixed(1)}px(min>=${geo.minGap}px) ` +
        `posterBytes=${pngBuf.length} posterDims=${dims.width}x${dims.height} consoleErrors=0`
    );
  });

  test('4 & 5: 分享链接无状态确定性（两次打开同 hash）与差异性（改名字/颜色/祝福语/列序不同 hash）', async ({
    browser,
    baseURL,
  }) => {
    const baseQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=longcang&d=rtl&s=seed2026';

    const diffNameQuery =
      '/?n=' +
      encodeURIComponent('陈安') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=longcang&d=rtl&s=seed2026';

    const diffColorQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=emerald&f=longcang&d=rtl&s=seed2026';

    const diffBlessingQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('平安夜快乐，愿好运常伴') +
      '&c=rose&f=longcang&d=rtl&s=seed2026';

    const diffOrderQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=longcang&d=ltr&s=seed2026';

    const runA1 = await openShareUrlAndCollectHashes(browser, baseURL, baseQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    const runA2 = await openShareUrlAndCollectHashes(browser, baseURL, baseQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(runA1.consoleErrors).toEqual([]);
    expect(runA2.consoleErrors).toEqual([]);
    expect(runA1.hash).toBe(runA2.hash);
    expect(runA1.posterHash).toBe(runA2.posterHash);
    assertVerticalGeometryClean(runA1.geometry, runA1.metrics.actualTreeMinX);

    const runDiffName = await openShareUrlAndCollectHashes(browser, baseURL, diffNameQuery);
    expect(runDiffName.consoleErrors).toEqual([]);
    expect(runDiffName.hash).not.toBe(runA1.hash);

    const runDiffColor = await openShareUrlAndCollectHashes(browser, baseURL, diffColorQuery);
    expect(runDiffColor.consoleErrors).toEqual([]);
    expect(runDiffColor.hash).not.toBe(runA1.hash);

    const runDiffBlessing = await openShareUrlAndCollectHashes(browser, baseURL, diffBlessingQuery);
    expect(runDiffBlessing.consoleErrors).toEqual([]);
    expect(runDiffBlessing.hash).not.toBe(runA1.hash);

    // Column order switch (rtl -> ltr) must flip column X order & yield a distinct canvas poster hash
    const runDiffOrder = await openShareUrlAndCollectHashes(browser, baseURL, diffOrderQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(runDiffOrder.consoleErrors).toEqual([]);
    expect(runDiffOrder.geometry.order).toBe('ltr');
    assertVerticalGeometryClean(runDiffOrder.geometry, runDiffOrder.metrics.actualTreeMinX);
    expect(runDiffOrder.posterHash).not.toBe(runA1.posterHash);

    // Determinism check for LTR link opened twice
    const runDiffOrder2 = await openShareUrlAndCollectHashes(browser, baseURL, diffOrderQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(runDiffOrder2.posterHash).toBe(runDiffOrder.posterHash);

    const uniqueTreeSet = new Set([
      runA1.hash,
      runDiffName.hash,
      runDiffColor.hash,
      runDiffBlessing.hash,
    ]);
    expect(uniqueTreeSet.size).toBe(4);

    console.log(
      `[METRICS-HASH] base1=${runA1.hash.slice(0, 16)} base2=${runA2.hash.slice(0, 16)} ` +
        `posterRtl=${runA1.posterHash.slice(0, 16)} posterLtr=${runDiffOrder.posterHash.slice(0, 16)} ` +
        `diffName=${runDiffName.hash.slice(0, 16)} diffColor=${runDiffColor.hash.slice(0, 16)} ` +
        `diffBlessing=${runDiffBlessing.hash.slice(0, 16)}`
    );
  });

  test('手写与全套字体验收: 9 款字体(含 3 对中英手写)全部加载生效无 tofu、成图像素 hash 两两不同', async ({
    browser,
    baseURL,
  }) => {
    const posterHashes = new Map();
    const fontMetrics = [];

    for (const font of FONTS) {
      const query =
        '/?n=' +
        encodeURIComponent('Alice·林晚') +
        '&m=' +
        encodeURIComponent('圣诞快乐，愿你万事胜意，岁岁常安') +
        `&c=rose&f=${font.id}&d=rtl&s=fontseed2026`;

      const res = await openShareUrlAndCollectHashes(browser, baseURL, query, {
        exportPoster: true,
        fontFamily: font.family,
        enPartnerFamily: font.enPartner ? font.enPartner.family : null,
      });

      expect(res.consoleErrors).toEqual([]);
      // Must load ONLY the requested font file(s) — zero preloading of unselected fonts
      expect([...res.fetchedFonts].sort()).toEqual([...getExpectedFontFiles(font.id)].sort());
      // document.fonts.check must be true for both Chinese font and English partner font
      expect(res.treeFontInfo.checkOk, `document.fonts.check for ${font.id}`).toBe(true);
      expect(res.treeFontInfo.enCheckOk, `enPartner document.fonts.check for ${font.id}`).toBe(true);
      // Envelope name, tree name, and tree blessing must all apply the selected font family
      expect(res.envelopeFontFamily).toContain(font.family);
      expect(res.treeFontInfo.recipientFamily).toContain(font.family);
      expect(res.treeFontInfo.blessingFamily).toContain(font.family);
      if (font.enPartner) {
        expect(res.treeFontInfo.recipientFamily).toContain(font.enPartner.family);
      }
      // Vertical geometry clean on every font
      assertVerticalGeometryClean(res.geometry, res.metrics.actualTreeMinX);
      // Exported 1080x1920 PNG must be valid
      expect(res.posterDims).toEqual({ width: 1080, height: 1920 });
      expect(res.posterBytes).toBeGreaterThan(MIN_PNG_BYTES);

      posterHashes.set(font.id, res.posterHash);
      fontMetrics.push(`${font.id}:${res.posterHash.slice(0, 12)}`);
    }

    // All 9 fonts must yield 9 strictly distinct 1080x1920 canvas poster pixel hashes
    const uniquePosterHashes = new Set(posterHashes.values());
    expect(uniquePosterHashes.size).toBe(FONTS.length);

    // Explicit no-tofu glyph rendering verification on all 3 new handwritten Chinese+English pairs
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    for (const hw of HANDWRITE_FONTS) {
      await page.goto(
        `${baseURL}/?n=${encodeURIComponent('林晚')}&m=${encodeURIComponent('圣诞快乐，岁岁常安')}&c=rose&f=${hw.id}&s=tofu1`,
        { waitUntil: 'networkidle' }
      );
      await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
      const zhTofu = await checkNoTofuRendered(page, hw.family, '林晚圣诞快乐，愿你万事胜意，岁岁常安「」');
      expect(zhTofu.checkOk, `${hw.id} zh check`).toBe(true);
      expect(zhTofu.anyBlank, `${hw.id} zh no blank`).toBe(false);
      expect(zhTofu.anyTofu, `${hw.id} zh no tofu`).toBe(false);

      const enTofu = await checkNoTofuRendered(page, hw.enPartner.family, 'ToAlice2026');
      expect(enTofu.checkOk, `${hw.id} en check`).toBe(true);
      expect(enTofu.anyBlank, `${hw.id} en no blank`).toBe(false);
      expect(enTofu.anyTofu, `${hw.id} en no tofu`).toBe(false);
    }
    await context.close();

    console.log(`[METRICS-FONTS] unique=${uniquePosterHashes.size}/${FONTS.length} ${fontMetrics.join(' ')}`);
  });

  test('竖排边界压力验收: 40字祝福 + 16字名字 + 空名/默认祝福回退，390x844 与 1080x1920 均不溢出不压树', async ({
    browser,
    baseURL,
  }) => {
    const longName16 = '慕容星晚欧阳清浅冬日星光使者25'; // 16 chars
    const longBlessing40 =
      '愿你在漫长冬夜里始终被温暖与爱意温柔围绕，所念皆如愿，所行皆坦途，圣诞快乐常安！'; // exact 40 chars
    expect(Array.from(longName16).length).toBe(16);
    expect(Array.from(longBlessing40).length).toBe(40);

    const makeQuery = (order) =>
      '/?n=' +
      encodeURIComponent(longName16) +
      '&m=' +
      encodeURIComponent(longBlessing40) +
      `&c=gold&f=yozai&d=${order}&s=stress2026`;

    // 1. 390x844 mobile viewport (both RTL & LTR)
    const mobRtl = await openShareUrlAndCollectHashes(browser, baseURL, makeQuery('rtl'), {
      exportPoster: true,
      fontFamily: 'XmasYozai',
      enPartnerFamily: 'XmasKalam',
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    expect(mobRtl.consoleErrors).toEqual([]);
    expect(mobRtl.geometry.blessingColumnCount).toBe(2);
    assertVerticalGeometryClean(mobRtl.geometry, mobRtl.metrics.actualTreeMinX);

    const mobLtr = await openShareUrlAndCollectHashes(browser, baseURL, makeQuery('ltr'), {
      exportPoster: false,
      fontFamily: 'XmasYozai',
      enPartnerFamily: 'XmasKalam',
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    expect(mobLtr.consoleErrors).toEqual([]);
    expect(mobLtr.geometry.blessingColumnCount).toBe(2);
    assertVerticalGeometryClean(mobLtr.geometry, mobLtr.metrics.actualTreeMinX);

    // 2. 1080x1920 poster layout geometry check (from mobRtl exported poster)
    const pLayout = mobRtl.posterLayout;
    expect(pLayout).not.toBeNull();
    expect(pLayout.blessingColumnCount).toBe(2);
    expect(pLayout.textBox.left).toBeGreaterThanOrEqual(pLayout.leftMargin - 1);
    expect(pLayout.textBox.right).toBeLessThanOrEqual(pLayout.textZone.right + 1);
    expect(pLayout.textBox.top).toBeGreaterThanOrEqual(pLayout.textZone.top - 1);
    expect(pLayout.textBox.bottom).toBeLessThanOrEqual(pLayout.textZone.bottom + 1);
    expect(pLayout.treeBox.left - pLayout.textBox.right).toBeGreaterThanOrEqual(pLayout.minGap - 1);
    expect(pLayout.treeBox.right).toBeLessThanOrEqual(1080);
    expect(pLayout.treeBox.bottom).toBeLessThanOrEqual(1920);

    // 3. 1080x1920 full-HD live viewport check
    const hdRtl = await openShareUrlAndCollectHashes(browser, baseURL, makeQuery('rtl'), {
      exportPoster: false,
      fontFamily: 'XmasYozai',
      enPartnerFamily: 'XmasKalam',
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
    });
    expect(hdRtl.consoleErrors).toEqual([]);
    expect(hdRtl.geometry.blessingColumnCount).toBe(2);
    assertVerticalGeometryClean(hdRtl.geometry, hdRtl.metrics.actualTreeMinX);

    // 4. Empty name / default blessing fallback check
    const fallbackCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const fallbackPage = await fallbackCtx.newPage();
    // Default blessing when m is omitted in share URL
    await fallbackPage.goto(`${baseURL}/?n=${encodeURIComponent('小满')}&c=glacier&f=mashanzheng&s=def01`, {
      waitUntil: 'networkidle',
    });
    await fallbackPage.locator('#envelope-card').click();
    await fallbackPage.waitForFunction(
      () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    const defaultBlessText = await fallbackPage.locator('#tree-blessing').textContent();
    expect((defaultBlessText || '').trim().length).toBeGreaterThanOrEqual(6);
    const defGeo = await getVerticalGeometryReport(fallbackPage);
    assertVerticalGeometryClean(defGeo);

    // Direct computeCardLayout empty-name + empty-blessing resilience check
    const emptyRes = await fallbackPage.evaluate(async () => {
      const { computeCardLayout } = await import('/assets/vertical-layout.js');
      const l = computeCardLayout({
        width: 390,
        height: 844,
        card: { name: '', blessing: '', font: 'longcang', order: 'rtl' },
        mode: 'live',
      });
      return {
        recText: l.columns[0].text,
        blessText: l.columns[1].text,
        gap: l.horizontalGap,
        minGap: l.minGap,
        textBox: l.textBox,
        textZone: l.textZone,
      };
    });
    expect(emptyRes.recText).toBe('To 挚友');
    expect(emptyRes.blessText.length).toBeGreaterThanOrEqual(6);
    expect(emptyRes.gap).toBeGreaterThanOrEqual(emptyRes.minGap);
    expect(emptyRes.textBox.left).toBeGreaterThanOrEqual(emptyRes.textZone.left);
    await fallbackCtx.close();

    console.log(
      `[METRICS-STRESS] 390x844_rtl(textBox=${mobRtl.geometry.domContainer.left.toFixed(1)}..${mobRtl.geometry.domContainer.right.toFixed(1)}, ` +
        `treeLeft=${mobRtl.geometry.treeBox.left.toFixed(1)}, gap=${mobRtl.geometry.horizontalGap.toFixed(1)}px, cols=${mobRtl.geometry.blessingColumnCount}) ` +
        `1080x1920_live(textBox=${hdRtl.geometry.domContainer.left.toFixed(1)}..${hdRtl.geometry.domContainer.right.toFixed(1)}, ` +
        `treeLeft=${hdRtl.geometry.treeBox.left.toFixed(1)}, gap=${hdRtl.geometry.horizontalGap.toFixed(1)}px) ` +
        `1080x1920_poster(textBox=${pLayout.textBox.left.toFixed(1)}..${pLayout.textBox.right.toFixed(1)}, ` +
        `treeLeft=${pLayout.treeBox.left.toFixed(1)}, gap=${pLayout.horizontalGap.toFixed(1)}px)`
    );
  });

  test('子路径 /xmas/ 静态部署兼容性、字体体积(<=350KB/对)与 MIME 类型及未知路径 404 检查', async ({
    request,
    page,
  }) => {
    const indexRes = await request.get('/xmas/');
    expect(indexRes.status()).toBe(200);
    const html = await indexRes.text();
    expect(html).toContain('<title>圣诞星光信封 · 随机圣诞树贺卡</title>');

    const jsRes = await request.get('/xmas/assets/app.js');
    expect(jsRes.status()).toBe(200);
    expect(jsRes.headers()['content-type']).toContain('text/javascript');
    expect((await jsRes.body()).length).toBeGreaterThan(1000);

    // Verify all local font files (and Chinese+English pairs combined) are <= 350KB & font/woff2
    for (const font of FONTS) {
      const fontRes = await request.get(`/xmas/assets/fonts/${font.file}`);
      expect(fontRes.status(), `status for ${font.file}`).toBe(200);
      expect(fontRes.headers()['content-type']).toContain('font/woff2');
      const fontBody = await fontRes.body();
      expect(fontBody.length, `${font.file} <= 350KB`).toBeLessThanOrEqual(MAX_FONT_BUDGET_BYTES);
      expect(fontBody.length).toBeGreaterThan(20_000);

      if (font.enPartner) {
        const enRes = await request.get(`/xmas/assets/fonts/${font.enPartner.file}`);
        expect(enRes.status(), `status for ${font.enPartner.file}`).toBe(200);
        expect(enRes.headers()['content-type']).toContain('font/woff2');
        const enBody = await enRes.body();
        expect(enBody.length).toBeGreaterThan(4_000);
        expect(
          fontBody.length + enBody.length,
          `${font.id} zh+en pair <= 350KB`
        ).toBeLessThanOrEqual(MAX_FONT_BUDGET_BYTES);
      }
    }

    const notFoundRes = await request.get('/xmas/does-not-exist-xyz');
    expect(notFoundRes.status()).toBe(404);

    // Verify rendering under /xmas/ subpath with a handwritten font pair (mashanzheng) and LTR order
    await page.goto(
      '/xmas/?n=' +
        encodeURIComponent('极光') +
        '&m=' +
        encodeURIComponent('愿冬日极光为你点亮新年') +
        '&c=emerald&f=mashanzheng&d=ltr&s=aurora88',
      { waitUntil: 'networkidle' }
    );
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
    await expect(page.locator('#envelope-card')).toBeVisible();
    await page.locator('#envelope-card').click();
    await page.waitForFunction(
      () =>
        document.body.dataset.state === 'tree' &&
        document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    const fontLoadedOnSubpath = await page.evaluate(() => ({
      zh: document.fonts.check('400 24px "XmasMaShanZheng"', '极光愿冬日'),
      en: document.fonts.check('400 24px "XmasSacramento"', 'To'),
    }));
    expect(fontLoadedOnSubpath).toEqual({ zh: true, en: true });
    const subGeo = await getVerticalGeometryReport(page);
    expect(subGeo.order).toBe('ltr');
    assertVerticalGeometryClean(subGeo);
    await page.screenshot({ path: path.join(SHOTS_DIR, '05-tree-emerald-ltr.png') });
  });
});
