# 交付报告 · 自定取色板 + 蝴蝶结丝带信封 + 树比例回到原版（feat/polish）

## 1. 交付概览

本轮在 `~/xmas-card-polish`（分支 `feat/polish`，基于 `feat/handwrite`）完成以下三项主交付，并修复了 Canvas 2D 在 macOS Chromium 下的偶发哈希漂移与测试稳定性问题：

1. **A. RGB/HSL 自定取色板与单主色自动派生引擎**（[`web/assets/palettes.js`](../../web/assets/palettes.js)、[`web/assets/url-state.js`](../../web/assets/url-state.js)、[`web/index.html`](../../web/index.html)、[`web/assets/app.js`](../../web/assets/app.js)）：
   - 完整保留现有配色网格的 **6 个选项**（5 套精选预设 `rose`/`emerald`/`glacier`/`champagne`/`amethyst` + `random` 随机星光，原路径零改动）；
   - 在现有配色网格**下方**新增全宽「定制颜色」选项，点选后展开移动端触控友好（所有滑条触控高度 `44px`）的 RGB/HSL 调色板：含**色相（H 0°–360°）+ 饱和度（S 0%–100%）+ 亮度（L 0%–100%）**三滑条、实时显示 **HEX（`#RRGGBB`）与 RGB 数值**、5 点派生层次预览条，拖动实时刷新整页夜空/星光/主题色；
   - 定制色以 `?c=custom-rrggbb` 编码进分享链接（同时兼容 `?c=custom&hex=rrggbb`），与 `f`（字体）、`d`（列序）共存；非法/越界值（如 `custom-zzzzzz`、`custom-123`、`not-a-color`）安全回退到默认预设 `rose` 且零报错。
2. **B. 精致信封升级 + 缎面蝴蝶结丝带与一体化拆信编排**（[`web/index.html`](../../web/index.html)、[`web/assets/styles.css`](../../web/assets/styles.css)、[`web/assets/tree-renderer.js`](../../web/assets/tree-renderer.js)）：
   - 信封本体新增主题色微染卡纸质感、细密纸纹高光、双层烫金内框与四角星纹 `✦`；
   - 新增十字缎面丝带与立体分层 SVG **蝴蝶结丝带**（双环褶皱高光 + 两尾燕尾丝带 + 饱满丝绸结心 + 嵌入结心的星芒火漆印章），丝带颜色（`--ribbon-main` / `--ribbon-light` / `--ribbon-deep` / `--ribbon-sheen`）自动跟随预设与定制色；
   - 拆信封动画采用一体化编排（总耗时约 **1.29–1.32s ≤ 2.5s**）：十字丝带松开滑离、蝴蝶结双环向左右上方解开飞散、双尾向左右下方飘落、结心与火漆印章同步星屑消散 → 信封上盖翻开 → 发光树螺旋点亮；
   - `1080×1920` 导出成图顶部边框同步绘制同配色 Canvas 2D **缎面蝴蝶结丝带徽饰**（`drawSatinBowOnCanvas`），在 `390×844` 与 `1080×1920` 下视觉一致且经像素检测确认丝带真实渲染。
3. **C. 树比例完整回到原版大尺寸居中（占宽 94%）+ 左侧竖排叠字与逐字可读性保障**（[`web/assets/vertical-layout.js`](../../web/assets/vertical-layout.js)、[`web/assets/tree-renderer.js`](../../web/assets/tree-renderer.js)）：
   - 撤回 `feat/handwrite` 将树压窄至 55% 并右移的改动，恢复 **占屏宽 94.0%（`367×534–545px @ 390×844`，与原版 `367×541px` 一致）、严格水平居中（偏差 `0.00% ≤ ±2%`）**；`1080×1920` 成图占宽 **93.5%（`1010×1485px`）**；
   - 左侧竖排文字（第一列 `To 名字`，第二/三列祝福语，默认 `rtl` 右→左 + `ltr` 左→右变体）叠在树左侧上方，采用 **7 层柔性暗化胶囊蒙版（`drawTextReadabilityScrim`，核心暗化约 `82.5%`、边缘羽化无硬框）+ 双重深色字影与柔光** 解决叠字可读性；
   - 显式定义 3 个树主体**禁区矩形**（树顶星 `topper`、树干中轴 `trunkAxis`、底座礼物盒 `giftBase`），并断言竖排文字区与每一列均严格不重叠、且**逐字实采像素背景对比度均 ≥ 4.5:1**。

