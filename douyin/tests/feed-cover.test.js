import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createCanvas, GlobalFonts, Image } from '@napi-rs/canvas';
import sharp from 'sharp';
import { capture } from '../../scripts/douyin-parity.mjs';
import { openBrowser } from '../../scripts/browser.mjs';
import { computeTreeGeometry } from '../../web/assets/card-layout.js';
import { getCurrentTreeSpec } from '../card-data.js';
import { BUNDLED_FONTS, getUiFontStack } from '../fonts.js';
import { createScene, DEFAULT_COVER, computeFeedLayout } from '../scenes/feed.js';
import { createFeedArt, feedViewport, feedTreeRenderRect } from '../feed-art.js';
import { showFeedTree } from '../stage.js';
import { envelopeSheet } from '../envelope-frames.js';

const root = new URL('../', import.meta.url);
const variants = ['a','b','c'];
const dpr = 2, width = 390 * dpr, height = 761 * dpr;
const scale = height / 1560, ox = width / 2 - 360 * scale;
const box = { left: 0, top: 116*dpr/scale, bottom: 620*dpr/scale,
  right: (329*dpr - ox)/scale, railY: 356*dpr/scale };
const layout = computeFeedLayout(box, {
  canvasWidth: 720,
  canvasHeight: 1560,
  screenWidth: width / scale,
  screenHeight: height / scale,
});
const model = getCurrentTreeSpec();
globalThis.window = { innerWidth: 390, innerHeight: 761, devicePixelRatio: dpr, addEventListener() {} };
globalThis.document = { createElement: () => createCanvas(1,1) };
globalThis.Image = class extends Image {
  set src(file) { super.src = readFileSync(new URL(file, root)); }
};
for (const f of BUNDLED_FONTS) GlobalFonts.registerFromPath(new URL(f.path, root).pathname, f.family);
await envelopeSheet('champagne').decode();

function host() {
  return {
    W:720, H:1560, box, dpr, canvas:createCanvas(width,height), font:getUiFontStack(),
    applyDesignTransform(g) { g.setTransform(scale,0,0,scale,ox,0); },
  };
}
function pixels(g) { return g.getImageData(0,0,width,height).data; }
function render(variant, observe) {
  const app = host(), g = app.canvas.getContext('2d');
  const scene = createScene(variant);
  scene.mount(app);
  if (observe) {
    const draw = g.fillText.bind(g);
    g.fillText = (...args) => {
      const before = pixels(g);
      draw(...args);
      observe(args[0], before, pixels(g), g.fillStyle);
    };
  }
  scene.update(.016);
  scene.render(g);
  scene.unmount();
  return pixels(g);
}
function digest(variant) {
  return createHash('sha256').update(render(variant)).digest('hex');
}

test('三款 Feed 分别重建，固定卡片、字体与首帧时间的整屏 RGBA 可复现', () => {
  assert.equal(model.palette.id, 'champagne');
  const hashes = variants.map(digest);
  assert.equal(new Set(hashes).size, 3);
  assert.deepEqual(variants.map(digest), hashes);
  console.log({hashes});
});

test('默认 Feed 与 C 的实际整屏像素相同', () => {
  assert.equal(DEFAULT_COVER, 'c');
  assert.equal(digest(), digest('c'));
});

