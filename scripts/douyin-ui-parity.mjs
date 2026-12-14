// Reproduce the complete scrolling form and the two card states with the
// repository's real entry points, one 390x844 CSS viewport per side.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { openBrowser, entry } from './browser.mjs';
import { encodeCardToSearch } from '../web/assets/url-state.js';
import { computeDetailLayout } from '../douyin/detail-layout.js';

const out = new URL('../docs/douyin-ui-parity/', import.meta.url);
await mkdir(out, { recursive: true });
const viewport = { width: 390, height: 844 };
const ly = computeDetailLayout({ left: 0, top: 0, right: 780, bottom: 1688 }, 'select');
const browser = await openBrowser();
const errors = [];
const shot = (page) => page.screenshot({ scale: 'css' });
async function pair(name, left, right, height = viewport.height) {
  const inputs = [await left, await right];
  await sharp({ create: { width: 780, height, channels: 3, background: '#06040b' } })
    .composite(inputs.map((input, i) => ({ input, top: 0, left: i * 390 })))
    .png()
    .toFile(new URL(name + '.png', out).pathname);
}

try {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true });
  const [web, dy] = await Promise.all([context.newPage(), context.newPage()]);
  for (const page of [web, dy]) {
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(10000);
  }
  await Promise.all([web.goto(entry('web')), dy.goto(entry('douyin', '?scene=detail'))]);
  await web.waitForSelector('body[data-font-ready=true]');
  await dy.waitForFunction(() => document.fonts.size === 12 && document.fonts.status === 'loaded');
  const selection = await dy.evaluate(async () => (await import('./card-data.js')).getSelection());
  await web.fill('#input-name', selection.name.label);
  await web.fill('#input-blessing', selection.greeting.full);
  await web.evaluate(() => {
    document.activeElement.blur();
    scrollTo(0, 0);
  });
  await web.waitForTimeout(300);
  await web.evaluate(() => scrollTo(0, 0));
  const dom = await web.evaluate(() =>
    Array.from(document.querySelectorAll('.compose-header,.field-group,#btn-generate'), (el) => {
      const { y, height } = el.getBoundingClientRect();
      return { y, h: height };
    }),
  );
  assert.equal(dom.length, 6);
  const metrics = Object.entries(ly.sections).map(([section, { y, h }], i) => {
    const ref = dom[i];
    assert.ok(Math.abs(ref.y - y) < 1 && Math.abs(ref.h - h) < 1, section);
    return { section, web: ref, douyin: { y, h }, dy: y - ref.y, dh: h - ref.h };
  });
  console.table(metrics);
  await writeFile(new URL('sections.json', out), JSON.stringify(metrics, null, 2) + '\n');
  const first = await Promise.all([shot(web), shot(dy)]);
  await pair('compose-first', ...first);
  await dy.mouse.click(184, 308);
  await dy.waitForTimeout(150);
  await writeFile(new URL('names.png', out), await shot(dy));
  await dy.mouse.click(184, 308);
  // Scroll to the end using one gesture. Stitch only the unseen bottom rows.
  await web.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await dy.mouse.move(190, 740);
  await dy.mouse.down();
  await dy.mouse.move(190, 250, { steps: 12 });
  await dy.mouse.up();
  await dy.waitForTimeout(200);
  const height = await web.evaluate(() => document.documentElement.scrollHeight);
  assert.equal(height, Math.round(ly.maxScroll) + viewport.height);
  const full = async (page, i) => {
    const tail = await sharp(await shot(page))
      .extract({
        top: 2 * viewport.height - height,
        left: 0,
        width: 390,
        height: height - viewport.height,
      })
      .png()
      .toBuffer();
    return sharp(first[i])
      .extend({ bottom: height - viewport.height })
      .composite([{ input: tail, left: 0, top: viewport.height }])
      .png()
      .toBuffer();
  };
  await pair('compose', full(web, 0), full(dy, 1), height);
  await dy.mouse.click(190, 765);
  const card = await dy.evaluate(async () => {
    const s = await import('./card-data.js');
    if (s.cardState.phase !== 'envelope') throw Error('Envelope not reached');
    return s.getCurrentTreeSpec().card;
  });
  // Use the same seed for the original renderer, including the envelope's font.
  await web.goto(entry('web', encodeCardToSearch(card)));
  await web.waitForSelector('body[data-font-ready=true] #envelope-card');
  await web.waitForTimeout(600);
  await pair('envelope', shot(web), shot(dy));
  await Promise.all([web.locator('#envelope-card').tap(), dy.touchscreen.tap(195, 444)]);
  await web.waitForSelector('body[data-tree-ready=true]');
  await dy.waitForFunction(async () => (await import('./card-data.js')).cardState.phase === 'tree');
  await web.waitForTimeout(450);
  await pair('tree', shot(web), shot(dy));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
