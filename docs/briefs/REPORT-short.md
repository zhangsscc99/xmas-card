# 交付报告 · 短祝福（≤16字）+ 文字零压树 + 定制颜色折叠修复（feat/short）

## 1. 交付概览

本轮在 `~/xmas-card-short`（分支 `feat/short`，基于 `feat/polish`）完成以下三项核心交付，并保留 `feat/polish` 已完成的 94% 原比例居中树、9 款字体、自定取色板与缎面蝴蝶结丝带信封：

1. **短祝福语上限（≤16 字）与优雅短灵感库**（[`web/assets/url-state.js`](../../web/assets/url-state.js)、[`web/assets/palettes.js`](../../web/assets/palettes.js)、[`web/index.html`](../../web/index.html)、[`web/assets/app.js`](../../web/assets/app.js)、[`web/assets/styles.css`](../../web/assets/styles.css)）：
   - 祝福语上限由 `40` 字统一下调至 **`MAX_BLESSING_LEN = 16`**（同步覆盖 `textarea[maxlength="16"]`、计数器 `0/16`、URL 编解码 `clampText`、`localStorage` 草稿恢复及提交校验）；
   - 输入/粘贴超长（如 41 字）时自动截断至前 16 字，并在表单画面内展示轻提示 `#blessing-hint`（「祝福语上限 16 字，超长部分已自动截断以避让圣诞树」），**不使用浏览器弹窗**；
   - 6 条内置默认祝福灵感全部精炼为 **9–11 字（≤14 字）**：`圣诞快乐，岁岁常安`、`星光常伴，万事胜意`、`平安喜乐，不止今夜`、`冬夜温暖，所念皆如愿`、`星河璀璨，岁岁无忧`、`愿你冬日晴朗，万事顺意`；
   - 旧分享链接携带 40 字长祝福时由 `parseCardFromSearch` 安全降级截断至 16 字正常渲染，零报错、零重叠。

2. **文字绝不遮挡圣诞树 · 逐行树体轮廓扫描避让（零暗化蒙版）**（[`web/assets/vertical-layout.js`](../../web/assets/vertical-layout.js)、[`web/assets/tree-renderer.js`](../../web/assets/tree-renderer.js)）：
   - **完全移除覆盖在树体上的暗化蒙版**（不再使用 `drawTextReadabilityScrim`），树体保持 **94.0%（实屏）/ 93.5%（成图）原比例、0.00% 居中偏差** 完整发光呈现；
   - 新增逐行透明画布轮廓扫描 `scanTreeLeftContour`（以极保守阈值 `alpha > 6` 扫描每一行最左树体像素边界）与逐像素包围盒检测 `measureTreePixelsInBox`（严格阈值 `a > 12 && r+g+b > 30`）；
   - 同时将树体大气光晕改为紧贴圆锥轮廓的 4 阶锥形光层（`auraTiers`），收紧外围星屑（`spread ∈ [0.88, 1.18]`），并在成图背景中抑制落入文字区的大光斑，使树冠左上方夜空保持纯粹深邃；
   - 在 `390×844` 实屏、`1080×1920` 实屏与 `1080×1920` 导出成图下，**文字包围盒（含 DOM 容器）内来自树体的发光像素数实测均为 `0`**（阈值 0，无需动用 ≤0.05% 抗锯齿宽容度）。

3. **定制颜色面板折叠切换 Bug 修复（1.5 节）**（[`web/assets/app.js`](../../web/assets/app.js)、[`web/e2e/xmas-card.spec.mjs`](../../web/e2e/xmas-card.spec.mjs)）：
   - 引入显式开关状态 `isCustomPanelOpen`，点击 `#btn-custom-color` 时在展开/收起之间自由切换：
     - **首次点击（展开）**：`#custom-color-panel` 可见、`aria-expanded="true"`、`aria-checked="true"`；
     - **再次点击（收起）**：`#custom-color-panel` 设置 `hidden`（配合 `[hidden] { display: none !important; }` 彻底移出文档流，表单下方 `#font-grid` 纵坐标误差 `≤ 1px`，无任何空白占位）、`aria-expanded="false"`、`aria-checked="true"` 保持激活、按钮上的 HEX 预览与整页已调定制色保持不变；
     - **第三次点击（再展开）**：面板重新显示，上次调好的 `H/S/L` 滑条值、`HEX` 与 `RGB` 读数完整保留；折叠状态下直接提交同样以定制色 `?c=custom-xxxxxx` 编码分享链接。

---

## 2. 竖排短祝福排版策略说明