function measureLayer(draw, minWidthRatio = .95, minHeightRatio = .65, maxBottomGap = .12) {
  const app = host(), g = app.canvas.getContext('2d');
  app.applyDesignTransform(g);
  draw(g,app);
  const rgba = pixels(g);
  let minX = width, maxX = -1, minY = height, maxY = -1;
  for (let i=3; i<rgba.length; i+=4) {
    if (rgba[i]<=6) continue;
    const p = i >> 2;
    const x = p % width;
    const y = (p - x) / width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const widthRatio = (maxX - minX + 1) / width;
  const heightRatio = (maxY - minY + 1) / height;
  const bottomGapRatio = (height - 1 - maxY) / height;
  const offset = Math.abs((minX + maxX + 1) / 2 - width / 2) / width;
  assert.ok(
    widthRatio >= minWidthRatio && heightRatio >= minHeightRatio && bottomGapRatio <= maxBottomGap && offset <= .01,
    JSON.stringify({ minX, maxX, minY, maxY, widthRatio, heightRatio, bottomGapRatio, offset, minWidthRatio, minHeightRatio, maxBottomGap })
  );
  return { minX, maxX, minY, maxY, widthRatio, heightRatio, bottomGapRatio, offset };
}

test('共享树与三款全屏封面树层均占宽 ≥95%（树体 ≥90%）、占高 ≥65%、树底距屏底 ≤12%、中轴 ≤1%，热区与胶囊避开互动栏及主按钮', () => {
  const { tree, tapZone, badge, dotsBottom } = layout;
  assert.ok(tree.widthRatio >= 0.95, 'layout tree widthRatio=' + tree.widthRatio);
  assert.ok(tree.heightRatio >= 0.65, 'layout tree heightRatio=' + tree.heightRatio);
  assert.ok(tree.bottomGapRatio <= 0.12, 'layout tree bottomGapRatio=' + tree.bottomGapRatio);
  assert.ok(tapZone.x + tapZone.w <= box.right, 'tapZone 越入右侧避让区');
  // 胶囊与 6 色点必须与模拟器平台「进入详情」按钮（y=620.5 CSS px）保持 >= 8 CSS px 间距
  const badgeBottomCss = (badge.y + badge.h) * scale / dpr;
  const dotsBottomCss = dotsBottom * scale / dpr;
  assert.ok(620.5 - badgeBottomCss >= 8, '胶囊距主按钮 ' + (620.5 - badgeBottomCss));
  assert.ok(620.5 - dotsBottomCss >= 8, '色点距主按钮 ' + (620.5 - dotsBottomCss));
  const renderRect = feedTreeRenderRect(layout);
  console.log('unmasked tree', measureLayer((g, app) => showFeedTree(g, app, model, renderRect, feedViewport(renderRect)), .90, .65, .12));
  for (const variant of variants) {
    console.log(variant, measureLayer((g, app) => createFeedArt(variant)(g, app, model, layout, false), .95, .65, .12));
  }
});

function luminance(rgb,i=0) {
  const linear = c => c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
  return .2126*linear(rgb[i]/255)+.7152*linear(rgb[i+1]/255)+.0722*linear(rgb[i+2]/255);
}

test('逐字形检测三款封面五行文字与实际底图的最低对比度 ≥4.5', () => {
  for (const variant of variants) {
    const ratios = [];
    render(variant,(text,before,after,ink)=>{
      const fg = luminance(Buffer.from(ink.slice(1),'hex'));
      let worst = Infinity;
      for (let i=0; i<after.length; i+=4) {
        if (before[i]===after[i] && before[i+1]===after[i+1] && before[i+2]===after[i+2]) continue;
        const bg = luminance(before,i);
        worst = Math.min(worst,(fg+.05)/(bg+.05));
        assert.ok((i>>2)%width<329*dpr, text);
      }
      assert.ok(Number.isFinite(worst) && worst>=4.5, text+' '+worst);
      ratios.push(worst.toFixed(3));
    });
    assert.equal(ratios.length,5);
    console.log(variant,ratios);
  }
});

function stats(data,stride,x,y,w,h) {
  let luma=0, saturation=0, count=0;
  for (let row=Math.ceil(y);row<y+h;row++) for (let col=Math.ceil(x);col<x+w;col++) {
    const i = (row*stride+col)*4;
    const r=data[i],g=data[i+1],b=data[i+2], peak=Math.max(r,g,b);
    luma+=.299*r+.587*g+.114*b;
    saturation+=peak ? 1-Math.min(r,g,b)/peak : 0;
    count++;
  }
  return { luma:luma/count, saturation:saturation/count, count };
}

test('同卡片网页实渲染与三款 Feed 的整块树区平均亮度、HSV 饱和度之比 ≥85%', async () => {
  const browser=await openBrowser();
  try {
    const shot=await capture(browser,['champagne','ta','zh_warm_1','champagne','serif']);
    assert.deepEqual(shot.card,model.card);
    const {treeBox:t}=computeTreeGeometry({width:390,height:844,modelAspect:model.aspect});
    const web=stats(await sharp(shot.web).ensureAlpha().raw().toBuffer(),width,
      t.left*dpr,t.top*dpr,t.width*dpr,t.height*dpr);
    console.log('web',web);
    const {tree}=layout;
    for (const variant of variants) {
      const feed=stats(render(variant),width,ox+tree.x*scale,tree.y*scale,tree.w*scale,tree.h*scale);
      console.log(variant,feed);
      assert.ok(feed.luma>=web.luma*.85 && feed.saturation>=web.saturation*.85);
    }
  } finally { await browser.close(); }
});
