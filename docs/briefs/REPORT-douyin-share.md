# 抖音版「截屏友好 + 分享引导」验收报告

2026-12-14 · `feat/douyin-share` · 基线 `main@f049c47` · 任务书 `342a020`

树态保留「重新制作」「合上信封」及底部「保存贺卡图」入口与轻量分享引导。点击「保存贺卡图」进入截屏友好态，页面内按钮与说明文字平滑淡出（0.22s，不留黑块），画面复用同一棵树与同一题字构图，底部仅保留一行轻量提示「截屏保存到相册 · 右上角可分享给好友」；再点击安全区内任意位置或提示条即可恢复按钮态。

[正常树态整屏](../douyin-share/tree.png) · [截屏友好态整屏](../douyin-share/clean.png) · [模拟器自检用例](../douyin-share/actions.json)

## 1. SDK 分享与图片保存能力核查结论

结论：**无业务可调用的原生分享入口，亦无图片保存至相册接口，按规范采用画面内轻量文案引导（不自建分享面板、不弹业务弹窗/Toast/Tips）。**

核查证据：

| 来源文件 | 行号 | 实测内容 | 结论 |
|---|---:|---|---|
| `douyin/.dy/dy.d.ts` | L126–127 | `GameCanvas.toTempFilePath` / `toTempFilePathSync` 仅导出临时文件路径 | 无写入图片相册的通道 |
| `douyin/.dy/dy.d.ts` | L213 | `Media.saveVideoToPhotosAlbum` 仅支持视频写入相册 | 无 `saveImageToPhotosAlbum` |
| `douyin/.dy/dy.d.ts` | L224–234 | `GameInput` 仅含 `createInteractiveButton` 与被容器规范禁用的 `showModal`/`showActionSheet`/`showToast`/`showLoading` | 无分享按钮或分享拉起 API |
| `douyin/.dy/dy.d.ts` | L293–302 | `GameExtra` 仅含 `watchSafeArea`、`refreshSafeArea`、`getLongArticleInfo`、`enterDetail`、`reportFirstSceneReady`、`loadArchive`、`saveArchive` | 全文件 313 行无任何 `share*` 声明 |
| `douyin/douyin-interact-bridge-sdk.js` | L8–9 | 运行时桥接白名单仅含音视频、触控、键鼠、振动与原生界面基础项 | 无 `share*` 或图片存相册桥接 |
| 随包规范 `references/sdk.md` | L87–89 | 「用户要排行榜、分享、关注、内容安全时，告诉用户现在的 SDK 还不支持，不要绕开 `dy` 去找宿主的 `tt`」 | 官方文档明确当前 SDK 不支持分享 API |
| 随包规范 `references/container.md` | L5, L433, L436 | 「规范允许某种交互，不代表当前 SDK 已提供所需接口」；详情页右上角「…」为宿主原生分享面板 | 由宿主右上角「…」承接，业务采用画面内文案引导 |

文案引导落地位置（均为直接画布文字，无弹窗/Toast/遮罩）：

- **正常树态**：底部安全区内 `右上角 ··· 可把作品分享给好友`（`douyin/detail-layout.js` `shareHint`、`douyin/detail-paint.js`）。
- **截屏友好态**：底部安全区内 `截屏保存到相册 · 右上角可分享给好友`（`douyin/detail-layout.js` `cleanHint`、`douyin/detail-paint.js`）。

## 2. 截屏友好态实现与像素一致性

- **布局与命中（`douyin/detail-layout.js`）**：
  - 正常树态（`cleanMode: false`）在底部安全区内新增居中「保存贺卡图」胶囊按钮（200×46 CSS px，即 400×92 设计单位 ≥ 88×88）及下方分享引导文案 `shareHint`。
  - 截屏友好态（`cleanMode: true`）不生成任何操作按钮（`controls = []`、`hitRects = []`，命中测试为空），仅保留底部轻提示 `cleanHint`。
- **渲染与淡出（`douyin/detail-paint.js`、`douyin/scenes/detail.js`）**：
  - 正常树态与截屏友好态共享同一 `ly.area` 和同一 `showCard(ctx, app, getCurrentTreeSpec(), ly.area, 1)` 离屏位图缓存，不重算构图、不重新渲染树与题字。
  - 进入/退出截屏友好态通过 `chromeAlpha` 在 `0.22s` 内平滑淡出/淡入按钮与说明文案，淡出完成后完全跳过按钮绘制，无黑块或半透明残留。
  - 截屏友好态下在安全区任意处（含提示条）独立单击恢复按钮态，滑动距离超过 10 设计单位不误触发。
