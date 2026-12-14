# 车道交付报告 · 抖音小站版最终同步（横排零压树 + 42 句分组祝福 + 定制色 + 蝴蝶结）

- **工作目录**：`~/xmas-card-dy3`
- **分支**：`feat/douyin-final`（从最新 `main` 起）
- **改动范围**：仅修改 `douyin/`、两张实测样张（`docs/douyin-horizontal.png`、`docs/douyin-picker.png`）与本报告 `docs/briefs/REPORT-douyin-final.md`（未改动 `web/`，未改动 `docs/SPEC.md`，未执行 `upload` / `publish`）
- **产物代码指纹（`code_sha256`）**：`a5d30de9cef6a7d709b5a06737633a897352cea25e2022eef82952cde22b066e`

---

## 1. 本轮改造摘要

### 1.1 彻底删除竖排逻辑与列序参数，全面改用横排零压树版式

- **删除清单**：
  - 删除 `douyin/vertical-layout.js`（整份竖排引擎）。
  - 删除 `douyin/card-data.js` 中的 `columnOrder`、`DEFAULT_COLUMN_ORDER`、`normalizeColumnOrder`、`setColumnOrder`、`toggleColumnOrder`，云档导出不再含 `columnOrder`，旧云档中若含 `columnOrder` 或旧版 6 句 `greetingId` 均静默兼容迁移。
  - 删除 `douyin/scenes/detail.js` 中 Tab 4 的竖排列序切换控件、顶部预览条的 `右→左 / 左→右` 标签，以及树态底部的 `列序` 切换按钮（改为与网页版一致的 **`合上信封`** 按钮，便于重播蝴蝶结拆信动画，与 `修改预设`、`再生成一棵` 共 3 枚均 `>= 88×88`）。
  - 死代码验证：`douyin/tests/douyin.test.js` 自动扫描 `douyin/` 全部运行时源码，确认 `vertical-layout` / `columnOrder` / `COLUMN_ORDER` / `toggleColumnOrder` / `setColumnOrder` / `竖排列序` 为 **0 命中**。
- **新横排引擎（`douyin/card-layout.js`）**：
  - 与网页版 `web/assets/card-layout.js` 保持同源构图：**顶部居中横排信笺头（`✦ To <name> ✦` + 横排祝福语）+ 94.0% 原比例居中发光圣诞树（居中偏差 `0.00%`）**。
  - 彻底移除树体压暗蒙版：横排文字严格置于树顶星 `2.0×` 外发光光晕上方的纯深色夜空安全带内；内置 `scanTreeTopContour()` 与 `measureTreePixelsInBox()` 对透明树层画布逐像素扫描，强制约束 `textBox.bottom <= minTopContourY - contourSafetyGap`，确保 **文字包围盒内树体像素数 = 0**，WCAG 2.1 对比度达 **17.96:1 – 18.57:1**（远超 4.5:1）。
  - 英文祝福语自动命中对应手写英文搭档字体（Caveat / Kalam / Sacramento）并按 x-height 做光学字号补偿（Sacramento `1.28×` / Caveat `1.18×` / Kalam `1.08×`），断行严格按英文词边界、中文标点优先。

### 1.2 同步 42 句祝福语库（中 32 + 英 10，全部 ≤16 字）与分组分页交互

