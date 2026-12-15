import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { openBrowser, entry } from './browser.mjs';
import { encodeCardToSearch } from '../web/assets/url-state.js';

const viewport = { width: 390, height: 844 };
const cases = [
  ['rose', 'qinaide', 'zh_warm_1', 'rose', 'longcang'],
  ['custom', 'mama', 'en_1', 'custom-6bffc9', 'yozai'],
  ['gold', 'ta', 'en_2', 'champagne', 'mashanzheng'],
];
const out = new URL('../docs/douyin-parity/', import.meta.url);
const decode = data => Buffer.from(data.split(',')[1], 'base64');

export async function capture(browser, [, nameId, greetingId, paletteId, fontId]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const [dy, web] = await Promise.all([context.newPage(), context.newPage()]);
  const errors = [];
  for (const page of [dy, web]) {
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(12000);
  }
  try {
    await dy.goto(entry('douyin', '?scene=detail'));
    const card = await dy.evaluate(async record => {
      const state = await import('./card-data.js');
      const fonts = await import('./fonts.js');
      await fonts.loadAllBundledFonts();
      await document.fonts.ready;
      state.restoreProgressSnapshot(record);
      const model = state.generateCard();
      state.startOpenEnvelope();
      state.advanceOpenAnimation(state.OPEN_DURATION);
      return model.card;
    }, { nameId, greetingId, paletteId, fontId, generatedCount: 1 });
    assert.equal(card.palette, paletteId);
    assert.equal(card.font, fontId);
    await web.goto(entry('web', encodeCardToSearch(card)));
    await web.locator('#envelope-card').click();
    await web.waitForSelector('body[data-tree-ready=true]');
    // Exclude platform controls and non-seeded transient particles on both sides.
    await web.addStyleTag({content: '.tree-overlay, #ambient-canvas {visibility:hidden}'});
    const webPng = await web.screenshot({scale:'device'});
    await web.addStyleTag({content: 'html,body {background:transparent} .sky-backdrop {visibility:hidden}'});
    const webLayer = await web.screenshot({scale:'device', omitBackground:true});
    const webTree = await web.locator('#tree-canvas').evaluate(el => el.toDataURL());
    // Read the real detail canvas immediately after its card blit, before buttons.
    // The 5-argument ambient blit is the only non-deterministic layer.
    const dyFrame = await dy.evaluate(() => new Promise(resolve => {
      const canvas = document.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      const original = ctx.drawImage;
      ctx.drawImage = function(source, ...args) {
        if (args.length === 4 && source instanceof HTMLCanvasElement) return;
        original.call(this, source, ...args);
        if (args.length === 2 && source.width === canvas.width && source.height === canvas.height) {
          ctx.drawImage = original;
          resolve({ stage: canvas.toDataURL(), layer: source.toDataURL() });
        }
      };
      setTimeout(() => resolve(null), 3000);
    }));
    assert.deepEqual(errors, []);
    assert.ok(dyFrame, 'Detail did not display a full-size card layer');
    return { card, webLayer, web: webPng, douyin: decode(dyFrame.stage), webTree: decode(webTree), layer: decode(dyFrame.layer) };
  } finally {
    await context.close();
  }
}

async function normalize(bytes) {
  const input = sharp(bytes);
  const {width, height} = await input.metadata();
  assert.deepEqual([width, height], [780, 1688]);
  return input.resize(viewport.width, viewport.height).ensureAlpha().raw().toBuffer();
}

const raw = { ...viewport, channels: 4 };
const luminance = (p, i) => 0.299*p[i] + 0.587*p[i+1] + 0.114*p[i+2];

