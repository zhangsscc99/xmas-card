# 车道交付报告 · 抖音小站版同步（手写字体 / 竖排 16 字 / 内联取色 / 蝴蝶结信封 / 原比例大树）

- **工作目录**：`~/xmas-card-dy2`
- **分支**：`feat/douyin-sync`
- **改动范围**：仅修改 `douyin/` 与本报告 `docs/briefs/REPORT-douyin-sync.md`（未改动 `web/`，未改动 `docs/SPEC.md`，未执行 `upload` / `publish`）
- **产物代码指纹（`code_sha256`）**：`aac215ad5253b2a874da44749111fd7b156f612937fb4606ed835624627173a8`

---

## 1. 五项功能同步与设计取舍

### 1.1 随包手写字体（3 款中文 + 2 款英文搭档 + 1 款 UI 无衬线，纯 TTF 零 `.woff2`）

按抖音小站随包规范（`references/resources.md#字体`、`references/checklist.md`）：抖音小游戏代码包白名单仅含 `.ttf` / `.otf` / `.woff`，**禁止保留 `.woff2`**；且抖音产物随包不可走外网懒加载。因此将网页版 3 对手写组合离线裁剪为纯静态 TrueType（`glyf` 轮廓，无 `CFF` / `fvar`）随包分发，并通过 `dy.loadFont()` 优先加载、浏览器回退 `FontFace`，遵循 C2D-11 单一字族加引号规则。

| 字体文件 | 类型 / 搭档 | 原始体积 | 说明与取舍理由 |
|---|---|---:|---|
| `fonts/LongCang-Subset.ttf` | 龙藏手写（钢笔行楷 · 配 Caveat） | 120,764 B (117.9 KiB) | 默认手写体，覆盖全部收件人/祝福/竖排标点（296 字形） |
| `fonts/Yozai-Subset.ttf` | 悠哉手写（清秀硬笔 · 配 Caveat） | 107,808 B (105.3 KiB) | 轻盈清秀风格，与龙藏共用 Caveat 省去 1 套英文字体（334 字形） |
| `fonts/MaShanZheng-Subset.ttf` | 马善政楷书（毛笔行楷 · 配 Sacramento） | 136,536 B (133.3 KiB) | 传统书法风格，配花体手写英文 Sacramento（296 字形） |
| `fonts/Caveat-Latin.ttf` | 英文手写搭档（ASCII 子集） | 81,668 B (79.8 KiB) | 供龙藏与悠哉共用（`To` / 年份数字 `2026`），免去第 3 套英文（Kalam） |
| `fonts/Sacramento-Latin.ttf` | 英文手写搭档（ASCII 子集） | 27,604 B (27.0 KiB) | 供马善政楷书配对，轻量连笔手写 |
| `fonts/NotoSansSC-Subset.ttf` | 界面无衬线（UI / HEX / 按钮） | 74,052 B (72.3 KiB) | 从开源 NotoSansCJKsc-Medium 离线转真 TrueType(`glyf`) 并全量覆盖 `douyin/` 全部界面字符（380 字形，零缺字/零方框） |
| **TTF 字体合计（6 份）** | — | **548,432 B (535.6 KiB)** | 另随包保留 SIL OFL 1.1 许可证（`OFL-NotoSansSC.txt` 4,388 B、`OFL-Handwrite-Fonts.txt` 1,181 B） |

**产物体积与平台上限对照**（规范依据：`references/checklist.md#最终产物`）：
- `douyin/` 源码目录总计（不含 `.douyin-interact-bridge-cli/`）：**30 文件 / 808,218 B**（CLI 纳入转换统计：28 文件 / 794,289 B）。
- 转换后构建产物 `product_bytes`：**915,408 B**（主包解压 868,958 B + `detail/` 分包解压 46,450 B），远低于 `package.zip-expanded-limit` 上限 **256 MiB**（占比 **0.34%**）。
- 最终压缩包 `zip_bytes`：**477,450 B（466.3 KiB）**（主包压缩 464,951 B + `detail/` 分包压缩 9,549 B），远低于 `common.zip-size` 上限 **50 MiB**（占比 **0.91%**）。
- iOS 高性能模式：`ios_high_performance_mode: true`、`ios_high_performance_mode_plus: true`。