- **词库完整性**：在 `douyin/card-data.js` 完整同步网页版 `web/assets/palettes.js` 的 **42 句**中英混合祝福（去重 42/42，中文 **32 句** + 英文 **10 句**，全部 `<= 16` 字；最长中文 13 字 `树都给你点亮了，快许个大愿`，最长英文 16 字符 `Merry Christmas!` 等）。
- **分组与单屏分页方案（遵守抖音禁自由文本 + 全部热区 ≥ 88×88）**：
  - **顶部 5 枚语气/语言分组按钮**（1 行齐平，全部 `h = 88px`，即便在最窄 `TIGHT_BOX` 488px 宽下每枚宽 `92.8px >= 88px`）：
    - `温柔`（8 句，2 页） / `简洁`（8 句，2 页） / `文艺`（8 句，2 页） / `调皮`（8 句，2 页） / `英文`（10 句，3 页，4+4+2）。
    - 注：界面分组标签选用 `调皮`（对应内部 `style: 'playful'`），100% 原生命中随包开源 `NotoSansSC-Subset.ttf`，零缺字零方框。
  - **中部每页展示 4 句全宽横排大卡**（`1 列 × 4 行`，宽 `488–624px`、高 `98–122px >= 88px`）：全宽卡片让每条 ≤16 字中/英文祝福单行舒展展示，无需局促折行；其中 `英文` 组卡片直接在选句列表内使用当前字体对应的手写英文字体（Caveat / Kalam / Sacramento）实时预览。
  - **底部分页控制条**（3 枚等宽 `>= 156×88px` 按钮）：`上一页` / `随机一句`（跨全池 42 句一键抽换并自动跳转对应分组与页码） / `下一页 X/Y`。
- **英文手写体 `dy.loadFont` 渲染**：
  - 在 `douyin/fonts.js` 补齐 **`Kalam-Latin.ttf`**（11.5 KiB），与原有的 `Caveat-Latin.ttf`、`Sacramento-Latin.ttf` 组成完整的 **3 对中英手写搭档**（龙藏 + Caveat / 悠哉 + Kalam / 马善政楷书 + Sacramento），与网页版 3 对手写搭档 1:1 对齐。
  - 优先调用 `dy.loadFont(path)` 注册字族，浏览器直开时自动回退 `FontFace` API，严格遵守 C2D-11 单一字族加引号规则。

### 1.3 保留项与浏览器直开核对

- **定制取色内联三段式**：完整保留在 Tab 2（`2 配色`），原地展开 3×2 预设 + 3 根 `88px` 高 H/S/L 分段色带滑条（零 `CanvasGradient`、无弹窗遮罩），再次点击「定制颜色」收起并保留 `useCustomColor` 与已调 `customHex`，第三次展开原色还原。
- **蝴蝶结丝带信封 + 开封动画**：Feed 封面与详情信封态共用 `drawEnvelope` + `drawSatinBow`（0.85s 三段解丝带 → 翻盖光柱 → 树渐显），树态支持 `合上信封` 重播。
- **原比例居中大树**：`94.0%`（`>= 92%`）画布宽、居中偏移 `0.00%`。
- **零外链**：扫描 `douyin/` 全部源码与配置，除平台 SDK 与 OFL 许可外零 `http://` / `https://`。
- **`?scene=detail` 手机浏览器直开预览**：不带参数时与容器一致（进入 Feed），带 `?scene=detail` / `#detail` / `#/detail` 时直达详情页；无宿主安全区快照（即直接挂到 `https://openfolio.uk/xmas-dy/?scene=detail` 用手机浏览器打开）时，详情页自动采用居中对称的 `DETAIL_FALLBACK` 安全框（`48..672 × 120..1464`），文字、卡片、居中大树与按钮视觉完全居中；宿主/模拟器环境下则完全服从 `dy.getSafeArea()` / `dy.onSafeAreaChange()` 快照。
- **云存档**：保留 `cloud-progress.js`（`dy.loadArchive` / `dy.saveArchive`），自动保存收件人/配色（含定制 HEX）/42 句祝福 ID/字体，并向下兼容旧版 6 句云档与遗留 `columnOrder` 字段。

---

## 2. 与网页版（`web/`）的差异清单