- **随包 UI 字体补齐**：使用仓库 `scripts/douyin-fonts.py` 基于 `NotoSansCJKsc-Regular.otf` 重新子集化 `douyin/fonts/StarlightSans-Subset.ttf`，补齐新增界面字符（`图截屏册右角可享品`），文件由 91,848 B 增至 93,840 B（+1,992 B），12 个随包 TTF 总计 **889,392 B**（≤ 1,000,000 B），无中文方框。

## 3. 截屏友好态几何实测

默认样例：`小满 · 极光翡翠 · 思源宋体 · 圣诞快乐，岁岁常安`，单位为 CSS px（1 CSS px = 2 设计单位），屏幕基准 390×844。

| 测量项 | 无宿主 390×844 | 模拟器 390×844（含宿主顶栏/侧边/底栏避让） |
|---|---:|---:|
| 共用安全区 `area (x, y, w, h)` | `0, 0, 390, 844` | `30, 108, 316, 716` |
| 安全区左右边距（左 / 右） | `0 / 0 px` | `30 / 44 px` |
| 树宽 / 占安全区宽比例 | `366.60 px` / `94.00%` | `297.04 px` / `94.00%` |
| 树水平中心 x（屏内）/ 相对安全区偏移 | `195.00 px` / `0.00%` | `188.00 px` / `0.00%` |
| 题字包围盒 `textBox`（区域内 y） | `82.26 – 146.46` | `86.37 – 138.39` |
| 树包围盒 `treeBox`（区域内 y） | `169.00 – 700.00` | `168.00 – 572.00` |
| 题字底边至树顶实测轮廓净距 | `27.54 px`（不压树） | `33.61 px`（不压树） |
| 卡片主体屏内上下留边（上 / 下） | `82.26 / 144.00 px` | `194.37 / 164.00 px` |
| 截屏态提示中心 y（区域内 / 屏内） | `802.00 / 802.00` | `674.00 / 782.00` |
| 截屏态提示框 `(x, y, w, h)`（区域内） | `15.60, 790, 358.80, 24` | `12.64, 662, 290.72, 24` |
| 树底至截屏提示顶净距 / 提示底至安全区底距 | `90.00 / 30.00 px` | `90.00 / 30.00 px` |
| 正常态「保存贺卡图」按钮 `(x, y, w, h)`（区域内） | `95, 746, 200, 46` | `58, 618, 200, 46` |
| 正常态分享提示中心 y（区域内 / 屏内） | `820.00 / 820.00` | `692.00 / 800.00` |

## 4. 机器验收结果

| 验收项 | 结果 | 实测数据 |
|---|---|---|
| `douyin-interact-bridge-cli check douyin --json` | 通过 | `ok: true`，`errors: []`，`warnings: 14`（与基线完全相同，零新增警告），产物 `2,394,431 B` |
| ZIP 打包校验 + `check-canvas2d.py` | 通过 | `card.zip` `1,839,628 B`，SHA-256 `a14d8b9c316e443b69ddd5eeaaf547691fbb62ffda3050e4608d558574201cd6`，两者均 `ok: true, errors: []` |
| `node --test` | **24/24 全绿** | 保留原有 20 项（含 3 组树层 0 像素差 parity + `shared/` 逐字节校验 + 零外链）；新增 4 项覆盖截屏态按钮隐藏/命中为空/轻提示可见、同帧核心卡片像素一致（≤0.5%，卡片位图层 0% 差异）、点击画面与提示条恢复/拖动不误恢复、多组含右侧互动控件避让区安全区断言 |
| 无头模拟器自检（双 DPR + 详情冷启动 + 目录预览） | 通过 | `web-preview.sh selftest` 在 DPR 1 与 DPR 2 下 10 步全过（含进入截屏友好态、淡出完成、点击恢复、合上信封），`screen_painted: true`、`errors: []`、`scene_7001_mode: explicit`；详情冷启动与 `douyin/` 目录预览均不白屏 |
| 样张核验 | 通过 | 已人工读图核验 `docs/douyin-share/tree.png` 与 `docs/douyin-share/clean.png`：按钮淡出无黑块、树与题字位置一致、中文无方框、远离右侧及底部宿主控件 |
| 约束边界 | 通过 | 未修改 `web/`、`douyin/shared/`、`docs/SPEC.md`；平台主按钮未改动；未执行 `upload` / `publish`；云存档逻辑不变 |
| 未覆盖项 | — | 模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果（真机安全区、右上角原生分享面板、系统截屏与真机云存档）以真机为准 |
