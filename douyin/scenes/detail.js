// 详情只有一张可滚动的表单。各选择器在原字段下展开，共用绘制与点按几何。
import {
  cardState as state,
  getSelection,
  getCurrentTreeSpec,
  selectName,
  selectComposedName,
  appendNameChar,
  selectPalette,
  setCustomColorHex,
  toggleCustomColorOpen,
  setCustomColorHsl,
  selectFont,
  selectGreeting,
  selectGreetingGroup,
  nextGreetingPage,
  prevGreetingPage,
  pickRandomGreeting,
  generateCard,
  startOpenEnvelope,
  closeEnvelope,
  resetToSelect,
  UNWRAP_DURATION,
  OPEN_DURATION,
  advanceOpenAnimation,
} from '../card-data.js';
import { inside } from '../ui-kit.js';
import { showSky, showCard, burst } from '../stage.js';
import { showEnvelope } from '../envelope-frames.js';
import { computeDetailLayout, findTitleChipAt } from '../detail-layout.js';
import { paintForm, paintNavigation } from '../detail-paint.js';
export { computeDetailLayout };

let config = {
  envelopeTitle: '你收到一封藏着圣诞树的星光来信',
  envelopePrompt: '轻触信封，拆开属于你的圣诞树',
};

export async function prepareScene() {
  try {
    const response = await fetch('detail/assets/card-config.json');
    if (response.ok) config = { ...config, ...(await response.json()) };
  } catch (err) {
    console.warn('[detail] 读取详情配置失败，使用内置默认值', err);
  }
}

export const CLEAN_FADE_DURATION = 0.22;