| 维度 | 网页版（`web/`） | 抖音小站版（`douyin/`） | 一致性 / 差异原因 |
| --- | --- | --- | --- |
| **文字版式** | 顶部居中横排信笺头 + 94% 居中大树，零压树 | 顶部居中横排信笺头 + 94% 居中大树，零压树 | **一致**（双端均已彻底移除竖排与列序） |
| **祝福语库** | 42 句（中 32 + 英 10，≤16 字）+ 自由文本输入 | 42 句完全同源词库（中 32 + 英 10，≤16 字），5 组 × 每页 4 句点选 + 随机一句 | **词库一致；交互按规范不同**（抖音容器规范明令禁止任何自由文本输入与自绘键盘，故改为分组点选） |
| **收件人名字** | 自由文本输入（1–16 字） | 6 个点选预设名字（小满/阿星/林溪/知意/晚风/挚友） | **按容器规范必须不同**（禁自由文本） |
| **手写字体与英文搭档** | 9 款字体（3 手写中英搭档 + 6 精选字体），`.woff2` 按需网络懒加载 | 3 款手写中英搭档（龙藏+Caveat / 悠哉+Kalam / 马善政+Sacramento）+ 1 款 UI 无衬线，共 7 份纯静态 TrueType（`.ttf`）随包分发 | **3 对核心手写搭档一致；格式与数量按容器规范不同**（抖音小游戏代码包白名单禁 `.woff2` 且无外网按需拉取，离线精简为 7 份真 `glyf` TTF，兼顾首包体积与零方框） |
| **定制取色** | DOM 折叠面板 + RGB/HSL 控件（开→关保色→再开） | Canvas 2D 原地内联三段式展开（H/S/L 三滑条，开→关保色→再开，零弹窗/零 `CanvasGradient`） | **能力与算法一致；形态按容器规范适配**（抖音详情页禁业务弹窗/遮罩与不兼容渐变） |
| **蝴蝶结信封与树态按钮** | 缎面蝴蝶结信封 + 拆信动画；树态 `重新制作` / `合上信封` + 保存成图/分享链接 | 缎面蝴蝶结信封 + 0.85s 拆信动画；树态 `修改预设` / `合上信封` / `再生成一棵` | **核心动效一致；导出与分享按宿主边界不同**（抖音小站不支持自建分享面板与无状态 URL 分享，改为云存档 `dy.saveArchive` 与宿主原生分享） |
| **双场景与入口** | 单页 H5（URL 编码全状态） | 独立 `scenes/feed.js`（仅独立单击切换预览色）+ 分包 `scenes/detail.js`（完整定制）；`?scene=detail` 供浏览器预览 | **按容器规范必须不同**（模板 2 强制拆分 Feed 与详情两场景文件，由平台主按钮进详情） |

---

## 3. 产物体积与随包 TTF 字体明细

| 字体文件 | 类型 / 搭档 | 原始体积 | 字形数 | 轮廓校验 |
| --- | --- | ---: | ---: | --- |
| `fonts/LongCang-Subset.ttf` | 龙藏手写（钢笔行楷 · 配 Caveat） | 121,840 B (119.0 KiB) | 284 | 纯 `glyf`，无 `CFF` / `fvar` |
| `fonts/Yozai-Subset.ttf` | 悠哉手写（清秀硬笔 · 配 Kalam） | 96,576 B (94.3 KiB) | 285 | 纯 `glyf`，无 `CFF` / `fvar` |
| `fonts/MaShanZheng-Subset.ttf` | 马善政楷书（毛笔行楷 · 配 Sacramento） | 142,060 B (138.7 KiB) | 284 | 纯 `glyf`，无 `CFF` / `fvar` |
| `fonts/Caveat-Latin.ttf` | 英文手写搭档（配龙藏） | 81,668 B (79.8 KiB) | 96 | 纯 `glyf`，无 `CFF` / `fvar` |
| `fonts/Kalam-Latin.ttf` | 英文手写搭档（配悠哉，本轮新增） | 11,816 B (11.5 KiB) | 96 | 纯 `glyf`，无 `CFF` / `fvar` |
| `fonts/Sacramento-Latin.ttf` | 英文手写搭档（配马善政楷书） | 27,604 B (27.0 KiB) | 96 | 纯 `glyf`，无 `CFF` / `fvar` |
| `fonts/NotoSansSC-Subset.ttf` | 界面无衬线（覆盖全部 UI + 42 句） | 80,184 B (78.3 KiB) | 411 | 纯 `glyf`，无 `CFF` / `fvar` |
| **TTF 字体合计（7 份）** | 零 `.woff2`，附 SIL OFL 1.1 许可 | **561,748 B (548.6 KiB)** | — | **100% 覆盖零缺字** |

