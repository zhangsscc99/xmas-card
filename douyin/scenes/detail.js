// 详情页场景（独立文件，由分包入口 detailEntry 按需加载）：
// 完整闭环：
//   ① 名字（6 预设）→ ② 配色（6 预设 + 画布内联「定制颜色」H/S/L 滑条与 HEX 显示，无弹层）
//   → ③ 祝福（6 预设，上限 16 字）→ ④ 字体与竖排列序（3 款手写中英搭档 + 右→左默认/左→右切换）
//   → 封存进蝴蝶结丝带信封 → 点信封解丝带开封动画 → 原比例居中大树 + 左侧竖排手写文案
//   → 修改预设 / 切换列序 / 再生成一棵
// 禁止自由文本输入与自绘键盘；无业务弹窗/Toast/二级面板/底栏；全部按钮 >= 88×88 且严格在 app.box 安全区内。

import {
  NAMES,
  PALETTES,
  GREETINGS,
  HANDWRITE_FONTS,
  cardState,
  getCustomHex,
  getSelection,
  getCurrentTreeSpec,
  selectName,
  selectPalette,
  setCustomColorHsl,
  toggleCustomColorOpen,
  selectGreeting,
  selectFont,
  setColumnOrder,
  toggleColumnOrder,
  setActiveTab,
  generateCard,
  startOpenEnvelope,
  advanceOpenAnimation,
  resetToSelect,
  regenerateCard,
} from '../card-data.js';
import { hslToRgb, rgbToHex, hexToRgb, contrastRatio } from '../palettes.js';
import { getHandwriteFontStack } from '../fonts.js';
import {
  COLUMN_ORDERS,
  computeTreeSceneLayout,
  drawTextReadabilityScrim,
  drawVerticalTextOnCanvas,
} from '../vertical-layout.js';
import {
  roundRect,
  inside,
  drawPillButton,
  drawMultilineText,
  drawStar4,
} from '../ui-kit.js';
import { drawNightSky, drawEnvelope, drawChristmasTree } from '../tree-renderer.js';

const DEFAULT_CONFIG = {
  detailTitle: '定制你的圣诞树贺卡',
  envelopeTitle: '圣诞树已藏进信封',
  envelopePrompt: '点一下信封，解开丝带拆出圣诞树',
  maxSparkles: 40,
};

let sceneConfig = { ...DEFAULT_CONFIG };

export async function prepareScene() {
  try {
    if (typeof fetch !== 'function') return;
    const response = await fetch('detail/assets/card-config.json');
    if (response && response.ok) {
      const data = await response.json();
      sceneConfig = { ...DEFAULT_CONFIG, ...data };
    }
  } catch (err) {
    console.warn('[detail] 读取详情配置失败，使用内置默认值', err);
    sceneConfig = { ...DEFAULT_CONFIG };
  }
}

function pickReadableOnFill(fillHex) {
  const rgb = hexToRgb(fillHex) || [255, 255, 255];
  const darkRgb = [12, 11, 20];
  const whiteRgb = [255, 255, 255];
  return contrastRatio(rgb, darkRgb) >= contrastRatio(rgb, whiteRgb) ? '#0c0b14' : '#ffffff';
}

function sliderTrackRect(rowRect) {
  const padL = 104;
  const padR = 92;
  return {
    x: rowRect.x + padL,
    y: rowRect.y + rowRect.h * 0.5 - 12,
    w: Math.max(120, rowRect.w - padL - padR),
    h: 24,
  };
}

