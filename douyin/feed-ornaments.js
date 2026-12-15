// Feed 的静态挂饰，随树层一起烘焙。坐标以树尖为原点，树高 560。
import { createPrngFromString } from './shared/prng.js';

const TREE_HEIGHT = 560;

function finishes(palette) {
  // 冷色树配莓红与浅金，暖色树配朱红与琥珀。反光和部分彩球直接取树色。
  const [r, g, b] = palette.foliageMid;
  const cool = Math.min(1, Math.max(0, (b - g * .7) / 100));
  const ruby = {
    light: 'rgb(255,105,' + Math.round(75 + 65 * cool) + ')',
    body: 'rgb(238,' + Math.round(22 + r * .06) + ',' + Math.round(30 + 55 * cool) + ')',
    shade: 'rgb(128,4,' + Math.round(15 + 46 * cool) + ')',
  };
  const gold = {
    light: '#fff6c3',
    body: 'rgb(255,' + Math.round(181 + 22 * cool) + ',' + Math.round(64 + 40 * cool) + ')',
    shade: '#a24f16',
  };
  const jewel = {light: palette.sparkle, body: palette.ribbonOuter, shade: palette.giftDark};
  return { ruby, gold, jewel };
}

function disk(g, x, y, radius, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, radius, 0, Math.PI * 2);
  g.fill();
}

function satin(g, x, y, color) {
  const paint = g.createLinearGradient(0, 0, x, y);
  paint.addColorStop(0, color.shade);
  paint.addColorStop(.32, color.body);
  paint.addColorStop(.54, color.light);
  paint.addColorStop(.72, color.body);
  paint.addColorStop(1, color.shade);
  return paint;
}

function bauble(g, x, y, r, color, gold, reflection) {
  g.save();
  g.translate(x, y);
  disk(g, 1, 3, r + 1, 'rgba(32,4,6,.45)');
  g.fillStyle = gold.body;
  g.fillRect(-.045*r, -1.64*r, .09*r, .6*r);
  g.fillStyle = gold.light;
  g.fillRect(-.23*r, -1.17*r, .46*r, .24*r);
  const glass = g.createRadialGradient(-.3*r, -.38*r, 0, 0, 0, r);
  glass.addColorStop(0, color.light);
  glass.addColorStop(.42, color.body);
  glass.addColorStop(.77, color.shade);
  glass.addColorStop(.93, color.body);
  glass.addColorStop(1, gold.light);
  disk(g, 0, 0, r, glass);
  disk(g, -.34*r, -.44*r, .16*r, '#fffde8');
  disk(g, -.04*r, -.58*r, .065*r, '#fff9da');
  g.beginPath();
  g.arc(0, 0, .77*r, .24, 1.12);
  g.strokeStyle = reflection;
  g.lineWidth = .065*r;
  g.stroke();
  g.restore();
}

function bow(g, x, y, size, tilt, color, trim) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(size, size);
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(5, 14, 3, 25, 15, 39);
    g.lineTo(18, 29);
    g.lineTo(29, 33);
    g.quadraticCurveTo(14, 15, 9, -3);
    g.fillStyle = satin(g, 26, -5, color);
    g.fill();
    g.beginPath();
    g.moveTo(1, 0);
    g.bezierCurveTo(35, -30, 41, -23, 35, 6);
    g.quadraticCurveTo(31, 19, 1, 4);
    g.closePath();
    g.fillStyle = satin(g, 34, 8, color);
    g.fill();
    g.strokeStyle = trim;
    g.lineWidth = .9;
    g.stroke();
    g.beginPath();
    g.moveTo(5, 2);
    g.bezierCurveTo(43, -12, 44, 20, 5, 2);
    g.fillStyle = color.shade;
    g.fill();
    g.restore();
  }
  disk(g, 0, 0, 8, color.body);
  disk(g, -2, -2, 4, trim);
  g.restore();
}