- `douyin/` 源码目录总计（不含 `.douyin-interact-bridge-cli/`）：**31 文件 / 846,933 B**（CLI 纳入转换统计：29 文件 / 833,004 B）。
- 转换后构建产物 `product_bytes`：**942,394 B**（主包解压 888,351 B + `detail/` 分包解压 54,043 B，远低于 256 MiB 上限）。
- 最终压缩包 `zip_bytes`：**492,258 B（480.7 KiB）**（远低于 50 MiB 上限，占比 `< 1%`）。
- iOS 高性能模式：`ios_high_performance_mode: true`、`ios_high_performance_mode_plus: true`。

---

## 4. 两张整屏样张与实测数字

- 横排成品样张：[`docs/douyin-horizontal.png`](../douyin-horizontal.png)（真实无头 Chrome 打开 `/xmas-dy/?scene=detail`，`390×844 @2x` 实屏点选生成并拆信后抓取，同步在 `720×1560` 透明树画布执行逐像素扫描）
- 选句 / 定制取色 / 字体界面样张：[`docs/douyin-picker.png`](../douyin-picker.png)（4 屏实拍：中文分组选句、英文手写分组选句、定制颜色内联展开态、3 款中英手写字体页）

| 实测样张场景 | 树宽占比 / 居中偏差 | 文字包围盒 (L,T,R,B) | 文字包围盒内树像素 | 文字底边↔树顶净距 | 逐字最低对比度 | 渲染字号 & 英文搭档 |
| --- | :---: | :---: | :---: | ---: | :---: | --- |
| ① 中文横排默认款（To 小满 · 圣诞快乐，岁岁常安 · 龙藏 + 霓虹粉雪） | **94.0%** / **0.00%** | `(183, 187, 537, 298)` | **`0 px`**（0 / 40,698） | **+96.65 px** | **18.57:1** | 名 44.0px / 祝 36.0px |
| ② 英文手写 + 定制星色（To 林溪 · Merry Christmas! · 悠哉 + Kalam + `#6BFFC9`） | **94.0%** / **0.00%** | `(179, 184, 541, 302)` | **`0 px`**（0 / 43,435） | **+93.19 px** | **17.96:1** | 名 44.0px / 祝 38.9px · 命中 **XmasKalam** |
| ③ 英文花体 + 暖金树（To 晚风 · Love & Starlight · 马善政 + Sacramento + 星耀暖金） | **94.0%** / **0.00%** | `(150, 180, 570, 307)` | **`0 px`**（0 / 54,567） | **+87.68 px** | **18.43:1** | 名 44.0px / 祝 46.1px · 命中 **XmasSacramento** |

---

## 5. 机器验收输出摘要

### 5.1 `douyin-interact-bridge-cli check douyin --json`

- **退出码**：`0`
- **`ok`**：`true`
- **`errors`**：`[]`（空）
- **Canvas 2D 扫描**：`扫描 8 个 Canvas 2D 文件，发现 0 个错误、0 条提醒`
- **语言兼容性**：`status: "passed"`，`findings: []`
- **容器探针**：`status: "passed"`，`booted: true`，`ready_7001: true`，`feed_frames: 4`，`detail_frames: 3`，`draw_calls: 1504`
- **4 条静态 `warnings`（均为模板既有的能力探测/离屏绘制模式，已保留降级路径）**：
  1. `api.escape` (`dy-web-chunks/index.js:129`)：`document.createElement()` 传给 `drawImage`（`layer-cache.js`）
  2. `api.escape` (`dy-web-chunks/index.js:135`)：`document.createElement().getContext()` 传给绘制回调（`layer-cache.js`）
  3. `api.escape` (`dy-web-chunks/index.js:484`)：`dy.getSafeArea().safeArea` 传给 `designRect()`（无快照保留保守兜底）
  4. `api.ignored` (`dy-web-chunks/index.js:552`)：`dy.vibrateShort` 预览空实现（已做 `typeof dy.vibrateShort === 'function'` 探测与 70ms 节流）