---

### 1.2 树左侧竖排文字、16 字上限与安全区实测数字

- **版式与列序**：树居中偏视主视觉、文字位于树左侧安全区内；第 1 列 `To 名字`，第 2/3 列祝福语；默认传统 **右→左（`rtl`）**（`To 名字` 靠树在右，祝福语向左展开），另在「4 字体」步骤页和树展示态底部均提供 **左→右（`ltr`）** 一键点选切换。
- **16 字上限与标点竖排形态**（`douyin/vertical-layout.js`）：
  - `MAX_BLESSING_CHARS = 16`，6 条内置祝福语均 `<= 16` 字，第 6 条 `星夜长明，愿你2026所念如愿！` 为精确 16 字边界（含年份数字 `2026` 与中文标点）；任意超长输入通过 `clampBlessing()` 安全截断至 16 字不溢出。
  - 中文角标点（`，。、；：`）右上角偏移；破折号/省略号/括号/波浪线（`—…～（）《》「」『』`）顺时针旋转 90°；弯引号 `“”‘’` 自动转为竖排直角引号 `「」『』`；`To` 与双位数字/双字母采用纵中横（`tcy`），3 位及以上连续数字/英文（如 `2026`）顺时针 90° 沿竖轴排布且拆列绝不断开年份。
- **零压树体禁区与安全区实测**（设计画布 `720 × 1560`，精确 16 字祝福语 `星夜长明，愿你2026所念如愿！`，`rtl`）：

| 安全区口径 | `box` (L, T, R, B) | 树宽 / 占比 | 树高 | 居中偏移 | 树顶~树底 Y | 文字包围盒 (L, T, R, B) | 距右避让区余量 | 字号 (名/祝) | 拆列数 |
|---|---|---:|---:|---:|---|---|---:|---|---:|
| 保守兜底 `FALLBACK` | (56, 196, 576, 1170) | 676.8 px / **94.0%** | 832.0 px | **0.00%** | 238.0 ~ 1070.0 | (78.6, 316.7, 213.8, 687.7) | **362.2 px** | 36.9 / 28.8 px | 2 |
| 紧凑屏 `TIGHT` | (72, 220, 560, 1120) | 676.8 px / **94.0%** | 758.0 px | **0.00%** | 262.0 ~ 1020.0 | (87.9, 329.2, 223.1, 700.2) | **336.9 px** | 36.9 / 28.8 px | 2 |
| 模拟器详情 `SIM_DETAIL` | (55.4, 199.4, 638.8, 1521.2) | 676.8 px / **94.0%** | 999.5 px | **0.00%** | 320.7 ~ 1320.3 | (78.3, 360.7, 213.4, 731.7) | **425.3 px** | 36.9 / 28.8 px | 2 |
| 宽详情 `WIDE_DETAIL` | (48, 180, 632, 1420) | 676.8 px / **94.0%** | 999.5 px | **0.00%** | 265.3 ~ 1264.9 | (74.0, 334.9, 209.2, 705.9) | **422.8 px** | 36.9 / 28.8 px | 2 |

上述全部场景下：`textBox` 与 `topper`（树顶星）/ `trunkAxis`（树干中轴）/ `giftBase`（底座礼盒）三大主体禁区交集均为 **0**，不越安全区，不侵入右侧互动避让区。

---

### 1.3 画布内联「定制颜色」取色板（非弹层 / 收起保色 / 派生与对比度）

- **为何不是弹层（严格合规）**：抖音容器规范（`references/container.md` §3.4 / §5.5）明令禁止业务弹窗、全屏压暗遮罩、Toast 与覆盖式二级面板。本实现将「定制颜色」直接置于「2 配色」标签页 6 个预设下方，**展开时在画布布局流内原地重排**：上方 6 个预设自动收紧为 3×2 紧凑卡，下方内联露出 `色相 H`、`饱和度 S`、`亮度 L` 三条高度 `88 px`（≥ 88×88 命中标准）的分段色带滑条（零 `CanvasGradient`，兼容 Krypton/Skity），点击或拖动任意位置实时更新 HEX 与夜空/树体/按钮派生色。
- **三段式切换与保色**：
  1. 首次点击「定制颜色」→ `customColorOpen: true`、`useCustomColor: true`，画布内联展开 H/S/L 滑条。
  2. 再次点击「定制颜色」→ `customColorOpen: false` 立即收起滑条并恢复 2×3 预设网格（不留空白占位），同时保留 `useCustomColor: true` 与已调 `customHex`。
  3. 第三次点击「定制颜色」→ 重新展开时上次调好的 H/S/L 与 HEX 完整保留。