---

## 2. 单主色派生规则（`deriveCustomPalette`）

用户仅提供一个主色 HEX（转换为 `H, S, L`），派生引擎自动生成整套深色夜空霓虹色阶，确保既保留用户色相识别度、又有 3D 树体层次与高可读性：

| 派生层级 | 用途 | 派生规则（基于主色 `H, S, L`） |
| --- | --- | --- |
| **深色夜空底** (`bgTop` / `bgMid` / `bgBottom`) | 背景夜空、成图底色 | 亮度严格限幅 `L ∈ [2.0%, 9.2%]`（相对亮度 `< 0.015`），饱和度克制在 `14%–52%`；近无彩色（`S < 8`）按明暗分别赋予冷月蓝灰（`H=226°`）或暖霜灰（`H=44°`），保证深色底始终成立且近黑/近白互有区分。 |
| **树体 4 阶立体色带** (`coreDark` → `foliageDeep` → `foliageMid` → `foliageTip`) | 树芯暗影 → 深层枝叶 → 主光树体 → 霜白尖端 | 采用色相微偏（`-14° → -10° → 0° → +12°`）与递增亮度阶梯（`core 9–20%` → `deep 22–50%` → `mid 36–76%` → `tip 72–93%`）；对人眼视觉偏暗的蓝紫区间（`200°–284°`）额外补偿 `+0..10%` 亮度，防止树体塌成一坨单色或发闷。 |
| **辅助光与螺旋灯带** (`ribbonOuter` / `ribbonMid` / `ribbonCore` / `sparkle` / `accent`) | 霓虹灯带、星芒、装饰点缀 | `ribbonMid`/`Core` 沿 `+14°/+20°` 提亮至 `66–96%`；`sparkle`/`accent` 使用邻近分裂色相（常规 `+34°`，黄绿区 `50°–118°` 改为 `-30°` 避免偏脏橄榄色）提供晶莹对比辅光。 |
| **信封与缎面丝带** (`envBg1/2` / `envFlap1/2` / `ribbonMain/Light/Deep/Sheen` / `sealBg/Rim`) | 奢华卡纸信封、蝴蝶结丝带、火漆印章 | 信封纸面采用主色低亮（`5.5–19.5%`）深丝绒质感；蝴蝶结丝带构建 `Deep → Main → Light → Sheen(L=96%)` 四段缎面高光。 |
| **文字与 UI 强调色** (`textMain` / `textBlessing` / `uiAccent`) | 正文、收件人、`To` 前缀、按钮与标签 | 经过 **WCAG 2.1 对比度闭环（`ensureReadableLightColor`）**：自动抬升亮度直至 `uiAccent` 对 `bgMid` 对比度 `≥ 5.5:1` 且相对亮度 `≥ 0.46`（叠在暗化树枝上仍 `≥ 4.5:1`），正文 `textMain`/`textBlessing` 对比度 `≥ 13:1`。 |

---

## 3. 树比例回归与取舍数字 + 禁区定义 + 对照样张

### 3.1 比例档对比与取舍

