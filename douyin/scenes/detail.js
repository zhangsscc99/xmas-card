// 详情页场景（独立文件，由分包入口 detailEntry 按需加载）：
// 完整闭环：
//   ① 选收件人名字（6 预设点选）→ ② 选配色（6 预设点选）→ ③ 选祝福语（6 预设点选）
//   → ④ 封存生成：圣诞树藏进信封 → 点信封打开动画 → 发光圣诞树 + 祝福语 → 修改预设 / 再生成一棵
// 禁止自由文本输入与自绘键盘；无业务弹窗/Toast/底栏；全部按钮 >= 88×88 且严格在 app.box 安全区内。

import {
  NAMES,
  PALETTES,
  GREETINGS,
  cardState,
  getSelection,
  getCurrentTreeSpec,
  selectName,
  selectPalette,
  selectGreeting,
  setActiveTab,
  generateCard,
  startOpenEnvelope,
  advanceOpenAnimation,
  resetToSelect,
  regenerateCard,
} from '../card-data.js';
import {
  roundRect,
  inside,
  drawPillButton,
  drawMultilineText,
  splitGreetingLines,
  drawStar4,
} from '../ui-kit.js';
import { drawNightSky, drawEnvelope, drawChristmasTree } from '../tree-renderer.js';

const DEFAULT_CONFIG = {
  detailTitle: '定制你的圣诞树贺卡',
  envelopeTitle: '圣诞树已藏进信封',
  envelopePrompt: '点一下信封，拆开你的发光圣诞树',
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

// 纯函数布局计算：确保所有状态与标签页下的按钮均 >= 88×88、互不重叠且严格在 box 内
export function computeDetailLayout(box, phase, activeTab) {
  const bw = box.right - box.left;
  const bh = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const hitRects = [];

  if (phase === 'select') {
    const titleY = box.top + 28;
    const summaryRect = {
      x: box.left,
      y: box.top + 60,
      w: bw,
      h: 54,
    };

    const tabY = summaryRect.y + summaryRect.h + 16;
    const tabH = 88;
    const tabGap = 10;
    const tabW = (bw - tabGap * 2) / 3;
    const tabs = [
      { id: 'tab-0', label: '① 名字', x: box.left, y: tabY, w: tabW, h: tabH },
      { id: 'tab-1', label: '② 配色', x: box.left + tabW + tabGap, y: tabY, w: tabW, h: tabH },
      { id: 'tab-2', label: '③ 祝福', x: box.left + (tabW + tabGap) * 2, y: tabY, w: tabW, h: tabH },
    ];
    for (let i = 0; i < tabs.length; i++) {
      hitRects.push({ id: tabs[i].id, rect: tabs[i] });
    }

    const ctaH = 92;
    const ctaY = box.bottom - ctaH;
    let generateBtn;
    let nextBtn = null;
    if (activeTab < 2) {
      const ctaGap = 14;
      const halfW = (bw - ctaGap) / 2;
      generateBtn = { id: 'btn-generate', x: box.left, y: ctaY, w: halfW, h: ctaH };
      nextBtn = { id: 'btn-next', x: box.left + halfW + ctaGap, y: ctaY, w: halfW, h: ctaH };
      hitRects.push({ id: generateBtn.id, rect: generateBtn });
      hitRects.push({ id: nextBtn.id, rect: nextBtn });
    } else {
      generateBtn = { id: 'btn-generate', x: box.left, y: ctaY, w: bw, h: ctaH };
      hitRects.push({ id: generateBtn.id, rect: generateBtn });
    }

    // 2 列 × 3 行（6 个大卡片）：安全区充裕时适度放大卡片并靠上收紧视觉节奏
    const gridTop = tabY + tabH + 28;
    const gridBottom = ctaY - 24;
    const availH = Math.max(288, gridBottom - gridTop);
    const colGap = 14;
    const rowGap = 16;
    const cardW = (bw - colGap) / 2;
    const cardH = Math.min(168, Math.max(88, Math.floor((availH - rowGap * 2) / 3)));
    const usedH = cardH * 3 + rowGap * 2;
    const extraH = Math.max(0, availH - usedH);
    const startY = gridTop + Math.floor(extraH * 0.28);

    const options = [];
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
      options.push(rect);
      hitRects.push({ id: rect.id, rect });
    }

    const hintY = Math.min(ctaY - 26, startY + usedH + Math.max(30, Math.floor(extraH * 0.38)));

    return {
      phase,
      activeTab,
      box,
      cx,
      bw,
      bh,
      titleY,
      summaryRect,
      tabs,
      options,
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

  // phase === 'tree'
  const toY = box.top + 26;
  const metaY = box.top + 66;
  const btnH = 88;
  const btnY = box.bottom - btnH;
  const btnGap = 14;
  const btnW = (bw - btnGap) / 2;
  const editBtn = { id: 'btn-edit', x: box.left, y: btnY, w: btnW, h: btnH };
  const regenBtn = { id: 'btn-regen', x: box.left + btnW + btnGap, y: btnY, w: btnW, h: btnH };

  const blessingH = 92;
  const blessingRect = {
    x: box.left,
    y: btnY - blessingH - 14,
    w: bw,
    h: blessingH,
  };

  const treeTop = metaY + 22;
  const treeBottom = blessingRect.y - 10;
  const treeBounds = {
    x: box.left,
    y: treeTop,
    w: bw,
    h: Math.max(220, treeBottom - treeTop),
  };

  hitRects.push({ id: editBtn.id, rect: editBtn });
  hitRects.push({ id: regenBtn.id, rect: regenBtn });

  return {
    phase,
    box,
    cx,
    bw,
    bh,
    toY,
    metaY,
    treeBounds,
    blessingRect,
    editBtn,
    regenBtn,
    hitRects,
  };
}

export function createScene() {
  let app = null;
  let time = 0;
  let dragId = null;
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
    return computeDetailLayout(app.box, cardState.phase, cardState.activeTab);
  }

  return {
    mount(hostApp) {
      app = hostApp;
      dragId = null;
      pressedId = null;
      sparkles.length = 0;
    },

    unmount() {
      dragId = null;
      pressedId = null;
      sparkles.length = 0;
      app = null;
    },

    onLayout() {
      dragId = null;
      pressedId = null;
    },

    cancelPress() {
      dragId = null;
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
          if (ly && ly.treeBounds) {
            const tx = ly.treeBounds.x + ly.treeBounds.w / 2;
            const ty = ly.treeBounds.y + ly.treeBounds.h * 0.45;
            for (let i = 0; i < 16; i++) {
              spawnSparkle(tx + (Math.random() - 0.5) * 180, ty + (Math.random() - 0.5) * 200, sel.palette);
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
        if (cardState.phase === 'tree' && dragId === e.pointerId && inside(p, ly.treeBounds)) {
          spawnSparkle(p.x, p.y, getSelection().palette);
          app.invalidate();
        }
        return;
      }

      if (type === 'pointerup' || type === 'pointercancel') {
        if (e.pointerId === dragId) dragId = null;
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
        ? (cardState.phase === 'tree' ? ly.treeBounds.y + ly.treeBounds.h * 0.45 : app.H * 0.42)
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
        ctx.font = '600 40px ' + font;
        ctx.fillText(sceneConfig.detailTitle, ly.cx, ly.titleY, ly.bw);
        ctx.restore();

        // 当前已选组合预览条
        const sr = ly.summaryRect;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        roundRect(ctx, sr.x, sr.y, sr.w, sr.h, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(' + pal.auraRgb + ', 0.45)';
        ctx.lineWidth = 1.6;
        roundRect(ctx, sr.x, sr.y, sr.w, sr.h, 18);
        ctx.stroke();

        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.arc(sr.x + 24, sr.y + sr.h / 2, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.font = '25px ' + font;
        const summary = 'To: ' + sel.name.label + ' · ' + pal.label + ' · ' + sel.greeting.compact;
        ctx.fillText(summary, sr.x + sr.w / 2 + 10, sr.y + sr.h / 2, sr.w - 48);
        ctx.restore();

        // 3 个步骤标签页（① 名字 / ② 配色 / ③ 祝福）
        for (let i = 0; i < ly.tabs.length; i++) {
          const tab = ly.tabs[i];
          const active = i === cardState.activeTab;
          drawPillButton(ctx, font, tab, tab.label, {
            radius: 22,
            pressed: pressedId === tab.id,
            fill: active ? 'rgba(' + pal.auraRgb + ', 0.28)' : 'rgba(255, 255, 255, 0.07)',
            stroke: active ? pal.primary : 'rgba(255, 255, 255, 0.16)',
            lineWidth: active ? 3 : 1.5,
            textColor: active ? '#ffffff' : 'rgba(255, 255, 255, 0.72)',
            fontSize: 30,
            bold: active,
          });
        }

        // 2×3 预设卡片网格
        for (let i = 0; i < ly.options.length; i++) {
          const rect = ly.options[i];
          const isSelected =
            (cardState.activeTab === 0 && i === cardState.nameIndex) ||
            (cardState.activeTab === 1 && i === cardState.paletteIndex) ||
            (cardState.activeTab === 2 && i === cardState.greetingIndex);
          const pad = pressedId === rect.id ? 3 : 0;
          const rx = rect.x + pad;
          const ry = rect.y + pad;
          const rw = rect.w - pad * 2;
          const rh = rect.h - pad * 2;

          ctx.save();
          if (isSelected) {
            ctx.fillStyle = 'rgba(' + pal.auraRgb + ', 0.18)';
            roundRect(ctx, rx - 3, ry - 3, rw + 6, rh + 6, 23);
            ctx.fill();
          }
          ctx.fillStyle = isSelected ? 'rgba(' + pal.auraRgb + ', 0.26)' : 'rgba(255, 255, 255, 0.08)';
          roundRect(ctx, rx, ry, rw, rh, 20);
          ctx.fill();
          ctx.strokeStyle = isSelected ? pal.primary : 'rgba(255, 255, 255, 0.18)';
          ctx.lineWidth = isSelected ? 3.2 : 1.6;
          roundRect(ctx, rx, ry, rw, rh, 20);
          ctx.stroke();

          if (cardState.activeTab === 0) {
            const item = NAMES[i];
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.font = '600 36px ' + font;
            ctx.fillText(item.label, rx + rw / 2, ry + rh * 0.40, rw - 24);
            ctx.fillStyle = isSelected ? pal.secondary : 'rgba(255, 255, 255, 0.62)';
            ctx.font = '24px ' + font;
            ctx.fillText(item.sub, rx + rw / 2, ry + rh * 0.72, rw - 24);
          } else if (cardState.activeTab === 1) {
            const item = PALETTES[i];
            const dotX = rx + 36;
            const dotY = ry + rh * 0.44;
            ctx.fillStyle = 'rgba(' + item.auraRgb + ', 0.35)';
            ctx.beginPath();
            ctx.arc(dotX, dotY, 20, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = item.primary;
            ctx.beginPath();
            ctx.arc(dotX, dotY, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = item.secondary;
            ctx.beginPath();
            ctx.arc(dotX + 5, dotY - 4, 4.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.font = '600 30px ' + font;
            ctx.fillText(item.label, rx + 68, ry + rh * 0.38, rw - 82);
            ctx.fillStyle = isSelected ? item.secondary : 'rgba(255, 255, 255, 0.64)';
            ctx.font = '22px ' + font;
            ctx.fillText(item.tag, rx + 68, ry + rh * 0.68, rw - 82);

            // 底部微型霓虹色带条
            ctx.fillStyle = item.primary;
            roundRect(ctx, rx + 20, ry + rh - 14, rw - 40, 5, 3);
            ctx.fill();
          } else {
            const item = GREETINGS[i];
            const lines = item.short.split('\n');
            drawMultilineText(
              ctx,
              font,
              lines,
              rx + rw / 2,
              ry + rh / 2,
              36,
              28,
              isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.88)',
              rw - 24
            );
          }

          if (isSelected) {
            drawStar4(ctx, rx + rw - 20, ry + 20, 8, pal.accent, 0.95);
          }
          ctx.restore();
        }

        // 卡片与底栏间的确定性提示小字
        if (ly.hintY && ly.hintY < ly.generateBtn.y - 16) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
          ctx.font = '24px ' + font;
          ctx.fillText('相同组合生成同一棵树 · 专属编号 ' + sel.code, ly.cx, ly.hintY, ly.bw);
          ctx.restore();
        }

        // 底部行动按钮
        if (ly.nextBtn) {
          drawPillButton(ctx, font, ly.generateBtn, '封存进信封', {
            radius: 26,
            pressed: pressedId === ly.generateBtn.id,
            fill: 'rgba(255, 255, 255, 0.12)',
            stroke: pal.primary,
            lineWidth: 2.5,
            textColor: '#ffffff',
            fontSize: 32,
            bold: true,
          });
          drawPillButton(ctx, font, ly.nextBtn, cardState.activeTab === 0 ? '下一步：选配色' : '下一步：选祝福', {
            radius: 26,
            pressed: pressedId === ly.nextBtn.id,
            glowColor: 'rgba(' + pal.auraRgb + ', 0.25)',
            fill: pal.primary,
            stroke: pal.accent,
            lineWidth: 2,
            textColor: '#0c0b14',
            fontSize: 30,
            bold: true,
          });
        } else {
          drawPillButton(ctx, font, ly.generateBtn, '封存进信封 · 生成圣诞树', {
            radius: 28,
            pressed: pressedId === ly.generateBtn.id,
            glowColor: 'rgba(' + pal.auraRgb + ', 0.30)',
            fill: pal.primary,
            stroke: pal.accent,
            lineWidth: 2.4,
            textColor: '#0c0b14',
            fontSize: 34,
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
        ctx.font = '600 42px ' + font;
        ctx.fillText(sceneConfig.envelopeTitle, ly.cx, ly.titleY, ly.bw);
        ctx.fillStyle = pal.secondary;
        ctx.font = '28px ' + font;
        ctx.fillText('To: ' + sel.name.label + ' · ' + pal.label + ' · ' + sel.code, ly.cx, ly.subY, ly.bw);
        ctx.restore();

        // 开封后半段逐渐显现圣诞树本体
        if (cardState.opening && cardState.openProgress > 0.38) {
          const reveal = (cardState.openProgress - 0.38) / 0.62;
          const previewBounds = {
            x: ly.box.left,
            y: ly.box.top + 96,
            w: ly.bw,
            h: Math.max(260, ly.backBtn.y - (ly.box.top + 116)),
          };
          drawChristmasTree(ctx, font, previewBounds, spec, time, {
            reveal,
            showWishTags: false,
          });
        }

        drawEnvelope(ctx, font, ly.envelope, sel, time, {
          pressed: pressedId === ly.envelope.id,
          openProgress: cardState.openProgress,
          caption: 'To: ' + sel.name.label,
          subCaption: cardState.opening ? '正在拆开信封…' : '点这里拆开信封',
        });

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
        ctx.font = '28px ' + font;
        ctx.fillText(
          cardState.opening ? '星光正在绽放…' : sceneConfig.envelopePrompt,
          ly.cx,
          ly.promptY,
          ly.bw
        );
        ctx.restore();

        if (!cardState.opening) {
          drawPillButton(ctx, font, ly.backBtn, '返回修改预设', {
            radius: 26,
            pressed: pressedId === ly.backBtn.id,
            fill: 'rgba(255, 255, 255, 0.10)',
            stroke: 'rgba(255, 255, 255, 0.28)',
            lineWidth: 2,
            textColor: '#ffffff',
            fontSize: 30,
          });
        }
        return;
      }

      // phase === 'tree'
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 40px ' + font;
      ctx.fillText('To: ' + sel.name.label, ly.cx, ly.toY, ly.bw);
      ctx.fillStyle = pal.secondary;
      ctx.font = '24px ' + font;
      ctx.fillText(pal.label + ' · 专属编号 ' + sel.code, ly.cx, ly.metaY, ly.bw);
      ctx.restore();

      // 程序化发光圣诞树
      drawChristmasTree(ctx, font, ly.treeBounds, spec, time, {
        reveal: 1,
        showWishTags: true,
      });

      // 点按/轻划树区撒出的许愿星屑
      for (let i = 0; i < sparkles.length; i++) {
        const sp = sparkles[i];
        const alpha = Math.max(0, 1 - sp.t / sp.dur);
        drawStar4(ctx, sp.x, sp.y, sp.size * (0.6 + 0.4 * alpha), sp.color, alpha);
      }

      // 祝福语毛玻璃卡条（直接绘制在画布中，非弹窗）
      const br = ly.blessingRect;
      ctx.save();
      ctx.fillStyle = 'rgba(12, 12, 24, 0.62)';
      roundRect(ctx, br.x, br.y, br.w, br.h, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + pal.auraRgb + ', 0.55)';
      ctx.lineWidth = 2;
      roundRect(ctx, br.x, br.y, br.w, br.h, 22);
      ctx.stroke();
      const lines = splitGreetingLines('「' + sel.greeting.full + '」', 15);
      drawMultilineText(ctx, font, lines, br.x + br.w / 2, br.y + br.h / 2, 34, 27, '#ffffff', br.w - 32);
      ctx.restore();

      // 底部操作按钮：修改预设 / 再生成一棵
      drawPillButton(ctx, font, ly.editBtn, '修改预设', {
        radius: 26,
        pressed: pressedId === ly.editBtn.id,
        fill: 'rgba(255, 255, 255, 0.12)',
        stroke: 'rgba(255, 255, 255, 0.30)',
        lineWidth: 2,
        textColor: '#ffffff',
        fontSize: 32,
      });
      drawPillButton(ctx, font, ly.regenBtn, '再生成一棵', {
        radius: 26,
        pressed: pressedId === ly.regenBtn.id,
        glowColor: 'rgba(' + pal.auraRgb + ', 0.28)',
        fill: pal.primary,
        stroke: pal.accent,
        lineWidth: 2.2,
        textColor: '#0c0b14',
        fontSize: 32,
        bold: true,
      });
    },
  };
}