- **单主色派生与实测逐字对比度（WCAG 2.1 ≥ 4.5:1）**：用户仅调主色（HEX），其余深色夜空（`L ∈ [2.0%, 9.5%]`）、四层树体色相微旋（`coreDark < foliageDeep < foliageMid < foliageTip` 亮度严格递增）、缎面蝴蝶结丝带色与文字色全自动派生，并在文字叠加区铺设 7 层无渐变羽化深空蒙版。极端色实测如下：

| 配色样本 | 夜空中段相对亮度 | `textMain` vs 夜空 | `uiAccent` vs 夜空 | 树体画面逐字最低实测对比度 |
|---|---:|---:|---:|---:|
| 预设 `neon_pink` | 0.0054 | 18.25:1 | 7.86:1 | **18.39:1** |
| 预设 `starlight_gold` | 0.0088 | 17.56:1 | 11.69:1 | **18.30:1** |
| 定制纯黄 `#ffff00` | 0.0110 | 16.62:1 | 14.88:1 | **17.75:1** |
| 定制纯蓝 `#0000ff` | 0.0034 | 18.71:1 | 9.88:1 | **18.20:1** |
| 定制近黑 `#050505` | 0.0040 | 18.62:1 | 9.58:1 | **17.96:1** |
| 定制近白 `#fafafa` | 0.0092 | 16.98:1 | 8.87:1 | **17.66:1** |
| 定制星紫 `#8b6bff` | 0.0041 | 18.46:1 | 10.06:1 | **18.10:1** |

---

### 1.4 蝴蝶结丝带信封与开封动画

- `douyin/tree-renderer.js` 新增 `drawSatinBow()` 并集成进 `drawEnvelope()`：绘制横竖十字环绕缎带、左右双环（深色衬影 + 主缎面 + 浅缎反光 + 内褶暗影 + 顶脊高光丝线）、两根燕尾丝带、饱满结心与星芒闪光，颜色由 `ribbonMain / ribbonLight / ribbonDeep / ribbonSheen` 随预设或定制主色自动派生；收件人手写铭牌配半透暗底与柔影，清晰可读。
- 开封动画（`OPEN_DURATION = 0.85s`）三段编排：`0~0.38` 蝴蝶结双环向两侧松开旋转、燕尾垂落淡出、十字丝带向四边回缩 → `0.14~0.66` 翻盖打开、光柱升腾与树影探出 → `0.36~1.0` 原比例大树渐显、信封淡退切入树展示态。

### 1.5 树比例回到原版大尺寸

- `computeTreeSceneLayout()` 锁定原版树宽比例 `targetWidthRatio = 0.94`（设计宽 `720 px` 下树体含外星屑光晕宽 `676.8 px`，**94.0% ≥ 92%**），水平严格居中于 `cx = 360 px`（居中偏移 **0.00%**），垂直按 `box` 安全区自适应缩放，保证树顶星、树干、底座礼盒与底部 3 颗 `88 px` 操作按钮互不遮挡。

---

## 2. 机器验收输出摘要

### 2.1 `douyin-interact-bridge-cli check douyin --json`

