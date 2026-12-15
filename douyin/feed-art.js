// Feed 专用静态光效。在整屏离屏层一次性合成，详情页继续直接用共享树。
import { createPrngFromString } from './shared/prng.js';
import { measureFeedTree, showFeedTree } from './stage.js';
import { envelopeSheet } from './envelope-frames.js';

function glow(g, x, y, rx, ry, rgb, power) {
  g.save();
  g.translate(x, y);
  g.scale(rx, ry);
  const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, 'rgba(' + rgb + ',' + power + ')');
  light.addColorStop(0.4, 'rgba(' + rgb + ',' + power * 0.37 + ')');
  light.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = light;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

function glint(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - r);
  for (const [a, b] of [[.12,-.13],[.74,0],[.12,.13],[0,1],[-.12,.13],[-.74,0],[-.12,-.13]]) {
    g.lineTo(x + a * r, y + b * r);
  }
  g.fill();
}

function crown(g, cx, cy, r) {
  g.save();
  g.translate(cx, cy);
  const facets = ['#fffedb','#ffd76f','#fffbd2','#efad43','#fff1a1','#fffcde','#ffa946','#fff6b1','#ffd369','#fffce1'];
  function vertex(i) {
    const angle = i * Math.PI / 5;
    const len = i % 2 ? r * .46 : r;
    g.lineTo(Math.sin(angle) * len, -Math.cos(angle) * len);
  }
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    vertex(i);
    vertex(i + 1);
    g.closePath();
    g.fillStyle = facets[i];
    g.strokeStyle = facets[i];
    g.lineWidth = 1;
    g.fill();
    g.stroke();
  }
  glint(g, 0, 0, r * .64, '#ffffff');
  g.restore();
}

export function titleAccents(g, title) {
  const dx = title.fontSize * 4.23;
  if (dx + 12 > title.w / 2) return;
  for (const side of [-1, 1]) {
    glint(g, title.cx + side * dx, title.lineYs[1], 11, '#ffe29a');
    glint(g, title.cx + side * (dx + 11), title.lineYs[1] - 9, 4, '#fff6c9');
  }
}

