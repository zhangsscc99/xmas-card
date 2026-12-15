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
import { createFeedArt, feedViewport } from '../feed-art.js';
import { showBackdrop, showFeedTree } from '../stage.js';
import { envelopeSheet } from '../envelope-frames.js';

const root = new URL('../', import.meta.url);
const variants = ['a','b','c'];
const dpr = 2, width = 390 * dpr, height = 761 * dpr;
const scale = height / 1560, ox = width / 2 - 360 * scale;
const box = { left: 0, top: 116*dpr/scale, bottom: 620*dpr/scale,
  right: (329*dpr - ox)/scale, railY: 356*dpr/scale };
const layout = computeFeedLayout(box);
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

function measureLayer(draw, minRatio = .8) {
  const app = host(), g = app.canvas.getContext('2d');
  app.applyDesignTransform(g);
  draw(g,app);
  const rgba = pixels(g);
  let min = width, max = -1;
  for (let i=3; i<rgba.length; i+=4) {
    if (rgba[i]<=6) continue;
    const x = (i >> 2) % width;
    min = Math.min(min,x);
    max = Math.max(max,x);
  }
  const ratio = (max-min+1)/width, offset = Math.abs((min+max+1)/2-width/2)/width;
  assert.ok(ratio>=minRatio && offset<=.01, JSON.stringify({min,max,ratio,offset,minRatio}));
  return {min,max,ratio,offset};
}

test('共享树像素占宽 ≥75% 且三款含顶饰的封面树层均占宽 ≥80%，中轴偏差 ≤1%，互动栏只有背景', () => {
  const {tree,tapZone} = layout;
  assert.ok(tapZone.x+tapZone.w<=box.right);
  const bg = host();
  const ctx = bg.canvas.getContext('2d');
  showBackdrop(ctx,bg.canvas,model.palette);
  const backdrop = pixels(ctx);
  console.log('unmasked tree',measureLayer((g,app)=>showFeedTree(g,app,model,tree,feedViewport(tree)), .75));
  for (const variant of variants) {
    console.log(variant,measureLayer((g,app)=>createFeedArt(variant)(g,app,model,layout,false)));
    const frame = render(variant);
    for (let y=356*dpr; y<658*dpr; y++) {
      const start = (y*width+329*dpr)*4, end = (y+1)*width*4;
      assert.deepEqual(frame.subarray(start,end), backdrop.subarray(start,end), variant+' rail row '+y);
    }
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