- **退出码**：`0`
- **`ok`**：`true`
- **`errors`**：`[]`（空）
- **容器探针**：`status: "passed"`，`booted: true`，`ready_7001: true`，`feed_frames: 4`，`detail_frames: 3`，`draw_calls: 1504`
- **语言兼容性**：`status: "passed"`，`findings: []`
- **4 条静态 `warnings`（均来自官方模板适配模式，已核对降级路径）**：
  1. `api.escape` (`dy-web-chunks/index.js:129`)：`document.createElement()` 跨函数传递给 `drawImage`（模板 `layer-cache.js` 正常离屏绘制）
  2. `api.escape` (`dy-web-chunks/index.js:135`)：`document.createElement().getContext()` 跨函数传递给背景绘制回调（模板 `layer-cache.js`）
  3. `api.escape` (`dy-web-chunks/index.js:484`)：`dy.getSafeArea().safeArea` 传给 `designRect()` 换算设计坐标（保留无快照保守兜底 `FALLBACK`）
  4. `api.ignored` (`dy-web-chunks/index.js:552`)：`dy.vibrateShort` 预览空实现不代表真机支持（已做 `typeof dy.vibrateShort === 'function'` 能力探测与节流）

### 2.2 `node --test`（不传目录）

- **结果**：**10 / 10 通过，0 失败**（耗时 `279.8 ms`）：
  1. 预设数量、随包 TTF 字体清单、TrueType(`glyf`) 轮廓与 100% 字形覆盖校验（无 `.woff2`、零缺失字形）
  2. 同参数确定性 & 名字 / 配色 / 祝福 / 字体 / 列序 / 定制色（H/S/L）独立改变画面 hash
  3. 定制颜色内联展开 / 拖动调色更新 HEX / 再点收起保色 / 再展开恢复颜色（无弹层）
  4. 定制色派生规则、深色夜空层次与逐字渲染对比度 ≥ 4.5:1（含 `#ffff00` / `#0000ff` / `#050505` / `#fafafa`）
  5. 16 字边界与超长截断、标点竖排形态、原比例大树（≥92% 居中）及禁区/安全区零越界
  6. 蝴蝶结丝带信封随配色变化、参与开封动画及状态机复位断言
  7. Feed 模式（仅独立单击、拖动不误触）与 Detail 模式（选择 / 信封 / 树）画布均非空且交互响应正确
  8. 全部命中区 ≥ 88×88、互不重叠且严格位于安全区内（覆盖 3 套安全区、含定制色展开态与字体页）
  9. dev-only URL 入口：`?scene=detail` / `#detail` / `#/detail` 直达详情页，无参数与容器一致
  10. 零外链资源校验（除平台 SDK 与字体 OFL 许可外零 `http://` / `https://`）

### 2.3 无头模拟器完整自检（`web-preview.sh selftest`）与 `preview --no-open`

- **双 DPR（DPR 1 & DPR 2）完整 11 步操作用例 + 同实例往返**：
  - `ok: true`，`startup: "passed"`，`round_trip: "passed"`，`actions: "passed"`，`errors: []`
  - 覆盖路径：Feed 单击蝴蝶结信封切配色 → 进入详情 → 切「2 配色」→ 点击「定制颜色」内联展开 → 拖动色相 H 滑条实时变色 → 再次点击「定制颜色」收起保色 → 切「4 字体」→ 选「悠哉手写」→ 封存进蝴蝶结信封 → 点击信封解丝带开封显现原比例大树 → 切换列序（右→左 → 左→右）→ 返回 Feed → 再次进入详情。
  - 像素防黑屏/白屏门禁实测：
    - `feed`：`non_black_ratio = 0.746`，`center_non_black_ratio = 0.928`，`luma_std = 43.7`
    - `detail`：`non_black_ratio = 0.931`，`center_non_black_ratio = 1.000`，`luma_std = 45.2`
    - `feed-return`：`non_black_ratio = 0.563`，`luma_std = 43.5`
    - `reenter-detail`：`non_black_ratio = 0.646`，`luma_std = 41.4`
  - 已对全部关键阶段截图进行视觉人工核对：无白屏、无黑屏、无中文方框、文字清晰零压树、蝴蝶结信封与内联调色板表现正常。
- **独立详情冷启动（`--scene detail`）**：`ok: true`，`errors: []`，`detail_delivered: true`，`screen_painted: true`。
- **常驻预览（`preview douyin --scene feed --no-open`）**：已验证常驻进程启动并落日志 `/tmp/dy-preview.log`，本地模拟器入口返回 HTTP `200`（不白屏）。
- **真机验证边界**：模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际字体渲染、安全区、手势与性能仍以真机验证为准（本轮按要求未执行 `upload` / `publish`）。