function trails(g, cx, y, w, rand) {
  for (const sign of [-1, 1]) {
    g.save();
    g.translate(cx, y);
    g.scale(sign * w / 680, 1);
    const trail = g.createLinearGradient(0, 0, 340, 0);
    trail.addColorStop(0, '#ffdf8d');
    trail.addColorStop(.55, 'rgba(255,218,128,.5)');
    trail.addColorStop(1, 'rgba(255,217,115,0)');
    g.strokeStyle = trail;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(170, -30, 340, 110);
    g.stroke();
    for (let i = 0; i < 145; i++) {
      const t = rand();
      const x = 340 * t;
      const py = t * (170 * t - 60) + (rand() - .5) * (6 + rand() * 62);
      g.fillStyle = 'rgba(255,223,142,' + (.22 + rand() * .66) + ')';
      g.beginPath();
      g.arc(x, py, .6 + rand() * 1.8, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

function aurora(g, rand, x, y, w, h, tint) {
  g.save();
  g.translate(x, y);
  for (let i = 0; i < 220; i++) {
    const t = rand() * 2 - 1;
    const foot = h * (.38 + .12 * Math.sin(t * 4) - .14 * t);
    const height = h * (.10 + .22 * rand());
    const px = t * w * .45;
    const rgb = t > .42 ? '84,165,255' : tint;
    const ray = g.createLinearGradient(0, foot, 0, foot - height);
    ray.addColorStop(0, 'rgba(' + rgb + ',0)');
    ray.addColorStop(.21, 'rgba(' + rgb + ',.09)');
    ray.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = ray;
    g.beginPath();
    g.moveTo(px - 12, foot);
    g.lineTo(px + 12, foot);
    g.lineTo(px + height * .32, foot - height);
    g.fill();
  }
  for (let i = 0; i < 145; i++) {
    const a = rand() * Math.PI * 2;
    const length = w * (.08 + rand() * .48);
    const dx = Math.cos(a) * length, dy = Math.sin(a) * length * .75;
    g.beginPath();
    g.moveTo(dx * .28, dy * .28);
    g.lineTo(dx, dy);
    g.strokeStyle = i % 4 ? 'rgba(' + tint + ',.15)' : 'rgba(255,221,137,.25)';
    g.lineWidth = .4 + rand() * 1.4;
    g.stroke();
  }
  g.restore();
}

function dust(g, rand, tree, tint, count) {
  for (let i = 0; i < count; i++) {
    const v = rand();
    const side = i % 2 ? 1 : -1;
    const x = tree.cx + side * (.05 + v * .26 + rand() * .29) * tree.w;
    const y = tree.y + (.075 + .88 * v) * tree.h;
    const gold = i % 3 === 0;
    const rgb = gold ? '255,192,81' : tint;
    const size = rand();
    if (size > .94) {
      const r = 5 + rand() * 12;
      glow(g, x, y, r * 2, r * 2, rgb, .44);
      glint(g, x, y, r, gold ? '#ffeda0' : '#dcfff7');
    } else {
      g.beginPath();
      g.arc(x, y, size < .08 ? 4 + rand() * 7 : .6 + rand() * 1.9, 0, Math.PI * 2);
      g.fillStyle = 'rgba(' + rgb + ',' + (.05 + size * .82) + ')';
      g.fill();
    }
  }
}

// 仅在副标题上方做轻柔收光，保证标题/副标题对比度 >= 4.5:1；
// 不再按右侧互动栏缩小或遮罩树体与光效，使圣诞树以整屏宽铺满、底部自然过渡到安全区边缘。
function softTopAndBottom(g, ly) {
  const { screen, subTitle } = ly;
  const fadeBottom = subTitle.bottom + 12;
  const fadeTop = Math.max(screen.top, subTitle.bottom - 20);
  g.save();
  g.globalCompositeOperation = 'destination-out';
  if (fadeTop > screen.top) {
    g.fillStyle = '#000';
    g.fillRect(screen.left, screen.top, screen.w, fadeTop - screen.top);
  }
  const topGrad = g.createLinearGradient(0, fadeTop, 0, fadeBottom);
  topGrad.addColorStop(0, '#000');
  topGrad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = topGrad;
  g.fillRect(screen.left, fadeTop, screen.w, fadeBottom - fadeTop);

  // 屏幕底缘 2.5% 柔顺淡出，避免任何硬切边
  const botStart = screen.bottom - screen.h * 0.025;
  const botGrad = g.createLinearGradient(0, botStart, 0, screen.bottom);
  botGrad.addColorStop(0, 'rgba(0,0,0,0)');
  botGrad.addColorStop(1, '#000');
  g.fillStyle = botGrad;
  g.fillRect(screen.left, botStart, screen.w, screen.bottom - botStart);
  g.restore();
}

export function feedViewport(tree) {
  // 共享布局 390px 宽时上下保留 168 + 144px，允许按实际可用高度烘焙至完整 844 竖屏原比例大树。
  return { stageH: Math.min(844, 312 + Math.round(tree.h * 366.6 / tree.w)) };
}

// 共享树体内部 treeBox 左右各有约 4.5% 透明留边，稍微外扩绘制目标使真实发光树冠逼近整屏宽。
export function feedTreeRenderRect(ly) {
  const { tree, screen, cx } = ly;
  const w = Math.round(screen.w * 1.045);
  return { x: cx - w / 2, y: tree.y, w, h: tree.h, cx, cy: tree.cy };
}

function compose(g, app, model, ly, variant, sheet) {
  const { screen, cx } = ly;
  const renderRect = feedTreeRenderRect(ly);
  const tint = model.palette.foliageMid.join(',');
  const rand = createPrngFromString('feed/' + model.card.seed);
  const options = feedViewport(renderRect);
  const { renderedBox } = measureFeedTree(app, model, renderRect, options);
  const { w, h, y } = renderedBox;
  // 与共享树体的顶饰中心精确对齐，含上留白 0.176、下留白 0.112。
  const starY = y + h * (0.176 - 0.056 * 0.92) / 1.288;
  g.save();
  g.globalCompositeOperation = 'lighter';
  glow(g, cx, y + h * .56, screen.w * .55, h * .52, model.palette.foliageDeep.join(','), .44);
  glow(g, cx, y + h * .93, screen.w * .48, h * .09, tint, .36);
  if (variant === 'c') aurora(g, rand, cx, starY, screen.w, h, tint);
  dust(g, rand, { cx, w: screen.w, y, h }, tint, variant === 'c' ? 680 : 260);
  trails(g, cx, starY, screen.w * .98, rand);
  glow(g, cx, starY, 128, 105, '255,180,44', .66);
  glow(g, cx, starY, 60, 60, '255,210,90', .82);
  g.globalCompositeOperation = 'source-over';
  showFeedTree(g, app, model, renderRect, options);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = .14;
  showFeedTree(g, app, model, renderRect, options);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  if (model.topperType === 'star5') crown(g, cx, starY, 44);
  if (sheet?.width) {
    g.translate(cx - w * .269, starY + h * .217);
    g.scale(.85, .85);
    g.rotate(-.23);
    glow(g, 0, 0, 118, 94, '255,209,114', .48);
    g.drawImage(sheet, 0, 0, 422, 418, -101, -119, 202, 200);
  }
  g.restore();
  softTopAndBottom(g, ly);
}

export function createFeedArt(variant) {
  let layer, previousLayout, previousModel, previousWidth;
  return function paint(ctx, app, model, ly, pressed) {
    const sheet = variant === 'b' ? envelopeSheet('champagne') : null;
    const width = Math.max(1, app.canvas.width);
    const height = Math.max(1, app.canvas.height);
    if (ly !== previousLayout || previousModel !== model || previousWidth !== sheet?.width || layer?.width !== width || layer.height !== height) {
      if (!layer) layer = document.createElement('canvas');
      layer.width = width;
      layer.height = height;
      const g = layer.getContext('2d');
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, width, height);
      app.applyDesignTransform(g);
      compose(g, app, model, ly, variant, sheet);
      g.restore();
      previousLayout = ly;
      previousModel = model;
      previousWidth = sheet?.width;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (pressed) {
      const scale = Math.min(width / app.W, height / app.H);
      const ox = (width - app.W * scale) / 2;
      const oy = (height - app.H * scale) / 2;
      const px = ox + ly.tree.cx * scale;
      const py = oy + ly.tree.cy * scale;
      ctx.translate(px, py);
      ctx.scale(.985, .985);
      ctx.translate(-px, -py);
    }
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  };
}