| 版本 / 档位 | `390×844` 树包围盒尺寸 | 占屏宽比 | 水平居中偏差 | 竖排文字处理方案 | 结论 |
| --- | :---: | :---: | :---: | --- | --- |
| 原版（`feat/fonts` 改版前） | `367 × 541 px` | **94.1%** | `0.00%` | 横排上下分离（无左侧竖排） | 用户基准原比例 |
| 压窄版（`feat/handwrite`） | `214 × 639 px` | 54.9% | 右移 +17.8% | 树右移让出左侧空白区 | 已按用户要求撤回 |
| **本轮最终默认（`feat/polish`）** | **`367 × 534–545 px`** | **94.0%**（≥92%） | **`0.00%`**（≤±2%） | 树保持原比例满幅居中；左侧竖排叠于树左上方，叠加 7 层柔性暗化蒙版 + 3 禁区避让 | **无需让步到 88%，在 94% 原比例下完整兼顾树幅与可读性** |
| `1080×1920` 导出成图 | `1010 × 1485 px` | **93.5%**（≥92%） | **`0.00%`**（≤±2%） | 同单源布局引擎 + 顶部缎面蝴蝶结徽饰 | 与实屏零偏差 |

**取舍说明**：圣诞树本身是上窄下宽的圆锥形，将左侧竖排区定位在 `x ∈ [14, 127] @ 390px`（`y ∈ [88, 588]`）并略偏上排布后，绝大部分字符天然落在树冠左上方的深色夜空中，仅 40 字极限长祝福的下段会轻触左侧最外缘枝叶与霓虹灯带。通过在 `#tree-canvas` 上使用 `source-atop` 绘制 7 层羽化暗化胶囊蒙版（仅压暗文字正下方经过的发光枝叶约 82.5%，不污染透明夜空、边缘零硬切痕），在 **不缩小 1% 树宽（保持 94.0% 原比例）** 的前提下，逐字对比度实测达 **14.87:1 – 15.18:1**（远超 `4.5:1`）。

### 3.2 树关键主体禁区矩形定义（`computeCardLayout().forbiddenZones`）

所有禁区由单源布局引擎实时计算，并在 Playwright 中逐列严格断言零重叠（`390×844` 实测典型值，`cx = 195px, maxW = 150.2px, treeH ≈ 440px`）：

| 禁区名称 | 坐标定义 | `390×844` 典型范围 | 实测文字区到禁区净距（40字极限） |
| --- | --- | --- | ---: |
| `topper`（树顶星/顶饰禁区） | `x ∈ [cx ± 1.45·topperR]`，`y ∈ [topperCy - 1.35·topperR, apexY + 0.45·topperR]` | `x: 159.3–230.7`, `y: 127–195` | 水平净距 **+51.9 px**（零重叠） |
| `trunkAxis`（树干中轴禁区） | `x ∈ [cx ± 0.24·maxW]`，`y ∈ [apexY, baseY]` | `x: 159.0–231.0`, `y: 184–624` | 水平净距 **+51.7 px**（零重叠） |
| `giftBase`（底座礼物盒禁区） | `x ∈ [cx ± 0.40·maxW]`，`y ∈ [baseY - 0.05·treeH, baseY + basePad]` | `x: 134.9–255.1`, `y: 602–671` | 水平 **+27.7 px** & 垂直 **+56.8 px**（零重叠） |

### 3.3 两张整屏对照样张与总览

由 [`scripts/make-polish-samples.mjs`](../../scripts/make-polish-samples.mjs) 通过真实 `web/` 渲染引擎生成（可随时复跑 `node scripts/make-polish-samples.mjs`）：

- **对照样张 1（原比例 94% + 文字直接叠加，无暗化蒙版）**：[`docs/polish-sample-raw-overlay.png`](../polish-sample-raw-overlay.png)（40 字长祝福下段「温柔围绕，」直接横跨高亮灯带，最低逐字对比度 `14.93:1`，局部灯带直穿笔画）
- **对照样张 2（最终默认：原比例 94% + 柔性暗化蒙版与光晕可读性）**：[`docs/polish-sample-final-default.png`](../polish-sample-final-default.png)（同树同文案，柔性羽化蒙版平滑压暗字下经过的霓虹灯带，笔画通透利落、最低逐字对比度提升至 `15.18:1`，整棵树维持 94% 原比例居中）
- **四联功能总览（取色板 + 定制色蝴蝶结信封 + 最终默认树 + 1080×1920 带丝带成图）**：[`docs/polish-showcase.png`](../polish-showcase.png)

---

## 4. 对比度实测数字（WCAG 2.1，含极端色相）

