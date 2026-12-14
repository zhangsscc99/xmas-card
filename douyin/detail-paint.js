// 对应 web/assets/styles.css 的表单与顶部导航。绘图坐标是区域内 CSS px。
import { roundRect, drawStar4 } from './ui-kit.js';
import {
  CARD_FONTS,
  PALETTES,
  GREETINGS,
  BLESSING_GROUPS,
  cardState as state,
  getGroupPageCount,
  getCustomHex,
  validName,
} from './card-data.js';
import { getFontStack, getBlessingFontStack } from './shared/fonts.js';
import { hexToRgb, hslToRgb, rgbToHex } from './shared/palettes.js';

const main = '#fff8fc',
  muted = 'rgba(246,236,248,.72)',
  subtle = 'rgba(246,236,248,.52)';
const border = 'rgba(255,255,255,.13)',
  input = 'rgba(8,6,16,.65)';
const glass = 'rgba(255,255,255,.04)',
  selected = 'rgba(255,255,255,.10)';
const GROUP_STYLE = {
  partner: { fill: 'rgba(255,130,185,.09)', edge: 'rgba(255,172,214,.24)' },
  family: { fill: 'rgba(255,196,128,.09)', edge: 'rgba(255,214,162,.24)' },
  male_friend: { fill: 'rgba(122,202,255,.09)', edge: 'rgba(158,218,255,.24)' },
  female_friend: { fill: 'rgba(198,152,255,.09)', edge: 'rgba(218,184,255,.24)' },
  general: { fill: 'rgba(255,255,255,.08)', edge: 'rgba(255,255,255,.26)' },
};
let railCanvas = null;

function box(ctx, r, color, edge = border, radius = 13, glow) {
  ctx.save();
  roundRect(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, radius);
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 24;
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.restore();
}

function path(ctx, points, color, lineWidth = 1.5) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    if (!i) ctx.moveTo(points[i], points[i + 1]);
    else ctx.lineTo(points[i], points[i + 1]);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.stroke();
}

function orb(ctx, x, y, color, glow, size = 14) {
  box(ctx, { x: x - size / 2, y: y - size / 2, w: size, h: size }, color, color, size / 2, glow);
}

function lettering(ctx, font) {
  return (str, x, y, size, color = main, align = 'center', width = 420, family = font, weight = 400) => {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px ' + family;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y, Math.max(1, width));
  };
}

function emblem(ctx, cx, pal) {
  const bg = ctx.createRadialGradient(cx, 43, 0, cx, 43, 25);
  bg.addColorStop(0, pal.uiAccentSoft);
  bg.addColorStop(1, 'rgba(255,255,255,.03)');
  box(ctx, { x: cx - 25, y: 18, w: 50, h: 50 }, bg, border, 25, pal.uiAccentSoft);
  ctx.save();
  ctx.translate(cx - 15, 28);
  ctx.scale(30 / 64, 30 / 64);
  const c = pal.uiAccent;
  drawStar4(ctx, 32, 14, 8, c, 1);
  path(ctx, [32, 19, 45, 36, 37, 36, 49, 51, 15, 51, 27, 36, 19, 36, 32, 19], c, 1.8);
  path(ctx, [23, 47, 41, 39.5], main);
  path(ctx, [25, 35.5, 39, 29.5], main);
  ctx.fillStyle = c;
  ctx.fillRect(29, 51, 6, 6);
  ctx.restore();
}

