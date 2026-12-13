import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { FONTS } from '../assets/fonts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

// Concrete acceptance thresholds
const MIN_CANVAS_NON_EMPTY_RATIO = 0.20;
const MIN_CANVAS_LUMINOUS_RATIO = 0.12;
const MAX_FIRST_LOAD_BYTES = 1_200_000; // < 1.2 MB
const MIN_PNG_BYTES = 80_000; // > 80 KB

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
    const data = ctx.getImageData(0, 0, width, height).data;
    const totalPixels = width * height;
    let nonEmpty = 0;
    let luminous = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a > 12) nonEmpty += 1;
      if (a > 24 && r + g + b > 70) luminous += 1;
    }
    const dataUrl = canvas.toDataURL('image/png');
    return {
      width,
      height,
      nonEmptyRatio: nonEmpty / totalPixels,
      luminousRatio: luminous / totalPixels,
      dataUrl,
    };
  });
}

async function exportPosterViaUi(page, outPath) {
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btn-save-png').click();
  const download = await downloadPromise;
  await download.saveAs(outPath);
  return fs.readFileSync(outPath);
}

async function openShareUrlAndCollectHashes(browser, baseURL, sharePath, { exportPoster = false, fontFamily = null } = {}) {
  // Fresh context with zero localStorage to prove stateless URL restoration
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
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

  const treeFontInfo = await page.evaluate((expectedFamily) => {
    const recipientFamily = getComputedStyle(document.getElementById('tree-recipient')).fontFamily;
    const blessingFamily = getComputedStyle(document.getElementById('tree-blessing')).fontFamily;
    const checkOk = expectedFamily
      ? document.fonts.check(`400 24px "${expectedFamily}"`, '林晚圣诞快乐')
      : true;
    return { recipientFamily, blessingFamily, checkOk };
  }, fontFamily);

  const metrics = await getTreeCanvasMetrics(page);
  const treePngBytes = Buffer.from(metrics.dataUrl.split(',')[1], 'base64');
  const hash = sha256Buffer(treePngBytes);

  let posterHash = null;
  let posterBytes = 0;
  let posterDims = null;
  if (exportPoster) {
    const tmpPoster = path.join(SHOTS_DIR, `tmp-poster-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`);
    const posterBuf = await exportPosterViaUi(page, tmpPoster);
    posterHash = sha256Buffer(posterBuf);
    posterBytes = posterBuf.length;
    posterDims = parsePngDimensions(posterBuf);
    fs.rmSync(tmpPoster, { force: true });
  }

  await context.close();
  return {
    hash,
    posterHash,
    posterBytes,
    posterDims,
    metrics,
    consoleErrors,
    fetchedFonts,
    envelopeFontFamily,
    treeFontInfo,
  };
}

