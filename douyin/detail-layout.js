// 详情三态共用 CSS 像素区域。只在输入边界与宿主的 2 倍设计单位互转。
import {
  NAMES,
  BLESSING_GROUPS,
  GREETING_PAGE_SIZE,
  CARD_FONTS,
  cardState,
  getGreetingsByGroup,
} from './card-data.js';
import { centerSafeBox } from './ui-kit.js';

// 复用与 Feed 相同的 centerSafeBox 物理中轴居中规则：
// 详情页三态构图区域始终对齐物理画布宽度 / 2，右侧避让区只做对称缩宽，绝不偏移中轴。
export function detailArea(box, canvasWidth) {
  const fallbackW =
    typeof window !== 'undefined' && Number.isFinite(window.innerWidth) && window.innerWidth > 0
      ? 2 * window.innerWidth
      : 780;
  const designW =
    Number.isFinite(canvasWidth) && canvasWidth > 0
      ? canvasWidth
      : Number.isFinite(box?.canvasWidth) && box.canvasWidth > 0
        ? box.canvasWidth
        : fallbackW;
  const centered = centerSafeBox(box, designW);
  const left = Math.ceil(centered.left / 2);
  const right = Math.floor(centered.right / 2);
  const y = Math.ceil(centered.top / 2);
  const h = Math.floor(centered.bottom / 2) - y;
  const screenCxCss = designW / 4;
  const maxHalfCss = Math.min(screenCxCss - left, right - screenCxCss);
  const symW = maxHalfCss > 0 ? Math.floor(maxHalfCss * 2) : right - left;
  // 与 shared/card-layout 的宽屏舞台一致。
  const w = symW / h > 0.65 ? Math.round(h * 0.54) : symW;
  const rawX =
    maxHalfCss > 0 ? Math.round(screenCxCss - w / 2) : left + Math.round((right - left - w) / 2);
  const x = Math.max(left, Math.min(rawX, right - w));
  return { x, y, w, h };
}