| 排版维度 | 设计策略与计算规则（基准 `scale = stageW / 390`） |
| --- | --- |
| **列序与相对位置** | 默认传统竖排 `rtl`：`To 名字` 位于**最靠树侧**（右列），祝福语位于其左侧；同步支持现代竖排 `ltr` 变体。 |
| **列数选择（1–2 列）** | 祝福语 `≤ 10` 字固定单列（与 `To 名字` 构成双列对联）；`11–16` 字并行求解 `1` 列与 `2` 列方案，基于逐行扫描到的树轮廓 `minContourX` 二分搜索各自最大可行字号，择优取更高可读性方案（`16+16` 极限下 `1` 列字号更高且轮廓净距更充裕，自动选单列）。 |
| **字号与自适应缩放** | 基准字号（`k = 1.0`）：单列祝福时名字 `24.0 × scale`（`390px` 下 `24.0px` / `1080px` 下 `66.5px`）、祝福 `19.2 × scale`（`19.2px` / `53.2px`）；双列祝福时名字 `22.0 × scale`、祝福 `17.8 × scale`。遇长名字（如 16 字）或宽树冠时，二分搜索 `k ∈ [0.28, 1.0]` 自动缩字号贴合左侧空白区，绝不压树。 |
| **列距与起笔高度** | 主列距 `mainGap = max(5·scale, 12·scale·k)`，祝福子列距 `subGap = max(3.5·scale, 6.5·scale·k)`；起始高度 `textTop = 84px`（`390×844`）/ `224px`（`1080×1920`），祝福列相对名字列错落起笔 `blessStepDown`（常规 `24·scale·k`，长名字收紧至 `10·scale·k`）；极短文案在轮廓仍满足 `contourSafetyGap`（实屏 `8.5px` / 成图 `22px`）的前提下温和下移最多 `28·scale` 以居中平衡视觉。 |

---

## 3. 两张对照样张与逐像素零重叠实测数据

由 [`scripts/make-short-samples.mjs`](../../scripts/make-short-samples.mjs) 通过真实 `web/` 渲染与导出引擎生成（可随时运行 `node scripts/make-short-samples.mjs` 复现）：

1. **对照样张 1 · 短祝福默认（`To 林晚` · `圣诞快乐，岁岁常安`，龙藏手写 + 粉晶星尘）**：[`docs/short-sample-default.png`](../short-sample-default.png)
2. **对照样张 2 · 16 字名字 + 16 字祝福极限（`慕容星晚欧阳清浅冬日星光使者25` · `愿你在漫长冬夜里被温暖与爱意围绕`，悠哉手写 + 香槟鎏金）**：[`docs/short-sample-extreme.png`](../short-sample-extreme.png)

| 样张与视口 | 树包围盒尺寸（占宽 / 居中偏差） | **文字包围盒内树发光像素数** | 文字右缘→树轮廓水平净距 | 树发光像素占比 / 文字区面积占比 | 实测字号（名 / 祝）与列数 | 逐字最低对比度 |
| --- | :---: | :---: | ---: | :---: | :---: | :---: |
| **样张 1 默认 · 实屏 `390×844`** | `367×541 px`（**94.0%** / `0.00%`） | **`0` / 67,080 px（0.00%）** | **+34.55 px** | `27.4%` / `5.0%` | `24.0 px` / `19.2 px`（1 列祝福） | **15.18 : 1** |
| **样张 1 默认 · 成图 `1080×1920`** | `1010×1480 px`（**93.5%** / `0.00%`） | **`0` / 128,520 px（0.00%）** | **+43.40 px** | `32.6%` / `6.1%` | `66.5 px` / `53.2 px`（1 列祝福） | —（零蒙版纯夜空） |
| **样张 2 极限 16+16 · 实屏 `390×844`** | `367×548 px`（**94.0%** / `0.00%`） | **`0` / 79,929 px（0.00%）** | **+20.50 px** | `27.7%` / `6.0%` | `19.8 px` / `15.8 px`（1 列祝福） | **14.87 : 1** |
| **样张 2 极限 16+16 · 成图 `1080×1920`** | `1010×1495 px`（**93.5%** / `0.00%`） | **`0` / 117,260 px（0.00%）** | **+35.78 px** | `33.0%` / `5.6%` | `47.8 px` / `38.3 px`（1 列祝福） | —（零蒙版纯夜空） |

---

## 4. 机器验收结果（`npx playwright test --repeat-each=3`，默认 workers）

执行命令：`cd web && npx playwright test --repeat-each=3`（使用仓库默认配置 `workers: 1`、`retries: 0`）。