test.describe('H5 随机圣诞树贺卡 · 机器验收（含 6 款字体）', () => {
  test('1-3 & 6-7: 首屏排版、懒加载预算(<1.2MB)、三态流畅切换、树渲染占比、1080x1920 PNG 保存与零报错', async ({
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
          const body = await res.body();
          responseSizes.push({ url, bytes: body.length, status: res.status() });
          if (url.includes('/assets/fonts/')) {
            fetchedFontFiles.push(path.basename(new URL(url).pathname));
          }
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
    await expect(page.locator('#btn-generate')).toBeVisible();

    // Must have >= 6 font buttons + 1 random = 7 choices
    const fontBtnCount = await page.locator('#font-grid .font-btn').count();
    expect(fontBtnCount).toBe(FONTS.length + 1);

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
          id: el.id || el.dataset.paletteChoice || el.dataset.fontChoice || el.textContent.trim().slice(0, 12),
          height: Math.round(rect.height * 100) / 100,
        };
      });
      return { scrollWidth, innerWidth, heights };
    });

    expect(layoutCheck.scrollWidth).toBeLessThanOrEqual(layoutCheck.innerWidth + 1);
    expect(layoutCheck.heights.length).toBeGreaterThanOrEqual(15);
    for (const item of layoutCheck.heights) {
      expect(item.height, `clickable ${item.id} height >= 44px`).toBeGreaterThanOrEqual(44);
    }

    await page.screenshot({ path: path.join(SHOTS_DIR, '01-compose.png') });

    // Verify lazy-loading triggers ONLY when selecting a non-default font (e.g., wenkai)
    await page.locator('[data-font-choice="wenkai"]').click();
    await expect(page.locator('body')).toHaveAttribute('data-font', 'wenkai');
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
    expect(fetchedFontFiles).toEqual(['noto-serif-sc.woff2', 'lxgw-wenkai.woff2']);

    // ---- 验收 2: 填写名字 + 祝福语 + 选颜色 + 选字体 -> 生成 -> 信封出现且在视口内 ----
    await page.locator('#input-name').fill('小星');
    await page.locator('#input-blessing').fill('愿你今夜星河璀璨，圣诞快乐！');
    await page.locator('[data-palette-choice="rose"]').click();
    await page.locator('#btn-generate').click();

    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
    // URL must encode font choice f=wenkai
    expect(page.url()).toContain('f=wenkai');

    const envelope = page.locator('#envelope-card');
    await expect(envelope).toBeVisible();
    await expect(page.locator('#envelope-recipient')).toHaveText('小星');
    const envFontFamily = await page
      .locator('#envelope-recipient')
      .evaluate((el) => getComputedStyle(el).fontFamily);
    expect(envFontFamily).toContain('XmasLXGWWenKai');

    const envBox = await envelope.boundingBox();
    expect(envBox).not.toBeNull();
    expect(envBox.x).toBeGreaterThanOrEqual(0);
    expect(envBox.y).toBeGreaterThanOrEqual(0);
    expect(envBox.x + envBox.width).toBeLessThanOrEqual(390 + 1);
    expect(envBox.y + envBox.height).toBeLessThanOrEqual(844 + 1);

    await page.screenshot({ path: path.join(SHOTS_DIR, '02-envelope.png') });

    // ---- 验收 3: 点信封 -> <= 2.5s 内树可见，canvas 非空占比达标，信封隐藏 ----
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
    await expect(page.locator('#tree-recipient')).toContainText('小星');
    await expect(page.locator('#tree-blessing')).toContainText('愿你今夜星河璀璨，圣诞快乐！');

    const metrics = await getTreeCanvasMetrics(page);
    expect(metrics.nonEmptyRatio).toBeGreaterThanOrEqual(MIN_CANVAS_NON_EMPTY_RATIO);
    expect(metrics.luminousRatio).toBeGreaterThanOrEqual(MIN_CANVAS_LUMINOUS_RATIO);

    await page.screenshot({ path: path.join(SHOTS_DIR, '03-tree-rose.png') });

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
        `posterBytes=${pngBuf.length} posterDims=${dims.width}x${dims.height} consoleErrors=0`
    );
  });

  test('4 & 5: 分享链接无状态确定性（两次打开同 hash）与差异性（改名字/颜色/祝福语不同 hash）', async ({
    browser,
    baseURL,
  }) => {
    const baseQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=serif&s=seed2026';

    const diffNameQuery =
      '/?n=' +
      encodeURIComponent('陈安') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=serif&s=seed2026';

    const diffColorQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=emerald&f=serif&s=seed2026';

    const diffBlessingQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('平安夜快乐，愿好运常伴') +
      '&c=rose&f=serif&s=seed2026';

    const runA1 = await openShareUrlAndCollectHashes(browser, baseURL, baseQuery, {
      exportPoster: true,
      fontFamily: 'XmasNotoSerif',
    });
    const runA2 = await openShareUrlAndCollectHashes(browser, baseURL, baseQuery, {
      exportPoster: true,
      fontFamily: 'XmasNotoSerif',
    });
    expect(runA1.consoleErrors).toEqual([]);
    expect(runA2.consoleErrors).toEqual([]);
    expect(runA1.hash).toBe(runA2.hash);
    expect(runA1.posterHash).toBe(runA2.posterHash);

    const runDiffName = await openShareUrlAndCollectHashes(browser, baseURL, diffNameQuery);
    expect(runDiffName.consoleErrors).toEqual([]);
    expect(runDiffName.hash).not.toBe(runA1.hash);

    const runDiffColor = await openShareUrlAndCollectHashes(browser, baseURL, diffColorQuery);
    expect(runDiffColor.consoleErrors).toEqual([]);
    expect(runDiffColor.hash).not.toBe(runA1.hash);

    const runDiffBlessing = await openShareUrlAndCollectHashes(browser, baseURL, diffBlessingQuery);
    expect(runDiffBlessing.consoleErrors).toEqual([]);
    expect(runDiffBlessing.hash).not.toBe(runA1.hash);

    const uniqueSet = new Set([
      runA1.hash,
      runDiffName.hash,
      runDiffColor.hash,
      runDiffBlessing.hash,
    ]);
    expect(uniqueSet.size).toBe(4);

    console.log(
      `[METRICS-HASH] base1=${runA1.hash.slice(0, 16)} base2=${runA2.hash.slice(0, 16)} ` +
        `poster1=${runA1.posterHash.slice(0, 16)} poster2=${runA2.posterHash.slice(0, 16)} ` +
        `diffName=${runDiffName.hash.slice(0, 16)} diffColor=${runDiffColor.hash.slice(0, 16)} ` +
        `diffBlessing=${runDiffBlessing.hash.slice(0, 16)}`
    );
  });

  test('字体专项验收: 6 款字体全部加载生效(document.fonts.check=true)、成图像素 hash 两两不同、同链接同 hash', async ({
    browser,
    baseURL,
  }) => {
    const posterHashes = new Map();
    const fontMetrics = [];

    for (const font of FONTS) {
      const query =
        '/?n=' +
        encodeURIComponent('林晚') +
        '&m=' +
        encodeURIComponent('圣诞快乐，愿你万事胜意，岁岁常安') +
        `&c=rose&f=${font.id}&s=fontseed2026`;

      const res = await openShareUrlAndCollectHashes(browser, baseURL, query, {
        exportPoster: true,
        fontFamily: font.family,
      });

      expect(res.consoleErrors).toEqual([]);
      // Must load ONLY the single requested font file (zero preload of the other 5 fonts)
      expect(res.fetchedFonts).toEqual([font.file]);
      // document.fonts.check must be true
      expect(res.treeFontInfo.checkOk, `document.fonts.check for ${font.id}`).toBe(true);
      // Envelope name, tree name, and tree blessing must all apply the selected font family
      expect(res.envelopeFontFamily).toContain(font.family);
      expect(res.treeFontInfo.recipientFamily).toContain(font.family);
      expect(res.treeFontInfo.blessingFamily).toContain(font.family);
      // Exported 1080x1920 PNG must be valid
      expect(res.posterDims).toEqual({ width: 1080, height: 1920 });
      expect(res.posterBytes).toBeGreaterThan(MIN_PNG_BYTES);

      posterHashes.set(font.id, res.posterHash);
      fontMetrics.push(`${font.id}:${res.posterHash.slice(0, 12)}`);
    }

    // All 6 fonts must yield 6 strictly distinct canvas poster pixel hashes
    const uniquePosterHashes = new Set(posterHashes.values());
    expect(uniquePosterHashes.size).toBe(FONTS.length);

    // Determinism check for a non-default font link opened twice in two completely fresh contexts
    const zhimangQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意，岁岁常安') +
      '&c=rose&f=zhimang&s=fontseed2026';
    const replayZhimang = await openShareUrlAndCollectHashes(browser, baseURL, zhimangQuery, {
      exportPoster: true,
      fontFamily: 'XmasZhiMangXing',
    });
    expect(replayZhimang.consoleErrors).toEqual([]);
    expect(replayZhimang.posterHash).toBe(posterHashes.get('zhimang'));
    expect(replayZhimang.posterHash).not.toBe(posterHashes.get('kuaile'));

    console.log(`[METRICS-FONTS] unique=${uniquePosterHashes.size}/${FONTS.length} ${fontMetrics.join(' ')}`);
  });

  test('子路径 /xmas/ 静态部署兼容性、字体 MIME 类型与未知路径 404 检查', async ({ request, page }) => {
    const indexRes = await request.get('/xmas/');
    expect(indexRes.status()).toBe(200);
    const html = await indexRes.text();
    expect(html).toContain('<title>圣诞星光信封 · 随机圣诞树贺卡</title>');

    const jsRes = await request.get('/xmas/assets/app.js');
    expect(jsRes.status()).toBe(200);
    expect(jsRes.headers()['content-type']).toContain('text/javascript');
    expect((await jsRes.body()).length).toBeGreaterThan(1000);

    // Verify local font files are served under /xmas/assets/fonts/ with <= 350KB size & font/woff2 MIME
    for (const font of FONTS) {
      const fontRes = await request.get(`/xmas/assets/fonts/${font.file}`);
      expect(fontRes.status(), `status for ${font.file}`).toBe(200);
      expect(fontRes.headers()['content-type']).toContain('font/woff2');
      const fontBody = await fontRes.body();
      expect(fontBody.length, `${font.file} <= 350KB`).toBeLessThanOrEqual(350 * 1024);
      expect(fontBody.length).toBeGreaterThan(20_000);
    }

    const notFoundRes = await request.get('/xmas/does-not-exist-xyz');
    expect(notFoundRes.status()).toBe(404);

    // Verify rendering under /xmas/ subpath with a non-default font (smiley) and emerald palette
    await page.goto(
      '/xmas/?n=' +
        encodeURIComponent('极光') +
        '&m=' +
        encodeURIComponent('愿冬日极光为你点亮新年') +
        '&c=emerald&f=smiley&s=aurora88',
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
    const fontLoadedOnSubpath = await page.evaluate(() =>
      document.fonts.check('400 24px "XmasSmileySans"', '极光愿冬日')
    );
    expect(fontLoadedOnSubpath).toBe(true);
    await page.screenshot({ path: path.join(SHOTS_DIR, '05-tree-emerald.png') });
  });
});