export function computeDetailLayout(box, phase, opts = {}) {
  const area = detailArea(box, opts.canvasWidth);
  const controls = [],
    hitRects = [];
  const { w, h } = area;
  const cx = w / 2;
  function control(id, x, y, w, h, value) {
    const item = { id, x, y, w, h, value };
    controls.push(item);
    return item;
  }
  let contentHeight = h;
  const sections = {};
  const result = { area, controls, hitRects, sections, cx };
  if (phase !== 'select') {
    const pad = Math.min(16, w * 0.04);
    const btnW = Math.min(104, cx - pad - 2);
    if (phase === 'tree') {
      const cleanMode = Boolean(opts.cleanMode);
      result.cleanMode = cleanMode;
      const hintY = h - 42;
      result.cleanHint = {
        text: '截屏保存到相册 · 右上角可分享给好友',
        x: pad,
        y: hintY - 12,
        w: w - pad * 2,
        h: 24,
        cx,
        cy: hintY,
      };
      if (!cleanMode) {
        result.editBtn = control('edit', pad, 12, btnW, 44);
        result.closeEnvBtn = control('close', w - pad - btnW, 12, btnW, 44);
        const saveW = Math.min(200, w - pad * 2);
        const saveH = 46;
        result.saveBtn = control('save', cx - saveW / 2, h - 98, saveW, saveH);
        const shareY = h - 24;
        result.shareHint = {
          text: '右上角 ··· 可把作品分享给好友',
          x: pad,
          y: shareY - 11,
          w: w - pad * 2,
          h: 22,
          cx,
          cy: shareY,
        };
      }
    } else {
      result.editBtn = control('edit', pad, 12, btnW, 44);
      const ew = Math.min(326, w - Math.min(44, w * 0.12), ((h - 195) * 326) / 242);
      const eh = (ew * 242) / 326;
      result.envelope = control('open', cx - ew / 2, h / 2 + 22 - eh / 2, ew, eh);
    }
  } else {
    const pad = Math.min(16, Math.max(6, (w - 310) / 5));
    const panel = Math.min(w - 2 * pad, 420);
    const width = panel - 2 * Math.min(19, Math.max(7, (w - 285) / 4));
    const x = cx - width / 2;
    let y = 18;
    const row = (id, height = 46) => control(id, x, y, width, height);
    function grid(id, items, cols, height = 46, gap = 8) {
      const count = Math.max(1, Math.min(cols, Math.floor((width + gap) / (44 + gap))));
      const cell = (width - (count - 1) * gap) / count;
      items.forEach((item, i) =>
        control(
          id,
          x + (i % count) * (cell + gap),
          y + Math.floor(i / count) * (height + gap),
          cell,
          height,
          item,
        ),
      );
      y += Math.ceil(items.length / count) * (height + gap);
    }
    function section(id, start) {
      sections[id] = { x, y: start, w: width, h: y - start };
    }
    sections.header = { x: cx - panel / 2, y, w: panel, h: 197.625 };
    y += sections.header.h + 18;
    result.panel = { x: cx - panel / 2, y, w: panel };
    y += 21;
    let start = y;
    y += 32;
    result.nameDisplay = { x, y, w: width, h: 47.1875 };
    y += 47.1875;
    y += 8;
    const gridStartY = y;
    const rowH = 44;
    const colGap = width >= 300 ? 5 : 4;
    const intraRowGap = 5;
    const groupRowGap = 10;
    const inlineGroupGap = width >= 300 ? 14 : 12;
    const maxCols = Math.max(1, Math.floor((width + colGap) / (44 + colGap)));
    const chips = [];
    const dividers = [];
    const rows = [];

    function indicesOf(groupId) {
      const list = [];
      for (let i = 0; i < NAMES.length; i++) {
        if (NAMES[i].group === groupId) list.push(i);
      }
      return list;
    }

    function addUniformRow(indices) {
      const cellW = (width - (indices.length - 1) * colGap) / indices.length;
      const rowItems = [];
      const rowIdx = rows.length;
      for (let col = 0; col < indices.length; col++) {
        const idx = indices[col];
        const cx = x + col * (cellW + colGap);
        const ctrl = control('title', cx, y, cellW, rowH, idx);
        const entry = NAMES[idx];
        const info = {
          index: idx,
          id: entry.id,
          label: entry.label,
          group: entry.group,
          row: rowIdx,
          col,
          x: cx,
          y,
          w: cellW,
          h: rowH,
          control: ctrl,
        };
        chips.push(info);
        rowItems.push(info);
      }
      rows.push(rowItems);
      y += rowH;
    }

    function addGroupBand(indices, preferredCols) {
      const cols = Math.min(preferredCols, maxCols);
      const rowCount = Math.ceil(indices.length / cols);
      const perRow = Math.ceil(indices.length / rowCount);
      for (let offset = 0; offset < indices.length; offset += perRow) {
        if (offset > 0) y += intraRowGap;
        addUniformRow(indices.slice(offset, offset + perRow));
      }
    }

    function addHorizontalDivider(beforeGroup) {
      dividers.push({
        orientation: 'h',
        x: x + 6,
        y: y + groupRowGap / 2,
        w: width - 12,
        beforeGroup,
      });
      y += groupRowGap;
    }

    // 5 个分组：伴侣(6) / 家人(8) / 男生朋友(4) / 女生朋友(3) + 通用(TA 1)
    addGroupBand(indicesOf('partner'), 6);
    addHorizontalDivider('family');
    addGroupBand(indicesOf('family'), 4);
    addHorizontalDivider('male_friend');
    addGroupBand(indicesOf('male_friend'), 4);
    addHorizontalDivider('female_friend');

    const femaleIndices = indicesOf('female_friend');
    const generalIndices = indicesOf('general');
    const combined = [...femaleIndices, ...generalIndices];
    const combinedCellW = (width - (combined.length - 2) * colGap - inlineGroupGap) / combined.length;
    if (combinedCellW >= 44) {
      const rowItems = [];
      const rowIdx = rows.length;
      let cursorX = x;
      for (let col = 0; col < combined.length; col++) {
        if (col === femaleIndices.length) {
          dividers.push({
            orientation: 'v',
            x: cursorX + inlineGroupGap / 2,
            y: y + 10,
            h: rowH - 20,
            beforeGroup: 'general',
          });
          cursorX += inlineGroupGap;
        } else if (col > 0) {
          cursorX += colGap;
        }
        const idx = combined[col];
        const ctrl = control('title', cursorX, y, combinedCellW, rowH, idx);
        const entry = NAMES[idx];
        const info = {
          index: idx,
          id: entry.id,
          label: entry.label,
          group: entry.group,
          row: rowIdx,
          col,
          x: cursorX,
          y,
          w: combinedCellW,
          h: rowH,
          control: ctrl,
        };
        chips.push(info);
        rowItems.push(info);
        cursorX += combinedCellW;
      }
      rows.push(rowItems);
      y += rowH;
    } else {
      addGroupBand(femaleIndices, 3);
      addHorizontalDivider('general');
      addGroupBand(generalIndices, 1);
    }

    result.titleGrid = {
      x,
      y: gridStartY,
      w: width,
      h: y - gridStartY,
      rowCount: rows.length,
      rows,
      chips,
      dividers,
    };
    section('name', start);

    start = y += 16;
    y += 32;
    grid('palette', [0, 1, 2, 3, 4, 'random'], 3);
    result.customColorBtn = row('custom');
    y += 46;
    result.sliders = null;
    if (opts.customColorOpen) {
      y += 44;
      row('cyan', 44);
      y += 52;
      result.sliders = ['H', 'S', 'L'].map((channel) => {
        const slider = control('slider', x, y, width, 56, channel);
        slider.track = { x: x + 10, y: y + 33, w: width - 20, h: 10 };
        y += 56;
        return slider;
      });
    }
    section('palette', start);

    start = y += 16;
    y += 32;
    grid(
      'font',
      CARD_FONTS.map((_, i) => i),
      3,
      48,
    );
    row('randomFont', 44);
    y += 52;
    result.preview = { x, y, w: width, h: 44 };
    y += 44;
    section('font', start);

    start = y += 16;
    control('inspire', x + width - 66, y, 66, 44);
    y += 52;
    row('blessing', 74);
    y += 74;
    if (opts.blessingOpen) {
      const group = opts.greetingGroup || cardState.greetingGroup;
      const offset = (opts.greetingPage ?? cardState.greetingPage) * GREETING_PAGE_SIZE;
      y += 8;
      grid(
        'group',
        BLESSING_GROUPS.map((g) => g.id),
        5,
        44,
        4,
      );
      grid(
        'wish',
        getGreetingsByGroup(group)
          .slice(offset, offset + GREETING_PAGE_SIZE)
          .map((item) => item.globalIndex),
        1,
        44,
        4,
      );
      grid('pager', ['上一页', '收起', '下一页'], 3, 44, 4);
      y -= 4;
    }
    section('blessing', start);
    y += 18;
    result.generateBtn = row('generate', 52);
    sections.generate = result.generateBtn;
    result.panel.h = y + 52 + 21 - result.panel.y;
    contentHeight = result.panel.y + result.panel.h + 28;
  }
  result.maxScroll = Math.max(0, contentHeight - h);
  result.scroll = Math.min(result.maxScroll, Math.max(0, opts.scroll || 0));
  for (const item of controls) {
    const top = Math.max(0, item.y - result.scroll);
    const bottom = Math.min(h, item.y + item.h - result.scroll);
    if (bottom - top < 44) continue;
    hitRects.push({
      id: item.id,
      item,
      rect: {
        x: 2 * (area.x + item.x),
        y: 2 * (area.y + top),
        w: item.w * 2,
        h: (bottom - top) * 2,
      },
    });
  }
  return result;
}