### 5.2 `node --test`（不传目录）

- **结果**：**13 / 13 全部通过，0 失败**（耗时 `551.4 ms`）：
  1. 42 句祝福语池子完整性（中 32 / 英 10 / 全部 ≤16 字 / 5 组覆盖 42/42）& 7 份随包 TTF 纯 `glyf` 轮廓与 100% 字形覆盖
  2. 竖排逻辑与列序参数彻底删除（`vertical-layout.js` 已删、零残留代码、云档不含 `columnOrder` 且兼容旧档）
  3. 横排文字包围盒内树像素 = 0（高分辨率透明树画布逐像素扫描，覆盖 5 套安全区 × 5 组中英极限文案 × 3 款字体，全量 `nonEmptyPixels === 0 && luminousPixels === 0`）& 树 ≥92% 居中 & 禁区/安全区零越界
  4. 英文祝福语必须命中 `dy.loadFont` 加载的英文手写搭档字体（Caveat / Kalam / Sacramento）
  5. 同参数确定性 & 换名 / 换色 / 换中文句 / 换英文句 / 换字体 / 定制色 H/S/L 画面 hash 变化
  6. 定制颜色内联三段式（开 → 调色更新 HEX → 关保色 → 再开还原 HEX，无弹层）
  7. 定制色派生规则、深色夜空层次与横排逐字对比度 ≥ 4.5:1（含 `#ffff00` / `#0000ff` / `#050505` / `#fafafa` / `#18e299`）
  8. 42 句分组点选交互（切组 / 翻页 / 点选 / 随机一句）全路径覆盖 42/42 句
  9. 蝴蝶结丝带信封随配色变化、参与开封动画及状态机复位断言（含 `合上信封` / `修改预设` / `再生成一棵`）
  10. Feed 模式（仅独立单击，拖动不误触）与 Detail 三阶段画布均非空且交互正确
  11. 全部命中区 ≥ 88×88、互不重叠且严格位于安全区内（覆盖 5 套安全区 × 4 标签页 × 5 祝福分组全部页 × 定制色展开态 × 信封态 × 树态）
  12. dev-only URL 入口：`?scene=detail` / `#detail` / `#/detail` 直达详情页，无参数与容器一致
  13. 零外链资源校验（除平台 SDK 与字体 OFL 许可外零 `http://` / `https://`）

### 5.3 无头模拟器自检（`web-preview.sh selftest`）与 `preview --no-open`

- **`web-preview.sh selftest douyin --scene feed`**（Feed → Detail → Feed → Reenter Detail 往返）：
  - 退出码 `0`，`ok: true`，`startup: "passed"`，`round_trip: "passed"`，`errors: []`
  - 防黑屏/白屏门禁实测：Feed `non_black_ratio = 0.746` / `center = 0.928` / `luma_std = 43.8`；Detail `non_black_ratio = 0.832` / `center = 0.999` / `luma_std = 43.6`；返回 Feed `0.746 / 43.9`；再进 Detail `0.832 / 43.6`。
- **`web-preview.sh selftest douyin --scene detail`**（独立详情冷启动）：
  - 退出码 `0`，`ok: true`，`startup: "passed"`，`errors: []`，`non_black_ratio = 0.832` / `center = 0.999` / `luma_std = 43.5`。
- **`preview douyin --scene feed --no-open`**（`nohup` 落日志验证）：
  - 正常输出本地模拟器入口 URL，HTTP 返回 `200`（不白屏）。
- **子路径浏览器直开验收（`/xmas-dy/` 与 `/xmas-dy/?scene=detail`）**：
  - 无头 Chrome `390×844 @2x` 实测 Feed 与 `?scene=detail` 均 **0 `console.error`、0 HTTP 4xx/5xx**，7 份 TTF 全部成功加载，零白屏、零方框。

---

## 6. 边界核对与真机说明

- 模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际字体渲染、安全区、手势与性能仍以真机验证为准。
- 本轮严格未执行 `upload` / `publish`，未改动 `web/`，未改动 `docs/SPEC.md` 已定死设定。