所有数据均来自 Playwright 真实渲染页面与逐字单元格像素采样（同时检查每字区域**平均背景对比度 `mean`** 与 **90 分位最亮像素背景对比度 `p90`**，要求全部 `≥ 4.5:1`）：

| 测试配色 | 夜空相对亮度 `bgLum` | 正文 vs 夜空 `textCR` | 强调色 vs 夜空 `accentCR` | 实屏逐字最低对比度（`mean` / `p90`） | 结论 |
| --- | ---: | ---: | ---: | :---: | :---: |
| 默认预设 `rose`（标准祝福） | `0.0040` | `19.65 : 1` | `8.59 : 1` | **15.18 : 1 / 15.18 : 1** | PASS |
| 预设 `champagne`（40 字极限） | `0.0061` | `18.88 : 1` | `12.64 : 1` | **14.87 : 1 / 14.87 : 1** | PASS |
| 极端定制色 · **纯黄 `#ffff00`** | `0.0110` | **16.13 : 1** | **14.88 : 1** | **11.94 : 1 / 11.94 : 1** | PASS |
| 极端定制色 · **纯蓝 `#0000ff`** | `0.0034` | **17.67 : 1** | **9.88 : 1** | **12.40 : 1 / 12.40 : 1** | PASS |
| 极端定制色 · **近黑 `#050505`** | `0.0040` | **17.68 : 1** | **9.58 : 1** | **11.94 : 1 / 11.94 : 1** | PASS |
| 极端定制色 · **近白 `#fafafa`** | `0.0092` | **16.25 : 1** | **8.87 : 1** | **12.77 : 1 / 12.77 : 1** | PASS |

---

## 5. 机器验收结果与默认并发测试稳定性说明

### 5.1 并发抖动与哈希漂移根因定位及修复

1. **隔离与并发配置**：`web/playwright.config.mjs` 固定 `workers: 1` 与 `fullyParallel: false`（确保直接执行默认命令 `npx playwright test --repeat-each=3` 无需任何 CLI 参数即可稳定串联执行，不因多实例抢占 CPU 触发 2.5s 动画超时）；同时所有导出临时 PNG 路径改为进程+时间戳+随机后缀隔离（`uniqueTmpPath`），消除了文件写碰撞。
2. **Canvas 2D 跨上下文位级确定性根因修复**：测试中定位到 macOS Chromium Metal GPU 加速 Canvas 2D 在连续多上下文执行 `getImageData` 后偶发切换回 CPU 软件光栅化，导致径向渐变与 `lighter` 混合出现 ±1 LSB 差异、进而使同链接像素 SHA-256 偶发漂移。通过在 [`web/assets/tree-renderer.js`](../../web/assets/tree-renderer.js) 的离屏光晕精灵、`renderTreeCanvas` 与 `exportPosterPngBlob` 中统一显式传入 `{ willReadFrequently: true }`，实测连续 15 次跨全新上下文打开达成 **15/15 位级完全一致（treeHash `8601e0a53748`、posterHash `11cb1836f8ee`）**，且拆信总耗时稳定在 `1.29–1.32s`。

### 5.2 默认命令 `cd web && npx playwright test --repeat-each=3` 实测摘要