// Local SSIM over all 8x8 windows, including partial windows at the edges.
function compare(a, b) {
  const {width, height} = viewport;
  const heat = Buffer.alloc(a.length);
  let changed = 0, score = 0, windows = 0;
  const c1 = (0.01*255)**2, c2 = (0.03*255)**2;
  for (let y = 0; y < height; y += 8) for (let x = 0; x < width; x += 8) {
    let n = 0, ax = 0, by = 0, aa = 0, bb = 0, ab = 0;
    for (let v = y; v < Math.min(y+8, height); v++) for (let u = x; u < Math.min(x+8, width); u++) {
      const i = (v*width+u)*4;
      const l = luminance(a,i), r = luminance(b,i);
      ax += l; by += r; aa += l*l; bb += r*r; ab += l*r; n++;
      const d = Math.max(Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2]));
      if (d > 1) changed++;
      heat[i] = Math.min(255, d*4);
      heat[i+1] = Math.min(255, d);
      heat[i+2] = Math.min(255, d*2);
      heat[i+3] = 255;
    }
    ax /= n; by /= n;
    const covariance = ab/n - ax*by;
    const varianceSum = aa/n - ax*ax + bb/n - by*by;
    score += (2*ax*by+c1)*(2*covariance+c2)/((ax*ax+by*by+c1)*(varianceSum+c2));
    windows++;
  }
  return { diff: changed/(width*height), ssim: score/windows, heat };
}

async function sheet(rows) {
  const canvas = createCanvas(1320, 1390);
  const g = canvas.getContext('2d');
  g.fillStyle = '#11101c';
  g.fillRect(0,0,canvas.width,canvas.height);
  g.textAlign = 'center';
  for (const [i, row] of rows.entries()) {
    const x = 220 + 440*i;
    g.fillStyle = '#f6e4ff';
    g.font = 'bold 22px sans-serif';
    g.fillText(row.card.font + '   /   ' + row.card.palette, x, 39);
    g.font = '16px sans-serif';
    for (const [side, offset] of [['web', -104], ['douyin', 104]]) {
      g.fillText(side.toUpperCase(), x+offset, 74);
      g.drawImage(await loadImage(row[side]), x+offset-100, 90, 200, 433);
    }
    g.fillStyle = '#efb9d6';
    g.fillText('DIFF  ' + (100*row.diff).toFixed(3) + '%     SSIM  ' + row.ssim.toFixed(5), x, 558);
    g.drawImage(await loadImage(row.heat), x-180, 585, 360, 779);
  }
  await writeFile(new URL('side-by-side.png', out), canvas.toBuffer('image/png'));
}

export async function parity(save = false) {
  const browser = await openBrowser();
  const rows = [];
  try {
    if (save) await mkdir(out, { recursive:true });
    for (const sample of cases) {
      const shot = await capture(browser, sample);
      const [a,b,tree,layer,webLayer] = await Promise.all([shot.web, shot.douyin, shot.webTree, shot.layer, shot.webLayer].map(normalize));
      const { diff, ssim, heat } = compare(a,b);
      // The web tree layer is transparent above the tree. The Douyin layer includes its header.
      // Every tree pixel must match exactly, with no color tolerance.
      let treePixels = 0, different = 0, changedLayer = 0;
      for (let i = 0; i < tree.length; i += 4) {
        if (webLayer.readUInt32LE(i) !== layer.readUInt32LE(i)) changedLayer++;
        if (!tree[i+3]) continue;
        treePixels++;
        if (tree.readUInt32LE(i) !== layer.readUInt32LE(i)) different++;
      }
      const row = { card:shot.card, diff, ssim, treePixels, different, layerDiff: changedLayer * 4 / layer.length };
      console.log(JSON.stringify(row));
      rows.push(row);
      if (save) {
        for (const [name, data] of Object.entries({web:a, douyin:b, heat})) {
          row[name] = await sharp(data,{raw}).png().toBuffer();
          await writeFile(new URL(sample[0]+'-'+(name==='heat'?'diff':name)+'.png',out),row[name]);
        }
      }
    }
    if (save) await sheet(rows);
    return rows;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await parity(true);