// 纯函数布局计算：确保所有状态与标签页下的按钮/滑条均 >= 88×88、互不重叠且严格在 box 内
export function computeDetailLayout(box, phase, activeTab, opts) {
  const options = opts || {};
  const customColorOpen = Boolean(options.customColorOpen);
  const bw = box.right - box.left;
  const bh = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const hitRects = [];

  if (phase === 'select') {
    const titleY = box.top + 22;
    const summaryRect = {
      x: box.left,
      y: box.top + 48,
      w: bw,
      h: 44,
    };

    // 4 个步骤标签页（① 名字 / ② 配色 / ③ 祝福 / ④ 字体），单宽在 TIGHT_BOX(488) 下 116px >= 88
    const tabY = summaryRect.y + summaryRect.h + 10;
    const tabH = 88;
    const tabGap = 8;
    const tabW = (bw - tabGap * 3) / 4;
    const tabs = [
      { id: 'tab-0', label: '1 名字', x: box.left, y: tabY, w: tabW, h: tabH },
      { id: 'tab-1', label: '2 配色', x: box.left + (tabW + tabGap), y: tabY, w: tabW, h: tabH },
      { id: 'tab-2', label: '3 祝福', x: box.left + (tabW + tabGap) * 2, y: tabY, w: tabW, h: tabH },
      { id: 'tab-3', label: '4 字体', x: box.left + (tabW + tabGap) * 3, y: tabY, w: tabW, h: tabH },
    ];
    for (let i = 0; i < tabs.length; i++) {
      hitRects.push({ id: tabs[i].id, rect: tabs[i] });
    }

    const ctaH = 88;
    const ctaY = box.bottom - ctaH;
    let generateBtn;
    let nextBtn = null;
    if (activeTab < 3) {
      const ctaGap = 12;
      const halfW = (bw - ctaGap) / 2;
      generateBtn = { id: 'btn-generate', x: box.left, y: ctaY, w: halfW, h: ctaH };
      nextBtn = { id: 'btn-next', x: box.left + halfW + ctaGap, y: ctaY, w: halfW, h: ctaH };
      hitRects.push({ id: generateBtn.id, rect: generateBtn });
      hitRects.push({ id: nextBtn.id, rect: nextBtn });
    } else {
      generateBtn = { id: 'btn-generate', x: box.left, y: ctaY, w: bw, h: ctaH };
      hitRects.push({ id: generateBtn.id, rect: generateBtn });
    }

    const contentTop = tabY + tabH + 12;
    const contentBottom = ctaY - 12;
    const availH = Math.max(280, contentBottom - contentTop);

    const cardOptions = [];
    let customColorBtn = null;
    let sliders = null;
    let fontOptions = null;
    let orderOptions = null;
    let orderLabelY = null;
    let hintY = null;

    if (activeTab === 1) {
      // ② 配色：6 预设 + 下方「定制颜色」（未展开为 2×3 大卡 + 定制条；展开为 3×2 预设条 + 内联 H/S/L 三滑条）
      if (!customColorOpen) {
        const colGap = 12;
        const rowGap = 12;
        const customGap = 12;
        const customH = 88;
        const cardW = (bw - colGap) / 2;
        const cardH = Math.min(138, Math.max(88, Math.floor((availH - customH - customGap - rowGap * 2) / 3)));
        const usedH = cardH * 3 + rowGap * 2 + customGap + customH;
        const extraH = Math.max(0, availH - usedH);
        const startY = contentTop + Math.floor(extraH * 0.20);

        for (let i = 0; i < 6; i++) {
          const col = i % 2;
          const row = Math.floor(i / 2);
          const rect = {
            id: 'opt-' + i,
            index: i,
            x: box.left + col * (cardW + colGap),
            y: startY + row * (cardH + rowGap),
            w: cardW,
            h: cardH,
          };
          cardOptions.push(rect);
          hitRects.push({ id: rect.id, rect });
        }

        customColorBtn = {
          id: 'btn-custom-color',
          x: box.left,
          y: startY + cardH * 3 + rowGap * 2 + customGap,
          w: bw,
          h: customH,
        };
        hitRects.push({ id: customColorBtn.id, rect: customColorBtn });

        if (extraH >= 48) {
          hintY = Math.min(ctaY - 22, customColorBtn.y + customColorBtn.h + Math.floor((ctaY - (customColorBtn.y + customColorBtn.h)) * 0.5));
        }
      } else {
        // 画布内联展开调色板（严禁弹层/遮罩）：上方 3×2 预设卡 + 定制头条 + H/S/L 3 根 >= 88px 滑条
        const colGap = 10;
        const rowGap = 8;
        const sliderH = 88;
        const sliderGap = 6;
        const customH = 88;
        const sectionGap = 8;
        const presetH = Math.min(100, Math.max(88, Math.floor((availH - customH - sliderH * 3 - sliderGap * 2 - sectionGap * 2 - rowGap) / 2)));
        const presetW = (bw - colGap * 2) / 3;
        const totalUsed = presetH * 2 + rowGap + sectionGap + customH + sectionGap + sliderH * 3 + sliderGap * 2;
        const extraH = Math.max(0, availH - totalUsed);
        const startY = contentTop + Math.floor(extraH * 0.25);

        for (let i = 0; i < 6; i++) {
          const col = i % 3;
          const row = Math.floor(i / 3);
          const rect = {
            id: 'opt-' + i,
            index: i,
            x: box.left + col * (presetW + colGap),
            y: startY + row * (presetH + rowGap),
            w: presetW,
            h: presetH,
          };
          cardOptions.push(rect);
          hitRects.push({ id: rect.id, rect });
        }

        const customY = startY + presetH * 2 + rowGap + sectionGap;
        customColorBtn = {
          id: 'btn-custom-color',
          x: box.left,
          y: customY,
          w: bw,
          h: customH,
        };
        hitRects.push({ id: customColorBtn.id, rect: customColorBtn });

        const s0Y = customY + customH + sectionGap;
        sliders = [
          { id: 'slider-h', channel: 'h', label: '色相 H', x: box.left, y: s0Y, w: bw, h: sliderH },
          { id: 'slider-s', channel: 's', label: '饱和度 S', x: box.left, y: s0Y + (sliderH + sliderGap), w: bw, h: sliderH },
          { id: 'slider-l', channel: 'l', label: '亮度 L', x: box.left, y: s0Y + (sliderH + sliderGap) * 2, w: bw, h: sliderH },
        ];
        for (let i = 0; i < sliders.length; i++) {
          sliders[i].track = sliderTrackRect(sliders[i]);
          hitRects.push({ id: sliders[i].id, rect: sliders[i] });
        }
      }
    } else if (activeTab === 3) {
      // ④ 字体与竖排列序：3 款手写中英搭档大卡 + 2 枚列序切换按钮（右→左 默认 / 左→右）
      const fontGap = 12;
      const orderBtnH = 88;
      const orderLabelBand = 38;
      const fontH = Math.min(132, Math.max(88, Math.floor((availH - orderBtnH - orderLabelBand - fontGap * 2 - 14) / 3)));
      const usedH = fontH * 3 + fontGap * 2 + orderLabelBand + orderBtnH;
      const extraH = Math.max(0, availH - usedH);
      const startY = contentTop + Math.floor(extraH * 0.22);

      fontOptions = [];
      for (let i = 0; i < HANDWRITE_FONTS.length; i++) {
        const rect = {
          id: 'font-' + i,
          index: i,
          x: box.left,
          y: startY + i * (fontH + fontGap),
          w: bw,
          h: fontH,
        };
        fontOptions.push(rect);
        hitRects.push({ id: rect.id, rect });
      }

      const afterFontsY = startY + fontH * 3 + fontGap * 2;
      orderLabelY = afterFontsY + 24;
      const orderY = afterFontsY + orderLabelBand + 6;
      const orderGap = 14;
      const orderW = (bw - orderGap) / 2;
      orderOptions = [
        { id: 'order-rtl', order: 'rtl', label: COLUMN_ORDERS[0].label, x: box.left, y: orderY, w: orderW, h: orderBtnH },
        { id: 'order-ltr', order: 'ltr', label: COLUMN_ORDERS[1].label, x: box.left + orderW + orderGap, y: orderY, w: orderW, h: orderBtnH },
      ];
      hitRects.push({ id: orderOptions[0].id, rect: orderOptions[0] });
      hitRects.push({ id: orderOptions[1].id, rect: orderOptions[1] });
    } else {
      // ① 名字 / ③ 祝福：2 列 × 3 行（6 个大卡片）
      const colGap = 14;
      const rowGap = 14;
      const cardW = (bw - colGap) / 2;
      const cardH = Math.min(162, Math.max(88, Math.floor((availH - rowGap * 2) / 3)));
      const usedH = cardH * 3 + rowGap * 2;
      const extraH = Math.max(0, availH - usedH);
      const startY = contentTop + Math.floor(extraH * 0.24);

      for (let i = 0; i < 6; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const rect = {
          id: 'opt-' + i,
          index: i,
          x: box.left + col * (cardW + colGap),
          y: startY + row * (cardH + rowGap),
          w: cardW,
          h: cardH,
        };
        cardOptions.push(rect);
        hitRects.push({ id: rect.id, rect });
      }

      if (extraH >= 48) {
        hintY = Math.min(ctaY - 22, startY + usedH + Math.floor((ctaY - (startY + usedH)) * 0.5));
      }
    }

    return {
      phase,
      activeTab,
      customColorOpen,
      box,
      cx,
      bw,
      bh,
      titleY,
      summaryRect,
      tabs,
      options: cardOptions,
      customColorBtn,
      sliders,
      fontOptions,
      orderLabelY,
      orderOptions,
      hintY,
      generateBtn,
      nextBtn,
      hitRects,
    };
  }

  if (phase === 'envelope') {
    const titleY = box.top + 34;
    const subY = box.top + 82;
    const backBtnW = Math.min(300, bw);
    const backBtn = {
      id: 'btn-back-select',
      x: cx - backBtnW / 2,
      y: box.bottom - 88,
      w: backBtnW,
      h: 88,
    };
    const promptY = backBtn.y - 46;

    const topArea = subY + 38;
    const bottomArea = promptY - 34;
    const envAvailH = Math.max(160, bottomArea - topArea);
    const envW = Math.max(220, Math.min(448, bw * 0.92));
    const envH = Math.max(150, Math.min(290, Math.round(envW * 0.65), envAvailH));
    const envelope = {
      id: 'detail-envelope',
      x: cx - envW / 2,
      y: topArea + (envAvailH - envH) / 2,
      w: envW,
      h: envH,
    };

    hitRects.push({ id: envelope.id, rect: envelope });
    hitRects.push({ id: backBtn.id, rect: backBtn });

    return {
      phase,
      box,
      cx,
      bw,
      bh,
      titleY,
      subY,
      envelope,
      promptY,
      backBtn,
      hitRects,
    };
  }

  // phase === 'tree'：原比例居中大树 + 树左侧安全区内竖排手写文案 + 底部 3 颗操作按钮
  const sel = getSelection();
  const treeScene = computeTreeSceneLayout({
    W: options.W || 720,
    H: options.H || 1560,
    box,
    name: options.name !== undefined ? options.name : sel.name.label,
    blessing: options.blessing !== undefined ? options.blessing : sel.greeting.full,
    order: options.order !== undefined ? options.order : sel.columnOrder,
  });

  return {
    phase,
    box,
    cx,
    bw,
    bh,
    metaY: treeScene.metaY,
    treeScene,
    treeBounds: treeScene.treeTouchRect,
    editBtn: treeScene.editBtn,
    orderBtn: treeScene.orderBtn,
    regenBtn: treeScene.regenBtn,
    hitRects: treeScene.hitRects,
  };
}