function slider(ctx, item, text) {
  const { x, y, w, h } = item.track;
  const channel = item.value;
  const max = channel === 'H' ? 360 : 100;
  const v = state['custom' + channel];
  text({ H: '色相 (H)', S: '饱和度 (S)', L: '亮度 (L)' }[channel], x, y - 17, 12, main, 'left');
  text(v + (max === 360 ? '°' : '%'), x + w, y - 17, 12, muted, 'right');
  const gradient = ctx.createLinearGradient(x, y, x + w, y);
  for (let i = 0; i <= 12; i++) {
    const rgb = hslToRgb(
      ...['H', 'S', 'L'].map((k) =>
        k === channel ? (i * max) / 12 : channel === 'H' ? (k === 'S' ? 100 : 50) : state['custom' + k],
      ),
    );
    gradient.addColorStop(i / 12, 'rgb(' + rgb.join(',') + ')');
  }
  box(ctx, item.track, gradient, border, 6);
  orb(ctx, x + (w * v) / max, y + h / 2, main, '#000', 18);
  orb(ctx, x + (w * v) / max, y + h / 2, getCustomHex(), null, 12);
}

export function paintForm(ctx, ly, sel, ui, font, dpr = 1) {
  const { cx, panel, sections: s } = ly;
  const text = lettering(ctx, font);
  const pal = sel.palette,
    accent = pal.uiAccent;
  const name = ui.nameOpen ? ui.draft : sel.name.label;
  const title = getFontStack('serif');
  emblem(ctx, cx, pal);
  text('X M A S   S T A R L I G H T   P O S T', cx, 84, 11, accent, 'center', panel.w);
  text('把一棵发光的圣诞树', cx, 118, 26.5, main, 'center', panel.w, title, 400);
  text('藏进信封送给 TA', cx, 152, 26.5, main, 'center', panel.w, title, 400);
  text('无需画画，点选名字与祝福，生成一棵独一无二的星光', cx, 186, 13, muted, 'center', panel.w);
  text('圣诞树', cx, 206, 13, muted);
  box(ctx, panel, 'rgba(16,12,26,.76)', border, 24);
  function label(r, left, right, color = accent) {
    text(left, r.x, r.y + 12, 13, main, 'left', r.w * 0.48);
    text(right, r.x + r.w, r.y + 12, 12, color, 'right', r.w * 0.52);
  }
  const incomplete = ui.nameOpen && !validName(name);
  const count = incomplete ? (name ? '中点后再选一字' : '请点选名字') : Array.from(name).length + '/3';
  label(s.name, '祝福人名字', count, incomplete ? accent : subtle);
  text('*', s.name.x + 74, s.name.y + 12, 13, accent);
  label(s.palette, '树的光晕配色', state.randomPalette ? '生成时随机揭晓' : pal.name);
  label(s.font, '贺卡字体风格', state.randomFont ? '生成时随机揭晓' : sel.font.name + ' · ' + sel.font.tag);
  const b = s.blessing;
  text('圣诞祝福语', b.x, b.y + 22, 13, main, 'left');
  if (b.w >= 260) text('点选 · ≤16字', b.x + 75, b.y + 22, 11, subtle, 'left');
  text(sel.greeting.full.length + '/16', b.x + b.w - 74, b.y + 22, 12, subtle, 'right');
  box(ctx, ly.preview, 'rgba(8,6,16,.48)', 'rgba(255,255,255,.08)');
  text(
    'To ' + name + ' · ' + sel.greeting.full,
    cx,
    ly.preview.y + 22,
    16,
    main,
    'center',
    ly.preview.w - 20,
    getBlessingFontStack(sel.font.id, sel.greeting.full),
  );

  for (const r of ly.controls) {
    const { id, x, y, w, h, value: v } = r;
    const mx = x + w / 2,
      my = y + h / 2;
    function chip(str, active = false, color = main) {
      box(ctx, r, active ? selected : glass, active ? accent : border, 13, active && pal.uiAccentSoft);
      text(str, mx, my, 13, active ? accent : color, 'center', w - 8);
    }
    function arrow(up) {
      const dir = up ? -1 : 1;
      path(ctx, [x + w - 26, my - dir * 2, x + w - 22, my + dir * 2, x + w - 18, my - dir * 2], muted);
    }
    switch (id) {
      case 'name':
        box(ctx, r, input, ui.nameOpen ? accent : border);
        text(name || '点选 1 至 3 字', x + 14, my, 16, name ? main : subtle, 'left', w - 135);
        text('点字拼名字', x + w - 39, my, 13, accent, 'right');
        arrow(ui.nameOpen);
        break;
      case 'titleRail': {
        const rail = ly.titleRail;
        if (!rail) break;
        const scale = Math.max(1, dpr || 1);
        const rw = Math.max(1, Math.round(rail.w * scale));
        const rh = Math.max(1, Math.round(rail.h * scale));
        if (!railCanvas) railCanvas = document.createElement('canvas');
        if (railCanvas.width !== rw) railCanvas.width = rw;
        if (railCanvas.height !== rh) railCanvas.height = rh;
        const rctx = railCanvas.getContext('2d');
        rctx.setTransform(scale, 0, 0, scale, 0, 0);
        rctx.clearRect(0, 0, rail.w, rail.h);
        const rtext = lettering(rctx, font);
        for (const div of rail.dividers) {
          const dx = div.x - rail.scroll;
          if (dx < -2 || dx > rail.w + 2) continue;
          rctx.fillStyle = 'rgba(255,248,252,.22)';
          rctx.fillRect(Math.round(dx) - 0.5, div.y - rail.y, 1, div.h);
        }
        for (const chip of rail.chips) {
          const cxChip = chip.x - rail.scroll;
          if (cxChip + chip.w < -1 || cxChip > rail.w + 1) continue;
          const active = name === chip.label;
          const style = GROUP_STYLE[chip.group] || GROUP_STYLE.general;
          box(
            rctx,
            { x: cxChip, y: chip.y - rail.y, w: chip.w, h: chip.h },
            active ? selected : style.fill,
            active ? accent : style.edge,
            11,
            active && pal.uiAccentSoft,
          );
          rtext(
            chip.label,
            cxChip + chip.w / 2,
            chip.y - rail.y + chip.h / 2,
            11.5,
            active ? accent : main,
            'center',
            chip.w - 4,
          );
        }
        if (rail.maxScroll > 0) {
          const trackY = rail.h - 3;
          rctx.fillStyle = 'rgba(255,255,255,.08)';
          roundRect(rctx, 0, trackY, rail.w, 2, 1);
          rctx.fill();
          const thumbW = Math.max(28, (rail.w * rail.w) / rail.contentW);
          const thumbX = ((rail.w - thumbW) * rail.scroll) / rail.maxScroll;
          rctx.fillStyle = 'rgba(255,248,252,.32)';
          roundRect(rctx, thumbX, trackY, thumbW, 2, 1);
          rctx.fill();
        }
        ctx.drawImage(railCanvas, 0, 0, rw, rh, rail.x, rail.y, rail.w, rail.h);
        break;
      }
      case 'letter':
        chip(v, false, (!ui.replace && name.length === 3) || (v === '·' && name.length !== 1) ? subtle : main);
        break;
      case 'nameAction':
        chip(v, v === '完成' && !incomplete, v === '完成' ? subtle : main);
        break;
      case 'palette': {
        const p = PALETTES[v];
        const active = state.randomPalette ? !p : !state.useCustomColor && state.paletteIndex === v;
        box(
          ctx,
          r,
          active ? selected : glass,
          active ? p?.swatch || accent : border,
          13,
          active && p?.swatchGlow,
        );
        const ox = mx - Math.min(29, w * 0.3);
        let color = p?.swatch;
        if (!p) {
          color = ctx.createLinearGradient(ox - 6, my - 5, ox + 6, my + 5);
          PALETTES.slice(0, 5).forEach((p, i) => color.addColorStop(i / 4, p.swatch));
        }
        orb(ctx, ox, my, color, p?.swatchGlow);
        text(p?.name || '随机星光', mx + 10, my, 13, main, 'center', w - 26);
        break;
      }
      case 'custom':
        box(ctx, r, state.useCustomColor ? selected : glass, state.useCustomColor ? accent : border);
        orb(ctx, x + 22, my, getCustomHex(), pal.uiAccentSoft);
        text('定制颜色', x + 38, my, 13, main, 'left');
        box(ctx, { x: x + w - 116, y: my - 10, w: 76, h: 20 }, glass, glass, 10);
        text(getCustomHex().toUpperCase(), x + w - 78, my, 12, muted);
        arrow(state.customColorOpen);
        break;
      case 'cyan': {
        chip('极光青蓝 · #4CEAEA', pal.id === PALETTES[5].id);
        text('RGB(' + hexToRgb(getCustomHex()).join(', ') + ')', x + 6, y - 22, 12, muted, 'left', w - 112);
        const colors = [
          pal.bgMid,
          rgbToHex(...pal.foliageDeep),
          rgbToHex(...pal.foliageMid),
          pal.ribbonLight,
          pal.textMain,
        ];
        colors.forEach((c, i) => orb(ctx, x + w - 88 + i * 19, y - 22, c, null, 13));
        break;
      }
      case 'slider':
        slider(ctx, r, text);
        break;
      case 'font': {
        const f = CARD_FONTS[v],
          active = !state.randomFont && sel.font === f;
        box(
          ctx,
          r,
          active ? selected : v < 3 ? 'rgba(255,121,188,.06)' : glass,
          active ? accent : v < 3 ? 'rgba(255,196,226,.24)' : border,
          13,
          active && pal.uiAccentSoft,
        );
        text(f.name, mx, my - 7, 13, main, 'center', w - 8);
        text(f.tag, mx, my + 9, 10, active ? accent : subtle, 'center', w - 8);
        break;
      }
      case 'randomFont':
        box(ctx, r, glass, state.randomFont ? accent : border);
        drawStar4(ctx, mx - 75, my, 5, main, 1);
        text('随机字体', mx - 40, my, 13);
        text('生成时随机揭晓', mx + 38, my, 10, subtle);
        break;
      case 'inspire':
        box(ctx, r, glass, border, 22);
        text('换一句', mx, my, 12, accent);
        break;
      case 'blessing':
        box(ctx, r, input, ui.blessingOpen ? accent : border);
        text(sel.greeting.full, x + 14, y + 23, 16, main, 'left', w - 44);
        arrow(ui.blessingOpen);
        break;
      case 'group':
        chip(BLESSING_GROUPS.find((g) => g.id === v).label, v === state.greetingGroup);
        break;
      case 'wish':
        chip(GREETINGS[v].full, v === state.greetingIndex);
        break;
      case 'pager':
        chip(
          v === '收起' ? '收起 ' + (state.greetingPage + 1) + '/' + getGroupPageCount(state.greetingGroup) : v,
        );
        break;
      case 'generate': {
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, '#fff');
        g.addColorStop(0.55, accent);
        g.addColorStop(1, pal.sealRim);
        box(ctx, r, g, border, 16, pal.uiAccentSoft);
        text(
          incomplete ? '请点选名字' : '装进圣诞信封',
          mx - 12,
          my,
          16,
          '#120816',
          'center',
          w - 46,
          font,
          600,
        );
        path(ctx, [mx + 47, my, mx + 59, my, mx + 54, my - 5, mx + 59, my, mx + 54, my + 5], '#120816', 1.8);
        break;
      }
    }
  }
}