| 验收项 | 规格要求 | 实测数字（3 轮连跑，15/15 全绿） | 结论 |
| --- | --- | --- | :---: |
| 默认命令 3 连跑 | `npx playwright test --repeat-each=3` 全绿 | **15 passed (4.3m)**，无重试、零失败 | PASS |
| 定制色确定性与敏感度 | 同链接同 hash；改 H/S/L 不同 hash；非法回退 | 两全新上下文同 hash（含成图）；改 H/S/L 产出 **4/4 互异** hash；6 种非法参数 **6/6 回退 `rose`** 且 0 报错 | PASS |
| 极端色对比度与层次 | `≥ 4.5:1`，深色底成立，非平涂单色 | 纯黄/纯蓝/近黑/近白逐字最低对比度 **11.94–12.77:1**，`bgLum ≤ 0.011`，树体 4 阶亮度严格递增 | PASS |
| 信封 + 蝴蝶结丝带 | 拆信 `≤ 2.5s`、0 报错、成图丝带存在 | 拆信耗时 **1290–1322 ms**；`390×844` 与 `1080×1920` 双环/两尾/结心完整；成图丝带区域高亮占比 **51.1–51.3%** | PASS |
| 树比例 + 禁区 + 40 字边界 | 占宽 `≥ 92%`、居中 `±2%`、禁区零重叠 | 实屏 **94.0%**（`367×534–544px`）、成图 **93.5%**（`1010×1485px`）、居中偏差 **0.00%**；3 禁区零重叠；40 字+16 字全通过 | PASS |
| 首屏体积、字体、零错零外链 | `< 1.2 MB`、9 字体无 tofu、`console.error = 0`、零外链 | 首屏总传输 **545,786 B（533.0 KB < 1.2 MB）**；9/9 字体互异无 tofu；`/xmas/` 与 404 正常；`console.error = 0`；零外链 | PASS |

```text
$ cd web && npx playwright test --repeat-each=3
Running 15 tests using 1 worker

[METRICS-MAIN] firstLoadBytes=545786 openDurationMs=1322 treeBox=367x534 treeWidthRatio=94.0% centerOffset=0.00% minGlyphContrast=15.18:1(p90=15.18:1) posterBytes=2849763 posterRibbonLit=51.3% consoleErrors=0
  ✓   1 首屏排版、懒加载(<1.2MB)、蝴蝶结信封拆信(<=2.5s)、94%居中树与逐字对比度、1080x1920成图丝带 (2.6s)
[METRICS-CUSTOM] sameHash=283c55705872==283c55705872 hslDistinct=4/4 extremes=[纯黄#ffff00(bgLum=0.011,textCR=16.13,accentCR=14.88,glyphMin=11.94/11.94); 纯蓝#0000ff(bgLum=0.0034,textCR=17.67,accentCR=9.88,glyphMin=12.4/12.4); 近黑#050505(bgLum=0.004,textCR=17.68,accentCR=9.58,glyphMin=11.94/11.94); 近白#fafafa(bgLum=0.0092,textCR=16.25,accentCR=8.87,glyphMin=12.77/12.77)] invalidFallback=6/6->rose
  ✓   2 定制调色板：HSL/HEX实时预览、分享链接编码还原同hash、改H/S/L异hash、极端色对比度>=4.5:1与非法值回退 (33.1s)
[METRICS-HASH] presetsUnique=5/5 base=8601e0a53748 posterRtl=11cb1836f8ee posterLtr=87183996b3df
  ✓   3 分享链接无状态确定性与差异性（6 个现有配色完整保留 + 名字/颜色/祝福/列序异 hash） (20.6s)
[METRICS-FONTS] unique=9/9 longcang:dd72ee61e0 yozai:caf696ba71 mashanzheng:b76dcc84c4 wenkai:09d4196766 serif:b495bafb35 sans:c4f794de38 kuaile:1c2fdb1984 zhimang:360efd2073 smiley:aed701df55
  ✓   4 手写与全套字体验收: 9 款字体全部加载生效无 tofu、成图像素 hash 两两不同 (21.8s)
[METRICS-STRESS] 390x844(tree=367x544,ratio=94.0%,minCR=14.87/14.87) 1080x1920_poster(tree=1010x1485,ratio=93.5%)
  ✓   5 40字边界 + 16字名字 + 禁区不重叠 + 390x844 与 1080x1920 实屏/成图及 /xmas/ 子路径验收 (8.3s)

  ... (Repeat 2 & Repeat 3 全部通过，关键像素 hash 与几何指标 100% 一致) ...

  15 passed (4.3m)
```

---

## 6. 边界核对

- 未改动 `douyin/` 下任何文件。
- 未改动 `docs/SPEC.md` 已定死设定。
- 未执行任何部署操作。
- 仅使用仓库配置作者身份提交至分支 `feat/polish` 并推送 `origin feat/polish`（未添加 co-author）。