export function createScene() {
  let app = null;
  let time = 0;
  let dragId = null;
  let dragSliderChannel = null;
  let pressedId = null;
  let sparkles = [];

  function spawnSparkle(x, y, palette) {
    const limit = sceneConfig.maxSparkles || 40;
    if (sparkles.length >= limit) sparkles.shift();
    sparkles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 46,
      vy: -24 - Math.random() * 52,
      size: 5 + Math.random() * 7,
      t: 0,
      dur: 0.65 + Math.random() * 0.35,
      color: Math.random() < 0.5 ? '#ffffff' : palette.secondary,
    });
  }

  function currentLayout() {
    if (!app || !app.box) return null;
    const sel = getSelection();
    return computeDetailLayout(app.box, cardState.phase, cardState.activeTab, {
      customColorOpen: cardState.customColorOpen,
      W: app.W,
      H: app.H,
      name: sel.name.label,
      blessing: sel.greeting.full,
      order: sel.columnOrder,
    });
  }

  function applySliderPoint(slider, px) {
    const t = Math.max(0, Math.min(1, (px - slider.track.x) / slider.track.w));
    if (slider.channel === 'h') {
      setCustomColorHsl(Math.round(t * 360) % 360, cardState.customS, cardState.customL);
    } else if (slider.channel === 's') {
      setCustomColorHsl(cardState.customH, Math.round(t * 100), cardState.customL);
    } else {
      setCustomColorHsl(cardState.customH, cardState.customS, Math.round(t * 100));
    }
  }

  function drawInlineSlider(ctx, font, slider, pal) {
    const track = slider.track;
    const isActive = dragSliderChannel === slider.channel;
    ctx.save();
    ctx.fillStyle = isActive ? 'rgba(' + pal.auraRgb + ', 0.22)' : 'rgba(255, 255, 255, 0.07)';
    roundRect(ctx, slider.x, slider.y, slider.w, slider.h, 18);
    ctx.fill();
    ctx.strokeStyle = isActive ? pal.primary : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = isActive ? 2.4 : 1.4;
    roundRect(ctx, slider.x, slider.y, slider.w, slider.h, 18);
    ctx.stroke();

    // 左侧标签
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.font = '600 22px ' + font;
    ctx.fillText(slider.label, slider.x + 14, slider.y + slider.h / 2, 86);

    // 滑条色带（纯分段矩形，无 CanvasGradient，兼容 Krypton/Skity）
    const segs = slider.channel === 'h' ? 36 : 24;
    const segW = track.w / segs;
    for (let i = 0; i < segs; i++) {
      const frac = i / (segs - 1);
      let rgb;
      if (slider.channel === 'h') {
        rgb = hslToRgb(frac * 360, 92, 56);
      } else if (slider.channel === 's') {
        rgb = hslToRgb(cardState.customH, frac * 100, Math.max(38, Math.min(68, cardState.customL)));
      } else {
        rgb = hslToRgb(cardState.customH, Math.max(20, cardState.customS), frac * 100);
      }
      ctx.fillStyle = rgbToHex(rgb[0], rgb[1], rgb[2]);
      ctx.fillRect(track.x + i * segW, track.y, Math.ceil(segW) + 0.5, track.h);
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, track.x, track.y, track.w, track.h, 10);
    ctx.stroke();

    // 滑块圆柄
    let ratio = 0;
    let valText = '';
    if (slider.channel === 'h') {
      ratio = (cardState.customH % 360) / 360;
      valText = cardState.customH + '°';
    } else if (slider.channel === 's') {
      ratio = cardState.customS / 100;
      valText = cardState.customS + '%';
    } else {
      ratio = cardState.customL / 100;
      valText = cardState.customL + '%';
    }
    const thumbX = track.x + ratio * track.w;
    const thumbY = track.y + track.h / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.arc(thumbX, thumbY + 2, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = getCustomHex();
    ctx.beginPath();
    ctx.arc(thumbX, thumbY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 右侧数值
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = '600 22px ' + font;
    ctx.fillText(valText, slider.x + slider.w - 14, slider.y + slider.h / 2, 60);
    ctx.restore();
  }

  return {
    mount(hostApp) {
      app = hostApp;
      dragId = null;
      dragSliderChannel = null;
      pressedId = null;
      sparkles.length = 0;
    },

    unmount() {
      dragId = null;
      dragSliderChannel = null;
      pressedId = null;
      sparkles.length = 0;
      app = null;
    },

    onLayout() {
      dragId = null;
      dragSliderChannel = null;
      pressedId = null;
    },

    cancelPress() {
      dragId = null;
      dragSliderChannel = null;
      pressedId = null;
    },

    update(dt) {
      time += dt;
      if (cardState.phase === 'envelope' && cardState.opening) {
        const prevPhase = cardState.phase;
        advanceOpenAnimation(dt);
        if (prevPhase === 'envelope' && cardState.phase === 'tree') {
          const ly = currentLayout();
          const sel = getSelection();
          if (ly && ly.treeScene) {
            const tl = ly.treeScene.treeLayout;
            for (let i = 0; i < 16; i++) {
              spawnSparkle(
                tl.cx + (Math.random() - 0.5) * tl.maxW * 1.1,
                tl.apexY + tl.treeH * (0.2 + Math.random() * 0.6),
                sel.palette
              );
            }
          }
          app?.vibrate();
        }
      }
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const sp = sparkles[i];
        sp.t += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        if (sp.t >= sp.dur) sparkles.splice(i, 1);
      }
      return true;
    },

    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const ly = currentLayout();
      if (!ly) return;

      if (type === 'pointerdown') {
        pressedId = null;
        dragSliderChannel = null;

        if (cardState.phase === 'select') {
          for (let i = 0; i < ly.tabs.length; i++) {
            if (inside(p, ly.tabs[i])) {
              pressedId = ly.tabs[i].id;
              setActiveTab(i);
              app.vibrate();
              app.invalidate();
              return;
            }
          }

          if (cardState.activeTab === 1 && ly.customColorBtn && inside(p, ly.customColorBtn)) {
            pressedId = ly.customColorBtn.id;
            toggleCustomColorOpen();
            app.store.syncSelection();
            app.vibrate();
            app.invalidate();
            return;
          }

          if (cardState.activeTab === 1 && ly.sliders) {
            for (let i = 0; i < ly.sliders.length; i++) {
              if (inside(p, ly.sliders[i])) {
                dragId = e.pointerId;
                dragSliderChannel = ly.sliders[i].channel;
                applySliderPoint(ly.sliders[i], p.x);
                app.store.syncSelection();
                app.invalidate();
                return;
              }
            }
          }

          if (cardState.activeTab === 3 && ly.fontOptions) {
            for (let i = 0; i < ly.fontOptions.length; i++) {
              if (inside(p, ly.fontOptions[i])) {
                pressedId = ly.fontOptions[i].id;
                selectFont(i);
                app.store.syncSelection();
                app.vibrate();
                app.invalidate();
                return;
              }
            }
          }

          if (cardState.activeTab === 3 && ly.orderOptions) {
            for (let i = 0; i < ly.orderOptions.length; i++) {
              if (inside(p, ly.orderOptions[i])) {
                pressedId = ly.orderOptions[i].id;
                setColumnOrder(ly.orderOptions[i].order);
                app.store.syncSelection();
                app.vibrate();
                app.invalidate();
                return;
              }
            }
          }

          for (let i = 0; i < ly.options.length; i++) {
            if (inside(p, ly.options[i])) {
              pressedId = ly.options[i].id;
              if (cardState.activeTab === 0) selectName(i);
              else if (cardState.activeTab === 1) selectPalette(i);
              else selectGreeting(i);
              app.store.syncSelection();
              app.vibrate();
              app.invalidate();
              return;
            }
          }

          if (ly.nextBtn && inside(p, ly.nextBtn)) {
            pressedId = ly.nextBtn.id;
            setActiveTab(cardState.activeTab + 1);
            app.vibrate();
            app.invalidate();
            return;
          }

          if (inside(p, ly.generateBtn)) {
            pressedId = ly.generateBtn.id;
            generateCard();
            app.store.syncSelection();
            app.vibrate();
            app.invalidate();
            return;
          }
          return;
        }

        if (cardState.phase === 'envelope') {
          if (inside(p, ly.envelope)) {
            pressedId = ly.envelope.id;
            if (startOpenEnvelope()) {
              app.vibrate();
              app.invalidate();
            }
            return;
          }
          if (!cardState.opening && inside(p, ly.backBtn)) {
            pressedId = ly.backBtn.id;
            resetToSelect();
            app.vibrate();
            app.invalidate();
            return;
          }
          return;
        }

        // phase === 'tree'
        if (inside(p, ly.editBtn)) {
          pressedId = ly.editBtn.id;
          resetToSelect();
          app.vibrate();
          app.invalidate();
          return;
        }
        if (inside(p, ly.orderBtn)) {
          pressedId = ly.orderBtn.id;
          toggleColumnOrder();
          app.store.syncSelection();
          app.vibrate();
          app.invalidate();
          return;
        }
        if (inside(p, ly.regenBtn)) {
          pressedId = ly.regenBtn.id;
          regenerateCard();
          sparkles.length = 0;
          app.store.syncSelection();
          app.vibrate();
          app.invalidate();
          return;
        }
        if (inside(p, ly.treeBounds)) {
          dragId = e.pointerId;
          const sel = getSelection();
          for (let i = 0; i < 4; i++) spawnSparkle(p.x, p.y, sel.palette);
          app.invalidate();
        }
        return;
      }

      if (type === 'pointermove') {
        if (cardState.phase === 'select' && dragSliderChannel && dragId === e.pointerId && ly.sliders) {
          for (let i = 0; i < ly.sliders.length; i++) {
            if (ly.sliders[i].channel === dragSliderChannel) {
              applySliderPoint(ly.sliders[i], p.x);
              app.invalidate();
              break;
            }
          }
          return;
        }
        if (cardState.phase === 'tree' && dragId === e.pointerId && inside(p, ly.treeBounds)) {
          spawnSparkle(p.x, p.y, getSelection().palette);
          app.invalidate();
        }
        return;
      }

      if (type === 'pointerup' || type === 'pointercancel') {
        if (e.pointerId === dragId) {
          if (dragSliderChannel) {
            app.store.syncSelection();
          }
          dragId = null;
          dragSliderChannel = null;
        }
        if (pressedId !== null) {
          pressedId = null;
          app.invalidate();
        }
      }
    },

    render(ctx) {
      if (!app) return;
      const sel = getSelection();
      const spec = getCurrentTreeSpec();
      const ly = currentLayout();
      const focalY = ly
        ? (cardState.phase === 'tree' ? ly.treeScene.treeLayout.apexY + ly.treeScene.treeLayout.treeH * 0.45 : app.H * 0.42)
        : app.H * 0.44;

      drawNightSky(
        ctx,
        app.canvas,
        app.applyDesignTransform,
        app.W,
        app.H,
        sel.palette,
        spec.skyStars,
        time,
        focalY
      );

      if (!ly) return;
      const font = app.font;
      const pal = sel.palette;

      if (cardState.phase === 'select') {
        // 顶部标题
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 36px ' + font;
        ctx.fillText(sceneConfig.detailTitle, ly.cx, ly.titleY, ly.bw);
        ctx.restore();

        // 当前已选组合预览条
        const sr = ly.summaryRect;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        roundRect(ctx, sr.x, sr.y, sr.w, sr.h, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(' + pal.auraRgb + ', 0.48)';
        ctx.lineWidth = 1.6;
        roundRect(ctx, sr.x, sr.y, sr.w, sr.h, 16);
        ctx.stroke();

        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.arc(sr.x + 22, sr.y + sr.h / 2, 7.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.font = '22px ' + font;
        const orderTag = sel.columnOrder === 'ltr' ? '左→右' : '右→左';
        const summary = 'To:' + sel.name.label + ' · ' + pal.label + ' · ' + sel.font.name + ' · ' + orderTag;
        ctx.fillText(summary, sr.x + sr.w / 2 + 10, sr.y + sr.h / 2, sr.w - 44);
        ctx.restore();

        // 4 个步骤标签页
        for (let i = 0; i < ly.tabs.length; i++) {
          const tab = ly.tabs[i];
          const active = i === cardState.activeTab;
          drawPillButton(ctx, font, tab, tab.label, {
            radius: 20,
            pressed: pressedId === tab.id,
            fill: active ? 'rgba(' + pal.auraRgb + ', 0.28)' : 'rgba(255, 255, 255, 0.07)',
            stroke: active ? pal.primary : 'rgba(255, 255, 255, 0.16)',
            lineWidth: active ? 2.8 : 1.4,
            textColor: active ? '#ffffff' : 'rgba(255, 255, 255, 0.74)',
            fontSize: 25,
            bold: active,
          });
        }

        // 标签页主体内容
        if (cardState.activeTab === 3 && ly.fontOptions) {
          // ④ 字体与竖排列序
          for (let i = 0; i < ly.fontOptions.length; i++) {
            const rect = ly.fontOptions[i];
            const item = HANDWRITE_FONTS[i];
            const isSelected = i === cardState.fontIndex;
            const pad = pressedId === rect.id ? 3 : 0;
            const rx = rect.x + pad;
            const ry = rect.y + pad;
            const rw = rect.w - pad * 2;
            const rh = rect.h - pad * 2;

            ctx.save();
            ctx.fillStyle = isSelected ? 'rgba(' + pal.auraRgb + ', 0.26)' : 'rgba(255, 255, 255, 0.08)';
            roundRect(ctx, rx, ry, rw, rh, 20);
            ctx.fill();
            ctx.strokeStyle = isSelected ? pal.primary : 'rgba(255, 255, 255, 0.18)';
            ctx.lineWidth = isSelected ? 3 : 1.5;
            roundRect(ctx, rx, ry, rw, rh, 20);
            ctx.stroke();

            const hwStack = getHandwriteFontStack(item.id);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.font = '32px ' + hwStack;
            ctx.fillText(item.name, rx + 22, ry + rh * 0.34, rw * 0.50);

            ctx.fillStyle = isSelected ? pal.secondary : 'rgba(255, 255, 255, 0.62)';
            ctx.font = '20px ' + font;
            ctx.fillText(item.tag + ' · ' + item.enName, rx + 22, ry + rh * 0.72, rw - 44);

            ctx.textAlign = 'right';
            ctx.fillStyle = pal.textMain || '#ffffff';
            ctx.font = '28px ' + hwStack;
            ctx.fillText('To ' + sel.name.label + '  圣诞快乐', rx + rw - 24, ry + rh * 0.34, rw * 0.48);

            if (isSelected) {
              drawStar4(ctx, rx + rw - 18, ry + 18, 7, pal.accent, 0.95);
            }
            ctx.restore();
          }

          if (ly.orderLabelY) {
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
            ctx.font = '22px ' + font;
            ctx.fillText('左侧竖排列序（To 名字与祝福语排布方向）', ly.cx, ly.orderLabelY, ly.bw);
            ctx.restore();
          }

          if (ly.orderOptions) {
            for (let i = 0; i < ly.orderOptions.length; i++) {
              const btn = ly.orderOptions[i];
              const active = sel.columnOrder === btn.order;
              drawPillButton(ctx, font, btn, btn.label, {
                radius: 20,
                pressed: pressedId === btn.id,
                fill: active ? 'rgba(' + pal.auraRgb + ', 0.28)' : 'rgba(255, 255, 255, 0.08)',
                stroke: active ? pal.primary : 'rgba(255, 255, 255, 0.20)',
                lineWidth: active ? 2.8 : 1.5,
                textColor: active ? '#ffffff' : 'rgba(255, 255, 255, 0.78)',
                fontSize: 26,
                bold: active,
              });
            }
          }
        } else {
          // ① 名字 / ② 配色 / ③ 祝福 卡片网格
          for (let i = 0; i < ly.options.length; i++) {
            const rect = ly.options[i];
            const isSelected =
              (cardState.activeTab === 0 && i === cardState.nameIndex) ||
              (cardState.activeTab === 1 && !cardState.useCustomColor && i === cardState.paletteIndex) ||
              (cardState.activeTab === 2 && i === cardState.greetingIndex);
            const pad = pressedId === rect.id ? 3 : 0;
            const rx = rect.x + pad;
            const ry = rect.y + pad;
            const rw = rect.w - pad * 2;
            const rh = rect.h - pad * 2;

            ctx.save();
            if (isSelected) {
              ctx.fillStyle = 'rgba(' + pal.auraRgb + ', 0.18)';
              roundRect(ctx, rx - 3, ry - 3, rw + 6, rh + 6, 22);
              ctx.fill();
            }
            ctx.fillStyle = isSelected ? 'rgba(' + pal.auraRgb + ', 0.26)' : 'rgba(255, 255, 255, 0.08)';
            roundRect(ctx, rx, ry, rw, rh, 18);
            ctx.fill();
            ctx.strokeStyle = isSelected ? pal.primary : 'rgba(255, 255, 255, 0.18)';
            ctx.lineWidth = isSelected ? 3.0 : 1.5;
            roundRect(ctx, rx, ry, rw, rh, 18);
            ctx.stroke();

            if (cardState.activeTab === 0) {
              const item = NAMES[i];
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = '#ffffff';
              ctx.font = '600 34px ' + font;
              ctx.fillText(item.label, rx + rw / 2, ry + rh * 0.40, rw - 24);
              ctx.fillStyle = isSelected ? pal.secondary : 'rgba(255, 255, 255, 0.62)';
              ctx.font = '23px ' + font;
              ctx.fillText(item.sub, rx + rw / 2, ry + rh * 0.72, rw - 24);
            } else if (cardState.activeTab === 1) {
              const item = PALETTES[i];
              if (ly.customColorOpen) {
                // 紧凑 3×2 预设卡（内联调色板展开时）
                ctx.fillStyle = item.primary;
                ctx.beginPath();
                ctx.arc(rx + rw / 2, ry + rh * 0.34, 13, 0, Math.PI * 2);
                ctx.fill();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#ffffff';
                ctx.font = '600 22px ' + font;
                ctx.fillText(item.label, rx + rw / 2, ry + rh * 0.74, rw - 16);
              } else {
                const dotX = rx + 34;
                const dotY = ry + rh * 0.44;
                ctx.fillStyle = 'rgba(' + item.auraRgb + ', 0.35)';
                ctx.beginPath();
                ctx.arc(dotX, dotY, 19, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = item.primary;
                ctx.beginPath();
                ctx.arc(dotX, dotY, 12, 0, Math.PI * 2);
                ctx.fill();

                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#ffffff';
                ctx.font = '600 28px ' + font;
                ctx.fillText(item.label, rx + 64, ry + rh * 0.38, rw - 76);
                ctx.fillStyle = isSelected ? item.secondary : 'rgba(255, 255, 255, 0.64)';
                ctx.font = '21px ' + font;
                ctx.fillText(item.tag, rx + 64, ry + rh * 0.68, rw - 76);

                ctx.fillStyle = item.primary;
                roundRect(ctx, rx + 18, ry + rh - 12, rw - 36, 4.5, 2);
                ctx.fill();
              }
            } else {
              const item = GREETINGS[i];
              const lines = item.short.split('\n');
              drawMultilineText(
                ctx,
                font,
                lines,
                rx + rw / 2,
                ry + rh / 2,
                34,
                26,
                isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.88)',
                rw - 20
              );
            }

            if (isSelected) {
              drawStar4(ctx, rx + rw - 16, ry + 16, 7, pal.accent, 0.95);
            }
            ctx.restore();
          }

          // ② 配色：位于 6 预设下方的「定制颜色」内联展开条 + H/S/L 滑条
          if (cardState.activeTab === 1 && ly.customColorBtn) {
            const cb = ly.customColorBtn;
            const customHex = getCustomHex().toUpperCase();
            const activeCustom = cardState.useCustomColor;
            ctx.save();
            ctx.fillStyle = activeCustom ? 'rgba(' + pal.auraRgb + ', 0.28)' : 'rgba(255, 255, 255, 0.09)';
            roundRect(ctx, cb.x, cb.y, cb.w, cb.h, 20);
            ctx.fill();
            ctx.strokeStyle = activeCustom ? pal.primary : 'rgba(255, 255, 255, 0.24)';
            ctx.lineWidth = activeCustom ? 3 : 1.6;
            roundRect(ctx, cb.x, cb.y, cb.w, cb.h, 20);
            ctx.stroke();

            // 实时主色色块
            const swX = cb.x + 38;
            const swY = cb.y + cb.h / 2;
            ctx.fillStyle = customHex;
            ctx.beginPath();
            ctx.arc(swX, swY, 18, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.4;
            ctx.stroke();

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.font = '600 28px ' + font;
            ctx.fillText('定制颜色  ' + customHex, cb.x + 70, cb.y + cb.h * 0.36, cb.w - 170);

            ctx.fillStyle = pal.secondary;
            ctx.font = '20px ' + font;
            ctx.fillText(
              ly.customColorOpen ? '拖动下方色相/饱和度/亮度实时派生 · 对比度>=4.5:1' : '点此展开画布内联调色板（自动派生深夜与高光）',
              cb.x + 70,
              cb.y + cb.h * 0.72,
              cb.w - 165
            );

            ctx.textAlign = 'right';
            ctx.fillStyle = '#ffffff';
            ctx.font = '600 24px ' + font;
            ctx.fillText(ly.customColorOpen ? '收起' : '展开', cb.x + cb.w - 38, cb.y + cb.h / 2);
            // 绘制简洁矢量展开/收起箭头（避免字体缺失三角符）
            const chevX = cb.x + cb.w - 22;
            const chevY = cb.y + cb.h / 2;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            if (ly.customColorOpen) {
              ctx.moveTo(chevX - 7, chevY + 4);
              ctx.lineTo(chevX, chevY - 4);
              ctx.lineTo(chevX + 7, chevY + 4);
            } else {
              ctx.moveTo(chevX - 7, chevY - 4);
              ctx.lineTo(chevX, chevY + 4);
              ctx.lineTo(chevX + 7, chevY - 4);
            }
            ctx.stroke();
            ctx.restore();

            if (ly.customColorOpen && ly.sliders) {
              for (let i = 0; i < ly.sliders.length; i++) {
                drawInlineSlider(ctx, font, ly.sliders[i], pal);
              }
            }
          }
        }

        if (ly.hintY && ly.hintY < ly.generateBtn.y - 12) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
          ctx.font = '22px ' + font;
          ctx.fillText('相同参数生成同一棵树 · 专属编号 ' + sel.code, ly.cx, ly.hintY, ly.bw);
          ctx.restore();
        }

        // 底部行动按钮（使用通过 WCAG 对比度保障的 uiAccent 底色并自动择取高对比文字色）
        const ctaFill = pal.uiAccent || pal.primary;
        const ctaText = pickReadableOnFill(ctaFill);
        if (ly.nextBtn) {
          const nextLabels = ['下一步：选配色', '下一步：选祝福', '下一步：选字体'];
          drawPillButton(ctx, font, ly.generateBtn, '封存进信封', {
            radius: 24,
            pressed: pressedId === ly.generateBtn.id,
            fill: 'rgba(255, 255, 255, 0.12)',
            stroke: ctaFill,
            lineWidth: 2.4,
            textColor: '#ffffff',
            fontSize: 28,
            bold: true,
          });
          drawPillButton(ctx, font, ly.nextBtn, nextLabels[cardState.activeTab] || '下一步', {
            radius: 24,
            pressed: pressedId === ly.nextBtn.id,
            glowColor: 'rgba(' + pal.auraRgb + ', 0.25)',
            fill: ctaFill,
            stroke: pal.accent,
            lineWidth: 2,
            textColor: ctaText,
            fontSize: 28,
            bold: true,
          });
        } else {
          drawPillButton(ctx, font, ly.generateBtn, '封存进信封 · 生成圣诞树', {
            radius: 26,
            pressed: pressedId === ly.generateBtn.id,
            glowColor: 'rgba(' + pal.auraRgb + ', 0.30)',
            fill: ctaFill,
            stroke: pal.accent,
            lineWidth: 2.4,
            textColor: ctaText,
            fontSize: 32,
            bold: true,
          });
        }
        return;
      }

      if (cardState.phase === 'envelope') {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 40px ' + font;
        ctx.fillText(sceneConfig.envelopeTitle, ly.cx, ly.titleY, ly.bw);
        ctx.fillStyle = pal.secondary;
        ctx.font = '26px ' + font;
        ctx.fillText('To: ' + sel.name.label + ' · ' + pal.label + ' · ' + sel.code, ly.cx, ly.subY, ly.bw);
        ctx.restore();

        // 开封后半段逐渐显现原比例大树本体
        if (cardState.opening && cardState.openProgress > 0.36) {
          const reveal = (cardState.openProgress - 0.36) / 0.64;
          const previewScene = computeTreeSceneLayout({
            W: app.W,
            H: app.H,
            box: ly.box,
            name: sel.name.label,
            blessing: sel.greeting.full,
            order: sel.columnOrder,
          });
          drawChristmasTree(ctx, font, previewScene.treeLayout, spec, time, { reveal });
        }

        drawEnvelope(ctx, font, ly.envelope, sel, time, {
          pressed: pressedId === ly.envelope.id,
          openProgress: cardState.openProgress,
          caption: 'To: ' + sel.name.label,
          subCaption: cardState.opening ? '丝带解开中…' : '点这里解开丝带拆信封',
        });

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
        ctx.font = '26px ' + font;
        ctx.fillText(
          cardState.opening ? '星光正在绽放…' : sceneConfig.envelopePrompt,
          ly.cx,
          ly.promptY,
          ly.bw
        );
        ctx.restore();

        if (!cardState.opening) {
          drawPillButton(ctx, font, ly.backBtn, '返回修改预设', {
            radius: 24,
            pressed: pressedId === ly.backBtn.id,
            fill: 'rgba(255, 255, 255, 0.10)',
            stroke: 'rgba(255, 255, 255, 0.28)',
            lineWidth: 2,
            textColor: '#ffffff',
            fontSize: 28,
          });
        }
        return;
      }

      // phase === 'tree'：原比例居中大树（≥92% 画布宽）+ 左侧安全区内竖排手写文案 + 底部操作按钮
      const ts = ly.treeScene;

      // 1. 原比例居中发光圣诞树
      drawChristmasTree(ctx, font, ts.treeLayout, spec, time, { reveal: 1 });

      // 2. 点按/轻划树区撒出的许愿星屑
      for (let i = 0; i < sparkles.length; i++) {
        const sp = sparkles[i];
        const alpha = Math.max(0, 1 - sp.t / sp.dur);
        drawStar4(ctx, sp.x, sp.y, sp.size * (0.6 + 0.4 * alpha), sp.color, alpha);
      }

      // 3. 树左侧叠加文字区的 7 层羽化深夜可读性蒙版 + 竖排手写 To 名字与祝福语
      drawTextReadabilityScrim(ctx, ts, pal);
      drawVerticalTextOnCanvas(ctx, ts, sel.font.id, pal);

      // 4. 顶部柔和元信息小字（严格在 box 内，不遮挡树顶星）
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.font = '22px ' + font;
      ctx.fillText(
        pal.label + ' · ' + sel.font.name + ' · ' + sel.code,
        ly.cx,
        ly.metaY,
        ly.bw
      );
      ctx.restore();

      // 5. 底部三枚安全区按钮：修改预设 / 切换列序 / 再生成一棵
      drawPillButton(ctx, font, ly.editBtn, '修改预设', {
        radius: 24,
        pressed: pressedId === ly.editBtn.id,
        fill: 'rgba(255, 255, 255, 0.12)',
        stroke: 'rgba(255, 255, 255, 0.30)',
        lineWidth: 2,
        textColor: '#ffffff',
        fontSize: 26,
      });
      drawPillButton(ctx, font, ly.orderBtn, sel.columnOrder === 'ltr' ? '列序:左→右' : '列序:右→左', {
        radius: 24,
        pressed: pressedId === ly.orderBtn.id,
        fill: 'rgba(255, 255, 255, 0.12)',
        stroke: pal.primary,
        lineWidth: 2,
        textColor: '#ffffff',
        fontSize: 25,
      });
      const treeCtaFill = pal.uiAccent || pal.primary;
      const treeCtaText = pickReadableOnFill(treeCtaFill);
      drawPillButton(ctx, font, ly.regenBtn, '再生成一棵', {
        radius: 24,
        pressed: pressedId === ly.regenBtn.id,
        glowColor: 'rgba(' + pal.auraRgb + ', 0.28)',
        fill: treeCtaFill,
        stroke: pal.accent,
        lineWidth: 2.2,
        textColor: treeCtaText,
        fontSize: 26,
        bold: true,
      });
    },
  };
}