| 验收项 | 规格要求 | 3 轮连跑实测结果（15/15 全绿） | 结论 |
| --- | --- | --- | :---: |
| 默认命令 3 连跑稳定性 | `npx playwright test --repeat-each=3` 稳定全绿 | **15 passed (5.0m)**，零失败、零重试 | PASS |
| 文字包围盒 ∩ 树发光像素 | 实屏 + 成图均为 `0`（含 16+16 极限） | 常规实屏 `0`（净距 `+33.74~35.44px`）/ 成图 `0`（净距 `+36.82~45.04px`）；16+16 实屏 `0`（`+20.50px`）/ 成图 `0`（`+35.78px`）/ `1080×1920` 实屏 `0`（`+28.23px`） | PASS |
| 祝福语 41 字截断 & 旧长链降级 | 41 字→16 字、画面内提示无弹窗、分享往返一致 | 41 字输入自动截断为 16 字、`#blessing-count="16/16"`、`#blessing-hint` 可见、`dialogTriggered=false`、链接往返与渲染文本完全一致；旧 40 字链接安全降级零重叠 | PASS |
| 定制颜色三段式切换（1.5 节） | 展开可见 → 再点收起且 `aria-expanded=false` 无占位 → 再展开保留 HEX/RGB/HSL | 3/3 轮全部通过：收起后 `hidden` 生效、`aria-expanded=false`、`aria-checked=true`、`#font-grid` 复位误差 `≤ 1px`、再展开 `#38CDDF` / `RGB(56, 205, 223)` / `H=188 S=86 L=58` 完整保留 | PASS |
| 原有核心验收全部保留 | 9 字体 hash 唯一、定制色同链同 hash、6 预设、拆信 ≤2.5s、首屏 <1.2MB、零错零外链、`/xmas/` MIME 与 404 | 9/9 字体 hash 两两互异且 3 轮完全一致；定制色同链同 hash 且 H/S/L 4/4 互异；5 预设 + 随机完好；拆信 `1360–1395ms ≤ 2500ms`；首屏 `558,513 B（545.4 KB < 1.2 MB）`；`console.error = 0`；零外链；`/xmas/` 200/MIME 与 404 正常 | PASS |

### 原始实测日志摘要

```text
$ cd web && npx playwright test --repeat-each=3
Running 15 tests using 1 worker

[METRICS-MAIN] firstLoadBytes=558513 openDurationMs=1385 treeBox=367x549 treeWidthRatio=94.0% centerOffset=0.00% liveOverlapPx=0 liveGapPx=33.74 liveTreeLit=27.9% liveTextArea=5.0% posterOverlapPx=0 posterGapPx=42.74 posterTreeLit=33.1% posterTextArea=6.1% minGlyphContrast=15.18:1(p90=15.18:1) posterBytes=2915530 posterRibbonLit=51.1% consoleErrors=0
  ✓   1 首屏排版、懒加载(<1.2MB)、蝴蝶结信封拆信(<=2.5s)、94%居中树与逐字对比度、1080x1920成图丝带 (2.9s)
[METRICS-CUSTOM] sameHash=695bf29ef458==695bf29ef458 hslDistinct=4/4 extremes=[纯黄#ffff00(bgLum=0.011,textCR=16.13,accentCR=14.88,glyphMin=11.94/11.94); 纯蓝#0000ff(bgLum=0.0034,textCR=17.67,accentCR=9.88,glyphMin=12.4/12.4); 近黑#050505(bgLum=0.004,textCR=17.68,accentCR=9.58,glyphMin=11.94/11.94); 近白#fafafa(bgLum=0.0092,textCR=16.25,accentCR=8.87,glyphMin=12.77/12.77)] invalidFallback=6/6->rose
  ✓   2 定制调色板：三段式开→关→再开保色、HSL/HEX实时预览、同链接同hash、改H/S/L异hash、极端色对比度与非法值回退 (35.4s)
[METRICS-HASH] presetsUnique=5/5 base=c67a7c8a2097 posterRtl=c8d15bb5ab47 posterLtr=53fc5ea0fa46
  ✓   3 分享链接无状态确定性与差异性（6 个现有配色完整保留 + 名字/颜色/祝福/列序异 hash） (21.8s)
[METRICS-FONTS] unique=9/9 longcang:e11676f3a8 yozai:9230d52ede mashanzheng:8ccb9522c8 wenkai:d5aab52494 serif:284251b2b9 sans:c0d89ecbeb kuaile:80baefafb2 zhimang:445fe0de3c smiley:b6c7e80a96
  ✓   4 手写与全套字体验收: 9 款字体全部加载生效无 tofu、成图像素 hash 两两不同 (22.8s)
[METRICS-STRESS] 16+16_390x844(tree=367x548,ratio=94.0%,overlapPx=0,gapPx=20.5,recFont=19.8px,blessFont=15.8px,cols=1,minCR=14.87/14.87) 16+16_1080x1920_poster(tree=1010x1495,ratio=93.5%,overlapPx=0,gapPx=35.78,recFont=47.8px,blessFont=38.3px) 16+16_1080x1920_live(overlapPx=0,gapPx=28.23) trunc41->16=PASS legacy40->16=PASS
  ✓   5 16字名字+16字祝福极限零重叠 + 41字截断与旧长链降级 + 390x844与1080x1920实屏/成图及 /xmas/ 子路径验收 (16.4s)

  ... (Repeat 2 & Repeat 3 全部通过：Repeat 2 liveOverlapPx=0/posterOverlapPx=0, Repeat 3 liveOverlapPx=0/posterOverlapPx=0，关键像素 hash 100% 一致) ...

  15 passed (5.0m)
```

---

## 5. 边界核对

- 未改动 `douyin/` 下任何文件。
- 未改动 `docs/SPEC.md` 已定死设定。
- 未执行任何部署操作。
- 仅使用仓库配置作者身份提交至分支 `feat/short` 并推送 `origin feat/short`（未添加 co-author）。