export function paintNavigation(ctx, ly, sel, font, config, ui = {}) {
  const text = lettering(ctx, font);
  const { cx, envelope, area } = ly;
  if (envelope) {
    const y = envelope.y;
    text(
      'S P E C I A L   D E L I V E R Y  ·  D E C  2 5',
      cx,
      y - 70,
      11,
      sel.palette.uiAccent,
      'center',
      area.w - 16,
    );
    text(config.envelopeTitle, cx, y - 41, 19, main, 'center', area.w - 18, getFontStack('serif'));
    const hint = y + envelope.h + 37;
    orb(ctx, cx - Math.min(97, cx - 8), hint, sel.palette.uiAccent, sel.palette.uiAccent, 7);
    text(config.envelopePrompt, cx + 8, hint, 13, muted, 'center', area.w - 36);
    for (const r of ly.controls) {
      if (r.id === 'open') continue;
      box(ctx, r, 'rgba(15,11,24,.56)', border, 22);
      const x = r.x + r.w / 2 - 32,
        yPos = r.y + 22;
      path(ctx, [x + 2, yPos - 4, x - 2, yPos, x + 2, yPos + 4], main);
      text('重新制作', x + 42, yPos, 13, main, 'center', r.w - 36);
    }
    return;
  }

  const chromeAlpha = ui.chromeAlpha ?? (ly.cleanMode ? 0 : 1);
  const cleanAlpha = 1 - chromeAlpha;

  if (chromeAlpha > 0.005) {
    ctx.save();
    ctx.globalAlpha = chromeAlpha;
    const partner = sel.font.partnerId;
    const en = sel.greeting.lang === 'en' || state.fontIndex < 3;
    const caption = sel.palette.name + ' · ' + sel.font.name +
      (en ? ' + ' + partner[0].toUpperCase() + partner.slice(1) : '');
    text(caption, cx, area.h - 124, 11, subtle, 'center', area.w - 36);
    const offset = Math.min(cx - 6, ctx.measureText(caption).width / 2 + 12);
    drawStar4(ctx, cx - offset, area.h - 124, 3, subtle, 1);
    drawStar4(ctx, cx + offset, area.h - 124, 3, subtle, 1);

    const shareHint = ui.shareHint || ly.shareHint;
    if (shareHint) {
      text(shareHint.text, shareHint.cx, shareHint.cy, 11.5, subtle, 'center', shareHint.w);
    }

    const controls = ui.chromeControls || ly.controls;
    for (const r of controls) {
      if (r.id === 'save') {
        box(ctx, r, sel.palette.uiAccentSoft, sel.palette.uiAccent, 23);
        const mx = r.x + r.w / 2,
          my = r.y + r.h / 2;
        const ix = mx - 46;
        path(ctx, [ix, my - 6, ix, my + 2], main, 1.5);
        path(ctx, [ix - 4, my - 1, ix, my + 3, ix + 4, my - 1], main, 1.5);
        path(ctx, [ix - 6, my + 4, ix - 6, my + 6.5, ix + 6, my + 6.5, ix + 6, my + 4], main, 1.4);
        text('保存贺卡图', mx + 10, my, 14, main, 'center', r.w - 40, font, 500);
        continue;
      }
      box(ctx, r, 'rgba(15,11,24,.56)', border, 22);
      const x = r.x + r.w / 2 - 32,
        y = r.y + 22;
      if (r.id === 'edit') path(ctx, [x + 2, y - 4, x - 2, y, x + 2, y + 4], main);
      else {
        path(
          ctx,
          [x - 6, y - 4, x + 6, y - 4, x + 6, y + 4, x - 6, y + 4, x - 6, y - 4, x, y, x + 6, y - 4],
          main,
          1.2,
        );
      }
      text(r.id === 'edit' ? '重新制作' : '合上信封', x + 42, y, 13, main, 'center', r.w - 36);
    }
    ctx.restore();
  }

  if (cleanAlpha > 0.005 && ly.cleanHint) {
    ctx.save();
    ctx.globalAlpha = cleanAlpha;
    const h = ly.cleanHint;
    text(h.text, h.cx, h.cy, 11.5, muted, 'center', h.w);
    const halfText = ctx.measureText(h.text).width / 2;
    if (halfText + 14 < h.w / 2) {
      drawStar4(ctx, h.cx - halfText - 10, h.cy, 2.8, subtle, 1);
      drawStar4(ctx, h.cx + halfText + 10, h.cy, 2.8, subtle, 1);
    }
    ctx.restore();
  }
}