function present(g, x, y, w, h, paper, ribbon) {
  g.save();
  g.translate(x, y);
  // 纸盒沿中心向两边转，露出背光侧。正面饰金箔菱纹。
  if (x > 0) g.scale(-1, 1);
  const front = .79*w;
  g.translate(-w/2, -h);
  g.transform(1, .06, 0, 1, 0, -3);
  g.fillStyle = paper.shade;
  g.beginPath();
  g.moveTo(front-1, 0);
  g.lineTo(w, -8);
  g.lineTo(w, h-8);
  g.lineTo(front-1, h);
  g.fill();
  g.fillStyle = paper.light;
  g.beginPath();
  g.moveTo(-2, 0);
  g.lineTo(w-front, -8);
  g.lineTo(w+2, -8);
  g.lineTo(front+1, 0);
  g.fill();
  const wrap = g.createLinearGradient(0, 0, front, h);
  wrap.addColorStop(0, paper.shade);
  wrap.addColorStop(.48, paper.body);
  wrap.addColorStop(1, paper.shade);
  g.fillStyle = wrap;
  g.fillRect(0, 0, front, h);
  g.fillStyle = '#ffdc8a';
  for (const u of [.18, .82]) {
    for (const v of [.46, .76]) {
      const dx = u*front, dy = v*h;
      g.beginPath();
      g.moveTo(dx, dy-4);
      g.lineTo(dx+2, dy);
      g.lineTo(dx, dy+4);
      g.lineTo(dx-2, dy);
      g.fill();
    }
  }
  g.fillStyle = paper.shade;
  g.fillRect(0, .19*h, front, .07*h);
  g.fillStyle = paper.body;
  g.fillRect(-2, 0, front+4, .2*h);
  g.fillStyle = paper.light;
  g.fillRect(-2, 0, front+4, 1.5);
  g.translate(.4*front, 0);
  g.fillStyle = satin(g, .2*front, 0, ribbon);
  g.fillRect(0, 0, .2*front, h);
  bow(g, .1*front, -3, w/124, -.13, ribbon, ribbon.light);
  g.restore();
}

function lamps(g, beads, half, gold) {
  // 灯泡跟随共享模型的前侧灯珠，保留原灯带的绕向和透视。
  const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, '#fffef0');
  light.addColorStop(.21, '#fff9de');
  light.addColorStop(.29, gold.light);
  light.addColorStop(.38, gold.body);
  light.addColorStop(.52, 'rgba(255,188,80,.32)');
  light.addColorStop(1, 'rgba(255,188,80,0)');
  for (const bead of beads) {
    if (bead.depth < 0) continue;
    const radius = 8 + TREE_HEIGHT * bead.size;
    g.save();
    g.translate(bead.x * half, bead.y * TREE_HEIGHT);
    g.scale(radius, radius);
    g.fillStyle = light;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
}

export function paintOrnaments(g, model, { layout, renderedBox }) {
  const { ruby, gold, jewel } = finishes(model.palette);
  const rand = createPrngFromString('ornaments/' + model.card.seed);
  const { treeLayout, treeBox } = layout;
  const scale = renderedBox.h / treeBox.height;
  const unit = scale * treeLayout.treeH / TREE_HEIGHT;
  const half = scale * treeLayout.maxW / unit;
  g.save();
  g.translate(renderedBox.cx, renderedBox.y + (treeLayout.apexY - treeBox.top) * scale);
  g.scale(unit, unit);
  lamps(g, model.ribbonBeads, half, gold);

  // 先给蝴蝶结和礼盒留位置，再从大到小采样，限制重试次数。
  const bows = [
    [-.10, 122, .82, -.28], [.25, 206, 1, .3], [-.4, 299, 1.08, -.22],
    [.12, 375, 1.12, .17], [.55, 431, .95, -.32],
  ];
  const occupied = bows.map(([u,y,s]) => ({x:u*half, y:y+7, r:35*s}));
  const colors = [gold, ruby, gold, ruby, jewel, gold];
  for (const [r,count] of [[20,12],[14,21],[8,30]]) {
    for (let i = 0; i < count; i++) {
      for (let attempt = 0; attempt < 36; attempt++) {
        const y = 37 + rand() * 459;
        const x = (2*rand()-1) * half * Math.min(.8, .04 + y/TREE_HEIGHT);
        if (occupied.some(o => (x-o.x)**2 + (y-o.y)**2 < (r+o.r+7)**2)) continue;
        occupied.push({x, y, r});
        bauble(g, x, y, r, colors[i % colors.length], gold, model.palette.ribbonMid);
        break;
      }
    }
  }
  for (const [u,y,s,a] of bows) bow(g, u*half, y, s, a, ruby, gold.light);
  present(g, -129, 578, 87, 68, ruby, gold);
  present(g, 97, 575, 84, 68, gold, ruby);
  present(g, 6, 599, 107, 77, ruby, gold);
  present(g, -75, 594, 74, 49, gold, ruby);
  present(g, 146, 592, 74, 48, ruby, gold);
  g.restore();
}