export function createScene() {
  let app, press, form, cacheKey;
  let time = 0;
  const ui = {
    scroll: 0,
    chipScroll: 0,
    nameOpen: false,
    blessingOpen: false,
    draft: '',
    replace: true,
    cleanMode: false,
    chromeAlpha: 1,
  };

  function layout() {
    const ly = computeDetailLayout(app.box, state.phase, {
      ...ui,
      cleanMode: state.phase === 'tree' && ui.cleanMode,
      customColorOpen: state.customColorOpen,
    });
    ui.scroll = ly.scroll;
    if (ly.titleRail) ui.chipScroll = ly.titleRail.scroll;
    return ly;
  }

  function scrollBy(delta) {
    if (state.phase !== 'select' || !app.box) return;
    ui.scroll = Math.max(0, Math.min(layout().maxScroll, ui.scroll + delta));
    app.invalidate();
  }

  function scrollChipsBy(delta) {
    if (state.phase !== 'select' || !app.box) return;
    const rail = layout().titleRail;
    if (!rail) return;
    ui.chipScroll = Math.max(0, Math.min(rail.maxScroll, ui.chipScroll + delta));
    app.invalidate();
  }

  function reveal(section) {
    const ly = layout();
    const r = ly.sections[section];
    const top = r.y - 8;
    ui.scroll = Math.min(
      ly.maxScroll,
      Math.max(0, Math.min(top, Math.max(ui.scroll, r.y + r.h + 12 - ly.area.h))),
    );
  }

  function editDraft(value) {
    ui.draft = value;
    ui.replace = false;
    selectComposedName(value);
  }

  function activate({ id, value }) {
    switch (id) {
      case 'name':
        ui.nameOpen = !ui.nameOpen;
        ui.draft = getSelection().name.label;
        ui.replace = true;
        reveal('name');
        break;
      case 'title':
        selectName(value);
        ui.draft = getSelection().name.label;
        ui.replace = true;
        break;
      case 'letter':
        if (value !== '·' || ui.draft.length === 1)
          editDraft(appendNameChar(ui.replace && value !== '·' ? '' : ui.draft, value));
        break;
      case 'nameAction':
        if (value === '完成') {
          if (selectComposedName(ui.draft)) ui.nameOpen = false;
        } else editDraft(value === '清空' ? '' : ui.draft.slice(0, -1));
        break;
      case 'palette':
        toggleCustomColorOpen(false);
        if (value === 'random') {
          selectPalette(0);
          state.randomPalette = true;
        } else selectPalette(value);
        break;
      case 'custom':
        toggleCustomColorOpen();
        reveal('palette');
        break;
      case 'cyan':
        setCustomColorHex('#4ceaea');
        break;
      case 'font':
        selectFont(value);
        break;
      case 'randomFont':
        state.randomFont = true;
        break;
      case 'blessing':
        ui.blessingOpen = !ui.blessingOpen;
        reveal('blessing');
        break;
      case 'group':
        selectGreetingGroup(value);
        break;
      case 'wish':
        selectGreeting(value);
        break;
      case 'pager':
        if (value === '上一页') prevGreetingPage();
        else if (value === '下一页') nextGreetingPage();
        else ui.blessingOpen = false;
        break;
      case 'inspire':
        pickRandomGreeting();
        break;
      case 'generate':
        if (ui.nameOpen && !selectComposedName(ui.draft)) {
          reveal('name');
          return;
        }
        ui.nameOpen = ui.blessingOpen = ui.cleanMode = false;
        ui.chromeAlpha = 1;
        toggleCustomColorOpen(false);
        generateCard();
        break;
      case 'open':
        if (startOpenEnvelope()) burst(app, { x: app.W / 2, y: app.H / 2 });
        break;
      case 'save':
        ui.cleanMode = true;
        break;
      case 'close':
        ui.cleanMode = false;
        ui.chromeAlpha = 1;
        closeEnvelope();
        break;
      case 'edit':
        ui.cleanMode = false;
        ui.chromeAlpha = 1;
        resetToSelect();
        ui.scroll = 0;
        break;
    }
    app.store.syncSelection();
    app.vibrate();
  }

  function adjust(item, x) {
    const ratio = Math.max(0, Math.min(1, (x - item.track.x) / item.track.w));
    const channel = item.value;
    setCustomColorHsl(
      ...['H', 'S', 'L'].map((k) => (k === channel ? ratio * (k === 'H' ? 359 : 100) : state['custom' + k])),
    );
    app.invalidate();
  }

  function onPointer(type, p, e) {
    if (!app.box || state.opening) return;
    const ly = layout();
    const x = p.x / 2 - ly.area.x;
    if (type === 'pointerdown') {
      if (press || !inside({ x, y: p.y / 2 - ly.area.y }, { ...ly.area, x: 0, y: 0 })) return;
      const hit = ly.hitRects.find((hit) => inside(p, hit.rect));
      press = {
        id: e.pointerId,
        start: p,
        scroll: ly.scroll,
        chipScroll: ly.titleRail ? ly.titleRail.scroll : 0,
        hit,
        cleanExit: state.phase === 'tree' && ui.cleanMode,
      };
      return;
    }
    if (!press || press.id !== e.pointerId) return;
    if (type === 'pointercancel') {
      press = null;
      return;
    }
    const { hit, start } = press;
    const dx = p.x - start.x,
      dy = p.y - start.y;
    const slider = hit?.id === 'slider';
    const rail = hit?.id === 'titleRail';
    if (!press.mode && Math.max(Math.abs(dx), Math.abs(dy)) > 10) {
      if (slider && Math.abs(dx) > Math.abs(dy)) press.mode = 'slider';
      else if (rail && Math.abs(dx) >= Math.abs(dy)) press.mode = 'chipScroll';
      else press.mode = 'scroll';
    }
    if (press.mode === 'scroll') scrollBy(press.scroll - dy / 2 - ui.scroll);
    else if (press.mode === 'chipScroll') scrollChipsBy(press.chipScroll - dx / 2 - ui.chipScroll);
    else if (press.mode === 'slider') adjust(hit.item, x);
    if (type === 'pointerup') {
      if (!press.mode && press.cleanExit) {
        ui.cleanMode = false;
        app.vibrate();
        app.invalidate();
      } else if (!press.mode && hit && inside(p, hit.rect)) {
        if (slider) adjust(hit.item, x);
        else if (rail) {
          const chip = findTitleChipAt(ly.titleRail, x);
          if (chip) activate({ id: 'title', value: chip.index });
        } else activate(hit.item);
      }
      if (slider && press.mode !== 'scroll') app.store.syncSelection();
      press = null;
    }
  }

  function drawForm(ctx, ly, sel) {
    const { w, h } = ly.area;
    const key = [
      w,
      h,
      app.dpr,
      app.fontVersion,
      ly.scroll,
      ly.titleRail ? ly.titleRail.scroll : 0,
      ui.nameOpen,
      ui.draft,
      ui.replace,
      ui.blessingOpen,
      sel.name.id,
      sel.palette.id,
      sel.font.id,
      sel.greeting.id,
      state.customColorOpen,
      state.customH,
      state.customS,
      state.customL,
      state.customHex,
      state.randomPalette,
      state.randomFont,
      state.greetingGroup,
      state.greetingPage,
    ].join('/');
    if (!form) form = document.createElement('canvas');
    if (key !== cacheKey) {
      const g = form.getContext('2d');
      const dw = Math.round(w * app.dpr),
        dh = Math.round(h * app.dpr);
      if (form.width !== dw) form.width = dw;
      if (form.height !== dh) form.height = dh;
      g.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.save();
      g.translate(0, -ly.scroll);
      paintForm(g, ly, sel, ui, app.font, app.dpr);
      g.restore();
      cacheKey = key;
    }
    ctx.drawImage(form, 0, 0, w, h);
  }

  return {
    mount(host) {
      app = host;
    },
    unmount() {
      ui.cleanMode = false;
      ui.chromeAlpha = 1;
      press = form = cacheKey = app = null;
    },
    onLayout() {
      press = null;
    },
    cancelPress() {
      press = null;
    },
    scrollBy,
    scrollChipsBy,
    onPointer,
    layout,
    update(dt) {
      time += dt;
      advanceOpenAnimation(dt);
      if (state.phase !== 'tree') {
        ui.cleanMode = false;
        ui.chromeAlpha = 1;
      } else {
        const target = ui.cleanMode ? 0 : 1;
        if (ui.chromeAlpha !== target) {
          const step = dt / CLEAN_FADE_DURATION;
          ui.chromeAlpha = ui.chromeAlpha < target
            ? Math.min(target, ui.chromeAlpha + step)
            : Math.max(target, ui.chromeAlpha - step);
        }
      }
      return true;
    },
    render(ctx) {
      const sel = getSelection();
      showSky(ctx, app, sel.palette, time);
      if (!app.box) return;
      const ly = layout();
      const { x, y } = ly.area;
      ctx.save();
      ctx.setTransform(app.dpr, 0, 0, app.dpr, x * app.dpr, y * app.dpr);
      if (state.phase === 'select') drawForm(ctx, ly, sel);
      else {
        const elapsed = state.openProgress * OPEN_DURATION;
        if (state.phase === 'tree' || elapsed >= UNWRAP_DURATION) {
          const t =
            state.phase === 'tree' ? 1 : (elapsed - UNWRAP_DURATION) / (OPEN_DURATION - UNWRAP_DURATION);
          showCard(ctx, app, getCurrentTreeSpec(), ly.area, 1 - (1 - t) ** 3);
        }
        if (ly.envelope && elapsed < 0.96)
          showEnvelope(ctx, ly.envelope, sel, elapsed, press?.hit?.id === 'open');
        if (!state.opening) {
          const isTree = state.phase === 'tree';
          const chromeLy =
            isTree && ui.cleanMode && ui.chromeAlpha > 0.005
              ? computeDetailLayout(app.box, 'tree', { ...ui, cleanMode: false })
              : ly;
          paintNavigation(ctx, ly, sel, app.font, config, {
            chromeAlpha: isTree ? ui.chromeAlpha : 1,
            chromeControls: chromeLy.controls,
            shareHint: chromeLy.shareHint,
          });
        }
      }
      ctx.restore();
    },
  };
}
