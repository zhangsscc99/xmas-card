import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

// Concrete acceptance thresholds (documented in docs/briefs/REPORT-web.md)
const MIN_CANVAS_NON_EMPTY_RATIO = 0.20;
const MIN_CANVAS_LUMINOUS_RATIO = 0.12;
const MAX_FIRST_LOAD_BYTES = 1_200_000; // < 1.2 MB
const MIN_PNG_BYTES = 80_000; // > 80 KB

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function parsePngDimensions(buf) {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, IHDR width at offset 16, height at offset 20 (big-endian uint32)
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

async function openShareUrlAndHashTree(browser, baseURL, sharePath) {
  // Use a fresh context with zero localStorage to prove stateless URL restoration
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  await page.goto(`${baseURL}${sharePath}`, { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
  await expect(page.locator('#envelope-card')).toBeVisible();

  await page.locator('#envelope-card').click();
  await page.waitForFunction(
    () =>
      document.body.dataset.state === 'tree' &&
      document.body.dataset.treeReady === 'true',
    { timeout: 2500 }
  );

  const metrics = await getTreeCanvasMetrics(page);
  const pngBytes = Buffer.from(metrics.dataUrl.split(',')[1], 'base64');
  const hash = sha256Buffer(pngBytes);

  await context.close();
  return { hash, metrics, consoleErrors };
}

test.describe('H5 随机圣诞树贺卡 · 机器验收', () => {
  test('1-3 & 6-7: 首屏排版、三态流畅切换、树渲染占比、1080x1920 PNG 保存、零报错与体积预算', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const responseSizes = [];
    const externalRequests = [];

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
        }
      } catch {
        // Ignore streaming/aborted responses
      }
    });

    // ---- 验收 1: 390x844 打开 /，表单可见，无横向滚动，所有可点元素高度 >= 44px ----
    await page.goto('/', { waitUntil: 'networkidle' });

    const firstLoadBytes = responseSizes.reduce((acc, r) => acc + r.bytes, 0);
    expect(externalRequests).toEqual([]);
    expect(firstLoadBytes).toBeLessThan(MAX_FIRST_LOAD_BYTES);

    await expect(page.locator('#compose-form')).toBeVisible();
    await expect(page.locator('#input-name')).toBeVisible();
    await expect(page.locator('#input-blessing')).toBeVisible();
    await expect(page.locator('#btn-generate')).toBeVisible();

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
          id: el.id || el.dataset.paletteChoice || el.textContent.trim().slice(0, 12),
          height: Math.round(rect.height * 100) / 100,
        };
      });
      return { scrollWidth, innerWidth, heights };
    });

    expect(layoutCheck.scrollWidth).toBeLessThanOrEqual(layoutCheck.innerWidth + 1);
    expect(layoutCheck.heights.length).toBeGreaterThanOrEqual(8);
    for (const item of layoutCheck.heights) {
      expect(item.height, `clickable ${item.id} height >= 44px`).toBeGreaterThanOrEqual(44);
    }

    await page.screenshot({ path: path.join(SHOTS_DIR, '01-compose.png') });

    // ---- 验收 2: 填写名字 + 祝福语 + 选颜色 -> 生成 -> 信封出现且在视口内 ----
    await page.locator('#input-name').fill('小星');
    await page.locator('#input-blessing').fill('愿你今夜星河璀璨，圣诞快乐！');
    await page.locator('[data-palette-choice="rose"]').click();
    await page.locator('#btn-generate').click();

    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    const envelope = page.locator('#envelope-card');
    await expect(envelope).toBeVisible();
    await expect(page.locator('#envelope-recipient')).toHaveText('小星');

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
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#btn-save-png').click();
    const download = await downloadPromise;
    const pngPath = path.join(SHOTS_DIR, '04-poster-1080x1920.png');
    await download.saveAs(pngPath);

    const pngBuf = fs.readFileSync(pngPath);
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
      `[METRICS-MAIN] firstLoadBytes=${firstLoadBytes} openDurationMs=${openDurationMs} ` +
        `nonEmptyRatio=${(metrics.nonEmptyRatio * 100).toFixed(2)}% ` +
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
      '&c=rose&s=seed2026';

    const diffNameQuery =
      '/?n=' +
      encodeURIComponent('陈安') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&s=seed2026';

    const diffColorQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=emerald&s=seed2026';

    const diffBlessingQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('平安夜快乐，愿好运常伴') +
      '&c=rose&s=seed2026';

    // Same link opened twice in two completely fresh contexts (no localStorage)
    const runA1 = await openShareUrlAndHashTree(browser, baseURL, baseQuery);
    const runA2 = await openShareUrlAndHashTree(browser, baseURL, baseQuery);
    expect(runA1.consoleErrors).toEqual([]);
    expect(runA2.consoleErrors).toEqual([]);
    expect(runA1.hash).toBe(runA2.hash);

    // Different name -> different pixel hash
    const runDiffName = await openShareUrlAndHashTree(browser, baseURL, diffNameQuery);
    expect(runDiffName.consoleErrors).toEqual([]);
    expect(runDiffName.hash).not.toBe(runA1.hash);

    // Different color -> different pixel hash
    const runDiffColor = await openShareUrlAndHashTree(browser, baseURL, diffColorQuery);
    expect(runDiffColor.consoleErrors).toEqual([]);
    expect(runDiffColor.hash).not.toBe(runA1.hash);

    // Different blessing -> different pixel hash
    const runDiffBlessing = await openShareUrlAndHashTree(browser, baseURL, diffBlessingQuery);
    expect(runDiffBlessing.consoleErrors).toEqual([]);
    expect(runDiffBlessing.hash).not.toBe(runA1.hash);

    // All 4 distinct variants produce 4 unique hashes
    const uniqueSet = new Set([
      runA1.hash,
      runDiffName.hash,
      runDiffColor.hash,
      runDiffBlessing.hash,
    ]);
    expect(uniqueSet.size).toBe(4);

    console.log(
      `[METRICS-HASH] base1=${runA1.hash.slice(0, 16)} base2=${runA2.hash.slice(0, 16)} ` +
        `diffName=${runDiffName.hash.slice(0, 16)} diffColor=${runDiffColor.hash.slice(0, 16)} ` +
        `diffBlessing=${runDiffBlessing.hash.slice(0, 16)}`
    );
  });

  test('子路径 /xmas/ 静态部署兼容性与未知路径 404 检查', async ({ request, page }) => {
    // Verify /xmas/ works identically and unknown paths strictly return 404
    const indexRes = await request.get('/xmas/');
    expect(indexRes.status()).toBe(200);
    const html = await indexRes.text();
    expect(html).toContain('<title>圣诞星光信封 · 随机圣诞树贺卡</title>');

    const jsRes = await request.get('/xmas/assets/app.js');
    expect(jsRes.status()).toBe(200);
    expect(jsRes.headers()['content-type']).toContain('text/javascript');
    expect((await jsRes.body()).length).toBeGreaterThan(1000);

    const notFoundRes = await request.get('/xmas/does-not-exist-xyz');
    expect(notFoundRes.status()).toBe(404);

    // Verify rendering under /xmas/ subpath with a different palette (emerald)
    await page.goto(
      '/xmas/?n=' +
        encodeURIComponent('极光') +
        '&m=' +
        encodeURIComponent('愿冬日极光为你点亮新年') +
        '&c=emerald&s=aurora88',
      { waitUntil: 'networkidle' }
    );
    await expect(page.locator('#envelope-card')).toBeVisible();
    await page.locator('#envelope-card').click();
    await page.waitForFunction(
      () =>
        document.body.dataset.state === 'tree' &&
        document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    await page.screenshot({ path: path.join(SHOTS_DIR, '05-tree-emerald.png') });
  });
});
